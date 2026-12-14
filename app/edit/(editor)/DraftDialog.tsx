'use client';
// Changes this browser kept from an earlier visit that were never saved: restore them or discard them.
import { useEffect, useRef } from 'react';
import { shapeProblems } from '@/lib/editor/check';
import type { Draft } from '@/lib/editor/drafts';
import { When } from './History';

export function DraftDialog({
  offer,
  base,
  onRestore,
  onDiscard,
}: {
  offer: { draft: Draft; stale: boolean };
  base: string | null;
  onRestore: (draft: Draft) => void;
  onDiscard: (draft: Draft) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const restoreButton = useRef<HTMLButtonElement>(null);
  const { draft, stale } = offer;
  const fits = shapeProblems(draft.content).length === 0;

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    // Restoring loses nothing, so it is the choice under the keyboard.
    restoreButton.current?.focus();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="ed-dialog"
      aria-labelledby="ed-draft-title"
      aria-describedby="ed-draft-text"
      // A choice is needed: Escape does not close it. (A browser may close it anyway on a second Escape; it opens
      // again, since the draft is kept from being overwritten only until the owner chooses.)
      onCancel={(event) => event.preventDefault()}
      onClose={() => requestAnimationFrame(() => dialog.current?.isConnected && !dialog.current.open && dialog.current.showModal())}
    >
      <h2 id="ed-draft-title">{stale ? 'Unsaved changes on an older version' : 'You have unsaved changes'}</h2>
      <div id="ed-draft-text">
        <p>
          This browser kept changes you made on <When iso={new Date(draft.savedAt).toISOString()} /> that were not saved.
        </p>
        {stale && (
          <p>
            You made them on {draft.base ? `version ${draft.base}` : 'the built-in content'}, and {base ? `version ${base}` : 'a newer version'} has
            been saved since. Restoring puts your changes in the editor in place of it; saving them then replaces it, including anything that
            changed in it.
          </p>
        )}
        {!fits && <p className="ed-dialog-warn">They no longer fit the site’s content, so they cannot be restored.</p>}
      </div>
      <div className="ed-dialog-actions">
        <button type="button" className="ed-btn quiet" onClick={() => onDiscard(draft)}>Discard them</button>
        {fits && (
          <button type="button" className="ed-btn primary" ref={restoreButton} onClick={() => onRestore(draft)}>
            Restore them
          </button>
        )}
      </div>
    </dialog>
  );
}
