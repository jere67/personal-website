// The frame every field shares: its label, hint and problems, tied to the control for screen readers.
import type { ReactNode } from 'react';
import { Problem } from './icons';

/** A stable id for the controls of a path. */
export const idOf = (path: string) => `f-${path.replace(/[^a-zA-Z0-9]+/g, '-').replace(/-$/, '')}`;

/** Label, hint, the control and its problems: the frame every field shares. */
export function FieldFrame({
  path,
  label,
  hint,
  problems,
  children,
  wide = false,
  labelFor = true,
}: {
  path: string;
  label: string;
  hint?: string;
  problems: string[];
  children: ReactNode;
  wide?: boolean;
  /** False when the control is a group of its own (the label then names it through aria-labelledby). */
  labelFor?: boolean;
}) {
  const id = idOf(path);
  return (
    <div className={wide ? 'ed-field wide' : 'ed-field'} data-path={path} data-invalid={problems.length > 0 || undefined}>
      {labelFor ? (
        <label className="ed-label" htmlFor={id}>{label}</label>
      ) : (
        <span className="ed-label" id={`${id}-label`}>{label}</span>
      )}
      {children}
      {hint && <p className="ed-hint" id={`${id}-hint`}>{hint}</p>}
      {problems.length > 0 && (
        <p className="ed-problem" id={`${id}-problem`}>
          <Problem />
          <span><span className="sr">Problem: </span>{problems.join(' ')}</span>
        </p>
      )}
    </div>
  );
}

/** What a control's aria-describedby lists: its hint, and its problem while it has one. */
export const describedBy = (path: string, hint: unknown, problems: string[]) =>
  [hint && `${idOf(path)}-hint`, problems.length && `${idOf(path)}-problem`].filter(Boolean).join(' ') || undefined;
