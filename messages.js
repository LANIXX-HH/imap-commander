// Server-Meldungen (Job-Log und Fehler) in DE / EN / RU.
// Die Sprache kommt vom Browser über den Header X-Lang.
const MSG = {
  de: {
    account_not_found: 'Konto nicht gefunden',
    required: 'Server, E-Mail-Adresse und Passwort sind Pflicht',
    msg_not_found: 'Nachricht nicht gefunden',
    att_not_found: 'Anhang nicht gefunden',
    no_mapping: 'Kein Ordner-Mapping angegeben',
    create_folder: 'Lege Zielordner an: {folder}',
    analyse: 'Analysiere {from} → {to}',
    missing_skip: '  Zielordner {to} fehlt und wird nicht angelegt – übersprungen',
    counts: '  Quelle: {s}, Ziel: {d}, zu kopieren: {m}',
    folder_err: '  Fehler bei {from} → {to}: {e} – Ordner übersprungen',
    dry_done: 'Dry-Run: nichts kopiert.',
    create_err: '  Ordner {to} konnte nicht angelegt werden: {e}',
    uid_err: '  Fehler bei UID {uid} in {from}: {e}',
    done_pair: 'Fertig: {from} → {to}',
    job_done: 'Job abgeschlossen. Kopiert: {copied}, übersprungen (schon vorhanden): {skipped}, Fehler: {errors}',
    job_cancelled: 'Job abgebrochen. Kopiert: {copied}, übersprungen (schon vorhanden): {skipped}, Fehler: {errors}',
    job_failed: 'Job abgebrochen: {e}',
  },
  en: {
    account_not_found: 'Account not found',
    required: 'Server, email address and password are required',
    msg_not_found: 'Email not found',
    att_not_found: 'Attachment not found',
    no_mapping: 'No folder mapping given',
    create_folder: 'Creating target folder: {folder}',
    analyse: 'Analysing {from} → {to}',
    missing_skip: '  Target folder {to} is missing and will not be created – skipped',
    counts: '  Source: {s}, target: {d}, to copy: {m}',
    folder_err: '  Error with {from} → {to}: {e} – folder skipped',
    dry_done: 'Dry run: nothing copied.',
    create_err: '  Folder {to} could not be created: {e}',
    uid_err: '  Error with UID {uid} in {from}: {e}',
    done_pair: 'Done: {from} → {to}',
    job_done: 'Job finished. Copied: {copied}, skipped (already there): {skipped}, errors: {errors}',
    job_cancelled: 'Job cancelled. Copied: {copied}, skipped (already there): {skipped}, errors: {errors}',
    job_failed: 'Job aborted: {e}',
  },
  ru: {
    account_not_found: 'Ящик не найден',
    required: 'Сервер, адрес эл. почты и пароль обязательны',
    msg_not_found: 'Письмо не найдено',
    att_not_found: 'Вложение не найдено',
    no_mapping: 'Не задано сопоставление папок',
    create_folder: 'Создаю целевую папку: {folder}',
    analyse: 'Анализ {from} → {to}',
    missing_skip: '  Целевой папки {to} нет, и она не будет создана – пропущено',
    counts: '  Источник: {s}, цель: {d}, копировать: {m}',
    folder_err: '  Ошибка {from} → {to}: {e} – папка пропущена',
    dry_done: 'Пробный запуск: ничего не скопировано.',
    create_err: '  Не удалось создать папку {to}: {e}',
    uid_err: '  Ошибка с UID {uid} в {from}: {e}',
    done_pair: 'Готово: {from} → {to}',
    job_done: 'Перенос завершён. Скопировано: {copied}, пропущено (уже есть): {skipped}, ошибок: {errors}',
    job_cancelled: 'Перенос прерван. Скопировано: {copied}, пропущено (уже есть): {skipped}, ошибок: {errors}',
    job_failed: 'Перенос остановлен: {e}',
  },
};

function tr(lang, key, vars) {
  let s = (MSG[lang] || MSG.de)[key] ?? MSG.de[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(v);
  return s;
}

const langOf = (req) => { const l = String(req.headers['x-lang'] || '').slice(0, 2); return MSG[l] ? l : 'de'; };

module.exports = { tr, langOf };
