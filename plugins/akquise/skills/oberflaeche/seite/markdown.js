// Small Markdown renderer for Claude's text in the run panel. Runs in the browser and in
// Node tests (no DOM). Safety rule: the whole text is HTML-escaped first; every tag in the
// result comes from this file, and attribute values only ever hold escaped text.

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function escapeHtml(text) {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

// Patterns work on escaped lines (">" is "&gt;" there).
const FENCE = /^\s*(`{3,}|~{3,})/;
const HEADING = /^(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
const RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const LIST_ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const QUOTE = /^\s{0,3}&gt;\s?(.*)$/;
const TABLE_SEPARATOR = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

// Longer lines skip every pattern and stay escaped plain text: some patterns need time
// quadratic in the line length on long runs of spaces or brackets.
const MAX_PATTERN_LINE = 5000;

// Link address: no spaces, brackets only in balanced pairs ("wiki/X_(Y)"), no placeholders.
const LINK = /\[([^\]]+)\]\(((?:[^()\s\u0000]|\([^()\s\u0000]*\))+)\)/g;

// Placeholders keep finished inline HTML (code, links) away from later patterns.
const MARK = "\u0000";
const PLACEHOLDER = /\u0000(\d+)\u0000/g;

function emphasis(text) {
  return text
    .replace(/\*\*(?=\S)(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/__(?=\S)(.+?)__(?![\p{L}\p{N}])/gu, "<strong>$1</strong>")
    .replace(/\*(?=[^\s*])([^*]*?[^\s*]|[^\s*])\*/g, "<em>$1</em>")
    .replace(/(?<![\p{L}\p{N}_])_(?=[^\s_])([^_]*?[^\s_]|[^\s_])_(?![\p{L}\p{N}_])/gu, "<em>$1</em>");
}

// Only absolute http(s) addresses become links; anything else keeps just the link text.
function link(label, url, keep) {
  const text = emphasis(label);
  if (!/^https?:\/\/[^/]/i.test(url)) return text;
  return keep(`<a href="${url}" target="_blank" rel="noopener noreferrer">${text}</a>`);
}

function inline(escaped) {
  if (escaped.length > MAX_PATTERN_LINE) return escaped;
  const kept = [];
  const keep = (html) => `${MARK}${kept.push(html) - 1}${MARK}`;
  let s = escaped.replace(/`([^`]+)`/g, (_, code) => keep(`<code>${code}</code>`));
  s = s.replace(LINK, (_, label, url) => link(label, url, keep));
  s = emphasis(s);
  // Two rounds: a link's text may itself hold a code placeholder.
  for (let round = 0; round < 2 && s.includes(MARK); round++) {
    s = s.replace(PLACEHOLDER, (_, i) => kept[Number(i)]);
  }
  return s;
}

function indentOf(spaces) {
  return spaces.replace(/\t/g, "    ").length;
}

function splitRow(line) {
  let row = line.trim();
  if (row.startsWith("|")) row = row.slice(1);
  if (row.endsWith("|") && !row.endsWith("\\|")) row = row.slice(0, -1);
  return row.split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, "|"));
}

function isLong(line) {
  return line.length > MAX_PATTERN_LINE;
}

function isTableStart(lines, i) {
  return (
    lines[i].includes("|") &&
    i + 1 < lines.length &&
    !isLong(lines[i + 1]) &&
    lines[i + 1].includes("|") &&
    TABLE_SEPARATOR.test(lines[i + 1])
  );
}

// Inside a paragraph only lists starting with "-", "*", "+" or "1." begin a new block,
// so a line like "12. Dezember" stays text.
function startsBlock(lines, i) {
  const line = lines[i];
  if (isLong(line)) return true; // gets its own plain paragraph
  const item = LIST_ITEM.exec(line);
  const listStart = item !== null && (!/^\d/.test(item[2]) || /^1[.)]$/.test(item[2]));
  return FENCE.test(line) || HEADING.test(line) || RULE.test(line) || listStart || QUOTE.test(line) || isTableStart(lines, i);
}

function renderTable(lines, i) {
  const head = splitRow(lines[i]);
  let html = "<table><thead><tr>" + head.map((c) => `<th>${inline(c)}</th>`).join("") + "</tr></thead><tbody>";
  i += 2;
  while (i < lines.length && lines[i].trim() !== "" && !isLong(lines[i]) && lines[i].includes("|")) {
    const cells = splitRow(lines[i]);
    html += "<tr>" + head.map((_, n) => `<td>${inline(cells[n] ?? "")}</td>`).join("") + "</tr>";
    i++;
  }
  return { html: `<div class="tabelle">${html}</tbody></table></div>`, next: i };
}

// Lists nest by indentation; indented lines that are not items continue the item above.
function renderList(lines, i) {
  let html = "";
  const stack = []; // { tag, indent }
  let lastIndent = 0;
  while (i < lines.length && lines[i].trim() !== "" && !isLong(lines[i])) {
    const m = LIST_ITEM.exec(lines[i]);
    if (!m) {
      if (indentOf(/^\s*/.exec(lines[i])[0]) <= lastIndent) break;
      html += "<br>" + inline(lines[i].trim());
      i++;
      continue;
    }
    const indent = indentOf(m[1]);
    const ordered = /\d/.test(m[2]);
    const tag = ordered ? "ol" : "ul";
    while (stack.length && indent < stack[stack.length - 1].indent) {
      html += `</li></${stack.pop().tag}>`;
    }
    const top = stack[stack.length - 1];
    if (!top || indent > top.indent) {
      const start = ordered ? parseInt(m[2], 10) : 1;
      html += start !== 1 ? `<${tag} start="${start}">` : `<${tag}>`;
      stack.push({ tag, indent });
    } else if (top.tag !== tag) {
      html += `</li></${top.tag}><${tag}>`;
      top.tag = tag;
    } else {
      html += "</li>";
    }
    html += "<li>" + inline(m[3]);
    lastIndent = indent;
    i++;
  }
  while (stack.length) html += `</li></${stack.pop().tag}>`;
  return { html, next: i };
}

export function markdownToHtml(text) {
  const source = typeof text === "string" ? text.replace(/\u0000/g, "") : "";
  const lines = escapeHtml(source).split(/\r\n?|\n/);
  let html = "";
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === "") {
      i++;
      continue;
    }
    if (isLong(line)) {
      html += `<p>${line.trim()}</p>`;
      i++;
      continue;
    }
    const fence = FENCE.exec(line);
    if (fence) {
      const code = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(fence[1])) code.push(lines[i++]);
      i++; // closing fence (or past the end)
      html += `<pre><code>${code.join("\n")}</code></pre>`;
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      // "#" is h3: the page itself owns h1 and h2.
      const level = Math.min(heading[1].length + 2, 6);
      html += `<h${level}>${inline(heading[2])}</h${level}>`;
      i++;
      continue;
    }
    if (RULE.test(line)) {
      html += "<hr>";
      i++;
      continue;
    }
    if (isTableStart(lines, i)) {
      const table = renderTable(lines, i);
      html += table.html;
      i = table.next;
      continue;
    }
    if (LIST_ITEM.test(line)) {
      const list = renderList(lines, i);
      html += list.html;
      i = list.next;
      continue;
    }
    if (QUOTE.test(line)) {
      const quoted = [];
      while (i < lines.length && !isLong(lines[i]) && QUOTE.test(lines[i])) quoted.push(inline(QUOTE.exec(lines[i++])[1]));
      html += `<blockquote>${quoted.join("<br>")}</blockquote>`;
      continue;
    }
    const paragraph = [inline(line.trim())];
    i++;
    while (i < lines.length && lines[i].trim() !== "" && !startsBlock(lines, i)) paragraph.push(inline(lines[i++].trim()));
    html += `<p>${paragraph.join("<br>")}</p>`;
  }
  return html;
}
