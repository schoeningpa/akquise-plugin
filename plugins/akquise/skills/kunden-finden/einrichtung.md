# Modul 2: Einrichtung und Anschreiben-Werkstatt

Modul 2 gilt für einen Nutzer als **eingerichtet**, wenn diese fünf Punkte erfüllt sind. Prüfe sie still der Reihe nach und sprich nur über das, was fehlt. Frag fehlende Angaben **gesammelt in einer Nachricht**, nicht einzeln hintereinander. Dazu kommt Punkt 6 (Prüfwerkzeuge): Er hält nichts auf, du sagst nur einmal, was geht.

## Bereit-Check

### 1. Profil vorhanden

`akquise/profil.md` existiert und hat im Kopf diese Felder: `name`, `firma`, `region`, `branchen`, `erstkontakt_weg`, `anrede`, `max_kontakte_pro_lauf`, `postfach`, dazu die Abschnitte `## Angebot`, `## Wunschkunde`, `## Bedarfssignale`, `## Nutzen in einem Satz`, `## Tonfall`.

- Fehlt die Datei: „Zuerst brauche ich dein Profil. Starte bitte `/akquise:profil`, danach wieder `/akquise:kunden-finden`.“ Hier aufhören.
- Fehlen einzelne Felder: sie nennen und auf `/akquise:profil` verweisen. **Nicht selbst ins Profil schreiben**, das Profil gehört Modul 1.
- Leerer Abschnitt `## Bedarfssignale`: weitermachen, aber sagen, dass die Suche dann nur nach Branche und Region geht und die Treffer schwächer sind.

### 2. Postfach

Lies `postfach` im Profil.

- **`gmail`:** Prüfe, ob du ein Werkzeug hast, dessen Name auf `Gmail__create_draft` endet (bzw. ein Gmail-Werkzeug zum Anlegen von Entwürfen). Mach einen harmlosen Lesezugriff: Entwürfe auflisten (meist `list_drafts`) mit kleiner Anzahl. Klappt das, ist das Postfach bereit. Steht in `akquise/anschreiben.md` noch kein Datum bei `postfach_bestaetigt`, frag in der gesammelten Nachricht mit: „Ist das verbundene Gmail-Konto das, von dem du verschicken willst (<absender_email>)?“
  Fehlt das Werkzeug oder kommt ein Fehler: erklären, wie man Gmail verbindet: „Auf claude.ai unter Einstellungen → Connectors **Gmail** verbinden, danach Claude neu starten.“ Bis dahin geht Modul 2 trotzdem: Die Entwürfe landen dann als Text in den Kontaktdateien. Prüf das bei jedem Lauf neu, die Verbindung kann zwischendurch kurz fehlen.
- **`outlook`:** Prüfe, ob du das Werkzeug `outlook_create_draft` (Microsoft 365) hast, und ruf `get_me` auf (liest nur die eigene Adresse, Feld `mail`). Klappt das, ist das Postfach bereit. Den Vergleich machst du bei jedem Lauf, denn bei Outlook lässt er sich prüfen. Ist die Adresse gleich `absender_email` (Groß- und Kleinschreibung egal), gilt die Frage als beantwortet: `postfach_bestaetigt: <Datum>`, `postfach_passt: ja`, ohne zu fragen. Ist sie anders und steht nicht schon `postfach_passt: nein`, frag in der gesammelten Nachricht: „Verbunden ist Outlook mit <Adresse aus get_me>. Ist das das Konto, von dem du verschicken willst (<absender_email>)?“ Sag beim ersten Mal dazu: „Outlook-Entwürfe können keine Anhänge, ich setze Links in den Text. Microsoft kennzeichnet Entwürfe, die Claude anlegt, als von KI erstellt (unsichtbar in den Kopfzeilen der Mail).“
  Fehlt das Werkzeug oder kommt ein Fehler: „Auf claude.ai unter Einstellungen → Connectors **Microsoft 365** verbinden, danach Claude neu starten. Bei einem Firmenkonto muss der Microsoft-Administrator deiner Firma einmal zustimmen. Stell danach unter Einstellungen → Plugins → Microsoft 365 → Berechtigungen Senden, Weiterleiten, Löschen und Termine auf ‚Blockiert‘.“ Bis dahin landen die Entwürfe als Text in den Kontaktdateien. Prüf das bei jedem Lauf neu.
- **Antwort auf die Kontofrage speichern** (Gmail und Outlook), egal wie sie ausfällt, in `akquise/anschreiben.md`: `postfach_bestaetigt: <Datum>` (die Frage ist beantwortet) und `postfach_passt: ja` oder `nein`. Bei `nein` legst du die Entwürfe trotzdem an und erinnerst im Abschluss jedes Laufs daran, vom richtigen Konto zu senden. Du fragst nicht noch einmal, außer der Nutzer sagt, dass er das Postfach gewechselt hat („Postfach geändert“). Fehlt `postfach_passt` bei einem Datum (ältere Datei), gilt `ja`. Bei `nein` erklär beim ersten Mal: „Dann sieht `/akquise:nachfassen` den Versand und die Antworten nur, wenn du aus dem verbundenen Konto verschickst und die Antworten dort ankommen. Zwei Wege: a) mit `/akquise:profil` das Postfach auf `keins` stellen, dann kopierst du die Texte in dein Mailprogramm und sagst mir Bescheid, wenn eine Mail raus ist; b) im verbundenen Gmail unter Einstellungen → Konten „Senden als“ deine Adresse <absender_email> einrichten und Antworten dorthin weiterleiten lassen.“
- **`keins`:** Kein Werkzeug nötig. Entwürfe landen als Text in den Kontaktdateien, der Nutzer kopiert sie in sein Mailprogramm. Das einmal kurz sagen, dazu: „Sag mir Bescheid, wenn eine Mail raus ist, ich frage beim nächsten Aufruf auch selbst. Erst dann weiß `/akquise:nachfassen`, dass eine Antwort kommen kann.“

### 3. Anschreiben abgestimmt

`akquise/anschreiben.md` existiert und hat im Kopf `abgestimmt:` mit einem Datum. Wenn nicht: die **Anschreiben-Werkstatt** unten mit dem Nutzer durchgehen.

Ändert der Nutzer später sein Angebot, kommt eine neue Zielbranche dazu oder will er andere Texte: Werkstatt erneut durchgehen (bei neuer Branche nur deren Fassung). Er kann das jederzeit sagen („Anschreiben neu machen“, „Fassung für <Branche> dazu“).

### 4. Kontaktweg und Rechtshinweis

In `akquise/anschreiben.md` steht `rechtshinweis:` mit einem Wert. Wenn nicht und `erstkontakt_weg` ist `email`, zeig einmal diesen Hinweis (keine Rechtsberatung). Modul 1 hat ihn beim Profil schon kurz erwähnt, hier geht es um die Entscheidung:

> Werbe-E-Mails an Firmen brauchen in Deutschland vorher eine ausdrückliche Einwilligung (§ 7 UWG), sonst drohen Abmahnungen. Ein Anruf ist erlaubt, wenn ein Interesse der Firma anzunehmen ist. Brief und persönlicher Besuch sind in der Regel unkritisch. Jeder Erstkontakt nennt die Quelle der Daten und bietet an, keine weiteren Nachrichten zu schicken.
>
> Wie willst du vorgehen?
> 1. **E-Mail-Entwürfe:** Ich habe Einwilligungen oder schreibe nur bestehende Kontakte an.
> 2. **E-Mail-Entwürfe:** Mir ist klar, dass Werbe-E-Mails ohne Einwilligung abmahnfähig sind, auch mit Abmeldesatz. Ich entscheide selbst, die Verantwortung liegt bei mir.
> 3. **Lieber Telefon-Leitfaden, Brief oder Besuch** statt E-Mail (sag mir, welches).

**Diese Frage beantwortet immer der Nutzer selbst.** Es gibt hier keinen Vorschlag als Standard. „Mach einfach“, „nimm deine Vorschläge“ oder ein Ja zu etwas anderem zählt nicht als Antwort: Dann stellst du genau diese Frage noch einmal einzeln und wartest auf 1, 2 oder 3.

Speichere die Wahl als `rechtshinweis: einwilligung`, `eigene-verantwortung`, `telefon`, `brief` oder `persoenlich`. Bei 3 bereitest du in Schritt 4 den gewählten Weg vor, auch wenn im Profil `email` steht. Steht im Profil schon `telefon`, `brief` oder `persoenlich`: `rechtshinweis: kein-email` eintragen, ohne zu fragen. Steht `kein-email`, im Profil inzwischen aber `email`, gilt der Punkt als offen: Frage neu stellen.

Bei Telefon, Brief und Besuch einmal dazusagen: „Dafür gibt es keinen Eintrag in ‚Gesendet‘. Sag mir deshalb Bescheid, wenn du angerufen, den Brief verschickt oder die Firma besucht hast. Ich frage beim nächsten Aufruf auch selbst nach. Erst dann weiß `/akquise:nachfassen`, dass eine Antwort kommen kann.“

### 5. Suchgebiet

In `akquise/anschreiben.md` steht ein Abschnitt `## Suchgebiet`. Wenn nicht:

- Lies `region` im Profil. Nennt sie einen Ort und einen Radius (z. B. „Oberhausen und 30 km“), nimm beides als Vorschlag.
- Fehlt der Radius oder ist die Region nur ein Name („Region Hannover“), frag in der gesammelten Nachricht: „Willst du im Umkreis suchen, damit Termine vor Ort nicht weit weg sind? Nenn mir einen Startpunkt und einen Radius in km. Startpunkt kann ein Ort, Stadtteil, eine Postleitzahl, ein Bahnhof oder deine eigene Adresse sein. Das entscheidest du: Eine genaue Adresse macht die Liste genauer, nötig ist sie nicht. (Vorschlag: <Ort aus dem Profil>, 20 km)“
- Stell daraus eine **Ortsliste** zusammen: Orte und Stadtteile, deren Mitte ungefähr innerhalb des Radius liegt (Luftlinie, aus deinem Wissen geschätzt), mit Postleitzahlen, soweit du sie sicher kennst. Zeig sie dem Nutzer und sag ehrlich, dass Orte an der Grenze geschätzt sind. Er darf streichen oder ergänzen.
- Speichere das Ergebnis als Abschnitt `## Suchgebiet` in `akquise/anschreiben.md` (Aufbau unten). Eine Privatadresse speicherst du dort nur, wenn der Nutzer sie selbst als Startpunkt genannt hat.

Ändert sich die Region im Profil, das Suchgebiet neu festlegen. Der Nutzer kann das auch jederzeit sagen („Suchgebiet ändern“).

### 6. Prüfwerkzeuge (hält nichts auf)

Die Frage zur Handyansicht stellst du immer, einmal in der gesammelten Nachricht. Betrifft ein Bedarfssignal im Profil den Google-Eintrag einer Firma (Profil, Karte, Bewertungen), prüf einmal still, was du dafür hast, und sag es dort in zwei Sätzen:

- **Handyansicht:** Frag einmal, ob sie für das Angebot überhaupt zählt: „Soll ich bei jeder Firma ansehen, wie ihre Website auf dem Handy aussieht und ob sie mit https läuft? Das lohnt sich nur, wenn dein Angebot damit zu tun hat (z. B. Websites). Wer Getränke oder Versicherungen verkauft, braucht es nicht.“ Den Vorschlag leitest du aus dem Profil ab: ja nur, wenn Angebot oder Bedarfssignale Website, Handy, Aussehen oder https betreffen, sonst nein. Speichere die Antwort als `handyansicht: ja` oder `nein` in `akquise/anschreiben.md` (Abschnitt d). Fehlt das Feld in einer älteren `anschreiben.md`, stell nur diese Frage einmal kurz und trag die Antwort nach. Umstellen geht jederzeit mit „Handyansicht an“ bzw. „aus“. Bei `ja` prüf still, ob du Befehle ausführen kannst (Bash bzw. PowerShell) und es Chrome, Edge, Chromium oder Brave gibt, und sag: „Claude Code fragt beim ersten Mal, ob es das Skript ausführen darf. ‚Immer erlauben‘ gilt nur für dieses Skript.“ Bei `nein` läuft das Skript nie.
- **Google-Eintrag:** Das geht nur über deinen eigenen Chrome mit der Chrome-Verbindung von Claude Code (Erweiterung „Claude in Chrome“, Start mit `claude --chrome`), weil Google Browsern ohne Fenster nur eine Zustimmungsseite zeigt. Frag in der gesammelten Nachricht, auch wenn die Chrome-Werkzeuge gerade fehlen: „Soll ich bei jedem Kandidaten einmal in Google Maps nachsehen (Eintrag, Bewertungen, Website verlinkt)? Das läuft in deinem Chrome, in dem du angemeldet bist. Google erlaubt automatische Abfragen nicht ausdrücklich, deshalb mache ich nur eine Abfrage je Firma und klicke nichts an. (Vorschlag: ja, wenn dein Angebot mit Websites oder Google zu tun hat)“. Speichere die Antwort als `google_pruefen: ja` oder `nein`. Fehlen die Chrome-Werkzeuge, sag, wie man sie verbindet, und prüfe bis dahin nur Hinweise auf der Website selbst.

Fehlt ein Werkzeug, läuft Modul 2 trotzdem. Was du nicht prüfen konntest, behauptest du nicht.

**Alle fünf erfüllt:** „Modul 2 ist eingerichtet.“ Beim allerersten Lauf dazu ein Satz: „Claude Code fragt gleich nach Erlaubnis für Websuche und Webseitenabruf. Wenn du ‚immer erlauben‘ wählst, musst du nicht bei jeder Firma klicken.“ Weiter mit Schritt 1 im Skill.

## Anschreiben-Werkstatt

**Ziel:** Aus dem Gespräch mit dem Nutzer entsteht ein Anschreiben, mit dem er voll zufrieden ist und das er so abschicken würde: eine Grundvorlage und für jede Zielbranche eine eigene Fassung. Fertig ist die Werkstatt erst, wenn der Nutzer **jede Fassung ausdrücklich abgenickt** hat.

Es gibt keine festen Fragen. Stattdessen muss vor dem ersten Entwurf jeder Punkt der Klärliste beantwortet sein, aus dem Profil oder aus dem Gespräch. Lies zuerst das Profil (`## Angebot`, `## Nutzen in einem Satz`, `## Wunschkunde`, `## Bedarfssignale`, `## Tonfall`, `## Was ich nicht will`, `anrede`, `branchen`, `name`, `firma`). Frag dann **nur, was noch fehlt**, alles in einer Nachricht, jeweils mit deinem Vorschlag als Standard. Sagt der Nutzer „mach einfach“, nimm die Vorschläge und zeig gleich die Entwürfe. Das gilt nur für die Texte: Rechtshinweis (Bereit-Check Punkt 4) und Datenschutz-Link (Klärliste Punkt 8) entscheidet er immer selbst. Sind sie noch offen, fragst du sie danach ausdrücklich nach, bevor du speicherst. Einen Link erfindest du nie.

### a) Klärliste

1. **Angebot:** Was genau bekommt der Kunde, und wie läuft es ab? (Preis muss nicht in die Mail.)
2. **Je Zielbranche:** Was ist in dieser Branche typisch schwierig, und was bringt das Angebot genau dieser Branche? Mach aus deinem Wissen einen Vorschlag je Branche, der Nutzer bestätigt oder korrigiert.
3. **Zum Ansehen:** Was kann sich der Empfänger vorab anschauen? Links zu Referenzen, Beispielen, der eigenen Website, einer Produktseite oder Bewertungen, auf Wunsch ein Anhang (z. B. ein PDF). Vorschlag: Links statt Anhang, weil Anhänge in einer ersten Mail oft im Spam landen oder misstrauisch machen. Hat der Nutzer noch nichts zum Zeigen, sag ehrlich, dass Beispiele die Mail deutlich stärker machen.
4. **Ziel der ersten Nachricht:** Was soll der Empfänger tun? (Vorschlag: kurz antworten, ob ein 15-Minuten-Gespräch passt)
5. **Ton und Länge:** Anrede laut Profil. Länge? (Vorschlag: höchstens etwa 150 Wörter)
6. **Was darf auf keinen Fall drinstehen?** (z. B. Preise, Duzen, Druck)
7. **Signatur:** Name, Firma, Telefon, Website. (Vorschlag aus dem Profil, Telefon und Website fehlen meist) Ist der Weg Brief (`rechtshinweis: brief` oder `erstkontakt_weg: brief` im Profil), gehört die Postanschrift dazu: Sie wird der Absender des Briefs (Skill Schritt 4).
8. **Anrede mit Namen und Datenschutz-Link:** Steht in `akquise/profil.md` schon ein `datenschutz_link` (Modul 1 fragt danach), übernimm ihn ohne Frage. Sonst frag, und zwar so deutlich: „Sollen die Anschreiben den Namen aus dem Impressum nennen („Guten Tag Herr Muster,“)? Das Plugin macht das nur mit einem Link zu deiner eigenen Datenschutzerklärung, weil du Angeschriebene über ihre Daten informieren musst (Art. 14 DSGVO). Ob deine Erklärung dafür reicht, prüfst du selbst. **Ohne Link gibt es keine Namen:** Alle Anschreiben beginnen dann mit „Guten Tag,“, und ich speichere keine Namen von Ansprechpartnern. Eine Datenschutzerklärung erstellt dieses Plugin nicht. Das geht in einer eigenen Claude-Sitzung, lass dich dazu beraten.“ (Vorschlag: ohne Link, neutrale Anrede. Einen Link nachtragen geht jederzeit mit „Anschreiben neu machen“.)

### b) So ist jede Nachricht aufgebaut

Drei Ebenen, damit keine Mail wie ein Serienbrief klingt:

1. **Grundvorlage** (für alle gleich): wer schreibt, das Angebot, Links, das Ziel, Signatur, Quellensatz, Abmeldesatz.
2. **Branchenabsatz** (je Zielbranche): warum das Angebot gerade in dieser Branche hilft, in der Sprache der Branche, mit ihrer typischen Lage.
3. **Firmenteil** (in Schritt 4 je Firma neu geschrieben), zwei bis vier Sätze in dieser Reihenfolge:
   - was du bei dieser Firma konkret gesehen hast, nie abwertend: Tatsachen (Jahreszahl, fehlendes Formular, fehlendes https) schlicht als Tatsache, „aus meiner Sicht“ nur bei Einschätzungen,
   - was das für die Firma bedeutet,
   - was das Angebot daran ändern würde,
   - was die Firma davon hat.

Der Nutzen steht im Mittelpunkt: konkret, ohne Werbewörter, so dass der Empfänger in einem Satz versteht, was er davon hat.

### c) Entwurf zeigen und schärfen

Schreib die Grundvorlage mit den Platzhaltern `{anrede}`, `{firmenteil}`, `{branchenabsatz}`, `{links}`, `{signatur}`, `{quellensatz}`, `{abmeldesatz}` und den Branchenabsatz für jede Zielbranche. Betreff konkret und ohne Werbewörter.

Zeig dann **je Branche ein ausgefülltes Beispiel** mit einer ausgedachten, typischen Firma dieser Branche und einem ausgedachten Firmenteil, klar als Beispiel gekennzeichnet. **Eine Branche nach der anderen, je Nachricht nur ein Beispiel** (sonst muss der Nutzer viel scrollen und nickt alle auf einmal ab): Sag vorher in einem Satz, wie viele Fassungen kommen („Ich zeige dir jetzt nacheinander 4 Beispiele, eins je Branche.“), dann das erste. Frag je Fassung: „Würdest du diese Mail so abschicken? Was soll anders sein?“ Erst nach dem Ja kommt die nächste Branche. Ändert der Nutzer etwas, das alle Fassungen betrifft (Grundvorlage, Länge, Tonfall), übernimm es in die folgenden Beispiele und sag das dazu. Zögert der Nutzer, biete von dir aus eine Alternative an (kürzer, direkter, persönlicher). Ändere, bis jede Fassung ein Ja hat. Erst dann speichern.

### d) Speichern

Schreib `akquise/anschreiben.md` genau in diesem Aufbau:

```markdown
---
schema: 1
abgestimmt: 2026-11-30
rechtshinweis: eigene-verantwortung
ziel: "kurz antworten, ob ein 15-Minuten-Telefonat passt"
laenge_woerter: 150
datenschutz_link: null
postfach_bestaetigt: 2026-11-30
postfach_passt: ja
google_pruefen: nein
handyansicht: nein
---

## Suchgebiet

Start: Oberhausen Hauptbahnhof
Radius: 30 km (Luftlinie, Orte an der Grenze geschätzt)
Orte: Oberhausen (46045–46149), Mülheim an der Ruhr (45468–45481), Duisburg (47051–47279), Essen (45127–45359), Bottrop (46236–46244), Gelsenkirchen (45879–45899), Dinslaken (46535–46539)

## Signatur

Mit freundlichen Grüßen

Mia Beispiel
Beispiel Digitalhilfe
0208 000000 · www.beispiel-digitalhilfe.example

## Links und Anhänge

Links: https://www.beispiel-digitalhilfe.example/beispiele (So sieht ein fertiges Anfrageformular aus)
Anhang: keiner

## Abmeldesatz

Wenn Sie keine weiteren Nachrichten von mir möchten, antworten Sie kurz mit „bitte keine Mails“. Dann melde ich mich nicht wieder.

## Grundvorlage

Betreff: Anfragen per Formular statt abends am Telefon?

{anrede}

{firmenteil}

{branchenabsatz}

Ich richte für kleine Handwerksbetriebe eine digitale Terminanfrage und Angebotsvorlagen ein, zum Festpreis und in zwei Wochen fertig. {links}

Wäre ein kurzes Telefonat von 15 Minuten für Sie interessant?

{signatur}

{quellensatz}

{abmeldesatz}

## Abwandlung: Malerbetriebe

Wann: branche enthält „Maler“
Branchenabsatz: Gerade bei Malerbetrieben kommen viele Anfragen mit Fotos von der Wand. Mit einem Formular haben Sie Maße und Bilder gleich beisammen und können schneller ein Angebot schicken.

## Telefon-Leitfaden

1. Begrüßung: Name, Firma, ein Satz, warum ich anrufe (das Gesehene aus dem Firmenteil).
2. Frage: „Wie kommen Anfragen bei Ihnen heute rein?“
3. Nutzen in einem Satz.
4. Bei „kein Interesse“: bedanken, nicht nachhaken, nicht wieder anrufen.
5. Ziel: Termin für ein 15-Minuten-Gespräch.
```

`Anhang:` ist `keiner` oder der vollständige Pfad zu einer Datei auf dem Rechner des Nutzers. Die Texte im Beispiel sind nur ein Muster. Schreib die Inhalte des Nutzers hinein, die Überschriften und Kopf-Felder bleiben genau so (andere Module und spätere Läufe lesen sie).

Danach: „Dein Anschreiben ist gespeichert. Ändern kannst du es jederzeit mit ‚Anschreiben neu machen‘, eine neue Branche mit ‚Fassung für <Branche> dazu‘.“
