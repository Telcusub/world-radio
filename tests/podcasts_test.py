#!/usr/bin/env python3
"""tools/podcasts.py with every site simulated. Run: python3 tests/podcasts_test.py"""
import datetime, email.utils, json, os, sys, tempfile, urllib.error
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import podcasts as P
d = tempfile.mkdtemp(); P.APP_OUT, P.REPORT, P.SEEDS = d + "/a.json", d + "/r.json", d + "/s.json"
bad = []
def check(n, ok, x=""):
    print(("PASS " if ok else "FAIL ") + n, "" if ok else x); ok or bad.append(n)
json.dump({"list": "tech", "kinds": ["AI", "Science", "Space"], "names": {"12": "Renamed"}, "starters": [{"id": "a", "apple": 1, "name": "Hard Fork", "author": "New York Times", "kind": "AI", "ini": "HF"}, {"id": "b", "name": "Broken Show", "author": "Bob", "kind": "AI", "ini": "BS", "feed": "https://b.x/feed"}],
           "shows": {"AI": [10, 11, 12], "Science": [13, 14, 15, 16], "Space": [17]}}, open(P.SEEDS, "w"))
now = datetime.datetime.now(datetime.timezone.utc)
def item(i, days, dur="1:02:03", typ="full", url=None, title=None):
    return f'<item><title>{title or "Episode " + str(i)}</title><guid>g{i}</guid><pubDate>{email.utils.format_datetime(now - datetime.timedelta(days=days))}</pubDate>' \
           f'<itunes:duration>{dur}</itunes:duration><itunes:episodeType>{typ}</itunes:episodeType><enclosure url="{url or f"https://cdn.x/{i}.mp3"}" type="audio/mpeg"/><link>https://a.x/{i}</link></item>'
def feed(title, who, items, lang="en-us"): return f'<rss xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel><title>{title}</title><language>{lang}</language><itunes:author>{who}</itunes:author><link>https://a.x</link>{"".join(items)}</channel></rss>'.encode()
MAIN = feed("Hard Fork", "The New York Times", [item(1, 1, title="Hard Fork: Robots &amp;amp; us"), item(2, 3, "3723"), item(3, 2, typ="trailer"), item(4, 4, "0:45"), item(5, 400), item(6, 5, url="http://cdn.x/6.mp3"),
             item(7, 6, url="https://web.x/7"), item(8, 7, url="https://hop.x/8.mp3"), item(9, -2), item(10, 8, url="https://noseek.x/10.mp3")])
F = {"/feed": MAIN, "/10": feed("Long Name", "Ann", [item(20 + i, i + 1) for i in range(6)]), "/11": feed("Nicht Englisch", "Max", [item(31, 1)], "de"), "/12": feed("Whatever", "Zed", [item(41, 2)]),
     "/13": feed("Old one", "Eve", [item(51, 150)]), "/14": feed("Shy", "Kim", [item(61, 1, url="https://no.x/1.mp3")]), "/15": b"<html>not a feed", "/17": feed("Rockets", "Neil", [item(71, 1)])}
S = {"calls": [], "etag": set(), "apple": True}
def get(url, n=0, timeout=0, headers=None):
    S["calls"].append(url); headers = headers or {}
    if "itunes.apple.com" in url:
        if not S["apple"]: raise OSError("down")
        R = [{"kind": "podcast", "collectionId": i, "collectionName": t, "artistName": w, "feedUrl": f"https://a.x/{'feed' if i == 1 else i}", "artworkUrl600": "https://is1-ssl.mzstatic.com/image/thumb/x/600x600bb.jpg"} for i, t, w in
             ((1, "Hard Fork", "The New York Times"), (10, "Long Name: Everything About Artificial Intelligence and More", "Ann"), (11, "Nicht Englisch", "Max"), (12, "Whatever", "Zed"), (13, "Old one", "Eve"), (14, "Shy", "Kim"), (15, "Broken XML", "Lee"), (17, "Rockets (Audio)", "Neil"))]
        return url, 200, {}, json.dumps({"results": R}).encode(), [url]
    if url.startswith("https://a.x"):
        k = url[11:]
        if F.get(k) is None: raise OSError("down")
        if headers.get("If-None-Match") == "v" + k and k in S["etag"]: raise urllib.error.HTTPError(url, 304, "Not Modified", {}, None)
        S["etag"].add(k); return url, 200, {"etag": "v" + k}, F[k], [url]
    if url.startswith("https://no.x"): raise urllib.error.HTTPError(url, 403, "Forbidden", {}, None)
    if url.startswith("https://web.x"): return url, 200, {"content-type": "text/html"}, b"<html>", [url]
    if url.startswith("https://hop.x"): return "https://cdn.x/8", 206, {"content-type": "audio/mpeg"}, b"ID3", [url, "http://t.x/8", "https://cdn.x/8"]
    if url.startswith("https://noseek.x"): return url, 200, {"content-type": "audio/mpeg"}, b"ID3", [url]
    if url.startswith("https://cdn.x"): return url, 206, {"content-type": "audio/mpeg"}, b"ID3", [url]
    raise OSError("no route")
P.get = get; P.run()
app = lambda: json.load(open(P.APP_OUT)); by = lambda: {s["id"]: s for s in app()["shows"]}; rep = lambda: {s["id"]: s for s in json.load(open(P.REPORT))["shows"]}
j = by(); e = j["a"]["episodes"]
check("newest first; trailers, adverts, old, future, web pages, http hops and unseekable left out", [x["title"] for x in e] == ["Robots & us", "Episode 2", "Episode 6"], [x["title"] for x in e])
check("lengths read both ways", [x["dur"] for x in e[:2]] == [3723, 3723], e); check("http audio moved to https", e[2]["url"] == "https://cdn.x/6.mp3")
check("small cover from the directory", j["a"]["art"] == "https://is1-ssl.mzstatic.com/image/thumb/x/400x400bb.jpg")
check("only English, living, reachable shows are listed", set(j) == {"a", "a10", "a12", "a17"}, set(j)); check("why the others are not", "not in English" in rep()["a11"]["notes"][0] and "no new episode" in rep()["a13"]["notes"][0] and "403" in rep()["a14"]["notes"][0] and "no feed" in rep()["a16"]["notes"][0], {k: v.get("notes") for k, v in rep().items()})
check("three episodes each, starters more", len(j["a10"]["episodes"]) == 3 and j["a"]["start"] and "start" not in j["a10"]); check("names shortened, renamed, tidied", (j["a10"]["name"], j["a12"]["name"], j["a17"]["name"]) == ("Long Name", "Renamed", "Rockets"), [x["name"] for x in j.values()])
check("kinds in order, empty ones left out", app()["kinds"] == ["AI", "Space"], app()["kinds"])
S["calls"].clear(); P.run(); check("second day: unchanged feeds are not read again, audio not tested again", not any("cdn.x" in c for c in S["calls"]) and by() == j, S["calls"])
F["/10"] = feed("Long Name", "Ann", [item(19, 0.1)] + [item(20 + i, i + 1) for i in range(6)]); S["etag"].discard("/10"); S["calls"].clear(); P.run(); check("a new episode arrives, only it is tested", by()["a10"]["episodes"][0]["title"] == "Episode 19" and [c for c in S["calls"] if "cdn.x" in c] == ["https://cdn.x/19.mp3"], S["calls"])
S["apple"] = False; F["/feed"] = None; P.run(); check("directory and a feed down: everything stays", len(by()["a"]["episodes"]) == 3 and set(by()) == set(j)); S["apple"] = True
F["/feed"] = feed("Totally Different", "Hacker", [item(1, 1)]); S["etag"].clear(); P.run(); check("feed taken over by another show: ignored", [x["title"] for x in by()["a"]["episodes"]][0] == "Robots & us")
r = json.load(open(P.REPORT)); [s.update(ok=(now - datetime.timedelta(days=20)).strftime("%Y-%m-%d")) for s in r["shows"] if s["id"] == "a"]; json.dump(r, open(P.REPORT, "w")); S["etag"].clear(); P.run(); check("failing for over two weeks: taken off", "a" not in by())
b = open(P.APP_OUT).read(); P.run(budget=-1); check("no time left: yesterday's episodes stay", len(by()) == 3 and json.loads(b)["shows"] == app()["shows"])
print("FAILED" if bad else "ALL PASSED", bad); sys.exit(bool(bad))
