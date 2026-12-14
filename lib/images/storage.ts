// The two places processed uploads can live (lib/images/process.ts names the files by their content hash).
//
// - Vercel Blob, in production and wherever BLOB_READ_WRITE_TOKEN is set: a public store, served from
//   https://<store id>.public.blob.vercel-storage.com with a one-year cache.
// - A folder on this machine (.uploads/, ignored by git) for local development without a Blob token, served by
//   app/uploads/[...path]/route.ts at /uploads/...
//
// Plain TypeScript with no Next.js imports.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { BlobNotFoundError, head, put } from '@vercel/blob';
import type { ImageStorage } from './process.ts';

const ONE_YEAR = 365 * 24 * 60 * 60;

/** The path of an upload: img/<kind>/<32 hex digits>.webp. Anything else is not one of ours. */
export const UPLOAD_PATH = /^img\/[a-z]+\/[0-9a-f]{32}\.webp$/;

/**
 * Vercel Blob (@vercel/blob 2.x `put` and `head`). The token is passed explicitly, so the SDK cannot fall back to
 * other credentials it finds in the environment.
 */
export function createBlobStorage(token: string): ImageStorage {
  return {
    async put(path, bytes, contentType) {
      // Same name, same bytes: if the file is there already, it is this one.
      try {
        return (await head(path, { token })).url;
      } catch (error) {
        if (!(error instanceof BlobNotFoundError)) throw error;
      }
      const blob = await put(path, Buffer.from(bytes), {
        access: 'public',
        token,
        contentType,
        addRandomSuffix: false,
        allowOverwrite: false,
        cacheControlMaxAge: ONE_YEAR,
      });
      return blob.url;
    },
  };
}

/** A folder on disk; files are served at `${urlPrefix}/${path}`. */
export function createDiskStorage(folder: string, urlPrefix: string): ImageStorage {
  return {
    async put(path, bytes) {
      if (!UPLOAD_PATH.test(path)) throw new Error(`Not an upload path: ${path}`);
      const file = join(folder, path);
      await mkdir(dirname(file), { recursive: true });
      try {
        // 'wx': never replace a file that is already there.
        await writeFile(file, bytes, { flag: 'wx' });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      }
      return `${urlPrefix}/${path}`;
    },
  };
}
