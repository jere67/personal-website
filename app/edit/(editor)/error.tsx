'use client';
// If the editor itself fails while drawing, say so plainly. The draft is in this browser's storage (kept as the
// owner types), so reloading brings it back.
import { useEffect } from 'react';

export default function EditorError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('Editor: drawing the editor failed.', error);
  }, [error]);
  return (
    <main className="ed-notice-page">
      <div className="ed-notice-card">
        <p className="ed-brand">Editor</p>
        <h1>Something went wrong in the editor</h1>
        <p>Your changes are kept in this browser. Reload the page to carry on: the editor offers to restore them.</p>
        <button type="button" className="ed-btn primary" onClick={() => (reset(), location.reload())}>Reload the editor</button>
      </div>
    </main>
  );
}
