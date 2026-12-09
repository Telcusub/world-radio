// Draws the source images for the app icons and launch screens, from the same artwork as the web app's icon
// (tools/app_icon_art.py, design C: the amber wave globe). `npx @capacitor/assets generate` then turns them into
// every size iOS and Android need. Run from native/: node scripts/make-images.mjs && npx @capacitor/assets generate
// Needs python3 and Playwright's Chromium.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..', '..'), out = join(here, '..', 'assets');
const THEME = process.argv[2] || 'amber';
const GLOW = { amber: '#ffa33a', green: '#b9ff3d' }[THEME];

// The artwork comes from the Python script, so the native icon can never drift from the web icon.
const art = JSON.parse(execFileSync('python3', ['-I', '-c', `
import json, sys
sys.path.insert(0, ${JSON.stringify(join(root, 'tools'))})
from app_icon_art import svg, icon_globe
full = svg('globe', ${JSON.stringify(THEME)}, 'a')
g = icon_globe(${JSON.stringify(THEME)}, 'f')
i = g.index('</defs>') + len('</defs>')
head, rest = g[:i], g[i:]
bg_end = rest.index('/>') + 2
# Android adaptive icon: the dark background is a separate layer; the globe sits in the round safe zone, as in the web maskable icon
fg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">' + head
      + '<g transform="translate(512 512) scale(.78) translate(-512 -512)">' + rest[bg_end:] + '</g></svg>')
bg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">' + head + rest[:bg_end] + '</svg>'
print(json.dumps({'full': full, 'fg': fg, 'bg': bg}))
`]).toString());

const font = (n) => readFileSync(join(root, 'fonts', n)).toString('base64');
const sized = (s, n) => s.replace('<svg ', `<svg width="${n}" height="${n}" `);

mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
async function shot(name, html, size, transparent = false) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:${transparent ? 'transparent' : '#050506'}">${html}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
  await page.screenshot({ path: join(out, name), omitBackground: transparent, clip: { x: 0, y: 0, width: size, height: size } });
}
await shot('icon-only.png', sized(art.full, 1024), 1024);              // iOS (no transparency allowed) and legacy Android
await shot('icon-foreground.png', sized(art.fg, 1024), 1024, true);    // Android adaptive icon, front layer
await shot('icon-background.png', sized(art.bg, 1024), 1024);          // Android adaptive icon, back layer

// Launch screen: the same layout as the web app's iPhone launch images, on a square the phone crops to fit.
// On a 390 x 844 phone the visible width of a 2732 square is 2732 * 390 / 844 = 1262 px; sizes follow the web version.
await page.setViewportSize({ width: 1024, height: 1024 });
await page.setContent(`<html><body style="margin:0">${sized(art.full, 1024)}</body></html>`);
const iconPng = (await page.screenshot({ clip: { x: 0, y: 0, width: 1024, height: 1024 } })).toString('base64');
const w = 1262, ic = Math.round(w * 0.3);
const splash = `<style>
@font-face{font-family:A;src:url(data:font/woff2;base64,${font('audiowide-latin-400-normal.woff2')})}
@font-face{font-family:M;src:url(data:font/woff2;base64,${font('share-tech-mono-latin-400-normal.woff2')})}
html,body{margin:0;width:2732px;height:2732px;background:radial-gradient(60% 60% at 50% 46%,#151518,#050506 70%)}
body{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${Math.round(w * 0.05)}px}
img{width:${ic}px;height:${ic}px;border-radius:${Math.round(ic * 0.2237)}px;box-shadow:0 20px 60px rgba(0,0,0,.7)}
b{font:400 ${Math.round(w * 0.068)}px A,sans-serif;color:#ff7a1a;letter-spacing:.04em;text-shadow:0 0 26px rgba(255,122,26,.75)}
i{font:normal 400 ${Math.round(w * 0.032)}px M,monospace;letter-spacing:.2em;color:${GLOW};text-shadow:0 0 16px ${GLOW}}
</style><img src="data:image/png;base64,${iconPng}"><b>WORLD RADIO</b><i>TUNING IN…</i>`;
await shot('splash.png', splash, 2732);
await shot('splash-dark.png', splash, 2732);   // the app is always dark, so both launch screens are the same
await browser.close();
console.log('Wrote icon and launch screen sources to native/assets');
