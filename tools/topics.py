#!/usr/bin/env python3
"""The "Tech & AI" list: English-language talk radio about technology, AI, science and how the world is changing.

Stations come from
  tools/topics-seeds.json   stations picked by hand (stream address, or the page its player is on)
  Radio Browser             the app's directory: English stations whose tags or name fit, music stations left out
Every stream is test-played before it is listed. A station that stops answering stays listed for KEEP_DAYS.

Writes data/topics.json (what the app loads) and data/report/topics.json (everything considered, and why).
Manners are those of tools/regional.py: robots.txt obeyed, honest user agent, slow page fetching.
"""
import concurrent.futures as cf, datetime, json, os, re, time, urllib.parse
import regional as R

APP_OUT = os.path.join(R.ROOT, "data", "topics.json")
REPORT = os.path.join(R.ROOT, "data", "report", "topics.json")
SEEDS = os.path.join(R.ROOT, "tools", "topics-seeds.json")
KEEP_DAYS = 7
EN_CC = {"US", "GB", "AU", "CA", "IE", "NZ"}

TOPIC = re.compile(r"\b(?:tech|technology|technologies|science|sciences|scientific|a\.?i\.?|artificial intelligence|machine learning|innovations?|"
                   r"future|futures|futurism|computers?|computing|software|linux|open source|hack(?:er|ers|ing)|cyber\w*|infosec|startups?|space|nasa|astronomy|"
                   r"robot\w*|crypto\w*|blockchain|bitcoin|engineering|gadgets?|developers?|podcasts?)\b", re.I)
TALK = re.compile(r"\b(?:news|talk|public radio|current affairs|world service|world news|international|business|finance|documentar\w*|information|speech|npr|bbc|discussion)\b", re.I)


def is_english(s):
    langs = [x.strip().lower() for x in re.split(r"[,;/]", s.get("language") or "") if x.strip()]
    if langs:
        return all("english" in x for x in langs)
    return (s.get("countrycode") or "").upper() in EN_CC


def brief(s):
    return {"n": (s.get("name") or "").strip()[:70], "c": (s.get("countrycode") or "").upper(), "l": s.get("language") or "", "t": (s.get("tags") or "")[:140],
            "u": (s.get("url_resolved") or s.get("url") or "")[:200], "h": (s.get("homepage") or "")[:80], "k": s.get("clickcount") or 0, "id": s.get("stationuuid")}


def script_streams(web, url):
    """Stream addresses on a page, or in that site's own scripts when the player is built by JavaScript."""
    page = web.page(url)
    if not page:
        return []
    found = R.stream_links(page, url)
    if found:
        return found
    host = urllib.parse.urlparse(url).netloc
    srcs = [urllib.parse.urljoin(url, x) for x in re.findall(r"""<(?:script|link)[^>]+(?:src|href)=["']([^"']+\.m?js[^"']*)["']""", page)]
    for u in [x for x in dict.fromkeys(srcs) if urllib.parse.urlparse(x).netloc == host][:12]:
        if web.time_left() < 20 or not web.allowed(u)[0]:
            continue
        try:
            body = web.raw(u, n=2_500_000)[3].decode("utf-8", "ignore")
        except Exception:
            continue
        found += R.stream_links(body, url)
    return list(dict.fromkeys(found))[:8]


def run(directory):
    now = datetime.datetime.now(datetime.timezone.utc)
    web = R.Web(time.time() + 150)
    topical, talk = [], []
    for s in directory or []:
        if not is_english(s):
            continue
        txt = " ".join([s.get("name") or "", s.get("tags") or ""])
        if TOPIC.search(txt):
            topical.append(brief(s))
        elif TALK.search(txt):
            talk.append(brief(s))
    topical.sort(key=lambda x: -x["k"])
    talk.sort(key=lambda x: -x["k"])
    seeds = R.load_json(SEEDS, [])
    tester, out = R.Tester(web), []

    def one(c):
        streams = list(c.get("streams", []))
        for p in c.get("pages", []):
            streams += script_streams(web, p)
        tried = []
        for u in dict.fromkeys(streams):
            ok, info = tester.best(u)
            if ok and info.get("https"):
                return dict(c, play=info["play"], codec=info.get("codec"), bitrate=info.get("bitrate"), hls=info.get("hls", 0))
            tried.append([u[:120], info.get("why")])
        return dict(c, tried=tried[:6])
    with cf.ThreadPoolExecutor(6) as ex:
        out = list(ex.map(one, seeds))
    with open(REPORT, "w", encoding="utf-8") as f:
        json.dump({"generated": now.isoformat(timespec="seconds"), "seeds": out, "topical": topical[:700], "talk": talk[:400],
                   "counts": [len(topical), len(talk)]}, f, ensure_ascii=False, indent=0)
    print("topics:", len(topical), "topical,", len(talk), "talk;", sum(1 for s in out if s.get("play")), "of", len(out), "seeds play")


if __name__ == "__main__":
    run([])
