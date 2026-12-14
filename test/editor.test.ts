// Tests for the editor's pure parts: the field map against the content schema, the round trip of a document
// through the forms, editing by path, drafts, the preview's messages and image shrinking.
// Usage: npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { z } from 'zod';
import { BUNDLED_CONTENT } from '../data/content.ts';
import { contentSchema, type Content } from '../lib/content/schema.ts';
import { shapeProblems } from '../lib/editor/check.ts';
import { plainMessages } from '../lib/editor/messages.ts';
import { getIn, moveItem, moveToList, parsePath, pathText, setIn, updateList, type Path } from '../lib/editor/doc.ts';
import { clearDraft, draftKey, draftToOffer, readDrafts, writeDraft } from '../lib/editor/drafts.ts';
import { acceptMessage, overflowText, renderBlockers } from '../lib/editor/preview.ts';
import { EDITOR_PAGES, fieldPath, placeNames, projectDetailOf, screenAt, screenOf, type Field } from '../lib/editor/spec.ts';
import { inputOf, tagsOf, valueOf } from '../lib/editor/values.ts';
import { encodingsFor, shrinkTarget } from '../lib/images/shrink.ts';

const copy = (): Content => structuredClone(BUNDLED_CONTENT);
/** The document as the server hands it to the editor (lib/content/editor.ts: the schema's key order, two spaces). */
const served = (content: unknown) => `${JSON.stringify(contentSchema.parse(content), null, 2)}\n`;

// ---------------------------------------------------------------------------------------------------------------
// The field map covers the schema
// ---------------------------------------------------------------------------------------------------------------

/** Every leaf of the schema as a pattern: `home.photos[].src`; both sides of a union, inside nullables. */
function schemaLeaves(schema: z.ZodType, at: string, out: Set<string>) {
  const def = (schema as unknown as { def: Record<string, unknown> & { type: string } }).def;
  switch (def.type) {
    case 'object':
      for (const [key, value] of Object.entries(def.shape as Record<string, z.ZodType>)) schemaLeaves(value, at ? `${at}.${key}` : key, out);
      break;
    case 'array':
      schemaLeaves(def.element as z.ZodType, `${at}[]`, out);
      break;
    case 'tuple':
      for (const item of def.items as z.ZodType[]) schemaLeaves(item, `${at}[]`, out);
      break;
    case 'union':
      for (const option of def.options as z.ZodType[]) schemaLeaves(option, at, out);
      break;
    case 'nullable':
      schemaLeaves(def.innerType as z.ZodType, at, out);
      break;
    default:
      out.add(at);
  }
}

const IMAGE_LEAVES: Record<string, string[]> = { url: [''], sized: ['.src', '.w', '.h'], photo: ['.src', '.thumb', '.tall'], project: ['.thumb', '.large', '.w', '.h'] };

/** Every leaf the editor's fields reach, as the same patterns. Lists' indexes become []. */
function specLeaves(fields: Field[], at: string, out: Set<string>) {
  const join = (key: string | null) => (key === null ? at : at ? `${at}.${key}` : key);
  for (const field of fields) {
    switch (field.kind) {
      case 'category':
        break;
      case 'group':
        specLeaves(field.fields, join(field.key), out);
        break;
      case 'list':
        specLeaves(field.item.fields, `${join(field.key)}[]`, out);
        break;
      case 'tags':
        out.add(`${join(field.key)}[]`);
        break;
      case 'image':
        for (const leaf of IMAGE_LEAVES[field.shape]) out.add(join(field.key) + leaf);
        break;
      case 'skillIcon':
        out.add(`${join(field.key)}.tile`);
        out.add(`${join(field.key)}.src`);
        break;
      default:
        out.add(join(field.key));
    }
  }
}
const patternOf = (path: Path) => pathText(path).replace(/\[\d+\]/g, '[]');

test('every field of the content schema has a control in the editor, and every control a field', () => {
  const fromSchema = new Set<string>();
  schemaLeaves(contentSchema, '', fromSchema);
  const fromSpec = new Set<string>();
  for (const page of EDITOR_PAGES) for (const screen of page.screens) specLeaves(screen.fields, patternOf(screen.base), fromSpec);
  assert.deepEqual([...fromSchema].filter((leaf) => !fromSpec.has(leaf)), [], 'fields with no control');
  assert.deepEqual([...fromSpec].filter((leaf) => !fromSchema.has(leaf)), [], 'controls with no field');
});

test('every new item has the keys of its schema, in the schema order', () => {
  const walk = (fields: Field[], at: Path) => {
    for (const field of fields) {
      if (field.kind === 'group') walk(field.fields, fieldPath(at, field.key));
      if (field.kind !== 'list') continue;
      const listPath = fieldPath(at, field.key);
      const sample = (getIn(BUNDLED_CONTENT, listPath) as unknown[]).find((item) => item !== undefined);
      if (field.item.create) {
        const created = field.item.create();
        if (sample !== undefined) {
          assert.equal(typeof created, typeof sample, pathText(listPath));
          if (typeof created === 'object') assert.deepEqual(Object.keys(created as object), Object.keys(sample as object), pathText(listPath));
        }
      }
      if (sample !== undefined) walk(field.item.fields, [...listPath, 0]);
    }
  };
  for (const page of EDITOR_PAGES) for (const screen of page.screens) walk(screen.fields, screen.base);
});

// ---------------------------------------------------------------------------------------------------------------
// The round trip
// ---------------------------------------------------------------------------------------------------------------

/** A document that uses every optional and nullable variant the schema allows. */
function everyVariant(): Content {
  const c = copy();
  c.home.selectedWork[0].link = null;
  c.home.selectedWork[0].linkLabel = null;
  c.home.selectedWork[1].link = 'https://example.com/work';
  c.home.selectedWork[1].linkLabel = '';
  c.home.selectedWork[1].stack = [];
  c.home.photos[0].tall = true;
  c.home.photos[1].tall = false;
  c.about.music.tracks[0].title = 'A track';
  c.about.music.artists[0].title = null;
  c.about.music.artists[1].title = '';
  c.about.interests = [];
  const [first, second] = c.projects.categories;
  first.items[0].link = null;
  first.items[0].github = null;
  first.items[1].link = 'https://example.com/live';
  first.items[1].github = 'https://github.com/example/code';
  first.items[1].tech = [];
  second.items = [];
  c.experience.roles[0].note = null;
  c.experience.roles[1].note = '';
  c.experience.roles[2].note = 'A note.';
  c.experience.roles[0].current = true;
  c.experience.roles[1].current = false;
  c.experience.education.activities[0].short = null;
  c.experience.education.activities[1].short = '';
  c.experience.education.activities[2].short = 'MBC';
  c.experience.education.courses[0].status = '';
  c.experience.education.awards = [];
  c.experience.skills[0].items[0].icon = { tile: 0 };
  c.experience.skills[0].items[1].icon = { src: '/space/v1/img/logos/umich.webp' };
  c.experience.skills.push({ group: 'Empty group', items: [] });
  c.site.profiles = [];
  return c;
}

/**
 * What the editor does with a document from loading to saving when the owner changes nothing: parse the served
 * text, let every control show its value and hand it back (inputOf, then valueOf with no change), and serialise.
 */
function throughTheForms(text: string): string {
  let doc = JSON.parse(text) as Content;
  const visit = (fields: Field[], at: Path) => {
    for (const field of fields) {
      if (field.kind === 'category') continue;
      const path = fieldPath(at, field.key);
      const value = getIn(doc, path);
      if (field.kind === 'group') visit(field.fields, path);
      else if (field.kind === 'list') (value as unknown[]).forEach((_, i) => visit(field.item.fields, [...path, i]));
      else if (field.kind === 'text' || field.kind === 'link' || field.kind === 'timeZone') {
        doc = setIn(doc, path, valueOf(inputOf(value), value, field.kind !== 'timeZone' && !!field.nullable));
      } else doc = setIn(doc, path, value);
    }
  };
  for (const page of EDITOR_PAGES) for (const screen of page.screens) visit(screen.fields, screen.base);
  return JSON.stringify(doc);
}

test('a document loaded into the forms and saved untouched is the same document', () => {
  for (const [name, content] of [['bundled', copy()], ['every variant', everyVariant()]] as const) {
    assert.ok(contentSchema.safeParse(content).success, `${name} passes the schema`);
    const text = served(content);
    const saved = throughTheForms(text);
    // Byte for byte, key order included: what is saved is what was loaded.
    assert.equal(`${JSON.stringify(JSON.parse(saved), null, 2)}\n`, text, name);
    // And the server, which parses what it is sent, stores the same again.
    assert.equal(served(JSON.parse(saved)), text, name);
  }
});

test('a text control writes back what it showed, and empties a nullable field to null', () => {
  assert.equal(valueOf(inputOf(null), null, true), null);
  assert.equal(valueOf(inputOf(''), '', true), '', 'a stored empty string stays one');
  assert.equal(valueOf('', 'a note', true), null);
  assert.equal(valueOf('', 'a title', false), '');
  assert.equal(valueOf('new', null, true), 'new');
  assert.deepEqual(tagsOf(' Next.js, React ,, TypeScript '), ['Next.js', 'React', 'TypeScript']);
});

// ---------------------------------------------------------------------------------------------------------------
// Editing by path
// ---------------------------------------------------------------------------------------------------------------

test('a change copies only its path and keeps every key in its place', () => {
  const doc = copy();
  const next = setIn(doc, ['experience', 'roles', 0, 'note'], 'Changed');
  assert.notEqual(next, doc);
  assert.equal(next.home, doc.home, 'untouched branches are shared');
  assert.deepEqual(Object.keys(next.experience.roles[0]), Object.keys(doc.experience.roles[0]));
  assert.equal(next.experience.roles[0].note, 'Changed');
  assert.equal(doc.experience.roles[0].note === 'Changed', false, 'the original is untouched');
  assert.equal(setIn(doc, ['home', 'bio'], doc.home.bio), doc, 'writing the same value changes nothing');
  assert.throws(() => setIn(doc, ['home', 'nope'], 1));
  assert.throws(() => setIn(doc, ['home', 'photos', 99, 'src'], 'x'));
});

test('lists: add, remove, reorder, and move a project to another category untouched', () => {
  const doc = copy();
  const reordered = updateList(doc, ['home', 'photos'], (list) => moveItem(list, 0, 2));
  assert.equal(reordered.home.photos[2], doc.home.photos[0]);
  assert.equal(reordered.home.photos.length, doc.home.photos.length);
  const project = doc.projects.categories[0].items[1];
  const moved = moveToList(doc, ['projects', 'categories', 0, 'items', 1], ['projects', 'categories', 3, 'items']);
  assert.equal(moved.projects.categories[0].items.length, doc.projects.categories[0].items.length - 1);
  assert.equal(moved.projects.categories[3].items.at(-1), project);
  assert.ok(contentSchema.safeParse(moved).success);
});

test('paths read and write the way the server reports problems', () => {
  for (const text of ['home.photos[2].src', 'projects.categories[0].items[11].tech[0]', 'site']) assert.equal(pathText(parsePath(text)), text);
  assert.deepEqual(parsePath('home.photos[2].src'), ['home', 'photos', 2, 'src']);
});

test('each field leads to the screen that shows it', () => {
  const at = (text: string) => screenOf(parsePath(text))?.screen.place;
  assert.deepEqual(at('home.bio'), { page: 'home', station: 1 });
  assert.deepEqual(at('home.photos[3].tall'), { page: 'home', station: 2 });
  assert.deepEqual(at('site.profiles[0].url'), { page: 'home', station: 3 });
  assert.deepEqual(at('site.name'), { page: 'home', station: 0 });
  assert.deepEqual(at('about.bio[1]'), { page: 'about', station: 0 });
  assert.deepEqual(at('facts.timeZone'), { page: 'about', station: 0 });
  assert.deepEqual(at('about.music.artists[0].art'), { page: 'about', station: 2 });
  assert.deepEqual(at('projects.categories[2].items[0].tech[1]'), { page: 'projects', station: 2 });
  assert.deepEqual(at('experience.education.courses[4].code'), { page: 'experience', station: 1 });
  assert.deepEqual(at('experience.skills[1].items[2].icon.tile'), { page: 'experience', station: 2 });
  assert.equal(screenAt({ page: 'experience', station: 0 })?.screen.id, 'experience-roles');
  assert.deepEqual(projectDetailOf(parsePath('projects.categories[1].items[4].body')), { category: 1, index: 4 });
  assert.equal(projectDetailOf(parsePath('projects.categories[1].items[4].title')), null);
});

test('a problem says where it is in the owner\'s words', () => {
  const doc = copy();
  const names = (text: string) => placeNames(doc, parsePath(text));
  assert.deepEqual(names('experience.roles[0].logo'), ['Experience', 'Roles', doc.experience.roles[0].org, 'Logo']);
  assert.deepEqual(names('home.photos[2].src'), ['Home', 'Photos and selected work', 'Photos', 'Photo 3']);
  assert.deepEqual(names('site.email'), ['Home', 'Contact', 'Email']);
  assert.deepEqual(names('facts.timeZone'), ['About', 'Time zone']);
  assert.deepEqual(names('projects.categories[1].items[0].tech[2]'), ['Projects', doc.projects.categories[1].name, 'Projects', doc.projects.categories[1].items[0].title, 'Built with']);
  assert.deepEqual(names('experience.skills[0].items[1].icon.tile'), ['Experience', 'Skills', 'Groups', doc.experience.skills[0].items[0] && doc.experience.skills[0].group, 'Skills', doc.experience.skills[0].items[1].name, 'Icon']);
  assert.deepEqual(names('projects.categories'), []);
  assert.deepEqual(names('experience.roles[99].logo'), ['Experience', 'Roles'], 'an item since removed');
});

// ---------------------------------------------------------------------------------------------------------------
// Drafts
// ---------------------------------------------------------------------------------------------------------------

function memoryStore() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    key: (i: number) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  };
}

test('drafts are kept per version, offered when they differ, and flagged when started on an older version', () => {
  const store = memoryStore();
  const loaded = copy();
  const edited = setIn(loaded, ['home', 'bio'], 'Edited');
  assert.equal(draftToOffer(readDrafts(store), '7', loaded), null, 'nothing kept');
  assert.ok(writeDraft(store, '7', edited, 1000));
  assert.deepEqual(draftToOffer(readDrafts(store), '7', loaded), { draft: { base: '7', savedAt: 1000, content: edited }, stale: false });
  assert.equal(draftToOffer(readDrafts(store), '7', edited), null, 'the same as what is open: nothing to offer');
  // Version 8 was saved since (in another tab, or by a restore): the draft is offered as one on an older version.
  const offer = draftToOffer(readDrafts(store), '8', loaded);
  assert.equal(offer?.stale, true);
  writeDraft(store, null, loaded, 500);
  assert.deepEqual(readDrafts(store).map((d) => d.base), ['7', null], 'newest first');
  clearDraft(store, '7');
  assert.equal(store.map.has(draftKey('7')), false);
  store.setItem('edit-draft:v1:broken', '{not json');
  store.setItem('unrelated', '{}');
  assert.deepEqual(readDrafts(store).map((d) => d.base), [null], 'damaged and unrelated entries are skipped');
});

test('a browser that refuses storage loses nothing else', () => {
  const refusing = { ...memoryStore(), setItem: () => { throw new Error('QuotaExceededError'); } };
  assert.equal(writeDraft(refusing, '1', copy()), false);
  const blocked = { getItem: () => null, setItem: () => {}, removeItem: () => {}, key: () => null, get length(): number { throw new Error('SecurityError'); } };
  assert.deepEqual(readDrafts(blocked), []);
});

// ---------------------------------------------------------------------------------------------------------------
// The preview
// ---------------------------------------------------------------------------------------------------------------

test('the preview and the editor accept messages only from each other, on the site origin', () => {
  const editor = {};
  const own = 'http://localhost:3000';
  assert.equal(acceptMessage({ origin: own, source: editor }, editor, own), true);
  assert.equal(acceptMessage({ origin: 'https://evil.example', source: editor }, editor, own), false);
  assert.equal(acceptMessage({ origin: own, source: {} }, editor, own), false, 'another window of the same origin');
  assert.equal(acceptMessage({ origin: 'null', source: editor }, editor, 'null'), false, 'an opaque origin');
  assert.equal(acceptMessage({ origin: own, source: null }, null, own), false);
});

test('what does not fit is said in the owner\'s words', () => {
  assert.equal(
    overflowText({ page: 'experience', station: 0, layout: 'frame', kind: 'off', what: 'the roles table', by: 40.4 }),
    'Experience, screen 1: the roles table runs 40 px off the screen on desktop',
  );
  assert.equal(
    overflowText({ page: 'projects', station: 2, layout: 'flow', kind: 'cut', what: 'a project title', by: 12, text: 'A long title' }),
    'Projects, screen 3: a project title is cut short on a phone ("A long title")',
  );
});

test('the preview renders any draft except what would break the pages', () => {
  assert.deepEqual(renderBlockers(copy()), []);
  const half = copy();
  half.site.email = 'jer';
  half.site.profiles[0].url = 'htt';
  assert.deepEqual(renderBlockers(half), [], 'half-typed text still renders');
  const broken = copy();
  broken.home.photos = [];
  broken.experience.roles = [];
  broken.facts.timeZone = 'America/Detro';
  assert.equal(renderBlockers(broken).length, 3);
});

test('a document of the wrong shape cannot open in the forms; wrong values can', () => {
  assert.deepEqual(shapeProblems(copy()), []);
  const values = copy();
  values.site.email = 'not an email';
  values.home.photos = [];
  assert.deepEqual(shapeProblems(values), []);
  const shape = copy() as unknown as { home: { bio?: string }; projects: { categories: unknown[] } };
  delete shape.home.bio;
  shape.projects.categories.pop();
  assert.deepEqual(shapeProblems(shape).map((p) => p.split(':')[0]), ['home.bio', 'projects.categories']);
});

// ---------------------------------------------------------------------------------------------------------------
// Shrinking images in the browser
// ---------------------------------------------------------------------------------------------------------------

test('a large image is shrunk only as far as its largest variant allows', () => {
  assert.deepEqual(shrinkTarget('photo', 6000, 4000), { w: 1600, h: 1067 }, 'long side 1600');
  assert.deepEqual(shrinkTarget('photo', 3000, 4000), { w: 1200, h: 1600 });
  assert.deepEqual(shrinkTarget('project', 4000, 3000), { w: 1400, h: 1050 }, 'width 1400');
  assert.deepEqual(shrinkTarget('portrait', 3000, 4000), { w: 560, h: 747 }, 'short side 560');
  assert.deepEqual(shrinkTarget('work', 3000, 2000), { w: 520, h: 347 });
  assert.deepEqual(shrinkTarget('logo', 1000, 500), { w: 224, h: 112 }, 'a square crop of 112 needs the short side');
  assert.deepEqual(shrinkTarget('music', 3000, 3000), { w: 192, h: 192 });
  assert.deepEqual(shrinkTarget('skill', 2000, 1000), { w: 96, h: 48 }, 'within a 96 box');
  assert.deepEqual(shrinkTarget('photo', 1200, 800), { w: 1200, h: 800 }, 'never enlarged');
  assert.deepEqual(encodingsFor('logo'), [{ type: 'image/png' }], 'logos keep transparency');
  assert.equal(encodingsFor('photo')[0].type, 'image/jpeg');
});

test('problems are worded for the owner, each once', () => {
  assert.deepEqual(
    plainMessages([
      'Expected a site path starting with "/" or an https:// URL',
      'Images must be site paths (/space/...) or files uploaded through the editor',
      'Too small: expected string to have >=1 characters',
      'Too small: expected string to have >=1 characters',
      'Something new',
    ]),
    ['Add an image.', 'This image is not stored with the site. Upload it here again.', 'Fill this in.', 'Something new'],
  );
});
