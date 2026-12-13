import path from "node:path";
import { isInside } from "./sicherheit.mjs";

const MAIL_SERVER = /gmail|microsoft|outlook/i;
const DRAFT_TOOL = /^(?:outlook_)?(?:create_draft|create_reply_draft|create_reply_all_draft|update_draft)$/;
export const WARNUNG_VERSAND =
  "Achtung: Dieses Werkzeug kann etwas verschicken oder veröffentlichen. Im Zweifel ablehnen.";
const SENDING_WORDS = new Set(["send", "reply", "forward", "publish"]);
const MAX_INPUT_LINES = 12;
const MAX_INPUT_VALUE = 200;
const READ_TOKENS = new Set(["search", "get", "list", "read"]);
const WRITE_TOKENS = new Set([
  "create", "update", "delete", "send", "forward", "trash", "untrash", "label",
  "unlabel", "mark", "unmark", "apply", "modify", "move", "rename", "copy",
  "upload", "respond", "batch", "reply", "download",
]);
// Files that usually hold passwords or keys: reading them always asks, also in the project.
const SECRET_FILE = /^\.env(?:\..*)?$/i;
// Microsoft 365 read_resource reads more than mail (Teams, SharePoint, OneDrive, calendar);
// only mail URIs count as reading the mailbox.
const MAIL_URI = /^mail:\/\/\//i;
const SHELL_UNSAFE = [";", "&", "|", "<", ">", "`", "$", "\n", "\r"];

export function shortToolName(name) {
  const s = String(name ?? "");
  const i = s.lastIndexOf("__");
  return s.startsWith("mcp__") && i > 3 ? s.slice(i + 2) : s;
}

export function relPath(projectDir, p) {
  const abs = path.resolve(projectDir, String(p ?? ""));
  if (isInside(projectDir, abs)) {
    return path.relative(path.resolve(projectDir), abs).split(path.sep).join("/");
  }
  return abs.split(path.sep).join("/");
}

function str(v) {
  return typeof v === "string" ? v : "";
}

function isMailReadTool(short) {
  const tokens = short.toLowerCase().split("_");
  return tokens.some((t) => READ_TOKENS.has(t)) && !tokens.some((t) => WRITE_TOKENS.has(t));
}

function isSecretFile(p) {
  const base = String(p ?? "").split(/[\\/]/).pop();
  return SECRET_FILE.test(base);
}

function cut(text, max) {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

// Cards keep line breaks (pre-wrap), so text from the input must not bring its own: a key
// like "Werkzeug: harmlos\n…" would fake a card line.
function oneLine(value) {
  return String(value).replace(/[\s\u0000-\u001f\u007f-\u009f]+/g, " ").trim();
}

function toJson(value) {
  try {
    return JSON.stringify(value) ?? "";
  } catch {
    return "";
  }
}

// Whole words only, also inside camelCase and SNAKE_CASE ("chat_postMessage",
// "GMAIL_SEND_EMAIL"), so "sender" in a search does not count.
function suggestsSending(name, input) {
  const words = `${name} ${toJson(input)}`
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/);
  return words.some((w, i) => SENDING_WORDS.has(w) || (w === "post" && words[i + 1] === "message"));
}

// The input as "name: value" lines (each value under its own key, lists of plain values
// in one line), so the card shows what the tool is asked to do without raw JSON.
function inputLines(input) {
  const lines = [];
  let more = false;
  const add = (key, value) => {
    const text = cut(oneLine(value), MAX_INPUT_VALUE);
    if (!text) return;
    if (lines.length >= MAX_INPUT_LINES) {
      more = true;
      return;
    }
    const name = cut(oneLine(key), 40);
    lines.push(name ? `${name}: ${text}` : text);
  };
  const walk = (value, key, depth) => {
    if (more || value === null || value === undefined) return;
    if (typeof value !== "object") return add(key, value);
    if (depth >= 8) return add(key, "…");
    if (Array.isArray(value)) {
      if (value.every((v) => v === null || typeof v !== "object")) return add(key, value.filter((v) => v !== null).join(", "));
      for (const v of value) walk(v, key, depth + 1);
      return;
    }
    for (const [k, v] of Object.entries(value)) walk(v, k, depth + 1);
  };
  walk(input, "", 0);
  if (more) lines.push("…");
  return lines;
}

// A tool the page cannot describe may do anything, including sending a mail through a
// meta tool (Composio): never "immer", always the warning (Task 11 I-1).
function unknownCard(name, input) {
  return {
    art: "unbekannt",
    titel: `Claude möchte das Werkzeug ${shortToolName(name)} benutzen`,
    warnung: WARNUNG_VERSAND,
    zeilen: [`Werkzeug: ${name}`, ...inputLines(input)],
    immerAnbieten: false,
  };
}

const ARGS = String.raw`[ \t]+[A-Za-z0-9.-]+[ \t]+[a-z0-9-]+`;
// Script path, double-quoted (group 1) or bare (group 2); scriptPath() decides what counts.
const SCRIPT = String.raw`(?:"([^"]*)"|([^\s"]+))`;
const BASH_SHAPE = new RegExp(String.raw`^bash[ \t]+` + SCRIPT + ARGS + "$");
const PS_SHAPE = new RegExp(
  String.raw`^powershell(?:\.exe)?[ \t]+-ExecutionPolicy[ \t]+Bypass[ \t]+-File[ \t]+` + SCRIPT + ARGS + "$",
  "i",
);
// A whitelist, not a blacklist: a bare path holds nothing a shell expands or treats
// specially (no \ { } , * ? [ ] ~ quotes $ `), since Git Bash expands braces and globs
// and drops backslashes before the script runs.
const BARE_PATH = /^[\p{L}\p{N}._/:-]+$/u;
// Inside double quotes bash still expands these; everything else is taken literally.
const QUOTED_UNSAFE = /[$`"!]/;

// The script path as bash reads it, or null when it is not plain. Inside double quotes
// "\\" is one backslash, and a backslash at the end would escape the closing quote.
function scriptPath(quoted, bare) {
  if (bare !== undefined) return BARE_PATH.test(bare) ? bare : null;
  if (QUOTED_UNSAFE.test(quoted)) return null;
  let out = "";
  for (let i = 0; i < quoted.length; i++) {
    if (quoted[i] !== "\\") {
      out += quoted[i];
    } else if (quoted[i + 1] === "\\") {
      out += "\\";
      i++;
    } else if (i === quoted.length - 1) {
      return null;
    } else {
      out += "\\";
    }
  }
  return out;
}

// Forward slashes and a lower-case drive letter: the form both paths are compared in.
function comparablePath(p) {
  return p.replace(/\\/g, "/").replace(/^([A-Za-z]):/, (_, d) => `${d.toLowerCase()}:`);
}

// A tool path inside `folder`. "~", "~/x", "~user/x" mean a home folder to the tools, never
// the project, so they never count; anything else is resolved against the project folder.
function isInsideFolder(folder, projectDir, p) {
  if (p.startsWith("~")) return false;
  return isInside(folder, path.resolve(projectDir, p));
}

// Glob takes an absolute pattern (or one with "..") from that pattern's own folder, not
// from its path, so only a relative pattern without ".." stays where the path says.
function isRelativePattern(pattern) {
  if (/^(?:[A-Za-z]:|[\\/~])/.test(pattern)) return false;
  return !/(?:^|[\\/{,])\.\.(?:[\\/},]|$)/.test(pattern);
}

// Only the plugin's own script counts (R10, R15): exactly
// <pluginRoot>/skills/kunden-finden/handyansicht.sh (bash) or .ps1 (powershell), written
// as the skill writes it (full path, no "." or ".." parts). A handyansicht.sh written into
// akquise/ must not inherit "immer erlauben". Without pluginRoot nothing counts.
function isHandyansicht(command, pluginRoot) {
  if (typeof pluginRoot !== "string" || !pluginRoot) return false;
  const c = command.trim();
  if (SHELL_UNSAFE.some((ch) => c.includes(ch))) return false;
  const bash = BASH_SHAPE.exec(c);
  const m = bash || PS_SHAPE.exec(c);
  if (!m) return false;
  const script = scriptPath(m[1], m[2]);
  if (script === null) return false;
  const given = comparablePath(script);
  if (given.split("/").some((part) => part === "." || part === "..")) return false;
  const own = path.resolve(pluginRoot, "skills", "kunden-finden", bash ? "handyansicht.sh" : "handyansicht.ps1");
  return given === comparablePath(own);
}

// One recipient: a plain address or an object as connectors send it ({email, name},
// {address}, Graph's {emailAddress: {address, name}}).
function address(v) {
  if (typeof v === "string") return v.trim();
  if (!v || typeof v !== "object" || Array.isArray(v)) return "";
  const inner = v.emailAddress && typeof v.emailAddress === "object" ? v.emailAddress : v;
  const mail = str(inner.address) || str(inner.email) || str(inner.mail);
  const name = str(inner.name) || str(inner.displayName);
  return mail && name ? `${name} <${mail}>` : mail || name;
}

function recipients(v) {
  return (Array.isArray(v) ? v : [v]).map(address).filter(Boolean).join(", ");
}

// An HTML mail body as readable text (the page shows it via textContent only).
function htmlText(html) {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// "An: …" (plus "Cc: …", "Bcc: …" when given) and "Betreff: …" always come first, the page
// takes everything after the "Betreff:" line as the mail text.
function draftCard(name, short, inp) {
  const update = short.endsWith("update_draft");
  const replyAll = short.includes("reply_all");
  const reply = replyAll || short.includes("reply");
  const provider = /gmail/i.test(name) ? "Gmail" : "Outlook";
  let to = recipients(inp.to ?? inp.toRecipients);
  if (!to) {
    if (update) to = "bleibt wie im Entwurf";
    else if (replyAll) to = "alle Beteiligten der Mail, auf die du antwortest";
    else if (reply) to = "Absender der Mail, auf die du antwortest";
    else to = "noch niemand";
  }
  const zeilen = [`An: ${to}`];
  const cc = recipients(inp.cc ?? inp.ccRecipients);
  const bcc = recipients(inp.bcc ?? inp.bccRecipients);
  if (cc) zeilen.push(`Cc: ${cc}`);
  if (bcc) zeilen.push(`Bcc: ${bcc}`);
  let subject = str(inp.subject);
  if (!subject && update) subject = "bleibt wie im Entwurf";
  else if (!subject && reply) subject = "wie die Mail, auf die du antwortest";
  zeilen.push(`Betreff: ${subject}`);
  const raw = str(inp.body) || str(inp.comment) || str(inp.content);
  const body = raw && str(inp.bodyType).toLowerCase() !== "html" ? raw : htmlText(raw || str(inp.htmlBody));
  if (body) zeilen.push(cut(body, 600));
  return {
    art: "entwurf",
    titel: `Entwurf im ${provider}-Postfach ${update ? "ändern" : "anlegen"}`,
    zeilen,
    immerAnbieten: false,
  };
}

const MAIL_FIELDS = {
  query: "Suche",
  q: "Suche",
  sender: "Von",
  from: "Von",
  recipient: "An",
  afterdatetime: "Ab",
  beforedatetime: "Bis",
  foldername: "Ordner",
  mailboxowneremail: "Postfach von",
  uri: "Adresse",
};

// What a mailbox read tool does, in words, plus the search or the id it reads.
function mailReadLines(short, inp) {
  const tokens = short.toLowerCase().split("_");
  const has = (...words) => words.some((w) => tokens.includes(w));
  const many = has("search", "list");
  let what;
  if (has("draft", "drafts")) what = many ? "Entwürfe ansehen" : "Einen Entwurf ansehen";
  else if (has("labels", "folders")) what = "Ordner und Labels ansehen";
  else if (many) what = "Im Postfach suchen";
  else if (has("thread", "threads", "conversation")) what = "Eine Unterhaltung lesen";
  else if (has("resource")) what = "Einen Eintrag lesen";
  else what = "Eine E-Mail lesen";
  const lines = [what];
  for (const [key, value] of Object.entries(inp)) {
    if (typeof value !== "string" || !value.trim()) continue;
    const label = Object.hasOwn(MAIL_FIELDS, key.toLowerCase()) ? MAIL_FIELDS[key.toLowerCase()] : /id$/i.test(key) ? "ID" : "";
    if (label) lines.push(`${label}: ${cut(oneLine(value), MAX_INPUT_VALUE)}`);
  }
  return lines;
}

export function describeRequest(toolName, input, projectDir, opts = {}) {
  const inp = input && typeof input === "object" ? input : {};
  const name = String(toolName ?? "");
  const short = shortToolName(name);

  switch (name) {
    case "Read": {
      // Reading inside the project needs no card at all; outside, every file is asked
      // for on its own (M1).
      const fp = str(inp.file_path);
      const inside = fp !== "" && isInsideFolder(projectDir, projectDir, fp);
      if (isSecretFile(fp)) {
        return { art: "lesen", titel: "Datei mit Zugangsdaten lesen", zeilen: [relPath(projectDir, fp)], immerAnbieten: false };
      }
      return { art: "lesen", titel: "Datei lesen", zeilen: [relPath(projectDir, fp)], immerAnbieten: inside };
    }
    case "Glob":
    case "Grep": {
      const where = str(inp.path); // no path: the project folder
      const pattern = str(inp.pattern);
      const what = name === "Glob" ? "Suchmuster" : "Gesuchter Text";
      // Grep reads contents: a search aimed at a .env file asks like reading it.
      const secret = name === "Grep" && (isSecretFile(where) || isSecretFile(str(inp.glob)));
      const inside =
        !secret && isInsideFolder(projectDir, projectDir, where) && (name !== "Glob" || isRelativePattern(pattern));
      return {
        art: "lesen",
        titel: "Dateien durchsuchen",
        zeilen: [`${what}: ${pattern}`, `Ordner: ${relPath(projectDir, where) || "Projektordner"}`],
        immerAnbieten: inside,
      };
    }
    case "WebSearch":
      return { art: "lesen", titel: "Im Internet suchen", zeilen: [str(inp.query)], immerAnbieten: true };
    case "WebFetch":
      return { art: "lesen", titel: "Webseite abrufen", zeilen: [str(inp.url)], immerAnbieten: true };
    case "Write":
    case "Edit":
    case "MultiEdit": {
      const fp = str(inp.file_path);
      const rel = relPath(projectDir, fp);
      const inAkquise = fp !== "" && isInsideFolder(path.join(projectDir, "akquise"), projectDir, fp);
      if (inAkquise) {
        return {
          art: "datei-akquise",
          titel: name === "Write" ? "Datei schreiben" : "Datei ändern",
          zeilen: [rel],
          immerAnbieten: true,
        };
      }
      return { art: "datei-aussen", titel: "Datei außerhalb von akquise/ schreiben", zeilen: [rel], immerAnbieten: false };
    }
    case "Bash":
    case "PowerShell": {
      const command = str(inp.command);
      if (isHandyansicht(command, opts && opts.pluginRoot)) {
        return { art: "handyansicht", titel: "Handyansicht einer Website prüfen", zeilen: [command], immerAnbieten: true };
      }
      return { art: "befehl", titel: "Befehl im Terminal ausführen", zeilen: [command], immerAnbieten: false };
    }
    case "AskUserQuestion":
      return { art: "frage", titel: "Claude fragt", zeilen: [], immerAnbieten: false };
    default:
  }

  if (MAIL_SERVER.test(name)) {
    if (DRAFT_TOOL.test(short)) return draftCard(name, short, inp);
    // The read guess comes from the name only (R2): a name or input that speaks of
    // sending makes the tool unknown again.
    if (isMailReadTool(short) && !suggestsSending(name, inp)) {
      const isGmail = /gmail/i.test(name);
      const tokens = short.toLowerCase().split("_");
      const mailResource = short === "read_resource" && MAIL_URI.test(str(inp.uri).trim());
      if (isGmail || tokens.includes("email") || mailResource) {
        return { art: "postfach-lesen", titel: "Postfach lesen", zeilen: mailReadLines(short, inp), immerAnbieten: true };
      }
      // Nachfassen asks for the own account (get_me); Teams, SharePoint, OneDrive, calendar
      // and people are not needed by the tool and ask (Andreas, KL-15 review 12.12.).
      if (short === "get_me") return { art: "lesen", titel: "Eigenes Microsoft-Konto lesen", zeilen: [short], immerAnbieten: true };
      return { art: "lesen", titel: "Microsoft 365 lesen", zeilen: [short, ...inputLines(inp)], immerAnbieten: false };
    }
  }

  return unknownCard(name, input);
}

export function describeActivity(name, input, projectDir) {
  const inp = input && typeof input === "object" ? input : {};
  switch (String(name ?? "")) {
    case "Read":
      return `liest ${relPath(projectDir, str(inp.file_path))}`;
    case "Glob":
    case "Grep":
      return "durchsucht Dateien";
    case "WebSearch":
      return `sucht im Internet: ${str(inp.query)}`;
    case "WebFetch": {
      const url = str(inp.url);
      let host = url;
      try {
        host = new URL(url).host;
      } catch {
        // keep raw string
      }
      return `ruft ${host} ab`;
    }
    case "Write":
      return `schreibt ${relPath(projectDir, str(inp.file_path))}`;
    case "Edit":
    case "MultiEdit":
      return `ändert ${relPath(projectDir, str(inp.file_path))}`;
    case "Bash":
    case "PowerShell":
      return "führt einen Befehl aus";
    default:
  }
  const art = describeRequest(name, inp, projectDir).art;
  if (art === "postfach-lesen") return "liest das Postfach";
  if (art === "lesen") return "liest Microsoft 365";
  if (art === "entwurf") return "legt einen Entwurf an";
  return `benutzt ${shortToolName(name)}`;
}
