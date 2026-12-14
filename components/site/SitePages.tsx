import { titleOf } from '@/lib/assets';
import type { Content } from '@/lib/content/schema';
import { AboutPage } from './AboutPage';
import { ExperiencePage } from './ExperiencePage';
import { HomePage } from './HomePage';
import { ProjectsPage } from './ProjectsPage';

/**
 * All four pages, each a `<main data-page>`; the stylesheet shows the one named by `<html data-route>`.
 * Rendered by app/(site)/[[...route]]/page.tsx and by the editor's live preview (app/edit/preview).
 */
export function SitePages({ content }: { content: Content }) {
  const { site, home, facts, about, projects, experience } = content;
  return (
    <>
      <HomePage title={titleOf('home', site.name)} site={site} home={home} roles={experience.roles} />
      <AboutPage title={titleOf('about', site.name)} about={about} facts={facts} />
      <ProjectsPage title={titleOf('projects', site.name)} categories={projects.categories} />
      <ExperiencePage title={titleOf('experience', site.name)} experience={experience} />
    </>
  );
}
