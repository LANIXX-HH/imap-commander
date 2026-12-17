// IMAP Commander – Oberfläche (Vanilla JS, keine Build-Kette)

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtBytes = (b) => (b < 1048576 ? `${Math.ceil(b / 1024)} KB` : b < 1073741824 ? `${(b / 1048576).toFixed(1)} MB` : `${(b / 1073741824).toFixed(2)} GB`);
const fmtSize = (n) => n == null ? '' : n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' K' : (n / 1048576).toFixed(1) + ' M';
const fmtDate = (d) => d ? new Date(d).toLocaleString(t('locale'), { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';

async function api(url, opts = {}) {
  const r = await fetch(url, { headers: { 'Content-Type': 'application/json', 'X-Lang': LANG }, ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || r.statusText), { invalid: !!j.invalid });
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
    <div class="panel-role">${t(p.i === 0 ? 'panel_old' : 'panel_new')}</div>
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
  try { p.folders = await api(`/api/accounts/${p.accountId}/folders`); }
  catch (e) { p.status.textContent = t('error') + ': ' + e.message; return; }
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
      const r = await api(`/api/accounts/${p.accountId}/messages?folder=${encodeURIComponent(path)}`);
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
  try { m = await api(`/api/accounts/${accId}/message/${uid}?folder=${encodeURIComponent(folder)}`); }
  catch (e) { container.innerHTML = `<div class="mailhead err">${esc(e.message)}</div>`; return; }
  const base = `/api/accounts/${accId}`;
  const q = `?folder=${encodeURIComponent(folder)}`;
  const atts = m.attachments.filter((a) => !a.inline);
  container.innerHTML = `
    <div class="mailhead">
      <div class="subj">${esc(m.subject)}</div>
      <div><b>${t('m_from')}:</b> ${esc(m.from)}</div><div><b>${t('m_to')}:</b> ${esc(m.to)}</div>
      ${m.cc ? `<div><b>${t('m_cc')}:</b> ${esc(m.cc)}</div>` : ''}
      <div><b>${t('m_date')}:</b> ${fmtDate(m.date)} · <a href="${base}/raw/${uid}${q}">${t('m_eml')}</a></div>
    </div>
    ${atts.length ? `<div class="atts">📎 ${atts.map((a) => `<a href="${base}/attachment/${uid}/${a.index}${q}">${esc(a.filename)} (${fmtSize(a.size)})</a>`).join('')}</div>` : ''}
    <div class="tabs">
      ${m.html ? '<button data-t="html">HTML</button>' : ''}<button data-t="text">${t('tab_text')}</button><button data-t="hdr">${t('tab_hdr')}</button>
      ${m.html ? `<button data-t="img" title="${t('tab_img_title')}">${t('tab_img')}</button>` : ''}
    </div>
    <div class="mailbody" style="flex:1;display:flex;flex-direction:column;min-height:0"></div>`;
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
  uids.forEach((uid, n) => setTimeout(() => {
    const a = document.createElement('a');
    a.href = `/api/accounts/${p.accountId}/raw/${uid}?folder=${encodeURIComponent(p.folder)}`;
    a.download = ''; document.body.appendChild(a); a.click(); a.remove();
  }, n * 300));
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
  const r = await api('/api/copy', { method: 'POST', body: { source: p.accountId, target: t2.accountId, fromFolder: p.folder, toFolder: t2.folder, uids } });
  runJob(r.jobId, t('job_copy'), () => loadFolders(t2));
}

// ---------- Job-Fortschritt ----------
function runJob(jobId, title, onEnd) {
  const d = $('#dlg-job');
  $('#job-title').textContent = title;
  $('#job-log').textContent = ''; $('#job-stats').textContent = ''; $('#job-summary').hidden = true; $('#job-summary').innerHTML = '';
  $('#job-bar').value = 0; $('#job-bar').max = 1;
  $('#job-cancel').disabled = false;
  $('#job-cancel').onclick = () => fetch(`/api/jobs/${jobId}/cancel`, { method: 'POST' });
  d.showModal();
  const es = new EventSource(`/api/jobs/${jobId}/events`);
  es.onmessage = (m) => {
    const ev = JSON.parse(m.data);
    if (ev.type === 'log') { const l = $('#job-log'); l.textContent += `[${new Date(ev.t).toLocaleTimeString(t('locale'))}] ${ev.data}\n`; l.scrollTop = l.scrollHeight; }
    if (ev.type === 'progress') {
      const s = ev.data;
      $('#job-bar').max = Math.max(1, s.total); $('#job-bar').value = s.copied;
      $('#job-stats').textContent = t('job_stats', { ...s, sizeDone: fmtBytes(s.bytesDone), sizeTotal: fmtBytes(s.bytesTotal) });
    }
    if (ev.type === 'summary') renderSummary(ev.data);
    if (ev.type === 'end') { es.close(); $('#job-cancel').disabled = true; onEnd?.(); }
  };
}

// ---------- Konten ----------
async function refreshAccounts() {
  accounts = await api('/api/accounts');
  fillAccountSelects();
  const offline = loadSaved().filter((e) => !accounts.some((a) => sameBox(a, e)));
  const rows = accounts.map((a) => `<li><span>${esc(a.label)} <small>(${esc(a.user)} @ ${esc(a.host)})</small></span><button data-del="${a.id}">${t('acc_remove')}</button></li>`)
    .concat(offline.map((e, i) => `<li><span>${esc(e.label)} <small>(${t('saved_offline')})</small></span><button data-forget="${i}">${t('acc_forget')}</button></li>`));
  $('#account-list').innerHTML = rows.length ? rows.join('') : `<li>${t('acc_none')}</li>`;
  $('#account-list').querySelectorAll('[data-forget]').forEach((b) => b.onclick = () => { forgetEntry(offline[+b.dataset.forget]); refreshAccounts(); });
  $('#account-list').querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => {
    const acc = accounts.find((x) => x.id === b.dataset.del);
    if (acc) forgetEntry(acc);
    await api('/api/accounts/' + b.dataset.del, { method: 'DELETE' });
    panels.forEach((p) => { if (p.accountId === b.dataset.del) { p.accountId = ''; loadFolders(p); } });
    await refreshAccounts(); renderSteps();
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
    const r = await api('/api/accounts', { method: 'POST', body });
    if (r.token) saveEntry({ token: r.token, host: body.host, user: body.user, port: String(body.port || ''), label: r.label, role });
    f.reset(); setProvider('');
    await refreshAccounts();
    const tp = panels[role];
    tp.restoreError = ''; tp.accountId = r.id; tp.sel.value = r.id; tp.folder = ''; tp.opened = false; loadFolders(tp);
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
  if (!prov) { h.hidden = true; return; }
  if (prov.host) { f.host.value = prov.host; f.port.value = 993; f.secure.checked = true; }
  else if (prov.id === 'other') { f.host.value = ''; }
  $('#srv').open = prov.id === 'other';
  h.innerHTML = providerHint(prov); h.hidden = !providerHint(prov); h.classList.toggle('warn', !!prov.warn);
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

// ---------- Gemerkte Postfächer (verschlüsselt, Schlüssel nur auf dem Server) ----------
let canRemember = false;
const loadSaved = () => { try { return JSON.parse(localStorage.getItem('ic_saved') || '[]'); } catch { return []; } };
const storeSaved = (list) => { try { localStorage.setItem('ic_saved', JSON.stringify(list)); } catch {} };
const sameBox = (a, b) => a.host === b.host && a.user === b.user && String(a.port || '') === String(b.port || '');
function saveEntry(e) { storeSaved([...loadSaved().filter((x) => !sameBox(x, e)), e]); }
function forgetEntry(e) { storeSaved(loadSaved().filter((x) => !sameBox(x, e))); }

async function restoreSaved() {
  for (const e of loadSaved()) {
    try {
      const r = await api('/api/accounts/restore', { method: 'POST', body: { token: e.token } });
      const p = panels[e.role ?? 0];
      if (p && !p.accountId) { p.accountId = r.id; p.folder = ''; p.opened = false; }
    } catch (err) {
      if (err.invalid) forgetEntry(e); // Schlüssel geändert: Eintrag ist wertlos
      else { const p = panels[e.role ?? 0]; if (p) p.restoreError = t('restore_err', { label: e.label, e: err.message }); }
    }
  }
}

// Gmail-Sammelordner (Alle Nachrichten, Markiert, Wichtig, Spam) enthalten Kopien → standardmäßig nicht syncen
const isVirtual = (f) => ['\\All', '\\Flagged', '\\Important', '\\Junk'].includes(f.specialUse) || (f.flags || []).some((x) => x === '\\All' || x === '\\Important');

function renderSummary(list) {
  const box = $('#job-summary');
  const label = (x) => t(x.status === 'dry' && !x.missing ? 'st_dry_none' : 'st_' + x.status, { m: x.missing, size: fmtBytes(x.bytes || 0) });
  box.innerHTML = `<b>${t('sum_title')}</b><table>${list.map((x) => `<tr class="st-${x.status === 'dry' && !x.missing ? 'ok' : x.status}"><td>${esc(x.from)} → ${esc(x.to)}</td><td>${esc(label(x))}</td></tr>`).join('')}</table>`;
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
  try {
    const r = await api('/api/sync', { method: 'POST', body: { source: $('#sync-src').value, target: $('#sync-dst').value, mapping, dryRun: dry, createFolders: $('#sync-create').checked } });
    $('#dlg-sync').close();
    runJob(r.jobId, t(dry ? 'job_dry' : 'job_sync'), () => { if (!dry) { migrated = true; renderSteps(); } panels.forEach((p) => p.accountId === $('#sync-dst').value && loadFolders(p)); });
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

// ---------- Sprache ----------
function applyLang() {
  applyStatic();
  fillProviders();
  const prov = PROVIDERS.find((x) => x.id === $('#provider').value);
  if (prov) $('#provider-hint').innerHTML = providerHint(prov);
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
  if (canRemember) await restoreSaved();
  await refreshAccounts();
  panels.forEach((p) => (p.accountId ? loadFolders(p) : render(p)));
  renderSteps();
  let seen = false;
  try { seen = localStorage.getItem('ic_guide_seen') === '1'; } catch {}
  if (!seen) openGuide();
  else if (!accounts.length) openAccounts(0);
})();
