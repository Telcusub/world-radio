#!/usr/bin/env python3
"""tools/podcasts.py with every site simulated. Run: python3 tests/podcasts_test.py"""
import datetime, email.utils, json, os, sys, tempfile
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import podcasts as P
d = tempfile.mkdtemp(); P.APP_OUT, P.REPORT, P.SEEDS = d + "/a.json", d + "/r.json", d + "/s.json"
bad = []
def check(n, ok, x=""):
    print(("PASS " if ok else "FAIL ") + n, "" if ok else x); ok or bad.append(n)
json.dump({"list": "tech", "shows": [
    {"id": "a", "name": "Hard Fork", "author": "New York Times", "about": "x", "ini": "HF"},
    {"id": "b", "name": "Broken Show", "author": "Bob", "about": "x", "ini": "BS", "feed": "https://b.x/feed"}]}, open(P.SEEDS, "w"))
now = datetime.datetime.now(datetime.timezone.utc)
def item(i, days, dur="1:02:03", typ="full", url=None, title=None):
    return f'<item><title>{title or "Episode " + str(i)}</title><guid>g{i}</guid><pubDate>{email.utils.format_datetime(now - datetime.timedelta(days=days))}</pubDate>' \
           f'<itunes:duration>{dur}</itunes:duration><itunes:episodeType>{typ}</itunes:episodeType><enclosure url="{url or f"https://cdn.x/{i}.mp3"}" type="audio/mpeg"/><link>https://a.x/{i}</link></item>'
def feed(title, who, items): return f'<rss xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel><title>{title}</title><itunes:author>{who}</itunes:author><link>https://a.x</link>{"".join(items)}</channel></rss>'.encode()
S = {"feed": feed("Hard Fork", "The New York Times", [item(1, 1, title="Hard Fork: Robots &amp;amp; us"), item(2, 3, "3723"), item(3, 2, typ="trailer"), item(4, 4, "0:45"), item(5, 400), item(6, 5, url="http://cdn.x/6.mp3"),
             item(7, 6, url="https://web.x/7"), item(8, 7, url="https://hop.x/8.mp3"), item(9, -2), item(10, 8, url="https://noseek.x/10.mp3")]), "calls": []}
def get(url, n=0, timeout=0, headers=None):
    S["calls"].append(url)
    if "itunes.apple.com" in url:
        return url, 200, {}, json.dumps({"results": [{"collectionName": "Hard Fork AI", "artistName": "Copycat", "feedUrl": "https://fake.x"}, {"collectionName": "Hard Fork", "artistName": "Someone", "feedUrl": "https://fake2.x"},
                {"collectionName": "Hard Fork", "artistName": "The New York Times", "feedUrl": "https://a.x/feed", "artworkUrl600": "https://is1-ssl.mzstatic.com/image/thumb/x/600x600bb.jpg"}]}).encode(), [url]
    if url == "https://a.x/feed":
        if S["feed"] is None: raise OSError("down")
        return url, 200, {}, S["feed"], [url]
    if url.startswith("https://web.x"): return url, 200, {"content-type": "text/html"}, b"<html>", [url]
    if url.startswith("https://hop.x"): return "https://cdn.x/8", 206, {"content-type": "audio/mpeg"}, b"ID3", [url, "http://t.x/8", "https://cdn.x/8"]
    if url.startswith("https://noseek.x"): return url, 200, {"content-type": "audio/mpeg"}, b"ID3", [url]
    if url.startswith("https://cdn.x"): return url, 206, {"content-type": "audio/mpeg"}, b"ID3", [url]
    raise OSError("no route")
P.get = get; P.run()
j = json.load(open(P.APP_OUT)); e = j["shows"][0]["episodes"]
check("official feed chosen, not the copycats", json.load(open(P.REPORT))["shows"][0]["feed"] == "https://a.x/feed")
check("newest first; trailers, adverts, old, future, web pages, http hops and unseekable left out", [x["title"] for x in e] == ["Robots & us", "Episode 2", "Episode 6"], [x["title"] for x in e])
check("small cover picture from the directory", j["shows"][0]["art"] == "https://is1-ssl.mzstatic.com/image/thumb/x/400x400bb.jpg", j["shows"][0].get("art"))
check("lengths read both ways", [x["dur"] for x in e[:2]] == [3723, 3723], e)
check("http audio moved to https", e[2]["url"] == "https://cdn.x/6.mp3")
check("a show without a feed is left out", len(j["shows"]) == 1)
S["calls"].clear(); P.run(); check("audio tested only once", not any("cdn.x" in c for c in S["calls"]), S["calls"])
S["feed"] = None; P.run(); check("feed down: keeps its episodes", len(json.load(open(P.APP_OUT))["shows"][0]["episodes"]) == 3)
S["feed"] = feed("Totally Different", "Hacker", [item(1, 1)]); P.run(); check("feed taken over by another show: ignored", len(json.load(open(P.APP_OUT))["shows"][0]["episodes"]) == 3)
print("FAILED" if bad else "ALL PASSED", bad); sys.exit(bool(bad))
