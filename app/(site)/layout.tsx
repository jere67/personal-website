import type { Metadata } from 'next';
import { Scene } from '@/components/site/Scene';
import { SiteHeader } from '@/components/site/SiteHeader';
import { getContent } from '@/lib/content';
import { PREPAINT } from '@/lib/prepaint';

/** Shared by the four pages. Content-dependent, so it lives here rather than in the root layout (see there). */
export async function generateMetadata(): Promise<Metadata> {
  const { site } = await getContent();
  return { metadataBase: new URL(site.url), title: site.name, description: site.description };
}

/**
 * The frame around the four pages: the canvas the scene is drawn on, the top bar, the station rail, and the
 * loading readout. The scene engine (lib/descent/engine.js) finds these by id.
 */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const { site } = await getContent();
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: PREPAINT }} />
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
