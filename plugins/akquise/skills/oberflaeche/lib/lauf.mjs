// Controls one headless Claude Code process at a time (`claude -p` with stream-json on
// stdin/stdout) and turns its output into events for the web page. Permission requests
// ("Freigaben") from the MCP tool wait here until the user decides in the browser.
import { execFile, spawn } from "node:child_process";
import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describeActivity, describeRequest } from "./klartext.mjs";
import { isValidContactId } from "./sicherheit.mjs";
import { parseStreamLine } from "./stream.mjs";

export const MODULE = Object.freeze({
  stand: "/akquise:start",
  profil: "/akquise:profil",
  "kunden-finden": "/akquise:kunden-finden",
  nachfassen: "/akquise:nachfassen",
  kundenprofil: "/akquise:kundenprofil",
});

// The plan's wording, then the page instead of slash or terminal commands (Task 11 M-7).
export const ANWEISUNG =
  "Du läufst in der Akquise-Oberfläche im Browser. Der Nutzer sieht kein Terminal, nur deine Texte und Knöpfe. Stellst du eine Frage mit festen Antwortmöglichkeiten (ja/nein, eine Auswahl, eine Nummer aus einer Liste), benutze dafür das Werkzeug AskUserQuestion mit 2 bis 4 Optionen. Offene Fragen stellst du als normalen Text." +
  " Der Nutzer arbeitet nur in dieser Seite. Verweise auf ihre Knöpfe Stand, Profil, Kunden finden, Nachfassen und Kundenprofil statt auf Befehle wie /akquise:start, und nenne ihm keine Befehle für das Terminal. Ein Kundenprofil öffnet er über den Link „Kundenprofil öffnen“ in der Übersicht der Seite, und die Übersicht aktualisiert sich von selbst." +
  " Stellst du mehrere offene Fragen auf einmal, nummeriere sie (1., 2., 3. …) und beginne jede Frage in einer eigenen Zeile: Die Seite zeigt dann zu jeder Frage ein eigenes Antwortfeld. Sein Profil sieht der Nutzer oben in der Übersicht unter „Profil“ (Knopf „Ansehen und ändern“), Hilfe findet er im Handbuch der Seite. Bei Auswahlfragen heißt das Feld für eine freie Antwort auf der Seite „Eigene Antwort“.";

const TEXT = {
  nichtGefunden: "Claude Code wurde nicht gefunden. Lässt es sich im Terminal mit claude starten?",
  unerwartet: "Claude wurde unerwartet beendet.",
  keinPlugin: "Das Akquise-Plugin ist nicht geladen. Ist es installiert?",
  abgebrochen: "Der Lauf wurde abgebrochen.",
  abgelehnt: "Der Nutzer hat abgelehnt.",
  keinLauf: "Kein Lauf aktiv.",
  nichtAngemeldet:
    "Claude konnte nicht arbeiten. Ist Claude Code angemeldet? Starte claude im Terminal und prüfe es mit /login.",
  schrittFehler: "Claude hat den Schritt mit einem Fehler beendet.",
};
const ENTSCHEIDUNGEN = ["erlauben", "ablehnen", "immer"];
const PLUGIN_COMMAND = "akquise:start";
const STDERR_KEEP = 2000;
// Settings for every Claude started from the page: reading .env files is blocked. Claude Code
// reads files in the project without asking, so an "ask" rule never showed a card (Johann,
// KL-15 review 12.12.). A file, not a JSON string, because a .cmd wrapper quotes every argument.
export const EINSTELLUNGEN_DATEI = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "claude-einstellungen.json"
);
const STDERR_SHOW = 500;
const KILL_WAIT_MS = 3000;

export function buildClaudeArgs({ mcpConfigPath, pluginDir }) {
  const args = [
    "-p",
    "--input-format", "stream-json",
    "--output-format", "stream-json",
    "--verbose",
    "--mcp-config", mcpConfigPath,
    "--permission-prompt-tool", "mcp__akquise_ui__freigabe",
    // Fixed, so a user setting like defaultMode "auto" or "bypassPermissions" cannot skip the
    // cards for commands, files elsewhere and unknown tools (Andreas, KL-15 review 12.12.).
    "--permission-mode", "default",
    "--settings", EINSTELLUNGEN_DATEI,
    "--append-system-prompt", ANWEISUNG,
  ];
  if (pluginDir) args.push("--plugin-dir", pluginDir);
  return args;
}

function isFile(p) {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

// Same search as `where claude` (PATH order, runnable extensions only), but done in Node:
// `where` prints paths in the OEM code page, so a user folder like C:\Users\Jürgen breaks.
function findOnWindowsPath(env) {
  const dirs = String(env.PATH ?? env.Path ?? "").split(path.delimiter);
  for (const raw of dirs) {
    const dir = raw.trim().replace(/^"(.*)"$/, "$1");
    if (!dir) continue;
    for (const ext of [".exe", ".cmd", ".bat"]) {
      const full = path.join(dir, "claude" + ext);
      if (isFile(full)) return full;
    }
  }
  return null;
}

export function resolveClaudeCommand(env = process.env) {
  if (env.AKQUISE_CLAUDE_CMD) {
    const [command, ...argsPrefix] = JSON.parse(env.AKQUISE_CLAUDE_CMD);
    return { command: String(command), argsPrefix: argsPrefix.map(String), shell: false };
  }
  if (process.platform === "win32") {
    // Not found: spawning "claude" fails with ENOENT and the page says so in plain words.
    const found = findOnWindowsPath(env) ?? "claude";
    return { command: found, argsPrefix: [], shell: /\.(cmd|bat)$/i.test(found) };
  }
  return { command: "claude", argsPrefix: [], shell: false };
}

export class Lauf extends EventEmitter {
  #projectDir;
  #pluginRoot;
  #mcpConfigPath;
  #claude;
  #idleMs;
  #needsPluginDir = false; // learned once per Lauf object: the plugin is not installed
  #seq = 0;
  #events = []; // events of the current or most recent run
  #run = null; // { modul, firstMessage, busy, hadTurn } while a run is active
  #finishing = false; // between the end of a run and its "ende" event
  #proc = null; // the one process whose output counts
  #freigaben = new Map(); // id -> { toolName, input, resolve }
  #idleTimer = null;
  #kills = new Set(); // promises of processes still being stopped

  constructor({ projectDir, pluginRoot, mcpConfigPath, claude = resolveClaudeCommand(), idleMs = 1_800_000 }) {
    super();
    this.#projectDir = projectDir;
    this.#pluginRoot = pluginRoot;
    this.#mcpConfigPath = mcpConfigPath;
    this.#claude = claude;
    this.#idleMs = idleMs;
  }

  start(modul, kontaktId) {
    if (this.#run || this.#finishing) throw new Error("lauf-aktiv");
    if (typeof modul !== "string" || !Object.hasOwn(MODULE, modul)) throw new Error("modul-unbekannt");
    let firstMessage = MODULE[modul];
    if (modul === "kundenprofil") {
      const known =
        isValidContactId(kontaktId) &&
        isFile(path.join(this.#projectDir, "akquise", "kontakte", `${kontaktId}.json`));
      if (!known) throw new Error("kontakt-ungueltig");
      firstMessage += ` ${kontaktId}`;
    }
    this.#events = [];
    this.#run = { modul, firstMessage, busy: true, hadTurn: false };
    this.#emit("start", { modul });
    this.#spawn(this.#needsPluginDir);
  }

  send(text) {
    if (!this.#run || this.#run.busy || !this.#proc) throw new Error("nicht-bereit");
    this.#run.busy = true;
    this.#emit("nachricht", { text });
    this.#write(this.#proc, text);
  }

  // The run ends right away (as before); the returned promise settles once every Claude
  // process being stopped is gone, so a caller about to exit does not cut the kill short.
  // Without a grund: "beendet" when Claude waited for the user (the page then offers
  // "Lauf beenden"), else "abgebrochen". Decided here, so a reload shows the same line.
  abort(grund) {
    if (grund === undefined) {
      const waiting = this.#run !== null && !this.#run.busy && this.#freigaben.size === 0;
      grund = waiting ? "beendet" : "abgebrochen";
    }
    this.#finish(grund);
    return Promise.all([...this.#kills]).then(() => {});
  }

  requestPermission({ tool_name, input } = {}) {
    if (!this.#run) return Promise.resolve({ behavior: "deny", message: TEXT.keinLauf });
    const inp = input && typeof input === "object" && !Array.isArray(input) ? input : {};
    const info = describeRequest(tool_name, inp, this.#projectDir, { pluginRoot: this.#pluginRoot });
    // What the tool needs for its work anyway (reading in the project, the web, its own files
    // in akquise/, its own Handyansicht script, reading the mailbox) passes without a card:
    // decision 2 of the live test 10.12. (O2). Drafts, commands, files elsewhere, sending and
    // unknown tools still ask. No event: the tool_use line already produced the "taetigkeit" (R14).
    if (info.immerAnbieten) return Promise.resolve({ behavior: "allow", updatedInput: inp });
    const id = crypto.randomUUID();
    // "art" is the event type, so the kind of request travels as "freigabeArt".
    const daten = {
      id,
      freigabeArt: info.art,
      titel: info.titel,
      zeilen: info.zeilen,
      immerAnbieten: info.immerAnbieten,
    };
    if (info.warnung) daten.warnung = info.warnung;
    if (tool_name === "AskUserQuestion") daten.fragen = Array.isArray(inp.questions) ? inp.questions : [];
    return new Promise((resolve) => {
      this.#freigaben.set(id, { toolName: tool_name, input: inp, resolve });
      this.#emit("freigabe", daten);
    });
  }

  decide(id, { entscheidung, antworten } = {}) {
    const f = this.#freigaben.get(id);
    if (!f) throw new Error("freigabe-unbekannt");
    if (!ENTSCHEIDUNGEN.includes(entscheidung)) throw new Error("entscheidung-unbekannt");
    this.#freigaben.delete(id);
    // "immer" from a page opened before O2 counts as "erlauben": every card is decided once.
    let answer;
    if (entscheidung === "ablehnen") {
      answer = { behavior: "deny", message: TEXT.abgelehnt };
    } else {
      const updatedInput = f.toolName === "AskUserQuestion" ? { ...f.input, answers: antworten } : f.input;
      answer = { behavior: "allow", updatedInput };
    }
    f.resolve(answer);
    // An answered question keeps its answer for a reload or a second tab.
    const isAnswer = f.toolName === "AskUserQuestion" && answer.behavior === "allow" && antworten !== undefined;
    this.#emit("freigabe-erledigt", isAnswer ? { id, entscheidung, antworten } : { id, entscheidung });
  }

  snapshot() {
    return {
      aktiv: this.#run !== null,
      modul: this.#run ? this.#run.modul : null,
      wartetAufNutzer: this.#run !== null && !this.#run.busy,
      ereignisse: [...this.#events],
      offeneFreigaben: [...this.#freigaben.keys()],
    };
  }

  #emit(art, daten = {}) {
    const ereignis = { seq: ++this.#seq, art, ...daten };
    this.#events.push(ereignis);
    // Every event counts as activity (ruling R4); the timer only runs during a run.
    clearTimeout(this.#idleTimer);
    this.#idleTimer = null;
    if (this.#run) {
      this.#idleTimer = setTimeout(() => this.abort("zeit"), this.#idleMs);
      this.#idleTimer.unref();
    }
    this.emit("ereignis", ereignis);
  }

  #spawn(withPluginDir) {
    const args = [
      ...this.#claude.argsPrefix,
      ...buildClaudeArgs({
        mcpConfigPath: this.#mcpConfigPath,
        pluginDir: withPluginDir ? this.#pluginRoot : undefined,
      }),
    ];
    const options = {
      cwd: this.#projectDir,
      env: { ...process.env, MCP_TOOL_TIMEOUT: "86400000" },
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    };
    let child;
    try {
      // A .cmd needs cmd.exe; one pre-quoted command line avoids Node's DEP0190 warning.
      child = this.#claude.shell
        ? spawn([this.#claude.command, ...args].map((a) => `"${a}"`).join(" "), { ...options, shell: true })
        : spawn(this.#claude.command, args, options);
    } catch (err) {
      this.#finish("fehler", spawnErrorText(err));
      return;
    }
    const proc = { child, withPluginDir, out: "", stderrTail: "", initSeen: false, handled: false };
    this.#proc = proc;
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => this.#onStdout(proc, chunk));
    child.stderr.on("data", (chunk) => {
      proc.stderrTail = (proc.stderrTail + chunk).slice(-STDERR_KEEP);
    });
    child.stdin.on("error", () => {}); // EPIPE once the process is gone; "close" reports the end
    child.on("error", (err) => this.#onProcessEnd(proc, err));
    child.on("close", () => this.#onProcessEnd(proc, null));
    this.#write(proc, this.#run.firstMessage);
  }

  #write(proc, text) {
    const line = JSON.stringify({
      type: "user",
      message: { role: "user", content: text },
      parent_tool_use_id: null,
    });
    proc.child.stdin.write(line + "\n");
  }

  #onStdout(proc, chunk) {
    if (proc !== this.#proc) return;
    proc.out += chunk;
    let i;
    while ((i = proc.out.indexOf("\n")) >= 0) {
      const line = proc.out.slice(0, i);
      proc.out = proc.out.slice(i + 1);
      this.#onLine(proc, line);
      if (proc !== this.#proc) return; // restarted or ended: the rest is discarded
    }
  }

  #onLine(proc, line) {
    for (const raw of parseStreamLine(line)) {
      if (proc !== this.#proc) return;
      if (raw.art === "init") this.#onInit(proc, raw);
      else if (raw.art === "text") this.#emit("text", { text: raw.text });
      else if (raw.art === "werkzeug") {
        // The question card shows AskUserQuestion; no extra line for it (R14).
        if (raw.name === "AskUserQuestion") continue;
        this.#emit("taetigkeit", { kurz: describeActivity(raw.name, raw.input, this.#projectDir) });
      } else if (raw.art === "werkzeug-fehler") {
        // The user's own "Ablehnen" comes back as a failed tool: no error for the page.
        if (raw.text.includes(TEXT.abgelehnt)) this.#emit("abgelehnt");
        else this.#emit("werkzeug-fehler", { text: raw.text });
      } else if (raw.art === "bereit") this.#onBereit(raw);
    }
  }

  // A failed first turn means Claude cannot work at all (often: not logged in), so the
  // run ends; a failed later turn is reported and the user may try again (R16).
  #onBereit(raw) {
    const run = this.#run;
    const firstTurn = !run.hadTurn;
    run.hadTurn = true;
    if (!raw.ok && firstTurn) {
      this.#finish("fehler", raw.text ? `${TEXT.nichtAngemeldet}\n${raw.text}` : TEXT.nichtAngemeldet);
      return;
    }
    run.busy = false;
    if (!raw.ok) this.#emit("fehler", { text: raw.text || TEXT.schrittFehler });
    this.#emit("bereit", { ok: raw.ok });
  }

  #onInit(proc, raw) {
    if (proc.initSeen) return;
    proc.initSeen = true;
    if (raw.slashCommands.includes(PLUGIN_COMMAND)) return;
    if (!proc.withPluginDir) {
      // Plugin not installed: start the same run again with --plugin-dir, silently.
      this.#needsPluginDir = true;
      this.#kill(proc);
      this.#spawn(true);
      return;
    }
    this.#finish("fehler", TEXT.keinPlugin);
  }

  #onProcessEnd(proc, err) {
    if (proc.handled) return; // "error" and "close" may both arrive
    proc.handled = true;
    if (proc !== this.#proc) return; // ended on purpose
    if (!err && proc.out) {
      const last = proc.out;
      proc.out = "";
      this.#onLine(proc, last);
      if (proc !== this.#proc) return;
    }
    let text;
    if (err) {
      text = spawnErrorText(err);
    } else {
      const tail = proc.stderrTail.trim().slice(-STDERR_SHOW).trim();
      text = tail ? `${TEXT.unerwartet}\n${tail}` : TEXT.unerwartet;
    }
    this.#finish("fehler", text);
  }

  // Ends the active run exactly once. Open Freigaben are denied and the process is killed
  // before any event goes out, so a throwing listener cannot leave Claude waiting; until
  // "ende" is out, start() still counts the run as active.
  #finish(grund, fehlerText) {
    if (!this.#run) return;
    this.#run = null;
    const proc = this.#proc;
    this.#proc = null; // its remaining output and its exit no longer count
    const open = [...this.#freigaben];
    this.#freigaben.clear();
    for (const [, f] of open) f.resolve({ behavior: "deny", message: TEXT.abgebrochen });
    if (proc) this.#kill(proc);
    this.#finishing = true;
    try {
      if (fehlerText) this.#emit("fehler", { text: fehlerText });
      for (const [id] of open) this.#emit("freigabe-erledigt", { id, entscheidung: "abgebrochen" });
      this.#emit("ende", { grund });
    } finally {
      this.#finishing = false;
    }
  }

  #kill(proc) {
    if (this.#proc === proc) this.#proc = null;
    const { child } = proc;
    child.stdin.end();
    if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
    // Done when the child has closed and, on Windows, taskkill /T has been through the
    // whole tree (Claude's tools are not in Node's job object); at most KILL_WAIT_MS.
    const waits = [new Promise((resolve) => child.once("close", resolve))];
    if (process.platform === "win32") {
      waits.push(
        new Promise((resolve) => {
          execFile("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true }, () => resolve());
        })
      );
    } else {
      child.kill("SIGTERM");
    }
    let timer;
    const cap = new Promise((resolve) => (timer = setTimeout(resolve, KILL_WAIT_MS)));
    const done = Promise.race([Promise.all(waits), cap]).then(() => {
      clearTimeout(timer);
      this.#kills.delete(done);
    });
    this.#kills.add(done);
  }
}

function spawnErrorText(err) {
  if (err && err.code === "ENOENT") return TEXT.nichtGefunden;
  return `${TEXT.unerwartet}\n${String((err && err.message) || err).slice(0, STDERR_SHOW)}`;
}
