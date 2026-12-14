import type { Metadata } from 'next';
import { SiteShell } from '@/components/site/SiteShell';
import { getContent } from '@/lib/content';
import { PREPAINT } from '@/lib/prepaint';

/** Shared by the four pages. Content-dependent, so it lives here rather than in the root layout (see there). */
export async function generateMetadata(): Promise<Metadata> {
  const { site } = await getContent();
  return { metadataBase: new URL(site.url), title: site.name, description: site.description };
}

/** The pre-paint script, then the frame around the four pages (components/site/SiteShell.tsx). */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const { site } = await getContent();
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: PREPAINT }} />
      <SiteShell site={site}>{children}</SiteShell>
    </>
  );
}
