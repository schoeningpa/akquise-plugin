import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  createToken,
  isAllowedHost,
  tokenMatches,
  isValidContactId,
  isInside,
  resolveProfilePath,
} from "../../plugins/akquise/skills/oberflaeche/lib/sicherheit.mjs";

test("isAllowedHost accepts only loopback with the right port", () => {
  assert.equal(isAllowedHost("127.0.0.1:4517", 4517), true);
  assert.equal(isAllowedHost("localhost:4517", 4517), true);
  assert.equal(isAllowedHost("evil.example:4517", 4517), false);
  assert.equal(isAllowedHost("127.0.0.1:4518", 4517), false);
  assert.equal(isAllowedHost(undefined, 4517), false);
});

test("tokenMatches compares safely", () => {
  assert.equal(tokenMatches("abc", "abc"), true);
  assert.equal(tokenMatches("abd", "abc"), false);
  assert.equal(tokenMatches(undefined, "abc"), false);
  assert.equal(tokenMatches("ab", "abc"), false);
  assert.equal(tokenMatches(123, "abc"), false);
});

test("isValidContactId", () => {
  assert.equal(isValidContactId("malerei-farbenfroh"), true);
  for (const bad of ["../x", "A", "", "a b", "a".repeat(81), 5, undefined]) {
    assert.equal(isValidContactId(bad), false, String(bad));
  }
  assert.equal(isValidContactId("a".repeat(80)), true);
});

test("isInside handles equality, prefix tricks and ..", () => {
  const base = path.resolve(os.tmpdir(), "a", "b");
  assert.equal(isInside(base, base), true);
  assert.equal(isInside(base, path.join(base, "c", "d.html")), true);
  assert.equal(isInside(base, base + "c"), false);
  assert.equal(isInside(base, path.join(base, "..", "x")), false);
  assert.equal(isInside(base, path.join(base, "c", "..", "..", "b2")), false);
});

test("resolveProfilePath", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sicherheit-"));
  try {
    fs.mkdirSync(path.join(tmp, "profile"));
    fs.writeFileSync(path.join(tmp, "profile", "malerei.html"), "x");
    fs.writeFileSync(path.join(tmp, "profile", "x.js"), "x");
    fs.writeFileSync(path.join(tmp, "profile", ".x.html"), "x");
    fs.writeFileSync(path.join(tmp, "profil.md"), "x");
    assert.equal(
      resolveProfilePath(tmp, "malerei.html"),
      path.join(tmp, "profile", "malerei.html")
    );
    for (const bad of ["../profil.md", "x.js", ".x.html", "fehlt.html", 5, undefined]) {
      assert.equal(resolveProfilePath(tmp, bad), null, String(bad));
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("createToken", () => {
  const a = createToken();
  assert.match(a, /^[0-9a-f]{32}$/);
  assert.notEqual(a, createToken());
});
