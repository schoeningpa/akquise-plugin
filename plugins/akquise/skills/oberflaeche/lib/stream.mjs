// Parser for one stdout line of `claude -p --output-format stream-json`.
// Returns a list of raw events; never throws.

const PERMISSION_TOOL = "mcp__akquise_ui__freigabe";
const MAX_ERROR_LENGTH = 300;

function blocksOf(obj) {
  const content = obj.message && obj.message.content;
  return Array.isArray(content) ? content.filter((b) => b && typeof b === "object") : [];
}

function errorText(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .filter((b) => b && b.type === "text" && typeof b.text === "string")
      .map((b) => b.text)
      .join("\n");
  }
  return "";
}

export function parseStreamLine(line) {
  if (typeof line !== "string") return [];
  const trimmed = line.trim();
  if (!trimmed) return [];
  let obj;
  try {
    obj = JSON.parse(trimmed);
  } catch {
    return [];
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return [];

  if (obj.type === "system") {
    if (obj.subtype !== "init") return [];
    return [{
      art: "init",
      slashCommands: Array.isArray(obj.slash_commands) ? obj.slash_commands : [],
      sessionId: obj.session_id,
    }];
  }
  if (obj.type === "assistant") {
    const events = [];
    for (const b of blocksOf(obj)) {
      if (b.type === "text" && typeof b.text === "string" && b.text) {
        events.push({ art: "text", text: b.text });
      } else if (b.type === "tool_use" && b.name !== PERMISSION_TOOL) {
        events.push({ art: "werkzeug", name: b.name, input: b.input ?? {}, id: b.id });
      }
    }
    return events;
  }
  if (obj.type === "user") {
    const events = [];
    for (const b of blocksOf(obj)) {
      if (b.type === "tool_result" && b.is_error === true) {
        events.push({ art: "werkzeug-fehler", text: errorText(b.content).slice(0, MAX_ERROR_LENGTH) });
      }
    }
    return events;
  }
  if (obj.type === "result") {
    // Auth problems can arrive as subtype "success" with is_error true (R16).
    const ok = obj.subtype === "success" && obj.is_error !== true;
    const event = { art: "bereit", ok };
    if (!ok && typeof obj.result === "string" && obj.result) {
      event.text = obj.result.slice(0, MAX_ERROR_LENGTH);
    }
    return [event];
  }
  return [];
}
