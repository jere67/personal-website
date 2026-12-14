// Checks on a whole document that the editor needs before it opens one in its forms.
//
// Plain TypeScript, so `node --test` covers it.
import { contentSchema } from '../content/schema.ts';
import { pathOf } from '../content/limits.ts';

/**
 * Where a document does not have the shape the forms expect: a missing field, a value of the wrong type, a list
 * where an object should be. The forms can open a document whose values are wrong (an address that is not one, an
 * empty list that needs an item) and show the problem at its field; they cannot open one of the wrong shape.
 */
export function shapeProblems(content: unknown): string[] {
  const result = contentSchema.safeParse(content);
  if (result.success) return [];
  return result.error.issues
    .filter(
      (issue) =>
        issue.code === 'invalid_type' ||
        issue.code === 'invalid_union' ||
        issue.code === 'unrecognized_keys' ||
        // The Projects page has one screen per category, four of them.
        (pathOf(issue.path) === 'projects.categories' && (issue.code === 'too_small' || issue.code === 'too_big')),
    )
    .map((issue) => `${pathOf(issue.path) || 'the document'}: ${issue.message}`);
}
