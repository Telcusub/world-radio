// Shared set-up for the web app tests.
// Everything outside this site is faked, so the tests never depend on the live station directory or a radio
// station being on air: the Radio Browser API answers with the stations below, and every stream plays a short tone.
const { test: base, expect } = require('@playwright/test');

const STATIONS = [
  { stationuuid: '11111111-1111-4111-8111-111111111111', name: 'Alpha FM', url: 'https://stream.test/alpha', countrycode: 'SO', country: 'Somalia', language: 'somali', tags: 'news,talk', codec: 'MP3', bitrate: 128, geo_long: 45.3 },
  { stationuuid: '22222222-2222-4222-8222-222222222222', name: 'Bravo Radio', url: 'https://stream.test/bravo', countrycode: 'KE', country: 'Kenya', language: 'swahili', tags: 'pop', codec: 'AAC', bitrate: 64 },
  { stationuuid: '33333333-3333-4333-8333-333333333333', name: 'Charlie Jazz', url: 'https://stream.test/charlie', countrycode: 'US', country: 'United States', language: 'english', tags: 'jazz', codec: 'MP3', bitrate: 192 },
  { stationuuid: '44444444-4444-4444-8444-444444444444', name: 'Delta Quran', url: 'https://stream.test/delta', countrycode: 'SA', country: 'Saudi Arabia', language: 'arabic', tags: 'quran,islam', codec: 'MP3', bitrate: 96 },
  { stationuuid: '55555555-5555-4555-8555-555555555555', name: 'Echo Talk', url: 'https://stream.test/echo', countrycode: 'GB', country: 'United Kingdom', language: 'english', tags: 'talk', codec: 'MP3', bitrate: 128 },
].map((s) => ({ ...s, url_resolved: s.url, favicon: '', homepage: '', hls: 0, clickcount: 100, votes: 1 }));

// 20 seconds of a quiet 440 Hz tone as an 8 kHz, 8-bit WAV: enough for the player to report "Live".
function toneWav(seconds = 20, rate = 8000) {
  const n = seconds * rate, b = Buffer.alloc(44 + n);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) b[44 + i] = 128 + Math.round(6 * Math.sin((2 * Math.PI * 440 * i) / rate));
  return b;
}
const WAV = toneWav();

function api(url) {
  const u = new URL(url), p = u.pathname.replace(/^\/json\//, ''), q = u.searchParams;
  if (p === 'servers') return [{ name: 'de1.api.radio-browser.info' }];
  if (p === 'stats') return { stations: 50000, countries: 200, languages: 400 };
  if (p.startsWith('countries')) return [{ name: 'Somalia', iso_3166_1: 'SO', stationcount: 1 }, { name: 'Kenya', iso_3166_1: 'KE', stationcount: 1 }, { name: 'United States', iso_3166_1: 'US', stationcount: 1 }];
  if (p.startsWith('languages')) return [{ name: 'english', stationcount: 10 }, { name: 'somali', stationcount: 5 }];
  if (p.startsWith('tags')) return [{ name: 'news', stationcount: 10 }, { name: 'jazz', stationcount: 5 }];
  if (p.startsWith('url/')) return { ok: true };
  if (p === 'stations/search') {
    if (Number(q.get('offset') || 0) > 0) return [];
    let r = STATIONS;
    if (q.get('name')) r = r.filter((s) => s.name.toLowerCase().includes(q.get('name').toLowerCase()));
    if (q.get('countrycode')) r = r.filter((s) => s.countrycode === q.get('countrycode'));
    if (q.get('tag')) r = r.filter((s) => s.tags.includes(q.get('tag')));
    if (q.get('language')) r = r.filter((s) => s.language === q.get('language'));
    return r;
  }
  return [];
}

const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const site = new URL(baseURL).origin;
    // Anything else outside this site (station logos, websites) is refused, as if offline.
    await page.route((u) => u.origin !== site, (r) => r.abort());
    await page.route(/radio-browser\.info\/json\//, (r) => r.fulfill({ json: api(r.request().url()), headers: { 'access-control-allow-origin': '*' } }));
    await page.route(/^https:\/\/stream\.test\//, (r) => r.fulfill({ body: WAV, contentType: 'audio/wav', headers: { 'access-control-allow-origin': '*' } }));
    page.errors = errors;
    await use(page);
    expect(errors, 'no script errors on the page').toEqual([]);
  },
});

// Opens the app on a given screen, after a clean start.
async function open(page, hash = '') {
  await page.goto('index.html' + (hash ? '#' + hash : ''));
  await expect(page.locator('#nStatus .t')).not.toHaveText('');
}
const status = (page) => page.locator('#nStatus .t');

module.exports = { test, expect, STATIONS, open, status };
