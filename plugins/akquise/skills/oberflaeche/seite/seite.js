// Akquise web UI: module buttons, live overview (funnel, to do, all contacts), run panel
// with Claude's output, approval and question cards, answer field. Server data goes into
// the page via textContent only; the single exception is Claude's text, which passes
// through markdownToHtml (escapes first).
import { chooseView, showFinishCard } from "./ansicht.js";
import { composeAnswer, findQuestions } from "./fragen.js";
import { markdownToHtml } from "./markdown.js";

const TOKEN_KEY = "akquiseToken";
const TIPP_KEY = "akquiseTippVerknuepfung"; // "zu": the user said "Nicht jetzt"

const MODULE_NAMES = {
  stand: "Stand",
  profil: "Profil",
  "kunden-finden": "Kunden finden",
  nachfassen: "Nachfassen",
  kundenprofil: "Kundenprofil",
};

const TEXT = {
  keinZugang:
    "Diese Seite braucht ihren Startlink. Starte die Akquise noch einmal: per Doppelklick auf die Verknüpfung auf deinem Desktop oder mit /akquise:oberflaeche in Claude Code.",
  beendet: "Die Akquise ist geschlossen. Alles, was Claude geschrieben hat, bleibt im Ordner akquise/. Du kannst dieses Fenster schließen.",
  keineVerbindung: "Die Oberfläche antwortet nicht. Läuft sie noch?",
  fehlgeschlagen: "Das hat nicht geklappt.",
  rueckfrage: (modul) => `Laufenden Lauf beenden und ${modul} starten?`,
  rueckfrageBeenden: "Claude stoppen und die Akquise schließen? Was Claude schon geschrieben hat, ist gespeichert.",
  kontaktWaehlen: "Wähle zuerst einen Kontakt.",
  kontaktEingeben: "Gib zuerst die Kontakt-ID ein.",
  keinLauf: "Wähle oben ein Modul, dann arbeitet Claude hier.",
  naechsterLauf: "Wähle oben ein Modul für den nächsten Lauf.",
  arbeitet: "Claude arbeitet …",
  startet: "Claude startet …",
  anlauf: "Claude startet. Das dauert ein paar Sekunden.",
  warteArbeitet: ["Claude arbeitet an deiner Antwort.", "Hier erscheinen gleich die nächsten Fragen."],
  warteStartet: ["Claude startet gerade.", "Hier erscheinen gleich die ersten Fragen."],
  zuerstProfil: "Zuerst das Profil anlegen: Ohne Profil weiß Claude nicht, was du anbietest.",
  wartetAntwort: "Claude wartet auf deine Antwort",
  wartetEntscheidung: "Claude wartet auf deine Entscheidung",
  titelAktiv: (modul) => `Claude arbeitet: ${modul}`,
  titelLetzter: (modul) => `Letzter Lauf: ${modul}`,
  titelLeer: "Noch kein Lauf",
  abbrechen: "Abbrechen",
  laufBeenden: "Lauf beenden",
  hinweisArbeitet: "Claude arbeitet … Senden geht, sobald Claude fertig ist.",
  hinweisKarte: "Claude wartet oben auf deine Entscheidung.",
  du: "Du",
  werkzeugFehler: "Ein Werkzeug meldet einen Fehler",
  abgelehnt: "Abgelehnt.",
  taetigkeiten: (n) => (n === 1 ? "1 Tätigkeit" : `${n} Tätigkeiten`),
  zuletzt: (n) => (n === 1 ? ": " : ", zuletzt: "),
  entwurfHinweis: "Wird als Entwurf in deinem Postfach angelegt. Verschickt wird nichts.",
  mehrere: "Mehrere Antworten möglich.",
  eigeneAntwort: "Eigene Antwort",
  standFehlt: "Die Übersicht ließ sich gerade nicht laden. Die Seite versucht es weiter.",
  keineDaten: "Noch keine Akquise-Daten in diesem Ordner.",
  profilAnlegen: "Profil anlegen",
  profilAendern: "Profil ändern",
  beispieldaten: "Mit Beispieldaten ausprobieren",
  keinProfil: "Noch kein Profil. Damit fängt alles an: Claude fragt dich nach deinem Angebot und deinen Wunschkunden.",
  deinProfil: "Dein Profil",
  profilZeigen: "Ansehen und ändern",
  profilZeile: "Profil",
  kontakt: "Kontakt",
  verlaufVon: (firma) => `Verlauf von ${firma}`,
  kontaktLaedt: "Lädt …",
  kontaktFehlt: "Diesen Kontakt gibt es nicht mehr, oder seine Datei lässt sich nicht lesen.",
  naechsterSchritt: "Nächster Schritt",
  faelligAm: (d) => `fällig am ${d}`,
  ueberfaelligSeit: (d) => `überfällig seit ${d}`,
  ansprechpartner: "Ansprechpartner",
  telefon: "Telefon",
  email: "E-Mail",
  website: "Website",
  erstkontakt: "Erstkontakt",
  weg: "Weg",
  versand: "Versand",
  betreff: "Betreff",
  verschicktAm: (d) => `verschickt am ${d}`,
  nochNichtVerschickt: "noch nicht verschickt",
  mailOeffnen: "Mail im Postfach öffnen",
  passung: "Warum diese Firma",
  punkte: (n) => `${n} von 10 Punkten`,
  verlauf: "Verlauf",
  verlaufLeer: "Noch keine Einträge.",
  verlaufHinweis: (firma) =>
    `Anrufe und Termine kommen hier dazu, sobald du sie Claude sagst: bei „Nachfassen“ zum Beispiel „${firma} hat angerufen, will ein Angebot“, bei „Stand“ „Termin mit ${firma} am 12.1.“.`,
  profilLeer: "Das Profil ließ sich gerade nicht lesen.",
  fragenHinweis: (n) => `Claude hat ${n} Fragen gestellt. Leeres Feld = Vorschlag übernehmen.`,
  freiAntworten: "Lieber frei antworten",
  jeFrage: "Je Frage antworten",
  vorschlagNehmen: "leer lassen = Vorschlag übernehmen",
  ordnerSatz: (ordner) => `Die Verknüpfung startet die Akquise für den Ordner „${ordner}“.`,
  verknuepfungLaeuft: "Lege die Verknüpfung an …",
  verknuepfungFertig: (name) => `Fertig: „${name}“ liegt auf deinem Desktop. Ein Doppelklick startet die Akquise.`,
  verknuepfungErneuern: "Verknüpfung erneuern",
  lesefehler: (namen) => `Diese Dateien konnte ich nicht lesen: ${namen.join(", ")}`,
  stand: (wann) => `Stand: ${wann} Uhr`,
  trichter: (n) => (n === 1 ? "Trichter (1 Kontakt)" : `Trichter (${n} Kontakte)`),
  zuTun: "Zu tun",
  nichtsOffen: "Nichts offen.",
  alleKontakte: "Alle Kontakte",
  keineKontakte: "Noch keine Kontakte. Starte oben „Kunden finden“.",
  seitlich: "Weitere Spalten rechts: seitlich scrollen.",
  ueberfaellig: (datum) => `überfällig seit ${datum}`,
  heute: "heute",
  // As in the vorlage: Branche and Ort under the Firma, here also the profile link.
  spalten: ["Firma", "Status", "Nächster Schritt", "Fällig"],
  oeffnen: "Kundenprofil öffnen",
  profilOeffnen: (firma) => `Kundenprofil ${firma} öffnen`,
  unbekannt: "unbekannt",
};

// Status names, order and "done" states as in skills/uebersicht/vorlage.html.
const STATUS = [
  ["neu", "neu"], ["entwurf", "Entwurf"], ["kontaktiert", "kontaktiert"], ["interesse", "Interesse"],
  ["frage", "Frage"], ["keine_antwort", "keine Antwort"], ["gespraech", "Gespräch"],
  ["gewonnen", "gewonnen"], ["absage", "Absage"], ["verloren", "verloren"],
];
const ERLEDIGT = new Set(["gewonnen", "absage", "verloren"]);
// Who wrote a line in the history (verlauf.von), in the words of the module buttons.
const VON_TEXT = {
  "kunden-finden": "Kunden finden", nachfassen: "Nachfassen", kundenprofil: "Kundenprofil",
  profil: "Profil", start: "Stand", uebersicht: "Übersicht", mensch: "du",
};
const WEG_TEXT = { email: "E-Mail", telefon: "Telefon", brief: "Brief", persoenlich: "Besuch", besuch: "Besuch" };
const PROFILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*\.html$/;

// The server decides the reason ("beendet": ended while Claude waited for the user).
const ENDE_TEXT = {
  beendet: "Lauf beendet.",
  abgebrochen: "Lauf abgebrochen.",
  zeit: "Lauf nach 30 Minuten ohne Eingabe beendet.",
  fehler: "Lauf wegen eines Fehlers beendet.",
};

// Cards whose lines read "name: value" (commands and file paths stay as they are).
const LABELLED_CARDS = new Set(["unbekannt", "postfach-lesen", "lesen"]);

const RESULT_TEXT = {
  erlauben: "Erlaubt",
  ablehnen: "Abgelehnt",
  immer: "Immer erlaubt",
  abgebrochen: "Abgebrochen",
};

const START_FALLBACK_MS = 3000; // "ende" normally arrives at once; start anyway after this
const RECONNECT_MS = 3000;
const STAND_MS = 5000; // overview refresh
const FOCUS_RETURN_MS = 10000; // a planned focus return is dropped after this

const state = {
  kontaktId: null, // contact whose history (Verlauf) is open
  token: null,
  lastSeq: 0,
  aktiv: false,
  modul: null,
  wartet: false,
  cards: new Map(), // Freigabe id -> card
  group: null, // current group of consecutive "taetigkeit" lines
  starting: false, // a start request is on its way
  confirm: null, // { action: "start" | "beenden", start, origin } waiting for "Ja" or "Nein"
  pendingStart: null, // start after the current run has ended
  focusReturn: null, // { from, targets, until }: see returnFocus()
  pendingTimer: null,
  sending: false,
  userMessages: 0, // "nachricht" events seen
  stopped: false, // page replaced (no token, ended): ignore everything
  events: null,
  kontaktAuswahl: false, // contacts came from /api/stand
  fieldCount: 0,
  turnText: "", // Claude's last text in the current turn: numbered questions get own fields
  fragen: [], // questions found in turnText
  fragenKey: null, // turnText the fields were built for
  frei: false, // the user chose one free answer field instead
  profil: null, // GET /api/profil
  profilKey: null,
  profilKeyAtStart: null, // profilKey when the current run started (finish card, KL-16)
  profilBeimStart: null, // true/false: was there a profile when the run started (title)
  ansicht: null, // "start" | "profil" | "normal" (KL-16)
  letzterFehler: "", // text of the last "fehler" event in this run
  anlauf: false, // the run started, Claude Code has not answered yet (loading bar)
  info: null, // GET /api/info
};

// Live overview from GET /api/stand.
const overview = {
  timer: null,
  inFlight: false,
  again: false, // a turn ended while a request was on its way: ask once more afterwards
  key: null, // last rendered data without "stand": render only when it changed
  data: null, // last rendered data, for a new render when only the profile changed
};

const $ = (id) => document.getElementById(id);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function button(text, className, onClick) {
  const b = el("button", className, text);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

function moduleName(modul) {
  return MODULE_NAMES[modul] ?? String(modul ?? "");
}

function moduleButton(modul) {
  return [...document.querySelectorAll(".module [data-modul]")].find((b) => b.dataset.modul === modul) ?? null;
}

// ---------------------------------------------------------------- focus

// Visible, enabled and in the page: something the keyboard can work with.
function isUsable(node) {
  return Boolean(
    node && node.isConnected && !node.disabled && !node.closest("[hidden]") && node.getClientRects().length > 0
  );
}

// The user is typing or deciding somewhere else (Kontakt list, own answer of a question,
// the Ja/Nein question): the focus stays there.
function busyElsewhere(field) {
  const active = document.activeElement;
  if (!active || active === field || active === document.body || !isUsable(active)) return false;
  if (active.closest("#rueckfrage")) return true;
  return active.matches("input, select, textarea") || active.isContentEditable;
}

// Claude waits: put the cursor into the answer field (or the first question field), unless
// the user is busy elsewhere or reads the Handbuch or the profile.
function focusAnswer() {
  if (document.querySelector("dialog:modal") || document.activeElement?.closest("#handbuch")) return;
  const fields = $("fragen-felder");
  const field = fields.hidden ? $("antwort-text") : fields.querySelector("textarea");
  if (!isUsable(field) || busyElsewhere(field)) return;
  state.focusReturn = null;
  field.focus({ preventScroll: true });
}

// The control that has the focus is about to go away or be disabled (Ja/Nein, the run
// button). Once it has, the focus goes to the first usable of targets(); dropped when the
// user has moved on to another control or after FOCUS_RETURN_MS.
function returnFocus(from, targets) {
  state.focusReturn = { from, targets, until: Date.now() + FOCUS_RETURN_MS };
  applyFocusReturn();
}

function applyFocusReturn() {
  const plan = state.focusReturn;
  if (!plan) return;
  if (Date.now() > plan.until) {
    state.focusReturn = null;
    return;
  }
  const active = document.activeElement;
  if (active && active !== document.body && isUsable(active)) {
    if (active !== plan.from) state.focusReturn = null; // the user moved on
    return; // otherwise the control is still there: wait
  }
  const target = plan.targets().find(isUsable);
  if (!target) return; // maybe later, for example once the module buttons are free again
  state.focusReturn = null;
  target.focus();
}

// ---------------------------------------------------------------- server access

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function api(method, url, body) {
  const init = { method, headers: { "x-akquise-token": state.token }, cache: "no-store" };
  if (method === "POST") {
    init.headers["content-type"] = "application/json";
    init.body = JSON.stringify(body ?? {});
  }
  let res;
  try {
    res = await fetch(url, init);
  } catch {
    throw new ApiError(0, TEXT.keineVerbindung);
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (res.status === 403) {
    showOnly(TEXT.keinZugang);
    throw new ApiError(403, TEXT.keinZugang);
  }
  if (!res.ok) {
    const message = data && typeof data.fehler === "string" && data.fehler ? data.fehler : TEXT.fehlgeschlagen;
    throw new ApiError(res.status, message);
  }
  return data;
}

// Replaces the whole page with one sentence (no token, page ended).
function showOnly(text) {
  state.stopped = true;
  if (state.events) state.events.close();
  clearTimeout(state.pendingTimer);
  clearInterval(overview.timer);
  document.body.replaceChildren(el("p", "nur", text));
}

function readToken() {
  const fromUrl = new URLSearchParams(location.search).get("t");
  if (fromUrl) {
    try {
      sessionStorage.setItem(TOKEN_KEY, fromUrl);
    } catch {
      // storage blocked: this load still works, a reload needs the link again
    }
    history.replaceState(null, "", "/");
    return fromUrl;
  }
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function showMessage(node, text) {
  node.textContent = text ?? "";
  node.hidden = !text;
}

// ---------------------------------------------------------------- events

function connect() {
  if (state.stopped) return;
  const source = new EventSource(`/api/ereignisse?t=${encodeURIComponent(state.token)}`);
  state.events = source;
  source.addEventListener("open", () => {
    $("verbindung").hidden = true;
  });
  source.addEventListener("message", (message) => {
    let ereignis;
    try {
      ereignis = JSON.parse(message.data);
    } catch {
      return;
    }
    handleLive(ereignis);
  });
  source.addEventListener("error", () => {
    if (state.stopped) return;
    $("verbindung").hidden = false;
    if (source.readyState !== EventSource.CLOSED) return; // the browser retries by itself
    // Given up (for example a 403 from a newer helper): check the token, then try again.
    source.close();
    api("GET", "/api/ping")
      .catch(() => {})
      .then(() => {
        if (!state.stopped) setTimeout(connect, RECONNECT_MS);
      });
  });
}

function handleLive(ereignis) {
  const log = $("verlauf");
  const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
  const waited = state.wartet;
  const isNew = ereignis && typeof ereignis.seq === "number" && ereignis.seq > state.lastSeq;
  handle(ereignis);
  update();
  if (atBottom) log.scrollTop = log.scrollHeight;
  // A finished turn (or run) may have changed the files: refresh the overview right away.
  if (isNew && (ereignis.art === "bereit" || ereignis.art === "ende")) {
    refreshStand(true);
    refreshProfil();
  }
  // Claude just finished a turn: the cursor goes into the answer field (text typed while
  // Claude worked is still there and can be sent now).
  if (!waited && state.wartet && state.aktiv) focusAnswer();
}

// Applies one event; events up to the last known seq were seen already (the stream
// replays the current run on every connect).
// Events that show Claude Code is up (or gave up): the loading bar goes.
const ANLAUF_ENDE = new Set(["text", "taetigkeit", "werkzeug-fehler", "freigabe", "bereit", "fehler", "ende"]);

function handle(ereignis) {
  if (!ereignis || typeof ereignis.seq !== "number" || ereignis.seq <= state.lastSeq) return;
  state.lastSeq = ereignis.seq;
  if (state.anlauf && ANLAUF_ENDE.has(ereignis.art)) endAnlauf();
  switch (ereignis.art) {
    case "start":
      startRun(ereignis.modul);
      break;
    case "nachricht":
      state.wartet = false;
      state.userMessages++;
      state.turnText = "";
      showUserMessage(ereignis.text);
      break;
    case "text":
      state.turnText = String(ereignis.text ?? "");
      showClaudeText(ereignis.text);
      break;
    case "taetigkeit":
      showActivity(ereignis.kurz);
      break;
    case "werkzeug-fehler":
      showToolError(ereignis.text);
      break;
    case "abgelehnt":
      // The user's own decision, not an error: a quiet line.
      append(el("p", "abgelehnt", TEXT.abgelehnt));
      break;
    case "freigabe":
      showCard(ereignis);
      break;
    case "freigabe-erledigt":
      closeCard(state.cards.get(ereignis.id), ereignis.entscheidung, ereignis.antworten);
      break;
    case "bereit":
      state.wartet = true; // a failed turn already came as "fehler"
      break;
    case "fehler":
      state.letzterFehler = String(ereignis.text ?? TEXT.fehlgeschlagen);
      append(el("div", "fehler-box", ereignis.text ?? TEXT.fehlgeschlagen));
      break;
    case "ende":
      endRun(ereignis.grund);
      break;
    default:
  }
}

function append(node) {
  state.group = null;
  $("verlauf").append(node);
}

function startRun(modul) {
  state.aktiv = true;
  state.wartet = false;
  state.modul = modul;
  state.turnText = "";
  state.cards.clear();
  state.group = null;
  state.profilKeyAtStart = state.profilKey;
  state.profilBeimStart = state.profilKey === null ? null : state.profil !== null;
  state.letzterFehler = "";
  $("verlauf").replaceChildren(anlaufNode());
  state.anlauf = true;
  showMessage($("meldung"), "");
  showMessage($("antwort-fehler"), "");
}

// Claude Code needs a few seconds to start: a moving bar shows that something happens
// until Claude's first output (Befund Dennis 11.12.).
function anlaufNode() {
  const box = el("div", "anlauf");
  box.id = "anlauf";
  box.setAttribute("role", "progressbar");
  box.setAttribute("aria-label", TEXT.startet);
  box.append(el("p", "anlauf-text", TEXT.anlauf), el("div", "anlauf-balken"));
  return box;
}

function endAnlauf() {
  state.anlauf = false;
  $("anlauf")?.remove();
}

function endRun(grund) {
  state.aktiv = false;
  state.wartet = false;
  append(el("p", "ende", Object.hasOwn(ENDE_TEXT, grund) ? ENDE_TEXT[grund] : ENDE_TEXT.beendet));
  // KL-16: a failed first start goes back to the start screen, which hides the run panel:
  // the reason goes above the start buttons instead of vanishing with the panel.
  if (grund === "fehler" && chooseView(state) === "start") {
    showMessage($("meldung"), state.letzterFehler || ENDE_TEXT.fehler);
  }
  if (state.pendingStart) {
    const next = state.pendingStart;
    state.pendingStart = null;
    clearTimeout(state.pendingTimer);
    startModule(next);
  }
}

function showUserMessage(text) {
  const box = el("div", "du");
  box.append(el("p", "wer", TEXT.du), el("p", "du-text", text ?? ""));
  append(box);
}

function showClaudeText(text) {
  const box = el("div", "claude-text");
  box.innerHTML = markdownToHtml(String(text ?? "")); // escapes everything first
  append(box);
}

function showActivity(kurz) {
  const line = String(kurz ?? "");
  let group = state.group;
  if (!group) {
    const details = el("details", "taetigkeiten");
    const summary = el("summary");
    const count = el("span", "anzahl");
    const joint = document.createTextNode("");
    const last = el("span", "letzte");
    summary.append(count, joint, last);
    const list = el("ul");
    details.append(summary, list);
    append(details);
    group = state.group = { count, joint, last, list, n: 0 };
  }
  group.n++;
  group.list.append(el("li", null, line));
  group.count.textContent = TEXT.taetigkeiten(group.n);
  group.joint.data = TEXT.zuletzt(group.n);
  group.last.textContent = line;
}

function showToolError(text) {
  const detail = String(text ?? "").trim();
  append(el("p", "werkzeug-fehler", detail ? `${TEXT.werkzeugFehler}: ${detail}` : `${TEXT.werkzeugFehler}.`));
}

// ---------------------------------------------------------------- Freigabe cards

// "Betreff: Re: Termin" -> label "Betreff:" in bold, the rest as plain text.
function labelledLine(text) {
  const line = el("p", "zeile");
  const m = /^([^:\n]{1,20}):\s/.exec(text);
  if (!m) {
    line.textContent = text;
    return line;
  }
  line.append(el("span", "zeile-name", `${m[1]}:`), document.createTextNode(` ${text.slice(m[0].length)}`));
  return line;
}

function showCard(ereignis) {
  const id = String(ereignis.id ?? "");
  const fragen = Array.isArray(ereignis.fragen) ? ereignis.fragen.filter((f) => f && typeof f === "object") : [];
  const isQuestion = ereignis.freigabeArt === "frage" && fragen.length > 0;
  const isDraft = ereignis.freigabeArt === "entwurf";
  const root = el("section", "karte");
  // The kind only picks a style (for example commands in a code font).
  if (typeof ereignis.freigabeArt === "string" && /^[a-z-]{1,40}$/.test(ereignis.freigabeArt)) {
    root.classList.add(`art-${ereignis.freigabeArt}`);
  }
  if (isDraft) root.classList.add("entwurf");
  root.append(el("p", "karte-art", isQuestion ? "Frage" : "Freigabe"));
  root.append(el("h3", "karte-titel", ereignis.titel || (isQuestion ? "Claude fragt" : "Freigabe")));
  // A tool that may send or publish something: the warning comes before anything else.
  const warnung = typeof ereignis.warnung === "string" && ereignis.warnung ? ereignis.warnung : "";
  const warning = warnung ? el("p", "karte-warnung", warnung) : null;
  if (warning) root.append(warning);

  const zeilen = Array.isArray(ereignis.zeilen) ? ereignis.zeilen.map((z) => String(z ?? "")) : [];
  if (isDraft) {
    // "An: …" (and "Cc: …", "Bcc: …") up to "Betreff: …", then the text of the mail in its
    // own readable block.
    const betreff = zeilen.findIndex((z) => z.startsWith("Betreff:"));
    const kopf = zeilen.slice(0, betreff >= 0 ? betreff + 1 : 2);
    for (const zeile of kopf) if (zeile) root.append(labelledLine(zeile));
    const body = zeilen.slice(kopf.length).join("\n");
    if (body.trim()) root.append(el("div", "entwurf-text", body));
  } else if (LABELLED_CARDS.has(ereignis.freigabeArt)) {
    // "Suche: …", "Ordner: …", "Werkzeug: …": the name in bold, all lines visible.
    for (const zeile of zeilen) root.append(labelledLine(zeile));
  } else {
    for (const zeile of zeilen) root.append(el("p", "zeile", zeile));
  }

  const card = { id, root, open: true, busy: false, isQuestion, questions: [], sent: "", note: null, warning };
  if (isQuestion) card.questions = fragen.map((f) => buildQuestion(card, f, fragen.length === 1));

  const buttons = el("div", "knoepfe");
  if (isQuestion) {
    card.sendButton = button(fragen.length > 1 ? "Antworten senden" : "Antwort senden", "primaer", () => sendAnswers(card));
    buttons.append(card.sendButton);
  } else {
    buttons.append(button("Erlauben", "primaer", () => decide(card, { entscheidung: "erlauben" })));
  }
  buttons.append(button("Ablehnen", null, () => decide(card, { entscheidung: "ablehnen" })));
  card.buttons = buttons;
  card.error = el("p", "karten-fehler");
  card.error.setAttribute("role", "alert");
  card.error.hidden = true;
  card.result = el("p", "ergebnis");
  card.result.hidden = true;
  if (isDraft) {
    card.note = el("p", "entwurf-hinweis", TEXT.entwurfHinweis);
    root.append(card.note);
  }
  root.append(buttons, card.error, card.result);

  state.cards.set(id, card);
  // KL-16: in the profile view open cards wait on the right, next to the answer field.
  if (chooseView(state) === "profil") $("offene-karten").append(root);
  else append(root);
  refreshCard(card);
}

function buildQuestion(card, frage, single) {
  const multi = frage.multiSelect === true;
  const set = el("fieldset", "frage");
  const legend = el("legend");
  if (frage.header) legend.append(el("span", "frage-kopf", frage.header));
  legend.append(el("span", "frage-text", frage.question ?? ""));
  set.append(legend);
  if (multi) set.append(el("p", "hinweis", TEXT.mehrere));

  const q = { text: String(frage.question ?? ""), multi, set, options: [], input: null };
  const options = Array.isArray(frage.options) ? frage.options : [];
  const box = el("div", "optionen");
  // Options with a description read better as a list, one under the other.
  if (options.some((o) => o && o.description)) box.classList.add("mit-text");
  for (const option of options) {
    const label = String((option && option.label) ?? "");
    const b = el("button", "option");
    b.type = "button";
    b.setAttribute("aria-pressed", "false");
    b.append(el("span", "option-label", label));
    if (option && option.description) b.append(el("span", "option-text", option.description));
    const entry = { label, button: b, chosen: false };
    b.addEventListener("click", () => {
      if (!card.open || card.busy) return;
      if (multi) {
        entry.chosen = !entry.chosen;
      } else {
        for (const o of q.options) o.chosen = o === entry;
        q.input.value = "";
      }
      refreshCard(card);
      // One question with one answer: a click answers it, like Enter in the terminal.
      if (single && !multi) sendAnswers(card);
    });
    q.options.push(entry);
    box.append(b);
  }
  set.append(box);

  const fieldId = `eigene-antwort-${++state.fieldCount}`;
  const label = el("label", "eigen-label", TEXT.eigeneAntwort);
  label.htmlFor = fieldId;
  q.input = el("input", "eigen");
  q.input.type = "text";
  q.input.id = fieldId;
  q.input.autocomplete = "off";
  q.input.addEventListener("input", () => {
    if (!multi && q.input.value.trim()) for (const o of q.options) o.chosen = false;
    refreshCard(card);
  });
  q.input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.isComposing) {
      event.preventDefault();
      sendAnswers(card);
    }
  });
  set.append(label, q.input);
  card.root.append(set);
  return q;
}

function answerOf(q) {
  const own = q.input.value.trim();
  const chosen = q.options.filter((o) => o.chosen).map((o) => o.label);
  if (q.multi) return [...chosen, own].filter(Boolean).join(", ");
  return own || chosen[0] || "";
}

function refreshCard(card) {
  for (const q of card.questions) {
    q.set.disabled = !card.open || card.busy;
    for (const o of q.options) o.button.setAttribute("aria-pressed", String(o.chosen));
  }
  for (const b of card.buttons.querySelectorAll("button")) b.disabled = !card.open || card.busy;
  if (card.sendButton && card.open && !card.busy) {
    card.sendButton.disabled = !card.questions.every((q) => answerOf(q) !== "");
  }
}

function sendAnswers(card) {
  if (!card.open || card.busy) return;
  const antworten = {};
  for (const q of card.questions) {
    const answer = answerOf(q);
    if (!answer) return; // every question needs an answer first
    antworten[q.text] = answer;
  }
  card.sent = Object.values(antworten).join("; ");
  decide(card, { entscheidung: "erlauben", antworten });
}

async function decide(card, body) {
  if (!card.open || card.busy) return;
  card.busy = true; // stays until "freigabe-erledigt" arrives
  showMessage(card.error, "");
  refreshCard(card);
  try {
    await api("POST", `/api/freigabe/${encodeURIComponent(card.id)}`, body);
  } catch (err) {
    if (state.stopped) return;
    showMessage(card.error, err.message);
    if (err.status !== 404) card.busy = false; // 404: no longer open, nothing to retry
    refreshCard(card);
  }
}

// antworten: the answers of a question as the server keeps them, so the text is back
// after a reload, where card.sent is empty.
function closeCard(card, entscheidung, antworten) {
  if (!card || !card.open) return;
  card.open = false;
  card.busy = false;
  card.root.classList.add("erledigt");
  card.buttons.remove();
  if (card.note) card.note.remove(); // "wird angelegt" is no longer the open question
  if (card.warning) card.warning.remove(); // so is "Im Zweifel ablehnen"
  showMessage(card.error, "");
  let text = RESULT_TEXT[entscheidung] ?? "Nicht mehr offen";
  if (card.isQuestion && entscheidung === "erlauben") {
    const values = antworten && typeof antworten === "object" ? Object.values(antworten).map(String) : [];
    const sent = card.sent || values.join("; ");
    text = sent ? `Beantwortet: ${sent}` : "Beantwortet";
  }
  showMessage(card.result, text);
  // An answered card joins the log on the left, where it belongs in time (KL-16).
  if (card.root.parentElement === $("offene-karten")) append(card.root);
  refreshCard(card);
}

// ---------------------------------------------------------------- run state

function update() {
  const view = chooseView(state);
  const name = moduleName(state.modul);
  let title = state.aktiv
    ? TEXT.titelAktiv(name)
    : state.modul
      ? TEXT.titelLetzter(name)
      : TEXT.titelLeer;
  if (view === "profil") title = state.profilBeimStart === true ? TEXT.profilAendern : TEXT.profilAnlegen;
  if ($("lauf-titel").textContent !== title) $("lauf-titel").textContent = title;
  // While Claude waits for the user, stopping is not an interruption: "Lauf beenden".
  const abort = $("abbrechen");
  if (!state.aktiv && !abort.hidden && document.activeElement === abort) {
    // The run ended by itself while the button had the focus.
    returnFocus(abort, () => [moduleButton(state.modul), $("antwort-text")]);
  }
  abort.hidden = !state.aktiv;
  const abortText = state.wartet ? TEXT.laufBeenden : TEXT.abbrechen;
  if (abort.textContent !== abortText) abort.textContent = abortText;

  const openCard = [...state.cards.values()].some((c) => c.open);
  const waiting = state.aktiv && (openCard || state.wartet);
  // KL-16: the status sits pinned below the log, as in the Claude app and the terminal.
  const status = $("claude-status");
  let text = "";
  if (!state.aktiv) text = state.modul ? TEXT.naechsterLauf : TEXT.keinLauf;
  else if (openCard) text = TEXT.wartetEntscheidung;
  else if (state.wartet) text = TEXT.wartetAntwort;
  else text = state.anlauf ? TEXT.startet : TEXT.arbeitet;
  if (status.textContent !== text) status.textContent = text;
  status.classList.toggle("wartet", waiting);
  status.classList.toggle("arbeitet", state.aktiv && !waiting);

  for (const line of document.querySelectorAll(".flaeche-wartet")) line.hidden = !waiting;

  // KL-16, profile view: the finish card once the profile is saved, the wait hint while
  // Claude works and nothing waits on the right.
  const fertig = view === "profil" && showFinishCard({ ...state, openCard, profilKeyAtStart: state.profilKeyAtStart });
  if ($("profil-fertig").hidden === fertig) $("profil-fertig").hidden = !fertig;
  const warte = view === "profil" && state.aktiv && !waiting;
  if ($("warte-hinweis").hidden === warte) $("warte-hinweis").hidden = !warte;
  const warteText = state.anlauf ? TEXT.warteStartet : TEXT.warteArbeitet;
  $("warte-hinweis").querySelectorAll(".s").forEach((s, i) => {
    if (s.textContent !== warteText[i]) s.textContent = warteText[i];
  });

  // The field stays open while Claude works, so nothing typed gets lost; only sending waits.
  $("antwort-text").disabled = !state.aktiv;
  const felder = updateQuestionFields(state.aktiv && state.wartet && !openCard);
  const ready = state.aktiv && state.wartet && !state.sending;
  $("senden").disabled = !(ready && (!felder || composeAnswer(state.fragen, fieldValues()) !== ""));
  let hint = "";
  if (state.aktiv && !state.wartet) hint = openCard ? TEXT.hinweisKarte : TEXT.hinweisArbeitet;
  else if (felder) hint = TEXT.fragenHinweis(state.fragen.length);
  const hintNode = $("antwort-hinweis");
  if (hintNode.textContent !== hint) hintNode.textContent = hint;

  const blocked = state.starting || state.pendingStart !== null;
  for (const b of document.querySelectorAll("[data-modul], [data-start]")) b.disabled = blocked;
  // O1: once the page knows there is no profile yet, only "Profil" can start (and the
  // example data from the overview); the other modules need the profile.
  const ohneProfil = state.profilKey !== null && state.profil === null;
  for (const b of document.querySelectorAll(".module [data-modul]")) {
    const gesperrt = ohneProfil && b.dataset.modul !== "profil";
    if (gesperrt) b.disabled = true;
    if (gesperrt) b.title = TEXT.zuerstProfil;
    else b.removeAttribute("title");
  }
  for (const b of document.querySelectorAll(".module [data-modul]")) {
    if (state.aktiv && b.dataset.modul === state.modul) b.setAttribute("aria-current", "true");
    else b.removeAttribute("aria-current");
  }
  applyView(view);
  applyFocusReturn();
}

// KL-16: one class on #app picks the layout ("ansicht-start", "ansicht-profil",
// "ansicht-normal"); CSS does the rest. "ohne-profil" hides the module bar in the profile
// view while there is no profile yet (only "Profil" could start anyway).
function applyView(view) {
  const app = $("app");
  const before = state.ansicht;
  state.ansicht = view;
  for (const name of ["start", "profil", "normal"]) app.classList.toggle(`ansicht-${name}`, name === view);
  app.classList.toggle("ohne-profil", state.profilKey !== null && state.profil === null);
  const start = $("startflaeche");
  if (start.hidden !== (view !== "start")) start.hidden = view !== "start";
  // Open cards follow the view (after a reload the profile may become known only after the
  // cards were replayed): right in the profile view, else in the log. Moved, never rebuilt.
  const box = $("offene-karten");
  for (const card of state.cards.values()) {
    if (!card.open) continue;
    const inBox = card.root.parentElement === box;
    if (view === "profil" && !inBox) box.append(card.root);
    else if (view !== "profil" && inBox) append(card.root);
  }
  // Back on the start screen (first profile aborted or failed): the focus was in the run
  // panel, which is gone now.
  if (view === "start" && before === "profil") {
    const active = document.activeElement;
    if (!active || active === document.body || !active.offsetParent) start.querySelector("[data-start]").focus();
  }
}

// ---------------------------------------------------------------- actions

function selectedContact() {
  return state.kontaktAuswahl ? $("kontakt-auswahl").value : $("kontakt-id").value.trim();
}

// origin: the button that was clicked; the focus goes back there after the question.
function onModuleClick(modul, origin) {
  showMessage($("meldung"), "");
  const start = { modul };
  if (modul === "kundenprofil") {
    const kontaktId = selectedContact();
    if (!kontaktId) {
      showMessage($("meldung"), state.kontaktAuswahl ? TEXT.kontaktWaehlen : TEXT.kontaktEingeben);
      return;
    }
    start.kontaktId = kontaktId; // only when set: null is rejected by the server
  }
  if (state.aktiv && needsConfirm()) {
    showConfirm({ action: "start", start, origin }, TEXT.rueckfrage(moduleName(modul)));
    return;
  }
  abortThenStart(start);
}

// O3: a run that only waits for a text answer (nothing typed, no open card) ends without a
// question; while Claude works, a card is open or the user has typed something, ask first.
function needsConfirm() {
  if (!state.wartet) return true;
  if ([...state.cards.values()].some((c) => c.open)) return true;
  if ($("antwort-text").value.trim() !== "") return true;
  return fieldValues().some((v) => String(v ?? "").trim() !== "");
}

function onEndClick() {
  if (state.aktiv) {
    showConfirm({ action: "beenden", origin: $("beenden") }, TEXT.rueckfrageBeenden);
    return;
  }
  endUi();
}

function showConfirm(confirm, text) {
  state.confirm = confirm;
  $("rueckfrage-text").textContent = text;
  $("rueckfrage").hidden = false;
  $("rueckfrage-nein").focus();
}

function hideConfirm() {
  $("rueckfrage").hidden = true;
  state.confirm = null;
}

function onConfirmYes() {
  const confirm = state.confirm;
  hideConfirm();
  if (!confirm) return;
  // Both calls first disable their buttons (synchronously), so the focus waits for them.
  if (confirm.action === "beenden") {
    endUi();
    returnFocus($("rueckfrage-ja"), () => [$("beenden")]); // only used if ending fails
    return;
  }
  abortThenStart(confirm.start);
  // The module buttons are blocked until the new run has started.
  returnFocus($("rueckfrage-ja"), () => [confirm.origin, moduleButton(confirm.start.modul)]);
}

function onConfirmNo() {
  const confirm = state.confirm;
  hideConfirm();
  returnFocus($("rueckfrage-nein"), () => [confirm?.origin, $("antwort-text")]);
}

async function abortThenStart(start) {
  if (!state.aktiv) return startModule(start);
  state.pendingStart = start;
  update();
  try {
    await api("POST", "/api/lauf/abbrechen");
  } catch (err) {
    if (state.stopped) return;
    state.pendingStart = null;
    showMessage($("meldung"), err.message);
    update();
    return;
  }
  clearTimeout(state.pendingTimer);
  state.pendingTimer = setTimeout(() => {
    if (!state.pendingStart) return;
    const next = state.pendingStart;
    state.pendingStart = null;
    startModule(next);
  }, START_FALLBACK_MS);
}

async function startModule(start) {
  state.starting = true;
  update();
  try {
    await api("POST", "/api/lauf/start", start);
  } catch (err) {
    if (!state.stopped) showMessage($("meldung"), err.message);
  } finally {
    state.starting = false;
    if (!state.stopped) update();
  }
}

async function abortRun() {
  const b = $("abbrechen");
  if (b.disabled || !state.aktiv) return;
  const modul = state.modul;
  returnFocus(b, () => [moduleButton(modul), $("antwort-text")]);
  b.disabled = true;
  let failed = false;
  try {
    await api("POST", "/api/lauf/abbrechen");
  } catch (err) {
    if (state.stopped) return;
    failed = true;
    // The run goes on: the planned move to the module buttons no longer applies.
    state.focusReturn = null;
    showMessage($("meldung"), err.message);
  } finally {
    b.disabled = false;
  }
  if (failed && (!document.activeElement || document.activeElement === document.body) && isUsable(b)) b.focus();
}

async function sendMessage() {
  const field = $("antwort-text");
  const fromFields = !$("fragen-felder").hidden;
  const text = fromFields ? composeAnswer(state.fragen, fieldValues()) : field.value;
  if (!text.trim() || !state.aktiv || !state.wartet || state.sending) return;
  state.sending = true;
  const seen = state.userMessages;
  showMessage($("antwort-fehler"), "");
  if (!fromFields) field.value = ""; // free for the next message while this one is on its way
  update();
  try {
    await api("POST", "/api/lauf/nachricht", { text });
    // Claude works now. If the event stream has not said so yet, do not offer sending
    // again in the meantime; if it has, its events (maybe already "bereit") count.
    if (state.userMessages === seen) state.wartet = false;
    if (fromFields) for (const f of $("fragen-felder").querySelectorAll("textarea")) f.value = "";
  } catch (err) {
    if (state.stopped) return;
    // Nothing is lost: the text comes back, in front of anything typed since (the
    // question fields keep their values anyway).
    if (!fromFields) field.value = field.value ? `${text}\n${field.value}` : text;
    showMessage($("antwort-fehler"), err.message);
  } finally {
    state.sending = false;
    if (!state.stopped) update();
  }
}

async function endUi() {
  const b = $("beenden");
  b.disabled = true;
  state.stopped = true; // the closing event stream must not show "Verbindung unterbrochen"
  try {
    await api("POST", "/api/beenden");
  } catch (err) {
    if (err.status === 403) return;
    state.stopped = false;
    b.disabled = false;
    showMessage($("meldung"), err.message);
    applyFocusReturn();
    return;
  }
  showOnly(TEXT.beendet);
}

// ---------------------------------------------------------------- live overview

function datum(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(typeof iso === "string" ? iso : "");
  return m ? `${m[3]}.${m[2]}.${m[1]}` : String(iso ?? "");
}

function rang(status) {
  const i = STATUS.findIndex(([key]) => key === status);
  return i < 0 ? STATUS.length : i;
}

function statusLabel(status) {
  const i = rang(status);
  return i < STATUS.length ? STATUS[i][1] : status ? String(status) : TEXT.unbekannt;
}

// "ueber" (overdue, red), "heute" (due today, orange) or "" as in the vorlage.
function lage(k, heute) {
  if (!k.faellig || ERLEDIGT.has(k.status)) return "";
  if (k.faellig < heute) return "ueber";
  if (k.faellig === heute) return "heute";
  return "";
}

function byFirma(a, b) {
  return String(a.firma ?? "").localeCompare(String(b.firma ?? ""), "de", { numeric: true });
}

// Asks the server for the overview; skipped while a request is on its way. `force` (a turn
// just ended) queues one more request instead, so a change is never missed.
async function refreshStand(force = false) {
  if (state.stopped) return;
  if (overview.inFlight) {
    if (force) overview.again = true;
    return;
  }
  overview.inFlight = true;
  let data = null;
  try {
    data = await api("GET", "/api/stand");
  } catch {
    data = null; // 403 already replaced the page; otherwise try again on the next tick
  }
  overview.inFlight = false;
  if (state.stopped) return;
  if (data && typeof data === "object" && !Array.isArray(data)) applyStand(data);
  else if (overview.key === null) $("uebersicht").replaceChildren(el("p", "leer", TEXT.standFehlt));
  if (overview.again) {
    overview.again = false;
    refreshStand();
  }
}

function applyStand(data) {
  const { stand, ...rest } = data;
  const key = JSON.stringify(rest);
  if (key !== overview.key) {
    overview.key = key;
    renderStand(rest);
    refreshProfil();
    if ($("kontakt-flaeche").open) loadKontakt();
  }
  const line = rest.vorhanden === true && typeof stand === "string" && stand ? TEXT.stand(stand) : "";
  const standLine = $("stand-zeile");
  if (standLine.textContent !== line) standLine.textContent = line;
}

function renderStand(data) {
  overview.data = data;
  const vorhanden = data.vorhanden === true;
  const kontakte = vorhanden && Array.isArray(data.kontakte)
    ? data.kontakte.filter((k) => k && typeof k === "object" && !Array.isArray(k))
    : [];
  const profil = vorhanden && data.profil && typeof data.profil === "object" ? data.profil : null;

  const parts = profil ? [profil.name, profil.firma, profil.region].filter((v) => typeof v === "string" && v) : [];
  $("kopf-profil").textContent = parts.join(", ");
  $("google-hinweis").hidden = !(vorhanden && data.googlePruefen === true);
  updateContactChoice(kontakte);

  // Keep the reader's place: the overview is rebuilt as a whole.
  const box = $("uebersicht");
  const top = box.scrollTop;
  const left = box.querySelector(".kontakte-rahmen")?.scrollLeft ?? 0;
  box.replaceChildren(...(vorhanden ? overviewNodes(data, kontakte, profil) : emptyNodes()));
  const rahmen = box.querySelector(".kontakte-rahmen");
  watchTableWidth(rahmen); // before restoring the place: the hint line adds height
  if (rahmen) rahmen.scrollLeft = left;
  box.scrollTop = top;
  update(); // new start buttons follow the blocked state
}

function emptyNodes() {
  const knoepfe = el("div", "knoepfe");
  knoepfe.append(startButton(TEXT.profilAnlegen, "profil", "primaer"), startButton(TEXT.beispieldaten, "stand"));
  return [el("p", "keine-daten", TEXT.keineDaten), knoepfe];
}

function startButton(text, modul, className = null) {
  const b = button(text, className, () => onModuleClick(modul, b));
  b.dataset.start = modul;
  return b;
}

function overviewNodes(data, kontakte, profil) {
  const heute = typeof data.heute === "string" ? data.heute : "";
  const nodes = [profil ? profileBox(profil) : noProfileBox()];
  const fehler = Array.isArray(data.fehler) ? data.fehler.filter((f) => typeof f === "string" && f) : [];
  if (fehler.length) nodes.push(el("p", "lesefehler", TEXT.lesefehler(fehler)));

  // Funnel: number of contacts per status, in contract order
  nodes.push(el("h3", null, TEXT.trichter(kontakte.length)));
  const trichter = el("div", "trichter");
  for (const [key, label] of STATUS) {
    const n = kontakte.filter((k) => k.status === key).length;
    const stufe = el("div", n ? "stufe" : "stufe null");
    stufe.append(el("b", null, n), el("span", null, label));
    trichter.append(stufe);
  }
  nodes.push(trichter);

  // To do: open next steps sorted by due date
  nodes.push(el("h3", null, TEXT.zuTun));
  const offen = kontakte
    .filter((k) => k.faellig && k.was && !ERLEDIGT.has(k.status))
    .sort((a, b) => (a.faellig < b.faellig ? -1 : a.faellig > b.faellig ? 1 : 0));
  if (!offen.length) {
    nodes.push(el("p", "leer", TEXT.nichtsOffen));
  } else {
    const liste = el("ul", "todo");
    for (const k of offen) {
      const l = lage(k, heute);
      const li = el("li", l);
      li.append(el("div", "wann", l === "ueber" ? TEXT.ueberfaellig(datum(k.faellig)) : l === "heute" ? TEXT.heute : datum(k.faellig)));
      const was = el("div");
      was.append(firmButton(k), document.createTextNode(`: ${k.was}`));
      li.append(was);
      liste.append(li);
    }
    nodes.push(liste);
  }

  // All contacts
  nodes.push(el("h3", null, TEXT.alleKontakte));
  if (!kontakte.length) {
    nodes.push(el("p", "leer", TEXT.keineKontakte));
    return nodes;
  }
  const table = el("table", "kontakte");
  const kopf = el("tr");
  for (const t of TEXT.spalten) kopf.append(el("th", null, t));
  const thead = el("thead");
  thead.append(kopf);
  const tbody = el("tbody");
  const sorted = kontakte.slice().sort((a, b) => rang(a.status) - rang(b.status) || byFirma(a, b));
  for (const k of sorted) {
    const tr = el("tr");
    const firma = el("td", "firma");
    firma.append(firmButton(k));
    const info = [k.branche, k.ort].filter((v) => typeof v === "string" && v).join(", ");
    if (info) firma.append(el("span", "klein", info));
    const link = profileLink(k);
    if (link) firma.append(link);
    const status = el("td");
    status.append(el("span", "status-name", statusLabel(k.status)));
    const l = lage(k, heute);
    // Up to 1100 px the Fällig column is hidden and the same date shows under the next step.
    const was = el("td", null, k.was ?? "");
    if (k.faellig) was.append(el("span", l ? `faellig-zeile ${l}` : "faellig-zeile", datum(k.faellig)));
    tr.append(firma, status, was, el("td", l ? `faellig ${l}` : "faellig", datum(k.faellig)));
    tbody.append(tr);
  }
  table.append(thead, tbody);
  const rahmen = el("div", "kontakte-rahmen");
  rahmen.append(table);
  const hinweis = el("p", "tabelle-hinweis", TEXT.seitlich);
  hinweis.hidden = true; // see markWideTable()
  nodes.push(hinweis, rahmen);
  return nodes;
}

// The name of a firm in the overview opens its history (Verlauf).
function firmButton(k) {
  const b = button(k.firma, "firma-knopf", () => openKontakt(k.id));
  b.setAttribute("aria-label", TEXT.verlaufVon(String(k.firma ?? "")));
  b.setAttribute("aria-haspopup", "dialog");
  return b;
}

// In a window of about 1024 px the contact table is wider than its column. Then a line above
// it says so, because the sideways scrollbar sits at the bottom of a long table.
const tableWatch = typeof ResizeObserver === "function" ? new ResizeObserver(markWideTable) : null;

function watchTableWidth(rahmen) {
  if (tableWatch) {
    tableWatch.disconnect();
    if (rahmen) {
      tableWatch.observe(rahmen); // the window or column changed
      tableWatch.observe(rahmen.firstElementChild); // the table changed, for example once the font is in
    }
  }
  markWideTable();
}

function markWideTable() {
  const box = $("uebersicht");
  if (!box) return; // showOnly() replaced the page (after "Oberfläche beenden"), the observer may still fire once
  const rahmen = box.querySelector(".kontakte-rahmen");
  const hint = box.querySelector(".tabelle-hinweis");
  if (!rahmen || !hint) return;
  const wide = rahmen.scrollWidth > rahmen.clientWidth + 1;
  if (hint.hidden === wide) hint.hidden = !wide;
}

function profileLink(k) {
  // The server passes only names of existing files in akquise/profile/.
  if (typeof k.kundenprofil !== "string" || !PROFILE_NAME.test(k.kundenprofil)) return null;
  const a = el("a", "profil-link", TEXT.oeffnen);
  a.href = `/profile/${encodeURIComponent(k.kundenprofil)}?t=${encodeURIComponent(state.token)}`;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.setAttribute("aria-label", TEXT.profilOeffnen(String(k.firma ?? "")));
  return a;
}

// Kundenprofil: a list of the contacts (Interesse first, then by firma) once /api/stand
// has some, otherwise a text field for the Kontakt-ID. The choice survives refreshes.
function updateContactChoice(kontakte) {
  const usable = kontakte.filter((k) => typeof k.id === "string" && k.id);
  const sorted = [
    ...usable.filter((k) => k.status === "interesse").sort(byFirma),
    ...usable.filter((k) => k.status !== "interesse").sort(byFirma),
  ];
  state.kontaktAuswahl = sorted.length > 0;
  $("kontakt-auswahl-feld").hidden = !state.kontaktAuswahl;
  $("kontakt-id-feld").hidden = state.kontaktAuswahl;
  const select = $("kontakt-auswahl");
  const previous = select.value;
  select.replaceChildren(
    ...sorted.map((k) => {
      const option = el("option", null, `${k.firma || k.id} (${statusLabel(k.status)})`);
      option.value = k.id;
      return option;
    })
  );
  if (sorted.some((k) => k.id === previous)) select.value = previous;
}

// ---------------------------------------------------------------- profile (Modul 1)

async function refreshProfil() {
  if (state.stopped) return;
  let data = null;
  try {
    data = await api("GET", "/api/profil");
  } catch {
    return; // the next turn or overview change asks again
  }
  if (state.stopped || !data || typeof data !== "object" || Array.isArray(data)) return;
  const key = JSON.stringify(data);
  if (key === state.profilKey) return;
  // A run replayed after a reload started before the profile was known: take the profile
  // as it is now as the run's start (no finish card for changes made before the reload).
  if (state.aktiv && state.profilKeyAtStart === null) {
    state.profilKeyAtStart = key;
    state.profilBeimStart = data.vorhanden === true;
  }
  state.profilKey = key;
  state.profil = data.vorhanden === true ? data : null;
  if (overview.data) renderStand(overview.data);
  if ($("profil-flaeche").open) renderProfilFlaeche();
  update(); // the view and the finish card depend on the profile (KL-16)
}

function profilFelder() {
  const p = state.profil;
  return p && Array.isArray(p.felder) ? p.felder.filter((f) => f && typeof f === "object" && typeof f.key === "string") : [];
}

function wertText(wert) {
  if (Array.isArray(wert)) return wert.map(String).join(", ");
  return wert === null || wert === undefined ? "" : String(wert);
}

// The top of the overview: one line once the profile exists (the user knows what is in it),
// with the way to see and change all of it.
function profileBox(profil) {
  const box = el("section", "profil-box kompakt");
  box.setAttribute("aria-label", TEXT.deinProfil);
  const f = profilFelder().find((x) => x.key === "firma");
  const firma = (f ? wertText(f.wert) : "") || (typeof profil.firma === "string" ? profil.firma : "") ||
    (typeof profil.name === "string" ? profil.name : "");
  box.append(el("span", "profil-zeile", TEXT.profilZeile), el("span", "profil-firma", firma), button(TEXT.profilZeigen, null, openProfil));
  return box;
}

function noProfileBox() {
  const box = el("section", "profil-box leer-box");
  box.setAttribute("aria-label", TEXT.deinProfil);
  box.append(el("h3", null, TEXT.deinProfil), el("p", null, TEXT.keinProfil));
  const knoepfe = el("div", "knoepfe");
  knoepfe.append(startButton(TEXT.profilAnlegen, "profil", "primaer"));
  box.append(knoepfe);
  return box;
}

// Markdown marks the profile may hold ("*(Kontaktseite)*") are left out; the rest is text.
function plainLine(line) {
  return line.replace(/\*\*(.+?)\*\*/g, "$1").replace(/\*([^*\s][^*]*?)\*/g, "$1").replace(/`([^`]+)`/g, "$1");
}

function textBlocks(text) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length && lines.every((l) => /^[-*]\s+/.test(l))) {
    const ul = el("ul");
    for (const l of lines) ul.append(el("li", null, plainLine(l.replace(/^[-*]\s+/, ""))));
    return [ul];
  }
  return lines.map((l) => el("p", null, plainLine(l)));
}

function renderProfilFlaeche() {
  const box = $("profil-inhalt");
  const p = state.profil;
  if (!p) {
    box.replaceChildren(el("p", "leer", state.profilKey === null ? TEXT.profilLeer : TEXT.keinProfil));
    return;
  }
  const dl = el("dl", "profil-felder");
  for (const f of profilFelder()) {
    const dd = el("dd");
    if (Array.isArray(f.wert)) {
      const ul = el("ul");
      for (const w of f.wert) ul.append(el("li", null, String(w)));
      dd.append(ul);
    } else {
      dd.textContent = wertText(f.wert);
    }
    dl.append(el("dt", null, String(f.name ?? f.key)), dd);
  }
  const nodes = [dl];
  for (const a of Array.isArray(p.abschnitte) ? p.abschnitte : []) {
    if (!a || typeof a !== "object") continue;
    const sec = el("section", "profil-abschnitt");
    sec.append(el("h3", null, String(a.titel ?? "")), ...textBlocks(String(a.text ?? "")));
    nodes.push(sec);
  }
  box.replaceChildren(...nodes);
}

function openProfil() {
  renderProfilFlaeche();
  const d = $("profil-flaeche");
  if (!d.open) d.showModal();
  refreshProfil();
}

// ---------------------------------------------------------------- history of one contact

async function openKontakt(id) {
  state.kontaktId = id;
  $("kontakt-titel").textContent = TEXT.kontakt;
  $("kontakt-inhalt").replaceChildren(el("p", "leer", TEXT.kontaktLaedt));
  const d = $("kontakt-flaeche");
  if (!d.open) d.showModal();
  await loadKontakt();
}

async function loadKontakt() {
  const id = state.kontaktId;
  if (typeof id !== "string") return;
  let data = null;
  try {
    data = await api("GET", `/api/kontakt?id=${encodeURIComponent(id)}`);
  } catch {
    data = null;
  }
  if (id !== state.kontaktId || !$("kontakt-flaeche").open) return;
  renderKontakt(data);
}

function kontaktBlock(titel) {
  const sec = el("section", "kontakt-block");
  sec.append(el("h3", null, titel));
  return sec;
}

function datenListe(rows) {
  const dl = el("dl", "kontakt-daten");
  for (const [name, wert] of rows) {
    if (wert === null || wert === undefined || wert === "") continue;
    const dd = el("dd");
    if (wert instanceof Node) dd.append(wert);
    else dd.textContent = String(wert);
    dl.append(el("dt", null, name), dd);
  }
  return dl.childElementCount ? dl : null;
}

function externLink(href, text) {
  const a = el("a", null, text);
  a.href = href;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}

function renderKontakt(k) {
  const box = $("kontakt-inhalt");
  if (!k || typeof k !== "object" || k.vorhanden !== true) {
    $("kontakt-titel").textContent = TEXT.kontakt;
    box.replaceChildren(el("p", "leer", TEXT.kontaktFehlt));
    return;
  }
  const firma = String(k.firma ?? "");
  $("kontakt-titel").textContent = firma;
  const nodes = [];

  const kopf = el("p", "kontakt-unterzeile");
  const info = [k.branche, k.ort].filter((v) => typeof v === "string" && v).join(", ");
  if (info) kopf.append(document.createTextNode(`${info} · `));
  kopf.append(el("span", "status-name", statusLabel(k.status)));
  const link = profileLink({ kundenprofil: k.kundenprofil, firma });
  if (link) kopf.append(document.createTextNode(" · "), link);
  nodes.push(kopf);

  const n = k.naechster && typeof k.naechster === "object" ? k.naechster : {};
  if (typeof n.was === "string" && n.was) {
    const sec = kontaktBlock(TEXT.naechsterSchritt);
    const p = el("p", null, n.was);
    if (typeof n.faellig === "string" && n.faellig) {
      const l = lage({ faellig: n.faellig, status: k.status }, overview.data?.heute ?? "");
      const wann = l === "ueber" ? TEXT.ueberfaelligSeit(datum(n.faellig)) : TEXT.faelligAm(datum(n.faellig));
      p.append(el("span", l ? `kontakt-faellig ${l}` : "kontakt-faellig", wann));
    }
    sec.append(p);
    nodes.push(sec);
  }
  const verlaufAt = nodes.length; // the history comes right after the next step

  const ap = k.ansprechpartner && typeof k.ansprechpartner === "object" ? k.ansprechpartner : {};
  const person = [ap.name, ap.rolle].filter((v) => typeof v === "string" && v).join(", ");
  let tel = null;
  if (typeof k.telefon === "string" && k.telefon) {
    tel = el("a", null, k.telefon);
    tel.href = `tel:${k.telefon.replace(/[^0-9+]/g, "")}`;
  }
  const daten = datenListe([
    [TEXT.ansprechpartner, person],
    [TEXT.telefon, tel],
    [TEXT.email, typeof k.email === "string" ? k.email : null],
    [TEXT.website, typeof k.website === "string" && k.website ? externLink(k.website, k.website.replace(/^https?:\/\//, "").replace(/\/$/, "")) : null],
  ]);
  if (daten) {
    const sec = kontaktBlock(TEXT.kontakt);
    sec.append(daten);
    nodes.push(sec);
  }

  const ek = k.erstkontakt && typeof k.erstkontakt === "object" ? k.erstkontakt : {};
  const erst = datenListe([
    [TEXT.weg, WEG_TEXT[ek.weg] ?? ek.weg ?? null],
    [TEXT.versand, ek.versendet_am ? TEXT.verschicktAm(datum(ek.versendet_am)) : ek.weg ? TEXT.nochNichtVerschickt : null],
    [TEXT.betreff, ek.betreff ?? null],
    [" ", typeof ek.link === "string" && ek.link ? externLink(ek.link, TEXT.mailOeffnen) : null],
  ]);
  if (erst) {
    const sec = kontaktBlock(TEXT.erstkontakt);
    sec.append(erst);
    nodes.push(sec);
  }

  const pa = k.passung && typeof k.passung === "object" ? k.passung : {};
  const signale = Array.isArray(pa.signale) ? pa.signale.filter((s) => typeof s === "string" && s) : [];
  if (typeof pa.punkte === "number" || signale.length) {
    const sec = kontaktBlock(TEXT.passung);
    if (typeof pa.punkte === "number") sec.append(el("p", null, TEXT.punkte(pa.punkte)));
    if (signale.length) {
      const ul = el("ul", "kontakt-signale");
      for (const s of signale) ul.append(el("li", null, s));
      sec.append(ul);
    }
    nodes.push(sec);
  }

  const sec = kontaktBlock(TEXT.verlauf);
  const eintraege = Array.isArray(k.verlauf) ? k.verlauf.filter((v) => v && typeof v === "object") : [];
  if (!eintraege.length) {
    sec.append(el("p", "leer", TEXT.verlaufLeer));
  } else {
    const ol = el("ol", "verlauf");
    for (const v of eintraege) {
      const li = el("li");
      const zeile = el("div", "verlauf-kopf");
      if (v.datum) zeile.append(el("b", null, datum(v.datum)));
      if (v.status) zeile.append(el("span", "status-name", statusLabel(v.status)));
      if (v.von) zeile.append(el("span", "von", VON_TEXT[v.von] ?? v.von));
      li.append(zeile);
      if (v.notiz) li.append(el("p", null, v.notiz));
      ol.append(li);
    }
    sec.append(ol);
  }
  sec.append(el("p", "verlauf-hinweis", TEXT.verlaufHinweis(firma)));
  nodes.splice(verlaufAt, 0, sec);
  box.replaceChildren(...nodes);
}

// ---------------------------------------------------------------- answer per question

function fieldValues() {
  return [...$("fragen-felder").querySelectorAll("textarea")].map((t) => t.value);
}

function autoGrow(t) {
  t.style.height = "auto";
  t.style.height = `${t.scrollHeight + 2}px`;
}

function buildQuestionFields(box) {
  const rows = state.fragen.map((f, i) => {
    const row = el("div", "fragen-zeile");
    const id = `frage-feld-${++state.fieldCount}`;
    const label = el("label", "fragen-label");
    label.htmlFor = id;
    label.append(el("span", "fragen-nr", f.nr), el("span", "fragen-text", f.label));
    const input = el("textarea", "fragen-eingabe");
    input.id = id;
    input.rows = 1;
    if (f.vorschlag) input.placeholder = TEXT.vorschlagNehmen;
    input.addEventListener("input", () => {
      autoGrow(input);
      update();
    });
    // Enter goes to the next question, after the last one it sends; Shift+Enter: new line.
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
      event.preventDefault();
      const next = box.querySelectorAll("textarea")[i + 1];
      if (next) next.focus();
      else sendMessage();
    });
    row.append(label, input);
    return row;
  });
  box.replaceChildren(...rows);
}

// Numbered questions in Claude's last message get one field each while Claude waits, unless
// the user chose the free field (or had typed there already). True while they are shown.
function updateQuestionFields(show) {
  const box = $("fragen-felder");
  const field = $("antwort-text");
  const toggle = $("antwort-art");
  if (show && state.fragenKey !== state.turnText) {
    state.fragenKey = state.turnText;
    state.fragen = findQuestions(state.turnText);
    state.frei = field.value.trim() !== "";
    buildQuestionFields(box);
  }
  const has = show && state.fragen.length > 0;
  const felder = has && !state.frei;
  if (box.hidden === felder) box.hidden = !felder;
  if (field.hidden !== felder) field.hidden = felder;
  toggle.hidden = !has;
  const label = felder ? TEXT.freiAntworten : TEXT.jeFrage;
  if (toggle.textContent !== label) toggle.textContent = label;
  return felder;
}

function toggleAnswerMode() {
  const field = $("antwort-text");
  if (!state.frei) {
    // Nothing typed gets lost: the answers so far go into the free field.
    if (!field.value.trim() && fieldValues().some((v) => v.trim())) field.value = composeAnswer(state.fragen, fieldValues());
  }
  state.frei = !state.frei;
  update();
  focusAnswer();
}

// ---------------------------------------------------------------- Handbuch

function showTeil(teil) {
  const known = [...document.querySelectorAll(".hb-teil")].some((sec) => sec.dataset.teil === teil);
  const name = known ? teil : "schnellstart";
  for (const sec of document.querySelectorAll(".hb-teil")) sec.classList.toggle("aktiv", sec.dataset.teil === name);
  for (const b of document.querySelectorAll(".hb-reiter [data-teil]")) {
    if (b.dataset.teil === name) b.setAttribute("aria-current", "true");
    else b.removeAttribute("aria-current");
  }
  const inhalt = document.querySelector(".hb-inhalt");
  if (inhalt) inhalt.scrollTop = 0;
}

function currentTeil() {
  return document.querySelector(".hb-teil.aktiv")?.dataset.teil ?? "schnellstart";
}

// The Handbuch is a side panel, not a modal: the page next to it stays usable.
function openHandbuch(teil = currentTeil()) {
  showTeil(teil);
  const d = $("handbuch");
  if (!d.open) d.show();
  document.body.classList.add("hb-offen");
  $("handbuch-oeffnen").setAttribute("aria-expanded", "true");
}

function toggleHandbuch() {
  if ($("handbuch").open) $("handbuch").close();
  else openHandbuch();
}

function onHandbuchClosed() {
  document.body.classList.remove("hb-offen");
  $("handbuch-oeffnen").setAttribute("aria-expanded", "false");
}

// Prints all parts of the Handbuch on A4, without the rest of the page.
function printHandbuch() {
  const teil = currentTeil();
  $("handbuch").close();
  document.body.classList.add("drucke-handbuch");
  const restore = () => {
    window.removeEventListener("afterprint", restore);
    document.body.classList.remove("drucke-handbuch");
    openHandbuch(teil);
  };
  window.addEventListener("afterprint", restore);
  window.print();
}

// ---------------------------------------------------------------- desktop shortcut

async function loadInfo() {
  let data = null;
  try {
    data = await api("GET", "/api/info");
  } catch {
    return;
  }
  if (state.stopped || !data || typeof data !== "object") return;
  state.info = data;
  applyInfo();
}

function applyInfo() {
  const info = state.info;
  if (!info) return;
  const v = info.verknuepfung && typeof info.verknuepfung === "object" ? info.verknuepfung : {};
  const ordner = typeof info.ordner === "string" ? info.ordner : "";
  for (const s of document.querySelectorAll("[data-ordner-satz]")) s.textContent = ordner ? TEXT.ordnerSatz(ordner) : "";
  $("hb-verknuepfung").hidden = v.moeglich !== true;
  let zu = false;
  try {
    zu = localStorage.getItem(TIPP_KEY) === "zu";
  } catch {
    zu = false;
  }
  $("tipp").hidden = !(v.moeglich === true && v.vorhanden !== true && !zu);
  const hb = document.querySelector('#hb-verknuepfung [data-aktion="verknuepfung"]');
  if (hb && v.vorhanden === true) hb.textContent = TEXT.verknuepfungErneuern;
}

function showResult(node, text, fehler) {
  node.textContent = text;
  node.hidden = !text;
  node.classList.toggle("fehler", Boolean(fehler));
}

async function makeShortcut() {
  const buttons = [...document.querySelectorAll('[data-aktion="verknuepfung"]')];
  const results = [...document.querySelectorAll("[data-verknuepfung-ergebnis]")];
  for (const b of buttons) b.disabled = true;
  for (const r of results) showResult(r, TEXT.verknuepfungLaeuft, false);
  try {
    const r = await api("POST", "/api/verknuepfung");
    const name = r && typeof r.name === "string" ? r.name : "Akquise";
    for (const x of results) showResult(x, TEXT.verknuepfungFertig(name), false);
    if (state.info && state.info.verknuepfung) state.info.verknuepfung.vorhanden = true;
    $("tipp").querySelector(".knoepfe").hidden = true; // the message stays a moment, then the tip goes
    setTimeout(() => {
      $("tipp").hidden = true;
    }, 10000);
    const hb = document.querySelector('#hb-verknuepfung [data-aktion="verknuepfung"]');
    if (hb) hb.textContent = TEXT.verknuepfungErneuern;
  } catch (err) {
    if (state.stopped) return;
    for (const x of results) showResult(x, err.message, true);
  } finally {
    for (const b of buttons) b.disabled = false;
  }
}

function startOverview() {
  refreshStand();
  overview.timer = setInterval(() => refreshStand(), STAND_MS);
}

function bindUi() {
  for (const b of document.querySelectorAll("[data-modul]")) {
    b.addEventListener("click", () => onModuleClick(b.dataset.modul, b));
  }
  $("rueckfrage-ja").addEventListener("click", onConfirmYes);
  $("rueckfrage-nein").addEventListener("click", onConfirmNo);
  $("abbrechen").addEventListener("click", abortRun);
  $("beenden").addEventListener("click", onEndClick);
  $("senden").addEventListener("click", sendMessage);
  $("antwort-art").addEventListener("click", toggleAnswerMode);
  $("handbuch-oeffnen").addEventListener("click", toggleHandbuch);
  $("handbuch").addEventListener("close", onHandbuchClosed);
  // A non-modal dialog does not close on Esc by itself.
  $("handbuch").addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      $("handbuch").close();
      $("handbuch-oeffnen").focus();
    }
  });
  for (const b of document.querySelectorAll("[data-handbuch]")) {
    b.addEventListener("click", () => openHandbuch(b.dataset.handbuch));
  }
  for (const b of document.querySelectorAll(".hb-reiter [data-teil]")) {
    b.addEventListener("click", () => showTeil(b.dataset.teil));
  }
  $("hb-drucken").addEventListener("click", printHandbuch);
  for (const b of document.querySelectorAll("[data-schliessen]")) {
    b.addEventListener("click", () => b.closest("dialog")?.close());
  }
  // "Profil ändern" in the profile view: close it, then start like the module button.
  for (const b of document.querySelectorAll("dialog [data-start]")) {
    b.addEventListener("click", () => {
      b.closest("dialog")?.close();
      onModuleClick(b.dataset.start, moduleButton(b.dataset.start));
    });
  }
  // KL-16: "Profil erstellen" and "Erst mit Beispieldaten ausprobieren" on the start screen.
  for (const b of document.querySelectorAll("#startflaeche [data-start]")) {
    b.addEventListener("click", () => onModuleClick(b.dataset.start, b));
  }
  // Finish card: Claude waits after saving the profile; this ends the run like "Lauf beenden".
  // abortRun plans the focus return from "Abbrechen", but the focus is on this button, which
  // hides when the run ends: the focus goes on to the next module instead.
  $("weiter-uebersicht").addEventListener("click", () => {
    const b = $("weiter-uebersicht");
    abortRun();
    returnFocus(b, () => [moduleButton("kunden-finden"), moduleButton("stand")]);
  });
  for (const b of document.querySelectorAll('[data-aktion="verknuepfung"]')) b.addEventListener("click", makeShortcut);
  $("tipp-zu").addEventListener("click", () => {
    try {
      localStorage.setItem(TIPP_KEY, "zu");
    } catch {
      // storage blocked: the tip comes back next time
    }
    $("tipp").hidden = true;
  });
  $("antwort-text").addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      sendMessage();
    }
  });
}

async function init() {
  const hash = location.hash; // readToken() cleans the address, hash included
  state.token = readToken();
  if (!state.token) return showOnly(TEXT.keinZugang);
  bindUi();
  let snapshot = null;
  try {
    snapshot = await api("GET", "/api/lauf");
  } catch (err) {
    if (err.status === 403) return;
    showMessage($("meldung"), err.message);
  }
  $("laedt").hidden = true; // the static "Die Seite lädt …" line for a page whose script fails
  $("app").hidden = false;
  if (snapshot) {
    for (const ereignis of Array.isArray(snapshot.ereignisse) ? snapshot.ereignisse : []) handle(ereignis);
    // The snapshot is the server's view: only its open Freigaben can still be decided.
    const open = new Set(Array.isArray(snapshot.offeneFreigaben) ? snapshot.offeneFreigaben : []);
    for (const [id, card] of state.cards) if (!open.has(id)) closeCard(card, null);
    state.aktiv = snapshot.aktiv === true;
    state.wartet = snapshot.wartetAufNutzer === true;
    if (snapshot.modul) state.modul = snapshot.modul;
  }
  update();
  $("verlauf").scrollTop = $("verlauf").scrollHeight;
  if (state.aktiv && state.wartet) focusAnswer();
  connect();
  startOverview();
  loadInfo();
  showTeil("schnellstart");
  // #handbuch opens the Handbuch, #handbuch-druck shows its print layout (for test prints).
  if (hash === "#handbuch") openHandbuch();
  if (hash === "#handbuch-druck") document.body.classList.add("drucke-handbuch");
}

init();
