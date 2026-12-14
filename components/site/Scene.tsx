'use client';

import { useEffect } from 'react';

declare global {
  interface Window {
    /** Set once the scene engine has been asked to start, so it never starts twice in one document. */
    __descentStarted?: boolean;
  }
}

/** The page falls back to its plain flowing layout when the scene cannot run (see globals.css, data-noscene). */
function showWithoutScene(reason: unknown) {
  console.error('The 3D scene could not start; showing the page without it.', reason);
  const html = document.documentElement;
  html.dataset.noscene = '1';
  html.dataset.layout = 'flow';
  html.dataset.phase = 'live';
  html.dataset.settled = '1';
  delete html.dataset.intro;
  // The engine would have requested Home's deferred images as they were needed.
  for (const img of document.querySelectorAll<HTMLImageElement>('img[data-src]')) img.src = img.dataset.src!;
}

function hasWebGL2() {
  const gl = document.createElement('canvas').getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext(); // browsers cap live contexts; give this one back
  return !!gl;
}

/**
 * Starts the scene engine once the page's markup is in the document.
 * The engine is plain three.js that lives for the whole visit: it owns the canvas in #stage and the page-to-page
 * jump, so it is loaded once, on the client only, and is never torn down.
 */
export function Scene() {
  useEffect(() => {
    if (window.__descentStarted) return;
    window.__descentStarted = true;
    // Checked before the engine loads: it binds the page's scroll, key and link handling as it starts, so it must
    // not start at all on a browser that cannot draw the scene.
    if (!hasWebGL2()) {
      showWithoutScene('WebGL 2 is not available');
      return;
    }
    import('@/lib/descent/engine')
      .then(({ startDescent }) => startDescent())
      .catch(showWithoutScene);
  }, []);
  return null;
}
