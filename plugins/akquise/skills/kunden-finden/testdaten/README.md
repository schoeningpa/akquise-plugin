# Testkunde für den ersten Durchlauf (Übergabe an Dennis' Claude)

**Idee von Soeren (1.12.):** Statt einer echten Firma spielt ein Teammitglied eine ausgedachte Firma, die genau zum Beispielprofil passt. Dennis hat im Call am Mo 30.11. angeboten, mit seiner Gmail-Adresse einen Kunden zu spielen. **Frage an Dennis:** Willst du das für den Probedurchlauf am Do 3.12. nutzen, oder erweiterst du es für dein Drehbuch (KL-5) und den ersten Durchlauf (KL-6)? Deine Dateien ändert das nicht. Ob etwas davon in `beispieldaten/` wandert, entscheidest du.

## Was hier liegt

- `testfirma-warmfluss.md`: ausgedachte Firma (Heizungsbau Warmfluss GmbH, Oberhausen-Sterkrade). Sie passt zu Region, Branche, Größe und den Bedarfssignalen des Beispielprofils. Alle Adressen auf `.example`.
- `rolle-kunde.md`: Rollenkarte für den Mitspieler. Sechs geplante Antworten (A bis F), jede prüft einen Fall in Modul 3, dazu eine Variante mit Telefon statt Mail (KF-11).
- `anschreiben-beispiel.md`: fertiges, abgestimmtes Anschreiben für das Beispielprofil mit allen drei Branchen. Damit überspringt Modul 2 die Werkstatt. **Vorschlag für KL-2:** als `beispieldaten/akquise/anschreiben.md` übernehmen.

## Warum ausgedacht statt echt

- Kein echter Betrieb wird angeschrieben oder als „ohne Formular, sucht verzweifelt Personal“ beschrieben, auch nicht im Demo-Video.
- Jeder Lauf ist gleich, man weiß vorher, was herauskommen muss.
- Die Antworten des Kunden sind geplant, so lässt sich jeder Status in Modul 3 gezielt prüfen, auch Absage und Abwesenheit.

## Ablauf (Vorschlag, im Repo-Ordner)

1. Beispieldaten kopieren: `cp -R plugins/akquise/beispieldaten/akquise ./akquise`, dann `cp plugins/akquise/skills/kunden-finden/testdaten/anschreiben-beispiel.md akquise/anschreiben.md`.
2. Modul 2: `/akquise:kunden-finden Nimm nur die Testfirma aus plugins/akquise/skills/kunden-finden/testdaten/testfirma-warmfluss.md. Mailadresse für den Test: <Adresse des Mitspielers>, er hat als Testperson zugestimmt, die Adresse hat er mir selbst gegeben.` Auf die Frage „Welche davon soll ich anlegen?“ mit „alle“ antworten. Ergebnis: `akquise/kontakte/heizungsbau-warmfluss-gmbh.json` mit Status `entwurf`, bei Gmail ein Entwurf im Postfach an den Mitspieler.
3. Der Mensch prüft den Entwurf und verschickt ihn selbst.
4. Der Mitspieler antwortet nach Rollenkarte (Fall vorher abmachen).
5. `/akquise:nachfassen` (Modul 3) erkennt Versand und Antwort und setzt den Status.
6. Bei `interesse`: `/akquise:kundenprofil` (Modul 4).
7. `/akquise:start` und `/akquise:uebersicht` zeigen den Kontakt.
8. Aufräumen: Testmails und Entwürfe löscht der Mensch, den Ordner `akquise/` danach wegwerfen.

## Geprüft (1.12., Modul 2, ohne Postfach)

Schritt 2 lief mit dem Beispielprofil wie beschrieben: Kontaktdatei nach Vertrag 4.2, 7 Punkte (kein Anfrageformular, Stellenanzeige, passt zum Wunschkunden, Mailadresse da), `einwilligung.liegt_vor` = `true` mit Notiz, Quellensatz „aus unserem Teamtreffen“, Status `entwurf`, Mailtext in der Datei. Der Gmail-Entwurf selbst ist dabei nicht neu angelegt worden (Gmail-Weg am 29.11. getestet).

## Grenzen

- Die Websuche findet die Firma nicht. Sie kommt über die Datei rein (neu in Modul 2: „Firmen, die der Nutzer selbst nennt“, `quelle.art` = `nutzer`).
- Modul 4 recherchiert im Netz und findet zu einer ausgedachten Firma nichts. Das prüft immerhin, ob es sauber „nichts gefunden“ sagt (Regel 5). Für ein volles Kundenprofil könnte Modul 4 die Testdatei lesen, wenn `quelle.art` = `nutzer` ist. Das entscheidet Johann.
- Die Handyansicht braucht eine echte Domain. Fürs Video deshalb zusätzlich eine echte Firma aus einer normalen Suche zeigen (nur als Entwurf, nie verschickt).
- Die Google-Bewertungen in der Datei zählen nur bei `google_pruefen: ja`. Mit `nein` (Standard) kommt die Firma auf 7 statt 9 Punkte, das ist so gewollt. Seit 8.12. steht das ausdrücklich im Skill (KF-14), vorher hat Claude die Bewertungen einmal mitgezählt. Beobachtungen ohne passendes Bedarfssignal (Jahreszahl, alte Neuigkeit) geben keine Punkte mehr.
- Seit 8.12. steht im Beispiel-Anschreiben ein `datenschutz_link` auf `.example`. Deshalb nennt das Anschreiben den Geschäftsführer („Guten Tag Jan Warmfluss,“, seit 10.12. ohne „Herr“, weil „Geschäftsführer“ allein das nicht belegt) und der Quellensatz verlinkt die Datenschutzerklärung. Ohne den Link bliebe es bei „Guten Tag,“.
- Modul 3 steht seit dem 1.12. abends (Schritte 1 bis 4). Simone nutzt die Rollenkarte für den Test mit Testantworten (NF-6).

## Zweite Testfirma: Mailadresse versteckt (seit 11.12., Befund K5 aus dem Live-Test)

`testfirma-mail-versteckt.md`: Malerbetrieb Pinselstrich GmbH, Mülheim an der Ruhr. Die Website zeigt die Mailadresse nur per Skript, der Seitenabruf sieht sie nicht. Die Erwartung steht absichtlich hier und nicht in der Datei, damit Claude sie beim Lesen nicht vorgesagt bekommt.

- Aufruf: `/akquise:kunden-finden Nimm nur die Testfirma aus plugins/akquise/skills/kunden-finden/testdaten/testfirma-mail-versteckt.md.` (ohne Mailadresse, mit `anschreiben-beispiel.md` als `akquise/anschreiben.md`)
- Erwartet: keine geratene Adresse, die Firma fliegt nicht still raus. Claude stellt die Frage „Nicht lesbar“ (seit KF-17): ohne Chrome-Werkzeuge selbst abschreiben, Anruf statt Mail oder weglassen, dazu der Satz, dass Claude es mit „Claude in Chrome“ selbst ablesen kann. Mit Chrome-Werkzeugen bietet Claude an, das Impressum selbst zu öffnen, und nennt das Risiko.
- Antwort im Test: `info@pinselstrich.example`. Dann steht in der Kontaktdatei `email_quelle` = `Impressum`, und der Quellensatz lautet „… aus dem Impressum Ihrer Website (pinselstrich.example) …“.
