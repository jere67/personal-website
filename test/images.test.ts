// Tests for image uploads (lib/images): every kind's variants and returned value, metadata stripping, orientation,
// no enlarging, SVG handling and rejection of non-images. Files go to a temporary folder through the disk storage.
// Usage: npm test
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import sharp from 'sharp';
import { contentSchema } from '../lib/content/schema.ts';
import { IMAGE_KINDS } from '../lib/images/kinds.ts';
import { ImageRejected, processUpload, sizeFor, type ImageStorage } from '../lib/images/process.ts';
import { createDiskStorage } from '../lib/images/storage.ts';

let folder: string;
let storage: ImageStorage;
before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'uploads-test-'));
  storage = createDiskStorage(folder, '/uploads');
});
after(() => rm(folder, { recursive: true, force: true }));

const fileOf = (url: string) => join(folder, url.replace(/^\/uploads\//, ''));
async function inspect(url: string) {
  assert.match(url, /^\/uploads\/img\/[a-z]+\/[0-9a-f]{32}\.webp$/);
  return sharp(await readFile(fileOf(url))).metadata();
}

/** A noisy RGB image of w x h, as JPEG, optionally stored sideways (EXIF orientation 6) with a GPS position. */
async function photo(w: number, h: number, options: { gps?: boolean; orientation?: number } = {}) {
  const raw = Buffer.alloc(w * h * 3);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 7919) % 251;
  let image = sharp(raw, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 90 });
  if (options.orientation) image = image.withMetadata({ orientation: options.orientation });
  if (options.gps) {
    image = image.withExifMerge({
      IFD0: { Make: 'TestCam', Artist: 'Someone Private' },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '42/1 16/1 3000/100', GPSLongitudeRef: 'W', GPSLongitude: '83/1 44/1 1200/100' },
    });
  }
  return new Uint8Array(await image.toBuffer());
}

// The schema's own field for each kind's value.
const shape = contentSchema.shape;
const FIELD = {
  project: shape.projects.shape.categories.def.items[0].shape.items.element.shape.image,
  photo: shape.home.shape.photos.element,
  work: shape.home.shape.selectedWork.element.shape.image,
  portrait: shape.home.shape.portrait,
  logo: shape.experience.shape.roles.element.shape.logo,
  music: shape.about.shape.music.shape.tracks.element.shape.art,
  skill: shape.experience.shape.skills.element.shape.items.element.shape.icon,
};

test('every kind returns a value its schema field accepts, at the measured sizes', async () => {
  const source = await photo(3000, 2000);
  const values = Object.fromEntries(await Promise.all(IMAGE_KINDS.map(async (kind) => [kind, await processUpload(kind, source, storage)])));
  for (const kind of IMAGE_KINDS) assert.ok(FIELD[kind].safeParse(values[kind]).success, `${kind}: ${JSON.stringify(values[kind])}`);

  const size = async (url: string) => {
    const m = await inspect(url);
    assert.equal(m.format, 'webp');
    return `${m.width}x${m.height}`;
  };
  assert.equal(await size(values.project.thumb), '640x427');
  assert.equal(await size(values.project.large), '1400x933');
  assert.deepEqual([values.project.w, values.project.h], [1400, 933]);
  assert.equal(await size(values.photo.src), '1600x1067');
  assert.equal(await size(values.photo.thumb), '200x133');
  assert.equal(values.photo.tall, false);
  assert.equal(await size(values.work.src), '520x347');
  assert.equal(await size(values.portrait.src), '840x560');
  assert.equal(await size(values.logo), '112x112');
  assert.equal(await size(values.music), '192x192');
  assert.equal(await size(values.skill.src), '96x64');
});

test('EXIF orientation is applied and every piece of metadata, GPS included, is dropped', async () => {
  const source = await photo(1200, 800, { gps: true, orientation: 6 });
  const before = await sharp(source).metadata();
  assert.equal(before.orientation, 6);
  assert.ok(before.exif && before.exif.includes(Buffer.from('Someone Private')));

  const value = await processUpload('photo', source, storage);
  assert.equal(value.tall, true, 'stored sideways, upright it is portrait');
  for (const url of [value.src, value.thumb]) {
    const after = await inspect(url);
    assert.equal(after.exif, undefined);
    assert.equal(after.xmp, undefined);
    assert.equal(after.iptc, undefined);
    assert.equal(after.icc, undefined);
    assert.equal(after.orientation, undefined);
    const bytes = await readFile(fileOf(url));
    assert.equal(bytes.includes(Buffer.from('Someone Private')), false);
    assert.equal(bytes.includes(Buffer.from('TestCam')), false);
  }
  const upright = await inspect(value.src);
  assert.deepEqual([upright.width, upright.height], [800, 1200], 'never enlarged past the source');
});

test('nothing is enlarged', async () => {
  const small = await photo(80, 60);
  const value = await processUpload('project', small, storage);
  assert.deepEqual([value.w, value.h], [80, 60]);
  assert.equal((await inspect(value.thumb)).width, 80);
  assert.equal((await inspect(await processUpload('logo', small, storage))).width, 60, 'square crop at the shorter side');
  assert.deepEqual(sizeFor({ width: 640 }, 300, 200), { w: 300, h: 200, crop: false });
  assert.deepEqual(sizeFor({ short: 560 }, 589, 640), { w: 560, h: 608, crop: false });
});

test('the same image twice is the same file; a file is never replaced', async () => {
  const source = await photo(400, 300);
  const first = await processUpload('work', source, storage);
  const second = await processUpload('work', source, storage);
  assert.equal(first.src, second.src);
  const files = await readdir(join(folder, 'img', 'work'));
  assert.equal(files.filter((f) => first.src.endsWith(f)).length, 1);
});

test('bytes that are not an image are refused, whatever the file name says', async () => {
  await assert.rejects(processUpload('photo', new TextEncoder().encode('not an image at all'), storage), ImageRejected);
  const truncated = (await photo(400, 300)).slice(0, 2000);
  await assert.rejects(processUpload('photo', truncated, storage), ImageRejected);
  const pdf = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n');
  await assert.rejects(processUpload('logo', pdf, storage), ImageRejected);
});

const SVG = new TextEncoder().encode(
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">' +
    '<script>alert(1)</script><circle cx="12" cy="12" r="10" fill="#e8b341"/></svg>',
);

test('SVG logos and skill icons are rasterized to WebP; other kinds refuse SVG', async () => {
  const logo = await processUpload('logo', SVG, storage);
  const meta = await inspect(logo);
  assert.deepEqual([meta.format, meta.width, meta.height], ['webp', 112, 112], 'rendered at the size needed, not 24 px');
  assert.equal((await readFile(fileOf(logo))).includes(Buffer.from('<script')), false);
  const icon = await processUpload('skill', SVG, storage);
  assert.deepEqual([(await inspect(icon.src)).width, (await inspect(icon.src)).height], [96, 96]);
  for (const kind of ['photo', 'project', 'work', 'portrait', 'music'] as const) {
    await assert.rejects(processUpload(kind, SVG, storage), ImageRejected, kind);
  }
});
