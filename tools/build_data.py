"""Build site/data/cards.json and decks.json from the Forge .dck files and Scryfall oracle data."""
import json, re, sys, os, glob
dck_dir, oracle, out = sys.argv[1:4]
by = {}
for c in json.load(open(oracle, encoding="utf-8")):
    if c.get("layout") in ("token", "art_series", "double_faced_token", "emblem"): continue
    for k in {c["name"], c["name"].split(" // ")[0]}:
        if k in by and by[k]["legalities"].get("commander") == "legal": continue
        by[k] = c
SUPER = {"Legendary", "Basic", "Snow", "World", "Ongoing"}
def card(name):
    c = by.get(name) or by.get(name.split(" // ")[0])
    if not c: return None
    faces = c.get("card_faces") or []
    f = faces[0] if faces and not c.get("oracle_text") else c
    tl = f.get("type_line") or c.get("type_line") or ""
    left, _, right = tl.partition(" — ")
    words = left.split()
    img = c.get("image_uris") or (faces[0].get("image_uris") if faces else None) or {}
    o = {"identity": {"id": c.get("oracle_id") or c["id"], "name": c["name"].split(" // ")[0], "setCode": (c.get("set") or "").upper(), "cardNumber": c.get("collector_number") or ""},
         "uris": {"small": "", "normal": img.get("normal", ""), "large": "", "png": "", "art_crop": img.get("art_crop", ""), "border_crop": ""},
         "color": "".join(c.get("colors") or f.get("colors") or []), "colorIdentity": c.get("color_identity") or [],
         "manaCost": f.get("mana_cost") or c.get("mana_cost") or "", "cmc": c.get("cmc") or 0,
         "types": [w for w in words if w not in SUPER], "subtypes": right.split() if right else [], "supertypes": [w for w in words if w in SUPER],
         "keywords": c.get("keywords") or [], "text": f.get("oracle_text") if f.get("oracle_text") is not None else (c.get("oracle_text") or ""),
         "layout": c.get("layout"), "typeLine": tl}
    o["oracleText"] = o["text"]
    if f.get("power") is not None: o["power"], o["toughness"] = f["power"], f["toughness"]
    if f.get("loyalty") is not None: o["loyalty"] = f["loyalty"]
    if len(faces) > 1:
        o["isDoubleFaced"] = c.get("layout") in ("transform", "modal_dfc")
        o["cardFaces"] = [{k2: v for k2, v in {"name": x.get("name"), "manaCost": x.get("mana_cost"), "typeLine": x.get("type_line"), "oracleText": x.get("oracle_text"), "power": x.get("power"), "toughness": x.get("toughness"), "loyalty": x.get("loyalty"), "defense": x.get("defense")}.items() if v is not None} for x in faces]
    return o
cards, decks, missing = {}, [], {}
for path in sorted(glob.glob(os.path.join(dck_dir, "*.dck")), key=str.lower):
    sec, d = "", {"name": "", "commanders": [], "cards": [], "companion": None}
    for line in open(path, encoding="utf-8"):
        s = line.strip()
        if not s: continue
        if s.startswith("["): sec = s; continue
        if sec == "[metadata]":
            if s.startswith("Name="): d["name"] = s[5:]
            continue
        m = re.match(r"(\d+) (.+)$", s)
        if not m: continue
        n, name = int(m.group(1)), m.group(2)
        key = name.split(" // ")[0]
        if key not in cards:
            c = card(name)
            if not c: missing.setdefault(d["name"], []).append(name); continue
            cards[key] = c
        if sec == "[Commander]": d["commanders"] += [key] * n
        elif sec == "[Main]": d["cards"] += [key] * n
        elif sec == "[Sideboard]": d["companion"] = key
    ci = set()
    for n in d["commanders"]: ci |= set(cards[n]["colorIdentity"])
    d["colors"] = "".join(x for x in "WUBRG" if x in ci)
    decks.append(d)
os.makedirs(out, exist_ok=True)
json.dump(cards, open(os.path.join(out, "cards.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
json.dump(decks, open(os.path.join(out, "decks.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(decks), "decks", len(cards), "cards", "missing", missing)
