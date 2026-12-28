#!/usr/bin/env python3
"""tools/places.py: counting stations per country, language and genre"""
import json, os, sys, tempfile
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tools"))
import places as P

FAIL = []
def check(name, ok, detail=""):
    print("PASS" if ok else "FAIL", name, "" if ok else detail)
    if not ok: FAIL.append(name)

s = lambda url, cc="KE", lang="swahili", tags="news", name="A": {"url": url, "countrycode": cc, "language": lang, "tags": tags, "name": name}
r = P.count([s("https://a.test/1"), s("http://a.test/1/"), s("http://a.test/2", "ke", "Swahili, english"), s("https://a.test/3", "", "", ""), s("ftp://x"), s("https://a.test/4", name=" "), {"name": "no url"}, s("https://a.test/5", "KEN")], [s("https://b.test/9", "SO", "somali")])
check("one stream listed twice counts once, secure ones counted apart", r["cc"]["KE"] == [2, 1], r["cc"])
check("our own extra stations count too, odd codes do not", r["cc"]["SO"] == [1, 1] and set(r["cc"]) == {"KE", "SO"}, r["cc"])
check("languages in any case, several per station, rare ones left out", r["lang"] == {"swahili": [3, 2]}, r["lang"])
check("rare genres left out", r["tag"] == {}, r["tag"])
P.OUT = os.path.join(tempfile.mkdtemp(), "p.json"); P.run([s(f"https://a.test/{i}") for i in range(50)]); check("half a directory changes nothing", not os.path.exists(P.OUT)); P.run(None); check("no directory changes nothing", not os.path.exists(P.OUT))
P.run([s(f"https://a.test/{i}") for i in range(20001)]); j = json.load(open(P.OUT)); check("a full one is written", j["cc"]["KE"] == [20001, 20001] and j["tag"]["news"][0] == 20001)
print("ALL PASSED" if not FAIL else "FAILED", FAIL); sys.exit(bool(FAIL))
