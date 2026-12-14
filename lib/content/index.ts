// The site's content, for server code: the pages, the layouts and their metadata read it through getContent().
// For now it is the bundled copy (data/content.ts), which `npm run check` validates against the schema.
import 'server-only';
import { cache } from 'react';
import { BUNDLED_CONTENT } from '@/data/content';
import type { Content } from './schema';

/** The content every page renders. */
export const getContent = cache(async (): Promise<Content> => BUNDLED_CONTENT);
