"""Headless phone-size playthrough of the mirrored layout. Usage: test_play4.py OUTDIR PORT STEPS [bot]"""
import sys, random
from playwright.sync_api import sync_playwright
out, port, nsteps = sys.argv[1], sys.argv[2], int(sys.argv[3]); bot = len(sys.argv) > 4
random.seed(4)
OVERFLOW = """() => { const W = innerWidth, H = innerHeight; const bad = [];
  for (const el of document.querySelectorAll('#app *')) {
    let p = el.parentElement, clip = false;
    while (p) { const cs = getComputedStyle(p); if (/(auto|scroll|hidden)/.test(cs.overflowX + cs.overflowY) && p.id !== 'app') { clip = true; break; } p = p.parentElement; }
    if (clip) continue; const r = el.getBoundingClientRect(); if (r.width && (r.right > W + 1 || r.left < -1 || r.bottom > H + 1)) bad.push(el.className || el.tagName); }
  return { docW: document.documentElement.scrollWidth, W, bad: bad.slice(0, 6) }; }"""
def busy(pg): pg.wait_for_selector(".tabs:not(.busy)", timeout=120000)
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(f"http://localhost:{port}/index.html"); pg.wait_for_selector(".btn.gold", timeout=20000)
    if bot:
        pg.click("text=Add a seat")
        pg.select_option("#deck1", value=pg.eval_on_selector("#deck1", "e => [...e.options].find(o => o.text.includes('Mishra')).value"))
        pg.select_option("#mode1", "bot"); pg.click("text=Deal the game")
    else:
        pg.click("text=Deal a goldfish game")
    pg.wait_for_selector(".tabs", timeout=300000)
    trail, shots, overflow = [], set(), []
    for i in range(nsteps):
        try: busy(pg)
        except Exception: trail.append("TIMEOUT"); break
        t = pg.query_selector(".toast")
        if t: trail.append("TOAST " + t.inner_text()[:120]); t.click()
        where = pg.inner_text(".tabs .where")
        dock = pg.query_selector(".dock")
        ask = pg.inner_text(".dock .ask") if dock and pg.query_selector(".dock .ask") else ("<tabs>" if not dock else "<dock>")
        trail.append(where.split("\n")[0] + " | " + ask[:50])
        ov = pg.evaluate(OVERFLOW)
        if ov["bad"] or ov["docW"] > ov["W"]: overflow.append((where, ov["bad"]))
        tabs = pg.inner_text(".tabs")
        if "wins" in tabs or "Game over" in tabs: break
        cbar = pg.query_selector(".cbar")
        if cbar:
            ask = pg.inner_text(".cbar .ask")
            trail[-1] = where.split("\n")[0] + " | " + ask[:40]
            if ask.startswith("Attack:"):
                m = pg.query_selector(".half.mine .cmbrow .mini.can")
                if m:
                    m.click(); pg.wait_for_selector(".sheet.compact"); pg.wait_for_timeout(200)
                    if "atkcard" not in shots: shots.add("atkcard"); pg.screenshot(path=out + "/4a Attack card.png")
                    pg.click('.sheet.compact button:text-is("Attack")'); pg.wait_for_timeout(200)
                    t = pg.query_selector(".cbar .btn.tgt")
                    if t: t.click(); pg.wait_for_timeout(150)
                    if "atk" not in shots: shots.add("atk"); pg.screenshot(path=out + "/4 Attack panel.png")
                    continue
                g = pg.query_selector(".cbar .btn.gold:not([disabled])")
                (g or pg.query_selector('.cbar button:text-is("No attack")')).click(); continue
            if ask.startswith("Block:"):
                m = pg.query_selector(".half.mine .cmbrow .mini.can")
                if m and "blk" not in shots:
                    m.click(); pg.wait_for_selector(".sheet.compact"); pg.click('.sheet.compact button:text-is("Block")'); pg.wait_for_timeout(150)
                    o2 = pg.query_selector(".half.opp .cmbrow .mini.can")
                    if o2: o2.click(); pg.wait_for_timeout(150)
                    shots.add("blk"); pg.screenshot(path=out + "/4b Block.png")
                    continue
            g = pg.query_selector(".cbar .btn.gold:not([disabled])") or pg.query_selector('.cbar button:text-is("Cancel")') or pg.query_selector('.cbar button:text-is("No attack")')
            g.click(); continue
        if dock:
            if "mull" not in shots: shots.add("mull"); pg.screenshot(path=out + "/1 Mulligan.png")
            if ask.startswith("Keep"): pg.click('.dock button:text-is("Keep")'); continue
            if ask.startswith("Pay"):
                if pg.query_selector(".dock >> text=did not find a way"): pg.click('.dock button:text-is("Cancel")')
                else: pg.click('.dock button:text-is("Pay automatically")')
                continue
            if ask.startswith("Declare attackers"):
                if "atk" not in shots: shots.add("atk"); pg.screenshot(path=out + "/4 Attack panel.png")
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
        # action tabs: maybe cast something from hand
        if pg.query_selector(".handstrip.can") and random.random() < 0.9:
            pg.click(".handstrip"); pg.wait_for_selector(".handsheet")
            if "hand" not in shots: shots.add("hand"); pg.screenshot(path=out + "/3 Hand fly-up.png")
            can = pg.query_selector_all(".handsheet .tile.can")
            lands = [c for c in can if "Land" in c.inner_text()]
            pick = (lands or can)[0]
            pick.click(); pg.wait_for_selector(".carousel"); pg.wait_for_timeout(300)
            vis = pg.evaluate("() => { const c = document.getElementById('carousel'); return Math.round(c.scrollLeft / c.clientWidth); }")
            g = pg.query_selector(f".carousel .slide:nth-child({vis+1}) .btn.gold")
            if g: g.click(); continue
            pg.click('.sheet button:text-is("Close")')
        if "table" not in shots and len(pg.query_selector_all(".half.mine .mini")) >= 6:
            shots.add("table"); pg.screenshot(path=out + "/2 Table.png")
            m = pg.query_selector(".half.mine .mini")
            m.click(); pg.wait_for_selector(".carousel"); pg.wait_for_timeout(300); pg.screenshot(path=out + "/5 Battlefield card.png")
            pg.click('.sheet button:text-is("Close")')
        sb = pg.query_selector(".stackbox .btn.gold")
        if sb:
            if "stack" not in shots: shots.add("stack"); pg.screenshot(path=out + "/7 Stack.png")
            sb.click(); continue
        pg.query_selector_all(".tabs .btn")[0].click()
    try: busy(pg)
    except Exception: pass
    pg.screenshot(path=out + "/6 Final.png")
    print("\n".join(trail[:14])); print("..."); print("\n".join(trail[-6:]))
    print("OVERFLOW", overflow[:4]); print("ERRORS", errs[:5])
    b.close()
