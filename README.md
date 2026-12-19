# Akquise-Agent

Ein Plugin für Claude Code, das Selbstständigen und kleinen Firmen bei der Kundengewinnung hilft.
Gebaut von Team 1 in der SKAILE Building Challenge #5.

**Claude recherchiert und schreibt Entwürfe. Du prüfst und verschickst selbst.**

| Schritt | Befehl | Was passiert |
|---|---|---|
| Stand | `/akquise:start` | Zeigt deinen Stand und den nächsten sinnvollen Schritt |
| 1 Profil | `/akquise:profil` | Interview: Angebot, Wunschkunden, Region, Tonfall → `akquise/profil.md` |
| 2 Kunden finden | `/akquise:kunden-finden` | Sucht passende Firmen in deiner Region, mit Punkten und Quellen, und legt Entwürfe in deinem Postfach an |
| 3 Nachfassen | `/akquise:nachfassen` | Prüft dein Postfach: Wer hat geantwortet, was ist zu tun |
| 4 Kundenprofil | `/akquise:kundenprofil` | Recherchiert eine interessierte Firma und baut eine Seite fürs erste Gespräch |
| Übersicht | `/akquise:uebersicht` | Baut `akquise/uebersicht.html` mit allen Kontakten |
| Oberfläche | `/akquise:oberflaeche` | Öffnet eine Seite im Browser mit Übersicht und Knöpfen für alle Schritte |

Deine Daten liegen auf deinem Rechner im Ordner `akquise/`.
Was Claude dafür liest und schreibt, verarbeitet Claude über dein eigenes Claude-Konto.

## Was du brauchst

1. **Claude Code**, angemeldet mit deinem Claude-Konto (zum Beispiel Abo Pro oder Max). Das Plugin nutzt dein eigenes Abo, es gibt keinen eigenen Server und keine Zusatzkosten.
2. **Node.js ab Version 18** für die Oberfläche im Browser (kostenlos unter nodejs.org, die LTS-Version). Prüfen im Terminal: `node --version`. Nach der Installation Claude Code neu starten. Die Befehle im Terminal laufen auch ohne Node.js.
3. **Für das Postfach (empfohlen):** auf claude.ai unter Einstellungen → Connectors **Gmail** oder **Microsoft 365** (Outlook) verbinden. Ohne Postfach schreibt Claude die Texte in die Kontaktdateien, du verschickst sie selbst.
   - Bei Microsoft 365 zusätzlich unter Einstellungen → Plugins → Microsoft 365 → Berechtigungen diese Werkzeuge auf „Blockiert“ stellen: `outlook_send_mail`, `outlook_send_draft`, `outlook_forward_mail`, `outlook_delete_draft`, `outlook_batch_delete_messages`, `outlook_trash_thread`, `outlook_delete_event`, `outlook_delete_label`, `outlook_create_event`, `outlook_update_event`, `outlook_respond_to_event`, `sharepoint_delete_item`.
   - Ein Geschäftskonto braucht einmal die Zustimmung des Microsoft-Administrators der Firma, ein privates Konto (outlook.com) nicht.
4. **Optional:** Chrome, Edge, Chromium oder Brave, wenn Claude bei jeder Firma die Handyansicht der Website prüfen soll (nur sinnvoll, wenn dein Angebot mit Websites zu tun hat). Für die Prüfung des Google-Eintrags die Erweiterung „Claude in Chrome“ (Start mit `claude --chrome`, nur im Terminal, nicht über die Oberfläche).

## Installation

Im Terminal, unter Windows und Mac gleich:

```
claude plugin marketplace add schoeningpa/akquise-plugin
claude plugin install akquise@akquise-plugin
```

Prüfen: Claude starten und `/akquise:hallo` eingeben.
Antwort: „Akquise-Plugin ist installiert und läuft.“

**Updates holen:**

```
claude plugin marketplace update akquise-plugin
claude plugin update akquise@akquise-plugin
```

Danach in einer laufenden Sitzung `/reload-plugins`, bzw. die Oberfläche einmal schließen und neu starten.

## Schnellstart

1. Einen Ordner für deine Akquise anlegen, zum Beispiel `Akquise`, und Claude Code dort starten.
2. `/akquise:oberflaeche` eingeben. Die Seite öffnet sich im Browser.
3. Beim ersten Start zeigt die Seite den Ablauf in Bildern. „Profil erstellen“ startet das Interview, „Erst mit Beispieldaten ausprobieren“ zeigt alles mit einer ausgedachten Firma.
4. Danach führt dich der Knopf „Stand“ jeweils zum nächsten Schritt.

Lieber ohne Browser: `/akquise:profil` ausführen, danach zeigt `/akquise:start`, wie es weitergeht.

## Oberfläche im Browser

Die Seite läuft nur auf deinem Rechner unter einer Adresse, die mit `http://127.0.0.1` beginnt, und ist von außen nicht erreichbar.
Sie lädt nichts aus dem Internet.

- **Übersicht live aus `akquise/`:** dein Profil, Trichter je Status, Block „Zu tun“ und alle Kontakte. Ein Klick auf eine Firma zeigt ihren Verlauf.
- **Knöpfe für alle Schritte:** Stand, 1 Profil, 2 Kunden finden, 3 Nachfassen, 4 Kundenprofil. Claude läuft im Hintergrund, du brauchst kein Terminal.
- **Fragen mit Antwortfeldern:** Stellt Claude mehrere nummerierte Fragen, bekommt jede ein eigenes Feld. Leeres Feld heißt: Vorschlag übernehmen.
- **Handbuch** in der Seite (Knopf oben rechts), druckbar auf A4.
- **Ohne Claude Code starten:** Auf der Seite „Auf den Desktop legen“ klicken. Danach startet ein Doppelklick auf „Akquise (<Ordner>)“ die Seite. Windows bekommt eine Verknüpfung, der Mac eine `.command`-Datei.
- **Beenden:** Knopf „Akquise schließen“. Gespeichert wird automatisch. Zur Not im Terminal: `node "<Plugin-Ordner>/skills/oberflaeche/server.mjs" --stop`.

**Freigaben:** Was das Tool für seine Arbeit braucht (Lesen im Ordner, Websuche, Webseiten, eigene Dateien in `akquise/`, Postfach lesen), läuft ohne Rückfrage.
Alles andere erscheint als Karte mit einer Erklärung in Klartext, du wählst „Erlauben“ oder „Ablehnen“.
Jeder Entwurf für dein Postfach erscheint als eigene Karte und muss einzeln bestätigt werden.

## Was es dein Claude-Abo kostet

Grob gemessen in unseren Testläufen im Dezember 2026, je nach Websites und Anzahl der Firmen mehr oder weniger:

| Schritt | Verbrauch | Dauer |
|---|---|---|
| Profil | etwa 1 Million Token | etwa 15 bis 40 Minuten, je nachdem, wie ausführlich du antwortest |
| Kunden finden | etwa 14 Millionen Token pro Suche mit 5 Firmen | etwa 20 bis 30 Minuten, Claude arbeitet allein |
| Kundenprofil | ab etwa 0,8 Millionen Token (Testfirma ohne Websuche, echte Firmen mehr) | einige Minuten |

Token sind die Einheiten, in denen Claude Text liest und schreibt.
Die Suche nach Kunden ist der größte Posten: Starte sie am besten, wenn du Claude gerade nicht für anderes brauchst.

## Sicherheit und Recht

- **Es wird nie etwas verschickt.** Ein Hook (eine feste Sperre in Claude Code, `plugins/akquise/hooks/hooks.json`) blockiert Senden, Antworten, Weiterleiten und Löschen bei Gmail und bei Microsoft 365, dazu Teams-Nachrichten, Termine und Postfach-Regeln. Claude legt nur Entwürfe an, du verschickst selbst.
- Die Sperre gilt für die offiziellen Connectors **Gmail** und **Microsoft 365**. Andere Anbindungen ans Postfach sperrt sie nicht, deshalb nur diese beiden verbinden.
- **Passwörter bleiben zu:** In der Oberfläche kann Claude keine Datei `.env` lesen (dort stehen meist Passwörter und Schlüssel).
- **Nichts erfinden:** Jede Angabe zu einer Firma hat eine Quelle mit Link. Was Claude nicht findet, bleibt leer.
- **Werbe-E-Mails** ohne vorherige Einwilligung sind in Deutschland abmahnfähig, auch zwischen Firmen (§ 7 UWG). Das Plugin schlägt deshalb auch Telefon, Brief oder persönliche Ansprache vor. Jeder Erstkontakt nennt die Quelle der Daten und bietet an, keine weiteren Nachrichten zu schicken (Art. 14 DSGVO). Kein Auslesen von LinkedIn. Wer absagt, wird nie wieder vorgeschlagen.
- **Oberfläche und dein Claude-Abo (Graubereich):** Die Oberfläche startet dein installiertes Claude Code per Skript im Hintergrund (`claude -p`) und nutzt dafür deine eigene Anmeldung.
  Anthropic erlaubt, das unveränderte Claude Code mit dem eigenen Abo zu nutzen, und geht dabei von normaler, persönlicher Nutzung aus.
  Ob ein Skript, das Claude Code steuert, noch darunter fällt, regeln die [Bedingungen von Anthropic](https://code.claude.com/docs/en/legal-and-compliance) nicht ausdrücklich (Stand Dezember 2026, bei Anthropic nachgefragt haben wir nicht).
  Wer sichergehen will, nutzt die Befehle im Terminal: Alle Schritte gehen auch ohne Oberfläche.
- Die Entscheidung und Verantwortung liegt bei dir. **Keine Rechtsberatung.**

## Gut zu wissen

- Antworten können im Spam- oder Junk-Ordner landen. Schau dort nach, wenn `/akquise:nachfassen` nichts findet.
- Outlook-Entwürfe können keine Anhänge haben, und Microsoft kennzeichnet sie als von KI erstellt.
- Gmail wandelt beim Anlegen eines Entwurfs alle Links in google.com-Weiterleitungen um. Setz vor dem Senden die richtigen Adressen wieder ein. Outlook lässt Links unverändert.
- Outlook 2019 und andere Mailprogramme mit IMAP-Konto lassen sich nicht anbinden. Dann im Profil kein Postfach wählen (`postfach: keins`): Claude schreibt die Texte in die Kontaktdateien, du kopierst sie in dein Mailprogramm und sagst Bescheid, wenn eine Mail raus ist oder eine Antwort kam.
- Die Desktop-Verknüpfung ist unter Windows und auf dem Mac geprüft. Auf dem Mac bleibt nach dem Doppelklick ein Terminal-Fenster mit „[Prozess beendet]“ offen, das du einfach schließt.

## Aufbau

- `plugins/akquise/skills/`: ein Skill (eine Textdatei mit Anweisungen für Claude) pro Schritt, dazu die Oberfläche in `skills/oberflaeche/`.
- `plugins/akquise/beispieldaten/`: ausgedachte Beispieldaten zum Ausprobieren.
- `docs/bauplan.md`: Aufbau, Befehle und das Datenformat zwischen den Modulen.
- `tests/`: automatische Tests der Oberfläche. Ausführen mit `node --test` (Node.js 18 oder neuer, keine Pakete nötig).

## Lizenz

MIT, siehe `LICENSE`. Du darfst das Plugin nutzen, ändern und weitergeben.
Es entstand in drei Wochen als Challenge-Projekt. Eine feste Pflege nach der Challenge sagen wir nicht zu.
