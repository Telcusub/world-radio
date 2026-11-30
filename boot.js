/* Runs in <head>, before the page is first drawn, so the saved backlight shows from the very first frame
   (no flash of the default green while the app loads). */
(function () {
  try {
    var r = document.documentElement, v = JSON.parse(localStorage.getItem('wr.light'));
    if (v === 'amber') r.setAttribute('data-light', 'amber');
    else if (v === 'custom') {
      var t = JSON.parse(localStorage.getItem('wr.tintVars'));
      if (t && t['--lcd-bg']) {
        r.setAttribute('data-light', 'custom');
        for (var k in t) if (/^--[a-z-]+$/.test(k) && typeof t[k] === 'string') r.style.setProperty(k, t[k]);
      }
    }
  } catch (e) {}
})();
