// The kinds of image the editor uploads, and the upload size limit. Free of server code: the editor's browser side
// imports it too.

export const IMAGE_KINDS = ['project', 'photo', 'work', 'portrait', 'logo', 'music', 'skill'] as const;
export type ImageKind = (typeof IMAGE_KINDS)[number];
export const isImageKind = (value: unknown): value is ImageKind => IMAGE_KINDS.includes(value as ImageKind);

/** What each kind is for: the field of the content document its upload fills. */
export const KIND_FIELDS: Record<ImageKind, string> = {
  project: 'A project card and detail: projects.categories[].items[].image',
  photo: 'A carousel photograph: home.photos[]',
  work: 'A selected-work picture: home.selectedWork[].image',
  portrait: 'The portrait: home.portrait',
  logo: 'A logo: experience.roles[].logo, education.logo, education.activities[].logo',
  music: 'Cover or artist art: about.music.tracks[].art, about.music.artists[].art',
  skill: 'A skill icon: experience.skills[].items[].icon',
};

/**
 * Vercel refuses function request bodies over 4.5 MB before they arrive; the upload route refuses them too, so the
 * answer is the same everywhere and comes with a message.
 */
export const MAX_UPLOAD_BYTES = 4_500_000;

/**
 * How one variant is sized. `width`: at most this wide. `long`: the longer side at most this. `short`: the shorter
 * side at most this. `box`: within a square of this side. `square`: cropped to a centred square of this side.
 * All of them keep the image's own size when it is smaller: nothing is enlarged.
 */
export type Size = { width: number } | { long: number } | { short: number } | { box: number } | { square: number };
export interface Variant {
  size: Size;
  quality: number;
}

/**
 * The files the server makes from each kind's upload (lib/images/process.ts). Here rather than there so that the
 * editor's browser side can shrink a file that is too large to send without losing pixels a variant needs.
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
