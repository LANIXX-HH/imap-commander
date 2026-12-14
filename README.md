# IMAP Commander

IMAP-Migration im Browser, ähnlich wie imapsync, mit einer Zwei-Panel-Ansicht wie im Total Commander.

## Warum ein Backend?

Browser können keine rohen TCP-Verbindungen öffnen und damit kein IMAP sprechen.
Ein kleiner Node.js-Dienst (imapflow) übernimmt IMAP, die Oberfläche läuft im Browser.

## Funktionen

- Beliebig viele IMAP-Konten registrieren (Verbindung wird beim Speichern getestet)
- Für Einsteiger: Anleitung mit Beispiel (öffnet sich beim ersten Besuch, danach über „? Anleitung“), Schritt-Leiste oben (1 altes Postfach → 2 neues Postfach → 3 nachsehen → 4 umziehen), Hinweise in leeren Panels
- Sprachen: Deutsch, Englisch, Russisch (Umschalter oben rechts; erster Besuch folgt der Browsersprache). Texte in `public/i18n.js`, Server-Meldungen in `messages.js`
- Voreinstellungen für über 20 Anbieter (`public/providers.js`), automatische Erkennung anhand der E-Mail-Adresse, mit Hinweisen zu App-Passwort bzw. IMAP-Freischaltung
  - Microsoft (Outlook.com/Hotmail/Live) und Proton sind enthalten, aber mit Warnung: Microsoft erlaubt seit 09/2024 nur OAuth2, Proton nur über die Bridge
- Zwei Panels: links/rechts je ein Konto, Ordner als `[ DIR ]`, Mails als Einträge
- Mail-Vorschau: F3 (Fenster) oder Strg+Q (Quick View im anderen Panel)
  - HTML in Sandbox ohne Skripte, externe Bilder standardmäßig blockiert
  - Text-, Header-Ansicht, Anhänge herunterladen
- Download als `.eml` (F9, auch mehrere markierte)
- Kopieren markierter Mails ins andere Panel (F5)
- Sync mit Ordner-Mapping
  - Auto-Mapping über Sonderordner (`\Sent`, `\Trash`, …) und Pfad
  - rechnet Trennzeichen um (`INBOX.Projekte.Alt` → `Projekte/Alt`) und erkennt `INBOX.`-Präfix
  - Dry-Run, fehlende Ordner anlegen (auch leere)
  - Dubletten-Erkennung über Message-ID (sonst Datum+Betreff+Größe), Sync ist wiederholbar
  - Flags (gelesen, markiert …) und Empfangsdatum bleiben erhalten
  - Fortschritt und Log live, Abbrechen möglich
- Die Quelle wird nie verändert. Es wird nichts gelöscht.

## Tastatur

| Taste | Aktion |
|---|---|
| Tab | Panel wechseln |
| ↑ ↓ Bild↑ Bild↓ Pos1 Ende | Cursor |
| Enter / Doppelklick | Ordner öffnen / Mail ansehen |
| Backspace | Ordner hoch |
| Leertaste / Einfg / Strg+Klick | markieren |
| Strg+A | alle Mails markieren |
| F3 | Ansicht |
| Strg+Q | Quick View |
| F5 | Kopieren ins andere Panel |
| F9 | Download .eml |
| Strg+R | Neu laden |

## Start

```bash
docker compose up -d --build
# http://localhost:8080  (Basic Auth aus docker-compose.yml)
```

Ohne Docker:

```bash
npm ci
BASIC_AUTH_USER=admin BASIC_AUTH_PASS=geheim node server.js
```

## Sicherheit

- Zugangsdaten liegen nur im Arbeitsspeicher des Containers. Nach einem Neustart müssen die Konten neu angelegt werden.
- Die App leitet IMAP-Passwörter weiter. Betrieb nur mit TLS (z. B. hinter Traefik) und gesetzter Basic Auth.
- Ein Container ist für einen Benutzer gedacht. Konten sind nicht pro Browser-Sitzung getrennt.

## Grenzen

- Die Panel-Liste zeigt die neuesten 500 Mails pro Ordner (`?limit=` bis 5000). Der Sync verarbeitet immer alle.
- Kein OAuth2 (Gmail/M365 brauchen App-Passwörter).
- Jobs laufen im Prozess. Ein Neustart bricht laufende Syncs ab, ein erneuter Start setzt dank Dublettenerkennung fort.
