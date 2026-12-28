#!/usr/bin/env python3
"""How many stations each country, language and genre has, so the app can show them all at once, even offline.

Two numbers for each: every station, and those with a secure (https) address, which are the ones a web app can play.
The same stream listed twice counts once. Writes data/places.json: {"cc": {"KE": [all, secure]}, "lang": ..., "tag": ...}
"""
import collections, datetime, json, os, re
import regional as R

OUT = os.path.join(R.ROOT, "data", "places.json")
TAGS = 900                                   # the most used genres; the rest are one-off words


def words(text):
    return {re.sub(r"\s+", " ", w).strip().lower() for w in (text or "").split(",")} - {""}


def count(stations, extra=()):
    seen, tables = {"cc": set(), "lang": set(), "tag": set()}, {k: collections.defaultdict(lambda: [0, 0]) for k in ("cc", "lang", "tag")}
    for s in list(stations) + list(extra):
        url = (s.get("url_resolved") or s.get("url") or "").strip()
        cc = (s.get("countrycode") or "").strip().upper()
        if not re.match(r"https?://", url, re.I) or not (s.get("name") or "").strip():
            continue
        key, safe = R.url_key(url), url.lower().startswith("https://")
        for kind, values in (("cc", {cc} if re.fullmatch(r"[A-Z]{2}", cc) else ()), ("lang", words(s.get("language"))), ("tag", words(s.get("tags")))):
            for v in values:
                n = tables[kind][v]
                for i, ok in enumerate((True, safe)):
                    if ok and (v, key, i) not in seen[kind]:
                        seen[kind].add((v, key, i))
                        n[i] += 1
    top = lambda t, least, most: dict(sorted(((k, n) for k, n in t.items() if n[0] >= least and len(k) < 30), key=lambda x: (-x[1][0], x[0]))[:most])
    return {"cc": top(tables["cc"], 1, 300), "lang": top(tables["lang"], 2, 500), "tag": top(tables["tag"], 5, TAGS)}


def run(stations, extra=()):
    if not stations or len(stations) < 20000:          # half a directory would show wrong numbers: keep yesterday's
        print("places: directory incomplete, keeping the last counts")
        return
    out = {"generated": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"), **count(stations, extra)}
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print("places:", {k: len(out[k]) for k in ("cc", "lang", "tag")})
