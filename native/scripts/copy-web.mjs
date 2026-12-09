// Copies the web app (the repository's own files, unchanged) into native/www, which Capacitor bundles into both apps.
// The web app has no build step, so this is a plain copy. Run it through `npm run sync` (it then runs `cap sync`).
import { cpSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = join(root, 'native', 'www');
const FILES = [
  'index.html', 'app.js', 'boot.js', 'manifest.webmanifest', 'islamic-extra.json',
  'data/islamic.json', 'data/regional.json',
  'vendor', 'icons', 'fonts',
];
// Left out on purpose: sw.js (the app is already on the phone, no offline worker needed), splash/ (the apps
// have their own launch screens), data/report and tools/ (only used by the daily job).

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const f of FILES) {
  const from = join(root, f);
  if (!existsSync(from)) throw new Error(`Missing web file: ${f}`);
  mkdirSync(dirname(join(out, f)), { recursive: true });
  cpSync(from, join(out, f), { recursive: true });
}
console.log(`Copied ${FILES.length} web app items into native/www`);
