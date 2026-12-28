#!/usr/bin/env python3
"""The "Tech & AI" list: English-language talk radio about technology, AI, science and how the world is changing.

Stations come from
  tools/topics-seeds.json   stations picked by hand: a stream address, a name to look up in the app's directory
                            (Radio Browser), or the page the station's player is on
Every stream is test-played before it is listed. A station that stops answering stays listed for KEEP_DAYS.

Writes data/topics.json (what the app loads) and data/report/topics.json (everything considered, and why).
Manners are those of tools/regional.py: robots.txt obeyed, honest user agent, slow page fetching.
"""
import concurrent.futures as cf, datetime, json, os, re, time, urllib.parse
import regional as R
import find_streams_real as F

APP_OUT = os.path.join(R.ROOT, "data", "topics.json")
REPORT = os.path.join(R.ROOT, "data", "report", "topics.json")
SEEDS = os.path.join(R.ROOT, "tools", "topics-seeds.json")
KEEP_DAYS = 7
EN_CC = {"US", "GB", "AU", "CA", "IE", "NZ"}


def is_english(s):
    langs = [x.strip().lower() for x in re.split(r"[,;/]", s.get("language") or "") if x.strip()]
    if langs:
        return all("english" in x for x in langs)
    return (s.get("countrycode") or "").upper() in EN_CC


def brief(s):
    return {"n": (s.get("name") or "").strip()[:70], "c": (s.get("countrycode") or "").upper(), "l": s.get("language") or "", "t": (s.get("tags") or "")[:140],
            "u": (s.get("url_resolved") or s.get("url") or "")[:200], "h": (s.get("homepage") or "")[:80], "k": s.get("clickcount") or 0, "id": s.get("stationuuid")}


GUESS = re.compile(r"""["'`(](?:https?://[^"'`)\s<>]+|/[\w./-]*(?:stream|live|listen|radio|audio|hls|mp3|aac|m3u8)[\w./?=&-]*)["'`)]""", re.I)


def links(text, base):
    """R.stream_links without developers' leftovers and the site's own web pages."""
    return [u for u in R.stream_links(text, base) if not re.search(r"//(?:localhost|127\.|0\.0\.0\.0)|#", u)]


def script_streams(web, url):
    """Stream addresses on a page, or in that site's own scripts when the player is built by JavaScript."""
    page = web.page(url)
    if not page:
        return []
    found = links(page, url)
    host = urllib.parse.urlparse(url).netloc
    srcs = [urllib.parse.urljoin(url, x) for x in re.findall(r"""<(?:script|link)[^>]+(?:src|href)=["']([^"']+\.m?js[^"']*)["']""", page)]
    texts = [page]
    for u in [x for x in dict.fromkeys(srcs) if urllib.parse.urlparse(x).netloc == host][:14]:
        if found or web.time_left() < 20 or not web.allowed(u)[0]:
            continue
        try:
            texts.append(web.raw(u, n=2_500_000)[3].decode("utf-8", "ignore"))
        except Exception:
            continue
        found += links(texts[-1], url)
    if not found:                            # addresses without a tell-tale ending, e.g. "/live"
        for t in texts:
            for m in GUESS.finditer(R.unescape_js(t)):
                u = urllib.parse.urljoin(url, m.group(0)[1:-1])
                p = urllib.parse.urlparse(u)
                if re.search(r"stream|/live|/listen|audio|hls|\.mp3|\.aac|\.m3u8", p.netloc + p.path, re.I) and not R.SKIP.search(u) \
                        and not re.search(r"localhost|127\.|\.(?:js|css|png|svg|ico|json|html?)$", p.netloc + p.path, re.I) and p.path not in ("", "/"):
                    found.append(u)
    return list(dict.fromkeys(found))[:10]


def about_page(web, url):
    """The site's own one-line description of itself."""
    page = web.page(url) if url else ""
    m = re.search(r"""<meta[^>]+(?:name|property)=["'](?:og:)?description["'][^>]+content=["']([^"']+)""", page, re.I) or \
        re.search(r"""<meta[^>]+content=["']([^"']+)["'][^>]+(?:name|property)=["'](?:og:)?description["']""", page, re.I)
    return R.clean_name(m.group(1))[:220] if m else ""


def best_stream(tester, u):
    """Test-play one address. HLS (.m3u8) must also be allowed inside web pages, or Android phones can't play it."""
    if u.lower().startswith("http://"):
        u = "https://" + u[7:]
    if re.search(r"\.m3u8(?:$|\?)", u):
        h = F.hls_check(u)
        return (h.get("android_ok", False), {"play": u, "codec": "AAC", "hls": 1, "https": True,
                "why": h.get("error") or h.get("media_error") or f"plays {h.get('plays_abroad')}, allowed in pages {bool(h.get('cors'))}"})
    return tester.best(u)


def run(directory):
    now = datetime.datetime.now(datetime.timezone.utc)
    today = now.date()
    conf = R.load_json(SEEDS, {})
    prev = {s["name"]: s for s in R.load_json(REPORT, {}).get("stations", []) if isinstance(s, dict) and s.get("name")}
    web = R.Web(time.time() + 170)
    tester = R.Tester(web, timeout=15)
    by_url = {R.url_key(s.get("url_resolved") or s.get("url")): s for s in reversed(directory or [])}
    manual = os.environ.get("GITHUB_EVENT_NAME") != "schedule"

    def one(c):
        rows = []
        if c.get("find"):
            rx = re.compile(c["find"], re.I)
            rows = sorted((s for s in directory or [] if rx.search((s.get("name") or "").strip())), key=lambda s: -(s.get("clickcount") or 0))[:8]
        old = prev.get(c["name"], {})
        streams = ([old["play"]] if old.get("play") else []) + list(c.get("streams", [])) + [s.get("url_resolved") or s.get("url") or "" for s in rows]
        tried, hit = [], None
        for u in dict.fromkeys(x for x in streams if x):
            ok, info = best_stream(tester, u)
            if ok and info.get("https"):
                hit = info
                break
            tried.append([u[:140], info.get("why")])
        if not hit:
            for p in c.get("pages", []):
                for u in script_streams(web, p):
                    ok, info = best_stream(tester, u)
                    if ok and info.get("https"):
                        hit = info
                        break
                    tried.append([u[:140], info.get("why")])
                if hit:
                    break
        d = by_url.get(R.url_key(hit["play"]), {}) if hit else {}
        d = d or (rows[0] if rows else {})
        out = {k: c[k] for k in ("name", "category", "country") if c.get(k)}
        out.update(homepage=c.get("homepage") or d.get("homepage") or old.get("homepage", ""), favicon=d.get("favicon") or old.get("favicon", ""),
                   uuid=d.get("stationuuid") or old.get("uuid", ""), about=c.get("about") or old.get("about", ""), tags=(d.get("tags") or "")[:80],
                   says=(about_page(web, c.get("homepage") or d.get("homepage")) if manual else "") or old.get("says", ""), tried=tried[:8])
        if hit:
            out.update(play=hit["play"], codec=hit.get("codec", ""), bitrate=hit.get("bitrate") or d.get("bitrate") or 0, hls=hit.get("hls", 0), last_ok=today.isoformat())
        elif old.get("play"):
            out.update({k: old[k] for k in ("play", "codec", "bitrate", "hls", "last_ok") if k in old})
        return out
    with cf.ThreadPoolExecutor(8) as ex:
        stations = list(ex.map(one, conf.get("stations", [])))

    app, used = [], set()
    for s in stations:
        fresh = s.get("last_ok") and (today - datetime.date.fromisoformat(s["last_ok"])).days <= KEEP_DAYS
        s["listed"] = bool(s.get("play") and fresh)
        if not s["listed"]:
            continue
        uid = s["uuid"] if s["uuid"] and s["uuid"] not in used else "tp-" + R.slug(s["name"])
        used.add(uid)
        cc = s.get("country", "")
        app.append({k: v for k, v in {"stationuuid": uid, "name": s["name"], "about": s["about"], "category": s["category"], "url": s["play"], "url_resolved": s["play"],
                    "homepage": s["homepage"], "favicon": s["favicon"] if s["favicon"].startswith("https://") else "", "tags": s["tags"], "countrycode": cc,
                    "language": "english", "codec": s.get("codec"), "bitrate": s.get("bitrate"), "hls": s.get("hls")}.items() if v})
    if app:                                  # never replace a working list with an empty one
        with open(APP_OUT, "w", encoding="utf-8") as f:
            json.dump({"generated": now.isoformat(timespec="seconds"), "lists": [{"id": conf["id"], "name": conf["name"], "categories": conf["categories"], "stations": app}]},
                      f, ensure_ascii=False, separators=(",", ":"))
    report = {"generated": now.isoformat(timespec="seconds"), "stations": stations}
    if manual and directory:
        rx = re.compile(conf.get("lookup") or r"$^", re.I)
        report["lookup"] = [brief(s) for s in directory if is_english(s) and rx.search(s.get("name") or "")][:400]
    else:
        report["lookup"] = R.load_json(REPORT, {}).get("lookup", [])
    with open(REPORT, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=0)
    print("topics:", len(app), "of", len(stations), "listed;", "missing:", [s["name"] for s in stations if not s["listed"]])


if __name__ == "__main__":
    run([])
