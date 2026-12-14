// The content editor: owner only. Signed out, it explains and offers "Sign in with GitHub"; signed in, it shows the
// forms beside a live preview (./Editor.tsx).
//
// Rendered per request (it reads the session cookie). It never reads the content through getContent(), so it keeps
// working when the newest revision cannot be rendered: that is when the owner needs it most.
import { currentOwner, getAuthSetup } from '@/lib/auth';
import { currentSaveRules, listRevisions, loadEditorState } from '@/lib/content/editor';
import { BUNDLED_CONTENT } from '@/data/content';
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

/** A page of its own for the states with no editor: signed out, signing in unavailable, the database unreadable. */
function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="ed-notice-page">
      <div className="ed-notice-card">
        <p className="ed-brand">Editor</p>
        <h1>{title}</h1>
        {children}
      </div>
    </main>
  );
}

export default async function EditPage({ searchParams }: { searchParams: Promise<{ signin?: string | string[] }> }) {
  const setup = getAuthSetup();
  const signin = (await searchParams).signin;
  const notice = typeof signin === 'string' ? SIGN_IN_MESSAGES[signin] : undefined;

  if (!setup.ok) {
    return (
      <Notice title="Signing in is not available here">
        {setup.reason === 'preview' ? (
          <p>
            Preview deployments cannot sign in: their addresses are not registered with the GitHub sign-in. Use the editor on the
            production site, or on http://localhost:3000 when running the site on your computer.
          </p>
        ) : setup.reason === 'missing' ? (
          <p>
            Signing in is not set up on this deployment. Missing:{' '}
            {setup.missing.map((name, i) => (
              <span key={name}>{i > 0 && ', '}<code>{name}</code></span>
            ))}
            .
          </p>
        ) : (
          <p>
            Signing in is not set up correctly: <code>SESSION_SECRET</code> must be at least 32 random bytes, base64-encoded.
          </p>
        )}
      </Notice>
    );
  }

  const owner = await currentOwner();
  if (!owner) {
    return (
      <Notice title="Sign in to edit the site">
        {notice && <p className="ed-banner bad" role="alert">{notice}</p>}
        <p>Only the site’s owner can use the editor. Signing in needs the owner’s GitHub account.</p>
        {/* A plain link to a Route Handler, which redirects to GitHub. (The lint rule takes /api for a page because
            the site's optional catch-all route matches every address.) */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className="ed-btn primary" href="/api/auth/github">Sign in with GitHub</a>
      </Notice>
    );
  }

  const state = await loadEditorState();
  if (state.database === 'error') {
    return (
      <Notice title="The content could not be read">
        <p>The content database did not answer, so the editor cannot open. The site keeps showing its last version.</p>
        <p className="ed-page-hint"><code>{state.message}</code></p>
        {/* A full reload, which reads the database again. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className="ed-btn" href="/edit">Try again</a>
      </Notice>
    );
  }

  const history = state.database === 'ok' ? await listRevisions(null) : null;
  const json = state.database === 'ok' ? state.json : `${JSON.stringify(BUNDLED_CONTENT, null, 2)}\n`;

  return (
    <Editor
      login={owner.login}
      database={state.database}
      base={state.database === 'ok' ? state.base : null}
      revision={state.database === 'ok' ? state.revision : null}
      json={json}
      history={history?.ok ? { items: history.items, next: history.next } : null}
      saveRules={currentSaveRules()}
    />
  );
}
