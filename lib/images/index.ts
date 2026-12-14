// Where this deployment stores uploads, for server code. See lib/images/storage.ts.
import 'server-only';
import { join } from 'node:path';
import { LOCAL_UPLOADS_PREFIX } from '@/lib/content/limits';
import type { ImageStorage } from './process';
import { createBlobStorage, createDiskStorage } from './storage';

/** The folder local uploads are written to and served from (ignored by git). */
export const LOCAL_UPLOADS_FOLDER = join(process.cwd(), '.uploads');

/** Whether uploads go to this machine's disk: off Vercel, with no Blob token. */
export const usesLocalUploads = () => !process.env.VERCEL && !process.env.BLOB_READ_WRITE_TOKEN;

/** The storage for this deployment, or null when uploads are unavailable (on Vercel without a Blob token). */
export function getImageStorage(): ImageStorage | null {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (token) return createBlobStorage(token);
  if (usesLocalUploads()) return createDiskStorage(LOCAL_UPLOADS_FOLDER, LOCAL_UPLOADS_PREFIX);
  return null;
}
