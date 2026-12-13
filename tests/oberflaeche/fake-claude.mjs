// Test stand-in for `claude -p --input-format stream-json --output-format stream-json`.
// Reads one user message per stdin line and answers with stream-json lines.
//   FAKE_ARGS_LOG=<file>    append the arguments as one JSON line
//   FAKE_NO_PLUGIN=1        init without akquise:start unless --plugin-dir is given
//   FAKE_NO_PLUGIN=always   init without akquise:start even with --plugin-dir
//   FAKE_PID_LOG=<file>     append the process id as one line
//   FAKE_AUTHFEHLER=1       every turn fails like a Claude Code that is not logged in
//   FAKE_DELAY_MS=<ms>      wait this long before answering each message (manual page checks)
// Message content: CRASH -> stderr "boom", exit 3; AUTHFEHLER -> failed turn ("result" with
// is_error); FREIGABE / FRAGE / EIGENE -> tool_use line, then ask the web UI (POST
// /intern/freigabe) like the permission tool would (a denied FREIGABE also gets a failed
// tool_result). FREIGABE writes notiz.txt (outside akquise/, so the page asks), EIGENE
// writes akquise/test.txt (the tool's own file, allowed without a card, O2);
// anything else -> "Echo: <text>".
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import readline from 'node:readline';

const args = process.argv.slice(2);
if (process.env.FAKE_ARGS_LOG) {
  fs.appendFileSync(process.env.FAKE_ARGS_LOG, JSON.stringify(args) + '\n');
}
if (process.env.FAKE_PID_LOG) {
  fs.appendFileSync(process.env.FAKE_PID_LOG, process.pid + '\n');
}

const SESSION = 'fake-session';
const noPlugin = process.env.FAKE_NO_PLUGIN;
const pluginLoaded = !(noPlugin === 'always' || (noPlugin === '1' && !args.includes('--plugin-dir')));

function out(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n');
}

function say(text) {
  out({
    type: 'assistant',
    message: { role: 'assistant', content: [{ type: 'text', text }] },
    parent_tool_use_id: null,
    session_id: SESSION,
  });
}

let toolUses = 0;
function toolUse(name, input) {
  out({
    type: 'assistant',
    message: { role: 'assistant', content: [{ type: 'tool_use', id: `fake-tool-${++toolUses}`, name, input }] },
    parent_tool_use_id: null,
    session_id: SESSION,
  });
}

function argValue(name) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

// Read lazily: tests without FREIGABE/FRAGE may pass a missing config file.
function uiConfig() {
  try {
    const cfg = JSON.parse(fs.readFileSync(argValue('--mcp-config'), 'utf8'));
    const env = cfg.mcpServers.akquise_ui.env;
    if (!env.AKQUISE_UI_URL || !env.AKQUISE_UI_INTERN) return null;
    return { url: env.AKQUISE_UI_URL, intern: env.AKQUISE_UI_INTERN };
  } catch {
    return null;
  }
}

function askUi(cfg, request) {
  return new Promise((resolve) => {
    const body = JSON.stringify(request);
    const req = http.request(
      new URL('/intern/freigabe', cfg.url),
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'content-length': Buffer.byteLength(body),
          'x-akquise-intern': cfg.intern,
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
          } catch {
            resolve({ behavior: 'unlesbar' });
          }
        });
      }
    );
    req.on('error', () => resolve({ behavior: 'nicht-erreichbar' }));
    req.end(body);
  });
}

function textOf(msg) {
  const content = msg && msg.message && msg.message.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map((b) => (b && b.text) || '').join('');
  return '';
}

async function handle(text) {
  const wait = Number(process.env.FAKE_DELAY_MS) || 0;
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  if (text.includes('CRASH')) {
    process.stderr.write('boom\n', () => process.exit(3));
    return new Promise(() => {}); // never continue after a crash
  }
  if (text.includes('AUTHFEHLER') || process.env.FAKE_AUTHFEHLER === '1') {
    out({ type: 'result', subtype: 'success', is_error: true, result: 'Invalid API key · Please run /login' });
    return;
  }
  if (text.includes('FREIGABE') || text.includes('FRAGE') || text.includes('EIGENE')) {
    const cfg = uiConfig();
    const isFrage = text.includes('FRAGE');
    // Real Claude prints the tool_use before Claude Code asks the permission tool.
    const request = isFrage
      ? {
        tool_name: 'AskUserQuestion',
        input: {
          questions: [{
            question: 'Kaffee oder Tee?',
            header: 'Getränk',
            multiSelect: false,
            options: [{ label: 'Kaffee' }, { label: 'Tee' }],
          }],
        },
        tool_use_id: 'fake-frage',
      }
      : {
        tool_name: 'Write',
        input: text.includes('EIGENE')
          ? { file_path: path.join(process.cwd(), 'akquise', 'test.txt'), content: 'test' }
          : { file_path: path.join(process.cwd(), 'notiz.txt'), content: 'test' },
        tool_use_id: 'fake-freigabe',
      };
    toolUse(request.tool_name, request.input);
    if (!cfg) {
      say(`${isFrage ? 'Antwort' : 'Freigabe'}: keine-konfiguration`);
    } else if (isFrage) {
      const answer = await askUi(cfg, request);
      say(`Antwort: ${JSON.stringify(answer.updatedInput ? answer.updatedInput.answers ?? null : null)}`);
    } else {
      const answer = await askUi(cfg, request);
      // Like Claude Code: a denied tool comes back as a failed tool_result with the message.
      if (answer.behavior === 'deny') {
        out({
          type: 'user',
          message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: `fake-tool-${toolUses}`, is_error: true, content: answer.message }] },
          parent_tool_use_id: null,
          session_id: SESSION,
        });
      }
      say(`Freigabe: ${answer.behavior}`);
    }
  } else {
    say(`Echo: ${text}`);
  }
  out({ type: 'result', subtype: 'success', is_error: false, session_id: SESSION });
}

// Messages are handled one after another; once stdin is closed and the queue is empty,
// nothing keeps the event loop alive and the process ends on its own.
const queue = [];
let working = false;
let initSent = false;

async function pump() {
  if (working) return;
  working = true;
  while (queue.length) await handle(queue.shift());
  working = false;
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return;
  }
  if (!initSent) {
    initSent = true;
    out({
      type: 'system',
      subtype: 'init',
      cwd: process.cwd(),
      session_id: SESSION,
      tools: ['Read', 'Write', 'mcp__akquise_ui__freigabe'],
      slash_commands: pluginLoaded ? ['akquise:start'] : [],
    });
  }
  queue.push(textOf(msg));
  pump();
});
