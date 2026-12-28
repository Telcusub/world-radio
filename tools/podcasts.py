#!/usr/bin/env python3
"""Podcasts: a hand-picked library of English shows on AI, technology, science, the future and the world.

tools/podcasts-seeds.json names the shows by their number in Apple's public podcast directory. Every day one or two
requests there give each show's current feed, maker and cover. Then each show's own feed is read (only if it changed),
and new episodes are tested: https all the way, really audio, and seekable. The app plays every episode from the show's
own address, so its makers still count the play. A show that fails keeps the episodes it had for two weeks.

The app itself can open every other podcast, and every older episode, straight from the directory (see next/core.js).

Writes data/podcasts.json (what the app loads) and data/report/podcasts.json.
"""
import concurrent.futures as cf, datetime, email.utils, hashlib, json, os, random, re, time, urllib.error, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
import regional as R

APP_OUT = os.path.join(R.ROOT, "data", "podcasts.json")
REPORT = os.path.join(R.ROOT, "data", "report", "podcasts.json")
SEEDS = os.path.join(R.ROOT, "tools", "podcasts-seeds.json")
KEEP, KEEP_START = 3, 10   # newest episodes in the daily list: per show, and for the shows people follow from the start
MAX_AGE, QUIET = 200, 120  # days: oldest episode listed, and when a show counts as stopped
FAILING = 14               # days a failing show keeps its place
SHORTEST = 240             # seconds: shorter ones are adverts and trailers
BUDGET = 300               # seconds for all feeds together; what is left over keeps yesterday's episodes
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


def directory(ids):
    """{number: details} from Apple's public podcast directory, up to 150 shows a request"""
    out = {}
    for i in range(0, len(ids), 150):
        q = urllib.parse.urlencode({"id": ",".join(map(str, ids[i:i + 150])), "country": "US", "media": "podcast", "entity": "podcast"})
        for r in json.loads(get("https://itunes.apple.com/lookup?" + q, timeout=40)[3])["results"]:
            if r.get("kind") == "podcast" and re.match(r"https?://", r.get("feedUrl") or ""):
                art = re.sub(r"/\d+x\d+bb\.", "/400x400bb.", r.get("artworkUrl600") or r.get("artworkUrl100") or "")
                out[r["collectionId"]] = {"name": R.clean_name(r.get("collectionName") or ""), "by": R.clean_name(r.get("artistName") or ""), "feed": r["feedUrl"],
                                          "art": art if re.match(r"https://[\w.-]+\.mzstatic\.com/", art) else ""}
    return out


def short(name):
    """the show's name without the search words many add to it"""
    name = re.sub(r"\s*\((?:audio|video)\)", "", name, flags=re.I).strip()
    for cut in (r"\s+[|｜]\s+", r":\s+", r"\s+(?:–|—|--?)\s+"):
        if len(name) > 38:
            head = re.split(cut, name)[0].strip()
            name = head if len(head) >= 4 else name
    return name[:70]


def initials(name):
    w = [x for x in re.findall(r"[^\W_]+", re.sub(r"['’]s\b", "", name)) if x.lower() not in ("the", "a", "an", "of", "and", "with", "podcast")] or [name]
    return (w[0][:2] if len(w) == 1 else w[0][0] + w[1][0]).upper()


def seconds(t):
    t = (t or "").strip()
    if re.fullmatch(r"\d+(?:\.\d+)?", t):
        return int(float(t))
    p = t.split(":")
    return sum(int(float(x)) * 60 ** i for i, x in enumerate(reversed(p))) if 2 <= len(p) <= 3 and all(re.fullmatch(r"\d+(?:\.\d+)?", x) for x in p) else 0


def secure(url):
    """the same file over https; BBC addresses also say inside which way the file itself is sent"""
    return re.sub(r"^http://", "https://", url).replace("/proto/http/", "/proto/https/")


def read_feed(xml, show, now):
    """(website, newest episodes). show: {"name", "author" (a pattern, for shows found by name), "keep"}"""
    ch = ET.fromstring(xml).find("channel")
    title = (ch.findtext("title") or "").strip()
    if show.get("author"):
        who = " ".join([ch.findtext(IT + "author") or "", ch.findtext("copyright") or "", ch.findtext(IT + "owner/" + IT + "name") or "", title])
        if not re.search(show["author"], who, re.I) or R.norm(show["name"]) not in R.norm(title):
            raise ValueError(f"feed is for another show: {title} / {who[:80]}")
    lang = (ch.findtext("language") or "en").strip().lower()
    if not lang.startswith("en"):
        raise ValueError("not in English: " + lang)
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
                    "url": secure(enc.get("url").strip()), "link": (it.findtext("link") or "").strip()})
    eps.sort(key=lambda e: e["at"], reverse=True)
    if eps and (now - datetime.datetime.strptime(eps[0]["at"], "%Y-%m-%dT%H:%MZ").replace(tzinfo=datetime.timezone.utc)).days > QUIET:
        raise ValueError("no new episode since " + eps[0]["at"][:10])
    return (ch.findtext("link") or "").strip(), eps[:show["keep"]]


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
const L=__LIST__,wait=(f,ms)=>new Promise(ok=>{const t0=Date.now(),t=setInterval(()=>{const v=f();if(v||Date.now()-t0>ms){clearInterval(t);ok(!!v)}},100)}),out=[];
async function one(id,u){const a=new Audio();a.muted=true;let r='';
 try{a.src=u;await Promise.race([a.play(),new Promise((_,no)=>setTimeout(()=>no(new Error('no sound after 30 s')),30000))]);
  if(!await wait(()=>a.currentTime>1,20000))r='does not start';else{a.currentTime=200;if(!await wait(()=>a.currentTime>202&&!a.seeking,25000))r='does not jump, at '+a.currentTime;else r='plays'}}
 catch(e){r='fails: '+(a.error?'media error '+a.error.code+' '+a.error.message:e.message)}a.pause();a.removeAttribute('src');a.load();out.push([id,r])}
(async()=>{const q=L.slice(),end=Date.now()+__MS__;await Promise.all(Array.from({length:8},async()=>{while(q.length&&Date.now()<end)await one(...q.shift())}));
 await fetch('/done',{method:'POST',body:JSON.stringify(out)})})()</script>"""


def browser_check(shows, limit=180):
    """play the newest episode of each show in a real Chrome and jump inside it: {show id: what happened}"""
    import http.server, shutil, subprocess, tempfile, threading
    chrome = shutil.which("google-chrome") or shutil.which("chromium")
    if not chrome:
        return {}
    todo, got, done = [[s["id"], s["episodes"][0]["url"]] for s in shows if s["episodes"]], {}, threading.Event()

    class H(http.server.BaseHTTPRequestHandler):
        def log_message(self, *a): pass
        def do_GET(self):
            self.send_response(200); self.send_header("Content-Type", "text/html"); self.end_headers()
            self.wfile.write(PAGE.replace("__MS__", str(limit * 1000)).replace("__LIST__", json.dumps(todo).replace("<", "\\u003c")).encode() if self.path == "/" else b"")
        def do_POST(self):
            got.update(json.loads(self.rfile.read(int(self.headers["Content-Length"])))); self.send_response(204); self.end_headers(); done.set()
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
        p = subprocess.Popen([chrome, "--headless=new", "--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--user-data-dir=" + d, f"http://127.0.0.1:{srv.server_port}/"],
                             stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        done.wait(limit + 90); p.terminate()
        try:
            p.wait(10)
        except subprocess.TimeoutExpired:
            p.kill()
    srv.shutdown()
    return got


def run(budget=BUDGET):
    now, end = datetime.datetime.now(datetime.timezone.utc), time.monotonic() + budget
    today, conf = now.strftime("%Y-%m-%d"), R.load_json(SEEDS, {})
    prev = {s["id"]: s for s in R.load_json(REPORT, {}).get("shows", [])}
    had = {s["id"]: s for s in R.load_json(APP_OUT, {}).get("shows", [])}
    names = conf.get("names", {})
    plan = [{**s, "start": True, "keep": KEEP_START} for s in conf.get("starters", [])]
    plan += [{"id": f"a{n}", "apple": n, "kind": k, "keep": KEEP} for k in conf["kinds"] for n in conf["shows"].get(k, [])]
    notes = []
    try:
        info = directory([s["apple"] for s in plan if s.get("apple")])
    except Exception as e:                                # the directory is down: go by yesterday's addresses
        info = {}
        notes.append(f"directory: {type(e).__name__}: {str(e)[:120]}")

    def one(show):
        old, was, d = prev.get(show["id"], {}), had.get(show["id"], {}), info.get(show.get("apple"), {})
        name = names.get(str(show.get("apple"))) or show.get("name") or short(d.get("name") or old.get("name") or "")
        out = {"id": show["id"], "apple": show.get("apple"), "name": name, "by": show.get("by") or d.get("by") or old.get("by", ""), "kind": show["kind"], "ini": show.get("ini") or initials(name),
               "start": bool(show.get("start")), "art": d.get("art") or old.get("art", ""), "homepage": old.get("homepage", ""), "feed": show.get("feed") or d.get("feed") or old.get("feed", ""),
               "tag": old.get("tag", {}), "ok": old.get("ok", ""), "tested": old.get("tested", []), "notes": [], "episodes": was.get("episodes", [])}
        try:
            if not out["feed"]:
                raise ValueError("no feed found")
            if time.monotonic() > end:
                raise TimeoutError("no time left today")
            hd = {}
            if out["episodes"] and old.get("feed") == out["feed"] and old.get("ok"):       # ask for it only if it changed
                hd = {k: v for k, v in (("If-None-Match", out["tag"].get("etag")), ("If-Modified-Since", out["tag"].get("last-modified"))) if v}
            try:
                _, _, head, xml, _ = get(out["feed"], timeout=30, headers=hd)
            except urllib.error.HTTPError as e:
                if e.code != 304:
                    raise
                out["ok"] = today
                return out
            home, eps = read_feed(xml, {**show, "name": name}, now)
            good, tested = [], set(out["tested"])
            for e in eps:
                why = "" if e["id"] in tested else playable(e)
                if "HTTP Error 403" in why:              # this server turns our checker away: leave the show alone
                    raise ValueError(why)
                if why:
                    out["notes"].append(f"{e['title'][:50]}: {why}")
                else:
                    good.append(e)
            if not good:
                raise ValueError("no playable episodes" if eps else "no recent episodes")
            out.update(homepage=home, ok=today, tested=[e["id"] for e in good], tag={k: head[k] for k in ("etag", "last-modified") if head.get(k)},
                       episodes=[{k: e[k] for k in ("id", "title", "at", "dur", "url") + (("link",) if show.get("start") else ()) if e.get(k)} for e in good])
        except Exception as e:
            out["notes"].append(f"{type(e).__name__}: {str(e)[:200]}")
            if out["episodes"] and (not out["ok"] or (now.date() - datetime.date.fromisoformat(out["ok"])).days > FAILING):
                out["episodes"] = []
        return out
    with cf.ThreadPoolExecutor(12) as ex:
        shows = list(ex.map(one, plan))
    listed = [s for s in shows if s["episodes"]]
    if os.environ.get("GITHUB_EVENT_NAME") == "workflow_dispatch" and listed:
        try:                                              # manual runs: a real Chrome plays the first shows and a few others
            rest = [s for s in listed if not s["start"]]
            for k, v in browser_check([s for s in listed if s["start"]] + random.sample(rest, min(len(rest), 16)), 90).items():
                next(s for s in shows if s["id"] == k)["browser"] = v
        except Exception as e:
            notes.append(f"browser check: {e!r}")
    if listed:
        with open(APP_OUT, "w", encoding="utf-8") as f:
            json.dump({"generated": now.isoformat(timespec="seconds"), "list": conf["list"], "kinds": [k for k in conf["kinds"] if any(s["kind"] == k for s in listed)], "shows": [
                {k: s[k] for k in ("id", "apple", "name", "by", "kind", "ini", "start", "art", "homepage", "episodes") if s.get(k)} for s in listed]}, f, ensure_ascii=False, separators=(",", ":"))
    with open(REPORT, "w", encoding="utf-8") as f:
        json.dump({"generated": now.isoformat(timespec="seconds"), "notes": notes, "shows": [{k: v for k, v in s.items() if k != "episodes" and v not in ("", [], {}, None, False)} for s in shows]}, f, ensure_ascii=False, indent=0)
    print(f"podcasts: {len(listed)} of {len(shows)} shows, {sum(len(s['episodes']) for s in listed)} episodes;", notes, [(s["name"], s["notes"][:1]) for s in shows if s["notes"]][:40])


if __name__ == "__main__":
    run()
