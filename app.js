// Magic fish — phone-first table. The page draws what the rules engine reports and
// offers only the choices the engine says are legal; it never decides rules itself.

const app = document.getElementById("app");
const STEP = { untap: "Untap", upkeep: "Upkeep", draw: "Draw", main1: "Main phase 1", combatBegin: "Beginning of combat", combatDeclareAttackers: "Declare attackers", combatDeclareBlockers: "Declare blockers", combatFirstStrikeDamage: "First-strike damage", combatDamage: "Combat damage", combatEnd: "End of combat", main2: "Main phase 2", endOfTurn: "End step", cleanup: "Cleanup" };
const STEP_SHORT = { untap: "Untap", upkeep: "Upkeep", draw: "Draw", main1: "Main 1", combatBegin: "Combat", combatDeclareAttackers: "Attack", combatDeclareBlockers: "Block", combatFirstStrikeDamage: "1st strike", combatDamage: "Damage", combatEnd: "Combat end", main2: "Main 2", endOfTurn: "End", cleanup: "Cleanup" };
const ZONE_WORD = { libraryTop: "Top of library", libraryBottom: "Bottom of library", graveyard: "Graveyard", exile: "Exile", hand: "Hand" };

// ---------- small DOM helper ----------
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "disabled") el.disabled = true;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
// Turn "{2}{W}" into mana pips, leaving other text alone.
function mana(text) {
  const frag = document.createDocumentFragment();
  String(text || "").split(/(\{[^}]+\})/).forEach((part) => {
    const m = part.match(/^\{([^}]+)\}$/);
    if (!m) { if (part) frag.append(part); return; }
    const sym = m[1];
    const cls = /^[WUBRG]$/.test(sym) ? sym : "";
    frag.append(h("span", { class: "pip " + cls }, sym === "T" ? "↷" : sym));
  });
  return frag;
}

// A cost such as "{1}{1}{R}" reads better as "{2}{R}".
function cost(text) {
  const syms = (String(text || "").match(/\{[^}]+\}/g) || []).map((s) => s.slice(1, -1));
  const generic = syms.filter((s) => /^\d+$/.test(s)).reduce((n, s) => n + Number(s), 0);
  const rest = syms.filter((s) => !/^\d+$/.test(s));
  return mana((generic || !rest.length ? "{" + generic + "}" : "") + rest.map((s) => "{" + s + "}").join(""));
}

// ---------- engine worker ----------
const worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
let rpcId = 0;
const waiting = new Map();
let onProgress = null;
worker.onmessage = (ev) => {
  const m = ev.data;
  if (m.event === "progress") { if (onProgress) onProgress(m); return; }
  const w = waiting.get(m.id);
  if (!w) return;
  waiting.delete(m.id);
  m.ok ? w.resolve(m.result) : w.reject(new Error(m.error));
};
worker.onerror = (e) => toast("The rules engine stopped: " + (e.message || "unknown error"));
const call = (cmd, args) => new Promise((resolve, reject) => { const id = ++rpcId; waiting.set(id, { resolve, reject }); worker.postMessage({ id, cmd, args }); });

// ---------- state ----------
let CARDS = {}, DECKS = [];
let cur = null;          // { seat, state, prompt, over }
let busy = false;
let sel = null;          // working selection for the current prompt
let selFor = -1;
let payTried = null;     // "cardId:turn" we already tried to auto-pay
let cantPay = new Set(); // "cardId:turn:step" the engine could not pay for
let log = [];
let sheet = null;        // function that renders the open sheet, or null
let sheetKind = "sheet"; // "sheet" rises from the bottom, "fly" slides in from the right
let toastMsg = null;
let artOk = true;
let setup = loadSetup();
let modes = [];
let handOrder = [];
let mullAgain = false; // "Mulligan again" pressed during a put-back: answer the next keep/mulligan with mulligan      // your own left-to-right order of the hand
let tray = null;         // open battlefield tray: { pid, kind: "group"|"zone", key, fresh, shown }
let sheetIdx = 0;        // which hand card the large view shows
let sheetOrder = null;   // hand card ids, frozen while the large view is open
let votedNow = {};       // card id -> "up"|"down" for this turn, so a second tap undoes
let votes = loadVotes(); // deck -> card -> { up, down, waiting }
let deckOf = [];         // deck name for each seat
let saved = null;        // { start, fullControl, events } of the game in progress, kept across reloads
let fullControl = false;

function loadSetup() {
  try { const s = JSON.parse(localStorage.getItem("magicfish.setup") || "null"); if (s && Array.isArray(s.seats)) return s; } catch (e) {}
  return { seats: [{ deck: "Double Trigger", mode: "human" }] };
}
function loadVotes() { try { return JSON.parse(localStorage.getItem("magicfish.votes") || "{}") || {}; } catch (e) { return {}; } }
function saveVotes() { try { localStorage.setItem("magicfish.votes", JSON.stringify(votes)); } catch (e) {} }
function saveGame() {
  try {
    if (!saved) { localStorage.removeItem("magicfish.game"); return; }
    localStorage.setItem("magicfish.game", JSON.stringify({ ...saved, handOrder, log: log.slice(-200), votedNow }));
  } catch (e) {}
}
function loadGame() { try { return JSON.parse(localStorage.getItem("magicfish.game") || "null"); } catch (e) { return null; } }
function endGame() { cur = null; sheet = null; saved = null; saveGame(); render(); }
function saveSetup() { try { localStorage.setItem("magicfish.setup", JSON.stringify(setup)); } catch (e) {} }
function toast(msg) { toastMsg = msg; render(); setTimeout(() => { if (toastMsg === msg) { toastMsg = null; render(); } }, 7000); }

// ---------- setup screen ----------
// ---- your own decks: saved from the swap lab as a copy of the deck with the swaps made ----
let userDecks = (() => { try { return JSON.parse(localStorage.getItem("magicfish.userdecks") || "[]") || []; } catch (e) { return []; } })();
const saveUserDecks = () => { try { localStorage.setItem("magicfish.userdecks", JSON.stringify(userDecks)); } catch (e) { toast("Could not save the deck (storage full?)"); } };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const uniqueName = (n) => { let x = n, i = 2; while (DECKS.some((d) => d.name === x)) x = `${n} (${i++})`; return x; };
// A card from your collection that no bundled deck uses: build the rules engine's record from the
// collection's text (the engine reads the rules text; unusual cards may not work fully).
function engineCard(n) {
  if (CARDS[n]) return CARDS[n];
  const c = COLL && COLL.get(n); if (!c) return null;
  const face = (c.ty || "").split(" // ")[0]; const [left, right] = face.split(" — ");
  const SUPER = ["Legendary", "Basic", "Snow", "World"]; const words = (left || "").split(" ").filter(Boolean);
  const colors = [...new Set(((c.mc || "").match(/[WUBRG]/g) || []))].join("");
  return { identity: { id: "coll-" + n, name: n, setCode: "", cardNumber: "" }, uris: { small: c.img || "", normal: c.img || "", large: "", png: "", art_crop: c.img || "", border_crop: "" },
    color: colors, colorIdentity: [...(c.ci || "")].filter((x) => "WUBRG".includes(x)), manaCost: c.mc || "", cmc: c.cmc || 0,
    types: words.filter((w) => !SUPER.includes(w)), subtypes: (right || "").split(" ").filter(Boolean), supertypes: words.filter((w) => SUPER.includes(w)),
    keywords: [], layout: "normal", typeLine: c.ty || "", text: c.tx || "", oracleText: c.tx || "", ...(c.p != null ? { power: String(c.p), toughness: String(c.t) } : {}) };
}
function saveSwappedDeck() {
  const { def, name, dt } = devDeck(); const sw = swapOf();
  const nm = prompt("Name the new deck", uniqueName(`${def.name} ${today()}`));
  if (!nm || !nm.trim()) return;
  const finalName = uniqueName(nm.trim());
  const cards = swappedList();
  const extra = {}; for (const n of sw.in) if (!CARDS[n]) { const e = engineCard(n); if (e) extra[n] = e; }
  const tags = { ...dt, tags: { ...dt.tags }, combos: dt.combos.filter((x) => x.pieces.every((p) => cards.includes(p) || def.commanders.includes(p))) };
  for (const n of sw.in) if (!tags.tags[n] && COLL && COLL.get(n)) tags.tags[n] = COLL.get(n).tg || [];
  const d = { name: finalName, commanders: def.commanders.slice(), cards, companion: def.companion, colors: def.colors, from: def.name, created: today(), extra, tags };
  userDecks.push(d); saveUserDecks();
  Object.assign(CARDS, extra); DECKS.push(d); DEVTAGS[finalName] = tags;
  if (plans[name]) { plans[finalName] = JSON.parse(JSON.stringify(plans[name])); savePlans(); }
  sw.out.length = 0; sw.in.length = 0; sw.auto = {}; intents[name] = {}; saveIntent(); saveSide(); compare = null;
  toast(`Saved “${finalName}” — pick it when you deal`); render();
}
function renameUserDeck(old) {
  const d = userDecks.find((x) => x.name === old); if (!d) return;
  const nm = prompt("Rename deck", old); if (!nm || !nm.trim() || nm.trim() === old) return;
  const n2 = uniqueName(nm.trim());
  d.name = n2; saveUserDecks();
  const live = DECKS.find((x) => x.name === old); if (live) live.name = n2;
  if (DEVTAGS[old]) { DEVTAGS[n2] = DEVTAGS[old]; delete DEVTAGS[old]; }
  for (const store of [plans, swaps, votes, intents]) if (store[old]) { store[n2] = store[old]; delete store[old]; }
  savePlans(); saveSide(); saveIntent(); saveVotes();
  for (const s of setup.seats) if (s.deck === old) s.deck = n2;
  saveSetup(); render();
}
function deleteUserDeck(nm) {
  if (!confirm(`Delete “${nm}”? This can't be undone.`)) return;
  userDecks = userDecks.filter((x) => x.name !== nm); saveUserDecks();
  DECKS = DECKS.filter((x) => x.name !== nm);
  for (const s of setup.seats) if (s.deck === nm) s.deck = DECKS[0].name;
  saveSetup(); render();
}
// A deck as text ManaBox (and Arena, Moxfield, Archidekt…) imports: "1 Card Name" per line,
// with Commander / Companion / Deck section headers.
function deckText(d) {
  const lines = (list) => { const m = new Map(); for (const n of list) m.set(n, (m.get(n) || 0) + 1); return [...m.entries()].map(([n, q]) => `${q} ${n}`); };
  return [ "Commander", ...lines(d.commanders), "", ...(d.companion ? ["Companion", `1 ${d.companion}`, ""] : []), "Deck", ...lines(d.cards) ].join("\n") + "\n";
}
async function exportDeck(name) {
  const d = DECKS.find((x) => x.name === name); if (!d) return;
  const text = deckText(d);
  const file = new File([text], name.replace(/[^\w .-]+/g, "") + ".txt", { type: "text/plain" });
  try {
    // the share sheet: "Save to Files", or send straight to ManaBox where it offers to open .txt
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; }
  } catch (e) { if (e && e.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(text); toast("Deck list copied — in ManaBox: Decks → + → Import → paste"); }
  catch (e) { const a2 = document.createElement("a"); a2.href = URL.createObjectURL(file); a2.download = file.name; a2.click(); }
}
async function copyDeck(name) {
  const d = DECKS.find((x) => x.name === name); if (!d) return;
  try { await navigator.clipboard.writeText(deckText(d)); toast("Deck list copied — in ManaBox: Decks → + → Import → paste"); } catch (e) { toast("Could not copy"); }
}
function deckLabel(d) { return `${d.name} — ${d.commanders.join(" + ")}${d.colors ? " (" + d.colors + ")" : ""}`; }
function renderSetup(progress) {
  const seats = setup.seats;
  const solo = seats.length === 1;
  return h("div", { class: "setup" },
    h("h1", null, "Magic fish"),
    progress ? h("div", { class: "seat" }, h("div", null, progress.text), h("div", { class: "bar" }, h("i", { style: `width:${Math.round((progress.value || 0) * 100)}%` }))) : null,
    seats.map((s, i) => h("div", { class: "seat" },
      h("h3", null, "Seat " + (i + 1)),
      h("label", { for: "deck" + i }, "Deck",
        h("select", { id: "deck" + i, onchange: (e) => { s.deck = e.target.value; saveSetup(); render(); } },
          DECKS.map((d) => h("option", { value: d.name, selected: d.name === s.deck }, deckLabel(d))))),
      h("div", { class: "row" }, h("button", { class: "btn ghost", onclick: () => copyDeck(s.deck) }, "Copy list"), h("button", { class: "btn ghost", onclick: () => exportDeck(s.deck) }, "Share .txt")),
      userDecks.some((d) => d.name === s.deck) ? h("div", { class: "row" }, h("button", { class: "btn ghost", onclick: () => renameUserDeck(s.deck) }, "Rename deck"), h("button", { class: "btn ghost", onclick: () => deleteUserDeck(s.deck) }, "Delete deck")) : null,
      h("label", { for: "mode" + i }, "Who plays it",
        h("select", { id: "mode" + i, onchange: (e) => { s.mode = e.target.value; saveSetup(); render(); } },
          [["human", "You"], ["bot", "Bot"], ["passive", "Idle"]]
            .map(([v, t]) => h("option", { value: v, selected: v === s.mode }, t)))),
      seats.length > 1 ? h("button", { class: "btn ghost", onclick: () => { seats.splice(i, 1); saveSetup(); render(); } }, "Remove this seat") : null)),
    h("div", { class: "row" },
      seats.length < 4 ? h("button", { class: "btn", onclick: () => { seats.push({ deck: DECKS[seats.length % DECKS.length].name, mode: "human" }); saveSetup(); render(); } }, "Add a seat") : null),
    // who plays which seat, at a glance before dealing
    !progress && !solo ? h("div", { class: "seatsum" }, seats.map((s, i) => h("span", { class: "ss " + s.mode }, `${i + 1}: ${s.mode === "human" ? "You" : s.mode === "bot" ? "Bot" : "Idle"}`))) : null,
    progress ? null : h("button", { class: "btn gold", onclick: startGame }, solo ? "Deal a goldfish game" : "Deal the game"));
}

function buildDeck(def, name) {
  const get = (n) => CARDS[n] || engineCard(n);
  return { name, format: "commander", cards: def.cards.map(get).filter(Boolean), sideboard: [], commanders: def.commanders.map(get).filter(Boolean) };
}

// Free first mulligan in 1v1 bot games. The engine only gives it with 3+ players (CR 103.5c), so
// the app deals the table again on a new shuffle with the same player going first; your next
// mulligan then costs a card as usual. Only when you are the one human (no one else saw a hand).
const freeMullDue = () => saved && !saved.freeMull && modes.length === 2 && modes.filter((m) => m === "human").length === 1 && !(cur.prompt.input.mulliganCount > 0);
async function freeMulligan() {
  const st = saved.start, first = gv().activePlayerId;
  busy = true; render();
  try {
    const decks = st.deckNames.map((n, i) => buildDeck(DECKS.find((d) => d.name === n), st.names[i]));
    let res = null, seed = st.seed;
    for (let k = 0; k < 30; k++) {
      seed = Math.floor(Math.random() * 2000000000) + 1;
      res = await call("start", { names: st.names, decks, life: st.life, seed, modes: st.modes, stackStops: !!st.stackStops });
      if (res.state && res.state.gameView.activePlayerId === first) break;
    }
    saved = { start: { ...st, seed }, fullControl: saved.fullControl, events: [], freeMull: true };
    cur = res; handOrder = []; sheetIdx = 0;
    log.push(`Turn 1: ${playerName(res.seat)} — took a free mulligan`);
    saveGame();
  } catch (e) { toastMsg = String(e.message || e); }
  busy = false; render();
}

async function startGame() {
  const chosen = setup.seats.map((s) => ({ def: DECKS.find((d) => d.name === s.deck) || DECKS[0], mode: s.mode }));
  if (!chosen.some((c) => c.mode === "human")) { toast("Set at least one seat to “You”."); return; }
  // A goldfish game sits you with two idle seats: three players makes it a multiplayer game, so
  // Commander's multiplayer rules apply — the first mulligan is free and nobody skips their
  // first draw (CR 103.5c, 103.8c).
  if (chosen.length === 1) chosen.push({ def: chosen[0].def, mode: "passive", dummy: true }, { def: chosen[0].def, mode: "passive", dummy: true, n: 2 });
  const names = [];
  chosen.forEach((c) => { let n = c.dummy ? "Goldfish" + (c.n ? " " + c.n : "") : c.def.name; let k = 2; while (names.includes(n)) n = `${c.def.name} (${k++})`; names.push(n); });
  let prog = { text: "Loading the rules engine…", value: 0 };
  const show = () => { app.replaceChildren(renderSetup(prog)); };
  onProgress = (m) => {
    if (m.stage === "download") prog = { text: "Loading the rules engine…", value: m.value };
    else prog = { text: "Starting the engine…", value: 1 };
    show();
  };
  show();
  try {
    await call("boot");
    prog = { text: "Reading your cards…", value: 1 };
    show();
    const seed = Math.floor(Math.random() * 2000000000) + 1;
    log = [];
    modes = chosen.map((c) => c.mode);
    deckOf = chosen.map((c) => c.def.name);
    handOrder = []; tray = null; votedNow = {}; sheetIdx = 0;
    await call("options", { fullControl });
    cur = await call("start", { names, decks: chosen.map((c, i) => buildDeck(c.def, names[i])), life: 40, seed, modes: chosen.map((c) => c.mode), stackStops: true });
    saved = { start: { names, deckNames: deckOf, life: 40, seed, modes, stackStops: true }, fullControl, events: [] };
    takeLog();
    saveGame();
  } catch (e) {
    cur = null; toastMsg = String(e.message || e);
  }
  onProgress = null;
  render();
}
function takeLog() { if (cur && cur.log && cur.log.length) log.push(...cur.log); }

async function resumeGame(g) {
  let prog = { text: "Resuming your game…", value: 0 };
  const show = () => app.replaceChildren(renderSetup(prog));
  onProgress = (m) => { prog = { text: "Resuming your game…", value: m.stage === "download" ? m.value : 1 }; show(); };
  show();
  try {
    await call("boot");
    const st = g.start;
    const defs = st.deckNames.map((n) => DECKS.find((d) => d.name === n));
    if (defs.some((d) => !d)) throw new Error("A deck in the saved game no longer exists.");
    modes = st.modes; deckOf = st.deckNames; fullControl = !!g.fullControl;
    const res = await call("replay", { start: { names: st.names, decks: defs.map((d, i) => buildDeck(d, st.names[i])), life: st.life, seed: st.seed, modes: st.modes, stackStops: !!st.stackStops }, fullControl: g.fullControl, events: g.events });
    for (const ev of g.events) if (ev.opt) fullControl = !!ev.opt.fullControl;
    cur = res; saved = { start: st, fullControl: g.fullControl, events: g.events.slice(0, res.replayed) };
    handOrder = g.handOrder || []; tray = null; log = g.log || []; votedNow = g.votedNow || {}; sheetIdx = 0;
    if (res.diverged) toastMsg = "The saved game could only be partly restored.";
    saveGame();
  } catch (e) {
    cur = null; saved = null; saveGame(); toastMsg = "Could not resume the saved game: " + String(e.message || e);
  }
  onProgress = null;
  render();
}

// ---------- what just resolved ----------
// When stack items leave the stack, compare the table before and after and say what changed:
// life, counters, mana, cards drawn or milled, permanents in and out, new triggers.
let resolvedNote = null;
function whatResolved(b, a) {
  const gone = b.stack.filter((s) => !a.stack.some((x) => x.id === s.id));
  if (!gone.length) return null;
  const lines = [];
  const pname = (g, id) => (g.players.find((p) => p.id === id) || {}).name || "";
  const zone = (g, kind) => { const m = new Map(); for (const z of g.zones) if (z.zone === kind) for (const c of z.cards) m.set(c.id, { ...c, owner: z.ownerId || c.ownerId }); return m; };
  const count = (g, kind, pid) => g.zones.filter((z) => z.zone === kind && z.ownerId === pid).reduce((n, z) => n + (z.count != null ? z.count : z.cards.length), 0);
  for (const p of a.players) {
    const q = b.players.find((x) => x.id === p.id); if (!q) continue;
    const who = p.id === me() ? "You" : p.name;
    if (p.life !== q.life) lines.push(`${who}: ${p.life - q.life > 0 ? "+" : ""}${p.life - q.life} life (${p.life})`);
    const added = Object.entries(p.manaPool || {}).map(([c, n]) => [c, n - ((q.manaPool || {})[c] || 0)]).filter(([, n]) => n > 0);
    if (added.length) lines.push(`${who}: added ${added.map(([c, n]) => (n > 1 ? n + "×" : "") + "{" + c + "}").join(" ")}`);
    const dh = count(a, "hand", p.id) - count(b, "hand", p.id), dl = count(a, "library", p.id) - count(b, "library", p.id), dg = count(a, "graveyard", p.id) - count(b, "graveyard", p.id);
    if (dl < 0 && dh > 0) lines.push(`${who}: drew ${Math.min(dh, -dl)}`);
    if (dl < 0 && dg > 0 && dh <= 0) lines.push(`${who}: ${-dl} from library to graveyard`);
  }
  const B = zone(b, "battlefield"), A = zone(a, "battlefield");
  const entered = [...A.values()].filter((c) => !B.has(c.id)), left = [...B.values()].filter((c) => !A.has(c.id));
  const group = (cs) => { const m = new Map(); for (const c of cs) { const k = c.identity.name + (c.identity.isToken && !/token/i.test(c.identity.name) ? " token" : ""); m.set(k, (m.get(k) || 0) + 1); } return [...m.entries()].map(([n, k]) => (k > 1 ? k + "× " : "") + n).join(", "); };
  if (entered.length) lines.push("Entered: " + group(entered));
  if (left.length) lines.push("Left the battlefield: " + group(left));
  const CNT = { P1P1: "+1/+1", M1M1: "−1/−1" };
  const tapped = [], untapped = [];
  for (const c of A.values()) {
    const o = B.get(c.id); if (!o) continue;
    for (const k of new Set([...Object.keys(c.counters || {}), ...Object.keys(o.counters || {})])) {
      const d = ((c.counters || {})[k] || 0) - ((o.counters || {})[k] || 0);
      if (d) lines.push(`${c.identity.name}: ${d > 0 ? "+" : "−"}${Math.abs(d)} ${CNT[k] || k.toLowerCase()} counter${Math.abs(d) > 1 ? "s" : ""} (now ${(c.counters || {})[k] || 0})`);
    }
    if (c.power != null && (c.power !== o.power || c.toughness !== o.toughness)) lines.push(`${c.identity.name}: ${o.power}/${o.toughness} → ${c.power}/${c.toughness}`);
    if (c.tapped !== o.tapped) (c.tapped ? tapped : untapped).push(c);
  }
  if (untapped.length) lines.push("Untapped: " + group(untapped));
  if (tapped.length) lines.push("Tapped: " + group(tapped));
  const fresh = a.stack.filter((s) => !b.stack.some((x) => x.id === s.id));
  if (fresh.length) lines.push("Triggered: " + fresh.map((s) => s.identity.name).join(", "));
  return { names: gone.map((s) => s.identity.name), lines: lines.slice(0, 12) };
}
function resolvedBox() {
  return h("div", { class: "resolved" }, h("div", { class: "rhead" }, h("b", null, "Resolved: " + resolvedNote.names.join(", ")), h("button", { class: "rx", "aria-label": "Dismiss", onclick: (e) => { e.stopPropagation(); resolvedNote = null; render(); } }, "✕")),
    resolvedNote.lines.map((l) => h("div", { class: "rline" }, l)));
}

// ---------- answering prompts ----------
async function answer(output, note, extra) {
  if (busy || !cur || !cur.prompt) return;
  const p = cur.prompt;
  busy = true; sheet = null; render();
  try {
    if (note) log.push(`Turn ${turnsOf(gv().activePlayerId) || 1}: ${playerName(cur.seat)} — ${note}`);
    const before = cur.state.gameView;
    cur = await call("respond", { seat: cur.seat, promptId: p.promptId, type: p.input.type, output });
    resolvedNote = whatResolved(before, cur.state.gameView);
    if (saved) saved.events.push({ type: p.input.type, output, ...(extra || {}) });
    takeLog();
    saveGame();
  } catch (e) {
    toastMsg = "The engine refused that: " + String(e.message || e);
    try { cur = await call("refresh"); } catch (e2) {}
  }
  busy = false; render();
}

// ---------- lookups ----------
const gv = () => cur.state.gameView;
const me = () => "player-" + cur.seat;
const turnsOf = (pid) => ((cur && cur.playerTurn) || {})[pid] || 0;
// The turn number a plan of "this turn" means: your current turn, or your next one.
const planBase = () => (gv().activePlayerId === me() ? Math.max(1, turnsOf(me())) : turnsOf(me()) + 1);
const humans = () => modes.filter((m) => m === "human").length;
const playerName = (seat) => (gv().players[seat] || {}).name || "Seat " + (seat + 1);
const playerById = (id) => gv().players.find((p) => p.id === id);
// Putting the companion into your hand: once per game, as a sorcery (your main phase, empty
// stack). The engine can't charge the {3}, so tap three mana sources for it yourself first.
function companionActions(c) {
  if (c.ownerId !== me()) return null;
  const g = gv(); const used = compOut(c.ownerId);
  const sorcery = g.activePlayerId === me() && /^main/.test(g.step) && !g.stack.length && cur.prompt && cur.prompt.input.type === "chooseAction";
  if (used) return h("div", { class: "list" }, h("button", { class: "btn", disabled: true }, "Already put into your hand this game"));
  return h("div", { class: "list" }, h("button", { class: "btn gold", disabled: !sorcery, onclick: () => slideAway(() => companionToHand(c)) }, "Put into hand", h("span", null, " — ", mana("{3}"))),
    h("div", { class: "muted small" }, sorcery ? "Tap three mana sources to pay first — the app can't charge it." : "Only in your main phase with the stack empty."));
}
async function companionToHand(c) {
  const d = CARDS[c.identity.name] || c;
  const face = { name: d.identity.name, manaCost: d.manaCost, typeLine: d.typeLine, oracleText: d.text || d.oracleText, text: d.text || d.oracleText, power: d.power, toughness: d.toughness, types: d.types, subtypes: d.subtypes, supertypes: d.supertypes };
  const seat = Number(String(c.ownerId).replace("player-", ""));
  busy = true; render();
  try {
    const res = await call("companion", { seat, face });
    cur = res;
    saved.events.push({ companion: { seat, face } });
    log.push(`${playerName(seat)} — put ${d.identity.name} into hand from outside the game`);
    saveGame();
  } catch (e) { toastMsg = "Could not bring the companion in: " + String(e.message || e); }
  busy = false; render();
}
// A deck's companion starts outside the game. The rules engine has no way to take one in a
// Commander game, so the app shows it in the command zone, beside the commander, to look at.
const compCache = new Map(); // one object per game and seat, so lists can find it again
function companionCard(owner) {
  if (!saved || !saved.start) return null;
  const ck = owner + "|" + (saved.start.seed || "") + "|" + (saved.start.deckNames || []).join(",");
  if (compCache.has(ck)) return compCache.get(ck);
  const made = makeCompanion(owner); compCache.set(ck, made); return made;
}
function makeCompanion(owner) {
  const i = Number(String(owner).replace("player-", "")); const dn = saved.start.deckNames && saved.start.deckNames[i];
  const d = dn && DECKS.find((x) => x.name === dn); const n = d && d.companion; const base = n && (CARDS[n] || engineCard(n));
  return base ? { ...base, id: "companion-" + owner, zone: "command", ownerId: owner, controllerId: owner, visibility: "public", isCompanion: true, counters: {}, tapped: false } : null;
}
const compOut = (owner) => !!(saved && saved.events && saved.events.some((e) => e.companion && "player-" + e.companion.seat === owner));
function zoneCards(zone, owner) { const z = gv().zones.find((x) => x.zone === zone && x.ownerId === owner); const cs = z ? z.cards : []; const comp = zone === "command" && !compOut(owner) && companionCard(owner); return comp ? [...cs, comp] : cs; }
function zoneCount(zone, owner) { const z = gv().zones.find((x) => x.zone === zone && x.ownerId === owner); return (z ? z.count : 0) + (zone === "command" && !compOut(owner) && companionCard(owner) ? 1 : 0); }
function allVisible() { const m = new Map(); for (const z of gv().zones) for (const c of z.cards) if (c.visibility !== "hidden") m.set(c.id, c); return m; }
function battlefieldOf(pid) { const out = []; for (const z of gv().zones) if (z.zone === "battlefield") for (const c of z.cards) if (c.visibility !== "hidden" && c.controllerId === pid) out.push(c); return out; }
function nameOf(id) {
  const c = allVisible().get(id); if (c) return c.identity.name;
  const s = gv().stack.find((x) => x.id === id); if (s) return s.identity.name;
  const p = playerById(id); if (p) return p.name;
  return "Unknown card";
}
function colorClass(c) {
  if ((c.types || []).includes("Land")) return "cL";
  const col = c.color || "";
  return col.length > 1 ? "cM" : col.length === 1 ? "c" + col : "";
}
function typeLine(c) { return [...(c.supertypes || []), ...(c.types || [])].join(" ") + ((c.subtypes || []).length ? " — " + c.subtypes.join(" ") : ""); }
function actionsFor(cardId) {
  const p = cur.prompt; if (!p || p.input.type !== "chooseAction") return [];
  return p.input.actions.filter((a) => a.cardId === cardId && a.type !== "undoMana");
}
const isReal = (a) => a.type === "cast" || (a.type === "activateAbility" && !a.isManaAbility);
function realActionsFor(cardId) { return actionsFor(cardId).filter(isReal);
}
function actionLabel(a) {
  if (a.type === "cast") return a.label || "Cast";
  if (a.type === "undoMana") return "Undo mana from " + nameOf(a.cardId);
  return a.description || "Activate ability";
}

// ---------- hand order, plans and votes ----------
function costOf(c) {
  const syms = String(c.effectiveManaCost || c.manaCost || "").match(/\{[^}]+\}/g) || [];
  return syms.reduce((n, s) => n + (/^\{\d+\}$/.test(s) ? Number(s.slice(1, -1)) : /^\{X\}$/.test(s) ? 0 : 1), 0);
}
const isLand = (c) => (c.types || []).includes("Land");
// Left to right: your own order. New cards slot in by default: spells from most to least
// expensive, then lands, so the cheap plays sit under your thumb. You can move any card.
function handCmp(x, y) {
  const k = (c) => (isLand(c) ? [1, 0] : [0, -costOf(c)]);
  const a = k(x), b = k(y);
  return a[0] - b[0] || a[1] - b[1] || x.identity.name.localeCompare(y.identity.name);
}
// Your turn's draw waits face down on the library until you tap it; then the hand opens and the
// new card slides in.
let drawFor = null, drawSt = {}, drawPending = [], freshIds = new Set();
function trackDraw() {
  const g = gv(); if (!g) return;
  const game = saved && saved.start; // one per game (cur is replaced on every answer)
  if (drawFor !== game) { drawFor = game; drawSt = {}; }
  const pid = me(), ids = zoneCards("hand", pid).map((c) => c.id);
  let st = drawSt[pid];
  const opening = cur.prompt && /^mulligan/.test(cur.prompt.input.type);
  if (!st) st = drawSt[pid] = { seen: new Set(ids), key: opening ? 0 : g.turn, pending: [] };
  else if (opening) st.key = 0; // the kept hand is not a draw; turn 1's draw is
  else if (g.activePlayerId === pid && g.turn !== st.key && !/^(untap|upkeep|beginning)/i.test(g.step || "")) {
    st.key = g.turn;
    const nu = ids.filter((id) => !st.seen.has(id));
    if (nu.length) st.pending = nu;
  }
  st.pending = st.pending.filter((id) => ids.includes(id));
  st.seen = new Set(ids.filter((id) => !st.pending.includes(id)));
  drawPending = st.pending;
}
function drawCard() {
  if (!drawPending.length) return;
  freshIds = new Set(drawPending); drawPending = []; if (drawSt[me()]) drawSt[me()].pending = [];
  openHandPanel();
  setTimeout(() => { freshIds = new Set(); }, 1500);
}
function sortedHand() {
  trackDraw();
  const hand = zoneCards("hand", me()).filter((c) => c.visibility !== "hidden" && !drawPending.includes(c.id));
  const byId = new Map(hand.map((c) => [c.id, c]));
  handOrder = handOrder.filter((id) => byId.has(id));
  for (const c of hand.filter((c) => !handOrder.includes(c.id)).sort(handCmp)) {
    const at = handOrder.findIndex((id) => handCmp(byId.get(id), c) > 0);
    if (at < 0) handOrder.push(c.id); else handOrder.splice(at, 0, c.id);
  }
  return handOrder.map((id) => byId.get(id));
}
function moveInHand(id, d) {
  sortedHand();
  const i = handOrder.indexOf(id), j = i + d;
  if (i < 0 || j < 0 || j >= handOrder.length) return;
  [handOrder[i], handOrder[j]] = [handOrder[j], handOrder[i]];
  if (sheetOrder) { sheetOrder = handOrder.slice(); sheetIdx = j; }
  saveGame(); render();
}
function availableMana() {
  const p = cur.prompt;
  const acts = p && (p.input.type === "chooseAction" || p.input.type === "payManaCost") ? p.input.actions : [];
  const pool = Object.values((playerById(me()) || {}).manaPool || {}).reduce((x, y) => x + y, 0);
  return new Set(acts.filter((a) => a.isManaAbility || a.producedMana).map((a) => a.cardId)).size + pool;
}
// Mana sources tapped / all your mana sources on the battlefield.
function manaRatio() {
  const src = battlefieldOf(me()).filter((c) => { const d = CARDS[c.identity.name] || {}; return (c.types || d.types || []).includes("Land") || /\{T\}[^.\n]*: Add /.test(d.oracleText || d.text || ""); });
  return `${src.filter((c) => c.tapped).length}/${src.length}`;
}
function voteTally(name) { const d = votes[deckOf[cur.seat]] || {}; return d[name] || { up: 0, down: 0, waiting: 0 }; }
function vote(c, dir) {
  const deck = deckOf[cur.seat] || "Unknown deck";
  const d = (votes[deck] = votes[deck] || {});
  const t = (d[c.identity.name] = d[c.identity.name] || { up: 0, down: 0, waiting: 0 });
  const k = c.id + ":" + turnsOf(me());
  const prev = votedNow[k];
  if (prev) { t[prev.dir]--; if (prev.waiting) t.waiting--; delete votedNow[k]; }
  if (!prev || prev.dir !== dir) {
    const waiting = dir === "up" && !isLand(c) && costOf(c) + (c.commanderTax || 0) > availableMana();
    t[dir]++; if (waiting) t.waiting++;
    votedNow[k] = { dir, waiting };
  }
  saveVotes(); render();
}
async function exportVotes() {
  const text = JSON.stringify(votes, null, 1);
  try { await navigator.clipboard.writeText(text); toast("Card votes copied. Paste them to Claude to add them to your Decks sheet."); }
  catch (e) { toast("Could not copy. Your browser blocked the clipboard."); }
}
function voteBar(c) {
  const t = voteTally(c.identity.name);
  const mine = votedNow[c.id + ":" + turnsOf(me())];
  return h("div", { class: "votes side" },
    h("button", { class: "btn" + (mine && mine.dir === "up" ? " on" : ""), "aria-label": "Vote up", onclick: () => vote(c, "up") }, "▲", h("small", null, t.up)),
    h("button", { class: "btn" + (mine && mine.dir === "down" ? " on" : ""), "aria-label": "Vote down", onclick: () => vote(c, "down") }, "▼", h("small", null, t.down)),
    t.waiting ? h("span", { class: "muted", title: "Up-votes while waiting on mana" }, "⏳" + t.waiting) : null);
}

// Colors of mana a land can make, from its rules text and basic land types.
function makes(c) {
  const out = new Set();
  const BASIC = { Plains: "W", Island: "U", Swamp: "B", Mountain: "R", Forest: "G" };
  for (const s of c.subtypes || []) if (BASIC[s]) out.add(BASIC[s]);
  for (const line of String(c.text || "").split("\n")) {
    if (!/\badd\b/i.test(line)) continue;
    if (/any color|any one color|of any type/i.test(line)) ["W", "U", "B", "R", "G"].forEach((x) => out.add(x));
    for (const m of line.matchAll(/\{([WUBRGC])\}/g)) out.add(m[1]);
  }
  return ["W", "U", "B", "R", "G", "C"].filter((x) => out.has(x));
}
function makesRow(c) {
  if (!isLand(c)) return null;
  const m = makes(c); if (!m.length) return null;
  return h("span", { class: "makes", "aria-label": "Makes " + m.join(" ") }, m.map((x) => h("span", { class: "mk " + x }, x)));
}

// ---------- card drawing ----------
function tile(c, opts = {}) {
  if (c.visibility === "hidden") return h("div", { class: "hidden-count" }, "Hidden card");
  const acts = opts.noActs ? [] : actionsFor(c.id);
  const tags = [];
  if (c.tapped) tags.push(h("span", { class: "tag" }, "Tapped"));
  if (c.isCompanion) tags.push(h("span", { class: "tag comp" }, "Companion"));
  if (c.isAttacking) tags.push(h("span", { class: "tag atk" }, "Attacking"));
  if (c.summoningSick && (c.types || []).includes("Creature")) tags.push(h("span", { class: "tag" }, "Summoning sick"));
  if (c.damage) tags.push(h("span", { class: "tag bad" }, c.damage + " damage"));
  for (const [k, v] of Object.entries(c.counters || {})) tags.push(h("span", { class: "tag" }, `${v} ${k}`));
  if (c.commanderTax) tags.push(h("span", { class: "tag" }, `Tax ${c.commanderTax}`));
  const cls = ["tile", opts.cls || "", colorClass(c), c.tapped ? "tapped" : "", acts.some((x) => isReal(x) && !cantPay.has(x.cardId + ":" + gv().turn + ":" + gv().step)) ? "can" : "", opts.selected ? "sel" : ""].join(" ");
  return h("button", { class: cls, onclick: opts.onclick || (() => openCard(c)) },
    h("span", { class: "nm" }, c.identity.name),
    opts.full ? h("span", { class: "ty" }, mana(c.manaCost), c.manaCost ? " · " : "", typeLine(c)) : null,
    opts.hand ? h("span", { class: "ty" }, mana(c.effectiveManaCost || c.manaCost), c.manaCost ? " " : "", (c.types || []).join(" ")) : null,
    opts.full && c.text ? h("span", { class: "tx" }, mana(c.text)) : null,
    tags.length ? h("span", { class: "tags" }, tags) : null,
    c.power != null ? h("span", { class: "pt" }, `${c.power}/${c.toughness}`) : null,
    makesRow(c));
}
function bigCard(c, o = {}) {
  const def = CARDS[c.identity.name];
  const img = !o.noArt && artOk && def && def.uris && def.uris.normal
    ? h("img", { src: def.uris.normal, alt: "", loading: "lazy", onerror: (e) => { artOk = false; e.target.remove(); } }) : null;
  return h("div", { class: "big " + colorClass(c), style: "border-left-color:" + ({ cW: "#e8dfae", cU: "#4f97cf", cB: "#4a4150", cR: "#cf5a3f", cG: "#4c9a5c", cM: "#c9a13a", cL: "#8a7a5c" }[colorClass(c)] || "#b9b2a0") },
    h("div", { class: "nm" }, h("span", null, c.identity.name), h("span", { style: "white-space:nowrap" }, mana(c.effectiveManaCost || c.manaCost))),
    h("div", { class: "ty" }, typeLine(c)),
    c.text ? h("div", { class: "tx" }, mana(c.text)) : null,
    c.power != null ? h("div", { class: "pt" }, `${c.power}/${c.toughness}`) : null,
    makesRow(c),
    img);
}
function cardActions(c) {
  if (c.isCompanion) return companionActions(c);
  const acts = cur.prompt && cur.prompt.input.type === "payManaCost" ? tapActs(c) : actionsFor(c.id).filter((a) => !cantPay.has(a.cardId + ":" + gv().turn + ":" + gv().step));
  if (acts.length) return h("div", { class: "list" }, acts.map((a) => h("button", { class: "btn gold", onclick: () => slideAway(() => answer({ type: "act", actionId: a.id }, actionLabel(a))) }, mana(actionLabel(a)), a.cost ? h("span", null, " — ", mana(a.cost)) : null)));
  // Nothing offered: show the button anyway, greyed, with the reason, so it is clear why.
  const inHand = zoneCards("hand", me()).some((x) => x.id === c.id);
  if (!inHand) return null;
  return h("div", { class: "list" }, h("button", { class: "btn", disabled: true }, (isLand(c) ? "Play" : "Cast") + " — " + whyNot(c)));
}
// Why a card in hand cannot be played right now, in a few words.
function whyNot(c) {
  const g = gv(), p = cur.prompt, my = me();
  const fast = isLand(c) ? false : (c.types || []).includes("Instant") || (c.keywords || []).some((k) => /flash/i.test(k)) || /\bFlash\b/.test(c.oracleText || c.text || "");
  if (!p || p.decidingPlayerId !== my) return "waiting on another player";
  if (p.input.type !== "chooseAction") return "finish the current choice first";
  if (cantPay.has(c.id + ":" + g.turn + ":" + g.step)) return "not enough mana";
  if (!fast && g.activePlayerId !== my) return "not your turn";
  if (!fast && !/^main/.test(g.step)) return "main phase only";
  if (!fast && g.stack.length) return "wait for the stack to resolve";
  if (isLand(c)) {
    const pl = playerById(my) || {};
    return (pl.landsPlayedThisTurn || 0) >= (pl.maxLandPlaysPerTurn || 1) ? "land already played this turn" : "can't play now";
  }
  const need = costOf(c) + (c.commanderTax || 0), have = availableMana();
  if (need > have) return `needs ${need} mana, you have ${have}`;
  return "colors or targets not available";
}
function openCard(c) {
  sheetKind = "sheet";
  sheet = () => h("div", { class: "sheet" }, h("div", { class: "sheethead" }, cardActions(c)), h("div", { class: "bigwrap" + (cur && isGoldfish() ? " dev" : "") }, bigCard(c), sideCol(c)),
    h("div", { class: "sheetfoot" }, h("button", { class: "btn", onclick: closeSheet }, "Close")));
  render();
}
// A hand card shown as its picture (text tile when the picture is not available).
function artTile(c, onclick, extra = "") {
  const def = CARDS[c.identity.name];
  const cls = "art " + extra + (canAct(c) ? " can" : "");
  if (artOk && def && def.uris && def.uris.normal)
    return h("button", { class: cls, onclick, "aria-label": c.identity.name, "data-type": (c.types || []).join(" ") }, h("img", { src: def.uris.normal, alt: c.identity.name, loading: "lazy", onerror: (e) => { e.target.replaceWith(h("span", { class: "artname" }, c.identity.name)); } }));
  return h("div", { class: "artfb " + extra }, tile(c, { full: true, hand: true, onclick }));
}
const artGrid = (cards, onclick) => h("div", { class: "artgrid" }, cards.map((c, i) => artTile(c, () => onclick(i), freshIds.has(c.id) ? "fresh" : "")));
// Cards open in a sideways carousel: swipe to the next card in the same hand or group.
function openHand(i) { openCarousel(() => sortedHand(), i, true); }
function openGroup(pid, key, i) { openCarousel(() => groupCards(pid, key), i, false); }
function openCarousel(getCards, i, isHand) {
  sheetKind = "sheet";
  sheetIdx = i;
  sheetOrder = getCards().map((c) => c.id);
  sheet = () => {
    // Keep the order the view opened with, so planning a card does not move it under your finger.
    const now = getCards();
    const byId = new Map(now.map((c) => [c.id, c]));
    const cards = [...sheetOrder.map((id) => byId.get(id)).filter(Boolean), ...now.filter((c) => !sheetOrder.includes(c.id))];
    if (!cards.length) return h("div", { class: "sheet" }, h("button", { class: "btn", onclick: closeSheet }, "Close"));
    sheetIdx = Math.min(sheetIdx, cards.length - 1);
    return h("div", { class: "sheet", style: "padding-left:0;padding-right:0" },
      h("div", { class: "sheethead", style: "padding:0 16px" }, cardActions(cards[sheetIdx])),
      h("div", { class: "carousel", id: "carousel", ontouchstart: swipeStart, ontouchend: swipeEnd },
        cards.map((c, i) => h("div", { class: "slide" }, h("div", { class: "bigwrap" + (cur && isGoldfish() ? " dev" : "") }, bigCard(c), sideCol(c)), isHand ? moveBar(c, i, cards.length) : null))),
      h("div", { class: "sheetfoot" }, h("button", { class: "btn", onclick: closeSheet }, "Close")));
  };
  render();
}
// Swipe is read by hand: a scrolling card inside a scrolling row confuses iPhone gestures.
let swipe0 = null;
function swipeStart(e) { const t = e.touches[0]; swipe0 = { x: t.clientX, y: t.clientY }; }
function swipeEnd(e) {
  if (!swipe0) return; const t = e.changedTouches[0];
  const dx = t.clientX - swipe0.x, dy = t.clientY - swipe0.y; swipe0 = null;
  if (Math.abs(dx) > 40 && Math.abs(dx) > 1.3 * Math.abs(dy)) slide(dx < 0 ? 1 : -1);
}
function moveBar(c, i, n) {
  return h("div", { class: "movebar" },
    h("button", { class: "btn", "aria-label": "Move card left in hand", disabled: i === 0, onclick: () => moveInHand(c.id, -1) }, "‹"),
    h("span", { class: "muted" }, `${i + 1} of ${n}`),
    h("button", { class: "btn", "aria-label": "Move card right in hand", disabled: i === n - 1, onclick: () => moveInHand(c.id, 1) }, "›"));
}
function slide(d) {
  const el = document.getElementById("carousel"); if (!el) return;
  const n = el.children.length;
  sheetIdx = Math.max(0, Math.min(n - 1, sheetIdx + d));
  el.scrollTo({ left: sheetIdx * el.clientWidth, behavior: "smooth" });
  setTimeout(render, 260); // the footer shows the actions of the card now in view
}
function openList(title, cards) {
  sheetKind = "sheet";
  sheet = () => h("div", { class: "sheet" }, h("h2", null, title),
    cards.length ? h("div", { class: "grid hand" }, cards.map((c) => tile(c, { full: true }))) : h("div", { class: "muted" }, "Empty."),
    h("button", { class: "btn", onclick: closeSheet }, "Close"));
  render();
}
function openLog() {
  sheetKind = "sheet";
  sheet = () => h("div", { class: "sheet" }, h("h2", null, "Game log"),
    log.length ? h("div", { class: "list" }, log.slice(-80).reverse().map((l) => h("div", { class: "stackitem" }, l))) : h("div", { class: "muted" }, "Nothing has happened yet."),
    h("button", { class: "btn", onclick: closeSheet }, "Close"));
  render();
}
function openMenu() {
  sheetKind = "sheet";
  sheet = () => h("div", { class: "sheet" }, h("h2", null, "Menu"),
    h("button", { class: "btn", onclick: openLog }, "Game log"),
    h("button", { class: "btn" + (fullControl ? " on" : ""), onclick: async () => { fullControl = !fullControl; try { await call("options", { fullControl }); if (saved) { saved.events.push({ opt: { fullControl } }); saveGame(); } } catch (e) {} render(); } },
      fullControl ? "Stop at every step: on" : "Stop at every step: off"),
    h("button", { class: "btn", onclick: exportVotes }, "Copy card votes"),
    h("button", { class: "btn danger", onclick: endGame }, "Leave this game"),
    h("button", { class: "btn", onclick: closeSheet }, "Close"));
  render();
}
function closeSheet() { sheet = null; sheetOrder = null; sheetKind = "sheet"; render(); }

// ---------- table ----------
// ---------- the table: opponent mirrored on top, you below ----------
const GROUPS = {
  crea: { label: "Creatures", short: "Crea", test: (c) => (c.types || []).includes("Creature") },
  perm: { label: "Artifacts & enchantments", short: "A/E", test: (c) => !(c.types || []).includes("Creature") && !(c.types || []).includes("Land") },
  land: { label: "Lands", short: "Land", test: (c) => (c.types || []).includes("Land") && !(c.types || []).includes("Creature") },
};
const ZONES = { exile: "Exile", graveyard: "Grave", command: "CZ", library: "Lib" };
let oppIdx = 0;          // which opponent the top half shows
let panelHidden = false; // the choice panel can be tucked away to look at the board
let panelFor = -1;

function groupCards(pid, key) { return battlefieldOf(pid).filter(GROUPS[key].test); }
// What tapping a battlefield card does: its mana and other abilities now, or, while paying a
// cost, the ways it can pay; a card you already tapped for mana untaps (undo).
function tapActs(c) {
  const p = cur.prompt; if (!p || p.decidingPlayerId !== me()) return [];
  const t = p.input.type;
  if (t === "payManaCost") return p.input.actions.filter((a) => a.cardId === c.id);
  if (t !== "chooseAction") return [];
  return p.input.actions.filter((a) => a.cardId === c.id && a.type !== "cast" && !cantPay.has(a.cardId + ":" + gv().turn + ":" + gv().step));
}
function bfTap(c, open) {
  if (pickTap(c)) return;
  if (c.tapped && canUntap(c)) return untapCard(c);
  const acts = tapActs(c);
  const go = acts.filter((a) => a.type !== "undoMana");
  if (go.length === 1) return answer({ type: "act", actionId: go[0].id }, actionLabel(go[0]), go[0].isManaAbility ? { tapCard: c.id } : null);
  // several things it can do, or nothing to do right now: show it large
  return open();
}
// Tapping a card you just tapped for mana untaps it: the game is replayed without that tap. Only
// while nothing else has happened since (mana taps aside), so the mana is still unspent.
function untapIndex(c) {
  const ev = (saved && saved.events) || [];
  for (let i = ev.length - 1; i >= 0; i--) { if (!ev[i].tapCard) return -1; if (ev[i].tapCard === c.id) return i; }
  return -1;
}
const canUntap = (c) => !busy && untapIndex(c) >= 0;
async function untapCard(c) {
  const i = untapIndex(c); if (i < 0) return;
  const redo = saved.events.slice(i + 1).map((e) => e.tapCard);
  const st = saved.start;
  busy = true; render();
  try {
    const defs = st.deckNames.map((n) => DECKS.find((d) => d.name === n));
    const events = saved.events.slice(0, i);
    let res = await call("replay", { start: { names: st.names, decks: defs.map((d, j) => buildDeck(d, st.names[j])), life: st.life, seed: st.seed, modes: st.modes, stackStops: !!st.stackStops }, fullControl: saved.fullControl, events });
    if (res.diverged) throw new Error("replay diverged");
    saved.events = events;
    for (const id of redo) {
      const p = res.prompt; const a = p && p.input.actions && p.input.actions.find((x) => x.cardId === id && x.type === "activateAbility" && x.isManaAbility);
      if (!a) break;
      res = await call("respond", { seat: res.seat, promptId: p.promptId, type: p.input.type, output: { type: "act", actionId: a.id } });
      saved.events.push({ type: p.input.type, output: { type: "act", actionId: a.id }, tapCard: id });
    }
    cur = res; saveGame();
  } catch (e) { toastMsg = "Could not untap: " + String(e.message || e); try { cur = await call("refresh"); } catch (e2) {} }
  busy = false; render();
}
// Press and hold a card to see it large.
function holdable(el, onHold) {
  let t = null, x = 0, y = 0, held = false;
  const stop = () => { clearTimeout(t); t = null; };
  el.addEventListener("pointerdown", (e) => { held = false; x = e.clientX; y = e.clientY; stop(); t = setTimeout(() => { held = true; t = null; if (navigator.vibrate) navigator.vibrate(10); onHold(); }, 450); });
  el.addEventListener("pointermove", (e) => { if (t && Math.hypot(e.clientX - x, e.clientY - y) > 10) stop(); });
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) el.addEventListener(ev, stop);
  el.addEventListener("click", (e) => { if (held) { e.stopImmediatePropagation(); e.preventDefault(); held = false; } }, true);
  el.addEventListener("contextmenu", (e) => e.preventDefault());
  return el;
}
function canAct(c) { return actionsFor(c.id).some((x) => isReal(x) && !cantPay.has(x.cardId + ":" + gv().turn + ":" + gv().step)); }

function mini(c, onclick, extra = {}) {
  const cls = ["mini", colorClass(c), c.tapped ? "tapped" : "", c.summoningSick && (c.types || []).includes("Creature") && !extra.cls ? "sick" : "", canAct(c) || (c.tapped && canUntap(c)) || (!c.tapped && cur.prompt && cur.prompt.input.type === "payManaCost" && tapActs(c).length) ? "can" : "", extra.cls || ""].join(" ");
  const tags = [];
  if (c.tapped) tags.push(h("span", { class: "tag" }, "Tapped"));
  if (c.isCompanion) tags.push(h("span", { class: "tag comp" }, "Companion"));
  if (c.isAttacking) tags.push(h("span", { class: "tag atk" }, "Attacking"));
  if (c.damage) tags.push(h("span", { class: "tag bad" }, c.damage + " dmg"));
  for (const [k, v] of Object.entries(c.counters || {})) tags.push(h("span", { class: "tag" }, `${v} ${k}`));
  const def = CARDS[c.identity.name];
  const pic = artOk && def && def.uris && def.uris.normal;
  const el = h("button", { class: cls + (pic ? " pic" : ""), onclick, "data-id": c.id, style: extra.color ? "--cc:" + extra.color : null, "aria-label": c.identity.name },
    pic ? h("img", { src: def.uris.normal, alt: "", loading: "lazy", onerror: (e) => { e.target.closest(".mini").classList.remove("pic"); e.target.remove(); } }) : null,
    h("span", { class: "nm" }, c.identity.name),
    tags.length ? h("span", { class: "tags" }, tags) : null,
    c.power != null ? h("span", { class: "pt" }, `${c.power}/${c.toughness}`) : null,
    makesRow(c));
  return extra.hold ? holdable(el, extra.hold) : el;
}

// Card groups sit in drawers that slide out from their tab and fold back in. Open by default.
// A drawer is as wide as its cards; when they need more room than the field has, it swipes.
const drawerShut = new Set();
const drawerKey = (pid, kind, key) => pid + ":" + kind + ":" + key;
let drawerMoved = null; // only the drawer just opened slides; the rest stay still on redraws
function toggleDrawer(pid, kind, key) { const k = drawerKey(pid, kind, key); drawerShut.has(k) ? drawerShut.delete(k) : drawerShut.add(k); drawerMoved = k; tray = null; render(); drawerMoved = null; }
// The tab and its drawer read as one tile: same height, joined edge, a gold arrow at the open end.
function drawerFace(pid, kind, key, side, cards, open, body) {
  if (!cards.length) return null;
  const handle = h("button", { class: "dhandle", "aria-label": open ? "Fold in" : "Slide out", onclick: () => toggleDrawer(pid, kind, key) }, side === "L" ? (open ? "◀" : "▶") : (open ? "▶" : "◀"));
  if (!open) return h("div", { class: "dtile shut from" + side }, handle);
  const d = h("div", { class: "drawer", id: `drawer-${pid}-${key}` }, body);
  return h("div", { class: "dtile from" + side + (drawerMoved === drawerKey(pid, kind, key) ? " anim" : "") }, side === "L" ? [d, handle] : [handle, d]);
}
// Drawers from the two sides never cover each other: a left drawer that meets an open drawer
// from the right stops short of it and swipes instead.
function fitDrawers() {
  // iPhone Safari ignores aspect-ratio on a picture card whose height is a percentage, leaving a
  // sliver; set each picture's width from its measured height.
  for (const m of document.querySelectorAll(".drawer .mini.pic, .cslot .mini.pic")) {
    m.style.width = ""; const ht = m.getBoundingClientRect().height;
    if (ht > 0) m.style.width = Math.round(ht * 488 / 680) + "px";
  }
  for (const halfEl of document.querySelectorAll(".half")) {
    const rights = [...halfEl.querySelectorAll(".rslot .dtile")].map((d) => d.getBoundingClientRect());
    for (const lane of halfEl.querySelectorAll(".lane")) {
      const t = lane.querySelector(".dtile:not(.shut)"); if (!t) continue;
      const L = t.getBoundingClientRect();
      let edge = Infinity;
      for (const r of rights) if (r.bottom > L.top + 4 && r.top < L.bottom - 4) edge = Math.min(edge, r.left);
      t.style.maxWidth = edge === Infinity ? "" : Math.max(70, edge - L.left - 6) + "px";
    }
  }
}
function half(pid, mirrored) {
  const rows = mirrored ? ["land", "perm", "crea"] : ["crea", "perm", "land"];
  const zones = mirrored ? ["command", "graveyard", "exile"] : ["exile", "graveyard", "command"]; // library lives in the hand bar
  const mineSide = pid === me();
  const ci = combatInfo();
  const lrail = h("div", { class: "lrail" }, rows.map((k) => {
    const cards = groupCards(pid, k);
    const live = (mineSide && cards.some(canAct)) || (ci && k === "crea" && cards.some((c) => ci.eligible.has(c.id) || ci.targetable.has(c.id)));
    const open = !drawerShut.has(drawerKey(pid, "group", k));
    const tab = h("button", { class: "zbtn" + (live ? " can" : "") + (cards.length ? " joined" : "") + (cards.length && open ? " open" : ""), onclick: () => toggleDrawer(pid, "group", k) }, h("span", { class: "zl" }, GROUPS[k].short), h("b", null, cards.length));
    return cards.length ? holdable(tab, () => openGroup(pid, k, 0)) : tab;
  }));
  const field = h("div", { class: "field" }, rows.map((k) => {
    const cards = groupCards(pid, k);
    if (ci && (k === "crea" || cards.some((c) => ci.members.includes(c.id) || ci.targetable.has(c.id)))) return combatRow(pid, k, cards, ci, mirrored);
    const open = !drawerShut.has(drawerKey(pid, "group", k)) || cards.some((c) => pickCls(c).cls);
    return h("div", { class: "lane", id: `row-${pid}-${k}` },
      drawerFace(pid, "group", k, "L", cards, open, cards.map((c, i) => mini(c, () => bfTap(c, () => openGroup(pid, k, i)), { ...pickCls(c), hold: () => openGroup(pid, k, i) }))));
  }));
  // Graveyard, exile and command zone drawers slide out leftward from their own tabs.
  const rdrawers = h("div", { class: "rdrawers" }, zones.map((z) => {
    const cards = z === "library" ? [] : zoneCards(z, pid).filter((c) => c.visibility !== "hidden");
    const open = !drawerShut.has(drawerKey(pid, "zone", z)) || cards.some((c) => pickCls(c).cls);
    const shown = z === "graveyard" ? cards.slice().reverse() : cards; // newest first, next to the tab
    return h("div", { class: "rslot" }, drawerFace(pid, "zone", z, "R", cards, open, shown.map((c) => mini(c, () => pickTap(c) || openCarousel(() => (z === "graveyard" ? zoneCards(z, pid).filter((x) => x.visibility !== "hidden").reverse() : zoneCards(z, pid).filter((x) => x.visibility !== "hidden")), shown.indexOf(c), false), pickCls(c)))));
  }));
  const rrail = h("div", { class: "rrail" }, zones.map((z) => {
    const live = mineSide && zoneActs(z).length > 0;
    const has = z !== "library" && zoneCards(z, pid).some((c) => c.visibility !== "hidden");
    const open = has && !drawerShut.has(drawerKey(pid, "zone", z));
    const tab = h("button", { class: "zbtn" + (live ? " can" : "") + (has ? " joined" : "") + (open ? " open" : ""), onclick: () => (has ? toggleDrawer(pid, "zone", z) : openZone(z, pid)) }, h("span", { class: "zl" }, ZONES[z]), h("b", null, zoneCount(z, pid)));
    return has ? holdable(tab, () => openZone(z, pid)) : tab;
  }));
  return h("div", { class: "half" + (mirrored ? " opp" : " mine") }, lrail, field, rrail, rdrawers, tray && tray.pid === pid ? renderTray() : null);
}
// A tab opens a tray that runs from its own side across the field, stopping short of the other rail.
const trayIs = (pid, kind, key) => !!tray && tray.pid === pid && tray.kind === kind && tray.key === key;
function toggleTray(pid, kind, key) { tray = trayIs(pid, kind, key) ? null : { pid, kind, key }; render(); }
function trayCards(t = tray) {
  if (!t) return [];
  if (t.kind === "group") return groupCards(t.pid, t.key);
  const cards = zoneCards(t.key, t.pid).filter((c) => c.visibility !== "hidden");
  return t.fresh ? cards.filter((c) => !t.fresh.has(c.id) || t.fresh.get(c.id) < t.shown) : cards;
}
function renderTray() {
  const t = tray, cards = trayCards();
  const total = t.kind === "group" ? cards.length : zoneCount(t.key, t.pid);
  const hidden = t.kind === "zone" ? total - zoneCards(t.key, t.pid).filter((c) => c.visibility !== "hidden").length : 0;
  const title = t.kind === "group" ? GROUPS[t.key].label : ZONE_NAME[t.key];
  const fresh = (c) => t.fresh && t.fresh.has(c.id);
  return h("div", { class: "tray " + (t.kind === "group" ? "fromL" : "fromR") },
    h("div", { class: "trayhead" }, h("b", null, `${title} · ${total}`), t.fresh ? h("span", { class: "muted" }, ` · ${t.fresh.size} milled`) : null,
      h("button", { class: "btn ghost", "aria-label": "Close", onclick: () => { tray = null; render(); } }, "✕")),
    h("div", { class: "trayrow", id: "trayrow" },
      cards.map((c, i) => h("div", { class: "trayitem" + (fresh(c) ? " fresh" : "") }, tile(c, { full: true, selected: pickChosen(c.id), cls: pickCls(c).cls, onclick: () => pickTap(c) || openCarousel(() => trayCards(t), i, false) }))),
      hidden > 0 ? h("div", { class: "facedown" }, `${hidden} face down`) : null,
      null));
}
// Milling: the engine worker reports cards that went from a library to a graveyard. That
// graveyard's tray opens and the cards land one at a time.
function watchMill() {
  const m = (cur && cur.milled) || {};
  for (const [pid, ids0] of Object.entries(m)) {
    const inGrave = new Set(zoneCards("graveyard", pid).map((c) => c.id));
    const ids = ids0.filter((id) => inGrave.has(id));
    if (!ids.length) continue;
    tray = { pid, kind: "zone", key: "graveyard", fresh: new Map(ids.map((id, i) => [id, i])), shown: 0 };
    const mine = tray;
    const tick = () => { if (tray !== mine) return; mine.shown++; render(); if (mine.shown < ids.length) setTimeout(tick, 320); };
    setTimeout(tick, 250);
    return;
  }
}

function renderTable() {
  const g = gv(), mine = me();
  const opps = g.players.filter((p) => p.id !== mine);
  oppIdx = Math.min(oppIdx, Math.max(0, opps.length - 1));
  const o = opps[oppIdx];
  const pool = (p) => Object.entries(p.manaPool || {}).filter(([, n]) => n > 0).map(([c, n]) => [...Array(Math.min(n, 9))].map(() => h("span", { class: "pip " + c }, c)));
  const oppBar = isGoldfish() ? h("div", { class: "oppbar" }, h("span", { class: "nav" }),
    h("div", { class: "who" }, h("b", { class: "nmx" }, "Dev mode · ", deckOf[cur.seat] || ""), (() => { const d = devDeck(); if (!d.def) return null; const br = bracketOf(d.def.cards); return h("span", { class: "stat" }, `Bracket ≈${br.b}` + (br.why.length ? " · " + br.why.join(", ") : "")); })()), h("span", { class: "nav" }),
    h("button", { class: "btn ghost menu", onclick: openMenu, "aria-label": "Menu" }, "☰")) : h("div", { class: "oppbar" },
    opps.length > 1 ? h("button", { class: "nav", "aria-label": "Previous opponent", onclick: () => { oppIdx = (oppIdx + opps.length - 1) % opps.length; render(); } }, "‹") : h("span", { class: "nav" }),
    h("div", { class: "who" + (o && o.id === g.activePlayerId ? " turn" : "") + (o && pickInfo() && pickInfo().cands.has(o.id) ? " tgt" : ""), onclick: () => { const p = pickInfo(); if (o && p && p.cands.has(o.id)) p.pick(o.id); } }, o ? [h("b", { class: "nmx", style: (() => { const ci = combatInfo(); const col = ci && ci.color.get(o.id); return col ? `box-shadow:inset 0 -4px 0 ${col};padding:0 4px` : null; })() }, o.name), h("span", { class: "stat" }, `${o.life} life · ${zoneCount("hand", o.id)} in hand · ${zoneCount("library", o.id)} in library`, pool(o))] : ""),
    opps.length > 1 ? h("button", { class: "nav", "aria-label": "Next opponent", onclick: () => { oppIdx = (oppIdx + 1) % opps.length; render(); } }, "›") : h("span", { class: "nav" }),
    // the dev pane drops down over the opponent's side in any game
    h("button", { class: "btn ghost menu devbtn" + (devDrop ? " on" : ""), onclick: () => { devDrop = !devDrop; render(); }, "aria-label": "Dev pane" }, devDrop ? "Dev ▴" : "Dev ▾"),
    h("button", { class: "btn ghost menu", onclick: openMenu, "aria-label": "Menu" }, "☰"));
  const stack = g.stack.length ? stackPane(g) : null;
  const panel = renderPanel();
  const dev = isGoldfish() || devDrop;
  const stage = h("div", { class: "stage" },
    dev ? devPanel() : o ? half(o.id, true) : null,
    dev && devWide() ? null : h("div", { class: "divider" }),
    dev && devWide() ? null : half(mine, false),
    stack || (resolvedNote && resolvedNote.lines.length ? h("div", { class: "stackbox resolvedonly" }, resolvedBox()) : null),
    panel);
  // Top to bottom: what you look at, then information, then the phase, then the buttons.
  const tabs = renderTabs();
  const where = tabs.querySelector(".where"); if (where) where.remove();
  const moved = [];
  const take = (el) => { if (!el) return; el.remove(); moved.push(...(el.classList.contains("btn") ? [el] : [...el.children])); };
  if (stack) take(stack.querySelector(".acts"));
  if (panel && panel.classList.contains("pickbar")) take(panel.querySelector(".acts"));
  if (dev && devWide()) { [...tabs.querySelectorAll(".btn")].forEach((b) => b.remove()); take(stage.querySelector(".devpanel > .acts") || stage.querySelector(".devbody .acts")); }
  if (panel && panel.classList.contains("dock")) {
    const last = panel.lastElementChild;
    if (last && (last.matches(".row") || last.matches("button.btn")) && !last.matches(".hide") && !last.matches(".sub,.ask")) take(last);
  }
  tabs.classList.add("actionbar");
  tabs.prepend(...moved);
  if (!(dev && devWide())) tabs.prepend(h("button", { class: "btn handbtn", onclick: openHandPanel, }, "Hand ", h("b", null, sortedHand().length)));
  const bf = battlefieldOf(mine);
  const stats = dev ? h("span", { class: "gstats" }, `Lands ${bf.filter((c) => (c.types || []).includes("Land")).length} · Perms ${bf.length} · Grave ${zoneCount("graveyard", mine)}`) : h("span", { class: "gstats you" }, "You · " + ((playerById(mine) || {}).name || ""));
  const phase = h("div", { class: "phasebar" + (busy ? " busy" : "") }, where, stats, h("span", { class: "life" }, `${(playerById(mine) || {}).life} life`));
  // Buttons sit closest to the battlefield; information below them.
  // The swap lab is deck building, not play: it takes the bars below too.
  if (dev && devTab === "lab") return [oppBar, stage, tabs];
  return [oppBar, stage, tabs, handStrip(), phase];
}

function handStrip() {
  const hand = sortedHand();
  const n = hand.filter(canAct).length;
  return h("div", { class: "handstrip" + (n ? " can" : "") },
    h("button", { class: "hs hand", onclick: openHandPanel }, h("b", null, `Hand ${n}/${hand.length}`), " ▴"),
    h("div", { class: "hs mana" }, "Mana ", h("b", null, manaRatio())),
    drawPending.length ? h("button", { class: "hs lib draw", onclick: drawCard }, "Draw ", h("b", null, drawPending.length))
      : h("button", { class: "hs lib", onclick: () => openZone("library", me()) }, "Library ", h("b", null, zoneCount("library", me()))));
}
function openHandPanel() {
  sheetKind = "hand";
  sheet = () => {
    const hand = sortedHand();
    return h("div", { class: "sheet handsheet" },
      h("div", { class: "infoline" }, h("b", null, `Hand (${hand.length})`), h("span", null, `${(playerById(me()) || {}).life} life`)),
      hand.length ? artGrid(hand, openHand) : null,
      h("div", { class: "sheetfoot" }, h("button", { class: "btn", onclick: closeSheet }, "Close")));
  };
  render();
}

// One row of short buttons: what you can do when nothing needs choosing.
// Spells and abilities waiting to resolve. They are not on the battlefield yet. The pane sits
// over the opponent's half so your own board stays visible, and holds its own Resolve button.
function stackPane(g) {
  const items = g.stack.slice().reverse();
  const mineToAnswer = cur.prompt && cur.prompt.input.type === "chooseAction";
  const canRespond = mineToAnswer && cur.prompt.input.actions.some((a) => isReal(a) && !cantPay.has(a.cardId + ":" + g.turn + ":" + g.step));
  const who = (s) => (playerById(s.controllerId) || {}).name || "";
  const top = items[0];
  return h("div", { class: "stackbox" + (top && top.controllerId === me() ? " mineTop" : "") },
    h("div", { class: "sthead" }, h("b", null, "Stack")),
    // each item: the card's picture and its full rules text (an ability shows the ability's text
    // when the engine gives it, else the card's); tap for the card large
    items.map((s, i) => { const n = s.identity ? s.identity.name : ""; const ci = cardInfo(n); const abil = s.kind === "ability" || s.isAbility;
      const text = s.text || ci.text || "";
      const tg = (s.targets || []).map((t) => nameOf(t.id)).filter((x) => x && x !== "Unknown card");
      return h("button", { class: "stackitem" + (i === 0 ? " top" : "") + (pickCls(s).cls ? " " + pickCls(s).cls : ""), onclick: () => pickTap(s) || openCard(s) },
        ci.img ? h("img", { class: "stimg", src: ci.img, alt: "", loading: "lazy", onerror: (e) => e.target.remove() }) : null,
        h("span", { class: "sttext" }, h("span", { class: "muted" }, who(s) + (abil ? " · ability of" : " · casting")), h("b", null, n || "Ability"), ci.type ? h("small", { class: "sttype" }, (ci.mc ? ci.mc + " · " : "") + ci.type) : null,
          text ? h("span", { class: "oracle" }, text) : null,
          tg.length ? h("small", { class: "sttargets" }, "→ " + tg.join(", ")) : null)); }),
    resolvedNote && resolvedNote.lines.length ? resolvedBox() : null,
    mineToAnswer ? h("div", { class: "row acts" },
      h("button", { class: "btn gold", style: "flex:1", onclick: () => answer({ type: "pass", exhaustStack: false }) }, items.length > 1 ? "Resolve top" : "Let it resolve"),
      canRespond ? h("button", { class: "btn", onclick: openHandPanel }, "Respond…") : null) : null);
}
function renderTabs() {
  const g = gv();
  const myself = playerById(me()) || {};
  const opening = cur.prompt && /^mulligan/.test(cur.prompt.input.type);
  const mc = opening ? (cur.prompt.input.mulliganCount != null ? cur.prompt.input.mulliganCount : null) : null;
  const where = h("div", { class: "where" }, `T${turnsOf(g.activePlayerId) || 1} · ${opening ? "Opening hand" + (mc ? ` · mulligan ${mc}` : "") : STEP_SHORT[g.step] || g.step}`, pool(myself));
  function pool(p) { return Object.entries(p.manaPool || {}).filter(([, n]) => n > 0).map(([c, n]) => [...Array(Math.min(n, 9))].map(() => h("span", { class: "pip " + c }, c))); }
  const cls = "tabs" + (busy ? " busy" : "");
  if (cur.over) {
    const w = playerById(g.winnerId);
    return h("div", { class: cls }, h("div", { class: "where" }, w ? `${w.name} wins` : /lost/i.test(String((playerById(me()) || {}).status || "")) ? "You're out" : "Game over"),
      h("button", { class: "btn gold", onclick: endGame }, "New game"), h("button", { class: "btn", onclick: openLog }, "Log"));
  }
  if (!cur.prompt) return h("div", { class: cls }, where, h("span", { class: "muted" }, "…"));
  const inp = cur.prompt.input;
  if (inp.type !== "chooseAction") {
    const cs = combatSel();
    if (cs) return h("div", { class: cls }, where, cs.s.pending ? null : combatButtons(cs));
    if (inp.type === "chooseBoardTargets") return h("div", { class: cls }, where);
    return h("div", { class: cls }, where, panelHidden ? h("button", { class: "btn gold", onclick: () => { panelHidden = false; render(); } }, "Show choice ▴") : null);
  }
  const myTurn = g.activePlayerId === me();
  const stack = g.stack.length > 0;
  const manaActs = inp.actions.filter((a) => a.type === "activateAbility" && a.isManaAbility);
  const undo = inp.actions.filter((a) => a.type === "undoMana");
  const anything = inp.actions.some((a) => isReal(a) && !cantPay.has(a.cardId + ":" + g.turn + ":" + g.step));
  const passLabel = stack ? "Resolve" : !myTurn ? "Pass" : g.step === "main1" ? "Combat" : g.step === "main2" ? "End turn" : "Pass";
  return h("div", { class: cls }, where,
    stack ? null : h("button", { class: "btn" + (anything ? "" : " gold"), onclick: () => answer({ type: "pass", exhaustStack: false }) }, passLabel),
    myTurn && !stack && g.step !== "main2" ? h("button", { class: "btn", onclick: () => answer({ type: "pass", exhaustStack: false, until: { playerId: me(), phase: "endOfTurn", throughCombat: true } }) }, "End turn") : null);
}
function openMana(manaActs, undo) {
  sheetKind = "sheet";
  sheet = () => h("div", { class: "sheet" }, h("h2", null, "Tap for mana"),
    h("div", { class: "list" },
      undo.map((a) => h("button", { class: "btn", onclick: () => answer({ type: "act", actionId: a.id }) }, actionLabel(a))),
      manaActs.map((a) => h("button", { class: "btn", onclick: () => answer({ type: "act", actionId: a.id }) }, nameOf(a.cardId), " ", (a.producedMana || []).map((m) => h("span", { class: "pip " + m.color }, m.color))))),
    h("button", { class: "btn", onclick: closeSheet }, "Close"));
  render();
}

// Choices that need more than a button fly up over your side of the table.
function renderPanel() {
  if (!cur.prompt || cur.over) return null;
  const inp = cur.prompt.input;
  if (inp.type === "chooseAction") return null;
  if (panelFor !== cur.prompt.promptId) { panelFor = cur.prompt.promptId; panelHidden = false; if (inp.type === "chooseAttackers" || inp.type === "chooseBlockers") tray = null; }
  if (inp.type === "chooseAttackers" || inp.type === "chooseBlockers" || inp.type === "chooseBoardTargets") return pickBar();
  if (panelHidden) return null;
  return renderDock();
}

// ---------- dev mode: the goldfish table's top half ----------
// A goldfish game has no real opponent, so the top half becomes a tuning panel: live odds for
// the next draws (like a poker odds engine), combo watch, this game's numbers, votes, and a
// 1,000-hand lab whose report can be copied.
let DEVTAGS = {};
let devTab = "odds";
let devDrop = false; // the dev pane over the opponent's side, outside goldfish games
let labResult = null;
const isGoldfish = () => modes.length >= 2 && modes.filter((m) => m === "human").length === 1 && modes.every((m) => m === "human" || m === "passive");
let deckCtxName = null; // set briefly to score another deck with the same tools
function withDeck(name, fn) { const prev = deckCtxName; deckCtxName = name; try { return fn(); } finally { deckCtxName = prev; } }
function devDeck() { const name = deckCtxName || deckOf[cur.seat]; return { name, def: DECKS.find((d) => d.name === name), dt: DEVTAGS[name] || { tags: {}, combos: [] } }; }
function choose(n, k) { if (k < 0 || k > n) return 0; let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; }
// Chance of at least one hit in the next n draws: K hits among U unseen cards.
const atLeastOne = (U, K, n) => (U <= 0 ? 0 : 1 - choose(U - K, Math.min(n, U)) / choose(U, Math.min(n, U)));
const pct = (x) => (x >= 0.995 ? "99%" : x < 0.005 ? "0%" : Math.round(x * 100) + "%");
function unseenPool() {
  const { def } = devDeck(); if (!def) return null;
  const counts = new Map();
  for (const n of [...def.cards, ...def.commanders]) counts.set(n, (counts.get(n) || 0) + 1);
  const g = gv(), mine = me();
  for (const z of g.zones) if (z.zone !== "library" && z.ownerId === mine) for (const c of z.cards) { const n = c.identity && c.identity.name; if (counts.get(n)) counts.set(n, counts.get(n) - 1); }
  for (const s of g.stack) if (s.controllerId === mine && s.identity && counts.get(s.identity.name)) counts.set(s.identity.name, counts.get(s.identity.name) - 1);
  for (const n of def.commanders) counts.set(n, 0); // commanders never sit in the library
  return counts;
}
function comboWatch() {
  const { dt } = devDeck(); const g = gv(), mine = me();
  const where = new Map();
  for (const z of g.zones) if (z.ownerId === mine && z.zone !== "library") for (const c of z.cards) if (c.identity) where.set(c.identity.name, z.zone);
  const pool = unseenPool(); const U = [...(pool || new Map()).values()].reduce((a, b) => a + b, 0);
  return dt.combos.map((x) => {
    const have = x.pieces.filter((p) => ["hand", "battlefield", "command"].includes(where.get(p)));
    const missing = x.pieces.filter((p) => !have.includes(p));
    const live = missing.every((p) => pool && pool.get(p) > 0);
    // One missing piece: chance to draw it in the next 3 draws.
    const p3 = missing.length === 1 && live ? atLeastOne(U, pool.get(missing[0]), 3) : null;
    return { ...x, have, missing, live, p3 };
  }).filter((x) => x.live || !x.missing.length).sort((a, b) => a.missing.length - b.missing.length).slice(0, 6);
}
// Role names, in the order the two odds tables show them.
const ROLE = [["land", "Land"], ["ramp", "Ramp"], ["draw", "Card draw"], ["tutor", "Tutor"], ["removal", "Removal"], ["combo", "Combo piece"], ["gc", "Game changer"]];
const ROLE2 = [["protection", "Protection"], ["storm", "Storm"], ["gyhate", "Graveyard hate"], ["recursion", "Recursion"], ["buff", "Buff"], ["interaction", "Interaction"], ["hug", "Group hug"]];
const ROLE3 = [["mill", "Mill"], ["lifegain", "Life gain"], ["etb", "ETB"], ["ltb", "LTB"], ["trigger", "Triggered"]];
// The owned collection, loaded the first time dev mode needs it.
let COLL = null, collLoading = false;
function needColl() {
  if (COLL || collLoading) return;
  collLoading = true;
  fetch("./data/collection.json").then((r) => r.json()).then((a) => { COLL = new Map(a.map((x) => [x.n, x])); render(); }).catch(() => { collLoading = false; });
}
// Card facts by name, from the deck data or the collection.
function cardInfo(n) {
  const d = CARDS[n]; if (d) return { name: n, cmc: d.cmc || 0, land: (d.types || []).includes("Land"), img: d.uris && d.uris.normal, mc: d.manaCost, text: d.text || d.oracleText || "", type: d.typeLine || (d.types || []).join(" ") };
  const c = COLL && COLL.get(n); if (c) return { name: n, cmc: c.cmc || 0, land: /\bLand\b/.test(c.ty) && !/Creature/.test(c.ty), img: c.img, mc: c.mc, text: c.tx, type: c.ty };
  return { name: n, cmc: 0, land: false, img: null, mc: "", text: "", type: "" };
}
function rolesOf(n) { const dt = devDeck().dt; return dt.tags[n] || (COLL && COLL.get(n) && COLL.get(n).tg) || []; }
// A card shown by name as a small picture (or its name when there is no picture).
function nameTile(n, onclick, extra = "") {
  const ci = cardInfo(n);
  return h("button", { class: "ntile " + extra, onclick, "aria-label": n }, artOk && ci.img ? h("img", { src: ci.img, alt: "", loading: "lazy" }) : h("span", null, n));
}
function strip(title, names, onTap, extra) {
  return h("div", { class: "strip" }, h("div", { class: "striphead" }, h("b", null, title), h("span", null, names.length), extra || null),
    h("div", { class: "striprow" }, names.length ? names.map((n, i) => nameTile(n, () => onTap(n, i))) : h("span", { class: "muted" }, "—")));
}
function openNameCard(n, buttons = [], note = "") {
  const ci = cardInfo(n);
  sheetKind = "sheet";
  sheet = () => h("div", { class: "sheet" },
    buttons.length ? h("div", { class: "sheethead" }, h("div", { class: "list" }, buttons.map(([label, fn, gold]) => h("button", { class: "btn" + (gold ? " gold" : ""), onclick: () => { fn(); closeSheet(); } }, label)))) : null,
    h("div", { class: "bigwrap" }, h("div", { class: "big" }, h("div", { class: "nm" }, h("span", null, n), h("span", null, mana(ci.mc || ""))), h("div", { class: "ty" }, ci.type), ci.text ? h("div", { class: "tx" }, mana(ci.text)) : null,
      artOk && ci.img ? h("img", { src: ci.img, alt: "" }) : null)),
    note ? h("div", { class: "infoline note" }, h("span", null, "Suggested: " + note)) : null,
    h("div", { class: "sheetfoot" }, h("button", { class: "btn", onclick: closeSheet }, "Close")));
  render();
}
// ---- sideboard and swaps (kept per deck on this phone) ----
let sideboards = (() => { try { return JSON.parse(localStorage.getItem("magicfish.side") || "{}") || {}; } catch (e) { return {}; } })();
let swaps = (() => { try { return JSON.parse(localStorage.getItem("magicfish.swaps") || "{}") || {}; } catch (e) { return {}; } })();
const saveSide = () => { try { localStorage.setItem("magicfish.side", JSON.stringify(sideboards)); localStorage.setItem("magicfish.swaps", JSON.stringify(swaps)); } catch (e) {} };
function sideOf() {
  const { name, dt } = devDeck();
  if (!sideboards[name]) sideboards[name] = { picks: [], hidden: [] };
  const sb = sideboards[name];
  const recs = (dt.recs || []).filter((r) => !sb.hidden.includes(r.n)).map((r) => r.n);
  return [...new Set([...sb.picks, ...recs])];
}
const whyOf = (n) => ((devDeck().dt.recs || []).find((r) => r.n === n) || {}).why;
function swapOf() { const name = devDeck().name; return (swaps[name] = swaps[name] || { out: [], in: [] }); }
function toggleIn(list, n) { const i = list.indexOf(n); if (i >= 0) list.splice(i, 1); else list.push(n); saveSide(); }
function sideCardButtons(n) {
  const sb = sideboards[devDeck().name], sw = swapOf();
  return [[sw.in.includes(n) ? "Remove from swap in" : "Swap in", () => toggleIn(sw.in, n), !sw.in.includes(n)],
    [sb.picks.includes(n) || !whyOf(n) ? "Remove from sideboard" : "Dismiss suggestion", () => { const i = sb.picks.indexOf(n); if (i >= 0) sb.picks.splice(i, 1); else sb.hidden.push(n); toggleIn([], n); saveSide(); }]];
}
// ---- the 1,000-hand lab, for any deck list (same shuffles for every list it compares) ----
// The simulator: 1,000 shuffles of a deck list, played on the play for ten turns without the
// rules engine. Each turn: draw, play a land, cast ramp, then cast the biggest spells that fit.
// Instants and sorceries go to the graveyard; "mill N" text mills on cast. Estimates, not games.
// ---- game plan: what the deck needs by which turn ----
// A goal is "n cards with this tag cast by turn T". Tags are the same tags as everywhere else
// (roles plus your own), plus three the simulator works out itself: Board wipe, Combo assembled
// and Commander cast. The table you expect adds to the goals (more removal against go-wide, …).
const SPECIAL_GOALS = ["Board wipe", "Combo assembled", "Commander cast", "Win condition"];
// A win is in place when a winning combo is assembled (pieces cast or in hand) or enough cards
// you tagged "Win condition" are on the battlefield.
const WINNING = /win the game|lose the game|damage|life ?loss|drain|mill|combat|power/i;
const TABLE_PRESETS = [
  ["wide", "Go-wide / creatures", (g) => { bump(g, "Removal", 1, 0); bump(g, "Board wipe", 0, -1, 6); }],
  ["arts", "Artifacts / enchantments", (g) => bump(g, "Removal", 1, 0)],
  ["gy", "Graveyard decks", (g) => bump(g, "Graveyard hate", 0, 0, 5)],
  ["fast", "Fast combo", (g) => { bump(g, "Interaction", 0, 0, 3); bump(g, "Tutor", 0, 0, 4); }],
  ["ctrl", "Removal-heavy / control", (g) => { bump(g, "Protection", 0, 0, 6); bump(g, "Card draw", 1, 0); }],
];
// add `dn` to a goal's count and `dt` to its turn; add the goal (by turn `at`) if missing
function bump(goals, tag, dn, dt, at) {
  const g = goals.find((x) => x.tag === tag);
  if (g) { g.n += dn; g.by = Math.max(1, g.by + dt); g.adj = true; }
  else if (at) goals.push({ tag, n: Math.max(1, dn || 1), by: at, adj: true });
}
let plans = (() => { try { return JSON.parse(localStorage.getItem("magicfish.plan") || "{}") || {}; } catch (e) { return {}; } })();
const savePlans = () => { try { localStorage.setItem("magicfish.plan", JSON.stringify(plans)); } catch (e) {} simCache.clear(); planQuick.clear(); };
function defaultPlan() {
  const { def, dt } = devDeck(); const cards = def ? def.cards : [];
  const count = (k) => cards.filter((n) => rolesOf(n).includes(k)).length;
  const goals = [];
  if (count("ramp") >= 3) goals.push({ tag: "Ramp", n: 1, by: 2 });
  if (count("draw") >= 2) goals.push({ tag: "Card draw", n: 1, by: 4 });
  if (count("removal") >= 2) goals.push({ tag: "Removal", n: 1, by: 5 });
  if (cards.some((n) => effectsOf(n).wipe)) goals.push({ tag: "Board wipe", n: 1, by: 7 });
  if (def && def.commanders.length) goals.push({ tag: "Commander cast", n: 1, by: Math.max(2, Math.min(...def.commanders.map((n) => cardInfo(n).cmc || 0)) + 1) });
  if (dt.combos.length) goals.push({ tag: "Combo assembled", n: 1, by: 9 });
  goals.push({ tag: "Win condition", n: 1, by: 9 });
  return { goals, table: [], comboFirst: true };
}
function planOf(name) { const n = name || devDeck().name; return plans[n] || withDeck(n, defaultPlan); }
function editPlan(fn) { const n = devDeck().name; const p = JSON.parse(JSON.stringify(planOf(n))); fn(p); plans[n] = p; savePlans(); render(); }
// goals after the expected table adds its part
function effectiveGoals(plan) {
  const g = plan.goals.map((x) => ({ ...x }));
  for (const [k, , f] of TABLE_PRESETS) if (plan.table.includes(k)) f(g);
  return g.filter((x) => x.n > 0);
}
const goalKey = (g) => `${g.tag}${g.n > 1 ? " ×" + g.n : ""} by T${g.by}`;

// ---- what a card does, read from its text (approximate) ----
const effCache = new Map();
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, x: 2 };
const num = (s) => NUM[String(s).toLowerCase()] || Number(s) || 1;
function effectsOf(n) {
  if (effCache.has(n)) return effCache.get(n);
  const t = (cardInfo(n).text || "").replace(/\([^)]*\)/g, "");
  const e = {};
  const engine = /(at the beginning of your (upkeep|draw step|end step)|whenever)[^.]*\bdraws? (a|one|two|\d+) cards?/i.exec(t);
  if (engine) e.engine = 1;
  const d = /\b(?:you )?draw (a|an|one|two|three|four|five|six|seven|x|\d+) cards?/i.exec(t);
  if (d && !engine) e.draw = num(d[1]);
  const m = /\bmills? (a|one|two|three|four|five|six|seven|eight|nine|ten|x|\d+)( cards?)?/i.exec(t);
  if (m) e.mill = num(m[1]);
  if (/(destroy|exile) (all|each) (other )?(nonland permanents|creatures|artifacts|enchantments|permanents)|all creatures get -|deals? \d+ damage to each creature|return all (nonland permanents|creatures)/i.test(t)) e.wipe = true;
  if (/return (target|a|up to \w+)[^.]*from your graveyard to (your hand|the battlefield)/i.test(t)) e.recur = true;
  effCache.set(n, e); return e;
}
const planQuick = new Map();

// One game per shuffle, 10 turns, on the play in a multiplayer game (draw on turn 1). Each turn:
// draw (plus engines), play a land, then spend mana — ramp first, then tutors, then cards for
// the goals that are due soonest, the commander, then the biggest spells. Card text drives
// draw, mill, tutor and recursion; board wipes wait until two turns before they are due.
// The colors of mana a land makes (fetches count as the basics they find), from its text.
const landColCache = new Map();
function landColors(n) {
  if (landColCache.has(n)) return landColCache.get(n);
  const ci = cardInfo(n); const out = new Set();
  if (ci.land) {
    const t = ci.text || "", ty = ci.type || "";
    const BASIC = { Plains: "W", Island: "U", Swamp: "B", Mountain: "R", Forest: "G" };
    for (const [b, c] of Object.entries(BASIC)) if (new RegExp("\\b" + b + "\\b").test(ty) || (/search your library/i.test(t) && new RegExp("\\b" + b + "\\b").test(t))) out.add(c);
    for (const m of t.matchAll(/Add ([^.]*)/g)) for (const s of m[1].matchAll(/\{([WUBRGC])\}/g)) out.add(s[1]);
    if (/any color|one mana of the chosen color|mana of any type/i.test(t) || /search your library for a basic land/i.test(t)) for (const c of "WUBRG") out.add(c);
  }
  landColCache.set(n, out); return out;
}
function labRun(list, N = 1000, planIn) {
  const r = rng(11);
  const { def, dt } = devDeck();
  const plan = planIn || planOf(); const goals = effectiveGoals(plan);
  const tagsBy = new Map();
  const tags = (n) => { if (!tagsBy.has(n)) { const s = new Set(tagsOn(asCard(n))); if (effectsOf(n).wipe) s.add("Board wipe"); for (const k of rolesOf(n)) if (ROLE_TAG[k]) s.add(ROLE_TAG[k]); tagsBy.set(n, s); } return tagsBy.get(n); };
  const has = (n, k) => (k === "land" ? cardInfo(n).land : rolesOf(n).includes(k));
  const cmds = def ? def.commanders : [];
  const cmdColors = [...new Set(cmds.flatMap((n) => (CARDS[n] && CARDS[n].colorIdentity) || []))].filter((c) => "WUBRG".includes(c));
  const cmdCost = cmds.length ? Math.min(...cmds.map((n) => cardInfo(n).cmc || 0)) : 0;
  const inDeck = dt.combos.filter((x) => x.pieces.every((q) => list.includes(q) || cmds.includes(q)));
  const combos = inDeck.map((x) => x.pieces.filter((p) => !cmds.includes(p))).filter((p) => p.length);
  const wins = inDeck.filter((x) => WINNING.test(x.makes || "")).map((x) => x.pieces.filter((p) => !cmds.includes(p)));
  const comboSet = new Set(combos.flat());
  const isSpell = (n) => /Instant|Sorcery/.test(cardInfo(n).type || "");
  const s = { open: 0, keep: 0, mull: 0, screw: 0, flood: 0, drop: [0, 0, 0, 0], cast: [0, 0, 0, 0], mana4: 0, ramp2: 0, tutor4: 0, gc4: 0, combo4: 0, mph: 0, cmdTurn: 0, cmdMiss: 0, gy4: 0, cards4: 0, goal: goals.map(() => 0), all: 0, winT: 0, winN: 0,
    fhCol: Object.fromEntries("WUBRG".split("").map((c) => [c, 0])), fhAll: 0, fhMv: 0, fhSp: 0, fhCheap: 0, fhRole: FH_ROLES.map(() => 0) };
  const shuffle = (d) => { for (let j = d.length - 1; j > 0; j--) { const k = Math.floor(r() * (j + 1)); [d[j], d[k]] = [d[k], d[j]]; } return d; };
  for (let i = 0; i < N; i++) {
    let d = shuffle(list.slice()), m = 0;
    while (d.slice(0, 7).filter((n) => has(n, "land")).length < 3 && m < 4) { d = shuffle(list.slice()); m++; }
    s.mull += m;
    d = shuffle(list.slice());
    const hand = d.slice(0, 7); let next = 7, lands = 0, ramp = 0, engines = 0, cmdT = 0, seen = 7, winT = 0;
    const gy = [], cast = [], count = {}, met = goals.map(() => 0);
    const ol = hand.filter((n) => has(n, "land")).length; s.open += ol; if (ol >= 2 && ol <= 5) s.keep++;
    // the first hand: lands by color, mana value of the spells, which roles it holds
    for (const c of cmdColors) s.fhCol[c] += hand.filter((n) => has(n, "land") && landColors(n).has(c)).length;
    if (cmdColors.every((c) => hand.some((n) => has(n, "land") && landColors(n).has(c)))) s.fhAll++;
    const sp = hand.filter((n) => !has(n, "land")); s.fhMv += sp.length ? sp.reduce((t, n) => t + (cardInfo(n).cmc || 0), 0) / sp.length : 0; s.fhSp += sp.length;
    if (sp.some((n) => (cardInfo(n).cmc || 0) <= 2)) s.fhCheap++;
    FH_ROLES.forEach(([k, lab], ri) => { if (hand.some((n) => (k === "wipe" ? effectsOf(n).wipe : k === "win" ? tags(n).has("Win condition") : rolesOf(n).includes(k)))) s.fhRole[ri]++; });
    const draw = (k) => { for (let j = 0; j < k && next < d.length; j++) { hand.push(d[next++]); seen++; } };
    const open = (t) => goals.map((g, gi) => [g, gi]).filter(([g, gi]) => !met[gi] && g.by >= t && (!SPECIAL_GOALS.includes(g.tag) || g.tag === "Win condition") || (!met[gi] && g.tag === "Board wipe" && g.by >= t));
    const missingCombo = () => { let best = null; for (const c of combos) { const miss = c.filter((p) => !cast.includes(p) && !hand.includes(p)); if (miss.length && (!best || miss.length < best.length)) best = miss; } return best || []; };
    const want = (t, pool) => { // the card a tutor or recursion goes for
      if (plan.comboFirst) { const m = missingCombo(); const c = m.find((p) => pool.includes(p)); if (c) return c; }
      for (const [g] of open(t).sort((x, y) => x[0].by - y[0].by)) { const c = pool.find((n) => tags(n).has(g.tag)); if (c) return c; }
      return pool.filter((n) => !cardInfo(n).land).sort((x, y) => cardInfo(y).cmc - cardInfo(x).cmc)[0];
    };
    const resolve = (n, t) => {
      const e = effectsOf(n);
      if (e.draw) draw(e.draw);
      if (e.engine) engines++;
      if (e.mill) for (let j = 0; j < e.mill && next < d.length; j++) gy.push(d.splice(next, 1)[0]);
      if (has(n, "tutor")) { const lib = d.slice(next); const c = want(t, lib); if (c) { d.splice(d.indexOf(c, next), 1); hand.push(c); } }
      if (e.recur || has(n, "recursion")) { const c = want(t, gy); if (c) { gy.splice(gy.indexOf(c), 1); hand.push(c); } }
      for (const k of tags(n)) count[k] = (count[k] || 0) + 1;
      (isSpell(n) ? gy : cast).push(n);
    };
    for (let t = 1; t <= 10; t++) {
      draw(1 + engines);
      const li = hand.findIndex((n) => has(n, "land")); if (li >= 0) { hand.splice(li, 1); lands++; if (t >= 2 && t <= 4) s.drop[t - 1]++; }
      let mana = lands + ramp;
      const tryCast = (n) => { const c = cardInfo(n).cmc; if (cardInfo(n).land || c > mana) return false; const x = hand.indexOf(n); if (x < 0) return false; hand.splice(x, 1); mana -= c; resolve(n, t); return true; };
      const held = (n) => { if (!tags(n).has("Board wipe")) return false; const g = goals.find((x) => x.tag === "Board wipe"); return t < (g ? g.by - 2 : 4); };
      for (const n of hand.filter((n) => has(n, "ramp")).sort((x, y) => cardInfo(x).cmc - cardInfo(y).cmc)) if (tryCast(n)) ramp++;
      for (const n of hand.filter((n) => has(n, "tutor"))) tryCast(n);
      if (t <= 4 && hand.some((n) => !cardInfo(n).land && cardInfo(n).cmc > 0 && cardInfo(n).cmc <= mana)) s.cast[t - 1]++;
      for (const [g] of open(t).sort((x, y) => x[0].by - y[0].by)) for (const n of hand.filter((n) => tags(n).has(g.tag) && !held(n))) if ((count[g.tag] || 0) < g.n) tryCast(n);
      if (!cmdT && cmdCost && mana >= cmdCost) { mana -= cmdCost; cmdT = t; }
      for (const n of hand.slice().sort((x, y) => cardInfo(y).cmc - cardInfo(x).cmc)) if (cardInfo(n).cmc > 0 && !held(n)) tryCast(n);
      // goals
      const got = (c) => c.every((p) => cast.includes(p) || hand.includes(p));
      const assembled = combos.some(got);
      const winGoal = goals.find((g) => g.tag === "Win condition");
      if (!winT && (wins.some(got) || (count["Win condition"] || 0) >= (winGoal ? winGoal.n : 1))) winT = t;
      goals.forEach((g, gi) => { if (met[gi] || t > g.by) return;
        const ok = g.tag === "Commander cast" ? !!cmdT : g.tag === "Combo assembled" ? assembled : g.tag === "Win condition" ? !!winT : (count[g.tag] || 0) >= g.n;
        if (ok) met[gi] = t; });
      if (t <= 4) s.mph += lands + ramp;
      if (t === 2 && ramp) s.ramp2++;
      if (t === 4) {
        if (lands < 3) s.screw++;
        if (lands + ramp >= 4) s.mana4++;
        const sn = d.slice(0, next).concat(gy);
        if (sn.some((n) => has(n, "tutor"))) s.tutor4++;
        if (sn.some((n) => has(n, "gc"))) s.gc4++;
        if (sn.some((n) => comboSet.has(n))) s.combo4++;
        s.gy4 += gy.length; s.cards4 += seen;
      }
    }
    goals.forEach((g, gi) => { if (met[gi]) s.goal[gi]++; });
    if (met.every(Boolean)) s.all++;
    if (winT) { s.winT += winT; s.winN++; }
    if (cmdT) s.cmdTurn += cmdT; else s.cmdMiss++;
    if (d.slice(0, 13).filter((n) => has(n, "land")).length >= 8) s.flood++;
  }
  const P = (x) => x / N;
  const out = {};
  goals.forEach((g, gi) => { const k = goalKey(g); PCT.add(k); out[k] = P(s.goal[gi]); });
  if (goals.length) { PCT.add("Every goal on time"); out["Every goal on time"] = P(s.all); }
  // first hand
  const CN = { W: "White", U: "Blue", B: "Black", R: "Red", G: "Green" };
  for (const c of cmdColors) out[`${CN[c]} lands`] = s.fhCol[c] / N;
  if (cmdColors.length > 1) { PCT.add("Every color in lands"); out["Every color in lands"] = P(s.fhAll); }
  out["Spells in hand"] = s.fhSp / N; out["Avg mana value (spells)"] = s.fhMv / N;
  PCT.add("A 1–2 mana spell"); out["A 1–2 mana spell"] = P(s.fhCheap);
  FH_ROLES.forEach(([, lab], ri) => { const k = "Has " + lab; PCT.add(k); out[k] = P(s.fhRole[ri]); });
  out.__firstHand = [...cmdColors.map((c) => `${CN[c]} lands`), ...(cmdColors.length > 1 ? ["Every color in lands"] : []), "Spells in hand", "Avg mana value (spells)", "A 1–2 mana spell", ...FH_ROLES.map(([, lab]) => "Has " + lab)];
  PCT.add("Win in place by T10"); out["Win in place by T10"] = P(s.winN); out["Win in place (avg turn)"] = s.winN ? s.winT / s.winN : 0;
  return { ...out, "MPH (turns 1–4)": s.mph / N / 4, "Lands in opener": s.open / N, "Keepable opener": P(s.keep), "Mulligans to a 3-land opener": s.mull / N,
    "Commander castable (avg turn)": cmdCost ? s.cmdTurn / Math.max(1, N - s.cmdMiss) : 0,
    "Land drop T2": P(s.drop[1]), "Land drop T3": P(s.drop[2]), "Land drop T4": P(s.drop[3]),
    "Castable T2": P(s.cast[1]), "Castable T3": P(s.cast[2]), "Castable T4": P(s.cast[3]),
    "Ramp by T2": P(s.ramp2), "4+ mana on T4": P(s.mana4), "Screw by T4": P(s.screw), "Flood (8+ of 13)": P(s.flood),
    "Tutor by T4": P(s.tutor4), "Combo piece by T4": P(s.combo4), "Game changer by T4": P(s.gc4), "Graveyard by T4": s.gy4 / N, "Cards seen by T4": s.cards4 / N };
}
function deckStats(list) {
  const non = list.filter((n) => !cardInfo(n).land);
  const out = { Cards: list.length, Lands: list.length - non.length, "Avg cost (spells)": non.reduce((a, n) => a + cardInfo(n).cmc, 0) / Math.max(1, non.length) };
  for (const [t, p] of [["Creature", "Creatures"], ["Artifact", "Artifacts"], ["Enchantment", "Enchantments"], ["Instant", "Instants"], ["Sorcery", "Sorceries"]]) out[p] = list.filter((n) => (cardInfo(n).type || "").includes(t)).length;
  for (const [k, label] of [...ROLE.slice(1, 5), ...ROLE2, ...ROLE3]) out[label] = list.filter((n) => rolesOf(n).includes(k)).length;
  const combos = devDeck().dt.combos; const set = new Set(list.concat(devDeck().def.commanders));
  out["Known combos intact"] = combos.filter((x) => x.pieces.every((p) => set.has(p))).length;
  const br = bracketOf(list);
  out["Bracket (estimate)"] = br.b; out["Game changers"] = br.gc.length; out["Two-card combos"] = br.two.length;
  return out;
}
const PCT = new Set(["Castable T4", "Keepable opener", "Land drop T2", "Land drop T3", "Land drop T4", "Ramp by T2", "4+ mana on T4", "Castable T2", "Castable T3", "Screw by T4", "Flood (8+ of 13)", "Tutor by T4", "Combo piece by T4", "Game changer by T4"]);
const NEUTRAL = new Set(["Cards", "Lands", "Bracket (estimate)", "Game changers", "Two-card combos"]);
const LOWER_IS_BETTER = new Set(["Screw by T4", "Flood (8+ of 13)", "Avg cost (spells)"]);
function swappedList() {
  const { def } = devDeck(); const sw = swapOf();
  const list = def.cards.slice();
  for (const n of sw.out) { const i = list.indexOf(n); if (i >= 0) list.splice(i, 1); }
  return list.concat(sw.in);
}
let compare = null;
function runCompare() {
  const { def, name } = devDeck(); if (!def) return;
  const a = def.cards, b = swappedList();
  compare = { deck: name, at: Date.now(), out: swapOf().out.slice(), in: swapOf().in.slice(), A: { ...deckStats(a), ...labRun(a) }, B: { ...deckStats(b), ...labRun(b) }, curveA: curveOf2(a), curveB: curveOf2(b) };
}
function curveOf2(list) { const b = Array(8).fill(0); for (const n of list) { const c = cardInfo(n); if (!c.land) b[Math.min(7, Math.round(c.cmc))]++; } return b; }
const fmt = (k, v) => (PCT.has(k) ? pct(v) : typeof v === "number" && !Number.isInteger(v) ? v.toFixed(2) : String(v));
function compareReport() {
  if (!compare) return "";
  const rows = Object.keys(compare.A).map((k) => `${k}: ${fmt(k, compare.A[k])} → ${fmt(k, compare.B[k])}`);
  return `Magic fish swap lab — ${compare.deck}\nOut: ${compare.out.join(", ") || "none"}\nIn: ${compare.in.join(", ") || "none"}\n1,000 shuffles each, same shuffles, on the play\n` + rows.join("\n");
}
// ---- pickers ----
function pickOut() {
  const { def } = devDeck(); const sw = swapOf();
  const names = [...new Set(def.cards)].sort((x, y) => cardInfo(x).cmc - cardInfo(y).cmc || x.localeCompare(y));
  sheetKind = "sheet";
  sheet = () => h("div", { class: "sheet" }, h("div", { class: "artgrid" }, names.map((n) => nameTile(n, () => { toggleIn(sw.out, n); render(); }, sw.out.includes(n) ? "sel" : ""))),
    h("div", { class: "infoline" }, h("span", null, `Out (${sw.out.length})`), h("span", null, def.name)), h("div", { class: "sheetfoot" }, h("button", { class: "btn gold", onclick: closeSheet }, "Done")));
  render();
}
let collQuery = "";
function pickIn() {
  needColl();
  const sw = swapOf();
  sheetKind = "sheet";
  sheet = () => {
    const { name, def } = devDeck(); const ci = new Set((devDeck().dt.ci || "").split(""));
    const side = sideOf();
    const q = collQuery.trim().toLowerCase();
    const found = q.length >= 2 && COLL ? [...COLL.values()].filter((c) => c.n.toLowerCase().includes(q) || c.tx.toLowerCase().includes(q) || c.ty.toLowerCase().includes(q)).filter((c) => [...c.ci].every((x) => ci.has(x)) && !def.cards.includes(c.n)).slice(0, 30).map((c) => c.n) : [];
    const input = h("input", { class: "search", type: "search", placeholder: "Search your collection", value: collQuery, oninput: (e) => { collQuery = e.target.value; clearTimeout(pickIn.t); pickIn.t = setTimeout(() => { render(); const el = document.querySelector(".sheet .search"); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 250); } });
    return h("div", { class: "sheet" },
      h("div", { class: "striphead" }, h("b", null, "Sideboard"), h("span", null, side.length)),
      h("div", { class: "artgrid" }, side.map((n) => nameTile(n, () => { toggleIn(sw.in, n); render(); }, sw.in.includes(n) ? "sel" : ""))),
      h("div", { class: "striphead" }, h("b", null, "Your collection"), h("span", null, COLL ? (q.length >= 2 ? found.length : "") : "loading…")),
      input,
      h("div", { class: "artgrid" }, found.map((n) => nameTile(n, () => { const sb = sideboards[name]; if (!sb.picks.includes(n)) sb.picks.push(n); toggleIn(sw.in, n); render(); }, sw.in.includes(n) ? "sel" : ""))),
      h("div", { class: "infoline" }, h("span", null, `In (${sw.in.length})`), h("span", null, `Out (${sw.out.length})`)),
      h("div", { class: "sheetfoot" }, h("button", { class: "btn gold", onclick: closeSheet }, "Done")));
  };
  render();
}
// Odds-tab filter: tap a role row or a colour to narrow the library, graveyard and sideboard rows.
// Roles combine as "any of"; colours combine as "any of"; a card must pass both.
const devFilter = { tags: new Set(), colors: new Set(), types: new Set() };
const QTYPES = [["Land", "Land"], ["Creature", "Crea"], ["Artifact", "Art"], ["Enchantment", "Ench"], ["Instant", "Inst"], ["Sorcery", "Sorc"], ["Planeswalker", "PW"]];
const passTypes = (n) => !devFilter.types.size || [...devFilter.types].some((t) => (cardInfo(n).type || "").includes(t));
function colorsOf(n) { const d = CARDS[n]; const ci = d ? (d.colorIdentity || []).join("") : (COLL && COLL.get(n) ? COLL.get(n).ci : ""); return ci || "C"; }
function passFilter(n) {
  if (devFilter.tags.size && ![...devFilter.tags].some((k) => (k === "land" ? cardInfo(n).land : rolesOf(n).includes(k)))) return false;
  if (devFilter.colors.size && ![...colorsOf(n)].some((x) => devFilter.colors.has(x))) return false;
  return true;
}
const flip = (set, v) => { set.has(v) ? set.delete(v) : set.add(v); render(); };
function oddsTable(o, roles) {
  const iv = (k, v, sym) => h("button", { class: "iv" + (Math.sign(intentOf(k)) === v ? (v > 0 ? " up" : " down") : ""), "aria-label": (v > 0 ? "Want more " : "Want fewer ") + k, onclick: (e) => { e.stopPropagation(); setIntent(k, v); } }, sym, Math.sign(intentOf(k)) === v && Math.abs(intentOf(k)) > 0 ? h("small", null, Math.abs(intentOf(k))) : null);
  return h("table", { class: "odds" }, h("tr", null, h("th", null, ""), h("th", null, "Hits"), h("th", null, "Left"), h("th", null, "Next 3")),
    roles.map(([k, label]) => { const r = o.byKey[k]; return h("tr", { class: (r.K ? "" : "none") + (devFilter.tags.has(k) ? " fon" : ""), onclick: () => { benchQuery = null; flip(devFilter.tags, k); } }, h("td", null, label), h("td", { class: r.hits ? "hits" : "" }, r.hits), h("td", null, r.K), h("td", null, h("span", { class: "pbar", style: `--w:${Math.round(r.three * 100)}%` }, pct(r.three))), null); }));
}
function devOdds() {
  const pool = unseenPool(); if (!pool) return null;
  const U = [...pool.values()].reduce((a, b) => a + b, 0);
  const byKey = {};
  for (const [k] of [...ROLE, ...ROLE2, ...ROLE3]) {
    let K = 0; for (const [n, c] of pool) if (k === "land" ? cardInfo(n).land : rolesOf(n).includes(k)) K += c;
    const T = devDeck().def.cards.filter((n) => (k === "land" ? cardInfo(n).land : rolesOf(n).includes(k))).length;
    byKey[k] = { K, hits: Math.max(0, T - K), next: atLeastOne(U, K, 1), three: atLeastOne(U, K, 3) };
  }
  const landInHand = zoneCards("hand", me()).some((c) => (c.types || []).includes("Land"));
  return { U, lib: zoneCount("library", me()), byKey, landDrop: landInHand ? 1 : byKey.land.next, landInHand, pool };
}
// Where each of my cards is right now, by name.
function myWhere() {
  const g = gv(), mine = me(), where = new Map();
  for (const z of g.zones) if (z.ownerId === mine && z.zone !== "library") for (const c of z.cards) if (c.identity) where.set(c.identity.name, z.zone);
  return where;
}
// Chance that every card in `need` (one copy each, all still in the library) shows up within n draws.
function allWithin(U, k, n) { if (k === 0) return 1; if (n < k || U < k) return 0; return choose(U - k, n - k) / choose(U, n); }
function comboChance(pieces, where, pool, U) {
  const ready = (p) => ["hand", "battlefield", "command"].includes(where.get(p));
  const missing = pieces.filter((p) => !ready(p));
  const inLib = missing.filter((p) => pool && pool.get(p) > 0);
  const elsewhere = missing.filter((p) => !inLib.includes(p));
  return { missing, inLib, elsewhere, n3: elsewhere.length ? null : allWithin(U, inLib.length, 3), n10: elsewhere.length ? null : allWithin(U, inLib.length, 10) };
}
const chanceCls = (x) => (x == null ? "" : x >= 0.5 ? "hi" : x >= 0.15 ? "mid" : "lo");
// ---- combos, grouped by the deck card they start from ----
// Left: a card in your deck (tap to fold its rows). Middle: what the combo makes (tap to see all
// pieces side by side). Right: the other piece(s), deck cards first, then cards you own, then the rest.
const comboFold = new Set();
const comboOpen = new Set(), comboTypeShut = new Set();
let comboByCard = false;
const comboTypeOn = new Set();
let comboOwnedOnly = false;
const ctype = (makes) => (makes || "").split(", ")[0].replace(/^(Near-)?[Ii]nfinite /, "").replace(/^./, (c) => c.toUpperCase());
function openPieces(pieces, makes) {
  sheetKind = "sheet";
  sheet = () => h("div", { class: "sheet" }, h("div", { class: "infoline note" }, h("span", null, (makes || "").replace(/(Near-)?[Ii]nfinite /g, ""))),
    h("div", { class: "piecegrid" }, pieces.map((p) => { const ci = cardInfo(p); return h("div", { class: "pcard" }, artOk && ci.img ? h("img", { src: ci.img, alt: p }) : h("div", { class: "big" }, h("div", { class: "nm" }, p), h("div", { class: "tx" }, mana(ci.text || "")))); })),
    h("div", { class: "sheetfoot" }, h("button", { class: "btn", onclick: closeSheet }, "Close")));
  render();
}
function combosView() {
  const { def, dt, name } = devDeck(); const where = myWhere(); const pool = unseenPool();
  const U = pool ? [...pool.values()].reduce((a, b) => a + b, 0) : 0;
  const inDeck = new Set(def.cards.concat(def.commanders));
  const owned = (p) => !!(COLL && COLL.get(p));
  const rank = (p) => (inDeck.has(p) ? 0 : owned(p) ? 1 : 2);
  const all = [...dt.combos.map((x) => ({ ...x, full: true })), ...(dt.near || []).map((x) => ({ ...x, full: false }))];
  const types = [...new Set(all.map((x) => ctype(x.makes)))].sort();
  const groups = new Map();
  for (const x of all) {
    if (comboOwnedOnly && !x.pieces.every((p) => inDeck.has(p) || owned(p))) continue;
    for (const p of x.pieces) if (inDeck.has(p)) {
      if (!groups.has(p)) groups.set(p, []);
      groups.get(p).push({ ...x, others: x.pieces.filter((q) => q !== p).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)) });
    }
  }
  // Most combos first, then most you could build from cards you own, then fully in-deck.
  const ownN = (rows) => rows.filter((x) => x.pieces.every((p) => inDeck.has(p) || owned(p))).length;
  const sorted = [...groups.entries()].sort((a, b) => b[1].length - a[1].length || ownN(b[1]) - ownN(a[1]) || b[1].filter((x) => x.full).length - a[1].filter((x) => x.full).length || a[0].localeCompare(b[0]));
  for (const [, rows] of sorted) rows.sort((x, y) => Math.max(...x.others.map(rank)) - Math.max(...y.others.map(rank)) || ctype(x.makes).localeCompare(ctype(y.makes)));
  const ready = (p) => ["hand", "battlefield", "command"].includes(where.get(p));
  const chance = (x) => { const c = comboChance(x.pieces, where, pool, U); return c.missing.length === 0 ? h("span", { class: "odd hi" }, "Ready") : c.n10 != null ? h("span", { class: "odd " + chanceCls(c.n10) }, "by 10: " + pct(c.n10)) : null; };
  const other = (p) => h("button", { class: "piece r" + rank(p) + (ready(p) ? " have" : ""), onclick: () => openNameCard(p, rank(p) ? [[sideOf().includes(p) ? "In sideboard" : "Add to sideboard", () => { const sb = sideboards[name] || (sideboards[name] = { picks: [], hidden: [] }); if (!sb.picks.includes(p)) sb.picks.push(p); saveSide(); }, true]] : []) }, p, rank(p) === 1 ? h("small", null, " owned") : rank(p) === 2 ? h("small", { class: "no" }, " not owned") : null);
  // group combos by the partner card they share most often
  // owned / possible: combos you can build from your deck and collection, out of all of them
  const buildable = (x) => x.pieces.every((p) => inDeck.has(p) || owned(p));
  const tally = (xs) => { const k = xs.filter(buildable).length; return h("small", { class: "tally" }, h("b", { class: k ? "own" : "" }, k), "/" + xs.length); };
  // by card: each deck card (most combos first), then its results
  const byCardThenResult = (sorted) => sorted.map(([card, rows]) => { const m = new Map(); for (const x of rows) { const t = ctype(x.makes); if (!m.has(t)) m.set(t, []); m.get(t).push(x); } return [card, [...m.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))]; });
  // result first: each result, the deck cards in its combos (most combos first)
  const byResult = (sorted) => {
    const m = new Map();
    for (const [card, rows] of sorted) for (const x of rows) { const t = ctype(x.makes); if (!m.has(t)) m.set(t, new Map()); const cm = m.get(t); if (!cm.has(card)) cm.set(card, []); cm.get(card).push(x); }
    return [...m.entries()].map(([t, cm]) => [t, [...cm.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))])
      .sort((a, b) => b[1].reduce((s, [, xs]) => s + xs.length, 0) - a[1].reduce((s, [, xs]) => s + xs.length, 0) || a[0].localeCompare(b[0]));
  };
  const byPartner = (xs) => {
    const f = new Map(); for (const x of xs) for (const p of x.others) f.set(p, (f.get(p) || 0) + 1);
    const g = new Map();
    for (const x of xs) { const p = x.others.slice().sort((a, b) => f.get(b) - f.get(a) || rank(a) - rank(b) || a.localeCompare(b))[0]; if (!g.has(p)) g.set(p, []); g.get(p).push(x); }
    return [...g.entries()].sort((a, b) => b[1].length - a[1].length || rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]));
  };
  const comboRow = (x, cls, shared) => h("button", { class: cls + (x.full ? " full" : ""), onclick: () => openPieces(x.pieces, x.makes) },
    h("span", { class: "cps" }, x.others.filter((p) => p !== shared).map((p) => h("span", { class: "piece r" + rank(p) + (ready(p) ? " have" : "") }, p, rank(p) === 1 ? h("small", null, " owned") : rank(p) === 2 ? h("small", { class: "no" }, " not owned") : null))), x.full ? chance(x) : null);
  return [
    h("div", { class: "quick" }, h("div", { class: "seg combseg" }, [[false, "By combo"], [true, "By card"]].map(([v, l]) => h("button", { class: "segb" + (comboByCard === v ? " on" : ""), onclick: () => { comboByCard = v; render(); } }, l))),
      h("button", { class: "cf tq own" + (comboOwnedOnly ? " on" : ""), onclick: () => { comboOwnedOnly = !comboOwnedOnly; render(); } }, "Buildable")),
    sorted.length ? h("div", { class: "ctree" }, (comboByCard ? byCardThenResult(sorted) : byResult(sorted)).map(([top, subs]) => {
      // top level: a result (or, by card, a deck card); second: the other one; then partners/combos
      const tk = (comboByCard ? "C|" : "T|") + top, tOpen = comboOpen.has(tk);
      const uniq = [...new Map(subs.flatMap(([, xs]) => xs.map((x) => [x.pieces.join("+"), x]))).values()];
      const deckRow = (card, xs, cls) => [h("span", { class: "cn deckcard" }, card), !comboByCard && (groups.get(card) || []).length > xs.length ? h("small", { class: "more" }, `+${groups.get(card).length - xs.length} other`) : null];
      return [
        h("button", { class: "cl1" + (comboByCard && ready(top) ? " have" : ""), onclick: () => { tOpen ? comboOpen.delete(tk) : comboOpen.add(tk); render(); } }, h("span", { class: "fold" }, tOpen ? "▾" : "▸"),
          comboByCard ? deckRow(top, uniq) : h("span", { class: "cn" }, top), comboByCard ? h("small", { class: "tally" }, subs.length) : tally(uniq)),
        tOpen ? subs.map(([sub, xs]) => {
          const ck = tk + "|" + sub, cOpen = !comboTypeShut.has(ck);
          return [
            h("button", { class: "cl2" + (!comboByCard && ready(sub) ? " have" : ""), onclick: () => { cOpen ? comboTypeShut.add(ck) : comboTypeShut.delete(ck); render(); } }, h("span", { class: "fold" }, cOpen ? "▾" : "▸"),
              comboByCard ? h("span", { class: "cn" }, sub) : deckRow(sub, xs), tally(xs)),
            cOpen ? byPartner(xs).map(([p, ys]) => {
              if (ys.length === 1) return comboRow(ys[0], "cl3");
              const pk = ck + "|" + p, pOpen = comboOpen.has(pk);
              return [h("button", { class: "cl3 grp", onclick: () => { pOpen ? comboOpen.delete(pk) : comboOpen.add(pk); render(); } }, h("span", { class: "fold" }, pOpen ? "▾" : "▸"), h("span", { class: "piece r" + rank(p) + (ready(p) ? " have" : "") }, p), tally(ys)),
                pOpen ? ys.map((y) => comboRow(y, "cl4", p)) : null];
            }) : null];
        }) : null];
    })) : h("div", { class: "muted" }, "No combos for this deck")];
}
// Strategy notes per deck: lines of play, sequences, combos to aim for.
let strategy = (() => { try { return JSON.parse(localStorage.getItem("magicfish.strategy") || "{}") || {}; } catch (e) { return {}; } })();
const saveStrategy = () => { try { localStorage.setItem("magicfish.strategy", JSON.stringify(strategy)); } catch (e) {} };
// Strategy: the deck on the left, every tag on the right. Pick a card then tap tags, or pick a
// tag then tap cards. With a tag picked, cards already holding it rise to the top.
let stratCard = null, stratTag = null;
const asCard = (n) => ({ identity: { name: n }, types: (CARDS[n] || {}).types || [] });
let stratMode = "plan";
function strategyView() {
  const sw = h("div", { class: "seg" }, [["plan", "Plan"], ["tags", "Tags"]].map(([k, l]) => h("button", { class: "segb" + (stratMode === k ? " on" : ""), onclick: () => { stratMode = k; render(); } }, l)));
  return h("div", { class: "stratwrap" }, sw, stratMode === "plan" ? planView() : tagsView());
}
// how often a goal is hit: good, shaky, failing
const band = (x) => (x >= 0.7 ? "ok" : x >= 0.4 ? "meh" : "bad");
function planView() {
  const { name, def } = devDeck(); if (!def) return h("div", { class: "muted" }, "—");
  const plan = planOf(name); const eff = effectiveGoals(plan);
  const key = name + JSON.stringify(plan);
  if (!planQuick.has(key)) planQuick.set(key, labRun(def.cards, 400, plan));
  const R = planQuick.get(key);
  const tagNames = [...new Set([...SPECIAL_GOALS, ...Object.values(ROLE_TAG), ...allTags(asCard("")).flatMap(([g, subs]) => [g, ...subs.map((x) => g + "/" + x)])])].filter((t) => !["Cost", "Color balance", "Combo piece"].includes(t));
  const step = (gi, f, d) => editPlan((p) => { p.goals[gi][f] = Math.max(f === "by" ? 1 : 1, Math.min(f === "by" ? 10 : 9, p.goals[gi][f] + d)); });
  const effOf = (g) => eff.find((x) => x.tag === g.tag) || g;
  const rows = plan.goals.map((g, gi) => { const e = effOf(g); return h("tr", null,
    h("td", { class: "gtag" }, h("select", { onchange: (ev) => editPlan((p) => { p.goals[gi].tag = ev.target.value; }) }, tagNames.map((t) => h("option", { value: t, selected: t === g.tag ? "" : null }, t)))),
    h("td", { class: "gstep" }, h("button", { onclick: () => step(gi, "n", -1) }, "−"), h("b", null, (e.n !== g.n ? e.n : g.n) + "×"), h("button", { onclick: () => step(gi, "n", 1) }, "+")),
    h("td", { class: "gstep" }, h("button", { onclick: () => step(gi, "by", -1) }, "−"), h("b", null, "T" + e.by), h("button", { onclick: () => step(gi, "by", 1) }, "+")),
    h("td", { class: "gpct " + band(R[goalKey(e)] || 0) }, pct(R[goalKey(e)] || 0)),
    h("td", null, h("button", { class: "gx", "aria-label": "Remove goal", onclick: () => editPlan((p) => p.goals.splice(gi, 1)) }, "✕"))); });
  const added = eff.filter((e) => !plan.goals.some((g) => g.tag === e.tag)).map((e) => h("tr", { class: "fromtable" },
    h("td", { class: "gtag" }, e.tag), h("td", { class: "gstep" }, h("b", null, e.n + "×")), h("td", { class: "gstep" }, h("b", null, "T" + e.by)), h("td", { class: "gpct " + band(R[goalKey(e)] || 0) }, pct(R[goalKey(e)] || 0)), h("td", null, "")));
  return h("div", { class: "plan" },
    h("div", { class: "planhead" }, h("span", null, "Win in place"), h("b", null, R["Win in place (avg turn)"] ? "T" + R["Win in place (avg turn)"].toFixed(1) : "—"), h("span", null, "by T10"), h("b", null, pct(R["Win in place by T10"])), h("span", null, "All goals"), h("b", null, pct(R["Every goal on time"] || 0))),
    !def.cards.some((n) => tagsOn(asCard(n)).includes("Win condition")) && !devDeck().dt.combos.some((x) => WINNING.test(x.makes || "") && x.pieces.every((q) => def.cards.includes(q) || def.commanders.includes(q)))
      ? h("button", { class: "chip warn", onclick: () => { stratMode = "tags"; stratTag = "Win condition"; stratCard = null; render(); } }, "No win line known — tag your win cards") : null,
    h("table", { class: "goals" }, h("tr", null, h("th", null, "Goal"), h("th", null, "Cards"), h("th", null, "By"), h("th", null, "Hit"), h("th", null, "")), rows, added),
    h("button", { class: "stt add", onclick: () => editPlan((p) => p.goals.push({ tag: "Removal", n: 1, by: 5 })) }, "+ Goal"),
    h("div", { class: "plansub" }, "Expected table"),
    h("div", { class: "chips" }, TABLE_PRESETS.map(([k, label]) => h("button", { class: "chip" + (plan.table.includes(k) ? " on" : ""), onclick: () => editPlan((p) => { const i = p.table.indexOf(k); i < 0 ? p.table.push(k) : p.table.splice(i, 1); }) }, label))),
    h("div", { class: "plansub" }, "Tutors and recursion fetch"),
    h("div", { class: "chips" }, h("button", { class: "chip" + (plan.comboFirst ? " on" : ""), onclick: () => editPlan((p) => { p.comboFirst = !p.comboFirst; }) }, "Missing combo piece first"), h("span", { class: "muted small" }, "then the goal due soonest")),
    plans[name] ? h("button", { class: "stt add", onclick: () => { delete plans[name]; savePlans(); render(); } }, "Reset to default plan") : null);
}
function tagsView() {
  const { name, def } = devDeck();
  if (!def) return h("div", { class: "muted" }, "—");
  const names = [...new Set([...(def.commanders || []), ...def.cards])];
  const has = (n, k) => tagsOn(asCard(n)).includes(k);
  const flip = (n, k) => { setTagOn(asCard(n), k, !has(n, k)); render(); };
  let order = names;
  if (stratTag) order = [...names.filter((n) => has(n, stratTag)), ...names.filter((n) => !has(n, stratTag))];
  const SLOT_ONLY = ["Cost", "Color balance"]; // every card has these; they belong to the card view's voting
  const tags = allTags(asCard("")).flatMap(([g, subs]) => [g, ...subs.map((s) => g + "/" + s)]).filter((k) => !SLOT_ONLY.includes(k));
  for (const n of names) for (const k of tagsOn(asCard(n))) if (!tags.includes(k) && !SLOT_ONLY.includes(k)) tags.push(k);
  const count = (k) => names.filter((n) => has(n, k)).length;
  const addNew = () => {
    const label = prompt("New tag"); if (!label || !label.trim()) return;
    const l = label.trim(); const mine = (userTags[name] = userTags[name] || {}); mine[l] = mine[l] || []; saveTags();
    if (stratCard) setTagOn(asCard(stratCard), l, true); else stratTag = l;
    render();
  };
  const rows = order.map((n) => h("div", { class: "srow" + (stratCard === n ? " sel" : "") + (stratTag && has(n, stratTag) ? " hit" : "") },
    nameTile(n, () => { if (stratTag) flip(n, stratTag); else { stratCard = stratCard === n ? null : n; render(); } }),
    h("div", { class: "stags" }, tagsOn(asCard(n)).filter((k) => !SLOT_ONLY.includes(k)).map((k) => h("button", { class: "stag" + (k === stratTag ? " on" : ""), onclick: () => flip(n, k) }, k.replace("/", " · "))))));
  const list = h("div", { class: "stlist", "data-keep": "strat-tags" }, tags.map((k) => h("button", {
    class: "stt" + (k === stratTag ? " on" : "") + (stratCard && has(stratCard, k) ? " has" : "") + (k.includes("/") ? " sub" : ""),
    onclick: () => { if (stratCard) flip(stratCard, k); else { stratTag = stratTag === k ? null : k; render(); } },
  }, h("span", null, k.includes("/") ? k.split("/")[1] : k), h("b", null, count(k)))),
    h("button", { class: "stt add", onclick: addNew }, "+ New tag"));
  return h("div", { class: "strat" }, h("div", { class: "scards", "data-keep": "strat-cards" }, rows), list);
}

// ---- one search box, Scryfall-style ----
// t:creature  t:goblin  o:"draw a card"  mv<=3  mv=2  c:r  id:wb  n:bolt  is:land  -t:land  plain words match name or text.
let devQuery = "";
function parseQuery(q) {
  const parts = q.match(/-?[a-z]+(?:<=|>=|!=|[:=<>])(?:"[^"]*"|\S+)|-?"[^"]*"|\S+/gi) || [];
  return parts.map((p) => {
    let neg = false; if (p.startsWith("-")) { neg = true; p = p.slice(1); }
    const m = p.match(/^([a-z]+)(<=|>=|!=|[:=<>])(.*)$/i);
    const val = (s) => s.replace(/^"|"$/g, "").toLowerCase();
    if (m) return { neg, key: m[1].toLowerCase(), op: m[2], v: val(m[3]) };
    return { neg, key: "", op: ":", v: val(p) };
  });
}
function cmpNum(a, op, b) { return op === "<" ? a < b : op === ">" ? a > b : op === "<=" ? a <= b : op === ">=" ? a >= b : op === "!=" ? a !== b : a === b; }
function matchTerm(n, t) {
  const ci = cardInfo(n), type = (ci.type || "").toLowerCase(), text = (ci.text || "").toLowerCase(), name = n.toLowerCase();
  const cols = colorsOf(n).toLowerCase();
  switch (t.key) {
    case "t": case "type": return type.includes(t.v);
    case "o": case "oracle": case "text": return text.includes(t.v);
    case "n": case "name": return name.includes(t.v);
    case "mv": case "cmc": case "mana": { const x = Number(t.v); return !isNaN(x) && cmpNum(Math.round(ci.cmc), t.op === ":" ? "=" : t.op, x); }
    case "c": case "color": case "id": case "ci": return t.v === "c" ? cols === "c" : [...t.v].every((x) => cols.includes(x));
    case "is": return t.v === "land" ? ci.land : t.v === "creature" ? type.includes("creature") : rolesOf(n).includes(t.v);
    case "r": case "role": return rolesOf(n).includes(t.v) || (t.v === "land" && ci.land);
    default: return name.includes(t.v) || text.includes(t.v) || type.includes(t.v);
  }
}
function passQuery(n) { const ts = parseQuery(devQuery.trim()); return ts.every((t) => matchTerm(n, t) !== t.neg); }
function searchBox() {
  const el = h("input", { class: "search", type: "search", placeholder: "Search: t:creature mv<=3 o:draw", value: devQuery,
    oninput: (e) => { devQuery = e.target.value; clearTimeout(searchBox.t); searchBox.t = setTimeout(() => { render(); const x = document.querySelector(".devbody .search"); if (x) { x.focus(); x.setSelectionRange(x.value.length, x.value.length); } }, 300); } });
  return el;
}
// ---- bracket estimate (Commander Brackets beta rules; intent can't be read from a list) ----
function bracketOf(list) {
  const { def, dt } = devDeck();
  const all = list.concat(def ? def.commanders : []);
  const set = new Set(all);
  const gc = [...set].filter((n) => rolesOf(n).includes("gc"));
  const two = dt.combos.filter((x) => x.pieces.length === 2 && x.pieces.every((p) => set.has(p)));
  const tutors = all.filter((n) => rolesOf(n).includes("tutor") && !cardInfo(n).land).length;
  const txt = (n) => (cardInfo(n).text || "").toLowerCase();
  const extra = [...set].filter((n) => /take an extra turn|takes an extra turn/.test(txt(n)));
  const mld = [...set].filter((n) => /destroy all lands|destroy each land|each player sacrifices (all|\w+) lands|lands don't untap|exile all lands/.test(txt(n)));
  let b = 2; const why = [];
  if (gc.length) { b = 3; why.push(`${gc.length} game changer${gc.length > 1 ? "s" : ""}`); }
  if (gc.length > 3) b = 4;
  if (two.length) { b = Math.max(b, 4); why.push(`${two.length} two-card combo${two.length > 1 ? "s" : ""}`); }
  if (mld.length) { b = 4; why.push("mass land denial"); }
  if (extra.length > 1) { b = Math.max(b, 3); why.push(`${extra.length} extra-turn cards`); }
  if (tutors >= 4) { b = Math.max(b, 3); why.push(`${tutors} tutors`); } else if (tutors) why.push(`${tutors} tutor${tutors > 1 ? "s" : ""}`);
  return { b, why, gc, two, tutors, extra, mld };
}

// ---- odds workbench: role intent votes, the deck's cards in that role, and ranked candidates ----
let intents = (() => { try { return JSON.parse(localStorage.getItem("magicfish.intent") || "{}") || {}; } catch (e) { return {}; } })();
const saveIntent = () => { try { localStorage.setItem("magicfish.intent", JSON.stringify(intents)); } catch (e) {} };
function intentOf(k) { return ((intents[devDeck().name] || {})[k]) || 0; }
// Each ▲ brings in one more card for that role (the best candidate); each ▼ takes one out
// (the weakest card in that role). Tapping the other arrow undoes the last step.
function setIntent(k, v) {
  const name = devDeck().name;
  const d = (intents[name] = intents[name] || {});
  d[k] = (d[k] || 0) + v; if (!d[k]) delete d[k];
  saveIntent(); render();
}
// The best card from your collection to add for a role: fills it, fits the deck's colours, not already in.
function bestFor(k) {
  const { def, dt } = devDeck(); const ci = new Set((dt.ci || "").split("")); const sw = swapOf();
  const taken = new Set(def.cards.concat(def.commanders, sw.in));
  const ups = Object.entries(intents[devDeck().name] || {}).filter(([, v]) => v > 0).map(([r]) => r);
  const near = new Set((dt.near || []).map((x) => x.missing)); const side = new Set(sideOf());
  let best = null, bs = -1e9;
  for (const c of COLL.values()) {
    if (taken.has(c.n) || ![...c.ci].every((x) => ci.has(x)) || !hasRole(c.n, k)) continue;
    if (k !== "land" && cardInfo(c.n).land) continue;
    const s = ups.filter((r) => r !== k && hasRole(c.n, r)).length * 3 + (side.has(c.n) ? 4 : 0) + (near.has(c.n) ? 6 : 0) + (c.in.length ? 0 : 2) - Math.min(6, c.cmc);
    if (s > bs) { bs = s; best = c.n; }
  }
  return best;
}
// The card to cut for a role: most down-votes first, then fewest up-votes, then the most expensive.
function weakestFor(k) {
  const { def, name } = devDeck(); const sw = swapOf(); const v = votes[name] || {};
  const BASIC = /^(Plains|Island|Swamp|Mountain|Forest|Wastes)$/;
  const left = (n) => def.cards.filter((x) => x === n).length - sw.out.filter((x) => x === n).length;
  const pool = [...new Set(def.cards)].filter((n) => hasRole(n, k) && left(n) > 0 && (k === "land" || !BASIC.test(n)));
  if (!pool.length) return null;
  const score = (n) => ((v[n] || {}).down || 0) * 10 - ((v[n] || {}).up || 0) * 10 + cardInfo(n).cmc;
  return pool.sort((a, b) => score(b) - score(a))[0];
}
let benchQuery = null; // null = follow the votes; a string = typed by hand
const hasRole = (n, k) => (k === "land" ? cardInfo(n).land : rolesOf(n).includes(k));
function autoQuery() { const up = [...devFilter.tags].filter((k) => intentOf(k) > 0); return up.map((k) => "r:" + k).join(" "); }
// Candidates from your collection (and sideboard): in the deck's colours, not already in it.
// Ranked by how many wanted roles they fill, then sideboard/combo ties, then cheaper first.
function candidates(q) {
  if (!COLL) return [];
  const { def, dt } = devDeck(); const ci = new Set((dt.ci || "").split(""));
  const inDeck = new Set(def.cards.concat(def.commanders));
  const up = [...devFilter.tags].filter((k) => intentOf(k) > 0);
  const nearMissing = new Set((dt.near || []).map((x) => x.missing));
  const side = new Set(sideOf());
  const typed = benchQuery != null && benchQuery.trim();
  const terms = typed ? parseQuery(benchQuery.trim()) : [];
  const out = [];
  for (const c of COLL.values()) {
    if (inDeck.has(c.n) || ![...c.ci].every((x) => ci.has(x))) continue;
    if (typed) { if (!terms.every((t) => matchTerm(c.n, t) !== t.neg)) continue; }
    else if (!up.length || !up.some((k) => hasRole(c.n, k))) continue;
    if (devFilter.colors.size && ![...(c.ci || "C")].some((x) => devFilter.colors.has(x))) continue;
    if (!passTypes(c.n)) continue;
    const fit = up.filter((k) => hasRole(c.n, k)).length;
    const score = fit * 10 + (side.has(c.n) ? 4 : 0) + (nearMissing.has(c.n) ? 6 : 0) + (c.in.length ? 0 : 2) - Math.min(6, c.cmc);
    out.push([score, c.n]);
  }
  return out.sort((a, b) => b[0] - a[0] || a[1].localeCompare(b[1])).slice(0, 40).map((x) => x[1]);
}
// One-tap filters for the search column: the deck's colours and the main card types.
function quickFilters() {
  const ci = devDeck().dt.ci || "";
  return h("div", { class: "quick" },
    [...(ci || "C"), ...(ci ? ["C"] : [])].map((x) => h("button", { class: "cf" + (devFilter.colors.has(x) ? " on" : ""), "aria-label": "Colour " + x, onclick: () => flip(devFilter.colors, x) }, h("span", { class: "pip " + x }, x))),
    QTYPES.map(([t, s]) => h("button", { class: "cf tq" + (devFilter.types.has(t) ? " on" : ""), "aria-label": t, onclick: () => flip(devFilter.types, t) }, s)));
}
// Swap lab role tables (same layout as Odds): Now, the change your swaps make (starts at 0),
// the new total, and ▲▼ slots. ▲ opens a slot to bring a card in for that role, ▼ a slot to cut one.
function labRoles() {
  const { def } = devDeck(); const sw = swapOf();
  const cnt = (list, k) => list.filter((n) => hasRole(n, k)).length;
  const iv = (k, v, sym) => h("button", { class: "iv" + (Math.sign(intentOf(k)) === v ? (v > 0 ? " up" : " down") : ""), "aria-label": (v > 0 ? "Open a slot to add " : "Open a slot to cut ") + k, onclick: (e) => { e.stopPropagation(); setIntent(k, v); } }, sym, Math.sign(intentOf(k)) === v && intentOf(k) ? h("small", null, Math.abs(intentOf(k))) : null);
  const table = (roles) => h("table", { class: "odds labroles" }, h("tr", null, h("th", null, ""), h("th", null, "Now"), h("th", null, "")),
    roles.map(([k, label]) => {
      const A = cnt(def.cards, k), d = cnt(sw.in, k) - cnt(sw.out, k), want = Math.sign(intentOf(k));
      const cls = !d || !want ? "" : Math.sign(d) === want ? "up" : "down";
      return h("tr", { class: (A || d ? "" : "none") + (want && !d ? " want" : "") }, h("td", { class: "lbl" }, label), h("td", { class: cls }, A), h("td", { class: "ivs" }, iv(k, 1, "▲"), iv(k, -1, "▼")));
    }));
  return h("div", { class: "oddsgrid" }, table([...ROLE, ...ROLE3.slice(0, 2)]), table([...ROLE2, ...ROLE3.slice(2)]));
}
let labQuery = "";
let labFiltersOpen = false, labRolesOpen = false;
function labLists() {
  const { def, dt, name } = devDeck(); const sw = swapOf(); const v = votes[name] || {};
  const ints = intents[name] || {};
  const ups = Object.keys(ints).filter((k) => ints[k] > 0), downs = Object.keys(ints).filter((k) => ints[k] < 0);
  const slotsIn = ups.reduce((a, k) => a + ints[k], 0), slotsOut = downs.reduce((a, k) => a - ints[k], 0);
  // Out: the whole deck, narrowed to the roles you've opened cut slots for.
  const BASIC = /^(Plains|Island|Swamp|Mountain|Forest|Wastes)$/;
  const weak = (n) => ((v[n] || {}).down || 0) * 10 - ((v[n] || {}).up || 0) * 10 + cardInfo(n).cmc;
  let outs = [...new Set(def.cards)].filter((n) => !downs.length || downs.some((k) => hasRole(n, k)));
  if (!downs.includes("land")) outs = outs.filter((n) => !BASIC.test(n));
  outs.sort((a, b) => sw.out.includes(b) - sw.out.includes(a) || weak(b) - weak(a) || a.localeCompare(b));
  // In: your whole collection in the deck's colours, narrowed to the roles you've opened add slots for.
  let ins = [];
  if (COLL) {
    const ci = new Set((dt.ci || "").split("")); const inDeck = new Set(def.cards.concat(def.commanders));
    const near = new Set((dt.near || []).map((x) => x.missing)); const side = new Set(sideOf());
    const terms = labQuery.trim() ? parseQuery(labQuery.trim()) : [];
    for (const c of COLL.values()) {
      if (inDeck.has(c.n) || ![...c.ci].every((x) => ci.has(x))) continue;
      if (ups.length && !ups.some((k) => hasRole(c.n, k))) continue;
      if (devFilter.colors.size && ![...(c.ci || "C")].some((x) => devFilter.colors.has(x))) continue;
      if (!passTypes(c.n)) continue;
      if (terms.length && !terms.every((t) => matchTerm(c.n, t) !== t.neg)) continue;
      const fit = ups.filter((k) => hasRole(c.n, k)).length;
      ins.push([(sw.in.includes(c.n) ? 1000 : 0) + fit * 10 + (side.has(c.n) ? 4 : 0) + (near.has(c.n) ? 6 : 0) + (c.in.length ? 0 : 2) - Math.min(6, c.cmc), c.n]);
    }
    ins = ins.sort((a, b) => b[0] - a[0] || a[1].localeCompare(b[1])).map((x) => x[1]);
  }
  const shown = ins.slice(0, 150);
  // shown grouped: card type, then mana value low to high, then name
  const TYPES = ["Creature", "Planeswalker", "Battle", "Instant", "Sorcery", "Artifact", "Enchantment", "Land"];
  const typeOf = (n) => { const t = cardInfo(n).type || ""; return TYPES.find((x) => new RegExp("\\b" + x + "\\b").test(t.split(" // ")[0])) || "Other"; };
  const grouped = (list, mk) => { const out = []; let last = null;
    const ord = (n) => { const i = TYPES.indexOf(typeOf(n)); return i < 0 ? 99 : i; };
    for (const n of list.slice().sort((x, y) => ord(x) - ord(y) || cardInfo(x).cmc - cardInfo(y).cmc || x.localeCompare(y))) {
      const t = typeOf(n); if (t !== last) { out.push(h("div", { class: "bgrp" }, t)); last = t; }
      out.push(mk(n));
    }
    return out; };
  const tile = (n, on, fn, mark) => h("div", { class: "btile" + (on ? " on" : "") }, nameTile(n, fn, on ? "sel" : ""), on ? h("span", { class: "bmark" }, mark) : null);
  const search = h("input", { class: "search", type: "search", placeholder: "Search", value: labQuery,
    oninput: (e) => { labQuery = e.target.value; clearTimeout(labLists.t); labLists.t = setTimeout(() => { render(); const x = document.querySelector(".swaplists .search"); if (x) { x.focus(); x.setSelectionRange(x.value.length, x.value.length); } }, 300); } });
  const roleName = (k) => ([...ROLE, ...ROLE2, ...ROLE3].find(([x]) => x === k) || [k, k])[1];
  const tagLine = (ks, sym) => (ks.length ? h("div", { class: "btags" }, ks.map((k) => h("span", { class: "btag " + (sym === "▲" ? "up" : "down") }, sym + " " + roleName(k)))) : null);
  const nf = devFilter.colors.size + devFilter.types.size;
  const filterBtn = h("button", { class: "fbtn" + (nf ? " on" : ""), onclick: () => { labFiltersOpen = !labFiltersOpen; render(); } }, (labFiltersOpen ? "▾ " : "▸ ") + "Filters" + (nf ? ` (${nf})` : ""));
  return h("div", { class: "bench swaplists" },
    // one bar across both columns, pinned above the two scrolling card lists
    h("div", { class: "swapbar" },
      h("div", { class: "bhead" }, h("div", { class: "striphead" }, h("b", null, "Deck"), h("span", null, `${sw.out.length}${slotsOut ? " of " + slotsOut : ""} · ${outs.length} shown`)), tagLine(downs, "▼")),
      h("div", { class: "bhead" }, h("div", { class: "striphead" }, h("b", null, "Swap"), h("span", null, COLL ? `${sw.in.length}${slotsIn ? " of " + slotsIn : ""} · ${ins.length} found` : "loading…")), tagLine(ups, "▲"), search, filterBtn, labFiltersOpen ? quickFilters() : null)),
    h("div", { class: "bcol", "data-keep": "lab-deck" },
      h("div", { class: "bgrid" }, grouped(outs, (n) => tile(n, sw.out.includes(n), () => { toggleIn(sw.out, n); render(); }, "OUT")))),
    h("div", { class: "bcol", "data-keep": "lab-swap" },
      h("div", { class: "bgrid" }, grouped(shown, (n) => tile(n, sw.in.includes(n), () => { const sb = sideboards[name] || (sideboards[name] = { picks: [], hidden: [] }); if (!sb.picks.includes(n)) sb.picks.push(n); toggleIn(sw.in, n); render(); }, "IN")),
        ins.length > shown.length ? h("div", { class: "muted" }, `${ins.length - shown.length} more — narrow with roles or search`) : null)));
}
function openCompare() {
  sheetKind = "sheet";
  sheet = () => {
    if (!compare) return h("div", { class: "sheet" }, h("button", { class: "btn", onclick: closeSheet }, "Close"));
    const m = Math.max(1, ...compare.curveA, ...compare.curveB);
    const curve = h("div", { class: "curve2" }, compare.curveA.map((x, i) => h("div", { class: "cb2" }, h("div", { class: "bars" }, h("i", { class: "a", style: `height:${Math.round((x / m) * 60)}px` }), h("i", { class: "b", style: `height:${Math.round((compare.curveB[i] / m) * 60)}px` })), h("span", null, i === 7 ? "7+" : i))));
    const table = h("table", { class: "cmp" }, h("tr", null, h("th", null, ""), h("th", null, "Now"), h("th", null, "Swapped"), h("th", null, "Δ")),
      Object.keys(compare.A).filter((k) => ![...ROLE, ...ROLE2, ...ROLE3].some((r) => r[1] === k)).map((k) => {
        const a = compare.A[k], b = compare.B[k], d = b - a;
        const good = Math.abs(d) < 1e-9 || NEUTRAL.has(k) ? "" : (d > 0) !== LOWER_IS_BETTER.has(k) ? "up" : "down";
        const dTxt = Math.abs(d) < 1e-9 ? "—" : PCT.has(k) ? (d > 0 ? "+" : "") + Math.round(d * 100) + " pts" : (d > 0 ? "+" : "") + (Number.isInteger(d) ? d : d.toFixed(2));
        return h("tr", null, h("td", null, k), h("td", null, fmt(k, a)), h("td", null, fmt(k, b)), h("td", { class: good }, dTxt));
      }));
    return h("div", { class: "sheet" }, h("div", { class: "infoline note" }, h("span", null, `Out: ${compare.out.join(", ") || "none"} · In: ${compare.in.join(", ") || "none"}`)), curve, table,
      h("div", { class: "sheetfoot" }, h("div", { class: "row" }, h("button", { class: "btn gold", onclick: async () => { try { await navigator.clipboard.writeText(compareReport()); toast("Report copied"); } catch (e) { toast("Could not copy"); } } }, "Copy report"), h("button", { class: "btn", onclick: closeSheet }, "Close"))));
  };
  render();
}
function benchView() {
  const { def } = devDeck(); const sw = swapOf();
  const tags = [...devFilter.tags];
  const label = tags.map((k) => ([...ROLE, ...ROLE2, ...ROLE3].find((r) => r[0] === k) || [k, k])[1]).join(", ");
  const current = [...new Set(def.cards)].filter((n) => passFilter(n)).sort((x, y) => cardInfo(x).cmc - cardInfo(y).cmc || x.localeCompare(y));
  const q = benchQuery != null ? benchQuery : autoQuery();
  const cands = candidates(q);
  const input = h("input", { class: "search", type: "search", placeholder: "Search your collection", value: q,
    oninput: (e) => { benchQuery = e.target.value; if (!benchQuery.trim()) benchQuery = null; clearTimeout(benchView.t); benchView.t = setTimeout(() => { render(); const x = document.querySelector(".bench .search"); if (x) { x.focus(); x.setSelectionRange(x.value.length, x.value.length); } }, 300); } });
  const tile = (n, on, fn, mark) => h("div", { class: "btile" + (on ? " on" : "") }, nameTile(n, fn, on ? "sel" : ""), on ? h("span", { class: "bmark" }, mark) : null);
  return h("div", { class: "bench" },
    h("div", { class: "bcol" }, h("div", { class: "striphead" }, h("b", null, "Now · " + label), h("span", null, current.length)),
      h("div", { class: "bgrid" }, current.map((n) => tile(n, sw.out.includes(n), () => { toggleIn(sw.out, n); render(); }, "OUT")))),
    h("div", { class: "bcol" }, input, quickFilters(), h("div", { class: "striphead" }, h("b", null, benchQuery != null ? "Search" : "Candidates"), h("span", null, COLL ? cands.length : "loading…")),
      h("div", { class: "bgrid" }, cands.map((n) => tile(n, sw.in.includes(n), () => { const sb = sideboards[devDeck().name] || (sideboards[devDeck().name] = { picks: [], hidden: [] }); if (!sb.picks.includes(n)) sb.picks.push(n); toggleIn(sw.in, n); render(); }, "IN")))),
    sw.out.length || sw.in.length ? h("div", { class: "devsub benchsum" }, `Out ${sw.out.length} · In ${sw.in.length} — compare in Swap lab`) : null);
}
// ---- simulator: the 1,000-hand run for the deck as it is ----
let simResult = null;
let simOthers = null; // null = default: the swapped version when you have swaps
const SWAPPED = "__swapped";
const FH_ROLES = [["ramp", "ramp"], ["draw", "card draw"], ["removal", "removal"], ["interaction", "interaction"], ["tutor", "a tutor"], ["protection", "protection"], ["wipe", "a board wipe"], ["win", "a win card"]];
const SIM_GROUPS_BASE = [
  ["Deck", [["Cards", "Lands"], ["Avg cost (spells)", "Commander castable (avg turn)"], ["Creatures", "Artifacts"], ["Enchantments", "Instants"], ["Sorceries", "Known combos intact"], ["Bracket (estimate)", "Game changers"], ["Two-card combos", null]]],
  ["Roles", [["Ramp", "Card draw"], ["Tutor", "Removal"], ["Protection", "Storm"], ["Graveyard hate", "Recursion"], ["Buff", "Interaction"], ["Group hug", "Mill"], ["Life gain", "ETB"], ["LTB", "Triggered"]]],
  ["Opener", [["Lands in opener", "Keepable opener"], ["Mulligans to a 3-land opener", "MPH (turns 1–4)"]]],
  ["Turns", [["Land drop T2", "Castable T2"], ["Land drop T3", "Castable T3"], ["Land drop T4", "Castable T4"]]],
  ["By turn 4", [["Ramp by T2", "4+ mana on T4"], ["Screw by T4", "Flood (8+ of 13)"], ["Tutor by T4", "Combo piece by T4"], ["Game changer by T4", "Graveyard by T4"], ["Cards seen by T4", null]]],
];
const simFold = new Set();
const SIMCOL = ["#f2ead6", "#9fd3ff", "#f2b53c", "#8bd450", "#ff8ad1"];
const simCache = new Map();
function simRows(name) {
  const plan = planOf();
  if (name === SWAPPED) { const list = swappedList(); return { ...deckStats(list), ...labRun(list, 1000, plan) }; }
  return withDeck(name, () => { const def = devDeck().def; return def ? { ...deckStats(def.cards), ...labRun(def.cards, 1000, plan) } : null; });
}
function simView() {
  const { def, name } = devDeck(); if (!def) return h("div", { class: "muted" }, "No deck data");
  const sw = swapOf(); const swapKey = sw.out.join("|") + "/" + sw.in.join("|");
  const others = (simOthers != null ? simOthers : (sw.in.length || sw.out.length ? [SWAPPED] : [])).filter((x) => x !== SWAPPED || sw.in.length || sw.out.length);
  const cols = [name, ...others].slice(0, 5);
  if (cols.length > 1 && !simView.autoFolded) { simFold.add("Roles"); simFold.add("Deck"); simView.autoFolded = true; }
  const key = (x) => (x === SWAPPED ? name + "/" + SWAPPED + swapKey : x);
  // Opening the tab runs it; no extra tap. Results are kept until the deck or swaps change.
  const rows = cols.map((x) => { if (!simCache.has(key(x))) simCache.set(key(x), simRows(x)); return simCache.get(key(x)); });
  const label = (x) => (x === SWAPPED ? "With swaps" : x);
  const setOthers = (list) => { simOthers = list; render(); };
  const add = cols.length < 5 ? h("select", { class: "deckpick", onchange: (e) => { if (e.target.value) setOthers([...others, e.target.value]); } },
    h("option", { value: "" }, cols.length > 1 ? "Add another…" : "Compare with…"),
    !others.includes(SWAPPED) && (sw.in.length || sw.out.length) ? h("option", { value: SWAPPED }, `${name} with swaps (out ${sw.out.length}, in ${sw.in.length})`) : null,
    DECKS.filter((d) => !cols.includes(d.name)).map((d) => h("option", { value: d.name }, d.name))) : null;
  const legend = h("div", { class: "simkeys" }, cols.map((x, i) => h("span", { class: "simkey", style: `--c:${SIMCOL[i]}` }, h("b", null, "ABCDE"[i]), " ", label(x),
    i ? h("button", { class: "kx", "aria-label": "Remove " + label(x), onclick: () => setOthers(others.filter((o) => o !== x)) }, "✕") : null)));
  const A = rows[0];
  const gk = effectiveGoals(planOf(name)).map(goalKey).concat(["Every goal on time", "Win in place by T10", "Win in place (avg turn)"]);
  const pairsOf = (ks) => { const o = []; for (let i = 0; i < ks.length; i += 2) o.push([ks[i], ks[i + 1] || null]); return o; };
  const SIM_GROUPS = [["Plan", pairsOf(gk)], ["First hand", pairsOf((A && A.__firstHand) || [])], ...SIM_GROUPS_BASE];
  const head = (g) => h("button", { class: "simgroup", onclick: () => { simFold.has(g) ? simFold.delete(g) : simFold.add(g); render(); } }, simFold.has(g) ? "▸ " : "▾ ", g);
  const body = cols.length > 1
    // Comparing: each group's left-hand results, then its right-hand ones, so related rows stack.
    ? h("table", { class: "simcmp n" + cols.length }, h("tr", null, h("th", null, ""), cols.map((x, i) => h("th", { style: `color:${SIMCOL[i]}` }, "ABCDE"[i]))),
        SIM_GROUPS.map(([g, pairs]) => [h("tr", { class: "grp" }, h("td", { colspan: cols.length + 1 }, head(g))),
          simFold.has(g) ? null : [...pairs.map((p) => p[0]), ...pairs.map((p) => p[1])].filter((k) => k && k in A).map((k) => h("tr", null, h("td", null, k), rows.map((r, i) => h("td", { style: `color:${SIMCOL[i]}` }, r ? fmt(k, r[k]) : ""))))]))
    // One deck: two columns, paired so each turn's land drop sits beside its castable odds.
    : SIM_GROUPS.map(([g, pairs]) => [head(g), simFold.has(g) ? null : h("div", { class: "simgrid" }, pairs.flatMap((p) => p.map((k) => (k && k in A ? h("div", { class: "simcell" }, h("span", null, k), h("b", null, fmt(k, A[k]))) : h("div", { class: "simcell empty" })))))]);
  const report = () => `Magic fish simulator — 1,000 shuffles, on the play\n` + cols.map((x, i) => `${"ABCDE"[i]}: ${label(x)}`).join("\n") + "\n" +
    (others.includes(SWAPPED) ? `Swaps — out: ${sw.out.join(", ") || "none"}; in: ${sw.in.join(", ") || "none"}\n` : "") +
    Object.keys(A).map((k) => `${k}: ${rows.map((r) => (r ? fmt(k, r[k]) : "")).join(" | ")}`).join("\n");
  return [legend, add, body,
    h("div", { class: "row acts" }, h("button", { class: "btn", onclick: () => { cols.forEach((x) => simCache.delete(key(x))); render(); } }, "Run again"),
      h("button", { class: "btn gold", onclick: async () => { try { await navigator.clipboard.writeText(report()); toast("Report copied"); } catch (e) { toast("Could not copy"); } } }, "Copy report"))];
}

// Swap lab, the simulator, and the odds workbench take the whole table; the rest share it with the board.
const devWide = () => devTab === "strategy" || devTab === "lab" || devTab === "sim" || devTab === "combos" || (devTab === "odds" && devFilter.tags.size > 0);
// ---- dev notes: quick notes during a game, stamped with the turn, kept per deck ----
let devNotes = (() => { try { return JSON.parse(localStorage.getItem("magicfish.devnotes") || "{}") || {}; } catch (e) { return {}; } })();
const saveNotes = () => { try { localStorage.setItem("magicfish.devnotes", JSON.stringify(devNotes)); } catch (e) {} };
let noteDraft = "";
function notesView() {
  const { name } = devDeck(); const list = devNotes[name] || [];
  const g = gv(); const turn = turnsOf(me()) || g.turn;
  const add = () => { const t = noteDraft.trim(); if (!t) return; (devNotes[name] = devNotes[name] || []).unshift({ text: t, turn, step: g.step, at: Date.now(), vs: g.players.filter((p) => p.id !== me()).map((p) => p.name).join(", ") }); noteDraft = ""; saveNotes(); render(); };
  return h("div", { class: "notes" },
    h("textarea", { class: "notein", rows: 3, placeholder: "What happened, what to change…", value: noteDraft, oninput: (e) => { noteDraft = e.target.value; } }),
    h("div", { class: "row" }, h("button", { class: "btn gold", onclick: add }, `Add note · T${turn}`)),
    list.map((n, i) => h("div", { class: "noteitem" },
      h("div", { class: "notemeta" }, h("span", null, `T${n.turn} ${STEP_SHORT[n.step] || n.step || ""}${n.vs ? " · vs " + n.vs : ""} · ${new Date(n.at).toLocaleDateString()}`),
        h("button", { class: "gx", "aria-label": "Delete note", onclick: () => { list.splice(i, 1); saveNotes(); render(); } }, "✕")),
      h("div", { class: "notetext" }, n.text))));
}
function devPanel() {
  needColl();
  const tab = (k, label) => h("button", { class: "devtab" + (devTab === k ? " on" : ""), onclick: () => { devTab = k; render(); } }, label);
  let body;
  if (devTab === "odds") {
    const o = devOdds();
    if (!o) body = h("div", { class: "muted" }, "No deck data");
    else {
      const lib = []; for (const [n, c] of o.pool) for (let i = 0; i < c; i++) lib.push(n);
      lib.sort((x, y) => cardInfo(x).cmc - cardInfo(y).cmc || x.localeCompare(y));
      const grave = zoneCards("graveyard", me()).filter((c) => c.identity).map((c) => c.identity.name).reverse();
      const side = sideOf();
      body = [
        h("div", { class: "devline" }, h("span", null, "Land drop next turn"), h("b", { class: o.landDrop >= 0.8 ? "hi" : o.landDrop < 0.5 ? "lo" : "" }, o.landInHand ? "In hand" : pct(o.landDrop))),
        h("div", { class: "oddsgrid" }, oddsTable(o, [...ROLE, ...ROLE3.slice(0, 2)]), oddsTable(o, [...ROLE2, ...ROLE3.slice(2)])),
        devFilter.tags.size || devFilter.colors.size || devFilter.types.size ? h("div", { class: "colorfilter" }, h("button", { class: "cf clear", onclick: () => { devFilter.tags.clear(); devFilter.colors.clear(); devFilter.types.clear(); benchQuery = null; render(); } }, "Clear filter")) : null,
        devFilter.tags.size ? benchView() : null];
    }
  } else if (devTab === "combos") {
    body = combosView();
  } else if (devTab === "notes") {
    body = notesView();
  } else if (devTab === "strategy") {
    body = strategyView();
  } else if (devTab === "sim") {
    body = simView();
  } else {
    const sw = swapOf(), diff = sw.in.length - sw.out.length;
    const ints = intents[devDeck().name] || {}; const nOn = Object.values(ints).filter(Boolean).length;
    body = [h("button", { class: "fbtn" + (nOn ? " on" : ""), onclick: () => { labRolesOpen = !labRolesOpen; render(); } }, (labRolesOpen ? "▾ " : "▸ ") + "Roles" + (nOn ? ` (${nOn})` : "")),
      labRolesOpen ? labRoles() : null,
      diff ? h("div", { class: "devsub" + (Math.abs(diff) > 3 ? " warnline" : "") }, `Deck would be ${99 + diff} cards` + (Math.abs(diff) > 3 ? " — keep within 3 of 99 to compare" : " — results are approximate")) : null,
      labLists()];
  }
  const labActs = devTab === "lab" ? h("div", { class: "row acts" },
    h("button", { class: "btn gold", disabled: Math.abs(swapOf().in.length - swapOf().out.length) > 3 || !(swapOf().in.length || swapOf().out.length), onclick: () => { runCompare(); openCompare(); } }, "Compare"),
    swapOf().out.length || swapOf().in.length ? h("button", { class: "btn", onclick: saveSwappedDeck }, "Save as deck") : null,
    swapOf().out.length || swapOf().in.length ? h("button", { class: "btn", onclick: () => { const s = swapOf(); s.out.length = 0; s.in.length = 0; s.auto = {}; intents[devDeck().name] = {}; saveIntent(); saveSide(); compare = null; render(); } }, "Clear") : null) : null;
  return h("div", { class: "devpanel" + (devWide() ? " wide" : "") }, h("div", { class: "devtabs" }, tab("odds", "Odds"), tab("notes", "Notes"), tab("combos", "Combos"), tab("strategy", "Strategy"), tab("lab", "Swap lab"), tab("sim", "Sim")), h("div", { class: "devbody", "data-keep": "dev-" + devTab }, body), labActs);
}

// ---------- slot performance (dev mode card view) ----------
// Vote on how a card did in this hand, one tag at a time. Tap a tag to put it in the booth,
// then vote it up or down. A card can fit the theme and still miss the curve. Sub-tags are
// counted on their own ("Theme/attacking"); the grouping only keeps the list tidy.
const boothMap = {}; // card id -> tag in the booth
const bt = (c) => boothMap[c.id] || "Overall";
const tagOpen = new Set();
let userTags = (() => { try { return JSON.parse(localStorage.getItem("magicfish.tags") || "{}") || {}; } catch (e) { return {}; } })();
const saveTags = () => { try { localStorage.setItem("magicfish.tags", JSON.stringify(userTags)); } catch (e) {} };
const ROLE_TAG = { mill: "Mill", lifegain: "Life gain", etb: "ETB", ltb: "LTB", trigger: "Triggered", ramp: "Ramp", draw: "Card draw", tutor: "Tutor", removal: "Removal", protection: "Protection", storm: "Storm", gyhate: "Graveyard hate", recursion: "Recursion", buff: "Buff", interaction: "Interaction", hug: "Group hug", gc: "Game changer" };
// ---- which tags a card shows ----
// Every tag that exists for this deck (presets, roles, combo partners, your own tags and sub-tags),
// and the ones switched on for this card. A card starts with the tags that fit it (no Cost on a
// land); "Edit tags" switches any of them on or off and adds new ones.
let cardTagSel = (() => { try { return JSON.parse(localStorage.getItem("magicfish.cardtags") || "{}") || {}; } catch (e) { return {}; } })();
const saveCardTags = () => { try { localStorage.setItem("magicfish.cardtags", JSON.stringify(cardTagSel)); } catch (e) {} };
function allTags(c) {
  const { name: deck, dt } = devDeck(); const n = c.identity.name;
  const groups = [["Cost", []], ["Color balance", []]];
  for (const label of Object.values(ROLE_TAG)) groups.push([label, []]);
  const partners = [...new Set([...dt.combos, ...(dt.near || [])].filter((x) => x.pieces.includes(n)).flatMap((x) => x.pieces).filter((p) => p !== n))];
  groups.push(["Combo piece", partners]);
  groups.push(["Win condition", []]);
  const mine = userTags[deck] || {};
  groups.push(["Theme", mine.Theme || []]);
  for (const [g, subs] of Object.entries(mine)) if (!groups.some(([x]) => x === g)) groups.push([g, subs]);
  return groups;
}
function defaultTags(c) {
  const { dt } = devDeck(); const n = c.identity.name; const roles = dt.tags[n] || [];
  const on = [];
  if (!isLand(c)) on.push("Cost");
  on.push("Color balance");
  for (const r of roles) if (ROLE_TAG[r]) on.push(ROLE_TAG[r]);
  if (roles.includes("combo")) on.push("Combo piece");
  return on;
}
function tagsOn(c) { const k = devDeck().name + "|" + c.identity.name; return cardTagSel[k] || defaultTags(c); }
function setTagOn(c, key, on) {
  const k = devDeck().name + "|" + c.identity.name;
  const cur0 = tagsOn(c).slice(); const i = cur0.indexOf(key);
  if (on && i < 0) cur0.push(key); if (!on && i >= 0) cur0.splice(i, 1);
  cardTagSel[k] = cur0; saveCardTags();
}
function openTagEditor(c, back) {
  const deck = devDeck().name;
  const addNew = (group) => {
    const label = prompt(group ? `New sub-tag under ${group}` : "New tag"); if (!label || !label.trim()) return;
    const mine = (userTags[deck] = userTags[deck] || {}); const l = label.trim();
    if (group) { (mine[group] = mine[group] || []).includes(l) || mine[group].push(l); setTagOn(c, group + "/" + l, true); }
    else { mine[l] = mine[l] || []; setTagOn(c, l, true); }
    saveTags(); render();
  };
  sheetKind = "sheet";
  sheet = () => {
    const on = new Set(tagsOn(c));
    const row = (key, label, sub) => h("button", { class: "tedit" + (sub ? " sub" : "") + (on.has(key) ? " on" : ""), onclick: () => { setTagOn(c, key, !on.has(key)); render(); } }, h("span", { class: "tick" }, on.has(key) ? "✓" : ""), label);
    const canSub = (g) => !["Cost", "Color balance", ...Object.values(ROLE_TAG)].includes(g);
    return h("div", { class: "sheet" },
      h("div", { class: "row" }, h("button", { class: "btn gold", onclick: () => { sheet = back; render(); } }, "Done")),
      h("div", { class: "infoline" }, h("span", null, "Tags · " + c.identity.name), h("span", null, on.size + " on")),
      h("div", { class: "tlist" }, allTags(c).map(([g, subs]) => [row(g, g, false), subs.map((s) => row(g + "/" + s, s, true)), canSub(g) ? h("button", { class: "tedit sub add", onclick: () => addNew(g) }, "+ Sub-tag") : null]),
        h("button", { class: "tedit add", onclick: () => addNew(null) }, "+ New tag")));
  };
  render();
}
function tagVote(c, dir) {
  const boothTag = bt(c);
  if (boothTag === "Overall") return vote(c, dir);
  const deck = deckOf[cur.seat] || "Unknown deck";
  const d = (votes[deck] = votes[deck] || {});
  const t = (d[c.identity.name] = d[c.identity.name] || { up: 0, down: 0, waiting: 0 });
  const tv = ((t.tags = t.tags || {})[boothTag] = t.tags[boothTag] || { up: 0, down: 0 });
  const k = c.id + ":" + turnsOf(me()) + ":" + boothTag;
  const prev = votedNow[k];
  if (prev) { tv[prev.dir]--; delete votedNow[k]; }
  if (!prev || prev.dir !== dir) { tv[dir]++; votedNow[k] = { dir }; }
  saveVotes(); render();
}
function addTag(c, group) {
  const deck = devDeck().name;
  const label = prompt(group ? `New sub-tag under ${group}` : "New tag");
  if (!label || !label.trim()) return;
  const mine = (userTags[deck] = userTags[deck] || {});
  if (group) { (mine[group] = mine[group] || []).includes(label.trim()) || mine[group].push(label.trim()); tagOpen.add(group); boothMap[c.id] = group + "/" + label.trim(); }
  else { mine[label.trim()] = mine[label.trim()] || []; boothMap[c.id] = label.trim(); }
  saveTags(); render();
}
// Quick deck numbers that react to the card in view.
const curveOf = (cards) => { const b = Array(8).fill(0); for (const n of cards) { const d = CARDS[n]; if (!d || (d.types || []).includes("Land")) continue; b[Math.min(7, Math.round(d.cmc || 0))]++; } return b; };
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// MPH: average mana you can make on turns 1 to 4 (lands played plus ramp cast), on the play.
function mph(cards, N = 400) {
  const { dt } = devDeck(); const r = rng(7);
  const has = (n, k) => (dt.tags[n] || []).includes(k) || (k === "land" && CARDS[n] && (CARDS[n].types || []).includes("Land"));
  let total = 0;
  for (let i = 0; i < N; i++) {
    const d = cards.slice();
    for (let j = d.length - 1; j > 0; j--) { const k = Math.floor(r() * (j + 1)); [d[j], d[k]] = [d[k], d[j]]; }
    const hand = d.slice(0, 7); let next = 7, lands = 0, ramp = 0;
    for (let t = 1; t <= 4; t++) {
      if (t > 1) hand.push(d[next++]);
      const li = hand.findIndex((n) => has(n, "land")); if (li >= 0) { hand.splice(li, 1); lands++; }
      let mana = lands + ramp;
      for (let x = hand.length - 1; x >= 0; x--) { const c = CARDS[hand[x]]; if (has(hand[x], "ramp") && c && (c.cmc || 0) <= mana) { mana -= c.cmc || 0; ramp++; hand.splice(x, 1); } }
      total += lands + ramp;
    }
  }
  return total / N / 4;
}
const mphCache = new Map();
function mphFor(c) {
  const { name, def } = devDeck(); if (!def) return null;
  const n = c.identity.name, key = name + "|" + n;
  if (mphCache.has(key)) return mphCache.get(key);
  const land = isLand(c);
  const basic = { W: "Plains", U: "Island", B: "Swamp", R: "Mountain", G: "Forest" }[(def.colors || "")[0]] || "Wastes";
  const i = def.cards.indexOf(n);
  const without = def.cards.slice();
  if (i >= 0) without[i] = land ? "__spell3" : basic;
  CARDS.__spell3 = CARDS.__spell3 || { cmc: 3, types: ["Sorcery"] };
  const v = { now: mph(def.cards), cut: mph(without), cutFor: land ? "a 3-mana spell" : "a basic land", inDeck: i >= 0 };
  mphCache.set(key, v); return v;
}
function colorNeeds() {
  const { def } = devDeck(); const need = {}, src = {};
  for (const n of def ? def.cards : []) {
    const d = CARDS[n]; if (!d) continue;
    if ((d.types || []).includes("Land")) for (const x of makes(d)) src[x] = (src[x] || 0) + 1;
    else for (const m of String(d.manaCost || "").matchAll(/\{([WUBRG])\}/g)) need[m[1]] = (need[m[1]] || 0) + 1;
  }
  return { need, src };
}
function slotFeedback(c) {
  const g = bt(c).split("/")[0];
  if (g === "Cost") {
    const { def } = devDeck(); const b = curveOf(def ? def.cards : []); const max = Math.max(1, ...b);
    const mine = isLand(c) ? -1 : Math.min(7, Math.round(costOf(c)));
    return [h("div", { class: "curve" }, b.map((n, i) => h("div", { class: "cb" + (i === mine ? " me" : "") }, h("i", { style: `height:${Math.round((n / max) * 100)}%` }), h("span", null, i === 7 ? "7+" : i)))), mphLine(c)];
  }
  if (g === "Ramp") return mphLine(c);
  return colorLine(c, g);
}
function mphLine(c) {
  {
    const m = mphFor(c); if (!m) return null;
    const d = m.cut - m.now;
    return h("div", { class: "devsub" }, h("b", null, `MPH ${m.now.toFixed(2)}`), m.inDeck ? ` · cut for ${m.cutFor}: ${m.cut.toFixed(2)} (${d >= 0 ? "+" : ""}${d.toFixed(2)})` : "");
  }
}
function colorLine(c, g) {
  if (g === "Color balance") {
    const { need, src } = colorNeeds();
    const cols = ["W", "U", "B", "R", "G"].filter((x) => need[x] || src[x]);
    const cardCols = new Set([...String(c.manaCost || "").matchAll(/\{([WUBRG])\}/g)].map((m) => m[1]).concat(isLand(c) ? makes(c) : []));
    return h("div", { class: "colbal" }, cols.map((x) => h("div", { class: cardCols.has(x) ? "me" : "" }, h("span", { class: "pip " + x }, x), ` ${need[x] || 0} pips · ${src[x] || 0} lands`)));
  }
  return null;
}
function slotPanel(c) {
  if (bt(c) !== "Overall" && !tagsOn(c).includes(bt(c))) boothMap[c.id] = "Overall";
  const boothTag = bt(c);
  const t = voteTally(c.identity.name);
  const tv = boothTag === "Overall" ? t : (t.tags && t.tags[boothTag]) || { up: 0, down: 0 };
  const mine = votedNow[c.id + ":" + turnsOf(me()) + (boothTag === "Overall" ? "" : ":" + boothTag)];
  const tagBtn = (key, label, cls = "") => h("button", { class: "tagb " + cls + (boothTag === key ? " on" : ""), onclick: () => { boothMap[c.id] = boothTag === key ? "Overall" : key; render(); } }, label);
  return h("div", { class: "slot" },
    h("div", { class: "slothead" }, "Slot performance"),
    h("button", { class: "btn vb" + (mine && mine.dir === "up" ? " on" : ""), "aria-label": "Vote up", onclick: () => tagVote(c, "up") }, "▲ ", tv.up),
    h("div", { class: "booth" }, boothTag.replace("/", " · ")),
    h("button", { class: "btn vb" + (mine && mine.dir === "down" ? " on" : ""), "aria-label": "Vote down", onclick: () => tagVote(c, "down") }, "▼ ", tv.down),
    slotFeedback(c),
    h("div", { class: "taghead" }, h("b", null, "Tags"), h("button", { class: "tagedit", onclick: () => openTagEditor(c, sheet) }, "✎ Edit")),
    tagsOn(c).map((key) => tagBtn(key, key.replace("/", " · "), key.includes("/") ? "sub" : "")));
}
const sideCol = (c) => (cur && isGoldfish() ? slotPanel(c) : voteBar(c));

// ---------- combat on the board ----------
// Attackers: tap a creature, choose Attack, then tap whom it attacks. Blockers: tap your creature,
// choose Block, then tap the attacker. Each attacker and its target (or blocker and the attacker
// it blocks) share a colour, and the pair is grouped at the front of the creature row.
const CMB = ["#ff8a3d", "#b07cff", "#2ec4b6", "#ffd23f", "#ff5fa2", "#8bd450", "#5aa9ff", "#ff6b6b"];
let combatMemo = null; // colours and labels kept on screen after you declare, until combat ends
function combatSel() {
  const p = cur && cur.prompt; if (!p || cur.over) return null;
  const inp = p.input;
  if (inp.type === "chooseAttackers") return { kind: "atk", inp, s: ensureSel(() => ({ on: Object.fromEntries(inp.attackers.filter((a) => a.mustAttack).map((a) => [a.attackerId, a.validTargetIds[0]])), pending: null })) };
  if (inp.type === "chooseBlockers") return { kind: "blk", inp, s: ensureSel(() => ({ by: {}, pending: null })) };
  return null;
}
function targetLabel(inp, id) { const t = (inp.attackTargets || []).find((x) => x.id === id); return (t && t.label) || (playerById(id) || {}).name || nameOf(id); }
function combatInfo() {
  const cs = combatSel();
  const info = { color: new Map(), chip: new Map(), members: [], eligible: new Set(), targetable: new Set(), pending: null, cs };
  if (cs && cs.kind === "atk") {
    const { inp, s } = cs;
    const tcol = (t) => CMB[Math.max(0, (inp.attackTargets || []).findIndex((x) => x.id === t)) % CMB.length];
    for (const a of inp.attackers) info.eligible.add(a.attackerId);
    for (const [id, t] of Object.entries(s.on)) { info.color.set(id, tcol(t)); info.color.set(t, tcol(t)); info.chip.set(id, "→ " + targetLabel(inp, t)); info.members.push(id); }
    if (s.pending) info.pending = s.pending;
    return info;
  }
  if (cs && cs.kind === "blk") {
    const { inp, s } = cs;
    inp.attackers.forEach((a, i) => { info.color.set(a.attackerId, CMB[i % CMB.length]); info.chip.set(a.attackerId, "Attacking"); info.members.push(a.attackerId); });
    for (const b of inp.availableBlockerIds) info.eligible.add(b);
    for (const [b, at] of Object.entries(s.by)) { info.color.set(b, info.color.get(at)); info.chip.set(b, "Blocks " + nameOf(at)); info.members.push(b); }
    if (s.pending) { info.pending = s.pending; for (const a of inp.attackers) if (a.validBlockerIds.includes(s.pending)) info.targetable.add(a.attackerId); }
    return info;
  }
  // After declaring: keep the pairs on screen through the rest of combat.
  const g = gv();
  if (combatMemo && combatMemo.turn === g.turn && /^combat/.test(g.step)) {
    const live = new Set(battlefieldOf(me()).concat(...g.players.filter((p) => p.id !== me()).map((p) => battlefieldOf(p.id))).map((c) => c.id));
    for (const [id, col] of combatMemo.color) if (live.has(id) || /^player-/.test(id)) info.color.set(id, col);
    for (const [id, t] of combatMemo.chip) if (live.has(id)) info.chip.set(id, t);
    info.members = combatMemo.members.filter((id) => live.has(id));
    return info.members.length ? info : null;
  }
  return null;
}
function rememberCombat(info) { combatMemo = { turn: gv().turn, color: new Map(info.color), chip: new Map(info.chip), members: info.members.slice() }; }
function combatRow(pid, k, cards, ci, mirrored) {
  const order = new Map(ci.members.map((id, i) => [id, i]));
  const list = cards.slice().sort((x, y) => (order.has(x.id) ? order.get(x.id) : 999) - (order.has(y.id) ? order.get(y.id) : 999));
  const lastMember = list.filter((c) => order.has(c.id)).length - 1;
  return h("div", { class: "frow cmbrow" + (mirrored ? " down" : ""), id: `row-${pid}-${k}` },
    list.length ? list.map((c, i) => {
      const col = ci.color.get(c.id);
      const cls = [col ? "cmb" : "", ci.pending === c.id ? "sel" : "", pickCls(c).cls || "", ci.eligible.has(c.id) && !col && !ci.pending ? "can" : ""].join(" ");
      const chip = ci.chip.get(c.id);
      return h("div", { class: "cslot" + (i === lastMember ? " last" : "") },
        h("span", { class: "cchip" + (chip ? "" : " none"), style: col ? "--cc:" + col : null }, chip || ""),
        mini(c, () => combatTap(c, pid, k, i, ci), { cls, color: col }));
    }) : null);
}
function combatTap(c, pid, k, i, ci) {
  if (pickTap(c)) return;
  if (ci.cs && ci.eligible.has(c.id)) return openCombatCard(c);
  openGroup(pid, k, i);
}
// The full card view with the combat choice on top. Choosing slides the view away and
// leaves the board to pick the target on.
function openCombatCard(c) {
  sheetKind = "sheet";
  sheet = () => {
    const cs = combatSel(); if (!cs) return h("div", { class: "sheet" }, h("button", { class: "btn", onclick: closeSheet }, "Close"));
    const { kind, inp, s } = cs;
    const btns = [];
    if (kind === "atk") {
      const a = inp.attackers.find((x) => x.attackerId === c.id);
      if (a && !(c.id in s.on)) btns.push(h("button", { class: "btn gold", onclick: () => slideAway(() => { if (a.validTargetIds.length === 1) s.on[c.id] = a.validTargetIds[0]; else s.pending = c.id; }) }, "Attack"));
      if (a && c.id in s.on && a.validTargetIds.length > 1) btns.push(h("button", { class: "btn gold", onclick: () => slideAway(() => { s.pending = c.id; }) }, "Change target"));
      if (c.id in s.on) btns.push(h("button", { class: "btn", disabled: a && a.mustAttack, onclick: () => { delete s.on[c.id]; closeSheet(); } }, a && a.mustAttack ? "Must attack" : "Don't attack"));
    } else if (inp.availableBlockerIds.includes(c.id)) {
      const can = inp.attackers.filter((x) => x.validBlockerIds.includes(c.id));
      if (can.length) btns.push(h("button", { class: "btn gold", onclick: () => slideAway(() => { if (can.length === 1) s.by[c.id] = can[0].attackerId; else s.pending = c.id; }) }, c.id in s.by ? "Block another" : "Block"));
      if (c.id in s.by) btns.push(h("button", { class: "btn", onclick: () => { delete s.by[c.id]; closeSheet(); } }, "Don't block"));
    }
    return h("div", { class: "sheet" }, h("div", { class: "sheethead" }, btns.length ? h("div", { class: "list" }, btns) : null), h("div", { class: "bigwrap" + (cur && isGoldfish() ? " dev" : "") }, bigCard(c), sideCol(c)),
      h("div", { class: "sheetfoot" }, h("button", { class: "btn", onclick: closeSheet }, "Close")));
  };
  render();
}
// Slide the open card view down out of the way, then carry on.
function slideAway(then) {
  const v = document.querySelector(".veil");
  const go = () => { sheet = null; sheetOrder = null; sheetKind = "sheet"; then(); render(); };
  if (!v) return go();
  v.classList.add("away"); setTimeout(go, 200);
}
function combatSend(out, note) { rememberCombat(combatInfo()); answer(out, note); }
function combatButtons(cs) {
  const { kind, inp, s } = cs;
  if (kind === "atk") {
    const n = Object.keys(s.on).length;
    return [
      h("button", { class: "btn gold", disabled: n === 0, onclick: () => combatSend({ type: "declareAttackers", assignments: Object.entries(s.on).map(([attackerId, targetId]) => ({ attackerId, targetId })) }, "attacked with " + Object.keys(s.on).map(nameOf).join(", ")) }, n ? `Attack ${n}` : "Attack"),
      inp.attackers.length > 1 && n < inp.attackers.length ? h("button", { class: "btn", onclick: () => { inp.attackers.forEach((a) => { s.on[a.attackerId] = s.on[a.attackerId] || a.validTargetIds[0]; }); render(); } }, "All") : null,
      h("button", { class: "btn", disabled: inp.attackers.some((a) => a.mustAttack), onclick: () => combatSend({ type: "declareAttackers", assignments: [] }) }, "No attack")];
  }
  const n = Object.keys(s.by).length;
  return [h("button", { class: "btn gold", onclick: () => combatSend({ type: "declareBlockers", assignments: Object.entries(s.by).map(([blockerId, attackerId]) => ({ blockerId, attackerId })) }, n ? "blocked with " + Object.keys(s.by).map(nameOf).join(", ") : "no blocks") }, n ? `Block ${n}` : "No blocks")];
}

// ---------- one way to pick targets ----------
// Attack targets, blockers, and the targets of spells and abilities all work the same: the card
// view slides away, a tab above the hand names the card and says "Pick target", and every valid
// target on the board glows. Tap one. Targets in a graveyard or exile open that tray by themselves.
function pickInfo() {
  if (!cur || !cur.prompt || cur.over) return null;
  const inp = cur.prompt.input;
  const cs = combatSel();
  if (cs && cs.s.pending) {
    const id = cs.s.pending;
    if (cs.kind === "atk") {
      const a = inp.attackers.find((x) => x.attackerId === id);
      const cands = new Set(a ? a.validTargetIds : []);
      return { name: nameOf(id), sourceId: id, cands, chosen: new Set(), players: [...cands].filter((t) => /^player-/.test(t)),
        pick: (t) => { cs.s.on[id] = t; cs.s.pending = null; render(); }, cancel: () => { cs.s.pending = null; render(); }, label: (t) => targetLabel(inp, t) };
    }
    const cands = new Set(inp.attackers.filter((a) => a.validBlockerIds.includes(id)).map((a) => a.attackerId));
    return { name: nameOf(id), sourceId: id, cands, chosen: new Set(), players: [],
      pick: (t) => { cs.s.by[id] = t; cs.s.pending = null; render(); }, cancel: () => { cs.s.pending = null; render(); } };
  }
  if (inp.type === "chooseBoardTargets") {
    const s = ensureSel(() => ({ ids: [] }));
    const byId = new Map(inp.candidates.map((t) => [t.id, t]));
    const desc = (inp.presentation || {}).description || "";
    const name = desc.split(":")[0] || "Spell";
    const confirm = () => answer({ type: "boardTargets", chosen: s.ids.map((id) => ({ kind: byId.get(id).kind, id })) }, "targeted " + s.ids.map((id) => byId.get(id).kind === "player" ? (playerById(id) || {}).name : nameOf(id)).join(", "));
    return { name, cands: new Set(byId.keys()), chosen: new Set(s.ids), multi: inp.maxTargets > 1, min: inp.minTargets, max: inp.maxTargets,
      players: inp.candidates.filter((t) => t.kind === "player").map((t) => t.id),
      pick: (id) => {
        const i = s.ids.indexOf(id);
        if (i >= 0) s.ids.splice(i, 1); else if (s.ids.length < inp.maxTargets) s.ids.push(id);
        if (inp.maxTargets === 1 && s.ids.length === 1) return confirm();
        render();
      },
      // "up to one" target: finishing with none chosen is a real choice, so offer it
      done: s.ids.length >= inp.minTargets && (inp.maxTargets > 1 || inp.minTargets === 0) ? confirm : null,
      others: inp.candidates.filter((t) => t.kind !== "player" && !allVisible().has(t.id) && !gv().stack.some((x) => x.id === t.id)).map((t) => t.id),
      cancel: inp.cancellable ? () => answer({ type: "cancel" }) : null,
      label: (id) => (playerById(id) || {}).name || nameOf(id) };
  }
  return null;
}
function pickTap(c) { const p = pickInfo(); if (p && p.cands.has(c.id)) { p.pick(c.id); return true; } return false; }
function pickChosen(id) { const p = pickInfo(); return !!p && p.chosen.has(id); }
function pickCls(c) { const p = pickInfo(); return p && p.cands.has(c.id) ? { cls: p.chosen.has(c.id) ? "sel" : "tgt" } : {}; }
function pickBar() {
  const p = pickInfo(); if (!p) return null;
  const n = p.chosen.size;
  return h("div", { class: "pickbar" },
    h("button", { class: "pickname", onclick: () => { if (p.sourceId) { const c = allVisible().get(p.sourceId); if (c) openCombatCard(c); } } },
      h("b", null, p.name), h("span", null, p.multi ? `Pick targets ${n}/${p.max}` : "Pick target")),
    p.players.length ? h("div", { class: "row wrap" }, p.players.map((id) => h("button", { class: "btn tgt" + (p.chosen.has(id) ? " on" : ""), onclick: () => p.pick(id) }, id === me() ? "You" : p.label(id)))) : null,
    // targets that are not on the table or the stack (so there is nothing to tap): buttons
    p.others && p.others.length ? h("div", { class: "row wrap" }, p.others.map((id) => h("button", { class: "btn tgt" + (p.chosen.has(id) ? " on" : ""), onclick: () => p.pick(id) }, p.label(id)))) : null,
    p.cands.size === 0 ? h("div", { class: "muted small" }, "Nothing can be targeted.") : null,
    p.done || p.cancel ? h("div", { class: "row acts" },
      p.done ? h("button", { class: "btn gold", onclick: p.done }, n === 0 ? "No target" : "Done") : null,
      p.cancel ? h("button", { class: "btn", onclick: p.cancel }, "Cancel") : null) : null);
}
// Bring the targets into view: the opponent who has them, and the tray they sit in.
let pickFocusFor = null;
function focusPick() {
  const p = pickInfo();
  if (!p) { pickFocusFor = null; return; }
  const key = cur.prompt.promptId + ":" + (p.sourceId || "");
  if (key === pickFocusFor) return;
  pickFocusFor = key;
  const g = gv(), opps = g.players.filter((x) => x.id !== me());
  const where = [];
  for (const z of g.zones) for (const c of z.cards) if (p.cands.has(c.id)) where.push({ zone: z.zone, owner: z.ownerId, ctrl: c.controllerId || z.ownerId });
  for (const id of p.cands) if (/^player-/.test(id)) where.push({ zone: "player", owner: id, ctrl: id });
  const oi = opps.findIndex((o) => where.some((w) => w.ctrl === o.id && w.zone !== "player"));
  if (oi >= 0) oppIdx = oi;
  tray = null;
  if (!where.some((w) => w.zone === "battlefield" || w.zone === "player")) {
    const z = where.find((w) => ["graveyard", "exile", "command", "library"].includes(w.zone));
    if (z) tray = { pid: z.owner, kind: "zone", key: z.zone };
  }
}

// ---------- zones on the right: exile, graveyard, command zone, library ----------
function zoneActs(zone) {
  const p = cur.prompt; if (!p || p.input.type !== "chooseAction") return [];
  const ids = new Set(zoneCards(zone, me()).map((c) => c.id));
  return p.input.actions.filter((a) => isReal(a) && ids.has(a.cardId));
}
const ZONE_NAME = { exile: "Exile", graveyard: "Graveyard", command: "Command zone", library: "Library" };
function openZone(zone, pid) {
  sheet = () => {
    const cards = zoneCards(zone, pid).filter((c) => c.visibility !== "hidden");
    const total = zoneCount(zone, pid);
    const hidden = total - cards.length;
    const list = zone === "graveyard" ? cards.slice().reverse() : cards;
    const owner = pid === me() ? "" : ((playerById(pid) || {}).name || "") + " · ";
    return h("div", { class: "fly" },
      h("div", { class: "line" }, h("h2", null, `${owner}${ZONE_NAME[zone]} · ${total}`), h("button", { class: "btn", onclick: closeSheet }, "Close")),
      list.length ? h("div", { class: "list" }, list.map((c) => h("div", { class: "list" }, tile(c, { full: true }), cardActions(c)))) : null,
      hidden > 0 ? h("div", { class: "muted" }, `${hidden} face-down card${hidden > 1 ? "s" : ""}.`) : null,
      !total ? h("div", { class: "muted" }, "Empty.") : null);
  };
  sheetKind = "fly";
  render();
}

// ---------- the decision dock ----------
function ensureSel(init) { const id = cur.prompt.promptId; if (selFor !== id) { selFor = id; sel = init(); } return sel; }
// The card whose effect is asking, beside the title; tap it to see the card.
function srcTag() {
  const sc = cur && cur.prompt && cur.prompt.sourceCard; if (!sc || !sc.identity) return null;
  return h("button", { class: "srctag", onclick: (e) => { e.stopPropagation(); openNameCard(sc.identity.name); } }, "· " + sc.identity.name);
}
function pres(inp) { const p = inp.presentation || {}; return [h("div", { class: "ask" }, p.title || "Choose", srcTag()), p.description ? h("div", { class: "sub" }, mana(p.description)) : null, p.text ? h("div", { class: "sub" }, mana(p.text)) : null]; }
function pickRow(label, small, on, onclick) { return h("button", { class: "pick" + (on ? " on" : ""), onclick }, h("span", null, label, small ? h("small", null, small) : null), h("span", null, on ? "✓" : "")); }
function cardSmall(id) { const c = allVisible().get(id); if (!c) return ""; const who = (playerById(c.controllerId) || {}).name || ""; return [c.power != null ? `${c.power}/${c.toughness} · ` : "", who, c.zone && c.zone !== "battlefield" ? " · " + c.zone : ""].join(""); }
function stepper(value, min, max, onchange) {
  return h("div", { class: "step" },
    h("button", { class: "btn", disabled: value <= min, onclick: () => onchange(value - 1) }, "−"),
    h("b", null, value),
    h("button", { class: "btn", disabled: value >= max, onclick: () => onchange(value + 1) }, "+"));
}
function reorderList(ids, label) {
  return h("div", { class: "list" }, ids.map((id, i) => h("div", { class: "pick" },
    h("span", null, `${i + 1}. `, label(id)),
    h("span", { class: "step" },
      h("button", { class: "btn", disabled: i === 0, onclick: () => { [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]]; render(); } }, "↑"),
      h("button", { class: "btn", disabled: i === ids.length - 1, onclick: () => { [ids[i + 1], ids[i]] = [ids[i], ids[i + 1]]; render(); } }, "↓")))));
}

function renderDock() {
  const cls = "dock" + (busy ? " busy" : "");
  if (cur.over) {
    const w = playerById(gv().winnerId);
    return h("div", { class: cls }, h("div", { class: "ask" }, w ? `${w.name} wins.` : "The game is over."),
      h("div", { class: "row" }, h("button", { class: "btn gold", onclick: endGame }, "Set up another game"), h("button", { class: "btn", onclick: openLog }, "Game log")));
  }
  if (!cur.prompt) return h("div", { class: cls }, h("div", { class: "ask" }, "Waiting for the engine…"));
  const inp = cur.prompt.input;
  const who = playerName(cur.seat);
  // no Hide button: tapping anywhere outside the panel tucks it away (see the listener in main)
  const head = humans() > 1 ? h("div", { class: "line" }, h("div", { class: "sub" }, "Deciding: ", h("b", null, who))) : null;
  // Content first, then its information, then the buttons (which move to the action bar).
  const D = (...kids) => {
    const flat = kids.flat(Infinity).filter(Boolean);
    const isInfo = (k) => k.classList && (k.classList.contains("ask") || k.classList.contains("sub"));
    // The action row is the last row that holds a main (gold) button, or a lone main button.
    const isActs = (k) => k.matches && (k.matches("button.btn.gold") || (k.matches(".row") && k.querySelector(".btn.gold, .btn.danger, .btn.warn")));
    let actEl = null;
    for (let i = flat.length - 1; i >= 0; i--) if (!isInfo(flat[i]) && isActs(flat[i])) { actEl = flat[i]; break; }
    if (!actEl) { const last = flat[flat.length - 1]; if (last && !isInfo(last) && (last.matches("button.btn") || last.matches(".row"))) actEl = last; }
    const acts = actEl ? [actEl] : [];
    const body = flat.filter((k) => !acts.includes(k));
    // Top to bottom: what is being asked, the choices you make, then the cards it is about.
    const isCtl = (k) => k.matches && (k.matches(".row") || k.matches("button.btn"));
    return h("div", { class: cls }, head, body.filter(isInfo), body.filter((k) => !isInfo(k) && isCtl(k)), body.filter((k) => !isInfo(k) && !isCtl(k)), acts);
  };

  switch (inp.type) {
    case "mulligan":
      if (mullAgain) { mullAgain = false; setTimeout(() => answer({ type: "mulliganDecision", keep: false }, "took a mulligan"), 0); return D(h("div", { class: "muted" }, "Shuffling…")); }
      return D(h("div", { class: "ask" }, "Hand"), artGrid(sortedHand(), openHand),
        h("div", { class: "row" },
          h("button", { class: "btn gold", onclick: () => answer({ type: "mulliganDecision", keep: true }, "kept a hand") }, "Keep"),
          h("button", { class: "btn", onclick: () => (freeMullDue() ? freeMulligan() : answer({ type: "mulliganDecision", keep: false }, "took a mulligan")) }, "Mulligan")));

    case "mulliganPutBack": {
      const s = ensureSel(() => ({ ids: [] }));
      const toggle = (id) => { const i = s.ids.indexOf(id); if (i >= 0) s.ids.splice(i, 1); else if (s.ids.length < inp.count) s.ids.push(id); render(); };
      return D(
        h("div", { class: "artgrid" }, inp.cards.map((c) => artTile(c, () => toggle(c.id), s.ids.includes(c.id) ? "sel" : ""))),
        h("div", { class: "row" },
          h("button", { class: "btn gold", disabled: s.ids.length !== inp.count, onclick: () => answer({ type: "mulliganPutBackDecision", cardIds: s.ids }) }, `Put back ${s.ids.length} of ${inp.count}`),
          // The engine asks for the bottom cards before the next keep-or-mulligan choice. To mulligan
          // again, any cards will do: the whole hand is shuffled away, so pick them and go straight on.
          inp.cards.length - inp.count > 0 ? h("button", { class: "btn", onclick: () => { mullAgain = true; answer({ type: "mulliganPutBackDecision", cardIds: inp.cards.slice(0, inp.count).map((c) => c.id) }, "took another mulligan"); } }, "Mulligan again") : null));
    }

    case "chooseAction": {
      const g = gv();
      const handIds = new Set(zoneCards("hand", me()).map((c) => c.id));
      const all = inp.actions.filter(isReal);
      const acts = all.filter((a) => !handIds.has(a.cardId));
      const manaActs = inp.actions.filter((a) => a.type === "activateAbility" && a.isManaAbility);
      const undo = inp.actions.filter((a) => a.type === "undoMana");
      const s = ensureSel(() => ({ showMana: false }));
      const myTurn = g.activePlayerId === me();
      const stack = g.stack.length > 0;
      const passLabel = stack ? "Let the stack resolve" : !myTurn ? "Pass" : g.step === "main1" ? "Go to combat" : g.step === "main2" ? "End turn" : "Pass";
      const pool = Object.values((playerById(me()) || {}).manaPool || {}).reduce((x, y) => x + y, 0);
      const sourcesLeft = new Set(manaActs.map((a) => a.cardId)).size + pool;
      const short = (a) => {
        if (a.type !== "cast" || /^Play /.test(a.label || "")) return false;
        if (cantPay.has(a.cardId + ":" + g.turn + ":" + g.step)) return true;
        const c = allVisible().get(a.cardId); if (!c) return false;
        const syms = String(c.effectiveManaCost || c.manaCost || "").match(/\{[^}]+\}/g) || [];
        const need = syms.reduce((n, s) => n + (/^\{\d+\}$/.test(s) ? Number(s.slice(1, -1)) : /^\{X\}$/.test(s) ? 0 : 1), 0) + (c.commanderTax || 0);
        return need > sourcesLeft;
      };
      acts.sort((x, y) => short(x) - short(y));
      const ready = all.filter((a) => !short(a)).length;
      return D(
        h("div", { class: "ask" }, ready ? `${ready} playable` : "Nothing playable"),
        acts.length ? h("div", { class: "acts" }, acts.map((a) => h("button", { class: short(a) ? "btn ghost" : "btn gold", title: short(a) ? "Not enough mana right now" : null, onclick: () => answer({ type: "act", actionId: a.id }, a.type === "cast" ? actionLabel(a) : nameOf(a.cardId) + ": " + actionLabel(a)) },
          a.type === "cast" ? mana(actionLabel(a)) : [h("b", null, nameOf(a.cardId)), ": ", mana(actionLabel(a))],
          short(a) ? h("small", { style: "display:block;font-weight:400" }, "not enough mana") : null))) : null,
        s.showMana || undo.length ? h("div", { class: "acts" },
          undo.map((a) => h("button", { class: "btn", onclick: () => answer({ type: "act", actionId: a.id }) }, actionLabel(a))),
          s.showMana ? manaActs.map((a) => h("button", { class: "btn", onclick: () => answer({ type: "act", actionId: a.id }) }, nameOf(a.cardId), " ", (a.producedMana || []).map((m) => h("span", { class: "pip " + m.color }, m.color)))) : null) : null,
        h("div", { class: "row" },
          h("button", { class: "btn" + (ready ? "" : " gold"), onclick: () => answer({ type: "pass", exhaustStack: false }) }, passLabel),
          myTurn && g.step !== "main2" ? h("button", { class: "btn", onclick: () => answer({ type: "pass", exhaustStack: false, until: { playerId: me(), phase: "endOfTurn", throughCombat: true } }) }, "End turn") : null,
          manaActs.length && !s.showMana ? h("button", { class: "btn ghost", onclick: () => { s.showMana = true; render(); } }, "Tap for mana") : null));
    }

    case "payManaCost": {
      const failed = payTried === inp.cardId + ":" + gv().turn;
      const sources = inp.actions;
      if (failed && !busy && !inp.canConfirmFromPool) cantPay.add(inp.cardId + ":" + gv().turn + ":" + gv().step);
      return D(h("div", { class: "ask" }, "Pay ", cost(inp.manaCost), " for ", inp.cardName),
        failed ? h("div", { class: "sub", style: "color:var(--danger)" }, "Automatic payment did not find a way. Tap sources yourself, or cancel.") : null,
        h("div", { class: "row" },
          h("button", { class: "btn gold", onclick: () => { payTried = inp.cardId + ":" + gv().turn; answer({ type: "pay", auto: true }); } }, "Pay automatically"),
          inp.canConfirmFromPool ? h("button", { class: "btn", onclick: () => answer({ type: "pay", auto: false }) }, "Pay from mana pool") : null,
          h("button", { class: "btn danger", onclick: () => { payTried = null; answer({ type: "cancel" }); } }, "Cancel")),
        h("div", { class: "acts" }, sources.filter((a) => a.type === "payLife" || !a.cardId).map((a) => h("button", { class: "btn", onclick: () => answer({ type: "act", actionId: a.id }) },
          a.type === "undoMana" ? "Undo " + nameOf(a.cardId) : a.type === "payLife" ? `Pay ${a.amount} life` : a.type === "useResource" || a.type === "releaseResource" ? `${a.type === "useResource" ? "Use" : "Release"} ${a.resource}: ${nameOf(a.cardId)}` : [nameOf(a.cardId), " ", (a.producedMana || []).map((m) => h("span", { class: "pip " + m.color }, m.color))]))));
    }

    case "chooseAttackers": {
      const s = ensureSel(() => ({ on: Object.fromEntries(inp.attackers.filter((a) => a.mustAttack).map((a) => [a.attackerId, a.validTargetIds[0]])) }));
      const label = (id) => (inp.attackTargets.find((t) => t.id === id) || {}).label || nameOf(id);
      const n = Object.keys(s.on).length;
      return D(h("div", { class: "ask" }, "Declare attackers"),
        inp.attackers.length ? h("div", { class: "list" }, inp.attackers.map((a) => {
          const on = a.attackerId in s.on;
          return h("div", { class: "list" },
            pickRow(nameOf(a.attackerId), cardSmall(a.attackerId) + (a.mustAttack ? " · must attack" : ""), on, () => { if (on && !a.mustAttack) delete s.on[a.attackerId]; else s.on[a.attackerId] = s.on[a.attackerId] || a.validTargetIds[0]; render(); }),
            on && a.validTargetIds.length > 1 ? h("select", { "aria-label": "Attack target for " + nameOf(a.attackerId), onchange: (e) => { s.on[a.attackerId] = e.target.value; } },
              a.validTargetIds.map((t) => h("option", { value: t, selected: s.on[a.attackerId] === t }, "Attack " + label(t)))) : null);
        })) : h("div", { class: "sub" }, "You have nothing that can attack."),
        h("div", { class: "row" },
          h("button", { class: "btn gold", disabled: n === 0, onclick: () => answer({ type: "declareAttackers", assignments: Object.entries(s.on).map(([attackerId, targetId]) => ({ attackerId, targetId })) }, "attacked with " + Object.keys(s.on).map(nameOf).join(", ")) }, n ? `Attack with ${n}` : "Pick attackers"),
          inp.attackers.length > 1 ? h("button", { class: "btn", onclick: () => { inp.attackers.forEach((a) => { s.on[a.attackerId] = s.on[a.attackerId] || a.validTargetIds[0]; }); render(); } }, "Select all") : null,
          h("button", { class: "btn", disabled: inp.attackers.some((a) => a.mustAttack), onclick: () => answer({ type: "declareAttackers", assignments: [] }) }, "No attack")));
    }

    case "chooseBlockers": {
      const s = ensureSel(() => ({ by: {} }));
      const optionsFor = (b) => inp.attackers.filter((a) => a.validBlockerIds.includes(b));
      return D(h("div", { class: "ask" }, "Declare blockers"),
        inp.error ? h("div", { class: "sub", style: "color:var(--danger)" }, inp.error) : null,
        h("div", { class: "sub" }, "Attacking: ", inp.attackers.map((a) => nameOf(a.attackerId)).join(", ")),
        inp.availableBlockerIds.length ? h("div", { class: "list" }, inp.availableBlockerIds.map((b) => h("label", { class: "pick", for: "blk" + b },
          h("span", null, nameOf(b), h("small", null, cardSmall(b))),
          h("select", { id: "blk" + b, style: "width:auto;max-width:55%", onchange: (e) => { if (e.target.value) s.by[b] = e.target.value; else delete s.by[b]; render(); } },
            h("option", { value: "" }, "Does not block"),
            optionsFor(b).map((a) => h("option", { value: a.attackerId, selected: s.by[b] === a.attackerId }, "Blocks " + nameOf(a.attackerId))))))) : h("div", { class: "sub" }, "You have no creatures that can block."),
        h("button", { class: "btn gold", onclick: () => answer({ type: "declareBlockers", assignments: Object.entries(s.by).map(([blockerId, attackerId]) => ({ blockerId, attackerId })) }) }, Object.keys(s.by).length ? `Block with ${Object.keys(s.by).length}` : "No blocks"));
    }

    case "chooseBoardTargets": {
      const s = ensureSel(() => ({ ids: [] }));
      const key = (t) => t.kind + ":" + t.id;
      const toggle = (t) => { const k = key(t); const i = s.ids.indexOf(k); if (i >= 0) s.ids.splice(i, 1); else { if (inp.maxTargets === 1) s.ids = []; if (s.ids.length < inp.maxTargets) s.ids.push(k); } render(); };
      const chosen = inp.candidates.filter((t) => s.ids.includes(key(t)));
      return D(pres(inp),
        h("div", { class: "list" }, inp.candidates.map((t) => pickRow(t.kind === "player" ? (playerById(t.id) || {}).name || "Player" : nameOf(t.id), t.kind === "player" ? "player" : t.kind === "spell" ? "spell on the stack" : cardSmall(t.id), s.ids.includes(key(t)), () => toggle(t)))),
        h("div", { class: "row" },
          h("button", { class: "btn gold", disabled: chosen.length < inp.minTargets, onclick: () => answer({ type: "boardTargets", chosen: chosen.map((t) => ({ kind: t.kind, id: t.id })) }, "targeted " + chosen.map((t) => t.kind === "player" ? (playerById(t.id) || {}).name : nameOf(t.id)).join(", ")) },
            inp.minTargets === inp.maxTargets ? `Confirm ${chosen.length} of ${inp.maxTargets}` : `Confirm ${chosen.length} (${inp.minTargets}–${inp.maxTargets})`),
          inp.cancellable ? h("button", { class: "btn danger", onclick: () => answer({ type: "cancel" }) }, "Cancel") : null));
    }

    case "chooseBoolean":
      return D(pres(inp), h("div", { class: "row" },
        h("button", { class: "btn gold", onclick: () => answer({ type: "decision", value: true }) }, inp.confirmLabel || "Yes"),
        h("button", { class: "btn", onclick: () => answer({ type: "decision", value: false }) }, inp.denyLabel || "No")));

    case "chooseFromSelection": {
      if (inp.minTotal === 1 && inp.maxTotal === 1) {
        return D(pres(inp), h("div", { class: "list" }, inp.options.map((o, i) => h("button", { class: "btn gold", style: "text-align:left", onclick: () => answer({ type: "selectionDecision", chosenIndices: [i] }, "chose " + o.label) }, mana(o.label)))));
      }
      const s = ensureSel(() => ({ n: inp.options.map(() => 0) }));
      const total = s.n.reduce((a, b, i) => a + b * (inp.options[i].weight || 1), 0);
      return D(pres(inp), h("div", { class: "sub" }, `Chosen ${total} — need ${inp.minTotal === inp.maxTotal ? inp.minTotal : inp.minTotal + " to " + inp.maxTotal}`),
        h("div", { class: "list" }, inp.options.map((o, i) => o.canRepeat
          ? h("div", { class: "pick" }, h("span", null, mana(o.label)), stepper(s.n[i], 0, 99, (v) => { s.n[i] = v; render(); }))
          : pickRow(mana(o.label), null, s.n[i] > 0, () => { s.n[i] = s.n[i] ? 0 : 1; render(); }))),
        h("button", { class: "btn gold", disabled: total < inp.minTotal || total > inp.maxTotal, onclick: () => answer({ type: "selectionDecision", chosenIndices: s.n.flatMap((k, i) => Array(k).fill(i)) }) }, "Confirm"));
    }

    case "chooseCards": {
      const s = ensureSel(() => ({ ids: [] }));
      const toggle = (id) => { const i = s.ids.indexOf(id); if (i >= 0) s.ids.splice(i, 1); else { if (inp.max === 1) s.ids = []; if (s.ids.length < inp.max) s.ids.push(id); } render(); };
      return D(pres(inp),
        h("div", { class: "artgrid" }, inp.cards.map((c) => artTile(c, () => toggle(c.id), s.ids.includes(c.id) ? "sel" : ""))),
        h("button", { class: "btn gold", disabled: s.ids.length < inp.min, onclick: () => answer({ type: "chooseCardsDecision", chosenCardIds: s.ids }) }, `Confirm ${s.ids.length}`));
    }

    case "chooseColor": {
      const NAME = { W: "White", U: "Blue", B: "Black", R: "Red", G: "Green", C: "Colorless" };
      if (inp.amount <= 1) return D(pres(inp), h("div", { class: "row" }, inp.validColors.map((c) => h("button", { class: "btn gold", onclick: () => answer({ type: "colorDecision", chosenColors: { [c]: 1 } }) }, h("span", { class: "pip " + c }, c), " ", NAME[c] || c))));
      const s = ensureSel(() => ({ n: Object.fromEntries(inp.validColors.map((c) => [c, 0])) }));
      const total = Object.values(s.n).reduce((a, b) => a + b, 0);
      const need = inp.repeatAllowed ? inp.amount : Math.min(inp.amount, inp.validColors.length);
      return D(pres(inp), h("div", { class: "sub" }, `Chosen ${total} of ${need}`),
        h("div", { class: "list" }, inp.validColors.map((c) => h("div", { class: "pick" }, h("span", null, h("span", { class: "pip " + c }, c), " ", NAME[c] || c),
          stepper(s.n[c], 0, inp.repeatAllowed ? inp.amount : 1, (v) => { s.n[c] = v; render(); })))),
        h("button", { class: "btn gold", disabled: total !== need, onclick: () => answer({ type: "colorDecision", chosenColors: Object.fromEntries(Object.entries(s.n).filter(([, v]) => v > 0)) }) }, "Confirm"));
    }

    case "chooseNumber": {
      const s = ensureSel(() => ({ v: inp.min }));
      return D(pres(inp), stepper(s.v, inp.min, inp.max, (v) => { s.v = v; render(); }),
        h("div", { class: "row" },
          h("button", { class: "btn gold", onclick: () => answer({ type: "numberDecision", chosenNumber: s.v }) }, `Choose ${s.v}`),
          inp.max > inp.min ? h("button", { class: "btn", onclick: () => { s.v = inp.max; render(); } }, `Most (${inp.max})`) : null));
    }

    case "scry": {
      const s = ensureSel(() => ({ at: Object.fromEntries(inp.cards.map((c) => [c.id, 0])) }));
      const p = inp.presentation || {};
      // title: what it is (Scry 1, Surveil 1…) and the card that caused it
      return D(h("div", { class: "ask" }, /scry|surveil/i.test(p.description || "") ? p.description : "Scry " + inp.cards.length, srcTag()),
        h("div", { class: "list" }, inp.cards.map((c) => h("div", { class: "list" },
          h("div", { class: "row" }, inp.zones.map((z, i) => h("button", { class: "btn" + (s.at[c.id] === i ? " on" : ""), onclick: () => { s.at[c.id] = i; render(); } }, ZONE_WORD[z] || z))),
          tile(c, { full: true, noActs: true })))),
        h("button", { class: "btn gold", onclick: () => answer({ type: "scryDecision", zoneCardIds: inp.zones.map((z, i) => inp.cards.filter((c) => s.at[c.id] === i).map((c) => c.id)) }) }, "Confirm"));
    }

    case "reorder": {
      // Bottom order of cards put back during "Mulligan again" doesn't matter: the hand is shuffled away.
      if (mullAgain && /bottom of your library/i.test((inp.presentation || {}).description || "")) { setTimeout(() => answer({ type: "reorderDecision", orderedIds: inp.items.map((x) => x.id) }), 0); return D(h("div", { class: "muted" }, "Shuffling…")); }
      const s = ensureSel(() => ({ ids: inp.items.map((i) => i.id) }));
      const item = (id) => inp.items.find((i) => i.id === id);
      return D(pres(inp), reorderList(s.ids, (id) => { const it = item(id); return [h("b", null, it.card.identity.name), it.oracle ? h("small", null, mana(it.oracle)) : null]; }),
        h("button", { class: "btn gold", onclick: () => answer({ type: "reorderDecision", orderedIds: s.ids }) }, "Use this order"));
    }

    case "chooseDamageAssignmentOrder": {
      const s = ensureSel(() => ({ ids: inp.blockerIds.slice() }));
      return D(h("div", { class: "ask" }, `Order the blockers of ${nameOf(inp.attackerId)}`), h("div", { class: "sub" }, "Damage is assigned from the top down."),
        reorderList(s.ids, (id) => nameOf(id)),
        h("button", { class: "btn gold", onclick: () => answer({ type: "damageAssignmentOrderDecision", orderedBlockerIds: s.ids }) }, "Use this order"));
    }

    case "chooseCombatDamageAssignment": {
      const ids = [...inp.blockerIds, ...(inp.defenderId ? [inp.defenderId] : [])];
      const s = ensureSel(() => ({ n: Object.fromEntries(ids.map((id, i) => [id, i === 0 ? inp.totalDamage : 0])) }));
      const total = Object.values(s.n).reduce((a, b) => a + b, 0);
      return D(h("div", { class: "ask" }, `Assign ${inp.totalDamage} damage from ${nameOf(inp.attackerId)}`),
        h("div", { class: "sub" }, `Assigned ${total} of ${inp.totalDamage}` + (inp.attackerHasDeathtouch ? " · deathtouch: 1 damage is lethal" : "")),
        h("div", { class: "list" }, ids.map((id) => h("div", { class: "pick" }, h("span", null, nameOf(id), h("small", null, cardSmall(id))), stepper(s.n[id], 0, inp.totalDamage, (v) => { s.n[id] = v; render(); })))),
        h("button", { class: "btn gold", disabled: total !== inp.totalDamage, onclick: () => answer({ type: "combatDamageAssignmentDecision", assignments: ids.filter((id) => s.n[id] > 0).map((id) => ({ assigneeId: id, damage: s.n[id] })) }) }, "Assign damage"));
    }

    case "revealCards":
      return D(pres(inp), h("div", { class: "sub" }, `${(playerById(inp.ownerPlayerId) || {}).name || "A player"} · ${inp.zone}`),
        h("div", { class: "grid hand" }, inp.cards.map((c) => tile(c, { full: true, noActs: true }))),
        h("button", { class: "btn gold", onclick: () => answer({ type: "revealCardsAcknowledged" }) }, "OK"));

    case "diceRolled":
      return D(pres(inp), h("div", { class: "list" }, inp.rolls.map((r) => h("div", { class: "stackitem" }, (r.label ? r.label + ": " : "") + `d${inp.sides} → ` + r.finalResults.join(", ")))),
        h("button", { class: "btn gold", onclick: () => answer({ type: "diceRolledAcknowledged" }) }, "OK"));
  }
  return D(h("div", { class: "ask" }, "The engine asked for something this app cannot show yet"), h("div", { class: "sub" }, inp.type),
    h("button", { class: "btn danger", onclick: endGame }, "Leave this game"));
}

// ---------- render ----------
let lastState = null;
function render() {
  const table = document.getElementById("table");
  const scroll = table ? table.scrollTop : 0;
  const hr = document.getElementById("handrow");
  const hFromRight = hr ? hr.scrollWidth - hr.clientWidth - hr.scrollLeft : 0;
  const rowScroll = {};
  const tr = document.getElementById("trayrow"); const trScroll = tr ? tr.scrollLeft : 0;
  // scroll areas marked data-keep stay where they were across re-renders
  const kept = {}; document.querySelectorAll("[data-keep]").forEach((el) => { kept[el.dataset.keep] = el.scrollTop; });
  document.querySelectorAll(".frow, .drawer").forEach((r) => { rowScroll[r.id] = r.scrollLeft; });
  if (cur && cur.state !== lastState) { lastState = cur.state; watchMill(); }
  if (cur && !cur.over) focusPick();
  const kids = cur ? renderTable() : [renderSetup(null)];
  if (sheet) kids.push(h("div", { class: "veil" + (sheetKind === "fly" ? " side" : "") + (sheetKind === "compact" ? " light" : ""), onclick: (e) => { if (e.target.classList.contains("veil")) closeSheet(); } }, sheet()));
  if (toastMsg) kids.push(h("div", { class: "toast", role: "alert", onclick: () => { toastMsg = null; render(); } }, toastMsg));
  app.replaceChildren(...kids);
  const t2 = document.getElementById("table");
  if (t2) t2.scrollTop = scroll;
  const hr2 = document.getElementById("handrow");
  if (hr2) hr2.scrollLeft = hr2.scrollWidth - hr2.clientWidth - hFromRight;
  fitDrawers();
  document.querySelectorAll("[data-keep]").forEach((el) => { if (el.dataset.keep in kept) el.scrollTop = kept[el.dataset.keep]; });
  document.querySelectorAll(".frow, .drawer").forEach((r) => { if (r.id in rowScroll) r.scrollLeft = rowScroll[r.id]; });
  const tr2 = document.getElementById("trayrow"); if (tr2) tr2.scrollLeft = tray && tray.fresh ? tr2.scrollWidth : trScroll;
  const car2 = document.getElementById("carousel");
  if (car2) { car2.style.scrollBehavior = "auto"; car2.scrollLeft = sheetIdx * car2.clientWidth; car2.style.scrollBehavior = ""; }
}

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("./sw.js").catch(() => {});
// Decide on the way in (the page is intact), act after the tap's own handler has run, so the
// tap that tucks the panel away also does what it was aimed at (opening a card, a group…).
document.addEventListener("click", (e) => {
  const dock = document.querySelector(".dock"); if (!dock || panelHidden) return;
  const t = e.target;
  if (t.closest(".dock, .actionbar, .tabs, .sheet, .overlay, .toast, .tgt, .pickbar, .stackbox")) return;
  if (!t.closest(".stage, .oppbar, .handstrip, .phasebar, header")) return;
  setTimeout(() => { if (!panelHidden) { panelHidden = true; render(); } }, 0);
}, true);
async function main() {
  app.replaceChildren(h("div", { class: "setup" }, h("h1", null, "Magic fish"), h("p", { class: "muted" }, "Loading your decks…")));
  try {
    const [decks, cards] = await Promise.all([fetch("./data/decks.json").then((r) => r.json()), fetch("./data/cards.json").then((r) => r.json())]);
    DECKS = decks; CARDS = cards;
    for (const d of userDecks) { Object.assign(CARDS, Object.fromEntries(Object.entries(d.extra || {}).filter(([n]) => !CARDS[n]))); if (!DECKS.some((x) => x.name === d.name)) DECKS.push(d); }
    fetch("./data/devtags.json").then((r) => r.json()).then((t) => { DEVTAGS = t; for (const d of userDecks) if (!DEVTAGS[d.name]) DEVTAGS[d.name] = d.tags || { tags: {}, combos: [] }; if (cur) render(); }).catch(() => {});
    if (!DECKS.find((d) => d.name === setup.seats[0].deck)) setup = { seats: [{ deck: DECKS[0].name, mode: "human" }] };
  } catch (e) {
    toastMsg = "Could not load the deck data: " + e.message;
  }
  const g = loadGame();
  if (g && g.start && DECKS.length) await resumeGame(g); else render();
}
main();
