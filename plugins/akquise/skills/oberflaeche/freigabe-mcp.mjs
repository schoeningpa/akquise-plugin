// Minimal stdio MCP server with one tool "freigabe".
// Claude Code calls it (via --permission-prompt-tool) whenever a tool needs approval;
// the request is forwarded to the local web UI, which answers once the user clicks.
import http from 'node:http';
import readline from 'node:readline';

const DENY_TEXT = JSON.stringify({
  behavior: 'deny',
  message: 'Die Oberfläche ist nicht erreichbar. Nichts wurde ausgeführt.',
});

const TOOL = {
  name: 'freigabe',
  description: 'Fragt den Nutzer in der Akquise-Oberfläche, ob ein Werkzeug laufen darf.',
  inputSchema: {
    type: 'object',
    properties: {
      tool_name: { type: 'string' },
      input: { type: 'object' },
      tool_use_id: { type: 'string' },
    },
    required: ['tool_name', 'input'],
  },
};

function send(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n');
}

// POST to the web server with no timeout: answers may take hours (user away).
function askWebServer(args) {
  return new Promise((resolve) => {
    const base = process.env.AKQUISE_UI_URL;
    const token = process.env.AKQUISE_UI_INTERN;
    if (!base || !token) return resolve(DENY_TEXT);
    let settled = false;
    const done = (text) => {
      if (!settled) {
        settled = true;
        resolve(text);
      }
    };
    try {
      const body = JSON.stringify(args ?? {});
      const req = http.request(
        new URL('/intern/freigabe', base),
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'content-length': Buffer.byteLength(body),
            'x-akquise-intern': token,
          },
        },
        (res) => {
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('error', () => done(DENY_TEXT));
          res.on('end', () => {
            if (res.statusCode < 200 || res.statusCode > 299) return done(DENY_TEXT);
            try {
              done(JSON.stringify(JSON.parse(Buffer.concat(chunks).toString('utf8'))));
            } catch {
              done(DENY_TEXT);
            }
          });
        }
      );
      req.on('error', () => done(DENY_TEXT));
      req.end(body);
    } catch {
      done(DENY_TEXT);
    }
  });
}

async function handle(msg) {
  const { id, method, params } = msg;
  if (id === undefined || id === null) return; // notification
  if (method === 'initialize') {
    return send({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: params?.protocolVersion ?? '2025-11-25',
        capabilities: { tools: {} },
        serverInfo: { name: 'akquise_ui', version: '1.0.0' },
      },
    });
  }
  if (method === 'tools/list') {
    return send({ jsonrpc: '2.0', id, result: { tools: [TOOL] } });
  }
  if (method === 'tools/call') {
    if (params?.name !== TOOL.name) {
      return send({ jsonrpc: '2.0', id, error: { code: -32602, message: 'Unknown tool' } });
    }
    const text = await askWebServer(params.arguments);
    return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }] } });
  }
  send({ jsonrpc: '2.0', id, result: {} }); // server/discover, ping, anything else
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return;
  }
  if (!msg || typeof msg !== 'object') return;
  handle(msg).catch(() => {});
});
rl.on('close', () => process.exit(0)); // Claude Code is gone: nobody waits for answers
