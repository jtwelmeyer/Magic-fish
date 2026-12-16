"""Dev-mode data. Writes:
  data/devtags.json    per deck: role tags per card, combos it can assemble, sideboard suggestions
  data/collection.json the owned collection (legal cards) with text, art and role tags
Inputs: data/decks.json, data/cards.json, Spellbook variants.json.gz (argv[1]),
        Scryfall oracle-cards.json (argv[2]), ManaBox collection pickle (argv[3])."""
import gzip, json, re, sys, pickle, collections
ROLES = {
  "ramp": r"\badd \{|\badd (one|two|three) mana|\badd an amount of|search your library for (a|up to \w+) (basic )?land|put (a|up to \w+) land cards? from your hand onto the battlefield",
  "tutor": r"search your library for (a|an|any|up to \w+) (card|creature|instant|sorcery|artifact|enchantment|planeswalker|equipment|aura|legendary)",
  "draw": r"\bdraws? (a|two|three|four|x|\w+) cards?|draw cards equal",
  "removal": r"destroy (target|all|each)|exile (target|all|each) (creature|permanent|nonland|artifact|enchantment|planeswalker)|deals? \w+ damage to (any target|target creature|each creature)|return target (creature|nonland permanent) to (its|their) owner'?s? hand",
  "protection": r"\b(hexproof|indestructible|shroud|protection from|phases? out)\b|\bward\b",
  "storm": r"\bstorm\b|magecraft|whenever you cast (an|your) (instant|sorcery|noncreature)|copy (target|that) (instant|sorcery|spell)",
  "gyhate": r"exile (target|all|each)[^.]*graveyard|exile all cards from|cards in graveyards can't|graveyards? lose|from (a|any|target) (player's )?graveyard[^.]*exile",
  "recursion": r"return (target|up to \w+|all|each)[^.]*from your graveyard|from your graveyard (to|onto) (your hand|the battlefield)|cast [^.]* from your graveyard",
  "buff": r"\+\d+/\+\d+|gets? \+\d|gains? (flying|trample|double strike|first strike|haste|lifelink)|creatures you control (get|gain|have)",
  "interaction": r"counter target|tap target|can't (attack|block)|sacrifices? (a|an|target)|loses? all abilities|doesn't untap",
  "hug": r"each player (draws|may draw|may put|gains|creates)|each opponent (draws|may draw)|target player draws|each other player",
  "mill": r"\bmills? (a|one|two|three|four|five|six|seven|eight|nine|ten|x|\d+|that many|half)|\bmill\b",
  "lifegain": r"gains? (\d+|x|that much|an amount of|life equal)|you gain life|\blifelink\b",
  "etb": r"\benters\b|enters the battlefield",
  "ltb": r"leaves the battlefield|\bdies\b|put into a graveyard from the battlefield",
  "trigger": r"\b(whenever|at the beginning of)\b|\b(landfall|enrage|magecraft|constellation|heroic|alliance|prowess)\b",
}
oracle = {}
for c in json.load(open(sys.argv[2])):
    if c.get("name") not in oracle: oracle[c["name"]] = c
def text_of(o):
    if o.get("oracle_text"): return o["oracle_text"]
    return "\n".join(f.get("oracle_text", "") for f in o.get("card_faces", []))
def tags_for(name, text, type_line, gc):
    out = []
    if "Land" in (type_line or "") and "Creature" not in (type_line or ""): out.append("land")
    else:
        for k, rx in ROLES.items():
            if re.search(rx, text or "", re.I): out.append(k)
    if gc: out.append("gc")
    return out
cards = json.load(open("data/cards.json")); decks = json.load(open("data/decks.json"))
def tags(name):
    o = oracle.get(name) or {}; c = cards.get(name) or {}
    return tags_for(name, text_of(o) or c.get("oracleText") or c.get("text") or "", o.get("type_line") or c.get("typeLine") or " ".join(c.get("types") or []), bool(o.get("game_changer")))
# collection
coll = pickle.load(open(sys.argv[3], "rb"))
owned = collections.Counter(); where = collections.defaultdict(set)
for x in coll:
    if x.get("legal") != "legal": continue
    owned[x["name"]] += x.get("qty", 1)
    if x.get("btype") == "deck": where[x["name"]].add(x["binder"])
col = []
for n, q in sorted(owned.items()):
    o = oracle.get(n)
    if not o: continue
    img = (o.get("image_uris") or (o.get("card_faces") or [{}])[0].get("image_uris") or {}).get("normal", "")
    col.append({"n": n, "q": q, "mc": o.get("mana_cost") or ((o.get("card_faces") or [{}])[0].get("mana_cost", "")), "cmc": o.get("cmc", 0),
                "ty": o.get("type_line", ""), "tx": text_of(o)[:400], "ci": "".join(o.get("color_identity", [])), "img": img,
                "p": o.get("power"), "t": o.get("toughness"), "tg": tags(n), "in": sorted(where[n])})
json.dump(col, open("data/collection.json", "w"), separators=(",", ":"))
owned_names = set(owned)
# combos
vs = json.load(gzip.open(sys.argv[1])); vs = vs["variants"] if isinstance(vs, dict) else vs
combos = []
for v in vs:
    names = frozenset(u["card"]["name"] for u in v["uses"])
    if len(names) <= 4 and not v.get("requires"): combos.append((names, ", ".join(p["feature"]["name"] for p in v.get("produces", [])[:2])))
ci_of = {n: set(o.get("color_identity", [])) for n, o in oracle.items()}
out = {}
for d in decks:
    pool = set(d["cards"]) | set(d["commanders"]) | ({d["companion"]} if d.get("companion") else set())
    dci = set().union(*[ci_of.get(n, set()) for n in d["commanders"]]) if d["commanders"] else set("WUBRG")
    fits = lambda n: n in ci_of and ci_of[n] <= dci and n not in pool
    dc, seen, near = [], set(), collections.Counter()
    nearwhy = {}; nearlist = []
    for names, prod in combos:
        miss = names - pool
        if not miss and names not in seen: seen.add(names); dc.append({"pieces": sorted(names), "makes": prod})
        elif len(miss) == 1:
            m = next(iter(miss))
            if m in ci_of and ci_of[m] <= dci and len(names) - 1 >= 1:
                nearlist.append({"pieces": sorted(names), "missing": m, "owned": m in owned_names, "makes": prod})
            if m in owned_names and fits(m): near[m] += 1; nearwhy.setdefault(m, prod)
    dc.sort(key=lambda x: len(x["pieces"])); dc = dc[:60]
    pieces = {n for x in dc for n in x["pieces"]}
    t = {}
    for n in pool:
        tg = tags(n) + (["combo"] if n in pieces else [])
        if tg: t[n] = tg
    counts = collections.Counter(r for n in d["cards"] for r in t.get(n, []))
    # Suggestions: owned, in colour identity, not in the deck. Combo completers first, then roles the deck is short on.
    want = {"ramp": 10, "draw": 10, "removal": 8, "protection": 4, "recursion": 3, "interaction": 5}
    short = [r for r, k in want.items() if counts[r] < k]
    recs = [{"n": m, "why": f"completes {k} combo{'s' if k > 1 else ''}: {nearwhy[m]}"} for m, k in near.most_common(8)]
    have = {r["n"] for r in recs}
    for r in short:
        cand = [x for x in col if fits(x["n"]) and r in x["tg"] and x["n"] not in have and x["cmc"] <= 4]
        cand.sort(key=lambda x: (x["cmc"], -len(x["in"])))
        for x in cand[:3]: recs.append({"n": x["n"], "why": f"{r} (deck has {counts[r]})"}); have.add(x["n"])
    # Near combos: one card short. Prefer ones you own, then short ones; keep a manageable list.
    seenn = set(); nl = []
    for x in sorted(nearlist, key=lambda x: (not x["owned"], len(x["pieces"]))):
        k = tuple(x["pieces"])
        if k in seenn: continue
        seenn.add(k); nl.append(x)
    out[d["name"]] = {"tags": t, "combos": dc, "near": nl[:80], "recs": recs[:20], "ci": "".join(sorted(dci))}
json.dump(out, open("data/devtags.json", "w"), separators=(",", ":"))
print(len(out), "decks;", len(col), "collection cards;", sum(len(v["recs"]) for v in out.values()), "suggestions")
