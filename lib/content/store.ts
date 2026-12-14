// Where saved versions of the site's content live: a line of whole-document revisions in Postgres (Neon in
// production, PGlite locally), in the table that db/schema.sql creates.
//
// Each revision names the revision it was based on (`parent`). The parent column is unique and only one revision
// may have none, so history is a single line: two saves based on the same revision cannot both succeed, and the
// second fails with StaleBaseError instead of silently replacing the first. The newest revision is the end of the
// line, which is also the one with the highest id.
//
// The store keeps documents as it is given them and does not know their shape: callers validate content against
// lib/content/schema.ts before saving it and after reading it, because a revision saved under an older schema
// may no longer match the current one.
//
// This module is plain Node-compatible TypeScript with no path aliases, so `node --test` and the scripts under
// scripts/ can load it directly. It must not be imported by client components.
import pg from 'pg';

/** A revision without its document, as history lists it. Ids are decimal strings (Postgres bigint). */
export interface RevisionSummary {
  id: string;
  /** The revision this one was based on; null for the first. */
  parent: string | null;
  note: string | null;
  /** ISO 8601. */
  createdAt: string;
}

export interface Revision extends RevisionSummary {
  /** The document as stored. Not validated here. */
  content: unknown;
}

export interface ContentStore {
  /** The newest revision, or null when nothing has been saved yet. */
  latest(): Promise<Revision | null>;
  /** One revision, or null when there is none with that id. */
  get(id: string): Promise<Revision | null>;
  /** Revisions newest first, without their documents. `before` continues a list after the last id it showed. */
  history(options?: { limit?: number; before?: string }): Promise<RevisionSummary[]>;
  /**
   * Stores a document as a new revision based on `base`: the id of the revision the change was made from, or null
   * when it was made from the bundled content because nothing had been saved yet. Throws StaleBaseError when `base`
   * is no longer the newest revision.
   */
  save(input: { content: unknown; base: string | null; note?: string | null }): Promise<RevisionSummary>;
  /** Saves the document of revision `id` again as a new revision. History is never rewritten. */
  restore(input: { id: string; base: string | null; note?: string | null }): Promise<RevisionSummary>;
  /** Closes the store's connections. */
  close(): Promise<void>;
}

/** The save was based on a revision that is no longer the newest: someone saved in between. */
export class StaleBaseError extends Error {
  constructor(base: string | null) {
    super(`Revision ${base ?? '(none)'} is no longer the newest revision; reload and apply the change again.`);
    this.name = 'StaleBaseError';
  }
}

/** The database has no content table: `npm run db:setup` has not been run against it. */
export class MissingTableError extends Error {
  constructor() {
    super('The content database has no content_revisions table. Run `npm run db:setup` with this DATABASE_URL to create it.');
    this.name = 'MissingTableError';
  }
}

/** A revision id named in a call does not exist. */
export class UnknownRevisionError extends Error {
  constructor(id: string) {
    super(`There is no revision ${id}.`);
    this.name = 'UnknownRevisionError';
  }
}

// Postgres error codes (SQLSTATE).
const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';
const UNDEFINED_TABLE = '42P01';

const isId = (id: string) => /^[1-9]\d{0,18}$/.test(id);
const codeOf = (error: unknown) => (error as { code?: unknown } | null)?.code;

interface Row {
  id: string;
  parent: string | null;
  note: string | null;
  created_at: Date;
  content?: unknown;
}
const SUMMARY = 'id, parent, note, created_at';
const summaryOf = (row: Row): RevisionSummary => ({ id: row.id, parent: row.parent, note: row.note, createdAt: row.created_at.toISOString() });
const revisionOf = (row: Row): Revision => ({ ...summaryOf(row), content: row.content });

/**
 * The connection string with full TLS certificate verification made explicit.
 *
 * Neon's Vercel integration supplies `sslmode=require`, and nobody can edit that value. node-postgres 8 treats
 * `prefer`, `require` and `verify-ca` as `verify-full` (it checks the certificate chain and the host name) but
 * warns on every start that its next major version will give them libpq's weaker meaning: `require` encrypts
 * without checking who answers, `prefer` does not even insist on TLS. Rewriting them to `verify-full` keeps today's
 * protection when the driver is upgraded and silences the warning.
 *
 * A string with no sslmode or with `sslmode=disable` is left alone (the local PGlite server has no TLS), and so is
 * `no-verify`, which can only be an explicit choice. pg also ignores `channel_binding` in the string; channel binding
 * is not turned on here, because `verify-full` already rules out the man in the middle it guards against.
 */
export function withVerifiedTls(connectionString: string): string {
  return connectionString.replace(/([?&]sslmode=)(?:prefer|require|verify-ca)(?=&|#|$)/g, '$1verify-full');
}

/**
 * A store on the Postgres database at `connectionString`. TLS and the other connection settings come from the
 * connection string itself (Neon's carries sslmode; the local PGlite server needs none), with certificate
 * verification always on when the string asks for TLS (withVerifiedTls above).
 */
export function createPostgresStore(connectionString: string): ContentStore {
  const pool = new pg.Pool({
    connectionString: withVerifiedTls(connectionString),
    // Pages are built by several workers at once, each with its own pool; a few connections each is plenty.
    max: 3,
    // Bounded, so an unreachable database fails a read instead of hanging it. Ten seconds leaves room for a
    // suspended Neon compute to wake on the first attempt; callers retry on top of this (lib/content/index.ts).
    connectionTimeoutMillis: 10_000,
    query_timeout: 10_000,
    idleTimeoutMillis: 10_000,
    // Idle connections must not keep a build worker or a script alive.
    allowExitOnIdle: true,
  });
  // An idle connection that the server drops emits an error on the pool; without a listener it would crash the
  // process. The next query opens a fresh connection.
  pool.on('error', (error) => console.error('Content store: an idle database connection failed.', error));

  async function query(sql: string, params: unknown[] = []): Promise<Row[]> {
    try {
      return (await pool.query<Row>(sql, params)).rows;
    } catch (error) {
      if (codeOf(error) === UNDEFINED_TABLE) throw new MissingTableError();
      throw error;
    }
  }

  async function insert(sql: string, params: unknown[], base: string | null): Promise<Row[]> {
    if (base !== null && !isId(base)) throw new UnknownRevisionError(base);
    try {
      return await query(sql, params);
    } catch (error) {
      // The unique parent (or the single-root index) refused a second child: the base is not the newest anymore.
      if (codeOf(error) === UNIQUE_VIOLATION) throw new StaleBaseError(base);
      if (codeOf(error) === FOREIGN_KEY_VIOLATION && base !== null) throw new UnknownRevisionError(base);
      throw error;
    }
  }

  return {
    async latest() {
      const rows = await query(`select ${SUMMARY}, content from content_revisions order by id desc limit 1`);
      return rows[0] ? revisionOf(rows[0]) : null;
    },

    async get(id) {
      if (!isId(id)) return null;
      const rows = await query(`select ${SUMMARY}, content from content_revisions where id = $1`, [id]);
      return rows[0] ? revisionOf(rows[0]) : null;
    },

    async history({ limit = 50, before } = {}) {
      if (before !== undefined && !isId(before)) return [];
      const rows = await query(
        `select ${SUMMARY} from content_revisions where ($1::bigint is null or id < $1) order by id desc limit $2`,
        [before ?? null, Math.max(1, Math.min(500, Math.floor(limit)))],
      );
      return rows.map(summaryOf);
    },

    async save({ content, base, note = null }) {
      // The document goes over as JSON text: node-postgres would send a top-level array as a Postgres array.
      const rows = await insert(
        `insert into content_revisions (parent, content, note) values ($1, $2::jsonb, $3) returning ${SUMMARY}`,
        [base, JSON.stringify(content), note],
        base,
      );
      return summaryOf(rows[0]);
    },

    async restore({ id, base, note }) {
      if (!isId(id)) throw new UnknownRevisionError(id);
      // One statement, so the copy and the stale-base check happen together.
      const rows = await insert(
        `insert into content_revisions (parent, content, note)
         select $1, content, $3 from content_revisions where id = $2
         returning ${SUMMARY}`,
        [base, id, note ?? `Restored revision ${id}`],
        base,
      );
      if (!rows[0]) throw new UnknownRevisionError(id);
      return summaryOf(rows[0]);
    },

    close: () => pool.end(),
  };
}
