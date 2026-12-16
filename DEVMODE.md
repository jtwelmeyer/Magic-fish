# Dev mode (tuning) — spec

Dev mode adds deck-building tools to the game. It is a switch in the ☰ menu, off by default. When it's off, the table stays as it is.

Status: **spec only**. Card votes (▲▼ in the enlarged card, "Copy card votes" in the menu) already exist; everything else below is to build.

## 1. Opening-hand lab (no game needed)
Deal 1,000 opening hands, plus the first few draws, from a deck and score them.
- **MPH (mana per hand):** average mana available on turns 1–5. Counts lands, mana rocks and ramp spells.
- **Fit:** how well the deck's spells line up with that mana. It's the share of turns where you have something castable that uses most of your mana.
- **Flood / screw:** the share of games with 6+ lands and nothing to cast by turn 6 (flood), or fewer than 3 lands by turn 4 (screw). Flood hands are still marked "worth a bluff" if they hold an instant.
- Output is one row per deck, so it can go into the Decks sheet as new columns.

## 2. Card votes (done) → sheet
▲▼ on any card, with ups and downs counted separately. A ▲ while you're still short of mana counts as "waiting on mana" (it showed up ahead of curve). Export with "Copy card votes" and paste it to Claude to add to the Decks sheet.

## 3. Combo tags
Cards that are part of a known infinite combo (from the Commander Spellbook data) get a small tag. When both halves of a combo are in hand or on the battlefield, a banner says so.

## 4. Saved shuffle
Lock the current shuffle so the same game can be replayed after swapping cards. That lets you compare two versions of a deck on the same draws.

## 5. Hot swap
Swap one card in the deck for another between games. The deck list keeps a change log, so it's easy to undo.

## 6. Rewind
Step back one decision, or to the start of the turn. Done by replaying the saved answers, which resume-after-reload already does.

## 7. Autopilot for your seat
Claude writes autopilot rules from your plain-word strategy notes for a deck (for example "hold removal for flyers, attack only when I have 3+ creatures"). The autopilot then plays the deck so you can watch or speed through games. Rules are stored per deck.

## 8. Better opponents
The current "Bot" plays random legal moves. There are three options, from least to most effort:

| Option | How it plays | Cost / upkeep | Notes |
|---|---|---|---|
| **A. Rule-based bot** (recommended first) | Plays a land every turn. Casts the biggest spell it can afford, creatures first. Attacks when the attacker survives or the attack is lethal. Blocks to avoid lethal or to trade up. Aims removal at the biggest threat. | Free, offline, instant | Runs in the existing engine worker and makes no network calls. Each deck can get a style tweak: aggro, control or combo. |
| **B. Look-ahead bot** | Option A, plus it tries each candidate move on a copy of the game (the engine supports in-memory save points) and keeps the one that scores best: life, board power and cards. | Free, offline, slower turns | A clear step up in play strength, with no outside service. |
| **C. AI opponent (Claude)** | Sends the board to Claude each turn and plays its answer. | Needs an API key and a small cost per game; needs a connection; turns take seconds | Strongest and can explain its plays. Better as an on-request "coach" or "what would you do?" button than as the default opponent. |

Recommended order: **A → B**, and add **C** only as an optional coach button.

## Order to build
1. Rule-based bot (8A). This fixes how weak the opponents are today.
2. Opening-hand lab (1). This is the biggest deck-building payoff.
3. Rewind (6) and saved shuffle (4). Both reuse what save/replay already does.
4. Combo tags (3), hot swap (5), look-ahead bot (8B), autopilot (7).
