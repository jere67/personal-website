'use client';
// The foot of the forms: what is wrong and what does not fit, a note for the version, Save, and what happened.
import type { Issue } from '@/lib/content/limits';
import type { RevisionSummary } from '@/lib/content/store';
import { parsePath } from '@/lib/editor/doc';
import { plainMessage } from '@/lib/editor/messages';
import type { Overflow, Place } from '@/lib/editor/preview';
import { placeNames } from '@/lib/editor/spec';
import { Check, Problem, Warning } from './icons';

export type SaveState =
  | { step: 'idle' }
  | { step: 'saving' }
  | { step: 'publishing'; revision: RevisionSummary }
  | { step: 'published'; revision: RevisionSummary }
  | { step: 'unpublished'; revision: RevisionSummary; pending: string[] }
  | { step: 'invalid' }
  | { step: 'conflict' }
  | { step: 'denied'; message: string }
  | { step: 'loading' }
  | { step: 'error'; message: string };

const list = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

/** The pages awaitPublished reports by address, named the way the owner knows them. */
const PAGE_NAMES: Record<string, string> = { '/': 'Home', '/about': 'About', '/projects': 'Projects', '/experience': 'Experience' };
const pagesNamed = (paths: string[]) =>
  paths.length ? `the ${list(paths.map((path) => PAGE_NAMES[path] ?? path))} ${paths.length === 1 ? 'page' : 'pages'}` : 'the pages';

export function SaveBar({
  state,
  dirty,
  note,
  onNote,
  onSave,
  onLoadNewest,
  issues,
  doc,
  showIssues,
  overflow,
  onJump,
  onJumpScreen,
  base,
  signInHref,
  disabled,
}: {
  state: SaveState;
  dirty: boolean;
  note: string;
  onNote: (note: string) => void;
  onSave: () => void;
  onLoadNewest: () => void;
  issues: Issue[];
  doc: unknown;
  showIssues: boolean;
  overflow: { item: Overflow; text: string }[];
  onJump: (path: string) => void;
  onJumpScreen: (place: Place) => void;
  base: string | null;
  signInHref: string;
  disabled: boolean;
}) {
  const busy = state.step === 'saving' || state.step === 'publishing' || state.step === 'loading';
  // Nothing saved yet: the first save stores the site's built-in content, changed or not, as version 1.
  const canSave = !disabled && !busy && (dirty || base === null);

  return (
    <div className="ed-savebar">
      {issues.length > 0 && (
        <details className="ed-summary problems" open={showIssues || undefined} key={showIssues ? 'open' : 'closed'}>
          <summary>
            <Problem />
            {issues.length === 1 ? '1 problem to fix before saving' : `${issues.length} problems to fix before saving`}
          </summary>
          <ul>
            {issues.map((issue, i) => {
              const names = placeNames(doc, parsePath(issue.path));
              return (
                <li key={i}>
                  <button type="button" className="ed-jump" onClick={() => onJump(issue.path)}>
                    <span className="ed-jump-where">{names.length ? names.join(', ') : issue.path.startsWith('projects') ? 'Projects' : 'The content'}</span>
                    <span className="ed-jump-what">{plainMessage(issue.message)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </details>
      )}
      {overflow.length > 0 && (
        <details className="ed-summary misfits">
          <summary>
            <Warning />
            {overflow.length === 1 ? '1 thing does not fit on its screen' : `${overflow.length} things do not fit on their screens`}
            <span className="ed-summary-aside">Saving still works</span>
          </summary>
          <ul>
            {overflow.map(({ item, text }, i) => (
              <li key={i}>
                <button type="button" className="ed-jump" onClick={() => onJumpScreen({ page: item.page, station: item.station })}>
                  <span className="ed-jump-what">{text}</span>
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      <Status state={state} dirty={dirty} base={base} signInHref={signInHref} onLoadNewest={onLoadNewest} />

      <form
        className="ed-save-row"
        onSubmit={(event) => {
          event.preventDefault();
          onSave();
        }}
      >
        <label className="sr" htmlFor="ed-note">Note for this version</label>
        <input
          id="ed-note"
          type="text"
          value={note}
          maxLength={200}
          placeholder="Note for this version (optional)"
          autoComplete="off"
          disabled={disabled}
          onChange={(event) => onNote(event.target.value)}
        />
        <button type="submit" className="ed-btn primary" disabled={!canSave} aria-describedby="ed-save-status">
          {state.step === 'saving' ? 'Saving' : 'Save'}
        </button>
      </form>
    </div>
  );
}

function Status({
  state,
  dirty,
  base,
  signInHref,
  onLoadNewest,
}: {
  state: SaveState;
  dirty: boolean;
  base: string | null;
  signInHref: string;
  onLoadNewest: () => void;
}) {
  let body: React.ReactNode;
  let tone: 'quiet' | 'busy' | 'good' | 'warn' | 'bad' = 'quiet';
  switch (state.step) {
    case 'saving':
      tone = 'busy';
      body = 'Saving';
      break;
    case 'loading':
      tone = 'busy';
      body = 'Loading the newest version';
      break;
    case 'publishing':
      tone = 'busy';
      body = `Saved as version ${state.revision.id}. Updating the site's pages.`;
      break;
    case 'published':
      tone = 'good';
      body = (
        <>
          <Check />
          <span>
            Version {state.revision.id} is live: the site shows it now. <a href="/" target="_blank" rel="noopener">Open the site</a>
          </span>
        </>
      );
      break;
    case 'unpublished':
      tone = 'warn';
      body = (
        <span>
          Saved as version {state.revision.id}, but {pagesNamed(state.pending)} did not show it within 30
          seconds. It is stored safely and the pages usually catch up within a minute: reload them to check. If they still show the old
          content after that, save again.
        </span>
      );
      break;
    case 'invalid':
      tone = 'bad';
      body = 'Nothing was saved. Fix the problems above, then save.';
      break;
    case 'conflict':
      tone = 'bad';
      body = (
        <span>
          Nothing was saved: a newer version was saved after you opened this one (perhaps in another tab). Load the newest version to
          continue. Your changes are kept, and you can put them back on top of it.{' '}
          <button type="button" className="ed-link" onClick={onLoadNewest}>Load the newest version</button>
        </span>
      );
      break;
    case 'denied':
      tone = 'bad';
      body = (
        <span>
          Nothing was saved: your session has ended. Your changes are kept in this browser.{' '}
          <a href={signInHref} target="_blank" rel="noopener">Sign in again</a> in a new tab, then come back and save.
        </span>
      );
      break;
    case 'error':
      tone = 'bad';
      body = state.message;
      break;
    default:
      body = dirty ? 'Unsaved changes' : base ? `All changes saved (version ${base})` : 'Nothing saved yet: this is the site’s built-in content';
      tone = dirty ? 'warn' : 'quiet';
  }
  return (
    <p className="ed-status" id="ed-save-status" data-tone={tone} role="status" aria-live="polite">
      {tone === 'busy' && <span className="ed-spinner" aria-hidden="true" />}
      {tone === 'warn' && state.step === 'idle' && <span className="ed-dot" aria-hidden="true" />}
      {body}
    </p>
  );
}
