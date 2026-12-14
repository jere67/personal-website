'use client';
// The editor: forms for the site's content, by page and screen, beside a live preview of the site that follows
// every change. The draft is kept in this browser until it is saved; saving stores a new version and waits until
// the public pages show it. See AGENTS.md ("The editor").
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { saveIssues, type Issue, type SaveRules } from '@/lib/content/limits';
import type { Content } from '@/lib/content/schema';
import type { RevisionSummary } from '@/lib/content/store';
import { shapeProblems } from '@/lib/editor/check';
import { getIn, moveToList, parsePath, pathText, setIn, updateList, type Path } from '@/lib/editor/doc';
import { clearDraft, draftToOffer, readDrafts, writeDraft, type Draft } from '@/lib/editor/drafts';
import { overflowText, type Overflow, type Place } from '@/lib/editor/preview';
import { EDITOR_PAGES, projectDetailOf, screenAt, screenOf, screenTitle, type PageSpec } from '@/lib/editor/spec';
import { awaitPublished, listHistory, loadEditorState, readRevision, restoreRevision, saveContent, signOut } from '../actions';
import { ActionsContext, ProblemsContext, type Actions, type Problems } from './context';
import { DraftDialog } from './DraftDialog';
import { idOf } from './frame';
import { FormPane } from './FormPane';
import { History, type HistoryList } from './History';
import { PreviewPane, usePreview, type Device } from './Preview';
import { SaveBar, type SaveState } from './SaveBar';

export type Tab = PageSpec['id'] | 'history';

/** The version the draft is based on. */
interface Loaded {
  base: string | null;
  revision: RevisionSummary | null;
  /** The document as loaded or last saved, compact: the draft has unsaved changes when it differs. */
  compact: string;
  /** Counts loads, so that a draft found in this browser is offered again after loading the newest version. */
  load: number;
}

/** A version from the history, on show in the preview and the forms (read only). */
export interface Viewing {
  revision: RevisionSummary;
  content: Content | null;
  json: string;
  problems: string[];
}

export interface EditorProps {
  login: string;
  /** 'none': no database here, so the bundled content can be tried in the preview but not saved. */
  database: 'ok' | 'none';
  base: string | null;
  revision: RevisionSummary | null;
  json: string;
  history: HistoryList | null;
  saveRules: SaveRules;
}

const SIGN_IN = '/api/auth/github';
const serialize = (content: unknown) => `${JSON.stringify(content, null, 2)}\n`;

/**
 * A change that cannot apply (its field is gone: an item removed while its image was uploading) leaves the draft as
 * it is, rather than taking the editor down.
 */
function safely<T>(current: T, change: () => T): T {
  try {
    return change();
  } catch (error) {
    console.warn('Editor: a change was dropped because its field no longer exists.', error);
    return current;
  }
}

/** The tab for a path the field map does not place (a problem with the whole list of categories). */
const TAB_OF: Record<string, Tab> = { site: 'site', home: 'home', about: 'about', facts: 'about', projects: 'projects', experience: 'experience' };
const noSubscription = () => () => {};
const NARROW = '(max-width: 900px)';
const subscribeNarrow = (change: () => void) => {
  const query = matchMedia(NARROW);
  query.addEventListener('change', change);
  return () => query.removeEventListener('change', change);
};
const isNarrow = () => matchMedia(NARROW).matches;
const isClient = () => true;
const isServer = () => false;

/** The place a tab opens the preview at: its first screen. */
const firstPlace = (tab: Tab): Place | null => EDITOR_PAGES.find((page) => page.id === tab)?.screens[0]?.place ?? null;

export function Editor(props: EditorProps) {
  const { saveRules } = props;
  const [loaded, setLoaded] = useState<Loaded>(() => ({
    base: props.base,
    revision: props.revision,
    compact: JSON.stringify(JSON.parse(props.json)),
    load: 0,
  }));
  const [doc, setDoc] = useState<Content>(() => JSON.parse(props.json));
  const [broken, setBroken] = useState(() => shapeProblems(JSON.parse(props.json)));
  const [history, setHistory] = useState<HistoryList | null>(props.history);
  const [tab, setTab] = useState<Tab>(() => (broken.length ? 'history' : 'home'));
  const [touched, setTouched] = useState<ReadonlySet<string>>(() => new Set());
  const [submitted, setSubmitted] = useState(false);
  const [serverIssues, setServerIssues] = useState<Issue[]>([]);
  const [save, setSave] = useState<SaveState>({ step: 'idle' });
  const [note, setNote] = useState('');
  const [viewing, setViewing] = useState<Viewing | null>(null);
  // On a phone or a narrow window the preview starts as a phone; the owner can switch.
  const narrow = useSyncExternalStore(subscribeNarrow, isNarrow, isServer);
  const [deviceChoice, setDevice] = useState<Device | null>(null);
  const device = deviceChoice ?? (narrow ? 'phone' : 'desktop');
  const [plain, setPlain] = useState(false);
  const [side, setSide] = useState<'edit' | 'preview'>('edit');
  const [reveal, setReveal] = useState<{ path: string; at: number } | null>(null);
  const [offerHandled, setOfferHandled] = useState(-1);
  const [storageRefused, setStorageRefused] = useState(false);

  const docText = useMemo(() => JSON.stringify(doc), [doc]);
  // The newest draft, for event handlers that need it outside a render.
  const docRef = useRef(doc);
  useEffect(() => {
    docRef.current = doc;
  }, [doc]);
  const dirty = docText !== loaded.compact;
  const canSave = props.database === 'ok' && !broken.length;

  // What the preview and the forms show: a version from the history while one is on show, otherwise the draft.
  // Nothing when the draft does not have the shape the pages need (the newest version is broken): the pages could
  // not render it, and the forms do not open it.
  const shown: Content | null = viewing?.content ?? (broken.length ? null : doc);
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const preview = usePreview(frameRef, shown, firstPlace('home')!);

  // Problems are worked out from a deferred copy of the draft, so that typing never waits for them.
  const deferred = useDeferredValue(doc);
  const clientIssues = useMemo(() => (broken.length ? [] : saveIssues(deferred, saveRules)), [deferred, saveRules, broken.length]);
  // The same problems keep the same list, so that the controls showing them do not all redraw on every keystroke.
  const issuesKey = JSON.stringify(serverIssues.length ? serverIssues : clientIssues);
  const issues = useMemo<Issue[]>(() => JSON.parse(issuesKey), [issuesKey]);

  // A draft kept in this browser, offered once per load: read on the client only, after the first render.
  const client = useSyncExternalStore(noSubscription, isClient, isServer);
  const offer = useMemo(() => {
    if (!client || broken.length) return null;
    return draftToOffer(readDrafts(localStorage), loaded.base, JSON.parse(loaded.compact));
    // loaded.load is the reason to look again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, loaded.base, loaded.load, broken.length]);
  const pendingOffer = offer && offerHandled !== loaded.load ? offer : null;

  // Keep the draft in this browser while it differs from what was loaded, and drop it when it does not.
  useEffect(() => {
    if (pendingOffer) return; // Not before the owner has chosen what to do with the one found.
    const timer = setTimeout(() => {
      if (!dirty) clearDraft(localStorage, loaded.base);
      else if (!writeDraft(localStorage, loaded.base, JSON.parse(docText))) setStorageRefused(true);
    }, 400);
    return () => clearTimeout(timer);
  }, [docText, dirty, loaded.base, pendingOffer]);

  // Leaving with unsaved changes asks first.
  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [dirty]);

  useEffect(() => {
    document.title = dirty ? 'Editor (unsaved changes)' : 'Editor';
  }, [dirty]);

  // A file dropped anywhere but on an image field would open in the tab, in place of the editor.
  useEffect(() => {
    const guard = (event: DragEvent) => {
      if (event.defaultPrevented || !event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      if (event.type === 'dragover') event.dataTransfer.dropEffect = 'none';
    };
    window.addEventListener('dragover', guard);
    window.addEventListener('drop', guard);
    return () => {
      window.removeEventListener('dragover', guard);
      window.removeEventListener('drop', guard);
    };
  }, []);

  // ---------------------------------------------------------------------------------------------------------------
  // The actions every control uses. Stable: they change the draft through functional updates only.
  // ---------------------------------------------------------------------------------------------------------------
  const { show } = preview;
  const edited = useCallback(() => {
    setServerIssues((current) => (current.length ? [] : current));
    setSave((current) => (current.step === 'published' || current.step === 'unpublished' || current.step === 'invalid' || current.step === 'error' ? { step: 'idle' } : current));
  }, []);
  const actions = useMemo<Actions>(
    () => ({
      set(path: Path, value: unknown) {
        setDoc((current) => safely(current, () => setIn(current, path, value)));
        edited();
      },
      list(path: Path, change: (list: unknown[]) => void) {
        setDoc((current) => safely(current, () => updateList(current, path, change)));
        edited();
      },
      moveTo(from: Path, to: Path) {
        // Where the project lands: the end of the other category. Opened there, with focus on it.
        const landing = [...to, (getIn(docRef.current, to) as unknown[] | undefined)?.length ?? 0];
        setDoc((current) => safely(current, () => moveToList(current, from, to)));
        edited();
        setReveal({ path: pathText([...landing, 'category']), at: performance.now() });
        show({ page: 'projects', station: to[2] as number }, null);
      },
      focus(path: Path) {
        const found = screenOf(path);
        if (found?.screen.place) show(found.screen.place, projectDetailOf(path));
      },
      touch(path: Path) {
        const text = pathText(path);
        setTouched((current) => (current.has(text) ? current : new Set(current).add(text)));
      },
      signInHref: SIGN_IN,
    }),
    [edited, show],
  );

  const tileNames = useMemo(() => {
    const names = new Map<number, string[]>();
    for (const group of shown?.experience.skills ?? []) {
      for (const skill of group.items) if ('tile' in skill.icon) names.set(skill.icon.tile, [...(names.get(skill.icon.tile) ?? []), skill.name]);
    }
    return names;
  }, [shown?.experience.skills]);

  const problems = useMemo<Problems>(
    () => ({
      issues: viewing ? [] : issues,
      shown: (path: string) =>
        submitted || touched.has(path) || [...touched].some((t) => t.startsWith(`${path}.`) || t.startsWith(`${path}[`)),
      categories: shown?.projects.categories.map((category) => category.name) ?? [],
      readOnly: !!viewing || (!canSave && props.database === 'ok'),
      tileNames,
      reveal,
    }),
    [issues, submitted, touched, shown?.projects.categories, viewing, tileNames, canSave, props.database, reveal],
  );

  // ---------------------------------------------------------------------------------------------------------------
  // Moving around
  // ---------------------------------------------------------------------------------------------------------------
  function openTab(next: Tab) {
    setTab(next);
    const place = firstPlace(next);
    if (place) show(place);
    document.querySelector('.ed-forms')?.scrollTo({ top: 0 });
  }

  /** Opens the field at a path: its page, any list item it is in, and focus on it. */
  const jumpTo = useCallback(
    (path: string) => {
      const found = screenOf(parsePath(path));
      const nextTab = found?.page.id ?? TAB_OF[String(parsePath(path)[0])];
      if (nextTab) setTab(nextTab);
      setSide('edit');
      setReveal({ path, at: performance.now() });
      if (found?.screen.place) show(found.screen.place, projectDetailOf(parsePath(path)));
    },
    [show],
  );

  function jumpToScreen(place: Place) {
    const found = screenAt(place);
    if (!found) return;
    setTab(found.page.id);
    setSide('edit');
    show(place);
    requestAnimationFrame(() => document.getElementById(`screen-${found.screen.id}`)?.scrollIntoView({ block: 'start' }));
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Saving
  // ---------------------------------------------------------------------------------------------------------------
  async function publish(revision: RevisionSummary) {
    setSave({ step: 'publishing', revision });
    try {
      const result = await awaitPublished(revision.id);
      if (!result.ok) setSave({ step: 'unpublished', revision, pending: [] });
      else setSave(result.published ? { step: 'published', revision } : { step: 'unpublished', revision, pending: result.pending });
    } catch {
      setSave({ step: 'unpublished', revision, pending: [] });
    }
  }

  function savedAs(revision: RevisionSummary, content: Content) {
    clearDraft(localStorage, loaded.base);
    setLoaded((current) => ({ base: revision.id, revision, compact: JSON.stringify(content), load: current.load }));
    setHistory((current) => current && { ...current, items: [revision, ...current.items.filter((item) => item.id !== revision.id)] });
    setNote('');
    setSubmitted(false);
    setTouched(new Set());
    setServerIssues([]);
  }

  async function onSave() {
    if (!canSave || save.step === 'saving' || save.step === 'publishing') return;
    if (clientIssues.length) {
      setSubmitted(true);
      setSave({ step: 'invalid' });
      return;
    }
    const content = doc;
    setSave({ step: 'saving' });
    try {
      const result = await saveContent({ json: serialize(content), base: loaded.base, note });
      if (result.ok) {
        savedAs(result.revision, content);
        await publish(result.revision);
        return;
      }
      switch (result.error) {
        case 'invalid':
          setSubmitted(true);
          setServerIssues(result.issues);
          setSave({ step: 'invalid' });
          break;
        case 'conflict':
          setSave({ step: 'conflict' });
          break;
        case 'denied':
          setSave({ step: 'denied', message: result.message });
          break;
        default:
          setSave({ step: 'error', message: result.message });
      }
    } catch {
      setSave({ step: 'error', message: 'The save did not reach the site. Check the connection and try again; your changes are kept.' });
    }
  }

  /** After a conflict: load the newest version. The draft stays in this browser and is offered over it. */
  async function loadNewest() {
    if (dirty) writeDraft(localStorage, loaded.base, doc);
    setSave({ step: 'loading' });
    try {
      const result = await loadEditorState();
      if (!result.ok) return setSave({ step: 'denied', message: result.message });
      const { state } = result;
      if (state.database !== 'ok') return setSave({ step: 'error', message: 'The content database could not be read. Try again in a moment.' });
      const content = JSON.parse(state.json) as Content;
      setDoc(content);
      setBroken(shapeProblems(content));
      setLoaded((current) => ({ base: state.base, revision: state.revision, compact: JSON.stringify(content), load: current.load + 1 }));
      setServerIssues([]);
      setSave({ step: 'idle' });
      const list = await listHistory(null);
      if (list.ok) setHistory({ items: list.items, next: list.next });
    } catch {
      setSave({ step: 'error', message: 'The newest version could not be loaded. Check the connection and try again.' });
    }
  }

  // ---------------------------------------------------------------------------------------------------------------
  // The history
  // ---------------------------------------------------------------------------------------------------------------
  async function viewRevision(id: string): Promise<string | null> {
    const result = await readRevision(id);
    if (!result.ok) return 'message' in result ? result.message : 'That version could not be read.';
    let content: unknown = null;
    try {
      content = JSON.parse(result.json);
    } catch {
      content = null;
    }
    const problems = content ? shapeProblems(content) : ['It is not a readable document.'];
    setViewing({ revision: result.revision, content: problems.length ? null : (content as Content), json: result.json, problems });
    return null;
  }

  async function restore(viewed: Viewing): Promise<string | null> {
    const result = await restoreRevision({ id: viewed.revision.id, base: loaded.base });
    if (!result.ok) {
      if (result.error === 'conflict') return 'A newer version was saved since this page was loaded. Reload the page, then restore again.';
      if (result.error === 'invalid') return `This version cannot be restored as it is: ${result.issues.map((i) => `${i.path || 'the document'}: ${i.message}`).join('; ')}`;
      if (result.error === 'denied') return `${result.message} Sign in again in a new tab, then restore.`;
      return result.message;
    }
    clearDraft(localStorage, loaded.base);
    const content = viewed.content ?? (JSON.parse(viewed.json) as Content);
    setDoc(content);
    setBroken(shapeProblems(content));
    savedAs(result.revision, content);
    setViewing(null);
    if (tab === 'history' && broken.length) setTab('home');
    await publish(result.revision);
    return null;
  }

  // ---------------------------------------------------------------------------------------------------------------
  // The draft found in this browser
  // ---------------------------------------------------------------------------------------------------------------
  function restoreDraft(draft: Draft) {
    const content = draft.content as Content;
    if (draft.base !== loaded.base) clearDraft(localStorage, draft.base);
    setDoc(content);
    setOfferHandled(loaded.load);
  }

  function discardDraft(draft: Draft) {
    clearDraft(localStorage, draft.base);
    setOfferHandled(loaded.load);
  }

  // Where the preview is, in words, and the screen the forms mark as on show.
  const at = preview.state.at;
  const atScreen = at ? screenAt(at) : null;
  const atLabel = at && shown ? `${EDITOR_PAGES.find((page) => page.id === at.page)?.title}, screen ${at.station + 1}${atScreen ? `: ${screenTitle(atScreen.screen, shown ?? doc)}` : ''}` : '';
  const overflow: Overflow[] = useMemo(
    () => (viewing ? [] : [...(preview.state.overflow.frame ?? []), ...(preview.state.overflow.flow ?? [])]),
    [preview.state.overflow, viewing],
  );

  // After a jump to a field: once its page and list item are drawn, put focus on it (or on the nearest part of the
  // form that holds it: a problem may be about a whole list, or a value with no control of its own).
  useEffect(() => {
    if (!reveal) return;
    const frame = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const path = parsePath(reveal.path);
        for (let length = path.length; length > 0; length--) {
          const text = pathText(path.slice(0, length));
          const target =
            document.getElementById(idOf(text)) ??
            document.querySelector<HTMLElement>(`[data-path="${CSS.escape(text)}"], [data-item="${CSS.escape(text)}"]`);
          if (!target || target.closest('[hidden]')) continue;
          target.scrollIntoView({ block: 'center' });
          const focusable = target.matches('input, textarea, select, button') ? target : target.querySelector<HTMLElement>('input, textarea, select, button');
          focusable?.focus({ preventScroll: true });
          return;
        }
      }),
    );
    return () => cancelAnimationFrame(frame);
  }, [reveal]);

  const page = EDITOR_PAGES.find((p) => p.id === tab);

  const previewNotice = !shown ? (
    <p className="ed-preview-note warn" role="status">
      The newest version cannot be shown. Look at an earlier one in the history.
    </p>
  ) : viewing ? (
    <p className="ed-preview-note" role="status">
      Showing version {viewing.revision.id}{viewing.content ? '' : ', which cannot be shown: it does not have the shape the pages need'}.
      <button type="button" className="ed-link" onClick={() => setViewing(null)}>Back to your draft</button>
    </p>
  ) : preview.state.blocked.length ? (
    <p className="ed-preview-note warn" role="status">
      The preview shows your last change that could be shown. {preview.state.blocked.join(' ')}
    </p>
  ) : null;

  return (
    <ActionsContext value={actions}>
      <ProblemsContext value={problems}>
        <div className="ed-app" data-side={side}>
          <header className="ed-top">
            <p className="ed-brand">Editor</p>
            <nav className="ed-tabs" aria-label="Pages">
              {EDITOR_PAGES.map((p) => (
                <button key={p.id} type="button" className="ed-tab" aria-current={tab === p.id ? 'page' : undefined} disabled={!!broken.length} onClick={() => openTab(p.id)}>
                  {p.title}
                  {problemCount(issues, p, submitted) > 0 && <span className="ed-tab-dot"><span className="sr">, has problems</span></span>}
                </button>
              ))}
              <button type="button" className="ed-tab" aria-current={tab === 'history' ? 'page' : undefined} onClick={() => openTab('history')}>
                History
              </button>
            </nav>
            <div className="ed-seg ed-sides" role="group" aria-label="Show">
              <button type="button" aria-pressed={side === 'edit'} onClick={() => setSide('edit')}>Edit</button>
              <button type="button" aria-pressed={side === 'preview'} onClick={() => setSide('preview')}>Preview</button>
            </div>
            <Account login={props.login} />
          </header>

          <div className="ed-body">
            <div className="ed-left">
              <div className="ed-forms">
                {props.database === 'none' && (
                  <p className="ed-banner" role="status">
                    No content database is set up here, so changes cannot be saved. You can still try them in the preview.
                  </p>
                )}
                {storageRefused && (
                  <p className="ed-banner warn" role="status">
                    This browser is not keeping a copy of your changes (its storage is full or blocked). Save before you leave the page.
                  </p>
                )}
                {broken.length > 0 && tab !== 'history' ? null : tab === 'history' ? (
                  <History
                    list={history}
                    setList={setHistory}
                    current={loaded.base}
                    viewing={viewing}
                    broken={broken}
                    dirty={dirty}
                    canRestore={props.database === 'ok'}
                    onView={viewRevision}
                    onClose={() => setViewing(null)}
                    onRestore={restore}
                  />
                ) : page && shown ? (
                  <FormPane page={page} doc={shown} at={at} overflow={overflow} viewing={viewing} onShow={(place) => show(place)} onBack={() => setViewing(null)} />
                ) : null}
              </div>
              {props.database === 'ok' && !broken.length && (
                <SaveBar
                  state={save}
                  dirty={dirty}
                  note={note}
                  onNote={setNote}
                  onSave={onSave}
                  onLoadNewest={loadNewest}
                  issues={issues}
                  doc={doc}
                  showIssues={submitted}
                  overflow={overflow.map((item) => ({ item, text: overflowText(item) }))}
                  onJump={jumpTo}
                  onJumpScreen={jumpToScreen}
                  base={loaded.base}
                  signInHref={SIGN_IN}
                  disabled={!!viewing}
                />
              )}
            </div>
            <PreviewPane
              frameRef={frameRef}
              channel={preview}
              device={device}
              plain={plain}
              onDevice={setDevice}
              onPlain={setPlain}
              label={viewing ? `Version ${viewing.revision.id}` : atLabel}
              notice={previewNotice}
              startPage="home"
            />
          </div>
        </div>
        {pendingOffer && (
          <DraftDialog offer={pendingOffer} base={loaded.base} onRestore={restoreDraft} onDiscard={discardDraft} />
        )}
      </ProblemsContext>
    </ActionsContext>
  );
}

/** How many problems a page has, for the dot on its tab (after a save was refused, or for fields left). */
function problemCount(issues: Issue[], page: PageSpec, submitted: boolean) {
  if (!submitted) return 0;
  return issues.filter((issue) => screenOf(parsePath(issue.path))?.page.id === page.id).length;
}

function Account({ login }: { login: string }) {
  return (
    <form className="ed-account" action={signOut}>
      <span className="ed-who" title="Signed in with GitHub">{login || 'Owner'}</span>
      <button type="submit" className="ed-btn quiet">Sign out</button>
    </form>
  );
}
