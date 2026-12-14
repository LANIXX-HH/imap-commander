// Voreinstellungen der häufigsten E-Mail-Anbieter (IMAP, Port 993, SSL/TLS).
// hint: kurzer Hinweis in einfacher Sprache, was der Nutzer vorher tun muss.
// domains: zur automatischen Erkennung anhand der E-Mail-Adresse.
const PROVIDERS = [
  { id: 'gmail', name: 'Gmail / Google Mail', host: 'imap.gmail.com', domains: ['gmail.com', 'googlemail.com'],
    hint: 'Gmail braucht ein <b>App-Passwort</b> statt Ihres normalen Passworts. Dafür muss die 2-Faktor-Anmeldung aktiv sein. App-Passwort erstellen: <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">myaccount.google.com/apppasswords</a>' },
  { id: 'gmx', name: 'GMX', host: 'imap.gmx.net', domains: ['gmx.de', 'gmx.net', 'gmx.at', 'gmx.ch', 'gmx.com'],
    hint: 'Bei GMX müssen Sie den Zugriff einmal erlauben: GMX im Browser öffnen → <b>Einstellungen → POP3/IMAP Abruf</b> → „POP3 und IMAP Zugriff erlauben“ anhaken → Speichern.' },
  { id: 'webde', name: 'WEB.DE', host: 'imap.web.de', domains: ['web.de'],
    hint: 'Bei WEB.DE müssen Sie den Zugriff einmal erlauben: WEB.DE im Browser öffnen → <b>Einstellungen → POP3/IMAP Abruf</b> → „POP3 und IMAP Zugriff erlauben“ anhaken → Speichern.' },
  { id: 'tonline', name: 'Telekom / T-Online', host: 'secureimap.t-online.de', domains: ['t-online.de', 'magenta.de'],
    hint: 'Die Telekom braucht ein eigenes <b>„Passwort für E-Mail-Programme“</b>, nicht Ihr normales Login-Passwort. Sie legen es im Telekom E-Mail Center unter Einstellungen an.' },
  { id: 'microsoft', name: 'Outlook.com / Hotmail / Live (Microsoft)', host: 'outlook.office365.com',
    domains: ['outlook.com', 'outlook.de', 'hotmail.com', 'hotmail.de', 'live.com', 'live.de', 'msn.com'], warn: true,
    hint: '<b>Achtung:</b> Microsoft erlaubt seit September 2024 keine Anmeldung mit Passwort oder App-Passwort mehr für IMAP. Dieses Werkzeug kann Microsoft-Postfächer deshalb derzeit nicht verbinden. Bitte sprechen Sie Ihren Betreuer an.' },
  { id: 'yahoo', name: 'Yahoo Mail', host: 'imap.mail.yahoo.com', domains: ['yahoo.com', 'yahoo.de', 'ymail.com'],
    hint: 'Yahoo braucht ein <b>App-Passwort</b>: Yahoo Kontosicherheit → „App-Passwort generieren“.' },
  { id: 'icloud', name: 'iCloud (Apple)', host: 'imap.mail.me.com', domains: ['icloud.com', 'me.com', 'mac.com'],
    hint: 'iCloud braucht ein <b>app-spezifisches Passwort</b>: <a href="https://account.apple.com" target="_blank" rel="noopener">account.apple.com</a> → Anmelden und Sicherheit → App-spezifische Passwörter.' },
  { id: 'ionos', name: 'IONOS (1&1)', host: 'imap.ionos.de', domains: ['online.de', 'onlinehome.de'],
    hint: 'Benutzername ist Ihre vollständige E-Mail-Adresse, Passwort ist das Passwort des Postfachs.' },
  { id: 'strato', name: 'STRATO', host: 'imap.strato.de', domains: [],
    hint: 'Benutzername ist Ihre vollständige E-Mail-Adresse, Passwort ist das Passwort des Postfachs.' },
  { id: 'vodafone', name: 'Vodafone / Arcor / Kabel Deutschland', host: 'imap.vodafonemail.de',
    domains: ['vodafone.de', 'vodafonemail.de', 'arcor.de', 'kabelmail.de', 'kabelbw.de', 'unitybox.de', 'unitymedia.de'],
    hint: 'Vodafone braucht Ihr <b>E-Mail-/IMAP-Passwort</b>. Es ist nicht dasselbe wie das Passwort für MeinVodafone.' },
  { id: 'freenet', name: 'freenet', host: 'mx.freenet.de', domains: ['freenet.de'],
    hint: 'Bei freenet muss der Zugriff für E-Mail-Programme in den Einstellungen des Postfachs eingeschaltet sein.' },
  { id: 'aol', name: 'AOL', host: 'imap.aol.com', domains: ['aol.com', 'aol.de', 'aim.com'],
    hint: 'AOL braucht ein <b>App-Passwort</b>: AOL Kontosicherheit → „App-Passwort generieren“.' },
  { id: 'posteo', name: 'Posteo', host: 'posteo.de', domains: ['posteo.de', 'posteo.net'], hint: '' },
  { id: 'mailboxorg', name: 'mailbox.org', host: 'imap.mailbox.org', domains: ['mailbox.org'], hint: '' },
  { id: 'mailde', name: 'mail.de', host: 'imap.mail.de', domains: ['mail.de'], hint: '' },
  { id: 'o2', name: 'o2 (o2online.de)', host: 'mail.o2online.de', domains: ['o2online.de'], hint: '' },
  { id: 'netcologne', name: 'NetCologne', host: 'imap.netcologne.de', domains: ['netcologne.de'], hint: '' },
  { id: 'hetzner', name: 'Hetzner (konsoleH)', host: 'mail.your-server.de', domains: [],
    hint: 'Benutzername ist meist die vollständige E-Mail-Adresse.' },
  { id: 'zoho', name: 'Zoho Mail (EU)', host: 'imap.zoho.eu', domains: ['zohomail.eu'],
    hint: 'IMAP muss in den Zoho-Einstellungen eingeschaltet sein. Mit 2-Faktor-Anmeldung brauchen Sie ein App-Passwort.' },
  { id: 'yandex', name: 'Yandex', host: 'imap.yandex.com', domains: ['yandex.com', 'yandex.ru', 'ya.ru'],
    hint: 'Yandex braucht ein <b>App-Passwort</b> für E-Mail-Programme.' },
  { id: 'mailru', name: 'Mail.ru', host: 'imap.mail.ru', domains: ['mail.ru', 'inbox.ru', 'list.ru', 'bk.ru'],
    hint: 'Mail.ru braucht ein <b>Passwort für externe Anwendungen</b>.' },
  { id: 'proton', name: 'Proton Mail', host: '', domains: ['proton.me', 'protonmail.com'], warn: true,
    hint: '<b>Achtung:</b> Proton Mail ist nur über die „Proton Mail Bridge“ auf einem eigenen Rechner per IMAP erreichbar. Das wird hier nicht unterstützt.' },
  { id: 'other', name: 'Anderer Anbieter (Einstellungen selbst eingeben)', host: '', domains: [],
    hint: 'Die Serverdaten finden Sie meist auf der Hilfeseite Ihres Anbieters unter „IMAP“.' },
];

function providerByEmail(email) {
  const d = String(email || '').split('@')[1]?.toLowerCase().trim();
  if (!d) return null;
  return PROVIDERS.find((p) => p.domains.includes(d)) || null;
}
