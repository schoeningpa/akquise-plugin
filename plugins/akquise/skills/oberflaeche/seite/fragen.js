// Finds a numbered list of questions in Claude's last message (Modul 1 asks in blocks of up
// to seven, Modul 2's setup uses A, B, C, D with D1 to D7), so the page can offer one answer
// field per question. Runs in the browser and in Node tests (no DOM). Only plain text comes
// out; the page shows it with textContent.

const MAX_TEXT = 20000;
const MAX_LABEL = 400;
// "1. …", "3a) …", "**2. Titel** …", "**A. Titel**", "D1. …": at most one space in front, so
// nested lists and list items inside quotes ("> 1. …") never count.
const ITEM = /^ ?(\d{1,2}[a-z]?|[A-Z]\d{0,2})[.)]\s+(.*)$/;
const STOP = /^\s*(#{1,6}\s|(?:-{3,}|\*{3,}|_{3,})\s*$)/;
const SUGGESTION = /Vorschlag|\[bisher:/i;

function plain(text) {
  return text
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, "$1$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

// The first sentence with a question mark from the lines below an item, for items whose
// own line is only a title ("**A. Gmail-Konto**" and the question in the next line).
function firstQuestion(lines) {
  for (const line of lines) {
    const t = plain(line.replace(/^\s*>\s?/, ""));
    // Sentences end at ". ", "! " or "? ", so dots inside addresses do not cut them.
    const q = t.split(/(?<=[.!?])\s+/).find((s) => s.includes("?"));
    if (q) return q.trim();
  }
  return "";
}

// "**1. Titel.** Text": the number took the opening "**", so the first "**" left in the
// text is its closing partner and goes too.
function unbold(line) {
  const m = /^ ?\*\*(?=\d|[A-Z])/.exec(line);
  if (!m) return line;
  const rest = line.slice(m[0].length);
  const close = rest.indexOf("**");
  return close < 0 ? rest : rest.slice(0, close) + rest.slice(close + 2);
}

export function findQuestions(text) {
  if (typeof text !== "string" || text.length > MAX_TEXT) return [];
  const lines = text.split(/\r?\n/);
  const items = [];
  let current = null;
  let letter = null; // last letter item: digits after it become D1, D2, …
  let segment = 0; // headings and rules separate parts of a message
  for (const line of lines) {
    if (STOP.test(line)) {
      current = null;
      letter = null;
      segment++;
      continue;
    }
    const m = ITEM.exec(unbold(line));
    if (m) {
      let nr = m[1];
      if (/^[A-Z]$/.test(nr)) letter = nr;
      else if (/^\d/.test(nr) && letter) nr = letter + nr;
      current = { nr, first: m[2], rest: [], segment };
      items.push(current);
    } else if (current) {
      current.rest.push(line);
    }
  }
  const fragen = items.map((item) => {
    const first = plain(item.first);
    const all = [item.first, ...item.rest].join("\n");
    let label = first;
    if (!first.includes("?")) {
      const q = firstQuestion(item.rest);
      if (q) label = first ? `${first.replace(/[.:]$/, "")}: ${q}` : q;
    }
    if (label.length > MAX_LABEL) label = label.slice(0, MAX_LABEL - 1).trimEnd() + "…";
    return { nr: item.nr, label, frage: all.includes("?"), vorschlag: SUGGESTION.test(all), segment: item.segment };
  });
  // Parts without any question (a list of findings, example texts) are left out; what is
  // left must ask at least two things.
  const asking = new Set(fragen.filter((f) => f.frage).map((f) => f.segment));
  const kept = fragen.filter((f) => asking.has(f.segment));
  if (kept.length < 2 || kept.filter((f) => f.frage).length < 2) return [];
  return kept.map(({ nr, label, vorschlag }) => ({ nr, label, vorschlag }));
}

// One message from the fields: "1. answer" per line. An empty field takes the suggestion
// ("passt"); an empty field without a suggestion is left out, Claude asks again.
export function composeAnswer(fragen, antworten) {
  const lines = [];
  fragen.forEach((f, i) => {
    const a = String(antworten[i] ?? "").trim();
    if (a) lines.push(`${f.nr}. ${a.replace(/\s*\n\s*/g, " ")}`);
    else if (f.vorschlag) lines.push(`${f.nr}. passt`);
  });
  return lines.join("\n");
}
