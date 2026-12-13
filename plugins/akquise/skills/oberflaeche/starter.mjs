// Starter for the desktop shortcut "Akquise (<Ordner>)". The web UI copies this file to
// ~/.akquise/oberflaeche-start.mjs; the shortcut runs it with the Akquise folder as working
// folder. It finds the plugin's server.mjs (also after a plugin update moved the plugin to a
// new folder), starts the UI there and opens the browser. Claude Code itself is not opened:
// the UI starts Claude in the background when a module runs.
// Problems show up as a small message window, because the shortcut has no visible console.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SELF = fileURLToPath(import.meta.url);
const PLUGIN_FILE = "plugin-ordner.txt"; // next to this file: plugin folder at shortcut creation
const SERVER = ["skills", "oberflaeche", "server.mjs"];

const TEXT = {
  keinPlugin:
    "Das Akquise-Plugin wurde nicht gefunden. Ist es noch installiert? Öffne Claude Code im Akquise-Ordner und gib /akquise:oberflaeche ein. Dort kannst du die Verknüpfung neu anlegen.",
  keinOrdner: (dir) => `Den Akquise-Ordner gibt es nicht mehr: ${dir}`,
  fehler: "Die Akquise-Oberfläche ließ sich nicht starten.",
};

function isFile(p) {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

function serverIn(root) {
  return typeof root === "string" && root ? path.join(root, ...SERVER) : null;
}

// An update leaves the old plugin folder behind with a marker file before it is deleted.
function isOrphaned(root) {
  return fs.existsSync(path.join(root, ".orphaned_at"));
}

// Plugin folders Claude Code knows for "akquise@<marketplace>", user scope first.
export function installedPluginRoots(configDir) {
  let data;
  try {
    data = JSON.parse(fs.readFileSync(path.join(configDir, "plugins", "installed_plugins.json"), "utf8"));
  } catch {
    return [];
  }
  const plugins = data && typeof data === "object" && data.plugins && typeof data.plugins === "object" ? data.plugins : {};
  const roots = [];
  for (const [key, entries] of Object.entries(plugins)) {
    if (!key.startsWith("akquise@") || !Array.isArray(entries)) continue;
    const sorted = entries
      .filter((e) => e && typeof e.installPath === "string")
      .sort((a, b) => (a.scope === "user" ? 0 : 1) - (b.scope === "user" ? 0 : 1));
    for (const e of sorted) roots.push(e.installPath);
  }
  return roots;
}

// Order: the folder known when the shortcut was made (a development checkout or the
// installed version), unless an update has replaced it; then what Claude Code has installed
// now; then the old folder anyway, as long as it still exists.
export function findServer({ recorded = null, configDir = path.join(os.homedir(), ".claude") } = {}) {
  const fresh = recorded && isFile(serverIn(recorded)) && !isOrphaned(recorded) ? [recorded] : [];
  for (const root of [...fresh, ...installedPluginRoots(configDir), recorded]) {
    const server = serverIn(root);
    if (server && isFile(server)) return server;
  }
  return null;
}

function readRecorded() {
  try {
    return fs.readFileSync(path.join(path.dirname(SELF), PLUGIN_FILE), "utf8").trim() || null;
  } catch {
    return null;
  }
}

function showMessage(text) {
  const env = { ...process.env, AKQUISE_MELDUNG: text };
  if (process.platform === "win32") {
    spawnSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show($env:AKQUISE_MELDUNG, 'Akquise') | Out-Null",
      ],
      { env, windowsHide: true }
    );
  } else if (process.platform === "darwin") {
    spawnSync("osascript", ["-e", 'display dialog (system attribute "AKQUISE_MELDUNG") with title "Akquise" buttons {"OK"} default button 1'], { env });
  }
  process.stderr.write(text + "\n");
}

function main() {
  const projectDir = process.cwd();
  if (!fs.existsSync(projectDir)) return showMessage(TEXT.keinOrdner(projectDir));
  const configDir = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude");
  const server = findServer({ recorded: readRecorded(), configDir });
  if (!server) return showMessage(TEXT.keinPlugin);
  const r = spawnSync(process.execPath, [server], { cwd: projectDir, encoding: "utf8", windowsHide: true });
  if (r.status !== 0) {
    const detail = `${r.stdout || ""}${r.stderr || ""}`.trim() || (r.error && r.error.message) || "";
    showMessage(detail ? `${TEXT.fehler}\n\n${detail}` : TEXT.fehler);
    process.exitCode = 1;
  }
}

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

if (isMain()) main();
