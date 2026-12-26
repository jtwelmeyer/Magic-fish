"""What you own, from a ManaBox collection export (.csv).

Counts binders and decks only. Lists (want lists, trackers, archives) are not owned cards, and tokens
are not cards, even when a token shares a real card's name (Llanowar Elves, Storm Crow...)."""
import collections, csv, json

def real_sets(index_path):
    """Set codes that hold real cards, so token sets (tblb, tm3c...) are not among them."""
    cards = (json.loads(line)[1] for line in open(index_path, encoding="utf-8"))
    return {p[0] for c in cards if c.get("l") != "token" for p in c["*"]}

def is_token_set(code, sets):
    """ManaBox names a set's tokens "T" + its code: TBLB for BLB. TMP and TSP are real sets."""
    code = code.lower()
    return code not in sets and code[:1] == "t" and code[1:] in sets

def owned_rows(csv_path, sets):
    for r in csv.DictReader(open(csv_path, encoding="utf-8-sig")):
        kind = (r.get("Binder Type") or "").strip().lower()
        if kind not in ("binder", "deck"): continue                      # lists are not owned
        if r["Binder Name"].strip().lower() == "tokens": continue
        if is_token_set(r["Set code"], sets): continue
        yield r, kind

def owned(csv_path, sets):
    """name -> {"q": copies, "in": decks it is in, "id": a Scryfall id for the picture}"""
    out = collections.OrderedDict()
    for r, kind in owned_rows(csv_path, sets):
        x = out.setdefault(r["Name"], {"q": 0, "in": set(), "id": r["Scryfall ID"]})
        x["q"] += int(r["Quantity"])
        if kind == "deck": x["in"].add(r["Binder Name"])
    return out
