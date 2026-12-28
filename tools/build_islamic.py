"""Side branch: use the live app like a person would, in a real Chrome, with the real directory. Prints only."""
import subprocess, sys, base64, json
subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--break-system-packages", "playwright", "pillow"], check=True)
import site; sys.path.append(site.getusersitepackages())
from playwright.sync_api import sync_playwright
U = "https://telcusub.github.io/world-radio/"
def say(*a): print("@@", *[str(x)[:900] for x in a], flush=True)
shots = {}
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", args=["--autoplay-policy=no-user-gesture-required"])
    c = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=1.5); pg = c.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.add_init_script("const _p=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.__au=this;return _p.apply(this,arguments)}")
    def shot(n): shots[n] = base64.b64encode(pg.screenshot(type="jpeg", quality=62)).decode()
    pg.goto(U + "next/?look=1"); pg.wait_for_timeout(6000); say("home", pg.locator(".tiles.cc .every").inner_text(), "stations ready", pg.evaluate("homeList.length")); shot("home")
    pg.locator(".tiles.cc .every").click(); pg.wait_for_timeout(1500); say("cards", pg.locator("#brw .cty").count()); shot("countries")
    pg.locator('.chip[data-v="Africa"]').click(); pg.wait_for_timeout(1500); shot("africa")
    for cc in ("ET", "EG", "SO", "UG", "IN"):
        pg.evaluate("c=>{U.brQ='';U.brR='';go('countries')}", cc); pg.wait_for_timeout(600)
        pg.locator(f'.cty:has(.pin[data-v="{cc}"]) .hit').last.click(); pg.wait_for_timeout(3500)
        for _ in range(12):
            if pg.evaluate("found.done||found.list.length>200"): break
            pg.evaluate("more()"); pg.wait_for_timeout(1200)
        n, t, says = pg.evaluate("[found.list.length,document.querySelector('#rh h1').textContent,(OPT.cc.find(x=>x[0]===F.cc)||[])[2]]")
        pg.evaluate("play(found.list[0],found.list,0)"); pg.wait_for_timeout(9000); say(t, "listed", n, "flag says", says, "plays:", pg.evaluate("[P.k,P.cur&&P.cur.name,__au.currentTime]"))
        if cc == "ET": shot("ethiopia")
    pg.evaluate("U.brQ='';go('languages')"); pg.wait_for_timeout(900); say("languages", pg.locator("#brw .lng").count()); shot("languages")
    pg.evaluate("go('genres')"); pg.wait_for_timeout(500); pg.evaluate("location.hash='genres'"); pg.wait_for_timeout(700); say("genres", pg.locator("#brw .chip").count()); shot("genres")
    pg.evaluate("__au.pause()"); say("errors", errs[:6])
    r = pg.evaluate("""async()=>{const L=namedAll(tech()).slice(),out=[];const one=async s=>{const a=new Audio();a.muted=true;let r;const hls=s.hls||/m3u8/.test(s.url);
      if(hls&&!a.canPlayType('application/vnd.apple.mpegurl')){return[s.name,'hls']}
      try{a.src=s.url;await Promise.race([a.play(),new Promise((_,n)=>setTimeout(()=>n(new Error('timeout')),20000))]);const t0=Date.now();while(a.currentTime<1&&Date.now()-t0<12000)await new Promise(r=>setTimeout(r,200));r=a.currentTime>=1?'plays':'silent'}catch(e){r='fails '+(a.error?a.error.code:e.message)}a.pause();a.removeAttribute('src');a.load();return[s.name,r]};
      await Promise.all(Array.from({length:8},async()=>{while(L.length)out.push(await one(L.shift()))}));return out}""")
    import collections; say("talk stations", collections.Counter(x[1] for x in r)); say("not playing", [x for x in r if x[1] not in ("plays", "hls")]); say("hls", [x[0] for x in r if x[1] == "hls"])
    hs = [x[0] for x in r if x[1] == "hls"]
    for n in hs:
        pg.evaluate("n=>{const a=namedAll(tech()),i=a.findIndex(s=>s.name===n);play(a[i],a,i)}", n); pg.wait_for_timeout(7000); say("  hls in the player", n, pg.evaluate("[P.k,P.cur.name,Math.round(__au.currentTime)]"))
    b.close()
for n, s in shots.items():
    for i in range(0, len(s), 8000): print("##%s %04d %s" % (n, i // 8000, s[i:i + 8000]))
