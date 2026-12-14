import type { CSSProperties } from 'react';
import { EDUCATION, ROLES, SKILLS } from '@/data/content';
import { Logo } from './Img';
import { Roles } from './Roles';
import { Station } from './Station';

/** Columns in the skill icon sprite (public/space/v1/img/tech-sprite.webp). */
const SPRITE_COLUMNS = 9;

/** Experience: three views of Neptune. */
export function ExperiencePage() {
  return (
    <main id="experience" data-page="experience">
      <Station id="experience-roles" label="Roles" side="left grid">
        <h1 className="pt">Experience</h1>
        <Roles roles={ROLES} />
      </Station>

      <Station id="experience-education" label="Education" side="right wide">
        <h2>Education</h2>
        <div className="school">
          <Logo name={EDUCATION.logo} large />
          <div>
            <h3>{EDUCATION.school}</h3>
            <p>{EDUCATION.degree}</p>
            <p className="dim">{EDUCATION.minors}</p>
          </div>
        </div>
        <ul className="awards">
          {EDUCATION.awards.map((award) => (
            <li key={award.title}><span className="t">{award.title}</span><span className="d">{award.desc}</span></li>
          ))}
        </ul>
        <h3 className="lab">Coursework</h3>
        <ul className="courses">
          {EDUCATION.courses.map((course) => (
            <li key={course.code + course.title}>
              <span className="code">{course.code}</span>
              <span>{course.title}</span>
              {course.status && <span className="st">{course.status}</span>}
            </li>
          ))}
        </ul>
        <h3 className="lab">Activities</h3>
        <ul className="acts">
          {EDUCATION.activities.map((activity) => (
            <li key={activity.name}>
              <Logo name={activity.logo} />
              <span className="t">{activity.short ? <abbr title={activity.name}>{activity.short}</abbr> : activity.name}</span>
              {activity.role && <span className="d">{activity.role}</span>}
            </li>
          ))}
        </ul>
      </Station>

      <Station id="experience-skills" label="Skills" side="left grid">
        <h2>Skills</h2>
        <div className="skills">
          {SKILLS.map((group) => (
            <section key={group.group}>
              <h3 className="lab">{group.group}</h3>
              <ul>
                {group.items.map((skill) => (
                  <li key={skill.name}>
                    <i className="ti" style={{ '--c': skill.at % SPRITE_COLUMNS, '--r': Math.floor(skill.at / SPRITE_COLUMNS) } as CSSProperties} aria-hidden="true" />
                    {skill.name}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </Station>
    </main>
  );
}
