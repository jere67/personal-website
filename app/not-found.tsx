import type { Metadata } from 'next';
import { Arrow } from '@/components/site/Marks';
import { getContent } from '@/lib/content';

export async function generateMetadata(): Promise<Metadata> {
  const { site } = await getContent();
  return { metadataBase: new URL(site.url), title: site.name, description: site.description };
}

export default function NotFound() {
  return (
    <main className="lost">
      <h1>Off the map</h1>
      <p>There is no page at this address.</p>
      {/* A full page load on purpose: the home page starts the scene, which this page does not have. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <p className="more"><a href="/">Back to the home page<Arrow /></a></p>
    </main>
  );
}
