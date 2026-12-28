#!/usr/bin/env python3
"""The new World Radio (next/) in a real browser, all three looks, with every outside server simulated. Run: python3 tests/next_test.py"""
import asyncio, datetime, io, json, math, os, struct, subprocess, sys, time, wave
from urllib.parse import parse_qs, urlparse
from playwright.async_api import async_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PORT = 8766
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


def pod_lib():
    """the daily list as it is written today: numbers in Apple's directory, topics, and shows people start with"""
    sh = lambda i, name, by, kind, n, start=False: {"id": i, "apple": n, "name": name, "by": by, "kind": kind, "ini": name[:2].upper(), "start": start, "art": f"https://is1-ssl.mzstatic.com/image/{n}/400x400bb.jpg",
        "homepage": "https://show.test", "episodes": [ep(f"{n}{k}", k * 2 + n % 3, f"{name} part {k}") for k in range(3)]}
    return {"generated": "g2", "list": "tech", "kinds": ["AI", "Science"], "shows": [sh("st", "Starter Show", "Radio House", "AI", 501, True), sh("a502", "Quantum Weekly", "Lab People", "Science", 502)]
        + [sh(f"a{600 + i}", f"Library Show {i}", "Maker " + str(i), ["AI", "Science"][i % 2], 600 + i) for i in range(25)]}


APPLE = {"calls": [], "mode": "", "wait": 0}
async def apple(route):
    """Apple's podcast directory, simulated"""
    q = parse_qs(urlparse(route.request.url).query); APPLE["calls"].append(route.request.url)
    if APPLE["wait"]: await asyncio.sleep(APPLE["wait"])
    if APPLE["mode"] == "down": return await route.abort()
    if APPLE["mode"] == "busy": return await route.fulfill(status=403, body="", headers={"Access-Control-Allow-Origin": "*"})
    info = lambda n, name, by: {"kind": "podcast", "collectionId": n, "collectionName": name, "artistName": by, "feedUrl": "https://f.test/x", "primaryGenreName": "History", "collectionViewUrl": f"https://podcasts.apple.com/podcast/id{n}", "artworkUrl600": f"https://is1-ssl.mzstatic.com/image/{n}/600x600bb.jpg"}
    def e(n, name, k, **o):
        at = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=k * 7, minutes=5)
        return {**info(n, name, "x"), "kind": "podcast-episode", "trackName": f"{name} <u>no</u> {k}", "episodeUrl": f"http://pod.test/{n}-{k}.wav", "episodeGuid": f"g{n}-{k}", "releaseDate": at.strftime("%Y-%m-%dT%H:%M:%SZ"), "trackTimeMillis": 900000, "episodeContentType": "audio", "trackViewUrl": "https://podcasts.apple.com/e", **o}
    if "term" in q:
        t = q["term"][0]; far = 9001 if t == "quantum" else 9100 + sum(map(ord, t))
        if t == "zzz": res = []
        elif q["entity"][0] == "podcast": res = [info(far, f"The {t} <b>Hour</b>", "Far Away Media"), info(502, "Quantum Weekly: the long official name", "Lab People"), {**info(9002, "No feed", "x"), "feedUrl": ""}, None, {"collectionId": "x"}, info(far, "twice", "x")]
        else: res = [e(far, f"The {t} Hour", 0), e(9003, "Third", 1), e(9004, "Film", 1, episodeContentType="video"), e(9005, "Broken", 1, episodeUrl="javascript:alert(1)")]
    else:
        n = int(q["id"][0]); res = [] if n == 404404 else [info(n, "Quantum Weekly: the long official name" if n == 502 else "The Far Hour", "Far Away Media")] + [e(n, "Old", k) for k in range(200 if n == 9001 else 50)]
        if n == 502: res.append(e(n, "x", 0, episodeGuid="same", trackName="ignored"))
    await route.fulfill(status=200, content_type="text/javascript", body=json.dumps({"resultCount": len(res), "results": res}), headers={"Access-Control-Allow-Origin": "*"})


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



SIZES = eval(os.environ.get("SIZES", "()"))
LOOKS = ("atlas", "warm", "pulse")
DIR = {"down": False, "calls": []}
PHONE = dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, service_workers="block")
DESK = dict(viewport={"width": 1440, "height": 900}, service_workers="block")


async def dir3(route):
    DIR["calls"].append(route.request.url)
    if DIR["down"]: return await route.abort()
    await directory(route)


def send(body):
    async def h(r): await r.fulfill(status=200 if body else 404, content_type="application/json", body=(body if isinstance(body, str) else json.dumps(body)) if body else "")
    return h


async def open_new(ctx, look="", topics=TOPICS, pods=PODS, real=False, hash="", isl=True, places=True):
    pg = await ctx.new_page(); pg.errs = []; pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    await pg.add_init_script(HOOK); await ctx.route(lambda u: not u.startswith(B), lambda r: r.abort())
    await ctx.route("**/*radio-browser.info/**", dir3); await ctx.route("https://s.test/**", stream); await ctx.route("https://pod.test/**", pod_audio); await ctx.route("https://itunes.apple.com/**", apple)
    if real: await ctx.route("https://*/**", lambda r: pod_audio(r) if r.request.resource_type == "media" and ".test/" not in r.request.url else r.fallback())
    else:
        for name, body in (("topics", topics), ("podcasts", pods)):
            await ctx.route(f"**/data/{name}.json", send(body))
        if not places: await ctx.route("**/data/places.json", lambda r: r.fulfill(status=404, body=""))
        if not isl: await ctx.route("**/data/islamic.json", lambda r: r.fulfill(status=404, body=""))
    await pg.goto(f"{B}/next/" + (f"?look={look}" if look else "") + hash); await pg.wait_for_timeout(1500)
    return pg

names = lambda pg, sel="#main .row": pg.eval_on_selector_all(f"{sel} .tx>b", "e=>e.map(x=>x.textContent)")
txt = lambda pg, sel: pg.evaluate("s=>{const e=document.querySelector(s);return e?e.textContent.trim():null}", sel)
ls = lambda pg, k: pg.evaluate("k=>JSON.parse(localStorage.getItem('wr.'+k)||'null')", k)
now = lambda pg: pg.evaluate("window.__au?__au.currentTime:-1")
async def nav(pg, r): await pg.evaluate("r=>go(r)", r); await pg.wait_for_timeout(350)
async def state(pg, k, sec=9):
    for _ in range(sec * 5):
        if await pg.evaluate("P.k") == k and (k != "live" or not await pg.evaluate("__au.paused")): return True
        await pg.wait_for_timeout(200)
    return False
async def tap(pg, sel): await pg.locator(sel).locator("visible=true").first.click(timeout=8000); await pg.wait_for_timeout(250)


async def every_look(b):
    for lk in LOOKS:
        for kind, opt in (("phone", PHONE), ("computer", DESK)):
            ctx = await b.new_context(**opt); pg = await open_new(ctx, lk); T = f"{lk} {kind}: "
            check(T + "opens in its look, with stations", await pg.evaluate("document.documentElement.dataset.look") == lk and await pg.locator('#main [data-u]:has-text("Tone One")').count() > 0 and not pg.errs, pg.errs)
            await tap(pg, '#main [data-u]:has-text("Tone One") .hit'); check(T + "a tap plays, the bar shows it", await state(pg, "live") and "Tone One" in await txt(pg, "#bar .tx b") and "Kenya" in await txt(pg, "#bar .st"), await txt(pg, "#bar"))
            pl = await pg.evaluate("[...document.querySelectorAll('#main .pl')].filter(p=>p.offsetParent&&getComputedStyle(p.querySelectorAll('.i')[1]).display!='none').map(p=>!!p.closest('[data-u].on'))"); check(T + "only the playing one shows pause", all(pl), pl)
            await tap(pg, "#bar .big"); check(T + "pause", await pg.evaluate("__au.paused") and await txt(pg, "#bar .st") == "Paused"); await tap(pg, "#bar .big"); check(T + "play again", await state(pg, "live"))
            await tap(pg, "#bar .id"); check(T + "full player opens", await pg.is_visible("#now h2") and pg.url.endswith("#now")); a = await pg.evaluate("document.querySelector('#now .wave').toDataURL()"); await pg.wait_for_timeout(400); check(T + "wave moves", a != await pg.evaluate("document.querySelector('#now .wave').toDataURL()"))
            await pg.go_back(); await pg.wait_for_timeout(300); check(T + "Back closes it, app stays", not await pg.is_visible("#now") and "/next/" in pg.url and await state(pg, "live", 1))
            links = await pg.evaluate("[...new Set([...document.querySelectorAll('#tabs a,.hic a,.topnav a,#side a[data-r]')].filter(a=>a.offsetParent).map(a=>a.dataset.r))]"); check(T + "every section can be reached", set(links) - {"countries"} == {"home", "radio", "podcasts", "islamic", "tech", "favorites", "recent", "settings"}, links)
            for r in ("radio", "podcasts", "islamic", "tech", "favorites", "recent", "settings", "home"):
                e = pg.locator(f"#tabs a[data-r={r}]:visible,.hic a[data-r={r}]:visible,.topnav a[data-r={r}]:visible,#side a[data-r={r}]:visible").first; await e.click(); await pg.wait_for_timeout(150)
                if await pg.evaluate("route") != r: check(T + f"opens {r}", False, await pg.evaluate("route"))
            await pg.go_back(); await pg.wait_for_timeout(250); check(T + "Back goes one screen back", await pg.evaluate("route") == "settings")
            await nav(pg, "favorites"); await tap(pg, "#main .empty [data-a=go]"); check(T + "empty favorites leads to stations", await pg.evaluate("route") == "radio")
            check(T + "no errors, nothing blocked", not pg.errs and not await pg.evaluate("__csp.filter(x=>!/img-src/.test(x))"), (pg.errs, await pg.evaluate("__csp"))); await ctx.close()


async def stations(b):
    ctx = await b.new_context(**PHONE); pg = await open_new(ctx, "pulse")
    await pg.fill("#main .sb input", "tone"); await pg.wait_for_timeout(900); s = await pg.eval_on_selector_all(".sug li b:not(.th b)", "e=>e.map(x=>x.textContent)")
    check("suggestions while typing", s[:2] == ["Tone One", "Tone Two"], s); await pg.locator(".sug li button").nth(1).click(); check("a suggestion plays", await state(pg, "live") and "Tone Two" in await txt(pg, "#bar .tx b") and not await pg.is_visible(".sug"))
    await pg.fill("#main .sb input", "robots"); await pg.wait_for_timeout(700); check("suggestions include podcast episodes", "Robots" in await txt(pg, "#main .sug")); await pg.press("#main .sb input", "Escape"); check("Escape closes them", not await pg.is_visible(".sug"))
    await pg.fill("#main .sb input", "tone one"); await pg.press("#main .sb input", "Enter"); await pg.wait_for_timeout(700)
    check("Enter opens the results", await pg.evaluate("route") == "radio" and await names(pg) == ["Tone One"] and "1 station for “tone one”" in await txt(pg, "#count"), (await names(pg), await txt(pg, "#count")))
    await pg.fill("#main .sb input", "startup"); await pg.wait_for_timeout(1100); check("results follow typing, own lists included", await names(pg) == ["Startup Talk"], await names(pg))
    await tap(pg, "[data-a=sx]"); await pg.wait_for_timeout(500); check("clear search shows everything", len(await names(pg)) == 3, await names(pg))
    await tap(pg, '.tile[data-n="Somalia"]'); await pg.wait_for_timeout(700); n = len(await names(pg)); check("Somalia: our extra stations are there", n >= 20 and "in Somalia" in await txt(pg, "#count"), (n, await txt(pg, "#count")))
    check("tile and filter agree", await pg.get_attribute('.tile[data-n="Somalia"]', "aria-pressed") == "true" and await pg.input_value(".filters select[data-f=cc]") == "SO")
    await pg.fill("#main .sb input", "slow"); await pg.wait_for_timeout(1300); check("nothing in Somalia: looks everywhere and says so", await names(pg) == ["Slow Station"] and "everywhere" in await txt(pg, "#count"), await txt(pg, "#count"))
    await pg.fill("#main .sb input", "zzzz"); await pg.wait_for_timeout(1300); check("no match is said plainly", "No station matches" in await txt(pg, "#count"), await txt(pg, "#count"))
    await tap(pg, "[data-a=clearf]"); await pg.wait_for_timeout(500); check("Clear all", len(await names(pg)) == 3 and not await pg.is_visible("[data-a=clearf]"))
    await pg.select_option(".filters select[data-f=cc]", "KE"); await pg.wait_for_timeout(600); check("country filter", await names(pg) == ["Tone One", "Tone Two"], await names(pg)); await tap(pg, '.tile[data-n="Kenya"]'); await pg.wait_for_timeout(500); check("same tile again takes it off", len(await names(pg)) == 3)
    await tap(pg, '#main .row:has-text("Tone One") .hit'); await state(pg, "live"); await tap(pg, "#bar [data-a=next]"); await state(pg, "live"); check("Next stays in the list", await txt(pg, "#bar .tx b") == "Tone Two"); await tap(pg, "#bar .id"); await tap(pg, "#now [data-a=prev]"); await state(pg, "live"); check("Previous, and the full player follows", await txt(pg, "#now h2") == "Tone One")
    await tap(pg, "#now [data-a=surprise]"); check("Surprise me", await state(pg, "live")); await tap(pg, "[data-a=close]"); check("close button", not await pg.is_visible("#now"))
    DIR["down"] = True; await nav(pg, "radio"); await pg.fill("#main .sb input", "qqxyz"); await pg.wait_for_timeout(1500); c1 = await txt(pg, "#count"); DIR["down"] = False; await tap(pg, "[data-a=more]"); await pg.wait_for_timeout(600); check("directory down: says so, Try again works", "Couldn't reach" in c1 and "No station matches" in await txt(pg, "#count"), (c1, await txt(pg, "#count")))
    # favourites and presets
    await tap(pg, "[data-a=clearf]"); await pg.wait_for_timeout(500)
    for n in ("Tone One", "Tone Two", "Slow Station"): await tap(pg, f'#main .row:has-text("{n}") .star')
    check("stars save", [f["name"] for f in await ls(pg, "favs")] == ["Tone One", "Tone Two", "Slow Station"] and "quick preset 3" in await txt(pg, "#toast"), await txt(pg, "#toast"))
    await nav(pg, "home"); check("presets on Home", await pg.locator("#presets li[data-u]").count() == 3); await tap(pg, "#presets li:nth-child(3) .hit"); check("a preset plays", await state(pg, "live") and "Slow" in await txt(pg, "#bar .tx b"))
    await tap(pg, "#presets [data-a=edit]"); check("Edit opens", await pg.evaluate("route") == "favorites" and await pg.locator(".ed .row").count() == 3); await tap(pg, "[data-a=up][data-i='2']"); check("move up", [f["name"] for f in await ls(pg, "favs")] == ["Tone One", "Slow Station", "Tone Two"], await ls(pg, "favs"))
    await tap(pg, "[data-a=del][data-i='0']"); n1 = len(await ls(pg, "favs")); await tap(pg, "#toast button"); check("remove, then Undo", n1 == 2 and len(await ls(pg, "favs")) == 3); await tap(pg, ".vh1 [data-a=edit]"); check("Done", await pg.locator(".ed").count() == 0)
    await nav(pg, "radio"); await tap(pg, '#main .row:has-text("Tone Two") .star'); await tap(pg, '#main .row:has-text("Tone Two") .hit'); await state(pg, "live"); await nav(pg, "favorites"); await tap(pg, "#presets .no .hit"); check("an empty preset saves what is playing", [f["name"] for f in await ls(pg, "favs")][-1] == "Tone Two")
    await nav(pg, "recent"); check("Recent, newest first", (await names(pg))[0] == "Tone Two", await names(pg)); check("no errors", not pg.errs, pg.errs); await ctx.close()
    # Islamic, real list
    ctx = await b.new_context(**PHONE); pg = await open_new(ctx, "warm", real=True); await nav(pg, "islamic"); n = len(await names(pg)); check("Islamic list is full", n > 400 and str(n) in await txt(pg, "#count"), n)
    a = await names(pg); await tap(pg, ".rail button:nth-child(8)"); y = await pg.evaluate("scrollY"); check("letter rail jumps", y > 800, y)
    await pg.evaluate("scrollTo(0,0)"); await pg.fill("#main .sb input", "qanat sunna nabawi"); await pg.wait_for_timeout(400); check("finds the Sunnah channel by another spelling", any("Sunnah" in x for x in await names(pg)), await names(pg))
    await tap(pg, "[data-a=starall]"); k = len(await ls(pg, "favs")); await tap(pg, "#toast button"); check("Star all and Undo", k >= 1 and not await ls(pg, "favs"), k); await tap(pg, "#main [data-a=sx]")
    await tap(pg, '.chip:has-text("Nasheed")'); m = len(await names(pg)); check("kinds filter", 0 < m < 60, m); await pg.select_option("select[data-f=icc]", index=1); await pg.wait_for_timeout(200); check("country filter there", 0 < len(await names(pg)) <= m)
    await tap(pg, '.chip:has-text("All")'); await pg.select_option("select[data-f=icc]", ""); first = (await names(pg))[0]; await pg.evaluate("play(LISTS.isl[0],LISTS.isl,0)"); await pg.wait_for_timeout(600); await tap(pg, "#bar .id"); t1 = await txt(pg, "[data-a=isl] span"); await tap(pg, "[data-a=isl]"); t2 = await txt(pg, "[data-a=isl] span"); await tap(pg, "[data-a=close]"); check("remove from the Islamic list", "Remove" in t1 and "Add" in t2 and len(await names(pg)) == n - 1, (t1, t2)); check("no errors in Islamic", not pg.errs, pg.errs); await ctx.close()
    # Tech & AI
    ctx = await b.new_context(**PHONE); pg = await open_new(ctx, "atlas", hash="#tech"); check("Tech & AI list and episodes", await names(pg, "#main ul.rows .row") == ["AI One <b>x</b>", "AI Two", "Startup Talk", "World Talk"] and await pg.locator(".epc").count() == 4, await names(pg)); await tap(pg, '.chip[data-v="AI"]'); await tap(pg, '#main .row:has-text("AI Two") .hit'); await state(pg, "live"); await tap(pg, "#bar .id"); await tap(pg, "[data-a=tec]"); await tap(pg, "[data-a=close]"); await nav(pg, "tech"); check("take a station off the list", "AI Two" not in await names(pg)); await pg.reload(); await pg.wait_for_timeout(1300); check("...and it stays off", "AI Two" not in await names(pg) and len(await names(pg)) >= 3, await names(pg)); await ctx.close()


async def podcasts(b):
    ctx = await b.new_context(**PHONE); pg = await open_new(ctx, "pulse", hash="#podcasts"); n = await names(pg)
    check("episodes by day, bad entries dropped", len(n) == 6 and n[0].startswith("Robots <i>") and (await pg.eval_on_selector_all(".lt", "e=>e.map(x=>x.textContent)"))[-1] == "Older", n)
    await tap(pg, "#main .row .hit"); ok = await state(pg, "live"); check("an episode plays", ok and "pod.test/1.wav" in await pg.evaluate("__au.src")); check("bar shows time and +30, no live badge", "left" in await txt(pg, "#bar .st") and await pg.is_visible("#bar [data-a=fwd]") and not await pg.is_visible("#bar .live"), await txt(pg, "#bar .st"))
    t0 = await now(pg); await tap(pg, "#bar [data-a=fwd]"); await tap(pg, "#bar [data-a=fwd]"); t1 = await now(pg); check("+30 twice", 59 < t1 - t0 < 64, (t0, t1)); await tap(pg, "#bar .id"); await tap(pg, "#now [data-a=back]"); await pg.wait_for_timeout(200); t2 = await now(pg); check("-15", 13 < t1 - t2 < 16, (t1, t2))
    bx = await pg.locator(".seek").bounding_box(); await pg.touchscreen.tap(bx["x"] + bx["width"] * .5, bx["y"] + 22); await pg.wait_for_timeout(600); check("tap on the bar", 445 < await now(pg) < 456 and bx["height"] >= 44, await now(pg))
    await pg.mouse.move(bx["x"] + bx["width"] * .5, bx["y"] + 20); await pg.mouse.down(); await pg.mouse.move(bx["x"] + bx["width"] * .2, bx["y"] + 20, steps=4); d = await txt(pg, ".t1"); await pg.mouse.up(); await pg.wait_for_timeout(500); check("drag", d in ("2:59", "3:00", "3:01") and 178 < await now(pg) < 184, (d, await now(pg)))
    await state(pg, "live"); await tap(pg, "[data-a=rate][data-v='2']"); t0 = await now(pg); await pg.wait_for_timeout(2000); check("2x speed is real", (await now(pg)) - t0 > 3 and await pg.get_attribute("[data-a=rate][data-v='2']", "aria-pressed") == "true")
    await tap(pg, "#now .big"); p1 = await now(pg); await tap(pg, "#now .big"); check("pause and carry on in place", await state(pg, "live") and abs(await now(pg) - p1) < 4)
    check("lock screen", await pg.evaluate("navigator.mediaSession.metadata.title.startsWith('Robots')&&navigator.mediaSession.metadata.artist==='Alpha Show'")); await tap(pg, "#now .star"); check("star saves the episode, not a station", len(await ls(pg, "podSaved")) == 1 and not await ls(pg, "favs"))
    check("INFO links", await pg.get_attribute(".acts a", "href") == "https://show.test/1" and await pg.locator("[data-a=isl]").count() == 0); await tap(pg, "[data-a=close]"); p1 = await now(pg); await pg.reload(); await pg.wait_for_timeout(1400)
    check("reopened: same episode waits at its place", "Robots" in await txt(pg, "#bar .tx b") and "pick up" in await txt(pg, "#bar .st"), await txt(pg, "#bar .st")); await tap(pg, "#bar .big"); check("...and plays from there at 2x", await state(pg, "live") and abs(await now(pg) - p1) < 7 and await pg.evaluate("__au.playbackRate") == 2, (p1, await now(pg)))
    POD["down"] = True; t = await now(pg); await pg.evaluate("__au.dispatchEvent(new Event('error'))"); await pg.wait_for_timeout(500); s1 = await txt(pg, "#bar .st"); POD["down"] = False; check("signal lost: reconnects in place", await state(pg, "live", 14) and "reconnecting" in s1 and abs(await now(pg) - t) < 9, (s1, t, await now(pg)))
    POD["down"] = True; await pg.evaluate("__au.dispatchEvent(new Event('error'))"); ok = await state(pg, "err", 14); s1 = await txt(pg, "#bar .st"); POD["down"] = False; check("gone for good: says so, keeps the place", ok and "won't play" in s1 and list((await ls(pg, "podPos")).values())[0][0] > 170, s1); await tap(pg, "#bar .big"); check("play again works after that", await state(pg, "live") and await now(pg) > 165)
    await nav(pg, "podcasts"); await tap(pg, '.chip:has-text("Unfinished")'); check("Unfinished", (await names(pg))[0].startswith("Robots") and "left" in await txt(pg, "#main .note"), await names(pg)); await tap(pg, '.chip:has-text("Saved")'); check("Saved", len(await names(pg)) == 1); await tap(pg, '.chip:has-text("All shows")'); await tap(pg, '.shc .hit:has-text("Beta")'); check("one show only", await names(pg) == ["Short one", "Episode 6"], await names(pg)); await tap(pg, "[data-a=goback]"); await tap(pg, '.chip[data-v="new"]')
    await tap(pg, '#main .row:has-text("Short one") .hit'); await state(pg, "live"); check("first one kept its place", any(165 < v[0] and not v[3] for v in (await ls(pg, "podPos")).values()))
    for _ in range(90):
        if "short5" not in await pg.evaluate("__au.src"): break
        await pg.wait_for_timeout(300)
    check("finished: next one starts, finished one ticked off", await state(pg, "live") and "pod.test/2.wav" in await pg.evaluate("__au.src") and (await ls(pg, "podPos"))["pod-bb-e5"][3] == 1, await pg.evaluate("__au.src"))
    await pg.evaluate("Object.defineProperty(document,'hidden',{value:true,configurable:true});__au.pause()"); await pg.wait_for_timeout(300); s1 = await pg.evaluate("P.want"); t = await now(pg); await pg.evaluate("Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'))"); check("another app took the sound: carries on when you come back", not s1 and await state(pg, "live") and abs(await now(pg) - t) < 4)
    await tap(pg, "#bar .id"); await tap(pg, "[data-a=sleep][data-v='15']"); await pg.wait_for_timeout(1200); s1 = await txt(pg, ".sl"); await pg.evaluate("Date.now=(n=>()=>n()+16*60000)(Date.now)"); await pg.wait_for_timeout(1500); check("sleep timer", s1 == "15 min left" and await pg.evaluate("__au.paused") and "good night" in await txt(pg, "#now .st"), (s1, await txt(pg, "#now .st"))); await tap(pg, "[data-a=close]")
    await nav(pg, "radio"); await pg.wait_for_timeout(400); await tap(pg, '#main .row:has-text("Tone One") .hit'); check("a station after a podcast: normal speed, station keys", await state(pg, "live") and await pg.evaluate("__au.playbackRate") == 1 and await pg.is_visible("#bar [data-a=next]") and await pg.is_visible("#bar .live"))
    # switch looks while it plays; move everything to another phone, and from the first app
    await nav(pg, "settings"); t = await now(pg)
    for lk in LOOKS: await tap(pg, f".lk.{lk}"); check(f"switch to {lk} without stopping the sound", await pg.evaluate("document.documentElement.dataset.look") == lk and await state(pg, "live", 1) and "Tone One" in await txt(pg, "#bar .tx b"))
    check("sound never stopped", await now(pg) > t + .5); await pg.reload(); await pg.wait_for_timeout(900); check("the look is remembered", await pg.evaluate("document.documentElement.dataset.look") == "pulse")
    code = await pg.evaluate("packUp()"); pos = await ls(pg, "podPos"); check("no errors", not pg.errs and not await pg.evaluate("__csp.filter(x=>!/img-src/.test(x))"), (pg.errs, await pg.evaluate("__csp"))); await ctx.close()
    ctx = await b.new_context(**PHONE); pg = await open_new(ctx, "warm", hash="#settings"); await tap(pg, "[data-a=pastecode]"); await pg.fill("#mvT", "nonsense"); await tap(pg, "[data-a=usecode]"); t = await txt(pg, "#toast"); await pg.fill("#mvT", code); await tap(pg, "[data-a=usecode]"); await pg.wait_for_timeout(3000)
    check("wrong code refused, right code brings everything", "not a World Radio code" in t and {k: v[0] for k, v in (await ls(pg, "podPos")).items()} == {k: v[0] for k, v in pos.items()} and len(await ls(pg, "podSaved")) == 1 and await pg.evaluate("document.documentElement.dataset.look") == "pulse", t); await ctx.close()
    ctx = await b.new_context(**PHONE); pg = await ctx.new_page(); await ctx.route(lambda u: not u.startswith(B), lambda r: r.abort()); await pg.goto(B + "/"); await pg.wait_for_timeout(800); await pg.evaluate("localStorage.setItem('wr.favs',JSON.stringify([{stationuuid:'x1',name:'My Old Favourite',url:'https://s.test/9',url_resolved:'https://s.test/9',countrycode:'SO'}]))"); old = await pg.evaluate("packUp()"); await pg.close()
    ctx2 = await b.new_context(**PHONE); pg = await open_new(ctx2, "atlas", hash="#settings"); await tap(pg, "[data-a=pastecode]"); await pg.fill("#mvT", old); await tap(pg, "[data-a=usecode]"); await pg.wait_for_timeout(3000); await nav(pg, "favorites"); check("a code from the first World Radio works", "My Old Favourite" in await names(pg), await names(pg)); await ctx.close(); await ctx2.close()


async def library(b):
    shows = lambda pg: pg.eval_on_selector_all("#shows .shc b", "e=>e.map(x=>x.textContent)")
    async def search(pg, q, ms=1500): await pg.fill('[data-sb="pods"] input', q); await pg.wait_for_timeout(ms)
    APPLE.update(calls=[], mode="", wait=0); ctx = await b.new_context(**PHONE); pg = await open_new(ctx, "atlas", pods=pod_lib(), hash="#podcasts")
    check("New lists every show at once, and says how many", len(await names(pg)) == 60 and "81 episodes from 27 shows" in await txt(pg, "#main .count"), (len(await names(pg)), await txt(pg, "#main .count"))); await tap(pg, "[data-a=pmore]"); check("...and shows the rest", len(await names(pg)) == 81 and await pg.locator("[data-a=pmore]").count() == 0)
    await pg.select_option("[data-f=pfrom]", "Science"); await pg.wait_for_timeout(200); n = await names(pg); check("only one topic", len(n) == 39 and "Starter" not in " ".join(n), len(n)); await pg.reload(); await pg.wait_for_timeout(1300); check("the choice is remembered", len(await names(pg)) == 39)
    await pg.select_option("[data-f=pfrom]", "*"); await pg.wait_for_timeout(200); check("nothing followed yet: says what to do", "tap Follow" in await txt(pg, "#main .empty") if await pg.locator("#main .empty").count() else "tap Follow" in await txt(pg, "#main"))
    check("opening Podcasts asks the directory nothing", not APPLE["calls"], APPLE["calls"])
    # all shows, topics, follow
    await tap(pg, '.chip[data-v="browse"]'); check("every show has a card, starters first", len(await shows(pg)) == 27 and (await shows(pg))[0] == "Starter Show"); await tap(pg, '.chip[data-a=pkind][data-v="Science"]'); check("topic", len(await shows(pg)) == 13 and "Quantum Weekly" in await shows(pg), await shows(pg))
    await tap(pg, '.shc:has-text("Quantum Weekly") .fol'); f = pg.locator('.shc:has-text("Quantum Weekly") .fol'); check("follow", await f.get_attribute("aria-pressed") == "true" and (await f.inner_text()).strip() == "Following" and [x["id"] for x in await ls(pg, "podFollow")] == ["a502"]); await tap(pg, '.chip[data-a=pkind][data-v="*"]'); check("the shows you follow", await shows(pg) == ["Quantum Weekly"])
    await tap(pg, '.chip[data-v="new"]'); n = await names(pg); check("New from shows you follow", len(n) == 3 and all("Quantum" in x for x in n), n); await nav(pg, "home"); await pg.wait_for_timeout(300); n = await pg.eval_on_selector_all(".epc .tx>b,.epc .tx b", "e=>[...new Set(e.map(x=>x.textContent))]"); check("Home: followed shows first, then a mix", n[0].startswith("Quantum") and any("Starter" in x for x in n), n)
    # the search in every podcast
    await nav(pg, "podcasts"); await tap(pg, '.chip[data-v="browse"]'); APPLE["calls"].clear(); await pg.locator('[data-sb="pods"] input').press_sequentially("quantum", delay=60); await pg.wait_for_timeout(1600); s = await shows(pg)
    check("search: our own first, then every other podcast, then episodes", s == ["Quantum Weekly", "The quantum <b>Hour</b>"] and await names(pg, "#shows") == ["The quantum Hour <u>no</u> 0", "Third <u>no</u> 1"], (s, await names(pg, "#shows"))); check("typing asks only once", len(APPLE["calls"]) == 2, APPLE["calls"]); check("no cookies or referrer needed, only the words are sent", all("term=quantum" in u and u.startswith("https://itunes.apple.com/search?") for u in APPLE["calls"]))
    await tap(pg, '#shows .row:has-text("Third") .hit'); check("an episode found by search plays, over https", await state(pg, "live") and "https://pod.test/9003-1.wav" in await pg.evaluate("__au.src"), await pg.evaluate("__au.src")); await tap(pg, "#bar .id"); await tap(pg, '#now button:has-text("All episodes")'); await pg.wait_for_timeout(900); check("from the player to its show", await pg.evaluate("location.hash") == "#show-a9003" and not await pg.is_visible("#now") and len(await names(pg)) == 40, (await pg.evaluate("location.hash"), len(await names(pg))))
    await tap(pg, "[data-a=goback]"); await pg.wait_for_timeout(1300); check("Back: your search is still there", (await shows(pg))[:1] == ["Quantum Weekly"] and await pg.input_value('[data-sb="pods"] input') == "quantum"); await tap(pg, '.shc:has-text("Hour") .hit'); await pg.wait_for_timeout(900)
    check("a show outside the library: 200 episodes", "200 newest episodes" in await txt(pg, "#eps .count") and "Far Away" in await txt(pg, ".shh p") and "<b>Hour</b>" in await txt(pg, ".shh h1") and await pg.locator(".shh h1 b").count() == 0, await txt(pg, "#eps .count")); await tap(pg, "[data-a=smore]"); check("more of them", len(await names(pg)) == 100); await pg.select_option("[data-f=eord]", "1"); await pg.wait_for_timeout(200); check("oldest first", (await names(pg))[0].endswith(" 199"), (await names(pg))[0])
    await tap(pg, ".shh .fol"); await pg.wait_for_timeout(600); check("follow it", [x["id"] for x in await ls(pg, "podFollow")] == ["a9001", "a502"]); t = await pg.evaluate("titled()"); check("Podcasts is lit in the menu, title names the show", await pg.locator('#tabs [aria-current=page]:has-text("Podcasts")').count() == 1 and "Hour" in t, t); await tap(pg, "[data-a=playnew]"); check("play newest", await state(pg, "live") and "9001-0" in await pg.evaluate("__au.src"))
    await tap(pg, "#bar .id"); await tap(pg, "#now .star"); await tap(pg, "[data-a=close]"); await pg.reload(); await pg.wait_for_timeout(1500); check("reload keeps the show open", "Hour" in await txt(pg, ".shh h1") and len(await names(pg)) == 40, await txt(pg, ".shh h1")); await tap(pg, "[data-a=goback]"); check("Back works there too", await pg.evaluate("location.hash") == "#podcasts", await pg.evaluate("location.hash"))
    await tap(pg, '.chip[data-v="saved"]'); check("saved episode from outside stays", await names(pg) == ["Old <u>no</u> 0"], await names(pg)); await tap(pg, '.chip[data-v="new"]'); n = await names(pg); check("New has the followed outside show too", len(n) == 8 and any(x.startswith("Old") for x in n), n); APPLE["calls"].clear(); await pg.reload(); await pg.wait_for_timeout(1300); check("asked again only after three hours", not APPLE["calls"], APPLE["calls"])
    code = await pg.evaluate("packUp()"); check("the moving code carries what you follow", "a9001" in await pg.evaluate("JSON.stringify(localStorage)") and len(code) > 50); check("no errors, nothing blocked", not pg.errs and not await pg.evaluate("__csp.filter(x=>!/img-src/.test(x))"), (pg.errs, await pg.evaluate("__csp"))); await ctx.close()
    ctx = await b.new_context(**PHONE); pg = await open_new(ctx, "warm", pods=pod_lib(), hash="#settings"); await tap(pg, "[data-a=pastecode]"); await pg.fill("#mvT", code); await tap(pg, "[data-a=usecode]"); await pg.wait_for_timeout(3000); check("...and the other phone follows them", sorted(x["id"] for x in await ls(pg, "podFollow")) == ["a502", "a9001"], await ls(pg, "podFollow"))
    # a show of the library: its daily episodes at once, older ones after; and if the directory does not answer
    await nav(pg, "podcasts"); await tap(pg, '.chip[data-v="browse"]'); APPLE["wait"] = 1.5; await tap(pg, '.shc:has-text("Library Show 3") .hit'); n = len(await names(pg)); await pg.wait_for_timeout(2300); check("library show: newest at once, older ones follow", n == 3 and "53 episodes" in await txt(pg, "#eps .count"), (n, await txt(pg, "#eps .count"))); APPLE["wait"] = 0
    APPLE["mode"] = "down"; await tap(pg, "[data-a=goback]"); await tap(pg, '.shc:has-text("Library Show 4") .hit'); await pg.wait_for_timeout(700); check("directory down: the daily episodes stay, and it says so", len(await names(pg)) == 3 and "Couldn't reach" in await txt(pg, "#eps"), await txt(pg, "#eps")); await tap(pg, "[data-a=goback]"); await search(pg, "history"); check("search with the directory down", "Couldn't reach" in await txt(pg, "#shows"), await txt(pg, "#shows"))
    APPLE["mode"] = ""; await tap(pg, "[data-a=pretry]"); await pg.wait_for_timeout(700); check("try again works", "The history <b>Hour</b>" in await shows(pg), await shows(pg)); await search(pg, "zzz"); check("nothing found says so", "No podcast found" in await txt(pg, "#shows")); APPLE["mode"] = "busy"; await search(pg, "rome"); check("too many searches: says wait a minute", "Wait a minute" in await txt(pg, "#shows")); APPLE["mode"] = ""
    await pg.evaluate("asked.length=0"); APPLE["calls"].clear()
    for i in range(12): await search(pg, f"word {i}", 850)
    check("never more than 18 questions a minute", len(APPLE["calls"]) == 18 and "Wait a minute" in await txt(pg, "#shows"), (len(APPLE["calls"]), (await txt(pg, "#shows"))[:90]))
    await pg.evaluate("asked.length=0"); APPLE["wait"] = .8; await pg.fill('[data-sb="pods"] input', "slow one"); await pg.wait_for_timeout(800); APPLE["wait"] = 0; await search(pg, "fast one", 2200); check("a slow old answer never replaces the new one", "The fast one <b>Hour</b>" in await shows(pg) and not any("slow" in x for x in await shows(pg)), await shows(pg)); await tap(pg, '[data-sb="pods"] .sx'); check("clear the search", len(await shows(pg)) == 27, len(await shows(pg)))
    await pg.evaluate("asked.length=0;location.hash='show-a404404'"); await pg.wait_for_timeout(900); check("a show that is gone says so", "not in the directory" in await txt(pg, "#main"), await txt(pg, "#main")); await pg.evaluate("location.hash='show-<x>'"); await pg.wait_for_timeout(500); check("a nonsense address opens Home", await pg.evaluate("route") == "home")
    # from the other searches in the app
    await pg.evaluate("asked.length=0"); await nav(pg, "radio"); await pg.fill('#main .sb input', "quantum"); await pg.wait_for_timeout(1200); check("the radio search offers podcasts too", await pg.locator('[data-a=podq]').locator("visible=true").count() >= 1); await tap(pg, "[data-a=podq]"); await pg.wait_for_timeout(1500); check("...and takes your words along", await pg.input_value('[data-sb="pods"] input') == "quantum" and len(await shows(pg)) == 2, await shows(pg)); check("no errors, nothing blocked (2)", not pg.errs and not await pg.evaluate("__csp.filter(x=>!/img-src/.test(x))"), (pg.errs, await pg.evaluate("__csp"))); await ctx.close()
    ctx = await b.new_context(**DESK); pg = await open_new(ctx, "warm", pods=pod_lib()); await pg.locator("header .sb input, .sb input").locator("visible=true").first.fill("quantum"); await pg.wait_for_timeout(900); check("suggestions show the podcast itself", await pg.locator('.sug [data-a=open]:has-text("Quantum Weekly")').count() == 1); await tap(pg, '.sug [data-a=open]'); await pg.wait_for_timeout(900); check("...and open it", await pg.evaluate("location.hash") == "#show-a502" and "Quantum Weekly" == await txt(pg, ".shh h1") and not pg.errs, (await txt(pg, ".shh h1"), pg.errs)); await ctx.close()
    # damaged saved data must not stop the app
    ctx = await b.new_context(**PHONE); pg = await open_new(ctx, "pulse", pods=pod_lib()); await pg.evaluate("localStorage.setItem('wr.podFollow','[null,5,{\"id\":\"a1 b\"},{\"id\":\"a502\",\"name\":\"Q\"}]');localStorage.setItem('wr.podOut','{\"a502\":5,\"a777\":{\"t\":1,\"eps\":[null,{}]}}');localStorage.setItem('wr.podFrom','{\"x\":1}')"); await pg.reload(); await pg.wait_for_timeout(1300); await nav(pg, "podcasts"); check("damaged saved data is ignored", len(await names(pg)) == 60 and not pg.errs, pg.errs); await ctx.close()


async def browse(b):
    real = json.load(open(os.path.join(ROOT, "data", "places.json"))); N = len(real["cc"]); flags = {f[:-4].upper() for f in os.listdir(os.path.join(ROOT, "next", "flags"))}
    check("every country in the list has its flag", N > 200 and not set(real["cc"]) - flags, set(real["cc"]) - flags)
    cards = lambda pg, sel="#brw": pg.eval_on_selector_all(f"{sel} li b", "e=>e.map(x=>x.textContent)")
    async def find(pg, q, ms=350): await pg.fill('[data-sb="brw"] input', q); await pg.wait_for_timeout(ms); return await cards(pg)
    for lk in LOOKS:
        ctx = await b.new_context(**PHONE); pg = await open_new(ctx, lk); T = lk + ": "; bx = await pg.locator(".tiles.cc .every").bounding_box()
        check(T + "Home offers all countries, in sight without scrolling sideways", f"All {N}" == await txt(pg, ".tiles.cc .every") and bx["x"] >= 0 and bx["x"] + bx["width"] <= 390 and bx["y"] < 700, (await txt(pg, ".tiles.cc .every"), bx)); await tap(pg, ".tiles.cc .every"); n = await cards(pg)
        check(T + "every country is there, yours first", len(n) == N + 5 and n[:5] == ["Somalia", "Kenya", "Tanzania", "US", "UK"], (len(n), n[:6])); check(T + "Radio is lit in the menu", await pg.locator('#tabs [aria-current=page]:visible').count() == 1 and await txt(pg, "#tabs [aria-current=page]") in ("Radio", "Live")); await pg.go_back(); await pg.wait_for_timeout(300); check(T + "Back returns Home", await pg.evaluate("route") == "home"); await ctx.close()
    ctx = await b.new_context(**PHONE); pg = await open_new(ctx, "atlas", hash="#countries"); check("numbers under the flags", f'{real["cc"]["KE"][0]} stations' in await txt(pg, "#brw .ctys"), await txt(pg, "#brw .ctys"))
    await tap(pg, '.chip[data-v="Africa"]'); n = await cards(pg); check("one part of the world", 50 <= len(n) < 62 and {"Somalia", "Kenya", "Tanzania", "Egypt", "Ethiopia"} <= set(n) and "Yemen" not in n, (len(n), n)); await tap(pg, '.chip[data-v="Middle East"]'); check("Middle East", {"Yemen", "Saudi Arabia", "UAE", "Türkiye"} <= set(await cards(pg)), await cards(pg)); await tap(pg, '.chip[data-a=breg][data-v=""]')
    for q, want in (("uae", "UAE"), ("dubai", "UAE"), ("ivory", "Côte d’Ivoire"), ("zanzibar", "Tanzania"), ("somaliland", "Somalia"), ("england", "UK"), ("cote d", "Côte d’Ivoire"), ("usa", "US"), ("ethiopia", "Ethiopia")): n = await find(pg, q); check(f"find “{q}”", want in n[:2], n[:4])
    await find(pg, "blue <i>"); check("nothing by that name: offers the station search", "blue <i>" in await txt(pg, "#brw") and await pg.locator("#brw i:not(.gl)").count() == 0, await txt(pg, "#brw")); await tap(pg, "[data-a=brall]"); await pg.wait_for_timeout(500); check("...and takes the words along", await pg.evaluate("route") == "radio" and await pg.evaluate("F.q") == "blue <i>")
    # a country's page, and back to the same spot
    await pg.evaluate("U.brQ='';location.hash='countries'"); await pg.wait_for_timeout(400); k = pg.locator('.cty:has-text("Kenya") .hit').nth(1); await k.scroll_into_view_if_needed(); await pg.wait_for_timeout(200); y = await pg.evaluate("scrollY"); await k.click(); await pg.wait_for_timeout(800); n = await names(pg, "#found .row")
    check("a flag opens that country's stations", await txt(pg, "#rh h1") == "Kenya" and await pg.evaluate("scrollY") == 0 and n and set(await pg.evaluate("LISTS.found.map(s=>s.countrycode)")) == {"KE"} and "Kenya" in await txt(pg, "#count") and "Kenya" in await pg.title(), (await txt(pg, "#rh h1"), n, await txt(pg, "#count"))); check("stations come first there: no shortcuts in the way", not await pg.is_visible(".v-radio .quick") and (await pg.locator("#found .row").first.bounding_box())["y"] < 560, await pg.locator("#found .row").first.bounding_box())
    await tap(pg, "[data-a=goback]"); await pg.wait_for_timeout(400); check("Back: the same spot among the flags", await pg.evaluate("route") == "countries" and abs(await pg.evaluate("scrollY") - y) < 40, (y, await pg.evaluate("scrollY")))
    # choose what is on Home
    DIR["calls"].clear(); await pg.locator('.pin[data-v="EG"]').first.click(); await pg.wait_for_timeout(500); check("add a country to Home", (await ls(pg, "myCC"))[-1] == "EG" and "Egypt is on your Home" in await txt(pg, "#toast") and await pg.locator('.pin[data-v="EG"]').first.get_attribute("aria-pressed") == "true" and any("countrycode=EG" in u for u in DIR["calls"]), (await ls(pg, "myCC"), await txt(pg, "#toast")))
    await nav(pg, "home"); check("it is on Home", await pg.eval_on_selector_all(".tiles.cc [data-f]", "e=>e.map(x=>x.dataset.n)") == ["Somalia", "Kenya", "Tanzania", "US", "UK", "Egypt"]); await tap(pg, '.tile[data-n="Egypt"]'); await pg.wait_for_timeout(500); check("shortcut opens it, button says On Home", await txt(pg, "#rh h1") == "Egypt" and await txt(pg, "#rh .fol span") == "On Home" and await pg.is_visible(".v-radio .quick")); await tap(pg, "#rh .fol"); check("take it off from there", "EG" not in await ls(pg, "myCC") and await txt(pg, "#rh .fol span") == "Add to Home" and await pg.locator('.tile[data-n="Egypt"]').count() == 0)
    await pg.reload(); await pg.wait_for_timeout(1200); await pg.evaluate("location.hash='countries'"); await pg.wait_for_timeout(300)
    for c in ("ET", "UG", "SA", "IN", "FR", "DE"): await pg.locator(f'.pin[data-v="{c}"]').first.click()
    await pg.locator('.pin[data-v="IT"]').first.click(); await pg.wait_for_timeout(200); check("room for eleven, then it says so", len(await ls(pg, "myCC")) == 11 and "room for 11" in await txt(pg, "#toast"), await txt(pg, "#toast")); code = await pg.evaluate("packUp()")
    # languages and genres
    await tap(pg, '.v-brw a.chip:has-text("Languages")'); n = await cards(pg); t = await txt(pg, "#brw"); check("languages, with their own names", await pg.evaluate("location.hash") == "#languages" and len(n) > 130 and "Soomaali" in t and "العربية" in t and "Kiswahili" in t, len(n)); n = await find(pg, "soom"); check("find by its own name", n == ["Somali"], n); await tap(pg, "#brw .hit"); await pg.wait_for_timeout(500); check("a language opens its stations", await pg.evaluate("F.lang") == "somali" and await txt(pg, "#rh h1") == "Somali", await txt(pg, "#rh h1")); await pg.go_back(); await pg.wait_for_timeout(400); check("Back to languages", await pg.evaluate("route") == "languages")
    await tap(pg, '.v-brw a.chip:has-text("Genres")'); n = await pg.eval_on_selector_all("#brw .chip", "e=>e.map(x=>x.firstChild.textContent)"); check("genres by family", len(n) > 150 and {"News", "Quran", "Jazz", "Afrobeats", "R&B", "AI"} <= set(n) and len(n) == len(set(n)), (len(n), [x for x in n if n.count(x) > 1])); await pg.fill('[data-sb="brw"] input', "jaz"); await pg.wait_for_timeout(300); await tap(pg, "#brw .chip"); await pg.wait_for_timeout(500); check("a genre opens its stations", await pg.evaluate("F.tag") == "jazz" and "Jazz" in await txt(pg, "#rh h1")); await tap(pg, "[data-a=clearf]"); await pg.wait_for_timeout(400); check("Clear all", await txt(pg, "#rh h1") == "Live radio" and await pg.is_visible(".v-radio .quick"))
    # the same places in the other search boxes
    await nav(pg, "home"); await pg.fill("#main .sb input", "keny"); await pg.wait_for_timeout(800); check("typing a country anywhere finds it", "Country" in await txt(pg, ".sug li:first-child") and "Kenya" in await txt(pg, ".sug li:first-child"), await txt(pg, ".sug li:first-child")); await tap(pg, ".sug li:first-child button"); await pg.wait_for_timeout(500); check("...and opens it", await txt(pg, "#rh h1") == "Kenya" and await pg.evaluate("F.q") == ""); await pg.fill(".v-radio .sb input", "tanza"); await pg.wait_for_timeout(1000); await tap(pg, "#hits .plc"); await pg.wait_for_timeout(600); check("the same on Live radio", await txt(pg, "#rh h1") == "Tanzania" and await pg.input_value(".v-radio .sb input") == "", await txt(pg, "#rh h1"))
    # more on Home
    await nav(pg, "home"); await pg.evaluate("homeList=Array.from({length:30},(_,i)=>({...homeList[0],stationuuid:'h'+i,name:'H'+i}));render()"); n = len(await names(pg)); await tap(pg, "[data-a=hmore]"); m = len(await names(pg)); await tap(pg, "[data-a=hmore]"); check("Home: more stations on demand", (n, m, len(await names(pg)), await pg.locator("[data-a=hmore]").count()) == (8, 20, 30, 0), (n, m)); check("no errors, nothing blocked", not pg.errs and not await pg.evaluate("__csp.filter(x=>!/img-src/.test(x))"), (pg.errs, await pg.evaluate("__csp"))); await ctx.close()
    ctx = await b.new_context(**PHONE); pg = await open_new(ctx, "warm", hash="#settings"); await tap(pg, "[data-a=pastecode]"); await pg.fill("#mvT", code); await tap(pg, "[data-a=usecode]"); await pg.wait_for_timeout(3000); check("the moving code carries your countries", len(await ls(pg, "myCC")) == 11, await ls(pg, "myCC")); await pg.evaluate("localStorage.setItem('wr.myCC','[1,null,\"kenya\",\"KE\",\"KE\"]');localStorage.setItem('wr.secure2','true')"); await pg.reload(); await pg.wait_for_timeout(1200); await pg.evaluate("location.hash='countries'"); await pg.wait_for_timeout(300)
    check("damaged choice is repaired; numbers count only what can play", (await cards(pg))[0] == "Kenya" and len(await cards(pg)) >= 200 and f'{real["cc"]["KE"][1]} stations' in await txt(pg, "#brw .ctys") and not pg.errs, (await txt(pg, "#brw .ctys"), pg.errs)); await ctx.close()
    # the counts file missing, then everything missing
    ctx = await b.new_context(**PHONE); pg = await open_new(ctx, "pulse", hash="#countries", places=False); check("counts file missing: asks the directory", "Kenya" in await cards(pg) and "57 stations" in await txt(pg, "#brw"), await txt(pg, "#brw .ctys")); await ctx.close()
    DIR["down"] = True; ctx = await b.new_context(**PHONE); pg = await open_new(ctx, "pulse", hash="#countries", places=False); await pg.wait_for_timeout(1500); n = await cards(pg); check("no numbers at all: every country is still there", len(n) > 230 and "Somalia" in n and "stations" not in await txt(pg, "#brw"), len(n)); await tap(pg, '.v-brw a.chip:has-text("Genres")'); check("...and genres say why they are missing", "couldn't be loaded" in await txt(pg, "#brw"), await txt(pg, "#brw")); DIR["down"] = False; await ctx.close()
    # podcasts: a subject to try
    ctx = await b.new_context(**PHONE); pg = await open_new(ctx, "atlas", pods=pod_lib(), hash="#podcasts"); await tap(pg, '.chip[data-v="browse"]'); await tap(pg, '#psubj .chip[data-v="History"]'); await pg.wait_for_timeout(900); check("podcast subjects search for you", await pg.input_value('[data-sb="pods"] input') == "History" and "The History <b>Hour</b>" in await pg.eval_on_selector_all("#shows .shc b", "e=>e.map(x=>x.textContent)") and not await pg.is_visible("#psubj") and not pg.errs, pg.errs); await tap(pg, '[data-sb="pods"] .sx'); check("...and are back when you clear it", await pg.is_visible("#psubj")); await ctx.close()


async def colours(b):
    css = lambda pg, v: pg.evaluate("v=>getComputedStyle(document.documentElement).getPropertyValue(v).trim()", v)
    link = lambda pg, r: pg.evaluate("r=>document.querySelector(`link[rel=${r}]`).getAttribute('href')", r)
    ctx = await b.new_context(**PHONE); pg = await open_new(ctx, "pulse", hash="#settings"); own = await css(pg, "--bg")
    neon = await pg.evaluate("""()=>{const o=[];for(const s of document.styleSheets)for(const m of s.cssRules?[...s.cssRules].map(r=>r.cssText).join(' ').matchAll(/#(?:22e3f0|c8ff3d|c04bff|8b3dff|b6ff4a|5eeaf5)|drop-shadow|0 0 \\d\\dpx rgb/g):[])o.push(m[0]);return o}"""); check("no neon colour or glow left in the styles", not neon, neon)
    check("24 colours plus the design's own", await pg.locator(".sws button").count() == 25 and await pg.get_attribute(".sws .own", "aria-checked") == "true")
    await tap(pg, '.sws [aria-label="Orange"]'); bg = await css(pg, "--bg"); check("a colour changes the whole of Night Pulse at once", bg != own and await txt(pg, ".cnow span") == "Orange" and await pg.get_attribute('meta[name=theme-color]', "content") == bg, (own, bg))
    first = await ctx.new_page(); await first.add_init_script("document.addEventListener('DOMContentLoaded',()=>{window.__c=document.documentElement.style.getPropertyValue('--bg')})"); await first.goto(B + "/next/"); check("it is there before the first frame when the app opens", await first.evaluate("__c") == bg); await first.close()
    await tap(pg, ".lk.warm"); w = await css(pg, "--pri"); check("it follows to the other looks, the paper stays paper", await css(pg, "--bg") == "#fbf3ea" and w != "#a63f1d", w); await tap(pg, ".lk.pulse")
    await pg.evaluate("()=>{const i=document.querySelector('.fine input[data-c=h]');i.value=200;i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}))}"); await pg.wait_for_timeout(200); check("fine tuning", await txt(pg, ".cnow span") == "Your own colour" and (await ls(pg, "accent"))["h"] == 200 and await css(pg, "--bg") != bg, await ls(pg, "accent"))
    code = await pg.evaluate("packUp()"); await tap(pg, ".sws .own"); check("back to the design's own colours", await css(pg, "--bg") == own and await ls(pg, "accent") is None)
    check("new icon by default", await link(pg, "apple-touch-icon") == "icons/signal-180.png" and await link(pg, "manifest") == "manifest-signal.webmanifest")
    for k in ("sky", "sunrise", "paper", "wave", "bars", "signal", "sunrise"): await tap(pg, f"[data-a=ico][data-v={k}]"); check(f"icon {k} is what the phone will save", await link(pg, "apple-touch-icon") == f"icons/{k}-180.png" and await link(pg, "manifest") == f"manifest-{k}.webmanifest")
    await pg.reload(); await pg.wait_for_timeout(900); check("the chosen icon is remembered", await link(pg, "apple-touch-icon") == "icons/sunrise-180.png")
    for k in ("signal", "sky", "sunrise", "paper", "wave", "bars"):
        m = await pg.evaluate("async k=>{const j=await(await fetch(`manifest-${k}.webmanifest`)).json(),o=[];for(const i of j.icons){const b=await createImageBitmap(await(await fetch(i.src)).blob());o.push(`${b.width}x${b.height}`===i.sizes)}const t=await createImageBitmap(await(await fetch(`icons/${k}-180.png`)).blob());return o.every(Boolean)&&o.length===3&&t.width===180&&j.start_url==='./'}", k)
        if not m: check(f"icon files for {k}", False)
    await pg.evaluate("localStorage.setItem('wr.accent','{\"h\":\"red\"}');localStorage.setItem('wr.accVars','{\"pulse\":{\"--bg\":\"url(x)\",\"--pri\":5}}');localStorage.setItem('wr.icon','\"../x\"')"); await pg.reload(); await pg.wait_for_timeout(900); check("damaged colour and icon are ignored", await css(pg, "--bg") == own and await link(pg, "apple-touch-icon") == "icons/signal-180.png" and not pg.errs, pg.errs)
    await nav(pg, "settings"); await tap(pg, "[data-a=pastecode]"); await pg.fill("#mvT", code); await tap(pg, "[data-a=usecode]"); await pg.wait_for_timeout(3000); check("colour moves with the code", (await ls(pg, "accent"))["h"] == 200 and await css(pg, "--bg") != own); check("no errors", not pg.errs and not await pg.evaluate("__csp.filter(x=>!/img-src/.test(x))"), (pg.errs, await pg.evaluate("__csp"))); await ctx.close()
    axe = os.environ.get("AXE")
    if axe:
        for lk in LOOKS:
            ctx = await b.new_context(**DESK); pg = await open_new(ctx, lk, real=True); await pg.evaluate("setFavs(homeList.slice(0,3));play(podPick()[0],podPick(),0)"); await pg.evaluate(open(axe).read()); bad = []
            for i in range(0, 24, 3):
                await pg.evaluate("i=>setAccent(PALETTE[i],true)", i)
                for r in ("home", "settings", "radio"):
                    await nav(pg, r); bad += await pg.evaluate("([i,r])=>axe.run(document,{runOnly:['color-contrast']}).then(x=>x.violations.flatMap(v=>v.nodes.map(n=>PALETTE[i].n+' '+r+' '+n.html.slice(0,80)+' '+n.any[0].message.slice(36,120))).slice(0,3))", [i, r])
            check(f"{lk}: readable in every colour tried", not bad, bad[:6]); await ctx.close()


async def trouble(b):
    ctx = await b.new_context(**PHONE); pg = await open_new(ctx, "pulse")
    await pg.evaluate("""()=>{for(const [k,v] of [['favs','[null,5,{"stationuuid":"a"},{"stationuuid":"ok1","name":"Fine","url":"https://s.test/1"}]'],['recent','{"x":1}'],['podPos','[1]'],['podSaved','"x"'],['lists','[1]'],['islMine','7'],['islHide','{}'],['vol','"loud"'],['podRate','"x"'],['last','{"name":5}'],['look','"nope"'],['home2','[3]'],['order2','null']])localStorage.setItem('wr.'+k,v)}""")
    await pg.goto(B + "/next/"); await pg.wait_for_timeout(1300); bad = []
    for r in ("radio", "podcasts", "islamic", "tech", "favorites", "recent", "settings", "home"):
        await nav(pg, r)
        if not await pg.locator("#main>*").count(): bad.append(r)
    check("damaged saved data: opens, good entries kept", not bad and not pg.errs and await pg.evaluate("favs.length") == 1, (bad, pg.errs)); await ctx.close()
    for lk in LOOKS:
        ctx = await b.new_context(**PHONE); DIR["down"] = True; pg = await open_new(ctx, lk, topics=None, pods="<html>", isl=False); bad = []
        for r in ("home", "radio", "podcasts", "islamic", "tech", "favorites", "recent", "settings"):
            await nav(pg, r)
            if not (await txt(pg, "#main")): bad.append(r)
        DIR["down"] = False; check(f"{lk}: every list missing and the directory down: still opens and says so", not bad and not pg.errs, (bad, pg.errs)); await ctx.close()
    # a station that is off air moves on to the next one
    ctx = await b.new_context(**PHONE); pg = await open_new(ctx, "pulse"); await ctx.route("https://s.test/1", lambda r: r.abort()); await tap(pg, '#main [data-u]:has-text("Tone One") .hit'); await pg.wait_for_timeout(1500); s1 = await txt(pg, "#bar .st"); ok = False
    for _ in range(60):
        if "Tone One" not in await txt(pg, "#bar .tx b") and await pg.evaluate("P.k") == "live": ok = True; break
        await pg.wait_for_timeout(250)
    check("off air: three tries, then the next station", "reconnecting" in s1 and ok, (s1, await txt(pg, "#bar .tx b"))); await ctx.close()


async def sizes(b):
    shot = os.environ.get("SHOTS"); axe = os.environ.get("AXE")
    for lk in LOOKS:
        for w, h in SIZES or ((320, 568), (375, 667), (390, 844), (430, 932), (768, 1024), (844, 390), (1024, 768), (1440, 900), (1920, 1080)):
            ctx = await b.new_context(viewport={"width": w, "height": h}, service_workers="block"); pg = await open_new(ctx, lk, real=True); await pg.evaluate("setFavs(homeList.slice(0,3));play(podPick()[0],podPick(),0)"); await pg.wait_for_timeout(500); out = []
            for r in ("home", "radio", "podcasts", "shows", "search", "show", "countries", "languages", "genres", "country", "islamic", "tech", "favorites", "recent", "settings", "now"):
                if r == "now": await pg.evaluate("location.hash='now'")
                elif r in ("shows", "search"): await pg.evaluate("q=>{asked.length=0;U.podTab='browse';U.podQ=q;go('podcasts')}", "quantum" if r == "search" else ""); await pg.wait_for_timeout(500)
                elif r == "country": await pg.evaluate("U.podTab='new';go('countries');setTimeout(()=>document.querySelector('.cty .hit').click(),250)"); await pg.wait_for_timeout(900)
                elif r == "show": await pg.evaluate("asked.length=0;U.podQ='';U.podTab='new';location.hash='show-a9001'"); await pg.wait_for_timeout(700)
                else: await nav(pg, r)
                await pg.wait_for_timeout(250)
                out += [f"{r}: {x}" for x in await pg.evaluate("""()=>{const o=[],W=document.documentElement.clientWidth,root=document.querySelector('#now').hidden?document:document.querySelector('#now');if(document.documentElement.scrollWidth>W+1)o.push('page '+document.documentElement.scrollWidth);
                  for(const e of root.querySelectorAll('button,a,h1,h2,select,input')){const r=e.getBoundingClientRect();if(!r.width||!e.offsetParent||e.closest('.tiles,.chips,.shelf,[hidden],.sw'))continue;if(r.left<-1||r.right>W+1)o.push('off side '+(e.textContent||e.className).slice(0,30)+' '+Math.round(r.right));
                   if(e.matches('button,a,select')&&!e.closest('.rail,p')&&(r.height<38||r.width<34))o.push('small '+(e.className||e.textContent).slice(0,24)+' '+Math.round(r.width)+'x'+Math.round(r.height));
                   if(e.scrollWidth>e.clientWidth+2&&e.matches('button,h1,h2')&&!e.matches('.hit,.id,.pl')&&getComputedStyle(e).overflow==='visible')o.push('spills '+(e.textContent||e.className).slice(0,30))}
                  for(const e of document.querySelectorAll('body *')){if(e.children.length||!e.textContent.trim()||!e.offsetParent)continue;const f=parseFloat(getComputedStyle(e).fontSize);if(f<10.4)o.push('tiny '+f+' '+e.textContent.slice(0,20))}return [...new Set(o)].slice(0,6)}""")]
                if axe and w in (390, 1440):
                    await pg.evaluate(open(axe).read()); v = await pg.evaluate("axe.run(document,{runOnly:['color-contrast','button-name','link-name','label','select-name','aria-valid-attr-value','aria-required-children','aria-allowed-attr','aria-allowed-role','duplicate-id','list','listitem','image-alt','nested-interactive','aria-hidden-focus']}).then(r=>[...new Set(r.violations.flatMap(v=>v.nodes.map(n=>v.id+' '+n.html.slice(0,90)+' '+(n.any[0]||{message:''}).message.slice(36,130))))].slice(0,6))"); out += [f"{r} AXE {x}" for x in v]
                if shot: await pg.screenshot(path=f"{shot}/{lk}-{w}-{r}.png")
            check(f"{lk} {w}x{h}: all sixteen screens fit", not out and not pg.errs, (out, pg.errs)); await ctx.close()


async def offline(b):
    global srv
    ctx = await b.new_context(viewport={"width": 390, "height": 844}); pg = await open_new(ctx, "pulse", real=True); await pg.wait_for_timeout(2500); srv.kill(); srv.wait(); await pg.close(); pg = await ctx.new_page(); pg.errs = []; pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    await pg.goto(B + "/next/"); await pg.wait_for_timeout(1500); st = await pg.evaluate("getComputedStyle(document.querySelector('#tabs')).position"); await nav(pg, "islamic"); n = len(await names(pg)); await nav(pg, "podcasts"); check("without a connection: opens, styled, lists there", st == "fixed" and n > 400 and len(await names(pg)) > 40 and not pg.errs, (st, n, pg.errs))
    fonts = await pg.evaluate("document.fonts.ready.then(()=>document.fonts.check('16px Figtree'))"); check("fonts too", fonts); await ctx.close()


async def main():
    only = os.environ.get("ONLY", "looks stations podcasts library browse colours trouble sizes offline").split()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--autoplay-policy=no-user-gesture-required"])
        for k, f in (("looks", every_look), ("stations", stations), ("podcasts", podcasts), ("library", library), ("browse", browse), ("colours", colours), ("trouble", trouble), ("sizes", sizes), ("offline", offline)):
            if k in only: await f(b)
        await b.close()
    print(f"\n{passed} passed, {len(fails)} failed", fails)

srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1", "--directory", ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
try: asyncio.run(main())
finally: srv.kill()
sys.exit(bool(fails))
