"""Side branch: test the bigger Tech & AI list. Prints only."""
import base64, gzip, json, os, time
import bi, topics as T
os.environ["GITHUB_EVENT_NAME"] = "schedule"
T.APP_OUT, T.REPORT = "/tmp/topics.json", "/tmp/topics-rep.json"
import shutil; shutil.copy("data/report/topics.json", T.REPORT)
S = bi.all_stations(); t = time.time(); T.run(S); secs = time.time() - t
b = base64.b64encode(gzip.compress(json.dumps({"app": json.load(open(T.APP_OUT)), "rep": json.load(open(T.REPORT)), "secs": secs}, ensure_ascii=False).encode())).decode()
for i in range(0, len(b), 8000): print("@@%05d %s" % (i // 8000, b[i:i + 8000]))
