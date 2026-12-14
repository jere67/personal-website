import type { ReactNode } from 'react';
import type { Site } from '@/lib/content/schema';
import { Scene } from './Scene';
import { SiteHeader } from './SiteHeader';

/**
 * The frame around the four pages: the canvas the scene is drawn on, the top bar, the station rail, the loading
 * readout and the scene itself. The scene engine (lib/descent/engine.js) finds these by id.
 * Rendered by app/(site)/layout.tsx for the public site and by the editor's live preview (app/edit/preview), so the
 * preview is the site's own markup.
 */
export function SiteShell({ site, children }: { site: Site; children: ReactNode }) {
  return (
    <>
      <div id="stage" />
      <SiteHeader site={site} />
      {children}
      {/* Filled by the scene engine: one link per station of the page on show. */}
      <nav className="rail" id="rail" aria-label="Sections" />
      <div className="cue" id="cue" aria-hidden="true"><i /></div>
      {/* Shown only while the flight in is running. */}
      <div className="loadslot" id="loadslot">
        <p className="pct" role="status"><span className="sr">Loading </span><span id="pct">0%</span></p>
        <button type="button" className="skip" id="skip" hidden>Skip</button>
      </div>
      <Scene />
    </>
  );
}
