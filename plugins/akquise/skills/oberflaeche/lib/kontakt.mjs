// Reads one contact (akquise/kontakte/<id>.json) for the "Verlauf" view of the web UI: next
// step, contact person and phone, first contact, fit and the whole history. Only on click:
// /api/stand stays free of names, mail addresses and phone numbers (docs/bauplan.md 4.5).
// The page shows every value with textContent, nothing here is HTML.
import fs from "node:fs";
import path from "node:path";
import { isInside, isValidContactId } from "./sicherheit.mjs";
import { profileName } from "./stand.mjs";

const MAX_FILE = 1024 * 1024;
const MAIL_HOSTS = new Set(["mail.google.com", "outlook.live.com", "outlook.office.com", "outlook.office365.com"]);

function str(v) {
  return typeof v === "string" && v.trim() !== "" ? v : null;
}

function obj(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? v : {};
}

function webLink(v, hosts = null) {
  if (typeof v !== "string") return null;
  try {
    const u = new URL(v);
    if (u.protocol !== "https:" && (hosts || u.protocol !== "http:")) return null;
    if (hosts && !hosts.has(u.hostname)) return null;
    return u.href;
  } catch {
    return null;
  }
}

// Only https links into the web mailbox (Gmail, Outlook), as Modul 2 and 3 store them.
export function mailLink(v) {
  return webLink(v, MAIL_HOSTS);
}

function readFile(file) {
  try {
    const s = fs.lstatSync(file); // no links, no folders
    if (!s.isFile() || s.size > MAX_FILE) return null;
    return fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

// Never throws: anything unreadable is { vorhanden: false }.
export function readKontakt(projectDir, id) {
  if (!isValidContactId(id)) return { vorhanden: false };
  try {
    const akquiseDir = path.join(path.resolve(projectDir), "akquise");
    const dir = path.join(akquiseDir, "kontakte");
    const file = path.join(dir, `${id}.json`);
    if (!isInside(dir, file)) return { vorhanden: false };
    const raw = readFile(file);
    if (raw === null) return { vorhanden: false };
    const data = JSON.parse(raw.replace(/^﻿/, ""));
    if (!str(obj(data).firma)) return { vorhanden: false };
    const ek = obj(data.erstkontakt);
    const ns = obj(data.naechster_schritt);
    const ap = obj(data.ansprechpartner);
    const ko = obj(data.kontakt);
    const pa = obj(data.passung);
    const verlauf = (Array.isArray(data.verlauf) ? data.verlauf : [])
      .filter((v) => v !== null && typeof v === "object" && !Array.isArray(v))
      .map((v) => ({ datum: str(v.datum), status: str(v.status), von: str(v.von), notiz: str(v.notiz) }));
    return {
      vorhanden: true,
      id,
      firma: data.firma,
      branche: str(data.branche),
      ort: str(data.ort),
      website: webLink(data.website),
      status: str(data.status),
      naechster: { was: str(ns.was), faellig: str(ns.faellig) },
      ansprechpartner: { name: str(ap.name), rolle: str(ap.rolle) },
      telefon: str(ko.telefon),
      email: str(ko.email),
      erstkontakt: {
        weg: str(ek.weg),
        versendet_am: str(ek.versendet_am),
        betreff: str(ek.betreff),
        link: mailLink(ek.link),
      },
      passung: {
        punkte: typeof pa.punkte === "number" && Number.isFinite(pa.punkte) ? pa.punkte : null,
        signale: (Array.isArray(pa.signale) ? pa.signale : []).filter((s) => str(s)),
      },
      kundenprofil: profileName(akquiseDir, data.kundenprofil),
      verlauf,
    };
  } catch {
    return { vorhanden: false };
  }
}
