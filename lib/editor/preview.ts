// The messages between the editor (/edit) and its live preview (/edit/preview), which runs in a frame inside it.
// The editor sends the owner's draft and where to look; the preview renders the site's own pages from the draft
// and reports back what it shows and what does not fit.
//
// Both ends accept a message only from the other window, and only from this site's own origin (see acceptMessage).
//
// Plain TypeScript with no browser or Next.js imports beyond types, so `node --test` covers the pure parts.
import type { Content } from '../content/schema.ts';

export const PAGES = ['home', 'about', 'projects', 'experience'] as const;
export type Page = (typeof PAGES)[number];

/** Where the preview looks: a page and one of its stations (0-based). */
export interface Place {
  page: Page;
  station: number;
}

/** Something on one station that does not fit its screen. */
export interface Overflow {
  page: Page;
  station: number;
  /** 'frame': the desktop composition; 'flow': the phone layout. */
  layout: 'frame' | 'flow';
  /** 'off': runs off the screen (by `by` pixels of the 1440 x 900 frame, or of the phone's width). 'cut': text cut short. */
  kind: 'off' | 'cut';
  /** What it is, in words: "the roles table", "a card title". */
  what: string;
  by: number;
  /** For text cut short, the text. */
  text?: string;
}

export type ToPreview =
  /**
   * The editor is listening. The frame can load and announce itself before the editor's own page is running (Safari
   * often does), so the editor asks once it listens, and the preview answers with `ready` again.
   */
  | { type: 'hello' }
  | { type: 'draft'; seq: number; content: Content }
  | { type: 'show'; place: Place; project?: { category: number; index: number } | null }
  | { type: 'pause'; paused: boolean };

export type FromPreview =
  | { type: 'ready' }
  /** The draft `seq` is on screen; or it could not be shown, for `blocked` reasons, and the last one that could stays. */
  | { type: 'rendered'; seq: number; blocked: string[] }
  /** Overflows found on the pages, in one layout; replaces what that layout reported before. */
  | { type: 'overflow'; layout: 'frame' | 'flow'; items: Overflow[] }
  /** The owner moved the preview themselves (a tab, the rail, scrolling). */
  | { type: 'at'; place: Place }
  /** Whether the 3D scene is running, or the preview shows the plain page (no WebGL, or the scene failed). */
  | { type: 'scene'; running: boolean };

/**
 * Whether a message event comes from `expected` (the other window) on this site's own origin. Comparing the
 * serialized origin is safe here: both sides are this one tuple origin, and an opaque "null" never equals it.
 */
export function acceptMessage(event: { origin: string; source: unknown }, expected: unknown, ownOrigin: string): boolean {
  return expected != null && event.source === expected && event.origin !== 'null' && event.origin === ownOrigin;
}

/**
 * Why the pages cannot be rendered from a draft at all, in the owner's words; empty when they can. The pages render
 * any text, even a half-typed address, so only what would break them counts: the carousel needs a photograph, the
 * roles table a role, the Projects page exactly four categories, and the clock a real time zone.
 */
export function renderBlockers(content: Content): string[] {
  const blockers: string[] = [];
  if (!content.home.photos.length) blockers.push('Home needs at least one photo.');
  if (!content.experience.roles.length) blockers.push('Experience needs at least one role.');
  if (content.projects.categories.length !== 4) blockers.push('Projects needs exactly four categories.');
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: content.facts.timeZone });
  } catch {
    blockers.push(`"${content.facts.timeZone}" is not a time zone the clock can show.`);
  }
  return blockers;
}

const PAGE_TITLES: Record<Page, string> = { home: 'Home', about: 'About', projects: 'Projects', experience: 'Experience' };

/** An overflow in the owner's words: "Experience, screen 1: the roles table runs 40 px off the screen on desktop". */
export function overflowText(item: Overflow): string {
  const where = `${PAGE_TITLES[item.page]}, screen ${item.station + 1}`;
  const on = item.layout === 'frame' ? 'on desktop' : 'on a phone';
  if (item.kind === 'cut') return `${where}: ${item.what} is cut short ${on}${item.text ? ` ("${item.text}")` : ''}`;
  return `${where}: ${item.what} runs ${Math.round(item.by)} px off the screen ${on}`;
}
