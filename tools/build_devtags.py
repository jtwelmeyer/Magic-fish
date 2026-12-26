"""Dev-mode data. Writes:
  data/devtags.json    per deck: role tags per card, combos it can assemble, sideboard suggestions
  data/collection.json the owned collection (legal cards) with text, art and role tags
Inputs: data/decks.json, data/cards.json, Spellbook variants.json.gz (argv[1]),
        Scryfall oracle-cards.json (argv[2]), ManaBox collection .csv (argv[3]),
        cards.jsonl from github.com/taw/magic-search-engine index/ (argv[4], tells tokens from cards).
Only the collection changed? update_collection.py does that without the two large downloads."""
import collections, gzip, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from owned import owned as owned_cards, real_sets
from roles import tags_for, role_recs
oracle = {}
for c in json.load(open(sys.argv[2])):
    if c.get("layout") in ("token", "art_series", "double_faced_token", "emblem"): continue  # a token can share a card's name
    if c.get("name") not in oracle: oracle[c["name"]] = c
def text_of(o):
    if o.get("oracle_text"): return o["oracle_text"]
    return "\n".join(f.get("oracle_text", "") for f in o.get("card_faces", []))
cards = json.load(open("data/cards.json")); decks = json.load(open("data/decks.json"))
def tags(name):
    o = oracle.get(name) or {}; c = cards.get(name) or {}
    return tags_for(text_of(o) or c.get("oracleText") or c.get("text") or "", o.get("type_line") or c.get("typeLine") or " ".join(c.get("types") or []), bool(o.get("game_changer")))
# collection
front = {n.split(" // ")[0]: n for n in oracle}
owned = collections.Counter(); where = collections.defaultdict(set)
for name, x in owned_cards(sys.argv[3], real_sets(sys.argv[4])).items():
    n = name if name in oracle else front.get(name.split(" // ")[0])
    if not n or oracle[n]["legalities"].get("commander") != "legal": continue
    owned[n] += x["q"]; where[n] |= x["in"]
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
    # Suggestions: owned, in colour identity, not in the deck. Combo completers first, then roles the deck is short on.
    recs = [{"n": m, "why": f"completes {k} combo{'s' if k > 1 else ''}: {nearwhy[m]}"} for m, k in near.most_common(8)]
    recs = role_recs(d, t, col, dci, pool, recs)
    # Near combos: one card short. Prefer ones you own, then short ones; keep a manageable list.
    seenn = set(); nl = []
    for x in sorted(nearlist, key=lambda x: (not x["owned"], len(x["pieces"]))):
        k = tuple(x["pieces"])
        if k in seenn: continue
        seenn.add(k); nl.append(x)
    out[d["name"]] = {"tags": t, "combos": dc, "near": nl[:80], "recs": recs, "ci": "".join(sorted(dci))}
json.dump(out, open("data/devtags.json", "w"), separators=(",", ":"))
print(len(out), "decks;", len(col), "collection cards;", sum(len(v["recs"]) for v in out.values()), "suggestions")
