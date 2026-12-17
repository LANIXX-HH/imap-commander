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
- Sync mit Ordner-Mapping (nach dem rsync-Prinzip, siehe unten)
  - Auto-Mapping über Sonderordner (`\\Sent`, `\\Trash`, …) und Pfad
  - rechnet Trennzeichen um (`INBOX.Projekte.Alt` → `Projekte/Alt`) und erkennt `INBOX.`-Präfix
  - Gmail-Sammelordner („Alle Nachrichten“, „Markiert“, „Wichtig“, Spam) sind standardmäßig abgewählt
  - Dry-Run mit Datenmenge und – bei Gmail – geschätzter Dauer in Tagen
  - Flags (gelesen, markiert …) und Empfangsdatum bleiben erhalten
  - Ergebnis pro Ordner: „vollständig“ oder „X fehlen – erneut starten“
- Zugangsdaten optional „auf diesem Gerät merken“ (siehe Sicherheit)
- Die Quelle wird nie verändert. Es wird nichts gelöscht.

## Wie der Sync arbeitet (rsync-Prinzip)

Es gibt keinen gespeicherten Zustand. Jeder Lauf vergleicht Quelle und Ziel neu und kopiert nur, was fehlt.

- Ordner für Ordner: vergleichen → fehlende kopieren → erneut vergleichen, bis nichts mehr fehlt
  oder ein Durchgang keinen Fortschritt bringt (max. 3 Kopier-Durchgänge).
- Erkennung über die Message-ID (sonst Datum+Betreff+Größe), gezählt: Gibt es eine Message-ID
  zweimal in der Quelle und einmal im Ziel, wird eine Mail kopiert.
- Verbindungsabbruch: neu verbinden nach 5 s, 10 s, 20 s. Danach gilt der Ordner als fehlgeschlagen.
  Scheitern zwei Ordner hintereinander an der Verbindung, hält der Job an.
- Eine Mail, deren Upload kurz vor dem Abbruch noch ankam, wird beim nächsten Vergleich erkannt und nicht doppelt kopiert.
- Gmail-Tageslimits (2500 MB Download, 500 MB Upload per IMAP): Der Job stoppt vorher sauber.
  Am nächsten Tag erneut starten, er macht dort weiter. Gezählt wird im laufenden Prozess (Schätzung).
- Abbruch, Fehler, Neustart des Containers: einfach erneut starten.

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

- Zugangsdaten liegen auf dem Server nur im Arbeitsspeicher. Auf Platte wird nichts gespeichert.
- „Auf diesem Gerät merken“ (nur wenn `APP_SECRET` gesetzt ist): Der Browser speichert einen mit AES-256-GCM
  verschlüsselten Block, den Schlüssel kennt nur der Server. Der Browser-Speicher allein ist damit wertlos.
  Beim Öffnen der Seite werden gemerkte Postfächer automatisch verbunden, auch nach einem Container-Neustart.
  Wer den Browser auf diesem Gerät benutzt, kommt aber an die Postfächer – nur auf eigenen Geräten nutzen.
  Wird `APP_SECRET` geändert, sind alle gemerkten Einträge ungültig.
- Die App leitet IMAP-Passwörter weiter. Betrieb nur mit TLS (z. B. hinter Traefik) und gesetzter Basic Auth.
- Ein Container ist für einen Benutzer gedacht. Konten sind nicht pro Browser-Sitzung getrennt.

## Grenzen

- Die Panel-Liste zeigt die neuesten 500 Mails pro Ordner (`?limit=` bis 5000). Der Sync verarbeitet immer alle.
- Kein OAuth2 (Gmail/M365 brauchen App-Passwörter).
- Jobs laufen im Prozess. Ein Neustart bricht laufende Syncs ab, ein erneuter Start setzt fort (rsync-Prinzip).
