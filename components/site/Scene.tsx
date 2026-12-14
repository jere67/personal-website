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
    import('@/lib/descent/engine')
      .then(({ startDescent }) => startDescent())
      .catch(showWithoutScene);
  }, []);
  return null;
}
