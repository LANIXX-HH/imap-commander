// IMAP Commander – Oberfläche (Vanilla JS, keine Build-Kette)

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtSize = (n) => n == null ? '' : n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' K' : (n / 1048576).toFixed(1) + ' M';
const fmtDate = (d) => d ? new Date(d).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';

async function api(url, opts = {}) {
  const r = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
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
    <div class="panel-role">${p.i === 0 ? 'Altes Postfach <small>(Quelle)</small>' : 'Neues Postfach <small>(Ziel)</small>'}</div>
    <div class="panel-head"><select class="acc"></select></div>
    <div class="pathbar"></div>
    <div class="list" tabindex="0"></div>
    <div class="status"></div>`;
  p.sel = $('.acc', p.el); p.path = $('.pathbar', p.el); p.list = $('.list', p.el); p.status = $('.status', p.el);
  p.sel.onchange = () => { p.accountId = p.sel.value; p.folder = ''; p.opened = false; loadFolders(p); renderSteps(); };
  p.el.addEventListener('mousedown', () => setActive(p.i));
}

function fillAccountSelects() {
  for (const p of panels) {
    p.sel.innerHTML = `<option value="">— Konto wählen —</option>` + accounts.map((a) => `<option value="${a.id}">${esc(a.label)}</option>`).join('');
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
  p.status.textContent = 'Lade Ordner…';
  try { p.folders = await api(`/api/accounts/${p.accountId}/folders`); }
  catch (e) { p.status.textContent = 'Fehler: ' + e.message; return; }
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
    p.status.textContent = 'Lade Nachrichten…';
    try {
      const r = await api(`/api/accounts/${p.accountId}/messages?folder=${encodeURIComponent(path)}`);
      p.total = r.total;
      for (const m of r.messages) p.entries.push({ type: 'msg', ...m });
    } catch (e) { p.status.textContent = 'Fehler: ' + e.message; }
  }
  if (focusName) { const k = p.entries.findIndex((e) => e.path === focusName); if (k >= 0) p.cursor = k; }
  render(p);
}

function render(p) {
  p.path.textContent = p.accountId ? `${accounts.find((a) => a.id === p.accountId)?.label || ''}:/${p.folder}` : '';
  if (quickView && p === other()) return renderQuick();
  if (!p.accountId) {
    p.list.innerHTML = `<div class="empty">
      <div class="empty-title">${p.i === 0 ? 'Hier erscheint Ihr altes Postfach' : 'Hier erscheint Ihr neues Postfach'}</div>
      <p>${p.i === 0 ? 'Von hier werden die E-Mails kopiert. Im alten Postfach wird nichts gelöscht.' : 'Hierhin werden die E-Mails kopiert.'}</p>
      <button class="primary" type="button">${p.i === 0 ? 'Altes Postfach verbinden' : 'Neues Postfach verbinden'}</button>
      <p><a href="#" data-guide>Wie funktioniert das?</a></p></div>`;
    $('button', p.list).onclick = () => openAccounts(p.i);
    $('[data-guide]', p.list).onclick = (e) => { e.preventDefault(); openGuide(); };
    updateStatus(p);
    return;
  }
  const rows = p.entries.map((e, k) => {
    const cls = [e.type === 'msg' ? (e.seen ? '' : 'unseen') : 'dir', p.marked.has(e.uid) ? 'marked' : '', k === p.cursor ? 'cursor' : ''].join(' ');
    if (e.type === 'msg') return `<tr data-k="${k}" class="${cls}"><td class="c-name" title="${esc(e.subject)}">${e.flagged ? '★ ' : ''}${esc(e.subject)}</td><td class="c-from">${esc(e.from)}</td><td class="c-date">${fmtDate(e.date)}</td><td class="c-size">${fmtSize(e.size)}</td></tr>`;
    return `<tr data-k="${k}" class="${cls}"><td class="c-name">${esc(e.name)}</td><td class="c-from"></td><td class="c-date"></td><td class="c-size">${e.type === 'dir' ? '&lt;DIR&gt;' : ''}</td></tr>`;
  }).join('');
  p.list.innerHTML = `<table class="files"><thead><tr><th class="c-name">Name / Betreff</th><th class="c-from">Von</th><th class="c-date">Datum</th><th class="c-size">Größe</th></tr></thead><tbody>${rows}</tbody></table>`;
  p.list.querySelectorAll('tbody tr').forEach((tr) => {
    tr.onclick = (ev) => { setActive(p.i); const k = +tr.dataset.k; if (ev.ctrlKey || ev.metaKey) toggleMark(p, k); moveCursor(p, k); };
    tr.ondblclick = () => enter(p);
  });
  updateStatus(p);
  scrollToCursor(p);
}

function updateStatus(p) {
  if (!p.accountId) { p.status.textContent = 'Noch nicht verbunden'; return; }
  const msgs = p.entries.filter((e) => e.type === 'msg');
  const sel = msgs.filter((e) => p.marked.has(e.uid));
  const shown = msgs.length < p.total ? ` (neueste ${msgs.length} von ${p.total})` : '';
  p.status.textContent = `${sel.length} von ${msgs.length} Mails markiert, ${fmtSize(sel.reduce((s, e) => s + e.size, 0))}${shown}`;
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
  container.innerHTML = '<div class="mailhead">Lade…</div>';
  let m;
  try { m = await api(`/api/accounts/${accId}/message/${uid}?folder=${encodeURIComponent(folder)}`); }
  catch (e) { container.innerHTML = `<div class="mailhead err">${esc(e.message)}</div>`; return; }
  const base = `/api/accounts/${accId}`;
  const q = `?folder=${encodeURIComponent(folder)}`;
  const atts = m.attachments.filter((a) => !a.inline);
  container.innerHTML = `
    <div class="mailhead">
      <div class="subj">${esc(m.subject)}</div>
      <div><b>Von:</b> ${esc(m.from)}</div><div><b>An:</b> ${esc(m.to)}</div>
      ${m.cc ? `<div><b>Cc:</b> ${esc(m.cc)}</div>` : ''}
      <div><b>Datum:</b> ${fmtDate(m.date)} · <a href="${base}/raw/${uid}${q}">.eml herunterladen</a></div>
    </div>
    ${atts.length ? `<div class="atts">📎 ${atts.map((a) => `<a href="${base}/attachment/${uid}/${a.index}${q}">${esc(a.filename)} (${fmtSize(a.size)})</a>`).join('')}</div>` : ''}
    <div class="tabs">
      ${m.html ? '<button data-t="html">HTML</button>' : ''}<button data-t="text">Text</button><button data-t="hdr">Header</button>
      ${m.html ? '<button data-t="img" title="Externe Bilder werden standardmäßig blockiert (Tracking)">Externe Bilder laden</button>' : ''}
    </div>
    <div class="mailbody" style="flex:1;display:flex;flex-direction:column;min-height:0"></div>`;
  const body = $('.mailbody', container);
  let remote = false;
  const show = (t) => {
    container.querySelectorAll('.tabs button[data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
    if (t === 'html') {
      // Sandbox ohne Skripte; CSP blockiert externe Inhalte, solange nicht freigegeben
      const csp = `default-src 'none'; style-src 'unsafe-inline' ${remote ? 'https: http:' : ''}; img-src data: ${remote ? 'https: http:' : ''}; font-src data:;`;
      const doc = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><base target="_blank"></head><body>${m.html}</body></html>`;
      body.innerHTML = '<iframe class="mailframe" sandbox="allow-popups allow-popups-to-escape-sandbox"></iframe>';
      $('iframe', body).srcdoc = doc;
    } else {
      body.innerHTML = `<pre class="mailtext">${esc(t === 'hdr' ? m.headers : m.text)}</pre>`;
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
  q.path.textContent = 'Quick View';
  const e = p.entries[p.cursor];
  if (e?.type === 'msg') renderMail($('.quick', q.list), p.accountId, p.folder, e.uid);
  else $('.quick', q.list).innerHTML = '<div class="mailhead">Keine Mail ausgewählt</div>';
  q.status.textContent = 'Strg+Q beendet Quick View';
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
  if (uids.length > 20 && !confirm(`${uids.length} Mails einzeln als .eml herunterladen?`)) return;
  uids.forEach((uid, n) => setTimeout(() => {
    const a = document.createElement('a');
    a.href = `/api/accounts/${p.accountId}/raw/${uid}?folder=${encodeURIComponent(p.folder)}`;
    a.download = ''; document.body.appendChild(a); a.click(); a.remove();
  }, n * 300));
}

// ---------- Kopieren (F5) ----------
async function copySelected() {
  const p = cur(), t = other();
  const uids = selectedUids(p);
  if (!uids.length) return alert('Keine Mail markiert.');
  if (quickView) return alert('Erst Quick View beenden (Strg+Q).');
  const tf = folderInfo(t, t.folder);
  if (!t.accountId || !tf || tf.noselect) return alert('Im anderen Panel einen Zielordner öffnen.');
  if (!confirm(`${uids.length} Mail(s) kopieren nach\n${t.path.textContent}?\n\nDubletten (gleiche Message-ID) werden übersprungen.`)) return;
  const r = await api('/api/copy', { method: 'POST', body: { source: p.accountId, target: t.accountId, fromFolder: p.folder, toFolder: t.folder, uids } });
  runJob(r.jobId, 'Kopieren', () => loadFolders(t));
}

// ---------- Job-Fortschritt ----------
function runJob(jobId, title, onEnd) {
  const d = $('#dlg-job');
  $('#job-title').textContent = title;
  $('#job-log').textContent = ''; $('#job-stats').textContent = '';
  $('#job-bar').value = 0; $('#job-bar').max = 1;
  $('#job-cancel').disabled = false;
  $('#job-cancel').onclick = () => fetch(`/api/jobs/${jobId}/cancel`, { method: 'POST' });
  d.showModal();
  const es = new EventSource(`/api/jobs/${jobId}/events`);
  es.onmessage = (m) => {
    const ev = JSON.parse(m.data);
    if (ev.type === 'log') { const l = $('#job-log'); l.textContent += `[${new Date(ev.t).toLocaleTimeString('de-DE')}] ${ev.data}\n`; l.scrollTop = l.scrollHeight; }
    if (ev.type === 'progress') {
      const s = ev.data;
      $('#job-bar').max = Math.max(1, s.total); $('#job-bar').value = s.done;
      $('#job-stats').textContent = `${s.done} / ${s.total} verarbeitet · kopiert ${s.copied} · schon vorhanden ${s.skipped} · Fehler ${s.errors}`;
    }
    if (ev.type === 'end') { es.close(); $('#job-cancel').disabled = true; onEnd?.(); }
  };
}

// ---------- Konten ----------
async function refreshAccounts() {
  accounts = await api('/api/accounts');
  fillAccountSelects();
  $('#account-list').innerHTML = accounts.length ? accounts.map((a) => `<li><span>${esc(a.label)} <small>(${esc(a.user)} @ ${esc(a.host)})</small></span><button data-del="${a.id}">Entfernen</button></li>`).join('') : '<li>Noch keine Konten.</li>';
  $('#account-list').querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => {
    await api('/api/accounts/' + b.dataset.del, { method: 'DELETE' });
    panels.forEach((p) => { if (p.accountId === b.dataset.del) { p.accountId = ''; loadFolders(p); } });
    await refreshAccounts(); renderSteps();
  });
}

$('#account-form').onsubmit = async (ev) => {
  ev.preventDefault();
  const f = ev.target, btn = $('button[type=submit]', f);
  const body = Object.fromEntries(new FormData(f));
  body.secure = f.secure.checked; body.rejectUnauthorized = f.rejectUnauthorized.checked;
  const role = Number(body.role || 0);
  const prov = PROVIDERS.find((x) => x.id === body.provider);
  if (!body.label) body.label = `${role === 0 ? 'Alt' : 'Neu'} · ${prov && prov.id !== 'other' ? prov.name.split(' (')[0] + ' · ' : ''}${body.user}`;
  if (!body.host) { $('#account-err').textContent = 'Bitte Anbieter wählen oder Server eintragen.'; $('#srv').open = true; return; }
  $('#account-err').textContent = ''; btn.disabled = true; btn.textContent = 'Verbinde…';
  try {
    const r = await api('/api/accounts', { method: 'POST', body });
    f.reset(); setProvider('');
    await refreshAccounts();
    const tp = panels[role];
    tp.accountId = r.id; tp.sel.value = r.id; tp.folder = ''; tp.opened = false; loadFolders(tp);
    renderSteps();
    $('#dlg-accounts').close();
  } catch (e) { $('#account-err').textContent = e.message; }
  btn.disabled = false; btn.textContent = 'Verbinden & speichern';
};
$('#account-form').secure.onchange = (e) => { $('#account-form').port.value = e.target.checked ? 993 : 143; };

// ---------- Anbieter-Voreinstellungen ----------
$('#provider').innerHTML = '<option value="">— bitte wählen —</option>' + PROVIDERS.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('');
function setProvider(id) {
  const f = $('#account-form'), prov = PROVIDERS.find((x) => x.id === id);
  f.provider.value = id || '';
  const h = $('#provider-hint');
  if (!prov) { h.hidden = true; return; }
  if (prov.host) { f.host.value = prov.host; f.port.value = 993; f.secure.checked = true; }
  else if (prov.id === 'other') { f.host.value = ''; }
  $('#srv').open = prov.id === 'other';
  h.innerHTML = prov.hint || ''; h.hidden = !prov.hint; h.classList.toggle('warn', !!prov.warn);
}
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
    { n: 1, t: 'Altes Postfach verbinden', done: s1, go: () => openAccounts(0) },
    { n: 2, t: 'Neues Postfach verbinden', done: s2, go: () => openAccounts(1) },
    { n: 3, t: 'Nachsehen (freiwillig)', done: false, opt: true, go: () => openGuide() },
    { n: 4, t: 'Umziehen', done: migrated, go: () => openSync() },
  ];
  const next = !s1 ? steps[0] : !s2 ? steps[1] : steps[3];
  const el = $('#steps');
  el.innerHTML = steps.map((s) => `<button type="button" class="step ${s.done ? 'done' : ''} ${s === next ? 'next' : ''} ${s.opt ? 'opt' : ''}" data-n="${s.n}"><span class="num">${s.done ? '✓' : s.n}</span>${s.t}</button>`).join('<span class="sep"></span>')
    + `<button type="button" class="primary next-btn">${next === steps[3] ? (migrated ? 'Erneut umziehen' : 'Jetzt umziehen') : next.t}</button>`;
  el.querySelectorAll('.step').forEach((b) => b.onclick = () => steps[b.dataset.n - 1].go());
  $('.next-btn', el).onclick = () => next.go();
}

// ---------- Anleitung ----------
function openGuide() { $('#dlg-guide').showModal(); try { localStorage.setItem('ic_guide_seen', '1'); } catch {} }
$('#guide-start').onclick = () => { $('#dlg-guide').close(); if (panels[0].accountId && panels[1].accountId) openSync(); else openAccounts(); };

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
  if (!s || !d) return alert('Quelle und Ziel wählen.');
  if (s === d) return alert('Quelle und Ziel müssen verschiedene Konten sein.');
  $('#map-table tbody').innerHTML = '<tr><td colspan="4">Lade…</td></tr>';
  try { [syncSrc, syncDst] = await Promise.all([api(`/api/accounts/${s}/folders`), api(`/api/accounts/${d}/folders`)]); }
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
    const isNew = !dstOpts.includes(s);
    const opts = [`<option value="">— nicht syncen —</option>`, ...dstOpts.map((d) => `<option ${d === s ? 'selected' : ''} value="${esc(d)}">${esc(d)}</option>`)];
    if (isNew) opts.push(`<option selected value="${esc(s)}">neu: ${esc(s)}</option>`);
    opts.push('<option value="__custom">anderer neuer Ordner…</option>');
    return `<tr class="${isNew ? 'new' : ''}"><td><input type="checkbox" checked></td><td data-from="${esc(f.path)}">${esc(f.path)}${f.specialUse ? ` <small>${esc(f.specialUse)}</small>` : ''}</td><td>${f.messages ?? ''}</td><td><select>${opts.join('')}</select></td></tr>`;
  }).join('');
  tb.querySelectorAll('select').forEach((sel) => sel.onchange = () => {
    if (sel.value === '__custom') {
      const n = prompt('Name des neuen Zielordners (Pfad):');
      if (n) { const o = new Option('neu: ' + n, n, true, true); sel.add(o, sel.options.length - 1); } else sel.value = '';
    }
    sel.closest('tr').classList.toggle('new', !!sel.value && !dstOpts.includes(sel.value));
  });
}
$('#map-all').onchange = (e) => $('#map-table tbody').querySelectorAll('input[type=checkbox]').forEach((c) => c.checked = e.target.checked);

$('#sync-start').onclick = async () => {
  const mapping = [...$('#map-table tbody').querySelectorAll('tr')]
    .filter((tr) => $('input', tr)?.checked && $('select', tr)?.value && $('select', tr).value !== '__custom')
    .map((tr) => ({ from: $('[data-from]', tr).dataset.from, to: $('select', tr).value }));
  if (!mapping.length) return alert('Kein Ordner ausgewählt.');
  const dry = $('#sync-dry').checked;
  if (!dry && !confirm(`${mapping.length} Ordner synchronisieren?\nEs wird nur ins Ziel kopiert, in der Quelle wird nichts verändert oder gelöscht.`)) return;
  try {
    const r = await api('/api/sync', { method: 'POST', body: { source: $('#sync-src').value, target: $('#sync-dst').value, mapping, dryRun: dry, createFolders: $('#sync-create').checked } });
    $('#dlg-sync').close();
    runJob(r.jobId, dry ? 'Sync – Dry-Run' : 'Sync', () => { if (!dry) { migrated = true; renderSteps(); } panels.forEach((p) => p.accountId === $('#sync-dst').value && loadFolders(p)); });
  } catch (e) { alert(e.message); }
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

// ---------- Start ----------
panels.forEach(buildPanel);
setActive(0);
refreshAccounts().then(() => {
  panels.forEach(render);
  renderSteps();
  let seen = false;
  try { seen = localStorage.getItem('ic_guide_seen') === '1'; } catch {}
  if (!seen) openGuide();
  else if (!accounts.length) openAccounts(0);
});
