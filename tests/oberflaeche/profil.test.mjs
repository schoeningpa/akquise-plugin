import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseProfil, readProfilVoll } from '../../plugins/akquise/skills/oberflaeche/lib/profil.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE = path.resolve(HERE, '../../plugins/akquise/beispieldaten');

test('sample profile: fields in contract order with readable values, lists, six sections', () => {
  const p = readProfilVoll(SAMPLE);
  assert.equal(p.vorhanden, true);
  assert.deepEqual(p.felder.map((f) => f.key), [
    'name', 'firma', 'absender_email', 'postfach', 'region', 'branchen', 'ausschluesse',
    'erstkontakt_weg', 'anrede', 'datenschutz_link', 'max_kontakte_pro_lauf', 'nachfassen_nach_tagen', 'erstellt',
  ]);
  const wert = (k) => p.felder.find((f) => f.key === k).wert;
  assert.equal(wert('postfach'), 'Gmail');
  assert.equal(wert('erstkontakt_weg'), 'E-Mail');
  assert.equal(wert('anrede'), 'Sie');
  assert.equal(wert('datenschutz_link'), 'keiner');
  assert.equal(wert('erstellt'), '22.11.2026');
  assert.deepEqual(wert('branchen'), ['Elektroinstallation', 'Sanitär und Heizung', 'Malerbetriebe']);
  assert.deepEqual(p.abschnitte.map((a) => a.titel), ['Angebot', 'Wunschkunde', 'Bedarfssignale', 'Nutzen in einem Satz', 'Tonfall', 'Was ich nicht will']);
  assert.match(p.abschnitte[2].text, /^- Website ohne Kontakt/);
  assert.ok(!p.felder.some((f) => f.key === 'schema'));
});

test('empty list, unknown field, CRLF, BOM and quotes; no profile gives vorhanden false', () => {
  const parsed = parseProfil('\uFEFF---\r\nname: "Jo Test"\r\nausschluesse: []\r\nland: CH\r\nbranchen:\r\n  - Bau\r\n---\r\n\r\n## Angebot\r\n\r\nEtwas.\r\n');
  assert.equal(parsed.werte.get('name'), 'Jo Test');
  assert.deepEqual(parsed.werte.get('ausschluesse'), []);
  assert.deepEqual(parsed.werte.get('branchen'), ['Bau']);
  assert.equal(parsed.werte.get('land'), 'CH');
  assert.deepEqual(parsed.abschnitte, [{ titel: 'Angebot', text: 'Etwas.' }]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'akquise-profil-'));
  try {
    assert.deepEqual(readProfilVoll(dir), { vorhanden: false });
    fs.mkdirSync(path.join(dir, 'akquise'));
    fs.writeFileSync(path.join(dir, 'akquise', 'profil.md'), '---\nname: Jo\nland: CH\n---\n');
    const p = readProfilVoll(dir);
    assert.deepEqual(p.felder, [{ key: 'name', name: 'Name', wert: 'Jo' }, { key: 'land', name: 'land', wert: 'CH' }]);
    assert.deepEqual(p.abschnitte, []);
    fs.rmSync(path.join(dir, 'akquise', 'profil.md'));
    fs.mkdirSync(path.join(dir, 'akquise', 'profil.md'));
    assert.deepEqual(readProfilVoll(dir), { vorhanden: false });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
