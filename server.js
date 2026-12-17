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
  res.status(e.status || 500).json({ error: e.i18n ? tr(langOf(req), e.i18n) : errText(e), invalid: !!e.invalid });
});

app.get('/api/accounts', (req, res) => {
  res.json([...accounts.values()].map((a) => ({
    id: a.id, label: a.label, host: a.cfg.host, user: a.cfg.user, port: String(a.cfg.port || ''),
  })));
});

// ---------- Zugangsdaten im Browser merken ----------
// Der Browser bekommt nur einen verschlüsselten Block (AES-256-GCM). Den Schlüssel kennt nur der Server
// (APP_SECRET). Der Browser-Speicher allein ist damit wertlos; der Server speichert nichts auf Platte.
const APP_SECRET = process.env.APP_SECRET || '';
const KEY = APP_SECRET ? crypto.createHash('sha256').update(APP_SECRET).digest() : null;
const CFG_FIELDS = ['host', 'port', 'secure', 'user', 'pass', 'rejectUnauthorized', 'label'];

function seal(cfg) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const data = Buffer.concat([c.update(JSON.stringify(cfg), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString('base64url');
}
function unseal(token) {
  const b = Buffer.from(String(token), 'base64url');
  const d = crypto.createDecipheriv('aes-256-gcm', KEY, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
}

app.get('/api/config', (req, res) => res.json({ remember: !!KEY }));

// Legt ein Konto an (Verbindung wird getestet). Gibt es dasselbe Postfach schon, wird es wiederverwendet.
async function createAccount(input) {
  const cfg = Object.fromEntries(CFG_FIELDS.filter((k) => input[k] !== undefined).map((k) => [k, input[k]]));
  if (!cfg.host || !cfg.user || !cfg.pass) throw Object.assign(new Error('required'), { status: 400, i18n: 'required' });
  const same = [...accounts.values()].find((a) => a.cfg.host === cfg.host && a.cfg.user === cfg.user && String(a.cfg.port) === String(cfg.port));
  if (same) return same;
  const c = makeClient(cfg);
  c.on('error', () => {});
  await c.connect();
  const id = crypto.randomUUID();
  const acc = { id, label: cfg.label || `${cfg.user}@${cfg.host}`, cfg, client: c, queue: Promise.resolve() };
  accounts.set(id, acc);
  return acc;
}

app.post('/api/accounts', wrap(async (req, res) => {
  const body = req.body || {};
  const acc = await createAccount(body);
  const out = { id: acc.id, label: acc.label };
  if (body.remember && KEY) out.token = seal(acc.cfg);
  res.json(out);
}));

app.post('/api/accounts/restore', wrap(async (req, res) => {
  if (!KEY) throw Object.assign(new Error('remember_off'), { status: 501, i18n: 'remember_off' });
  let cfg;
  try { cfg = unseal(req.body?.token); } catch { throw Object.assign(new Error('restore_failed'), { status: 400, i18n: 'restore_failed', invalid: true }); }
  const acc = await createAccount(cfg);
  res.json({ id: acc.id, label: acc.label, host: acc.cfg.host, user: acc.cfg.user });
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
    flags: [...(f.flags || [])],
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
  const job = { id: crypto.randomUUID(), kind, status: 'running', log: [], progress: { total: 0, copied: 0, skipped: 0, errors: 0, bytesTotal: 0, bytesDone: 0 }, listeners: new Set(), cancel: false };
  jobs.set(job.id, job);
  return job;
}
function emit(job, type, data) {
  const ev = { type, data, t: Date.now() };
  if (type === 'log' || type === 'summary') { job.log.push(ev); if (job.log.length > 2000) job.log.shift(); }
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

// ---------- Sync-Kern nach dem rsync-Prinzip ----------
// Kein gespeicherter Zustand: Jeder Durchgang vergleicht Quelle und Ziel neu und kopiert nur, was fehlt.
// Abbruch, Verbindungsverlust oder Neustart sind deshalb unkritisch: Der nächste Durchgang macht weiter.
const MAX_ROUNDS = 3;       // Kopier-Durchgänge pro Ordner (danach folgt immer ein abschließender Vergleich)
const MAX_CONN_FAILS = 4;   // Verbindungsabbrüche pro Ordner, bevor er als fehlgeschlagen gilt
const MAX_ERR_LINES = 30;   // Einzelfehler im Log, danach nur noch gezählt
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const size = (b) => (b < 1048576 ? `${Math.ceil(b / 1024)} KB` : b < 1073741824 ? `${(b / 1048576).toFixed(1)} MB` : `${(b / 1073741824).toFixed(2)} GB`);

// Gmail-Tageslimits per IMAP: 2500 MB Download, 500 MB Upload (mit Sicherheitsabstand).
// Gezählt wird nur in diesem Prozess – eine Schätzung, kein exakter Wert von Google.
const GMAIL_LIMIT = { down: 2400 * 1048576, up: 480 * 1048576 };
const isGmail = (cfg) => /(^|\.)(gmail|googlemail)\.com$/i.test(cfg.host || '');
const usage = new Map();
const useKey = (dir, cfg) => `${dir}|${cfg.host}|${cfg.user}|${new Date().toISOString().slice(0, 10)}`;
const used = (dir, cfg) => usage.get(useKey(dir, cfg)) || 0;
const addUse = (dir, cfg, n) => usage.set(useKey(dir, cfg), used(dir, cfg) + n);
class QuotaStop extends Error { constructor(dir) { super('quota ' + dir); this.dir = dir; } }

// Schlüssel zur Dublettenerkennung: Message-ID, sonst Hash aus Datum+Betreff+Größe (wie imapsync).
function keyFor(msgIdHeader, envelope, size) {
  const m = /message-id:\s*(<[^>]+>|\S+)/i.exec(msgIdHeader || '');
  if (m) return 'mid:' + m[1].trim().toLowerCase();
  const raw = `${envelope?.date || ''}|${envelope?.subject || ''}|${size}`;
  return 'h:' + crypto.createHash('sha1').update(raw).digest('hex');
}

// Index eines Ordners: Schlüssel -> [UIDs] (mehrere bei gleicher Message-ID) und Größe je UID
async function folderIndex(c, folder) {
  const keys = new Map(), sizes = new Map();
  if (folder == null) return { keys, sizes };
  const lock = await c.getMailboxLock(folder, { readOnly: true });
  try {
    if (!c.mailbox.exists) return { keys, sizes };
    for await (const m of c.fetch('1:*', { uid: true, envelope: true, size: true, headers: ['message-id'] })) {
      const k = keyFor(m.headers?.toString(), m.envelope, m.size);
      if (!keys.has(k)) keys.set(k, []);
      keys.get(k).push(m.uid);
      sizes.set(m.uid, m.size || 0);
    }
  } finally { lock.release(); }
  return { keys, sizes };
}

// Was fehlt im Ziel? Gezählt pro Schlüssel: 2× in der Quelle, 1× im Ziel → 1 kopieren.
function diff(sIdx, dIdx, onlyUids) {
  const missing = []; let bytes = 0, present = 0;
  for (const [k, uids] of sIdx.keys) {
    const have = dIdx.keys.get(k)?.length || 0;
    uids.forEach((uid, i) => {
      if (onlyUids && !onlyUids.has(uid)) return;
      if (i < have) { present++; return; }
      missing.push(uid); bytes += sIdx.sizes.get(uid) || 0;
    });
  }
  return { missing, bytes, present };
}

async function isSelectable(c, folder) {
  const f = (await c.list()).find((x) => x.path === folder);
  return !!f && !f.flags?.has('\\Noselect') && !f.flags?.has('\\NonExistent');
}

async function ensureFolder(c, folder, job) {
  if (await isSelectable(c, folder)) return;
  // Fehlt ganz oder existiert nur als Strukturordner (\Noselect)? Dann anlegen.
  L(job, 'create_folder', { folder });
  await c.mailboxCreate(folder);
  try { await c.mailboxSubscribe(folder); } catch {}
}

// Eigene Verbindungen pro Job, werden bei Bedarf neu aufgebaut
function connections(src, dst) {
  const st = { s: null, d: null };
  const cfg = { s: src.cfg, d: dst.cfg };
  return {
    async get(w) {
      if (!st[w] || !st[w].usable) {
        try { st[w]?.close(); } catch {}
        st[w] = null;
        const c = makeClient(cfg[w]); c.on('error', () => {});
        await c.connect();
        st[w] = c;
      }
      return st[w];
    },
    broken: () => ['s', 'd'].some((w) => st[w] && !st[w].usable),
    drop() { for (const w of ['s', 'd']) { try { st[w]?.close(); } catch {} st[w] = null; } },
    async close() { for (const w of ['s', 'd']) { try { await st[w]?.logout(); } catch {} } },
  };
}

// Kopiert die angegebenen UIDs. Bei Verbindungsverlust wird der Fehler nach oben gereicht.
async function copyUids(job, cn, src, dst, from, to, uids, res) {
  const sc = await cn.get('s'), dc = await cn.get('d');
  const gS = isGmail(src.cfg), gD = isGmail(dst.cfg);
  const lock = await sc.getMailboxLock(from, { readOnly: true });
  try {
    for (const uid of uids) {
      if (job.cancel) return;
      if (gS && used('down', src.cfg) >= GMAIL_LIMIT.down) throw new QuotaStop('down');
      if (gD && used('up', dst.cfg) >= GMAIL_LIMIT.up) throw new QuotaStop('up');
      try {
        const m = await sc.fetchOne(String(uid), { source: true, flags: true, internalDate: true }, { uid: true });
        if (!m) continue; // in der Quelle inzwischen gelöscht
        const flags = [...(m.flags || [])].filter((f) => f !== '\\Recent');
        await dc.append(to, m.source, flags, m.internalDate);
        addUse('down', src.cfg, m.source.length); addUse('up', dst.cfg, m.source.length);
        job.progress.copied++; job.progress.bytesDone += m.source.length; res.copied++;
      } catch (e) {
        if (!sc.usable || !dc.usable) throw e; // Verbindung weg → äußere Schleife verbindet neu
        job.progress.errors++;
        if (job.errLines < MAX_ERR_LINES) L(job, 'uid_err', { uid, from, e: errText(e) });
        else if (job.errLines === MAX_ERR_LINES) L(job, 'err_quiet');
        job.errLines++;
      }
      if (job.progress.copied % 10 === 0) progress(job);
    }
  } finally { try { lock.release(); } catch {} }
  progress(job);
}

// Ein Ordner: vergleichen → kopieren → vergleichen, bis nichts mehr fehlt oder kein Fortschritt mehr
async function syncFolder(job, cn, src, dst, { from, to }, opts) {
  const res = { from, to, status: 'ok', missing: 0, copied: 0, bytes: 0 };
  let lastMissing = Infinity, connFails = 0, first = true, copyRounds = 0;
  L(job, 'analyse', { from, to });
  while (!job.cancel) {
    try {
      const sc = await cn.get('s'), dc = await cn.get('d');
      const sIdx = await folderIndex(sc, from);
      const dSel = await isSelectable(dc, to);
      if (!dSel && !opts.createFolders) { L(job, 'missing_skip', { to }); res.status = 'skipped'; return res; }
      const dIdx = await folderIndex(dc, dSel ? to : null);
      const { missing, bytes, present } = diff(sIdx, dIdx, opts.onlyUids);
      res.missing = missing.length;
      if (first) {
        first = false; res.bytes = bytes;
        job.progress.total += missing.length; job.progress.skipped += present; job.progress.bytesTotal += bytes;
        L(job, 'counts', { s: sIdx.sizes.size, d: dIdx.sizes.size, m: missing.length, size: size(bytes) });
        progress(job);
      }
      if (opts.dryRun) { res.status = 'dry'; return res; }
      if (!dSel) await ensureFolder(dc, to, job); // auch leere Ordner anlegen
      if (!missing.length) { res.status = 'ok'; return res; }
      if (copyRounds >= MAX_ROUNDS || missing.length >= lastMissing) {
        res.status = 'incomplete'; L(job, 'incomplete', { from, to, m: missing.length }); return res;
      }
      if (copyRounds > 0) L(job, 'retry_round', { from, m: missing.length });
      lastMissing = missing.length; copyRounds++;
      await copyUids(job, cn, src, dst, from, to, missing, res);
    } catch (e) {
      if (e instanceof QuotaStop) throw e;
      if (e.authenticationFailed) throw e; // falsches Passwort: Wiederholen hilft nicht
      if (!cn.broken() && e.responseStatus) {
        // Server hat klar abgelehnt (z. B. Ordner unbekannt) – kein Verbindungsproblem
        L(job, 'folder_err', { from, to, e: errText(e) }); res.status = 'failed'; return res;
      }
      connFails++;
      if (connFails >= MAX_CONN_FAILS) { L(job, 'folder_err', { from, to, e: errText(e) }); res.status = 'failed'; res.connLost = true; return res; }
      L(job, 'conn_lost', { from, e: errText(e), n: connFails, max: MAX_CONN_FAILS - 1 });
      cn.drop();
      await sleep(5000 * 2 ** (connFails - 1)); // 5 s, 10 s, 20 s
    }
  }
  res.status = 'cancelled';
  return res;
}

async function syncJob(job, src, dst, pairs, opts) {
  const cn = connections(src, dst);
  const summary = [];
  let stop = null, failedInRow = 0;
  job.errLines = 0;
  try {
    for (const pair of pairs) {
      if (job.cancel || stop) { summary.push({ ...pair, status: job.cancel ? 'cancelled' : 'pending' }); continue; }
      try {
        const r = await syncFolder(job, cn, src, dst, pair, opts);
        summary.push(r);
        // Zwei Ordner hintereinander wegen Verbindungsproblemen gescheitert → Job anhalten statt weiter warten
        failedInRow = r.connLost ? failedInRow + 1 : 0;
        if (failedInRow >= 2) { stop = 'conn'; L(job, 'abort_conn'); }
      } catch (e) {
        if (!(e instanceof QuotaStop)) throw e;
        stop = 'quota';
        L(job, e.dir === 'down' ? 'quota_down' : 'quota_up');
        summary.push({ ...pair, status: 'quota' });
      }
    }
    if (opts.dryRun) {
      const b = job.progress.bytesTotal;
      L(job, 'dry_total', { m: job.progress.total, size: size(b) });
      const days = Math.max(isGmail(src.cfg) ? Math.ceil(b / GMAIL_LIMIT.down) : 0, isGmail(dst.cfg) ? Math.ceil(b / GMAIL_LIMIT.up) : 0);
      if (days > 1) L(job, 'gmail_days', { days });
      L(job, 'dry_done');
    }
  } finally {
    await cn.close();
    job.summary = summary;
    emit(job, 'summary', summary);
  }
}

function startJob(kind, fn, lang) {
  const job = newJob(kind);
  job.lang = lang;
  fn(job).then(() => {
    job.status = job.cancel ? 'cancelled' : 'done';
    const sm = job.summary || [];
    if (sm.length && sm.every((x) => x.status === 'dry')) return; // Probelauf: „Dry-Run: nichts kopiert“ genügt
    L(job, job.cancel ? 'job_cancelled' : 'job_done', { ...job.progress, ok: sm.filter((x) => x.status === 'ok').length, folders: sm.length });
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
  const job = startJob('sync', (j) => syncJob(j, src, dst, pairs, { dryRun: !!dryRun, createFolders: createFolders !== false }), langOf(req));
  res.json({ jobId: job.id });
}));

// Einzelne Mails kopieren (F5 im Commander)
app.post('/api/copy', wrap(async (req, res) => {
  const { source, target, fromFolder, toFolder, uids } = req.body || {};
  const src = getAcc(source), dst = getAcc(target);
  const job = startJob('copy', (j) => syncJob(j, src, dst, [{ from: fromFolder, to: toFolder }], {
    dryRun: false, createFolders: true, onlyUids: new Set((uids || []).map(Number)),
  }), langOf(req));
  res.json({ jobId: job.id });
}));

app.listen(PORT, () => console.log(`IMAP Commander läuft auf http://localhost:${PORT}`));
