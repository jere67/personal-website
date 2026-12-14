// Turns an uploaded image into the files and the content value one kind of image needs.
//
// The uploaded bytes are never stored or served. Every upload is decoded by sharp (so it must really be an image in
// an accepted format), turned upright by its EXIF orientation, resized to each variant (never enlarged), and encoded
// afresh as WebP. sharp writes no metadata unless asked to, so EXIF (with any GPS position), XMP, IPTC and ICC
// profiles are all dropped, and colours are converted to sRGB.
//
// SVG is never stored or served as SVG: a browser runs scripts in an SVG opened as a document. Logos and skill
// icons are often only available as SVG, so for those two kinds it is rasterized here at the size the variant needs;
// every other kind is a photograph or a screenshot and refuses SVG.
//
// Each file is named by the SHA-256 of its bytes under a folder per kind, so a name always means the same bytes:
// files can be cached forever and are never overwritten with something else.
//
// Variant sizes and WebP qualities follow the existing files under public/space/v1/img/ (see VARIANTS below).
//
// Plain TypeScript with no Next.js imports; the storage is passed in, so `node --test` covers it directly.
import { createHash } from 'node:crypto';
import sharp from 'sharp';

import type { ImageKind } from './kinds.ts';

export type { ImageKind };

/** Where processed files go. `put` stores the bytes at `path` (if nothing is there yet) and returns their URL. */
export interface ImageStorage {
  put(path: string, bytes: Uint8Array, contentType: string): Promise<string>;
}

/** What each kind's upload returns: the value its field in the content takes (lib/content/schema.ts). */
export interface UploadValues {
  /** projects.categories[].items[].image */
  project: { thumb: string; large: string; w: number; h: number };
  /** home.photos[] */
  photo: { src: string; thumb: string; tall: boolean };
  /** home.selectedWork[].image */
  work: { src: string; w: number; h: number };
  /** home.portrait */
  portrait: { src: string; w: number; h: number };
  /** experience.roles[].logo, experience.education.logo and .activities[].logo */
  logo: string;
  /** about.music.tracks[].art and .artists[].art */
  music: string;
  /** experience.skills[].items[].icon */
  skill: { src: string };
}

/**
 * How one variant is sized. `width`: at most this wide. `long`: the longer side at most this. `short`: the shorter
 * side at most this. `box`: within a square of this side. `square`: cropped to a centred square of this side.
 * All of them keep the image's own size when it is smaller: nothing is enlarged.
 */
type Size = { width: number } | { long: number } | { short: number } | { box: number } | { square: number };
interface Variant {
  size: Size;
  quality: number;
}

/**
 * Measured from the existing files and from how app/globals.css draws them (1rem = 10 design pixels on the
 * 1440 x 900 frame). Qualities are estimates: re-encoding a decoded file at each quality and taking the one whose
 * size comes closest to the file's own.
 */
export const VARIANTS = {
  // projects/*.webp are 640 wide (cards in a three-column grid), projects/*-lg.webp 1400 wide (the detail, 60rem):
  // both at quality about 85. Smaller sources keep their size.
  project: { thumb: { size: { width: 640 }, quality: 85 }, large: { size: { width: 1400 }, quality: 85 } },
  // photos/photo*.webp have a long side of 1600 (the carousel frame is 72 x 48rem), quality about 90;
  // photos/thumb*.webp a long side of 200 (a tenth of the frame's width), quality about 80.
  photo: { src: { size: { long: 1600 }, quality: 90 }, thumb: { size: { long: 200 }, quality: 80 } },
  // project-*-thumb.webp are 520 wide: twice the 43% column of the selected-work plate. Quality about 85.
  work: { src: { size: { width: 520 }, quality: 85 } },
  // portrait_circle.webp is 589 x 640, drawn as a 28rem circle with object-fit: cover, so its shorter side is what
  // must reach 2x: 560. Quality about 90.
  portrait: { src: { size: { short: 560 }, quality: 90 } },
  // logos/*.webp are 112 x 112 squares (drawn at up to 5.2rem with object-fit: cover), quality about 90.
  logo: { src: { size: { square: 112 }, quality: 90 } },
  // music/*.webp are 192 x 192 squares (drawn at 4.4rem with object-fit: cover), quality about 85.
  music: { src: { size: { square: 192 }, quality: 85 } },
  // A sprite tile is 96 x 96 (tech-sprite.webp is 864 x 672, 9 x 7), drawn at 2.8rem with object-fit: contain.
  skill: { src: { size: { box: 96 }, quality: 85 } },
} as const satisfies Record<ImageKind, Record<string, Variant>>;

const SVG_KINDS: readonly ImageKind[] = ['logo', 'skill'];
const ACCEPTED_FORMATS = new Set(['jpeg', 'png', 'webp', 'gif', 'tiff', 'heif', 'svg']);

/**
 * Decoding refuses anything larger: 100 megapixels is above any phone camera, and below what a small compressed
 * file could otherwise make sharp allocate.
 */
const MAX_INPUT_PIXELS = 100_000_000;

/** The upload is not something this kind can use. The message is shown to the owner. */
export class ImageRejected extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImageRejected';
  }
}

/** The pixel size a variant comes out at, for an upright source of w x h. Never larger than the source. */
export function sizeFor(size: Size, w: number, h: number): { w: number; h: number; crop: boolean } {
  if ('square' in size) {
    const side = Math.min(size.square, w, h);
    return { w: side, h: side, crop: true };
  }
  const scale = Math.min(
    1,
    'width' in size
      ? size.width / w
      : 'long' in size
        ? size.long / Math.max(w, h)
        : 'short' in size
          ? size.short / Math.min(w, h)
          : size.box / Math.max(w, h),
  );
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)), crop: false };
}

/** The largest pixel length any variant of `kind` can ask of its source; an SVG is rasterized to cover it. */
function largestNeed(kind: ImageKind) {
  return Math.max(...Object.values(VARIANTS[kind]).map(({ size }) => Object.values(size)[0] as number));
}

interface Encoded {
  url: string;
  w: number;
  h: number;
}

export async function processUpload<K extends ImageKind>(kind: K, bytes: Uint8Array, storage: ImageStorage): Promise<UploadValues[K]> {
  let format: string | undefined;
  let width: number | undefined;
  let height: number | undefined;
  try {
    const meta = await sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
    format = meta.format;
    width = meta.autoOrient?.width ?? meta.width;
    height = meta.autoOrient?.height ?? meta.height;
  } catch {
    throw new ImageRejected('This file is not an image that can be read (JPEG, PNG, WebP, AVIF, GIF or TIFF).');
  }
  if (!format || !ACCEPTED_FORMATS.has(format) || !width || !height) {
    throw new ImageRejected(`This file is not an accepted image (it reads as ${format ?? 'unknown'}).`);
  }
  const isSvg = format === 'svg';
  if (isSvg && !SVG_KINDS.includes(kind)) {
    throw new ImageRejected('SVG is accepted only for logos and skill icons, which are rasterized. Upload a JPEG, PNG or WebP.');
  }

  // An SVG has no pixels of its own: render it large enough for the biggest variant (72 dpi is 1 px per unit).
  const density = isSvg ? Math.min(2400, Math.max(72, Math.ceil((72 * largestNeed(kind)) / Math.min(width, height)))) : undefined;
  const source = sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error', autoOrient: true, density });
  if (isSvg) {
    const rendered = await source.clone().metadata();
    width = Math.round((width * density!) / 72);
    height = Math.round((height * density!) / 72);
    if (rendered.width && rendered.height) [width, height] = [rendered.width, rendered.height];
  }

  async function encode(variant: Variant): Promise<Encoded> {
    const target = sizeFor(variant.size, width!, height!);
    let output: Buffer;
    try {
      output = await source
        .clone()
        .resize(target.w, target.h, { fit: target.crop ? 'cover' : 'fill', position: 'centre' })
        .webp({ quality: variant.quality, effort: 6 })
        .toBuffer();
    } catch {
      throw new ImageRejected('This image could not be decoded; it may be damaged or truncated.');
    }
    const hash = createHash('sha256').update(output).digest('hex').slice(0, 32);
    const url = await storage.put(`img/${kind}/${hash}.webp`, output, 'image/webp');
    return { url, w: target.w, h: target.h };
  }

  const values = await (async (): Promise<UploadValues[ImageKind]> => {
    switch (kind) {
      case 'project': {
        const [thumb, large] = await Promise.all([encode(VARIANTS.project.thumb), encode(VARIANTS.project.large)]);
        return { thumb: thumb.url, large: large.url, w: large.w, h: large.h };
      }
      case 'photo': {
        const [src, thumb] = await Promise.all([encode(VARIANTS.photo.src), encode(VARIANTS.photo.thumb)]);
        return { src: src.url, thumb: thumb.url, tall: src.h > src.w };
      }
      case 'work': {
        const { url, w, h } = await encode(VARIANTS.work.src);
        return { src: url, w, h };
      }
      case 'portrait': {
        const { url, w, h } = await encode(VARIANTS.portrait.src);
        return { src: url, w, h };
      }
      case 'logo':
        return (await encode(VARIANTS.logo.src)).url;
      case 'music':
        return (await encode(VARIANTS.music.src)).url;
      case 'skill':
        return { src: (await encode(VARIANTS.skill.src)).url };
    }
  })();
  return values as UploadValues[K];
}
