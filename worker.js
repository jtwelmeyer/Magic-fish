// Engine worker: owns the Ironsmith rules engine and answers the page's requests.
// The page never touches the engine directly, so a slow rules step cannot freeze the screen.
import init, { WasmGame } from "./engine/ironsmith.js";

let game = null;
let seats = []; // "human" | "passive" | "bot"
// Mill tracking. Each player's own view shows their hand, so a card that reaches a graveyard
// without having been seen anywhere outside the library came from the library: a mill.
let millMemo = null, milledAcc = {};
function trackMill() {
  const now = {};
  for (let i = 0; i < seats.length; i++) {
    const g = game.manabrewView(i).state.gameView, pid = "player-" + i;
    const seen = new Set();
    for (const z of g.zones) if (z.zone !== "library") for (const c of z.cards) seen.add(c.id);
    for (const s of g.stack) for (const k of ["id", "cardId", "sourceId"]) if (s[k]) seen.add(s[k]);
    const lib = (g.zones.find((z) => z.zone === "library" && z.ownerId === pid) || {}).count || 0;
    const grave = ((g.zones.find((z) => z.zone === "graveyard" && z.ownerId === pid) || {}).cards || []).map((c) => c.id);
    now[pid] = { seen, lib, grave };
  }
  const before = millMemo; millMemo = now;
  if (!before) return;
  for (const [pid, z] of Object.entries(now)) {
    const b = before[pid]; if (!b) continue;
    const fromLib = z.grave.filter((id) => !b.grave.includes(id) && !b.seen.has(id));
    const n = Math.min(fromLib.length, b.lib - z.lib);
    if (n > 0) (milledAcc[pid] = milledAcc[pid] || []).push(...fromLib.slice(-n));
  }
}
const takeMilled = () => { const m = milledAcc; milledAcc = {}; return m; };
let autoLog = [];
let opts = { fullControl: false };
let turnOwner = {};   // engine turn number -> active player id, to count each player's own turns
let stoppedMain = ""; // "seat:turn" once we have stopped in that main phase 1
let rnd = 1;
let botLast = null;
const rand = () => (rnd = (rnd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const seatOf = (playerId) => Number(String(playerId).split("-")[1]);
const clean = (x) => JSON.parse(JSON.stringify(x, (k, v) => (typeof v === "bigint" ? Number(v) : v)));

async function fetchEngineBytes(onProgress) {
  const res = await fetch("./engine/engine_bg.wasm.gz");
  if (!res.ok) throw new Error("Could not download the rules engine (" + res.status + ").");
  const total = Number(res.headers.get("content-length")) || 21086451;
  let seen = 0;
  const counted = new TransformStream({
    transform(chunk, ctl) { seen += chunk.byteLength; onProgress(Math.min(1, seen / total)); ctl.enqueue(chunk); },
  });
  const head = res.body.pipeThrough(counted);
  // Some hosts already decompress .gz for us; detect by trying gzip first and falling back.
  if (typeof DecompressionStream === "undefined") throw new Error("This browser is too old to unpack the rules engine. Update iOS or use a newer browser.");
  const buf = await new Response(head.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  return buf;
}

async function boot() {
  if (game) return true;
  post({ event: "progress", stage: "download", value: 0 });
  const bytes = await fetchEngineBytes((v) => post({ event: "progress", stage: "download", value: v }));
  post({ event: "progress", stage: "compile", value: 0 });
  await init({ engine: bytes, verifier: false });
  game = new WasmGame();
  return true;
}

function start({ names, decks, life, seed, modes, stackStops }) {
  seats = modes; millMemo = null; milledAcc = {}; botNoPay.clear(); botUsed.clear(); botLast = null;
  // games saved before stack stops existed replay without them, so they land where they were
  opts.showStack = !!stackStops; seenStack.clear();
  autoLog = [];
  turnOwner = {};
  stoppedMain = "";
  rnd = (seed * 7919 + 13) & 0x7fffffff || 1;
  const cfg = { playerNames: names, startingLife: life, decks, seed, format: "commander" };
  const v = game.validateManabrewMatchConfig(cfg);
  if (v && v.valid === false) throw new Error("The engine rejected a deck: " + JSON.stringify(v.issues).slice(0, 400));
  game.startManabrewMatch(cfg);
  return advance();
}

// Find the seat that must decide now, with that seat's view of the table.
// How many turns each player has had so far, counting the current one.
function playerTurn(gv) {
  turnOwner[gv.turn] = gv.activePlayerId;
  const counts = {};
  for (const [t, p] of Object.entries(turnOwner)) if (Number(t) <= gv.turn) counts[p] = (counts[p] || 0) + 1;
  return counts;
}

function pending() {
  let first = null;
  for (let p = 0; p < seats.length; p++) {
    const v = game.manabrewView(p);
    if (!first) first = v;
    if (v.prompt && seatOf(v.prompt.decidingPlayerId) === p) return { seat: p, view: v };
  }
  return { seat: -1, view: first };
}

function cardName(gv, id) {
  for (const z of gv.zones) for (const c of z.cards) if (c.id === id && c.identity) return c.identity.name;
  return "a card";
}

// ---------- rule-based opponent ----------
// A plain, readable strategy: land every turn, biggest affordable spell first, attack when it
// is safe or lethal, block to survive or trade up, aim removal at the biggest threat.
const botNoPay = new Set(); // "seat:turn:cardId" the bot could not pay for this turn
const botUsed = new Set();  // "turn:cardId" abilities already used this turn
// "seat:turn:cardId:label" casts the bot already tried this turn. A cast can be backed out of
// without paying (a target it would not pick, a choice it cancels); without this it would try
// the same spell again forever and the table would stall.
const botTried = new Set();
function cardsById(gv) { const m = new Map(); for (const z of gv.zones) for (const c of z.cards) m.set(c.id, Object.assign({ zone: z.zone, ownerId: z.ownerId }, c)); return m; }
function mv(c) {
  if (!c) return 0;
  const syms = String(c.manaCost || "").match(/\{[^}]+\}/g) || [];
  return syms.reduce((n, s) => n + (/^\{\d+\}$/.test(s) ? Number(s.slice(1, -1)) : /^\{X\}$/.test(s) ? 0 : 1), 0);
}
const kw = (c, k) => !!c && ((c.keywords || []).some((x) => new RegExp("^" + k, "i").test(x)) || new RegExp("\\b" + k + "\\b", "i").test(c.text || c.oracleText || ""));
const isCreature = (c) => !!c && (c.types || []).includes("Creature");
const pw = (c) => Number(c && c.power) || 0, tf = (c) => Number(c && c.toughness) || 0;
// How much a permanent matters: what it costs, and what it hits for.
const worth = (c) => mv(c) + (isCreature(c) ? pw(c) + tf(c) / 2 : 1) + ((c && (c.types || []).includes("Planeswalker")) ? 4 : 0);
function canBlock(blocker, attacker) {
  if (!isCreature(blocker) || blocker.tapped) return false;
  if (kw(attacker, "Flying") && !kw(blocker, "Flying") && !kw(blocker, "Reach")) return false;
  return true;
}
function botAction(inp, gv, seat, who) {
  const me = "player-" + seat, turn = gv.turn;
  if (gv.stack.length) return null;               // no tricks: let the stack resolve
  if (gv.activePlayerId !== me) return null;        // plays at sorcery speed on its own turn
  if (!/^main/.test(gv.step)) return null;
  const all = cardsById(gv);
  const tried = (a) => botTried.has(seat + ":" + turn + ":" + a.cardId + ":" + (a.label || a.description || a.type));
  const live = inp.actions.filter((a) => (a.type === "cast" || (a.type === "activateAbility" && !a.isManaAbility)) && !botNoPay.has(seat + ":" + turn + ":" + a.cardId) && !tried(a));
  const land = live.find((a) => a.type === "cast" && /^Play /.test(a.label || ""));
  if (land) return land;
  const spells = live.filter((a) => a.type === "cast" && !/^Play /.test(a.label || ""));
  // Creatures after combat would be better, but a simple bot plays them first so they can attack sooner.
  spells.sort((x, y) => mv(all.get(y.cardId)) - mv(all.get(x.cardId)) || (isCreature(all.get(y.cardId)) - isCreature(all.get(x.cardId))));
  if (spells.length) return spells[0];
  // Activated abilities: once per card per turn, never ones that sacrifice or cost life.
  const abil = live.find((a) => a.type === "activateAbility" && !botUsed.has(turn + ":" + a.cardId + ":" + a.description) && !/sacrifice|pay \d+ life|exile .* from your graveyard/i.test(a.description || ""));
  if (abil) { botUsed.add(turn + ":" + abil.cardId + ":" + abil.description); return abil; }
  return null;
}
function botAttack(inp, gv, seat) {
  const all = cardsById(gv), me = "player-" + seat;
  const foes = gv.players.filter((p) => p.id !== me && !(p.status && /lost|out/i.test(p.status)));
  // Go after the opponent with the lowest life.
  const target = foes.slice().sort((a, b) => a.life - b.life)[0];
  const blockersOf = (pid) => [...all.values()].filter((c) => c.zone === "battlefield" && c.controllerId === pid && isCreature(c) && !c.tapped);
  const atk = inp.attackers.map((x) => ({ x, c: all.get(x.attackerId) }));
  const total = atk.reduce((n, a) => n + pw(a.c), 0);
  const chosen = [];
  for (const a of atk) {
    const tid = target && a.x.validTargetIds.includes(target.id) ? target.id : a.x.validTargetIds.find((id) => /^player-/.test(id)) || a.x.validTargetIds[0];
    if (!tid) continue;
    const def = blockersOf(tid).filter((b) => canBlock(b, a.c));
    const lethal = target && tid === target.id && total >= target.life && blockersOf(tid).length === 0;
    // Safe: nothing that can block it would kill it, or anything that kills it dies too and is worth more.
    const safe = def.every((b) => pw(b) < tf(a.c) || (pw(a.c) >= tf(b) && worth(b) >= worth(a.c)));
    if (a.x.mustAttack || lethal || safe) chosen.push({ attackerId: a.x.attackerId, targetId: tid });
  }
  return chosen;
}
function botBlock(inp, gv, seat) {
  const all = cardsById(gv), me = gv.players.find((p) => p.id === "player-" + seat) || { life: 40 };
  const incoming = inp.attackers.map((x) => ({ x, c: all.get(x.attackerId) })).sort((a, b) => pw(b.c) - pw(a.c));
  let dmg = incoming.reduce((n, a) => n + pw(a.c), 0);
  const used = new Set(), out = [];
  for (const a of incoming) {
    const options = a.x.validBlockerIds.filter((id) => !used.has(id)).map((id) => all.get(id)).filter(Boolean);
    if (!options.length) continue;
    // Best: a blocker that survives (and kills it if possible). Next: a trade that is worth it.
    const survive = options.filter((b) => tf(b) > pw(a.c)).sort((x, y) => (pw(y) >= tf(a.c)) - (pw(x) >= tf(a.c)) || worth(x) - worth(y))[0];
    const trade = options.filter((b) => pw(b) >= tf(a.c) && worth(b) <= worth(a.c)).sort((x, y) => worth(x) - worth(y))[0];
    // Chump with the least valuable creature only when this damage would kill us.
    const chump = dmg >= me.life ? options.slice().sort((x, y) => worth(x) - worth(y))[0] : null;
    const b = survive || trade || chump;
    if (b) { used.add(b.id); out.push({ blockerId: b.id, attackerId: a.x.attackerId }); dmg -= pw(a.c); }
  }
  return out;
}
const HARM = /destroy|exile|damage|counter target|-\d+\/-\d+|gets -|return target .*(owner|hand)|tap target|sacrifice|fights?|loses? .*life/i;
function botTargets(inp, gv, seat) {
  const all = cardsById(gv), me = "player-" + seat;
  const pres = inp.presentation || {};
  const hostile = inp.hostile === true || HARM.test((pres.description || "") + " " + (pres.title || ""));
  const k = Math.max(inp.minTargets, Math.min(inp.maxTargets, 1));
  const score = (t) => {
    if (t.kind === "player") { const p = gv.players.find((x) => x.id === t.id) || {}; const mine = t.id === me; return (hostile ? !mine : mine) ? 50 - (p.life || 0) / 4 : -100; }
    const c = all.get(t.id); if (!c) return -50;
    const mine = c.controllerId === me;
    return (hostile ? !mine : mine) ? 10 + worth(c) : -10 - worth(c);
  };
  const ranked = inp.candidates.slice().sort((a, b) => score(b) - score(a));
  const chosen = ranked.slice(0, k);
  // Never fire a harmful effect at our own things unless forced to pick something.
  if (chosen.length && score(chosen[0]) < 0 && inp.cancellable && inp.minTargets > 0) return null;
  return chosen;
}

// Answers for seats nobody is piloting. "passive" never does anything it can avoid;
// "bot" plays lands and spells at random and attacks. Neither is a real opponent.
let again = false; // set when the same prompt comes straight back, to answer it differently
function autoAnswer(inp, gv, seat, mode, repeatedPay) {
  const who = gv.players[seat] ? gv.players[seat].name : "Seat " + (seat + 1);
  const bot = mode === "bot";
  switch (inp.type) {
    case "mulligan": return { type: "mulliganDecision", keep: true };
    case "mulliganPutBack": return { type: "mulliganPutBackDecision", cardIds: inp.handCardIds.slice(0, inp.count) };
    case "chooseAction": {
      if (bot) {
        const a = botAction(inp, gv, seat, who);
        if (a) {
          botTried.add(seat + ":" + gv.turn + ":" + a.cardId + ":" + (a.label || a.description || a.type));
          botLast = { seat, turn: gv.turn, cardId: a.cardId };
          autoLog.push(`Turn ${playerTurn(gv)[gv.activePlayerId] || 1}: ${who} — ${a.label || cardName(gv, a.cardId) + ": " + (a.description || "ability")}`);
          return { type: "act", actionId: a.id };
        }
      }
      return { type: "pass", exhaustStack: false };
    }
    case "payManaCost":
      if (repeatedPay) { if (bot && botLast) botNoPay.add(botLast.seat + ":" + botLast.turn + ":" + botLast.cardId); return { type: "cancel" }; }
      return { type: "pay", auto: true };
    case "chooseAttackers": {
      const asg = bot ? botAttack(inp, gv, seat) : inp.attackers.filter((x) => x.mustAttack).map((x) => ({ attackerId: x.attackerId, targetId: x.validTargetIds[0] }));
      if (asg.length) autoLog.push(`Turn ${playerTurn(gv)[gv.activePlayerId] || 1}: ${who} attacks with ${asg.map((x) => cardName(gv, x.attackerId)).join(", ")}`);
      return { type: "declareAttackers", assignments: asg };
    }
    case "chooseBlockers": {
      return { type: "declareBlockers", assignments: bot ? botBlock(inp, gv, seat) : [] };
    }
    case "chooseBoardTargets": {
      const k = Math.max(inp.minTargets, bot ? Math.min(inp.maxTargets, 1) : 0);
      if (inp.candidates.length < k && inp.cancellable) return { type: "cancel" };
      if (bot) {
        const chosen = botTargets(inp, gv, seat);
        if (!chosen) return { type: "cancel" };
        return { type: "boardTargets", chosen };
      }
      return { type: "boardTargets", chosen: inp.candidates.slice(0, k) };
    }
    case "chooseBoolean": return { type: "decision", value: bot };
    case "chooseFromSelection": {
      const n = Math.max(inp.minTotal, bot ? Math.min(1, inp.maxTotal) : 0);
      return { type: "selectionDecision", chosenIndices: [...Array(Math.min(n, inp.options.length)).keys()] };
    }
    case "chooseCards": {
      // A bot searching or picking what to get takes as many as it may; otherwise (discard,
      // sacrifice, exile) as few as it must. Asked the very same thing again, it takes the most.
      const getting = bot && /search|library|reveal|hand|battlefield|return/i.test((inp.presentation && inp.presentation.description) || "");
      const n = getting || again ? Math.max(inp.min, inp.max) : inp.min;
      return { type: "chooseCardsDecision", chosenCardIds: inp.cards.slice(0, n).map((c) => c.id) };
    }
    case "chooseColor": { const o = {}; o[inp.validColors[0]] = inp.amount; return { type: "colorDecision", chosenColors: o }; }
    case "chooseNumber": return { type: "numberDecision", chosenNumber: inp.min };
    case "scry": return { type: "scryDecision", zoneCardIds: inp.zones.map((z, i) => (i === 0 ? inp.cards.map((c) => c.id) : [])) };
    case "reorder": return { type: "reorderDecision", orderedIds: inp.items.map((i) => i.id) };
    case "revealCards": return { type: "revealCardsAcknowledged" };
    case "diceRolled": return { type: "diceRolledAcknowledged" };
    case "chooseDamageAssignmentOrder": return { type: "damageAssignmentOrderDecision", orderedBlockerIds: inp.blockerIds };
    case "chooseCombatDamageAssignment": {
      const first = inp.blockerIds[0] || inp.defenderId;
      return { type: "combatDamageAssignmentDecision", assignments: first ? [{ assigneeId: first, damage: inp.totalDamage }] : [] };
    }
  }
  return null;
}

const pt0 = (gv) => playerTurn(gv);
// Run the game forward until a human seat has a real decision, or the game ends.
const recent = [];
const seenStack = new Set(); // stack items already shown to the player
let lastSig = "", sameCount = 0;
function advance() {
  let lastPay = null;
  for (let i = 0; i < 3000; i++) {
    trackMill();
    const { seat, view } = pending();
    const gv = view.state.gameView;
    if (seat < 0 || gv.gameOver || (view.prompt && view.prompt.input.type === "gameOver")) {
      return { seat: seat < 0 ? 0 : seat, state: view.state, prompt: null, over: true, log: autoLog.splice(0), playerTurn: playerTurn(gv), milled: takeMilled() };
    }
    const inp = view.prompt.input;
    const mode = seats[seat];
    const sig = seat + "|" + inp.type + "|" + JSON.stringify(inp.presentation || "") + "|" + (inp.cards || inp.candidates || inp.options || []).length + "|" + gv.turn + "|" + gv.step;
    // choices (not ordinary priority or paying) that come straight back unchanged
    const choice = !/^(chooseAction|payManaCost)$/.test(inp.type);
    sameCount = choice && sig === lastSig ? sameCount + 1 : 0; lastSig = sig; again = sameCount >= 3;
    if (sameCount >= 12 && seats[seat] !== "human") throw new Error(`A bot got stuck answering the same choice (${inp.type}: ${(inp.presentation && inp.presentation.description) || ""}) on turn ${gv.turn}.`);
    recent.push(`${gv.players[seat] ? gv.players[seat].name : "seat " + seat} (${mode}) ${inp.type}${inp.type === "chooseAction" ? "" : ""} T${gv.turn} ${gv.step}${gv.stack.length ? " stack " + gv.stack.length : ""}`);
    if (recent.length > 60) recent.shift();
    // Every human seat has lost: the rest is bots playing each other; stop here.
    const humansLeft = seats.some((m, s) => m === "human" && !/lost|out|conceded/i.test(String((gv.players[s] || {}).status || "")) && !((gv.players[s] || {}).hasLost));
    if (!humansLeft) return { seat: seats.indexOf("human"), state: view.state, prompt: null, over: true, log: autoLog.splice(0), playerTurn: pt0(gv), milled: takeMilled() };
    const pt = playerTurn(gv);
    if (mode === "human") {
      // Unless the player asked to stop at every step, pass for them where there is nothing
      // to decide: no stack and not their own main phase, or a stack they cannot or need not answer.
      if (inp.type === "chooseAction" && !opts.fullControl) {
        const mine = "player-" + seat;
        const real = inp.actions.filter((a) => a.type === "cast" || (a.type === "activateAbility" && !a.isManaAbility));
        const floating = inp.actions.some((a) => a.type === "undoMana");
        const main = gv.activePlayerId === mine && (gv.step === "main1" || gv.step === "main2");
        // Always stop at the start of your own first main phase, so you see every draw.
        const firstMain = !gv.stack.length && gv.activePlayerId === mine && gv.step === "main1" && stoppedMain !== seat + ":" + gv.turn;
        if (firstMain) stoppedMain = seat + ":" + gv.turn;
        // Your own main phases always wait for you: the turn moves on only when you press
        // Combat or End turn, never because nothing in hand is castable right now.
        // Anything new on the stack (your spells and triggers too, and every opponent's) stops
        // here once, so you see it and what it does before it resolves.
        const fresh = opts.showStack !== false && gv.stack.some((s) => !seenStack.has(s.id));
        const quiet = firstMain || fresh ? false : gv.stack.length
          ? real.length === 0 || gv.stack.every((s) => s.controllerId === mine)
          : !main;
        if (quiet && !floating) {
          game.manabrewRespond(seat, view.prompt.promptId, { type: "chooseAction", output: { type: "pass", exhaustStack: false } });
          continue;
        }
      }
      for (const s of gv.stack) seenStack.add(s.id);
      return { seat, state: view.state, prompt: view.prompt, over: false, log: autoLog.splice(0), playerTurn: pt, milled: takeMilled() };
    }
    const key = inp.type === "payManaCost" ? seat + ":" + inp.cardId : null;
    const out = autoAnswer(inp, gv, seat, mode, key !== null && key === lastPay);
    lastPay = key;
    if (!out) throw new Error("The engine asked something this app cannot answer yet: " + inp.type);
    try {
      game.manabrewRespond(seat, view.prompt.promptId, { type: inp.type, output: out });
    } catch (e) {
      // A refused automatic answer must not stall the table: fall back to the safest reply once.
      if (inp.type === "chooseAction") throw e;
      throw new Error("Automatic seat could not answer " + inp.type + ": " + String(e).slice(0, 200));
    }
  }
  // Say what was repeating, so the cause can be found from a screenshot.
  const counts = {}; for (const r of recent) counts[r] = (counts[r] || 0) + 1;
  const top = Object.entries(counts).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, n]) => `${n}× ${k}`).join("; ");
  throw new Error("The automatic seats took too many steps without reaching your turn. Repeating: " + top);
}

// Rebuild a game after a page reload: same seed and decks, then the player's answers in order.
// The engine is deterministic for a given seed, so this lands on the same position.
function replay({ start: startArgs, fullControl, events }) {
  opts.fullControl = !!fullControl;
  let res = start(startArgs);
  let done = 0;
  for (const ev of events) {
    if (ev.opt) { Object.assign(opts, ev.opt); done++; continue; }
    if (ev.companion) { res = companionToHand(ev.companion); done++; continue; }
    if (!res.prompt || res.prompt.input.type !== ev.type) return Object.assign(res, { replayed: done, diverged: true, milled: {} });
    game.manabrewRespond(res.seat, res.prompt.promptId, { type: ev.type, output: ev.output });
    res = advance();
    done++;
  }
  return Object.assign(res, { replayed: done, diverged: false, milled: {} });
}

// A companion comes into the game from outside it: the engine builds it from its card face and
// puts it in its owner's hand (it has no Commander-game sideboard to take it from).
function companionToHand({ seat, face }) {
  game.createCustomCard({ draft: { layout: "single", faces: [face] }, playerIndex: seat, zoneName: "hand" });
  return advance();
}
function respond({ seat, promptId, type, output }) {
  game.manabrewRespond(seat, promptId, { type, output });
  return advance();
}

function post(m) { self.postMessage(m); }

self.onmessage = async (ev) => {
  const { id, cmd, args } = ev.data;
  try {
    let result;
    if (cmd === "boot") result = await boot();
    else if (cmd === "start") result = clean(start(args));
    else if (cmd === "respond") result = clean(respond(args));
    else if (cmd === "refresh") result = clean(advance());
    else if (cmd === "replay") result = clean(replay(args));
    else if (cmd === "options") { Object.assign(opts, args); result = true; }
    else if (cmd === "companion") result = clean(companionToHand(args));
    else throw new Error("Unknown request " + cmd);
    post({ id, ok: true, result });
  } catch (e) {
    post({ id, ok: false, error: String(e && e.message ? e.message : e) });
  }
};
