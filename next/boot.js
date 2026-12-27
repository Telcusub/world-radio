/* Runs in <head>, before the page is first drawn, so the chosen look shows from the very first frame (no colour flash). */
(function () {
  var L = { atlas: '#eaf6fd', warm: '#fbf3ea', pulse: '#070a1c' }, n = { 1: 'atlas', 2: 'warm', 3: 'pulse' }, v = null;
  try {
    var m = /[?&]look=(\w+)/.exec(location.search);
    v = m && (n[m[1]] || m[1]);
    if (m) { if (L[v]) localStorage.setItem('wr.look', JSON.stringify(v)); history.replaceState(null, '', location.pathname + location.hash); }   // a link chooses once; after that, Settings decides
    if (!L[v]) v = JSON.parse(localStorage.getItem('wr.look'));
  } catch (e) {}
  if (!L[v]) v = 'pulse';
  document.documentElement.setAttribute('data-look', v);
  var t = document.querySelector('meta[name=theme-color]'); if (t) t.content = L[v];
})();
