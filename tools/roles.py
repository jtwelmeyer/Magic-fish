"""Role tags and sideboard suggestions, shared by build_devtags.py and update_collection.py."""
import collections, re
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
def tags_for(text, type_line, gc):
    out = []
    if "Land" in (type_line or "") and "Creature" not in (type_line or ""): out.append("land")
    else:
        for k, rx in ROLES.items():
            if re.search(rx, text or "", re.I): out.append(k)
    if gc: out.append("gc")
    return out
WANT = {"ramp": 10, "draw": 10, "removal": 8, "protection": 4, "recursion": 3, "interaction": 5}
def role_recs(deck, tags, col, dci, pool, recs):
    """Adds owned cards, in the deck's colours, for each role the deck is short on."""
    counts = collections.Counter(r for n in deck["cards"] for r in tags.get(n, []))
    recs = list(recs); have = {r["n"] for r in recs}
    for r in [r for r, k in WANT.items() if counts[r] < k]:
        cand = [x for x in col if set(x["ci"]) <= dci and x["n"] not in pool and x["n"].split(" // ")[0] not in pool
                and r in x["tg"] and x["n"] not in have and x["cmc"] <= 4]
        cand.sort(key=lambda x: (x["cmc"], -len(x["in"])))
        for x in cand[:3]: recs.append({"n": x["n"], "why": f"{r} (deck has {counts[r]})"}); have.add(x["n"])
    return recs[:20]
