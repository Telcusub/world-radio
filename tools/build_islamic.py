"""Side branch: what does the station directory hold for the app's shorter lists? Prints only, changes no data."""
import base64, collections, gzip, json, re, urllib.request
import bi
class T: pass
EN_CC = {"US", "GB", "AU", "CA", "IE", "NZ"}


def is_english(s):
    langs = [x.strip().lower() for x in re.split(r"[,;/]", s.get("language") or "") if x.strip()]
    if langs:
        return all("english" in x for x in langs)
    return (s.get("countrycode") or "").upper() in EN_CC


def brief(s):
    return {"n": (s.get("name") or "").strip()[:70], "c": (s.get("countrycode") or "").upper(), "l": s.get("language") or "", "t": (s.get("tags") or "")[:140],
            "u": (s.get("url_resolved") or s.get("url") or "")[:200], "h": (s.get("homepage") or "")[:80], "k": s.get("clickcount") or 0, "id": s.get("stationuuid")}
T.is_english, T.brief = is_english, brief
S = bi.all_stations() or []
https = lambda s: (s.get("url_resolved") or s.get("url") or "").lower().startswith("https://")
rx = re.compile(r"news|talk|public radio|\bnpr\b|technolog|\btech\b|science|business|politic|education|cultur|current affairs|ideas|documentar|space|econom|financ|lecture|spoken|speech|comput|cyber|startup", re.I)
en = [s for s in S if T.is_english(s) and rx.search((s.get("tags") or "") + " " + (s.get("name") or ""))]
en.sort(key=lambda s: -(s.get("clickcount") or 0))
nas = re.compile(r"nash?eed|anash?e?ed|anachid|nasyid|qasid|qaswida|kaswida|madih|ilahi|أناشيد|اناشيد|نشيد|انشاد|إنشاد|مدائح|mosque|masj[ie]d|mesjid|\bcami\b|مسجد|\bjami[ae]?\b|haram(?:ain)?\b|makk?ah|mecca|madinah?\b|cuisine", re.I)
isl = [s for s in S if nas.search((s.get("tags") or "") + " " + (s.get("name") or ""))]
cat = lambda s: [T.brief(s), https(s), s.get("lastcheckok"), s.get("bitrate"), s.get("codec")]
get = lambda p: json.loads(urllib.request.urlopen(urllib.request.Request("https://de1.api.radio-browser.info/json/" + p, headers={"User-Agent": bi.UA if hasattr(bi, "UA") else "WorldRadio/1.0"}), timeout=60).read())
out = {"n": len(S), "en": [cat(s) for s in en[:900]], "en_n": len(en), "isl": [cat(s) for s in isl[:900]],
       "countries": get("countries?hidebroken=true"), "langs": get("languages?order=stationcount&reverse=true&hidebroken=true&limit=700"), "tags": get("tags?order=stationcount&reverse=true&hidebroken=true&limit=600")}
b = base64.b64encode(gzip.compress(json.dumps(out, ensure_ascii=False).encode())).decode()
for i in range(0, len(b), 8000): print("@@%05d %s" % (i // 8000, b[i:i + 8000]))
