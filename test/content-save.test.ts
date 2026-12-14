// Tests for saving content: the save-only rules (lib/content/limits.ts) and the wait for the public pages to show a
// saved revision (lib/content/publish.ts), against a stubbed fetch.
// Usage: npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUNDLED_CONTENT } from '../data/content.ts';
import { pathOf, saveIssues, saveRulesOf } from '../lib/content/limits.ts';
import { revisionIn, waitForRevision } from '../lib/content/publish.ts';
import { contentSchema } from '../lib/content/schema.ts';

const copy = () => structuredClone(BUNDLED_CONTENT);
const STORE = 'https://abc123xyz.public.blob.vercel-storage.com';

test('the Blob host comes from BLOB_STORE_ID or from the token, in lowercase', () => {
  assert.deepEqual(saveRulesOf({ BLOB_STORE_ID: 'store_AbC123XyZ' }).imageHosts, ['abc123xyz.public.blob.vercel-storage.com']);
  assert.deepEqual(saveRulesOf({ BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_AbC123XyZ_secretpart' }).imageHosts, ['abc123xyz.public.blob.vercel-storage.com']);
  assert.deepEqual(saveRulesOf({}).imageHosts, []);
  assert.equal(saveRulesOf({}).localUploads, true);
  assert.equal(saveRulesOf({ VERCEL: '1' }).localUploads, false);
  assert.equal(saveRulesOf({ BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_a_b' }).localUploads, false);
});

test('the bundled content passes the save rules', () => {
  assert.deepEqual(saveIssues(copy(), saveRulesOf({})), []);
  assert.deepEqual(saveIssues(copy(), saveRulesOf({ VERCEL: '1', BLOB_STORE_ID: 'store_abc123xyz' })), []);
});

test('images on other hosts are refused on save, by path, but still read', () => {
  const content = copy();
  content.home.photos[2].src = 'https://example.com/tracker.jpg';
  content.experience.roles[0].logo = `${STORE}/img/logo/${'a'.repeat(32)}.webp`;
  content.experience.skills[0].items[0].icon = { src: 'https://evil.example/x.webp' };
  const rules = saveRulesOf({ BLOB_STORE_ID: 'store_ABC123XYZ' });
  assert.ok(contentSchema.safeParse(content).success, 'the read schema still accepts it');
  assert.deepEqual(
    saveIssues(content, rules).map((i) => i.path),
    ['home.photos[2].src', 'experience.skills[0].items[0].icon.src'],
  );
});

test('schema problems and save-rule problems are listed together, without throwing on garbage', () => {
  const content = copy() as unknown as { site: { email: string }; home: { portrait: { src: string } }; experience: { roles: { logo: string }[] } };
  content.site.email = 'nope';
  content.home.portrait.src = 'not a url at all';
  content.experience.roles[0].logo = 'https://example.com/a.png';
  const issues = saveIssues(content, saveRulesOf({}));
  assert.deepEqual([...new Set(issues.map((i) => i.path))], ['site.email', 'home.portrait.src', 'experience.roles[0].logo']);
});

test('/uploads/ paths are allowed only where local uploads are stored', () => {
  const content = copy();
  content.home.portrait.src = `/uploads/img/portrait/${'b'.repeat(32)}.webp`;
  assert.deepEqual(saveIssues(content, saveRulesOf({})), []);
  assert.deepEqual(saveIssues(content, saveRulesOf({ VERCEL: '1', BLOB_STORE_ID: 'store_x' })).map((i) => i.path), ['home.portrait.src']);
});

test('issue paths read the way a person writes them', () => {
  assert.equal(pathOf(['home', 'photos', 2, 'src']), 'home.photos[2].src');
  assert.equal(pathOf([]), '');
  assert.equal(pathOf([0, 'a']), '[0].a');
});

const page = (revision: string | null) =>
  new Response(`<html><head>${revision ? `<meta name="content-revision" content="${revision}"/>` : ''}</head></html>`, { headers: { 'content-type': 'text/html' } });

test('a page names its revision in a meta tag', () => {
  assert.equal(revisionIn('<meta name="content-revision" content="42"/>'), BigInt(42));
  assert.equal(revisionIn('<html></html>'), null);
});

test('the wait ends when every page shows the saved revision (or a newer one)', async () => {
  const served: Record<string, string[]> = { '/': ['7', '7', '8'], '/about': ['9'] };
  const requested: string[] = [];
  const fetcher = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    requested.push(url.href);
    const queue = served[url.pathname];
    return page(queue.length > 1 ? queue.shift()! : queue[0]);
  }) as typeof fetch;
  let clock = 0;
  const result = await waitForRevision({
    origin: 'http://localhost:3000',
    paths: ['/', '/about'],
    revision: '8',
    fetcher,
    timeout: 10_000,
    now: () => clock,
    sleep: async (ms) => void (clock += ms),
  });
  assert.deepEqual(result, { published: true, pending: [] });
  assert.ok(requested.every((href) => href.startsWith('http://localhost:3000/')));
  assert.equal(requested.filter((href) => href === 'http://localhost:3000/').length, 3);
});

test('the wait gives up on pages that keep the old revision or fail, and names them', async () => {
  const fetcher = (async (input: string | URL | Request) => {
    const path = new URL(String(input)).pathname;
    if (path === '/projects') throw new TypeError('fetch failed');
    if (path === '/experience') return new Response('error', { status: 500 });
    return page(path === '/' ? '5' : '6');
  }) as typeof fetch;
  let clock = 0;
  const result = await waitForRevision({
    origin: 'http://localhost:3000',
    paths: ['/', '/about', '/projects', '/experience'],
    revision: '6',
    fetcher,
    timeout: 5_000,
    now: () => clock,
    sleep: async (ms) => void (clock += ms),
  });
  assert.deepEqual(result, { published: false, pending: ['/', '/projects', '/experience'] });
});
