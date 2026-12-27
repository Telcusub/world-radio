// Every colour people can pick must stay readable in all three looks. Run: node tests/colour_test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '../next/colour.js'), 'utf8') + ';({COL,theme,PALETTE,OWN})';
const { COL, theme, PALETTE, OWN } = vm.runInNewContext(src, { obj: (x) => !!x && typeof x === 'object' && !Array.isArray(x), store: { get: (k, d) => d, set() {} } });
const PAGE = { atlas: ['#f2f9fd', '#ffffff', '#eaf5fb', '#eaf6fd'], warm: ['#fbf3ea', '#fffaf4', '#f6e6d5'] }, worst = {}, picks = [...PALETTE, ...Object.values(OWN)];
for (let h = 0; h <= 360; h += 12) for (let s = 0; s <= 1; s += 0.2) for (let b = 0; b <= 1; b += 0.1) picks.push({ h, s, b: Math.min(1, b) });
let n = 0, bad = 0;
for (const look of ['atlas', 'warm', 'pulse']) for (const a of picks) {
  const v = theme(look, a), S = PAGE[look] || ['--bg', '--card', '--soft', '--p1', '--p2'].map((k) => v[k]), low = (c, l = S) => Math.min(...l.map((x) => COL.con(c, x)));
  const c = { 'button text': COL.con(v['--pri'], v['--on']) / 4.5, 'coloured text': low(v['--link']) / 4.5, button: low(v['--pri'], S.slice(0, 2)) / 3 };
  if (look === 'pulse') { c.text = low(v['--ink']) / 7; c['quiet text'] = low(v['--mute']) / 4.5; }
  n++;
  for (const k in c) { const q = look + ' ' + k; worst[q] = Math.min(worst[q] ?? 99, +c[k].toFixed(2)); if (c[k] < 1 && bad++ < 5) console.log('FAIL', look, JSON.stringify(a), k, c[k].toFixed(2)); }
}
console.log(`${n} colour sets, ${bad} failing. Lowest margins (1 = the limit):`, worst);
if (process.argv[2]) console.log(theme('pulse', OWN.pulse));
process.exit(bad ? 1 : 0);
