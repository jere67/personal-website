// Which file a texture is served from.
// The scene code names every map by its source file (the NASA JPEG, WebP or PNG). What ships is an AVIF of each
// colour and normal map, a lossless WebP of the tile's height map, and a half-size set for phones.
// There are no JPEG fallbacks: components/site/Scene.tsx does not start the scene on a browser without AVIF.
// Files live under a versioned folder that is served with an immutable cache header (see next.config.js): to change
// a texture, add it under a new version folder and point TEXTURES at it.
export const TEXTURES = '/space/v1/textures/';

// A phone or touch tablet gets smaller maps: the GPU memory they take, not the download, is what makes a mobile
// browser drop a page. ?lite=1 forces the small set, ?lite=0 turns it off.
const q = new URLSearchParams(location.search).get('lite');
export const lite = q === '1' || (q !== '0'
  && matchMedia('(pointer: coarse)').matches && matchMedia('(max-width: 1279px), (max-aspect-ratio: 1/1)').matches);

const FULL = [
  [/^(moon_(color|normal)_(2k|4k))\.(jpg|webp)$/, '$1.avif'],
  [/^(moon_tile_\w+_(color|normal))\.(jpg|webp)$/, '$1.avif'],
  [/^(earth_(day|night|bump_roughness_clouds)_4096)\.jpg$/, '$1.avif'],
  [/^(moon_tile_\w+_height)\.png$/, '$1.webp'],
];
const LITE = [
  [/^(moon_tile_\w+_(color|normal))\.(jpg|webp)$/, '$1_lite.avif'],
  [/^(earth_(day|night|bump_roughness_clouds))_4096\.jpg$/, '$1_2048.avif'],
  [/^sky_glow_4k\.webp$/, 'sky_glow_2k.webp'],
];

/** The shipped file for a texture, given its source name. */
export function best(file) {
  if (lite) for (const [re, to] of LITE) if (re.test(file)) return file.replace(re, to);
  for (const [re, to] of FULL) if (re.test(file)) return file.replace(re, to);
  return file;
}
