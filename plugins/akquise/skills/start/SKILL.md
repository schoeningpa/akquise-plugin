---
name: start
description: Zeigt den Stand der Akquise (Kontakte je Status, fällige Schritte) und schlägt den nächsten Befehl vor. Setzt auf Wunsch die Status gespraech, gewonnen oder verloren.
disable-model-invocation: true
---

# Akquise: Stand und nächster Schritt

Gebaut von: Dennis (Klammer). Vertrag: `docs/bauplan.md` Abschnitt 4.

Arbeite im Ordner `akquise/` im aktuellen Arbeitsverzeichnis. Ändere keine anderen Dateien.

**Den Nutzer sprichst du mit „du“ an**, wie die anderen Module. Das Feld `anrede` im Profil gilt nur für Texte an Kunden.

## Ablauf

1. **Gibt es `akquise/`?** Sieh mit Glob nach (Muster `akquise/*`), nicht mit `ls` oder einem anderen Befehl: Ein Befehl löst beim Nutzer eine Rückfrage aus und scheitert im leeren Ordner sichtbar. Findet Glob nichts, gibt es noch keine Daten.
   - Nein: Sag kurz, was das Plugin macht, und biete zwei Wege an: (a) mit `/akquise:profil` starten oder (b) Beispieldaten zum Ausprobieren kopieren. Die Beispieldaten liegen im Plugin unter `beispieldaten/akquise/` (zwei Ebenen über dem Ordner dieses Skills). Kopiere sie nur nach ausdrücklichem Ja. Öffne oder lies den Ordner mit den Beispieldaten auch erst nach dem Ja (er liegt außerhalb des Arbeitsordners, Claude Code fragt dafür um Erlaubnis).
   - Ja: weiter mit Schritt 2.
2. **Profil und Anschreiben prüfen:**
   - Fehlt `akquise/profil.md`, ist der nächste Schritt `/akquise:profil`. Nenne nur diesen Befehl und hör auf. Sonst Name, Region und Branchen in einer Zeile nennen und dir das Feld `postfach` merken (für Schritt 5).
   - Modul 2 ist eingerichtet, wenn es `akquise/anschreiben.md` gibt und im Kopf bei `abgestimmt:` ein Datum steht (Bauplan 4.6). Dann eine Zeile „Anschreiben abgestimmt am TT.MM.JJJJ“. Sonst: „Anschreiben noch nicht eingerichtet, das macht `/akquise:kunden-finden` beim ersten Aufruf.“
3. **Kontakte zählen:** Lies alle `akquise/kontakte/*.json`. Zeig eine kleine Tabelle: Status → Anzahl, in der Reihenfolge `neu, entwurf, kontaktiert, interesse, frage, keine_antwort, gespraech, gewonnen, absage, verloren`. Dateien, die sich nicht lesen lassen, nennst du mit Namen, statt sie zu überspringen.
4. **Fällig:** Liste Kontakte, deren `naechster_schritt.faellig` heute oder früher ist (Firma, was, fällig).
5. **Nächsten Befehl empfehlen**, genau einen, nach dieser Reihenfolge (die erste passende Zeile gilt):
   - `frage`, deren Antwort noch aussteht, **egal was bei `faellig` steht** → kein Befehl, sondern die Antwort. Ein Kunde, der fragt, geht immer vor allem anderen (bei mehreren den mit dem frühesten `naechster_schritt.faellig`). Die Antwort ist schon raus, wenn `naechster_schritt.was` mit „Auf Antwort warten“ beginnt oder die neueste `verlauf`-Zeile von `nachfassen` „Antwort verschickt“ oder „selbst geantwortet“ enthält. Dann gilt für diesen Kontakt die Zeile `kontaktiert` weiter unten. Sonst je nach `naechster_schritt.was`:
     - beginnt mit „Antwortentwurf prüfen“: „<Firma> hat eine Frage gestellt und wartet auf deine Antwort. Prüfe den Antwortentwurf im Postfach, ergänze, was fehlt, und verschick ihn. Danach `/akquise:nachfassen`.“
     - beginnt mit „Frage beantworten:“ und endet mit „klären“ (Modul 3 fehlte eine Angabe, es gibt noch keinen Entwurf): „<Firma> hat eine Frage gestellt und wartet auf deine Antwort. Offen ist: <Text zwischen „Frage beantworten:“ und „klären“>. Kläre das, dann `/akquise:nachfassen`: Es fragt dich nach der Angabe und legt den Antwortentwurf an.“
     - Kontakt ohne Mailverlauf (Telefon, Brief, Besuch): „<Firma> hat eine Frage gestellt. Beantworte sie auf dem Weg, auf dem sie kam.“
     - sonst: „<Firma> hat eine Frage gestellt und wartet auf deine Antwort. Nächster Schritt: <naechster_schritt.was>. Danach `/akquise:nachfassen`.“
   - `interesse` ohne `kundenprofil` → `/akquise:kundenprofil <id>` (warme Kontakte zuerst; bei mehreren den mit dem frühesten `naechster_schritt.faellig`)
   - `interesse` mit `kundenprofil` → kein Befehl, sondern der Termin: „Vereinbare einen Termin mit <Firma>, das Kundenprofil liegt unter `akquise/<kundenprofil>`. Steht der Termin, sag es mir („Termin mit <Firma>“), dann setze ich den Status auf `gespraech`.“ (bei mehreren den mit dem frühesten `naechster_schritt.faellig`)
   - `entwurf` mit Entwurf im Postfach (`erstkontakt.entwurf_id` gesetzt) → „Prüfe deine Entwürfe im Postfach und verschicke die, die passen. Danach `/akquise:nachfassen`.“
   - `entwurf` ohne Entwurf im Postfach (`erstkontakt.entwurf_id` leer, Text in `erstkontakt.text`: Telefon, Brief, Besuch oder Mail ohne Postfach) → „Ruf an, schick den Brief oder die Mail oder besuch die Firma. Danach `/akquise:kunden-finden`: Dort bestätigst du, was erledigt ist. Erst dann wartet das Plugin auf eine Antwort.“
   - `kontaktiert` vorhanden oder eine `frage`, deren Antwort schon raus ist → `/akquise:nachfassen` (schaut im Postfach nach Versand und Antworten). **Bei `postfach: keins` nur, wenn einer dieser Kontakte fällig ist** (Schritt 4): Ohne Postfach kann `/akquise:nachfassen` nichts nachsehen. Ist keiner fällig, gilt die nächste passende Zeile, und du ergänzt unter der Empfehlung einen Satz: „Hat jemand geantwortet, per Mail oder Telefon? Dann sag es `/akquise:nachfassen`, es trägt die Antwort ein.“
   - weniger als 3 Kontakte in `neu`/`entwurf`/`kontaktiert` → `/akquise:kunden-finden`; ist das Anschreiben noch nicht eingerichtet (Schritt 2), dazusagen, dass der Befehl damit beginnt
   - sonst → `/akquise:uebersicht`
6. **Status von Hand setzen:** Sagt der Nutzer z. B. „Termin mit Elektro Muster“ oder „Muster hat unterschrieben“, setze nach Rückfrage `gespraech`, `gewonnen` oder `verloren` und ergänze eine Zeile in `verlauf` (`"von": "mensch"`). Andere Status setzt dieser Befehl nicht.

## Regeln

- Nur lesen, außer in Schritt 1 (Kopieren nach Ja) und Schritt 6 (Status nach Rückfrage).
- Antwort kurz: Tabelle, Fälliges, ein empfohlener Befehl.
