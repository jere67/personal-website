// What the editor does with the content, for server code: load, save, list, read and restore revisions.
// Callers (app/edit/actions.ts) check access first; nothing here does.
//
// Saving validates in two steps before anything is stored: the content schema (what the pages can render) and the
// save rules (lib/content/limits.ts). Restoring checks the schema only: the revision was accepted when it was saved,
// and save rules tightened since must not trap the owner on a broken newest revision.
//
// After a save or a restore, the public pages are regenerated and the call waits until they show it
// (lib/content/publish.ts).
import 'server-only';
import { BUNDLED_CONTENT } from '@/data/content';
import { ROUTES, pathOf } from '@/lib/assets';
import { getStore, revalidateContent } from './index';
import { pathOf as issuePath, saveIssues, saveRulesOf, type Issue } from './limits';
import { waitForRevision } from './publish';
import { contentSchema } from './schema';
import { StaleBaseError, UnknownRevisionError, type RevisionSummary } from './store';

export type { Issue, RevisionSummary };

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

export type Published =
  | { ok: true; revision: RevisionSummary; published: true }
  | { ok: true; revision: RevisionSummary; published: false; pending: string[] };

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

const schemaIssues = (content: unknown): Issue[] => {
  const result = contentSchema.safeParse(content);
  return result.success ? [] : result.error.issues.map((i) => ({ path: issuePath(i.path), message: i.message }));
};

/** The newest revision as editable text, read uncached; the bundled copy when nothing is saved yet. */
export async function loadEditorState(): Promise<EditorState> {
  const store = getStore();
  if (!store) return { database: 'none' };
  try {
    const newest = await store.latest();
    if (!newest) return { database: 'ok', base: null, revision: null, json: toJson(BUNDLED_CONTENT), issues: [] };
    const { content, ...revision } = newest;
    return { database: 'ok', base: newest.id, revision, json: toJson(content), issues: schemaIssues(content) };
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

async function publish(origin: string, revision: RevisionSummary): Promise<Published> {
  revalidateContent();
  const { published, pending } = await waitForRevision({
    origin,
    paths: ROUTES.map(pathOf),
    revision: revision.id,
    fetcher: fetch,
    timeout: PUBLISH_TIMEOUT_MS,
  });
  if (!published) console.warn(`Editor: revision ${revision.id} is saved, but ${pending.join(', ')} did not show it in time.`);
  return published ? { ok: true, revision, published } : { ok: true, revision, published, pending };
}

export async function saveDocument(
  input: { json: unknown; base: unknown; note: unknown },
  origin: string,
): Promise<Published | Failure> {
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
  const parsed = contentSchema.safeParse(document);
  if (!parsed.success) return { ok: false, error: 'invalid', issues: schemaIssues(document) };
  const issues = saveIssues(
    parsed.data,
    saveRulesOf({ BLOB_STORE_ID: process.env.BLOB_STORE_ID, BLOB_READ_WRITE_TOKEN: process.env.BLOB_READ_WRITE_TOKEN, VERCEL: process.env.VERCEL }),
  );
  if (issues.length) return { ok: false, error: 'invalid', issues };

  let revision: RevisionSummary;
  try {
    revision = await store.save({ content: parsed.data, base: input.base, note: cleanNote(input.note) });
  } catch (error) {
    if (error instanceof StaleBaseError) return CONFLICT;
    if (error instanceof UnknownRevisionError) return CONFLICT;
    return databaseFailure(error);
  }
  return publish(origin, revision);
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
    return { ok: true, revision, json: toJson(content), issues: schemaIssues(content) };
  } catch (error) {
    return databaseFailure(error);
  }
}

export async function restoreDocument(input: { id: unknown; base: unknown }, origin: string): Promise<Published | Failure> {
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
  return publish(origin, revision);
}
