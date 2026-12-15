#!/usr/bin/env python3
"""Convert a ManaBox collection CSV into Forge Commander deck files (.dck).

Usage:  python manabox_to_forge.py ManaBox_Collection.csv commanders.json oracle-cards.json out_folder

commanders.json maps each deck (binder) name to {"commander": [names], "companion": name}.
Decks short of 100 cards are topped up with basic lands split by the deck's colored mana symbols.
"""
import csv, json, sys, os, re, collections

def load_cards(path):
    by = {}
    for c in json.load(open(path, encoding="utf-8")):
        if c.get("layout") in ("token", "art_series", "double_faced_token", "emblem"):
            continue
        for k in {c["name"], c["name"].split(" // ")[0]}:
            if k in by and by[k]["legalities"].get("commander") == "legal":
                continue
            by[k] = c
    return by

def forge_name(name, card):
    # Forge wants "A // B" for split cards and the front face for everything else.
    if card and card.get("layout") == "split":
        return card["name"]
    return name.split(" // ")[0]

BASIC = {"W": "Plains", "U": "Island", "B": "Swamp", "R": "Mountain", "G": "Forest"}

def main(csv_path, cmd_path, cards_path, out_dir):
    by = load_cards(cards_path)
    cmd = json.load(open(cmd_path, encoding="utf-8"))
    decks = collections.OrderedDict()
    for r in csv.DictReader(open(csv_path, encoding="utf-8-sig")):
        if r["Binder Type"] != "deck":
            continue
        decks.setdefault(r["Binder Name"], collections.Counter())[r["Name"]] += int(r["Quantity"])
    os.makedirs(out_dir, exist_ok=True)
    report = []
    for deck, cards in decks.items():
        info = cmd.get(deck)
        if not info or not info.get("commander"):
            report.append((deck, "SKIPPED: no commander set", 0, 0, ""))
            continue
        commanders = info["commander"]; companion = info.get("companion")
        missing = [c for c in commanders if c not in cards and c.split(" // ")[0] not in {n.split(" // ")[0] for n in cards}]
        main_cards = collections.Counter(cards)
        for c in commanders + ([companion] if companion else []):
            for n in list(main_cards):
                if n == c or n.split(" // ")[0] == c:
                    main_cards[n] -= 1
                    if main_cards[n] <= 0: del main_cards[n]
        total = sum(main_cards.values()) + len(commanders)
        added = collections.Counter()
        if total < 100:
            pips = collections.Counter()
            ident = set()
            for c in commanders:
                ident |= set((by.get(c) or {}).get("color_identity", []))
            for n, q in main_cards.items():
                card = by.get(n) or by.get(n.split(" // ")[0])
                if not card: continue
                cost = card.get("mana_cost") or " ".join(f.get("mana_cost", "") for f in card.get("card_faces", []))
                for s in re.findall(r"\{([^}]+)\}", cost):
                    for col in s.split("/"):
                        if col in BASIC and (not ident or col in ident): pips[col] += q
            need = 100 - total
            if not pips:
                for col in (ident or {"W"}): pips[col] = 1
            tot = sum(pips.values()); left = need
            cols = sorted(pips, key=lambda c: -pips[c])
            for i, col in enumerate(cols):
                n = left if i == len(cols) - 1 else round(need * pips[col] / tot)
                n = min(n, left); added[BASIC[col]] += n; left -= n
            for k, v in added.items():
                if v: main_cards[k] += v
        lines = ["[metadata]", f"Name={deck}", "[Commander]"]
        lines += [f"1 {forge_name(c, by.get(c))}" for c in commanders]
        lines.append("[Main]")
        for n in sorted(main_cards):
            lines.append(f"{main_cards[n]} {forge_name(n, by.get(n) or by.get(n.split(' // ')[0]))}")
        if companion:
            lines += ["[Sideboard]", f"1 {forge_name(companion, by.get(companion))}"]
        safe = re.sub(r"[^A-Za-z0-9 _.-]", "", deck.replace("’", "")).strip() or "deck"
        open(os.path.join(out_dir, safe + ".dck"), "w", encoding="utf-8").write("\n".join(lines) + "\n")
        final = sum(main_cards.values()) + len(commanders)
        note = []
        if missing: note.append("commander not found in deck list: " + ", ".join(missing))
        if final != 100: note.append(f"deck has {final} cards")
        if not info.get("sure", True): note.append("commander is a guess")
        report.append((deck, " + ".join(commanders) + (f" (companion {companion})" if companion else ""), final, sum(added.values()), "; ".join(note)))
    with open(os.path.join(out_dir, "_conversion_report.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f); w.writerow(["Deck", "Commander", "Cards in file", "Basic lands added", "Notes"]); w.writerows(report)
    return report

if __name__ == "__main__":
    for row in main(*sys.argv[1:5]): print(" | ".join(str(x) for x in row))
