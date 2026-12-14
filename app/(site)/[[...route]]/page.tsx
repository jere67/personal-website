import type { Metadata } from 'next';
import { AboutPage } from '@/components/site/AboutPage';
import { ExperiencePage } from '@/components/site/ExperiencePage';
import { HomePage } from '@/components/site/HomePage';
import { ProjectsPage } from '@/components/site/ProjectsPage';
import { ROUTES, pathOf, titleOf, type Route } from '@/lib/assets';
import { getContent, getContentRevision } from '@/lib/content';

// One document serves all four addresses (/, /about, /projects, /experience). Every page is in it, and the
// stylesheet shows the one named by <html data-route>, so the scene can fly from page to page without the
// document being replaced. The four addresses are generated at build time and regenerated when the content
// changes (lib/content); any other address is a 404.
export const dynamicParams = false;

type Params = { route?: string[] };

export function generateStaticParams(): Params[] {
  return ROUTES.map((route) => ({ route: route === 'home' ? [] : [route] }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const route = ((await params).route?.[0] ?? 'home') as Route;
  const [{ site }, revision] = await Promise.all([getContent(), getContentRevision()]);
  return {
    title: titleOf(route, site.name),
    alternates: { canonical: pathOf(route) },
    // Which saved revision this page shows; the editor waits for it after saving (lib/content/publish.ts).
    other: revision ? { 'content-revision': revision } : undefined,
  };
}

export default async function Page() {
  const { site, home, facts, about, projects, experience } = await getContent();
  return (
    <>
      <HomePage title={titleOf('home', site.name)} site={site} home={home} roles={experience.roles} />
      <AboutPage title={titleOf('about', site.name)} about={about} facts={facts} />
      <ProjectsPage title={titleOf('projects', site.name)} categories={projects.categories} />
      <ExperiencePage title={titleOf('experience', site.name)} experience={experience} />
    </>
  );
}
