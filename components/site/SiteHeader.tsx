import type { Site } from '@/lib/content/schema';
import { RouteLink } from './RouteLink';

/** Top bar: page tabs on the left, profile links on the right. */
export function SiteHeader({ site }: { site: Site }) {
  return (
    <header className="bar">
      <nav className="tabs" aria-label="Pages">
        <RouteLink to="home" tab>Home</RouteLink>
        <RouteLink to="about" tab>About</RouteLink>
        <RouteLink to="projects" tab>Projects</RouteLink>
        <RouteLink to="experience" tab>Experience</RouteLink>
      </nav>
      <nav className="links" aria-label="Profiles">
        {site.profiles.map((p) => (
          <a key={p.name} href={p.url} rel="me">{p.name}</a>
        ))}
        <a href={`mailto:${site.email}`}>Email</a>
      </nav>
      <button type="button" className="replay" id="replay">Replay intro</button>
    </header>
  );
}
