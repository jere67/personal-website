// The sums for shrinking an image in the browser before it is uploaded, when the file is larger than the upload
// limit (a phone's photograph often is). The server resizes every upload to its variants anyway (VARIANTS), so the
// browser only needs to keep as many pixels as the largest variant of that kind can use, and no more.
//
// Plain TypeScript with no browser code, so `node --test` covers it; the drawing and encoding are in the editor.
import { VARIANTS, type ImageKind, type Size } from './kinds.ts';

/** How much of the source a variant needs: the scale at which the source still covers it (above 1: all of it). */
function scaleNeeded(size: Size, w: number, h: number) {
  if ('width' in size) return size.width / w;
  if ('long' in size) return size.long / Math.max(w, h);
  if ('short' in size) return size.short / Math.min(w, h);
  if ('box' in size) return size.box / Math.max(w, h);
  return size.square / Math.min(w, h);
}

/**
 * The smallest size an upright w x h image can be drawn at and still give every variant of `kind` all the pixels
 * it would have had from the original. Never larger than the original.
 */
export function shrinkTarget(kind: ImageKind, w: number, h: number): { w: number; h: number } {
  const scale = Math.min(1, Math.max(...Object.values(VARIANTS[kind]).map(({ size }) => scaleNeeded(size, w, h))));
  // Rounded up, so that a variant is never a pixel short.
  return { w: Math.max(1, Math.ceil(w * scale)), h: Math.max(1, Math.ceil(h * scale)) };
}

/** Kinds whose images may be transparent (logos and icons are often cut out), which a JPEG would fill in. */
export const KEEPS_TRANSPARENCY: readonly ImageKind[] = ['logo', 'skill'];

/**
 * The encodings to try, in order, until one fits under the limit: high quality first. At the sizes shrinkTarget
 * gives (at most 1600 pixels on a side) the first nearly always fits; the later ones are for unusual images.
 */
export function encodingsFor(kind: ImageKind): { type: 'image/png' | 'image/jpeg'; quality?: number }[] {
  return KEEPS_TRANSPARENCY.includes(kind)
    ? [{ type: 'image/png' }]
    : [0.92, 0.85, 0.75].map((quality) => ({ type: 'image/jpeg' as const, quality }));
}
