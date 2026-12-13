import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  commandFileText,
  createShortcut,
  findShortcut,
  shortcutName,
  starterDir,
} from '../../plugins/akquise/skills/oberflaeche/lib/verknuepfung.mjs';
import { findServer, installedPluginRoots } from '../../plugins/akquise/skills/oberflaeche/starter.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SKILL = path.resolve(HERE, '../../plugins/akquise/skills/oberflaeche');
const STARTER = path.join(SKILL, 'starter.mjs');

function tmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'akquise-lnk-'));
}

function fakePlugin(root) {
  fs.mkdirSync(path.join(root, 'skills', 'oberflaeche'), { recursive: true });
  fs.writeFileSync(path.join(root, 'skills', 'oberflaeche', 'server.mjs'), '');
  return path.join(root, 'skills', 'oberflaeche', 'server.mjs');
}

test('shortcutName: folder name in brackets, characters Windows forbids left out', () => {
  assert.equal(shortcutName(path.join(os.tmpdir(), 'akquise-sps')), 'Akquise (akquise-sps)');
  assert.equal(shortcutName(path.join(os.tmpdir(), 'Müller: "Test"?')), 'Akquise (Müller Test)');
});

test('commandFileText (Mac): cd into the folder, then node runs the starter; quotes are safe', () => {
  const text = commandFileText({ projectDir: "/Users/jo/Akquise Jo's", nodePath: '/usr/local/bin/node', starter: '/Users/jo/.akquise/oberflaeche-start.mjs' });
  assert.equal(text.split('\n')[0], '#!/bin/sh');
  assert.ok(text.includes(`cd '/Users/jo/Akquise Jo'\\''s' || exit 1`));
  assert.ok(text.includes(`exec '/usr/local/bin/node' '/Users/jo/.akquise/oberflaeche-start.mjs'`));
});

test('createShortcut (Windows path, PowerShell faked): starter copied, plugin noted, list kept', async () => {
  const home = tmp();
  const project = path.join(home, 'Akquise Ä');
  fs.mkdirSync(project);
  let seen = null;
  try {
    const made = await createShortcut({
      projectDir: project,
      pluginRoot: path.join(SKILL, '..', '..'),
      starterSource: STARTER,
      iconFile: path.join(SKILL, 'akquise.ico'),
      nodePath: 'C:\\Program Files\\nodejs\\node.exe',
      platform: 'win32',
      home,
      powershell: async (env) => {
        seen = env;
        const file = path.join(home, `${env.AKQUISE_LNK_NAME}.lnk`);
        fs.writeFileSync(file, 'lnk');
        return file;
      },
    });
    assert.equal(made.name, 'Akquise (Akquise Ä)');
    assert.equal(seen.AKQUISE_LNK_DIR, path.resolve(project));
    assert.equal(seen.AKQUISE_LNK_NODE, 'C:\\Program Files\\nodejs\\node.exe');
    assert.equal(seen.AKQUISE_LNK_STARTER, path.join(starterDir(home), 'oberflaeche-start.mjs'));
    assert.ok(fs.existsSync(seen.AKQUISE_LNK_ICON));
    assert.equal(fs.readFileSync(seen.AKQUISE_LNK_STARTER, 'utf8'), fs.readFileSync(STARTER, 'utf8'));
    assert.equal(fs.readFileSync(path.join(starterDir(home), 'plugin-ordner.txt'), 'utf8').trim(), path.resolve(SKILL, '..', '..'));
    assert.equal(findShortcut(project, home), made.datei);
    fs.rmSync(made.datei);
    assert.equal(findShortcut(project, home), null);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('createShortcut (Mac): executable .command file on the Desktop; Linux: refused', async () => {
  const home = tmp();
  const project = path.join(home, 'akq');
  fs.mkdirSync(project);
  try {
    const made = await createShortcut({ projectDir: project, pluginRoot: SKILL, starterSource: STARTER, nodePath: '/usr/bin/node', platform: 'darwin', home });
    assert.equal(made.datei, path.join(home, 'Desktop', 'Akquise (akq).command'));
    assert.match(fs.readFileSync(made.datei, 'utf8'), /exec '\/usr\/bin\/node'/);
    await assert.rejects(createShortcut({ projectDir: project, pluginRoot: SKILL, starterSource: STARTER, platform: 'linux', home }), /nur unter Windows und auf dem Mac/);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('starter findServer: recorded folder first, after an update the installed one, then the old one', () => {
  const dir = tmp();
  try {
    const recorded = path.join(dir, 'cache', 'akquise', 'alt');
    const recordedServer = fakePlugin(recorded);
    const neu = path.join(dir, 'cache', 'akquise', 'neu');
    const neuServer = fakePlugin(neu);
    const config = path.join(dir, 'config');
    fs.mkdirSync(path.join(config, 'plugins'), { recursive: true });
    fs.writeFileSync(
      path.join(config, 'plugins', 'installed_plugins.json'),
      JSON.stringify({ version: 2, plugins: { 'akquise@akquise-agent': [{ scope: 'project', installPath: path.join(dir, 'fehlt') }, { scope: 'user', installPath: neu }], 'x@y': [{ installPath: dir }] } })
    );
    assert.deepEqual(installedPluginRoots(config), [neu, path.join(dir, 'fehlt')]);
    assert.equal(findServer({ recorded, configDir: config }), recordedServer);
    fs.writeFileSync(path.join(recorded, '.orphaned_at'), '1');
    assert.equal(findServer({ recorded, configDir: config }), neuServer);
    assert.equal(findServer({ recorded, configDir: path.join(dir, 'leer') }), recordedServer);
    assert.equal(findServer({ recorded: path.join(dir, 'weg'), configDir: path.join(dir, 'leer') }), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the starter script itself loads without side effects when imported (syntax check)', () => {
  execFileSync(process.execPath, ['--check', STARTER]);
});
