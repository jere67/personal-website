// What the editor shows, organised the way the owner thinks about the site: by page, and within a page by screen
// (a station of the 3D scene), with every field of the content document in the place where it shows. The forms
// are drawn from this description (app/edit/(editor)/fields), and the tests check it against the content schema:
// every field in the schema must appear here (test/editor.test.ts).
//
// A field's `key` is relative to the object it sits in; `null` means the value itself (an item of a list of texts,
// or an image whose value is the whole object). Plain TypeScript, so `node --test` covers it.
import type { ImageKind } from '../images/kinds.ts';
import type { Content } from '../content/schema.ts';
import { getIn, type Path } from './doc.ts';
import type { Page, Place } from './preview.ts';

/** How an image field's value is shaped, which decides how its upload fills it. */
export type ImageShape =
  /** A path or URL: a logo, cover art. */
  | 'url'
  /** { src, w, h }: the portrait, a selected-work picture. */
  | 'sized'
  /** { src, thumb, tall }: a carousel photograph. */
  | 'photo'
  /** { thumb, large, w, h }: a project's picture. */
  | 'project';

export type Field =
  | {
      kind: 'text';
      key: string | null;
      label: string;
      hint?: string;
      /** More than one: a multi-line box of about this many lines. */
      lines?: number;
      type?: 'email';
      /** Empty means none: the value becomes null when the box is emptied, and null shows as an empty box. */
      nullable?: boolean;
      placeholder?: string;
    }
  | { kind: 'link'; key: string; label: string; hint?: string; nullable?: boolean; placeholder?: string }
  | { kind: 'bool'; key: string; label: string; hint?: string }
  | { kind: 'timeZone'; key: string; label: string; hint?: string }
  | { kind: 'tags'; key: string; label: string; hint?: string; noun: string }
  | { kind: 'image'; key: string | null; label: string; image: ImageKind; shape: ImageShape; hint?: string }
  | { kind: 'skillIcon'; key: string; label: string }
  | { kind: 'group'; key: string; label: string; fields: Field[] }
  | { kind: 'list'; key: string; label: string; hint?: string; item: ItemSpec; min?: number }
  /** A project's category: moves the project to another one. Not a field of the document. */
  | { kind: 'category' };

export interface ItemSpec {
  /** "role", "photo": for "Add role", "Remove photo 3". */
  noun: string;
  /** The item's name in its list: its title, or a fallback such as "New role". */
  title: (item: never, index: number) => string;
  fields: Field[];
  /** A new, empty item, its keys in the schema's order. Null: items arrive by upload only (photos). */
  create: (() => unknown) | null;
  /** Where "Add" puts a new item. Roles are newest first. */
  addAt?: 'start' | 'end';
  /** Shown one under the other with no card around each: paragraphs. */
  plain?: boolean;
}

export interface Screen {
  id: string;
  title: string;
  /** What the owner sees there, in a few words. */
  hint?: string;
  /** Where the title comes from instead, when the owner names the screen (a project category). */
  titleFrom?: Path;
  /** Where the field's object is: every field key is relative to it. */
  base: Path;
  /** The station that shows it; null for what no page shows (the description in search results). */
  place: Place | null;
  fields: Field[];
}

export interface PageSpec {
  id: 'site' | Page;
  title: string;
  screens: Screen[];
}

const str = (value: unknown, fallback: string) => (typeof value === 'string' && value.trim() ? value.trim() : fallback);

const role: ItemSpec = {
  noun: 'role',
  title: (item: { org: string; dates: string }) => str(item.org, 'New role'),
  addAt: 'start',
  create: () => ({ dates: '', org: '', logo: '', role: '', team: '', place: '', current: false, note: null }),
  fields: [
    { kind: 'text', key: 'org', label: 'Organisation' },
    { kind: 'text', key: 'role', label: 'Role' },
    { kind: 'text', key: 'team', label: 'Team', hint: 'Shown after the role. Leave empty for none.' },
    { kind: 'text', key: 'dates', label: 'Dates', placeholder: 'May 2025 - Present' },
    { kind: 'text', key: 'place', label: 'Place' },
    { kind: 'bool', key: 'current', label: 'Current role', hint: 'Screen readers hear "current" after the dates.' },
    { kind: 'image', key: 'logo', label: 'Logo', image: 'logo', shape: 'url' },
    { kind: 'text', key: 'note', label: 'Note', lines: 3, nullable: true, hint: 'Shown under the role when it is selected. Leave empty for none.' },
  ],
};

const profile: ItemSpec = {
  noun: 'link',
  title: (item: { name: string }) => str(item.name, 'New link'),
  create: () => ({ name: '', handle: '', url: '' }),
  fields: [
    { kind: 'text', key: 'name', label: 'Name', placeholder: 'GitHub' },
    { kind: 'text', key: 'handle', label: 'Handle', hint: 'Shown beside the name under Contact.', placeholder: '@jere67' },
    { kind: 'link', key: 'url', label: 'Address', placeholder: 'https://' },
  ],
};

const music = (artist: boolean): ItemSpec => ({
  noun: artist ? 'artist' : 'track',
  title: (item: { title: string | null; artist: string }) => (item.title ? `${item.title} - ${str(item.artist, '?')}` : str(item.artist, artist ? 'New artist' : 'New track')),
  create: () => ({ title: artist ? null : '', artist: '', art: '' }),
  fields: [
    {
      kind: 'text',
      key: 'title',
      label: 'Track title',
      nullable: true,
      hint: artist ? 'Leave empty: an artist has no track title.' : 'Leave empty to show the artist alone.',
    },
    { kind: 'text', key: 'artist', label: 'Artist' },
    { kind: 'image', key: 'art', label: artist ? 'Artist picture' : 'Cover', image: 'music', shape: 'url' },
  ],
});

const project: ItemSpec = {
  noun: 'project',
  title: (item: { title: string }) => str(item.title, 'New project'),
  create: () => ({ title: '', summary: '', body: '', tech: [], image: { thumb: '', large: '', w: 1400, h: 875 }, link: null, github: null }),
  fields: [
    { kind: 'text', key: 'title', label: 'Title' },
    { kind: 'category' },
    { kind: 'image', key: 'image', label: 'Picture', image: 'project', shape: 'project', hint: 'Shown on the card and, larger, in the detail.' },
    { kind: 'tags', key: 'tech', label: 'Built with', noun: 'technology', hint: 'The card shows the first three.' },
    { kind: 'text', key: 'summary', label: 'Summary', lines: 3, hint: 'Shown in the detail when the description is empty.' },
    { kind: 'text', key: 'body', label: 'Description', lines: 6, hint: 'Shown in the detail.' },
    { kind: 'link', key: 'link', label: 'Live site', nullable: true, placeholder: 'None' },
    { kind: 'link', key: 'github', label: 'Code', nullable: true, placeholder: 'None' },
  ],
};

const category = (k: number): Screen => ({
  id: `projects-${k}`,
  title: `Category ${k + 1}`,
  titleFrom: ['projects', 'categories', k, 'name'],
  base: ['projects', 'categories', k],
  place: { page: 'projects', station: k },
  fields: [
    { kind: 'text', key: 'name', label: 'Category name' },
    { kind: 'list', key: 'items', label: 'Projects', hint: 'Six fit on a screen; more get a pager.', item: project },
  ],
});

export const EDITOR_PAGES: PageSpec[] = [
  {
    id: 'site',
    title: 'Site',
    screens: [
      {
        id: 'site',
        title: 'Site',
        hint: 'Shown on every page and to search engines.',
        base: ['site'],
        place: { page: 'home', station: 0 },
        fields: [
          { kind: 'text', key: 'name', label: 'Your name', hint: 'The heading on Home, and in every browser tab.' },
          { kind: 'text', key: 'description', label: 'Description', lines: 3, hint: 'Shown by search engines and link previews.' },
          { kind: 'link', key: 'url', label: 'Site address', hint: 'Where the site lives. Links to it are made from this.', placeholder: 'https://www.example.com' },
        ],
      },
    ],
  },
  {
    id: 'home',
    title: 'Home',
    screens: [
      {
        id: 'home-top',
        title: 'Top',
        base: ['home'],
        place: { page: 'home', station: 0 },
        fields: [{ kind: 'image', key: 'portrait', label: 'Portrait', image: 'portrait', shape: 'sized', hint: 'Drawn in a circle.' }],
      },
      {
        id: 'home-intro',
        title: 'Introduction',
        hint: 'The table under it lists your roles from Experience.',
        base: ['home'],
        place: { page: 'home', station: 1 },
        fields: [{ kind: 'text', key: 'bio', label: 'Introduction', lines: 5 }],
      },
      {
        id: 'home-work',
        title: 'Photos and selected work',
        base: ['home'],
        place: { page: 'home', station: 2 },
        fields: [
          {
            kind: 'list',
            key: 'photos',
            label: 'Photos',
            min: 1,
            hint: 'The carousel shows them in this order.',
            item: {
              noun: 'photo',
              title: (_item: unknown, i: number) => `Photo ${i + 1}`,
              create: null,
              fields: [
                { kind: 'image', key: null, label: 'Photo', image: 'photo', shape: 'photo' },
                { kind: 'bool', key: 'tall', label: 'Upright', hint: 'Shown whole, with bars at the sides, instead of filling the frame.' },
              ],
            },
          },
          {
            kind: 'list',
            key: 'selectedWork',
            label: 'Selected work',
            item: {
              noun: 'piece of work',
              title: (item: { title: string }) => str(item.title, 'New piece of work'),
              create: () => ({ title: '', summary: '', stack: [], image: { src: '', w: 520, h: 325 }, link: null, linkLabel: null }),
              fields: [
                { kind: 'text', key: 'title', label: 'Title' },
                { kind: 'text', key: 'summary', label: 'Summary', lines: 3 },
                { kind: 'tags', key: 'stack', label: 'Built with', noun: 'technology' },
                { kind: 'image', key: 'image', label: 'Picture', image: 'work', shape: 'sized' },
                { kind: 'link', key: 'link', label: 'Link', nullable: true, placeholder: 'None' },
                { kind: 'text', key: 'linkLabel', label: 'Link text', nullable: true, hint: 'Shown only with a link.', placeholder: 'Visit site' },
              ],
            },
          },
        ],
      },
      {
        id: 'home-contact',
        title: 'Contact',
        hint: 'The links are in the top bar of every page too.',
        base: ['site'],
        place: { page: 'home', station: 3 },
        fields: [
          { kind: 'text', key: 'email', label: 'Email', type: 'email' },
          { kind: 'list', key: 'profiles', label: 'Links', item: profile },
        ],
      },
    ],
  },
  {
    id: 'about',
    title: 'About',
    screens: [
      {
        id: 'about-bio',
        title: 'About',
        base: [],
        place: { page: 'about', station: 0 },
        fields: [
          {
            kind: 'group',
            key: 'about',
            label: '',
            fields: [
              {
                kind: 'list',
                key: 'bio',
                label: 'Paragraphs',
                item: {
                  noun: 'paragraph',
                  title: (_item: unknown, i: number) => `Paragraph ${i + 1}`,
                  plain: true,
                  create: () => '',
                  fields: [{ kind: 'text', key: null, label: 'Paragraph', lines: 4 }],
                },
              },
            ],
          },
          {
            kind: 'group',
            key: 'facts',
            label: '',
            fields: [
              { kind: 'text', key: 'place', label: 'Currently in', placeholder: 'Ann Arbor, MI' },
              { kind: 'timeZone', key: 'timeZone', label: 'Time zone', hint: 'For the clock beside the place.' },
              { kind: 'link', key: 'wakatime', label: 'WakaTime profile', hint: 'The coding hours link here.' },
            ],
          },
        ],
      },
      {
        id: 'about-interests',
        title: 'Interests',
        base: ['about'],
        place: { page: 'about', station: 1 },
        fields: [
          {
            kind: 'list',
            key: 'interests',
            label: 'Interests',
            item: {
              noun: 'interest',
              title: (item: { name: string }) => str(item.name, 'New interest'),
              create: () => ({ name: '', kind: '', text: '' }),
              fields: [
                { kind: 'text', key: 'name', label: 'Name' },
                { kind: 'text', key: 'kind', label: 'Kind', hint: 'The small label beside the name.' },
                { kind: 'text', key: 'text', label: 'Text', lines: 3 },
              ],
            },
          },
        ],
      },
      {
        id: 'about-music',
        title: 'Music',
        hint: 'The line under the lists shows what you are playing now, from ListenBrainz.',
        base: ['about', 'music'],
        place: { page: 'about', station: 2 },
        fields: [
          { kind: 'list', key: 'tracks', label: 'Top tracks', item: music(false) },
          { kind: 'list', key: 'artists', label: 'Top artists', item: music(true) },
        ],
      },
    ],
  },
  {
    id: 'projects',
    title: 'Projects',
    screens: [0, 1, 2, 3].map(category),
  },
  {
    id: 'experience',
    title: 'Experience',
    screens: [
      {
        id: 'experience-roles',
        title: 'Roles',
        hint: 'Home lists them too.',
        base: ['experience'],
        place: { page: 'experience', station: 0 },
        fields: [{ kind: 'list', key: 'roles', label: 'Roles', min: 1, hint: 'Newest first.', item: role }],
      },
      {
        id: 'experience-education',
        title: 'Education',
        base: ['experience', 'education'],
        place: { page: 'experience', station: 1 },
        fields: [
          { kind: 'text', key: 'school', label: 'School' },
          { kind: 'image', key: 'logo', label: 'Logo', image: 'logo', shape: 'url' },
          { kind: 'text', key: 'degree', label: 'Degree' },
          { kind: 'text', key: 'minors', label: 'Minors', hint: 'The dimmer line under the degree.' },
          {
            kind: 'list',
            key: 'awards',
            label: 'Awards',
            item: {
              noun: 'award',
              title: (item: { title: string }) => str(item.title, 'New award'),
              create: () => ({ title: '', desc: '' }),
              fields: [
                { kind: 'text', key: 'title', label: 'Award' },
                { kind: 'text', key: 'desc', label: 'Details' },
              ],
            },
          },
          {
            kind: 'list',
            key: 'courses',
            label: 'Coursework',
            item: {
              noun: 'course',
              title: (item: { code: string; title: string }) => str([item.code, item.title].filter(Boolean).join(' '), 'New course'),
              create: () => ({ code: '', title: '', status: '' }),
              fields: [
                { kind: 'text', key: 'code', label: 'Code', placeholder: 'EECS 482' },
                { kind: 'text', key: 'title', label: 'Title' },
                { kind: 'text', key: 'status', label: 'Status', hint: 'A small label such as "In progress". Leave empty for none.' },
              ],
            },
          },
          {
            kind: 'list',
            key: 'activities',
            label: 'Activities',
            item: {
              noun: 'activity',
              title: (item: { name: string; short: string | null }) => str(item.short || item.name, 'New activity'),
              create: () => ({ name: '', short: null, logo: '', role: '' }),
              fields: [
                { kind: 'text', key: 'name', label: 'Name' },
                { kind: 'text', key: 'short', label: 'Short name', nullable: true, hint: 'An abbreviation shown in place of the name, which then explains it. Leave empty for none.' },
                { kind: 'text', key: 'role', label: 'Your role' },
                { kind: 'image', key: 'logo', label: 'Logo', image: 'logo', shape: 'url' },
              ],
            },
          },
        ],
      },
      {
        id: 'experience-skills',
        title: 'Skills',
        base: ['experience'],
        place: { page: 'experience', station: 2 },
        fields: [
          {
            kind: 'list',
            key: 'skills',
            label: 'Groups',
            item: {
              noun: 'group',
              title: (item: { group: string }) => str(item.group, 'New group'),
              create: () => ({ group: '', items: [] }),
              fields: [
                { kind: 'text', key: 'group', label: 'Group name' },
                {
                  kind: 'list',
                  key: 'items',
                  label: 'Skills',
                  item: {
                    noun: 'skill',
                    title: (item: { name: string }) => str(item.name, 'New skill'),
                    create: () => ({ name: '', icon: { tile: 0 } }),
                    fields: [
                      { kind: 'text', key: 'name', label: 'Name' },
                      { kind: 'skillIcon', key: 'icon', label: 'Icon' },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    ],
  },
];

/** The path of a field inside an object at `base`. */
export const fieldPath = (base: Path, key: string | null): Path => (key === null ? base : [...base, key]);

/** Every screen, with its page. */
export const SCREENS: { page: PageSpec; screen: Screen }[] = EDITOR_PAGES.flatMap((page) => page.screens.map((screen) => ({ page, screen })));


/**
 * The screen that holds the field at `path`, for moving the preview there and for placing a problem the server
 * reports. The longest match wins.
 */
export function screenOf(path: Path): { page: PageSpec; screen: Screen } | null {
  let best: { page: PageSpec; screen: Screen; depth: number } | null = null;
  for (const { page, screen } of SCREENS) {
    for (const field of screen.fields) {
      if (field.kind === 'category') continue;
      const own = fieldPath(screen.base, field.key);
      if (!own.every((key, i) => key === path[i])) continue;
      const depth = own.length;
      if (!best || depth > best.depth) best = { page, screen, depth };
    }
  }
  return best && { page: best.page, screen: best.screen };
}

/** The screen showing a station of a page: the one on that page's own tab first (Home's top also shows Site). */
export function screenAt(place: Place): { page: PageSpec; screen: Screen } | null {
  const at = SCREENS.filter(({ screen }) => screen.place?.page === place.page && screen.place.station === place.station);
  return at.find(({ page }) => page.id === place.page) ?? at[0] ?? null;
}

/** A screen's title: its own, or the name the owner gave it in the document. */
export function screenTitle(screen: Screen, doc: unknown): string {
  const named = screen.titleFrom && getIn(doc, screen.titleFrom);
  return typeof named === 'string' && named.trim() ? named.trim() : screen.title;
}

/** The project whose detail a path is in, if it is one of the fields only the detail shows. */
export function projectDetailOf(path: Path): { category: number; index: number } | null {
  const [a, b, category, items, index, field] = path;
  if (a !== 'projects' || b !== 'categories' || items !== 'items' || typeof category !== 'number' || typeof index !== 'number') return null;
  return field === 'summary' || field === 'body' || field === 'link' || field === 'github' ? { category, index } : null;
}

export type { Content };

/**
 * Where a path is, in the owner's words: the page, the screen and the fields and items leading to it, for example
 * ['Experience', 'Roles', 'Coinbase', 'Logo']. Items are named by their titles in `doc`.
 */
export function placeNames(doc: unknown, path: Path): string[] {
  const found = screenOf(path);
  if (!found) return [];
  const names = [found.page.title];
  const title = screenTitle(found.screen, doc);
  if (title !== found.page.title) names.push(title);
  let fields = found.screen.fields;
  let at: Path = found.screen.base;
  for (;;) {
    const field = fields.find((f) => f.kind !== 'category' && fieldPath(at, f.key).every((key, i) => key === path[i]) && f.key !== null);
    if (!field || field.kind === 'category') break;
    const own = fieldPath(at, field.key);
    if (field.label && names.at(-1) !== field.label) names.push(field.label);
    if (field.kind === 'group') {
      fields = field.fields;
      at = own;
    } else if (field.kind === 'list' && typeof path[own.length] === 'number') {
      const index = path[own.length] as number;
      const item = getIn(doc, [...own, index]);
      // The problems may be a moment older than the draft (they are worked out after typing): an item since removed
      // has no name to give.
      if (item === undefined) break;
      names.push((field.item.title as (value: unknown, i: number) => string)(item, index));
      fields = field.item.fields;
      at = [...own, index];
    } else break;
  }
  return names;
}
