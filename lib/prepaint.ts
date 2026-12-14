/**
 * Runs before the page's first paint, as an inline script at the top of the site layout. It reads the address
 * and the screen and records on <html> what the stylesheet needs to draw the right first frame: which page is
 * showing (data-route), whether the flight in will play (data-intro or data-settled), and which of the two
 * layouts applies (data-layout). The scene engine takes over these attributes once it has loaded.
 *
 * Kept as a string because it must run before React does. The intro key matches lib/descent/kit/core.js, and
 * the failure key components/site/Scene.tsx (a load that follows a failed start has no flight in to wait for).
 */
export const PREPAINT = `(function () {
  var q = new URLSearchParams(location.search), h = document.documentElement;
  var path = location.pathname.replace(/^\\/+|\\/+$/g, '');
  var route = ['about', 'projects', 'experience'].indexOf(path) >= 0 ? path : 'home';
  var still = q.get('still') === '1';
  var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var deep = q.has('station') || route !== 'home';
  var played = false, failed = false;
  try { played = sessionStorage.getItem('intro-played') === '1'; failed = !!sessionStorage.getItem('scene-failed'); } catch (e) {}
  var intro = !still && !reduced && !failed && route === 'home' && (q.get('intro') === '1' || (!played && !deep));
  h.dataset.mode = q.get('mode') === 'zero' ? 'zero' : 'scroll';
  h.dataset.route = route;
  h.dataset.phase = 'loading';
  var st = parseFloat(q.get('station'));
  h.dataset.st = intro || route !== 'home' || !isFinite(st) ? 0 : Math.min(3, Math.max(0, Math.round(st - 1)));
  if (intro) h.dataset.intro = '1'; else h.dataset.settled = '1';
  if (still) h.classList.add('still');
  // Narrow or upright screens, and touch tablets up to 1279 wide (where the scaled frame's text would be too
  // small to read at arm's length), get a flowing page; everything else the fixed 1440x900 frame.
  var narrow = matchMedia('(max-width: 1099px), (max-aspect-ratio: 1/1), ((pointer: coarse) and (max-width: 1279px))');
  var layout = function () { if (!h.dataset.noscene) h.dataset.layout = narrow.matches ? 'flow' : 'frame'; };
  layout();
  narrow.addEventListener('change', layout);
})();`;
