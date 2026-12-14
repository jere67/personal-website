// Serves images uploaded in local development (lib/images/storage.ts writes them to .uploads/). Anywhere uploads
// go to Vercel Blob instead, this route answers 404, so the folder is never served from a deployment.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { LOCAL_UPLOADS_FOLDER, usesLocalUploads } from '@/lib/images';
import { UPLOAD_PATH } from '@/lib/images/storage';

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join('/');
  if (!usesLocalUploads() || !UPLOAD_PATH.test(path)) return new Response('Not found', { status: 404 });
  try {
    const bytes = await readFile(join(LOCAL_UPLOADS_FOLDER, path));
    return new Response(bytes, {
      headers: {
        'Content-Type': 'image/webp',
        // Named by their content hash, so a name never changes what it points at.
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
