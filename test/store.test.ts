// Tests for the content store (lib/content/store.ts) against a real Postgres wire protocol: an in-memory PGlite
// database behind a local socket server, reached through the same driver and connection string as production.
// Usage: npm test
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, beforeEach, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { createPostgresStore, MissingTableError, StaleBaseError, UnknownRevisionError, withVerifiedTls, type ContentStore } from '../lib/content/store.ts';

let db: PGlite;
let server: PGLiteSocketServer;
let store: ContentStore;

before(async () => {
  db = await PGlite.create();
  await db.exec(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  server = new PGLiteSocketServer({ db, port: 0, maxConnections: 8 });
  await server.start();
  store = createPostgresStore(`postgresql://postgres:postgres@${server.getServerConn()}/postgres`);
});

after(async () => {
  await store.close();
  await server.stop();
  await db.close();
});

beforeEach(async () => {
  await db.exec('truncate content_revisions restart identity');
});

const doc = (n: number) => ({ home: { bio: `version ${n}` }, list: [1, 'two', null, { deep: true }] });

test('an empty store has no latest revision and no history', async () => {
  assert.equal(await store.latest(), null);
  assert.deepEqual(await store.history(), []);
  assert.equal(await store.get('1'), null);
});

test('save, latest, get and history', async () => {
  const first = await store.save({ content: doc(1), base: null, note: 'first' });
  assert.equal(first.parent, null);
  assert.equal(first.note, 'first');
  assert.ok(!Number.isNaN(Date.parse(first.createdAt)));

  const second = await store.save({ content: doc(2), base: first.id });
  assert.equal(second.parent, first.id);
  assert.equal(second.note, null);

  const latest = await store.latest();
  assert.equal(latest?.id, second.id);
  assert.deepEqual(latest?.content, doc(2));
  assert.deepEqual((await store.get(first.id))?.content, doc(1));
  assert.equal(await store.get('999'), null);
  assert.equal(await store.get('not-an-id'), null);

  assert.deepEqual((await store.history()).map((r) => r.id), [second.id, first.id]);
  assert.deepEqual((await store.history({ limit: 1 })).map((r) => r.id), [second.id]);
  assert.deepEqual((await store.history({ before: second.id })).map((r) => r.id), [first.id]);
  assert.equal('content' in (await store.history())[0], false);
});

test('a save based on a revision that is no longer the newest fails and changes nothing', async () => {
  const first = await store.save({ content: doc(1), base: null });
  await store.save({ content: doc(2), base: first.id });
  await assert.rejects(store.save({ content: doc(3), base: first.id }), StaleBaseError);
  // A second first revision is stale too: the database already has history.
  await assert.rejects(store.save({ content: doc(3), base: null }), StaleBaseError);
  assert.deepEqual((await store.latest())?.content, doc(2));
  assert.equal((await store.history()).length, 2);
});

test('two saves racing from the same base: exactly one wins', async () => {
  const first = await store.save({ content: doc(1), base: null });
  const results = await Promise.allSettled([2, 3, 4].map((n) => store.save({ content: doc(n), base: first.id })));
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  for (const r of results) if (r.status === 'rejected') assert.ok(r.reason instanceof StaleBaseError);
});

test('a save based on an unknown revision fails', async () => {
  await assert.rejects(store.save({ content: doc(1), base: '42' }), UnknownRevisionError);
  await assert.rejects(store.save({ content: doc(1), base: 'x' }), UnknownRevisionError);
});

test('restore saves an old document again as a new revision', async () => {
  const first = await store.save({ content: doc(1), base: null });
  const second = await store.save({ content: doc(2), base: first.id });

  const restored = await store.restore({ id: first.id, base: second.id });
  assert.equal(restored.parent, second.id);
  assert.equal(restored.note, `Restored revision ${first.id}`);
  assert.deepEqual((await store.latest())?.content, doc(1));
  assert.equal((await store.history()).length, 3);

  await assert.rejects(store.restore({ id: second.id, base: second.id }), StaleBaseError);
  await assert.rejects(store.restore({ id: '999', base: restored.id }), UnknownRevisionError);
});

test('a database without the content table says so', async () => {
  await db.exec('alter table content_revisions rename to content_revisions_aside');
  try {
    await assert.rejects(store.latest(), MissingTableError);
    await assert.rejects(store.save({ content: doc(1), base: null }), MissingTableError);
  } finally {
    await db.exec('alter table content_revisions_aside rename to content_revisions');
  }
});

test('connection strings that ask for TLS verify the certificate in full', () => {
  const neon = 'postgresql://user:p%40ss@ep-x-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require';
  assert.equal(withVerifiedTls(neon), neon.replace('sslmode=require', 'sslmode=verify-full'));
  for (const mode of ['prefer', 'require', 'verify-ca']) {
    assert.equal(withVerifiedTls(`postgres://h/db?sslmode=${mode}`), 'postgres://h/db?sslmode=verify-full');
    assert.equal(withVerifiedTls(`postgres://h/db?a=1&sslmode=${mode}&b=2`), 'postgres://h/db?a=1&sslmode=verify-full&b=2');
  }
  // Left alone: no TLS asked for, TLS already verified, an explicit opt-out, and look-alike parameters.
  for (const url of [
    'postgresql://postgres:postgres@127.0.0.1:54320/postgres',
    'postgres://h/db?sslmode=disable',
    'postgres://h/db?sslmode=verify-full',
    'postgres://h/db?sslmode=no-verify',
    'postgres://h/db?xsslmode=require',
    'postgres://h/db?sslmode=requireX',
  ]) {
    assert.equal(withVerifiedTls(url), url);
  }
});
