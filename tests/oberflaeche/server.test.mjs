import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveClaudeCommand } from '../../plugins/akquise/skills/oberflaeche/lib/lauf.mjs';
import {
  codeIdentity,
  isSameHelper,
  startServer,
  statePath,
} from '../../plugins/akquise/skills/oberflaeche/server.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FAKE = path.join(HERE, 'fake-claude.mjs');
const FAKE_TREE = path.join(HERE, 'fake-claude-tree.mjs');
const SERVER = path.resolve(HERE, '../../plugins/akquise/skills/oberflaeche/server.mjs');
const CLAUDE = resolveClaudeCommand({ AKQUISE_CLAUDE_CMD: JSON.stringify([process.execPath, FAKE]) });
const T = { timeout: 15000 };
const PAGE_CSP =
  "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const REAL_PAGE = path.resolve(HERE, '../../plugins/akquise/skills/oberflaeche/seite');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'akquise-server-'));
const PROJ = path.join(TMP, 'pröbe ordner');
fs.mkdirSync(path.join(PROJ, 'akquise', 'kontakte'), { recursive: true });
fs.mkdirSync(path.join(PROJ, 'akquise', 'profile'), { recursive: true });
fs.writeFileSync(path.join(PROJ, 'akquise', 'kontakte', 'malerei-farbenfroh.json'), '{}');
fs.writeFileSync(path.join(PROJ, 'akquise', 'profile', 'x.html'), '<!DOCTYPE html><p>Profil X</p>');
fs.writeFileSync(path.join(PROJ, 'akquise', 'profil.md'), '# Profil');
const PAGE = path.join(TMP, 'seite');
fs.mkdirSync(PAGE);
fs.writeFileSync(path.join(PAGE, 'index.html'), '<!DOCTYPE html><title>Akquise</title>');
fs.writeFileSync(path.join(PAGE, 'seite.css'), 'body { margin: 0; }');
fs.writeFileSync(path.join(PAGE, 'seite.js'), 'export const x = 1;');
fs.mkdirSync(path.join(PAGE, 'fonts'));
const FONT_BYTES = Buffer.from([0x77, 0x4f, 0x46, 0x32, 0x00, 0x01, 0x00, 0x00, 0xff, 0x0d, 0x0a, 0x1a]);
fs.writeFileSync(path.join(PAGE, 'fonts', 'geist-400.woff2'), FONT_BYTES);
fs.writeFileSync(path.join(PAGE, 'fonts', 'OFL.txt'), 'SIL Open Font License');
fs.writeFileSync(path.join(PAGE, 'geist-400.woff2'), FONT_BYTES);

const servers = [];
after(async () => {
  await Promise.all(servers.map((s) => s.close()));
  // Killed fake Claudes release the folder a moment later; one that survives keeps it
  // locked (Windows) and fails this hook.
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

async function makeServer(opts = {}) {
  const srv = await startServer({ projectDir: PROJ, port: 0, claude: CLAUDE, ...opts });
  servers.push(srv);
  return srv;
}

function delay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function request(srv, { method = 'GET', path: p = '/', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port: srv.port, method, path: p, headers, agent: false },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json;
          try {
            json = JSON.parse(text);
          } catch {
            json = undefined;
          }
          resolve({ status: res.statusCode, headers: res.headers, text, json });
        });
      }
    );
    req.on('error', reject);
    req.end(body);
  });
}

function withToken(srv, headers = {}) {
  return { 'x-akquise-token': srv.token, ...headers };
}

function get(srv, p, headers) {
  return request(srv, { path: p, headers: withToken(srv, headers) });
}

function post(srv, p, body = {}) {
  return request(srv, {
    method: 'POST',
    path: p,
    headers: withToken(srv, { 'content-type': 'application/json' }),
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

// Opens /api/ereignisse and collects the `data:` events.
function openEvents(srv) {
  return new Promise((resolve, reject) => {
    const events = [];
    const waiters = [];
    let raw = '';
    const req = http.get(
      { host: '127.0.0.1', port: srv.port, path: '/api/ereignisse', headers: withToken(srv), agent: false },
      (res) => {
        res.setEncoding('utf8');
        let buf = '';
        const ended = new Promise((r) => res.on('close', r));
        res.on('data', (chunk) => {
          raw += chunk;
          buf += chunk;
          let i;
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const block = buf.slice(0, i);
            buf = buf.slice(i + 2);
            for (const line of block.split('\n')) {
              if (!line.startsWith('data: ')) continue;
              const e = JSON.parse(line.slice(6));
              events.push(e);
              for (const w of [...waiters]) {
                if (w.pred(e)) {
                  waiters.splice(waiters.indexOf(w), 1);
                  w.resolve(e);
                }
              }
            }
          }
        });
        // First event (recorded from index `from` on, or future) matching `art`/pred.
        function waitFor(match, from = 0) {
          const pred = typeof match === 'function' ? match : (e) => e.art === match;
          const hit = events.slice(from).find(pred);
          if (hit) return Promise.resolve(hit);
          return new Promise((r) => waiters.push({ pred, resolve: r }));
        }
        resolve({
          status: res.statusCode,
          headers: res.headers,
          events,
          waitFor,
          raw: () => raw,
          ended,
          close: () => req.destroy(),
        });
      }
    );
    req.on('error', (err) => {
      if (err.code !== 'ECONNRESET') reject(err);
    });
  });
}

function mcpConfigPath(port) {
  return path.join(os.tmpdir(), `akquise-ui-mcp-${port}.json`);
}

function internToken(srv) {
  return JSON.parse(fs.readFileSync(mcpConfigPath(srv.port), 'utf8')).mcpServers.akquise_ui.env.AKQUISE_UI_INTERN;
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function assertSecurityHeaders(res) {
  assert.equal(res.headers['referrer-policy'], 'no-referrer');
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.equal(res.headers['cache-control'], 'no-store');
}

test('API needs the token (header or ?t=) and a Host of 127.0.0.1 or localhost', T, async () => {
  const srv = await makeServer();
  assert.equal(srv.url, `http://127.0.0.1:${srv.port}/?t=${srv.token}`);
  for (const p of ['/api/ping', '/api/lauf', '/api/stand', '/api/ereignisse', '/profile/x.html', '/gibts-nicht']) {
    const res = await request(srv, { path: p });
    assert.equal(res.status, 403, p);
    assert.equal(typeof res.json.fehler, 'string', p);
  }
  assert.deepEqual((await get(srv, '/api/ping')).json, { ok: true });
  assert.deepEqual((await request(srv, { path: `/api/ping?t=${srv.token}` })).json, { ok: true });
  assert.equal((await request(srv, { path: '/api/ping?t=falsch' })).status, 403);
  assert.equal((await get(srv, '/api/ping', { host: 'evil.example' })).status, 403);
  assert.equal((await get(srv, '/api/ping', { host: `evil.example:${srv.port}` })).status, 403);
  assert.equal((await get(srv, '/api/ping', { host: `127.0.0.1:${srv.port + 1}` })).status, 403);
  assert.equal((await get(srv, '/api/ping', { host: `localhost:${srv.port}` })).status, 200);
  assert.equal((await get(srv, '/gibts-nicht')).status, 404);
  await srv.close();
});

test('every answer carries the security headers; a foreign Origin is refused', T, async () => {
  const srv = await makeServer();
  assertSecurityHeaders(await get(srv, '/api/ping'));
  assertSecurityHeaders(await request(srv, { path: '/api/ping' }));
  for (const origin of ['http://evil.example', 'null', `http://127.0.0.1:${srv.port + 1}`, `https://127.0.0.1:${srv.port}`]) {
    const res = await get(srv, '/api/ping', { origin });
    assert.equal(res.status, 403, origin);
    assertSecurityHeaders(res);
  }
  assert.equal((await get(srv, '/api/ping', { origin: `http://127.0.0.1:${srv.port}` })).status, 200);
  assert.equal((await get(srv, '/api/ping', { origin: `http://localhost:${srv.port}` })).status, 200);
  const preflight = await request(srv, {
    method: 'OPTIONS',
    path: '/api/lauf/start',
    headers: { origin: 'http://evil.example', 'access-control-request-method': 'POST' },
  });
  assert.equal(preflight.status, 403);
  assert.equal(preflight.headers['access-control-allow-origin'], undefined);
  await srv.close();
});

test('page files need no token (R1), get the page CSP and the right content type', T, async () => {
  const srv = await makeServer({ pageDir: PAGE });
  const index = await request(srv, { path: '/' });
  assert.equal(index.status, 200);
  assert.equal(index.headers['content-type'], 'text/html; charset=utf-8');
  assert.equal(index.headers['content-security-policy'], PAGE_CSP);
  assertSecurityHeaders(index);
  const css = await request(srv, { path: '/seite/seite.css' });
  assert.equal(css.status, 200);
  assert.equal(css.headers['content-type'], 'text/css; charset=utf-8');
  assert.equal(css.headers['content-security-policy'], PAGE_CSP);
  const js = await request(srv, { path: '/seite/seite.js' });
  assert.equal(js.status, 200);
  assert.equal(js.headers['content-type'], 'text/javascript; charset=utf-8');
  assert.equal((await request(srv, { path: '/seite/index.html' })).status, 200);
  for (const p of ['/seite/fehlt.css', '/seite/Seite.css', '/seite/seite.txt', '/seite/..%2Fseite.css']) {
    assert.equal((await request(srv, { path: p })).status, 404, p);
  }
  // "/seite/../x" is normalized to "/x", which is not a page file and needs the token.
  assert.equal((await request(srv, { path: '/seite/../server.mjs' })).status, 403);
  assert.equal((await get(srv, '/seite/../server.mjs')).status, 404);
  assert.equal((await request(srv, { path: '/', headers: { host: 'evil.example' } })).status, 403);
  await srv.close();
});

test('fonts in seite/fonts are served as font/woff2 without a token, under a CSP with font-src self', T, async () => {
  assert.match(PAGE_CSP, /(^|; )font-src 'self'(;|$)/);
  const srv = await makeServer({ pageDir: PAGE });
  const font = await request(srv, { path: '/seite/fonts/geist-400.woff2' });
  assert.equal(font.status, 200);
  assert.equal(font.headers['content-type'], 'font/woff2');
  assert.equal(font.headers['content-security-policy'], PAGE_CSP);
  assert.equal(Number(font.headers['content-length']), FONT_BYTES.length);
  assertSecurityHeaders(font);
  assert.equal((await request(srv, { path: '/' })).headers['content-security-policy'], PAGE_CSP);
  // Only woff2 files with a plain lower-case name, only in fonts/ (no license text, no subfolders).
  for (const p of [
    '/seite/fonts/fehlt.woff2',
    '/seite/fonts/Geist-400.woff2',
    '/seite/fonts/geist-400.woff',
    '/seite/fonts/OFL.txt',
    '/seite/fonts/',
    '/seite/fonts/sub/geist-400.woff2',
    '/seite/fonts/..%2Fseite.css',
    '/seite/fonts%2Fgeist-400.woff2',
    '/seite/geist-400.woff2',
  ]) {
    assert.equal((await request(srv, { path: p })).status, 404, p);
  }
  await srv.close();
});

test('the real page: every font seite.css names is served, the license ships, no favicon request', T, async () => {
  const css = fs.readFileSync(path.join(REAL_PAGE, 'seite.css'), 'utf8');
  const urls = [...css.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]);
  assert.deepEqual(urls, ['fonts/geist-400.woff2', 'fonts/geist-600.woff2', 'fonts/geist-700.woff2']);
  assert.match(fs.readFileSync(path.join(REAL_PAGE, 'fonts', 'OFL.txt'), 'utf8'), /SIL Open Font License/);
  const srv = await makeServer();
  for (const u of urls) {
    const res = await request(srv, { path: `/seite/${u}` });
    assert.equal(res.status, 200, u);
    assert.equal(res.headers['content-type'], 'font/woff2', u);
    assert.equal(Number(res.headers['content-length']), fs.statSync(path.join(REAL_PAGE, u)).size, u);
  }
  // /favicon.ico needs the token (403 in the console): the page declares an empty icon.
  const index = await request(srv, { path: '/' });
  assert.match(index.text, /<link rel="icon" href="data:,">/);
  await srv.close();
});

test('without the seite folder (before Task 7) page files are 404, never 403', T, async () => {
  const srv = await makeServer({ pageDir: path.join(TMP, 'keine seite') });
  assert.equal((await request(srv, { path: '/' })).status, 404);
  assert.equal((await request(srv, { path: '/seite/seite.css' })).status, 404);
  await srv.close();
  const real = await makeServer();
  assert.notEqual((await request(real, { path: '/' })).status, 403);
  assert.notEqual((await request(real, { path: '/seite/seite.css' })).status, 403);
  await real.close();
});

test('POST needs the token in the header (not ?t=) and a JSON content type', T, async () => {
  const srv = await makeServer();
  const viaQuery = await request(srv, {
    method: 'POST',
    path: `/api/lauf/abbrechen?t=${srv.token}`,
    headers: { 'content-type': 'application/json' },
    body: '{}',
  });
  assert.equal(viaQuery.status, 403);
  for (const type of ['text/plain', 'application/x-www-form-urlencoded', undefined]) {
    const headers = withToken(srv, type ? { 'content-type': type } : {});
    const res = await request(srv, { method: 'POST', path: '/api/lauf/abbrechen', headers, body: '{}' });
    assert.ok([403, 415].includes(res.status), `${type}: ${res.status}`);
  }
  assert.deepEqual((await post(srv, '/api/lauf/abbrechen')).json, { ok: true });
  const charset = await request(srv, {
    method: 'POST',
    path: '/api/lauf/abbrechen',
    headers: withToken(srv, { 'content-type': 'application/json; charset=utf-8' }),
  });
  assert.deepEqual(charset.json, { ok: true });
  const big = await post(srv, '/api/lauf/nachricht', { text: 'x'.repeat(70 * 1024) });
  assert.equal(big.status, 413);
  assert.deepEqual(big.json, { fehler: 'Anfrage zu groß.' });
  // Without content-length (chunked) the limit applies while reading.
  const chunked = await new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port: srv.port,
        method: 'POST',
        path: '/api/lauf/nachricht',
        headers: withToken(srv, { 'content-type': 'application/json' }),
        agent: false,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode, json: JSON.parse(Buffer.concat(chunks)) }));
      }
    );
    req.on('error', reject);
    req.write('{"text":"');
    for (let i = 0; i < 9; i++) req.write('x'.repeat(8 * 1024));
    req.end('"}');
  });
  assert.equal(chunked.status, 413);
  assert.deepEqual(chunked.json, { fehler: 'Anfrage zu groß.' });
  const broken = await post(srv, '/api/lauf/start', '{"modul":');
  assert.equal(broken.status, 400);
  assert.equal(typeof broken.json.fehler, 'string');
  assert.equal((await post(srv, '/api/lauf/start', '["stand"]')).status, 400);
  assert.equal((await post(srv, '/api/gibts-nicht')).status, 404);
  await srv.close();
});

test('start streams start, text and bereit over SSE; a second start gets 409', T, async () => {
  const srv = await makeServer();
  const sse = await openEvents(srv);
  assert.equal(sse.status, 200);
  assert.equal(sse.headers['content-type'], 'text/event-stream; charset=utf-8');
  assert.equal(sse.headers['cache-control'], 'no-store');
  assert.deepEqual((await post(srv, '/api/lauf/start', { modul: 'stand' })).json, { ok: true });
  const start = await sse.waitFor('start');
  assert.equal(start.modul, 'stand');
  const text = await sse.waitFor('text');
  assert.equal(text.text, 'Echo: /akquise:start');
  assert.equal((await sse.waitFor('bereit')).ok, true);
  const again = await post(srv, '/api/lauf/start', { modul: 'profil' });
  assert.equal(again.status, 409);
  assert.deepEqual(again.json, { fehler: 'Es läuft schon ein Lauf.' });
  assert.ok(sse.raw().startsWith('retry: 2000\n\n'));
  const seqs = sse.events.map((e) => e.seq);
  assert.deepEqual(seqs, [...seqs].sort((a, b) => a - b));
  sse.close();
  await srv.close();
});

test('an open Freigabe survives a reload (GET /api/lauf) and is decided via the API', T, async () => {
  const srv = await makeServer();
  const sse = await openEvents(srv);
  await post(srv, '/api/lauf/start', { modul: 'stand' });
  await sse.waitFor('bereit');
  assert.deepEqual((await post(srv, '/api/lauf/nachricht', { text: 'FREIGABE' })).json, { ok: true });
  const freigabe = await sse.waitFor('freigabe');
  assert.equal(typeof freigabe.id, 'string');
  assert.equal(typeof freigabe.freigabeArt, 'string');
  assert.equal(typeof freigabe.titel, 'string');

  const stand = (await get(srv, '/api/lauf')).json;
  assert.equal(stand.aktiv, true);
  assert.deepEqual(stand.offeneFreigaben, [freigabe.id]);
  assert.ok(stand.ereignisse.some((e) => e.art === 'freigabe' && e.id === freigabe.id));

  const busy = await post(srv, '/api/lauf/nachricht', { text: 'noch was' });
  assert.equal(busy.status, 409);
  assert.deepEqual(busy.json, { fehler: 'Claude arbeitet noch. Warte, bis Claude fertig ist.' });
  assert.equal((await post(srv, `/api/freigabe/${freigabe.id}`, { entscheidung: 'vielleicht' })).status, 400);
  assert.equal((await post(srv, `/api/freigabe/${freigabe.id}`, {})).status, 400);
  assert.deepEqual((await get(srv, '/api/lauf')).json.offeneFreigaben, [freigabe.id]);

  const from = sse.events.length;
  assert.deepEqual((await post(srv, `/api/freigabe/${freigabe.id}`, { entscheidung: 'erlauben' })).json, { ok: true });
  await sse.waitFor((e) => e.art === 'text' && e.text === 'Freigabe: allow', from);
  const twice = await post(srv, `/api/freigabe/${freigabe.id}`, { entscheidung: 'erlauben' });
  assert.equal(twice.status, 404);
  assert.deepEqual(twice.json, { fehler: 'Diese Freigabe ist nicht mehr offen.' });
  sse.close();
  await srv.close();
});

test('question answers must be strings and reach Claude', T, async () => {
  const srv = await makeServer();
  const sse = await openEvents(srv);
  await post(srv, '/api/lauf/start', { modul: 'stand' });
  await sse.waitFor('bereit');
  await post(srv, '/api/lauf/nachricht', { text: 'FRAGE' });
  const frage = await sse.waitFor('freigabe');
  assert.equal(frage.freigabeArt, 'frage');
  assert.ok(Array.isArray(frage.fragen));
  for (const antworten of [{ 'Kaffee oder Tee?': 1 }, ['Tee'], 'Tee', null]) {
    const res = await post(srv, `/api/freigabe/${frage.id}`, { entscheidung: 'erlauben', antworten });
    assert.equal(res.status, 400, JSON.stringify(antworten));
  }
  const ok = await post(srv, `/api/freigabe/${frage.id}`, {
    entscheidung: 'erlauben',
    antworten: { 'Kaffee oder Tee?': 'Tee' },
  });
  assert.deepEqual(ok.json, { ok: true });
  await sse.waitFor((e) => e.art === 'text' && e.text === 'Antwort: {"Kaffee oder Tee?":"Tee"}');
  sse.close();
  await srv.close();
});

test('/intern/freigabe takes only the internal token; MCP config points back to the server', T, async () => {
  const srv = await makeServer();
  const file = mcpConfigPath(srv.port);
  const config = JSON.parse(fs.readFileSync(file, 'utf8'));
  const entry = config.mcpServers.akquise_ui;
  assert.equal(entry.command, process.execPath);
  assert.equal(entry.args.length, 1);
  assert.ok(path.isAbsolute(entry.args[0]));
  assert.equal(path.basename(entry.args[0]), 'freigabe-mcp.mjs');
  assert.ok(fs.existsSync(entry.args[0]));
  assert.equal(entry.env.AKQUISE_UI_URL, `http://127.0.0.1:${srv.port}`);
  const intern = entry.env.AKQUISE_UI_INTERN;
  assert.equal(typeof intern, 'string');
  assert.notEqual(intern, srv.token);

  const body = JSON.stringify({ tool_name: 'Write', input: { file_path: 'x', content: 'y' }, tool_use_id: 't1' });
  const json = { 'content-type': 'application/json' };
  const wrong = await request(srv, {
    method: 'POST', path: '/intern/freigabe', headers: { ...json, 'x-akquise-intern': 'falsch' }, body,
  });
  assert.equal(wrong.status, 403);
  const pageToken = await request(srv, { method: 'POST', path: '/intern/freigabe', headers: withToken(srv, json), body });
  assert.equal(pageToken.status, 403);
  const tokenAsIntern = await request(srv, {
    method: 'POST', path: '/intern/freigabe', headers: { ...json, 'x-akquise-intern': srv.token }, body,
  });
  assert.equal(tokenAsIntern.status, 403);
  const idle = await request(srv, {
    method: 'POST', path: '/intern/freigabe', headers: { ...json, 'x-akquise-intern': intern }, body,
  });
  assert.equal(idle.status, 200);
  assert.deepEqual(idle.json, { behavior: 'deny', message: 'Kein Lauf aktiv.' });
  await srv.close();
  assert.equal(fs.existsSync(file), false);
});

test('profiles come only from akquise/profile, sandboxed and with the token', T, async () => {
  const srv = await makeServer();
  assert.equal((await request(srv, { path: '/profile/x.html' })).status, 403);
  const ok = await get(srv, '/profile/x.html');
  assert.equal(ok.status, 200);
  assert.equal(ok.text, '<!DOCTYPE html><p>Profil X</p>');
  assert.equal(ok.headers['content-type'], 'text/html; charset=utf-8');
  assert.equal(ok.headers['content-security-policy'], 'sandbox');
  assertSecurityHeaders(ok);
  assert.equal((await request(srv, { path: `/profile/x.html?t=${srv.token}` })).status, 200);
  for (const p of ['/profile/../profil.md', '/profile/..%2Fprofil.md', '/profile/fehlt.html', '/profile/']) {
    assert.equal((await get(srv, p)).status, 404, p);
  }
  await srv.close();
});

test('abbrechen ends the run with "ende"; a new start works afterwards', T, async () => {
  const srv = await makeServer();
  const sse = await openEvents(srv);
  await post(srv, '/api/lauf/start', { modul: 'stand' });
  await sse.waitFor('bereit');
  assert.deepEqual((await post(srv, '/api/lauf/abbrechen')).json, { ok: true });
  // Claude waited: the server says "beendet", so a reload or a second tab shows "Lauf beendet."
  assert.equal((await sse.waitFor('ende')).grund, 'beendet');
  assert.equal((await get(srv, '/api/lauf')).json.ereignisse.at(-1).grund, 'beendet');
  assert.equal((await get(srv, '/api/lauf')).json.aktiv, false);
  const from = sse.events.length;
  assert.deepEqual((await post(srv, '/api/lauf/start', { modul: 'nachfassen' })).json, { ok: true });
  assert.equal((await sse.waitFor('start', from)).modul, 'nachfassen');
  await sse.waitFor('bereit', from);
  sse.close();
  await srv.close();
});

test('invalid requests get a plain-language error', T, async () => {
  const srv = await makeServer();
  const unbekannt = await post(srv, '/api/lauf/start', { modul: 'gibts-nicht' });
  assert.equal(unbekannt.status, 400);
  assert.deepEqual(unbekannt.json, { fehler: 'Unbekanntes Modul.' });
  assert.equal((await post(srv, '/api/lauf/start', { modul: 5 })).status, 400);
  assert.equal((await post(srv, '/api/lauf/start', {})).status, 400);
  const kontakt = await post(srv, '/api/lauf/start', { modul: 'kundenprofil', kontaktId: 'unbekannt' });
  assert.equal(kontakt.status, 400);
  assert.deepEqual(kontakt.json, { fehler: 'Diesen Kontakt gibt es nicht.' });
  assert.equal((await post(srv, '/api/lauf/start', { modul: 'kundenprofil', kontaktId: 7 })).status, 400);
  const keinLauf = await post(srv, '/api/lauf/nachricht', { text: 'hallo' });
  assert.equal(keinLauf.status, 409);
  assert.deepEqual(keinLauf.json, { fehler: 'Kein Lauf aktiv.' });
  for (const text of ['', '   ', 5, undefined, 'x'.repeat(20001)]) {
    const res = await post(srv, '/api/lauf/nachricht', { text });
    assert.equal(res.status, 400, String(text).slice(0, 10));
    assert.equal(typeof res.json.fehler, 'string');
  }
  const fremd = await post(srv, '/api/freigabe/gibts-nicht', { entscheidung: 'erlauben' });
  assert.equal(fremd.status, 404);
  assert.deepEqual(fremd.json, { fehler: 'Diese Freigabe ist nicht mehr offen.' });
  // The fixture contact is "{}" (no id, no firma): it shows up as fehler, not as a crash.
  const stand = (await get(srv, '/api/stand')).json;
  assert.equal(stand.vorhanden, true);
  assert.deepEqual(stand.kontakte, []);
  assert.deepEqual(stand.fehler, ['malerei-farbenfroh.json']);
  const lauf = (await get(srv, '/api/lauf')).json;
  assert.equal(lauf.aktiv, false);
  assert.deepEqual(lauf.offeneFreigaben, []);
  await srv.close();
});

test('GET /api/stand returns the sample data overview (3 contacts) and needs the token', T, async () => {
  const sample = path.join(HERE, '..', '..', 'plugins', 'akquise', 'beispieldaten', 'akquise');
  const dir = path.join(TMP, 'beispiel ä');
  fs.cpSync(sample, path.join(dir, 'akquise'), { recursive: true });
  const srv = await makeServer({ projectDir: dir });
  assert.equal((await request(srv, { path: '/api/stand' })).status, 403);
  const res = await get(srv, '/api/stand');
  assert.equal(res.status, 200);
  assert.equal(res.headers['content-type'], 'application/json; charset=utf-8');
  assert.equal(res.headers['cache-control'], 'no-store');
  const stand = res.json;
  assert.equal(stand.vorhanden, true);
  assert.equal(stand.profil.name, 'Mia Beispiel');
  assert.equal(stand.googlePruefen, false);
  assert.deepEqual(stand.fehler, []);
  assert.equal(stand.kontakte.length, 3);
  assert.deepEqual(stand.kontakte.map((k) => k.id), ['elektro-muster-gmbh', 'haustechnik-beispiel', 'malerei-farbenfroh']);
  assert.equal(stand.kontakte[2].kundenprofil, 'malerei-farbenfroh.html');
  assert.ok(!res.text.includes('Max Muster') && !res.text.includes('@'), 'no personal data');
  // The linked profile is served under /profile/<name>.
  assert.equal((await get(srv, `/profile/${stand.kontakte[2].kundenprofil}`)).status, 200);
  // Without akquise/ the page gets the empty state.
  const leer = path.join(TMP, 'ohne akquise ö');
  fs.mkdirSync(leer);
  const srvLeer = await makeServer({ projectDir: leer });
  assert.deepEqual((await get(srvLeer, '/api/stand')).json, { vorhanden: false });
  await srv.close();
  await srvLeer.close();
});

test('kundenprofil with a known contact starts', T, async () => {
  const srv = await makeServer();
  const sse = await openEvents(srv);
  const res = await post(srv, '/api/lauf/start', { modul: 'kundenprofil', kontaktId: 'malerei-farbenfroh' });
  assert.deepEqual(res.json, { ok: true });
  assert.equal((await sse.waitFor('text')).text, 'Echo: /akquise:kundenprofil malerei-farbenfroh');
  sse.close();
  await srv.close();
});

test('a new event stream first replays the events of the current run', T, async () => {
  const srv = await makeServer();
  const first = await openEvents(srv);
  await post(srv, '/api/lauf/start', { modul: 'stand' });
  await first.waitFor('bereit');
  first.close();
  const second = await openEvents(srv);
  await second.waitFor('bereit');
  assert.deepEqual(
    second.events.map((e) => e.art),
    first.events.map((e) => e.art)
  );
  second.close();
  await srv.close();
});

test('close() ends open event streams, aborts the run and is idempotent', T, async () => {
  const srv = await makeServer();
  const sse = await openEvents(srv);
  await post(srv, '/api/lauf/start', { modul: 'stand' });
  await sse.waitFor('bereit');
  await Promise.all([srv.close(), srv.close()]);
  await sse.ended;
  assert.ok(sse.events.some((e) => e.art === 'ende'));
  await assert.rejects(get(srv, '/api/ping'), { code: 'ECONNREFUSED' });
});

test('/api/beenden answers, then closes the server and calls onShutdown', T, async () => {
  let shutdown;
  const called = new Promise((r) => (shutdown = r));
  const srv = await makeServer({ onShutdown: shutdown });
  const file = mcpConfigPath(srv.port);
  assert.ok(fs.existsSync(file));
  assert.deepEqual((await post(srv, '/api/beenden')).json, { ok: true });
  await called;
  await assert.rejects(get(srv, '/api/ping'), { code: 'ECONNREFUSED' });
  assert.equal(fs.existsSync(file), false);
});

function occupy(port) {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.once('error', () => resolve(null));
    s.listen(port, '127.0.0.1', () => resolve(s));
  });
}

test('a busy port moves on to the next one, up to 4537', T, async (t) => {
  let blocker = null;
  let port;
  for (port = 4517; port <= 4536 && !blocker; port++) blocker = await occupy(port);
  if (!blocker) return t.skip('no free port in 4517-4536');
  port--;
  try {
    const srv = await makeServer({ port });
    assert.ok(srv.port > port && srv.port <= 4537, String(srv.port));
    await srv.close();
  } finally {
    blocker.close();
  }
  const last = await occupy(4537);
  if (!last) return t.skip('4537 is busy');
  try {
    await assert.rejects(makeServer({ port: 4537 }), /Kein freier Port/);
  } finally {
    last.close();
  }
});

test('a port the OS refuses (EACCES, reserved range on Windows) is skipped like a busy one', T, async () => {
  const refused = 4520;
  const original = net.Server.prototype.listen;
  net.Server.prototype.listen = function (port, ...rest) {
    if (port !== refused) return original.call(this, port, ...rest);
    const err = Object.assign(new Error(`listen EACCES: permission denied 127.0.0.1:${port}`), { code: 'EACCES' });
    process.nextTick(() => this.emit('error', err));
    return this;
  };
  let srv;
  try {
    srv = await makeServer({ port: refused });
  } finally {
    net.Server.prototype.listen = original;
  }
  assert.ok(srv.port > refused && srv.port <= 4537, String(srv.port));
  await srv.close();
});

test('once close() began, new requests get 503 and no run can start', T, async () => {
  const srv = await makeServer();
  const sse = await openEvents(srv);
  await post(srv, '/api/lauf/start', { modul: 'stand' });
  await sse.waitFor('bereit');
  const closing = srv.close();
  const res = await post(srv, '/api/lauf/start', { modul: 'nachfassen' });
  assert.equal(res.status, 503);
  assert.deepEqual(res.json, { fehler: 'Die Oberfläche wird beendet.' });
  await closing;
  assert.equal(sse.events.filter((e) => e.art === 'start').length, 1);
});

test('many open event streams cause no MaxListeners warning', T, async () => {
  const warnings = [];
  const onWarning = (w) => warnings.push(w.name);
  process.on('warning', onWarning);
  const srv = await makeServer();
  try {
    const streams = [];
    for (let i = 0; i < 15; i++) streams.push(await openEvents(srv));
    await post(srv, '/api/lauf/start', { modul: 'stand' });
    await Promise.all(streams.map((s) => s.waitFor('bereit')));
    await delay(50);
    assert.deepEqual(warnings, []);
    for (const s of streams) s.close();
  } finally {
    process.off('warning', onWarning);
    await srv.close();
  }
});

test('/intern/freigabe takes large approvals (100 KB Write); the API stays at 64 KB', T, async () => {
  const srv = await makeServer();
  const sse = await openEvents(srv);
  await post(srv, '/api/lauf/start', { modul: 'stand' });
  await sse.waitFor('bereit');
  const content = 'x'.repeat(100 * 1024);
  const answer = request(srv, {
    method: 'POST',
    path: '/intern/freigabe',
    headers: { 'content-type': 'application/json', 'x-akquise-intern': internToken(srv) },
    body: JSON.stringify({
      tool_name: 'Write',
      input: { file_path: path.join(PROJ, 'gross.txt'), content }, // outside akquise/: still a card (O2)
      tool_use_id: 'gross',
    }),
  });
  const freigabe = await sse.waitFor('freigabe');
  assert.deepEqual((await post(srv, `/api/freigabe/${freigabe.id}`, { entscheidung: 'erlauben' })).json, { ok: true });
  const res = await answer;
  assert.equal(res.status, 200);
  assert.equal(res.json.behavior, 'allow');
  assert.equal(res.json.updatedInput.content, content);
  assert.equal((await post(srv, '/api/lauf/nachricht', { text: content })).status, 413);
  sse.close();
  await srv.close();
});

// Closing a socket with unread request data makes Windows send a reset, and the client
// then sees ECONNRESET instead of the 413 (flaky test above, Andreas 10.12.).
test('a far too large body gets its 413 instead of a connection reset (4 MB, 3 times)', T, async () => {
  const srv = await makeServer();
  const text = 'x'.repeat(4 * 1024 * 1024);
  for (let i = 0; i < 3; i++) {
    const res = await post(srv, '/api/lauf/nachricht', { text });
    assert.equal(res.status, 413);
    assert.equal(typeof res.json.fehler, 'string');
  }
  await srv.close();
});

test("close() waits until Claude's process tree is gone (taskkill /T on Windows)", T, async () => {
  const pidFile = path.join(TMP, 'baum pids.json');
  const claude = resolveClaudeCommand({
    AKQUISE_CLAUDE_CMD: JSON.stringify([process.execPath, FAKE_TREE, pidFile, FAKE]),
  });
  const srv = await makeServer({ claude });
  const sse = await openEvents(srv);
  await post(srv, '/api/lauf/start', { modul: 'stand' });
  await sse.waitFor('bereit');
  await post(srv, '/api/lauf/nachricht', { text: 'FREIGABE' });
  await sse.waitFor('freigabe'); // like --stop with an open Freigabe
  const pids = JSON.parse(fs.readFileSync(pidFile, 'utf8'));
  try {
    assert.equal(alive(pids.grandchild), true);
    await srv.close();
    assert.equal(alive(pids.wrapper), false, 'wrapper');
    // Only taskkill /T reaches a detached grandchild; elsewhere SIGTERM hits the child only.
    if (process.platform === 'win32') {
      assert.equal(alive(pids.fake), false, 'fake');
      assert.equal(alive(pids.grandchild), false, 'grandchild');
    }
  } finally {
    for (const pid of Object.values(pids)) {
      try {
        process.kill(pid);
      } catch {
        // already gone
      }
    }
  }
});

test('isSameHelper: reuse only a helper with the same script and the same code (I1)', () => {
  const current = { script: SERVER, code: 'code-neu' };
  assert.equal(isSameHelper({ port: 1, token: 't', script: SERVER, code: 'code-neu' }, current), true);
  assert.equal(isSameHelper({ port: 1, token: 't', script: SERVER, code: 'code-alt' }, current), false);
  const otherFolder = path.join(TMP, 'cache', 'alte-version', 'skills', 'oberflaeche', 'server.mjs');
  assert.equal(isSameHelper({ port: 1, token: 't', script: otherFolder, code: 'code-neu' }, current), false);
  // A helper from before this check writes neither field.
  assert.equal(isSameHelper({ port: 1, token: 't' }, current), false);
  assert.equal(isSameHelper(null, current), false);
  if (process.platform === 'win32') {
    assert.equal(isSameHelper({ script: SERVER.toUpperCase(), code: 'code-neu' }, current), true);
  }
  // Without a second argument it compares with the running code.
  assert.equal(isSameHelper({ script: SERVER, code: codeIdentity() }), true);
});

test('codeIdentity changes when the helper code changes', () => {
  const dir = path.join(TMP, 'code ö');
  fs.mkdirSync(path.join(dir, 'lib'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'seite'));
  fs.writeFileSync(path.join(dir, 'server.mjs'), 'export const a = 1;');
  fs.writeFileSync(path.join(dir, 'freigabe-mcp.mjs'), 'export const b = 1;');
  fs.writeFileSync(path.join(dir, 'lib', 'lauf.mjs'), 'export const c = 1;');
  const first = codeIdentity(dir);
  assert.match(first, /^[0-9a-f]{16}$/);
  assert.equal(codeIdentity(dir), first);
  fs.writeFileSync(path.join(dir, 'seite', 'seite.js'), 'x'); // page files are read per request
  assert.equal(codeIdentity(dir), first);
  fs.writeFileSync(path.join(dir, 'lib', 'lauf.mjs'), 'export const c = 2;');
  const second = codeIdentity(dir);
  assert.notEqual(second, first);
  fs.writeFileSync(path.join(dir, 'lib', 'neu.mjs'), '');
  const third = codeIdentity(dir);
  assert.notEqual(third, second);
  fs.writeFileSync(path.join(dir, 'server.mjs'), 'export const a = 2;');
  assert.notEqual(codeIdentity(dir), third);
});

// Runs the CLI (starter or --stop) in `cwd`, never opening a browser or a real Claude.
function runCli(cwd, args = []) {
  return new Promise((resolve, reject) => {
    execFile(
      process.execPath,
      [SERVER, ...args],
      {
        cwd,
        env: { ...process.env, AKQUISE_NO_BROWSER: '1', AKQUISE_CLAUDE_CMD: JSON.stringify([process.execPath, FAKE]) },
        windowsHide: true,
        timeout: 20000,
      },
      (err, stdout) => (err ? reject(err) : resolve(stdout))
    );
  });
}

test('the starter ends a running helper with other code and starts a fresh one (I1)', { timeout: 40000 }, async () => {
  const dir = path.join(TMP, 'starter ä');
  fs.mkdirSync(dir);
  const file = statePath(dir);
  let ended;
  const endedOld = new Promise((r) => (ended = r));
  const old = await makeServer({
    projectDir: dir,
    onShutdown: () => {
      fs.rmSync(file, { force: true }); // like the real helper on its way out
      ended();
    },
  });
  // A helper started from an older version of the code (or from another plugin folder).
  fs.writeFileSync(
    file,
    JSON.stringify({ port: old.port, token: old.token, pid: process.pid, projectDir: dir, script: SERVER, code: 'alter-code' })
  );
  let fresh = null;
  try {
    const out = await runCli(dir);
    assert.match(out, /^Oberfläche läuft: http:\/\/127\.0\.0\.1:\d+\/\?t=[0-9a-f]{32}\n$/);
    assert.ok(!out.includes(old.token), 'the old helper must not be reused');
    await endedOld; // ended through its normal shutdown (/api/beenden)
    await assert.rejects(get(old, '/api/ping'), { code: 'ECONNREFUSED' });
    fresh = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.notEqual(fresh.pid, process.pid);
    assert.equal(fresh.script, SERVER);
    assert.equal(typeof fresh.code, 'string');
    assert.notEqual(fresh.code, 'alter-code');
    // Same code: the next start reuses the fresh helper.
    assert.equal(await runCli(dir), out);
  } finally {
    await runCli(dir, ['--stop']);
    if (fresh) {
      for (let i = 0; i < 50 && alive(fresh.pid); i++) await delay(100);
      if (alive(fresh.pid)) process.kill(fresh.pid);
    }
  }
  assert.equal(fs.existsSync(file), false);
  assert.equal(alive(fresh.pid), false);
});

test('statePath: one file per folder in the temp dir, case-insensitive', () => {
  const p = statePath(PROJ);
  assert.equal(path.dirname(p), os.tmpdir());
  assert.match(path.basename(p), /^akquise-oberflaeche-[0-9a-f]{12}\.json$/);
  assert.equal(statePath(PROJ + path.sep), p);
  assert.notEqual(statePath(path.join(PROJ, 'anders')), p);
  if (process.platform === 'win32') assert.equal(statePath('C:\\X'), statePath('c:\\x'));
});

test('GET /api/profil: the whole profile of the sample data, with the token only', T, async () => {
  const sample = path.join(HERE, '..', '..', 'plugins', 'akquise', 'beispieldaten', 'akquise');
  const dir = path.join(TMP, 'profil ü');
  fs.cpSync(sample, path.join(dir, 'akquise'), { recursive: true });
  const srv = await makeServer({ projectDir: dir });
  assert.equal((await request(srv, { path: '/api/profil' })).status, 403);
  const res = await get(srv, '/api/profil');
  assert.equal(res.status, 200);
  assert.equal(res.json.vorhanden, true);
  assert.equal(res.json.felder[0].wert, 'Mia Beispiel');
  assert.equal(res.json.abschnitte.length, 6);
  const leer = path.join(TMP, 'profil leer');
  fs.mkdirSync(leer);
  assert.deepEqual((await get(await makeServer({ projectDir: leer }), '/api/profil')).json, { vorhanden: false });
});

test('GET /api/kontakt: one contact with its history, with the token only', T, async () => {
  const sample = path.join(HERE, '..', '..', 'plugins', 'akquise', 'beispieldaten', 'akquise');
  const dir = path.join(TMP, 'kontakt ü');
  fs.cpSync(sample, path.join(dir, 'akquise'), { recursive: true });
  const srv = await makeServer({ projectDir: dir });
  assert.equal((await request(srv, { path: '/api/kontakt?id=malerei-farbenfroh' })).status, 403);
  const res = await get(srv, '/api/kontakt?id=malerei-farbenfroh');
  assert.equal(res.status, 200);
  assert.equal(res.json.firma, 'Malerei Farbenfroh GmbH');
  assert.equal(res.json.verlauf.length, 5);
  assert.deepEqual((await get(srv, '/api/kontakt?id=..%2Fprofil')).json, { vorhanden: false });
  assert.deepEqual((await get(srv, '/api/kontakt')).json, { vorhanden: false });
});

test('GET /api/info and POST /api/verknuepfung: folder name, shortcut made once, errors as text', T, async () => {
  const home = path.join(TMP, 'home');
  fs.mkdirSync(home);
  const calls = [];
  const srv = await makeServer({
    home,
    platform: 'win32',
    makeShortcut: async (opts) => {
      calls.push(opts);
      const datei = path.join(home, 'x.lnk');
      fs.writeFileSync(datei, '');
      fs.mkdirSync(path.join(home, '.akquise'), { recursive: true });
      fs.writeFileSync(path.join(home, '.akquise', 'verknuepfungen.json'), JSON.stringify({ [PROJ.toLowerCase()]: datei, [PROJ]: datei }));
      return { name: 'Akquise (pröbe ordner)', datei };
    },
  });
  assert.equal((await request(srv, { path: '/api/info' })).status, 403);
  const vorher = (await get(srv, '/api/info')).json;
  assert.deepEqual(vorher, { ordner: 'pröbe ordner', verknuepfung: { moeglich: true, vorhanden: false, name: 'Akquise (pröbe ordner)' } });
  // POST needs the header like every command.
  assert.equal((await request(srv, { method: 'POST', path: '/api/verknuepfung', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 403);
  const made = await post(srv, '/api/verknuepfung');
  assert.equal(made.status, 200);
  assert.deepEqual(made.json, { ok: true, name: 'Akquise (pröbe ordner)' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].projectDir, path.resolve(PROJ));
  assert.ok(calls[0].starterSource.endsWith('starter.mjs'));
  assert.equal((await get(srv, '/api/info')).json.verknuepfung.vorhanden, true);

  const kaputt = await makeServer({ home, platform: 'win32', makeShortcut: async () => { throw new Error('PowerShell\nkaputt'); } });
  const fehler = await post(kaputt, '/api/verknuepfung');
  assert.equal(fehler.status, 500);
  assert.equal(fehler.json.fehler, 'Die Verknüpfung ließ sich nicht anlegen: PowerShell kaputt');

  const linux = await makeServer({ home, platform: 'linux', makeShortcut: async () => assert.fail('not on Linux') });
  assert.equal((await get(linux, '/api/info')).json.verknuepfung.moeglich, false);
  assert.equal((await post(linux, '/api/verknuepfung')).status, 400);
});

test('the real page files are served: fragen.js next to seite.js', T, async () => {
  const srv = await makeServer({ pageDir: REAL_PAGE });
  const js = await request(srv, { path: '/seite/fragen.js' });
  assert.equal(js.status, 200);
  assert.match(js.text, /export function findQuestions/);
  const html = await request(srv, { path: '/' });
  for (const id of ['handbuch', 'profil-flaeche', 'fragen-felder', 'tipp', 'startflaeche', 'claude-status', 'antworten', 'offene-karten', 'profil-fertig', 'weiter-uebersicht', 'warte-hinweis', 'kontingent-hinweis']) assert.ok(html.text.includes(`id="${id}"`), id);
  // KL-16: one place announces Claude's status, pinned below the log.
  assert.ok(!html.text.includes('id="lauf-status"'), 'status no longer in the column head');
  assert.ok(!/[–—]/.test(html.text), 'no en or em dashes in the page');
});
