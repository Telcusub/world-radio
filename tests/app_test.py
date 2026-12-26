#!/usr/bin/env python3
"""World Radio in a real browser, with the radio directory and every stream simulated. Run: python3 tests/app_test.py"""
import asyncio, io, json, math, os, struct, subprocess, sys, time, wave
from urllib.parse import parse_qs, urlparse
from playwright.async_api import async_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PORT = 8765
B = f"http://127.0.0.1:{PORT}"
fails, passed = [], 0


def check(name, ok, detail=""):
    global passed
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  | {detail}"))
    if ok:
        passed += 1
    else:
        fails.append(name)


def tone(sec=60, rate=8000):
    b = io.BytesIO()
    w = wave.open(b, "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate)
    w.writeframes(b"".join(struct.pack("<h", int(6000 * math.sin(i * .35))) for i in range(sec * rate))); w.close()
    return b.getvalue()


TONE = tone()


def st(i, name, cc="KE", lang="english", tags="news", url=None):
    return {"stationuuid": f"{i:08d}-1111-2222-3333-444444444444", "name": name, "url": url or f"https://s.test/{i}", "url_resolved": url or f"https://s.test/{i}",
            "homepage": "", "favicon": "", "tags": tags, "country": cc, "countrycode": cc, "language": lang, "codec": "MP3", "bitrate": 128, "clickcount": 9}


ST = [st(1, "Tone One"), st(2, "Tone Two"), st(3, "Slow Station", "US")]
TOPICS = {"lists": [{"id": "tech", "name": "Tech & AI", "categories": ["AI", "Tech", "World affairs"], "stations": [
    {"stationuuid": "tp-ai-one", "name": "AI One <b>x</b>", "about": "AI news", "category": "AI", "url": "https://s.test/ai1", "url_resolved": "https://s.test/ai1", "language": "english", "countrycode": "US"},
    {"stationuuid": "tp-ai-two", "name": "AI Two", "category": "AI", "url": "https://s.test/ai2", "url_resolved": "https://s.test/ai2", "language": "english", "countrycode": "KR"},
    {"stationuuid": "tp-tech", "name": "Startup Talk", "category": "Tech", "url": "https://s.test/t1", "url_resolved": "https://s.test/t1", "language": "english"},
    {"stationuuid": "tp-world", "name": "World Talk", "category": "World affairs", "url": "https://s.test/w1", "url_resolved": "https://s.test/w1", "language": "english"},
    {"stationuuid": "bad", "name": "Plain http", "category": "AI", "url": "http://s.test/x"}, None, 5]}, {"id": "../x", "name": "bad", "stations": []}, "junk"]}


async def directory(route):
    u, q = route.request.url, parse_qs(urlparse(route.request.url).query)
    if "/servers" in u: body = [{"name": "de1.api.radio-browser.info"}]
    elif "/countries" in u: body = [{"name": "Kenya", "iso_3166_1": "KE", "stationcount": 57}, {"name": "Somalia", "iso_3166_1": "SO", "stationcount": 2}]
    elif "/stations/search" in u:
        n = q.get("name", [""])[0].lower(); cc = q.get("countrycode", [""])[0]
        body = [] if q.get("offset", ["0"])[0] != "0" else [s for s in ST if n in s["name"].lower() and (not cc or s["countrycode"] == cc)]
    else: body = {"ok": True} if "/url/" in u else []
    await route.fulfill(status=200, content_type="application/json", body=json.dumps(body), headers={"Access-Control-Allow-Origin": "*"})


async def stream(route):
    await route.fulfill(status=200, content_type="audio/wav", body=TONE, headers={"Access-Control-Allow-Origin": "*"})

HOOK = "window.__csp=[];document.addEventListener('securitypolicyviolation',e=>__csp.push(e.violatedDirective+' '+e.blockedURI));" \
       "const __p=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.__au=this;return __p.apply(this,arguments)}"


async def open_app(ctx, topics=TOPICS, real=False):
    pg = await ctx.new_page(); pg.errs = []; pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    await pg.add_init_script(HOOK)
    await ctx.route(lambda u: not u.startswith(B), lambda r: r.abort())
    await ctx.route("**/*radio-browser.info/**", directory); await ctx.route("https://s.test/**", stream)
    if not real:
        if topics is None: await ctx.route("**/data/topics.json", lambda r: r.fulfill(status=404, body=""))
        else: await ctx.route("**/data/topics.json", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(topics)))
    await pg.goto(B + "/"); await pg.wait_for_timeout(1500)
    return pg

names = lambda pg: pg.eval_on_selector_all("#list .st b", "e=>e.map(x=>x.textContent)")
chips = lambda pg, sel: pg.eval_on_selector_all(f"{sel} .chip", "e=>e.map(x=>(x.classList.contains('on')?'*':'')+x.textContent)")
view = lambda pg: pg.evaluate("document.querySelector('.nav[aria-current=true]').dataset.v")
async def nav(pg, v): await pg.click(f".nav[data-v={v}]"); await pg.wait_for_timeout(350)
async def live(pg):
    for _ in range(40):
        t = (await pg.evaluate("document.querySelector('#nStatus .t').textContent")).lower()
        if t == "live": return True
        await pg.wait_for_timeout(200)
    return False


async def named_lists(b):
    ctx = await b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, service_workers="block")
    pg = await open_app(ctx)
    check("lists row hidden outside Favs", not await pg.is_visible("#favLists"))
    await nav(pg, "favs")
    check("Favs shows My favorites + Tech & AI (bad entries dropped)", await chips(pg, "#flists") == ["*My favorites", "Tech & AI (4)"], await chips(pg, "#flists"))
    check("no kinds row for My favorites", not await pg.is_visible("#fcats"))
    await pg.click('#flists .chip:has-text("Tech")'); await pg.wait_for_timeout(250)
    check("list opens with its stations", await names(pg) == ["AI One <b>x</b>", "AI Two", "Startup Talk", "World Talk"], await names(pg))
    check("count names the list", (await pg.inner_text("#count")).lower() == "4 english stations in tech & ai", await pg.inner_text("#count"))
    check("kinds with counts", await chips(pg, "#fcats") == ["*All", "AI (2)", "Tech (1)", "World affairs (1)"], await chips(pg, "#fcats"))
    await pg.click('#fcats .chip:has-text("AI (2)")'); await pg.wait_for_timeout(250)
    check("AI kind filters", await names(pg) == ["AI One <b>x</b>", "AI Two"], await names(pg))
    await pg.click('#list .hit >> nth=0')
    check("plays from the list", await live(pg))
    await pg.click("#dNext"); await pg.wait_for_timeout(300); await live(pg)
    check("Next stays inside the list", await pg.inner_text("#dName") in ("AI Two", "AI TWO"), await pg.inner_text("#dName"))
    # take off / put back on the list
    await nav(pg, "radio"); await pg.click("#kInfo"); await pg.wait_for_timeout(300)
    b1 = await pg.inner_text("#listBtns button")
    check("INFO offers Remove from Tech & AI", b1.lower() == "remove from tech & ai", b1)
    await pg.click("#listBtns button"); await pg.wait_for_timeout(200)
    check("...then Add to", (await pg.inner_text("#listBtns button")).lower() == "add to tech & ai")
    await pg.click("#sheetX"); await pg.wait_for_timeout(300); await nav(pg, "favs")
    check("removed station gone from the list", "AI Two" not in await names(pg), await names(pg))
    await pg.click('#fcats .chip:has-text("All")')
    await nav(pg, "explore"); await pg.wait_for_timeout(500)
    await pg.click('#list .st:has-text("Tone One") .hit'); await live(pg)
    await nav(pg, "radio"); await pg.click("#kInfo"); await pg.wait_for_timeout(200); await pg.click("#listBtns button"); await pg.wait_for_timeout(200)
    await pg.click("#sheetX"); await pg.wait_for_timeout(300); await nav(pg, "favs")
    check("own station added, first, under its own kind", (await names(pg))[0] == "Tone One" and "Added by you (1)" in await chips(pg, "#fcats"), (await names(pg), await chips(pg, "#fcats")))
    # star works inside the list and goes to My favorites
    await pg.click('#list .st:has-text("Startup Talk") .star'); await pg.wait_for_timeout(200)
    await pg.click('#flists .chip:has-text("My favorites")'); await pg.wait_for_timeout(200)
    check("star inside the list saves to My favorites", await names(pg) == ["Startup Talk"], await names(pg))
    await pg.click('#flists .chip:has-text("Tech")'); await pg.wait_for_timeout(200)
    await pg.reload(); await pg.wait_for_timeout(1500)
    check("reopens on the same list with my changes kept", await view(pg) == "favs" and (await names(pg))[0] == "Tone One" and "AI Two" not in await names(pg), await names(pg))
    # search finds them
    await nav(pg, "explore"); await pg.fill("#q", "startup talk"); await pg.press("#q", "Enter"); await pg.wait_for_timeout(700)
    check("Explore search finds a list station", await names(pg) == ["Startup Talk"], await names(pg)); await pg.fill("#q", ""); await pg.press("#q", "Enter")
    # presets still come from My favorites
    await nav(pg, "radio")
    check("preset 1 is still my own favourite", "startup talk" in (await pg.inner_text("#presets .pre >> nth=0")).lower())
    # moving to another phone keeps the changes
    code = await pg.evaluate("packUp()") if await pg.evaluate("typeof packUp==='function'") else None
    if code is None:
        await pg.evaluate("navigator.clipboard.writeText=()=>Promise.reject()"); await pg.click("#kInfo"); await pg.wait_for_timeout(200)
        await pg.click("#mvCopy"); await pg.wait_for_timeout(200); code = await pg.input_value("#mvText")
    ctx2 = await b.new_context(viewport={"width": 390, "height": 844}, service_workers="block"); p2 = await open_app(ctx2)
    await p2.click("#kInfo"); await p2.evaluate("document.querySelector('#mvBox').hidden=false"); await p2.fill("#mvText", code); await p2.click("#mvApply"); await p2.wait_for_timeout(3200)
    await nav(p2, "favs"); await p2.click('#flists .chip:has-text("Tech")'); await p2.wait_for_timeout(200)
    check("moved to a new phone with my changes", (await names(p2))[0] == "Tone One" and "AI Two" not in await names(p2), await names(p2))
    check("no errors, no blocked content", not pg.errs and not p2.errs and not await pg.evaluate("__csp.filter(x=>!/img-src/.test(x))"), (pg.errs, p2.errs, await pg.evaluate("__csp")))
    await ctx.close(); await ctx2.close()


async def rest_of_app(b):
    for label, topics in (("list file missing", None), ("list file damaged", {"lists": "x"})):
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, service_workers="block"); pg = await open_app(ctx, topics)
        await pg.evaluate("localStorage.setItem('wr.favList','\"tech\"');localStorage.setItem('wr.lists','[1]')"); await pg.reload(); await pg.wait_for_timeout(1200)
        await nav(pg, "favs")
        check(f"{label}: Favs works as before", not await pg.is_visible("#favLists") and "no favorites yet" in (await pg.inner_text("#count")).lower() and not pg.errs, pg.errs)
        await ctx.close()
    ctx = await b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, service_workers="block"); pg = await open_app(ctx)
    await nav(pg, "explore"); await pg.wait_for_timeout(400)
    check("Explore lists stations", await names(pg) == ["Tone One", "Tone Two", "Slow Station"], await names(pg))
    await pg.click('#chips .chip:text-is("Kenya")'); await pg.wait_for_timeout(700)
    check("country chip filters", (await names(pg))[:2] == ["Tone One", "Tone Two"] and "Slow Station" not in await names(pg), await names(pg))
    await pg.click('#chips .chip:text-is("Somalia")'); await pg.wait_for_timeout(900)
    check("Somali stations still there", len(await names(pg)) >= 20, len(await names(pg)))
    await pg.click('#chips .chip:text-is("Top worldwide")'); await pg.wait_for_timeout(500)
    await pg.click('#list .st:has-text("Tone Two") .hit'); check("Explore station plays", await live(pg))
    await pg.click("#dPlay"); await pg.wait_for_timeout(300); check("pause works", await pg.evaluate("__au.paused"))
    await nav(pg, "islamic"); await pg.wait_for_timeout(900)
    n = len(await names(pg)); check("Islamic tab full", n > 400, n)
    await pg.fill("#iq", "qanat sunna nabawi"); await pg.wait_for_timeout(300); check("Sunnah channel found", any("Sunnah" in x for x in await names(pg)))
    await pg.click("#starAll"); await pg.wait_for_timeout(200); await pg.click("#toast .tact"); await pg.wait_for_timeout(200)
    check("Star all + Undo", await pg.evaluate("JSON.parse(localStorage.getItem('wr.favs')||'[]').length") == 0)
    await nav(pg, "recent"); check("Recent shows what I played", await names(pg) == ["Tone Two"], await names(pg))
    await pg.go_back(); await pg.wait_for_timeout(400); check("Back goes to Radio", await view(pg) == "radio" and pg.url.startswith(B))
    for key, sheet in (("#kInfo", "#sheet"), ("#kLight", "#cSheet")):
        await pg.click(key); await pg.wait_for_timeout(250); vis = await pg.is_visible(sheet); await pg.go_back(); await pg.wait_for_timeout(350)
        check(f"{key} opens and Back closes it", vis and not await pg.is_visible(sheet) and pg.url.startswith(B))
    check("no errors in the rest of the app", not pg.errs, pg.errs); await ctx.close()
    for w, h in ((320, 568), (375, 667), (390, 844), (430, 932), (820, 1180)):
        ctx = await b.new_context(viewport={"width": w, "height": h}, service_workers="block"); pg = await open_app(ctx, real=True)
        bad = []
        for v in ("explore", "islamic", "favs", "recent", "radio"):
            await nav(pg, v)
            if v == "favs" and await pg.locator('#flists .chip:has-text("Tech")').count(): await pg.click('#flists .chip:has-text("Tech")'); await pg.wait_for_timeout(200)
            if await pg.evaluate("document.documentElement.scrollWidth>innerWidth+1"): bad.append(v)
            if v == "favs":
                lh = await pg.evaluate("document.querySelector('#scroller').clientHeight"); shot = os.environ.get("SHOTS")
                if shot: await pg.screenshot(path=f"{shot}/favs-{w}.png")
        check(f"{w}x{h}: nothing runs off the side, list has room", not bad and lh > h * .3 and not pg.errs, (bad, lh, pg.errs)); await ctx.close()


async def offline(b):
    ctx = await b.new_context(viewport={"width": 390, "height": 844}); pg = await open_app(ctx, real=True)
    await pg.wait_for_timeout(1200); await pg.reload(); await pg.wait_for_timeout(1500)
    global srv
    srv.kill(); srv.wait(); await pg.close(); pg = await ctx.new_page()
    await pg.goto(B + "/"); await pg.wait_for_timeout(1500); await nav(pg, "favs")
    if os.path.exists(os.path.join(ROOT, "data", "topics.json")):
        check("without a connection the app and the list still open", any("Tech" in c for c in await chips(pg, "#flists")), await chips(pg, "#flists"))
    else: check("without a connection the app still opens", await view(pg) == "favs")
    await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--autoplay-policy=no-user-gesture-required"])
        await named_lists(b); await rest_of_app(b); await offline(b); await b.close()
    print(f"\n{passed} passed, {len(fails)} failed", fails)

srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1", "--directory", ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
try: asyncio.run(main())
finally: srv.kill()
sys.exit(bool(fails))
