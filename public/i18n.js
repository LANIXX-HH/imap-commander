// Übersetzungen (DE / EN / RU). Schlüssel werden in index.html per data-i18n* und in app.js per t() genutzt.
const I18N = {
  de: {
    locale: 'de-DE',
    title_hint: 'Tab = Panel wechseln · Enter = öffnen · Leertaste/Einfg = markieren · F3 Ansicht · F5 Kopieren · F9 Download · Strg+Q Quick View',
    help_btn: '? Anleitung',
    btn_accounts: 'Konten', btn_view: 'F3 Ansicht', btn_quick: 'Strg+Q Quick View', btn_copy: 'F5 Kopieren',
    btn_download: 'F9 Download', btn_refresh: 'Strg+R Neu laden', btn_sync: 'Sync / Mapping',
    acc_title: 'Konten', acc_connect: 'Postfach verbinden', role_q: 'Welches Postfach ist das?',
    role_old: 'Altes Postfach <small>(links, von hier wird kopiert)</small>',
    role_new: 'Neues Postfach <small>(rechts, hierhin wird kopiert)</small>',
    f_email: 'E-Mail-Adresse', ph_email: 'z. B. anna.meier@gmx.de', f_provider: 'Anbieter', f_pass: 'Passwort',
    srv_summary: 'Servereinstellungen <small>(werden beim Anbieter automatisch ausgefüllt)</small>',
    f_server: 'Server', f_port: 'Port', f_ssl: 'SSL/TLS', f_cert: 'Zertifikat prüfen',
    f_label: 'Bezeichnung', ph_label: 'wird automatisch gesetzt, z. B. GMX · anna.meier@gmx.de',
    btn_close: 'Schließen', btn_connect: 'Verbinden & speichern', btn_connecting: 'Verbinde…', view_close: 'Schließen (Esc)',
    sync_title: 'Sync / Ordner-Mapping', f_source: 'Quelle', f_target: 'Ziel', swap_title: 'Quelle und Ziel tauschen',
    btn_load_folders: 'Ordner laden', btn_automap: 'Auto-Mapping', th_src_folder: 'Quellordner', th_mails: 'Mails',
    th_dst_folder: '→ Zielordner', chk_create: 'Fehlende Zielordner anlegen', chk_dry: 'Dry-Run (nur analysieren)',
    btn_sync_start: 'Sync starten', job_cancel: 'Abbrechen',
    guide_title: 'So ziehen Sie Ihre E-Mails um', guide_start: "Los geht's: Postfach verbinden",
    guide_html: `<p>Mit diesem Werkzeug kopieren Sie Ihre E-Mails aus dem alten Postfach in ein neues. Sie brauchen dafür nur Ihre E-Mail-Adressen und Passwörter. <b>Im alten Postfach wird nichts gelöscht.</b></p>
<ol class="guide-steps">
<li><b>Altes Postfach verbinden.</b> Klicken Sie auf „Postfach verbinden“. Wählen Sie „Altes Postfach“, geben Sie Ihre E-Mail-Adresse ein und Ihr Passwort. Der Anbieter wird meist automatisch erkannt.</li>
<li><b>Neues Postfach verbinden.</b> Genauso, nur mit „Neues Postfach“.</li>
<li><b>Nachsehen (wenn Sie möchten).</b> Links sehen Sie das alte Postfach, rechts das neue. Doppelklick auf einen Ordner öffnet ihn. Ein Klick auf eine E-Mail markiert sie, mit „F3 Ansicht“ lesen Sie sie. Mit „F9 Download“ speichern Sie eine E-Mail auf Ihrem Computer.</li>
<li><b>Umziehen.</b> Klicken Sie auf „Sync / Mapping“. Die Ordner werden automatisch zugeordnet. Setzen Sie zuerst den Haken bei „Dry-Run“ und klicken Sie „Sync starten“: Dann sehen Sie, was kopiert würde, ohne dass etwas passiert. Danach Haken entfernen und noch einmal „Sync starten“.</li>
</ol>
<div class="example"><b>Beispiel:</b> Anna Meier wechselt von GMX zu IONOS.
<ol>
<li>Sie erlaubt bei GMX einmal den Zugriff (GMX → Einstellungen → POP3/IMAP Abruf).</li>
<li>„Postfach verbinden“ → Altes Postfach → <i>anna.meier@gmx.de</i> → GMX wird erkannt → Passwort → Verbinden.</li>
<li>„Postfach verbinden“ → Neues Postfach → <i>anna@meier-design.de</i> → Anbieter „IONOS“ wählen → Passwort → Verbinden.</li>
<li>„Sync / Mapping“ → Dry-Run → prüfen → Sync starten. Fertig.</li>
</ol></div>
<p class="tip"><b>Gut zu wissen:</b> Sie können den Umzug jederzeit wiederholen. Bereits kopierte E-Mails werden erkannt und nicht doppelt kopiert. Das ist praktisch, wenn kurz vor der Umstellung noch neue E-Mails im alten Postfach ankommen.</p>`,
    panel_old: 'Altes Postfach <small>(Quelle)</small>', panel_new: 'Neues Postfach <small>(Ziel)</small>',
    choose_account: '— Konto wählen —', loading_folders: 'Lade Ordner…', loading_msgs: 'Lade Nachrichten…', loading: 'Lade…',
    empty_old_title: 'Hier erscheint Ihr altes Postfach', empty_new_title: 'Hier erscheint Ihr neues Postfach',
    empty_old_text: 'Von hier werden die E-Mails kopiert. Im alten Postfach wird nichts gelöscht.',
    empty_new_text: 'Hierhin werden die E-Mails kopiert.',
    connect_old: 'Altes Postfach verbinden', connect_new: 'Neues Postfach verbinden', how_works: 'Wie funktioniert das?',
    th_name: 'Name / Betreff', th_from: 'Von', th_date: 'Datum', th_size: 'Größe', not_connected: 'Noch nicht verbunden',
    status_marked: '{sel} von {total} Mails markiert, {size}', status_newest: ' (neueste {n} von {m})', error: 'Fehler',
    m_from: 'Von', m_to: 'An', m_cc: 'Cc', m_date: 'Datum', m_eml: '.eml herunterladen',
    tab_text: 'Text', tab_hdr: 'Header', tab_img: 'Externe Bilder laden', tab_img_title: 'Externe Bilder werden standardmäßig blockiert (Tracking)',
    quick_view: 'Quick View', no_mail_selected: 'Keine Mail ausgewählt', quick_end: 'Strg+Q beendet Quick View',
    confirm_download: '{n} Mails einzeln als .eml herunterladen?', alert_no_mail: 'Keine Mail markiert.',
    alert_quick_end: 'Erst Quick View beenden (Strg+Q).', alert_open_target: 'Im anderen Panel einen Zielordner öffnen.',
    confirm_copy: '{n} Mail(s) kopieren nach\n{to}?\n\nDubletten (gleiche Message-ID) werden übersprungen.',
    job_copy: 'Kopieren', job_sync: 'Sync', job_dry: 'Sync – Dry-Run',
    job_stats: '{copied} / {total} kopiert ({sizeDone} von {sizeTotal}) · schon vorhanden {skipped} · Fehlversuche {errors}',
    sum_title: 'Ergebnis pro Ordner', st_ok: '✓ vollständig', st_incomplete: '✗ {m} fehlen – bitte erneut starten',
    st_failed: '✗ fehlgeschlagen – bitte erneut starten', st_skipped: 'übersprungen', st_dry: '{m} zu kopieren (ca. {size})', st_dry_none: '✓ nichts zu kopieren',
    st_quota: 'Tageslimit erreicht – morgen erneut starten', st_pending: 'noch offen', st_cancelled: 'abgebrochen',
    gmail_virtual: 'Gmail-Sammelordner: enthält Kopien anderer Ordner, daher standardmäßig aus',
    remember: 'Auf diesem Gerät merken', remember_hint: 'Verschlüsselt im Browser gespeichert. Nur auf eigenen Geräten verwenden.',
    saved_offline: 'gemerkt, nicht verbunden', acc_forget: 'Vergessen',
    restore_err: 'Gemerktes Postfach „{label}“ konnte nicht verbunden werden: {e}',
    j_create_folder: "Lege Zielordner an: {folder}",
    j_analyse: "Analysiere {from} → {to}",
    j_missing_skip: "  Zielordner {to} fehlt und wird nicht angelegt – übersprungen",
    j_counts: "  Quelle: {s}, Ziel: {d}, zu kopieren: {m} (ca. {size})",
    j_folder_err: "  Fehler bei {from} → {to}: {e} – Ordner übersprungen",
    j_dry_done: "Dry-Run: nichts kopiert.",
    j_uid_err: "  Fehler bei UID {uid} in {from}: {e}",
    j_retry_round: "  {from}: erneuter Durchgang für {m} noch fehlende Mails",
    j_incomplete: "  {from} → {to}: {m} Mails fehlen weiterhin",
    j_conn_lost: "  Verbindung unterbrochen bei {from} ({e}). Neuer Versuch {n} von {max} …",
    j_err_quiet: "  Weitere Einzelfehler werden nur noch gezählt.",
    j_abort_conn: "Verbindung dauerhaft gestört – Job angehalten. Später erneut starten, bereits Kopiertes bleibt erhalten.",
    j_quota_down: "Gmail-Tageslimit für Downloads (ca. 2,5 GB) erreicht. Bitte morgen erneut starten – es geht dort weiter.",
    j_quota_up: "Gmail-Tageslimit für Uploads (ca. 500 MB) erreicht. Bitte morgen erneut starten – es geht dort weiter.",
    j_dry_total: "Insgesamt zu kopieren: {m} Mails, ca. {size}.",
    j_gmail_days: "Hinweis: Wegen der Gmail-Tageslimits dauert der Umzug voraussichtlich mindestens {days} Tage (pro Tag einmal starten).",
    j_job_done: "Job abgeschlossen. Kopiert: {copied}, schon vorhanden: {skipped}. Vollständig: {ok} von {folders} Ordnern.",
    j_job_cancelled: "Job abgebrochen. Kopiert: {copied}, schon vorhanden: {skipped}. Vollständig: {ok} von {folders} Ordnern.",
    j_job_failed: "Job abgebrochen: {e}",
    acc_invalid: 'Das Postfach „{label}“ muss neu verbunden werden (die gespeicherte Verbindung ist nicht mehr gültig).', acc_saved: 'gemerkt',
    job_keep: 'Bitte diesen Tab geöffnet lassen, bis der Umzug fertig ist. Wird er geschlossen, einfach später erneut starten – es geht dort weiter.',
    pw_app: 'App-Passwort (nicht Ihr normales Passwort)', pw_external: 'Passwort für externe Anwendungen (nicht Ihr normales Passwort)', pw_mailprog: 'Passwort für E-Mail-Programme', pw_imap: 'E-Mail-/IMAP-Passwort',
    reason: 'Grund',
    reason_unrecognized: 'Die Mails wurden ohne Fehler kopiert, werden im Ziel aber nicht wiedererkannt. Ein erneuter Lauf würde sie doppelt anlegen. Bitte die Liste unten prüfen.',
    missing_show: 'Fehlende Mails anzeigen ({n})', missing_hint: 'Diese Mails fehlen im Ziel. Sie können jede einzeln herunterladen und prüfen.', no_msgid: 'ohne Message-ID',
    st_unrecognized: '✗ {m} nicht wiedererkannt',
    acc_remove: 'Entfernen', acc_none: 'Noch keine Konten.', err_host: 'Bitte Anbieter wählen oder Server eintragen.',
    label_old: 'Alt', label_new: 'Neu', provider_choose: '— bitte wählen —',
    step1: 'Altes Postfach verbinden', step2: 'Neues Postfach verbinden', step3: 'Nachsehen (freiwillig)', step4: 'Umziehen',
    next_migrate: 'Jetzt umziehen', next_again: 'Erneut umziehen',
    alert_choose_src_dst: 'Quelle und Ziel wählen.', alert_same: 'Quelle und Ziel müssen verschiedene Konten sein.',
    no_sync: '— nicht syncen —', new_prefix: 'neu: ', other_new: 'anderer neuer Ordner…',
    prompt_new_folder: 'Name des neuen Zielordners (Pfad):', alert_no_folder: 'Kein Ordner ausgewählt.',
    confirm_sync: '{n} Ordner synchronisieren?\nEs wird nur ins Ziel kopiert, in der Quelle wird nichts verändert oder gelöscht.',
    p_other: 'Anderer Anbieter (Einstellungen selbst eingeben)',
  },

  en: {
    locale: 'en-GB',
    title_hint: 'Tab = switch panel · Enter = open · Space/Insert = select · F3 View · F5 Copy · F9 Download · Ctrl+Q Quick View',
    help_btn: '? Guide',
    btn_accounts: 'Accounts', btn_view: 'F3 View', btn_quick: 'Ctrl+Q Quick View', btn_copy: 'F5 Copy',
    btn_download: 'F9 Download', btn_refresh: 'Ctrl+R Reload', btn_sync: 'Sync / Mapping',
    acc_title: 'Accounts', acc_connect: 'Connect mailbox', role_q: 'Which mailbox is this?',
    role_old: 'Old mailbox <small>(left, emails are copied from here)</small>',
    role_new: 'New mailbox <small>(right, emails are copied to here)</small>',
    f_email: 'Email address', ph_email: 'e.g. anna.meier@gmx.de', f_provider: 'Provider', f_pass: 'Password',
    srv_summary: 'Server settings <small>(filled in automatically for known providers)</small>',
    f_server: 'Server', f_port: 'Port', f_ssl: 'SSL/TLS', f_cert: 'Verify certificate',
    f_label: 'Name', ph_label: 'set automatically, e.g. GMX · anna.meier@gmx.de',
    btn_close: 'Close', btn_connect: 'Connect & save', btn_connecting: 'Connecting…', view_close: 'Close (Esc)',
    sync_title: 'Sync / folder mapping', f_source: 'Source', f_target: 'Target', swap_title: 'Swap source and target',
    btn_load_folders: 'Load folders', btn_automap: 'Auto mapping', th_src_folder: 'Source folder', th_mails: 'Emails',
    th_dst_folder: '→ Target folder', chk_create: 'Create missing target folders', chk_dry: 'Dry run (analyse only)',
    btn_sync_start: 'Start sync', job_cancel: 'Cancel',
    guide_title: 'How to move your emails', guide_start: "Let's start: connect mailbox",
    guide_html: `<p>This tool copies your emails from your old mailbox to a new one. All you need are your email addresses and passwords. <b>Nothing is deleted in the old mailbox.</b></p>
<ol class="guide-steps">
<li><b>Connect the old mailbox.</b> Click “Connect mailbox”. Choose “Old mailbox” and enter your email address and password. The provider is usually detected automatically.</li>
<li><b>Connect the new mailbox.</b> Same as above, but choose “New mailbox”.</li>
<li><b>Take a look (optional).</b> The old mailbox is on the left, the new one on the right. Double-click a folder to open it. Click an email to select it and use “F3 View” to read it. “F9 Download” saves an email to your computer.</li>
<li><b>Move.</b> Click “Sync / Mapping”. The folders are matched automatically. First tick “Dry run” and click “Start sync”: you see what would be copied, without changing anything. Then untick it and click “Start sync” again.</li>
</ol>
<div class="example"><b>Example:</b> Anna Meier moves from GMX to IONOS.
<ol>
<li>She allows access in GMX once (GMX → Settings → POP3/IMAP).</li>
<li>“Connect mailbox” → Old mailbox → <i>anna.meier@gmx.de</i> → GMX is detected → password → Connect.</li>
<li>“Connect mailbox” → New mailbox → <i>anna@meier-design.de</i> → choose provider “IONOS” → password → Connect.</li>
<li>“Sync / Mapping” → Dry run → check → Start sync. Done.</li>
</ol></div>
<p class="tip"><b>Good to know:</b> You can repeat the move at any time. Emails that were already copied are recognised and not copied twice. This helps when new emails arrive in the old mailbox shortly before the switch.</p>`,
    panel_old: 'Old mailbox <small>(source)</small>', panel_new: 'New mailbox <small>(target)</small>',
    choose_account: '— choose account —', loading_folders: 'Loading folders…', loading_msgs: 'Loading emails…', loading: 'Loading…',
    empty_old_title: 'Your old mailbox will appear here', empty_new_title: 'Your new mailbox will appear here',
    empty_old_text: 'Emails are copied from here. Nothing is deleted in the old mailbox.',
    empty_new_text: 'Emails are copied to here.',
    connect_old: 'Connect old mailbox', connect_new: 'Connect new mailbox', how_works: 'How does it work?',
    th_name: 'Name / subject', th_from: 'From', th_date: 'Date', th_size: 'Size', not_connected: 'Not connected yet',
    status_marked: '{sel} of {total} emails selected, {size}', status_newest: ' (newest {n} of {m})', error: 'Error',
    m_from: 'From', m_to: 'To', m_cc: 'Cc', m_date: 'Date', m_eml: 'download .eml',
    tab_text: 'Text', tab_hdr: 'Headers', tab_img: 'Load external images', tab_img_title: 'External images are blocked by default (tracking)',
    quick_view: 'Quick View', no_mail_selected: 'No email selected', quick_end: 'Ctrl+Q ends Quick View',
    confirm_download: 'Download {n} emails as separate .eml files?', alert_no_mail: 'No email selected.',
    alert_quick_end: 'Please end Quick View first (Ctrl+Q).', alert_open_target: 'Open a target folder in the other panel.',
    confirm_copy: 'Copy {n} email(s) to\n{to}?\n\nDuplicates (same Message-ID) are skipped.',
    job_copy: 'Copy', job_sync: 'Sync', job_dry: 'Sync – dry run',
    job_stats: '{copied} / {total} copied ({sizeDone} of {sizeTotal}) · already there {skipped} · failed attempts {errors}',
    sum_title: 'Result per folder', st_ok: '✓ complete', st_incomplete: '✗ {m} missing – please start again',
    st_failed: '✗ failed – please start again', st_skipped: 'skipped', st_dry: '{m} to copy (approx. {size})', st_dry_none: '✓ nothing to copy',
    st_quota: 'daily limit reached – start again tomorrow', st_pending: 'not yet done', st_cancelled: 'cancelled',
    gmail_virtual: 'Gmail collection folder: contains copies of other folders, so off by default',
    remember: 'Remember on this device', remember_hint: 'Stored encrypted in the browser. Only use on your own devices.',
    saved_offline: 'remembered, not connected', acc_forget: 'Forget',
    restore_err: 'Remembered mailbox “{label}” could not be connected: {e}',
    j_create_folder: "Creating target folder: {folder}",
    j_analyse: "Analysing {from} → {to}",
    j_missing_skip: "  Target folder {to} is missing and will not be created – skipped",
    j_counts: "  Source: {s}, target: {d}, to copy: {m} (approx. {size})",
    j_folder_err: "  Error with {from} → {to}: {e} – folder skipped",
    j_dry_done: "Dry run: nothing copied.",
    j_uid_err: "  Error with UID {uid} in {from}: {e}",
    j_retry_round: "  {from}: another pass for {m} emails still missing",
    j_incomplete: "  {from} → {to}: {m} emails are still missing",
    j_conn_lost: "  Connection lost at {from} ({e}). Retry {n} of {max} …",
    j_err_quiet: "  Further individual errors are only counted.",
    j_abort_conn: "Connection permanently disturbed – job stopped. Start again later, everything copied so far is kept.",
    j_quota_down: "Gmail daily download limit (approx. 2.5 GB) reached. Please start again tomorrow – it continues where it stopped.",
    j_quota_up: "Gmail daily upload limit (approx. 500 MB) reached. Please start again tomorrow – it continues where it stopped.",
    j_dry_total: "Total to copy: {m} emails, approx. {size}.",
    j_gmail_days: "Note: Because of Gmail daily limits the move will probably take at least {days} days (start it once per day).",
    j_job_done: "Job finished. Copied: {copied}, already there: {skipped}. Complete: {ok} of {folders} folders.",
    j_job_cancelled: "Job cancelled. Copied: {copied}, already there: {skipped}. Complete: {ok} of {folders} folders.",
    j_job_failed: "Job aborted: {e}",
    acc_invalid: 'The mailbox “{label}” must be connected again (the saved connection is no longer valid).', acc_saved: 'remembered',
    job_keep: 'Please keep this tab open until the move is finished. If it is closed, just start again later – it continues where it stopped.',
    pw_app: 'App password (not your normal password)', pw_external: 'Password for external applications (not your normal password)', pw_mailprog: 'Password for email programs', pw_imap: 'Email/IMAP password',
    reason: 'Reason',
    reason_unrecognized: 'The emails were copied without errors, but the target does not recognise them. Another run would create duplicates. Please check the list below.',
    missing_show: 'Show missing emails ({n})', missing_hint: 'These emails are missing in the target. You can download and check each one.', no_msgid: 'no Message-ID',
    st_unrecognized: '✗ {m} not recognised',
    acc_remove: 'Remove', acc_none: 'No accounts yet.', err_host: 'Please choose a provider or enter a server.',
    label_old: 'Old', label_new: 'New', provider_choose: '— please choose —',
    step1: 'Connect old mailbox', step2: 'Connect new mailbox', step3: 'Take a look (optional)', step4: 'Move',
    next_migrate: 'Move now', next_again: 'Move again',
    alert_choose_src_dst: 'Choose source and target.', alert_same: 'Source and target must be different accounts.',
    no_sync: '— do not sync —', new_prefix: 'new: ', other_new: 'other new folder…',
    prompt_new_folder: 'Name of the new target folder (path):', alert_no_folder: 'No folder selected.',
    confirm_sync: 'Sync {n} folders?\nEmails are only copied to the target. Nothing is changed or deleted in the source.',
    p_other: 'Other provider (enter settings yourself)',
  },

  ru: {
    locale: 'ru-RU',
    title_hint: 'Tab = сменить панель · Enter = открыть · Пробел/Insert = выделить · F3 Просмотр · F5 Копировать · F9 Скачать · Ctrl+Q Быстрый просмотр',
    help_btn: '? Инструкция',
    btn_accounts: 'Ящики', btn_view: 'F3 Просмотр', btn_quick: 'Ctrl+Q Быстрый просмотр', btn_copy: 'F5 Копировать',
    btn_download: 'F9 Скачать', btn_refresh: 'Ctrl+R Обновить', btn_sync: 'Перенос / папки',
    acc_title: 'Почтовые ящики', acc_connect: 'Подключить ящик', role_q: 'Какой это ящик?',
    role_old: 'Старый ящик <small>(слева, отсюда копируются письма)</small>',
    role_new: 'Новый ящик <small>(справа, сюда копируются письма)</small>',
    f_email: 'Адрес эл. почты', ph_email: 'напр. anna.meier@gmx.de', f_provider: 'Почтовый сервис', f_pass: 'Пароль',
    srv_summary: 'Настройки сервера <small>(заполняются автоматически для известных сервисов)</small>',
    f_server: 'Сервер', f_port: 'Порт', f_ssl: 'SSL/TLS', f_cert: 'Проверять сертификат',
    f_label: 'Название', ph_label: 'задаётся автоматически, напр. GMX · anna.meier@gmx.de',
    btn_close: 'Закрыть', btn_connect: 'Подключить и сохранить', btn_connecting: 'Подключение…', view_close: 'Закрыть (Esc)',
    sync_title: 'Перенос / сопоставление папок', f_source: 'Откуда', f_target: 'Куда', swap_title: 'Поменять местами',
    btn_load_folders: 'Загрузить папки', btn_automap: 'Автосопоставление', th_src_folder: 'Исходная папка', th_mails: 'Писем',
    th_dst_folder: '→ Целевая папка', chk_create: 'Создать недостающие папки', chk_dry: 'Пробный запуск (только анализ)',
    btn_sync_start: 'Начать перенос', job_cancel: 'Прервать',
    guide_title: 'Как перенести почту', guide_start: 'Начать: подключить ящик',
    guide_html: `<p>С помощью этого инструмента вы копируете письма из старого почтового ящика в новый. Нужны только адреса эл. почты и пароли. <b>В старом ящике ничего не удаляется.</b></p>
<ol class="guide-steps">
<li><b>Подключите старый ящик.</b> Нажмите «Подключить ящик». Выберите «Старый ящик», введите адрес эл. почты и пароль. Почтовый сервис обычно определяется автоматически.</li>
<li><b>Подключите новый ящик.</b> Так же, только выберите «Новый ящик».</li>
<li><b>Посмотрите (по желанию).</b> Слева старый ящик, справа новый. Двойной щелчок открывает папку. Щелчок по письму выделяет его, «F3 Просмотр» показывает письмо. «F9 Скачать» сохраняет письмо на компьютер.</li>
<li><b>Перенесите.</b> Нажмите «Перенос / папки». Папки сопоставляются автоматически. Сначала поставьте галочку «Пробный запуск» и нажмите «Начать перенос»: вы увидите, что будет скопировано, ничего не меняя. Затем снимите галочку и снова нажмите «Начать перенос».</li>
</ol>
<div class="example"><b>Пример:</b> Анна Майер переходит с GMX на IONOS.
<ol>
<li>Она один раз разрешает доступ в GMX (GMX → Настройки → POP3/IMAP).</li>
<li>«Подключить ящик» → Старый ящик → <i>anna.meier@gmx.de</i> → GMX определяется сам → пароль → Подключить.</li>
<li>«Подключить ящик» → Новый ящик → <i>anna@meier-design.de</i> → выбрать сервис «IONOS» → пароль → Подключить.</li>
<li>«Перенос / папки» → Пробный запуск → проверить → Начать перенос. Готово.</li>
</ol></div>
<p class="tip"><b>Полезно знать:</b> Перенос можно повторить в любой момент. Уже скопированные письма распознаются и не копируются повторно. Это удобно, если перед переходом в старый ящик ещё приходят новые письма.</p>`,
    panel_old: 'Старый ящик <small>(откуда)</small>', panel_new: 'Новый ящик <small>(куда)</small>',
    choose_account: '— выберите ящик —', loading_folders: 'Загрузка папок…', loading_msgs: 'Загрузка писем…', loading: 'Загрузка…',
    empty_old_title: 'Здесь появится ваш старый ящик', empty_new_title: 'Здесь появится ваш новый ящик',
    empty_old_text: 'Отсюда копируются письма. В старом ящике ничего не удаляется.',
    empty_new_text: 'Сюда копируются письма.',
    connect_old: 'Подключить старый ящик', connect_new: 'Подключить новый ящик', how_works: 'Как это работает?',
    th_name: 'Имя / тема', th_from: 'От', th_date: 'Дата', th_size: 'Размер', not_connected: 'Ещё не подключено',
    status_marked: 'Выделено {sel} из {total} писем, {size}', status_newest: ' (последние {n} из {m})', error: 'Ошибка',
    m_from: 'От', m_to: 'Кому', m_cc: 'Копия', m_date: 'Дата', m_eml: 'скачать .eml',
    tab_text: 'Текст', tab_hdr: 'Заголовки', tab_img: 'Загрузить внешние картинки', tab_img_title: 'Внешние картинки по умолчанию блокируются (отслеживание)',
    quick_view: 'Быстрый просмотр', no_mail_selected: 'Письмо не выбрано', quick_end: 'Ctrl+Q закрывает быстрый просмотр',
    confirm_download: 'Скачать {n} писем отдельными файлами .eml?', alert_no_mail: 'Письмо не выделено.',
    alert_quick_end: 'Сначала закройте быстрый просмотр (Ctrl+Q).', alert_open_target: 'Откройте целевую папку в другой панели.',
    confirm_copy: 'Скопировать писем: {n}\nв {to}?\n\nДубликаты (тот же Message-ID) пропускаются.',
    job_copy: 'Копирование', job_sync: 'Перенос', job_dry: 'Перенос – пробный запуск',
    job_stats: 'Скопировано {copied} / {total} ({sizeDone} из {sizeTotal}) · уже было {skipped} · неудачных попыток {errors}',
    sum_title: 'Результат по папкам', st_ok: '✓ полностью', st_incomplete: '✗ не хватает {m} – запустите ещё раз',
    st_failed: '✗ не удалось – запустите ещё раз', st_skipped: 'пропущено', st_dry: 'копировать {m} (около {size})', st_dry_none: '✓ копировать нечего',
    st_quota: 'дневной лимит исчерпан – запустите завтра', st_pending: 'ещё не выполнено', st_cancelled: 'прервано',
    gmail_virtual: 'Сборная папка Gmail: содержит копии других папок, поэтому по умолчанию выключена',
    remember: 'Запомнить на этом устройстве', remember_hint: 'Хранится в браузере в зашифрованном виде. Используйте только на своих устройствах.',
    saved_offline: 'запомнен, не подключён', acc_forget: 'Забыть',
    restore_err: 'Не удалось подключить запомненный ящик «{label}»: {e}',
    j_create_folder: "Создаю целевую папку: {folder}",
    j_analyse: "Анализ {from} → {to}",
    j_missing_skip: "  Целевой папки {to} нет, и она не будет создана – пропущено",
    j_counts: "  Источник: {s}, цель: {d}, копировать: {m} (около {size})",
    j_folder_err: "  Ошибка {from} → {to}: {e} – папка пропущена",
    j_dry_done: "Пробный запуск: ничего не скопировано.",
    j_uid_err: "  Ошибка с UID {uid} в {from}: {e}",
    j_retry_round: "  {from}: повторный проход для {m} недостающих писем",
    j_incomplete: "  {from} → {to}: всё ещё не хватает {m} писем",
    j_conn_lost: "  Соединение прервано в {from} ({e}). Новая попытка {n} из {max} …",
    j_err_quiet: "  Дальнейшие отдельные ошибки только подсчитываются.",
    j_abort_conn: "Соединение постоянно нарушено – перенос остановлен. Запустите позже, уже скопированное сохранится.",
    j_quota_down: "Достигнут дневной лимит Gmail на скачивание (около 2,5 ГБ). Запустите завтра снова – перенос продолжится с того же места.",
    j_quota_up: "Достигнут дневной лимит Gmail на загрузку (около 500 МБ). Запустите завтра снова – перенос продолжится с того же места.",
    j_dry_total: "Всего копировать: {m} писем, около {size}.",
    j_gmail_days: "Внимание: из-за дневных лимитов Gmail перенос займёт, вероятно, не менее {days} дней (запускать раз в день).",
    j_job_done: "Перенос завершён. Скопировано: {copied}, уже было: {skipped}. Полностью: {ok} из {folders} папок.",
    j_job_cancelled: "Перенос прерван. Скопировано: {copied}, уже было: {skipped}. Полностью: {ok} из {folders} папок.",
    j_job_failed: "Перенос остановлен: {e}",
    acc_invalid: 'Ящик «{label}» нужно подключить заново (сохранённое подключение больше не действительно).', acc_saved: 'запомнен',
    job_keep: 'Пожалуйста, не закрывайте эту вкладку до конца переноса. Если она закроется, просто запустите позже снова – перенос продолжится с того же места.',
    pw_app: 'Пароль приложения (не обычный пароль)', pw_external: 'Пароль для внешнего приложения (не обычный пароль)', pw_mailprog: 'Пароль для почтовых программ', pw_imap: 'Пароль эл. почты / IMAP',
    reason: 'Причина',
    reason_unrecognized: 'Письма скопированы без ошибок, но в новом ящике не распознаются. Повторный запуск создал бы дубликаты. Пожалуйста, проверьте список ниже.',
    missing_show: 'Показать недостающие письма ({n})', missing_hint: 'Этих писем нет в новом ящике. Каждое можно скачать и проверить.', no_msgid: 'без Message-ID',
    st_unrecognized: '✗ {m} не распознаны',
    acc_remove: 'Удалить', acc_none: 'Ящиков пока нет.', err_host: 'Выберите почтовый сервис или укажите сервер.',
    label_old: 'Старый', label_new: 'Новый', provider_choose: '— выберите —',
    step1: 'Подключить старый ящик', step2: 'Подключить новый ящик', step3: 'Посмотреть (по желанию)', step4: 'Перенести',
    next_migrate: 'Перенести сейчас', next_again: 'Перенести ещё раз',
    alert_choose_src_dst: 'Выберите, откуда и куда.', alert_same: 'Источник и цель должны быть разными ящиками.',
    no_sync: '— не переносить —', new_prefix: 'новая: ', other_new: 'другая новая папка…',
    prompt_new_folder: 'Имя новой целевой папки (путь):', alert_no_folder: 'Не выбрано ни одной папки.',
    confirm_sync: 'Перенести папок: {n}?\nПисьма только копируются в новый ящик. В старом ничего не меняется и не удаляется.',
    p_other: 'Другой сервис (ввести настройки вручную)',
  },
};

const LANGS = ['de', 'en', 'ru'];
let LANG = (() => {
  try { const s = localStorage.getItem('ic_lang'); if (LANGS.includes(s)) return s; } catch {}
  const n = (navigator.language || 'de').slice(0, 2).toLowerCase();
  return LANGS.includes(n) ? n : 'en';
})();

function t(key, vars) {
  let s = I18N[LANG][key] ?? I18N.de[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(v);
  return s;
}

// Statische Texte im HTML setzen
function applyStatic() {
  document.documentElement.lang = LANG;
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.innerHTML = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });
}
