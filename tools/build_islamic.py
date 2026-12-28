"""Side branch: count stations per place, and test the bigger Tech & AI list. Prints only."""
import base64, gzip, json, os, time, shutil
import bi, topics as T, places as P
os.environ["GITHUB_EVENT_NAME"] = "schedule"
T.APP_OUT, T.REPORT, P.OUT = "/tmp/topics.json", "/tmp/topics-rep.json", "/tmp/places.json"
shutil.copy("data/report/topics.json", T.REPORT)
S = bi.all_stations(); T.run(S)
t = time.time(); P.run(S, json.load(open("data/regional.json"))["stations"]); secs = time.time() - t
b = base64.b64encode(gzip.compress(json.dumps({"app": json.load(open(T.APP_OUT)), "rep": json.load(open(T.REPORT)), "places": json.load(open(P.OUT)), "secs": secs}, ensure_ascii=False).encode())).decode()
for i in range(0, len(b), 8000): print("@@%05d %s" % (i // 8000, b[i:i + 8000]))
