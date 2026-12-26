# Magic fish

A phone-first Magic: The Gathering Commander table for goldfishing a deck or piloting every seat yourself.

**Play:** https://jtwelmeyer.github.io/Magic-fish/ — on iPhone, open in Safari and use Share → Add to Home Screen.

- `index.html`, `app.js`, `worker.js`: the whole app. Static files, no server.
- `engine/`: the Ironsmith rules engine (`ironsmith-wasm` 1.0.4 from npm); the WebAssembly file is gzipped and unpacked in the browser.
- `data/`: decks and card text, built by `tools/build_data.py` from Forge `.dck` files and Scryfall's `oracle-cards.json`.
- `data/collection.json`: the cards you own. After a new ManaBox export, refresh it with `tools/update_collection.py`. It counts binders and decks, not lists or tokens.
- `tools/`: the ManaBox-to-Forge converter (`manabox_to_forge.py`, with `commanders.json`), the data builder and a headless test script.

The page draws only what the engine reports and offers only the choices the engine says are legal.

Unofficial fan project. Not affiliated with Wizards of the Coast. Card text from Scryfall. Check the Ironsmith project's licence before sharing this beyond personal use.
