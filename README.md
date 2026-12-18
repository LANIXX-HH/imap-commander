# IMAP Commander

IMAP-Migration im Browser, ähnlich wie imapsync, mit einer Zwei-Panel-Ansicht wie im Total Commander.

## Aufbau: alles im Browser, der Server vermittelt nur

Browser können keine rohen TCP-Verbindungen öffnen und damit kein IMAP sprechen.
Ein kleiner Node.js-Dienst (imapflow) übernimmt deshalb IMAP – **ohne Zustand**:

- Postfächer, Sync-Schleife, Fortschritt, Ergebnisse und der Gmail-Zähler liegen im Browser.
- Jeder Aufruf bringt die Zugangsdaten als verschlüsselten Token mit (AES-256-GCM, Schlüssel nur auf dem Server).
  Der Server führt den Auftrag aus (Ordner auflisten, vergleichen, Paket kopieren) und behält nichts.
- Einzige Ausnahme: offene IMAP-Verbindungen werden 60 s wiederverwendet (Cache für Tempo), dann geschlossen.
- Der Mail-Inhalt fließt beim Kopieren direkt Server → Server, nicht durch den Browser.
- Folge: Mehrere Browser auf verschiedenen Geräten arbeiten völlig getrennt. Mehrere Container
  nebeneinander gehen ohne Sticky Sessions.
- **Der Tab muss offen bleiben, solange ein Sync läuft.** Wird er geschlossen, einfach später erneut starten –
  der Sync macht dort weiter (rsync-Prinzip). Die App warnt beim Schließen und hält den Bildschirm wach.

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
  Am nächsten Tag erneut starten, er macht dort weiter. Gezählt wird im Browser (Schätzung).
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

- Der Server speichert keine Zugangsdaten, weder im Arbeitsspeicher noch auf Platte. Er entschlüsselt den Token
  nur für die Dauer eines Aufrufs.
- Der Browser speichert nur den verschlüsselten Token: im Tab-Speicher (übersteht Neuladen, endet mit dem Tab)
  und bei „Auf diesem Gerät merken“ zusätzlich dauerhaft. Ohne den Server-Schlüssel ist der Token wertlos.
- `APP_SECRET` setzen: Dann bleiben Tokens über Neustarts gültig und „Merken“ ist verfügbar. Ohne `APP_SECRET`
  gilt ein Zufallsschlüssel bis zum nächsten Neustart. Wird `APP_SECRET` geändert, muss man sich neu verbinden.
- Wer den Browser auf einem Gerät mit gemerkten Postfächern benutzt, kommt an diese Postfächer –
  „Merken“ nur auf eigenen Geräten nutzen.
- Die App leitet IMAP-Passwörter weiter. Betrieb nur mit TLS (z. B. hinter Traefik) und gesetzter Basic Auth.

## Grenzen

- Die Panel-Liste zeigt die neuesten 500 Mails pro Ordner (`?limit=` bis 5000). Der Sync verarbeitet immer alle.
- Kein OAuth2 (Gmail/M365 brauchen App-Passwörter).
- Ein Sync läuft nur, solange der Tab offen ist. Abbruch, Neustart von Server oder Browser: erneut starten, er setzt fort (rsync-Prinzip).
