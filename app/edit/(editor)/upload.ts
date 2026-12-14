// Sending an image to the upload route (app/api/edit/upload), from the browser.
//
// A file over the upload limit (a phone's photograph often is) is first drawn smaller on a canvas, turned upright
// by its EXIF orientation, to the size the largest variant of its kind needs (lib/images/shrink.ts), and encoded
// as JPEG (PNG for logos and icons, which may be transparent). The server then makes its variants from that as
// from any upload. SVG logos and icons go as they are: the server rasterizes them.
import { MAX_UPLOAD_BYTES, type ImageKind } from '@/lib/images/kinds';
import { encodingsFor, shrinkTarget } from '@/lib/images/shrink';

export class UploadFailed extends Error {
  /** The session ended: the message offers signing in again. */
  readonly signIn: boolean;
  constructor(message: string, signIn = false) {
    super(message);
    this.name = 'UploadFailed';
    this.signIn = signIn;
  }
}

const SVG_KINDS: readonly ImageKind[] = ['logo', 'skill'];
const MB = (bytes: number) => `${(bytes / 1_000_000).toFixed(1)} MB`;

/** What the file picker offers for a kind. */
export const acceptFor = (kind: ImageKind) =>
  SVG_KINDS.includes(kind) ? 'image/jpeg,image/png,image/webp,image/gif,image/avif,image/svg+xml' : 'image/jpeg,image/png,image/webp,image/gif,image/avif,image/heic,image/heif,.heic,.heif';

function encode(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

/** The file to send: as it is when it fits, otherwise drawn smaller in the browser (and a HEIC photo converted). */
export async function fitForUpload(file: File, kind: ImageKind): Promise<Blob> {
  const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
  // An iPhone's photographs: the server cannot read HEIC, so the browser converts them when it can (Safari can).
  const isHeic = /^image\/hei[cf]/.test(file.type) || /\.hei[cf]$/i.test(file.name);
  if (!isSvg && !isHeic && !file.type.startsWith('image/')) throw new UploadFailed(`${file.name} is not an image. Choose a JPEG, PNG or WebP.`);
  if (isSvg && !SVG_KINDS.includes(kind)) throw new UploadFailed('SVG works only for logos and skill icons. Choose a JPEG, PNG or WebP.');
  if (file.size <= MAX_UPLOAD_BYTES && !isHeic) return file;
  if (isSvg) throw new UploadFailed(`This SVG is ${MB(file.size)}; the limit is ${MB(MAX_UPLOAD_BYTES)}. Save a smaller copy and try again.`);

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new UploadFailed(
      isHeic
        ? 'This browser cannot read HEIC photos. Save it as a JPEG and try again.'
        : `This file is ${MB(file.size)}, over the ${MB(MAX_UPLOAD_BYTES)} limit, and this browser cannot read it to make it smaller. Save it as a JPEG and try again.`,
    );
  }
  const target = shrinkTarget(kind, bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = target.w;
  canvas.height = target.h;
  const context = canvas.getContext('2d');
  if (!context) throw new UploadFailed('This browser could not make the image smaller.');
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, target.w, target.h);
  bitmap.close();
  for (const { type, quality } of encodingsFor(kind)) {
    const blob = await encode(canvas, type, quality);
    if (blob && blob.size <= MAX_UPLOAD_BYTES) return blob;
  }
  throw new UploadFailed(`Even made smaller, this image is over the ${MB(MAX_UPLOAD_BYTES)} limit. Try another file.`);
}

/**
 * Uploads an image and answers with the value its field takes. XMLHttpRequest rather than fetch: fetch cannot
 * report how much of the body has been sent.
 */
export function uploadImage(blob: Blob, kind: ImageKind, onProgress: (share: number) => void): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', `/api/edit/upload?kind=${kind}`);
    request.setRequestHeader('Content-Type', blob.type || 'application/octet-stream');
    request.responseType = 'json';
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    request.onload = () => {
      const body = request.response as { value?: unknown; error?: string } | null;
      if (request.status === 200 && body && 'value' in body) resolve(body.value);
      else if (request.status === 401) reject(new UploadFailed('Your session has ended, so the image was not uploaded.', true));
      else reject(new UploadFailed(body?.error ?? `The upload failed (the server answered ${request.status}).`));
    };
    request.onerror = () => reject(new UploadFailed('The upload did not reach the site. Check the connection and try again.'));
    request.send(blob);
  });
}
