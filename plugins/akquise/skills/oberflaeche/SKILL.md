---
name: oberflaeche
description: Öffnet die Akquise-Oberfläche im Browser: Knöpfe für alle Module, Freigaben und Übersicht auf einer Seite. Braucht Node.js.
disable-model-invocation: true
allowed-tools: Bash(node:*)
---

# Akquise-Oberfläche starten

Du startest die Oberfläche im Browser. Ein Hilfsprogramm im Hintergrund erledigt alles, du führst nur einen Befehl aus.

Die Oberfläche arbeitet in dem Ordner, in dem Claude Code gestartet wurde. Dort wird der Ordner `akquise/` genutzt.

## Ablauf

1. Führe **genau einen** Befehl aus, ohne `cd` und ohne weitere Befehle. Der Ordner dieses Skills steht beim Aufruf als „Base directory for this skill“. Nimm diesen Pfad mit Schrägstrichen `/` (auch unter Windows) und setze ihn in Anführungszeichen:

   `node "<Ordner dieses Skills>/server.mjs"`

2. Gib die ausgegebene Zeile unverändert an den Nutzer weiter (`Oberfläche läuft: http://127.0.0.1:…`). Danach ein kurzer Satz: „Die Seite hat sich im Browser geöffnet. Du kannst Claude Code schließen oder weiterarbeiten. Mit „Auf den Desktop legen“ auf der Seite startest du sie künftig per Doppelklick, ohne Claude Code.“
3. Beginnt die Ausgabe mit `Die Oberfläche ließ sich nicht starten:`, gib die Zeile unverändert weiter und höre auf.
4. Meldet die Shell, dass `node` nicht gefunden oder nicht erkannt wird, sag genau: „Für die Oberfläche brauchst du Node.js (Version 18 oder neuer, kostenlos unter nodejs.org, LTS-Version). Danach Claude Code neu starten und `/akquise:oberflaeche` noch einmal aufrufen.“

Tu sonst nichts: keine Dateien lesen, keine anderen Werkzeuge, keine weiteren Befehle.
