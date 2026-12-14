'use client';
// The raw editor: the whole content document as JSON, saved as a new revision; the revision history with restore;
// and an upload form per kind of image, which answers with the value to paste into the document.
// Deliberately plain. The designed editor replaces this view but can keep it as an advanced fallback.
import Link from 'next/link';
import { useState } from 'react';
import type { EditorState, Issue, RevisionSummary } from '@/lib/content/editor';
import { IMAGE_KINDS, MAX_UPLOAD_BYTES, type ImageKind } from '@/lib/images/kinds';
import { awaitPublished, listHistory, loadEditorState, readRevision, restoreRevision, saveContent } from '../actions';

type Status =
  | { tone: 'ok' | 'error'; text: string }
  | { tone: 'conflict'; text: string }
  | { tone: 'denied'; text: string };

type Result = Awaited<ReturnType<typeof saveContent>>;

const when = (iso: string) => new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });

/** The status line once the public pages have (or have not) picked up a saved revision. */
async function publication(id: string, verb: string): Promise<Status> {
  const result = await awaitPublished(id);
  if (!result.ok) return { tone: result.error === 'denied' ? 'denied' : 'error', text: `${verb} revision ${id}. ${result.message}` };
  return result.published
    ? { tone: 'ok', text: `${verb} revision ${id}. The public pages show it now.` }
    : {
        tone: 'error',
        text:
          `${verb} revision ${id}, but ${result.pending.join(', ')} did not show it within 30 seconds. ` +
          'Visitors keep seeing the previous version until the pages are regenerated, which is tried again on the next visit. ' +
          'Check the server log if this lasts.',
      };
}

interface History {
  items: RevisionSummary[];
  next: string | null;
}

export function Editor({
  initial,
  history: initialHistory,
  kinds,
}: {
  initial: EditorState;
  history: History | null;
  kinds: Record<ImageKind, string>;
}) {
  const [state, setState] = useState(initial);
  const [json, setJson] = useState(initial.database === 'ok' ? initial.json : '');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  const [issues, setIssues] = useState<Issue[]>(initial.database === 'ok' ? initial.issues : []);
  const [history, setHistory] = useState<History | null>(initialHistory);
  const [viewing, setViewing] = useState<{ revision: RevisionSummary; json: string } | null>(null);

  const base = state.database === 'ok' ? state.base : null;

  /** Turns a refusal or failure into a status line, and the issues list when there are issues. */
  function handleFailure(result: Exclude<Result, { ok: true }>) {
    setIssues([]);
    switch (result.error) {
      case 'denied':
        setStatus({ tone: 'denied', text: result.message });
        break;
      case 'invalid':
        setIssues(result.issues);
        setStatus({ tone: 'error', text: `Nothing was saved: ${result.issues.length} problem${result.issues.length === 1 ? '' : 's'} below.` });
        break;
      case 'conflict':
        setStatus({ tone: 'conflict', text: result.message });
        // Show the revision that got in first.
        void listHistory(null).then((listed) => listed.ok && setHistory({ items: listed.items, next: listed.next }));
        break;
      default:
        setStatus({ tone: 'error', text: result.message });
    }
  }

  async function refresh(keepStatus = true) {
    const [loaded, listed] = await Promise.all([loadEditorState(), listHistory(null)]);
    if (loaded.ok) {
      setState(loaded.state);
      setJson(loaded.state.database === 'ok' ? loaded.state.json : '');
      setIssues(loaded.state.database === 'ok' ? loaded.state.issues : []);
    } else {
      setStatus({ tone: 'denied', text: loaded.message });
    }
    if (listed.ok) setHistory({ items: listed.items, next: listed.next });
    if (!keepStatus) setStatus(null);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setStatus({ tone: 'ok', text: 'Saving…' });
    try {
      const result = await saveContent({ json, base, note });
      if (!result.ok) return handleFailure(result);
      setIssues([]);
      setNote('');
      setState((s) => (s.database === 'ok' ? { ...s, base: result.revision.id, revision: result.revision, issues: [] } : s));
      setStatus({ tone: 'ok', text: `Saved revision ${result.revision.id}. Waiting for the public pages to show it…` });
      const [listed, published] = await Promise.all([listHistory(null), publication(result.revision.id, 'Saved')]);
      if (listed.ok) setHistory({ items: listed.items, next: listed.next });
      setStatus(published);
    } finally {
      setBusy(false);
    }
  }

  async function reload() {
    if (!window.confirm('Load the newest revision? Your unsaved changes in the box are replaced.')) return;
    setBusy(true);
    try {
      await refresh(false);
    } finally {
      setBusy(false);
    }
  }

  async function restore(revision: RevisionSummary) {
    if (!window.confirm(`Restore revision ${revision.id}? It is saved again as a new revision, and the box is reloaded with it.`)) return;
    setBusy(true);
    setStatus({ tone: 'ok', text: `Restoring revision ${revision.id}…` });
    try {
      const result = await restoreRevision({ id: revision.id, base });
      if (!result.ok) return handleFailure(result);
      await refresh();
      setStatus({ tone: 'ok', text: `Restored revision ${revision.id} as revision ${result.revision.id}. Waiting for the public pages to show it…` });
      setStatus(await publication(result.revision.id, `Restored revision ${revision.id} as`));
    } finally {
      setBusy(false);
    }
  }

  async function view(revision: RevisionSummary) {
    const result = await readRevision(revision.id);
    if (result.ok) setViewing({ revision: result.revision, json: result.json });
    else if (result.error === 'denied' || result.error === 'not-found' || result.error === 'database' || result.error === 'no-database') {
      setStatus({ tone: result.error === 'denied' ? 'denied' : 'error', text: result.message });
    }
  }

  async function more() {
    if (!history?.next) return;
    const listed = await listHistory(history.next);
    if (listed.ok) setHistory({ items: [...history.items, ...listed.items], next: listed.next });
  }

  return (
    <>
      {state.database === 'none' && (
        <p className="ed-notice" role="status">
          No content database is configured (<code>DATABASE_URL</code> is not set), so nothing can be saved here. The
          site shows the bundled content, <code>data/content.ts</code>. Image uploads still work.
        </p>
      )}
      {state.database === 'error' && (
        <p className="ed-notice" role="alert">
          The content database could not be read: {state.message}
        </p>
      )}

      {state.database === 'ok' && (
        <section aria-labelledby="ed-doc">
          <h2 id="ed-doc">Content</h2>
          <p className="ed-meta">
            {state.revision
              ? `Editing revision ${state.revision.id}, saved ${when(state.revision.createdAt)}${state.revision.note ? `: “${state.revision.note}”` : ''}.`
              : 'Nothing is saved yet: this is the bundled content. Saving stores it as the first revision.'}
          </p>
          {state.issues.length > 0 && (
            <p className="ed-notice" role="alert">
              This revision does not match the content schema, so the public pages cannot be rendered from it: they keep
              showing the last version that could. Fix the problems listed below and save, or restore an earlier revision.
            </p>
          )}
          <form onSubmit={save} className="ed-form">
            <label htmlFor="ed-json">Content document (JSON)</label>
            <textarea
              id="ed-json"
              value={json}
              onChange={(e) => setJson(e.target.value)}
              spellCheck={false}
              autoComplete="off"
              aria-describedby="ed-issues"
              aria-invalid={issues.length > 0}
            />
            <label htmlFor="ed-note">Note (optional, shown in the history)</label>
            <input id="ed-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
            <div className="ed-row">
              <button type="submit" className="ed-button" disabled={busy}>Save</button>
              {status?.tone === 'conflict' && (
                <button type="button" className="ed-button" onClick={reload} disabled={busy}>Load the newest revision</button>
              )}
            </div>
          </form>
        </section>
      )}

      <div className="ed-status" role="status" aria-live="polite">
        {status && (
          <p className={`ed-${status.tone}`}>
            {status.text}
            {status.tone === 'denied' && <> <Link href="/edit">Sign in again</Link>.</>}
            {status.tone === 'conflict' && ' Load the newest revision and apply your change again; copy your text first if you need it.'}
          </p>
        )}
        <ul id="ed-issues" className="ed-issues">
          {issues.map((issue, i) => (
            <li key={i}>
              <code>{issue.path || '(document)'}</code>: {issue.message}
            </li>
          ))}
        </ul>
      </div>

      {history && (
        <section aria-labelledby="ed-history">
          <h2 id="ed-history">History</h2>
          {history.items.length === 0 ? (
            <p>No revisions yet.</p>
          ) : (
            <ol className="ed-history">
              {history.items.map((revision) => (
                <li key={revision.id}>
                  <span>
                    <strong>{revision.id}</strong> · {when(revision.createdAt)}
                    {revision.note && <> · {revision.note}</>}
                    {revision.id === base && <> · <em>newest</em></>}
                  </span>
                  <span className="ed-row">
                    <button type="button" className="ed-button" onClick={() => view(revision)} disabled={busy}>
                      View<span className="sr"> revision {revision.id}</span>
                    </button>
                    {revision.id !== base && (
                      <button type="button" className="ed-button" onClick={() => restore(revision)} disabled={busy}>
                        Restore<span className="sr"> revision {revision.id}</span>
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          )}
          {history.next && (
            <button type="button" className="ed-button" onClick={more} disabled={busy}>Older revisions</button>
          )}
          {viewing && (
            <div className="ed-form">
              <label htmlFor="ed-view">Revision {viewing.revision.id} (read only)</label>
              <textarea id="ed-view" value={viewing.json} readOnly spellCheck={false} />
              <div className="ed-row">
                <button type="button" className="ed-button" onClick={() => setViewing(null)}>Close</button>
              </div>
            </div>
          )}
        </section>
      )}

      <section aria-labelledby="ed-uploads">
        <h2 id="ed-uploads">Images</h2>
        <p className="ed-meta">
          Each upload is resized, stripped of its metadata (including any GPS position) and stored as WebP. Paste the
          value it returns into the document where the label says. Files up to {MAX_UPLOAD_BYTES / 1_000_000} MB.
        </p>
        {IMAGE_KINDS.map((kind) => (
          <Upload key={kind} kind={kind} label={kinds[kind]} />
        ))}
      </section>
    </>
  );
}

function Upload({ kind, label }: { kind: ImageKind; label: string }) {
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const id = `ed-up-${kind}`;

  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = new FormData(event.currentTarget).get('file');
    if (!(file instanceof File) || !file.size) return setResult({ ok: false, text: 'Choose a file first.' });
    if (file.size > MAX_UPLOAD_BYTES) {
      return setResult({ ok: false, text: `The file is larger than ${MAX_UPLOAD_BYTES / 1_000_000} MB. Shrink it before uploading.` });
    }
    setBusy(true);
    setResult(null);
    try {
      const response = await fetch(`/api/edit/upload?kind=${kind}`, { method: 'POST', body: file, headers: { 'Content-Type': file.type || 'application/octet-stream' } });
      const body = (await response.json().catch(() => null)) as { value?: unknown; error?: string } | null;
      setResult(
        response.ok && body && 'value' in body
          ? { ok: true, text: JSON.stringify(body.value, null, 2) }
          : { ok: false, text: body?.error ?? `The upload failed (HTTP ${response.status}).` },
      );
    } catch {
      setResult({ ok: false, text: 'The upload did not reach the server.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="ed-upload" onSubmit={upload} aria-labelledby={`${id}-label`}>
      <label id={`${id}-label`} htmlFor={id}>{label}</label>
      <div className="ed-row">
        <input id={id} name="file" type="file" accept="image/*" />
        <button type="submit" className="ed-button" disabled={busy}>Upload</button>
      </div>
      {result && (
        result.ok ? (
          <div className="ed-row">
            <output htmlFor={id}><pre>{result.text}</pre></output>
            <button type="button" className="ed-button" onClick={() => navigator.clipboard.writeText(result.text)}>Copy</button>
          </div>
        ) : (
          <p className="ed-error" role="alert">{result.text}</p>
        )
      )}
    </form>
  );
}
