'use client';
// The live preview's document: the site's own frame and pages (components/site), rendered from the draft the
// editor sends, with the real scene engine running over them. It renders nothing until the first draft arrives, so
// the engine always starts on the owner's draft; when the editor reloads this frame, it sends the draft again.
//
// The page talks only to the editor that frames it: the window above it, on this site's own origin. A page that
// is not framed, or framed by another origin (which the Content-Security-Policy refuses anyway), never listens.
import { useEffect, useState } from 'react';
import { SitePages } from '@/components/site/SitePages';
import { SiteShell } from '@/components/site/SiteShell';
import type { Content } from '@/lib/content/schema';
import { acceptMessage, PAGES, renderBlockers, type FromPreview, type Page, type Place, type ToPreview } from '@/lib/editor/preview';
import { measureOverflow } from './measure';

/** What the scene engine exposes (lib/descent/engine.js, window.__descent), as far as the preview uses it. */
interface Descent {
  S: { route: string; station: number };
  navigate(route: string, push?: boolean): void;
  goStation(station: number, instant?: boolean): void;
  stage: { setPaused(on: boolean): void };
}
const descent = () => (window as unknown as { __descent?: Descent }).__descent;

/** The editor's window, when this page is framed by it on this site's own origin. */
function editorWindow(): Window | null {
  if (window.parent === window) return null;
  try {
    // Reading another origin's location throws.
    return window.parent.location.origin === location.origin ? window.parent : null;
  } catch {
    return null;
  }
}

function post(message: FromPreview) {
  editorWindow()?.postMessage(message, location.origin);
}

const isPage = (value: string | undefined): value is Page => PAGES.includes(value as Page);
const noScene = () => !!document.documentElement.dataset.noscene;

/** Without the engine (the plain preview), the stylesheet still shows the page named on <html>. */
function showPlain({ page, station }: Place) {
  const html = document.documentElement;
  if (html.dataset.route !== page) {
    html.dataset.route = page;
    scrollTo({ top: 0, behavior: 'instant' });
  }
  document.querySelectorAll(`main[data-page="${page}"] > .snap`)[station]?.scrollIntoView({ behavior: 'instant', block: 'start' });
}

/** Opens a project's detail the way a visitor does, by its card; or closes the detail. */
function showProject(project: { category: number; index: number } | null | undefined) {
  const dialog = document.querySelector<HTMLDialogElement>('#pdlg');
  if (!project) {
    if (dialog?.open) dialog.close();
    return;
  }
  const card = document.querySelectorAll<HTMLElement>(`#projects-${project.category} .pgrid > li`)[project.index];
  card?.querySelector('button')?.click();
}

export function PreviewRoot() {
  const [shown, setShown] = useState<{ seq: number; content: Content } | null>(null);

  // Messages from the editor.
  useEffect(() => {
    const editor = editorWindow();
    if (!editor) return;
    let wanted: Place | null = null;
    let waiting = 0;

    /** Moves the preview, now if the engine is running, or once it is. */
    const go = (place: Place) => {
      wanted = place;
      const engine = descent();
      if (noScene()) {
        showPlain(place);
      } else if (engine) {
        const changed = engine.S.route !== place.page;
        engine.navigate(place.page);
        engine.goStation(place.station, changed);
      } else if (!waiting) {
        waiting = window.setInterval(() => {
          if (!descent() && !noScene()) return;
          clearInterval(waiting);
          waiting = 0;
          if (wanted) go(wanted);
        }, 100);
      }
    };

    const onMessage = (event: MessageEvent<ToPreview>) => {
      if (!acceptMessage(event, editor, location.origin)) return;
      const message = event.data;
      if (message.type === 'hello') {
        post({ type: 'ready' });
      } else if (message.type === 'draft') {
        const blocked = renderBlockers(message.content);
        if (blocked.length) post({ type: 'rendered', seq: message.seq, blocked });
        else setShown({ seq: message.seq, content: message.content });
      } else if (message.type === 'show') {
        go(message.place);
        showProject(message.project);
      } else if (message.type === 'pause') {
        descent()?.stage.setPaused(message.paused);
      }
    };
    addEventListener('message', onMessage);
    post({ type: 'ready' });

    // Report where the owner has moved the preview themselves (a tab, the rail, scrolling).
    let at = '';
    const watch = window.setInterval(() => {
      const engine = descent();
      const page = engine?.S.route ?? document.documentElement.dataset.route;
      const station = engine ? engine.S.station : 0;
      if (!isPage(page) || station < 0 || `${page}/${station}` === at) return;
      at = `${page}/${station}`;
      post({ type: 'at', place: { page, station } });
    }, 400);

    return () => {
      removeEventListener('message', onMessage);
      clearInterval(waiting);
      clearInterval(watch);
    };
  }, []);

  // Links stay inside the preview: a profile or project link, the address bar's own pages, or the signature (whose
  // triple click opens the editor) would take this frame away from the preview. Links between the four pages still
  // work: the engine catches them itself (and in the plain preview, this does).
  useEffect(() => {
    const guard = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (target?.closest('.signature')) {
        event.stopPropagation();
        return;
      }
      const link = target?.closest('a[href]');
      if (!link) return;
      event.preventDefault();
      const page = (link as HTMLElement).dataset.route;
      if (isPage(page) && noScene()) showPlain({ page, station: 0 });
    };
    addEventListener('click', guard, true);
    return () => removeEventListener('click', guard, true);
  }, []);

  // After each draft is on screen: say so, fetch images the engine is not there to fetch (the plain preview), and
  // measure what does not fit once the browser has laid the change out.
  const seq = shown?.seq;
  useEffect(() => {
    if (seq === undefined) return;
    post({ type: 'rendered', seq, blocked: [] });
    if (noScene()) {
      for (const img of document.querySelectorAll<HTMLImageElement>('img[data-src]')) {
        if (img.getAttribute('src') !== img.dataset.src) img.src = img.dataset.src!;
      }
    }
    const timer = setTimeout(() => post({ type: 'overflow', ...measureOverflow() }), 250);
    return () => clearTimeout(timer);
  }, [seq]);

  // Measure again when the layout changes (the editor switched between desktop and phone) and once the fonts are in.
  const started = seq !== undefined;
  useEffect(() => {
    if (!started) return;
    let timer = 0;
    const later = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => post({ type: 'overflow', ...measureOverflow() }), 300);
    };
    const observer = new MutationObserver(later);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-layout'] });
    void document.fonts.ready.then(later);
    const scene = window.setTimeout(() => post({ type: 'scene', running: !noScene() }), 1500);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
      clearTimeout(scene);
    };
  }, [started]);

  if (!shown) return null;
  return (
    <SiteShell site={shown.content.site}>
      <SitePages content={shown.content} />
    </SiteShell>
  );
}
