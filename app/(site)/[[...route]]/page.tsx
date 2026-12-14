import type { Metadata } from 'next';
import { AboutPage } from '@/components/site/AboutPage';
import { ExperiencePage } from '@/components/site/ExperiencePage';
import { HomePage } from '@/components/site/HomePage';
import { ProjectsPage } from '@/components/site/ProjectsPage';
import { PROJECT_CATEGORIES, PROJECTS } from '@/data/content';
import { ROUTES, pathOf, titleOf, type Route } from '@/lib/assets';

// One document serves all four addresses (/, /about, /projects, /experience). Every page is in it, and the
// stylesheet shows the one named by <html data-route>, so the scene can fly from page to page without the
// document being replaced. The four addresses are generated at build time; any other address is a 404.
export const dynamicParams = false;

type Params = { route?: string[] };

export function generateStaticParams(): Params[] {
  return ROUTES.map((route) => ({ route: route === 'home' ? [] : [route] }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const route = ((await params).route?.[0] ?? 'home') as Route;
  return { title: titleOf(route), alternates: { canonical: pathOf(route) } };
}

export default function Page() {
  return (
    <>
      <HomePage />
      <AboutPage />
      <ProjectsPage categories={PROJECT_CATEGORIES} projects={PROJECTS} />
      <ExperiencePage />
    </>
  );
}
