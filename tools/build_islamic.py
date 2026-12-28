"""One-off: what can Apple's public podcast directory give us, and may a web page read it?"""
import json, os, re, sys, time, urllib.parse, collections
import regional as R, podcasts as P
out = {}
def j(u, **h):
    f, st, hd, body, hops = P.get(u, timeout=30, headers=h); return st, hd, json.loads(body)
def t(name, fn):
    try: out[name] = fn()
    except Exception as e: out[name] = repr(e)[:200]
def cors():
    r = []
    for u in ("https://itunes.apple.com/search?media=podcast&entity=podcast&limit=3&country=US&term=quantum+computing", "https://itunes.apple.com/lookup?id=1528594034&country=US&media=podcast&entity=podcastEpisode&limit=5",
              "https://itunes.apple.com/us/rss/toppodcasts/limit=5/genre=1318/json", "https://rss.applemarketingtools.com/api/v2/us/podcasts/top/10/podcasts.json"):
        for o in ("https://telcusub.github.io", "https://example.org"):
            try:
                st, hd, b = j(u, Origin=o); r.append([u[8:60], o, st, hd.get("access-control-allow-origin"), hd.get("vary"), hd.get("cache-control"), hd.get("content-type")])
            except Exception as e: r.append([u[8:60], o, repr(e)[:120]])
    return r
t("cors", cors)
def robots():
    return {h: P.get(f"https://{h}/robots.txt")[3].decode()[:1500] for h in ("itunes.apple.com", "rss.applemarketingtools.com")}
t("robots", robots)
def ep():
    b = j("https://itunes.apple.com/lookup?id=1528594034&country=US&media=podcast&entity=podcastEpisode&limit=200")[2]; return [b["resultCount"], b["results"][0], b["results"][1]]
t("episodes", ep)
def genres():
    b = j("https://itunes.apple.com/WebObjects/MZStoreServices.woa/ws/genres?id=26")[2]; o = {}
    def walk(g):
        for k, v in g.items(): o[k] = v["name"]; walk(v.get("subgenres", {}))
    walk(b); return o
t("genres", genres)
def charts():
    o = {}
    for g in (1318, 1533, 1489, 1321, 1304, 1324):
        b = j(f"https://itunes.apple.com/us/rss/toppodcasts/limit=200/genre={g}/json")[2]; e = b["feed"].get("entry", [])
        o[g] = [len(e)] + [[x["im:name"]["label"], x["im:artist"]["label"], x["id"]["attributes"]["im:id"], x["category"]["attributes"]["label"]] for x in e]; time.sleep(1)
    return o
t("charts", charts)
def terms():
    o = {}
    for q in ("artificial intelligence", "AI news", "machine learning", "tech news", "technology", "future", "futurism", "robotics", "cybersecurity", "software engineering", "programming", "data science", "startups", "venture capital", "space", "physics", "quantum computing", "science news", "geopolitics", "world affairs", "global politics", "economics", "crypto", "biotech", "climate technology", "digital privacy", "gadgets", "cloud computing", "semiconductors", "human evolution", "history of technology"):
        b = j("https://itunes.apple.com/search?" + urllib.parse.urlencode({"media": "podcast", "entity": "podcast", "limit": 200, "country": "US", "lang": "en_us", "term": q}))[2]["results"]
        o[q] = [len(b)] + [[x.get("collectionName"), x.get("artistName"), x.get("collectionId"), x.get("trackCount"), (x.get("releaseDate") or "")[:10], x.get("primaryGenreName"), x.get("collectionExplicitness")] for x in b[:60]]; time.sleep(3.2)
    return o
t("terms", terms)
def chrome():
    P.PAGE = """<!doctype html><script>(async()=>{const out=[];for(const u of ['https://itunes.apple.com/search?media=podcast&entity=podcast&limit=3&country=US&term=robots','https://itunes.apple.com/lookup?id=1528594034&country=US&media=podcast&entity=podcastEpisode&limit=9','https://itunes.apple.com/search?media=podcast&entity=podcast&limit=3&country=US&term=quran','https://itunes.apple.com/us/rss/toppodcasts/limit=5/genre=1318/json']){try{const r=await fetch(u,{referrerPolicy:'no-referrer'});const j=await r.json();out.push([u,'ok '+r.status+' '+(j.resultCount??'')])}catch(e){out.push([u,'fail '+e])}}await fetch('/done',{method:'POST',body:JSON.stringify(out)})})()</script>"""
    U = ["https://itunes.apple.com/search?media=podcast&entity=podcast&limit=3&country=US&term=robots", "https://itunes.apple.com/lookup?id=1528594034&country=US&media=podcast&entity=podcastEpisode&limit=9", "https://itunes.apple.com/search?media=podcast&entity=podcast&limit=3&country=US&term=quran", "https://itunes.apple.com/us/rss/toppodcasts/limit=5/genre=1318/json"]
    s = [{"id": u, "episodes": [{"url": ""}]} for u in U]; P.browser_check(s); return [[x["id"][8:80], x["browser"]] for x in s]
t("chrome", chrome)
for k, v in out.items():
    if k in ("charts", "terms") and isinstance(v, dict):
        for q, rows in v.items(): print("@@" + json.dumps([k, q, rows], ensure_ascii=False))
    else: print("@@" + json.dumps([k, v], ensure_ascii=False))
