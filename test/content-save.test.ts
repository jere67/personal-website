// Tests for saving content: the save-only rules (lib/content/limits.ts) and the wait for the public pages to show a
// saved revision (lib/content/publish.ts), against a stubbed fetch.
// Usage: npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUNDLED_CONTENT } from '../data/content.ts';
import { isLoopbackDatabase, pathOf, saveIssues, saveRulesOf } from '../lib/content/limits.ts';
import { revisionIn, waitForRevision } from '../lib/content/publish.ts';
import { contentSchema } from '../lib/content/schema.ts';

const copy = () => structuredClone(BUNDLED_CONTENT);
const STORE = 'https://abc123xyz.public.blob.vercel-storage.com';
/** A database on this machine, as `npm run db:dev` serves it. */
const LOCAL_DB = 'postgresql://postgres:postgres@127.0.0.1:54320/postgres';

test('the Blob host comes from BLOB_STORE_ID or from the token, in lowercase', () => {
  assert.deepEqual(saveRulesOf({ BLOB_STORE_ID: 'store_AbC123XyZ' }).imageHosts, ['abc123xyz.public.blob.vercel-storage.com']);
  assert.deepEqual(saveRulesOf({ BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_AbC123XyZ_secretpart' }).imageHosts, ['abc123xyz.public.blob.vercel-storage.com']);
  assert.deepEqual(saveRulesOf({}).imageHosts, []);
  assert.equal(saveRulesOf({ DATABASE_URL: LOCAL_DB }).localUploads, true);
  assert.equal(saveRulesOf({ VERCEL: '1', DATABASE_URL: LOCAL_DB }).localUploads, false);
  assert.equal(saveRulesOf({ BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_a_b', DATABASE_URL: LOCAL_DB }).localUploads, false);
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

test('/uploads/ paths are allowed only where local uploads are stored, into a database on the same machine', () => {
  const content = copy();
  content.home.portrait.src = `/uploads/img/portrait/${'b'.repeat(32)}.webp`;
  assert.deepEqual(saveIssues(content, saveRulesOf({ DATABASE_URL: LOCAL_DB })), []);
  assert.deepEqual(saveIssues(content, saveRulesOf({ VERCEL: '1', BLOB_STORE_ID: 'store_x' })).map((i) => i.path), ['home.portrait.src']);
  // A local run pointed at a remote database (the production one, say) must not store paths that exist on one laptop.
  const remote = saveIssues(content, saveRulesOf({ DATABASE_URL: 'postgresql://u:p@ep-cool-1.us-east-2.aws.neon.tech/neondb?sslmode=require' }));
  assert.deepEqual(remote.map((i) => i.path), ['home.portrait.src']);
  assert.match(remote[0].message, /database on that machine/);
});

test('only a loopback database host counts as local', () => {
  for (const url of [
    LOCAL_DB,
    'postgres://localhost/db',
    'postgresql://u:p@LOCALHOST:5432/db',
    'postgresql://u:p@[::1]:5432/db',
    'postgresql://u@127.0.0.1/db?sslmode=disable',
  ]) {
    assert.equal(isLoopbackDatabase(url), true, url);
  }
  for (const url of [
    undefined,
    '',
    'not a url',
    'postgresql://u@localhost.evil.example/db',
    'postgresql://u@127.0.0.2/db',
    'postgresql://u@db.example.com/db',
    'postgresql:///db?host=/var/run/postgresql',
    // node-postgres connects to the host parameter, whatever the URL's own host says.
    'postgresql://u@localhost/db?host=db.example.com',
  ]) {
    assert.equal(isLoopbackDatabase(url), false, String(url));
  }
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
