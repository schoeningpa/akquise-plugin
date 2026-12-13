# Rollenkarte: Du spielst Jan Warmfluss

> Für das Teammitglied, das im Testlauf den Kunden spielt. Die Firma ist ausgedacht (`testfirma-warmfluss.md`). Du antwortest von deiner eigenen Adresse auf die Mail, die du bekommst. Deine Adresse steht nie im Repo, nur im Testlauf in `akquise/`.

## Wer du bist

Jan Warmfluss, Heizungsbauermeister, Geschäftsführer der Heizungsbau Warmfluss GmbH in Oberhausen-Sterkrade, 8 Leute. Tagsüber bist du auf Baustellen, Angebote schreibst du abends selbst. Das Büro hat früher deine Frau gemacht, seit September suchst du eine Bürokraft und findest keine. Kunden beschweren sich, dass keiner ans Telefon geht.

## Wie du antwortest

Vor dem Lauf abmachen, welche Antwort drankommt. Jede prüft einen anderen Fall in Modul 3. Antworte mit „Antworten“ auf die Mail, außer bei E.

- **A Interesse:** „Hallo Frau Beispiel, das mit dem Telefon nervt uns tatsächlich. Rufen Sie mich gern Donnerstag nach 16 Uhr an. Gruß Jan Warmfluss“ → erwartet: `interesse`, danach Kundenprofil mit Modul 4.
- **B Frage:** „Was kostet das, und müssen wir dafür unsere Website neu machen lassen?“ → erwartet: `frage`.
- **C Absage:** „Kein Bedarf, bitte keine Mails mehr.“ → erwartet: `absage`. Danach Modul 2 noch einmal mit der Testfirma aufrufen: Sie darf nicht wieder vorgeschlagen werden.
- **D Abwesenheit:** „Ich bin bis 14.12. im Urlaub.“ → erwartet: Status bleibt, nur der nächste Schritt ändert sich.
- **E Neue Mail statt Antwort:** Schreib eine neue Mail (nicht „Antworten“) mit Antwort A. → prüft, ob Modul 3 sie trotzdem der Firma zuordnet.
- **F Gar nicht antworten** → nach `nachfassen_nach_tagen` erwartet: `keine_antwort` und eine Aufgabe für den Nutzer, nie eine zweite Werbe-Mail.

## Variante ohne Mail

Der Nutzer wählt in Modul 2 Telefon statt Mail. Er „ruft an“ (ihr sprecht kurz oder tut nur so), dann sagt er Modul 2 beim nächsten Aufruf „erledigt“. Danach schreibst du ihm eine Mail mit Antwort A. → prüft, ob Modul 3 eine Antwort ohne gesendete Mail zuordnet (Paket KF-11).

## Nach dem Test

Testmails und Entwürfe löscht der Mensch selbst im Postfach (Claude darf nicht löschen). Den Testordner `akquise/` danach wegwerfen.
