"""Side branch: use the live app like a person would, in a real Chrome, with the real podcast directory. Prints only."""
import subprocess, sys, base64, json
subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--break-system-packages", "playwright", "pillow"], check=True)
import site; sys.path.append(site.getusersitepackages())
from playwright.sync_api import sync_playwright
U = "https://telcusub.github.io/world-radio/"
def say(*a): print("@@", *[str(x)[:600] for x in a])
shots = {}
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", args=["--autoplay-policy=no-user-gesture-required"])
    c = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=1.5); pg = c.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text[:200]) if m.type == "error" else None)
    pg.add_init_script("const _p=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.__au=this;return _p.apply(this,arguments)}")
    def shot(n): shots[n] = base64.b64encode(pg.screenshot(type="jpeg", quality=62)).decode()
    pg.goto(U + "next/?look=2#podcasts"); pg.wait_for_timeout(5000); say("new", pg.locator("#main .count").first.inner_text(), pg.locator("#main .row").count()); shot("new")
    pg.locator('.chip[data-v="browse"]').click(); pg.wait_for_timeout(3000); say("covers loaded", pg.evaluate("[...document.querySelectorAll('.shc img')].filter(i=>i.complete&&i.naturalWidth).length"), "cards", pg.locator(".shc").count()); shot("shows")
    pg.fill('[data-sb="pods"] input', "ancient history"); pg.wait_for_timeout(5000); say("search", pg.locator("#shows .shc b").all_inner_texts()[:12], "of", pg.locator("#shows .shc").count(), "episodes", pg.locator("#shows .row").count()); shot("search")
    pg.locator("#shows .shc .hit").first.click(); pg.wait_for_timeout(4000); say("show", pg.locator(".shh h1").inner_text(), pg.locator("#eps .count").first.inner_text(), pg.locator("#eps .row b").all_inner_texts()[:3]); shot("show")
    pg.locator("[data-a=playnew]").click(); pg.wait_for_timeout(9000); say("plays", pg.evaluate("[P.k,__au.currentTime,__au.paused,__au.src.slice(0,120)]")); shot("playing")
    for q in ():
        pg.evaluate("q=>{U.podTab='browse';U.podQ=q;go('podcasts')}", q); pg.wait_for_timeout(5000); say(q, pg.locator("#shows .shc b").all_inner_texts()[:8])
        if pg.locator("#shows .row .hit").count(): pg.locator("#shows .row .hit").first.click(); pg.wait_for_timeout(9000); say("  episode", pg.evaluate("[P.k,__au.currentTime,__au.src.slice(0,120)]"))
    say("errors", errs[:8]); c.close()
    c = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1); pg = c.new_page(); pg.goto(U); pg.add_init_script("const _p=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.__au=this;return _p.apply(this,arguments)}"); pg.reload(); pg.wait_for_timeout(5000); pg.locator('[data-v="favs"]').first.click(); pg.wait_for_timeout(500); pg.locator('#flists .chip:has-text("Tech")').click(); pg.wait_for_timeout(600); say("first app strip", pg.locator("#podRow .pcard .btm small:first-child").all_inner_texts()); shot("first")
    pg.locator("#podAll").click(); pg.wait_for_timeout(800); say("first app list", pg.locator("#list .st").count()); shot("firstlist"); pg.locator("#list .st .hit").nth(3).click(); pg.wait_for_timeout(9000); say("first app plays", pg.evaluate("[__au.currentTime,__au.paused,__au.src.slice(0,100)]")); b.close()
for n, s in shots.items():
    for i in range(0, len(s), 8000): print("##%s %04d %s" % (n, i // 8000, s[i:i + 8000]))
