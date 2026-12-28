"""Side branch: run the podcast collector, play one episode of every show in Chrome, print the results. Changes no data."""
import base64, json, os, time, gzip, subprocess, tempfile, shutil, re
os.environ["GITHUB_EVENT_NAME"] = ""
import podcasts as P
P.APP_OUT, P.REPORT = "/tmp/app.json", "/tmp/rep.json"
t = time.time(); P.run(); t1 = time.time() - t
a = json.load(open(P.APP_OUT)); r = json.load(open(P.REPORT))
t = time.time(); got = P.browser_check(a["shows"], 330); t2 = time.time() - t
# why does one host fail in this Chrome? Chrome's own network log says what the server answered
bad = [s["episodes"][0]["url"] for s in a["shows"] if got.get(s["id"]) != "plays"][:3]
why = []
for u in bad:
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
        open(d + "/x.html", "w").write('<audio autoplay muted src="%s"></audio>' % u.replace('"', "%22"))
        subprocess.run([shutil.which("google-chrome"), "--headless=new", "--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--user-data-dir=" + d + "/p", "--log-net-log=" + d + "/net.json", "--timeout=9000", "--dump-dom", "file://" + d + "/x.html"], capture_output=True, timeout=60)
        n = open(d + "/net.json", errors="replace").read()
        why.append([u, re.findall(r'"headers":\["(HTTP/[^\]]{0,900})', n)[:6]])
b = base64.b64encode(gzip.compress(json.dumps({"app": a, "rep": r, "chrome": got, "why": why, "secs": [t1, t2]}, ensure_ascii=False).encode())).decode()
for i in range(0, len(b), 8000): print("@@%05d %s" % (i // 8000, b[i:i + 8000]))
