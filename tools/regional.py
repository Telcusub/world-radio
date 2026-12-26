#!/usr/bin/env python3
"""Find every Tanzanian and Somali radio station we can, and a live stream the app can play.

The Radio Browser directory (the app's main source) lists only ~20 Tanzanian and
2 Somali stations, because volunteers add stations there by hand. This script
fills the gap from public station listings, then test-plays every stream:

  OnlineRadioBox  country lists (the stream address is in the list page)
  Zeno.fm         country, language and genre pages, then each station's page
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

Full search: on Mondays, when this file or the hand-added stations change, or when there is no list yet.
Other days: the stations already found are test-played again.

Writes data/regional.json (what the app loads) and data/report/regional.json
(every station found, working or not, and what each source gave).
"""
import concurrent.futures as cf, datetime, hashlib, html as H, json, os, re, socket, ssl, sys, threading, time, unicodedata
import urllib.error, urllib.parse, urllib.request, urllib.robotparser

ROOT = os.path.join(os.path.dirname(__file__), "..")
APP_OUT = os.path.join(ROOT, "data", "regional.json")
REPORT = os.path.join(ROOT, "data", "report", "regional.json")
SEEDS = os.path.join(ROOT, "tools", "regional-seeds.json")
UA = "Mozilla/5.0 (compatible; WorldRadio/1.0; +https://github.com/Telcusub/world-radio)"
BOT = "WorldRadio"
PAGE_GAP = 1.2          # seconds between two pages of one site
STREAM_GAP = 0.25       # seconds between two stream tests on one stream server
KEEP_DAYS = 3           # a station whose stream fails stays listed this long after it last played
QUIET_DAYS = 21         # ... and this long when its stream still answers but is silent (off air at check time)

COUNTRIES = {
    "TZ": {"name": "Tanzania", "language": "swahili", "orb": "tz",
           "zeno": ["countries/Tanzania"], "zeno_lang": ["languages/Swahili"]},
    "SO": {"name": "Somalia", "language": "somali", "orb": "so",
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
# A name that points to the other country moves the station there; one that points elsewhere leaves it out.
MARK = {"TZ": PLACES["TZ"] + r"|\btz", "SO": PLACES["SO"] + r"|\bsomali|\bsoomaali"}
FOREIGN = {"TZ": r"uganda|kampala|busoga|jinja|kenya|nairobi|mombasa|kisumu|rwanda|kigali|burundi|bujumbura|congo|\bdrc\b|goma|bukavu|malawi|zambia|mozambique",
           "SO": r"kenya|nairobi|garissa|wajir|mandera|eastleigh|ethiopia|jigjiga|jijiga|djibouti|minnesota|minneapolis|london|toronto|ohio|seattle|\busa\b|\buk\b"}
SPEAK = {"TZ": r"swahili|kiswahili", "SO": r"somali|soomaali"}
# Media arms of armed groups: never listed.
BANNED = re.compile(r"andalus|al[\s-]?furqan|kata'?ib|shahada\b|mujahid|jihad|shabaab|shabab\b", re.I)
URL_RX = re.compile(r"""https?://[^\s"'<>\\)]+""", re.I)
STRONG = re.compile(r"stream\.zeno\.fm|zenolive\.com|radio\.co/|streamtheworld|icecast|shoutcast|radiojar|mixlr|radioking|"
                    r"infomaniak|sonicpanel|streamguys|fastcast4u|radioca\.st|asurahosting|citrus3|mixstream|surfernetwork|"
                    r"radiotadio|:\d{4,5}/|/stream\b|/live\b|;stream|;\s*$|/;|\.mp3\b|\.aac\b|\.m3u8\b|\.pls\b|\.m3u\b|/listen\b|/radio\.mp3", re.I)
SKIP = re.compile(r"\.(?:png|jpe?g|gif|svg|webp|avif|css|js|woff2?|ico|html?|php)(?:\?|$)|images\.|/img/|/images?/|cdn-cgi|facebook|twitter|instagram|youtube|whatsapp|google|"
                  r"apple\.com|tiktok|linkedin|gravatar|schema\.org|w3\.org|onlineradiobox|streema|tunein|radio\.garden|mytuner|"
                  r"zeno\.fm/(?:radio|podcast|static|_next)|^https?://stream\.zeno\.fm/?$|spreaker|soundcloud|podcast|/episodes?/|anchor\.fm|idsync|stream-tools|zenomedia\.com|adswizz|doubleclick|googletag|/vast|"
                  r"^https?://[^/]+/?$", re.I)              # ad servers, and bare site addresses (a stream has a path, or SHOUTcast's "/;")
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


def zeno_fixed(u):
    """Zeno hands out short-lived addresses (stream-150.zeno.fm/ID?zs=...); keep the lasting one."""
    return re.sub(r"^https?://stream-\d+\.zeno\.fm/([A-Za-z0-9_-]+).*$", r"https://stream.zeno.fm/\1", u)


def nuxt_station(page):
    """The station record in a Zeno page's Nuxt data: {field: value} for the record that has streamURL."""
    m = re.search(r"""<script[^>]+id=["']__NUXT_DATA__["'][^>]*>(.*?)</script>""", page, re.S)
    if not m:
        return {}
    try:
        arr = json.loads(m.group(1))
    except Exception:
        return {}
    val = lambda i: arr[i] if isinstance(i, int) and 0 <= i < len(arr) else i
    for item in arr:
        if isinstance(item, dict) and "streamURL" in item:
            out = {}
            for k, i in item.items():
                v = val(i)
                if isinstance(v, (str, int, float, bool)):
                    out[k] = v
            return out
    return {}


def unescape_js(page):
    return re.sub(r"\\u002[Ff]", "/", (page or "").replace("\\/", "/")).replace("\\u0026", "&").replace("\\u003A", ":")


def stream_links(page, base=""):
    """Stream-looking addresses in a page, strongest first, at most 8."""
    found = []
    page = unescape_js(page)
    for u in URL_RX.findall(page):
        u = H.unescape(u).rstrip(".,'\"")
        if u.endswith(";") and not u.endswith("/;"):
            u = u[:-1]                   # keep SHOUTcast's "/;", drop a sentence's semicolon
        if STRONG.search(u) and not SKIP.search(u):
            found.append(u)
    for m in re.finditer(r"""(?:src|href|data-src|data-url|data-stream|stream|file|streamurl|data-audio)\s*[=:]\s*["']([^"']+)["']""", page, re.I):
        u = urllib.parse.urljoin(base, H.unescape(m.group(1)))
        if u.startswith("http") and STRONG.search(u) and not SKIP.search(u):
            found.append(u)
    found = list(dict.fromkeys(zeno_fixed(u) for u in found))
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


def tidy(name):
    """'Toos: Radio Hargeysa' -> 'Radio Hargeysa'; 'Radio Kulmiye بث حي' -> 'Radio Kulmiye'; 'Hero Radio (Somalia)' -> 'Hero Radio'."""
    t = clean_name(name)
    t = re.sub(r"^(?:toos|live|mubashar)\s*[:\-–]\s*", "", t, flags=re.I)
    t = re.sub(r"\s*(?:بث\s*حي|مباشر)\s*", " ", t)
    t = re.sub(r"\s*\((?:somalia|somaliland|tanzania|tz|live)\)\s*$", "", t, flags=re.I)
    t = re.sub(r"\s*[-|–]\s*(?:live|toos)\s*$", "", t, flags=re.I)
    return re.sub(r"\s+", " ", t).strip(" -|·") or clean_name(name)


def new_station(cc, name, source, **kw):
    s = {"cc": cc, "name": tidy(name)[:80], "source": source, "streams": [], "pages": [], "homepage": "", "tags": []}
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
                if not st or ("." in rid and "/" not in rid and rid.split(".", 1)[0] != code):
                    continue                  # no stream, or a station from another country shown beside the list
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


ZENO_SKIP = {"countries", "languages", "genres", "search", "categories", "podcasts", "radio", "trending", "popular", "featured", "new"}


def zeno(web, cc, have):
    """Zeno.fm shows ~25 stations per list, so walk the country, language and per-genre lists, then each station page."""
    names = [p.split("/", 1)[1] for p in COUNTRIES[cc]["zeno"]]
    lists = [(f"https://zeno.fm/radio/{p}/", "country") for p in COUNTRIES[cc]["zeno"]]
    lists += [(f"https://zeno.fm/radio/?country={n}", "country") for n in names]
    lists += [(f"https://zeno.fm/radio/{p}/", "language") for p in COUNTRIES[cc]["zeno_lang"]]
    queued, slugs, order, hints = {u for u, _ in lists}, {}, [], []
    out, debug, skipped, done = [], [], {}, set()

    def add_lists(page):
        for gname in re.findall(r"""[?&](?:amp;)?genre=([^"'&<]+)""", page):
            for n in names:
                u = f"https://zeno.fm/radio/?country={n}&genre={gname}"
                if u not in queued:
                    queued.add(u)
                    lists.append((u, "country"))
        for href in re.findall(r"""href=["'](/radio/\?country=[^"']+)["']""", page):
            u = "https://zeno.fm" + H.unescape(href)
            if u not in queued and re.search(r"[?&]country=(?:%s)\b" % "|".join(names), u, re.I):
                queued.add(u)
                lists.append((u, "country"))

    while web.time_left() > 45:
        if lists:
            url, kind = lists.pop(0)
            for p in range(1, 10):
                pu = url if p == 1 else url + ("&" if "?" in url else "?") + f"page={p}"
                page = web.page(pu)
                if not page:
                    break
                new = 0
                for m in re.finditer(r"""href=["'](?:https://zeno\.fm)?/radio/([a-z0-9][a-z0-9_-]*)/?["']""", page, re.I):
                    sl = m.group(1).lower()
                    if sl in ZENO_SKIP or sl in slugs:
                        continue
                    slugs[sl] = kind
                    order.append(sl)
                    new += 1
                add_lists(page)
                if p == 1:
                    log(f"  zeno {url.split('zeno.fm/radio/')[1]}: {new} new stations")
                    if not hints:
                        hints.append(1)
                        gl = sorted({h for h in re.findall(r"""href=["']([^"']*genre[^"']*)["']""", page, re.I)})
                        log(f"  zeno genre links seen: {len(gl)} {gl[:25]}")
                if not new:
                    break
            continue
        todo = [x for x in order if x not in done]
        if not todo:
            break
        sl = todo[0]
        done.add(sl)
        kind = slugs[sl]
        url = f"https://zeno.fm/radio/{sl}/"
        page = web.page(url)
        if not page:
            continue
        add_lists(page)
        flat = unescape_js(page).replace('\\"', '"')
        seen_c = [urllib.parse.unquote_plus(x).replace("-", " ").strip().lower() for x in
                  re.findall(r'"country(?:Name)?"\s*:\s*"([^"]{2,40})"', flat) + re.findall(r"/radio/countries/([^/\"'?]+)/", flat)
                  + re.findall(r"/radio/\?country=([^&\"']+)", flat)]
        codes = {NAME_OF.get(x) or (x.upper() if len(x) == 2 else "?") for x in seen_c}
        if len(debug) < 3:
            debug.append(sl)
            i = flat.find("stream.zeno.fm")
            log(f"  zeno page {sl}: countries {seen_c[:4]}; stream: {flat[i:i + 50] if i >= 0 else 'none'}")
        if cc not in codes and (seen_c or kind == "language"):
            skipped[kind] = skipped.get(kind, 0) + 1
            continue                      # listed under this country or language, but the station is elsewhere
        n = re.search(r"""<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)""", page) or re.search(r"<h1[^>]*>(.*?)</h1>", page, re.S) \
            or re.search(r"<title>(.*?)</title>", page, re.S)
        name = re.sub(r"\s*[|\-–]\s*(?:Zeno\.?FM|Listen.*|Free Internet Radio.*)$", "", clean_name(n.group(1)) if n else sl, flags=re.I)
        name = re.sub(r"^Listen to\s+", "", name, flags=re.I)
        rec = nuxt_station(page)
        if len(debug) < 5 and rec:
            debug.append(sl)
            log(f"  zeno record {sl}: " + json.dumps({k: (v[:60] if isinstance(v, str) else v) for k, v in rec.items()}, ensure_ascii=False)[:600])
        if isinstance(rec.get("country"), str) and rec["country"].strip():
            rc = NAME_OF.get(rec["country"].strip().lower(), "?")
            if rc != cc:
                skipped["record"] = skipped.get("record", 0) + 1
                continue
        streams = ([rec["streamURL"]] if isinstance(rec.get("streamURL"), str) and rec["streamURL"].startswith("http") else []) \
            + re.findall(r"https://stream\.zeno\.fm/[A-Za-z0-9_-]{6,}", flat)[:2]
        streams = [zeno_fixed(u) for u in streams] or stream_links(flat, url)
        title = rec.get("title") or rec.get("name")
        if isinstance(title, str) and title.strip():
            name = tidy(title)
        lang = re.search(r'"language"\s*:\s*"([^"]{3,30})"', flat)
        g = re.search(r"/radio/\?country=[^&\"']+&(?:amp;)?genre=([^\"'&<]+)", flat)
        genre = rec.get("genre") if isinstance(rec.get("genre"), str) else (urllib.parse.unquote_plus(g.group(1)) if g else "")
        out.append(new_station(cc, name, "zeno", streams=list(dict.fromkeys(streams)), homepage=url, pages=[url],
                               language=lang.group(1).lower() if lang else "",
                               tags=[t.strip().lower() for t in re.split(r"[/,&]", genre) if t.strip() and t.strip().lower() != "general"][:3]))
    log(f"zeno {cc}: {len(slugs)} listed in {len(queued)} lists, {len(done)} pages read, skipped as elsewhere {skipped}, "
        f"{len(out)} kept, {sum(1 for s in out if s['streams'])} with a stream")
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
            name, state, tags = s.get("name") or "", s.get("state") or "", s.get("tags") or ""
            if not prx.search(" ".join([name, state, s.get("country") or "", tags])):
                continue
            if c and not (prx.search(state + " " + name) and re.search(SPEAK[cc], (s.get("language") or "") + " " + tags, re.I)):
                continue                  # a station elsewhere that only mentions the place, e.g. tagged "tanzania" for its audience
            u = (s.get("url_resolved") or s.get("url") or "").strip()
            out.append(new_station(cc, s.get("name"), "radio-browser (country corrected)", streams=[u], homepage=s.get("homepage") or "",
                                   tags=[t for t in (s.get("tags") or "").split(",") if t][:4], language=(s.get("language") or "").split(",")[0],
                                   favicon=s.get("favicon") or "", was=c or "none"))
    log(f"radio-browser misfiled: {len(out)}", [(s['name'], s['was'], s['cc']) for s in out][:30])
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
            page = web.page(p)
            s["streams"] += stream_links(page, p)
            if not s["streams"] and page:        # the player is often on a "live" / "dhageyso" page of the same site
                host = urllib.parse.urlparse(p).netloc
                links = [urllib.parse.urljoin(p, H.unescape(h)) for h in re.findall(r"""href=["']([^"'#]+)["']""", page)]
                links = [u for u in dict.fromkeys(links) if urllib.parse.urlparse(u).netloc == host and u.rstrip("/") != p.rstrip("/")
                         and re.search(r"live|listen|dhageyso|toos|stream|player|radio-?live|tooska", u, re.I)
                         and not re.search(r"\.(?:png|jpe?g|gif|svg|webp|css|js|pdf|mp4)(?:\?|$)|wp-json|feed|/tag/|/category/", u, re.I)]
                for u in links[:4]:
                    s["streams"] += stream_links(web.page(u), u)
                    if s["streams"]:
                        break
            if not s.get("homepage") and page:
                s["homepage"] = p
        out.append(s)
    log(f"hand-added: {len(out)}")
    return out


# ---------------- testing streams ----------------

class Tester:
    def __init__(self, web, timeout=10):
        self.web, self.timeout = web, timeout

    def _open(self, u, n=8192):
        return self.web.raw(u, n=n, timeout=self.timeout, gap=STREAM_GAP, accept="*/*")

    def check(self, u, depth=0):
        """(ok, info) where info has play (the address to keep), https, codec, bitrate, hls."""
        u = u.strip()
        try:
            final, st, hd, body = self._open(u)
        except Exception as e:
            if "ICY 200" in str(e):
                return self.icy(u)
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

    def icy(self, u):
        """Old SHOUTcast servers answer 'ICY 200 OK' instead of HTTP; browsers play these, Python's HTTP client refuses them."""
        p = urllib.parse.urlparse(u)
        try:
            self.web._wait(p.netloc.lower(), STREAM_GAP)
            sock = socket.create_connection((p.hostname, p.port or (443 if p.scheme == "https" else 80)), timeout=self.timeout)
            if p.scheme == "https":
                sock = ssl.create_default_context().wrap_socket(sock, server_hostname=p.hostname)
            path = (p.path or "/") + ("?" + p.query if p.query else "")
            sock.sendall(f"GET {path} HTTP/1.0\r\nHost: {p.netloc}\r\nUser-Agent: {UA}\r\nIcy-MetaData: 0\r\n\r\n".encode())
            data = b""
            while len(data) < 12000 and (b"\r\n\r\n" not in data or len(data.split(b"\r\n\r\n", 1)[1]) < 64):
                chunk = sock.recv(4096)
                if not chunk:
                    break
                data += chunk
            sock.close()
        except Exception as e:
            return False, {"why": f"ICY {type(e).__name__}"}
        head, _, body = data.partition(b"\r\n\r\n")
        head = head.decode("latin-1", "ignore")
        ct = (re.search(r"content-type:\s*([^\r\n]+)", head, re.I) or [None, ""])[1].lower()
        mp3 = len(body) > 1 and (body[:3] == b"ID3" or (body[0] == 0xFF and body[1] & 0xE0 == 0xE0))
        if head.startswith("ICY 200") and (re.search(r"audio/(?!x-mpegurl|mpegurl|x-scpls)", ct) or mp3):
            br = re.search(r"icy-br:\s*(\d+)", head, re.I)
            return True, {"play": u, "codec": "AAC" if "aac" in ct else "MP3", "bitrate": int(br.group(1)) if br else 0}
        return False, {"why": f"ICY answer, {ct or 'no type'}"}

    def best(self, u, depth=0):
        """Prefer an HTTPS address; try a plain-http stream over HTTPS too."""
        u = H.unescape(u.strip())
        if u.startswith("//"):
            u = "https:" + u
        if u.lower().startswith("http://"):
            ok, info = self.check("https://" + u[7:], depth)
            if ok:
                return ok, dict(info, https=True)
            why_https = info.get("why", "?")
            ok, info = self.check(u, depth)
            if ok:
                return ok, dict(info, https=False, why="plays only over plain http")
            return False, dict(info, why=f"{info.get('why', '?')} (https: {why_https})")
        ok, info = self.check(u, depth)
        return ok, dict(info, https=ok)


# ---------------- putting it together ----------------

def slug(t):
    return re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFKD", t.casefold()).encode("ascii", "ignore").decode()).strip("-")[:40] or "station"


def to_app(s, uid):
    cc = s["cc"]
    d = {"stationuuid": uid, "name": s["name"], "url": s["play"], "url_resolved": s["play"], "homepage": s.get("homepage", ""),
         "favicon": s.get("favicon", ""), "tags": ",".join(dict.fromkeys(t for x in s.get("tags", []) for t in re.split(r"[/,]", (x or "").lower().replace("r_n_b", "r&b").replace("_", " ")) if t.strip() and t.strip() != "general"))[:80],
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
    # A full search takes ~10 minutes: Mondays, when this finder or its hand-added stations changed, or on request.
    mark = hashlib.sha256(b"".join(open(f, "rb").read() for f in (__file__, SEEDS) if os.path.exists(f))).hexdigest()[:12]
    was = load_json(REPORT, {}).get("finder", mark)
    full = (os.environ.get("GITHUB_EVENT_NAME") == "schedule" and now.weekday() == 0) or not prev or was != mark or os.environ.get("REGIONAL_FULL")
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

    if directory is None:                   # directory unreachable today: trust what it had last time
        for p in prev:
            if p.get("status", "").startswith("already"):
                rb_names.add(p["cc"] + ":" + norm(p["name"]))
                rb_urls.update(url_key(u) for u in p.get("streams", []) if not SKIP.search(u))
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

    # Merge with earlier runs: one entry per country + name. Earlier finds pass the same checks again.
    def placed(s):
        if BANNED.search(s["name"] + " " + " ".join(s.get("pages", [])) + " " + s.get("homepage", "")):
            log("  left out (armed group outlet):", s["name"])
            return None
        other = "SO" if s["cc"] == "TZ" else "TZ"
        if s["source"].startswith("radio-browser"):
            return s
        if re.search(MARK[other], s["name"], re.I) and not re.search(MARK[s["cc"]], s["name"], re.I):
            log(f"  moved to {other}: {s['name']} (listed under {s['cc']} by {s['source']})")
            s["cc"] = other
        elif re.search(FOREIGN[s["cc"]], s["name"], re.I) and not re.search(MARK[s["cc"]], s["name"], re.I):
            log(f"  left out (elsewhere): {s['name']} (listed under {s['cc']} by {s['source']})")
            return None
        return s

    refound = {s["cc"] + ":" + norm(tidy(s["name"])) for s in found}
    pool = {}
    for p in prev:
        p = dict(p, name=tidy(p["name"]))
        p["streams"] = [u for u in dict.fromkeys(zeno_fixed(x) for x in ([p["play"]] if p.get("play") else []) + p.get("streams", [])) if not SKIP.search(u)][:5]
        if full and directory is not None and p.get("source", "").startswith("radio-browser") and p["cc"] + ":" + norm(p["name"]) not in refound:
            continue                      # the directory entry changed or no longer qualifies
        if placed(p) and norm(p["name"]):
            pool.setdefault(p["cc"] + ":" + norm(p["name"]), p)
    for s in found:
        if not placed(s) or not norm(s["name"]):
            continue
        k = s["cc"] + ":" + norm(s["name"])
        o = pool.get(k)
        if o is None:
            pool[k] = dict(s, first_seen=now.date().isoformat())
            continue
        o["streams"] = list(dict.fromkeys(s["streams"] + o.get("streams", [])))[:6]   # this run's addresses first
        for f in ("homepage", "language", "favicon"):
            if not o.get(f) and s.get(f):
                o[f] = s[f]
        if not o.get("tags") and s.get("tags"):
            o["tags"] = s["tags"]
        srcs = set(o.get("sources", [o.get("source")])) | {s["source"]}
        o["sources"] = sorted(x for x in srcs if x)

    # Test-play. Several stations at once, each stream server at its own pace.
    tester = Tester(web)
    stop_at = time.time() + 240            # testing gets its own time, after the search
    web.deadline = stop_at + 30            # pages may still be read while testing (Zeno look-ups below)

    def zeno_lookup(s):
        """A dead Zeno address from another list: the station's own Zeno page may give its current one."""
        for sl in dict.fromkeys([slug(s["name"]), slug(re.sub(r"\b(?:radio|raadiyo|fm)\b", " ", s["name"], flags=re.I))]):
            if len(sl) < 4:
                continue
            page = web.page(f"https://zeno.fm/radio/{sl}/")
            rec = nuxt_station(page) if page else {}
            rc = NAME_OF.get(str(rec.get("country", "")).strip().lower(), "")
            if isinstance(rec.get("streamURL"), str) and rec["streamURL"].startswith("http") and rc in ("", s["cc"]):
                return zeno_fixed(rec["streamURL"]), f"https://zeno.fm/radio/{sl}/"
        return None, None

    def test(item, retry=False):
        k, s = item
        if k in rb_names:
            return k, None
        tried, zeno_dead = [], False
        for u in s.get("streams", [])[:5]:
            if time.time() > stop_at:
                return k, {"skip": True}
            if url_key(u) in rb_urls:
                return k, None
            ok, info = (retry or tester).best(u)
            if ok and info.get("https"):
                return k, info
            tried.append(info.get("why", "?"))
            zeno_dead |= "zeno" in u and bool(re.search(r"HTTP Error (?:401|403|404)", info.get("why", "")))
        if zeno_dead and s.get("source") != "zeno" and not retry:
            u, page = zeno_lookup(s)
            if u and url_key(u) not in rb_urls:
                ok, info = tester.best(u)
                if ok and info.get("https"):
                    s["streams"] = [u] + s.get("streams", [])
                    s["homepage"] = s.get("homepage") or page
                    log(f"  current Zeno address found for {s['name']}")
                    return k, info
                tried.append(info.get("why", "?"))
        return k, {"fail": tried[:3] or ["no stream address found"]}

    results = {}
    with cf.ThreadPoolExecutor(10) as ex:
        for k, info in ex.map(test, list(pool.items())):
            results[k] = info
    # Streams that connected but sent nothing in time: once more, two at a time, waiting longer.
    slow = [(k, pool[k]) for k, info in results.items() if info and any("timed out" in w for w in info.get("fail", []))]
    if slow:
        patient = Tester(web, timeout=20)
        stop_at += 120
        with cf.ThreadPoolExecutor(2) as ex:
            for k, info in ex.map(lambda it: test(it, retry=patient), slow[:30]):
                if info and "play" in info:
                    results[k] = info
        log(f"  slow streams tried again: {len(slow)}, now playing: {sum(1 for k, _ in slow if 'play' in (results.get(k) or {}))}")

    app, report, uids, played, today = [], [], set(), {}, now.date().isoformat()
    # When two names share one stream, keep the name from the best source.
    rank = {"hand-added": 0, "zeno": 1, "radio-browser (country corrected)": 2, "onlineradiobox": 3}
    owner = {}
    for k, s in sorted(pool.items(), key=lambda kv: (rank.get(kv[1].get("source"), 9), len(kv[1]["name"]))):
        info = results.get(k) or {}
        u = info.get("play") or (s.get("play") if info.get("skip") or info.get("fail") else None)
        if u:
            owner.setdefault(url_key(u), k)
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
            quiet = any("read operation timed out" in w or "503" in w for w in info["fail"])   # answering but silent, or the station's encoder is off
            recent = s.get("last_ok") and (now.date() - datetime.date.fromisoformat(s["last_ok"])).days <= (QUIET_DAYS if quiet else KEEP_DAYS)
            s["status"] = "not answering today (kept for now)" if recent else ("http only" if any("plain http" in w for w in info["fail"]) else "no working stream")
        report.append(s)
        if s.get("play") and owner.get(url_key(s["play"]), k) != k:
            s["status"] = "same stream as " + pool[owner[url_key(s["play"])]]["name"]
        elif s.get("play") and (s["status"] == "plays" or s["status"].startswith("not answering today")):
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
        json.dump({"generated": now.isoformat(timespec="seconds"), "mode": "full" if full else "re-check", "finder": mark, "by_country": by,
                   "sources": per_source, "web": web.stats, "stations": report, "log": log.lines[-200:]}, f, ensure_ascii=False, indent=0)
    log(f"regional done: {json.dumps(by)}; sources {json.dumps(per_source)}; web {json.dumps(web.stats)}")
    return app


if __name__ == "__main__":
    run([])
