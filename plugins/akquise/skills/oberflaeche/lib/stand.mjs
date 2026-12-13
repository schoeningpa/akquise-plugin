// Reads the overview data for the web UI straight from the project folder (no Claude):
// akquise/profil.md, akquise/anschreiben.md and akquise/kontakte/*.json. Passes on only the
// fields of the printable overview (docs/bauplan.md 4.5), never contact persons, e-mail
// addresses or phone numbers.
import fs from "node:fs";
import path from "node:path";
import { isInside, resolveProfilePath } from "./sicherheit.mjs";

const MAX_FILE = 1024 * 1024;
const FENCE = "---";
const KEY_VALUE = /^([A-Za-z_][A-Za-z0-9_-]*)[ \t]*:(.*)$/;

// Frontmatter between the first two lines that are exactly `---`: top-level `key: value`
// pairs as strings, surrounding quotes removed. List items and nested lines are skipped.
export function parseKopf(text) {
  if (typeof text !== "string") return {};
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  const start = lines.findIndex((l) => l.trimEnd() === FENCE);
  if (start < 0) return {};
  const end = lines.findIndex((l, i) => i > start && l.trimEnd() === FENCE);
  if (end < 0) return {};
  const pairs = [];
  for (const line of lines.slice(start + 1, end)) {
    const m = KEY_VALUE.exec(line); // indented lines and "- item" never match
    if (!m) continue;
    pairs.push([m[1], unquote(m[2].trim())]);
  }
  return Object.fromEntries(pairs); // own data properties, even for "__proto__"
}

function unquote(value) {
  if (value.length >= 2 && (value[0] === '"' || value[0] === "'") && value[value.length - 1] === value[0]) {
    return value.slice(1, -1);
  }
  return value;
}

function pad(n) {
  return String(n).padStart(2, "0");
}

// Local date, not UTC: shortly after midnight toISOString() would still say yesterday.
function localDate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function localStamp(d) {
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function stat(file) {
  try {
    return fs.statSync(file);
  } catch {
    return null;
  }
}

// Text of a regular file up to MAX_FILE bytes; null if missing, too big or unreadable.
function readSmallFile(file) {
  const s = stat(file);
  if (!s || !s.isFile() || s.size > MAX_FILE) return null;
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

function text(v) {
  return typeof v === "string" ? v : null;
}

function nonEmpty(v) {
  return typeof v === "string" && v !== "" ? v : null;
}

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

// File name of the Kundenprofil, only for a relative path to an existing file directly in
// akquise/profile/ whose name /profile/<name> serves (resolveProfilePath).
export function profileName(akquiseDir, value) {
  if (typeof value !== "string" || value === "" || path.isAbsolute(value)) return null;
  const profileDir = path.join(akquiseDir, "profile");
  const full = path.resolve(akquiseDir, value);
  if (!isInside(profileDir, full)) return null;
  const name = path.relative(profileDir, full);
  if (name === "" || name.includes(path.sep) || name.includes("/")) return null;
  const file = resolveProfilePath(akquiseDir, name);
  if (!file || !stat(file)?.isFile()) return null;
  return name;
}

function readProfil(akquiseDir) {
  const raw = readSmallFile(path.join(akquiseDir, "profil.md"));
  if (raw === null) return null;
  const kopf = parseKopf(raw);
  return { name: nonEmpty(kopf.name), firma: nonEmpty(kopf.firma), region: nonEmpty(kopf.region) };
}

function readGooglePruefen(akquiseDir) {
  const raw = readSmallFile(path.join(akquiseDir, "anschreiben.md"));
  if (raw === null) return false;
  return String(parseKopf(raw).google_pruefen ?? "").trim().toLowerCase() === "ja";
}

function readKontakte(akquiseDir) {
  const dir = path.join(akquiseDir, "kontakte");
  const kontakte = [];
  const fehler = [];
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return { kontakte, fehler }; // no kontakte/ yet
  }
  for (const entry of entries) {
    // Only regular *.json files directly in kontakte/ (no subfolders, no links).
    if (!entry.isFile() || !/\.json$/i.test(entry.name)) continue;
    const raw = readSmallFile(path.join(dir, entry.name));
    let data = null;
    try {
      data = raw === null ? null : JSON.parse(raw);
    } catch {
      data = null;
    }
    if (!isPlainObject(data) || !nonEmpty(data.id) || !nonEmpty(data.firma)) {
      fehler.push(entry.name);
      continue;
    }
    const schritt = isPlainObject(data.naechster_schritt) ? data.naechster_schritt : {};
    kontakte.push({
      id: data.id,
      firma: data.firma,
      branche: text(data.branche),
      ort: text(data.ort),
      status: text(data.status),
      was: text(schritt.was),
      faellig: text(schritt.faellig),
      kundenprofil: profileName(akquiseDir, data.kundenprofil),
    });
  }
  kontakte.sort((a, b) => a.firma.localeCompare(b.firma, "de") || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  fehler.sort();
  return { kontakte, fehler };
}

// Never throws: without a readable akquise/ folder the answer is { vorhanden: false }.
export function readStand(projectDir, now = new Date()) {
  try {
    const akquiseDir = path.join(path.resolve(projectDir), "akquise");
    if (!stat(akquiseDir)?.isDirectory()) return { vorhanden: false };
    const when = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
    const { kontakte, fehler } = readKontakte(akquiseDir);
    return {
      vorhanden: true,
      stand: localStamp(when),
      heute: localDate(when),
      profil: readProfil(akquiseDir),
      googlePruefen: readGooglePruefen(akquiseDir),
      kontakte,
      fehler,
    };
  } catch {
    return { vorhanden: false };
  }
}
