import type { Content, Role, Site } from '@/lib/content/schema';
import { CopyEmail } from './CopyEmail';
import { Img, Logo } from './Img';
import { Arrow, ArrowOut, Brackets } from './Marks';
import { DateCell, RoleCell, RolesHead } from './RoleCells';
import { RouteLink } from './RouteLink';
import { Signature } from './Signature';

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Home: four stations down the Moon. Each station is a `.snap` section holding one `.panel`; the scene engine
 * fades the panels with the camera (lib/descent/engine.js), and fills the carousel's thumbnail strip.
 */
export function HomePage({ title, site, home, roles }: { title: string; site: Site; home: Content['home']; roles: Role[] }) {
  return (
    <main id="home" data-page="home" data-title={title}>
      <section className="snap" id="approach" data-label="Top" aria-labelledby="name">
        <div className="panel" data-panel="0">
          <figure className="portrait">
            <Img src={home.portrait.src} alt={`Portrait of ${site.name}`} width={home.portrait.w} height={home.portrait.h} loading="eager" fetchPriority="high" />
          </figure>
          <Signature name={site.name} />
        </div>
        <div className="name-layer" id="nameLayer">
          <div className="name-rot" id="nameRot">
            <div className="name-unrot" id="nameUnrot">
              <div className="name-view">
                <div className="name-box"><h1 id="name">{site.name}</h1></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="snap" id="log" data-label="Experience" aria-labelledby="h-log">
        <div className="panel" data-panel="1">
          <p className="desc">{home.bio}</p>
          <div className="ledger">
            <div className="head">
              <h2 id="h-log">Experience</h2>
            </div>
            <table aria-label="Experience" role="table">
              <RolesHead />
              <tbody role="rowgroup">
                {roles.map((role) => (
                  <tr key={role.org} role="row">
                    <DateCell role={role} />
                    <th scope="row" role="rowheader">
                      <div className="org"><Logo src={role.logo} deferred /><span>{role.org}</span></div>
                    </th>
                    <RoleCell role={role} />
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="more"><RouteLink to="experience">Full record in Experience<Arrow /></RouteLink></p>
          </div>
        </div>
      </section>

      <section className="snap" id="work" data-label="Selected work" aria-labelledby="h-work">
        <div className="panel" data-panel="2">
          <section className="mag" id="mag" aria-roledescription="carousel" aria-label="Photographs">
            <div className="mag-bar">
              <p className="mag-count" aria-live="polite">Frame <span id="frameNo">01</span>{`/${pad(home.photos.length)}`}</p>
              <button type="button" className="icon" id="magPrev" aria-label="Previous frame">
                <svg viewBox="0 0 16 10" aria-hidden="true"><path d="M16 5H2M6 1L2 5l4 4" /></svg>
              </button>
              <button type="button" className="icon" id="magNext" aria-label="Next frame">
                <svg viewBox="0 0 16 10" aria-hidden="true"><path d="M0 5h14M10 1l4 4-4 4" /></svg>
              </button>
            </div>
            <div className="mag-frame">
              <div className="mag-clip">
                <ul className="mag-track" id="magTrack">
                  {home.photos.map((photo, i) => (
                    <li key={photo.src} className={photo.tall ? 'tall' : undefined}>
                      <Img src={photo.src} data-thumb={photo.thumb} alt={`Photograph ${i + 1} of ${home.photos.length}`} deferred />
                    </li>
                  ))}
                </ul>
              </div>
              <Brackets />
            </div>
            {/* Filled by the scene engine: one thumbnail button per photograph. */}
            <ol className="mag-strip" id="magStrip" />
          </section>

          <section className="projects" aria-labelledby="h-work">
            <h2 id="h-work">Selected work</h2>
            <ul className="plates">
              {home.selectedWork.map((work) => {
                const shot = <Img src={work.image.src} alt="" width={work.image.w} height={work.image.h} deferred />;
                return (
                  <li key={work.title} className="pplate">
                    {work.link
                      ? <a className="shot" href={work.link} rel="noopener" tabIndex={-1} aria-hidden="true">{shot}</a>
                      : <span className="shot">{shot}</span>}
                    <div className="pp-body">
                      <h3>{work.title}</h3>
                      <p>{work.summary}</p>
                      <p className="stack">{work.stack.join(' / ')}</p>
                      {work.link && <a className="ext" href={work.link} rel="noopener">{work.linkLabel}<ArrowOut /></a>}
                    </div>
                    <Brackets />
                  </li>
                );
              })}
            </ul>
            <p className="more"><RouteLink to="projects">All projects<Arrow /></RouteLink></p>
          </section>
        </div>
      </section>

      <section className="snap" id="contact" data-label="Contact" aria-labelledby="h-contact">
        <div className="panel" data-panel="3">
          <div className="contact">
            <h2 id="h-contact">Contact</h2>
            <ul className="linkrows">
              {site.profiles.map((p) => (
                <li key={p.name}>
                  <a href={p.url} rel="me"><span className="lr-name">{p.name}</span><span className="lr-handle">{p.handle}</span></a>
                </li>
              ))}
              <li>
                <a href={`mailto:${site.email}`}><span className="lr-name">Email</span><span className="lr-handle">{site.email}</span></a>
                <CopyEmail email={site.email} />
              </li>
            </ul>
          </div>
          <nav className="routes" aria-labelledby="h-routes">
            <h2 id="h-routes">Continue</h2>
            {(['about', 'projects', 'experience'] as const).map((route) => (
              <RouteLink key={route} to={route} className="rplate">
                <span className="rp-name">{route[0].toUpperCase() + route.slice(1)}</span>
                <span className="rp-path">/{route}</span>
                <Arrow />
                <Brackets />
              </RouteLink>
            ))}
          </nav>
        </div>
      </section>
    </main>
  );
}
