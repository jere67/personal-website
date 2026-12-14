'use client';

import { useEffect, useRef, useState } from 'react';
import type { Project, ProjectCategory } from '@/lib/content/schema';
import { Img } from './Img';
import { Arrow, ArrowOut, Brackets } from './Marks';
import { Station } from './Station';

/** Cards to a page: two rows of three fill the frame, so a category never needs its own scrolling. */
const PER_PAGE = 6;
const pad = (n: number) => String(n).padStart(2, '0');
function hostOf(url: string) {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** One category: its heading, a pager when it has more than one page of cards, and the cards. */
function Category({ name, projects, first, onOpen }: { name: string; projects: Project[]; first: boolean; onOpen: (index: number) => void }) {
  const [turned, setPage] = useState(0);
  const grid = useRef<HTMLUListElement>(null);
  const pages = Math.ceil(projects.length / PER_PAGE);
  // The page turned to, kept within the pages there are (the editor's live preview can take projects away).
  const page = Math.min(turned, Math.max(0, pages - 1));

  function turn(step: number) {
    setPage((page + step + pages) % pages);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    grid.current?.animate(
      [{ opacity: 0, transform: calm ? 'none' : 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
      { duration: 220, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    );
  }

  return (
    <>
      <div className="cat-head">
        <h2>{name}</h2>
        <span className="count">{pad(projects.length)}</span>
        {pages > 1 && (
          // data-own-arrows: the arrow keys act on this control, not on the page's stations.
          <div className="pager" data-own-arrows>
            <span className="pg" aria-live="polite">{`${pad(page + 1)}/${pad(pages)}`}</span>
            <button type="button" data-step="-1" aria-label="Previous page" onClick={() => turn(-1)}><Arrow /></button>
            <button type="button" data-step="1" aria-label="Next page" onClick={() => turn(1)}><Arrow /></button>
          </div>
        )}
      </div>
      {/* Every card is in the document; the ones on other pages are hidden, and a hidden lazy image is not fetched. */}
      <ul className="pgrid" ref={grid}>
        {projects.map((project, i) => (
          <li key={i} hidden={Math.floor(i / PER_PAGE) !== page}>
            <button type="button" className="pcard plate" onClick={() => onOpen(i)}>
              <span className="shot">
                <Img src={project.image.thumb} alt="" fetchPriority={first ? undefined : 'low'} />
              </span>
              <span className="pc-t">{project.title}</span>
              <span className="stack">{project.tech.slice(0, 3).join(' / ')}</span>
              <Brackets />
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * True where the browser can keep a closing dialog on screen while it fades (a discrete `display` transition
 * and the `overlay` property). Elsewhere the dialog drops its open styles first and closes once the fade has run.
 */
let canFadeOut: boolean | undefined;
function fadesOut() {
  return (canFadeOut ??= (() => {
    if (!CSS.supports('overlay', 'auto') || !CSS.supports('transition-behavior', 'allow-discrete')) return false;
    const probe = document.createElement('div');
    probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
    document.body.appendChild(probe);
    void getComputedStyle(probe).display; // flush
    probe.style.display = 'none';
    const held = getComputedStyle(probe).display === 'block';
    probe.remove();
    return held;
  })());
}

async function closeDialog(dialog: HTMLDialogElement) {
  if (!dialog.open) return;
  if (!fadesOut()) {
    dialog.setAttribute('data-closing', '');
    const running = dialog.getAnimations({ subtree: true });
    if (running.length) await Promise.race([Promise.allSettled(running.map((a) => a.finished)), new Promise((r) => setTimeout(r, 600))]);
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }
  dialog.close();
}

/**
 * Which project the dialog shows, by its place: a fresh object for every opening, so the same card can open twice.
 * The project itself is looked up on every render, so the dialog follows the content (the editor's live preview
 * changes it while the dialog is open).
 */
type Shown = { category: number; index: number };

/** The project detail, in a modal dialog. */
function ProjectDialog({ shown, categories }: { shown: Shown | null; categories: ProjectCategory[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  // The card's thumbnail is already cached, so it shows at once; the large image replaces it once decoded.
  const [sharp, setSharp] = useState<string | null>(null);
  const category = shown ? categories[shown.category] : undefined;
  const project = shown ? category?.items[shown.index] : undefined;
  const large = project?.image.large;

  useEffect(() => {
    if (!shown) return;
    if (!dialog.current?.open) dialog.current?.showModal();
  }, [shown]);

  useEffect(() => {
    if (!large) return;
    const src = large;
    const image = new Image();
    image.decoding = 'async';
    image.src = src;
    let current = true;
    image.decode().then(() => { if (current) setSharp(src); }, () => {}); // on failure the thumbnail stays
    return () => { current = false; };
  }, [large]);

  useEffect(() => {
    const dlg = dialog.current;
    if (!dlg) return;
    // Scroll drives the camera on this site, so a wheel or swipe that the dialog cannot use must not reach the page
    // behind it. CSS does this where the browser contains scroll on non-scrolling boxes; this covers the rest.
    const stray = (e: Event) => {
      const text = body.current;
      const usable = !!text && text.contains(e.target as Node) && text.scrollHeight > text.clientHeight;
      if (!usable && e.cancelable) e.preventDefault();
    };
    // Light dismiss is declarative (closedby="any"). Browsers without it get the same behaviour here: a click
    // whose target is the dialog itself and which falls outside its box landed on the backdrop.
    const backdrop = (e: MouseEvent) => {
      if ('closedBy' in HTMLDialogElement.prototype || e.target !== dlg) return;
      const box = dlg.getBoundingClientRect();
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) closeDialog(dlg);
    };
    const escape = (e: Event) => { if (!fadesOut()) { e.preventDefault(); closeDialog(dlg); } };
    // Going back or forward to another page while the dialog is open must not leave it open over that page.
    const leave = () => dlg.close();
    dlg.addEventListener('wheel', stray, { passive: false });
    dlg.addEventListener('touchmove', stray, { passive: false });
    dlg.addEventListener('click', backdrop);
    dlg.addEventListener('cancel', escape);
    addEventListener('popstate', leave);
    return () => {
      dlg.removeEventListener('wheel', stray);
      dlg.removeEventListener('touchmove', stray);
      dlg.removeEventListener('click', backdrop);
      dlg.removeEventListener('cancel', escape);
      removeEventListener('popstate', leave);
    };
  }, []);

  const links = project ? ([['Live', project.link], ['Code', project.github]] as const).filter(([, url]) => url) : [];
  return (
    <dialog className="pdlg" id="pdlg" aria-labelledby="pdlg-t" ref={dialog} {...{ closedby: 'any' }}>
      <div className="pdlg-in">
        {/* First in the dialog so that it takes focus on opening; it is placed in the corner by the stylesheet. */}
        <button type="button" className="pdlg-x" onClick={() => dialog.current && closeDialog(dialog.current)}>Close</button>
        <figure className="pdlg-shot">
          {project && (
            <Img src={sharp === project.image.large ? project.image.large : project.image.thumb} alt="" width={project.image.w} height={project.image.h} loading="eager" />
          )}
        </figure>
        <div className="pdlg-body" data-own-scroll ref={body}>
          <h2 id="pdlg-t">{project?.title}</h2>
          <p className="lab">{category?.name}</p>
          <p className="pdlg-text">{project?.body || project?.summary}</p>
          <p className="stack">{project?.tech.join(' / ')}</p>
          <p className="pdlg-links">
            {links.map(([label, url]) => (
              <a key={label} className="ext" href={url!} rel="noopener" target="_blank">{`${label}: ${hostOf(url!)}`}<ArrowOut /></a>
            ))}
          </p>
        </div>
        <Brackets />
      </div>
    </dialog>
  );
}

/** Projects: one station per category, over Jupiter. */
export function ProjectsPage({ title, categories }: { title: string; categories: ProjectCategory[] }) {
  const [shown, setShown] = useState<Shown | null>(null);
  return (
    <main id="projects" data-page="projects" data-title={title}>
      {categories.map(({ name, items }, k) => (
        // Keyed by place, not name: there are always four, and a renamed category keeps its station's nodes, which
        // the scene engine holds on to.
        <Station key={k} id={`projects-${k}`} label={name} side="left grid">
          {k === 0 && <h1 className="pt">Projects</h1>}
          <Category name={name} projects={items} first={k === 0} onOpen={(index) => setShown({ category: k, index })} />
        </Station>
      ))}
      <ProjectDialog shown={shown} categories={categories} />
    </main>
  );
}
