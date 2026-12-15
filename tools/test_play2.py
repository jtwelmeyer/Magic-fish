import sys, time, random
from playwright.sync_api import sync_playwright
out, mode, nsteps = sys.argv[1], sys.argv[2], int(sys.argv[3])
random.seed(5)
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page()
    errs = []
    pg.on("console", lambda m: errs.append(m.type + ": " + m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))
    pg.goto("http://localhost:8765/index.html")
    pg.wait_for_selector(".btn.gold", timeout=20000)
    if mode == "bot":
        pg.click("text=Add a seat")
        pg.select_option("#deck1", value=pg.eval_on_selector("#deck1", "e => [...e.options].find(o => o.text.includes('Mishra')).value"))
        pg.select_option("#mode1", "bot")
        pg.click("text=Deal the game")
    else:
        pg.click("text=Deal a goldfish game")
    t = time.time(); pg.wait_for_selector(".dock", timeout=300000); print("first prompt s", round(time.time() - t, 1))
    seen = {}; trail = []; shots = 0
    for i in range(nsteps):
        try: pg.wait_for_selector(".dock:not(.busy)", timeout=90000)
        except Exception as e: trail.append("TIMEOUT busy"); break
        toast = pg.query_selector(".toast")
        if toast: trail.append("TOAST: " + toast.inner_text()[:200]); toast.click()
        ask = pg.inner_text(".dock .ask") if pg.query_selector(".dock .ask") else "?"
        where = pg.inner_text(".top .where")
        kind = ask.split(" for ")[0][:40]
        if kind not in seen:
            seen[kind] = 1
            if shots < 9 and not ask.startswith("You can") and not ask.startswith("Nothing"):
                shots += 1; pg.screenshot(path=f"{out}/{mode}_{shots}_{''.join(ch for ch in kind if ch.isalnum())[:18]}.png")
        trail.append(where + " | " + ask[:70])
        if "wins" in ask or "game is over" in ask: break
        if ask.startswith("Pay"):
            if pg.query_selector(".dock >> text=did not find a way"): pg.click(".dock button:text-is(\"Cancel\")")
            else: pg.click(".dock button:text-is(\"Pay automatically\")")
            continue
        if ask.startswith("Keep"): pg.click(".dock button:text-is(\"Keep\")"); continue
        golds = pg.query_selector_all(".dock .acts .btn.gold")
        if ask.startswith("You can") or ask.startswith("Nothing"):
            labels = [g.inner_text() for g in golds]
            play = [g for g, l in zip(golds, labels) if l.startswith("Play ")]
            if play: play[0].click(); continue
            if golds and random.random() < 0.8: random.choice(golds).click(); continue
            pg.query_selector_all(".dock .row .btn")[0].click(); continue
        if ask.startswith("Declare attackers"):
            sa = pg.query_selector(".dock button:text-is(\"Select all\")")
            if sa: sa.click()
            else:
                pk = pg.query_selector(".dock .pick:not(.on)")
                if pk: pk.click()
            g = pg.query_selector(".dock .row .btn.gold:not([disabled])")
            (g or pg.query_selector(".dock button:text-is(\"No attack\")")).click(); continue
        # generic prompts: toggle picks / tiles until the gold button enables
        for _ in range(6):
            g = pg.query_selector(".dock .btn.gold:not([disabled])")
            if g: break
            pk = pg.query_selector(".dock .pick:not(.on)") or pg.query_selector(".dock .tile:not(.sel)")
            if not pk: break
            pk.click()
        g = pg.query_selector(".dock .btn.gold:not([disabled])")
        if g: g.click(); continue
        c = pg.query_selector(".dock button:text-is(\"Cancel\")")
        if c: c.click(); continue
        trail.append("STUCK: " + pg.inner_text(".dock")[:300]); pg.screenshot(path=f"{out}/{mode}_stuck.png"); break
    try: pg.wait_for_selector(".dock:not(.busy)", timeout=60000)
    except Exception: pass
    pg.screenshot(path=f"{out}/{mode}_final.png")
    print("\n".join(trail[-28:])); print("prompt kinds", list(seen)); print("ERRORS", errs[:8])
    b.close()
