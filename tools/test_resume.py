import sys, random
from playwright.sync_api import sync_playwright
out, port = sys.argv[1], sys.argv[2]
random.seed(9)
def state(pg):
    return pg.inner_text(".top .where"), [t.inner_text().split("\n")[0] for t in pg.query_selector_all(".handrow .tile")], pg.inner_text(".dock .ask")
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(f"http://localhost:{port}/index.html"); pg.wait_for_selector(".btn.gold", timeout=20000)
    pg.click("text=Deal a goldfish game"); pg.wait_for_timeout(1500); pg.screenshot(path=out + "/1 Loading.png")
    pg.wait_for_selector(".dock", timeout=300000)
    for i in range(16):
        pg.wait_for_selector(".dock:not(.busy)", timeout=90000)
        ask = pg.inner_text(".dock .ask")
        if ask.startswith("Keep"): pg.click('.dock button:text-is("Keep")'); continue
        if ask.startswith("Pay"): pg.click('.dock button:text-is("Pay automatically")'); continue
        if ask.endswith("playable") or ask.startswith("Nothing"):
            can = pg.query_selector_all(".handrow .tile.can")
            if can:
                can[-1].click(); pg.wait_for_selector(".carousel"); pg.wait_for_timeout(300)
                vis = pg.evaluate("() => { const c = document.getElementById('carousel'); return Math.round(c.scrollLeft / c.clientWidth); }")
                g = pg.query_selector(f".carousel .slide:nth-child({vis+1}) .btn.gold")
                if g: g.click(); continue
                pg.click('.sheet button:text-is("Close")')
            pg.query_selector_all(".dock .row .btn")[0].click(); continue
        if ask.startswith("Declare attackers"):
            pg.click('.dock button:text-is("No attack")'); continue
        for _ in range(6):
            g = pg.query_selector(".dock .btn.gold:not([disabled])")
            if g: break
            pk = pg.query_selector(".dock .pick:not(.on)") or pg.query_selector(".dock .tile:not(.sel)")
            if not pk: break
            pk.click()
        g = pg.query_selector(".dock .btn.gold:not([disabled])")
        if g: g.click()
    pg.wait_for_selector(".dock:not(.busy)", timeout=90000)
    before = state(pg); pg.screenshot(path=out + "/2 Before reload.png")
    pg.click(".zbtn >> nth=3"); pg.wait_for_selector(".fly"); pg.wait_for_timeout(300); pg.screenshot(path=out + "/3 Library flyout.png"); pg.click('.fly button:text-is("Close")')
    pg.click(".zbtn >> nth=1"); pg.wait_for_selector(".fly"); pg.wait_for_timeout(300); pg.screenshot(path=out + "/4 Graveyard flyout.png"); pg.click('.fly button:text-is("Close")')
    pg.reload(); pg.wait_for_selector(".dock", timeout=300000); pg.wait_for_selector(".dock:not(.busy)", timeout=90000)
    after = state(pg); pg.screenshot(path=out + "/5 After reload.png")
    print("BEFORE", before); print("AFTER ", after); print("SAME", before == after); print("ERRORS", errs[:5])
    b.close()
