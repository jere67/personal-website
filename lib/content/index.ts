// The site's content, for server code: the pages, the layouts and their metadata read it through getContent().
//
// Where it comes from:
// - With DATABASE_URL set, the newest revision in the content database (lib/content/store.ts), once it has passed
//   the schema (lib/content/schema.ts).
// - Otherwise, and whenever that read fails or the revision does not pass, the bundled copy (data/content.ts).
//   An empty database is not a failure: nothing has been saved yet.
//
// The four pages stay static. They are rendered at build time, and the database read is cached under one tag
// (CONTENT_TAG) with no expiry; revalidateContent() marks it stale after a save, and the pages that read it are
// rendered again on their next request (incremental static regeneration). Nothing here may read cookies, headers
// or other request data, which would make the pages render on every request.
import 'server-only';
import { revalidateTag, unstable_cache } from 'next/cache';
import { cache } from 'react';
import { z } from 'zod';
import { BUNDLED_CONTENT } from '@/data/content';
import { contentSchema, type Content } from './schema';
import { createPostgresStore, type ContentStore } from './store';

/** The cache tag on the content read, and so on every page rendered from it. */
const CONTENT_TAG = 'content';

// One store per server process. Kept on globalThis so the dev server's module reloads do not open a new
// connection pool each time.
const shared = globalThis as typeof globalThis & { contentStore?: ContentStore | null };

/** The content database, or null when DATABASE_URL is not set (an empty value counts as not set). */
export function getStore(): ContentStore | null {
  if (shared.contentStore === undefined) {
    const url = process.env.DATABASE_URL;
    shared.contentStore = url ? createPostgresStore(url) : null;
  }
  return shared.contentStore;
}

/**
 * The newest revision, cached until revalidateContent() runs. The key holds the build's CONTENT_BUILD
 * (next.config.js), so each build reads the database afresh and its server instances then share one entry.
 * Failures throw and are not cached, so an unreachable database is tried again on the next render.
 */
const readLatestRevision = unstable_cache(
  async (): Promise<{ id: string; content: unknown } | null> => {
    const store = getStore();
    if (!store) return null;
    const revision = await store.latest();
    return revision && { id: revision.id, content: revision.content };
  },
  ['content', 'latest-revision', process.env.CONTENT_BUILD ?? ''],
  { tags: [CONTENT_TAG] },
);

function bundled(reason: string, detail?: unknown): Content {
  console.error(`Content: showing the bundled content because ${reason}.`, ...(detail === undefined ? [] : [detail]));
  return BUNDLED_CONTENT;
}

/** The content every page renders. Read once per render (React cache), whoever asks. */
export const getContent = cache(async (): Promise<Content> => {
  if (!getStore()) return BUNDLED_CONTENT;
  let revision: Awaited<ReturnType<typeof readLatestRevision>>;
  try {
    revision = await readLatestRevision();
  } catch (error) {
    return bundled('the content database could not be read', error);
  }
  if (!revision) return BUNDLED_CONTENT;
  const parsed = contentSchema.safeParse(revision.content);
  if (!parsed.success) return bundled(`revision ${revision.id} does not match the content schema`, `\n${z.prettifyError(parsed.error)}`);
  return parsed.data;
});

/**
 * Call after saving a revision (from a Route Handler or a Server Action): marks the cached content stale, so each
 * page is rendered again from the newest revision on its next request. Until that render finishes, the request
 * that started it is served the previous page ('max' profile: stale-while-revalidate), and if the database
 * cannot be read then, the previous content stays rather than an error.
 */
export function revalidateContent() {
  revalidateTag(CONTENT_TAG, 'max');
}
