/* diag.js - shows load/script errors on screen so a broken deploy explains itself (loaded first on every page). */
(function () {
  var box = null, lines = [];
  function show(msg) {
    if (lines.indexOf(msg) >= 0 || lines.length > 8) return;
    lines.push(msg);
    if (!box) {
      box = document.createElement('pre');
      box.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99999;pointer-events:none;margin:0;padding:10px 14px;max-height:45vh;overflow:auto;background:#7a1010;color:#fff;font:13px/1.4 monospace;white-space:pre-wrap;';
      (document.body || document.documentElement).appendChild(box);
    }
    box.textContent = 'Something failed to load (please send a screenshot of this):\n' + lines.join('\n');
  }
  window.addEventListener('error', function (e) {
    var el = e.target;
    if (el && el !== window && (el.tagName === 'SCRIPT' || el.tagName === 'LINK')) show('NOT LOADED: ' + (el.src || el.href));
    else show('ERROR: ' + e.message + ' (' + String(e.filename || '').split('/').pop() + ':' + e.lineno + ')');
  }, true);
  window.addEventListener('unhandledrejection', function (e) { show('PROMISE: ' + (e.reason && e.reason.message || e.reason)); });
  window.addEventListener('load', function () {
    var need = ['OneShip'];
    if (!window.OneShip) show('config.js did not run: window.OneShip is missing');
    else if (!window.OneShip.Theme || !window.OneShip.I18n) show('Missing modules: ' + (window.OneShip.Theme ? '' : 'Theme ') + (window.OneShip.I18n ? '' : 'I18n'));
  });
})();
