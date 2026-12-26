"""Refresh the owned collection after a new ManaBox export. One command, no Scryfall download:

  python tools/update_collection.py ManaBox_Collection.csv cards.jsonl banlist_history.json

cards.jsonl and banlist_history.json are in the index/ folder of github.com/taw/magic-search-engine.
Writes data/collection.json, and refreshes the owned-card parts of data/devtags.json (which missing
combo pieces you own, and the sideboard suggestions). The combo list itself comes from build_devtags.py."""
import collections, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from owned import owned, real_sets
from roles import tags_for, role_recs
csv_path, index_path, ban_path = sys.argv[1:4]
index = dict(json.loads(line) for line in open(index_path, encoding="utf-8"))
banned = {}
for step in json.load(open(ban_path, encoding="utf-8"))["commander"]:
    banned.update(step.get("changes", {}))
NOT_DECK = {"Plane", "Phenomenon", "Scheme", "Vanguard", "Conspiracy", "Dungeon", "Attraction", "Stickers", "Hero"}
old = {c["n"]: c for c in json.load(open("data/collection.json", encoding="utf-8"))}
low = {n.lower(): n for n in index}
up = lambda s: re.sub(r"\{[^}]*\}", lambda m: m.group(0).upper(), s or "")
order = lambda s: "".join(sorted((s or "").upper()))
def type_line(c):
    left = " ".join((c.get("tp") or []) + (c.get("t") or [])); right = " ".join(c.get("tb") or [])
    return left + (" — " + right if right else "")
def record(name, x):
    parts = [low.get(p.lower()) for p in name.split(" // ")]
    if not parts[0]: return None, "not a known card"
    faces = index[parts[0]].get("ns") or [parts[0]]
    if len(faces) > 1 and index[faces[0]].get("l") == "meld": faces = [parts[0]]
    f = [index[n] for n in faces if n in index]; full = " // ".join(faces)
    if any(banned.get(n) == "banned" for n in faces): return None, "banned in Commander"
    if f[0].get("fu"): return None, "joke card"
    if NOT_DECK & set(f[0].get("t") or []): return None, "not a deck card"
    # Keep what is already there: same card, only the copies and decks change.
    c = dict(old.get(full) or old.get(name) or {})
    if not c:
        i = x["id"]; text = "\n".join(p.get("o") or "" for p in f); ty = " // ".join(type_line(p) for p in f)
        s = lambda k: str(f[0][k]) if len(f) == 1 and k in f[0] else None
        c = {"n": full, "q": 0, "mc": up(f[0].get("m")), "cmc": float(f[0].get("v") or 0), "ty": ty, "tx": text[:400],
             "ci": order(f[0].get("ci")), "img": f"https://cards.scryfall.io/normal/front/{i[0]}/{i[1]}/{i}.jpg",
             "p": s("p"), "t": s("to"), "tg": tags_for(text, ty, bool(f[0].get("gc"))), "in": []}
    return c, None
col, skipped = {}, collections.defaultdict(list)
for name, x in owned(csv_path, real_sets(index_path)).items():
    c, why = record(name, x)
    if not c: skipped[why].append(name); continue
    if c["n"] in col: c = col[c["n"]]; c["q"] += x["q"]; c["in"] = sorted(set(c["in"]) | x["in"])
    else: c["q"] = x["q"]; c["in"] = sorted(x["in"]); col[c["n"]] = c
col = [col[n] for n in sorted(col)]
names = {c["n"] for c in col}
json.dump(col, open("data/collection.json", "w"), separators=(",", ":"))
# Per deck: owned flags on near combos, then suggestions.
decks = {d["name"]: d for d in json.load(open("data/decks.json", encoding="utf-8"))}
dev = json.load(open("data/devtags.json", encoding="utf-8"))
for deck, v in dev.items():
    d = decks[deck]; pool = set(d["cards"]) | set(d["commanders"]) | ({d["companion"]} if d.get("companion") else set())
    was = {r["n"]: r["why"] for r in v["recs"] if r["why"].startswith("completes")}
    for x in v["near"]: x["owned"] = x["missing"] in names
    v["near"].sort(key=lambda x: (not x["owned"], len(x["pieces"])))
    near = collections.Counter(x["missing"] for x in v["near"] if x["owned"] and x["missing"] not in pool)
    recs = [{"n": n, "why": w} for n, w in was.items() if n in names]
    for n, k in near.most_common():
        if len(recs) >= 8: break
        if n not in was:
            makes = next(x["makes"] for x in v["near"] if x["missing"] == n)
            recs.append({"n": n, "why": f"completes {k} combo{'s' if k > 1 else ''}: {makes}"})
    v["recs"] = role_recs(d, v["tags"], col, set(v["ci"]), pool, recs)
json.dump(dev, open("data/devtags.json", "w"), separators=(",", ":"))
print(len(col), "cards,", sum(c["q"] for c in col), "copies;", len(names - set(old)), "added,", len(set(old) - names), "removed")
for why, n in skipped.items(): print(" left out,", why + ":", len(n), n[:200])
