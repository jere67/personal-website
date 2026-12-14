'use client';
// What every control in the editor's forms needs besides its own value: how to change the draft, where focus is
// (which moves the preview), and the problems to show at it. Split in two so that typing in one field does not
// re-render every other: the actions never change, and the problems change only when the draft is checked again.
import { createContext, useContext } from 'react';
import type { Issue } from '@/lib/content/limits';
import type { Path } from '@/lib/editor/doc';
import { plainMessages } from '@/lib/editor/messages';

export interface Actions {
  /** Replaces the value at a path. */
  set(path: Path, value: unknown): void;
  /** Changes the list at a path (a copy, changed in place by `change`). */
  list(path: Path, change: (list: unknown[]) => void): void;
  /** Moves a project to the end of another category. */
  moveTo(from: Path, to: Path): void;
  /** A field took focus: the preview moves to the screen that shows it. */
  focus(path: Path): void;
  /** A field lost focus: its problems show from now on. */
  touch(path: Path): void;
  /** For messages that offer signing in again (an upload refused for an expired session). */
  signInHref: string;
}

export interface Problems {
  /** Every problem with the draft, by path. */
  issues: Issue[];
  /** Fields whose problems show: those the owner has left, or every one after a save was refused. */
  shown: (path: string) => boolean;
  /** Category names, for moving a project. */
  categories: string[];
  /** Read only: a version from the history is on show. */
  readOnly: boolean;
  /** The skills using each tile of the icon sprite, for naming the tiles in the picker. */
  tileNames: Map<number, string[]>;
  /** A field the owner jumped to (from the list of problems): lists open the item that holds it. */
  reveal: { path: string; at: number } | null;
}

export const ActionsContext = createContext<Actions | null>(null);
export const ProblemsContext = createContext<Problems>({ issues: [], shown: () => false, categories: [], readOnly: false, tileNames: new Map(), reveal: null });

export function useActions(): Actions {
  const actions = useContext(ActionsContext);
  if (!actions) throw new Error('useActions outside the editor');
  return actions;
}

/** The problems at a field: at its path or inside it (an image's address, a list's items are their own fields). */
export function useProblems(path: string, deep = false): string[] {
  const { issues, shown } = useContext(ProblemsContext);
  if (!shown(path)) return [];
  return plainMessages(
    issues
      .filter((issue) => issue.path === path || (deep && (issue.path.startsWith(`${path}.`) || issue.path.startsWith(`${path}[`))))
      .map((issue) => issue.message),
  );
}
