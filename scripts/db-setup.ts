// Creates the content tables (db/schema.sql) in the database at DATABASE_URL. Safe to run more than once.
// Usage: npm run db:setup  (with DATABASE_URL in the environment or in .env.local)
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { withVerifiedTls } from '../lib/content/store.ts';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set.');
  process.exit(1);
}
const client = new pg.Client({ connectionString: withVerifiedTls(url), connectionTimeoutMillis: 5_000 });
await client.connect();
try {
  await client.query(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  console.log('The content tables are in place.');
} finally {
  await client.end();
}
