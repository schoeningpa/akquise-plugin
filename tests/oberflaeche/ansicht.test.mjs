import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseView, showFinishCard } from '../../plugins/akquise/skills/oberflaeche/seite/ansicht.js';

const NO_PROFILE = '{"vorhanden":false}';
const PROFILE = { vorhanden: true, name: 'Mia Beispiel' };

test('view stays normal while the page does not know about the profile yet', () => {
  assert.equal(chooseView({ profilKey: null, profil: null, aktiv: false, modul: null }), 'normal');
  assert.equal(chooseView({ profilKey: null, profil: null, aktiv: true, modul: 'profil' }), 'normal');
});

test('no profile and no run: start screen, also after an aborted first profile', () => {
  assert.equal(chooseView({ profilKey: NO_PROFILE, profil: null, aktiv: false, modul: null }), 'start');
  assert.equal(chooseView({ profilKey: NO_PROFILE, profil: null, aktiv: false, modul: 'profil' }), 'start');
});

test('a running profile run uses the profile view, with or without a profile', () => {
  assert.equal(chooseView({ profilKey: NO_PROFILE, profil: null, aktiv: true, modul: 'profil' }), 'profil');
  assert.equal(chooseView({ profilKey: 'A', profil: PROFILE, aktiv: true, modul: 'profil' }), 'profil');
});

test('other runs and an existing profile keep the normal view', () => {
  assert.equal(chooseView({ profilKey: NO_PROFILE, profil: null, aktiv: true, modul: 'stand' }), 'normal');
  assert.equal(chooseView({ profilKey: 'A', profil: PROFILE, aktiv: false, modul: null }), 'normal');
  assert.equal(chooseView({ profilKey: 'A', profil: PROFILE, aktiv: false, modul: 'profil' }), 'normal');
});

test('finish card shows once the profile changed during the run and Claude waits', () => {
  const base = { aktiv: true, modul: 'profil', wartet: true, openCard: false, profil: PROFILE, profilKey: 'B', profilKeyAtStart: 'A' };
  assert.equal(showFinishCard(base), true);
  assert.equal(showFinishCard({ ...base, profilKeyAtStart: NO_PROFILE }), true);
  assert.equal(showFinishCard({ ...base, aktiv: false }), false);
  assert.equal(showFinishCard({ ...base, modul: 'kunden-finden' }), false);
  assert.equal(showFinishCard({ ...base, wartet: false }), false);
  assert.equal(showFinishCard({ ...base, openCard: true }), false);
  assert.equal(showFinishCard({ ...base, profil: null }), false);
  assert.equal(showFinishCard({ ...base, profilKeyAtStart: 'B' }), false);
});
