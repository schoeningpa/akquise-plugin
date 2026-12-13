import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const SERVER = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../plugins/akquise/skills/oberflaeche/freigabe-mcp.mjs'
);
const DENY_TEXT = '{"behavior":"deny","message":"Die Oberfläche ist nicht erreichbar. Nichts wurde ausgeführt."}';

function startStub(handler) {
  return new Promise((resolve) => {
    const seen = [];
    const server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        seen.push({ method: req.method, url: req.url, headers: req.headers, body });
        handler(req, res, body);
      });
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, seen, port: server.address().port }));
  });
}

function startMcp(env) {
  const child = spawn(process.execPath, [SERVER], {
    env: { ...process.env, ...env },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const waiting = new Map();
  const lines = [];
  let buf = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      lines.push(line);
      const msg = JSON.parse(line);
      if (waiting.has(msg.id)) {
        waiting.get(msg.id)(msg);
        waiting.delete(msg.id);
      }
    }
  });
  return {
    child,
    lines,
    send(obj) {
      child.stdin.write(JSON.stringify(obj) + '\n');
    },
    request(obj) {
      return new Promise((resolve) => {
        waiting.set(obj.id, resolve);
        child.stdin.write(JSON.stringify(obj) + '\n');
      });
    },
    async stop() {
      child.stdin.end();
      await new Promise((r) => (child.exitCode !== null ? r() : child.once('exit', r)));
    },
  };
}

test('handshake, tools/list and tools/call forward to the web server', async () => {
  const stub = await startStub((req, res) => {
    res.setHeader('content-type', 'application/json');
    res.end('{"behavior":"allow","updatedInput":{"a":1}}');
  });
  const mcp = startMcp({
    AKQUISE_UI_URL: `http://127.0.0.1:${stub.port}`,
    AKQUISE_UI_INTERN: 'geheim-123',
  });
  try {
    const disc = await mcp.request({ jsonrpc: '2.0', id: 0, method: 'server/discover' });
    assert.deepEqual(disc.result, {});

    const init = await mcp.request({
      jsonrpc: '2.0', id: 1, method: 'initialize',
      params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 't', version: '1' } },
    });
    assert.equal(init.result.protocolVersion, '2025-11-25');
    assert.ok(init.result.capabilities.tools);
    assert.equal(init.result.serverInfo.name, 'akquise_ui');

    mcp.send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    mcp.send('kein json');
    child_garbage(mcp);

    const list = await mcp.request({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    const tool = list.result.tools.find((t) => t.name === 'freigabe');
    assert.ok(tool);
    assert.deepEqual(tool.inputSchema.required, ['tool_name', 'input']);

    const call = await mcp.request({
      jsonrpc: '2.0', id: 3, method: 'tools/call',
      params: { name: 'freigabe', arguments: { tool_name: 'Write', input: { a: 1 }, tool_use_id: 't1' } },
    });
    assert.equal(call.result.content[0].type, 'text');
    assert.equal(call.result.content[0].text, '{"behavior":"allow","updatedInput":{"a":1}}');

    assert.equal(stub.seen.length, 1);
    assert.equal(stub.seen[0].method, 'POST');
    assert.equal(stub.seen[0].url, '/intern/freigabe');
    assert.equal(stub.seen[0].headers['x-akquise-intern'], 'geheim-123');
    assert.deepEqual(JSON.parse(stub.seen[0].body), { tool_name: 'Write', input: { a: 1 }, tool_use_id: 't1' });

    const unknown = await mcp.request({
      jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'nope', arguments: {} },
    });
    assert.equal(unknown.error.code, -32602);
    assert.equal(unknown.error.message, 'Unknown tool');

    const other = await mcp.request({ jsonrpc: '2.0', id: 5, method: 'ping' });
    assert.deepEqual(other.result, {});

    // notifications and garbage produced no output: 7 responses only (ids 0..5 = 6)
    assert.equal(mcp.lines.length, 6);
  } finally {
    await mcp.stop();
    stub.server.close();
  }
});

function child_garbage(mcp) {
  mcp.child.stdin.write('{kaputt\n\n');
}

test('unreachable web server yields a deny answer', async () => {
  const stub = await startStub(() => {});
  const port = stub.port;
  await new Promise((r) => stub.server.close(r));
  const mcp = startMcp({ AKQUISE_UI_URL: `http://127.0.0.1:${port}`, AKQUISE_UI_INTERN: 'x' });
  try {
    const call = await mcp.request({
      jsonrpc: '2.0', id: 1, method: 'tools/call',
      params: { name: 'freigabe', arguments: { tool_name: 'Write', input: {}, tool_use_id: 't1' } },
    });
    assert.equal(call.result.content[0].text, DENY_TEXT);
  } finally {
    await mcp.stop();
  }
});

test('non-2xx, invalid JSON and missing env all yield deny', async () => {
  let mode = 'status';
  const stub = await startStub((req, res) => {
    if (mode === 'status') { res.statusCode = 403; res.end('{"behavior":"allow"}'); }
    else res.end('kein json');
  });
  const mcp = startMcp({ AKQUISE_UI_URL: `http://127.0.0.1:${stub.port}`, AKQUISE_UI_INTERN: 'x' });
  const args = { tool_name: 'Write', input: {}, tool_use_id: 't' };
  try {
    let r = await mcp.request({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'freigabe', arguments: args } });
    assert.equal(r.result.content[0].text, DENY_TEXT);
    mode = 'badjson';
    r = await mcp.request({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'freigabe', arguments: args } });
    assert.equal(r.result.content[0].text, DENY_TEXT);
  } finally {
    await mcp.stop();
    stub.server.close();
  }

  const env = { ...process.env };
  delete env.AKQUISE_UI_URL;
  delete env.AKQUISE_UI_INTERN;
  const noenv = spawn(process.execPath, [SERVER], { env, stdio: ['pipe', 'pipe', 'pipe'] });
  const out = new Promise((resolve) => noenv.stdout.once('data', (d) => resolve(JSON.parse(String(d)))));
  noenv.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'freigabe', arguments: args } }) + '\n');
  const msg = await out;
  assert.equal(msg.result.content[0].text, DENY_TEXT);
  noenv.stdin.end();
  await new Promise((r) => noenv.once('exit', r));
});

test('concurrent calls are answered by their own id, slow answers are awaited', async () => {
  const stub = await startStub((req, res, body) => {
    const n = JSON.parse(body).tool_use_id;
    setTimeout(() => res.end(JSON.stringify({ behavior: 'deny', message: n })), n === 'slow' ? 300 : 10);
  });
  const mcp = startMcp({ AKQUISE_UI_URL: `http://127.0.0.1:${stub.port}`, AKQUISE_UI_INTERN: 'x' });
  try {
    const mk = (id, tid) => mcp.request({
      jsonrpc: '2.0', id, method: 'tools/call',
      params: { name: 'freigabe', arguments: { tool_name: 'W', input: {}, tool_use_id: tid } },
    });
    const [a, b] = await Promise.all([mk(1, 'slow'), mk(2, 'fast')]);
    assert.equal(JSON.parse(a.result.content[0].text).message, 'slow');
    assert.equal(JSON.parse(b.result.content[0].text).message, 'fast');
    assert.equal(JSON.parse(mcp.lines[0]).id, 2);
  } finally {
    await mcp.stop();
    stub.server.close();
  }
});
