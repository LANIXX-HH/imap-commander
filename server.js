// IMAP Commander – Backend
// Spricht IMAP (imapflow) und stellt eine schlanke REST/SSE-API für die Browser-Oberfläche bereit.
// Zugangsdaten liegen nur im Arbeitsspeicher und gehen beim Neustart verloren.

const express = require('express');
const crypto = require('crypto');
const path = require('path');
const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');
const { tr, langOf } = require('./messages');
const dns = require('dns');
const net = require('net');

// Docker-Container haben oft kein IPv6. Node probiert sonst IPv6/IPv4 im Wechsel mit nur 250 ms
// pro Versuch und scheitert mit "AggregateError" (z. B. bei imap.gmail.com). Daher: IPv4 zuerst,
// kein Adresswechsel.
dns.setDefaultResultOrder('ipv4first');
net.setDefaultAutoSelectFamily(false);

const PORT = process.env.PORT || 8080;
const AUTH_USER = process.env.BASIC_AUTH_USER || '';
const AUTH_PASS = process.env.BASIC_AUTH_PASS || '';

const app = express();
app.use(express.json({ limit: '1mb' }));

// ---------- optionale Basic Auth für die App selbst ----------
if (AUTH_USER && AUTH_PASS) {
  app.use((req, res, next) => {
    const h = req.headers.authorization || '';
    const [type, b64] = h.split(' ');
    if (type === 'Basic' && b64) {
      const [u, ...p] = Buffer.from(b64, 'base64').toString().split(':');
      if (u === AUTH_USER && p.join(':') === AUTH_PASS) return next();
    }
    res.set('WWW-Authenticate', 'Basic realm="IMAP Commander"').status(401).end('Unauthorized');
  });
}

app.use(express.static(path.join(__dirname, 'public')));

// ---------- Konten ----------
const accounts = new Map(); // id -> { id, label, cfg, client, queue }

function makeClient(cfg) {
  return new ImapFlow({
    host: cfg.host,
    port: Number(cfg.port) || (cfg.secure ? 993 : 143),
    secure: !!cfg.secure,
    auth: { user: cfg.user, pass: cfg.pass },
    tls: { rejectUnauthorized: cfg.rejectUnauthorized !== false },
    logger: false,
    disableAutoIdle: true,
    // Kurze Timeouts: ein nicht erreichbarer IMAP-Server soll schnell einen Fehler liefern,
    // statt die HTTP-Anfrage hängen zu lassen (sonst 504 am Reverse Proxy).
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 300000,
  });
}

// Eine Verbindung pro Konto für die Ansicht. Befehle laufen nacheinander (Queue),
// weil IMAP pro Verbindung nur einen ausgewählten Ordner kennt.
async function withClient(acc, fn) {
  const run = async () => {
    if (!acc.client || !acc.client.usable) {
      acc.client = makeClient(acc.cfg);
      acc.client.on('error', () => {});
      await acc.client.connect();
    }
    return fn(acc.client);
  };
  const p = acc.queue.then(run, run);
  acc.queue = p.catch(() => {});
  return p;
}

function getAcc(id) {
  const a = accounts.get(id);
  if (!a) { const e = new Error('account_not_found'); e.status = 404; e.i18n = 'account_not_found'; throw e; }
  return a;
}

// Fehlertext mit echter Ursache (AggregateError hat keine eigene Message, nur Unterfehler)
function errText(e) {
  if (e?.errors?.length) return e.errors.map((x) => `${x.code || ''} ${x.address || ''}:${x.port || ''} ${x.message || ''}`.trim()).join('; ');
  return e?.responseText || e?.message || e?.code || String(e);
}

const wrap = (fn) => (req, res) => fn(req, res).catch((e) => {
  console.error(req.method, req.path, 'folder=' + JSON.stringify(req.query.folder), errText(e));
  res.status(e.status || 500).json({ error: e.i18n ? tr(langOf(req), e.i18n) : errText(e) });
});

app.get('/api/accounts', (req, res) => {
  res.json([...accounts.values()].map((a) => ({
    id: a.id, label: a.label, host: a.cfg.host, user: a.cfg.user,
  })));
});

app.post('/api/accounts', wrap(async (req, res) => {
  const cfg = req.body || {};
  if (!cfg.host || !cfg.user || !cfg.pass) throw Object.assign(new Error('required'), { status: 400, i18n: 'required' });
  // Verbindung testen
  const c = makeClient(cfg);
  c.on('error', () => {});
  await c.connect();
  const id = crypto.randomUUID();
  const acc = { id, label: cfg.label || `${cfg.user}@${cfg.host}`, cfg, client: c, queue: Promise.resolve() };
  accounts.set(id, acc);
  res.json({ id, label: acc.label });
}));

app.delete('/api/accounts/:id', wrap(async (req, res) => {
  const a = getAcc(req.params.id);
  accounts.delete(a.id);
  try { await a.client?.logout(); } catch {}
  res.json({ ok: true });
}));

// ---------- Ordner ----------
async function listFolders(client) {
  const list = await client.list({ statusQuery: { messages: true } });
  return list.map((f) => ({
    path: f.path,
    name: f.name,
    delimiter: f.delimiter,
    parent: f.parentPath || '',
    specialUse: f.specialUse || null,
    noselect: f.flags?.has('\\Noselect') || false,
    messages: f.status?.messages ?? null,
  })).sort((a, b) => a.path.localeCompare(b.path));
}

app.get('/api/accounts/:id/folders', wrap(async (req, res) => {
  const a = getAcc(req.params.id);
  res.json(await withClient(a, listFolders));
}));

// ---------- Nachrichtenliste ----------
app.get('/api/accounts/:id/messages', wrap(async (req, res) => {
  const a = getAcc(req.params.id);
  const folder = req.query.folder;
  const limit = Math.min(Number(req.query.limit) || 500, 5000);
  const out = await withClient(a, async (c) => {
    const lock = await c.getMailboxLock(folder, { readOnly: true });
    try {
      const total = c.mailbox.exists;
      if (!total) return { total: 0, messages: [] };
      const start = Math.max(1, total - limit + 1);
      const msgs = [];
      for await (const m of c.fetch(`${start}:*`, { uid: true, envelope: true, flags: true, size: true, internalDate: true })) {
        msgs.push({
          uid: m.uid,
          subject: m.envelope?.subject || '(kein Betreff)',
          from: (m.envelope?.from || []).map((x) => x.name || x.address).join(', '),
          date: m.internalDate || m.envelope?.date,
          size: m.size,
          seen: m.flags?.has('\\Seen') || false,
          flagged: m.flags?.has('\\Flagged') || false,
        });
      }
      msgs.sort((x, y) => new Date(y.date) - new Date(x.date));
      return { total, messages: msgs };
    } finally { lock.release(); }
  });
  res.json(out);
}));

async function fetchSource(a, folder, uid) {
  return withClient(a, async (c) => {
    const lock = await c.getMailboxLock(folder, { readOnly: true });
    try {
      const m = await c.fetchOne(String(uid), { source: true }, { uid: true });
      if (!m) throw Object.assign(new Error('msg_not_found'), { status: 404, i18n: 'msg_not_found' });
      return m.source;
    } finally { lock.release(); }
  });
}

const safeName = (s) => (s || 'mail').replace(/[^\p{L}\p{N} ._-]+/gu, '_').slice(0, 80).trim() || 'mail';

// ---------- Vorschau ----------
app.get('/api/accounts/:id/message/:uid', wrap(async (req, res) => {
  const a = getAcc(req.params.id);
  const src = await fetchSource(a, req.query.folder, req.params.uid);
  const p = await simpleParser(src);
  let html = p.html || null;
  // cid:-Bilder inline als data:-URL einsetzen
  if (html) {
    for (const att of p.attachments || []) {
      if (att.contentId) {
        const cid = att.contentId.replace(/[<>]/g, '');
        const data = `data:${att.contentType};base64,${att.content.toString('base64')}`;
        html = html.split(`cid:${cid}`).join(data);
      }
    }
  }
  res.json({
    subject: p.subject || '',
    from: p.from?.text || '',
    to: p.to?.text || '',
    cc: p.cc?.text || '',
    date: p.date,
    messageId: p.messageId || '',
    text: p.text || '',
    html,
    attachments: (p.attachments || []).map((x, i) => ({
      index: i, filename: x.filename || `anhang-${i}`, contentType: x.contentType, size: x.size, inline: !!x.contentId && x.contentDisposition === 'inline',
    })),
    headers: [...p.headerLines].map((h) => h.line).join('\n'),
  });
}));

// ---------- Download .eml ----------
app.get('/api/accounts/:id/raw/:uid', wrap(async (req, res) => {
  const a = getAcc(req.params.id);
  const src = await fetchSource(a, req.query.folder, req.params.uid);
  const p = await simpleParser(src, { skipHtmlToText: true, skipTextToHtml: true });
  const name = `${safeName(p.subject)}.eml`;
  res.set('Content-Type', 'message/rfc822');
  res.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(name)}`);
  res.send(src);
}));

// ---------- Download Anhang ----------
app.get('/api/accounts/:id/attachment/:uid/:idx', wrap(async (req, res) => {
  const a = getAcc(req.params.id);
  const src = await fetchSource(a, req.query.folder, req.params.uid);
  const p = await simpleParser(src);
  const att = p.attachments?.[Number(req.params.idx)];
  if (!att) throw Object.assign(new Error('att_not_found'), { status: 404, i18n: 'att_not_found' });
  const name = att.filename || `anhang-${req.params.idx}`;
  res.set('Content-Type', att.contentType || 'application/octet-stream');
  res.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(name)}`);
  res.send(att.content);
}));

// ---------- Jobs (Copy & Sync) mit Fortschritt per SSE ----------
const jobs = new Map(); // id -> { id, status, log[], progress, listeners:Set, cancel }

function newJob(kind) {
  const job = { id: crypto.randomUUID(), kind, status: 'running', log: [], progress: { done: 0, total: 0, copied: 0, skipped: 0, errors: 0 }, listeners: new Set(), cancel: false };
  jobs.set(job.id, job);
  return job;
}
function emit(job, type, data) {
  const ev = { type, data, t: Date.now() };
  if (type === 'log') { job.log.push(ev); if (job.log.length > 2000) job.log.shift(); }
  for (const l of job.listeners) l(ev);
}
const log = (job, msg) => emit(job, 'log', msg);
// Übersetzte Log-Zeile in der Sprache des Nutzers
const L = (job, key, vars) => log(job, tr(job.lang, key, vars));
const progress = (job) => emit(job, 'progress', job.progress);

app.get('/api/jobs/:id/events', (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).end();
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.flushHeaders();
  const send = (ev) => { res.write(`data: ${JSON.stringify(ev)}\n\n`); if (ev.type === 'end') res.end(); };
  for (const ev of job.log) res.write(`data: ${JSON.stringify(ev)}\n\n`);
  res.write(`data: ${JSON.stringify({ type: 'progress', data: job.progress })}\n\n`);
  if (job.status !== 'running') return send({ type: 'end', data: job.status });
  job.listeners.add(send);
  req.on('close', () => job.listeners.delete(send));
});

app.post('/api/jobs/:id/cancel', (req, res) => {
  const job = jobs.get(req.params.id);
  if (job) job.cancel = true;
  res.json({ ok: true });
});

// Schlüssel zur Dublettenerkennung: Message-ID, sonst Hash aus Datum+Betreff+Größe (wie imapsync).
function keyFor(msgIdHeader, envelope, size) {
  const m = /message-id:\s*(<[^>]+>|\S+)/i.exec(msgIdHeader || '');
  if (m) return 'mid:' + m[1].trim().toLowerCase();
  const raw = `${envelope?.date || ''}|${envelope?.subject || ''}|${size}`;
  return 'h:' + crypto.createHash('sha1').update(raw).digest('hex');
}

async function folderIndex(c, folder) {
  // liefert Map key -> uid für einen Ordner
  const idx = new Map();
  const lock = await c.getMailboxLock(folder, { readOnly: true });
  try {
    if (!c.mailbox.exists) return idx;
    for await (const m of c.fetch('1:*', { uid: true, envelope: true, size: true, headers: ['message-id'] })) {
      idx.set(keyFor(m.headers?.toString(), m.envelope, m.size), m.uid);
    }
  } finally { lock.release(); }
  return idx;
}

async function ensureFolder(c, folder, job) {
  const list = await c.list();
  const f = list.find((x) => x.path === folder);
  // Existiert nur als Strukturordner (\Noselect, z. B. implizit durch Unterordner)? Dann trotzdem anlegen.
  if (f && !f.flags?.has('\\Noselect') && !f.flags?.has('\\NonExistent')) return;
  L(job, 'create_folder', { folder });
  await c.mailboxCreate(folder);
  try { await c.mailboxSubscribe(folder); } catch {}
}

async function copyMessages(job, src, dst, pairs, { dryRun, createFolders, onlyUids }) {
  const sc = makeClient(src.cfg); sc.on('error', () => {});
  const dc = makeClient(dst.cfg); dc.on('error', () => {});
  await sc.connect(); await dc.connect();
  try {
    // Phase 1: Abgleich – was fehlt im Ziel?
    const plan = [];
    for (const { from, to } of pairs) {
      if (job.cancel) break;
      L(job, 'analyse', { from, to });
      try {
        const sIdx = await folderIndex(sc, from);
        let dIdx = new Map();
        const dstList = await dc.list();
        const df = dstList.find((f) => f.path === to);
        const selectable = df && !df.flags?.has('\\Noselect') && !df.flags?.has('\\NonExistent');
        if (selectable) dIdx = await folderIndex(dc, to);
        else if (!createFolders) { L(job, 'missing_skip', { to }); continue; }
        const missing = [];
        for (const [k, uid] of sIdx) {
          if (onlyUids && !onlyUids.has(uid)) continue;
          if (dIdx.has(k)) job.progress.skipped++;
          else missing.push(uid);
        }
        L(job, 'counts', { s: sIdx.size, d: dIdx.size, m: missing.length });
        plan.push({ from, to, missing });
        job.progress.total += missing.length;
        progress(job);
      } catch (e) {
        job.progress.errors++;
        L(job, 'folder_err', { from, to, e: errText(e) });
      }
    }
    if (dryRun) { L(job, 'dry_done'); return; }

    // Phase 2: kopieren (Nachricht für Nachricht, Flags und Datum bleiben erhalten)
    for (const { from, to, missing } of plan) {
      if (job.cancel) continue;
      // Ordner auch anlegen, wenn er leer ist (Struktur bleibt wie in der Quelle)
      if (createFolders) {
        try { await ensureFolder(dc, to, job); }
        catch (e) { job.progress.errors++; L(job, 'create_err', { to, e: errText(e) }); continue; }
      }
      if (!missing.length) continue;
      const lock = await sc.getMailboxLock(from, { readOnly: true });
      try {
        for (const uid of missing) {
          if (job.cancel) break;
          try {
            const m = await sc.fetchOne(String(uid), { source: true, flags: true, internalDate: true }, { uid: true });
            const flags = [...(m.flags || [])].filter((f) => f !== '\\Recent');
            await dc.append(to, m.source, flags, m.internalDate);
            job.progress.copied++;
          } catch (e) {
            job.progress.errors++;
            L(job, 'uid_err', { uid, from, e: errText(e) });
          }
          job.progress.done++;
          if (job.progress.done % 10 === 0 || job.progress.done === job.progress.total) progress(job);
        }
      } finally { lock.release(); }
      L(job, 'done_pair', { from, to });
    }
  } finally {
    try { await sc.logout(); } catch {}
    try { await dc.logout(); } catch {}
  }
}

function startJob(kind, fn, lang) {
  const job = newJob(kind);
  job.lang = lang;
  fn(job).then(() => {
    job.status = job.cancel ? 'cancelled' : 'done';
    L(job, job.cancel ? 'job_cancelled' : 'job_done', job.progress);
  }).catch((e) => {
    job.status = 'failed';
    L(job, 'job_failed', { e: errText(e) });
  }).finally(() => { progress(job); emit(job, 'end', job.status); });
  return job;
}

// Sync mit Ordner-Mapping
app.post('/api/sync', wrap(async (req, res) => {
  const { source, target, mapping, dryRun, createFolders } = req.body || {};
  const src = getAcc(source), dst = getAcc(target);
  const pairs = (mapping || []).filter((m) => m.from && m.to);
  if (!pairs.length) throw Object.assign(new Error('no_mapping'), { status: 400, i18n: 'no_mapping' });
  const job = startJob('sync', (j) => copyMessages(j, src, dst, pairs, { dryRun: !!dryRun, createFolders: createFolders !== false }), langOf(req));
  res.json({ jobId: job.id });
}));

// Einzelne Mails kopieren (F5 im Commander)
app.post('/api/copy', wrap(async (req, res) => {
  const { source, target, fromFolder, toFolder, uids } = req.body || {};
  const src = getAcc(source), dst = getAcc(target);
  const job = startJob('copy', (j) => copyMessages(j, src, dst, [{ from: fromFolder, to: toFolder }], {
    dryRun: false, createFolders: true, onlyUids: new Set((uids || []).map(Number)),
  }), langOf(req));
  res.json({ jobId: job.id });
}));

app.listen(PORT, () => console.log(`IMAP Commander läuft auf http://localhost:${PORT}`));
