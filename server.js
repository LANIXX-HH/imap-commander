// IMAP Commander – Backend als zustandsloser IMAP-Vermittler
//
// Der Browser hält alles: Postfächer, Sync-Schleife, Fortschritt, Ergebnisse.
// Jeder Aufruf bringt die Zugangsdaten als verschlüsselten Token mit (AES-256-GCM, Schlüssel nur hier).
// Der Server führt den Auftrag aus und behält nichts – außer kurz offenen IMAP-Verbindungen als Cache,
// die nach 60 s ohne Nutzung geschlossen werden. Mehrere Browser und mehrere Container sind damit unabhängig.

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
app.use(express.json({ limit: '2mb' }));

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

// ---------- Token (verschlüsselte Zugangsdaten) ----------
// Mit APP_SECRET bleiben Tokens über Neustarts gültig („auf diesem Gerät merken“).
// Ohne APP_SECRET gilt ein Zufallsschlüssel bis zum nächsten Neustart; danach muss man sich neu verbinden.
const APP_SECRET = process.env.APP_SECRET || '';
const KEY = crypto.createHash('sha256').update(APP_SECRET || crypto.randomBytes(32)).digest();
const CFG_FIELDS = ['host', 'port', 'secure', 'user', 'pass', 'rejectUnauthorized'];

function seal(cfg) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const data = Buffer.concat([c.update(JSON.stringify(cfg), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString('base64url');
}
function cfgOf(token) {
  try {
    const b = Buffer.from(String(token || ''), 'base64url');
    const d = crypto.createDecipheriv('aes-256-gcm', KEY, b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
  } catch {
    throw Object.assign(new Error('invalid_token'), { status: 400, i18n: 'invalid_token', code: 'invalid' });
  }
}

// ---------- IMAP-Verbindungen (kurzlebiger Cache, keine Nutzerdaten) ----------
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

const IDLE_MS = 60000;
const pool = new Map(); // Hash der Zugangsdaten -> { client, queue, timer }
const poolKey = (cfg) => crypto.createHash('sha256').update(JSON.stringify(CFG_FIELDS.map((k) => cfg[k]))).digest('hex');

// Führt fn mit einer Verbindung für diese Zugangsdaten aus. Aufrufe pro Postfach laufen nacheinander,
// weil IMAP pro Verbindung nur einen ausgewählten Ordner kennt.
function withImap(cfg, fn) {
  const k = poolKey(cfg);
  let e = pool.get(k);
  if (!e) { e = { client: null, queue: Promise.resolve(), timer: null }; pool.set(k, e); }
  const run = async () => {
    clearTimeout(e.timer);
    try {
      if (!e.client || !e.client.usable) {
        try { e.client?.close(); } catch {}
        e.client = makeClient(cfg);
        e.client.on('error', () => {});
        await e.client.connect();
      }
      return await fn(e.client);
    } finally {
      e.timer = setTimeout(() => {
        if (pool.get(k) === e) pool.delete(k);
        e.client?.logout().catch(() => {});
      }, IDLE_MS);
    }
  };
  const p = e.queue.then(run, run);
  e.queue = p.catch(() => {});
  return p;
}

// ---------- Fehler einheitlich melden ----------
function errText(e) {
  if (e?.errors?.length) return e.errors.map((x) => `${x.code || ''} ${x.address || ''}:${x.port || ''} ${x.message || ''}`.trim()).join('; ');
  return e?.responseText || e?.message || e?.code || String(e);
}
// code: invalid = Token ungültig, auth = Anmeldung abgelehnt, imap = Server lehnt Befehl ab, conn = Verbindungsproblem
function errCode(e) {
  if (e.code === 'invalid') return 'invalid';
  if (e.authenticationFailed) return 'auth';
  if (e.responseStatus === 'NO' || e.responseStatus === 'BAD' || e.i18n) return 'imap';
  return 'conn';
}
const wrap = (fn) => (req, res) => fn(req, res).catch((e) => {
  const code = errCode(e);
  console.error(req.method, req.path, code, errText(e));
  const status = e.status || { invalid: 400, auth: 422, imap: 400, conn: 502 }[code];
  res.status(status).json({ error: e.i18n ? tr(langOf(req), e.i18n) : errText(e), code });
});

// ---------- Konfiguration & Verbinden ----------
app.get('/api/config', (req, res) => res.json({ remember: !!APP_SECRET }));

// Testet die Zugangsdaten und gibt einen Token zurück. Der Server merkt sich nichts.
app.post('/api/connect', wrap(async (req, res) => {
  const b = req.body || {};
  const cfg = Object.fromEntries(CFG_FIELDS.filter((k) => b[k] !== undefined).map((k) => [k, b[k]]));
  if (!cfg.host || !cfg.user || !cfg.pass) throw Object.assign(new Error('required'), { status: 400, i18n: 'required' });
  await withImap(cfg, async () => {});
  res.json({ token: seal(cfg) });
}));

// ---------- Ordner & Nachrichten ----------
async function listFolders(c) {
  const list = await c.list({ statusQuery: { messages: true } });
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

app.post('/api/folders', wrap(async (req, res) => {
  res.json(await withImap(cfgOf(req.body.token), listFolders));
}));

app.post('/api/messages', wrap(async (req, res) => {
  const { token, folder } = req.body;
  const limit = Math.min(Number(req.body.limit) || 500, 5000);
  res.json(await withImap(cfgOf(token), async (c) => {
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
  }));
}));

async function fetchSource(cfg, folder, uid) {
  return withImap(cfg, async (c) => {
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
app.post('/api/message', wrap(async (req, res) => {
  const { token, folder, uid } = req.body;
  const p = await simpleParser(await fetchSource(cfgOf(token), folder, uid));
  let html = p.html || null;
  // cid:-Bilder inline als data:-URL einsetzen
  if (html) {
    for (const att of p.attachments || []) {
      if (att.contentId) {
        const cid = att.contentId.replace(/[<>]/g, '');
        html = html.split(`cid:${cid}`).join(`data:${att.contentType};base64,${att.content.toString('base64')}`);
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

// ---------- Downloads (POST, damit der Token nicht in URLs und Logs landet) ----------
app.post('/api/raw', wrap(async (req, res) => {
  const { token, folder, uid } = req.body;
  const src = await fetchSource(cfgOf(token), folder, uid);
  const p = await simpleParser(src, { skipHtmlToText: true, skipTextToHtml: true });
  res.set('Content-Type', 'message/rfc822');
  res.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(safeName(p.subject) + '.eml')}`);
  res.send(src);
}));

app.post('/api/attachment', wrap(async (req, res) => {
  const { token, folder, uid, idx } = req.body;
  const p = await simpleParser(await fetchSource(cfgOf(token), folder, uid));
  const att = p.attachments?.[Number(idx)];
  if (!att) throw Object.assign(new Error('att_not_found'), { status: 404, i18n: 'att_not_found' });
  res.set('Content-Type', att.contentType || 'application/octet-stream');
  res.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(att.filename || `anhang-${idx}`)}`);
  res.send(att.content);
}));

// ---------- Sync-Bausteine (die Schleife selbst läuft im Browser) ----------

// Schlüssel zur Dublettenerkennung: die Message-ID.
// Fehlt sie, ein Hash aus Kopfdaten, die beim Kopieren gleich bleiben (Datum, Betreff, Absender, Empfänger).
// Bewusst NICHT die Größe: Manche Server (z. B. Mail.ru) melden eine andere Größe, als das Ziel nach dem
// Speichern meldet. Dann würde die Mail nie wiedererkannt und bei jedem Lauf erneut kopiert.
const addrs = (list) => (list || []).map((a) => (a.address || a.name || '').toLowerCase()).sort().join(',');
function msgIdOf(msgIdHeader, envelope) {
  const m = /message-id:\s*(<[^>]+>|\S+)/i.exec(msgIdHeader || '');
  return (m ? m[1] : envelope?.messageId || '').trim().toLowerCase();
}
function keyFor(msgIdHeader, envelope) {
  const id = msgIdOf(msgIdHeader, envelope);
  if (id) return 'mid:' + id;
  const d = envelope?.date ? new Date(envelope.date).toISOString() : '';
  const raw = `${d}|${envelope?.subject || ''}|${addrs(envelope?.from)}|${addrs(envelope?.to)}`;
  return 'h:' + crypto.createHash('sha1').update(raw).digest('hex');
}

// Index eines Ordners: Schlüssel -> [UIDs] (mehrere bei gleicher Message-ID) und Größe je UID
async function folderIndex(c, folder) {
  const keys = new Map(), sizes = new Map(), meta = new Map();
  const lock = await c.getMailboxLock(folder, { readOnly: true });
  try {
    if (!c.mailbox.exists) return { keys, sizes, meta };
    for await (const m of c.fetch('1:*', { uid: true, envelope: true, size: true, headers: ['message-id'] })) {
      const k = keyFor(m.headers?.toString(), m.envelope);
      if (!keys.has(k)) keys.set(k, []);
      keys.get(k).push(m.uid);
      sizes.set(m.uid, m.size || 0);
      // Kurzinfo, damit der Nutzer fehlende Mails sehen kann
      meta.set(m.uid, [m.envelope?.subject || '', (m.envelope?.from || []).map((x) => x.name || x.address).join(', '), m.envelope?.date || null, !k.startsWith('mid:')]);
    }
  } finally { lock.release(); }
  return { keys, sizes, meta };
}

async function isSelectable(c, folder) {
  const f = (await c.list()).find((x) => x.path === folder);
  return !!f && !f.flags?.has('\\Noselect') && !f.flags?.has('\\NonExistent');
}

// Vergleich Quelle ↔ Ziel: was fehlt im Ziel? Gezählt pro Schlüssel (2× Quelle, 1× Ziel → 1 kopieren).
app.post('/api/diff', wrap(async (req, res) => {
  const { src, dst, from, to } = req.body;
  const onlyUids = Array.isArray(req.body.onlyUids) ? new Set(req.body.onlyUids.map(Number)) : null;
  const sCfg = cfgOf(src), dCfg = cfgOf(dst);
  const sIdx = await withImap(sCfg, (c) => folderIndex(c, from));
  const { dstSelectable, dIdx } = await withImap(dCfg, async (c) => {
    const sel = await isSelectable(c, to);
    return { dstSelectable: sel, dIdx: sel ? await folderIndex(c, to) : { keys: new Map(), sizes: new Map() } };
  });
  const missing = []; let bytes = 0, present = 0;
  for (const [k, uids] of sIdx.keys) {
    const have = dIdx.keys.get(k)?.length || 0;
    uids.forEach((uid, i) => {
      if (onlyUids && !onlyUids.has(uid)) return;
      if (i < have) { present++; return; }
      const size = sIdx.sizes.get(uid) || 0;
      missing.push([uid, size, ...(sIdx.meta.get(uid) || [])]); bytes += size; // [uid, Größe, Betreff, Von, Datum, ohne Message-ID]
    });
  }
  res.json({ missing, bytes, present, srcCount: sIdx.sizes.size, dstCount: dIdx.sizes.size, dstSelectable });
}));

// Legt einen Zielordner an, falls er fehlt oder nur als Strukturordner (\Noselect) existiert.
app.post('/api/ensure-folder', wrap(async (req, res) => {
  const { token, folder } = req.body;
  const created = await withImap(cfgOf(token), async (c) => {
    if (await isSelectable(c, folder)) return false;
    await c.mailboxCreate(folder);
    try { await c.mailboxSubscribe(folder); } catch {}
    return true;
  });
  res.json({ created });
}));

// Kopiert ein Paket UIDs direkt Server → Server (der Mail-Inhalt geht nicht durch den Browser).
// Bricht eine Verbindung ab, kommt das Teilergebnis mit connLost zurück; der Browser wiederholt.
const MAX_BATCH = 100;
app.post('/api/copy-batch', wrap(async (req, res) => {
  const { src, dst, from, to } = req.body;
  const sCfg = cfgOf(src), dCfg = cfgOf(dst);
  if (poolKey(sCfg) === poolKey(dCfg)) throw Object.assign(new Error('same_account'), { status: 400, i18n: 'same_account' });
  const uids = (req.body.uids || []).slice(0, MAX_BATCH).map(Number);
  const out = { copied: [], failed: [], bytes: 0, connLost: false, connError: '' };
  await withImap(sCfg, (sc) => withImap(dCfg, async (dc) => {
    const lock = await sc.getMailboxLock(from, { readOnly: true });
    try {
      for (const uid of uids) {
        try {
          const m = await sc.fetchOne(String(uid), { source: true, flags: true, internalDate: true }, { uid: true });
          if (!m) continue; // in der Quelle inzwischen gelöscht
          const flags = [...(m.flags || [])].filter((f) => f !== '\\Recent');
          await dc.append(to, m.source, flags, m.internalDate);
          out.copied.push(uid); out.bytes += m.source.length;
        } catch (e) {
          if (!sc.usable || !dc.usable) { out.connLost = true; out.connError = errText(e); break; }
          out.failed.push({ uid, e: errText(e) });
        }
      }
    } finally { try { lock.release(); } catch {} }
  }));
  res.json(out);
}));

app.listen(PORT, () => {
  console.log(`IMAP Commander läuft auf http://localhost:${PORT}`);
  if (!APP_SECRET) console.log('Hinweis: APP_SECRET fehlt – Verbindungen gelten nur bis zum nächsten Neustart, „Merken“ ist ausgeblendet.');
});
