'use client';
// One page of the site in the editor: its screens, in the order a visitor flies through them, each with the fields
// it shows and what does not fit on it.
import { getIn, pathText } from '@/lib/editor/doc';
import { overflowText, type Overflow, type Place } from '@/lib/editor/preview';
import { screenTitle, type PageSpec } from '@/lib/editor/spec';
import type { Content } from '@/lib/content/schema';
import type { Viewing } from './Editor';
import { Fields } from './fields';
import { Chevron, Warning } from './icons';

export function FormPane({
  page,
  doc,
  at,
  overflow,
  viewing,
  onShow,
  onBack,
}: {
  page: PageSpec;
  doc: Content;
  at: Place | null;
  overflow: Overflow[];
  reveal: unknown;
  viewing: Viewing | null;
  onShow: (place: Place) => void;
  onBack: () => void;
}) {
  return (
    <div className="ed-page">
      {viewing && (
        <p className="ed-banner" role="status">
          You are looking at version {viewing.revision.id}, which cannot be changed here.
          <button type="button" className="ed-link" onClick={onBack}>Back to your draft</button>
        </p>
      )}
      <h1 className="ed-page-title">{page.title}</h1>
      {page.screens.map((screen) => {
        const { place } = screen;
        const here = !!place && at?.page === place.page && at.station === place.station;
        const misfits = place ? overflow.filter((item) => item.page === place.page && item.station === place.station) : [];
        const many = page.screens.length > 1;
        const title = screenTitle(screen, doc);
        return (
          <section key={screen.id} id={`screen-${screen.id}`} className="ed-screen" data-here={here || undefined} aria-labelledby={`screen-${screen.id}-title`}>
            <header className="ed-screen-head">
              <h2 id={`screen-${screen.id}-title`}>
                {title}
                {many && place && <span className="ed-screen-n">Screen {place.station + 1}</span>}
              </h2>
              {place && (
                <button type="button" className="ed-btn quiet small" aria-pressed={here} onClick={() => onShow(place)}>
                  {here ? 'In the preview' : 'Show in the preview'}
                  {!here && <Chevron />}
                </button>
              )}
            </header>
            {screen.hint && <p className="ed-screen-hint">{screen.hint}</p>}
            {misfits.length > 0 && (
              <ul className="ed-misfits" aria-label="What does not fit on this screen">
                {misfits.map((item, i) => (
                  <li key={i}><Warning /><span>{overflowText(item).replace(/^[^:]+: /, '')}</span></li>
                ))}
              </ul>
            )}
            <div className="ed-fields">
              <Fields fields={screen.fields} base={pathText(screen.base)} value={getIn(doc, screen.base)} />
            </div>
          </section>
        );
      })}
    </div>
  );
}
