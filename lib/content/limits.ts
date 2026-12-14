// Rules a document must meet to be SAVED, on top of the content schema (lib/content/schema.ts).
//
// These apply only when the editor saves. Reading never applies them: the pages render any revision that passes
// the schema. So these rules can be tightened later without making a stored revision unreadable, and restoring a
// revision (which only needs it to render) checks the schema alone.
//
// For now there is one rule: an image must be a path on this site or a file in the site's own Blob store, so
// saved content cannot hot-link images from elsewhere (which could change or disappear, or tell another server
// about every visitor). Measured capacity limits (how many roles fit, how long a text may be) belong here too.
//
// Plain TypeScript with no Next.js imports, so `node --test` covers it.
import { defineContentSchema, imageUrl } from './schema.ts';

export interface Issue {
  /** Where in the document, for example `home.photos[2].src`; empty for the document as a whole. */
  path: string;
  message: string;
}

export interface SaveRules {
  /** Hosts https image URLs may use. */
  imageHosts: string[];
  /** Whether /uploads/... (files uploaded to this machine's disk in local development) may be used. */
  localUploads: boolean;
}

/** The path prefix of uploads stored on local disk (lib/images/storage.ts). */
export const LOCAL_UPLOADS_PREFIX = '/uploads';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/**
 * Whether a Postgres connection string points at this machine. The host is the URL's, unless a `host` query
 * parameter names another (node-postgres follows libpq there). Anything that cannot be read as a loopback host
 * (a missing or unparsable string, a socket path, a remote host, `localhost.example.com`) counts as not local.
 */
export function isLoopbackDatabase(url: string | undefined): boolean {
  if (!url || !URL.canParse(url)) return false;
  const parsed = new URL(url);
  const host = (parsed.searchParams.get('host') ?? parsed.hostname).toLowerCase();
  return LOOPBACK_HOSTS.has(host);
}

/**
 * The rules for this environment. The Blob store's public host is `<store id>.public.blob.vercel-storage.com`
 * (how @vercel/blob builds its URLs). The store id comes from BLOB_STORE_ID, which Vercel sets when the store is
 * connected to the project, or else from the read-write token, which carries it (`vercel_blob_rw_<id>_<secret>`,
 * read the way @vercel/blob reads it).
 *
 * Local uploads are allowed only where they are stored (off Vercel, without a Blob token) and only into a database
 * on the same machine: a local run pointed at the production database must not save paths that exist on one laptop.
 */
export function saveRulesOf(
  env: Partial<Record<'BLOB_STORE_ID' | 'BLOB_READ_WRITE_TOKEN' | 'VERCEL' | 'DATABASE_URL', string | undefined>>,
): SaveRules {
  const fromToken = env.BLOB_READ_WRITE_TOKEN?.split('_')[3];
  const storeId = (env.BLOB_STORE_ID || fromToken || '').replace(/^store_/, '').toLowerCase();
  return {
    imageHosts: storeId ? [`${storeId}.public.blob.vercel-storage.com`] : [],
    localUploads: !env.VERCEL && !env.BLOB_READ_WRITE_TOKEN && isLoopbackDatabase(env.DATABASE_URL),
  };
}

/** Joins a zod issue path the way a reader writes it: `home.photos[2].src`. */
export function pathOf(path: readonly PropertyKey[]): string {
  return path.reduce<string>(
    (out, key) => (typeof key === 'number' ? `${out}[${key}]` : out ? `${out}.${String(key)}` : String(key)),
    '',
  );
}

function allowedImage(url: string, rules: SaveRules) {
  if (url.startsWith('/')) {
    const local = url === LOCAL_UPLOADS_PREFIX || url.startsWith(`${LOCAL_UPLOADS_PREFIX}/`);
    return !local || rules.localUploads;
  }
  // Anything that is not an https URL already fails the read schema's own check. Hosts compare in lowercase.
  return URL.canParse(url) && rules.imageHosts.includes(new URL(url).hostname);
}

/**
 * The problems that stop `content` from being saved, by path; empty when it may be. Includes the content schema's
 * own problems, so one call lists everything. Capacity limits added here should run on the parsed document once
 * the schema passes.
 */
export function saveIssues(content: unknown, rules: SaveRules): Issue[] {
  const image = imageUrl.refine((url) => allowedImage(url, rules), {
    message:
      'Images must be site paths (/space/...) or files uploaded through the editor' +
      (rules.localUploads
        ? ''
        : ' (/uploads/... files exist only on the machine they were uploaded on, so they can be saved only into a database on that machine)'),
  });
  const result = defineContentSchema(image).safeParse(content);
  return result.success ? [] : result.error.issues.map((issue) => ({ path: pathOf(issue.path), message: issue.message }));
}
