// Stores the bundled content (data/content.ts) as the first revision of an empty content database, so its history
// starts from what the site shows today. Does nothing when the database already holds a revision.
// The site does not need this: with no revision saved it renders the bundled content anyway.
// Usage: npm run db:seed  (after npm run db:setup)
import { BUNDLED_CONTENT } from '../data/content.ts';
import { contentSchema } from '../lib/content/schema.ts';
import { createPostgresStore, StaleBaseError } from '../lib/content/store.ts';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set.');
  process.exit(1);
}
const store = createPostgresStore(url);
try {
  const content = contentSchema.parse(BUNDLED_CONTENT);
  const revision = await store.save({ content, base: null, note: 'Seeded from data/content.ts' });
  console.log(`Stored the bundled content as revision ${revision.id}.`);
} catch (error) {
  // A revision without a parent already exists: the database has its own history.
  if (!(error instanceof StaleBaseError)) throw error;
  console.log('The database already holds revisions; nothing to seed.');
} finally {
  await store.close();
}
