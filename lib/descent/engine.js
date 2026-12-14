// The scene engine ("Powered Descent"): the WebGL canvas, the camera flight between stations, the jump between
// pages, and the scroll, key and rail handling that drive them. It runs once for the life of the document, on
// markup that React has already rendered (see components/site); it reads that markup and sets state on it
// (panel opacity and inert, the current tab and station) but leaves its structure to React, apart from two
// containers it fills itself: the station rail and the carousel's thumbnail strip.
// One station parameter t in 0..3 drives the camera flight, the panels, the rail and the readout.
// Scroll mode: t follows scrollY / viewport height (native scroll snap, no wheel listeners).
// Fixed mode: the page is one viewport and the rail sets t directly.
import * as THREE from 'three';
import { createStage, params, introShouldPlay, markIntroPlayed, clamp, lerp, smoothstep } from './kit/core.js';
import { createMoon, loadTileMeta, MOON_RADIUS_KM } from './kit/moon.js';
import { createSky } from './kit/sky.js';
import { createEarth } from './kit/earth.js';
import { createWarp } from './kit/warp.js';
import { createLoadTracker, createSkip } from './kit/loader.js';
import { orbitPose, sunAt, localFrame } from './kit/orbit.js';
import { createGiant } from './kit/giant.js';
import { createDeferredLoader } from './kit/lazy.js';
import { lite } from './kit/formats.js';
import { createGlare } from './glare.js';

/** Start the scene. Call once, after the page's markup is in the document. */
export async function startDescent() {
  const html = document.documentElement;
  const $ = (id) => document.getElementById(id);
  const rad = THREE.MathUtils.degToRad;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const deg = THREE.MathUtils.radToDeg;
  const smootherstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };
  const DEBUG = params.get('debug') === '1';
  // The editor's live preview (app/edit/preview) runs this engine in a frame at its own address. There the page on
  // show comes from <html data-route>, which the preview sets, and the engine never touches the address or history:
  // the preview must stay on its route and never push the public ones. Pages change at once, without the jump, and
  // the markup may change under the engine as the owner edits (see "The editor's preview" below). The public site
  // never sets data-preview, so none of this runs there.
  const preview = html.dataset.preview === '1';

  // Each page's <main data-page> carries its browser tab title (data-title), written on the server from the site's
  // content, so the engine never needs to know the owner's name or the page names.
  const pageMains = [...document.querySelectorAll('main[data-page]')];
  const titleOf = (route) => pageMains.find((m) => m.dataset.page === route)?.dataset.title ?? document.title;

  // ---------------------------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------------------------
  const stationParam = params.num('station', NaN);
  const hasStation = Number.isFinite(stationParam);
  /** The page a path stands for: '/' is home, '/about' is about, and so on. */
  const routeOfPath = (path) => { const r = path.replace(/^\/+|\/+$/g, ''); return r !== 'home' && pageMains.some((m) => m.dataset.page === r) ? r : 'home'; };
  const initialRoute = routeOfPath(preview ? html.dataset.route ?? '' : location.pathname);
  // ?introT=1.2 freezes the intro at that second, for deterministic mid-intro captures.
  const introFreeze = params.num('introT', NaN);
  const frozenIntro = Number.isFinite(introFreeze);
  const playIntro = !preview && (frozenIntro || (introShouldPlay() && initialRoute === 'home' && (!hasStation || params.forceIntro)));
  if (playIntro) { html.dataset.intro = '1'; delete html.dataset.settled; } else { delete html.dataset.intro; html.dataset.settled = '1'; }

  const t0 = playIntro || !hasStation ? 0 : Math.max(0, stationParam - 1); // clamped to the page's last station below
  const S = {
    mode: html.dataset.mode === 'zero' ? 'zero' : 'scroll',
    phase: 'loading',       // loading -> intro -> live
    route: initialRoute,    // the route in the URL
    shown: initialRoute,    // the route whose scene and DOM are on screen (they differ during a jump)
    tTarget: t0,
    tCam: t0,
    tVel: 0,
    station: -1,
    introT: 0,
    idle: 0,
    drift: 0,
    sceneReady: false,
    fullRes: false,         // every texture is at final resolution
    skipRequested: false,
  };

  // ---------------------------------------------------------------------------------------------
  // DOM wiring. This runs before any asset is requested, so tabs, rail and links work from first paint.
  // ---------------------------------------------------------------------------------------------
  // Every page is a column of snap screens ("stations"), each with one fixed panel. The same scroll, wheel, key and
  // rail code serves all of them; only the page on screen takes part in layout.
  const pages = {};
  for (const m of pageMains) {
    const snaps = [...m.querySelectorAll(':scope > .snap')];
    pages[m.dataset.page] = { main: m, snaps, panels: snaps.map((s) => s.querySelector(':scope > .panel')), op: snaps.map(() => -1), inert: snaps.map(() => null) };
  }
  const maxT = (r = S.shown) => pages[r].snaps.length - 1;
  const el = {
    nameLayer: $('nameLayer'), nameRot: $('nameRot'), nameUnrot: $('nameUnrot'),
    rail: $('rail'),
    tabs: [...document.querySelectorAll('[data-tab]')],
    pct: $('pct'), skip: $('skip'),
  };
  history.scrollRestoration = 'manual';
  let sectionH = innerHeight, tops = [];
  /** Two layouts (set on <html> by the page head): 'frame' is the fixed 1440x900 composition with one viewport per
   *  station; 'flow' is the narrow-screen page, where the sections are as tall as their content and scroll freely. */
  const isFlow = () => html.dataset.layout !== 'frame';
  const stageEl = document.getElementById('stage');
  const measure = () => {
    const snaps = pages[S.shown].snaps;
    sectionH = snaps[0].offsetHeight || innerHeight;
    tops = snaps.map((s) => s.offsetTop);
    heights = snaps.map((s) => s.offsetHeight);
    measuredW = innerWidth;
  };
  /** The reader's place in the flowing layout as [section, share of its height], from the last scroll position seen
   *  at the measured width. A rotated phone lays every section out afresh; this puts the reader back in the same
   *  place of the same section. (A browser's own scroll anchoring is not relied on: Safari has none.) */
  let heights = [], measuredW = 0, lastY = 0;
  function placeInFlow() {
    let i = 0;
    while (i < tops.length - 1 && lastY >= tops[i + 1]) i++;
    return [i, heights[i] ? (lastY - tops[i]) / heights[i] : 0];
  }
  /** The station (fractional) that a scroll position stands for. In the flowing layout a section holds its station
   *  for as long as it fills the screen, and the flight to the next one plays while that section's top edge rises
   *  from the bottom of the screen to the top. */
  function tOfScroll() {
    if (!isFlow()) return scrollY / sectionH;
    let i = 0;
    while (i < tops.length - 1 && scrollY >= tops[i + 1] - 1) i++;
    if (i >= tops.length - 1) return tops.length - 1;
    const vh = stageEl.clientHeight || innerHeight; // the stage keeps one height while a phone's address bar comes and goes
    return i + clamp((scrollY - (tops[i + 1] - vh)) / vh, 0, 1);
  }
  const scrollTopOf = (i) => (isFlow() ? tops[i] ?? 0 : i * sectionH);

  function urlFor(route) {
    const q = new URLSearchParams(location.search);
    for (const k of ['station', 'intro', 'still']) q.delete(k);
    if (S.mode === 'zero') q.set('mode', 'zero'); else q.delete('mode');
    const s = q.toString();
    return (route === 'home' ? '/' : '/' + route) + (s ? '?' + s : '');
  }

  /** True when the document's scroll position drives the station. A still (?still=1) is a frozen poster:
   *  it keeps the scroll-mode chrome but never scrolls the document, because one-shot headless captures
   *  come out blank on a scrolled page. */
  const scrollDriven = () => S.mode === 'scroll' && !params.still;

  /** Move to a station of the page on screen. The same call serves the rail, the keys and the URL parameter. */
  function goStation(i, instant = false) {
    i = clamp(Math.round(i), 0, maxT());
    if (scrollDriven()) {
      scrollTo({ top: scrollTopOf(i), behavior: instant || reduced || params.still ? 'instant' : 'smooth' });
      if (instant) S.tTarget = clamp(tOfScroll(), 0, maxT());
    } else {
      S.tTarget = i;
    }
  }
  addEventListener('scroll', () => {
    if (innerWidth === measuredW) lastY = scrollY;
    if (scrollDriven()) S.tTarget = clamp(tOfScroll(), 0, maxT());
  }, { passive: true });

  // Wheel assist. With mandatory snap a short gesture (one mouse-wheel notch, a small trackpad swipe) travels
  // less than half a viewport and the browser snaps back to the station it started from. This listener is
  // passive and never cancels native scrolling. When a wheel gesture has ended and the document is settling
  // back where it started, it asks for the next station in the gesture's direction. Longer gestures that
  // already carried the document to another station are left alone.
  let gestureOrigin = null, gestureDelta = 0, gestureTimer = 0;
  /** True inside anything that handles its own wheel and keys: an open dialog, a field, a list that scrolls. */
  const ownsInput = (t) => !!t?.closest?.('dialog, input, textarea, select, [data-own-scroll]') || !!document.querySelector('dialog[open]');
  addEventListener('wheel', (e) => {
    if (!scrollDriven() || isFlow() || S.phase !== 'live' || e.ctrlKey || ownsInput(e.target)) return;
    if (gestureOrigin === null) { gestureOrigin = clamp(Math.round(scrollY / sectionH), 0, maxT()); gestureDelta = 0; }
    gestureDelta += e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY;
    clearTimeout(gestureTimer);
    gestureTimer = setTimeout(() => {
      const origin = gestureOrigin, delta = gestureDelta;
      gestureOrigin = null;
      if (Math.abs(delta) < 30) return;
      if (clamp(Math.round(scrollY / sectionH), 0, maxT()) === origin) goStation(origin + Math.sign(delta));
    }, 90);
  }, { passive: true });

  function setMode(m) {
    if (m === S.mode) return;
    const st = clamp(Math.round(S.tTarget), 0, maxT());
    S.mode = m;
    html.dataset.mode = m;
    if (!preview) history.replaceState(history.state, '', urlFor(S.route));
    measure();
    if (scrollDriven()) scrollTo({ top: scrollTopOf(st), behavior: 'instant' });
    S.tTarget = st;
    syncChrome();
  }
  $('replay').addEventListener('click', () => {
    if (preview) return; // the flight in would load the public home page
    const q = new URLSearchParams();
    q.set('intro', '1');
    if (S.mode === 'zero') q.set('mode', 'zero');
    for (const k of ['fps', 'debug', 'tier']) if (params.get(k)) q.set(k, params.get(k));
    // A full load on purpose: the flight in runs once per document, from the loader onwards.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    location.assign('/?' + q);
  });

  let focusOnArrival = null;
  el.rail.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-station]');
    if (!a) return;
    e.preventDefault();
    // Chosen from the keyboard or a screen reader (no pointer position): once the section has arrived, put focus in
    // it, so reading carries on from its content and not from this list at the end of the page.
    focusOnArrival = e.detail === 0 ? +a.dataset.station : null;
    goStation(+a.dataset.station);
  });
  /** One dot per station of the page on screen, labelled from its section. */
  function buildRail() {
    el.rail.replaceChildren(...pages[S.shown].snaps.map((s, i) => {
      const a = document.createElement('a');
      a.href = '#' + s.id; a.dataset.station = i; a.title = s.dataset.label; a.setAttribute('aria-label', s.dataset.label);
      return a;
    }));
    el.rail.hidden = maxT() === 0;
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-route]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    navigate(a.dataset.route);
  });
  if (!preview) addEventListener('popstate', () => {
    navigate(routeOfPath(location.pathname), false);
  });
  addEventListener('keydown', (e) => {
    // The flowing layout keeps the keys native: its sections are longer than the screen and have to scroll.
    if (e.metaKey || e.ctrlKey || e.altKey || S.phase !== 'live' || isFlow() || ownsInput(e.target)) return;
    const inMag = !!e.target.closest?.('#mag, [data-own-arrows]');
    const cur = clamp(Math.round(S.tTarget), 0, maxT());
    let to = null;
    if (e.key >= '1' && e.key <= String(maxT() + 1)) to = +e.key - 1;
    else if (e.key === 'ArrowDown') to = cur + 1;
    else if (e.key === 'ArrowUp') to = cur - 1;
    else if (e.key === 'ArrowRight' && !inMag) to = cur + 1;
    else if (e.key === 'ArrowLeft' && !inMag) to = cur - 1;
    else if (!scrollDriven()) {
      // In fixed mode there is no native scroll, so the paging keys are mapped too.
      if (e.key === 'PageDown' || (e.key === ' ' && e.target === document.body)) to = cur + 1;
      else if (e.key === 'PageUp') to = cur - 1;
      else if (e.key === 'Home') to = 0;
      else if (e.key === 'End') to = maxT();
    }
    if (to === null) return;
    e.preventDefault();
    goStation(to);
  });

  /** Rail and tabs. Called on state change only. */
  function syncChrome() {
    const st = clamp(Math.round(S.tTarget), 0, maxT());
    S.station = st;
    for (const a of el.rail.children) {
      if (+a.dataset.station === st) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
    }
    for (const a of el.tabs) {
      if (a.dataset.route === S.route) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    }
    if (st > 0 && !html.dataset.moved) html.dataset.moved = '1';
  }

  /** Put a route's DOM on screen. The scene follows S.shown in the frame loop. */
  function applyRoute(r) {
    const leavingHome = S.shown === 'home' && r !== 'home';
    if (leavingHome) S.homeStation = clamp(Math.round(S.tTarget), 0, 3);
    S.shown = r;
    html.dataset.route = r;
    document.title = titleOf(r);
    // Home comes back where it was left; a tab always opens on its first station, where the planet flies in.
    const st = r === 'home' ? S.homeStation ?? 0 : 0;
    pages[r].op.fill(-1);
    buildRail();
    measure();
    if (scrollDriven()) scrollTo({ top: scrollTopOf(st), behavior: 'instant' });
    S.tTarget = S.tCam = st; S.tVel = 0;
    S.idle = 0; S.drift = 0;
    syncChrome();
  }

  let warp = null;
  // The jump writes its colour fringing into this proxy; the frame loop copies it to the final pass.
  const jumpFinal = { uAberration: { value: 0 }, uFlash: null };
  function navigate(r, push = true) {
    if (r === S.route) return;
    if (S.phase === 'intro') finishIntro();
    S.route = r;
    if (push && !preview) history.pushState({ route: r }, '', urlFor(r));
    syncChrome();
    if (bodyOf(r) === 'earth') earth.fetchMaps();
    if (preview || !S.sceneReady || S.phase !== 'live' || reduced || params.still) {
      if (isGiant(bodyOf(r)) && S.sceneReady) finishGiantBake();
      applyRoute(r);
      return;
    }
    if (warp.busy) return; // the running jump lands on S.route, see onMid
    startJump();
  }
  // A jump leaves at once. If its destination is not on the GPU yet, it stays in hyperspace until it is.
  const destReady = () => { const b = bodyOf(S.route); return b === 'earth' ? earth.isReady : isGiant(b) ? giantBaked : true; };
  // A jump between tabs has two halves. Leaving, the streaks build while the world behind them goes dark. Arriving,
  // the destination is not simply there: it starts as a distant point, rushes up and eases to rest while its light
  // and the stars come up and the streaks shorten into points. The text follows once it has nearly stopped.
  const JUMP = { duration: 2.7, mid: 0.3, far: Math.log(48), textAt: 0.8 };
  const jumpK = { body: 1, sky: 1, glare: 1 };
  let earthIn = 0, holdShown = 0, seeLocked = true, seeVel = 0, revealAt = 0;
  const ORIGIN = new THREE.Vector3();
  function jumpFrame() {
    const p = warp.progress;
    if (p < 0) { jumpK.body = jumpK.sky = jumpK.glare = 1; return; }
    if (p < JUMP.mid) {
      jumpK.body = jumpK.sky = jumpK.glare = 1 - smootherstep(0.25, 1, p / JUMP.mid);
      return;
    }
    const u = (p - JUMP.mid) / (1 - JUMP.mid);
    // Distance from the body, as a multiple of the resting distance. Scaling about the body's centre keeps it at
    // the same point of the frame, so it only grows. Cubic in log space: a fast rush that lands with no speed left.
    const centre = S.shown === 'home' ? ORIGIN : RT[S.shown].centre;
    cur.pos.sub(centre).multiplyScalar(Math.exp(JUMP.far * Math.pow(1 - u, 3))).add(centre);
    jumpK.body = smootherstep(0.02, 0.42, u);
    jumpK.sky = smootherstep(0, 0.7, u);
    jumpK.glare = smootherstep(0.55, 0.95, u);
    if (u > JUMP.textAt && html.dataset.jump && S.route === S.shown) delete html.dataset.jump;
  }
  function startJump() {
    html.dataset.jump = '1';
    warp.jump({
      duration: JUMP.duration, midAt: JUMP.mid, exitFrom: JUMP.mid, fovKick: 24, final: jumpFinal, flash: 0, streak: 0.6, ready: destReady,
      onMid: () => { applyRoute(S.route); warp.landOnFov(targetFov()); },
      onDone: () => { delete html.dataset.jump; delete html.dataset.hold; if (S.route !== S.shown) { const to = S.route; S.route = S.shown; navigate(to, false); } },
    });
  }

  // Carousel: one frame is transported per step. It advances by itself while its station is on screen,
  // and waits while the pointer or the keyboard focus is on it.
  let photosLoaded = false;
  const fetchImg = (img) => { if (img?.dataset.src) { img.src = img.dataset.src; delete img.dataset.src; } };
  const mag = { i: 0, n: 0, slides: [], clock: 0, held: false, period: 4.5, track: $('magTrack'), strip: $('magStrip'), no: $('frameNo'), thumbs: [], photos: '' };
  /** The photographs in the track, as the files they show: what the strip was built from. */
  const photosOf = (imgs) => imgs.map((img) => `${img.dataset.src ?? img.getAttribute('src')} ${img.dataset.thumb}`).join('\n');
  /** The thumbnail strip: one button per photograph in the track. */
  function buildStrip() {
    const imgs = [...mag.track.querySelectorAll('img')];
    mag.n = imgs.length;
    mag.slides = imgs;
    mag.photos = photosOf(imgs);
    mag.thumbs = [];
    mag.strip.replaceChildren(...imgs.map((img, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', `Show frame ${i + 1} of ${mag.n}`);
      const t = document.createElement('img');
      t.alt = ''; t.decoding = 'async'; t.dataset.src = img.dataset.thumb || img.dataset.src;
      b.appendChild(t); li.appendChild(b);
      b.addEventListener('click', () => setFrame(i));
      mag.thumbs.push(b);
      return li;
    }));
  }
  {
    buildStrip();
    $('magPrev').addEventListener('click', () => setFrame(mag.i - 1));
    $('magNext').addEventListener('click', () => setFrame(mag.i + 1));
    $('mag').addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { setFrame(mag.i - 1); e.preventDefault(); e.stopPropagation(); }
      if (e.key === 'ArrowRight') { setFrame(mag.i + 1); e.preventDefault(); e.stopPropagation(); }
    });
    // Touch: a sideways swipe on the picture steps the carousel. Vertical movement stays with the page (touch-action).
    let swipe = null;
    const clip = mag.track.parentElement;
    clip.addEventListener('pointerdown', (e) => { swipe = e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY } : null; });
    clip.addEventListener('pointercancel', () => { swipe = null; });
    clip.addEventListener('pointerup', (e) => {
      if (!swipe) return;
      const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
      swipe = null;
      if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.4) setFrame(mag.i - Math.sign(dx));
    });
    const root = $('mag');
    const hold = () => { mag.held = root.matches(':hover') || root.contains(document.activeElement); };
    for (const ev of ['pointerenter', 'pointerleave', 'focusin', 'focusout']) root.addEventListener(ev, () => requestAnimationFrame(hold));
    setFrame(clamp(Math.round(params.num('frame', 1)) - 1, 0, mag.n - 1));
  }
  /** Called every frame with the station's visibility (0..1). */
  function tickCarousel(dt, visible) {
    if (visible < 0.99 || mag.held || reduced || params.still || document.hidden) { if (visible < 0.5) mag.clock = 0; return; }
    mag.clock += dt;
    if (mag.clock >= mag.period) setFrame(mag.i + 1);
  }
  function setFrame(i) {
    mag.i = (i + mag.n) % mag.n;
    mag.clock = 0;
    mag.track.style.transform = `translate3d(${-mag.i * 100}%, 0, 0)`;
    mag.no.textContent = String(mag.i + 1).padStart(2, '0');
    mag.thumbs.forEach((b, k) => b.setAttribute('aria-current', String(k === mag.i)));
    if (photosLoaded) for (const k of [mag.i, mag.i + 1, mag.i - 1]) fetchImg(mag.slides[(k + mag.n) % mag.n]);
  }
  /** Home's images. The carousel photos are the heavy part, so only the one on show and the next one are fetched. */
  function loadPhotos() {
    photosLoaded = true;
    for (const img of document.querySelectorAll('img[data-src]')) if (!mag.slides.includes(img)) fetchImg(img);
    for (const k of [mag.i, mag.i + 1]) fetchImg(mag.slides[k % mag.n]);
  }

  // The editor's preview: React re-renders the pages from the owner's draft as they type. The page, station and panel
  // nodes stay (React keeps them), but photographs, images and station names can change under the engine. Follow
  // them: rebuild the strip when the photographs change, fetch images that arrive once Home's have been fetched, and
  // relabel the rail. The engine's own changes (fetching an image, building the strip) end in a pass that finds
  // nothing to do, so this settles.
  if (preview) {
    const follow = new MutationObserver(() => {
      if (photosOf([...mag.track.querySelectorAll('img')]) !== mag.photos) {
        buildStrip();
        setFrame(Math.min(mag.i, mag.n - 1));
      }
      if (photosLoaded) for (const img of document.querySelectorAll('main img[data-src]')) if (!mag.slides.includes(img)) fetchImg(img);
      buildRail();
      syncChrome();
    });
    // The pages only: the rail, rebuilt here, is outside them.
    for (const m of pageMains) follow.observe(m, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-src', 'data-thumb', 'data-label'] });
  }

  // Initial DOM state.
  applyRoute(S.shown);
  if (hasStation && !playIntro) {
    goStation(Math.round(t0), true);
    if (S.mode === 'zero' || params.still) S.tTarget = S.tCam = Math.min(t0, maxT()); // fractional stations, for mid-flight stills
  }
  syncChrome();
  if (playIntro) el.skip.hidden = false;

  // ---------------------------------------------------------------------------------------------
  // Scene
  // ---------------------------------------------------------------------------------------------
  const stage = createStage({ container: $('stage'), fov: 30, near: 0.0005, far: 6000 });
  const { camera, scene } = stage;
  scene.add(camera);
  warp = createWarp(camera);
  jumpFinal.uFlash = stage.final.uFlash;
  const skip = createSkip(el.skip);
  skip.onSkip(() => { if (S.phase === 'intro') finishIntro(); else if (S.phase === 'loading') S.skipRequested = true; });

  const tile = await loadTileMeta('south');
  // The tracker is created only now, with the textures queued in the same task: it treats an empty queue as "done"
  // after 50 ms, which would let the percentage run ahead while the tile metadata is still in flight.
  const load = createLoadTracker();
  load.onProgress((p) => {
    el.pct.textContent = Math.round(p * 100) + '%';
  });
  // A denser patch than the kit default (384) keeps the horizon silhouette smooth through the long lens at station 4.
  // A first visit opens on the distant Moon, which needs only the sky and the 2k maps. Everything else (the 4k maps,
  // the regional patch, the Earth) is fetched in the background and uploaded after the landing, one texture per
  // frame. A link that opens deeper in (a station, a tab, a still) loads everything up front as before.
  const staged = !params.still && !frozenIntro && initialRoute === 'home' && (playIntro || !hasStation) && params.get('staged') !== '0';
  const deferred = createDeferredLoader(stage.renderer);
  const moon = createMoon({ manager: load.manager, tile, staged, colorExt: 'webp', tileSegments: Math.round(params.num('seg', lite ? 256 : stage.tier === 'high' ? 768 : 384)) });
  // ?sky=old draws the previous sky (the whole panorama as one texture) for comparison.
  const sky = createSky({ manager: load.manager, ext: 'webp', catalogue: params.get('sky') !== 'old', eager: !!(params.still || frozenIntro), starLimit: stage.tier === 'high' && !lite ? 120000 : 40000 });
  stage.onResize(() => sky.setPixelRatio(stage.renderer.getPixelRatio()));
  // Slow turns: about 2 px a second at the middle of each disc, enough to see the planet is alive without pulling the eye from the text.
  const earth = createEarth({ manager: load.manager, deferred: staged ? deferred : null, turnMinutes: 16 });
  if (!staged) earthIn = 1;
  // Everything past the first screen (the close-range patch, the Earth, the 4k Moon) is about 13 MB. It is fetched once
  // there is a sign that somebody is looking: any input, or four seconds with the page in view. A crawler, a link
  // preview or a tab opened in the background never asks for it.
  const intent = new Promise((resolve) => {
    const events = ['pointermove', 'pointerdown', 'wheel', 'keydown', 'touchstart'];
    let seen = 0;
    const timer = setInterval(() => { if (!document.hidden && (seen += 0.25) >= 4) go(); }, 250);
    function go() { clearInterval(timer); for (const e of events) removeEventListener(e, go); resolve(); }
    for (const e of events) addEventListener(e, go, { passive: true });
  });
  if (staged) { seeLocked = false; load.assets.then(() => intent).then(() => moon.upgradeTile(deferred)); }
  const glare = createGlare();
  // One gas giant serves two pages: baked once as the ringed planet, regraded in the shader as the ice giant.
  const giant = createGiant({ renderer: stage.renderer, radius: 1, tier: stage.tier, turbulence: [0.0003, 0.0002, 0.00006], turnMinutes: 14 });
  giant.group.visible = false;
  scene.add(moon.group, sky.group, earth.group, giant.group, glare.mesh);
  let giantBaked = false;
  /** Paint the rest of the cloud map now. It is normally painted a strip per frame while the page sits idle. */
  function finishGiantBake() { while (!giantBaked) giantBaked = giant.bake.step(); }
  // Turn the real sky so the Milky Way stands behind the Moon at station 1, clear of the text column.
  sky.group.rotation.set(rad(params.num('skyx', 0)), rad(params.num('skyy', 208)), rad(params.num('skyz', 0)));

  // ---- Poses. Design coordinates are pixels on the 1440x900 frame; only the vertical field of view is fixed.
  const DESIGN_H = 900, DESIGN_W = 1440;
  const focalDesign = (fov) => (DESIGN_H / 2) / Math.tan(rad(fov) / 2);
  /** Camera at `position` oriented so that `target` appears at design pixel `at`. */
  function poseLookAt(position, target, upHint, at, fov, roll = 0) {
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(position, target, upHint));
    const m = new THREE.Vector3(at[0] - DESIGN_W / 2, DESIGN_H / 2 - at[1], -focalDesign(fov)).normalize();
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rad(roll)));
    q.multiply(new THREE.Quaternion().setFromUnitVectors(m, new THREE.Vector3(0, 0, -1)));
    return { position: position.clone(), quaternion: q };
  }
  /** World direction through a design pixel for a pose. */
  function dirThrough(pose, fov, x, y) {
    return new THREE.Vector3(x - DESIGN_W / 2, DESIGN_H / 2 - y, -focalDesign(fov)).normalize().applyQuaternion(pose.quaternion);
  }
  const cfg = (key, def) => {
    const raw = params.get(key);
    if (!raw) return def;
    const a = raw.split(',');
    return def.map((d, i) => { const v = parseFloat(a[i]); return Number.isFinite(v) ? v : d; });
  };
  function finish(pose, o) {
    const dir = pose.position.clone().normalize();
    return {
      pos: pose.position.clone(), dir, logAlt: Math.log((pose.position.length() - 1) * MOON_RADIUS_KM),
      quat: pose.quaternion.clone(), fov: o.fov, sun: o.sun.clone().normalize(),
      sky: o.sky ?? 1, moonExp: o.moonExp ?? 1, glare: o.glare ?? 0, earthExp: o.earthExp ?? 1,
      fill: o.fill ?? 0.012, fillDir: (o.fillDir ?? null),
      axis: (o.axis ?? new THREE.Vector3(0, 1, 0)).clone().normalize(), driftMax: rad(o.drift ?? 1),
    };
  }
  function orbitStation(c, o) {
    const [lon, lat, altKm, heading, pitch, roll, fov, sunAz, sunEl, sunDLat] = c;
    const pose = orbitPose({ lon, lat, altKm, heading, pitch, roll });
    // Advancing along the heading rotates about this axis.
    const axis = new THREE.Vector3().crossVectors(pose.up, new THREE.Vector3().copy(pose.forward).addScaledVector(pose.up, -pose.forward.dot(pose.up)).normalize());
    return finish(pose, { fov, sun: sunAt({ lon, lat: lat + sunDLat, azimuth: sunAz, elevation: sunEl }), axis, ...o });
  }

  // Station 1: 14 radii from the centre (22,586 km above the surface), Moon small in the upper right, a 40 percent crescent.
  const c1 = cfg('p1', [8, -4, 14, 1010, 250, 0, 30, 101.5, 14]);
  const f1 = localFrame(c1[0], c1[1]);
  const pose1 = poseLookAt(f1.up.clone().multiplyScalar(c1[2]), new THREE.Vector3(), f1.north, [c1[3], c1[4]], c1[6], c1[5]);
  const s1ToCam = f1.up.clone();
  const s1Side = new THREE.Vector3(1, 0, 0).applyQuaternion(pose1.quaternion).multiplyScalar(Math.cos(rad(c1[8])))
    .addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(pose1.quaternion), Math.sin(rad(c1[8])));
  s1Side.addScaledVector(s1ToCam, -s1Side.dot(s1ToCam)).normalize();
  /** Sun direction for station 1 at a phase angle (sun - Moon - camera), with the lit limb toward s1Side. */
  const s1Sun = (phaseDeg, out) => out.copy(s1ToCam).multiplyScalar(Math.cos(rad(phaseDeg))).addScaledVector(s1Side, Math.sin(rad(phaseDeg))).normalize();

  const ST = [
    // Earthshine: at station 1 the fill light comes from behind the camera, so the night side of the crescent is faintly readable.
    finish(pose1, { fov: c1[6], sun: s1Sun(c1[7], new THREE.Vector3()), sky: 1.0, glare: 1, drift: 3, axis: f1.north, fill: params.num('fill', 0.05), fillDir: s1ToCam }),
    //                 lon  lat  altKm heading pitch roll fov sunAz sunEl sunDLat
    orbitStation(cfg('p2', [-12, -8, 1800, 180, 50, 40, 38, 180, -6, -12]), { sky: 0.6, glare: 0.6, drift: 1.4 }),
    orbitStation(cfg('p3', [-8, -22, 350, 180, 28.3, 0, 30, 150, -5, -12]), { sky: 0.42, glare: 0, drift: 1.1 }),
    orbitStation(cfg('p4', [-8, -38, 150, 186, 18.3, 2, 22, 118, 3, -12]), { sky: 0.36, glare: 0, drift: 0.5, moonExp: 0.9 }),
  ];
  // Approach leg (station 1 to 2): the camera is aimed by where the Moon sits in the frame, not by slerping attitudes,
  // so the limb stays in view the whole way in. Orientation = look-at-Moon * roll * (offset that puts the Moon at m).
  const APP = (() => {
    const out = [];
    for (const s of [ST[0], ST[1]]) {
      const m = s.pos.clone().negate().applyQuaternion(s.quat.clone().invert()).normalize();
      const look = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(s.pos, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)));
      const off = new THREE.Quaternion().setFromUnitVectors(m, new THREE.Vector3(0, 0, -1));
      const rz = look.invert().multiply(s.quat).multiply(off.invert());
      const a = Math.asin(1 / s.pos.length());
      out.push({ gap: Math.acos(clamp(-m.z, -1, 1)) - a, phi: Math.atan2(m.y, m.x), roll: 2 * Math.atan2(rz.z, rz.w) });
    }
    const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
    out[1].phi = out[0].phi + wrap(out[1].phi - out[0].phi);
    out[1].roll = out[0].roll + wrap(out[1].roll - out[0].roll);
    return out;
  })();
  const _m4 = new THREE.Matrix4(), _origin = new THREE.Vector3(), _yUp = new THREE.Vector3(0, 1, 0), _zAxis = new THREE.Vector3(0, 0, 1), _zNeg = new THREE.Vector3(0, 0, -1), _m = new THREE.Vector3(), _q2 = new THREE.Quaternion();
  function approachQuat(pos, u, out) {
    const a = Math.asin(1 / pos.length());
    const th = a + lerp(APP[0].gap, APP[1].gap, u), phi = lerp(APP[0].phi, APP[1].phi, u);
    _m.set(Math.sin(th) * Math.cos(phi), Math.sin(th) * Math.sin(phi), -Math.cos(th));
    out.setFromRotationMatrix(_m4.lookAt(pos, _origin, _yUp));
    out.multiply(_q2.setFromAxisAngle(_zAxis, lerp(APP[0].roll, APP[1].roll, u)));
    out.multiply(_q2.setFromUnitVectors(_m, _zNeg));
  }
  { const e = cfg('exp', ST.map((s) => s.moonExp)); ST.forEach((s, i) => { s.moonExp = e[i]; }); }
  const SEG = [0, 1, 2].map((i) => new THREE.Quaternion().setFromUnitVectors(ST[i].dir, ST[i + 1].dir));
  const SUNSEG = [0, 1, 2].map((i) => new THREE.Quaternion().setFromUnitVectors(ST[i].sun, ST[i + 1].sun));

  // Earth: placed by unprojecting a design pixel at station 4, so it sits on the horizon exactly where the layout wants it.
  const cE = cfg('earth', [1130, 572, 70, 62, 0.4, 2.2, 0.2]); // x, y, radius px, distance, rotation xyz
  const EARTH_DIST = cE[3];
  const earthPos = ST[3].pos.clone().addScaledVector(dirThrough({ quaternion: ST[3].quat }, ST[3].fov, cE[0], cE[1]), EARTH_DIST);
  const earthScale = EARTH_DIST * (cE[2] / focalDesign(ST[3].fov));
  earth.group.position.copy(earthPos);
  earth.group.scale.setScalar(earthScale);
  earth.group.rotation.set(cE[4], cE[5], cE[6]);
  const earthDir = earthPos.clone().normalize();
  for (const s of ST) s.fillDir = (s.fillDir ?? earthDir).clone().normalize();

  // Route destinations.
  const RT = {};
  // ---- Narrow screens. Every pose is composed on the 1440x900 frame with the text on one side and the body on the
  // other. A phone shows a window of that frame instead: the body is centred in the upper part of the screen, at a
  // size that fits the screen's width, and the text flows underneath. The window is a view offset on the camera, so
  // the poses, the lighting and the flights between stations are exactly the desktop ones.
  const FLOW_VIEW = { home: [[1000, 268, 270], [1080, 640, 900], [720, 600, 1150], [1060, 560, 760]] };
  function flowView() {
    if (!isFlow()) {
      if (camera.view?.enabled) { camera.clearViewOffset(); camera.aspect = stage.size.w / stage.size.h; camera.updateProjectionMatrix(); }
      return;
    }
    const list = FLOW_VIEW[S.shown];
    const t = clamp(S.shown === 'home' && !seeLocked ? S.tSee : S.tCam, 0, list.length - 1);
    const i = Math.max(0, Math.min(Math.floor(t), list.length - 2)), u = smootherstep(0, 1, t - i);
    const a = list[i], b = list[Math.min(i + 1, list.length - 1)];
    const w = stage.size.w, h = stage.size.h;
    const k = Math.min(w * 0.8, h * 0.44) / lerp(a[2], b[2], u); // screen pixels per design pixel
    camera.aspect = DESIGN_W / DESIGN_H;
    camera.setViewOffset(DESIGN_W * k, DESIGN_H * k, lerp(a[0], b[0], u) * k - w * 0.5, lerp(a[1], b[1], u) * k - h * 0.29, w, h);
  }
  // ---- Tab pages. Each is a short tour of one body: a few views that differ in bearing, tilt and phase but not in
  // distance, because the maps are sampled close to one texel per pixel at these framings and going closer would blur.
  // `at` is where the body's centre sits on the 1440x900 design frame; the text takes the other side.
  const _yAxis = new THREE.Vector3(0, 1, 0);
  function routeOf(body, centre, stations) {
    for (const st of stations) {
      const rel = st.pos.clone().sub(centre);
      st.rdir = rel.clone().normalize(); st.logDist = Math.log(rel.length());
    }
    return { body, centre, st: stations };
  }
  /** The Earth with its centre at design pixel (x, y) and `radius` pixels across the half-width, seen from `az` degrees
   *  round from the Moon's side. The sun stands `phase` degrees from the camera, toward frame left. */
  function earthView({ at, radius, fov, phase, az = 0, sky = 0.8 }) {
    const toCam = earthPos.clone().negate().normalize().applyAxisAngle(_yAxis, rad(az));
    const dist = earthScale / Math.sin(Math.atan(radius / focalDesign(fov)));
    const pose = poseLookAt(earthPos.clone().addScaledVector(toCam, dist), earthPos, _yAxis, at, fov);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(pose.quaternion);
    const sun = toCam.clone().multiplyScalar(Math.cos(rad(phase))).addScaledVector(right, -Math.sin(rad(phase)));
    const r = finish(pose, { fov, sun, sky, drift: 0, earthExp: 1 });
    r.logAlt = 0;
    return r;
  }
  /** A giant at the origin, seen from `dist` radii at `open` degrees above its ring plane and `az` degrees round it.
   *  The sun stands `phase` degrees round from the camera, toward frame left, `sunLat` degrees above the ring plane. */
  function giantView({ dist, open, at, roll, fov, phase, sunLat, sky, az = 0 }) {
    const pos = new THREE.Vector3(Math.cos(rad(open)), Math.sin(rad(open)), 0).multiplyScalar(dist).applyAxisAngle(_yAxis, rad(az));
    const pose = poseLookAt(pos, new THREE.Vector3(), _yAxis, at, fov, roll);
    const sun = new THREE.Vector3(Math.cos(rad(phase)) * Math.cos(rad(sunLat)), Math.sin(rad(sunLat)), Math.sin(rad(phase)) * Math.cos(rad(sunLat))).applyAxisAngle(_yAxis, rad(az));
    return finish(pose, { fov, sun, sky, drift: 0.9, axis: _yAxis });
  }
  {
    // Each row: x, y, size, phase, bearing, then per body the extras. Overridable from the URL, e.g. ?pa1=360,520,400,70,55
    const A = [[1010, 470, 380, 98, 0], [330, 520, 400, 64, 58], [1130, 440, 380, 148, 150]].map((d, i) => cfg('pa' + i, d));
    RT.about = routeOf('earth', earthPos, A.map((c) => earthView({ at: [c[0], c[1]], radius: c[2], fov: 30, phase: c[3], az: c[4] })));
    //            dist open   x    y   roll phase sunLat bearing
    const P = [[5.4, 13, 1150, 500, -15, 62, 17, 0], [5.4, 19, 1160, 430, -7, 84, 14, 38], [5.4, 8, 1140, 560, -22, 44, 20, 76], [5.4, 15, 1170, 470, -12, 104, 12, 114]].map((d, i) => cfg('pp' + i, d));
    RT.projects = routeOf('saturn', new THREE.Vector3(), P.map((c) => giantView({ dist: c[0], open: c[1], at: [c[2], c[3]], roll: c[4], fov: 30, phase: c[5], sunLat: c[6], sky: 0.75, az: c[7] })));
    const E = [[3.9, 8, 1310, 560, -24, 78, 12, 0], [3.9, 12, 250, 500, 14, 66, 10, 64], [3.9, 6, 1350, 380, -10, 118, 14, 128]].map((d, i) => cfg('pe' + i, d));
    RT.experience = routeOf('neptune', new THREE.Vector3(), E.map((c) => giantView({ dist: c[0], open: c[1], at: [c[2], c[3]], roll: c[4], fov: 30, phase: c[5], sunLat: c[6], sky: 0.8, az: c[7] })));
    // Narrow screens: the subject of each station (centre x, y and width on the design frame), see flowView().
    const giantPx = (dist) => focalDesign(30) * Math.tan(Math.asin(1 / dist));
    FLOW_VIEW.about = A.map((c) => [c[0], c[1], c[2] * 2]);
    FLOW_VIEW.projects = P.map((c) => [c[2], c[3], giantPx(c[0]) * 3.6]); // the rings span more than the globe
    FLOW_VIEW.experience = E.map((c) => [c[2], c[3], giantPx(c[0]) * 2]);
  }
  const bodyOf = (shown) => (shown === 'home' ? 'moon' : RT[shown].body);
  const isGiant = (b) => b === 'saturn' || b === 'neptune';

  // ---- Frame state (preallocated: nothing below allocates per frame)
  const cur = {
    pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 30, sun: new THREE.Vector3(1, 0, 0),
    sky: 1, moonExp: 1, glare: 0, earthExp: 1, axis: new THREE.Vector3(0, 1, 0), driftMax: 0,
    fill: 0.012, fillDir: new THREE.Vector3(0, -1, 0),
  };
  const _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _v = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
  function evalHome(t, o) {
    const i = Math.min(2, Math.max(0, Math.floor(t)));
    const u = clamp(t - i, 0, 1);
    const a = ST[i], b = ST[i + 1];
    _q.identity().slerp(SEG[i], u);
    o.pos.copy(a.dir).applyQuaternion(_q).multiplyScalar(1 + Math.exp(lerp(a.logAlt, b.logAlt, u)) / MOON_RADIUS_KM);
    if (i === 0) approachQuat(o.pos, u, o.quat); else o.quat.slerpQuaternions(a.quat, b.quat, u);
    _q.identity().slerp(SUNSEG[i], u);
    o.sun.copy(a.sun).applyQuaternion(_q);
    o.fov = lerp(a.fov, b.fov, u);
    o.sky = lerp(a.sky, b.sky, u);
    o.moonExp = lerp(a.moonExp, b.moonExp, u);
    o.glare = lerp(a.glare, b.glare, u);
    o.earthExp = 1;
    o.fill = lerp(a.fill, b.fill, u);
    o.fillDir.copy(a.fillDir).lerp(b.fillDir, u).normalize();
    o.axis.copy(a.axis).lerp(b.axis, u).normalize();
    o.driftMax = lerp(a.driftMax, b.driftMax, u);
  }
  /** A tab page at station parameter t: the camera swings round the body from one view to the next. */
  function evalRoute(r, t, o) {
    const n = r.st.length, i = Math.min(Math.max(0, n - 2), Math.max(0, Math.floor(t)));
    const a = r.st[i], b = r.st[Math.min(n - 1, i + 1)], u = n > 1 ? clamp(t - i, 0, 1) : 0;
    _q.setFromUnitVectors(a.rdir, b.rdir); _q2.identity().slerp(_q, u);
    o.pos.copy(a.rdir).applyQuaternion(_q2).multiplyScalar(Math.exp(lerp(a.logDist, b.logDist, u))).add(r.centre);
    o.quat.slerpQuaternions(a.quat, b.quat, u);
    _q.setFromUnitVectors(a.sun, b.sun); _q2.identity().slerp(_q, u);
    o.sun.copy(a.sun).applyQuaternion(_q2);
    o.fov = lerp(a.fov, b.fov, u); o.sky = lerp(a.sky, b.sky, u); o.moonExp = a.moonExp;
    o.glare = a.glare; o.earthExp = a.earthExp; o.axis.copy(a.axis); o.driftMax = a.driftMax;
    o.fill = a.fill; o.fillDir.copy(earthDir);
  }
  const targetFov = () => { if (S.shown === 'home') evalHome(seeLocked ? S.tCam : S.tSee, cur); else evalRoute(RT[S.shown], S.tCam, cur); return cur.fov; };

  // ---- Intro. Hyperspace holds while the assets load. Coming out of it, nothing stops abruptly:
  // the streaks shorten into points while the real sky fades up underneath, the Moon comes in from far away
  // and eases to rest, the sun crests its limb and swings out of frame, and only then does the text appear.
  const INTRO = {
    hold: 0.62,
    decel: 1.6,            // seconds for the streaks to shorten into points
    arrive: [0.85, 3.0],   // the Moon's approach
    sun: [1.2, 3.2],       // the sun's swing from behind the Moon to the station 1 phase
    landed: 3.05, end: 3.25,
    far: Math.log(700), near: Math.log(ST[0].pos.length()),
  };
  const A_FINAL = deg(Math.asin(1 / ST[0].pos.length()));
  const DECAY_END = 7 * Math.exp(-6);
  function introFrame(dt) {
    const s = ST[0];
    // While loading, the streaks build with the real progress.
    let t = 0, speed = 0.22 + 0.4 * load.progress, stretch = speed, opacity = speed;
    if (S.phase === 'intro') {
      S.introT = frozenIntro ? introFreeze : S.introT + dt;
      t = S.introT;
      // A critically damped decay: it leaves the hold with no change of pace and has a long, slowing tail.
      const x = clamp(t / INTRO.decel), k = clamp(((1 + 6 * x) * Math.exp(-6 * x) - DECAY_END) / (1 - DECAY_END));
      speed = INTRO.hold * k;
      stretch = INTRO.hold * k;
      opacity = INTRO.hold * (1 - smootherstep(INTRO.decel * 0.5, INTRO.decel, t));
    }
    warp.setManual(speed, dt || 0.016, { stretch, opacity });
    sky.setStreak(stretch);
    const u = clamp((t - INTRO.arrive[0]) / (INTRO.arrive[1] - INTRO.arrive[0]));
    // Distance is eased in log space, so the Moon grows at a steadily falling rate with no visible step.
    const dist = Math.exp(lerp(INTRO.far, INTRO.near, 1 - Math.pow(1 - u, 4)));
    cur.pos.copy(s.dir).multiplyScalar(dist);
    cur.quat.copy(s.quat);
    cur.fov = s.fov;
    // The sun starts hidden behind the Moon, whatever the Moon's size, then swings out to the station 1 phase.
    const aNow = deg(Math.asin(1 / dist));
    const sep = aNow * 0.6 + (180 - c1[7] - A_FINAL * 0.6) * smootherstep(INTRO.sun[0], INTRO.sun[1], t);
    s1Sun(180 - sep, cur.sun);
    cur.sky = s.sky * smootherstep(0.2, 1.9, t);
    // No glare until the Moon is large enough to hide the sun behind it: in hyperspace there is no sun on screen.
    cur.moonExp = s.moonExp; cur.glare = smootherstep(1.25, 1.9, t); cur.driftMax = 0;
    cur.fill = s.fill * smoothstep(1.6, 3.0, t); cur.fillDir.copy(s.fillDir);
    if (S.phase === 'intro') {
      if (t >= INTRO.landed) reveal();
      if (t >= INTRO.end && !frozenIntro) finishIntro();
    }
  }
  /** Bring the text in. Before this, a first visit shows only the picture. */
  function reveal() {
    if (html.dataset.settled) return;
    html.dataset.reveal = '1';
    html.dataset.settled = '1';
    revealAt = performance.now();
    setTimeout(() => { delete html.dataset.reveal; }, 2600);
  }
  function finishIntro() {
    if (S.phase === 'live') return;
    S.phase = 'live';
    html.dataset.phase = 'live';
    reveal();
    el.skip.hidden = true;
    warp.setManual(0, 0.016);
    sky.setStreak(0);
    if (playIntro) markIntroPlayed();
    skip.dispose();
  }

  // ---- DOM that follows the picture
  const last = { op: [-1, -1, -1, -1], inert: [null, null, null, null], nameO: -1, mask: false };
  function syncDom() {
    const st = clamp(Math.round(S.tTarget), 0, maxT());
    if (st !== S.station) syncChrome();
    const home = S.shown === 'home';
    const t = playIntro && S.phase !== 'live' ? 0 : S.tCam;

    // Panels crossfade with the camera, so text only settles over a composed frame.
    const page = pages[S.shown];
    if (isFlow()) {
      // The flowing layout shows every section at once; its panels are plain content (the stylesheet holds them visible).
      for (let i = 0; i < page.panels.length; i++) {
        if (page.op[i] === -2) continue;
        page.op[i] = -2; page.inert[i] = false;
        const p = page.panels[i];
        p.style.opacity = p.style.transform = ''; p.classList.add('on'); p.inert = false;
      }
      if (html.dataset.st) delete html.dataset.st;
      syncName(0);
      return;
    }
    for (let i = 0; i < page.panels.length; i++) {
      const d = t - i;
      const o = Math.round((1 - smoothstep(0.1, 0.42, Math.abs(d))) * 1000) / 1000;
      if (o !== page.op[i]) {
        page.op[i] = o;
        const p = page.panels[i];
        p.style.opacity = o;
        p.style.transform = o >= 1 ? 'none' : `translate3d(0, ${(-Math.sign(d) * 12 * (1 - o)).toFixed(2)}px, 0)`;
        p.classList.toggle('on', o > 0.004);
        const inert = o < 0.5;
        if (inert !== page.inert[i]) { page.inert[i] = inert; p.inert = inert; }
        if (focusOnArrival === i && o >= 1) {
          focusOnArrival = null;
          p.tabIndex = -1;
          p.focus({ preventScroll: true });
        }
      }
    }
    if (html.dataset.st) delete html.dataset.st;

    syncName(home ? t : 9);
  }

  /** The name passes behind the Moon: mask it with the Moon's exact projected ellipse.
   *  The ellipse's long axis points away from the frame centre, so the mask lives on a wrapper rotated to that
   *  direction and the name is counter-rotated inside it. */
  function syncName(t) {
    const o = Math.round((1 - smoothstep(0.52, 0.84, t)) * 1000) / 1000;
    if (o !== last.nameO) {
      last.nameO = o;
      el.nameLayer.style.opacity = o;
      el.nameLayer.style.visibility = o > 0.004 ? 'visible' : 'hidden';
    }
    let on = o > 0.004 && t > 0.012;
    if (on) {
      _v.copy(camera.position).negate().applyQuaternion(_qi.copy(camera.quaternion).invert());
      const d = _v.length(), a = Math.asin(1 / d);
      const th = Math.atan2(Math.hypot(_v.x, _v.y), -_v.z);
      if (th + a > 1.45) on = false;
      else {
        const f = (stage.size.h / 2) / Math.tan(rad(camera.fov) / 2);
        const r1 = f * Math.tan(th - a), r2 = f * Math.tan(th + a);
        const cx = (r1 + r2) / 2, A = (r2 - r1) / 2;
        const k = (cx * Math.sin(th) + f * Math.cos(th)) / Math.cos(a);
        const B = Math.sqrt(Math.max(1, k * k - cx * cx - f * f));
        const phi = Math.atan2(-_v.y, _v.x);
        const g = `radial-gradient(ellipse ${A.toFixed(1)}px ${B.toFixed(1)}px at calc(50% + ${cx.toFixed(1)}px) 50%, transparent calc(100% - 1.2px), #000 100%)`;
        el.nameRot.style.transform = `rotate(${phi.toFixed(5)}rad)`;
        el.nameUnrot.style.transform = `rotate(${(-phi).toFixed(5)}rad)`;
        el.nameRot.style.webkitMaskImage = g;
        el.nameRot.style.maskImage = g;
        last.mask = true;
      }
    }
    if (!on && last.mask) {
      last.mask = false;
      el.nameRot.style.transform = el.nameUnrot.style.transform = '';
      el.nameRot.style.webkitMaskImage = el.nameRot.style.maskImage = '';
    }
  }

  // The layout can change under a running page (a rotated tablet, a resized window): measure again and let the
  // panels be styled afresh by whichever layout is now in charge.
  new MutationObserver(() => {
    for (const pg of Object.values(pages)) pg.op.fill(NaN);
    measure();
    goStation(clamp(Math.round(S.tTarget), 0, maxT()), true);
  }).observe(html, { attributes: true, attributeFilter: ['data-layout'] });
  // In the flowing layout a section's height follows its content, which keeps changing while images arrive.
  // (A change of width is the resize handler's: it has to read the old measurements before they are replaced.)
  new ResizeObserver(() => { if (isFlow() && S.sceneReady && innerWidth === measuredW) { measure(); if (scrollDriven()) S.tTarget = clamp(tOfScroll(), 0, maxT()); } }).observe(document.body);

  stage.onResize((w, h) => {
    html.style.setProperty('--sw', w + 'px');
    html.style.setProperty('--sh', h + 'px');
    const place = isFlow() && scrollDriven() && measuredW && innerWidth !== measuredW && tops.length === pages[S.shown].snaps.length ? placeInFlow() : null;
    measure();
    if (place) { scrollTo({ top: tops[place[0]] + place[1] * heights[place[0]], behavior: 'instant' }); lastY = scrollY; }
    if (scrollDriven()) S.tTarget = clamp(tOfScroll(), 0, maxT());
  });

  // ---- The frame
  stage.onFrame((dt) => {
    // Critically damped follow of the station parameter (settles in about 0.7 s in scroll mode).
    if (params.still || reduced) { S.tCam = S.tTarget; S.tVel = 0; }
    else {
      const w = S.mode === 'zero' ? 4.6 : 9;
      const d = S.tCam - S.tTarget, e = Math.exp(-w * dt), k = (S.tVel + w * d) * dt;
      S.tVel = (S.tVel - w * k) * e;
      S.tCam = S.tTarget + (d + k) * e;
    }

    // The camera follows the panels, except that it does not go down to the surface before the close-range terrain
    // is in: until then it waits at the far view, and then flies down to wherever the page has got to.
    if (seeLocked) S.tSee = S.tCam;
    else if (moon.tileShown) {
      if (params.still || reduced) S.tSee = S.tCam;
      else {
        const w = 4.2, d = S.tSee - S.tCam, e = Math.exp(-w * dt), k = (seeVel + w * d) * dt;
        seeVel = (seeVel - w * k) * e;
        S.tSee = S.tCam + (d + k) * e;
      }
      if (Math.abs(S.tSee - S.tCam) < 0.001) { seeLocked = true; S.tSee = S.tCam; }
    } else S.tSee = 0;

    if (S.shown === 'home') evalHome(S.tSee, cur); else evalRoute(RT[S.shown], S.tCam, cur);
    if (S.phase !== 'live' && playIntro) introFrame(dt);
    jumpFrame();
    // The Earth's maps can arrive while its place in the sky is on screen: it fades in.
    if (earth.isReady && earthIn < 1) earthIn = Math.min(1, earthIn + dt / 0.9);
    cur.sky *= jumpK.sky; cur.moonExp *= jumpK.body; cur.earthExp *= jumpK.body * smootherstep(0, 1, earthIn); cur.glare *= jumpK.glare;

    // Idle: a slow advance along the orbit that eases out, and only while settled.
    const settled = S.phase === 'live' && Math.abs(S.tCam - S.tTarget) < 0.002 && !warp.busy && (seeLocked || !moon.tileShown);
    S.idle = settled ? S.idle + dt : 0;
    const want = settled && !reduced ? 1 - Math.exp(-S.idle / 50) : 0;
    S.drift += (want - S.drift) * (1 - Math.exp(-(settled ? 6 : 2.5) * dt));

    camera.position.copy(cur.pos);
    camera.quaternion.copy(cur.quat);
    if (cur.driftMax > 0 && S.drift > 1e-6) {
      _q.setFromAxisAngle(cur.axis, cur.driftMax * S.drift);
      camera.position.applyQuaternion(_q);
      camera.quaternion.premultiply(_q);
    }
    // Cursor parallax, 0.6 degrees.
    if (!reduced) {
      _e.set(-stage.pointer.y * 0.0105, -stage.pointer.x * 0.0105, 0);
      camera.quaternion.multiply(_q.setFromEuler(_e));
    }
    if (!warp.busy && Math.abs(camera.fov - cur.fov) > 1e-4) { camera.fov = cur.fov; camera.updateProjectionMatrix(); }
    flowView();
    camera.updateMatrixWorld();

    sky.follow(camera);
    sky.setExposure(cur.sky);
    for (const u of moon.uniforms) { u.uExposure.value = cur.moonExp; u.uFillColor.value.setRGB(0.55 * cur.fill, 0.68 * cur.fill, cur.fill); }
    const body = bodyOf(S.shown);
    const spinDt = reduced ? 0 : dt; // with reduced motion the planets hold still
    const giantOn = isGiant(body);
    // From the Earth the Moon is behind the camera, and the way in from far out passes through where it sits.
    moon.group.visible = body === 'moon';
    if (moon.group.visible) moon.update(camera, cur.sun, cur.fillDir);
    // Earth is below the horizon until the last descent; it is only drawn where it can be seen.
    earth.group.visible = earth.isReady && (body === 'earth' || (S.shown === 'home' && S.tSee > 1.9));
    if (earth.group.visible) { earth.uniforms.uExposure.value = cur.earthExp; earth.update(camera, cur.sun, spinDt); }
    if (!giantBaked && warp.busy && isGiant(bodyOf(S.route))) giantBaked = giant.bake.step(); // one strip a frame, behind the streaks
    giant.group.visible = giantOn;
    if (giantOn) {
      if (giant.look !== body) { giant.look = body; giant.setLook(body === 'neptune' ? 'ice' : 'ringed'); }
      giant.uniforms.uExposure.value = giant.ringUniforms.uExposure.value = jumpK.body;
      giant.update(camera, cur.sun, spinDt);
    } else if (!giantBaked && settled && S.idle > 0.6 && !html.dataset.reveal && !deferred.pending) {
      const b0 = performance.now();
      giantBaked = giant.bake.step();
      S.bakeMs = Math.max(S.bakeMs || 0, performance.now() - b0);
    }

    // Sun glare, scaled by how much of the sun clears the limb.
    let g = 0;
    if (cur.glare > 0.001) {
      const d = camera.position.length(), a = Math.asin(Math.min(1, 1 / d));
      const sep = Math.acos(clamp(-camera.position.dot(cur.sun) / d, -1, 1));
      g = cur.glare * smoothstep(a - 0.004, a + 0.014, sep);
    }
    glare.update(camera, cur.sun, g);

    warp.tick(dt);
    stage.final.uAberration.value = jumpFinal.uAberration.value;
    tickCarousel(dt, S.shown === 'home' ? pages.home.op[2] : 0);
    syncDom();

    // Background uploads wait for a quiet moment: never during the intro, the text reveal, a jump or a flight
    // between stations. Each one can hold a frame for a tenth of a second, which is invisible only at rest.
    // The text reveal has a quiet first half second and a hand-drawn signature after it; uploads keep off the signature.
    const holding = warp.held > 0;
    const revealAge = revealAt ? performance.now() - revealAt : 1e9;
    if ((settled && (revealAge < 600 || revealAge > 2100)) || holding) deferred.pump();
    // A wait longer than a moment says so, with a percentage: a jump held in hyperspace, or the camera waiting above.
    const waitTile = S.shown === 'home' && S.phase === 'live' && !moon.tileShown && S.tTarget > 0.25 && !warp.busy;
    S.waitT = waitTile ? (S.waitT || 0) + dt : 0;
    if (warp.held > 0.35 || S.waitT > 0.4) {
      html.dataset.hold = '1';
      const got = deferred.progressOf(waitTile ? 'tile' : 'earth') * 0.97;
      if (holdShown === 0) holdShown = got; // start at the true figure, then only ease upward
      holdShown = Math.max(holdShown, holdShown + (got - holdShown) * (1 - Math.exp(-6 * dt)));
      el.pct.textContent = Math.round(holdShown * 100) + '%';
    } else if (html.dataset.hold && !holding) { delete html.dataset.hold; holdShown = 0; }
    if (!photosLoaded && S.phase === 'live' && (S.tTarget > 0.5 || (S.fullRes && S.idle > 1))) loadPhotos();
    // At rest the picture only drifts, so every other display frame is skipped. Any input brings the full rate back.
    const calm = settled && S.idle > 2.5 && S.fullRes && giantBaked && !deferred.pending && performance.now() - stage.lastPointerAt > 1500;
    stage.setPace(calm && !params.fps ? 2 : 1);
    if (DEBUG) debugLine();
  });

  let dbgEl = null, dbgN = 0;
  function debugLine() {
    if (dbgN++ % 20) return;
    if (!dbgEl) { dbgEl = document.createElement('pre'); dbgEl.style.cssText = 'position:fixed;right:8px;top:70px;z-index:99;margin:0;font:11px/1.4 ui-monospace,Menlo,monospace;color:#9f9;background:rgba(0,0,0,.7);padding:4px 6px;pointer-events:none'; document.body.appendChild(dbgEl); }
    dbgEl.textContent = `mode ${S.mode} route ${S.route}/${S.shown} phase ${S.phase}\nt ${S.tTarget.toFixed(3)} cam ${S.tCam.toFixed(3)} st ${S.station}\nscrollY ${Math.round(scrollY)} secH ${sectionH} docH ${html.scrollHeight}\nfov ${camera.fov.toFixed(2)} drift ${S.drift.toFixed(3)}`;
  }

  // ---- Load, then intro or straight to the settled frame
  html.dataset.phase = 'loading';
  function start() {
    S.sceneReady = true;
    if (isGiant(bodyOf(S.shown))) finishGiantBake();
    if (staged) {
      // The downloads start now and decode off the main thread; the uploads wait for the landing.
      // In order of need: the close-range patch, the Earth, and last the 4k global maps, which only show from station 2 on.
      deferred.flush(); // whatever is already decoded goes up now, behind the streaks
      // A phone keeps the 2k Moon: on a screen that small the 4k maps add memory, not detail.
      intent.then(() => moon.upgradeTile(deferred)).then(() => earth.fetchMaps()).then(() => (lite ? null : moon.upgradeGlobal(deferred))).then(() => { S.fullRes = true; });
    } else {
      S.fullRes = true;
      loadPhotos();
    }
    if (playIntro && !S.skipRequested) {
      S.phase = 'intro';
      html.dataset.phase = 'intro';
    } else {
      finishIntro();
    }
  }
  // Captures (?still=1, ?introT=) run under a virtual clock that can expire before the last texture or the shader
  // compile has landed, so they never gate the picture on the loader: the frame is shown at once and fills in.
  const capture = params.still || frozenIntro;
  if (capture) start();
  // A stuck shader compile must not hold the page at 85 percent, so the warm-up is raced against a timeout.
  await load.ready(capture ? null : { warmUp: () => Promise.race([stage.warmUp(), new Promise((r) => setTimeout(r, 4000))]) });
  if (!capture) start();
  window.__descent = { S, ST, RT, stage, goStation, navigate, setMode, warp, cur, camera, moon, earth };
}
