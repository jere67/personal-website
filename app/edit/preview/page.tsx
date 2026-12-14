// The editor's live preview: the site's own pages, rendered in a frame inside /edit from the owner's unsaved draft
// (./PreviewRoot.tsx). Owner only, like the editor; it holds no content of its own, only what the editor sends it.
// Rendered per request (it reads the session cookie), never cached or indexed, and only the editor's own origin
// may frame it (next.config.js).
import type { Metadata } from 'next';
import { currentOwner } from '@/lib/auth';
import { PREPAINT } from '@/lib/prepaint';
import { PREVIEW_PREPAINT } from './prepaint';
import { PreviewRoot } from './PreviewRoot';

export const metadata: Metadata = {
  title: 'Preview',
  robots: { index: false, follow: false },
};

export default async function PreviewPage() {
  if (!(await currentOwner())) {
    return (
      <main className="pv-refused">
        <p>The preview is part of the editor. Sign in at /edit to see it.</p>
      </main>
    );
  }
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: PREPAINT }} />
      <script dangerouslySetInnerHTML={{ __html: PREVIEW_PREPAINT }} />
      <PreviewRoot />
    </>
  );
}
