// Reading and changing the content document by path, for the editor's forms.
//
// The forms edit the document itself, not a copy in another shape: every control reads its value at a path and
// writes a new document with only that value replaced. Nothing is normalised on the way in or out, so loading a
// document and saving it untouched gives back the same document, key for key and in the same order. A change
// copies only the objects and arrays along its path and keeps every key where it was.
//
// Plain TypeScript, so `node --test` covers it.

/** A place in the document: object keys and array indexes, for example ['home', 'photos', 2, 'src']. */
export type Path = readonly (string | number)[];

export function getIn(doc: unknown, path: Path): unknown {
  let value = doc;
  for (const key of path) {
    if (value === null || typeof value !== 'object') return undefined;
    value = (value as Record<string | number, unknown>)[key];
  }
  return value;
}

/** A new document with the value at `path` replaced. The path must exist up to its last step. */
export function setIn<T>(doc: T, path: Path, value: unknown): T {
  if (!path.length) return value as T;
  const [key, ...rest] = path;
  const current = doc as unknown;
  if (Array.isArray(current)) {
    if (typeof key !== 'number' || key < 0 || key >= current.length) throw new Error(`No item ${String(key)} in this list`);
    const copy = current.slice();
    copy[key] = setIn(current[key], rest, value);
    return copy as T;
  }
  if (current === null || typeof current !== 'object' || !(key in current)) throw new Error(`No field ${String(key)} here`);
  const record = current as Record<string, unknown>;
  const next = setIn(record[key as string], rest, value);
  if (Object.is(next, record[key as string])) return doc;
  // Spreading keeps every key in its place, including the one replaced.
  return { ...record, [key]: next } as T;
}

/** A new document with the list at `path` changed by `change`, which gets a copy of it. */
export function updateList<T>(doc: T, path: Path, change: (list: unknown[]) => void): T {
  const list = getIn(doc, path);
  if (!Array.isArray(list)) throw new Error(`No list at ${pathText(path)}`);
  const copy = list.slice();
  change(copy);
  return setIn(doc, path, copy);
}

export const insertAt = (list: unknown[], index: number, item: unknown) => list.splice(index, 0, item);
export const removeAt = (list: unknown[], index: number) => list.splice(index, 1);
export function moveItem(list: unknown[], from: number, to: number) {
  if (to < 0 || to >= list.length || from === to) return;
  const [item] = list.splice(from, 1);
  list.splice(to, 0, item);
}

/**
 * Moves the item at `from` (a path ending in its index) to the end of the list at `to`: a project to another
 * category. The item itself is moved untouched.
 */
export function moveToList<T>(doc: T, from: Path, to: Path): T {
  const listPath = from.slice(0, -1);
  const index = from[from.length - 1] as number;
  const item = getIn(doc, from);
  const removed = updateList(doc, listPath, (list) => removeAt(list, index));
  return updateList(removed, to, (list) => list.push(item));
}

/** A path as a reader writes it, the way the server reports problems: `home.photos[2].src`. */
export function pathText(path: Path): string {
  return path.reduce<string>(
    (out, key) => (typeof key === 'number' ? `${out}[${key}]` : out ? `${out}.${key}` : key),
    '',
  );
}

/** The reverse of pathText. */
export function parsePath(text: string): Path {
  const path: (string | number)[] = [];
  for (const [, key, index] of text.matchAll(/([^.[\]]+)|\[(\d+)\]/g)) path.push(index !== undefined ? Number(index) : key);
  return path;
}

/** Whether `path` is `prefix` or inside it. */
export function within(path: Path, prefix: Path): boolean {
  return prefix.length <= path.length && prefix.every((key, i) => key === path[i]);
}
