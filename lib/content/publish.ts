// Waiting until the public pages show a saved revision.
//
// The four pages are static: after a save, revalidateContent() marks them stale ('max' profile, stale-while-
// revalidate), and each is rendered again on its next request, which is itself served the previous page. Left to
// visitors, the owner's own first look after saving would show the old content. So the editor makes those
// requests itself, right after saving, and waits until every page reports the new revision before it says
// "published". Each page names the revision it was rendered from in a <meta name="content-revision"> tag.
// The wait is a call of its own, after the save's: Next.js applies revalidateTag only once the Server Action (or
// Route Handler) that called it has finished, so a wait inside the saving action would see the pages unchanged.
//
// This keeps the guarantee that visitors never get an error or the bundled content: the pages are only ever
// regenerated in the background, and when a regeneration fails (the database cannot be read), Next.js keeps
// serving the page it has and tries again on a later request. The wait then runs out, and the editor says the
// revision is saved but not yet showing. (Expiring the tag instead, with updateTag, would make the next request
// wait for a fresh render, and a failed render would give that request an error page.)
//
// The pages are requested at the deployment's fixed origin (lib/auth/config.ts), so this works the same on a
// single `next start` server and behind Vercel's cache.
//
// Plain TypeScript with no Next.js imports; `fetch`, the clock and the wait are passed in for `node --test`.

const MARKER = /<meta name="content-revision" content="(\d+)"/;

/** The revision a page's HTML says it was rendered from, or null. */
export function revisionIn(html: string): bigint | null {
  const match = html.match(MARKER);
  return match ? BigInt(match[1]) : null;
}

export interface WaitOptions {
  origin: string;
  paths: readonly string[];
  /** The saved revision's id. A page showing a newer one counts too. */
  revision: string;
  fetcher: typeof fetch;
  /** Give up after this long, in milliseconds. */
  timeout: number;
  /** Between attempts on the same page. */
  interval?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

export interface WaitResult {
  /** Every page shows the revision (or a newer one). */
  published: boolean;
  /** The paths that did not, when the wait ran out. */
  pending: string[];
}

export async function waitForRevision(options: WaitOptions): Promise<WaitResult> {
  const { origin, paths, fetcher, timeout, interval = 400 } = options;
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const wanted = BigInt(options.revision);
  const deadline = now() + timeout;

  async function shows(path: string) {
    for (;;) {
      try {
        const response = await fetcher(new URL(path, origin), {
          headers: { Accept: 'text/html' },
          cache: 'no-store',
          redirect: 'manual',
          signal: AbortSignal.timeout(Math.max(1, Math.min(10_000, deadline - now()))),
        });
        const seen = response.ok ? revisionIn(await response.text()) : null;
        if (seen !== null && seen >= wanted) return true;
      } catch {
        // Unreachable or timed out: try again until the deadline.
      }
      if (now() + interval >= deadline) return false;
      await sleep(interval);
    }
  }

  const results = await Promise.all(paths.map(async (path) => ({ path, shown: await shows(path) })));
  const pending = results.filter((r) => !r.shown).map((r) => r.path);
  return { published: pending.length === 0, pending };
}
