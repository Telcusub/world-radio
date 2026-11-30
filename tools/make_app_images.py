"""Builds the app icon and the iPhone launch screens from tools/app_icon_art.py (design C, the wave globe).
Run: python3 tools/make_app_images.py [amber|green]   (needs Playwright + Chrome; output goes to icons/ and splash/)"""
import asyncio, os, sys, base64
sys.path.insert(0, os.path.dirname(__file__))
from app_icon_art import svg, icon_globe, body
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
THEME = sys.argv[1] if len(sys.argv) > 1 else 'amber'
GLOW = {'amber': '#ffa33a', 'green': '#b9ff3d'}[THEME]
# iPhone screens in portrait: CSS width, height, pixel ratio (one launch image each, iPhone SE to iPhone 17 Pro Max)
IPHONES = [(320, 568, 2), (375, 667, 2), (414, 736, 3), (375, 812, 3), (414, 896, 2), (414, 896, 3), (390, 844, 3),
           (428, 926, 3), (393, 852, 3), (430, 932, 3), (402, 874, 3), (420, 912, 3), (440, 956, 3)]
def maskable_svg():
    # Android crops icons to a circle or squircle: keep everything inside the central 80 % safe zone
    s = icon_globe(THEME, 'm')
    i = s.index('</defs>') + len('</defs>')
    head, rest = s[:i], s[i:]
    bg_end = rest.index('/>') + 2                      # the full-bleed background stays full size
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">' + head + rest[:bg_end]
            + '<g transform="translate(512 512) scale(.78) translate(-512 -512)">' + rest[bg_end:] + '</g></svg>')
def font(name):
    with open(os.path.join(ROOT, 'fonts', name), 'rb') as f: return base64.b64encode(f.read()).decode()
async def main():
    os.makedirs(os.path.join(ROOT, 'icons'), exist_ok=True); os.makedirs(os.path.join(ROOT, 'splash'), exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width': 512, 'height': 512})
        jobs = [('icon-512.png', 512, svg('globe', THEME, 'a', 512)), ('icon-192.png', 192, svg('globe', THEME, 'b', 192)),
                ('apple-touch-icon.png', 180, svg('globe', THEME, 'c', 180)), ('icon-32.png', 32, svg('globe', THEME, 'd', 32)),
                ('maskable-512.png', 512, maskable_svg().replace('<svg ', '<svg width="512" height="512" ', 1))]
        for name, size, s in jobs:
            await pg.set_viewport_size({'width': size, 'height': size})
            await pg.set_content(f'<html><body style="margin:0;background:#050506">{s}</body></html>'); await pg.wait_for_timeout(120)
            await pg.screenshot(path=os.path.join(ROOT, 'icons', name), clip={'x': 0, 'y': 0, 'width': size, 'height': size}, omit_background=False)
        icon64 = base64.b64encode(open(os.path.join(ROOT, 'icons', 'icon-512.png'), 'rb').read()).decode()
        aw, sm = font('audiowide-latin-400-normal.woff2'), font('share-tech-mono-latin-400-normal.woff2')
        for w, h, d in IPHONES:
            ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=d); sp = await ctx.new_page()
            ic = round(w * 0.3)
            await sp.set_content(f'''<html><head><style>
@font-face{{font-family:A;src:url(data:font/woff2;base64,{aw})}}@font-face{{font-family:M;src:url(data:font/woff2;base64,{sm})}}
html,body{{margin:0;height:100%;background:radial-gradient(120% 60% at 50% 42%,#151518,#050506 70%)}}
body{{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:{round(w*.05)}px}}
img{{width:{ic}px;height:{ic}px;border-radius:{round(ic*.2237)}px;box-shadow:0 10px 30px rgba(0,0,0,.7)}}
b{{font:400 {round(w*.068)}px A,sans-serif;color:#ff7a1a;letter-spacing:.04em;text-shadow:0 0 12px rgba(255,122,26,.75)}}
i{{font:normal 400 {round(w*.032)}px M,monospace;letter-spacing:.2em;color:{GLOW};text-shadow:0 0 8px {GLOW}}}
</style></head><body><img src="data:image/png;base64,{icon64}"><b>WORLD RADIO</b><i>TUNING IN…</i></body></html>''')
            await sp.evaluate('document.fonts.ready'); await sp.wait_for_timeout(150)
            await sp.screenshot(path=os.path.join(ROOT, 'splash', f'iphone-{w}x{h}@{d}x.png')); await ctx.close()
        await b.close()
    # 256-colour palette PNGs: visually identical here (dark background, soft glow) and about 6x smaller
    from PIL import Image
    for folder in ('splash', 'icons'):
        for n in os.listdir(os.path.join(ROOT, folder)):
            f = os.path.join(ROOT, folder, n)
            if n.endswith('.png') and n != 'icon-32.png':
                Image.open(f).convert('RGB').quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG).save(f, 'PNG', optimize=True)
    print('\n'.join(f'<link rel="apple-touch-startup-image" media="(device-width: {w}px) and (device-height: {h}px) and (-webkit-device-pixel-ratio: {d}) and (orientation: portrait)" href="splash/iphone-{w}x{h}@{d}x.png">' for w, h, d in IPHONES))
asyncio.run(main())
