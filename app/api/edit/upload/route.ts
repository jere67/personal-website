// Uploads one image for the editor: POST the file's bytes as the body, with ?kind=<project|photo|work|portrait|
// logo|music|skill>. Answers with the value that kind's field in the content takes (lib/images/process.ts), for
// the owner to put into the document. Owner only, from the editor's own origin.
import { type NextRequest } from 'next/server';
import { AccessDenied, requireOwner } from '@/lib/auth';
import { jsonResponse } from '@/lib/auth/responses';
import { getImageStorage } from '@/lib/images';
import { IMAGE_KINDS, isImageKind, MAX_UPLOAD_BYTES } from '@/lib/images/kinds';
import { ImageRejected, processUpload } from '@/lib/images/process';

/**
 * Decoding, resizing and storing one image takes a second or two. The limit is stated so the route does not depend on
 * the host's default, which is 10 seconds on some Vercel plans and can be too short for a large photograph.
 */
export const maxDuration = 30;

const tooLarge = () =>
  jsonResponse({ error: `The file is larger than ${MAX_UPLOAD_BYTES / 1_000_000} MB. Shrink it before uploading.` }, 413);

/** The body, or null as soon as it passes the limit (counted as it arrives, whatever Content-Length claims). */
async function readLimited(request: NextRequest): Promise<Uint8Array | null> {
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_UPLOAD_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export async function POST(request: NextRequest) {
  try {
    await requireOwner();
  } catch (error) {
    if (error instanceof AccessDenied) return jsonResponse({ error: error.message }, error.status);
    throw error;
  }

  const kind = request.nextUrl.searchParams.get('kind');
  if (!isImageKind(kind)) return jsonResponse({ error: `Choose a kind: ${IMAGE_KINDS.join(', ')}.` }, 400);
  const storage = getImageStorage();
  if (!storage) return jsonResponse({ error: 'Uploads are not configured here: BLOB_READ_WRITE_TOKEN is not set.' }, 503);

  if (Number(request.headers.get('content-length')) > MAX_UPLOAD_BYTES) return tooLarge();
  const bytes = await readLimited(request);
  if (!bytes) return tooLarge();
  if (!bytes.byteLength) return jsonResponse({ error: 'The request carried no file.' }, 400);

  try {
    return jsonResponse({ kind, value: await processUpload(kind, bytes, storage) });
  } catch (error) {
    if (error instanceof ImageRejected) return jsonResponse({ error: error.message }, 415);
    console.error('Upload: storing the image failed.', error);
    return jsonResponse({ error: 'The image was processed but could not be stored. Try again.' }, 502);
  }
}
