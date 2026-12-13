import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// markdown.js is a browser ES module with a .js name. Without a package.json, Node 18/20
// would load it as CommonJS, so it is imported as a data: URL (always an ES module).
const source = fs.readFileSync(new URL("../../plugins/akquise/skills/oberflaeche/seite/markdown.js", import.meta.url));
const { markdownToHtml } = await import(`data:text/javascript;base64,${source.toString("base64")}`);

test("HTML in the text is escaped, never passed through", () => {
  const html = markdownToHtml("<script>alert(1)</script>");
  assert.ok(!html.includes("<script"), html);
  assert.ok(html.includes("&lt;script&gt;"), html);
  const img = markdownToHtml(`# <img src=x onerror="alert('x')">`);
  assert.ok(!img.includes("<img"), img);
  assert.ok(img.includes("&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt;"), img);
});

test("bold, italic and inline code", () => {
  assert.equal(markdownToHtml("**fett**"), "<p><strong>fett</strong></p>");
  assert.equal(markdownToHtml("`code`"), "<p><code>code</code></p>");
  assert.equal(markdownToHtml("*kursiv* und _auch_"), "<p><em>kursiv</em> und <em>auch</em></p>");
  // Underscores inside words (file names, ids) stay as they are.
  assert.equal(markdownToHtml("kunden_finden_neu"), "<p>kunden_finden_neu</p>");
  // No formatting inside code.
  assert.equal(markdownToHtml("`**a** <b>`"), "<p><code>**a** &lt;b&gt;</code></p>");
});

test("a paragraph keeps single line breaks, a blank line starts a new paragraph", () => {
  assert.equal(markdownToHtml("Zeile 1\nZeile 2\r\nZeile 3\n\nNeu"), "<p>Zeile 1<br>Zeile 2<br>Zeile 3</p><p>Neu</p>");
});

test("headings # to ### become small headings inside the run panel", () => {
  assert.equal(markdownToHtml("# Eins"), "<h3>Eins</h3>");
  assert.equal(markdownToHtml("## Zwei"), "<h4>Zwei</h4>");
  assert.equal(markdownToHtml("### Drei **fett**"), "<h5>Drei <strong>fett</strong></h5>");
  assert.equal(markdownToHtml("#kein Titel"), "<p>#kein Titel</p>");
});

test("unordered and ordered lists", () => {
  assert.equal(markdownToHtml("- a"), "<ul><li>a</li></ul>");
  assert.equal(markdownToHtml("- a\n* b\n+ c"), "<ul><li>a</li><li>b</li><li>c</li></ul>");
  assert.equal(markdownToHtml("1. eins\n2. zwei"), "<ol><li>eins</li><li>zwei</li></ol>");
  assert.equal(markdownToHtml("3. drei"), '<ol start="3"><li>drei</li></ol>');
  assert.equal(markdownToHtml("Liste:\n- a"), "<p>Liste:</p><ul><li>a</li></ul>");
  assert.equal(markdownToHtml("Liste:\n1. a\n2. b"), "<p>Liste:</p><ol><li>a</li><li>b</li></ol>");
  // Inside a paragraph a number other than 1 is just text.
  assert.equal(markdownToHtml("Termin am\n12. Dezember"), "<p>Termin am<br>12. Dezember</p>");
});

test("nested list items and indented continuation lines", () => {
  assert.equal(
    markdownToHtml("- a\n  - b\n- c"),
    "<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul>"
  );
  assert.equal(
    markdownToHtml("1. **Firma**\n   Website fehlt"),
    "<ol><li><strong>Firma</strong><br>Website fehlt</li></ol>"
  );
});

test("pipe table with header becomes a table, cells keep inline markdown", () => {
  const html = markdownToHtml("| Firma | Status |\n|---|:---:|\n| **Malerei** | `neu` |\n| A & B | x |");
  assert.ok(html.includes("<table>"), html);
  assert.ok(html.includes("<th>Firma</th><th>Status</th>"), html);
  assert.ok(html.includes("<td><strong>Malerei</strong></td><td><code>neu</code></td>"), html);
  assert.ok(html.includes("<td>A &amp; B</td>"), html);
  assert.ok(!html.includes("---"), html);
});

test("a pipe line without separator row stays a paragraph", () => {
  assert.equal(markdownToHtml("a | b"), "<p>a | b</p>");
});

test("http and https links open in a new tab without referrer", () => {
  assert.equal(
    markdownToHtml("[Seite](https://example.com/a?b=1&c=2)"),
    '<p><a href="https://example.com/a?b=1&amp;c=2" target="_blank" rel="noopener noreferrer">Seite</a></p>'
  );
  assert.ok(markdownToHtml("[x](http://example.com)").includes('href="http://example.com"'));
  // Underscores in the address are not read as italics.
  assert.ok(markdownToHtml("[x](https://a.de/a_b_c)").includes('href="https://a.de/a_b_c"'));
  // Code inside the link text.
  assert.ok(markdownToHtml("[`a`](https://a.de)").includes('rel="noopener noreferrer"><code>a</code></a>'));
});

test("placeholder characters in the input cannot inject stored HTML", () => {
  const html = markdownToHtml("\u00000\u0000 [x](https://a.de)");
  assert.ok(!html.includes("\u0000"), html);
  assert.equal((html.match(/<a /g) || []).length, 1, html);
});

test("links with other schemes or relative addresses get no href", () => {
  for (const url of [
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "akquise/profile/x.html",
    "/profile/x.html",
    "//evil.example/x",
  ]) {
    const html = markdownToHtml(`[x](${url})`);
    assert.ok(!html.includes("href"), `${url} -> ${html}`);
    assert.ok(!html.includes("<script"), `${url} -> ${html}`);
  }
});

test("link addresses may hold balanced parentheses", () => {
  assert.equal(
    markdownToHtml("[W](https://de.wikipedia.org/wiki/X_(Y))"),
    '<p><a href="https://de.wikipedia.org/wiki/X_(Y)" target="_blank" rel="noopener noreferrer">W</a></p>'
  );
  // A bracket after the link is text, not part of the address.
  assert.equal(
    markdownToHtml("[a](https://a.de/x) (Quelle)"),
    '<p><a href="https://a.de/x" target="_blank" rel="noopener noreferrer">a</a> (Quelle)</p>'
  );
  // An unbalanced opening bracket makes no link at all.
  assert.ok(!markdownToHtml("[a](https://a.de/(x)").includes("href"));
});

test("quotes in a link address cannot break out of the attribute", () => {
  const html = markdownToHtml('[x](https://a.de/"onmouseover="alert(1))');
  assert.ok(!/"\s*onmouseover/.test(html), html);
});

test("fenced code blocks keep HTML escaped and skip formatting", () => {
  assert.equal(
    markdownToHtml("```html\n<b>**x**</b>\n\n  y\n```"),
    "<pre><code>&lt;b&gt;**x**&lt;/b&gt;\n\n  y</code></pre>"
  );
  // An unclosed fence runs to the end.
  assert.equal(markdownToHtml("```\n<i>"), "<pre><code>&lt;i&gt;</code></pre>");
});

test("blockquote and horizontal rule", () => {
  assert.equal(markdownToHtml("> Hallo\n> **Welt**"), "<blockquote>Hallo<br><strong>Welt</strong></blockquote>");
  assert.equal(markdownToHtml("a\n\n---\n\nb"), "<p>a</p><hr><p>b</p>");
});

test("empty and non-string input give an empty string", () => {
  assert.equal(markdownToHtml(""), "");
  assert.equal(markdownToHtml("\n\n"), "");
  assert.equal(markdownToHtml(undefined), "");
});

test("lines over 5000 characters are escaped plain text and stay fast", () => {
  const heading = "# a" + " ".repeat(50000) + "b";
  let started = performance.now();
  const html = markdownToHtml(heading);
  let took = performance.now() - started;
  assert.ok(took < 200, `heading-like line took ${Math.round(took)} ms`);
  assert.ok(html.startsWith("<p># a "), html.slice(0, 40));
  assert.ok(!html.includes("<h"), html.slice(0, 40));

  started = performance.now();
  const brackets = markdownToHtml(["text", "[".repeat(50000), "- item"].join("\n"));
  took = performance.now() - started;
  assert.ok(took < 200, `bracket line took ${Math.round(took)} ms`);
  assert.ok(brackets.startsWith("<p>text</p><p>[[["), brackets.slice(0, 40));
  assert.ok(brackets.endsWith("<ul><li>item</li></ul>"), brackets.slice(-40));

  // Still escaped, still no formatting.
  const long = markdownToHtml(`<b>**x**</b>${"y".repeat(6000)}`);
  assert.ok(long.startsWith("<p>&lt;b&gt;**x**&lt;/b&gt;yyy"), long.slice(0, 40));
  assert.ok(!long.includes("<strong>"), long.slice(0, 40));
});
