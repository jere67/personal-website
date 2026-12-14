// Loading progress with a real percentage: asset bytes first, then shader warm-up.
import * as THREE from 'three';
import { damp } from './core.js';

/**
 * Usage:
 *   const load = createLoadTracker();
 *   const moon = createMoon({ manager: load.manager });
 *   ...
 *   await load.ready(stage);          // resolves when assets are decoded and shaders compiled
 *   load.onProgress((p) => el.textContent = String(Math.round(p * 100)).padStart(3, '0'));
 *
 * progress() is monotonic and eased, so the counter never jumps backwards or stalls then leaps.
 */
export function createLoadTracker({ assetShare = 0.85 } = {}) {
  const manager = new THREE.LoadingManager();
  let loaded = 0, total = 0, assetsDone = false, compiled = false;
  let shown = 0;
  const cbs = new Set();
  manager.onProgress = (_url, l, t) => { loaded = l; total = t; };
  const assetsPromise = new Promise((resolve) => {
    manager.onLoad = () => { assetsDone = true; resolve(); };
    // If nothing was queued through the manager, do not hang.
    setTimeout(() => { if (total === 0) { assetsDone = true; resolve(); } }, 50);
  });
  const target = () => {
    const a = total ? loaded / total : assetsDone ? 1 : 0;
    return a * assetShare + (compiled ? 1 - assetShare : 0);
  };
  let raf = 0, last = performance.now();
  const step = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    shown = Math.max(shown, damp(shown, target(), 9, dt));
    if (target() >= 1 && shown > 0.995) shown = 1;
    for (const cb of cbs) cb(shown);
    if (shown < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);

  return {
    manager,
    /** Resolves when every file queued through the manager has arrived (before the shader warm-up). */
    assets: assetsPromise,
    onProgress(cb) { cbs.add(cb); cb(shown); return () => cbs.delete(cb); },
    get progress() { return shown; },
    /** Wait for assets, compile shaders, and wait for the eased counter to reach 100. */
    async ready(stage) {
      await assetsPromise;
      if (stage) await stage.warmUp();
      compiled = true;
      await new Promise((resolve) => {
        const check = () => (shown >= 1 ? resolve() : requestAnimationFrame(check));
        check();
      });
      cancelAnimationFrame(raf);
    },
  };
}

/** Wire a skip control: button click, Escape, or Enter/Space on the button. Returns a promise-like flag. */
export function createSkip(button) {
  let skipped = false;
  const cbs = new Set();
  const fire = () => { if (skipped) return; skipped = true; for (const cb of cbs) cb(); };
  button?.addEventListener('click', fire);
  const onKey = (e) => { if (e.key === 'Escape') fire(); };
  addEventListener('keydown', onKey);
  return {
    get skipped() { return skipped; },
    onSkip(cb) { cbs.add(cb); },
    dispose() { removeEventListener('keydown', onKey); },
  };
}
