import type { Profile } from '../types/profile';

const monthFormat = new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric', timeZone: 'UTC' });

function formatMonth(value: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return value;
  return monthFormat.format(new Date(`${value}-01T00:00:00Z`));
}

export function ResumeView({ profile }: { profile: Profile }) {
  return (
    <article className="cv">
      <div className="cv-grid">
        <div className="cv-main">
          <header className="identity">
            <h1>{profile.name}</h1>
            <p className="headline">{profile.headline}</p>
            <p className="summary">{profile.summary}</p>
          </header>
          <section className="experience" aria-labelledby="experience-heading">
            <h2 id="experience-heading">Experience</h2>
            {profile.experience.map(job => (
              <section className="job" key={job.id}>
                <header className="job-heading">
                  <div>
                    <h3>{job.company}</h3>
                    <p className="job-title">{job.title}</p>
                  </div>
                  <p className="dates">
                    <time dateTime={job.startDate}>{formatMonth(job.startDate)}</time>
                    {' – '}
                    {job.endDate ? <time dateTime={job.endDate}>{formatMonth(job.endDate)}</time> : 'Present'}
                  </p>
                </header>
                <ul>{job.highlights.map(line => <li key={line}>{line}</li>)}</ul>
              </section>
            ))}
          </section>
        </div>
        <aside className="cv-sidebar" aria-label="Skills and background">
          {profile.skills.length > 0 && (
            <section className="cv-skills" aria-labelledby="skills-heading">
              <h2 id="skills-heading">Skills</h2>
              {profile.skills.map(group => (
                <div key={group.category}>
                  <h3>{group.category}</h3>
                  <ul className="skill-list">
                    {group.items.map(skill => <li key={skill}>{skill}</li>)}
                  </ul>
                </div>
              ))}
            </section>
          )}
          {profile.education.length > 0 && (
            <section aria-labelledby="education-heading">
              <h2 id="education-heading">Education</h2>
              {profile.education.map(entry => (
                <div key={entry.degree + entry.institution}>
                  <h3>{entry.degree}</h3><p>{entry.institution}</p>
                </div>
              ))}
            </section>
          )}
          {profile.languages.length > 0 && (
            <section aria-labelledby="languages-heading">
              <h2 id="languages-heading">Languages</h2>
              {profile.languages.map(lang => <p key={lang.name}>{lang.name} · {lang.proficiency}</p>)}
            </section>
          )}
        </aside>
      </div>
    </article>
  )
}
