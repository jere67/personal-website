// Unsaved work, kept in the browser (localStorage) while the owner edits, so that a reload, a closed tab or an
// expired session does not lose it. One draft per version it was started from (its base revision), so a draft
// started on an older version is never mistaken for one on the newest: the editor offers it separately and says so.
//
// Plain TypeScript over a Storage-like object, so `node --test` covers it.

export interface Draft {
  /** The revision the draft was started from; null when nothing was saved yet (the bundled content). */
  base: string | null;
  /** When it was last written, in milliseconds since 1970. */
  savedAt: number;
  content: unknown;
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

const PREFIX = 'edit-draft:v1:';
export const draftKey = (base: string | null) => PREFIX + (base ?? 'first');

/** Keeps the draft. False when the browser refused (storage full or blocked); the editor then says so. */
export function writeDraft(store: Store, base: string | null, content: unknown, now = Date.now()): boolean {
  try {
    store.setItem(draftKey(base), JSON.stringify({ base, savedAt: now, content } satisfies Draft));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft(store: Store, base: string | null) {
  try {
    store.removeItem(draftKey(base));
  } catch {
    // Blocked storage holds nothing to clear.
  }
}

/** Every draft kept, newest first. Entries that cannot be read are skipped. */
export function readDrafts(store: Store): Draft[] {
  const drafts: Draft[] = [];
  try {
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (!key?.startsWith(PREFIX)) continue;
      try {
        const draft = JSON.parse(store.getItem(key) ?? '') as Draft;
        if (draft && typeof draft.savedAt === 'number' && draft.content && typeof draft.content === 'object') drafts.push(draft);
      } catch {
        // Not ours, or damaged.
      }
    }
  } catch {
    return [];
  }
  return drafts.sort((a, b) => b.savedAt - a.savedAt);
}

/**
 * The draft to offer when the editor opens on `base` with `current`: one started on the same version that differs
 * from it, or else the newest started on another version (`stale`: saving it would replace what was saved since).
 * Null when there is nothing worth offering.
 */
export function draftToOffer(drafts: Draft[], base: string | null, current: unknown): { draft: Draft; stale: boolean } | null {
  const text = JSON.stringify(current);
  const same = drafts.find((d) => d.base === base);
  if (same && JSON.stringify(same.content) !== text) return { draft: same, stale: false };
  const other = drafts.find((d) => d.base !== base && JSON.stringify(d.content) !== text);
  return other ? { draft: other, stale: true } : null;
}
