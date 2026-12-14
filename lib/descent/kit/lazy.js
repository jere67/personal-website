// Textures that are not needed for the first screen: fetched and decoded off the main thread,
// then uploaded to the GPU one at a time so that no frame carries more than one upload.
import * as THREE from 'three';

/**
 * @param {THREE.WebGLRenderer} renderer
 * @param {object} [o]
 * @param {number} [o.gapMs=110]  minimum time between two uploads
 *
 * load(url, setup, group) resolves once the texture is on the GPU, so putting it into a material cannot stall a
 * frame. Call pump() once per frame at moments when a dropped frame would not be seen; flush() uploads everything
 * that is decoded right now (for use behind a loading screen). progressOf(group) is the share of that group's
 * bytes that have arrived, 0..1.
 */
export function createDeferredLoader(renderer, { gapMs = 110 } = {}) {
  const canBitmap = typeof createImageBitmap === 'function' && typeof fetch === 'function';
  const images = new THREE.TextureLoader();
  const queue = [];
  const groups = new Map(); // name -> [{ got, total, done }]
  let lastAt = 0;

  // Not every browser honours the flip option, and one that ignores it would hand back upside-down maps.
  // Tested once on a two-pixel image; if the flip does not happen, the plain image loader is used instead.
  const flipWorks = !canBitmap ? Promise.resolve(false) : (async () => {
    const px = new ImageData(new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 255, 255]), 1, 2); // red over blue
    const bmp = await createImageBitmap(px, { imageOrientation: 'flipY' });
    const c = document.createElement('canvas'); c.width = 1; c.height = 2;
    const g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
    return g.getImageData(0, 0, 1, 1).data[2] > 128; // blue is on top after a flip
  })().catch(() => false);

  async function fetchBitmap(url, item) {
    if (!(await flipWorks)) throw new Error('no flipped decode');
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    item.total = Number(res.headers.get('content-length')) || 0;
    const chunks = [];
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); item.got += value.length;
    }
    const blob = new Blob(chunks, { type: res.headers.get('content-type') || '' });
    // Flipped at decode time, because an ImageBitmap cannot be flipped at upload.
    const bitmap = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const t = new THREE.Texture(bitmap);
    t.flipY = false;
    t.needsUpdate = true;
    return t;
  }
  const decode = (url, item) => (canBitmap ? fetchBitmap(url, item).catch(() => images.loadAsync(url)) : images.loadAsync(url))
    .then((t) => { item.done = true; return t; });
  const upload = ({ t, resolve }) => { renderer.initTexture(t); resolve(t); };

  return {
    load(url, setup, group = 'default') {
      const item = { got: 0, total: 0, done: false };
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(item);
      return decode(url, item).then((t) => { setup?.(t); return new Promise((resolve) => queue.push({ t, resolve })); });
    },
    pump(now = performance.now()) {
      if (!queue.length || now - lastAt < gapMs) return;
      lastAt = now;
      upload(queue.shift());
    },
    flush() { while (queue.length) upload(queue.shift()); },
    progressOf(group) {
      const items = groups.get(group);
      if (!items?.length) return 0;
      let sum = 0;
      for (const it of items) sum += it.done ? 1 : it.total ? Math.min(1, it.got / it.total) : 0;
      return sum / items.length;
    },
    get pending() { return queue.length; },
  };
}
