import type { ReactNode } from 'react';

/**
 * One screen of a tab page: a snap section with one panel, and one column of content on the side of the frame
 * that the planet leaves free. `label` names the station on the rail.
 */
export function Station({ id, label, side, children }: { id: string; label: string; side: string; children: ReactNode }) {
  return (
    <section className="snap" id={id} data-label={label}>
      <div className="panel tp">
        <div className={`col ${side}`}>{children}</div>
      </div>
    </section>
  );
}
