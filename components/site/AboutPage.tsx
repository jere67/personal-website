import type { Content, MusicEntry } from '@/lib/content/schema';
import { CodingHours } from './CodingHours';
import { Img } from './Img';
import { LocalTime } from './LocalTime';
import { ArrowOut, Brackets } from './Marks';
import { NowPlaying } from './NowPlaying';
import { Station } from './Station';

const pad = (n: number) => String(n).padStart(2, '0');

function MusicList({ entries, round = false }: { entries: MusicEntry[]; round?: boolean }) {
  return (
    <ol className="tracks">
      {entries.map((entry, i) => (
        <li key={entry.art}>
          <span className="n">{pad(i + 1)}</span>
          <Img className={round ? 'round' : undefined} src={entry.art} alt="" width={96} height={96} fetchPriority="low" />
          <span className="t">{entry.title ?? entry.artist}</span>
          {entry.title && <span className="a">{entry.artist}</span>}
        </li>
      ))}
    </ol>
  );
}

/** About: three views of the Earth. */
export function AboutPage({ title, about, facts }: { title: string; about: Content['about']; facts: Content['facts'] }) {
  return (
    <main id="about" data-page="about" data-title={title}>
      <Station id="about-bio" label="About" side="left">
        <h1 className="pt">About</h1>
        <div className="prose">
          {about.bio.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
        </div>
        <dl className="facts">
          <div>
            <dt className="lab">Currently in</dt>
            <dd><i className="tick" />{facts.place}<LocalTime timeZone={facts.timeZone} /></dd>
          </div>
          <div>
            <dt className="lab">Time coding</dt>
            <dd>
              <a className="ext" href={facts.wakatime} rel="noopener" target="_blank"><span><CodingHours /> hrs on WakaTime</span><ArrowOut /></a>
              <span className="f-sub">all-time total</span>
            </dd>
          </div>
        </dl>
      </Station>

      <Station id="about-interests" label="Interests" side="right">
        <h2>Interests</h2>
        <ul className="icards">
          {about.interests.map((interest) => (
            <li key={interest.name} className="plate">
              <div className="ic-head"><h3>{interest.name}</h3><span className="lab">{interest.kind}</span></div>
              <p>{interest.text}</p>
              <Brackets />
            </li>
          ))}
        </ul>
      </Station>

      <Station id="about-music" label="Music" side="left wide">
        <h2>Music</h2>
        <div className="music">
          <div><h3 className="lab">Top tracks</h3><MusicList entries={about.music.tracks} /></div>
          <div><h3 className="lab">Top artists</h3><MusicList entries={about.music.artists} round /></div>
        </div>
        <NowPlaying />
      </Station>
    </main>
  );
}
