#!/usr/bin/env python3
"""Podcast episodes for the Tech & AI list.

For each show in tools/podcasts-seeds.json: find its official feed (given, or looked up in Apple's public podcast
directory by name AND maker, because copycat shows use similar names), read the newest episodes, and test that the
audio plays: https all the way, really audio, and seekable. The app plays each episode from the show's own address,
so its makers still count the play. A feed that fails keeps the episodes it had.

Writes data/podcasts.json (what the app loads) and data/report/podcasts.json.
"""
import concurrent.futures as cf, datetime, email.utils, hashlib, json, os, re, time, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
import regional as R

APP_OUT = os.path.join(R.ROOT, "data", "podcasts.json")
REPORT = os.path.join(R.ROOT, "data", "report", "podcasts.json")
SEEDS = os.path.join(R.ROOT, "tools", "podcasts-seeds.json")
KEEP = 10              # newest episodes per show
MAX_AGE = 200          # days
SHORTEST = 240         # seconds: shorter ones are adverts and trailers
IT = "{http://www.itunes.com/dtds/podcast-1.0.dtd}"


def get(url, n=30_000_000, timeout=40, headers=None):
    """(final address, status, headers, body, every address passed through)"""
    hops = [url]

    class Track(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, hd, newurl):
            hops.append(newurl)
            return super().redirect_request(req, fp, code, msg, hd, newurl)
    req = urllib.request.Request(url, headers={"User-Agent": R.UA, "Accept": "*/*", **(headers or {})})
    with urllib.request.build_opener(Track).open(req, timeout=timeout) as r:
        return r.geturl(), r.status, {k.lower(): v for k, v in r.headers.items()}, r.read(n), hops


def look_up(show):
    """(feed address, small cover picture) from Apple's public podcast directory"""
    q = urllib.parse.urlencode({"media": "podcast", "entity": "podcast", "limit": 25, "country": "US", "term": show["name"]})
    rows = json.loads(get("https://itunes.apple.com/search?" + q, timeout=25)[3])["results"]
    want = R.norm(show["name"])
    for exact in (True, False):
        for r in rows:
            t, a = r.get("collectionName") or "", r.get("artistName") or ""
            if r.get("feedUrl") and re.search(show["author"], a, re.I) and not re.search(r"\(video\)", t, re.I) \
                    and (R.norm(re.sub(r"\((?:audio)\)", "", t, flags=re.I)) == want if exact else t.lower().startswith(show["name"].lower())):
                art = re.sub(r"/\d+x\d+bb\.", "/400x400bb.", r.get("artworkUrl600") or r.get("artworkUrl100") or "")
                return r["feedUrl"], art if re.match(r"https://[\w.-]+\.mzstatic\.com/", art) else ""
    return "", ""


def seconds(t):
    t = (t or "").strip()
    if re.fullmatch(r"\d+(?:\.\d+)?", t):
        return int(float(t))
    p = t.split(":")
    return sum(int(float(x)) * 60 ** i for i, x in enumerate(reversed(p))) if 2 <= len(p) <= 3 and all(re.fullmatch(r"\d+(?:\.\d+)?", x) for x in p) else 0


def read_feed(xml, show, now):
    ch = ET.fromstring(xml).find("channel")
    title = (ch.findtext("title") or "").strip()
    who = " ".join([ch.findtext(IT + "author") or "", ch.findtext("copyright") or "", ch.findtext(IT + "owner/" + IT + "name") or "", title])
    if not re.search(show["author"], who, re.I) or R.norm(show["name"]) not in R.norm(title):
        raise ValueError(f"feed is for another show: {title} / {who[:80]}")
    eps = []
    for it in ch.findall("item"):
        enc, when = it.find("enclosure"), it.findtext("pubDate")
        if enc is None or not when or not enc.get("url") or (enc.get("type") or "audio").startswith("video"):
            continue
        try:
            at = email.utils.parsedate_to_datetime(when.strip()).astimezone(datetime.timezone.utc)
        except Exception:
            continue
        dur, name = seconds(it.findtext(IT + "duration")), R.clean_name(it.findtext(IT + "title") or it.findtext("title") or "")
        if (it.findtext(IT + "episodeType") or "full").strip().lower() != "full" or (dur and dur < SHORTEST) or at > now or (now - at).days > MAX_AGE or not name:
            continue
        name = re.sub(r"^(?:" + re.escape(show["name"]) + r"|TWiT|IM|TNW|HOAI)\s*#?\d*\s*[:\-–]\s*", "", name, flags=re.I) or name
        guid = (it.findtext("guid") or enc.get("url")).strip()
        eps.append({"id": hashlib.sha1(guid.encode()).hexdigest()[:10], "title": name[:160], "at": at.strftime("%Y-%m-%dT%H:%MZ"), "dur": dur,
                    "url": re.sub(r"^http://", "https://", enc.get("url").strip()), "link": (it.findtext("link") or "").strip()})
    eps.sort(key=lambda e: e["at"], reverse=True)
    return title, (ch.findtext("link") or "").strip(), eps[:KEEP]


def playable(ep):
    """'' when the audio plays in a web page on a phone, else why not."""
    try:
        final, st, hd, body, hops = get(ep["url"], n=4096, timeout=30, headers={"Range": "bytes=0-4095"})
    except Exception as e:
        return f"{type(e).__name__}: {str(e)[:80]} at {urllib.parse.urlsplit(getattr(e, 'url', '') or ep['url']).netloc} ({ep['url'][:200]})"
    if any(h.startswith("http://") for h in hops):
        return "passes through plain http"
    ct = hd.get("content-type", "")
    if not (re.search(r"audio/|octet-stream", ct) or body[:3] == b"ID3" or (len(body) > 1 and body[0] == 0xFF and body[1] & 0xE0 == 0xE0)):
        return "not audio: " + ct
    ep["seek"] = st == 206
    return "" if ep["seek"] else "can't jump within it"


PAGE = """<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'self' 'unsafe-inline'; media-src https:"><script>
const L=__LIST__,wait=(f,ms)=>new Promise(ok=>{const t0=Date.now(),t=setInterval(()=>{const v=f();if(v||Date.now()-t0>ms){clearInterval(t);ok(!!v)}},100)});
(async()=>{const out=[];for(const [id,u] of L){const a=new Audio();a.muted=true;let r='';
 try{a.src=u;await Promise.race([a.play(),new Promise((_,no)=>setTimeout(()=>no(new Error('no sound after 30 s')),30000))]);
  if(!await wait(()=>a.currentTime>1,20000))r='does not start';else{a.currentTime=200;if(!await wait(()=>a.currentTime>202&&!a.seeking,25000))r='does not jump, at '+a.currentTime;else r='plays, '+Math.round(a.duration)+' s'}}
 catch(e){r='fails: '+(a.error?'media error '+a.error.code+' '+a.error.message:e.message)}a.pause();a.removeAttribute('src');a.load();out.push([id,r])}
 await fetch('/done',{method:'POST',body:JSON.stringify(out)})})()</script>"""


def browser_check(shows):
    """play the newest episode of each show in a real Chrome and jump inside it (manual runs only)"""
    import http.server, shutil, subprocess, tempfile, threading
    chrome = shutil.which("google-chrome") or shutil.which("chromium")
    if not chrome:
        return
    todo, got, done = [[s["id"], s["episodes"][0]["url"]] for s in shows if s["episodes"]], {}, threading.Event()

    class H(http.server.BaseHTTPRequestHandler):
        def log_message(self, *a): pass
        def do_GET(self):
            self.send_response(200); self.send_header("Content-Type", "text/html"); self.end_headers()
            self.wfile.write(PAGE.replace("__LIST__", json.dumps(todo).replace("<", "\\u003c")).encode() if self.path == "/" else b"")
        def do_POST(self):
            got.update(json.loads(self.rfile.read(int(self.headers["Content-Length"])))); self.send_response(204); self.end_headers(); done.set()
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
        p = subprocess.Popen([chrome, "--headless=new", "--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--user-data-dir=" + d, f"http://127.0.0.1:{srv.server_port}/"],
                             stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        done.wait(200); p.terminate()
        try:
            p.wait(10)
        except subprocess.TimeoutExpired:
            p.kill()
    srv.shutdown()
    for s in shows:
        if s["episodes"]:
            s["browser"] = got.get(s["id"], "no answer")


def run():
    now = datetime.datetime.now(datetime.timezone.utc)
    conf = R.load_json(SEEDS, {})
    prev = {s["id"]: s for s in R.load_json(REPORT, {}).get("shows", [])}

    def one(show):
        old = prev.get(show["id"], {})
        out = {k: show[k] for k in ("id", "name", "about", "ini")}
        tested = {e["id"]: e for e in old.get("episodes", [])}
        out.update(feed=show.get("feed") or old.get("feed") or "", art=old.get("art", ""), homepage=old.get("homepage", ""), episodes=old.get("episodes", []), notes=[])
        for attempt in range(2):
            try:
                if not out["feed"] or not out["art"]:
                    try:
                        feed, out["art"] = look_up(show)
                    except Exception as e:                # the cover is a nicety: a known feed works without it
                        feed = ""
                        out["notes"].append(f"directory: {type(e).__name__}: {str(e)[:80]}")
                    out["feed"] = out["feed"] or feed
                if not out["feed"]:
                    raise ValueError("no feed found")
                title, home, eps = read_feed(get(out["feed"])[3], show, now)
                good = []
                for e in eps:
                    t = tested.get(e["id"])
                    why = "" if t and t.get("url") == e["url"] else playable(e)
                    if "HTTP Error 403" in why:         # this server turns our checker away: leave the show alone
                        raise ValueError(why)
                    if why:
                        out["notes"].append(f"{e['title'][:50]}: {why}")
                    else:
                        good.append(e)
                if not good:
                    raise ValueError("no playable episodes")
                out.update(title=title, homepage=home, episodes=good, ok=now.strftime("%Y-%m-%d"))
                return out
            except Exception as e:
                out["notes"].append(f"{out['feed'] or 'directory'}: {type(e).__name__}: {str(e)[:120]}")
                out["feed"] = ""                        # moved? look it up again
        out["feed"], out["ok"] = old.get("feed", ""), old.get("ok", "")
        return out
    with cf.ThreadPoolExecutor(4) as ex:
        shows = list(ex.map(one, conf.get("shows", [])))
    if os.environ.get("GITHUB_EVENT_NAME") == "workflow_dispatch":
        try:
            browser_check(shows)
        except Exception as e:
            print("browser check failed:", repr(e))
    listed = [s for s in shows if s["episodes"]]
    if listed:
        with open(APP_OUT, "w", encoding="utf-8") as f:
            json.dump({"generated": now.isoformat(timespec="seconds"), "list": conf["list"], "shows": [
                {"id": s["id"], "name": s["name"], "about": s["about"], "ini": s["ini"], "homepage": s["homepage"], "art": s["art"],
                 "episodes": [{k: e[k] for k in ("id", "title", "at", "dur", "url", "link") if e.get(k)} for e in s["episodes"]]} for s in listed]},
                f, ensure_ascii=False, separators=(",", ":"))
    with open(REPORT, "w", encoding="utf-8") as f:
        json.dump({"generated": now.isoformat(timespec="seconds"), "shows": shows}, f, ensure_ascii=False, indent=0)
    print("podcasts:", [(s["name"], len(s["episodes"]), s.get("browser", ""), s["notes"][:3]) for s in shows])


if __name__ == "__main__":
    run()
