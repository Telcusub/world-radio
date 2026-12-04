#!/usr/bin/env python3
"""Find every Tanzanian and Somali radio station we can, and a live stream the app can play.

The Radio Browser directory (the app's main source) lists only ~20 Tanzanian and
2 Somali stations, because volunteers add stations there by hand. This script
fills the gap from public station listings, then test-plays every stream:

  OnlineRadioBox  country lists (the stream address is in the list page)
  Streema         country lists, then each station's page and its own website
  Zeno.fm         country and language pages, then each station's page
                  (Zeno hosts the streams of many East African stations)
  Radio Browser   stations whose name, place or tags show they are in
                  Tanzania or Somalia but carry another or no country code
  tools/regional-seeds.json   stations added by hand (name, pages, streams)

Manners: every site's robots.txt is obeyed, pages on one site are fetched at
most one per 1.2 s, and the requests say who we are (no browser disguise).
Only the station name, stream address, website and a few tags are kept.

Streams are test-played. Only HTTPS streams can play on the app's HTTPS page,
so plain-http streams are tried over HTTPS as well. Outlets of armed groups
are left out.

Full search: on manual runs, on Mondays, or when there is no list yet.
Other days: the stations already found are test-played again.

Writes data/regional.json (what the app loads) and data/report/regional.json
(every station found, working or not, and what each source gave).
"""
import concurrent.futures as cf, datetime, html as H, json, os, re, sys, threading, time, unicodedata
import urllib.error, urllib.parse, urllib.request, urllib.robotparser

ROOT = os.path.join(os.path.dirname(__file__), "..")
APP_OUT = os.path.join(ROOT, "data", "regional.json")
REPORT = os.path.join(ROOT, "data", "report", "regional.json")
SEEDS = os.path.join(ROOT, "tools", "regional-seeds.json")
UA = "Mozilla/5.0 (compatible; WorldRadio/1.0; +https://github.com/Telcusub/world-radio)"
BOT = "WorldRadio"
PAGE_GAP = 1.2          # seconds between two pages of one site
STREAM_GAP = 0.25       # seconds between two stream tests on one stream server
KEEP_DAYS = 3           # a station that stops answering stays listed this long

COUNTRIES = {
    "TZ": {"name": "Tanzania", "language": "swahili", "orb": "tz", "streema": ["Tanzania"],
           "zeno": ["countries/Tanzania"], "zeno_lang": ["languages/Swahili"]},
    "SO": {"name": "Somalia", "language": "somali", "orb": "so", "streema": ["Somalia"],
           "zeno": ["countries/Somalia", "countries/Somaliland"], "zeno_lang": ["languages/Somali", "languages/Arabic%20%28Somalia%29"]},
}
NAME_OF = {"tanzania": "TZ", "united republic of tanzania": "TZ", "tanzania, united republic of": "TZ",
           "somalia": "SO", "somaliland": "SO"}
PLACES = {
    "TZ": r"tanzania|dar[\s-]?es[\s-]?salaam|zanzibar|unguja|arusha|mwanza|dodoma|mbeya|morogoro|\btanga\b|moshi|kilimanjaro|iringa|mtwara|"
          r"kigoma|tabora|bukoba|musoma|shinyanga|singida|songea|sumbawanga|bongo ?fleva|tanganyika",
    "SO": r"somalia|somaliland|puntland|jubaland|mogadish|muqdisho|xamar|hargeisa|hargeysa|garowe|bosaso|boosaaso|kismayo|kismaayo|"
          r"baidoa|baydhabo|galkayo|gaalkacyo|beledweyne|beletweyne|burao|burco|berbera|jowhar|dhusamareb|dhuusamareeb|borama|"
          r"laascaanood|las anod|erigavo|ceerigaabo|afgooye|banaadir|benadir",
}
# Media arms of armed groups: never listed.
BANNED = re.compile(r"andalus|al[\s-]?furqan|kata'?ib|shahada\b|mujahid|jihad|shabaab|shabab\b", re.I)
URL_RX = re.compile(r"""https?://[^\s"'<>\\)]+""", re.I)
STRONG = re.compile(r"stream\.zeno\.fm|zeno\.fm/[a-z0-9]{8,}|radio\.co/|streamtheworld|icecast|shoutcast|radiojar|mixlr|radioking|"
                    r"infomaniak|sonicpanel|streamguys|fastcast4u|radioca\.st|asurahosting|citrus3|mixstream|surfernetwork|"
                    r"radiotadio|:\d{4,5}/|/stream\b|/live\b|;stream|;\s*$|/;|\.mp3\b|\.aac\b|\.m3u8\b|\.pls\b|\.m3u\b|/listen\b|/radio\.mp3", re.I)
SKIP = re.compile(r"\.(?:png|jpe?g|gif|svg|webp|css|js|woff2?|ico|html?|php)(?:\?|$)|facebook|twitter|instagram|youtube|whatsapp|google|"
                  r"apple\.com|tiktok|linkedin|gravatar|schema\.org|w3\.org|onlineradiobox|streema|tunein|radio\.garden|mytuner|"
                  r"zeno\.fm/(?:radio|podcast|static|_next)", re.I)
AUDIO_CT = re.compile(r"audio/|mpegurl|x-scpls|ogg|aacp|octet-stream", re.I)


class Log:
    def __init__(self):
        self.lines, self.lock = [], threading.Lock()

    def __call__(self, *a):
        msg = " ".join(str(x) for x in a)
        with self.lock:
            print(msg, flush=True)
            self.lines.append(msg[:300])


log = Log()


def norm(name):
    """'Radio Baidoa 89.5 FM' -> 'baidoa'. Used to spot the same station in two lists."""
    t = unicodedata.normalize("NFKD", (name or "").casefold())
    t = "".join(c for c in t if not unicodedata.combining(c))
    t = re.sub(r"\b\d{2,3}(?:[.,]\d)?\s*(?:mhz|fm)?\b", " ", t)
    t = re.sub(r"\b(?:radio|radyo|raadiyo|idaacadda|idaacada|redio|fm|f\.m|am|stereo|the|online|live|official|tanzania|tz|somalia|"
               r"somali|station|mhz|media|network|ya|la)\b", " ", t)
    t = re.sub(r"[^a-z0-9]+", "", t)
    return t or re.sub(r"[^a-z0-9]+", "", (name or "").casefold())


def url_key(u):
    u = re.sub(r"^https?://", "", (u or "").strip().lower())
    return re.sub(r"[/;]+$", "", u)


class Web:
    """Polite fetching: robots.txt per site, one page per PAGE_GAP per site."""

    def __init__(self, deadline):
        self.deadline = deadline
        self.robots, self.last, self.locks = {}, {}, {}
        self.glock = threading.Lock()
        self.stats = {"pages": 0, "refused_by_robots": 0, "errors": 0}

    def time_left(self):
        return self.deadline - time.time()

    def _lock(self, host):
        with self.glock:
            return self.locks.setdefault(host, threading.Lock())

    def _wait(self, host, gap):
        with self._lock(host):
            t = self.last.get(host, 0) + gap - time.time()
            if t > 0:
                time.sleep(t)
            self.last[host] = time.time()

    def raw(self, url, n=600_000, timeout=15, gap=PAGE_GAP, accept="text/html,application/xhtml+xml,*/*;q=0.8"):
        host = urllib.parse.urlparse(url).netloc.lower()
        self._wait(host, gap)
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": accept, "Accept-Language": "en", "Icy-MetaData": "0"})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.geturl(), r.status, dict((k.lower(), v) for k, v in r.headers.items()), r.read(n)

    def allowed(self, url):
        p = urllib.parse.urlparse(url)
        site = f"{p.scheme}://{p.netloc}"
        with self._lock("robots:" + site):
            if site not in self.robots:
                rp = urllib.robotparser.RobotFileParser()
                try:
                    _, st, _, body = self.raw(site + "/robots.txt", n=300_000, timeout=12)
                    rp.parse(body.decode("utf-8", "ignore").splitlines())
                except urllib.error.HTTPError as e:
                    if e.code in (401, 403):
                        rp.disallow_all = True
                    else:
                        rp.allow_all = True
                except Exception:
                    rp.allow_all = True        # no robots.txt reachable: the site set no rules
                self.robots[site] = rp
                d = rp.crawl_delay(BOT)
                if d:
                    log(f"  {site} asks for {d}s between pages")
        rp = self.robots[site]
        return rp.can_fetch(BOT, url), (rp.crawl_delay(BOT) or 0)

    def page(self, url):
        """HTML text of a web page, or '' (refused by robots.txt, error, or out of time)."""
        if self.time_left() < 20:
            return ""
        ok, delay = self.allowed(url)
        if not ok:
            self.stats["refused_by_robots"] += 1
            log(f"  robots.txt says no: {url}")
            return ""
        try:
            final, st, hd, body = self.raw(url, gap=max(PAGE_GAP, float(delay)))
            self.stats["pages"] += 1
            if not re.search(r"html|xml|text|json", hd.get("content-type", "html"), re.I):
                return ""
            return body.decode("utf-8", "ignore")
        except urllib.error.HTTPError as e:
            self.stats["errors"] += 1
            log(f"  {url}: HTTP {e.code}")
        except Exception as e:
            self.stats["errors"] += 1
            log(f"  {url}: {type(e).__name__}")
        return ""


def attrs_of(tag):
    return {k.lower(): H.unescape(v) for k, v in re.findall(r"""([\w:.-]+)\s*=\s*["']([^"']*)["']""", tag)}


def text(s):
    return H.unescape(re.sub(r"<[^>]+>", " ", s or "")).strip()


def clean_name(s):
    return re.sub(r"\s+", " ", text(s)).strip(" -|·")


def stream_links(page, base=""):
    """Stream-looking addresses in a page, strongest first, at most 8."""
    found = []
    for u in URL_RX.findall(page.replace("\\/", "/")):
        u = H.unescape(u).rstrip(".,;'\"")
        if STRONG.search(u) and not SKIP.search(u):
            found.append(u)
    for m in re.finditer(r"""(?:src|href|data-src|data-url|data-stream|stream|file|streamurl|data-audio)\s*[=:]\s*["']([^"']+)["']""", page, re.I):
        u = urllib.parse.urljoin(base, H.unescape(m.group(1)))
        if u.startswith("http") and STRONG.search(u) and not SKIP.search(u):
            found.append(u)
    found = list(dict.fromkeys(found))
    found.sort(key=lambda u: (0 if "zeno.fm" in u else 1, 0 if u.startswith("https") else 1))
    return found[:8]


def website_of(page):
    for m in re.finditer(r"""<a\b[^>]*href=["'](https?://[^"']+)["'][^>]*>(.*?)</a>""", page, re.I | re.S):
        label = text(m.group(2)).lower()
        tag = m.group(0).lower()
        if ("website" in label or "web site" in label or "official" in label or "website" in tag or "homepage" in tag) \
                and not re.search(r"streema|onlineradiobox|zeno\.fm|facebook|twitter|instagram|youtube|google|apple|tunein", m.group(1), re.I):
            return m.group(1)
    return ""


def new_station(cc, name, source, **kw):
    s = {"cc": cc, "name": clean_name(name)[:80], "source": source, "streams": [], "pages": [], "homepage": "", "tags": []}
    s.update({k: v for k, v in kw.items() if v})
    return s


# ---------------- sources ----------------

def onlineradiobox(web, cc):
    code, out, seen = COUNTRIES[cc]["orb"], [], set()
    links = []
    for p in range(0, 25):
        url = f"https://onlineradiobox.com/{code}/" + (f"?p={p}" if p else "")
        page = web.page(url)
        if not page:
            break
        blocks = re.split(r"""<li\b[^>]*class=["'][^"']*stations__station\b""", page)[1:] or [page]
        new = 0
        for b in blocks:
            for m in re.finditer(r"<(?:button|a|div|span|li)\b[^>]*\bstream\s*=\s*[\"'][^\"']+[\"'][^>]*>", b, re.I):
                a = attrs_of(m.group(0))
                st = a.get("stream") or a.get("data-stream") or ""
                rid = a.get("radioid") or a.get("data-radioid") or a.get("data-radio-id") or st
                if not st:
                    continue
                if rid in seen:
                    continue
                seen.add(rid)
                new += 1
                name = a.get("radioname") or a.get("title") or a.get("aria-label") or rid.split(".")[-1]
                slug = rid.split(".", 1)[-1] if "." in rid else ""
                tags = [t.replace("-", " ") for t in re.findall(rf"/{code}/genre/([^/\"']+)/", b)][:4]
                page_url = f"https://onlineradiobox.com/{code}/{slug}/" if slug else ""
                out.append(new_station(cc, name, "onlineradiobox", streams=[st], tags=tags, pages=[page_url] if page_url else []))
            if not re.search(r"\bstream\s*=", b):
                for m in re.finditer(rf"""href=["']/{code}/([a-z0-9_-]+)/["']""", b):
                    if m.group(1) not in ("genre", "city", "search", "top"):
                        links.append(m.group(1))
        if p == 0:
            log(f"  onlineradiobox {code}: {len(blocks)} blocks on first page, {new} with a stream")
            if not new:
                i = page.find("stations__station")
                log("  sample:", re.sub(r"\s+", " ", page[max(0, i - 100): i + 700]) if i >= 0 else re.sub(r"\s+", " ", page[:400]))
        if not new:
            break
    if not out and links:
        for slug in list(dict.fromkeys(links))[:220]:
            page = web.page(f"https://onlineradiobox.com/{code}/{slug}/")
            if not page:
                continue
            m = re.search(r"<h1[^>]*>(.*?)</h1>", page, re.S)
            st = [(lambda a: a.get("stream") or a.get("data-stream"))(attrs_of(x.group(0))) for x in re.finditer(r"<[^>]*\bstream\s*=\s*[\"'][^\"']+[\"'][^>]*>", page)]
            out.append(new_station(cc, m.group(1) if m else slug, "onlineradiobox", streams=[x for x in st if x] or stream_links(page),
                                   homepage=website_of(page), pages=[f"https://onlineradiobox.com/{code}/{slug}/"]))
    log(f"onlineradiobox {cc}: {len(out)} stations")
    return out


def streema(web, cc, have):
    out, seen = [], set()
    for country in COUNTRIES[cc]["streema"]:
        for p in range(1, 15):
            url = f"https://streema.com/radios/country/{country}" + (f"?page={p}" if p > 1 else "")
            page = web.page(url)
            if not page:
                break
            new = 0
            for m in re.finditer(r"""data-url=["'](/radios/[^"'?#]+)["']""", page):
                path = m.group(1)
                if path in seen or re.search(r"/radios/(?:country|genre|region|search|play|main)", path):
                    continue
                seen.add(path)
                new += 1
                chunk = page[m.end(): m.end() + 2500]
                h = re.search(r"<h5[^>]*>(.*?)</h5>", chunk, re.S) or re.search(r"""title=["']([^"']+)["']""", chunk)
                name = clean_name(h.group(1)) if h else path.rsplit("/", 1)[-1].replace("_", " ")
                g = re.search(r"""class=["'][^"']*genre[^"']*["'][^>]*>(.*?)<""", chunk, re.S)
                tags = [t.strip().lower() for t in re.split(r"[,/]", text(g.group(1)))][:3] if g else []
                out.append(new_station(cc, name, "streema", pages=["https://streema.com" + path], tags=[t for t in tags if t]))
            if p == 1:
                log(f"  streema {country}: {new} on first page")
                if not new:
                    i = page.find("data-url")
                    log("  sample:", re.sub(r"\s+", " ", page[max(0, i - 200): i + 600]) if i >= 0 else re.sub(r"\s+", " ", page[:400]))
            if not new:
                break
    # Station pages only for stations no other list has given a stream for.
    for s in out:
        if web.time_left() < 60:
            log("  streema: out of time for station pages")
            break
        if norm(s["name"]) in have:
            continue
        page = web.page(s["pages"][0])
        if not page:
            continue
        s["homepage"] = website_of(page)
        s["streams"] = stream_links(page, s["pages"][0])
        if not s["streams"]:
            pm = re.search(r"""["'](/radios/play/\d+)["']""", page)
            if pm:
                s["streams"] = stream_links(web.page("https://streema.com" + pm.group(1)), "https://streema.com")
        if not s["streams"] and s["homepage"]:
            s["streams"] = stream_links(web.page(s["homepage"]), s["homepage"])
    log(f"streema {cc}: {len(out)} stations, {sum(1 for s in out if s['streams'])} with a stream address")
    return out


ZENO_SKIP = {"countries", "languages", "genres", "search", "categories", "podcasts", "radio", "trending", "popular", "featured", "new"}


def zeno(web, cc, have):
    slugs = {}
    for kind, paths in (("country", COUNTRIES[cc]["zeno"]), ("language", COUNTRIES[cc]["zeno_lang"])):
        for path in paths:
            for p in range(1, 12):
                url = f"https://zeno.fm/radio/{path}/" + (f"?page={p}" if p > 1 else "")
                page = web.page(url)
                if not page:
                    break
                new = 0
                for m in re.finditer(r"""href=["'](?:https://zeno\.fm)?/radio/([a-z0-9][a-z0-9_-]*)/?["']""", page, re.I):
                    sl = m.group(1).lower()
                    if sl in ZENO_SKIP or sl in slugs:
                        continue
                    slugs[sl] = kind
                    new += 1
                if p == 1:
                    log(f"  zeno {path}: {new} stations on first page")
                if not new:
                    break
    out, debug, skipped = [], [], {}
    for sl, kind in slugs.items():
        if web.time_left() < 45:
            log("  zeno: out of time for station pages")
            break
        url = f"https://zeno.fm/radio/{sl}/"
        page = web.page(url)
        if not page:
            continue
        flat = page.replace("\\/", "/").replace('\\"', '"')
        names = [urllib.parse.unquote(x).replace("-", " ").strip().lower() for x in
                 re.findall(r'"country(?:Name)?"\s*:\s*"([^"]{2,40})"', flat) + re.findall(r"/radio/countries/([^/\"'?]+)/", flat)]
        codes = {NAME_OF.get(x) or (x.upper() if len(x) == 2 else "?") for x in names}
        if len(debug) < 4:
            debug.append(sl)
            i = flat.find("ountry")
            near = re.sub(r"\s+", " ", flat[max(0, i - 80): i + 160]) if i >= 0 else "-"
            log(f"  zeno page {sl}: countries seen {names[:6]}; near: {near}")
        if cc not in codes:
            if names or kind == "language":
                skipped[kind] = skipped.get(kind, 0) + 1
                continue                  # listed under this country or language, but the station is elsewhere
        n = re.search(r"""<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)""", page) or re.search(r"<h1[^>]*>(.*?)</h1>", page, re.S) \
            or re.search(r"<title>(.*?)</title>", page, re.S)
        name = re.sub(r"\s*[|\-–]\s*(?:Zeno\.?FM|Listen.*|Free Internet Radio.*)$", "", clean_name(n.group(1)) if n else sl, flags=re.I)
        name = re.sub(r"^Listen to\s+", "", name, flags=re.I)
        streams = [u for u in re.findall(r"https://stream\.zeno\.fm/[a-z0-9]+", flat)][:2] or stream_links(flat, url)
        lang = re.search(r'"language"\s*:\s*"([^"]{3,30})"', flat)
        out.append(new_station(cc, name, "zeno", streams=list(dict.fromkeys(streams)), homepage=url, pages=[url],
                               language=lang.group(1).lower() if lang else ""))
    log(f"zeno {cc}: {len(slugs)} listed, skipped as elsewhere {skipped}, {len(out)} kept in {cc}, {sum(1 for s in out if s['streams'])} with a stream")
    return out


def radio_browser_misfiled(stations):
    """Directory stations that are clearly Tanzanian or Somalian but carry another (or no) country code."""
    out = []
    for cc, rx in PLACES.items():
        prx = re.compile(rx, re.I)
        for s in stations or []:
            c = (s.get("countrycode") or "").upper()
            if c in ("TZ", "SO"):
                continue
            txt = " ".join([s.get("name") or "", s.get("state") or "", s.get("country") or "", s.get("tags") or ""])
            if not prx.search(txt):
                continue
            if c and prx.search(s.get("tags") or "") and not prx.search((s.get("name") or "") + " " + (s.get("state") or "")):
                continue                  # e.g. a Kenyan station tagged "tanzania" for its audience
            u = (s.get("url_resolved") or s.get("url") or "").strip()
            out.append(new_station(cc, s.get("name"), "radio-browser (country corrected)", streams=[u], homepage=s.get("homepage") or "",
                                   tags=[t for t in (s.get("tags") or "").split(",") if t][:4], language=(s.get("language") or "").split(",")[0],
                                   favicon=s.get("favicon") or "", was=c or "none"))
    log(f"radio-browser misfiled: {len(out)}", [(s['name'], s['was'], s['cc']) for s in out][:20])
    return out


def seeds(web):
    try:
        items = json.load(open(SEEDS, encoding="utf-8"))
    except FileNotFoundError:
        return []
    out = []
    for c in items:
        s = new_station(c["cc"], c["name"], "hand-added", streams=list(c.get("streams", [])), homepage=c.get("homepage", ""),
                        tags=c.get("tags", []), language=c.get("language", ""), pages=list(c.get("pages", [])))
        for p in s["pages"]:
            if web.time_left() < 40:
                break
            s["streams"] += stream_links(web.page(p), p)
        out.append(s)
    log(f"hand-added: {len(out)}")
    return out


# ---------------- testing streams ----------------

class Tester:
    def __init__(self, web):
        self.web = web

    def _open(self, u, n=8192):
        return self.web.raw(u, n=n, timeout=10, gap=STREAM_GAP, accept="*/*")

    def check(self, u, depth=0):
        """(ok, info) where info has play (the address to keep), https, codec, bitrate, hls."""
        u = u.strip()
        try:
            final, st, hd, body = self._open(u)
        except Exception as e:
            return False, {"why": f"{type(e).__name__}: {str(e)[:60]}"}
        ct = hd.get("content-type", "").lower()
        if u.startswith("https://") and final.startswith("http://"):
            return False, {"why": "moves to plain http"}
        playlist = re.search(r"x-scpls|audio/x-mpegurl|audio/mpegurl|\.pls\b|\.m3u\b", ct + " " + u, re.I) and not re.search(r"m3u8|apple|vnd\.apple", ct + u, re.I)
        if (playlist or body[:10].lower().startswith(b"[playlist]")) and depth == 0 and not body.startswith(b"#EXTM3U\n#EXT-X"):
            for inner in URL_RX.findall(body.decode("utf-8", "ignore"))[:3]:
                ok, info = self.best(inner, depth + 1)
                if ok:
                    return ok, info
            return False, {"why": "playlist without a working stream"}
        if b"#EXTM3U" in body[:30] and (b"#EXT-X" in body[:4000] or "mpegurl" in ct):
            return True, {"play": u, "codec": "HLS", "hls": 1, "cors": bool(hd.get("access-control-allow-origin"))}
        if re.search(r"mpegurl|scpls", ct):
            return False, {"why": "playlist inside a playlist"}
        if AUDIO_CT.search(ct) or body[:3] == b"ID3" or body[:4] == b"OggS" or (len(body) > 1 and body[0] == 0xFF and body[1] & 0xE0 == 0xE0):
            if "octet-stream" in ct and not (body[:3] == b"ID3" or body[:4] == b"OggS" or (len(body) > 1 and body[0] == 0xFF and body[1] & 0xE0 == 0xE0)):
                return False, {"why": "not audio"}
            codec = "AAC" if re.search(r"aac", ct) else "OGG" if re.search(r"ogg", ct) or body[:4] == b"OggS" else "MP3"
            br = re.match(r"\d+", hd.get("icy-br", "") or "")
            return True, {"play": u, "codec": codec, "bitrate": int(br.group(0)) if br else 0}
        return False, {"why": ct or "not audio"}

    def best(self, u, depth=0):
        """Prefer an HTTPS address; try a plain-http stream over HTTPS too."""
        u = H.unescape(u.strip())
        if u.startswith("//"):
            u = "https:" + u
        if u.lower().startswith("http://"):
            ok, info = self.check("https://" + u[7:], depth)
            if ok:
                return ok, dict(info, https=True)
            ok, info = self.check(u, depth)
            if ok:
                return ok, dict(info, https=False, why="plays only over plain http")
            return False, info
        ok, info = self.check(u, depth)
        return ok, dict(info, https=ok)


# ---------------- putting it together ----------------

def slug(t):
    return re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFKD", t.casefold()).encode("ascii", "ignore").decode()).strip("-")[:40] or "station"


def to_app(s, uid):
    cc = s["cc"]
    d = {"stationuuid": uid, "name": s["name"], "url": s["play"], "url_resolved": s["play"], "homepage": s.get("homepage", ""),
         "favicon": s.get("favicon", ""), "tags": ",".join(t.lower() for t in s.get("tags", []) if t)[:80],
         "country": COUNTRIES[cc]["name"], "countrycode": cc, "language": (s.get("language") or COUNTRIES[cc]["language"]).lower(),
         "codec": s.get("codec", ""), "bitrate": s.get("bitrate", 0), "hls": s.get("hls", 0), "src": "regional"}
    return {k: v for k, v in d.items() if v not in ("", 0, None) or k in ("name", "url")}


def load_json(path, default):
    try:
        return json.load(open(path, encoding="utf-8"))
    except Exception:
        return default


def run(directory=None, budget=None):
    """Find or re-check the stations; write the files; return the app list."""
    now = datetime.datetime.now(datetime.timezone.utc)
    prev = load_json(REPORT, {}).get("stations", [])
    full = os.environ.get("GITHUB_EVENT_NAME") != "schedule" or now.weekday() == 0 or not prev or os.environ.get("REGIONAL_FULL")
    budget = budget or (360 if full else 150)
    web = Web(time.time() + budget)
    log(f"regional: {'full search' if full else 're-check'}; {len(prev)} stations known from earlier runs; {budget}s")

    # Stations the directory already has in these countries: the app shows them already.
    rb_names, rb_urls = set(), set()
    for s in directory or []:
        c = (s.get("countrycode") or "").upper()
        if c in COUNTRIES:
            u = s.get("url_resolved") or s.get("url") or ""
            rb_urls.add(url_key(u))
            if u.lower().startswith("https://"):
                rb_names.add(c + ":" + norm(s.get("name")))

    found, per_source = [], {}
    if full:
        found += radio_browser_misfiled(directory)
        jobs = {}
        with cf.ThreadPoolExecutor(6) as ex:
            for cc in COUNTRIES:
                jobs[ex.submit(onlineradiobox, web, cc)] = ("onlineradiobox", cc)
            orb = {}
            for f in cf.as_completed(list(jobs)):
                src, cc = jobs[f]
                try:
                    orb[cc] = f.result()
                except Exception as e:
                    log(f"{src} {cc} failed: {e!r}")
                    orb[cc] = []
            have = {norm(s["name"]) for lst in orb.values() for s in lst if s["streams"]} | {n.split(":", 1)[1] for n in rb_names}
            jobs = {}
            for cc in COUNTRIES:
                jobs[ex.submit(streema, web, cc, have)] = ("streema", cc)
                jobs[ex.submit(zeno, web, cc, have)] = ("zeno", cc)
            jobs[ex.submit(seeds, web)] = ("hand-added", "")
            rest = []
            for f in cf.as_completed(list(jobs)):
                src, cc = jobs[f]
                try:
                    rest += f.result()
                except Exception as e:
                    log(f"{src} {cc} failed: {e!r}")
        found += [s for lst in orb.values() for s in lst] + rest
        for s in found:
            per_source.setdefault(s["source"], {"listed": 0, "with_stream_address": 0})
            per_source[s["source"]]["listed"] += 1
            per_source[s["source"]]["with_stream_address"] += bool(s["streams"])

    # Merge with earlier runs: one entry per country + name.
    pool = {}
    for p in prev:
        p = dict(p)
        p["streams"] = list(dict.fromkeys(([p["play"]] if p.get("play") else []) + p.get("streams", [])))[:5]
        pool[p["cc"] + ":" + norm(p["name"])] = p
    for s in found:
        if BANNED.search(s["name"] + " " + " ".join(s.get("pages", [])) + " " + s.get("homepage", "")):
            log("  left out (armed group outlet):", s["name"])
            continue
        k = s["cc"] + ":" + norm(s["name"])
        if not norm(s["name"]):
            continue
        o = pool.get(k)
        if o is None:
            pool[k] = dict(s, first_seen=now.date().isoformat())
            continue
        o["streams"] = list(dict.fromkeys(o.get("streams", []) + s["streams"]))[:6]
        for f in ("homepage", "language", "favicon"):
            if not o.get(f) and s.get(f):
                o[f] = s[f]
        if not o.get("tags") and s.get("tags"):
            o["tags"] = s["tags"]
        srcs = set(o.get("sources", [o.get("source")])) | {s["source"]}
        o["sources"] = sorted(x for x in srcs if x)

    # Test-play. Several stations at once, each stream server at its own pace.
    tester = Tester(web)
    stop_at = time.time() + 210            # testing gets its own time, after the search

    def test(item):
        k, s = item
        if k in rb_names:
            return k, None
        tried = []
        for u in s.get("streams", [])[:5]:
            if time.time() > stop_at:
                return k, {"skip": True}
            if url_key(u) in rb_urls:
                return k, None
            ok, info = tester.best(u)
            if ok and info.get("https"):
                return k, info
            tried.append(info.get("why", "?"))
        return k, {"fail": tried[:3] or ["no stream address found"]}

    results = {}
    with cf.ThreadPoolExecutor(10) as ex:
        for k, info in ex.map(test, list(pool.items())):
            results[k] = info

    app, report, uids, today = [], [], set(), now.date().isoformat()
    for k, s in sorted(pool.items(), key=lambda kv: kv[1]["name"].casefold()):
        info = results.get(k)
        if info is None:
            s["status"] = "already in the radio directory"
            report.append(s)
            continue
        if info.get("skip"):
            s["status"] = s.get("status") or "not tested yet"
        elif "play" in info:
            s.update(play=info["play"], codec=info.get("codec", ""), bitrate=info.get("bitrate", 0), hls=info.get("hls", 0),
                     last_ok=today, status="plays", fails=0)
            s.pop("why", None)
        else:
            s["fails"] = s.get("fails", 0) + 1
            s["why"] = info["fail"]
            recent = s.get("last_ok") and (now.date() - datetime.date.fromisoformat(s["last_ok"])).days <= KEEP_DAYS
            s["status"] = "not answering today (kept for now)" if recent else ("http only" if any("plain http" in w for w in info["fail"]) else "no working stream")
        report.append(s)
        if s.get("play") and (s["status"] == "plays" or s["status"].startswith("not answering today")):
            if len(app) < 3 or s["cc"] == "SO" and sum(1 for a in app if a["countrycode"] == "SO") < 3:
                log("  sample:", s["name"], s["cc"], s["play"], s.get("source"))
            uid = f"rg-{s['cc'].lower()}-{slug(s['name'])}"
            while uid in uids:
                uid += "-2"
            uids.add(uid)
            app.append(to_app(s, uid))

    by = {cc: {"plays": 0, "found": 0} for cc in COUNTRIES}
    for s in report:
        by[s["cc"]]["found"] += 1
    for s in app:
        by[s["countrycode"]]["plays"] += 1
    os.makedirs(os.path.dirname(REPORT), exist_ok=True)
    with open(APP_OUT, "w", encoding="utf-8") as f:
        json.dump({"generated": now.isoformat(timespec="seconds"), "count": len(app), "stations": app}, f, ensure_ascii=False, separators=(",", ":"))
    with open(REPORT, "w", encoding="utf-8") as f:
        json.dump({"generated": now.isoformat(timespec="seconds"), "mode": "full" if full else "re-check", "by_country": by,
                   "sources": per_source, "web": web.stats, "stations": report, "log": log.lines[-200:]}, f, ensure_ascii=False, indent=0)
    log(f"regional done: {json.dumps(by)}; sources {json.dumps(per_source)}; web {json.dumps(web.stats)}")
    return app


if __name__ == "__main__":
    run([])
