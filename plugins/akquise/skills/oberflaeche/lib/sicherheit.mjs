import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export function createToken() {
  return crypto.randomBytes(16).toString("hex");
}

export function isAllowedHost(host, port) {
  if (typeof host !== "string") return false;
  return host === `127.0.0.1:${port}` || host === `localhost:${port}`;
}

export function tokenMatches(given, token) {
  if (typeof given !== "string" || typeof token !== "string") return false;
  const a = Buffer.from(given);
  const b = Buffer.from(token);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function isValidContactId(id) {
  return typeof id === "string" && /^[a-z0-9-]{1,80}$/.test(id);
}

export function isInside(parent, child) {
  let p = path.resolve(parent);
  let c = path.resolve(child);
  if (process.platform === "win32") {
    p = p.toLowerCase();
    c = c.toLowerCase();
  }
  const rel = path.relative(p, c);
  return rel === "" || (rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel));
}

export function resolveProfilePath(akquiseDir, name) {
  if (typeof name !== "string") return null;
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*\.html$/.test(name)) return null;
  const dir = path.join(akquiseDir, "profile");
  const full = path.join(dir, name);
  if (!isInside(dir, full) || !fs.existsSync(full)) return null;
  return full;
}
