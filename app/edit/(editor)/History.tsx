'use client';
// Every saved version, newest first: look at one in the preview, or restore it as a new version.
import { useRef, useState, useSyncExternalStore } from 'react';
import type { RevisionSummary } from '@/lib/content/store';
import { listHistory } from '../actions';
import type { Viewing } from './Editor';
import { Problem, Remove } from './icons';

export interface HistoryList {
  items: RevisionSummary[];
  next: string | null;
}

const noSubscription = () => () => {};
const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** A time in the owner's own time zone, which only the browser knows: the server renders the date alone, in UTC. */
export function When({ iso }: { iso: string }) {
  const local = useSyncExternalStore(noSubscription, () => DATE.format(new Date(iso)), () => iso.slice(0, 10));
  return <time dateTime={iso}>{local}</time>;
}

export function History({
  list,
  setList,
  current,
  viewing,
  broken,
  dirty,
  canRestore,
  onView,
  onClose,
  onRestore,
}: {
  list: HistoryList | null;
  setList: (list: HistoryList) => void;
  current: string | null;
  viewing: Viewing | null;
  broken: string[];
  dirty: boolean;
  canRestore: boolean;
  onView: (id: string) => Promise<string | null>;
  onClose: () => void;
  onRestore: (viewing: Viewing) => Promise<string | null>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const confirm = useRef<HTMLDialogElement>(null);

  async function more() {
    if (!list?.next) return;
    setBusy('more');
    const result = await listHistory(list.next).catch(() => null);
    setBusy(null);
    if (result?.ok) setList({ items: [...list.items, ...result.items], next: result.next });
    else setFailure(result && 'message' in result ? result.message : 'Older versions could not be loaded. Try again.');
  }

  async function view(id: string) {
    setBusy(id);
    setFailure(null);
    const problem = await onView(id).catch(() => 'That version could not be loaded. Try again.');
    setBusy(null);
    if (problem) setFailure(problem);
  }

  async function restore() {
    if (!viewing) return;
    setBusy('restore');
    setFailure(null);
    const problem = await onRestore(viewing).catch(() => 'The restore did not reach the site. Check the connection and try again.');
    setBusy(null);
    confirm.current?.close();
    if (problem) setFailure(problem);
  }

  return (
    <div className="ed-page">
      <h1 className="ed-page-title">History</h1>
      {broken.length > 0 && (
        <div className="ed-banner bad" role="alert">
          <p>
            The newest version{current ? ` (${current})` : ''} cannot be opened in the editor: its content does not have the shape the pages
            need. Look at an earlier version and restore it; the site keeps working from the built-in content until then.
          </p>
          <ul className="ed-plain-list">
            {broken.slice(0, 5).map((problem) => <li key={problem}><code>{problem}</code></li>)}
          </ul>
        </div>
      )}
      <p className="ed-page-hint">Every save is a version. Look at one in the preview, and restore it if you want the site to show it again.</p>
      {failure && <p className="ed-problem" role="alert"><Problem /><span>{failure}</span></p>}
      {!list ? (
        <p className="ed-page-hint">The history could not be read. Reload the page to try again.</p>
      ) : list.items.length === 0 ? (
        <p className="ed-empty">Nothing is saved yet. Your first save becomes version 1.</p>
      ) : (
        <ol className="ed-versions">
          {list.items.map((item) => {
            const open = viewing?.revision.id === item.id;
            return (
              <li key={item.id} className="ed-version" data-open={open || undefined}>
                <div className="ed-version-main">
                  <p className="ed-version-name">
                    Version {item.id}
                    {item.id === current && <span className="ed-badge">Live</span>}
                  </p>
                  <p className="ed-version-meta"><When iso={item.createdAt} /></p>
                  {item.note && <p className="ed-version-note">{item.note}</p>}
                </div>
                <div className="ed-version-actions">
                  {open ? (
                    <button type="button" className="ed-btn quiet small" onClick={onClose}><Remove />Close</button>
                  ) : (
                    <button type="button" className="ed-btn small" disabled={busy !== null} onClick={() => view(item.id)}>
                      {busy === item.id ? 'Loading' : 'Look at it'}
                    </button>
                  )}
                  {open && item.id !== current && canRestore && (
                    <button type="button" className="ed-btn primary small" disabled={!viewing?.content || busy !== null} onClick={() => confirm.current?.showModal()}>
                      Restore
                    </button>
                  )}
                </div>
                {open && viewing && !viewing.content && (
                  <details className="ed-raw">
                    <summary>This version cannot be shown in the preview. See what is stored</summary>
                    <ul className="ed-plain-list">{viewing.problems.slice(0, 5).map((p) => <li key={p}><code>{p}</code></li>)}</ul>
                    <pre tabIndex={0}>{viewing.json}</pre>
                  </details>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {list?.next && (
        <button type="button" className="ed-btn quiet" disabled={busy !== null} onClick={more}>
          {busy === 'more' ? 'Loading' : 'Show older versions'}
        </button>
      )}

      <dialog ref={confirm} className="ed-dialog" aria-labelledby="ed-restore-title" onClick={(event) => event.target === event.currentTarget && busy === null && confirm.current?.close()}>
        <h2 id="ed-restore-title">Restore version {viewing?.revision.id}?</h2>
        <p>The site will show version {viewing?.revision.id} again. It is saved as a new version, so the one live now stays in the history.</p>
        {dirty && <p className="ed-dialog-warn">Your unsaved changes will be discarded.</p>}
        <div className="ed-dialog-actions">
          <button type="button" className="ed-btn quiet" disabled={busy === 'restore'} onClick={() => confirm.current?.close()}>Cancel</button>
          <button type="button" className="ed-btn primary" disabled={busy === 'restore'} onClick={restore}>
            {busy === 'restore' ? 'Restoring' : dirty ? 'Discard my changes and restore' : 'Restore'}
          </button>
        </div>
      </dialog>
    </div>
  );
}
