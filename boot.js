/* Runs in <head>, before the page is first drawn, so the saved backlight shows from the very first frame
   (no flash of the default green while the app loads). */
(function () {
  try {
    var v = JSON.parse(localStorage.getItem('wr.light'));
    if (v === 'amber') document.documentElement.setAttribute('data-light', v);
  } catch (e) {}
})();
