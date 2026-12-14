// What the editor does with the content, for server code: load, save, list, read and restore revisions.
// Callers (app/edit/actions.ts) check access first; nothing here does.
//
// Saving validates in two steps before anything is stored: the content schema (what the pages can render) and the
// save rules (lib/content/limits.ts). Restoring checks the schema only: the revision was accepted when it was saved,
// and save rules tightened since must not trap the owner on a broken newest revision.
//
// A save or a restore marks the public pages stale (revalidateContent). Next.js applies that only once the Server
// Action that called it has finished, so the wait for the pages to show the new revision (awaitPublished, see
// lib/content/publish.ts) is a second call, which the editor makes as soon as the save returns.
import 'server-only';
import { BUNDLED_CONTENT } from '@/data/content';
import { ROUTES, pathOf } from '@/lib/assets';
import { getStore, revalidateContent } from './index';
import { pathOf as issuePath, saveIssues, saveRulesOf, type Issue, type SaveRules } from './limits';
import { waitForRevision } from './publish';
import { contentSchema } from './schema';
import { StaleBaseError, UnknownRevisionError, type RevisionSummary } from './store';

export type { Issue, RevisionSummary, SaveRules };

export type EditorState =
  | { database: 'none' }
  | { database: 'error'; message: string }
  | {
      database: 'ok';
      /** The revision the text is based on; null when nothing is saved yet and the text is the bundled copy. */
      base: string | null;
      revision: RevisionSummary | null;
      json: string;
      /** Why the newest revision does not pass the schema, if it does not: the owner fixes it here or restores. */
      issues: Issue[];
    };

export type Failure =
  | { ok: false; error: 'denied'; message: string }
  | { ok: false; error: 'invalid'; issues: Issue[] }
  | { ok: false; error: 'conflict'; message: string }
  | { ok: false; error: 'not-found'; message: string }
  | { ok: false; error: 'no-database'; message: string }
  | { ok: false; error: 'database'; message: string };

export type Saved = { ok: true; revision: RevisionSummary };
export type Publication = { ok: true; published: true } | { ok: true; published: false; pending: string[] };

/** How long a save waits for the public pages to show it. A regeneration normally takes a second or two. */
const PUBLISH_TIMEOUT_MS = 30_000;
const NOTE_MAX = 200;
const PAGE_SIZE = 20;

const NO_DATABASE: Failure = {
  ok: false,
  error: 'no-database',
  message: 'No content database is configured (DATABASE_URL is not set), so nothing can be saved here.',
};
const CONFLICT: Failure = {
  ok: false,
  error: 'conflict',
  message: 'Someone saved a newer revision after this text was loaded. Nothing was saved.',
};

const toJson = (content: unknown) => `${JSON.stringify(content, null, 2)}\n`;
const describe = (error: unknown) => (error instanceof Error ? error.message : String(error));

function databaseFailure(error: unknown): Failure {
  console.error('Editor: the content database failed.', error);
  return { ok: false, error: 'database', message: `The content database could not be used: ${describe(error)}` };
}

/**
 * The save rules of this deployment. Also handed to the editor's browser side, which checks a draft against the
 * same rules as the owner types; nothing in them is secret (the Blob host is in every uploaded image's address).
 */
export function currentSaveRules(): SaveRules {
  const { BLOB_STORE_ID, BLOB_READ_WRITE_TOKEN, VERCEL, DATABASE_URL } = process.env;
  return saveRulesOf({ BLOB_STORE_ID, BLOB_READ_WRITE_TOKEN, VERCEL, DATABASE_URL });
}

const schemaIssues = (content: unknown): Issue[] => {
  const result = contentSchema.safeParse(content);
  return result.success ? [] : result.error.issues.map((i) => ({ path: issuePath(i.path), message: i.message }));
};

/**
 * A stored document as text. Postgres's jsonb does not keep key order, so a document that passes the schema is
 * written in the schema's order (which zod's output follows); one that does not is shown as stored.
 */
function documentText(content: unknown) {
  const parsed = contentSchema.safeParse(content);
  return toJson(parsed.success ? parsed.data : content);
}

/** The newest revision as editable text, read uncached; the bundled copy when nothing is saved yet. */
export async function loadEditorState(): Promise<EditorState> {
  const store = getStore();
  if (!store) return { database: 'none' };
  try {
    const newest = await store.latest();
    if (!newest) return { database: 'ok', base: null, revision: null, json: toJson(BUNDLED_CONTENT), issues: [] };
    const { content, ...revision } = newest;
    return { database: 'ok', base: newest.id, revision, json: documentText(content), issues: schemaIssues(content) };
  } catch (error) {
    console.error('Editor: reading the newest revision failed.', error);
    return { database: 'error', message: describe(error) };
  }
}

function cleanNote(note: unknown) {
  const text = typeof note === 'string' ? note.trim().slice(0, NOTE_MAX) : '';
  return text || null;
}
const isBase = (base: unknown): base is string | null => base === null || (typeof base === 'string' && /^\d{1,19}$/.test(base));

/** Saved: mark the pages stale. Next.js applies it when the calling Server Action finishes. */
function saved(revision: RevisionSummary): Saved {
  revalidateContent();
  return { ok: true, revision };
}

/**
 * Waits until every public page shows revision `id` (or a newer one). Call it in a request after the one that
 * saved: the pages are marked stale only when that one has finished.
 */
export async function awaitPublished(id: unknown, origin: string): Promise<Publication | Extract<Failure, { error: 'not-found' }>> {
  if (typeof id !== 'string' || !/^\d{1,19}$/.test(id)) return { ok: false, error: 'not-found', message: `There is no revision ${String(id)}.` };
  const { published, pending } = await waitForRevision({
    origin,
    paths: ROUTES.map(pathOf),
    revision: id,
    fetcher: fetch,
    timeout: PUBLISH_TIMEOUT_MS,
  });
  if (published) return { ok: true, published };
  console.warn(`Editor: revision ${id} is saved, but ${pending.join(', ')} did not show it within ${PUBLISH_TIMEOUT_MS / 1000} s.`);
  return { ok: true, published, pending };
}

export async function saveDocument(input: { json: unknown; base: unknown; note: unknown }): Promise<Saved | Failure> {
  const store = getStore();
  if (!store) return NO_DATABASE;
  if (typeof input.json !== 'string' || !isBase(input.base)) {
    return { ok: false, error: 'invalid', issues: [{ path: '', message: 'The request was malformed.' }] };
  }
  let document: unknown;
  try {
    document = JSON.parse(input.json);
  } catch (error) {
    return { ok: false, error: 'invalid', issues: [{ path: '', message: `Not valid JSON: ${describe(error)}` }] };
  }
  // The schema and the save rules together, so every problem is listed at once.
  const issues = saveIssues(document, currentSaveRules());
  if (issues.length) return { ok: false, error: 'invalid', issues };
  const parsed = contentSchema.parse(document);

  let revision: RevisionSummary;
  try {
    revision = await store.save({ content: parsed, base: input.base, note: cleanNote(input.note) });
  } catch (error) {
    if (error instanceof StaleBaseError) return CONFLICT;
    if (error instanceof UnknownRevisionError) return CONFLICT;
    return databaseFailure(error);
  }
  return saved(revision);
}

export async function listRevisions(before: unknown): Promise<{ ok: true; items: RevisionSummary[]; next: string | null } | Failure> {
  const store = getStore();
  if (!store) return NO_DATABASE;
  if (before !== null && !(typeof before === 'string' && /^\d{1,19}$/.test(before))) return { ok: true, items: [], next: null };
  try {
    const rows = await store.history({ limit: PAGE_SIZE + 1, before: before ?? undefined });
    const items = rows.slice(0, PAGE_SIZE);
    return { ok: true, items, next: rows.length > PAGE_SIZE ? items[items.length - 1].id : null };
  } catch (error) {
    return databaseFailure(error);
  }
}

export async function readRevision(id: unknown): Promise<{ ok: true; revision: RevisionSummary; json: string; issues: Issue[] } | Failure> {
  const store = getStore();
  if (!store) return NO_DATABASE;
  try {
    const found = typeof id === 'string' ? await store.get(id) : null;
    if (!found) return { ok: false, error: 'not-found', message: `There is no revision ${String(id)}.` };
    const { content, ...revision } = found;
    return { ok: true, revision, json: documentText(content), issues: schemaIssues(content) };
  } catch (error) {
    return databaseFailure(error);
  }
}

export async function restoreDocument(input: { id: unknown; base: unknown }): Promise<Saved | Failure> {
  const store = getStore();
  if (!store) return NO_DATABASE;
  if (typeof input.id !== 'string' || !isBase(input.base)) {
    return { ok: false, error: 'invalid', issues: [{ path: '', message: 'The request was malformed.' }] };
  }
  let revision: RevisionSummary;
  try {
    const old = await store.get(input.id);
    if (!old) return { ok: false, error: 'not-found', message: `There is no revision ${input.id}.` };
    // The pages render only what passes the schema: restoring a revision they cannot render would break them.
    const issues = schemaIssues(old.content);
    if (issues.length) return { ok: false, error: 'invalid', issues };
    revision = await store.restore({ id: input.id, base: input.base });
  } catch (error) {
    if (error instanceof StaleBaseError) return CONFLICT;
    if (error instanceof UnknownRevisionError) return { ok: false, error: 'not-found', message: describe(error) };
    return databaseFailure(error);
  }
  return saved(revision);
}
