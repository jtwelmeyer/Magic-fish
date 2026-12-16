import sys, time, random
from playwright.sync_api import sync_playwright
out, port, nsteps = sys.argv[1], sys.argv[2], int(sys.argv[3])
random.seed(3)
OVERFLOW = """() => { const W = innerWidth; const bad = [];
  for (const el of document.querySelectorAll('#app *')) {
    let p = el.parentElement, inScroller = false;
    while (p) { const cs = getComputedStyle(p); if (/(auto|scroll)/.test(cs.overflowX) && p.scrollWidth > p.clientWidth + 1) { inScroller = true; break; } p = p.parentElement; }
    if (inScroller) continue; const r = el.getBoundingClientRect(); if (r.width && (r.right > W + 1 || r.left < -1)) bad.push(el.className || el.tagName); }
  return { docW: document.documentElement.scrollWidth, W, bad: bad.slice(0, 6) }; }"""
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.goto(f"http://localhost:{port}/index.html"); pg.wait_for_selector(".btn.gold", timeout=20000)
    pg.screenshot(path=out + "/1 Setup.png")
    pg.click("text=Deal a goldfish game"); pg.wait_for_selector(".dock", timeout=300000)
    trail = []; shots = set(); overflow = []
    for i in range(nsteps):
        try: pg.wait_for_selector(".dock:not(.busy)", timeout=90000)
        except Exception: trail.append("TIMEOUT"); break
        t = pg.query_selector(".toast")
        if t: trail.append("TOAST " + t.inner_text()[:150]); t.click()
        ask = pg.inner_text(".dock .ask"); where = pg.inner_text(".top .where")
        trail.append(where + " | " + ask[:50])
        ov = pg.evaluate(OVERFLOW)
        if ov["bad"] or ov["docW"] > ov["W"]: overflow.append((where, ov))
        if "wins" in ask or "over" in ask: break
        if ask.startswith("Keep"): pg.click('.dock button:text-is("Keep")'); continue
        if ask.startswith("Pay"):
            if pg.query_selector(".dock >> text=did not find a way"): pg.click('.dock button:text-is("Cancel")')
            else: pg.click('.dock button:text-is("Pay automatically")')
            continue
        if ask.endswith("playable") or ask.startswith("Nothing playable"):
            can = pg.query_selector_all(".handrow .tile.can")
            lands = [c for c in can if "Land" in c.inner_text()]
            pick = lands[0] if lands else (can[0] if can and random.random() < 0.85 else None)
            if pick:
                pick.click(); pg.wait_for_selector(".carousel"); pg.wait_for_timeout(400)
                if "sheet" not in shots and not lands:
                    shots.add("sheet")
                    # plan the card for next turn and vote, then screenshot
                    pg.screenshot(path=out + "/3 Large view.png")
                idx = pg.evaluate("sheetIdx") if False else None
                vis = pg.evaluate("""() => { const c = document.getElementById('carousel'); return Math.round(c.scrollLeft / c.clientWidth); }""")
                g = pg.query_selector(f".carousel .slide:nth-child({vis+1}) .btn.gold")
                if g: g.click(); continue
                pg.click('.sheet button:text-is("Close")'); 
            if "table" not in shots and len(pg.query_selector_all("#table .tile")) >= 5:
                shots.add("table"); pg.screenshot(path=out + "/2 Table.png")
            pg.query_selector_all(".dock .row .btn")[0].click(); continue
        if ask.startswith("Declare attackers"):
            sa = pg.query_selector('.dock button:text-is("Select all")')
            if sa: sa.click()
            else:
                pk = pg.query_selector(".dock .pick:not(.on)")
                if pk: pk.click()
            g = pg.query_selector(".dock .row .btn.gold:not([disabled])")
            (g or pg.query_selector('.dock button:text-is("No attack")')).click(); continue
        for _ in range(6):
            g = pg.query_selector(".dock .btn.gold:not([disabled])")
            if g: break
            pk = pg.query_selector(".dock .pick:not(.on)") or pg.query_selector(".dock .tile:not(.sel)")
            if not pk: break
            pk.click()
        g = pg.query_selector(".dock .btn.gold:not([disabled])")
        if g: g.click(); continue
        c = pg.query_selector('.dock button:text-is("Cancel")')
        if c: c.click(); continue
        trail.append("STUCK " + pg.inner_text(".dock")[:200]); break
    # plan + vote check on the current hand
    pg.wait_for_selector(".dock:not(.busy)", timeout=60000)
    tiles = pg.query_selector_all(".handrow .tile")
    if len(tiles) >= 2:
        tiles[0].click(); pg.wait_for_selector(".carousel"); pg.wait_for_timeout(300)
        pg.click('.carousel .slide:nth-child(1) .plans button:text-is("Next")')
        pg.click('.carousel .slide:nth-child(1) button[aria-label="Vote up"]')
        pg.wait_for_timeout(200); pg.screenshot(path=out + "/4 Plan and vote.png")
        pg.click('button[aria-label="Next card"]'); pg.wait_for_timeout(600)
        pg.screenshot(path=out + "/5 Swiped.png")
        pg.click('.sheet button:text-is("Close")'); pg.wait_for_timeout(200)
        pg.screenshot(path=out + "/6 Hand with plan.png")
        print("hand order:", [t.inner_text().replace("\n"," / ")[:40] for t in pg.query_selector_all(".handrow .tile")])
        print("votes:", pg.evaluate("localStorage.getItem('magicfish.votes')"))
    print("\n".join(trail[-4:]))
    print("OVERFLOW", overflow[:4]); print("ERRORS", errs[:6])
    b.close()
