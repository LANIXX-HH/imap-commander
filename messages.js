// Fehlermeldungen des Servers in DE / EN / RU. Die Sprache kommt vom Browser über den Header X-Lang.
// (Die Texte des Sync-Protokolls stehen in public/i18n.js, weil die Sync-Schleife im Browser läuft.)
const MSG = {
  de: {
    required: 'Server, E-Mail-Adresse und Passwort sind Pflicht',
    msg_not_found: 'Nachricht nicht gefunden',
    att_not_found: 'Anhang nicht gefunden',
    invalid_token: 'Die gespeicherte Verbindung ist nicht mehr gültig. Bitte das Postfach neu verbinden.',
    same_account: 'Quelle und Ziel sind dasselbe Postfach',
  },
  en: {
    required: 'Server, email address and password are required',
    msg_not_found: 'Email not found',
    att_not_found: 'Attachment not found',
    invalid_token: 'The saved connection is no longer valid. Please connect the mailbox again.',
    same_account: 'Source and target are the same mailbox',
  },
  ru: {
    required: 'Сервер, адрес эл. почты и пароль обязательны',
    msg_not_found: 'Письмо не найдено',
    att_not_found: 'Вложение не найдено',
    invalid_token: 'Сохранённое подключение больше не действительно. Подключите ящик заново.',
    same_account: 'Источник и цель – один и тот же ящик',
  },
};

function tr(lang, key, vars) {
  let s = (MSG[lang] || MSG.de)[key] ?? MSG.de[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(v);
  return s;
}

const langOf = (req) => { const l = String(req.headers['x-lang'] || '').slice(0, 2); return MSG[l] ? l : 'de'; };

module.exports = { tr, langOf };
