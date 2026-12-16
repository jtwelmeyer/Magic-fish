"""Build data/devtags.json: role tags per card in each deck (land, ramp, tutor, draw, removal,
game changer, combo piece) and the combos each deck can assemble, for dev mode's live odds.
Inputs: data/decks.json, data/cards.json, Commander Spellbook variants.json.gz (path as argv[1])."""
import gzip, json, re, sys
GC = set(x.strip() for x in """Ad Nauseam, Ancient Tomb, Aura Shards, Bolas's Citadel, Braids, Cabal Minion, Chrome Mox, Crop Rotation, Cyclonic Rift, Demonic Consultation, Demonic Tutor, Displacer Kitten, Drannith Magistrate, Enlightened Tutor, Entomb, Farewell, Field of the Dead, Fierce Guardianship, Force of Will, Gaea's Cradle, Gamble, Gemstone Caverns, Gifts Ungiven, Glacial Chasm, Grand Arbiter Augustin IV, Grim Monolith, Griselbrand, Humility, Imperial Seal, Intuition, Jeska's Will, Lion's Eye Diamond, Mana Drain, Mana Vault, Mishra's Workshop, Mox Amber, Mox Diamond, Mox Opal, Mystical Tutor, Narset, Parter of Veils, Natural Order, Necropotence, Notion Thief, Opposition Agent, Orcish Bowmasters, Rhystic Study, Seedborn Muse, Serra's Sanctum, Smothering Tithe, Survival of the Fittest, Sylvan Primordial, Tainted Pact, Teferi's Protection, Tergrid, God of Fright, Thassa's Oracle, The One Ring, The Tabernacle at Pendrell Vale, Underworld Breach, Vampiric Tutor, Worldly Tutor""".replace("Braids, Cabal Minion", "Braids|Cabal Minion").replace("Narset, Parter of Veils", "Narset|Parter of Veils").replace("Tergrid, God of Fright", "Tergrid|God of Fright").split(","))
GC = {g.replace("|", ", ") for g in GC}
cards = json.load(open("data/cards.json")); decks = json.load(open("data/decks.json"))
def tags(name):
    c = cards.get(name) or {}
    t = (c.get("oracleText") or c.get("text") or ""); ty = c.get("types") or []
    out = []
    if "Land" in ty: out.append("land")
    else:
        if re.search(r"\badd \{|\badd (one|two|three) mana|\badd an amount of|search your library for (a|up to \w+) basic land|search your library for (a|up to \w+) land|put (a|up to \w+) land cards? from your hand onto the battlefield", t, re.I): out.append("ramp")
        if re.search(r"search your library for (a|an|any|up to \w+) (card|creature|instant|sorcery|artifact|enchantment|planeswalker|equipment|aura|legendary)", t, re.I): out.append("tutor")
        if re.search(r"\bdraws? (a|two|three|four|x|\w+) cards?|draw cards equal", t, re.I): out.append("draw")
        if re.search(r"destroy (target|all|each)|exile (target|all|each)|deals? \w+ damage to (any target|target creature|each creature)|return target .* to (its|their) owner'?s? hand|counter target", t, re.I): out.append("removal")
    if name in GC: out.append("gc")
    return out
vs = json.load(gzip.open(sys.argv[1]))
vs = vs["variants"] if isinstance(vs, dict) else vs
combos = []
for v in vs:
    names = frozenset(u["card"]["name"] for u in v["uses"])
    if len(names) <= 4: combos.append((names, ", ".join(p["feature"]["name"] for p in v.get("produces", [])[:2])))
out = {}
for d in decks:
    pool = set(d["cards"]) | set(d["commanders"]) | ({d["companion"]} if d.get("companion") else set())
    dc = []
    seen = set()
    for names, prod in combos:
        if names <= pool and names not in seen: seen.add(names); dc.append({"pieces": sorted(names), "makes": prod})
    dc.sort(key=lambda x: len(x["pieces"]))
    dc = dc[:60]
    pieces = {n for x in dc for n in x["pieces"]}
    t = {}
    for n in pool:
        tg = tags(n) + (["combo"] if n in pieces else [])
        if tg: t[n] = tg
    out[d["name"]] = {"tags": t, "combos": dc}
json.dump(out, open("data/devtags.json", "w"), separators=(",", ":"))
print(len(out), "decks;", sum(len(v["combos"]) for v in out.values()), "combos;", sum(1 for v in out.values() for t in v["tags"].values() if "gc" in t), "game changers")
