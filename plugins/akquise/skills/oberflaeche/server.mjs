// Local helper for the Akquise web UI. Runs in the background per project folder on
// 127.0.0.1, serves the page, a small JSON API and Server-Sent Events, owns one Lauf and
// answers the permission MCP server (/intern/freigabe).
// CLI: `node server.mjs` starts or reuses the helper (one running other code is replaced)
// and opens the browser,
// `node server.mjs --dienst` is the background process itself, `--stop` ends it.
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Lauf, resolveClaudeCommand } from "./lib/lauf.mjs";
import { readProfilVoll } from "./lib/profil.mjs";
import { readKontakt } from "./lib/kontakt.mjs";
import { createToken, isAllowedHost, resolveProfilePath, tokenMatches } from "./lib/sicherheit.mjs";
import { readStand } from "./lib/stand.mjs";
import { createShortcut, findShortcut, shortcutName } from "./lib/verknuepfung.mjs";

const SELF = fileURLToPath(import.meta.url);
const HERE = path.dirname(SELF);
const PLUGIN_ROOT = path.resolve(HERE, "..", "..");
const PAGE_DIR = path.join(HERE, "seite");
const MCP_SCRIPT = path.join(HERE, "freigabe-mcp.mjs");
const STARTER_SCRIPT = path.join(HERE, "starter.mjs");
const ICON_FILE = path.join(HERE, "akquise.ico");

const PORT_FIRST = 4517;
const PORT_LAST = 4537;
const MAX_BODY = 64 * 1024;
const MAX_INTERN_BODY = 8 * 1024 * 1024; // approvals carry whole files (Write content)
const MAX_TEXT = 20000;
const SSE_PING_MS = 25_000;
const PING_TIMEOUT_MS = 1500;
const START_WAIT_MS = 8000;
const STOP_WAIT_MS = 5000;
const EXIT_WAIT_MS = 5000; // close() needs at most about 3 s (kill cap in Lauf)
const POLL_MS = 150;
// Page files, plus the bundled fonts in seite/fonts (no other subfolder, no license text).
const PAGE_FILE = /^(?:[a-z0-9-]+\.(?:html|css|js)|fonts\/[a-z0-9-]+\.woff2)$/;
const ENTSCHEIDUNGEN = ["erlauben", "ablehnen", "immer"];

const JSON_TYPE = "application/json; charset=utf-8";
const FILE_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".woff2": "font/woff2",
};
const PAGE_CSP =
  "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

const TEXT = {
  keinZugriff: "Kein Zugriff.",
  nichtGefunden: "Nicht gefunden.",
  nurJson: "Nur JSON-Anfragen.",
  zuGross: "Anfrage zu groß.",
  ungueltig: "Ungültige Anfrage.",
  nachrichtLeer: "Die Nachricht ist leer.",
  nachrichtZuLang: `Die Nachricht ist zu lang (höchstens ${MAX_TEXT} Zeichen).`,
  keinLauf: "Kein Lauf aktiv.",
  intern: "Interner Fehler.",
  wirdBeendet: "Die Oberfläche wird beendet.",
  keinPort: (a, b) => `Kein freier Port zwischen ${a} und ${b}.`,
  laeuft: (url) => `Oberfläche läuft: ${url}`,
  startFehler: (grund) => `Die Oberfläche ließ sich nicht starten: ${grund}`,
  keineAntwort: `Der Hintergrunddienst hat sich nach ${START_WAIT_MS / 1000} Sekunden nicht gemeldet.`,
  dienstBeendet: (code) => `Der Hintergrunddienst wurde beendet (Code ${code}).`,
  beendet: "Oberfläche beendet.",
  keineOberflaeche: "Keine Oberfläche aktiv.",
};

// Lauf error codes -> HTTP status and message for the page.
const LAUF_FEHLER = {
  "lauf-aktiv": [409, "Es läuft schon ein Lauf."],
  "nicht-bereit": [409, "Claude arbeitet noch. Warte, bis Claude fertig ist."],
  "modul-unbekannt": [400, "Unbekanntes Modul."],
  "kontakt-ungueltig": [400, "Diesen Kontakt gibt es nicht."],
  "freigabe-unbekannt": [404, "Diese Freigabe ist nicht mehr offen."],
  "entscheidung-unbekannt": [400, TEXT.ungueltig],
};

class HttpError extends Error {
  constructor(status, fehler) {
    super(fehler);
    this.status = status;
    this.fehler = fehler;
  }
}

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function sendJson(res, status, obj, headers = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { "content-type": JSON_TYPE, "content-length": Buffer.byteLength(body), ...headers });
  res.end(body);
}

// Before a 413 goes out, read and discard the rest of the request (up to DRAIN_MAX,
// at most DRAIN_MS): closing a socket with unread data makes Windows send a reset,
// and the client then gets ECONNRESET instead of the 413 with its message.
const DRAIN_MAX = 8 * 1024 * 1024;
const DRAIN_MS = 10_000;
function drainThen(req, done) {
  if (req.complete) return done();
  let seen = 0;
  let finished = false;
  const timer = setTimeout(() => finish(), DRAIN_MS);
  timer.unref();
  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    done();
  };
  req.on("data", (chunk) => {
    seen += chunk.length;
    if (seen > DRAIN_MAX) finish();
  });
  req.on("end", finish);
  req.on("close", finish);
  req.on("error", finish);
  req.resume();
}

function callLauf(fn) {
  try {
    return fn();
  } catch (err) {
    const known = LAUF_FEHLER[err && err.message];
    if (known) throw new HttpError(known[0], known[1]);
    throw err;
  }
}

// Reads a JSON object body (at most `limit` bytes); an empty body counts as {}.
function readJson(req, limit = MAX_BODY) {
  const type = String(req.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
  if (type !== "application/json") return Promise.reject(new HttpError(415, TEXT.nurJson));
  if (Number(req.headers["content-length"]) > limit) return Promise.reject(new HttpError(413, TEXT.zuGross));
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    const settle = (fn, value) => {
      if (settled) return;
      settled = true;
      fn(value);
    };
    req.on("data", (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > limit) settle(reject, new HttpError(413, TEXT.zuGross));
      else chunks.push(chunk);
    });
    req.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8");
      if (text.trim() === "") return settle(resolve, {});
      let value;
      try {
        value = JSON.parse(text);
      } catch {
        return settle(reject, new HttpError(400, TEXT.ungueltig));
      }
      if (!isPlainObject(value)) return settle(reject, new HttpError(400, TEXT.ungueltig));
      settle(resolve, value);
    });
    req.on("error", (err) => settle(reject, err));
    req.on("close", () => settle(reject, new Error("request closed")));
  });
}

function tryListen(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.off("listening", onListening);
      reject(err);
    };
    const onListening = () => {
      server.off("error", onError);
      resolve(server.address().port);
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(port, "127.0.0.1");
  });
}

// Tries `first`, then the next ports up to PORT_LAST; port 0 lets the OS choose.
// EACCES counts as busy: Windows reserves port ranges for Hyper-V, WSL and Docker.
async function listen(server, first) {
  const last = first === 0 ? 0 : Math.max(first, PORT_LAST);
  for (let port = first; ; port++) {
    try {
      return await tryListen(server, port);
    } catch (err) {
      if ((err.code !== "EADDRINUSE" && err.code !== "EACCES") || first === 0) throw err;
      if (port >= last) throw new Error(TEXT.keinPort(first, last));
    }
  }
}

export async function startServer({
  projectDir,
  port = PORT_FIRST,
  token = createToken(),
  claude = resolveClaudeCommand(),
  idleMs,
  pageDir = PAGE_DIR,
  onShutdown,
  home = os.homedir(),
  platform = process.platform,
  makeShortcut = createShortcut,
} = {}) {
  const root = path.resolve(projectDir);
  const intern = createToken(); // only the MCP server gets this one, never the page
  const streams = new Set();
  let lauf = null;
  let actualPort = 0;
  let mcpConfigPath = null;
  let closing = null;
  let shuttingDown = false; // from then on only requests already in flight are served

  const server = http.createServer({ requestTimeout: 0 }, (req, res) => {
    res.on("error", () => {}); // a vanished client must not crash the helper
    handle(req, res).catch((err) => {
      if (res.headersSent) {
        res.destroy();
      } else if (err instanceof HttpError && err.status === 413) {
        drainThen(req, () => sendJson(res, 413, { fehler: err.fehler }, { connection: "close" }));
      } else if (err instanceof HttpError) {
        sendJson(res, err.status, { fehler: err.fehler });
      } else {
        sendJson(res, 500, { fehler: TEXT.intern });
      }
    });
  });
  // Approval requests from the MCP server may stay open for hours.
  server.requestTimeout = 0;

  async function handle(req, res) {
    res.setHeader("referrer-policy", "no-referrer");
    res.setHeader("x-content-type-options", "nosniff");
    res.setHeader("cache-control", "no-store");
    if (shuttingDown) throw new HttpError(503, TEXT.wirdBeendet);
    if (!isAllowedHost(req.headers.host, actualPort)) throw new HttpError(403, TEXT.keinZugriff);
    const origin = req.headers.origin;
    if (origin !== undefined && origin !== `http://127.0.0.1:${actualPort}` && origin !== `http://localhost:${actualPort}`) {
      throw new HttpError(403, TEXT.keinZugriff);
    }
    let url;
    try {
      url = new URL(req.url, "http://127.0.0.1");
    } catch {
      throw new HttpError(400, TEXT.ungueltig);
    }
    const p = url.pathname;
    const method = req.method;

    // The page itself needs no token (R1): F5 after the page removed ?t= must still work.
    if (method === "GET" && (p === "/" || p.startsWith("/seite/"))) {
      res.setHeader("content-security-policy", PAGE_CSP);
      const name = p === "/" ? "index.html" : p.slice("/seite/".length);
      if (!PAGE_FILE.test(name)) throw new HttpError(404, TEXT.nichtGefunden);
      return sendFile(res, path.join(pageDir, name));
    }

    if (p === "/intern/freigabe") {
      if (!tokenMatches(req.headers["x-akquise-intern"], intern)) throw new HttpError(403, TEXT.keinZugriff);
      if (method !== "POST") throw new HttpError(404, TEXT.nichtGefunden);
      const body = await readJson(req, MAX_INTERN_BODY);
      const answer = await lauf.requestPermission(body);
      return sendJson(res, 200, answer);
    }

    // POST only with the header (R17): a custom header plus a JSON body forces a CORS
    // preflight, which this server never grants, so other websites cannot send commands.
    const authorized =
      tokenMatches(req.headers["x-akquise-token"], token) ||
      (method === "GET" && tokenMatches(url.searchParams.get("t"), token));
    if (!authorized) throw new HttpError(403, TEXT.keinZugriff);

    if (method === "GET") {
      if (p === "/api/ping") return sendJson(res, 200, { ok: true });
      if (p === "/api/stand") return sendJson(res, 200, readStand(root));
      if (p === "/api/profil") return sendJson(res, 200, readProfilVoll(root));
      if (p === "/api/kontakt") return sendJson(res, 200, readKontakt(root, url.searchParams.get("id")));
      if (p === "/api/info") return sendJson(res, 200, info());
      if (p === "/api/lauf") return sendJson(res, 200, lauf.snapshot());
      if (p === "/api/ereignisse") return openEvents(res);
      if (p.startsWith("/profile/")) {
        // Profiles are written by Claude from web content: no scripts, no API access.
        res.setHeader("content-security-policy", "sandbox");
        const file = resolveProfilePath(path.join(root, "akquise"), p.slice("/profile/".length));
        if (!file) throw new HttpError(404, TEXT.nichtGefunden);
        return sendFile(res, file);
      }
      throw new HttpError(404, TEXT.nichtGefunden);
    }

    if (method !== "POST") throw new HttpError(404, TEXT.nichtGefunden);
    if (p === "/api/lauf/start") {
      const { modul, kontaktId } = await readJson(req);
      if (typeof modul !== "string" || (kontaktId !== undefined && typeof kontaktId !== "string")) {
        throw new HttpError(400, TEXT.ungueltig);
      }
      callLauf(() => lauf.start(modul, kontaktId));
      return sendJson(res, 200, { ok: true });
    }
    if (p === "/api/lauf/nachricht") {
      const { text } = await readJson(req);
      if (typeof text !== "string") throw new HttpError(400, TEXT.ungueltig);
      if (text.trim() === "") throw new HttpError(400, TEXT.nachrichtLeer);
      if (text.length > MAX_TEXT) throw new HttpError(400, TEXT.nachrichtZuLang);
      // Without a run Lauf says "nicht-bereit" too; "Claude arbeitet noch" would be wrong.
      if (!lauf.snapshot().aktiv) throw new HttpError(409, TEXT.keinLauf);
      callLauf(() => lauf.send(text));
      return sendJson(res, 200, { ok: true });
    }
    if (p === "/api/lauf/abbrechen") {
      await readJson(req);
      lauf.abort();
      return sendJson(res, 200, { ok: true });
    }
    if (p.startsWith("/api/freigabe/") && !p.slice("/api/freigabe/".length).includes("/")) {
      const id = p.slice("/api/freigabe/".length);
      const { entscheidung, antworten } = await readJson(req);
      const antwortenOk =
        antworten === undefined ||
        (isPlainObject(antworten) && Object.values(antworten).every((v) => typeof v === "string"));
      if (!ENTSCHEIDUNGEN.includes(entscheidung) || !antwortenOk) throw new HttpError(400, TEXT.ungueltig);
      callLauf(() => lauf.decide(id, { entscheidung, antworten }));
      return sendJson(res, 200, { ok: true });
    }
    if (p === "/api/verknuepfung") {
      await readJson(req);
      if (!shortcutPossible()) throw new HttpError(400, "Eine Verknüpfung auf dem Desktop gibt es nur unter Windows und auf dem Mac.");
      let made;
      try {
        made = await makeShortcut({
          projectDir: root,
          pluginRoot: PLUGIN_ROOT,
          starterSource: STARTER_SCRIPT,
          iconFile: ICON_FILE,
          platform,
          home,
        });
      } catch (err) {
        const detail = String((err && err.message) || "").replace(/\s+/g, " ").trim().slice(0, 300);
        throw new HttpError(500, detail ? `Die Verknüpfung ließ sich nicht anlegen: ${detail}` : "Die Verknüpfung ließ sich nicht anlegen.");
      }
      return sendJson(res, 200, { ok: true, name: made.name });
    }
    if (p === "/api/beenden") {
      await readJson(req);
      shuttingDown = true;
      lauf.abort();
      res.on("finish", () => {
        setImmediate(() => {
          close()
            .then(() => onShutdown && onShutdown())
            .catch(() => {});
        });
      });
      return sendJson(res, 200, { ok: true });
    }
    throw new HttpError(404, TEXT.nichtGefunden);
  }

  function shortcutPossible() {
    return platform === "win32" || platform === "darwin";
  }

  // Folder name and desktop shortcut state for the page (no full paths).
  function info() {
    return {
      ordner: path.basename(root),
      verknuepfung: {
        moeglich: shortcutPossible(),
        vorhanden: shortcutPossible() && findShortcut(root, home) !== null,
        name: shortcutName(root),
      },
    };
  }

  async function sendFile(res, file) {
    let data;
    try {
      data = await fs.promises.readFile(file);
    } catch {
      throw new HttpError(404, TEXT.nichtGefunden);
    }
    res.writeHead(200, { "content-type": FILE_TYPES[path.extname(file).toLowerCase()], "content-length": data.length });
    res.end(data);
  }

  // Replays the events of the current run first, so nothing gets lost between the page's
  // GET /api/lauf and this connection or after a reconnect; the page skips known seq.
  function openEvents(res) {
    res.writeHead(200, {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store",
      connection: "keep-alive",
    });
    // Lauf re-throws listener exceptions, so nothing here may throw.
    const write = (chunk) => {
      try {
        res.write(chunk);
      } catch {
        // connection gone; "close" cleans up
      }
    };
    const send = (ereignis) => {
      try {
        write(`data: ${JSON.stringify(ereignis)}\n\n`);
      } catch {
        // not serializable: skip
      }
    };
    write("retry: 2000\n\n");
    for (const ereignis of lauf.snapshot().ereignisse) send(ereignis);
    lauf.on("ereignis", send);
    const timer = setInterval(() => write(": ping\n\n"), SSE_PING_MS);
    timer.unref();
    streams.add(res);
    res.on("close", () => {
      lauf.off("ereignis", send);
      clearInterval(timer);
      streams.delete(res);
    });
  }

  function close() {
    shuttingDown = true;
    closing ??= (async () => {
      // Up to 3 s: Claude's whole process tree must be gone before the helper may exit.
      await lauf.abort();
      await new Promise((r) => setImmediate(r)); // let the denied approvals' answers go out
      for (const res of [...streams]) {
        try {
          res.end();
        } catch {
          // already gone
        }
      }
      await new Promise((r) => {
        server.close(() => r());
        server.closeAllConnections();
      });
      try {
        fs.unlinkSync(mcpConfigPath);
      } catch {
        // already gone
      }
    })();
    return closing;
  }

  actualPort = await listen(server, port);
  try {
    mcpConfigPath = path.join(os.tmpdir(), `akquise-ui-mcp-${actualPort}.json`);
    const config = {
      mcpServers: {
        akquise_ui: {
          command: process.execPath,
          args: [MCP_SCRIPT],
          env: { AKQUISE_UI_URL: `http://127.0.0.1:${actualPort}`, AKQUISE_UI_INTERN: intern },
        },
      },
    };
    fs.writeFileSync(mcpConfigPath, JSON.stringify(config, null, 2), { mode: 0o600 });
    lauf = new Lauf({ projectDir: root, pluginRoot: PLUGIN_ROOT, mcpConfigPath, claude, idleMs });
    lauf.setMaxListeners(0); // one listener per open event stream (tab), no fixed limit
  } catch (err) {
    server.close();
    throw err;
  }

  return { port: actualPort, token, url: `http://127.0.0.1:${actualPort}/?t=${token}`, close };
}

// ---------------------------------------------------------------- CLI

function folderHash(projectDir) {
  return crypto.createHash("sha1").update(path.resolve(projectDir).toLowerCase()).digest("hex").slice(0, 12);
}

export function statePath(projectDir) {
  return path.join(os.tmpdir(), `akquise-oberflaeche-${folderHash(projectDir)}.json`);
}

function logPath(projectDir) {
  return path.join(os.tmpdir(), `akquise-oberflaeche-${folderHash(projectDir)}.log`);
}

// Fingerprint of the code a helper loads once at its start (the page files are read per
// request). A helper keeps running across plugin updates, so the starter must notice one
// that runs other code than its own (I1).
export function codeIdentity(dir = HERE) {
  const hash = crypto.createHash("sha256");
  const lib = fs.readdirSync(path.join(dir, "lib")).filter((n) => n.endsWith(".mjs")).sort();
  for (const name of ["server.mjs", "freigabe-mcp.mjs", ...lib.map((n) => `lib/${n}`)]) {
    hash.update(`${name}\0`);
    hash.update(fs.readFileSync(path.join(dir, name)));
    hash.update("\0");
  }
  return hash.digest("hex").slice(0, 16);
}

// True when the helper of a state file runs this very script with this very code. A helper
// started before this check exists has neither field and counts as different.
export function isSameHelper(state, current = { script: SELF, code: codeIdentity() }) {
  if (!state || typeof state.script !== "string" || typeof state.code !== "string") return false;
  const norm = (p) => (process.platform === "win32" ? path.resolve(p).toLowerCase() : path.resolve(p));
  return norm(state.script) === norm(current.script) && state.code === current.code;
}

function readState(file) {
  try {
    const s = JSON.parse(fs.readFileSync(file, "utf8"));
    if (Number.isInteger(s.port) && s.port > 0 && typeof s.token === "string") return s;
  } catch {
    // missing or half written
  }
  return null;
}

function removeFile(file) {
  try {
    fs.unlinkSync(file);
  } catch {
    // already gone
  }
}

function urlOf(state) {
  return `http://127.0.0.1:${state.port}/?t=${state.token}`;
}

function delay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// One request to a running helper; resolves null when it does not answer in time.
function callHelper(state, method, urlPath) {
  return new Promise((resolve) => {
    const body = method === "POST" ? "{}" : undefined;
    const headers = { "x-akquise-token": state.token };
    if (body) {
      headers["content-type"] = "application/json";
      headers["content-length"] = Buffer.byteLength(body);
    }
    const req = http.request(
      { host: "127.0.0.1", port: state.port, method, path: urlPath, headers, agent: false },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("error", () => resolve(null));
        res.on("end", () => {
          try {
            resolve({ status: res.statusCode, json: JSON.parse(Buffer.concat(chunks).toString("utf8")) });
          } catch {
            resolve(null);
          }
        });
      }
    );
    req.setTimeout(PING_TIMEOUT_MS, () => req.destroy());
    req.on("error", () => resolve(null));
    req.end(body);
  });
}

async function answersPing(state) {
  const r = await callHelper(state, "GET", "/api/ping");
  return r !== null && r.status === 200 && r.json && r.json.ok === true;
}

function openBrowser(url) {
  if (process.env.AKQUISE_NO_BROWSER === "1") return;
  const [command, args] =
    process.platform === "win32"
      ? ["cmd", ["/c", "start", "", url]]
      : process.platform === "darwin"
        ? ["open", [url]]
        : ["xdg-open", [url]];
  try {
    const child = spawn(command, args, { detached: true, stdio: "ignore", windowsHide: true });
    child.on("error", () => {});
    child.unref();
  } catch {
    // no browser: the printed address still works
  }
}

function exitWith(line, code) {
  process.stdout.write(line + "\n", () => process.exit(code));
}

function lastLogMessage(projectDir) {
  try {
    const lines = fs.readFileSync(logPath(projectDir), "utf8").trim().split(/\r?\n/);
    return lines[lines.length - 1].replace(/^\S+\s+/, "") || null;
  } catch {
    return null;
  }
}

// Ends a helper through its normal shutdown and waits (at most STOP_WAIT_MS) until it has
// removed its state file. False when it did not accept the request.
async function stopHelper(state, file) {
  const r = await callHelper(state, "POST", "/api/beenden");
  if (!r || r.status !== 200) return false;
  const deadline = Date.now() + STOP_WAIT_MS;
  while (fs.existsSync(file) && Date.now() < deadline) await delay(POLL_MS);
  return true;
}

async function runStarter() {
  const projectDir = path.resolve(process.cwd());
  const file = statePath(projectDir);
  const known = readState(file);
  if (known && (await answersPing(known))) {
    if (isSameHelper(known)) {
      openBrowser(urlOf(known));
      return exitWith(TEXT.laeuft(urlOf(known)), 0);
    }
    // Older code or another plugin folder (update, code change): a fresh helper replaces it.
    await stopHelper(known, file);
  }
  if (known) removeFile(file); // stale, or the old helper did not finish in time

  let exitCode = null;
  const child = spawn(process.execPath, [SELF, "--dienst"], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
    cwd: projectDir,
  });
  child.on("error", () => (exitCode = 1));
  child.on("exit", (code) => (exitCode = code ?? 1));
  child.unref();

  const deadline = Date.now() + START_WAIT_MS;
  while (Date.now() < deadline) {
    await delay(POLL_MS);
    const state = readState(file);
    if (state && (await answersPing(state))) {
      openBrowser(urlOf(state));
      return exitWith(TEXT.laeuft(urlOf(state)), 0);
    }
    if (exitCode !== null && exitCode !== 0) {
      return exitWith(TEXT.startFehler(lastLogMessage(projectDir) ?? TEXT.dienstBeendet(exitCode)), 1);
    }
  }
  return exitWith(TEXT.startFehler(TEXT.keineAntwort), 1);
}

async function runStop() {
  const file = statePath(process.cwd());
  const state = readState(file);
  if (!state || !(await stopHelper(state, file))) {
    if (state) removeFile(file);
    return exitWith(TEXT.keineOberflaeche, 0);
  }
  return exitWith(TEXT.beendet, 0);
}

async function runService() {
  const projectDir = path.resolve(process.cwd());
  const file = statePath(projectDir);
  const code = codeIdentity(); // as close as possible to loading the code
  let srv = null;

  // Deletes the state file only while it is ours: a newer helper may have taken over.
  const removeOwnState = () => {
    const s = readState(file);
    if (s && s.pid === process.pid) removeFile(file);
  };
  // Every way out closes the server first: close() waits until Claude's process tree is
  // gone, an earlier process.exit would cut taskkill short (R19). Later calls are ignored.
  let exiting = false;
  const exitAfterClose = (code) => {
    if (exiting) return;
    exiting = true;
    const done = () => {
      removeOwnState();
      process.exit(code);
    };
    setTimeout(done, EXIT_WAIT_MS); // in case close() itself hangs
    if (srv) srv.close().then(done, done);
    else done();
  };
  const fail = (err) => {
    const message = String((err && err.message) || err).replace(/\s+/g, " ").trim();
    try {
      fs.appendFileSync(logPath(projectDir), `${new Date().toISOString()} ${message}\n`);
    } catch {
      // nowhere to report
    }
    exitAfterClose(1);
  };
  process.on("uncaughtException", fail);
  process.on("unhandledRejection", fail);
  const shutdown = () => exitAfterClose(0);

  srv = await startServer({ projectDir, onShutdown: shutdown });
  const state = { port: srv.port, token: srv.token, pid: process.pid, projectDir, script: SELF, code };
  const text = JSON.stringify(state);
  try {
    fs.writeFileSync(file, text, { flag: "wx", mode: 0o600 });
  } catch (err) {
    if (err.code !== "EEXIST") throw err;
    // Two starts at the same moment: the helper that wrote first stays, this one leaves.
    const other = readState(file);
    if (other && other.pid !== process.pid && (await answersPing(other))) {
      await srv.close();
      process.exit(0);
    }
    fs.writeFileSync(file, text, { mode: 0o600 });
  }
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

// Compare real paths: argv[1] may differ from import.meta.url in case or via links.
function isMain() {
  if (!process.argv[1]) return false;
  try {
    const a = fs.realpathSync(process.argv[1]);
    const b = fs.realpathSync(SELF);
    return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
  } catch {
    return false;
  }
}

if (isMain()) {
  const mode = process.argv[2];
  const reason = (err) => String((err && err.message) || err);
  if (mode === "--dienst") runService(); // failures go to the log (see runService)
  else if (mode === "--stop") runStop().catch((err) => exitWith(reason(err), 1));
  else runStarter().catch((err) => exitWith(TEXT.startFehler(reason(err)), 1));
}
