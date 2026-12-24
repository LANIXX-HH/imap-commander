// IMAP Commander – Oberfläche (Vanilla JS, keine Build-Kette)

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtBytes = (b) => (b < 1048576 ? `${Math.ceil(b / 1024)} KB` : b < 1073741824 ? `${(b / 1048576).toFixed(1)} MB` : `${(b / 1073741824).toFixed(2)} GB`);
const fmtSize = (n) => n == null ? '' : n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' K' : (n / 1048576).toFixed(1) + ' M';
const fmtDate = (d) => d ? new Date(d).toLocaleString(t('locale'), { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';

// Ohne body: GET. Mit body: POST mit JSON. Fehler tragen code: invalid | auth | imap | conn.
async function api(url, body) {
  const opts = body === undefined
    ? { headers: { 'X-Lang': LANG } }
    : { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Lang': LANG }, body: JSON.stringify(body) };
  let r;
  try { r = await fetch(url, opts); } catch (e) { throw Object.assign(new Error(e.message), { code: 'conn' }); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || r.statusText), { code: j.code || 'conn', status: r.status });
  return j;
}

// Download per POST (der Token soll nicht in URLs stehen)
async function downloadPost(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Lang': LANG }, body: JSON.stringify(body) });
  if (!r.ok) { const j = await r.json().catch(() => ({})); return alert(j.error || r.statusText); }
  const cd = r.headers.get('Content-Disposition') || '';
  const name = decodeURIComponent((/filename\*=UTF-8''([^;]+)/.exec(cd) || [])[1] || 'download');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await r.blob()); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

// ---------- Postfächer leben nur im Browser ----------
// sessionStorage: dieser Tab (übersteht Neuladen). localStorage: nur Postfächer mit „merken“ (dieses Gerät).
// Gespeichert wird nur der verschlüsselte Token; den Schlüssel kennt nur der Server.
const store = {
  get(area, k) { try { return JSON.parse(area.getItem(k) || '[]'); } catch { return []; } },
  set(area, k, v) { try { area.setItem(k, JSON.stringify(v)); } catch {} },
};
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now());
const sameBox = (a, b) => a.host === b.host && a.user === b.user && String(a.port || '') === String(b.port || '');
const accById = (id) => accounts.find((a) => a.id === id);
const tok = (id) => accById(id)?.token;

function loadAccounts() {
  const list = store.get(sessionStorage, 'ic_accounts');
  for (const e of store.get(localStorage, 'ic_saved')) {
    if (!list.some((a) => sameBox(a, e))) list.push({ ...e, id: e.id || newId(), remember: true });
  }
  accounts = list;
}
function persistAccounts() {
  store.set(sessionStorage, 'ic_accounts', accounts);
  store.set(localStorage, 'ic_saved', accounts.filter((a) => a.remember));
  store.set(sessionStorage, 'ic_panels', panels.map((p) => p.accountId));
}
// Token ungültig (z. B. Server-Schlüssel geändert): Postfach entfernen, Hinweis im Panel
function dropInvalid(id) {
  const a = accById(id);
  accounts = accounts.filter((x) => x.id !== id);
  panels.forEach((p) => { if (p.accountId === id) { p.accountId = ''; p.restoreError = t('acc_invalid', { label: a?.label || '' }); render(p); } });
  persistAccounts(); fillAccountSelects(); renderSteps();
}

let accounts = [];
let active = 0;
let quickView = false;
const panels = [0, 1].map((i) => ({ i, el: $('#panel-' + i), accountId: '', folders: [], folder: '', entries: [], cursor: 0, marked: new Set(), total: 0 }));
const other = () => panels[1 - active];
const cur = () => panels[active];
const anyDialogOpen = () => !!document.querySelector('dialog[open]');

// ---------- Panel-Aufbau ----------
function buildPanel(p) {
  p.el.innerHTML = `
    <div class="panel-role">${t(p.i === 0 ? 'panel_old' : 'panel_new')}</div>
    <div class="panel-head"><select class="acc"></select></div>
    <div class="pathbar"></div>
    <div class="list" tabindex="0"></div>
    <div class="status"></div>`;
  p.sel = $('.acc', p.el); p.path = $('.pathbar', p.el); p.list = $('.list', p.el); p.status = $('.status', p.el);
  p.sel.onchange = () => { p.accountId = p.sel.value; p.folder = ''; p.opened = false; persistAccounts(); loadFolders(p); renderSteps(); };
  p.el.addEventListener('mousedown', () => setActive(p.i));
}

function fillAccountSelects() {
  for (const p of panels) {
    p.sel.innerHTML = `<option value="">${t('choose_account')}</option>` + accounts.map((a) => `<option value="${a.id}">${esc(a.label)}</option>`).join('');
    p.sel.value = p.accountId;
  }
}

function setActive(i) {
  if (quickView && i !== active) return; // im Quick View bleibt das Quell-Panel aktiv
  active = i;
  panels.forEach((p) => p.el.classList.toggle('active', p.i === active));
  cur().list.focus({ preventScroll: true });
}

async function loadFolders(p) {
  p.folders = []; p.entries = []; p.marked.clear();
  if (!p.accountId) { render(p); return; }
  p.status.textContent = t('loading_folders');
  try { p.folders = await api('/api/folders', { token: tok(p.accountId) }); }
  catch (e) { if (e.code === 'invalid') return dropInvalid(p.accountId); p.status.textContent = t('error') + ': ' + e.message; return; }
  // Beim ersten Öffnen direkt den Posteingang zeigen (einfacher für Einsteiger)
  if (p.folder === '' && !p.opened) { p.opened = true; const inbox = p.folders.find((f) => f.path.toUpperCase() === 'INBOX'); if (inbox) p.folder = inbox.path; }
  await openFolder(p, p.folder);
}

const folderInfo = (p, path) => p.folders.find((f) => f.path === path);

async function openFolder(p, path, focusName) {
  p.folder = path; p.marked.clear(); p.cursor = 0;
  const f = folderInfo(p, path);
  const dirs = p.folders.filter((x) => x.parent === path && x.path !== path);
  const entries = [];
  if (path !== '') entries.push({ type: 'up', name: '..' });
  for (const d of dirs) entries.push({ type: 'dir', name: d.name, path: d.path, count: d.messages });
  p.entries = entries; p.total = 0;
  render(p);
  if (f && !f.noselect) {
    p.status.textContent = t('loading_msgs');
    try {
      const r = await api('/api/messages', { token: tok(p.accountId), folder: path });
      p.total = r.total;
      for (const m of r.messages) p.entries.push({ type: 'msg', ...m });
    } catch (e) { p.status.textContent = t('error') + ': ' + e.message; }
  }
  if (focusName) { const k = p.entries.findIndex((e) => e.path === focusName); if (k >= 0) p.cursor = k; }
  render(p);
}

function render(p) {
  $('.panel-role', p.el).innerHTML = t(p.i === 0 ? 'panel_old' : 'panel_new');
  p.path.textContent = p.accountId ? `${accounts.find((a) => a.id === p.accountId)?.label || ''}:/${p.folder}` : '';
  if (quickView && p === other()) return renderQuick();
  if (!p.accountId) {
    p.list.innerHTML = `<div class="empty">
      <div class="empty-title">${t(p.i === 0 ? 'empty_old_title' : 'empty_new_title')}</div>
      <p>${t(p.i === 0 ? 'empty_old_text' : 'empty_new_text')}</p>
      <button class="primary" type="button">${t(p.i === 0 ? 'connect_old' : 'connect_new')}</button>
      <p><a href="#" data-guide>${t('how_works')}</a></p></div>`;
    $('button', p.list).onclick = () => openAccounts(p.i);
    if (p.restoreError) $('.empty', p.list).insertAdjacentHTML('afterbegin', `<p class="err">${esc(p.restoreError)}</p>`);
    $('[data-guide]', p.list).onclick = (e) => { e.preventDefault(); openGuide(); };
    updateStatus(p);
    return;
  }
  const rows = p.entries.map((e, k) => {
    const cls = [e.type === 'msg' ? (e.seen ? '' : 'unseen') : 'dir', p.marked.has(e.uid) ? 'marked' : '', k === p.cursor ? 'cursor' : ''].join(' ');
    if (e.type === 'msg') return `<tr data-k="${k}" class="${cls}"><td class="c-name" title="${esc(e.subject)}">${e.flagged ? '★ ' : ''}${esc(e.subject)}</td><td class="c-from">${esc(e.from)}</td><td class="c-date">${fmtDate(e.date)}</td><td class="c-size">${fmtSize(e.size)}</td></tr>`;
    return `<tr data-k="${k}" class="${cls}"><td class="c-name">${esc(e.name)}</td><td class="c-from"></td><td class="c-date"></td><td class="c-size">${e.type === 'dir' ? '&lt;DIR&gt;' : ''}</td></tr>`;
  }).join('');
  p.list.innerHTML = `<table class="files"><thead><tr><th class="c-name">${t('th_name')}</th><th class="c-from">${t('th_from')}</th><th class="c-date">${t('th_date')}</th><th class="c-size">${t('th_size')}</th></tr></thead><tbody>${rows}</tbody></table>`;
  p.list.querySelectorAll('tbody tr').forEach((tr) => {
    tr.onclick = (ev) => { setActive(p.i); const k = +tr.dataset.k; if (ev.ctrlKey || ev.metaKey) toggleMark(p, k); moveCursor(p, k); };
    tr.ondblclick = () => enter(p);
  });
  updateStatus(p);
  scrollToCursor(p);
}

function updateStatus(p) {
  if (!p.accountId) { p.status.textContent = t('not_connected'); return; }
  const msgs = p.entries.filter((e) => e.type === 'msg');
  const sel = msgs.filter((e) => p.marked.has(e.uid));
  const shown = msgs.length < p.total ? t('status_newest', { n: msgs.length, m: p.total }) : '';
  p.status.textContent = t('status_marked', { sel: sel.length, total: msgs.length, size: fmtSize(sel.reduce((s, e) => s + e.size, 0)) }) + shown;
}

function moveCursor(p, k) {
  if (!p.entries.length) return;
  k = Math.max(0, Math.min(p.entries.length - 1, k));
  p.list.querySelector(`tr[data-k="${p.cursor}"]`)?.classList.remove('cursor');
  p.cursor = k;
  p.list.querySelector(`tr[data-k="${k}"]`)?.classList.add('cursor');
  scrollToCursor(p);
  if (quickView && p === cur()) scheduleQuick();
}
function scrollToCursor(p) { p.list.querySelector(`tr[data-k="${p.cursor}"]`)?.scrollIntoView({ block: 'nearest' }); }

function toggleMark(p, k) {
  const e = p.entries[k];
  if (!e || e.type !== 'msg') return;
  p.marked.has(e.uid) ? p.marked.delete(e.uid) : p.marked.add(e.uid);
  p.list.querySelector(`tr[data-k="${k}"]`)?.classList.toggle('marked', p.marked.has(e.uid));
  updateStatus(p);
}

function enter(p) {
  const e = p.entries[p.cursor];
  if (!e) return;
  if (e.type === 'up') { const f = folderInfo(p, p.folder); openFolder(p, f?.parent || '', p.folder); }
  else if (e.type === 'dir') openFolder(p, e.path);
  else openView();
}

function selectedUids(p) {
  if (p.marked.size) return [...p.marked];
  const e = p.entries[p.cursor];
  return e?.type === 'msg' ? [e.uid] : [];
}

// ---------- Mail-Vorschau ----------
async function renderMail(container, accId, folder, uid) {
  container.innerHTML = `<div class="mailhead">${t('loading')}</div>`;
  let m;
  const token = tok(accId);
  try { m = await api('/api/message', { token, folder, uid }); }
  catch (e) { container.innerHTML = `<div class="mailhead err">${esc(e.message)}</div>`; return; }
  const atts = m.attachments.filter((a) => !a.inline);
  container.innerHTML = `
    <div class="mailhead">
      <div class="subj">${esc(m.subject)}</div>
      <div><b>${t('m_from')}:</b> ${esc(m.from)}</div><div><b>${t('m_to')}:</b> ${esc(m.to)}</div>
      ${m.cc ? `<div><b>${t('m_cc')}:</b> ${esc(m.cc)}</div>` : ''}
      <div><b>${t('m_date')}:</b> ${fmtDate(m.date)} · <a href="#" data-raw>${t('m_eml')}</a></div>
    </div>
    ${atts.length ? `<div class="atts">📎 ${atts.map((a) => `<a href="#" data-att="${a.index}">${esc(a.filename)} (${fmtSize(a.size)})</a>`).join('')}</div>` : ''}
    <div class="tabs">
      ${m.html ? '<button data-t="html">HTML</button>' : ''}<button data-t="text">${t('tab_text')}</button><button data-t="hdr">${t('tab_hdr')}</button>
      ${m.html ? `<button data-t="img" title="${t('tab_img_title')}">${t('tab_img')}</button>` : ''}
    </div>
    <div class="mailbody" style="flex:1;display:flex;flex-direction:column;min-height:0"></div>`;
  $('[data-raw]', container).onclick = (ev) => { ev.preventDefault(); downloadPost('/api/raw', { token, folder, uid }); };
  container.querySelectorAll('[data-att]').forEach((a) => a.onclick = (ev) => { ev.preventDefault(); downloadPost('/api/attachment', { token, folder, uid, idx: a.dataset.att }); });
  const body = $('.mailbody', container);
  let remote = false;
  const show = (tab) => {
    container.querySelectorAll('.tabs button[data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    if (tab === 'html') {
      // Sandbox ohne Skripte; CSP blockiert externe Inhalte, solange nicht freigegeben
      const csp = `default-src 'none'; style-src 'unsafe-inline' ${remote ? 'https: http:' : ''}; img-src data: ${remote ? 'https: http:' : ''}; font-src data:;`;
      const doc = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><base target="_blank"></head><body>${m.html}</body></html>`;
      body.innerHTML = '<iframe class="mailframe" sandbox="allow-popups allow-popups-to-escape-sandbox"></iframe>';
      $('iframe', body).srcdoc = doc;
    } else {
      body.innerHTML = `<pre class="mailtext">${esc(tab === 'hdr' ? m.headers : m.text)}</pre>`;
    }
  };
  container.querySelectorAll('.tabs button').forEach((b) => b.onclick = () => {
    if (b.dataset.t === 'img') { remote = true; b.remove(); show('html'); } else show(b.dataset.t);
  });
  show(m.html ? 'html' : 'text');
}

function openView() {
  const p = cur(); const e = p.entries[p.cursor];
  if (e?.type !== 'msg') return;
  $('#dlg-view').showModal();
  renderMail($('#view-body'), p.accountId, p.folder, e.uid);
}

let quickTimer;
function scheduleQuick() { clearTimeout(quickTimer); quickTimer = setTimeout(renderQuick, 150); }
function renderQuick() {
  const p = cur(), q = other();
  q.list.innerHTML = '<div class="quick"></div>';
  q.path.textContent = t('quick_view');
  const e = p.entries[p.cursor];
  if (e?.type === 'msg') renderMail($('.quick', q.list), p.accountId, p.folder, e.uid);
  else $('.quick', q.list).innerHTML = `<div class="mailhead">${t('no_mail_selected')}</div>`;
  q.status.textContent = t('quick_end');
}
function toggleQuick() {
  quickView = !quickView;
  if (quickView) renderQuick(); else render(other());
}

// ---------- Download (F9) ----------
function download() {
  const p = cur();
  const uids = selectedUids(p);
  if (!uids.length) return;
  if (uids.length > 20 && !confirm(t('confirm_download', { n: uids.length }))) return;
  (async () => { for (const uid of uids) { await downloadPost('/api/raw', { token: tok(p.accountId), folder: p.folder, uid }); await sleep(300); } })();
}

// ---------- Kopieren (F5) ----------
async function copySelected() {
  const p = cur(), t2 = other();
  const uids = selectedUids(p);
  if (!uids.length) return alert(t('alert_no_mail'));
  if (quickView) return alert(t('alert_quick_end'));
  const tf = folderInfo(t2, t2.folder);
  if (!t2.accountId || !tf || tf.noselect) return alert(t('alert_open_target'));
  if (!confirm(t('confirm_copy', { n: uids.length, to: t2.path.textContent }))) return;
  const src = accById(p.accountId), dst = accById(t2.accountId), from = p.folder, to = t2.folder;
  runJob(t('job_copy'), (job) => runSync(job, src, dst, [{ from, to }], { createFolders: true, onlyUids: uids }), () => loadFolders(t2));
}

// ---------- Job-Fortschritt (läuft komplett im Browser) ----------
let runningJob = null;
function runJob(title, fn, onEnd) {
  const d = $('#dlg-job');
  $('#job-title').textContent = title;
  $('#job-log').textContent = ''; $('#job-stats').textContent = ''; $('#job-summary').hidden = true; $('#job-summary').innerHTML = '';
  $('#job-bar').value = 0; $('#job-bar').max = 1;
  $('#job-keep').hidden = false;
  const job = {
    cancel: false, errLines: 0, summary: [],
    p: { total: 0, copied: 0, skipped: 0, errors: 0, bytesTotal: 0, bytesDone: 0 },
    log(key, vars) {
      const l = $('#job-log');
      l.textContent += `[${new Date().toLocaleTimeString(t('locale'))}] ${t('j_' + key, vars)}\n`;
      l.scrollTop = l.scrollHeight;
    },
    progress() {
      const s = this.p;
      $('#job-bar').max = Math.max(1, s.total); $('#job-bar').value = s.copied;
      $('#job-stats').textContent = t('job_stats', { ...s, sizeDone: fmtBytes(s.bytesDone), sizeTotal: fmtBytes(s.bytesTotal) });
    },
  };
  $('#job-cancel').disabled = false;
  $('#job-cancel').onclick = () => { job.cancel = true; $('#job-cancel').disabled = true; };
  d.showModal();
  runningJob = job;
  let wake = null;
  try { navigator.wakeLock?.request('screen').then((w) => { wake = w; }).catch(() => {}); } catch {}
  (async () => {
    try {
      await fn(job);
      const sm = job.summary;
      if (!(sm.length && sm.every((x) => x.status === 'dry'))) {
        job.log(job.cancel ? 'job_cancelled' : 'job_done', { ...job.p, ok: sm.filter((x) => x.status === 'ok').length, folders: sm.length });
      }
    } catch (e) {
      job.log('job_failed', { e: e.message });
    } finally {
      runningJob = null;
      try { wake?.release(); } catch {}
      $('#job-cancel').disabled = true; $('#job-keep').hidden = true;
      job.progress();
      renderSummary(job.summary);
      onEnd?.();
    }
  })();
}
// Warnung beim Schließen des Tabs, solange ein Sync läuft
window.addEventListener('beforeunload', (e) => { if (runningJob) { e.preventDefault(); e.returnValue = ''; } });

// ---------- Sync-Kern nach dem rsync-Prinzip (im Browser) ----------
// Kein gespeicherter Zustand: Jeder Durchgang vergleicht Quelle und Ziel neu und kopiert nur, was fehlt.
// Der Server führt nur einzelne Aufträge aus (vergleichen, Ordner anlegen, Paket kopieren).
const MAX_ROUNDS = 3;      // Kopier-Durchgänge pro Ordner (danach folgt immer ein abschließender Vergleich)
const MAX_CONN_FAILS = 4;  // Verbindungsabbrüche pro Ordner, bevor er als fehlgeschlagen gilt
const MAX_ERR_LINES = 30;  // Einzelfehler im Log, danach nur noch gezählt
const BATCH = 25;          // Mails pro Kopierauftrag an den Server
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isConnErr = (e) => !e.code || e.code === 'conn';

// Gmail-Tageslimits per IMAP: 2500 MB Download, 500 MB Upload (mit Sicherheitsabstand).
// Gezählt wird in diesem Browser – eine Schätzung, kein exakter Wert von Google.
const GMAIL_LIMIT = { down: 2400 * 1048576, up: 480 * 1048576 };
const isGmail = (a) => /(^|\.)(gmail|googlemail)\.com$/i.test(a.host || '');
const gKey = (dir, a) => `ic_gmail|${dir}|${a.host}|${a.user}|${new Date().toISOString().slice(0, 10)}`;
const gUsed = (dir, a) => { try { return Number(localStorage.getItem(gKey(dir, a))) || 0; } catch { return 0; } };
const gAdd = (dir, a, n) => { try { localStorage.setItem(gKey(dir, a), String(gUsed(dir, a) + n)); } catch {} };
class QuotaStop extends Error { constructor(dir) { super('quota ' + dir); this.dir = dir; } }

async function copyAll(job, src, dst, from, to, missing, res) {
  const gS = isGmail(src), gD = isGmail(dst);
  for (let i = 0; i < missing.length && !job.cancel; i += BATCH) {
    const batch = missing.slice(i, i + BATCH);
    const size = batch.reduce((s, [, b]) => s + b, 0);
    if (gS && gUsed('down', src) + size > GMAIL_LIMIT.down) throw new QuotaStop('down');
    if (gD && gUsed('up', dst) + size > GMAIL_LIMIT.up) throw new QuotaStop('up');
    const r = await api('/api/copy-batch', { src: src.token, dst: dst.token, from, to, uids: batch.map(([uid]) => uid) });
    if (gS) gAdd('down', src, r.bytes);
    if (gD) gAdd('up', dst, r.bytes);
    job.p.copied += r.copied.length; job.p.bytesDone += r.bytes; res.copied += r.copied.length;
    for (const f of r.failed) {
      job.p.errors++;
      res.reason = f.e; res.roundFailed = (res.roundFailed || 0) + 1; // letzter Einzelfehler: Grund, falls am Ende Mails fehlen
      if (job.errLines < MAX_ERR_LINES) job.log('uid_err', { uid: f.uid, from, e: f.e });
      else if (job.errLines === MAX_ERR_LINES) job.log('err_quiet');
      job.errLines++;
    }
    job.progress();
    if (r.connLost) throw Object.assign(new Error(r.connError || 'connection lost'), { code: 'conn' });
  }
}

// Ein Ordner: vergleichen → kopieren → vergleichen, bis nichts mehr fehlt oder kein Fortschritt mehr
async function syncFolder(job, src, dst, { from, to }, opts) {
  const res = { from, to, status: 'ok', missing: 0, copied: 0, bytes: 0 };
  let lastMissing = Infinity, connFails = 0, first = true, copyRounds = 0;
  job.log('analyse', { from, to });
  while (!job.cancel) {
    try {
      const d = await api('/api/diff', { src: src.token, dst: dst.token, from, to, onlyUids: opts.onlyUids });
      if (!d.dstSelectable && !opts.createFolders) { job.log('missing_skip', { to }); res.status = 'skipped'; return res; }
      res.missing = d.missing.length;
      if (first) {
        first = false; res.bytes = d.bytes;
        job.p.total += d.missing.length; job.p.skipped += d.present; job.p.bytesTotal += d.bytes;
        job.log('counts', { s: d.srcCount, d: d.dstCount, m: d.missing.length, size: fmtBytes(d.bytes) });
        job.progress();
      }
      if (opts.dryRun) { res.status = 'dry'; return res; }
      if (!d.dstSelectable) { // auch leere Ordner anlegen
        const r = await api('/api/ensure-folder', { token: dst.token, folder: to });
        if (r.created) job.log('create_folder', { folder: to });
      }
      if (!d.missing.length) { res.status = 'ok'; return res; }
      if (copyRounds >= MAX_ROUNDS || d.missing.length >= lastMissing) {
        res.status = 'incomplete'; job.log('incomplete', { from, to, m: d.missing.length });
        res.missingList = d.missing.slice(0, 200); res.srcId = src.id;
        // Kopiert ohne Fehler, aber trotzdem „fehlend“: Das Ziel erkennt die Mails nicht wieder
        if (copyRounds > 0 && !res.roundFailed) { res.reason = t('reason_unrecognized'); res.unrecognized = true; }
        return res;
      }
      if (copyRounds > 0) { job.log('retry_round', { from, m: d.missing.length }); job.p.total += d.missing.length; job.p.bytesTotal += d.bytes; }
      lastMissing = d.missing.length; copyRounds++; res.roundFailed = 0;
      await copyAll(job, src, dst, from, to, d.missing, res);
    } catch (e) {
      if (e instanceof QuotaStop || e.code === 'auth' || e.code === 'invalid') throw e;
      if (!isConnErr(e)) { // Server hat klar abgelehnt (z. B. Ordner unbekannt) – Wiederholen hilft nicht
        job.log('folder_err', { from, to, e: e.message }); res.status = 'failed'; res.reason = e.message; return res;
      }
      connFails++;
      if (connFails >= MAX_CONN_FAILS) { job.log('folder_err', { from, to, e: e.message }); res.status = 'failed'; res.connLost = true; res.reason = e.message; return res; }
      job.log('conn_lost', { from, e: e.message, n: connFails, max: MAX_CONN_FAILS - 1 });
      await sleep(5000 * 2 ** (connFails - 1)); // 5 s, 10 s, 20 s
    }
  }
  res.status = 'cancelled';
  return res;
}

async function runSync(job, src, dst, pairs, opts) {
  let stop = null, failedInRow = 0;
  for (const pair of pairs) {
    if (job.cancel || stop) { job.summary.push({ ...pair, status: job.cancel ? 'cancelled' : 'pending' }); continue; }
    try {
      const r = await syncFolder(job, src, dst, pair, opts);
      job.summary.push(r);
      // Zwei Ordner hintereinander wegen Verbindungsproblemen gescheitert → anhalten statt weiter warten
      failedInRow = r.connLost ? failedInRow + 1 : 0;
      if (failedInRow >= 2) { stop = 'conn'; job.log('abort_conn'); }
    } catch (e) {
      if (!(e instanceof QuotaStop)) throw e;
      stop = 'quota';
      job.log(e.dir === 'down' ? 'quota_down' : 'quota_up');
      job.summary.push({ ...pair, status: 'quota' });
    }
  }
  if (opts.dryRun) {
    const b = job.p.bytesTotal;
    job.log('dry_total', { m: job.p.total, size: fmtBytes(b) });
    const days = Math.max(isGmail(src) ? Math.ceil(b / GMAIL_LIMIT.down) : 0, isGmail(dst) ? Math.ceil(b / GMAIL_LIMIT.up) : 0);
    if (days > 1) job.log('gmail_days', { days });
    job.log('dry_done');
  }
}

// ---------- Konten ----------
async function refreshAccounts() {
  fillAccountSelects();
  const rows = accounts.map((a) => `<li><span>${esc(a.label)} <small>(${esc(a.user)} @ ${esc(a.host)}${a.remember ? ' · ' + t('acc_saved') : ''})</small></span><button data-del="${a.id}">${t('acc_remove')}</button></li>`);
  $('#account-list').innerHTML = rows.length ? rows.join('') : `<li>${t('acc_none')}</li>`;
  $('#account-list').querySelectorAll('[data-del]').forEach((b) => b.onclick = () => {
    accounts = accounts.filter((x) => x.id !== b.dataset.del);
    panels.forEach((p) => { if (p.accountId === b.dataset.del) { p.accountId = ''; loadFolders(p); } });
    persistAccounts(); refreshAccounts(); renderSteps();
  });
}

$('#account-form').onsubmit = async (ev) => {
  ev.preventDefault();
  const f = ev.target, btn = $('button[type=submit]', f);
  const body = Object.fromEntries(new FormData(f));
  body.secure = f.secure.checked; body.rejectUnauthorized = f.rejectUnauthorized.checked; body.remember = f.remember.checked;
  const role = Number(body.role || 0);
  const prov = PROVIDERS.find((x) => x.id === body.provider);
  if (!body.label) body.label = `${t(role === 0 ? 'label_old' : 'label_new')} · ${prov && prov.id !== 'other' ? prov.name.split(' (')[0] + ' · ' : ''}${body.user}`;
  if (!body.host) { $('#account-err').textContent = t('err_host'); $('#srv').open = true; return; }
  $('#account-err').textContent = ''; btn.disabled = true; btn.textContent = t('btn_connecting');
  try {
    const r = await api('/api/connect', body);
    const acc = { id: newId(), token: r.token, label: body.label, host: body.host, user: body.user, port: String(body.port || ''), role, remember: canRemember && !!body.remember };
    const old = accounts.find((a) => sameBox(a, acc));
    if (old) acc.id = old.id; // gleiches Postfach: Eintrag ersetzen
    accounts = [...accounts.filter((a) => !sameBox(a, acc)), acc];
    f.reset(); setProvider('');
    const tp = panels[role];
    tp.restoreError = ''; tp.accountId = acc.id; tp.folder = ''; tp.opened = false;
    persistAccounts(); await refreshAccounts();
    loadFolders(tp);
    renderSteps();
    $('#dlg-accounts').close();
  } catch (e) { $('#account-err').textContent = e.message; }
  btn.disabled = false; btn.textContent = t('btn_connect');
};
$('#account-form').secure.onchange = (e) => { $('#account-form').port.value = e.target.checked ? 993 : 143; };

// ---------- Anbieter-Voreinstellungen ----------
function fillProviders() {
  const v = $('#provider').value;
  $('#provider').innerHTML = `<option value="">${t('provider_choose')}</option>` + PROVIDERS.map((x) => `<option value="${x.id}">${esc(providerName(x))}</option>`).join('');
  $('#provider').value = v;
}
fillProviders();
function setProvider(id) {
  const f = $('#account-form'), prov = PROVIDERS.find((x) => x.id === id);
  f.provider.value = id || '';
  const h = $('#provider-hint');
  updatePwLabel(prov);
  if (!prov) { h.hidden = true; return; }
  if (prov.host) { f.host.value = prov.host; f.port.value = 993; f.secure.checked = true; }
  else if (prov.id === 'other') { f.host.value = ''; }
  $('#srv').open = prov.id === 'other';
  h.innerHTML = providerHint(prov); h.hidden = !providerHint(prov); h.classList.toggle('warn', !!prov.warn);
}
// Beschriftung des Passwortfelds je nach Anbieter, z. B. „Passwort für externe Anwendungen“ bei Mail.ru
function updatePwLabel(prov) { $('#account-form [data-i18n="f_pass"]').textContent = t(prov?.pw || 'f_pass'); }
$('#provider').onchange = (e) => setProvider(e.target.value);
$('#account-form').user.addEventListener('input', (e) => { const p = providerByEmail(e.target.value); if (p) setProvider(p.id); });

function openAccounts(role) {
  refreshAccounts();
  const r = role ?? (panels[0].accountId ? (panels[1].accountId ? 0 : 1) : 0);
  $('#account-form').querySelector(`input[name=role][value="${r}"]`).checked = true;
  $('#account-err').textContent = '';
  $('#dlg-accounts').showModal();
  $('#account-form').user.focus();
}

// ---------- Schritt-Leiste ----------
let migrated = false;
function renderSteps() {
  const s1 = !!panels[0].accountId, s2 = !!panels[1].accountId;
  const steps = [
    { n: 1, t: t('step1'), done: s1, go: () => openAccounts(0) },
    { n: 2, t: t('step2'), done: s2, go: () => openAccounts(1) },
    { n: 3, t: t('step3'), done: false, opt: true, go: () => openGuide() },
    { n: 4, t: t('step4'), done: migrated, go: () => openSync() },
  ];
  const next = !s1 ? steps[0] : !s2 ? steps[1] : steps[3];
  const el = $('#steps');
  el.innerHTML = steps.map((s) => `<button type="button" class="step ${s.done ? 'done' : ''} ${s === next ? 'next' : ''} ${s.opt ? 'opt' : ''}" data-n="${s.n}"><span class="num">${s.done ? '✓' : s.n}</span>${s.t}</button>`).join('<span class="sep"></span>')
    + `<button type="button" class="primary next-btn">${next === steps[3] ? t(migrated ? 'next_again' : 'next_migrate') : next.t}</button>`;
  el.querySelectorAll('.step').forEach((b) => b.onclick = () => steps[b.dataset.n - 1].go());
  $('.next-btn', el).onclick = () => next.go();
}

// ---------- Anleitung ----------
function openGuide() { $('#dlg-guide').showModal(); try { localStorage.setItem('ic_guide_seen', '1'); } catch {} }
$('#guide-start').onclick = () => { $('#dlg-guide').close(); if (panels[0].accountId && panels[1].accountId) openSync(); else openAccounts(); };

let canRemember = false;

// Gmail-Sammelordner (Alle Nachrichten, Markiert, Wichtig, Spam) enthalten Kopien → standardmäßig nicht syncen
const isVirtual = (f) => ['\\All', '\\Flagged', '\\Important', '\\Junk'].includes(f.specialUse) || (f.flags || []).some((x) => x === '\\All' || x === '\\Important');

function renderSummary(list) {
  const box = $('#job-summary');
  const label = (x) => t(x.status === 'dry' && !x.missing ? 'st_dry_none' : x.unrecognized ? 'st_unrecognized' : 'st_' + x.status, { m: x.missing, size: fmtBytes(x.bytes || 0) });
  const missingHtml = (x, k) => !x.missingList?.length ? '' : `<tr class="miss"><td colspan="2"><details><summary>${t('missing_show', { n: x.missing })}</summary>
    <p class="hint">${t('missing_hint')}</p><table>${x.missingList.map(([uid, size, subj, from, date, noId], i) =>
      `<tr><td>${fmtDate(date)}</td><td>${esc(from || '')}</td><td>${esc(subj || '')}${noId ? ` <small>(${t('no_msgid')})</small>` : ''}</td><td>${fmtBytes(size || 0)}</td><td><a href="#" data-dl="${k}:${i}">⤓ .eml</a></td></tr>`).join('')}</table></details></td></tr>`;
  box.innerHTML = `<b>${t('sum_title')}</b><table>${list.map((x, k) => `<tr class="st-${x.status === 'dry' && !x.missing ? 'ok' : x.status}"><td>${esc(x.from)} → ${esc(x.to)}</td><td>${esc(label(x))}${x.reason && x.status !== 'ok' ? `<div class="reason" title="${esc(x.reason)}">${t('reason')}: ${esc(x.reason.length > 220 ? x.reason.slice(0, 220) + '…' : x.reason)}</div>` : ''}</td></tr>${missingHtml(x, k)}`).join('')}</table>`;
  box.querySelectorAll('[data-dl]').forEach((a) => a.onclick = (ev) => {
    ev.preventDefault();
    const [k, i] = a.dataset.dl.split(':').map(Number), x = list[k];
    downloadPost('/api/raw', { token: tok(x.srcId), folder: x.from, uid: x.missingList[i][0] });
  });
  box.hidden = !list.length;
}

// ---------- Sync / Mapping ----------
let syncSrc = [], syncDst = [];
function openSync() {
  const opts = '<option value="">—</option>' + accounts.map((a) => `<option value="${a.id}">${esc(a.label)}</option>`).join('');
  $('#sync-src').innerHTML = opts; $('#sync-dst').innerHTML = opts;
  $('#sync-src').value = panels[0].accountId; $('#sync-dst').value = panels[1].accountId;
  $('#map-table tbody').innerHTML = '';
  $('#dlg-sync').showModal();
  if ($('#sync-src').value && $('#sync-dst').value) loadSyncFolders();
}
$('#sync-swap').onclick = () => { const a = $('#sync-src').value; $('#sync-src').value = $('#sync-dst').value; $('#sync-dst').value = a; loadSyncFolders(); };
$('#sync-load').onclick = () => loadSyncFolders();
$('#sync-auto').onclick = () => autoMap();

async function loadSyncFolders() {
  const s = $('#sync-src').value, d = $('#sync-dst').value;
  if (!s || !d) return alert(t('alert_choose_src_dst'));
  if (s === d) return alert(t('alert_same'));
  $('#map-table tbody').innerHTML = `<tr><td colspan="4">${t('loading')}</td></tr>`;
  try { [syncSrc, syncDst] = await Promise.all([api('/api/folders', { token: tok(s) }), api('/api/folders', { token: tok(d) })]); }
  catch (e) { $('#map-table tbody').innerHTML = `<tr><td colspan="4" class="err">${esc(e.message)}</td></tr>`; return; }
  autoMap();
}

// Vorschlag: zuerst nach Sonderordner (\Sent, \Trash …), sonst gleicher Pfad mit Trennzeichen-Umrechnung
function suggest(f) {
  if (f.specialUse) {
    const m = syncDst.find((d) => d.specialUse === f.specialUse);
    if (m) return m.path;
  }
  if (f.path.toUpperCase() === 'INBOX') return syncDst.find((d) => d.path.toUpperCase() === 'INBOX')?.path || 'INBOX';
  const sd = f.delimiter || '/', dd = syncDst[0]?.delimiter || '/';
  // Server, die alles unter INBOX ablegen (z. B. „INBOX.Sent“), erkennen
  const srcPref = syncSrc.filter((x) => x.path.toUpperCase() !== 'INBOX').every((x) => x.path.toUpperCase().startsWith('INBOX' + sd));
  const dstOthers = syncDst.filter((x) => x.path.toUpperCase() !== 'INBOX');
  const dstPref = dstOthers.length > 0 && dstOthers.every((x) => x.path.toUpperCase().startsWith('INBOX' + dd));
  let parts = f.path.split(sd);
  if (srcPref && parts[0].toUpperCase() === 'INBOX') parts = parts.slice(1);
  if (dstPref) parts = ['INBOX', ...parts];
  const p = parts.join(dd);
  return syncDst.find((d) => d.path.toLowerCase() === p.toLowerCase())?.path || p;
}

function autoMap() {
  const tb = $('#map-table tbody');
  const dstOpts = syncDst.filter((d) => !d.noselect).map((d) => d.path);
  tb.innerHTML = syncSrc.filter((f) => !f.noselect).map((f, k) => {
    const s = suggest(f);
    const virt = isVirtual(f);
    const isNew = !dstOpts.includes(s);
    const opts = [`<option value="">${t('no_sync')}</option>`, ...dstOpts.map((d) => `<option ${d === s ? 'selected' : ''} value="${esc(d)}">${esc(d)}</option>`)];
    if (isNew) opts.push(`<option selected value="${esc(s)}">${t('new_prefix')}${esc(s)}</option>`);
    opts.push(`<option value="__custom">${t('other_new')}</option>`);
    return `<tr class="${isNew ? 'new' : ''}"><td><input type="checkbox" ${virt ? '' : 'checked'}></td><td data-from="${esc(f.path)}">${esc(f.path)}${f.specialUse ? ` <small>${esc(f.specialUse)}</small>` : ''}${virt ? `<br><small class="virt">${t('gmail_virtual')}</small>` : ''}</td><td>${f.messages ?? ''}</td><td><select>${opts.join('')}</select></td></tr>`;
  }).join('');
  tb.querySelectorAll('select').forEach((sel) => sel.onchange = () => {
    if (sel.value === '__custom') {
      const n = prompt(t('prompt_new_folder'));
      if (n) { const o = new Option(t('new_prefix') + n, n, true, true); sel.add(o, sel.options.length - 1); } else sel.value = '';
    }
    sel.closest('tr').classList.toggle('new', !!sel.value && !dstOpts.includes(sel.value));
  });
}
$('#map-all').onchange = (e) => $('#map-table tbody').querySelectorAll('input[type=checkbox]').forEach((c) => c.checked = e.target.checked);

$('#sync-start').onclick = async () => {
  const mapping = [...$('#map-table tbody').querySelectorAll('tr')]
    .filter((tr) => $('input', tr)?.checked && $('select', tr)?.value && $('select', tr).value !== '__custom')
    .map((tr) => ({ from: $('[data-from]', tr).dataset.from, to: $('select', tr).value }));
  if (!mapping.length) return alert(t('alert_no_folder'));
  const dry = $('#sync-dry').checked;
  if (!dry && !confirm(t('confirm_sync', { n: mapping.length }))) return;
  const src = accById($('#sync-src').value), dst = accById($('#sync-dst').value);
  const opts = { dryRun: dry, createFolders: $('#sync-create').checked };
  $('#dlg-sync').close();
  runJob(t(dry ? 'job_dry' : 'job_sync'), (job) => runSync(job, src, dst, mapping, opts),
    () => { if (!dry) { migrated = true; renderSteps(); } panels.forEach((p) => p.accountId === dst.id && loadFolders(p)); });
};

// ---------- Tastatur & Buttons ----------
document.querySelectorAll('[data-close]').forEach((b) => b.onclick = () => b.closest('dialog').close());

const actions = {
  accounts: () => openAccounts(), guide: openGuide,
  view: openView, quick: toggleQuick, copy: copySelected, download,
  refresh: () => loadFolders(cur()), sync: openSync,
};
document.querySelectorAll('.fkeys [data-act], .topbar [data-act]').forEach((b) => b.onclick = () => actions[b.dataset.act]());

document.addEventListener('keydown', (ev) => {
  if (anyDialogOpen()) return;
  const p = cur();
  const page = Math.max(1, Math.floor(p.list.clientHeight / 20) - 1);
  const keys = {
    ArrowDown: () => moveCursor(p, p.cursor + 1), ArrowUp: () => moveCursor(p, p.cursor - 1),
    PageDown: () => moveCursor(p, p.cursor + page), PageUp: () => moveCursor(p, p.cursor - page),
    Home: () => moveCursor(p, 0), End: () => moveCursor(p, p.entries.length - 1),
    Enter: () => enter(p), Backspace: () => { if (p.folder) { p.cursor = 0; enter(p); } },
    Tab: () => setActive(1 - active),
    Insert: () => { toggleMark(p, p.cursor); moveCursor(p, p.cursor + 1); },
    ' ': () => { toggleMark(p, p.cursor); moveCursor(p, p.cursor + 1); },
    F3: openView, F5: copySelected, F9: download,
  };
  let fn = keys[ev.key];
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'q') fn = toggleQuick;
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'r') fn = actions.refresh;
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'a') fn = () => { p.entries.forEach((e) => e.type === 'msg' && p.marked.add(e.uid)); render(p); };
  if (ev.key === 'Backspace' && !p.folder) fn = null;
  if (fn) { ev.preventDefault(); fn(); }
});

// ---------- Sprache ----------
function applyLang() {
  applyStatic();
  fillProviders();
  const prov = PROVIDERS.find((x) => x.id === $('#provider').value);
  if (prov) $('#provider-hint').innerHTML = providerHint(prov);
  updatePwLabel(prov);
  fillAccountSelects();
  refreshAccounts();
  panels.forEach(render);
  if (quickView) renderQuick();
  renderSteps();
}
$('#lang').value = LANG;
$('#lang').onchange = (e) => { LANG = e.target.value; try { localStorage.setItem('ic_lang', LANG); } catch {} applyLang(); };
applyStatic();

// ---------- Start ----------
panels.forEach(buildPanel);
setActive(0);
(async () => {
  try { canRemember = (await api('/api/config')).remember; } catch {}
  $('#remember-row').hidden = !canRemember;
  loadAccounts();
  // Panels wie zuletzt in diesem Tab, sonst nach Rolle (alt/neu) des Postfachs
  const last = store.get(sessionStorage, 'ic_panels');
  panels.forEach((p) => {
    p.accountId = accById(last[p.i]) ? last[p.i] : (accounts.find((a) => (a.role ?? 0) === p.i && !panels.some((q) => q.accountId === a.id))?.id || '');
  });
  persistAccounts();
  await refreshAccounts();
  panels.forEach((p) => (p.accountId ? loadFolders(p) : render(p)));
  renderSteps();
  let seen = false;
  try { seen = localStorage.getItem('ic_guide_seen') === '1'; } catch {}
  if (!seen) openGuide();
  else if (!accounts.length) openAccounts(0);
})();
