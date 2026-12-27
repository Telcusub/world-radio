/* Runs in <head>, before the page is first drawn, so the chosen look, colour and icon are there from the very first frame (no colour flash). */
(function () {
  var L = { atlas: '#eaf6fd', warm: '#fbf3ea', pulse: '#080e1a' }, n = { 1: 'atlas', 2: 'warm', 3: 'pulse' }, r = document.documentElement, d = document, v = null, a = null, i = null, k;
  var get = function (x) { try { return JSON.parse(localStorage.getItem('wr.' + x)); } catch (e) { return null; } };
  try {
    var m = /[?&]look=(\w+)/.exec(location.search);
    v = m && (n[m[1]] || m[1]);
    if (m) { if (L[v]) localStorage.setItem('wr.look', JSON.stringify(v)); history.replaceState(null, '', location.pathname + location.hash); }   // a link chooses once; after that, Settings decides
  } catch (e) {}
  if (!L[v]) v = get('look');
  if (!L[v]) v = 'pulse';
  r.setAttribute('data-look', v);
  a = get('accVars'); a = a && a[v];
  var ok = !!a && typeof a === 'object';
  for (k in ok ? a : {}) if (!/^--[a-z0-9]+$/.test(k) || !/^#[0-9a-f]{6}$/.test(a[k])) ok = false;
  if (ok) for (k in a) r.style.setProperty(k, a[k]);
  var t = d.querySelector('meta[name=theme-color]'); if (t) t.content = (ok && a['--bg2']) || L[v];
  i = get('icon');
  if (/^(signal|sky|sunrise|paper|wave|bars)$/.test(i)) {   // the phone reads these when the app is added to the home screen
    d.querySelector('link[rel=manifest]').href = 'manifest-' + i + '.webmanifest';
    d.querySelector('link[rel=apple-touch-icon]').href = 'icons/' + i + '-180.png';
    d.querySelector('link[rel=icon]').href = 'icons/' + i + '-192.png';
  }
})();
