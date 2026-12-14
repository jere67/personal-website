'use server';
// The editor's Server Actions. Every one checks access itself, first (requireOwner: the session and the request's
// Origin), whatever the page that shows its control has checked. Refusals come back as typed results rather than
// thrown errors, because Next.js hides thrown errors' messages in production.
//
// Server Actions rather than Route Handlers: they are called like functions from the editor, Next.js accepts them
// only as POST and compares their Origin with the Host, and they need no URL design. Image upload is the exception
// (app/api/edit/upload), because it streams a raw body with its own size limit.
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AccessDenied, getAuthSetup, requireOwner } from '@/lib/auth';
import * as editor from '@/lib/content/editor';

type Denied = { ok: false; error: 'denied'; message: string };

async function guarded<T>(work: (origin: string) => Promise<T>): Promise<T | Denied> {
  let origin: string;
  try {
    origin = (await requireOwner()).config.origin;
  } catch (error) {
    if (error instanceof AccessDenied) return { ok: false, error: 'denied', message: error.message };
    throw error;
  }
  return work(origin);
}

export async function loadEditorState() {
  return guarded(async () => ({ ok: true as const, state: await editor.loadEditorState() }));
}

export async function saveContent(input: { json: string; base: string | null; note: string }) {
  return guarded(() => editor.saveDocument(input));
}

export async function listHistory(before: string | null) {
  return guarded(() => editor.listRevisions(before));
}

export async function readRevision(id: string) {
  return guarded(() => editor.readRevision(id));
}

export async function restoreRevision(input: { id: string; base: string | null }) {
  return guarded(() => editor.restoreDocument(input));
}

/**
 * Waits until the public pages show revision `id`. A separate call from the save on purpose: Next.js marks the
 * pages stale only after the saving action has finished (see lib/content/editor.ts).
 */
export async function awaitPublished(id: string) {
  return guarded((origin) => editor.awaitPublished(id, origin));
}

/** Ends the session. Needs no session itself: it only deletes this browser's own cookie. */
export async function signOut() {
  const setup = getAuthSetup();
  if (setup.ok) {
    const { config } = setup;
    (await cookies()).delete({ name: config.cookies.session, path: '/', secure: config.secureCookies });
  }
  redirect('/edit');
}
