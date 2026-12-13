// One contact for the "Verlauf" view of the web UI (lib/kontakt.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readKontakt, mailLink } from '../../plugins/akquise/skills/oberflaeche/lib/kontakt.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE = path.join(HERE, '..', '..', 'plugins', 'akquise', 'beispieldaten', 'akquise');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'akquise-kontakt-'));

function project(name) {
  const dir = path.join(TMP, name);
  fs.cpSync(SAMPLE, path.join(dir, 'akquise'), { recursive: true });
  return dir;
}

test('sample contact: next step, phone, first contact and the whole history in file order', () => {
  const k = readKontakt(project('beispiel'), 'malerei-farbenfroh');
  assert.equal(k.vorhanden, true);
  assert.equal(k.firma, 'Malerei Farbenfroh GmbH');
  assert.equal(k.status, 'interesse');
  assert.deepEqual(k.naechster, { was: 'Termin vereinbaren, Rückruf erwünscht', faellig: '2026-12-03' });
  assert.equal(k.telefon, '0203 000003');
  assert.equal(k.erstkontakt.versendet_am, '2026-11-24');
  assert.equal(k.erstkontakt.betreff, 'Angebote in zehn Minuten statt am Wochenende');
  assert.equal(k.kundenprofil, 'malerei-farbenfroh.html');
  assert.equal(k.verlauf.length, 5);
  assert.deepEqual(k.verlauf[3], {
    datum: '2026-11-25',
    status: 'interesse',
    von: 'nachfassen',
    notiz: 'Antwort: gerne mehr erfahren, Rückruf erwünscht',
  });
});

test('unknown, invalid or broken contacts: vorhanden false, nothing read outside kontakte/', () => {
  const dir = project('kaputt');
  for (const id of ['', '../profil', 'gibt-es-nicht', 'A', null, 42, 'x'.repeat(81)]) {
    assert.deepEqual(readKontakt(dir, id), { vorhanden: false }, String(id));
  }
  fs.writeFileSync(path.join(dir, 'akquise', 'kontakte', 'kaputt.json'), '{ nicht json');
  assert.deepEqual(readKontakt(dir, 'kaputt'), { vorhanden: false });
  fs.mkdirSync(path.join(dir, 'akquise', 'kontakte', 'ordner.json'));
  assert.deepEqual(readKontakt(dir, 'ordner'), { vorhanden: false });
  assert.deepEqual(readKontakt(path.join(TMP, 'fehlt'), 'malerei-farbenfroh'), { vorhanden: false });
});

test('odd field types are dropped, history entries without object shape are skipped', () => {
  const dir = project('seltsam');
  const file = path.join(dir, 'akquise', 'kontakte', 'seltsam.json');
  fs.writeFileSync(file, JSON.stringify({
    id: 'seltsam',
    firma: 'Seltsam & Co <b>',
    status: 7,
    naechster_schritt: 'kein Objekt',
    kontakt: { telefon: ['0'], email: 'a@b.example' },
    erstkontakt: { link: 'javascript:alert(1)', betreff: '' },
    website: 'ftp://x.example',
    kundenprofil: '../../geheim.html',
    verlauf: [null, 'text', { datum: '2026-12-01', notiz: 'ok', von: 3 }],
  }));
  const k = readKontakt(dir, 'seltsam');
  assert.equal(k.firma, 'Seltsam & Co <b>'); // the page shows it with textContent
  assert.equal(k.status, null);
  assert.deepEqual(k.naechster, { was: null, faellig: null });
  assert.equal(k.telefon, null);
  assert.equal(k.email, 'a@b.example');
  assert.equal(k.erstkontakt.link, null);
  assert.equal(k.erstkontakt.betreff, null);
  assert.equal(k.website, null);
  assert.equal(k.kundenprofil, null);
  assert.deepEqual(k.verlauf, [{ datum: '2026-12-01', status: null, von: null, notiz: 'ok' }]);
});

test('mailLink: only https links into Gmail or Outlook on the web', () => {
  assert.equal(mailLink('https://mail.google.com/mail/u/0/#drafts/abc'), 'https://mail.google.com/mail/u/0/#drafts/abc');
  assert.ok(mailLink('https://outlook.live.com/owa/?ItemID=AA%2FB&exvsurl=1'));
  assert.ok(mailLink('https://outlook.office.com/mail/deeplink?ItemID=1'));
  for (const bad of ['http://mail.google.com/x', 'javascript:alert(1)', 'https://mail.google.com.evil.example/', 'https://evil.example/?u=mail.google.com', '', null, 5]) {
    assert.equal(mailLink(bad), null, String(bad));
  }
});
