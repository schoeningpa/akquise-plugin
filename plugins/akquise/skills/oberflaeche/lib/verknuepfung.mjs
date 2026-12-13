// Desktop shortcut "Akquise (<Ordner>)": starts the web UI for this Akquise folder with a
// double click, without opening Claude Code. Windows gets a .lnk (made by PowerShell through
// WScript.Shell, no extra software), the Mac a .command file. Both run the starter that this
// module copies to ~/.akquise/ (see ../starter.mjs).
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const STARTER_NAME = "oberflaeche-start.mjs";
const PLUGIN_FILE = "plugin-ordner.txt";
const LISTE = "verknuepfungen.json";
const PS_TIMEOUT_MS = 20000;

export const TEXT = {
  nichtUnterstuetzt: "Eine Verknüpfung auf dem Desktop gibt es nur unter Windows und auf dem Mac.",
  fehlgeschlagen: "Die Verknüpfung ließ sich nicht anlegen.",
};

export function starterDir(home = os.homedir()) {
  return path.join(home, ".akquise");
}

// "Akquise (akquise-sps)": the folder name tells several Akquise folders apart. Characters
// Windows or the Mac do not allow in file names are left out.
export function shortcutName(projectDir) {
  const base = path.basename(path.resolve(projectDir)).replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").trim();
  return base ? `Akquise (${base})` : "Akquise";
}

function key(projectDir) {
  const p = path.resolve(projectDir);
  return process.platform === "win32" ? p.toLowerCase() : p;
}

function readListe(dir) {
  try {
    const data = JSON.parse(fs.readFileSync(path.join(dir, LISTE), "utf8"));
    return data && typeof data === "object" && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

// The shortcut made earlier for this folder, if it is still there (null otherwise).
export function findShortcut(projectDir, home = os.homedir()) {
  const file = readListe(starterDir(home))[key(projectDir)];
  return typeof file === "string" && fs.existsSync(file) ? file : null;
}

// Copies the starter next to a note of the plugin folder, so a shortcut keeps working when
// the plugin folder of this version disappears after an update (the starter looks it up).
export function installStarter({ pluginRoot, starterSource, home = os.homedir() }) {
  const dir = starterDir(home);
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, STARTER_NAME);
  fs.writeFileSync(target, fs.readFileSync(starterSource));
  fs.writeFileSync(path.join(dir, PLUGIN_FILE), path.resolve(pluginRoot) + "\n");
  return target;
}

// The Mac file: a shell script that Finder opens in Terminal on a double click.
export function commandFileText({ projectDir, nodePath, starter }) {
  const q = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
  return [
    "#!/bin/sh",
    "# Startet die Akquise-Oberfläche für diesen Ordner. Das Fenster darfst du danach schließen.",
    `cd ${q(projectDir)} || exit 1`,
    `exec ${q(nodePath)} ${q(starter)}`,
    "",
  ].join("\n");
}

// PowerShell gets every value through environment variables, so no path is ever parsed as
// code (folder names may hold quotes, $ or umlauts). The desktop folder is the real one,
// also when OneDrive has moved it.
export const PS_SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8",
  "$desktop = [Environment]::GetFolderPath('Desktop')",
  "$file = Join-Path $desktop ($env:AKQUISE_LNK_NAME + '.lnk')",
  "$link = (New-Object -ComObject WScript.Shell).CreateShortcut($file)",
  "$link.TargetPath = $env:AKQUISE_LNK_NODE",
  "$link.Arguments = '\"' + $env:AKQUISE_LNK_STARTER + '\"'",
  "$link.WorkingDirectory = $env:AKQUISE_LNK_DIR",
  "$link.WindowStyle = 7",
  "$link.Description = 'Akquise-Oberfläche starten'",
  "if ($env:AKQUISE_LNK_ICON) { $link.IconLocation = $env:AKQUISE_LNK_ICON + ',0' }",
  "$link.Save()",
  "Write-Output $file",
].join("; ");

function runPowerShell(env) {
  return new Promise((resolve, reject) => {
    execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", PS_SCRIPT],
      { env: { ...process.env, ...env }, windowsHide: true, timeout: PS_TIMEOUT_MS, encoding: "utf8" },
      (err, stdout, stderr) => {
        if (err) reject(new Error(String(stderr || err.message).trim()));
        else resolve(String(stdout).trim().split(/\r?\n/).pop());
      }
    );
  });
}

// Creates (or renews) the shortcut for projectDir and returns { name, datei }.
export async function createShortcut({
  projectDir,
  pluginRoot,
  starterSource,
  iconFile = null,
  nodePath = process.execPath,
  platform = process.platform,
  home = os.homedir(),
  powershell = runPowerShell,
}) {
  if (platform !== "win32" && platform !== "darwin") throw new Error(TEXT.nichtUnterstuetzt);
  const starter = installStarter({ pluginRoot, starterSource, home });
  const name = shortcutName(projectDir);
  let datei;
  if (platform === "win32") {
    let icon = null;
    if (iconFile && fs.existsSync(iconFile)) {
      icon = path.join(starterDir(home), "akquise.ico");
      fs.writeFileSync(icon, fs.readFileSync(iconFile));
    }
    datei = await powershell({
      AKQUISE_LNK_NAME: name,
      AKQUISE_LNK_NODE: nodePath,
      AKQUISE_LNK_STARTER: starter,
      AKQUISE_LNK_DIR: path.resolve(projectDir),
      AKQUISE_LNK_ICON: icon ?? "",
    });
    if (!datei || !fs.existsSync(datei)) throw new Error(TEXT.fehlgeschlagen);
  } else {
    datei = path.join(home, "Desktop", `${name}.command`);
    fs.mkdirSync(path.dirname(datei), { recursive: true });
    fs.writeFileSync(datei, commandFileText({ projectDir: path.resolve(projectDir), nodePath, starter }), { mode: 0o755 });
    fs.chmodSync(datei, 0o755);
  }
  const dir = starterDir(home);
  const liste = readListe(dir);
  liste[key(projectDir)] = datei;
  fs.writeFileSync(path.join(dir, LISTE), JSON.stringify(liste, null, 2));
  return { name, datei };
}
