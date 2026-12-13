// Reads the user's own profile (Modul 1, akquise/profil.md) for the web UI: the header
// fields, the two lists (branchen, ausschluesse) and the six sections as plain text. The
// page shows everything with textContent, nothing here is HTML.
import fs from "node:fs";
import path from "node:path";

const MAX_FILE = 1024 * 1024;
const FENCE = "---";
const KEY_VALUE = /^([A-Za-z_][A-Za-z0-9_-]*)[ \t]*:(.*)$/;
const LIST_ITEM = /^[ \t]+-[ \t]+(.*)$/;
const SECTION = /^##[ \t]+(.+?)[ \t]*#*[ \t]*$/;

// Header fields in the order of the contract (skills/profil/SKILL.md), with the words the
// page shows. Unknown fields follow in file order under their own name.
export const FELDER = Object.freeze([
  ["name", "Name"],
  ["firma", "Firma"],
  ["absender_email", "Absender"],
  ["postfach", "Postfach"],
  ["region", "Region"],
  ["branchen", "Branchen"],
  ["ausschluesse", "Nicht anschreiben"],
  ["erstkontakt_weg", "Erster Kontakt"],
  ["anrede", "Anrede"],
  ["datenschutz_link", "Datenschutz-Link"],
  ["max_kontakte_pro_lauf", "Neue Firmen je Lauf"],
  ["nachfassen_nach_tagen", "Nachfassen nach Tagen"],
  ["erstellt", "Angelegt am"],
]);
const HIDDEN = new Set(["schema"]);

// Values as the user reads them, not as the file stores them.
const WERTE = {
  postfach: { gmail: "Gmail", outlook: "Outlook", keins: "keins (Texte als Datei)" },
  erstkontakt_weg: { email: "E-Mail", telefon: "Telefon", brief: "Brief", persoenlich: "persönlich" },
  anrede: { sie: "Sie", du: "du" },
};

function unquote(value) {
  if (value.length >= 2 && (value[0] === '"' || value[0] === "'") && value[value.length - 1] === value[0]) {
    return value.slice(1, -1);
  }
  return value;
}

function datum(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : iso;
}

function anzeige(key, value) {
  if (value === "" || value === "null" || value === "~") return key === "datenschutz_link" ? "keiner" : "";
  const known = WERTE[key] && WERTE[key][value.toLowerCase()];
  if (known) return known;
  if (key === "erstellt") return datum(value);
  return value;
}

// Splits profil.md into header (key: value and "  - item" lists) and "## " sections.
export function parseProfil(text) {
  if (typeof text !== "string") return null;
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  const start = lines.findIndex((l) => l.trimEnd() === FENCE);
  const end = start < 0 ? -1 : lines.findIndex((l, i) => i > start && l.trimEnd() === FENCE);
  const werte = new Map(); // key -> string or string[]
  if (end > start) {
    let listKey = null;
    for (const line of lines.slice(start + 1, end)) {
      const item = LIST_ITEM.exec(line);
      if (item && listKey) {
        const v = unquote(item[1].trim());
        if (v) werte.get(listKey).push(v);
        continue;
      }
      const m = KEY_VALUE.exec(line);
      if (!m) continue;
      const value = unquote(m[2].trim());
      if (value === "" || value === "[]") {
        listKey = m[1];
        werte.set(m[1], []);
      } else {
        listKey = null;
        werte.set(m[1], value);
      }
    }
  }
  const body = end > start ? lines.slice(end + 1) : lines;
  const abschnitte = [];
  let current = null;
  for (const line of body) {
    const s = SECTION.exec(line);
    if (s) {
      current = { titel: s[1], zeilen: [] };
      abschnitte.push(current);
    } else if (current) {
      current.zeilen.push(line);
    }
  }
  return {
    werte,
    abschnitte: abschnitte.map((a) => ({ titel: a.titel, text: a.zeilen.join("\n").trim() })),
  };
}

// The answer of GET /api/profil. Never throws.
export function readProfilVoll(projectDir) {
  try {
    const file = path.join(path.resolve(projectDir), "akquise", "profil.md");
    let s;
    try {
      s = fs.statSync(file);
    } catch {
      return { vorhanden: false };
    }
    if (!s.isFile() || s.size > MAX_FILE) return { vorhanden: false };
    const parsed = parseProfil(fs.readFileSync(file, "utf8"));
    const felder = [];
    const seen = new Set();
    const add = (key, label) => {
      if (!parsed.werte.has(key) || HIDDEN.has(key)) return;
      seen.add(key);
      const raw = parsed.werte.get(key);
      const wert = Array.isArray(raw) ? raw.map((v) => anzeige(key, v)).filter(Boolean) : anzeige(key, raw);
      felder.push({ key, name: label, wert });
    };
    for (const [key, label] of FELDER) add(key, label);
    for (const key of parsed.werte.keys()) if (!seen.has(key)) add(key, key);
    return { vorhanden: true, felder, abschnitte: parsed.abschnitte };
  } catch {
    return { vorhanden: false };
  }
}
