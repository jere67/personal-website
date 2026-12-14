'use client';

import { useEffect } from 'react';

declare global {
  interface Window {
    /** Set once the scene engine has been asked to start, so it never starts twice in one document. */
    __descentStarted?: boolean;
  }
}

/** Session key set when the engine failed part-way through starting. lib/prepaint.ts reads it too. */
const FAILED = 'scene-failed';

/** A 2x2 AVIF with full-resolution colour, the profile the normal maps use. */
const AVIF_PROBE = 'data:image/avif;base64,AAAAHGZ0eXBhdmlmAAAAAG1pZjFhdmlmbWlhZgAAANZtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAACJpbG9jAAAAAERAAAEAAQAAAAAA+gABAAAAAAAAACQAAAAjaWluZgAAAAAAAQAAABVpbmZlAgAAAAABAABhdjAxAAAAAA5waXRtAAAAAAABAAAAVmlwcnAAAAA4aXBjbwAAAAxhdjFDgSACAAAAABRpc3BlAAAAAAAAAAIAAAACAAAAEHBpeGkAAAAAAwgICAAAABZpcG1hAAAAAAAAAAEAAQOBAgMAAAAsbWRhdBIACgc4ADaQENBpMhcZQmMEw88880AAAJBAyRxVrvtc7pnksA==';

function hasWebGL2() {
  const gl = document.createElement('canvas').getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext(); // browsers cap live contexts; give this one back
  return !!gl;
}

async function decodesAvif() {
  try {
    const probe = new Image();
    probe.src = AVIF_PROBE;
    await probe.decode();
    return probe.naturalWidth === 2;
  } catch {
    return false;
  }
}

/** The page falls back to its plain flowing layout when the scene cannot run (see globals.css, data-noscene). */
function showWithoutScene(reason: unknown) {
  console.error('The 3D scene could not start; showing the page without it.', reason);
  showPlain();
}

function showPlain() {
  const html = document.documentElement;
  html.dataset.noscene = '1';
  html.dataset.layout = 'flow';
  html.dataset.phase = 'live';
  html.dataset.settled = '1';
  delete html.dataset.intro;
  // The engine would have requested Home's deferred images as they were needed.
  for (const img of document.querySelectorAll<HTMLImageElement>('img[data-src]')) img.src = img.dataset.src!;
}

async function start() {
  // Asked for before this ran: the editor's plain preview (app/edit/preview/prepaint.ts). The public site never is.
  if (document.documentElement.dataset.noscene) {
    showPlain();
    return;
  }
  // An earlier attempt in this tab failed part-way (see below): this load goes without the scene.
  if (sessionStorage.getItem(FAILED)) {
    sessionStorage.removeItem(FAILED);
    showWithoutScene('the scene failed to start on the previous load');
    return;
  }
  // Checked before the engine loads, because it takes over the page's scroll, keys and links as it starts.
  // The textures ship as AVIF only, so a browser that cannot decode it gets the plain page as well.
  if (!hasWebGL2() || !(await decodesAvif())) {
    showWithoutScene('WebGL 2 or AVIF is not available');
    return;
  }
  const { startDescent } = await import('@/lib/descent/engine');
  try {
    await startDescent();
  } catch (error) {
    // By now the engine has bound its handlers, and a half-started engine would swallow link clicks. The page is
    // loaded once more, and that load takes the branch at the top of this function.
    console.error('The 3D scene failed while starting; reloading without it.', error);
    sessionStorage.setItem(FAILED, '1');
    location.reload();
  }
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
    start().catch(showWithoutScene); // the engine's code did not load, or session storage is blocked
  }, []);
  return null;
}
