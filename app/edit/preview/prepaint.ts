/**
 * Runs right after the site's own pre-paint script (lib/prepaint.ts) in the editor's live preview, and corrects what
 * that script read from the address, which here is the preview's own (/edit/preview):
 * - the page on show is `?page=` (the editor's choice), not the path;
 * - the flight in never plays, and is never marked as played for the public site;
 * - `data-preview` tells the scene engine that it runs in the preview (lib/descent/engine.js);
 * - `?plain=1` asks for the page without the 3D scene, as the site shows it where WebGL is unavailable.
 */
export const PREVIEW_PREPAINT = `(function () {
  var q = new URLSearchParams(location.search), h = document.documentElement;
  var page = q.get('page');
  h.dataset.preview = '1';
  h.dataset.route = ['about', 'projects', 'experience'].indexOf(page) >= 0 ? page : 'home';
  h.dataset.st = '0';
  delete h.dataset.intro;
  h.dataset.settled = '1';
  if (q.get('plain') === '1') { h.dataset.noscene = '1'; h.dataset.layout = 'flow'; }
})();`;
