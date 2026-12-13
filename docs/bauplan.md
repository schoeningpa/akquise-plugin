# Bauplan Akquise-Plugin (Auszug)

Auszug aus dem Bauplan von Team 1: Aufbau, Befehle, Datenformat und Spielregeln. Arbeitspakete, Termine und Beschlüsse des Teams stehen nur im internen Team-Repo.

---

## 1. Ziel in einem Satz

Ein Claude-Code-Plugin, das Selbstständigen hilft, passende Kunden zu finden, sie sauber anzuschreiben und dranzubleiben: **Claude recherchiert und schreibt Entwürfe, der Mensch prüft und verschickt.**

Entstanden in der SKAILE Building Challenge #5 (Abgabe 13.12.2026).

## 2. So ist es gebaut

- **Ein Plugin `akquise`** in diesem Repo. Jeder installiert es in sein eigenes Claude Code.
- **Ein Skill pro Modul.** Ein Skill ist eine Textdatei (`SKILL.md`), die Claude sagt, was es in diesem Schritt tun soll. Man ruft ihn als Befehl auf, z. B. `/akquise:profil`.
- **Daten bleiben beim Nutzer**, im Ordner `akquise/` dort, wo er Claude startet. Nichts davon kommt ins Repo.
- **Postfach über einen offiziellen Connector** (claude.ai → Einstellungen → Connectors): **Gmail** oder **Microsoft 365** für Outlook. Welches, steht in `profil.md` im Feld `postfach`.
- **Kein Server im Internet, keine Datenbank, kein Hintergrundbetrieb.** Alles läuft, wenn der Nutzer einen Befehl startet. Die Oberfläche (3.1) ist ein kleiner Server nur auf dem eigenen Rechner.

```
Modul 1 Profil  ─►  Modul 2 Kunden finden  ─►  (Mensch verschickt)  ─►  Modul 3 Nachfassen  ─►  Modul 4 Kundenprofil
  profil.md           kontakte/<firma>.json                               Status + Entwürfe          profile/<firma>.html
                                    ▲                                                                       │
                                    └──────────────  Klammer: /akquise:start + uebersicht.html  ◄────────────┘
```

## 3. Befehle

| Befehl | Modul | Wer baut | Liest | Schreibt |
|---|---|---|---|---|
| `/akquise:start` | Klammer | Dennis | alles in `akquise/` | nichts, zeigt Stand + nächsten Schritt |
| `/akquise:profil` | 1 Profil | Andreas | (nichts, Interview) | `akquise/profil.md` |
| `/akquise:kunden-finden` | 2 Kunden finden | Soeren | `profil.md` | `akquise/kontakte/<id>.json`, Entwürfe im Postfach |
| `/akquise:nachfassen` | 3 Nachfassen | Simone | `profil.md`, `kontakte/*.json`, Postfach | Status in `kontakte/*.json`, Entwürfe im Postfach |
| `/akquise:kundenprofil` | 4 Kundenprofil | Johann | `profil.md`, ein `kontakte/<id>.json` | `akquise/profile/<id>.html` |
| `/akquise:uebersicht` | Klammer | Dennis | alles in `akquise/` | `akquise/uebersicht.html` |
| `/akquise:oberflaeche` | Klammer | Dennis | alles in `akquise/` | nichts selbst, startet die anderen Module im Hintergrund |

### 3.1 Oberfläche im Browser

`/akquise:oberflaeche` startet einen kleinen lokalen Server (Node.js 18 oder neuer) und öffnet eine Seite auf `127.0.0.1`.
Die Seite zeigt die Übersicht live aus `akquise/` und hat Knöpfe für Stand, Profil, Kunden finden, Nachfassen und Kundenprofil.
Jeder Knopf startet einen Claude-Lauf im Hintergrund mit dem jeweiligen Modulbefehl, die Module selbst bleiben unverändert.
Was das Tool für seine Arbeit sowieso braucht (Lesen im Projekt, Websuche, Webseiten, eigene Dateien in `akquise/`, das eigene Handyansicht-Skript, Postfach lesen), läuft ohne Rückfrage Alles andere erscheint als Freigabekarte (Erlauben, Ablehnen).
Entwürfe erscheinen als Entwurfskarte, versendet wird nie. Dateien `.env` (Passwörter, Schlüssel) kann Claude in der Oberfläche nicht lesen.
Test im Repo: `node --test tests/oberflaeche/*.test.mjs`.

## 4. Übergabedateien (der Vertrag zwischen den Modulen)

Die Übergabedateien sind der wichtigste Teil des Bauplans. Solange sich jeder daran hält, kann jeder sein Modul allein bauen und testen. **Neue Felder dürfen dazukommen, vorhandene werden nie umbenannt oder gelöscht.**

Beispiele für alle Dateien liegen in `plugins/akquise/beispieldaten/akquise/`. Damit testet jeder sein Modul, ohne auf die anderen zu warten.

### 4.1 `akquise/profil.md` (Modul 1 schreibt, alle lesen)

Kopf mit festen Feldern (YAML), darunter feste Überschriften in dieser Reihenfolge:

| Feld im Kopf | Pflicht | Inhalt |
|---|---|---|
| `schema` | ja | immer `1` |
| `erstellt` | ja | Datum `JJJJ-MM-TT` |
| `name`, `firma` | ja | Absender |
| `absender_email` | ja | Adresse, von der verschickt wird |
| `postfach` | ja | `gmail`, `outlook` oder `keins` |
| `region` | ja | z. B. „Oberhausen und 30 km“ |
| `branchen` | ja | Liste der Zielbranchen |
| `ausschluesse` | nein | Liste: wen man nicht anschreiben will |
| `erstkontakt_weg` | ja | `email`, `telefon`, `brief` oder `persoenlich` |
| `anrede` | ja | `du` oder `sie` |
| `datenschutz_link` | nein | Link zur eigenen Datenschutzerklärung oder `null`. Modul 1 fragt danach. Nur mit Link nennen die Module Namen aus dem Impressum |
| `max_kontakte_pro_lauf` | ja | Zahl, Standard `5` |
| `nachfassen_nach_tagen` | ja | Zahl, Standard `5`: ab wann ein Kontakt als `keine_antwort` gilt |

Überschriften: `## Angebot`, `## Wunschkunde`, `## Bedarfssignale` (woran man erkennt, dass jemand das Angebot braucht), `## Nutzen in einem Satz`, `## Tonfall`, `## Was ich nicht will`.

### 4.2 `akquise/kontakte/<id>.json` (Modul 2 legt an, Modul 3 ändert, Modul 4 liest)

`<id>` = Firmenname klein, ohne Umlaute und Leerzeichen, z. B. `elektro-muster-gmbh`.

```json
{
  "schema": 1,
  "id": "elektro-muster-gmbh",
  "firma": "Elektro Muster GmbH",
  "branche": "Elektroinstallation",
  "ort": "Oberhausen",
  "website": "https://www.elektro-muster.example",
  "quelle": { "art": "websuche", "url": "https://www.elektro-muster.example/impressum", "datum": "2026-11-30" },
  "ansprechpartner": { "name": "Max Muster", "rolle": "Geschäftsführer" },
  "kontakt": { "email": "info@elektro-muster.example", "telefon": "0208 000000", "email_quelle": "Impressum", "anschrift": "Musterstraße 1, 46045 Oberhausen" },
  "passung": { "punkte": 7, "begruendung": "Handwerksbetrieb in der Region, sucht Personal", "signale": ["Stellenanzeige seit 3 Monaten"] },
  "erstkontakt": { "weg": "email", "entwurf_id": "r123", "thread_id": null, "link": null, "betreff": "...", "versendet_am": null, "text": null },
  "einwilligung": { "liegt_vor": false, "notiz": "" },
  "status": "entwurf",
  "naechster_schritt": { "was": "Entwurf prüfen und selbst verschicken", "faellig": "2026-12-01" },
  "kundenprofil": null,
  "verlauf": [
    { "datum": "2026-11-30", "status": "neu", "von": "kunden-finden", "notiz": "angelegt" },
    { "datum": "2026-11-30", "status": "entwurf", "von": "kunden-finden", "notiz": "Gmail-Entwurf angelegt" }
  ]
}
```

Regeln: Felder nie löschen, nur ergänzen. Jede Statusänderung bekommt eine Zeile in `verlauf`. Unbekanntes bleibt `null`.

`erstkontakt.thread_id` und `erstkontakt.link` stammen aus der Antwort des Postfach-Werkzeugs (Gmail oder Outlook) beim Anlegen des Entwurfs. Damit erkennt Modul 3 den Versand sicherer. `erstkontakt.text` enthält Betreff und Text bzw. den Gesprächsleitfaden oder Brieftext, wenn es keinen Entwurf im Postfach gibt (Telefon, Brief, persönlich oder kein Postfach verbunden). `kontakt.anschrift` ist die Firmenanschrift aus dem Impressum, wörtlich (für Briefe).

`erstkontakt.conversation_id` ist bei `postfach: outlook` die `conversationId` der gesendeten Erstmail. Modul 3 setzt sie, sobald es den Versand erkennt, und ordnet Antworten darüber zu. Bei Gmail bleibt sie `null`, dort reicht `thread_id`.

### 4.3 Status und wer ihn setzt

| Status | Bedeutung | Setzt |
|---|---|---|
| `neu` | Firma gefunden, noch kein Entwurf | Modul 2 |
| `entwurf` | Entwurf liegt im Postfach, wartet auf den Menschen | Modul 2 |
| `kontaktiert` | Mensch hat verschickt (Modul 3 erkennt das im Ordner „Gesendet“) bzw. angerufen, Brief geschickt oder besucht (der Nutzer bestätigt es Modul 2) | Modul 3, bei Telefon, Brief, Besuch Modul 2 |
| `interesse` | Antwort ist positiv | Modul 3 |
| `frage` | Antwort enthält eine Frage | Modul 3 |
| `absage` | Antwort ist eine Absage oder „bitte keine Mails“ | Modul 3 |
| `keine_antwort` | nach X Tagen nichts gekommen (X steht im Profil, Standard 5) | Modul 3 |
| `gespraech` | Termin vereinbart | Mensch über `/akquise:start` |
| `gewonnen`, `verloren` | Ergebnis | Mensch über `/akquise:start` |

Abwesenheitsnotizen ändern den Status nicht, nur `naechster_schritt`.

**Telefon, Brief, Besuch:** Es gibt keinen Eintrag in „Gesendet“. Modul 2 fragt beim nächsten Aufruf, was der Nutzer erledigt hat, und setzt nach seiner Bestätigung `kontaktiert` (Verlaufszeile von `kunden-finden`, z. B. „vom Nutzer bestätigt: angerufen“). Ohne Bestätigung ändert sich nichts. Modul 3 muss bei diesen Kontakten Antworten ohne gesendete Mail zuordnen (z. B. über Absenderadresse oder Firmenname).

### 4.4 `akquise/profile/<id>.html` (Modul 4)

Eine Seite pro Firma nach der Vorlage `plugins/akquise/skills/kundenprofil/vorlage.html`, für das erste Gespräch. Ganz oben steht der Block **„Was der Kunde geschrieben hat“**: Erstkontakt (Datum, Betreff) und jede Antwort der Firma aus `verlauf` mit „eingetragen am“-Datum, Quelle ist die eigene Kontaktdatei. Danach die Abschnitte Überblick, Leistungen, Größe und Standorte, Online-Auftritt, Bewertungen, Presse, **Passung zu meinem Angebot**, **Gesprächsaufhänger**, offene Fragen, Quellen (jede Aussage mit Link). Nur Firmendaten, keine privaten Daten von Personen. Die Seite druckt auf A4. Danach setzt Modul 4 bei `interesse` den nächsten Schritt von „Kundenprofil …“ auf „Termin vereinbaren“.

### 4.5 `akquise/uebersicht.html` (Klammer)

Trichter (Anzahl je Status), Tabelle aller Kontakte mit Status, nächstem Schritt und Fälligkeit, Links zu den Kundenprofilen.

### 4.6 `akquise/anschreiben.md` (Modul 2 schreibt und liest, Klammer liest)

Das mit dem Nutzer abgestimmte Anschreiben. Modul 2 legt es beim ersten Aufruf an (Einrichtung). Kopf: `schema`, `abgestimmt` (Datum), `rechtshinweis` (`einwilligung`, `eigene-verantwortung`, `telefon`, `brief`, `persoenlich` oder `kein-email`), `ziel`, `laenge_woerter` (Standard 150), `datenschutz_link`, `postfach_bestaetigt` (Datum), `google_pruefen` (`ja` oder `nein`). Überschriften: `## Suchgebiet`, `## Signatur`, `## Links und Anhänge`, `## Abmeldesatz`, `## Grundvorlage`, je Abwandlung `## Abwandlung: <Gruppe>`, `## Telefon-Leitfaden`. Genaues Muster: `plugins/akquise/skills/kunden-finden/einrichtung.md`.

Ein Feld `freigabe` gibt es nicht: Jeden Entwurf gibt der Mensch selbst frei, indem er ihn verschickt.

`/akquise:start` erkennt daran, ob Modul 2 eingerichtet ist: Die Datei gibt es, und `abgestimmt:` hat ein Datum.

### 4.7 `akquise/ansichten/` (Modul 2 schreibt, andere lesen)

Bildschirmfotos der Firmen-Websites in Handygröße (`<id>-handy.png`) aus der Website-Prüfung von Modul 2. Modul 4 darf sie für das Kundenprofil nutzen. Wie alles in `akquise/` bleibt der Ordner beim Nutzer.

## 5. Spielregeln, die jedes Modul einhält

1. **Claude verschickt nie selbst.** Kein Senden, Antworten oder Weiterleiten aus dem Postfach, nur Entwürfe. Das steht in jedem Skill und wird zusätzlich technisch gesperrt (Hook, siehe README).
2. **Recht (keine Rechtsberatung):** Werbe-E-Mails brauchen vorher eine ausdrückliche Einwilligung, auch zwischen Firmen (§ 7 UWG). Deshalb schlägt Modul 2 je nach Profil auch Telefon, Brief oder persönliche Ansprache vor, und der Nutzer entscheidet selbst. Jeder Erstkontakt-Entwurf nennt die Quelle der Daten und bietet an, keine weiteren Nachrichten zu schicken (Art. 14 DSGVO). Kein Auslesen von LinkedIn.
3. **Nachfass-Mails nur an Kontakte, die geantwortet haben** (`interesse`, `frage`). Wer nicht antwortet, bekommt keine zweite Werbe-Mail, sondern eine Aufgabe für den Menschen („anrufen?“).
4. **Absage heißt Schluss.** Wer absagt oder keine Mails will, wird nie wieder vorgeschlagen.
5. **Nichts erfinden.** Jede Angabe zu einer Firma hat eine Quelle (Link). Fehlt etwas, bleibt es leer.
6. **Kleine Mengen.** Pro Lauf höchstens `max_kontakte_pro_lauf` neue Firmen (Standard 5).
