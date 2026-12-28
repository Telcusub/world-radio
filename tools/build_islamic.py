"""Side branch: what does one podcast host answer to Chrome here? Prints only, changes no data."""
import json, re, shutil, subprocess, tempfile
for u in ["https://www.buzzsprout.com/2037297/episodes/20330463-the-wish-network-by-lsusr.mp3", "https://www.buzzsprout.com/1162613/episodes/20198197-102-did-we-just-detect-dark-matter-ft-hugh-lippincott.mp3"]:
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
        open(d + "/x.html", "w").write('<audio autoplay muted src="%s"></audio>' % u)
        subprocess.run([shutil.which("google-chrome"), "--headless=new", "--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--user-data-dir=" + d + "/p", "--log-net-log=" + d + "/net.json", "--timeout=9000", "--dump-dom", "file://" + d + "/x.html"], capture_output=True, timeout=60)
        n = open(d + "/net.json", errors="replace").read()
        ids = {m for m in re.findall(r'\{"params":\{[^{}]*"url":"https://[^"]*buzzsprout[^{}]*\}[^{}]*"source":\{"id":(\d+)', n)}
        for line in n.splitlines():
            if any('"id":%s,' % i in line for i in ids) and '"headers":["HTTP' in line: print("@@", re.sub(r"\s+", " ", line)[:900])
