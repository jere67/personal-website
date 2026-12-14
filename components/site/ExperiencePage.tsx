import type { CSSProperties } from 'react';
import { SPRITE, type Content, type SkillIcon } from '@/lib/content/schema';
import { Img, Logo } from './Img';
import { Roles } from './Roles';
import { Station } from './Station';

/** A skill's icon: a tile of the sprite, or an image of its own drawn at the size of a tile (globals.css, .ti). */
function SkillMark({ icon }: { icon: SkillIcon }) {
  if ('src' in icon) return <Img className="ti" src={icon.src} alt="" width={96} height={96} />;
  return <i className="ti" style={{ '--c': icon.tile % SPRITE.columns, '--r': Math.floor(icon.tile / SPRITE.columns) } as CSSProperties} aria-hidden="true" />;
}

/** Experience: three views of Neptune. */
export function ExperiencePage({ title, experience }: { title: string; experience: Content['experience'] }) {
  const { roles, education, skills } = experience;
  return (
    <main id="experience" data-page="experience" data-title={title}>
      <Station id="experience-roles" label="Roles" side="left grid">
        <h1 className="pt">Experience</h1>
        <Roles roles={roles} />
      </Station>

      <Station id="experience-education" label="Education" side="right wide">
        <h2>Education</h2>
        <div className="school">
          <Logo src={education.logo} large />
          <div>
            <h3>{education.school}</h3>
            <p>{education.degree}</p>
            <p className="dim">{education.minors}</p>
          </div>
        </div>
        <ul className="awards">
          {education.awards.map((award) => (
            <li key={award.title}><span className="t">{award.title}</span><span className="d">{award.desc}</span></li>
          ))}
        </ul>
        <h3 className="lab">Coursework</h3>
        <ul className="courses">
          {education.courses.map((course) => (
            <li key={course.code + course.title}>
              <span className="code">{course.code}</span>
              <span>{course.title}</span>
              {course.status && <span className="st">{course.status}</span>}
            </li>
          ))}
        </ul>
        <h3 className="lab">Activities</h3>
        <ul className="acts">
          {education.activities.map((activity) => (
            <li key={activity.name}>
              <Logo src={activity.logo} />
              <span className="t">{activity.short ? <abbr title={activity.name}>{activity.short}</abbr> : activity.name}</span>
              {activity.role && <span className="d">{activity.role}</span>}
            </li>
          ))}
        </ul>
      </Station>

      <Station id="experience-skills" label="Skills" side="left grid">
        <h2>Skills</h2>
        <div className="skills">
          {skills.map((group) => (
            <section key={group.group}>
              <h3 className="lab">{group.group}</h3>
              <ul>
                {group.items.map((skill) => (
                  <li key={skill.name}>
                    <SkillMark icon={skill.icon} />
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
