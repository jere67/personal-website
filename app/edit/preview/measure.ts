// Finds what does not fit on the preview's pages, for the editor's overflow warnings.
//
// The desktop composition (the 'frame' layout) has no scrolling inside a station: each station's panel is the
// screen, so anything that reaches past the screen's edge is simply not seen. The phone layout ('flow') scrolls
// down, so only content wider than the screen is lost there. In both, a few single-line texts are cut short with an
// ellipsis when they are too long (card titles, music titles, organisation names).
//
// Only the page on show takes part in layout (the others are display: none), so the measurement shows all four for
// the length of one synchronous pass (by lifting <html data-route>) and puts everything back before the browser
// paints. That makes the document longer, never shorter, so the scroll position cannot be clamped; it is restored
// anyway in case scroll anchoring moved it.
import { PAGES, type Overflow, type Page } from '@/lib/editor/preview';

/** What an overflowing element is part of, in the owner's words. The first match from the element up wins. */
const PARTS: [string, string][] = [
  ['.role-detail', 'the selected role'],
  ['.ledger.roles', 'the roles table'],
  ['.ledger', 'the experience table'],
  ['.desc', 'the introduction'],
  ['.mag', 'the photos'],
  ['.plates', 'the selected work'],
  ['.linkrows', 'the contact links'],
  ['.routes', 'the page links'],
  ['.portrait', 'the portrait'],
  ['.prose', 'the about text'],
  ['.facts', 'the facts'],
  ['.icards', 'the interests'],
  ['.music', 'the music lists'],
  ['.np', 'the now-playing line'],
  ['.pgrid', 'the project cards'],
  ['.cat-head', 'the category name'],
  ['.school', 'the school'],
  ['.awards', 'the awards'],
  ['.courses', 'the coursework'],
  ['.acts', 'the activities'],
  ['.skills', 'the skills'],
  ['h1, h2, h3', 'a heading'],
];

/**
 * Single-line texts the stylesheet cuts short with an ellipsis. (A card's tech list is cut short by design: it is a
 * glimpse, and the detail lists it in full.)
 */
const CUT: [string, string][] = [
  ['.pc-t', 'a project title'],
  ['.tracks .t', 'a music title'],
  ['.tracks .a', 'an artist name'],
  ['.org > span:last-child', 'an organisation name'],
];

const partOf = (el: Element) => PARTS.find(([selector]) => el.closest(selector))?.[1] ?? 'the content';

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
const intersect = (a: Box, b: Box): Box => ({
  left: Math.max(a.left, b.left),
  top: Math.max(a.top, b.top),
  right: Math.min(a.right, b.right),
  bottom: Math.min(a.bottom, b.bottom),
});
const EVERYWHERE: Box = { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity };

/**
 * How far the visible content of `root` reaches past `frame`, with the element that reaches furthest. Content
 * clipped by an ancestor (a carousel's off-screen slides, a rounded portrait) does not count.
 */
function reach(root: Element, frame: Box) {
  let worst = { by: 0, el: null as Element | null };
  const walk = (el: Element, clip: Box) => {
    for (const child of el.children) {
      const style = getComputedStyle(child);
      if (style.display === 'none') continue;
      // A visually hidden label for screen readers is 1 x 1 px and clipped.
      if (child.classList.contains('sr')) continue;
      const rect = child.getBoundingClientRect();
      const seen = intersect(rect, clip);
      if (rect.width > 0 && rect.height > 0 && seen.right > seen.left && seen.bottom > seen.top) {
        const by = Math.max(seen.bottom - frame.bottom, seen.right - frame.right, frame.left - seen.left);
        if (by > worst.by + 0.5) worst = { by, el: child };
      }
      const clips = style.overflowX !== 'visible' || style.overflowY !== 'visible' || style.clipPath !== 'none';
      walk(child, clips ? intersect(clip, rect) : clip);
    }
  };
  walk(root, EVERYWHERE);
  return worst;
}

function measurePanel(page: Page, station: number, panel: HTMLElement, layout: 'frame' | 'flow', out: Overflow[]) {
  const box = panel.getBoundingClientRect();
  // The engine shifts a fading panel by up to 12 px; the frame moves with it.
  const frame: Box =
    layout === 'frame'
      ? { left: box.left, top: box.top, right: box.left + innerWidth, bottom: box.top + innerHeight }
      : { left: 0, top: -Infinity, right: document.documentElement.clientWidth, bottom: Infinity };
  const { by, el } = reach(panel, frame);
  if (el && by >= 1) out.push({ page, station, layout, kind: 'off', what: partOf(el), by: Math.round(by) });
  for (const [selector, what] of CUT) {
    for (const text of panel.querySelectorAll<HTMLElement>(selector)) {
      if (text.closest('[hidden]') || text.clientWidth === 0) continue;
      if (text.scrollWidth > text.clientWidth + 1) {
        out.push({ page, station, layout, kind: 'cut', what, by: text.scrollWidth - text.clientWidth, text: text.textContent ?? '' });
      }
    }
  }
}

/** Everything that does not fit, on all four pages, in the layout the preview is in now. */
export function measureOverflow(): { layout: 'frame' | 'flow'; items: Overflow[] } {
  const html = document.documentElement;
  const layout = html.dataset.layout === 'frame' ? 'frame' : 'flow';
  const route = html.dataset.route;
  const y = scrollY;
  const anchor = html.style.overflowAnchor;
  html.style.overflowAnchor = 'none';
  delete html.dataset.route;
  const items: Overflow[] = [];
  try {
    for (const page of PAGES) {
      const main = document.querySelector(`main[data-page="${page}"]`);
      main?.querySelectorAll<HTMLElement>(':scope > .snap > .panel').forEach((panel, station) => {
        measurePanel(page, station, panel, layout, items);
      });
    }
  } finally {
    if (route) html.dataset.route = route;
    html.style.overflowAnchor = anchor;
    if (scrollY !== y) scrollTo({ top: y, behavior: 'instant' });
  }
  return { layout, items };
}
