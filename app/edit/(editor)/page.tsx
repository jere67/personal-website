// The content editor: owner only. Signed out, it explains and offers "Sign in with GitHub"; signed in, it edits the
// content document as JSON, saves and restores revisions, and uploads images (./Editor.tsx).
//
// Rendered per request (it reads the session cookie). It never reads the content through getContent(), so it keeps
// working when the newest revision cannot be rendered: that is when the owner needs it most.
import { currentOwner, getAuthSetup } from '@/lib/auth';
import { listRevisions, loadEditorState } from '@/lib/content/editor';
import { KIND_FIELDS } from '@/lib/images/kinds';
import { signOut } from '../actions';
import { Editor } from './Editor';

/** A save waits up to 30 seconds for the public pages to show it (lib/content/editor.ts). */
export const maxDuration = 60;

/** Messages for the callback's ?signin= codes. Fixed text: nothing from the address is shown. */
const SIGN_IN_MESSAGES: Record<string, string> = {
  'not-owner': 'That GitHub account is not the site owner’s. Only the owner can use the editor; no session was created.',
  state: 'That sign-in expired or was already used. Start again.',
  declined: 'Sign-in was cancelled on GitHub.',
  github: 'GitHub did not complete the sign-in. Try again in a moment.',
};

export default async function EditPage({ searchParams }: { searchParams: Promise<{ signin?: string | string[] }> }) {
  const setup = getAuthSetup();
  const signin = (await searchParams).signin;
  const notice = typeof signin === 'string' ? SIGN_IN_MESSAGES[signin] : undefined;

  if (!setup.ok) {
    return (
      <main className="ed-main">
        <h1>Editor</h1>
        {setup.reason === 'preview' ? (
          <p role="status">
            Signing in is not available on preview deployments. Their addresses are not registered with the GitHub
            sign-in; use the editor on the production site, or on http://localhost:3000 locally.
          </p>
        ) : setup.reason === 'missing' ? (
          <p role="status">
            Signing in is not configured on this deployment. Missing: {setup.missing.map((name, i) => (
              <span key={name}>{i > 0 && ', '}<code>{name}</code></span>
            ))}.
          </p>
        ) : (
          <p role="status">
            Signing in is not configured correctly: <code>SESSION_SECRET</code> must be at least 32 random bytes,
            base64-encoded.
          </p>
        )}
      </main>
    );
  }

  const owner = await currentOwner();
  if (!owner) {
    return (
      <main className="ed-main">
        <h1>Editor</h1>
        {notice && <p className="ed-notice" role="alert">{notice}</p>}
        <p>This is where the site’s owner edits its content. Signing in needs the owner’s GitHub account.</p>
        {/* A plain link to a Route Handler, which redirects to GitHub. (The lint rule takes /api for a page because
            the site's optional catch-all route matches every address.) */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <p><a className="ed-button" href="/api/auth/github">Sign in with GitHub</a></p>
      </main>
    );
  }

  const state = await loadEditorState();
  const history = state.database === 'ok' ? await listRevisions(null) : null;

  return (
    <main className="ed-main">
      <header className="ed-head">
        <h1>Editor</h1>
        <p>
          Signed in as <strong>{owner.login || 'the owner'}</strong> (GitHub)
        </p>
        <form action={signOut}>
          <button type="submit" className="ed-button">Sign out</button>
        </form>
      </header>
      <Editor initial={state} history={history?.ok ? { items: history.items, next: history.next } : null} kinds={KIND_FIELDS} />
    </main>
  );
}
