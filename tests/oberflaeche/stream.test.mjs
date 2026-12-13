import test from "node:test";
import assert from "node:assert/strict";
import { parseStreamLine } from "../../plugins/akquise/skills/oberflaeche/lib/stream.mjs";
const WIN_PATH = String.raw`C:\Users\x\Pröbe Ordner\a.json`;
const j = (o) => JSON.stringify(o);

test("init event carries slash commands and session id", () => {
  const line = j({ type: "system", subtype: "init", session_id: "6f1c", tools: ["Task"], slash_commands: ["compact", "akquise:start"] });
  assert.deepEqual(parseStreamLine(line), [{ art: "init", slashCommands: ["compact", "akquise:start"], sessionId: "6f1c" }]);
});

test("init without slash_commands gives empty array", () => {
  const out = parseStreamLine(j({ type: "system", subtype: "init", session_id: "x" }));
  assert.deepEqual(out, [{ art: "init", slashCommands: [], sessionId: "x" }]);
});

test("other system subtypes are ignored", () => {
  assert.deepEqual(parseStreamLine(j({ type: "system", subtype: "hook_response", session_id: "s" })), []);
});

test("assistant text and tool_use in one message keep order", () => {
  const line = j({ type: "assistant", message: { role: "assistant", content: [
    { type: "text", text: "Ich lese deine Kontakte." },
    { type: "tool_use", id: "toolu_01", name: "Read", input: { file_path: WIN_PATH } },
  ] } });
  assert.deepEqual(parseStreamLine(line), [
    { art: "text", text: "Ich lese deine Kontakte." },
    { art: "werkzeug", name: "Read", input: { file_path: WIN_PATH }, id: "toolu_01" },
  ]);
});

test("thinking blocks and empty text produce nothing", () => {
  const line = j({ type: "assistant", message: { content: [
    { type: "thinking", thinking: "hm", signature: "s" },
    { type: "text", text: "" },
  ] } });
  assert.deepEqual(parseStreamLine(line), []);
});

test("freigabe tool is filtered, missing input defaults to {}", () => {
  const line = j({ type: "assistant", message: { content: [
    { type: "tool_use", id: "t2", name: "mcp__akquise_ui__freigabe", input: { tool_name: "Write" } },
    { type: "tool_use", id: "t3", name: "Glob" },
  ] } });
  assert.deepEqual(parseStreamLine(line), [{ art: "werkzeug", name: "Glob", input: {}, id: "t3" }]);
});

test("tool_result error with string content", () => {
  const line = j({ type: "user", message: { role: "user", content: [{ tool_use_id: "t1", type: "tool_result", content: "File does not exist.", is_error: true }] } });
  assert.deepEqual(parseStreamLine(line), [{ art: "werkzeug-fehler", text: "File does not exist." }]);
});

test("tool_result error with array content joins text blocks", () => {
  const line = j({ type: "user", message: { content: [{ type: "tool_result", content: [{ type: "text", text: "Der Nutzer" }, { type: "image" }, { type: "text", text: "hat abgelehnt." }], is_error: true }] } });
  assert.deepEqual(parseStreamLine(line), [{ art: "werkzeug-fehler", text: "Der Nutzer\nhat abgelehnt." }]);
});

test("tool_result error text is cut to 300 chars", () => {
  const line = j({ type: "user", message: { content: [{ type: "tool_result", content: "a".repeat(500), is_error: true }] } });
  assert.equal(parseStreamLine(line)[0].text.length, 300);
});

test("successful tool_result and plain string user content produce nothing", () => {
  assert.deepEqual(parseStreamLine(j({ type: "user", message: { content: [{ type: "tool_result", content: "ok" }] } })), []);
  assert.deepEqual(parseStreamLine(j({ type: "user", message: { content: "hallo" } })), []);
});

test("result maps subtype to ok", () => {
  assert.deepEqual(parseStreamLine(j({ type: "result", subtype: "success", is_error: false })), [{ art: "bereit", ok: true }]);
  assert.deepEqual(parseStreamLine(j({ type: "result", subtype: "error_during_execution", is_error: true })), [{ art: "bereit", ok: false }]);
});

test("result with is_error is not ok and carries the result text (R16)", () => {
  const auth = j({ type: "result", subtype: "success", is_error: true, result: "Invalid API key · Please run /login" });
  assert.deepEqual(parseStreamLine(auth), [{ art: "bereit", ok: false, text: "Invalid API key · Please run /login" }]);
  const long = j({ type: "result", subtype: "error_during_execution", is_error: true, result: "x".repeat(500) });
  assert.equal(parseStreamLine(long)[0].text.length, 300);
  // A successful turn never carries text, even though Claude Code puts its answer into result.
  assert.deepEqual(parseStreamLine(j({ type: "result", subtype: "success", is_error: false, result: "Fertig." })), [{ art: "bereit", ok: true }]);
  assert.deepEqual(parseStreamLine(j({ type: "result", subtype: "success", is_error: true, result: "" })), [{ art: "bereit", ok: false }]);
});

test("robust against garbage", () => {
  for (const l of ["", "   ", "\r", "{not json", "42", "[1,2]", "null", '"s"', j({ type: "assistant" }), j({ type: "assistant", message: {} }), j({ type: "user", message: null }), j({ type: "wat" })]) {
    assert.deepEqual(parseStreamLine(l), [], l);
  }
  assert.deepEqual(parseStreamLine(undefined), []);
});

test("tolerates trailing CR", () => {
  assert.deepEqual(parseStreamLine(j({ type: "result", subtype: "success" }) + "\r"), [{ art: "bereit", ok: true }]);
});
