import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ANWEISUNG,
  EINSTELLUNGEN_DATEI,
  Lauf,
  MODULE,
  buildClaudeArgs,
  resolveClaudeCommand,
} from '../../plugins/akquise/skills/oberflaeche/lib/lauf.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FAKE = path.join(HERE, 'fake-claude.mjs');
const PLUGIN_ROOT = path.resolve(HERE, '../../plugins/akquise');
const CLAUDE = resolveClaudeCommand({ AKQUISE_CLAUDE_CMD: JSON.stringify([process.execPath, FAKE]) });
const T = { timeout: 15000 };

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'akquise-lauf-'));
const PROJ = path.join(TMP, 'pröbe ordner');
fs.mkdirSync(path.join(PROJ, 'akquise', 'kontakte'), { recursive: true });
fs.writeFileSync(path.join(PROJ, 'akquise', 'kontakte', 'malerei-farbenfroh.json'), '{}');
const MISSING_MCP = path.join(TMP, 'keine mcp-konfiguration.json');

const laeufe = [];
after(async () => {
  for (const l of laeufe) l.abort();
  // Killed children release the folder a moment later; one that survives keeps it locked
  // (Windows) and fails this hook.
  for (let i = 0; ; i++) {
    try {
      fs.rmSync(TMP, { recursive: true, force: true });
      return;
    } catch (err) {
      if (i >= 50) throw err;
      await delay(100);
    }
  }
});

function makeLauf(opts = {}) {
  const lauf = new Lauf({
    projectDir: PROJ,
    pluginRoot: PLUGIN_ROOT,
    mcpConfigPath: MISSING_MCP,
    claude: CLAUDE,
    ...opts,
  });
  laeufe.push(lauf);
  const events = [];
  const waiters = [];
  lauf.on('ereignis', (e) => {
    events.push(e);
    for (const w of [...waiters]) {
      if (w.pred(e)) {
        waiters.splice(waiters.indexOf(w), 1);
        w.resolve(e);
      }
    }
  });
  // Resolves with the first event (recorded from index `from` on, or future) matching `art`/pred.
  function waitFor(match, from = 0) {
    const pred = typeof match === 'function' ? match : (e) => e.art === match;
    const hit = events.slice(from).find(pred);
    if (hit) return Promise.resolve(hit);
    return new Promise((resolve) => waiters.push({ pred, resolve }));
  }
  return { lauf, events, waitFor };
}

function arts(events) {
  return events.map((e) => e.art);
}

function delay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function readPids(file) {
  return fs.readFileSync(file, 'utf8').trim().split('\n').map(Number);
}

// True once the process is gone (checked for up to 5 s).
async function gone(pid) {
  for (let i = 0; i < 50; i++) {
    try {
      process.kill(pid, 0);
    } catch {
      return true;
    }
    await delay(100);
  }
  return false;
}

async function withEnv(vars, fn) {
  const old = {};
  for (const k of Object.keys(vars)) {
    old[k] = process.env[k];
    process.env[k] = vars[k];
  }
  try {
    return await fn();
  } finally {
    for (const k of Object.keys(vars)) {
      if (old[k] === undefined) delete process.env[k];
      else process.env[k] = old[k];
    }
  }
}

test('MODULE and ANWEISUNG are the fixed values', () => {
  assert.deepEqual(MODULE, {
    stand: '/akquise:start',
    profil: '/akquise:profil',
    'kunden-finden': '/akquise:kunden-finden',
    nachfassen: '/akquise:nachfassen',
    kundenprofil: '/akquise:kundenprofil',
  });
  // The plan's wording first (unchanged), then the page instead of commands (Task 11 M-7).
  assert.equal(
    ANWEISUNG,
    'Du läufst in der Akquise-Oberfläche im Browser. Der Nutzer sieht kein Terminal, nur deine Texte und Knöpfe. Stellst du eine Frage mit festen Antwortmöglichkeiten (ja/nein, eine Auswahl, eine Nummer aus einer Liste), benutze dafür das Werkzeug AskUserQuestion mit 2 bis 4 Optionen. Offene Fragen stellst du als normalen Text.' +
      ' Der Nutzer arbeitet nur in dieser Seite. Verweise auf ihre Knöpfe Stand, Profil, Kunden finden, Nachfassen und Kundenprofil statt auf Befehle wie /akquise:start, und nenne ihm keine Befehle für das Terminal. Ein Kundenprofil öffnet er über den Link „Kundenprofil öffnen“ in der Übersicht der Seite, und die Übersicht aktualisiert sich von selbst.' +
      ' Stellst du mehrere offene Fragen auf einmal, nummeriere sie (1., 2., 3. …) und beginne jede Frage in einer eigenen Zeile: Die Seite zeigt dann zu jeder Frage ein eigenes Antwortfeld. Sein Profil sieht der Nutzer oben in der Übersicht unter „Profil“ (Knopf „Ansehen und ändern“), Hilfe findet er im Handbuch der Seite. Bei Auswahlfragen heißt das Feld für eine freie Antwort auf der Seite „Eigene Antwort“.'
  );
  for (const word of ['Stand', 'Profil', 'Kunden finden', 'Nachfassen', 'Kundenprofil']) assert.ok(ANWEISUNG.includes(word), word);
  assert.ok(!/[–—]/.test(ANWEISUNG));
});

test('buildClaudeArgs has exactly the agreed flags, --plugin-dir only on demand', () => {
  const base = [
    '-p',
    '--input-format', 'stream-json',
    '--output-format', 'stream-json',
    '--verbose',
    '--mcp-config', 'C:/x y/mcp.json',
    '--permission-prompt-tool', 'mcp__akquise_ui__freigabe',
    '--permission-mode', 'default',
    '--settings', EINSTELLUNGEN_DATEI,
    '--append-system-prompt', ANWEISUNG,
  ];
  assert.deepEqual(buildClaudeArgs({ mcpConfigPath: 'C:/x y/mcp.json' }), base);
  assert.deepEqual(
    buildClaudeArgs({ mcpConfigPath: 'C:/x y/mcp.json', pluginDir: 'C:/p ö/akquise' }),
    [...base, '--plugin-dir', 'C:/p ö/akquise']
  );
  for (const args of [buildClaudeArgs({ mcpConfigPath: 'm' }), buildClaudeArgs({ mcpConfigPath: 'm', pluginDir: 'p' })]) {
    for (const bad of ['--strict-mcp-config', '--dangerously-skip-permissions', 'bypassPermissions', 'auto', 'acceptEdits', '--bare']) {
      assert.ok(!args.includes(bad), bad);
    }
    // A user setting like defaultMode "auto" must not skip the cards (KL-15 review 12.12.).
    assert.equal(args.filter((a) => a === '--permission-mode').length, 1);
    assert.equal(args[args.indexOf('--permission-mode') + 1], 'default');
  }
});

test('the settings file blocks reading .env files and changes nothing else (KL-15, Johann 12.12.)', () => {
  // Claude Code reads files in the project without asking, so an "ask" rule never shows a card.
  // A deny rule also stops `cat .env` (tested by Johann with a real Claude).
  assert.equal(path.dirname(EINSTELLUNGEN_DATEI), path.join(PLUGIN_ROOT, 'skills', 'oberflaeche'));
  const settings = JSON.parse(fs.readFileSync(EINSTELLUNGEN_DATEI, 'utf8'));
  assert.deepEqual(Object.keys(settings), ['permissions']);
  assert.deepEqual(Object.keys(settings.permissions), ['deny']);
  for (const rule of ['Read(**/.env)', 'Read(**/.env.*)']) assert.ok(settings.permissions.deny.includes(rule), rule);
  for (const rule of settings.permissions.deny) assert.match(rule, /^Read\(\*\*\/\.env/);
});

test('resolveClaudeCommand reads AKQUISE_CLAUDE_CMD', () => {
  assert.deepEqual(resolveClaudeCommand({ AKQUISE_CLAUDE_CMD: '["node","/a b/fake.mjs"]' }), {
    command: 'node',
    argsPrefix: ['/a b/fake.mjs'],
    shell: false,
  });
});

test('resolveClaudeCommand finds claude on PATH like `where` (Windows), else plain claude', () => {
  const exeDir = path.join(TMP, 'bin exe ü');
  const cmdDir = path.join(TMP, 'bin cmd ä');
  const emptyDir = path.join(TMP, 'bin leer');
  for (const d of [exeDir, cmdDir, emptyDir]) fs.mkdirSync(d);
  fs.writeFileSync(path.join(exeDir, 'claude.exe'), '');
  fs.writeFileSync(path.join(cmdDir, 'claude'), ''); // npm shell shim, not runnable on Windows
  fs.writeFileSync(path.join(cmdDir, 'claude.cmd'), '');
  const plain = { command: 'claude', argsPrefix: [], shell: false };
  if (process.platform !== 'win32') {
    assert.deepEqual(resolveClaudeCommand({ PATH: exeDir }), plain);
    return;
  }
  assert.deepEqual(resolveClaudeCommand({ PATH: [emptyDir, exeDir, cmdDir].join(';') }), {
    command: path.join(exeDir, 'claude.exe'),
    argsPrefix: [],
    shell: false,
  });
  assert.deepEqual(resolveClaudeCommand({ PATH: `"${cmdDir}";${exeDir}` }), {
    command: path.join(cmdDir, 'claude.cmd'),
    argsPrefix: [],
    shell: true,
  });
  assert.deepEqual(resolveClaudeCommand({ PATH: emptyDir }), plain);
  assert.deepEqual(resolveClaudeCommand({}), plain);
});

test('start runs the module command, send continues the conversation', T, async () => {
  const { lauf, events, waitFor } = makeLauf();
  lauf.start('stand');
  await waitFor('bereit');
  assert.deepEqual(arts(events), ['start', 'text', 'bereit']);
  assert.equal(events[0].modul, 'stand');
  assert.equal(events[1].text, 'Echo: /akquise:start');
  assert.equal(events[2].ok, true);
  assert.deepEqual(lauf.snapshot(), {
    aktiv: true,
    modul: 'stand',
    wartetAufNutzer: true,
    ereignisse: events,
    offeneFreigaben: [],
  });

  lauf.send('hallo');
  assert.equal(lauf.snapshot().wartetAufNutzer, false);
  assert.throws(() => lauf.send('noch was'), { message: 'nicht-bereit' });
  await waitFor('bereit', 3);
  assert.deepEqual(arts(events.slice(3)), ['nachricht', 'text', 'bereit']);
  assert.equal(events[3].text, 'hallo');
  assert.equal(events[4].text, 'Echo: hallo');
  const seqs = events.map((e) => e.seq);
  assert.deepEqual(seqs, [...seqs].sort((a, b) => a - b));
  assert.equal(new Set(seqs).size, seqs.length);

  lauf.abort();
  assert.equal(events.at(-1).art, 'ende');
  assert.equal(events.at(-1).grund, 'beendet'); // Claude waited for the user
  assert.equal(lauf.snapshot().aktiv, false);
  assert.equal(lauf.snapshot().modul, null);
  assert.deepEqual(lauf.snapshot().ereignisse, events);
});

test('abort: "beendet" while Claude waits, "abgebrochen" while it works, given grund stays (Task 10)', T, async () => {
  const { lauf, events, waitFor } = makeLauf();
  lauf.start('stand');
  lauf.abort(); // first turn still running
  assert.equal(events.at(-1).grund, 'abgebrochen');
  let n = events.length;
  lauf.start('stand');
  await waitFor('bereit', n);
  lauf.send('hallo'); // working again
  lauf.abort();
  assert.equal(events.at(-1).grund, 'abgebrochen');
  n = events.length;
  lauf.start('stand');
  await waitFor('bereit', n);
  lauf.abort();
  assert.equal(events.at(-1).grund, 'beendet');
  n = events.length;
  lauf.start('stand');
  await waitFor('bereit', n);
  lauf.abort('zeit');
  assert.equal(events.at(-1).grund, 'zeit');
});

test('what the tool needs anyway passes without a card, everything else still asks (O2)', T, async () => {
  const { lauf, events, waitFor } = makeLauf();
  lauf.start('stand');
  await waitFor('bereit');
  const own = { command: `bash "${path.join(PLUGIN_ROOT, 'skills', 'kunden-finden', 'handyansicht.sh')}" muster.example m` };
  const free = [
    ['Read', { file_path: 'akquise/profil.md' }],
    ['Grep', { pattern: 'x', path: 'akquise' }],
    ['WebSearch', { query: 'Malerbetrieb Oberhausen' }],
    ['WebFetch', { url: 'https://muster.example' }],
    ['Write', { file_path: path.join(PROJ, 'akquise', 'kontakte', 'a.json'), content: '{}' }],
    ['Edit', { file_path: 'akquise/anschreiben.md' }],
    ['Bash', own],
    ['mcp__claude_ai_Gmail__search_threads', { query: 'from:kunde@x.example' }],
    ['mcp__claude_ai_Microsoft_365__outlook_email_search', { query: 'Angebot' }],
  ];
  const n = events.length;
  for (const [tool_name, input] of free) {
    assert.deepEqual(
      await lauf.requestPermission({ tool_name, input, tool_use_id: tool_name }),
      { behavior: 'allow', updatedInput: input },
      tool_name
    );
  }
  assert.deepEqual(arts(events.slice(n)), []); // the tool_use line already showed it (R14)

  const asking = [
    ['Read', { file_path: path.join(TMP, 'fremd.txt') }, 'lesen'],
    ['Write', { file_path: path.join(PROJ, 'notiz.txt') }, 'datei-aussen'],
    ['Bash', { command: `bash "${path.join(PROJ, 'akquise', 'handyansicht.sh')}" muster.example m` }, 'befehl'],
    ['mcp__claude_ai_Gmail__create_draft', { to: 'kunde@x.example', subject: 'Hallo' }, 'entwurf'],
    ['mcp__claude_ai_Gmail__send_message', { to: 'kunde@x.example' }, 'unbekannt'],
    ['AskUserQuestion', { questions: [] }, 'frage'],
  ];
  for (const [tool_name, input, art] of asking) {
    const m = events.length;
    const p = lauf.requestPermission({ tool_name, input, tool_use_id: tool_name });
    const f = await waitFor('freigabe', m);
    assert.deepEqual([f.freigabeArt, f.immerAnbieten], [art, false], tool_name);
    lauf.decide(f.id, { entscheidung: 'ablehnen' });
    assert.equal((await p).behavior, 'deny');
  }
  lauf.abort();
});

test('a declined card is a neutral "abgelehnt" event, other tool errors stay errors (Task 11 M-6)', T, async () => {
  let lauf;
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', async () => {
      const answer = await lauf.requestPermission(JSON.parse(body));
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(answer));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const mcpConfig = path.join(TMP, 'mcp ablehnen.json');
  fs.writeFileSync(mcpConfig, JSON.stringify({
    mcpServers: { akquise_ui: { command: 'x', args: [], env: {
      AKQUISE_UI_URL: `http://127.0.0.1:${server.address().port}`,
      AKQUISE_UI_INTERN: 'intern',
    } } },
  }));
  try {
    const made = makeLauf({ mcpConfigPath: mcpConfig });
    lauf = made.lauf;
    const { events, waitFor } = made;
    lauf.start('stand');
    await waitFor('bereit');
    const n = events.length;
    lauf.send('FREIGABE');
    const f = await waitFor('freigabe', n);
    lauf.decide(f.id, { entscheidung: 'ablehnen' });
    await waitFor('bereit', n);
    assert.deepEqual(arts(events.slice(n)), ['nachricht', 'taetigkeit', 'freigabe', 'freigabe-erledigt', 'abgelehnt', 'text', 'bereit']);
    assert.ok(!events.some((e) => e.art === 'werkzeug-fehler'));
    lauf.abort();
  } finally {
    server.close();
  }
});

test('start checks: lauf-aktiv first, then modul and kontaktId', T, async () => {
  const { lauf, events, waitFor } = makeLauf();
  assert.throws(() => lauf.send('x'), { message: 'nicht-bereit' });
  assert.throws(() => lauf.start('gibt-es-nicht'), { message: 'modul-unbekannt' });
  assert.throws(() => lauf.start('toString'), { message: 'modul-unbekannt' });
  assert.throws(() => lauf.start('kundenprofil', '../x'), { message: 'kontakt-ungueltig' });
  assert.throws(() => lauf.start('kundenprofil'), { message: 'kontakt-ungueltig' });
  assert.throws(() => lauf.start('kundenprofil', 'gibt-es-nicht'), { message: 'kontakt-ungueltig' });
  assert.equal(events.length, 0);

  lauf.start('kundenprofil', 'malerei-farbenfroh');
  assert.throws(() => lauf.start('stand'), { message: 'lauf-aktiv' });
  assert.throws(() => lauf.start('gibt-es-nicht'), { message: 'lauf-aktiv' });
  const text = await waitFor('text');
  assert.equal(text.text, 'Echo: /akquise:kundenprofil malerei-farbenfroh');
  await waitFor('bereit');
  lauf.abort();
});

test('missing plugin: silent restart with --plugin-dir, remembered for later runs', T, async () => {
  const argsLog = path.join(TMP, 'args restart.log');
  await withEnv({ FAKE_NO_PLUGIN: '1', FAKE_ARGS_LOG: argsLog }, async () => {
    const { lauf, events, waitFor } = makeLauf();
    lauf.start('stand');
    await waitFor('bereit');
    assert.deepEqual(arts(events), ['start', 'text', 'bereit']);
    assert.equal(events[1].text, 'Echo: /akquise:start');
    const runs = fs.readFileSync(argsLog, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(runs.length, 2);
    assert.ok(!runs[0].includes('--plugin-dir'));
    assert.deepEqual(runs[1].slice(-2), ['--plugin-dir', PLUGIN_ROOT]);

    lauf.abort();
    const n = events.length;
    lauf.start('stand');
    await waitFor('bereit', n);
    const runs2 = fs.readFileSync(argsLog, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(runs2.length, 3);
    assert.deepEqual(runs2[2].slice(-2), ['--plugin-dir', PLUGIN_ROOT]);
    lauf.abort();
  });
});

test('plugin still missing after restart: plain error and end', T, async () => {
  await withEnv({ FAKE_NO_PLUGIN: 'always' }, async () => {
    const { lauf, events, waitFor } = makeLauf();
    lauf.start('stand');
    await waitFor('ende');
    await delay(300); // the killed process must not add anything
    assert.deepEqual(arts(events), ['start', 'fehler', 'ende']);
    assert.equal(events[1].text, 'Das Akquise-Plugin ist nicht geladen. Ist es installiert?');
    assert.equal(events[2].grund, 'fehler');
    assert.equal(lauf.snapshot().aktiv, false);
  });
});

test('Freigabe flow: a card for what the tool does not need, decided once', T, async () => {
  const { lauf, events, waitFor } = makeLauf();
  assert.deepEqual(
    await lauf.requestPermission({ tool_name: 'Write', input: { file_path: 'x' }, tool_use_id: 't0' }),
    { behavior: 'deny', message: 'Kein Lauf aktiv.' }
  );
  lauf.start('stand');
  await waitFor('bereit');

  const outside = { file_path: path.join(PROJ, 'notiz.txt'), content: 'x' };
  const p1 = lauf.requestPermission({ tool_name: 'Write', input: outside, tool_use_id: 't1' });
  const f1 = await waitFor('freigabe');
  assert.equal(f1.art, 'freigabe');
  assert.equal(f1.freigabeArt, 'datei-aussen');
  assert.equal(typeof f1.id, 'string');
  assert.notEqual(f1.id, 't1');
  assert.equal(f1.titel, 'Datei außerhalb von akquise/ schreiben');
  assert.deepEqual(f1.zeilen, ['notiz.txt']);
  assert.equal(f1.immerAnbieten, false);
  assert.equal('fragen' in f1, false);
  assert.deepEqual(lauf.snapshot().offeneFreigaben, [f1.id]);

  lauf.decide(f1.id, { entscheidung: 'immer' }); // not offered (old page): allowed once, not remembered
  assert.deepEqual(await p1, { behavior: 'allow', updatedInput: outside });
  assert.deepEqual(lauf.snapshot().offeneFreigaben, []);
  const done1 = await waitFor('freigabe-erledigt');
  assert.deepEqual({ id: done1.id, entscheidung: done1.entscheidung }, { id: f1.id, entscheidung: 'immer' });
  assert.throws(() => lauf.decide(f1.id, { entscheidung: 'erlauben' }), { message: 'freigabe-unbekannt' });
  assert.throws(() => lauf.decide('gibt-es-nicht', { entscheidung: 'erlauben' }), { message: 'freigabe-unbekannt' });

  const n = events.length;
  const p2 = lauf.requestPermission({ tool_name: 'Write', input: outside, tool_use_id: 't2' });
  const f2 = await waitFor('freigabe', n);
  assert.notEqual(f2.id, f1.id);
  assert.throws(() => lauf.decide(f2.id, { entscheidung: 'vielleicht' }), { message: 'entscheidung-unbekannt' });
  lauf.decide(f2.id, { entscheidung: 'ablehnen' });
  assert.deepEqual(await p2, { behavior: 'deny', message: 'Der Nutzer hat abgelehnt.' });
  lauf.abort();
});

test('a card for a tool that may send carries the warning and never "immer" (Task 11 I-1)', T, async () => {
  const { lauf, events, waitFor } = makeLauf();
  lauf.start('stand');
  await waitFor('bereit');
  const tool = 'mcp__claude_ai_Composio__COMPOSIO_MULTI_EXECUTE_TOOL';
  const input = { tools: [{ tool_slug: 'GMAIL_SEND_EMAIL', arguments: { recipient_email: 'kunde@x.example' } }] };
  const p1 = lauf.requestPermission({ tool_name: tool, input, tool_use_id: 'c1' });
  const f1 = await waitFor('freigabe');
  assert.equal(f1.freigabeArt, 'unbekannt');
  assert.equal(f1.warnung, 'Achtung: Dieses Werkzeug kann etwas verschicken oder veröffentlichen. Im Zweifel ablehnen.');
  assert.equal(f1.immerAnbieten, false);
  assert.deepEqual(f1.zeilen, [`Werkzeug: ${tool}`, 'tool_slug: GMAIL_SEND_EMAIL', 'recipient_email: kunde@x.example']);
  lauf.decide(f1.id, { entscheidung: 'immer' }); // sent anyway (old page): allowed once only
  assert.equal((await p1).behavior, 'allow');
  const n = events.length;
  const p2 = lauf.requestPermission({ tool_name: tool, input, tool_use_id: 'c2' });
  const f2 = await waitFor('freigabe', n);
  assert.equal(f2.warnung, f1.warnung);
  lauf.decide(f2.id, { entscheidung: 'ablehnen' });
  assert.equal((await p2).behavior, 'deny');
  // Cards without the warning have no such field.
  const p3 = lauf.requestPermission({ tool_name: 'Write', input: { file_path: path.join(PROJ, 'notiz.txt') }, tool_use_id: 'w1' });
  const f3 = await waitFor((e) => e.art === 'freigabe' && e.id !== f2.id, n);
  assert.equal('warnung' in f3, false);
  lauf.decide(f3.id, { entscheidung: 'erlauben' });
  await p3;
  lauf.abort();
});

test('AskUserQuestion: freigabe carries the questions, answers go into updatedInput', T, async () => {
  const { lauf, waitFor } = makeLauf();
  lauf.start('stand');
  await waitFor('bereit');
  const questions = [{ question: 'Kaffee oder Tee?', header: 'Getränk', multiSelect: false, options: [{ label: 'Kaffee' }, { label: 'Tee' }] }];
  const p = lauf.requestPermission({ tool_name: 'AskUserQuestion', input: { questions }, tool_use_id: 'q1' });
  const f = await waitFor('freigabe');
  assert.equal(f.freigabeArt, 'frage');
  assert.deepEqual(f.fragen, questions);
  lauf.decide(f.id, { entscheidung: 'erlauben', antworten: { 'Kaffee oder Tee?': 'Tee' } });
  assert.deepEqual(await p, {
    behavior: 'allow',
    updatedInput: { questions, answers: { 'Kaffee oder Tee?': 'Tee' } },
  });
  // The answer travels with "freigabe-erledigt", so a reload can show it again (Task 11 M-4).
  const done = await waitFor('freigabe-erledigt');
  assert.deepEqual(done.antworten, { 'Kaffee oder Tee?': 'Tee' });
  assert.ok(lauf.snapshot().ereignisse.includes(done));
  lauf.abort();
});

test('abort with an open Freigabe denies it and ends the run once', T, async () => {
  const { lauf, events, waitFor } = makeLauf();
  lauf.abort(); // nothing active: no-op
  assert.equal(events.length, 0);
  lauf.start('stand');
  await waitFor('bereit');
  const p = lauf.requestPermission({ tool_name: 'Write', input: { file_path: 'notiz.txt' }, tool_use_id: 'r1' });
  const f = await waitFor('freigabe');
  lauf.abort();
  lauf.abort();
  assert.deepEqual(await p, { behavior: 'deny', message: 'Der Lauf wurde abgebrochen.' });
  await delay(300); // the killed process must not add an error
  const tail = events.slice(events.indexOf(f) + 1);
  assert.deepEqual(arts(tail), ['freigabe-erledigt', 'ende']);
  assert.equal(tail[0].id, f.id);
  assert.equal(tail[0].entscheidung, 'abgebrochen');
  assert.equal(tail[1].grund, 'abgebrochen');
  assert.deepEqual(lauf.snapshot().offeneFreigaben, []);
  assert.throws(() => lauf.decide(f.id, { entscheidung: 'erlauben' }), { message: 'freigabe-unbekannt' });
});

test('abort() returns a promise: at once without a run, else once the process is gone', T, async () => {
  const pidLog = path.join(TMP, 'pids warten.log');
  await withEnv({ FAKE_PID_LOG: pidLog }, async () => {
    const { lauf, waitFor } = makeLauf();
    const idle = lauf.abort();
    assert.ok(idle instanceof Promise);
    await idle;
    lauf.start('stand');
    await waitFor('bereit');
    const [pid] = readPids(pidLog);
    const stopping = lauf.abort();
    assert.ok(stopping instanceof Promise);
    assert.equal(lauf.snapshot().aktiv, false); // the synchronous effects stay as they were
    await stopping;
    assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
    await lauf.abort(); // nothing left to wait for
  });
});

test('a throwing listener cannot leave a Freigabe open or the process running', T, async () => {
  const pidLog = path.join(TMP, 'pids werfen.log');
  await withEnv({ FAKE_PID_LOG: pidLog }, async () => {
    const { lauf, events, waitFor } = makeLauf();
    lauf.start('stand');
    await waitFor('bereit');
    const [pid] = readPids(pidLog);
    const p = lauf.requestPermission({ tool_name: 'Write', input: { file_path: 'notiz.txt' }, tool_use_id: 'r1' });
    await waitFor('freigabe');
    let thrown = 0;
    lauf.on('ereignis', () => {
      thrown++;
      throw new Error('listener kaputt');
    });
    assert.throws(() => lauf.abort(), { message: 'listener kaputt' });
    assert.equal(thrown, 1);
    assert.deepEqual(await p, { behavior: 'deny', message: 'Der Lauf wurde abgebrochen.' });
    assert.equal(lauf.snapshot().aktiv, false);
    assert.deepEqual(lauf.snapshot().offeneFreigaben, []);
    assert.equal(await gone(pid), true);
    assert.equal(events.at(-1).art, 'freigabe-erledigt'); // recorded before the listener threw
  });
});

test('start from a listener while the run is ending is refused until "ende"', T, async () => {
  const { lauf, events, waitFor } = makeLauf();
  lauf.start('stand');
  await waitFor('bereit');
  lauf.requestPermission({ tool_name: 'Write', input: { file_path: 'notiz.txt' }, tool_use_id: 'r1' });
  await waitFor('freigabe');
  const fromListener = [];
  lauf.on('ereignis', (e) => {
    if (e.art !== 'freigabe-erledigt') return;
    try {
      lauf.start('stand');
      fromListener.push('gestartet');
    } catch (err) {
      fromListener.push(err.message);
    }
  });
  lauf.abort();
  assert.deepEqual(fromListener, ['lauf-aktiv']);
  assert.equal(events.at(-1).art, 'ende');
  assert.deepEqual(arts(lauf.snapshot().ereignisse).slice(0, 1), ['start']);
  assert.equal(lauf.snapshot().aktiv, false);
  const n = events.length;
  lauf.start('stand');
  await waitFor('bereit', n);
  lauf.abort();
});

test('only the plugin\'s own Handyansicht script passes without a card (R15, O2)', T, async () => {
  const { lauf, events, waitFor } = makeLauf();
  lauf.start('stand');
  await waitFor('bereit');
  const n = events.length;
  const own = { command: `bash "${path.join(PLUGIN_ROOT, 'skills', 'kunden-finden', 'handyansicht.sh')}" muster.example m` };
  assert.equal((await lauf.requestPermission({ tool_name: 'Bash', input: own, tool_use_id: 'b1' })).behavior, 'allow');
  assert.deepEqual(arts(events.slice(n)), []);

  const planted = { command: `bash "${path.join(PROJ, 'akquise', 'handyansicht.sh')}" muster.example m` };
  const p2 = lauf.requestPermission({ tool_name: 'Bash', input: planted, tool_use_id: 'b2' });
  const f2 = await waitFor('freigabe', n);
  assert.deepEqual([f2.freigabeArt, f2.immerAnbieten], ['befehl', false]);
  lauf.decide(f2.id, { entscheidung: 'ablehnen' });
  assert.equal((await p2).behavior, 'deny');
  lauf.abort();
});

test('failed first turn (not logged in): plain error, run ends, process gone (R16)', T, async () => {
  const pidLog = path.join(TMP, 'pids auth.log');
  await withEnv({ FAKE_AUTHFEHLER: '1', FAKE_PID_LOG: pidLog }, async () => {
    const { lauf, events, waitFor } = makeLauf();
    lauf.start('stand');
    const p = lauf.requestPermission({ tool_name: 'Write', input: { file_path: 'notiz.txt' }, tool_use_id: 'r1' });
    await waitFor('ende');
    assert.deepEqual(arts(events), ['start', 'freigabe', 'fehler', 'freigabe-erledigt', 'ende']);
    assert.equal(
      events[2].text,
      'Claude konnte nicht arbeiten. Ist Claude Code angemeldet? Starte claude im Terminal und prüfe es mit /login.\nInvalid API key · Please run /login'
    );
    assert.equal(events[4].grund, 'fehler');
    assert.deepEqual(await p, { behavior: 'deny', message: 'Der Lauf wurde abgebrochen.' });
    assert.equal(lauf.snapshot().aktiv, false);
    assert.equal(await gone(readPids(pidLog)[0]), true);
  });
});

test('failed later turn: error shown, run stays and waits for the user (R16)', T, async () => {
  const { lauf, events, waitFor } = makeLauf();
  lauf.start('stand');
  await waitFor('bereit');
  const n = events.length;
  lauf.send('AUTHFEHLER');
  await waitFor('bereit', n);
  assert.deepEqual(arts(events.slice(n)), ['nachricht', 'fehler', 'bereit']);
  assert.equal(events[n + 1].text, 'Invalid API key · Please run /login');
  assert.equal(events[n + 2].ok, false);
  assert.equal(lauf.snapshot().aktiv, true);
  assert.equal(lauf.snapshot().wartetAufNutzer, true);
  lauf.send('hallo');
  const t = await waitFor('text', n);
  assert.equal(t.text, 'Echo: hallo');
  lauf.abort();
});

test('Claude crashing: plain error with stderr, run ends, start works again', T, async () => {
  const { lauf, events, waitFor } = makeLauf();
  lauf.start('stand');
  await waitFor('bereit');
  const p = lauf.requestPermission({ tool_name: 'Write', input: { file_path: 'notiz.txt' }, tool_use_id: 'r1' });
  await waitFor('freigabe');
  lauf.send('CRASH');
  const fehler = await waitFor('fehler');
  assert.match(fehler.text, /^Claude wurde unerwartet beendet\.\n/);
  assert.match(fehler.text, /boom/);
  await waitFor('ende');
  assert.deepEqual(await p, { behavior: 'deny', message: 'Der Lauf wurde abgebrochen.' });
  assert.deepEqual(arts(events.slice(events.indexOf(fehler))), ['fehler', 'freigabe-erledigt', 'ende']);
  assert.equal(events.at(-1).grund, 'fehler');
  assert.equal(events.filter((e) => e.art === 'ende').length, 1);
  assert.equal(lauf.snapshot().aktiv, false);

  const n = events.length;
  lauf.start('stand');
  await waitFor('bereit', n);
  assert.deepEqual(lauf.snapshot().ereignisse.map((e) => e.art), ['start', 'text', 'bereit']);
  assert.ok(lauf.snapshot().ereignisse[0].seq > events[n - 1].seq);
  lauf.abort();
});

test('Claude not installed: plain error once, start works again', T, async () => {
  const { lauf, events, waitFor } = makeLauf({ claude: resolveClaudeCommand({ AKQUISE_CLAUDE_CMD: '["gibt-es-nicht-123"]' }) });
  lauf.start('stand');
  await waitFor('ende');
  await delay(300);
  assert.deepEqual(arts(events), ['start', 'fehler', 'ende']);
  assert.equal(events[1].text, 'Claude Code wurde nicht gefunden. Lässt es sich im Terminal mit claude starten?');
  assert.equal(events[2].grund, 'fehler');
  lauf.start('stand');
  await waitFor((e) => e.art === 'ende', 3);
  assert.equal(events.filter((e) => e.art === 'ende').length, 2);
});

test('idle run ends with grund "zeit", activity keeps it alive', T, async () => {
  const { lauf, events, waitFor } = makeLauf({ idleMs: 1000 });
  lauf.start('stand');
  await waitFor('bereit');
  await delay(600);
  lauf.send('hallo'); // restarts the timer, so does Claude's answer
  await waitFor('bereit', 3);
  await delay(700); // more than idleMs since start, less since the last event
  assert.equal(lauf.snapshot().aktiv, true);
  const ende = await waitFor('ende');
  assert.equal(ende.grund, 'zeit');
  assert.equal(events.filter((e) => e.art === 'ende').length, 1);
});

test('FREIGABE and FRAGE through the permission HTTP call reach the run', T, async () => {
  let lauf;
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', async () => {
      const answer = await lauf.requestPermission(JSON.parse(body));
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(answer));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const mcpConfig = path.join(TMP, 'mcp konfig ö.json');
  fs.writeFileSync(mcpConfig, JSON.stringify({
    mcpServers: { akquise_ui: { command: 'x', args: [], env: {
      AKQUISE_UI_URL: `http://127.0.0.1:${server.address().port}`,
      AKQUISE_UI_INTERN: 'intern',
    } } },
  }));
  try {
    const made = makeLauf({ mcpConfigPath: mcpConfig });
    lauf = made.lauf;
    const { events, waitFor } = made;
    lauf.start('stand');
    await waitFor('bereit');
    let n = events.length;
    lauf.send('FREIGABE');
    const f = await waitFor('freigabe');
    assert.deepEqual(f.zeilen, ['notiz.txt']);
    lauf.decide(f.id, { entscheidung: 'erlauben' });
    await waitFor('bereit', n);
    assert.deepEqual(arts(events.slice(n)), ['nachricht', 'taetigkeit', 'freigabe', 'freigabe-erledigt', 'text', 'bereit']);
    assert.equal(events[n + 1].kurz, 'schreibt notiz.txt');
    assert.equal(events[n + 4].text, 'Freigabe: allow');

    // The tool's own file: allowed without a card, exactly one activity line (O2, R14).
    n = events.length;
    lauf.send('EIGENE');
    await waitFor('bereit', n);
    assert.deepEqual(arts(events.slice(n)), ['nachricht', 'taetigkeit', 'text', 'bereit']);
    assert.equal(events[n + 1].kurz, 'schreibt akquise/test.txt');
    assert.equal(events[n + 2].text, 'Freigabe: allow');

    // AskUserQuestion: the card only, no activity line for its tool_use (R14).
    n = events.length;
    lauf.send('FRAGE');
    const q = await waitFor('freigabe', n);
    assert.equal(q.fragen[0].question, 'Kaffee oder Tee?');
    lauf.decide(q.id, { entscheidung: 'erlauben', antworten: { 'Kaffee oder Tee?': 'Tee' } });
    await waitFor('bereit', n);
    assert.deepEqual(arts(events.slice(n)), ['nachricht', 'freigabe', 'freigabe-erledigt', 'text', 'bereit']);
    assert.equal(events[n + 3].text, 'Antwort: {"Kaffee oder Tee?":"Tee"}');
    lauf.abort();
  } finally {
    server.close();
  }
});

test('a .cmd wrapper gets every argument intact (Windows)', { ...T, skip: process.platform !== 'win32' }, async () => {
  const dir = path.join(TMP, 'cmd ordner ä');
  fs.mkdirSync(dir);
  const wrapper = path.join(dir, 'fake claude.cmd');
  fs.writeFileSync(wrapper, `@"${process.execPath}" "${FAKE}" %*\r\n`);
  const argsLog = path.join(TMP, 'args cmd.log');
  const mcp = path.join(TMP, 'mcp ä ö.json');
  await withEnv({ FAKE_ARGS_LOG: argsLog }, async () => {
    const { lauf, events, waitFor } = makeLauf({
      mcpConfigPath: mcp,
      claude: { command: wrapper, argsPrefix: [], shell: true },
    });
    lauf.start('stand');
    await waitFor('bereit');
    assert.equal(events[1].text, 'Echo: /akquise:start');
    const logged = JSON.parse(fs.readFileSync(argsLog, 'utf8').trim());
    assert.deepEqual(logged, buildClaudeArgs({ mcpConfigPath: mcp }));
    lauf.abort();
  });
});
