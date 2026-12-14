// How a text control shows a value and what it writes back.
//
// The rule that keeps a document intact: a control writes only when the owner changes what it shows, and what it
// shows for a value turns back into that same value. A nullable text shows null as an empty box; emptying the box
// stores null ("none"), but a stored empty string stays one until the owner types something else.
//
// Plain TypeScript, so `node --test` covers it.

/** What a text box shows for a stored value. */
export function inputOf(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** The value to store for what the box now shows, given the value it showed before the change. */
export function valueOf(input: string, previous: unknown, nullable: boolean): string | null {
  if (input === inputOf(previous)) return previous as string | null;
  return nullable && input === '' ? null : input;
}

/** A list of tags as typed into one box: split on commas, trimmed, empties dropped. */
export function tagsOf(input: string): string[] {
  return input
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);
}
