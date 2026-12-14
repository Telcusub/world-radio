// Checks that every file the web app loads was copied into native/www, so a file missing from copy-web.mjs fails
// the build instead of showing up as a broken screen on a phone. Run after `npm run web` (the build does this).
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const www = join(dirname(fileURLToPath(import.meta.url)), '..', 'www');
const read = (f) => readFileSync(join(www, f), 'utf8');
// Left out on purpose (see copy-web.mjs): the offline worker, and the launch images only Safari's home-screen icon uses
const notNeeded = (u) => u === 'sw.js' || u.startsWith('splash/');
const local = (u) => !/^[a-z]+:|^\/\/|^#/i.test(u);
const refs = new Set();

const html = read('index.html');
for (const m of html.matchAll(/\b(?:src|href)="([^"]+)"/g)) if (local(m[1])) refs.add(m[1]);
for (const m of html.matchAll(/url\(([^)'"]+)\)/g)) if (local(m[1])) refs.add(m[1]);
for (const js of ['app.js', 'boot.js']) {
  // quoted paths to the app's own files, e.g. fetch('data/islamic.json') or sc.src='vendor/hls-….js'
  for (const m of read(js).matchAll(/['"`]((?:[\w-]+\/)*[\w.-]+\.(?:json|js|woff2|png|webmanifest|txt))['"`]/g)) refs.add(m[1]);
}

const needed = [...new Set([...refs].map((u) => u.split(/[?#]/)[0]))].filter((u) => !notNeeded(u));
const missing = needed.filter((u) => !existsSync(join(www, u)));
if (missing.length) {
  console.error('These files are used by the web app but missing from native/www (add them to scripts/copy-web.mjs):');
  for (const m of missing) console.error('  ' + m);
  process.exit(1);
}
console.log(`native/www has all ${needed.length} files the web app uses`);
