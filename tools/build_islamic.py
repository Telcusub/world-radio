"""Side branch: do Apple's podcast directory answers differ on phones? Device emulation, as in a browser's developer tools. Prints only."""
import http.client, json
UAS = {"iphone": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
       "ipad-desktop": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
       "android": "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36"}
PATHS = ["/search?term=quantum&country=US&media=podcast&entity=podcast&limit=5", "/search?term=quantum&country=US&media=podcast&entity=podcastEpisode&limit=5", "/lookup?id=1050462261&country=US&media=podcast&entity=podcastEpisode&limit=5"]
for n, ua in UAS.items():
    for p in PATHS:
        c = http.client.HTTPSConnection("itunes.apple.com", timeout=30)
        c.request("GET", p, headers={"User-Agent": ua, "Origin": "https://telcusub.github.io", "Accept": "*/*"})
        r = c.getresponse(); b = r.read()
        print("@@", n, p[:60], r.status, "loc=", r.getheader("location"), "cors=", r.getheader("access-control-allow-origin"), r.getheader("content-type"), len(b), b[:60])
