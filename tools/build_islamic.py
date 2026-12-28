"""Side branch: run the podcast collector, play one episode of every show in Chrome, print the results. Changes no data."""
import base64, json, os, time, gzip
os.environ["GITHUB_EVENT_NAME"] = ""
import podcasts as P
P.APP_OUT, P.REPORT = "/tmp/app.json", "/tmp/rep.json"
t = time.time(); P.run(); t1 = time.time() - t
a = json.load(open(P.APP_OUT)); r = json.load(open(P.REPORT))
t = time.time(); got = P.browser_check(a["shows"], 330); t2 = time.time() - t
P.PAGE = """<!doctype html><script>(async()=>{const out=[];for(const u of ['https://itunes.apple.com/search?media=podcast&entity=podcastEpisode&limit=25&country=US&term=quantum+computing','https://itunes.apple.com/lookup?id=1050462261&country=US&media=podcast&entity=podcastEpisode&limit=200','https://itunes.apple.com/search?media=podcast&entity=podcast&limit=50&country=US&term=somali']){try{const r=await fetch(u,{referrerPolicy:'no-referrer'});const j=await r.json();out.push([u,j.resultCount+' '+JSON.stringify(j.results[1]).slice(0,900)])}catch(e){out.push([u,'fail '+e])}}await fetch('/done',{method:'POST',body:JSON.stringify(out)})})()</script>"""
api = P.browser_check([{"id": "x", "episodes": [{"url": ""}]}], 30)
b = base64.b64encode(gzip.compress(json.dumps({"app": a, "rep": r, "chrome": got, "api": api, "secs": [t1, t2]}, ensure_ascii=False).encode())).decode()
for i in range(0, len(b), 8000): print("@@%05d %s" % (i // 8000, b[i:i + 8000]))
