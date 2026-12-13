---
name: uebersicht
description: Baut akquise/uebersicht.html mit Stand, Trichter je Status, Block „Zu tun“ und einer Tabelle aller Kontakte samt Links zu den Kundenprofilen. Druckbar auf A4.
disable-model-invocation: true
allowed-tools: Read, Glob, Grep, Edit(akquise/**), Bash(date:*)
---

# Akquise: Übersichtsseite

Gebaut von: Dennis (Klammer). Vertrag: `docs/bauplan.md` Abschnitt 4.5.

Arbeite im Ordner `akquise/` im aktuellen Arbeitsverzeichnis. Du schreibst genau eine Datei: `akquise/uebersicht.html`. Alles andere liest du nur.

## Ablauf

1. **Profil:** Fehlt `akquise/profil.md`: „Zuerst brauche ich dein Profil. Starte `/akquise:profil`.“ Hier aufhören. Sonst aus dem Kopf `name`, `firma` und `region` lesen.
2. **Kontakte:** Alle `akquise/kontakte/*.json` lesen. Gibt es keine, baust du die Seite trotzdem (sie zeigt dann „Noch keine Kontakte“). Eine Datei, die kein gültiges JSON ist, kommt mit ihrem Dateinamen in `fehler` und nicht in die Tabelle.
3. **Stand:** Datum und Uhrzeit mit `date "+%Y-%m-%d %H:%M"` holen. Klappt das nicht, nimm nur das heutige Datum (`JJJJ-MM-TT`, ohne Uhrzeit).
4. **Kundenprofile:** Mit Glob `akquise/profile/*.html` die vorhandenen Seiten finden. `kundenprofil` übernimmst du nur, wenn es die Datei wirklich gibt, sonst `null`.
5. **Datenblock bauen**, genau in dieser Form (JSON):
   ```json
   {
     "stand": "2026-12-02 15:30",
     "heute": "2026-12-02",
     "profil": { "name": "...", "firma": "...", "region": "..." },
     "kontakte": [
       { "id": "...", "firma": "...", "branche": "...", "ort": "...", "status": "...",
         "was": "<naechster_schritt.was>", "faellig": "<naechster_schritt.faellig>", "kundenprofil": "profile/<id>.html" }
     ],
     "fehler": []
   }
   ```
   - Werte wörtlich aus den Dateien übernehmen, fehlende Werte als `null`. Nichts erfinden, nichts umformulieren.
   - **Datensparsam:** nur diese Felder. Keine Ansprechpartner, Mailadressen, Telefonnummern oder Mailtexte.
   - **Sicher einsetzen:** gültiges JSON (Anführungszeichen und Backslashes wie üblich maskieren). Zusätzlich maskierst du in jedem Wert wie in HTML: aus `&` wird `&amp;`, aus `<` wird `&lt;`, aus `>` wird `&gt;`. Im Datenblock steht danach kein einziges `<` mehr, so kann kein Firmenname die Seite verändern. Die Vorlage macht das beim Anzeigen rückgängig und setzt jeden Wert als reinen Text ein.
6. **Seite schreiben:** Lies `vorlage.html` im Ordner dieses Skills. Schreib sie **unverändert** nach `akquise/uebersicht.html` und ersetze nur `{{DATEN}}` durch den Datenblock (eine Zeile reicht). Eine vorhandene `uebersicht.html` überschreibst du ohne Rückfrage, sie wird jedes Mal neu gebaut.
7. **Prüfen**, ohne weitere Befehle im Terminal (außer `date` in Schritt 3):
   - Mit Grep in `akquise/uebersicht.html` nach `id="daten">[^<]*</script>` suchen. Es muss genau einen Treffer geben. Sonst steht im Datenblock noch ein `<` (oder der Block ist nicht in einer Zeile): korrigieren und noch einmal prüfen.
   - Mit Read: `{{DATEN}}` kommt nicht mehr vor, der Datenblock ist gültiges JSON, die Zahl der Kontakte stimmt.
8. **Abschluss**, kurz:
   - Pfad der Seite und wie man sie öffnet: Windows `start akquise\uebersicht.html`, Mac `open akquise/uebersicht.html`, oder Doppelklick im Ordner.
   - Eine Zeile: Anzahl Kontakte, davon überfällig und heute fällig.
   - Drucken: im Browser mit Strg+P (Mac: Cmd+P), Papierformat A4.

## Regeln

- Nur lesen, außer `akquise/uebersicht.html`. Kontaktdateien und Profil nie ändern.
- Nie etwas verschicken. Dieser Befehl braucht kein Postfach.
- Die Seite bleibt beim Nutzer im Ordner `akquise/` und braucht kein Internet.
- Den Nutzer sprichst du mit „du“ an, wie die anderen Module.
