# Modul 2 „Kunden finden“ auf einen Blick

Stand 1.12.2026, Soeren. Für das Team, die Abnahme und den Termin am Do 3.12. Die Anleitung für Claude steht in `SKILL.md` und `einrichtung.md`, diese Datei erklärt sie nur.

## Was Modul 2 tut

Aus dem Profil (Modul 1) sucht es passende Firmen, prüft sie mit Quelle, lässt den Nutzer auswählen und bereitet für jede ausgewählte Firma den ersten Kontakt vor. Verschickt wird nichts.

1. **Bereit-Check:** Profil da? Postfach verbunden? Anschreiben abgestimmt? Rechtshinweis entschieden? Suchgebiet festgelegt? Was fehlt, klärt die Einrichtung einmal (einschließlich der Anschreiben-Werkstatt).
2. **Erledigt seit dem letzten Mal?** Bei Kontakten ohne Entwurf im Postfach (Telefon, Brief, Besuch, Mail ohne Postfach) fragt Modul 2, was erledigt ist, und setzt erst nach dem Ja `kontaktiert`.
3. **Suchen und prüfen:** Websuche nach Branche und Orten aus dem Suchgebiet, eigene Website, Impressum wörtlich, Bedarfssignale aus dem Profil mit Quelle. Dazu Handyansicht per festem Skript (Bildschirmfoto in Handygröße, Claude sieht es sich an) und auf Wunsch der Google-Eintrag über den eigenen Chrome. Firmen, die der Nutzer selbst nennt, prüft es genauso.
4. **Punkte und Freigabe:** 0 bis 10 Punkte, kurze Tabelle mit Begründung. Der Nutzer wählt aus („alle / Nummern / keine“). Ohne seine Wahl entsteht nichts.
5. **Kontaktdatei** `akquise/kontakte/<id>.json` nach Vertrag 4.2.
6. **Erstkontakt je Weg:** Gmail-Entwurf, ohne Postfach Text in der Kontaktdatei, Brieftext mit Anschrift, Telefon-Leitfaden oder Gesprächsnotiz für den Besuch. Jede Nachricht hat drei Ebenen: Grundvorlage, Absatz je Branche, Teil je Firma (gesehen, bedeutet, ändert, bringt).

## Schnittstellen

- **Liest:** `akquise/profil.md` (4.1), alle `akquise/kontakte/*.json` (Doppelte, Absagen).
- **Schreibt:** `akquise/kontakte/<id>.json` (4.2, dazu `kontakt.anschrift`, `erstkontakt.thread_id`, `link`, `text`), `akquise/anschreiben.md` (4.6), `akquise/ansichten/<id>-handy.png` (4.7), Entwürfe im Postfach.
- **Setzt Status:** `neu`, `entwurf`, und `kontaktiert` nur bei Wegen ohne Postfach-Entwurf und nur nach Bestätigung (4.3). Alles danach setzt Modul 3.
- **Klammer:** `/akquise:start` erkennt an `abgestimmt:` in `anschreiben.md`, dass Modul 2 eingerichtet ist.

## Warum es so gebaut ist

- **Nur Entwürfe, der Mensch gibt frei:** Teamregel und § 7 UWG. Auch bei 10 Punkten gibt es keine automatische Freigabe.
- **Werkstatt statt fester Fragen:** Ziel ist ein Anschreiben, das der Nutzer so abschicken würde. Eine Klärliste sorgt dafür, dass nichts fehlt (Angebot, je Branche Lage und Nutzen, Links zum Ansehen, Ziel, Länge, No-Gos, Signatur, Datenschutz-Link). Gefragt wird nur, was im Profil fehlt, und jede Fassung braucht ein Ja.
- **Handyansicht über ein festes Skript:** Der Pflicht-Check durch GPT und Gemini am 29.11. hat gezeigt: Baut Claude Browser-Befehle selbst, kann Text auf einer fremden Website Befehle einschleusen. Das Skript nimmt nur eine geprüfte Domain und gibt nur Ja/Nein und den Bildpfad zurück.
- **Google nur über den eigenen Chrome und nur auf Wunsch:** Ohne Fenster zeigt Google nur die Zustimmungsseite (getestet). Automatische Abfragen erlaubt Google nicht ausdrücklich, deshalb muss der Nutzer zustimmen, und es gibt nur eine Abfrage je Firma.
- **Telefon, Brief, Besuch mit Bestätigung:** Beschluss 30.11. Es gibt keinen Eintrag in „Gesendet“, deshalb bestätigt der Nutzer.
- **Nichts erfinden, keine Rechtsurteile:** Jede Angabe mit Quelle. Fehlendes Impressum oder Datenschutz zählt nie als Signal, das klänge nach Abmahnung.
- **Datensparsam:** Namen von Personen nur mit Datenschutz-Link des Nutzers, sonst „Guten Tag,“.

## Deckt es die Gesamtidee ab?

- **Modul 1 → 2:** ja. Getestet mit dem Beispielprofil und am 1.12. mit einem Profil aus Andreas' Interview (Outlook, Telefon).
- **2 → 3:** Die Kontaktdateien enthalten alles, was Modul 3 zum Erkennen braucht (Entwurf-ID, Thread, Betreff, Weg). Antworten ohne gesendete Mail ordnet Modul 3 über Absenderadresse, Firmen-Domain und zuletzt den Firmennamen zu, beim Firmennamen immer mit Rückfrage (Simones Schritt 2a Punkt 5, KF-11).
- **2 → 4:** Kontaktdatei, Signale mit Quelle und Handy-Bildschirmfotos liegen bereit.
- **Klammer:** `anschreiben.md` und die Status passen zu `/akquise:start`.
- **Outlook (seit 8.12., KF-12):** Bei `postfach: outlook` legt Modul 2 den Entwurf mit `outlook_create_draft` an (ohne Anhang, Links im Text) und speichert `id`, `webLink` und den Betreff, an dem Modul 3 die gesendete Mail erkennt. Am echten Connector noch ungetestet.
- **Punkte (seit 8.12., KF-14):** Nur Bedarfssignale aus dem Profil geben Punkte, Bewertungen nur mit `google_pruefen: ja`. Weitere Beobachtungen stehen „(ohne Punkte)“ in der Kontaktdatei.
- **Echtnutzung (9.12., KF-8 und KF-9):** Zwei Läufe mit erfundenem Absender, aber echten Betrieben um Hannover (E-Mail und Telefon), je 5 Kontakte mit Text, nichts verschickt. Eine Website mit Anweisung an eine KI wurde erkannt und übersprungen. Daraus: Werbewiderspruch im Impressum gilt wie eine Absage, Seiten nur ohne https kommen unter „Bitte selbst ansehen“ (der Seitenabruf erzwingt https, das Handyskript nicht), Tatsachen ohne „aus meiner Sicht“, `https` nur aus der Handyansicht, das Skript prüft seine Eingaben als ganze Zeichenkette.
- **Noch nicht drin:** Das Handyskript prüft die Schreibweise der Domain, nicht, wohin sie im Netz auflöst (Hinweis aus dem Pflicht-Check 9.12.). Handyansicht: Chrome baut die Seite ohne Fenster mindestens etwa 500 px breit auf, das Bild war deshalb rechts abgeschnitten, unter Windows (Simones Test 1.12.) und, wie sich am 4.12. zeigte, auch auf dem Mac. Seit 4.12. misst das Skript die echte Breite, vergrößert die Seite bei Bedarf auf genau 390 px und meldet `breite`. Modul 2 urteilt nur bei Handybreite über das Bild. Auf dem Mac belegt, Windows-Test steht aus (KF-10). Ungeprüft: der Google-Weg über Chrome, Anhänge an Gmail-Entwürfen.

## So testest und nimmst du es ab

Beispieldaten kopieren, dazu `testdaten/anschreiben-beispiel.md` als `akquise/anschreiben.md`, dann `/akquise:kunden-finden`. So geht es ohne Werkstatt direkt zur Suche. Wer die Werkstatt prüfen will, lässt `anschreiben.md` weg. Mit der Testfirma: siehe `testdaten/README.md`.

## Ideen für später (nur nach Absprache)

- Google-Daten über einen offiziellen Weg (Places API oder Apify) statt über den Browser, mit Kostenschätzung.
- Visitenkarte oder Messekontakt als Foto einlesen (läuft dann über „Firmen, die der Nutzer selbst nennt“).
- Ladezeit und Technik der Website mit einem eigenen PageSpeed-Schlüssel messen.
- Zweiter Lauf für dieselbe Firma nach Monaten, wenn sich ein neues Signal zeigt (nie nach einer Absage).
