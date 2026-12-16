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

function start({ names, decks, life, seed, modes }) {
  seats = modes; millMemo = null; milledAcc = {};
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

// Answers for seats nobody is piloting. "passive" never does anything it can avoid;
// "bot" plays lands and spells at random and attacks. Neither is a real opponent.
function autoAnswer(inp, gv, seat, mode, repeatedPay) {
  const who = gv.players[seat] ? gv.players[seat].name : "Seat " + (seat + 1);
  const bot = mode === "bot";
  switch (inp.type) {
    case "mulligan": return { type: "mulliganDecision", keep: true };
    case "mulliganPutBack": return { type: "mulliganPutBackDecision", cardIds: inp.handCardIds.slice(0, inp.count) };
    case "chooseAction": {
      if (bot) {
        const acts = inp.actions.filter((a) => a.type === "cast" || (a.type === "activateAbility" && !a.isManaAbility));
        if (acts.length && rand() < 0.8) {
          const lands = acts.filter((a) => a.type === "cast" && /^Play /.test(a.label || ""));
          const a = lands[0] || acts[Math.floor(rand() * acts.length)];
          autoLog.push(`Turn ${playerTurn(gv)[gv.activePlayerId] || 1}: ${who} — ${a.label || cardName(gv, a.cardId) + ": " + (a.description || "ability")}`);
          return { type: "act", actionId: a.id };
        }
      }
      return { type: "pass", exhaustStack: false };
    }
    case "payManaCost": return repeatedPay ? { type: "cancel" } : { type: "pay", auto: true };
    case "chooseAttackers": {
      const a = bot ? inp.attackers.filter(() => rand() < 0.7) : inp.attackers.filter((x) => x.mustAttack);
      if (a.length) autoLog.push(`Turn ${playerTurn(gv)[gv.activePlayerId] || 1}: ${who} attacks with ${a.map((x) => cardName(gv, x.attackerId)).join(", ")}`);
      return { type: "declareAttackers", assignments: a.map((x) => ({ attackerId: x.attackerId, targetId: x.validTargetIds[Math.floor(rand() * x.validTargetIds.length)] })) };
    }
    case "chooseBlockers": {
      const out = [];
      if (bot) {
        const used = new Set();
        for (const at of inp.attackers) {
          const b = at.validBlockerIds.find((id) => !used.has(id));
          if (b && rand() < 0.4) { used.add(b); out.push({ blockerId: b, attackerId: at.attackerId }); }
        }
      }
      return { type: "declareBlockers", assignments: out };
    }
    case "chooseBoardTargets": {
      const k = Math.max(inp.minTargets, bot ? Math.min(inp.maxTargets, 1) : 0);
      if (inp.candidates.length < k && inp.cancellable) return { type: "cancel" };
      const pool = inp.candidates.slice();
      const chosen = [];
      while (chosen.length < k && pool.length) chosen.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
      return { type: "boardTargets", chosen };
    }
    case "chooseBoolean": return { type: "decision", value: bot ? rand() < 0.5 : false };
    case "chooseFromSelection": {
      const n = Math.max(inp.minTotal, bot ? Math.min(1, inp.maxTotal) : 0);
      return { type: "selectionDecision", chosenIndices: [...Array(Math.min(n, inp.options.length)).keys()] };
    }
    case "chooseCards": return { type: "chooseCardsDecision", chosenCardIds: inp.cards.slice(0, inp.min).map((c) => c.id) };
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

// Run the game forward until a human seat has a real decision, or the game ends.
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
        const quiet = firstMain ? false : gv.stack.length
          ? real.length === 0 || gv.stack.every((s) => s.controllerId === mine)
          : !main;
        if (quiet && !floating) {
          game.manabrewRespond(seat, view.prompt.promptId, { type: "chooseAction", output: { type: "pass", exhaustStack: false } });
          continue;
        }
      }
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
  throw new Error("The automatic seats took too many steps without reaching your turn.");
}

// Rebuild a game after a page reload: same seed and decks, then the player's answers in order.
// The engine is deterministic for a given seed, so this lands on the same position.
function replay({ start: startArgs, fullControl, events }) {
  opts.fullControl = !!fullControl;
  let res = start(startArgs);
  let done = 0;
  for (const ev of events) {
    if (ev.opt) { Object.assign(opts, ev.opt); done++; continue; }
    if (!res.prompt || res.prompt.input.type !== ev.type) return Object.assign(res, { replayed: done, diverged: true, milled: {} });
    game.manabrewRespond(res.seat, res.prompt.promptId, { type: ev.type, output: ev.output });
    res = advance();
    done++;
  }
  return Object.assign(res, { replayed: done, diverged: false, milled: {} });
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
    else throw new Error("Unknown request " + cmd);
    post({ id, ok: true, result });
  } catch (e) {
    post({ id, ok: false, error: String(e && e.message ? e.message : e) });
  }
};
