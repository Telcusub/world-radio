#!/usr/bin/env python3
"""World Radio in a real browser, with the radio directory and every stream simulated. Run: python3 tests/app_test.py"""
import asyncio, datetime, io, json, math, os, struct, subprocess, sys, time, wave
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


def pod_tone(sec, rate=8000):
    b = io.BytesIO(); w = wave.open(b, "wb"); w.setnchannels(1); w.setsampwidth(1); w.setframerate(rate); w.writeframes(bytes(128 + (i // 9 % 2) * 40 for i in range(rate)) * sec); w.close(); return b.getvalue()


LONG, SHORT = pod_tone(900), pod_tone(40)
POD = {"down": False, "calls": []}


async def pod_audio(route):
    """an episode's server: answers range requests, like the real ones"""
    POD["calls"].append(route.request.url)
    if POD["down"]: return await route.abort()
    data, rng = SHORT if "short" in route.request.url else LONG, route.request.headers.get("range")
    h = {"Accept-Ranges": "bytes", "Content-Type": "audio/wav"}
    if not rng: return await route.fulfill(status=200, headers=h, body=data)
    a, z = rng.split("=")[1].split("-"); a, z = int(a), min(int(z) if z else len(data) - 1, len(data) - 1)
    await route.fulfill(status=206, headers={**h, "Content-Range": f"bytes {a}-{z}/{len(data)}"}, body=data[a:z + 1])


def ep(i, days, title=None, dur=900, url=None):
    at = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=days, minutes=2)
    return {"id": f"e{i}", "title": title or f"Episode {i}", "at": at.strftime("%Y-%m-%dT%H:%MZ"), "dur": dur, "url": url or f"https://pod.test/{i}.wav", "link": f"https://show.test/{i}"}


PODS = {"generated": "g1", "list": "tech", "shows": [
    {"id": "aa", "name": "Alpha Show", "about": "x", "ini": "AS", "homepage": "https://show.test", "episodes": [
        ep(1, 0, "Robots <i>&</i> us: a very long title that has to fit on two lines of the display without pushing anything off"), ep(2, 1), ep(3, 3), ep(4, 40)]},
    {"id": "bb", "name": "Beta Show", "about": "x", "ini": "BS", "episodes": [ep(5, 0.5, "Short one", 40, "https://pod.test/short5.wav"), ep(6, 9)]},
    {"id": "cc", "name": "Bad entries", "episodes": [None, 7, {"id": "x"}, ep(8, 1, url="http://pod.test/8.wav"), {**ep(9, 1), "at": "nonsense"}]}, None, "junk"]}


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


async def open_app(ctx, topics=TOPICS, real=False, pods=None):
    pg = await ctx.new_page(); pg.errs = []; pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    await pg.add_init_script(HOOK)
    await ctx.route(lambda u: not u.startswith(B), lambda r: r.abort())
    await ctx.route("**/*radio-browser.info/**", directory); await ctx.route("https://s.test/**", stream)
    await ctx.route("https://pod.test/**", pod_audio)
    if not real:
        if isinstance(pods, str) or pods is None: await ctx.route("**/data/podcasts.json", lambda r: r.fulfill(status=200 if pods else 404, body=pods or ""))
        else: await ctx.route("**/data/podcasts.json", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(pods)))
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
    await nav(pg, "explore"); await pg.click('#chips .chip:has-text("All countries")'); await pg.wait_for_timeout(250); check("All countries opens the filters on that list", await pg.is_visible("#fpanel") and await pg.evaluate("document.activeElement.id") == "cc" and await pg.get_attribute("#kFilt", "aria-expanded") == "true"); await pg.keyboard.press("Escape")
    await pg.click('#chips .chip:has-text("All genres")'); check("All genres too", await pg.evaluate("document.activeElement.id") == "tag"); await pg.keyboard.press("Escape"); await pg.click("#kFilt"); check("the filter key closes them", not await pg.is_visible("#fpanel")); await nav(pg, "favs")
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


cards = lambda pg: pg.eval_on_selector_all("#podRow .pcard>b", "e=>e.map(x=>x.textContent)")
txt = lambda pg, sel: pg.evaluate("s=>document.querySelector(s).textContent", sel)
now = lambda pg: pg.evaluate("window.__au?__au.currentTime:-1")
pos = lambda pg: pg.evaluate("JSON.parse(localStorage.getItem('wr.podPos')||'{}')")
async def playing(pg, sec=8):
    for _ in range(sec * 5):
        if (await txt(pg, "#lampT")) == "Playing" and not await pg.evaluate("__au.paused"): return True
        await pg.wait_for_timeout(200)
    return False


async def podcasts(b):
    size = dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, service_workers="block")
    ctx = await b.new_context(**size); pg = await open_app(ctx, pods=PODS)
    await nav(pg, "favs"); check("no podcasts among My favorites", not await pg.is_visible("#pods"))
    await pg.click('#flists .chip:has-text("Tech")'); await pg.wait_for_timeout(300)
    c = await cards(pg)
    check("cards above live radio: newest first, two per show, bad entries dropped", [x[:9] for x in c] == ["Robots <i", "Short one", "Episode 2", "Episode 6"], c)
    check("live stations still below", (await names(pg))[0].startswith("AI One") and "4 stations" in await txt(pg, "#podLive"))
    check("Podcasts sits beside the station kinds", await chips(pg, "#fcats") == ["*All", "Podcasts (6)", "AI (2)", "Tech (1)", "World affairs (1)"], await chips(pg, "#fcats"))
    await pg.click('#fcats .chip:has-text("AI (2)")'); await pg.wait_for_timeout(200); check("cards only on All", not await pg.is_visible("#pods"))
    await pg.click('#fcats .chip:has-text("All")'); await pg.wait_for_timeout(200)
    # play from a card
    await pg.click("#podRow .pcard >> nth=0"); ok = await playing(pg)
    check("a card plays its episode", ok and "pod.test/1.wav" in await pg.evaluate("__au.src"), await pg.evaluate("__au&&__au.src"))
    check("card shows pause and is marked", "Pause" in (await pg.get_attribute("#podRow .pcard >> nth=0", "aria-label") or "") and await pg.locator("#podRow .pcard.on").count() == 1)
    check("mini player shows time and +30", await pg.is_visible("#dFwd") and not await pg.is_visible("#dNext") and "left" in await txt(pg, "#dStatus .t"), await txt(pg, "#dStatus .t"))
    await pg.click(".dtx"); await pg.wait_for_timeout(400)
    vis = {k: await pg.is_visible(k) for k in ("#cass", "#pPos", "#pSeek", "#pBack", "#pFwd", "#pSpeed", "#play", "#nFav", "#digits", "#wave", "#dial", "#prev", "#next", "#rand")}
    check("cassette and podcast keys replace clock, wave, dial and station keys", [vis[k] for k in vis] == [True] * 8 + [False] * 6, vis)
    check("title, show and date on the display", (await txt(pg, "#pTitle")).startswith("Robots <i>&</i> us") and "Alpha Show" in await txt(pg, "#pLine") and "ALPHA SHOW" in await txt(pg, "#cassT"))
    a = await pg.get_attribute("#reelL", "transform"); await pg.wait_for_timeout(500); check("reels turn while playing", a != await pg.get_attribute("#reelL", "transform"), a)
    # keys
    t0 = await now(pg); await pg.click("#pFwd"); await pg.click("#pFwd"); await pg.wait_for_timeout(500); t1 = await now(pg); check("+30 twice", 59 < t1 - t0 < 64, (t0, t1))
    await pg.click("#pBack"); await pg.wait_for_timeout(400); t2 = await now(pg); check("-15", 13 < t1 - t2 < 16, (t1, t2)); check("still playing after jumping", await playing(pg))
    bx = await pg.locator("#pSeek").bounding_box(); await pg.touchscreen.tap(bx["x"] + bx["width"] * .5, bx["y"] + bx["height"] / 2); await pg.wait_for_timeout(600)
    check("tap on the bar jumps there", 445 < await now(pg) < 456, await now(pg)); check("bar is easy to hit", bx["height"] >= 44, bx)
    await pg.mouse.move(bx["x"] + bx["width"] * .5, bx["y"] + 20); await pg.mouse.down(); await pg.mouse.move(bx["x"] + bx["width"] * .2, bx["y"] + 20, steps=4)
    d = await txt(pg, "#pPos"); before = await now(pg); await pg.mouse.up(); await pg.wait_for_timeout(500)
    check("dragging shows the place, letting go jumps", d in ("3:00", "2:59", "3:01") and before > 440 and 178 < await now(pg) < 184, (d, before, await now(pg)))
    await playing(pg)
    for want in ("1.25×", "1.5×", "2×"): await pg.click("#pSpeed")
    check("speed key", await txt(pg, "#pSpeed") == "2×" and await pg.evaluate("__au.playbackRate") == 2); t0 = await now(pg); await pg.wait_for_timeout(2000); check("really plays faster", (await now(pg)) - t0 > 3, (await now(pg)) - t0)
    await pg.wait_for_timeout(9000); check("-15 leaves the stall guard quiet", await playing(pg, 1))
    # pause keeps the audio loaded, lock screen
    await pg.click("#play"); await pg.wait_for_timeout(300); p1 = await now(pg); a = await pg.get_attribute("#reelL", "transform")
    check("pause", await pg.evaluate("__au.paused") and (await txt(pg, "#lampT")) == "Paused" and p1 > 180, p1)
    n = len(POD["calls"]); await pg.click("#play"); ok = await playing(pg); check("play carries on at the same place", ok and abs(await now(pg) - p1) < 4, (p1, await now(pg)))
    check("lock screen names the episode", await pg.evaluate("navigator.mediaSession.metadata.title.startsWith('Robots')&&navigator.mediaSession.metadata.artist==='Alpha Show'&&navigator.mediaSession.playbackState==='playing'"))
    # presets, saving
    await pg.click("#presets .pre >> nth=0"); await pg.wait_for_timeout(200); check("an empty preset refuses an episode", await pg.evaluate("JSON.parse(localStorage.getItem('wr.favs')||'[]').length") == 0 and "Presets are for stations" in await txt(pg, "#toast"))
    await pg.click("#nFav"); await pg.wait_for_timeout(200); check("FAV saves the episode, not a station", await pg.evaluate("JSON.parse(localStorage.getItem('wr.podSaved')).length") == 1 and await pg.evaluate("JSON.parse(localStorage.getItem('wr.favs')||'[]').length") == 0)
    await pg.click("#kInfo"); await pg.wait_for_timeout(200)
    check("INFO is about the episode", "Episode info" in await txt(pg, "#shT") and "Alpha Show" in await txt(pg, "#infoMeta") and not await pg.is_visible("#islBtn") and await pg.locator("#listBtns button").count() == 0 and await pg.get_attribute("#nWeb", "href") == "https://show.test/1")
    await pg.click("#sheetX"); await pg.wait_for_timeout(300)
    # reopening the app
    p1 = await now(pg); await pg.reload(); await pg.wait_for_timeout(1500)
    check("reopened: same episode, same place on the display", await pg.is_visible("#cass") and (await txt(pg, "#pTitle")).startswith("Robots") and abs((await pg.evaluate("Object.values(JSON.parse(localStorage.getItem('wr.podPos')))[0][0]")) - p1) < 3 and await txt(pg, "#pPos") != "0:00", (p1, await txt(pg, "#pPos")))
    await pg.click("#play"); ok = await playing(pg); check("...and plays from there, still at 2×", ok and abs(await now(pg) - p1) < 6 and await pg.evaluate("__au.playbackRate") == 2, (p1, await now(pg)))
    # signal lost
    POD["down"] = True; t = await now(pg); await pg.evaluate("__au.dispatchEvent(new Event('error'))"); await pg.wait_for_timeout(600); s1 = await txt(pg, "#pLine"); POD["down"] = False; ok = await playing(pg, 14)
    check("signal lost: reconnects by itself at the same place", ok and "reconnecting" in s1 and abs(await now(pg) - t) < 9, (s1, t, await now(pg)))
    POD["down"] = True; await pg.evaluate("__au.dispatchEvent(new Event('error'))"); await pg.wait_for_timeout(9500); s1 = await txt(pg, "#pLine")
    keep = await pg.evaluate("Object.values(JSON.parse(localStorage.getItem('wr.podPos')))[0][0]"); check("gone for good: says so and keeps the place", "won't play" in s1 and keep > 180 and await txt(pg, "#lampT") == "Stopped", (s1, keep)); POD["down"] = False
    await pg.click("#play"); check("play again works after that", await playing(pg) and await now(pg) > 170, await now(pg))
    # see all
    await nav(pg, "favs"); await pg.click("#podAll"); await pg.wait_for_timeout(300)
    heads = await pg.eval_on_selector_all("#list .lh", "e=>e.map(x=>x.textContent)"); n = await names(pg)
    check("See all: started first, then by day", heads[0] == "Carry on listening" and n[0].startswith("Robots") and heads[-1] == "Older" and len(n) == 6 and "*Podcasts (6)" in await chips(pg, "#fcats"), (heads, n))
    check("count for screen readers and eyes", "6 podcast episodes from 2 shows" in await txt(pg, "#count"), await txt(pg, "#count"))
    check("time left on the started one", "left" in await txt(pg, "#list .st.ep .tg"))
    await pg.click('#list .st:has-text("Episode 3") .star'); await pg.wait_for_timeout(200); check("star saves an episode", await pg.evaluate("JSON.parse(localStorage.getItem('wr.podSaved')).length") == 2)
    # end of an episode: the next one starts, the finished one is ticked off
    await pg.click('#list .st:has-text("Short one") .hit'); ok = await playing(pg); check("another episode starts from its beginning", ok and await now(pg) < 6, await now(pg)); check("first one kept its place", any(170 < v[0] and not v[3] for v in (await pos(pg)).values()), await pos(pg))
    for _ in range(80):
        if "short5" not in await pg.evaluate("__au.src"): break
        await pg.wait_for_timeout(300)
    ok = await playing(pg); check("finished: the next one starts by itself", ok and "pod.test/2.wav" in await pg.evaluate("__au.src"), await pg.evaluate("__au.src"))
    check("finished one marked as listened", (await pos(pg)).get("pod-bb-e5", [0, 0, 0, 0])[3] == 1, await pos(pg)); await pg.click('#fcats .chip:has-text("All")'); await pg.wait_for_timeout(300)
    check("listened ones leave the cards, started ones come first", "Short one" not in await cards(pg) and (await cards(pg))[0] in ("Episode 2",) or (await cards(pg))[0].startswith("Robots"), await cards(pg))
    # another app takes the sound
    await pg.evaluate("Object.defineProperty(document,'hidden',{value:true,configurable:true});__au.pause()"); await pg.wait_for_timeout(300); s1 = await txt(pg, "#lampT"); t = await now(pg)
    await pg.evaluate("Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'))"); ok = await playing(pg)
    check("another app took the sound: carries on when you come back", s1 == "Paused" and ok and abs(await now(pg) - t) < 4, (s1, t, await now(pg)))
    # sleep timer
    await nav(pg, "radio"); await pg.click("#kSleep"); await pg.wait_for_timeout(1200); s1 = await txt(pg, "#pSleep"); await pg.evaluate("Date.now=(n=>()=>n()+16*60000)(Date.now)"); await pg.wait_for_timeout(1500)
    check("sleep timer shows, stops the episode and keeps the place", s1 == "Sleep 15m" and await pg.evaluate("__au.paused") and "good night" in await txt(pg, "#pLine"), (s1, await txt(pg, "#pLine")))
    # back to radio
    await nav(pg, "explore"); await pg.wait_for_timeout(300); await pg.click('#list .st:has-text("Tone One") .hit'); ok = await live(pg); await nav(pg, "radio")
    check("a station after a podcast: radio display, keys and normal speed", ok and await pg.is_visible("#digits") and await pg.is_visible("#next") and not await pg.is_visible("#cass") and await pg.evaluate("__au.playbackRate") == 1 and await txt(pg, "#lampT") == "Live")
    await nav(pg, "recent"); await pg.wait_for_timeout(200); r = await names(pg); check("Recent has stations and episodes", r[0] == "Tone One" and any(x.startswith("Robots") for x in r), r)
    await nav(pg, "radio"); await pg.click("#next"); await pg.wait_for_timeout(600); check("Next from a station goes to a station", not await pg.is_visible("#cass"))
    check("no errors, no blocked content", not pg.errs and not await pg.evaluate("__csp.filter(x=>!/img-src/.test(x))"), (pg.errs, await pg.evaluate("__csp")))
    # moving to a new icon
    code = await pg.evaluate("packUp()"); mine = await pos(pg); await ctx.close()
    ctx = await b.new_context(**size); pg = await open_app(ctx, pods=PODS); await pg.click("#kInfo"); await pg.evaluate("document.querySelector('#mvBox').hidden=false"); await pg.fill("#mvText", code); await pg.click("#mvApply"); await pg.wait_for_timeout(3200)
    got = await pos(pg); check("places, saved episodes and speed move to a new icon", {k: v[0] for k, v in got.items()} == {k: v[0] for k, v in mine.items()} and await pg.evaluate("JSON.parse(localStorage.getItem('wr.podSaved')).length") == 2 and await txt(pg, "#pSpeed") == "2×", (mine, got))
    # moving tape off
    await pg.evaluate("localStorage.setItem('wr.waveMove','false')"); await pg.reload(); await pg.wait_for_timeout(1200); await nav(pg, "favs"); await pg.click('#flists .chip:has-text("Tech")'); await pg.click("#podRow .pcard >> nth=0"); await playing(pg); await nav(pg, "radio"); a = await pg.get_attribute("#reelL", "transform"); await pg.wait_for_timeout(500)
    check("reels hold still when INFO says so", a == await pg.get_attribute("#reelL", "transform")); await ctx.close()
    ctx = await b.new_context(**size, reduced_motion="reduce"); pg = await open_app(ctx, pods=PODS); await nav(pg, "favs"); await pg.click('#flists .chip:has-text("Tech")'); await pg.click("#podRow .pcard >> nth=0"); await playing(pg); await nav(pg, "radio"); await pg.wait_for_timeout(300); a = await pg.get_attribute("#reelL", "transform"); await pg.wait_for_timeout(500)
    check("reels turn with the phone's Reduce Motion on", a != await pg.get_attribute("#reelL", "transform"), a); await ctx.close()
    # damaged data on the server or on the phone
    for label, body in (("missing", None), ("not JSON", "<html>"), ("wrong shape", {"list": "tech", "shows": "x"}), ("for a list that is gone", {**PODS, "list": "other"})):
        ctx = await b.new_context(**size); pg = await open_app(ctx, pods=body)
        await pg.evaluate("localStorage.setItem('wr.podPos','[1,2]');localStorage.setItem('wr.podSaved','{\"a\":1}');localStorage.setItem('wr.podRate','\"x\"')"); await pg.reload(); await pg.wait_for_timeout(1200)
        await nav(pg, "favs"); await pg.click('#flists .chip:has-text("Tech")'); await pg.wait_for_timeout(200)
        check(f"podcast file {label}: list works as before", not await pg.is_visible("#pods") and len(await names(pg)) == 4 and "Podcasts" not in str(await chips(pg, "#fcats")) and not pg.errs, pg.errs); await ctx.close()
    ctx = await b.new_context(**size); pg = await open_app(ctx, pods=PODS)
    await pg.evaluate("localStorage.setItem('wr.podPos','{\"pod-aa-e1\":[\"x\"],\"pod-aa-e2\":[100,900,1,0]}');localStorage.setItem('wr.podSaved','[null,{\"stationuuid\":\"pod-zz-1\",\"name\":\"Old one\",\"kind\":\"episode\"}]')"); await pg.reload(); await pg.wait_for_timeout(1200)
    await nav(pg, "favs"); await pg.click('#flists .chip:has-text("Tech")'); await pg.wait_for_timeout(200); await pg.click("#podAll"); await pg.wait_for_timeout(200)
    check("damaged saved places: good ones kept, nothing breaks", (await names(pg))[0] == "Episode 2" and "Old one" in await names(pg) and not pg.errs, (await names(pg), pg.errs)); await ctx.close()
    # sizes, with the real episode list
    shot = os.environ.get("SHOTS")
    for w, h in ((320, 568), (375, 667), (390, 844), (430, 932), (820, 1180), (844, 390)):
        ctx = await b.new_context(viewport={"width": w, "height": h}, service_workers="block", device_scale_factor=2); pg = await open_app(ctx, real=True); await ctx.route("https://*/**", lambda r: pod_audio(r) if r.request.resource_type == "media" else r.fallback())
        await nav(pg, "favs"); await pg.click('#flists .chip:has-text("Tech")'); await pg.wait_for_timeout(300); side = await pg.evaluate("[document.documentElement.scrollWidth-innerWidth,document.querySelector('#scroller').scrollWidth-document.querySelector('#scroller').clientWidth]")
        if shot: await pg.screenshot(path=f"{shot}/pods-{w}.png")
        i = await pg.evaluate("[...document.querySelectorAll('#podRow .pcard>b')].reduce((m,x,i,a)=>x.textContent.length>a[m].textContent.length?i:m,0)"); await pg.locator("#podRow .pcard").nth(i).click(); ok = await playing(pg); await nav(pg, "radio"); await pg.wait_for_timeout(400)
        r = await pg.evaluate("""()=>{const v=document.querySelector('#vRadio').getBoundingClientRect(),q=s=>document.querySelector(s).getBoundingClientRect(),L=q('#lcd'),out=[];
          for(const s of['#pTitle','#cass','#pPos','#pLeft','#pBack','#pFwd','#pSpeed','#play','#kSleep','#kInfo']){const r=q(s);if(!r.width||r.left<v.left-1||r.right>v.right+1||r.top<v.top-1||r.bottom>v.bottom+1)out.push(s)}
          for(const s of['#pTitle','#cass','#pPos','#pSeek'])if(q(s).bottom>L.bottom+1||q(s).top<L.top-1)out.push('lcd '+s);
          if(q('#cass').height<(innerHeight<500?45:60))out.push('tape small '+q('#cass').height);const a=['#pTitle','#pLine','#cass','#pPos'].map(q);for(let i=1;i<a.length;i++)if(a[i].top<a[i-1].bottom-2)out.push('overlap '+i);return out}""")
        if shot: await pg.screenshot(path=f"{shot}/tape-{w}.png")
        if h < 500 and r == ["#kSleep", "#kInfo"]:      # sideways: the lower keys are a scroll away
            await pg.evaluate("document.querySelector('#vRadio').scrollTop=999"); r = [] if await pg.evaluate("(()=>{const a=document.querySelector('#kInfo').getBoundingClientRect(),v=document.querySelector('#vRadio').getBoundingClientRect();return a.bottom<=v.bottom+1&&a.top>=v.top})()") else r
        await nav(pg, "favs"); await pg.click("#podAll"); await pg.wait_for_timeout(300); side2 = await pg.evaluate("document.querySelector('#scroller').scrollWidth-document.querySelector('#scroller').clientWidth")
        if shot: await pg.screenshot(path=f"{shot}/all-{w}.png")
        check(f"{w}x{h}: cards, cassette and episode list fit", ok and max(side + [side2]) <= 1 and not r and not pg.errs, (ok, side, side2, r, pg.errs)); await ctx.close()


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
        only = os.environ.get('ONLY')
        if only != 'rest': await podcasts(b)
        if only != 'pods': await named_lists(b); await rest_of_app(b); await offline(b)
        await b.close()
    print(f"\n{passed} passed, {len(fails)} failed", fails)

srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1", "--directory", ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
try: asyncio.run(main())
finally: srv.kill()
sys.exit(bool(fails))
