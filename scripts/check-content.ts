// Validates the bundled content (data/content.ts) against the content schema. `npm run build` runs this first,
// so a document the pages could not render fails the build instead of a page in production.
// Usage: npm run check
import { z } from 'zod';
import { BUNDLED_CONTENT } from '../data/content.ts';
import { contentSchema } from '../lib/content/schema.ts';

const result = contentSchema.safeParse(BUNDLED_CONTENT);
if (!result.success) {
  console.error(`data/content.ts does not match lib/content/schema.ts:\n${z.prettifyError(result.error)}`);
  process.exit(1);
}
console.log('data/content.ts matches the content schema.');
