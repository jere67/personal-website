// The site's content, for server code: the pages, the layouts and their metadata read it through getContent().
//
// Where it comes from:
// - Without DATABASE_URL (or with it empty), the bundled copy, data/content.ts.
// - With DATABASE_URL, the newest revision in the content database (lib/content/store.ts), once it has passed the
//   schema (lib/content/schema.ts). A reachable database that holds no revision yet also gives the bundled copy.
//
// With a database configured, the bundled copy is never a fallback for a failure. Publishing it would replace
// whatever the owner has saved with the content the site shipped with, silently. So when the database cannot be
// read (after retries) or its newest revision does not pass the schema, getContent() throws:
// - during `next build`, the build fails with the reason, and the host keeps serving the previous deployment;
// - on a running server, regenerating a page after revalidateContent() fails, Next.js keeps serving the page it
//   already has, and the next request for that page tries again.
//
// The four pages stay static: they are rendered at build time and again only after revalidateContent(). Nothing
// here may read cookies, headers or other request data, which would make them render on every request.
import 'server-only';
import { revalidateTag, unstable_cache } from 'next/cache';
import { cache } from 'react';
import { z } from 'zod';
import { BUNDLED_CONTENT } from '@/data/content';
import { contentSchema, type Content } from './schema';
import { createPostgresStore, MissingTableError, type ContentStore, type Revision } from './store';

/** The cache tag on every page rendered from the database. */
const CONTENT_TAG = 'content';

/**
 * How long a read keeps retrying before it gives up. A suspended Neon compute wakes on the first connection and
 * usually answers within a few seconds; 25 seconds of retries on top of the store's 10-second connect and query
 * timeouts covers that, and keeps the worst case (about 45 seconds) under the 60 seconds Next.js allows a page
 * to build before it gives up on it.
 */
const READ_DEADLINE_MS = 25_000;
const FIRST_RETRY_MS = 500;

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
 * Puts CONTENT_TAG on the page being rendered. Without Cache Components, a page takes a tag only from a tagged
 * cached read, so this caches a constant under the tag. The database itself is read uncached on purpose: a cached
 * read would let a failed regeneration quietly reuse an older cached copy and mark the page fresh, so it would not
 * be tried again until the next save.
 */
const tagPage = unstable_cache(async () => true, ['content-tag'], { tags: [CONTENT_TAG] });

/** Errors that another attempt cannot fix: a missing table, a refused login, a missing database or permission. */
function isPermanent(error: unknown) {
  if (error instanceof MissingTableError) return true;
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && (code.startsWith('28') || code === '3D000' || code === '42501');
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
const AFTER =
  'Nothing is rendered from the bundled content (data/content.ts) instead, because that would publish old content: ' +
  'a build stops here and the previous deployment keeps serving; a running server keeps the page it has and tries ' +
  'again on the next request.';

/** The newest revision, retrying failures that may pass (an unreachable or waking database) until the deadline. */
async function readNewest(store: ContentStore): Promise<Revision | null> {
  const started = Date.now();
  for (let attempt = 1, wait = FIRST_RETRY_MS; ; attempt++, wait *= 2) {
    try {
      return await store.latest();
    } catch (error) {
      const elapsed = Date.now() - started;
      if (error instanceof MissingTableError) throw new Error(`Content: ${error.message} ${AFTER}`, { cause: error });
      if (isPermanent(error) || elapsed + wait > READ_DEADLINE_MS) {
        throw new Error(
          `Content: DATABASE_URL is set, but the content database could not be read (${attempt} attempt${attempt > 1 ? 's' : ''} ` +
            `over ${(elapsed / 1000).toFixed(1)} s; last error: ${messageOf(error)}). ${AFTER} ` +
            'Check that the database is reachable and DATABASE_URL is right, then deploy again; ' +
            'or unset DATABASE_URL to build from the bundled content on purpose.',
          { cause: error },
        );
      }
      console.warn(`Content: reading the content database failed (${messageOf(error)}); trying again in ${wait} ms.`);
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
}

/** The content every page renders, and the revision it comes from (null for the bundled copy). Throws, see above. */
const readContent = cache(async (): Promise<{ content: Content; revision: string | null }> => {
  const store = getStore();
  if (!store) return { content: BUNDLED_CONTENT, revision: null };
  await tagPage();
  const revision = await readNewest(store);
  if (!revision) return { content: BUNDLED_CONTENT, revision: null };
  const parsed = contentSchema.safeParse(revision.content);
  if (!parsed.success) {
    throw new Error(
      `Content: revision ${revision.id}, the newest in the content database, does not match the content schema ` +
        `(lib/content/schema.ts):\n${z.prettifyError(parsed.error)}\n${AFTER} ` +
        'Restore a revision that matches, or change the schema to accept it, then deploy again.',
    );
  }
  return { content: parsed.data, revision: revision.id };
});

/** The content every page renders. Read once per render (React cache), whoever asks. Throws, see above. */
export const getContent = async (): Promise<Content> => (await readContent()).content;

/**
 * The id of the revision the page is rendered from, or null for the bundled copy. The pages state it in a
 * <meta name="content-revision"> tag, which is how the editor knows a saved revision is live (lib/content/publish.ts).
 */
export const getContentRevision = async (): Promise<string | null> => (await readContent()).revision;

/**
 * Call after saving a revision (from a Route Handler or a Server Action). Marks every page rendered from the
 * database stale ('max' profile: stale-while-revalidate): the next request for each page is served the previous
 * page and renders it again from the newest revision in the background; the request after that gets the new page.
 */
export function revalidateContent() {
  revalidateTag(CONTENT_TAG, 'max');
}
