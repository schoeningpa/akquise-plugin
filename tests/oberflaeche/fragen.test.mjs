import { test } from 'node:test';
import assert from 'node:assert/strict';
import { composeAnswer, findQuestions } from '../../plugins/akquise/skills/oberflaeche/seite/fragen.js';

// Shapes as Claude wrote them in the KL-7 run on 9.12. (addresses replaced).
const BLOCK_1 = `Ich stelle dir vier kurze Fragenblöcke, das dauert etwa 5 bis 10 Minuten.

**Block 1: Du und dein Angebot**

1. Wie heißt du (Vor- und Nachname)?
2. Wie heißt deine Firma (so, wie sie in der Mail-Signatur steht)?
3. Von welcher Mailadresse aus verschickst du deine Mails?
4. Welches Postfach nutzt du dafür: Gmail, Outlook oder ein anderes? In Claude sind gerade Gmail und Outlook verbunden.
5. Hast du eine Website? Dann nenn mir die Adresse.
6. Was bietest du an? Schreib zwei bis drei Sätze dazu.`;

const BLOCK_3 = `**Block 3: Bedarfssignale**

Mein Vorschlag:

1. **Offene Stelle für Bürokraft.** Das zeigt, dass im Büro zu viel liegen bleibt. *Wo:* Karriereseite.
2. **Kein Kontaktformular.** *Wo:* Kontaktseite.
3. **Website wird seit Langem nicht gepflegt.** *Wo:* Fußbereich.

Welche davon passen? Streich, ergänze oder formuliere um.`;

const BLOCK_4 = `**Block 4: Ansprache**

1. Was hat dein Kunde davon, in einem Satz? (Vorschlag: „Das Büro hat weniger Arbeit.“)
2. Wie sollen deine Mails klingen? (Vorschlag: sachlich, freundlich und kurz)
3. Duzt oder siezt du deine Kunden? (Vorschlag: Sie)
3a. Sollen deine Anschreiben die Person mit Namen anreden? (Vorschlag: nein)
4. Wie willst du den ersten Kontakt aufnehmen: E-Mail, Telefon, Brief oder persönlich?

   > Werbe-E-Mails brauchen in Deutschland vorher eine ausdrückliche Einwilligung (§ 7 UWG).

5. Was willst du auf keinen Fall? (Vorschlag: keine Massenmails)
6. Wie viele neue Firmen pro Lauf? (Vorschlag: 5)`;

const EINRICHTUNG = `Modul 2 ist noch nicht eingerichtet.

**A. Gmail-Konto**
Ist das verbundene Gmail-Konto das, von dem du verschicken willst (info@beispiel.example)?

**B. Kontaktweg** (das entscheidest nur du)

> Werbe-E-Mails an Firmen brauchen vorher eine Einwilligung.
>
> Wie willst du vorgehen?
> 1. **E-Mail-Entwürfe:** Ich habe Einwilligungen.
> 2. **E-Mail-Entwürfe:** Die Verantwortung liegt bei mir.

**C. Suchgebiet** (Vorschlag: Oberhausen als Mittelpunkt, 50 km)
Streich oder ergänze, was du willst:
- **bis etwa 20 km:** Oberhausen, Mülheim an der Ruhr

**D. Anschreiben**
Mit diesen Angaben schreibe ich dir danach eine Vorlage:

1. **Was jede Branche besonders betrifft** (Vorschlag, bitte bestätigen oder korrigieren):
   - *Hausverwaltungen:* viele Anliegen per Telefon
2. **Wie lang soll die Mail sein?** (Vorschlag: etwa 100 Wörter)`;

const ZWEI_PUNKTE = `Zwei Punkte sind noch offen:

**1. Postfach.** Wenn ich die Entwürfe in deinem Gmail anlege, sieht Modul 3 den Versand nicht.
- **a) Ohne Postfach arbeiten (meine Empfehlung)**
- **b) Gmail verschickt als deine Adresse**

Welchen Weg willst du?

**2. Website-Link.** Ist die Website vor dem 18.12. schon erreichbar? (Vorschlag: Link drinlassen)

---

Hier sind die drei Fassungen. Was ist dir wichtig?

1. Fassung eins
2. Fassung zwei`;

test('Block 1: six numbered questions, no suggestion in any', () => {
  const f = findQuestions(BLOCK_1);
  assert.deepEqual(f.map((x) => x.nr), ['1', '2', '3', '4', '5', '6']);
  assert.equal(f[0].label, 'Wie heißt du (Vor- und Nachname)?');
  assert.ok(f.every((x) => x.vorschlag === false));
});

test('Block 3: a numbered list of signals without questions is no questionnaire', () => {
  assert.deepEqual(findQuestions(BLOCK_3), []);
});

test('Block 4: 3a counts, the quoted legal notice stays with question 4, suggestions are seen', () => {
  const f = findQuestions(BLOCK_4);
  assert.deepEqual(f.map((x) => x.nr), ['1', '2', '3', '3a', '4', '5', '6']);
  assert.equal(f.find((x) => x.nr === '4').vorschlag, false);
  assert.equal(f.find((x) => x.nr === '6').vorschlag, true);
});

test('Modul 2 setup: A to D with D1, D2; a title line takes the question from the next line', () => {
  const f = findQuestions(EINRICHTUNG);
  assert.deepEqual(f.map((x) => x.nr), ['A', 'B', 'C', 'D', 'D1', 'D2']);
  assert.match(f[0].label, /^Gmail-Konto: Ist das verbundene Gmail-Konto/);
  assert.match(f[1].label, /Wie willst du vorgehen\?$/);
  assert.equal(f[2].vorschlag, true);
});

test('bold numbers count; a part after a rule without questions (example texts) is left out', () => {
  const f = findQuestions(ZWEI_PUNKTE);
  assert.deepEqual(f.map((x) => x.nr), ['1', '2']);
  assert.match(f[0].label, /^Postfach\. Wenn ich/);
  assert.match(f[1].label, /Ist die Website vor dem 18\.12\. schon erreichbar\?/);
});

test('one question, plain text or nothing: no fields', () => {
  assert.deepEqual(findQuestions('Welche davon soll ich anlegen? (alle / Nummern / keine)'), []);
  assert.deepEqual(findQuestions(''), []);
  assert.deepEqual(findQuestions(null), []);
  assert.deepEqual(findQuestions('1. Wie heißt du?'), []);
});

test('composeAnswer: one line per answer, empty with suggestion = passt, empty without = left out', () => {
  const f = findQuestions(BLOCK_4);
  const text = composeAnswer(f, ['', 'locker\nund kurz', '', '', 'E-Mail', '', '3']);
  assert.equal(text, ['1. passt', '2. locker und kurz', '3. passt', '3a. passt', '4. E-Mail', '5. passt', '6. 3'].join('\n'));
  assert.equal(composeAnswer(findQuestions(BLOCK_1), ['Mia Beispiel']), '1. Mia Beispiel');
  assert.equal(composeAnswer(findQuestions(BLOCK_1), []), '');
});
