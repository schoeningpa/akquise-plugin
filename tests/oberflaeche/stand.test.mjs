import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseKopf, readStand } from '../../plugins/akquise/skills/oberflaeche/lib/stand.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE = path.join(HERE, '..', '..', 'plugins', 'akquise', 'beispieldaten', 'akquise');
const T = { timeout: 15000 };
// 3 Dec 2026, 00:30 local time: in UTC (toISOString) this is still 2 Dec east of Greenwich.
const NOW = new Date(2026, 11, 3, 0, 30);

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'akquise-stand-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));

let count = 0;
// Fresh copy of the sample data in a folder with a space and an umlaut.
function project() {
  const dir = path.join(TMP, `pröbe ordner ${++count}`);
  fs.cpSync(SAMPLE, path.join(dir, 'akquise'), { recursive: true });
  return dir;
}

function kontaktDatei(dir, name) {
  return path.join(dir, 'akquise', 'kontakte', name);
}

function writeKontakt(dir, name, value) {
  fs.writeFileSync(kontaktDatei(dir, name), typeof value === 'string' ? value : JSON.stringify(value, null, 2));
}

function readKontakt(dir, name) {
  return JSON.parse(fs.readFileSync(kontaktDatei(dir, name), 'utf8'));
}

function allKeys(value, keys = new Set()) {
  if (Array.isArray(value)) for (const v of value) allKeys(v, keys);
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      keys.add(k);
      allKeys(v, keys);
    }
  }
  return keys;
}

test('sample data: 3 contacts, profile Mia Beispiel, Kundenprofil only for malerei-farbenfroh', T, () => {
  const stand = readStand(project(), NOW);
  assert.equal(stand.vorhanden, true);
  assert.deepEqual(Object.keys(stand), ['vorhanden', 'stand', 'heute', 'profil', 'googlePruefen', 'kontakte', 'fehler']);
  assert.equal(stand.heute, '2026-12-03');
  assert.equal(stand.stand, '03.12.2026, 00:30');
  assert.deepEqual(stand.profil, { name: 'Mia Beispiel', firma: 'Beispiel Digitalhilfe', region: 'Oberhausen und 30 km' });
  assert.equal(stand.googlePruefen, false);
  assert.deepEqual(stand.fehler, []);
  assert.deepEqual(stand.kontakte, [
    {
      id: 'elektro-muster-gmbh',
      firma: 'Elektro Muster GmbH',
      branche: 'Elektroinstallation',
      ort: 'Oberhausen',
      status: 'entwurf',
      was: 'Entwurf prüfen und selbst verschicken',
      faellig: '2026-12-01',
      kundenprofil: null,
    },
    {
      id: 'haustechnik-beispiel',
      firma: 'Haustechnik Beispiel e.K.',
      branche: 'Sanitär und Heizung',
      ort: 'Mülheim an der Ruhr',
      status: 'kontaktiert',
      was: 'Auf Antwort warten, dann Nachfassen',
      faellig: '2026-12-06',
      kundenprofil: null,
    },
    {
      id: 'malerei-farbenfroh',
      firma: 'Malerei Farbenfroh GmbH',
      branche: 'Malerbetriebe',
      ort: 'Duisburg',
      status: 'interesse',
      was: 'Termin vereinbaren, Rückruf erwünscht',
      faellig: '2026-12-03',
      kundenprofil: 'malerei-farbenfroh.html',
    },
  ]);
});

test('no personal data: no contact person, e-mail, phone or contact block in the result', T, () => {
  const keys = allKeys(readStand(project(), NOW));
  for (const k of ['kontakt', 'ansprechpartner', 'email', 'telefon', 'verlauf', 'erstkontakt', 'website', 'passung']) {
    assert.ok(!keys.has(k), k);
  }
  const json = JSON.stringify(readStand(project(), NOW));
  for (const s of ['Max Muster', 'info@elektro-muster.example', '0208 000001']) assert.ok(!json.includes(s), s);
});

test('fixed now: heute is the local date; overdue and due today follow from it', T, () => {
  const stand = readStand(project(), NOW);
  const ueber = stand.kontakte.filter((k) => k.faellig < stand.heute).map((k) => k.id);
  const heute = stand.kontakte.filter((k) => k.faellig === stand.heute).map((k) => k.id);
  assert.deepEqual(ueber, ['elektro-muster-gmbh']);
  assert.deepEqual(heute, ['malerei-farbenfroh']);
  const later = readStand(project(), new Date(2026, 11, 6, 23, 59));
  assert.equal(later.heute, '2026-12-06');
  assert.equal(later.stand, '06.12.2026, 23:59');
  assert.equal(readStand(project(), new Date(2027, 0, 9, 7, 4)).stand, '09.01.2027, 07:04');
});

test('a broken JSON file lands in fehler by file name, the other contacts stay', T, () => {
  const dir = project();
  writeKontakt(dir, 'kaputt.json', '{ "id": "kaputt", "firma": ');
  const stand = readStand(dir, NOW);
  assert.deepEqual(stand.fehler, ['kaputt.json']);
  assert.equal(stand.kontakte.length, 3);
});

test('JSON that is an array, a string, null or lacks id/firma counts as fehler', T, () => {
  const dir = project();
  writeKontakt(dir, 'liste.json', '[{"id":"a","firma":"A"}]');
  writeKontakt(dir, 'text.json', '"nur text"');
  writeKontakt(dir, 'leer.json', 'null');
  writeKontakt(dir, 'ohne-id.json', { firma: 'Ohne Id GmbH' });
  writeKontakt(dir, 'ohne-firma.json', { id: 'ohne-firma' });
  writeKontakt(dir, 'id-zahl.json', { id: 7, firma: 'Zahl GmbH' });
  const stand = readStand(dir, NOW);
  assert.deepEqual(stand.fehler, ['id-zahl.json', 'leer.json', 'liste.json', 'ohne-firma.json', 'ohne-id.json', 'text.json']);
  assert.deepEqual(stand.kontakte.map((k) => k.id), ['elektro-muster-gmbh', 'haustechnik-beispiel', 'malerei-farbenfroh']);
});

test('a contact without naechster_schritt gets was and faellig null; missing fields are null', T, () => {
  const dir = project();
  writeKontakt(dir, 'neu-gmbh.json', { id: 'neu-gmbh', firma: 'Neu GmbH', status: 'neu' });
  const k = readStand(dir, NOW).kontakte.find((x) => x.id === 'neu-gmbh');
  assert.deepEqual(k, {
    id: 'neu-gmbh',
    firma: 'Neu GmbH',
    branche: null,
    ort: null,
    status: 'neu',
    was: null,
    faellig: null,
    kundenprofil: null,
  });
});

test('a folder without akquise/ gives {vorhanden:false}; readStand never throws', T, () => {
  const leer = path.join(TMP, 'ganz leer ü');
  fs.mkdirSync(leer);
  assert.deepEqual(readStand(leer, NOW), { vorhanden: false });
  assert.deepEqual(readStand(path.join(TMP, 'gibt es nicht'), NOW), { vorhanden: false });
  const datei = path.join(TMP, 'akquise als datei');
  fs.mkdirSync(datei);
  fs.writeFileSync(path.join(datei, 'akquise'), 'keine Mappe');
  assert.deepEqual(readStand(datei, NOW), { vorhanden: false });
  assert.deepEqual(readStand(undefined, NOW), { vorhanden: false });
  assert.deepEqual(readStand(null), { vorhanden: false });
});

test('akquise/ without profil.md and kontakte/: profil null, no contacts', T, () => {
  const dir = path.join(TMP, 'nur ordner');
  fs.mkdirSync(path.join(dir, 'akquise'), { recursive: true });
  const stand = readStand(dir, NOW);
  assert.equal(stand.vorhanden, true);
  assert.equal(stand.profil, null);
  assert.equal(stand.googlePruefen, false);
  assert.deepEqual(stand.kontakte, []);
  assert.deepEqual(stand.fehler, []);
});

test('kundenprofil only when it is an existing file directly in akquise/profile/', T, () => {
  const dir = project();
  const akquise = path.join(dir, 'akquise');
  fs.writeFileSync(path.join(akquise, 'draussen.html'), '<p>x</p>');
  fs.mkdirSync(path.join(akquise, 'profile', 'unter'));
  fs.writeFileSync(path.join(akquise, 'profile', 'unter', 'tief.html'), '<p>x</p>');
  fs.mkdirSync(path.join(akquise, 'profile', 'ordner.html'));
  const outside = [
    '../profil.md',
    'draussen.html',
    'profile/../draussen.html',
    'profile/../../akquise/draussen.html',
    'kontakte/elektro-muster-gmbh.json',
    'profile/gibts-nicht.html',
    'profile/unter/tief.html',
    'profile/ordner.html',
    'profile/',
    path.join(akquise, 'profile', 'malerei-farbenfroh.html'), // absolute
    '',
    42,
    { pfad: 'profile/malerei-farbenfroh.html' },
  ];
  outside.forEach((value, i) => {
    const k = readKontakt(dir, 'malerei-farbenfroh.json');
    k.id = `test-${i}`;
    k.firma = `Test ${String(i).padStart(2, '0')}`;
    k.kundenprofil = value;
    writeKontakt(dir, `test-${i}.json`, k);
  });
  const stand = readStand(dir, NOW);
  for (let i = 0; i < outside.length; i++) {
    const k = stand.kontakte.find((x) => x.id === `test-${i}`);
    assert.equal(k.kundenprofil, null, JSON.stringify(outside[i]));
  }
  assert.equal(stand.kontakte.find((x) => x.id === 'malerei-farbenfroh').kundenprofil, 'malerei-farbenfroh.html');
});

test('only *.json directly in kontakte/: other files and subfolders are ignored, files over 1 MB are fehler', T, () => {
  const dir = project();
  const kontakte = path.join(dir, 'akquise', 'kontakte');
  fs.writeFileSync(path.join(kontakte, 'notiz.txt'), 'nicht beachten');
  fs.mkdirSync(path.join(kontakte, 'archiv'));
  writeKontakt(dir, path.join('archiv', 'alt.json'), { id: 'alt', firma: 'Alt GmbH' });
  fs.mkdirSync(path.join(kontakte, 'ordner.json'));
  const gross = { id: 'gross', firma: 'Groß GmbH', notiz: 'x'.repeat(1024 * 1024) };
  writeKontakt(dir, 'gross.json', gross);
  const stand = readStand(dir, NOW);
  assert.deepEqual(stand.kontakte.map((k) => k.id), ['elektro-muster-gmbh', 'haustechnik-beispiel', 'malerei-farbenfroh']);
  assert.deepEqual(stand.fehler, ['gross.json']);
});

test('contacts are sorted by firma (German order); values are passed on literally', T, () => {
  const dir = project();
  writeKontakt(dir, 'aepfel.json', {
    id: 'aepfel',
    firma: 'Äpfel & <b>Birnen</b> GmbH',
    branche: 'Obst',
    ort: 'Köln',
    status: 'frage',
    naechster_schritt: { was: 'Frage "Preis" beantworten', faellig: '2026-12-10' },
  });
  writeKontakt(dir, 'zander.json', { id: 'zander', firma: 'Zander KG', naechster_schritt: 'kaputt' });
  const stand = readStand(dir, NOW);
  assert.deepEqual(stand.kontakte.map((k) => k.firma), [
    'Äpfel & <b>Birnen</b> GmbH',
    'Elektro Muster GmbH',
    'Haustechnik Beispiel e.K.',
    'Malerei Farbenfroh GmbH',
    'Zander KG',
  ]);
  assert.equal(stand.kontakte[0].was, 'Frage "Preis" beantworten');
  const zander = stand.kontakte[4];
  assert.equal(zander.was, null);
  assert.equal(zander.faellig, null);
});

test('googlePruefen comes from google_pruefen: ja in anschreiben.md; profile fields from profil.md', T, () => {
  const dir = project();
  const akquise = path.join(dir, 'akquise');
  const anschreiben = fs.readFileSync(path.join(akquise, 'anschreiben.md'), 'utf8');
  fs.writeFileSync(path.join(akquise, 'anschreiben.md'), anschreiben.replace('google_pruefen: nein', 'google_pruefen: ja'));
  fs.writeFileSync(
    path.join(akquise, 'profil.md'),
    '---\r\nname: "Jörg \'Jo\' Muster"\r\nfirma: \'Muster & Söhne\'\r\nbranchen:\r\n  - Maler\r\n  - region: falsch\r\nregion: Köln: Süd\r\n---\r\n\r\n## Angebot\r\nname: nicht im Kopf\r\n'
  );
  const stand = readStand(dir, NOW);
  assert.equal(stand.googlePruefen, true);
  assert.deepEqual(stand.profil, { name: "Jörg 'Jo' Muster", firma: 'Muster & Söhne', region: 'Köln: Süd' });
  fs.rmSync(path.join(akquise, 'anschreiben.md'));
  assert.equal(readStand(dir, NOW).googlePruefen, false);
});

test('parseKopf: only the block between the first two --- lines, key: value, quotes stripped, lists skipped', () => {
  const text = [
    '---',
    'schema: 1',
    'name: "Mia Beispiel"',
    "firma: 'Beispiel Digitalhilfe'",
    'ziel: "kurz antworten: passt ein Telefonat?"',
    'datenschutz_link: null',
    'branchen:',
    '  - Elektroinstallation',
    '- Malerbetriebe',
    '  verschachtelt: nein',
    'leer:',
    'halb: "nur vorne',
    '---',
    'nachher: nein',
    '---',
  ].join('\n');
  assert.deepEqual(parseKopf(text), {
    schema: '1',
    name: 'Mia Beispiel',
    firma: 'Beispiel Digitalhilfe',
    ziel: 'kurz antworten: passt ein Telefonat?',
    datenschutz_link: 'null',
    branchen: '',
    leer: '',
    halb: '"nur vorne',
  });
  assert.deepEqual(parseKopf('﻿---\r\nname: Mit BOM\r\n---\r\n'), { name: 'Mit BOM' });
  assert.deepEqual(parseKopf('kein: kopf\n'), {});
  assert.deepEqual(parseKopf('---\nname: nie geschlossen\n'), {});
  assert.deepEqual(parseKopf(''), {});
  assert.deepEqual(parseKopf(undefined), {});
  const proto = parseKopf('---\n__proto__: x\nconstructor: y\n---\n');
  assert.equal(Object.getPrototypeOf(proto), Object.prototype);
  assert.equal(proto.__proto__, 'x');
  assert.equal(proto.constructor, 'y');
});
