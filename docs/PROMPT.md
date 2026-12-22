# Prompt: IMAP Commander – Mail-Umzug als Browser-App

## Ziel

Baue und pflege **IMAP Commander**: ein Werkzeug zum Umzug von E-Mail-Postfächern, ähnlich wie das Kommandozeilen-Tool `imapsync`, aber als Browser-App. Die Zielgruppe kann keine Kommandozeile benutzen.

Anwendungsfall: Ein Dienstleister stellt einem Kunden die Umgebung bereit. Er kann damit seine Postfächer bei einem Umzug synchronisieren, vorher nachsehen, was im alten Postfach steckt, und einzelne Mails herunterladen.

- Code: dieses Repository
- Betrieb: eigener Server, Docker Compose hinter einem Reverse Proxy (z. B. Traefik) unter einer eigenen Domain

## Zielgruppe

Sehr einfache, nicht technisch versierte Nutzer. Alles muss ohne Vorwissen und ohne Schulung verständlich sein.

## Funktionen

1. **Postfächer verbinden:** Quelle und Ziel per IMAP registrieren.
2. **Ansicht wie im Total Commander:**
   - Zwei Panels: links das alte Postfach, rechts das neue.
   - IMAP-Ordner erscheinen wie Verzeichnisse, Mails wie Dateien.
   - Bedienung per Tastatur (Tab, Enter, Markieren, F3, F5, F9) und per Maus/Touch.
3. **Mail-Vorschau** (HTML, Text, Header, Anhänge).
4. **Mails herunterladen** (.eml) und Anhänge herunterladen.
5. **Ordner-Mapping:**
   - Quellordner werden Zielordnern zugeordnet, mit automatischem Vorschlag.
   - Sonderordner, Trennzeichen und `INBOX.`-Präfix werden berücksichtigt.
6. **Sync per Klick:** mit Probelauf (Dry-Run) vorab. Die Quelle wird nie verändert oder gelöscht.

## Bedienung und Oberfläche

- **Stil:** Cloudscape Design System (AWS-Look), ohne Fremd-Fonts (DSGVO).
- **Anleitung mit Beispiel**, direkt auf der Seite integriert:
  - Beim ersten Besuch sofort sichtbar, danach jederzeit erreichbar, auch wenn die Konten schon verbunden sind.
  - In einfacher Sprache, Schritt für Schritt.
- **Anbieter-Voreinstellungen:**
  - Die Einstellungen der häufigsten Anbieter sind vorausgewählt (mindestens Gmail, live.de/Outlook, GMX, IONOS, STRATO, Yahoo und weitere aus den Top 20).
  - Hinweise, was der Nutzer vorher tun muss, z. B. App-Passwort anlegen oder IMAP freischalten.
- **Sprachen:** Deutsch, Englisch, Russisch.

## Zuverlässigkeit des Syncs (Kernfunktion)

Der Sync ist die wichtigste Funktion und muss auch bei großen Postfächern zuverlässig sein. Vorbild ist die Erfahrung von **rsync**:

- **Kein gespeicherter Zustand:** Jeder Lauf vergleicht Quelle und Ziel neu und kopiert nur die Differenz. Abbrechen und neu starten ist jederzeit gefahrlos.
- **Ordner für Ordner** statt alles vorab zu analysieren.
- **Wiederholschleife pro Ordner:** vergleichen → kopieren → vergleichen, bis nichts mehr fehlt oder kein Fortschritt mehr kommt.
- **Verbindungsabbrüche** automatisch abfangen: neu verbinden, mit Wartezeit.
- **Prüfung am Ende**, mit Ergebnis pro Ordner („vollständig“ oder „X fehlen, erneut starten“).
- **Dubletten über die Message-ID erkennen**, mit Zählung: Zwei echte Mails mit gleicher ID werden beide kopiert.
- **Gmail:**
  - Sammelordner (Alle Nachrichten, Markiert, Wichtig, Spam) sind standardmäßig nicht ausgewählt.
  - Datenmenge und Dauer werden vorab angezeigt.
  - Die Tageslimits werden eingehalten.

## Architektur (Leitplanken)

- **Keine unnötige Komplexität:** nichts bauen, was später nur stört. Keine Datenbank, keine Warteschlange, keine getrennten Worker-Dienste.
- **Möglichst alles im Browser:**
  - Postfächer, Sync-Schleife und Fortschritt liegen in der Browser-Sitzung.
  - Zentral auf dem Server liegt nichts.
  - Ziel: mehrere Browser-Sitzungen auf unterschiedlichen Clients, getrennt voneinander.
- **Der Server ist nur zustandsloser Vermittler**, weil Browser kein IMAP sprechen können.
- **Zugangsdaten im Browser merken:** verschlüsselt gespeichert, den Schlüssel kennt nur der Server.

## Zugang zur App (Login)

Statt Basic Auth soll der Zugang einfach und effektiv sein. Meine Vorstellung:

1. Der Nutzer gibt zuerst seine **alte E-Mail-Adresse** ein.
2. An diese Adresse wird **automatisch ein Link** geschickt.
3. Erst wenn klar ist, dass der Kunde Zugriff auf das Postfach hat (Klick auf den Link), geht es weiter.

Noch zu entscheiden:

- Darf jeder das Werkzeug nutzen, oder nur bestimmte Domains?
- Wird der Zugang an die bestätigte Adresse gebunden, sodass nur dieses Postfach als Quelle erlaubt ist?
- Basic Auth bleibt als Admin-Zugang.

## Bekannte Rahmenbedingungen

- **Microsoft** (Outlook.com, Hotmail, live.de): Seit 09/2024 geht IMAP nur noch mit OAuth, nicht mehr mit Passwort oder App-Passwort.
- **Gmail:**
  - Braucht ein App-Passwort, dafür muss die 2-Faktor-Anmeldung aktiv sein.
  - Tageslimits per IMAP: 2500 MB Download, 500 MB Upload.
- **GMX und WEB.DE:** IMAP muss vorher in den Einstellungen erlaubt werden.
- **Proton:** nur über die Proton Bridge erreichbar, wird nicht unterstützt.
- **Docker:** Container haben oft kein IPv6. Deshalb IPv4 bevorzugen und kurze Verbindungs-Timeouts setzen.

## Offene Punkte

- Fehler **„Unknown Mailbox“** beim Anklicken einer Mail mit Gmail. Ursache ist noch unklar. Das Fehlerlog zeigt den mitgeschickten Ordnernamen.
- Login per Link an die alte Adresse (siehe oben) umsetzen.

## Arbeitsweise

- Knapp und direkt kommunizieren. Eigene Vermutungen sofort aussprechen.
- Bei jeder Bitte um Informationen sagen, wofür genau sie gebraucht werden.
- Erst mit der vorhandenen Evidenz selbst gründlich analysieren, bevor nachgefragt wird.
- Bei jeder Änderung sagen, was geändert wurde und warum.
- **Nie eigenmächtig etwas entfernen oder umstrukturieren.** Nur ändern, worum ich bitte. Entfernen oder Verschieben vorher fragen.
- Klare, einfache Befehle, keine „Bash-Magie“.
- Vor größeren Umbauen erst die Liste zeigen, was gebaut wird, dann umsetzen.
- Änderungen testen (auch Abbruch und Wiederanlauf) und ins Repo pushen.
