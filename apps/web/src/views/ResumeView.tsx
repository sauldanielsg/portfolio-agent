import type { Profile } from "../types/profile";

export function ResumeView({ profile }: { profile: Profile }) {
  return (
    <article className="cv">
      <header className="identity">
        <span className="monogram" aria-hidden="true">{profile.name.split(/\s+/).slice(0, 2).map(part => part[0]).join('')}</span>
        <div><h1>{profile.name}</h1><p className="headline">{profile.headline}</p>
          <p className="summary">{profile.summary}</p>
          <a className="download-resume" href="/Saul_Silva_Resume_Full_Stack.pdf" download>Download résumé (PDF)</a>
        </div>
      </header>
      <div className="cv-grid">
        <section className="experience" aria-labelledby="experience-heading" tabIndex={0}>
          <h2 id="experience-heading">Experience</h2>
          {profile.experience.map(job => <section className="job" key={job.id}>
            <h3>{job.company}</h3><p>{job.title}</p>
            <p className="dates">{job.startDate} – {job.endDate ?? 'Present'}</p>
            <ul>{job.highlights.map(line => <li key={line}>{line}</li>)}</ul>
          </section>)}
        </section>
        <section className="skills" aria-labelledby="skills-heading" tabIndex={0}>
          <h2 id="skills-heading">Skills</h2>
          {profile.skills.map(group => <div key={group.category}>
            <h3>{group.category}</h3><p>{group.items.join(' · ')}</p>
          </div>)}
        </section>
        <aside className="background">
          {profile.education.length > 0 && <h2>Education</h2>}
          {profile.education.map(entry => <div key={entry.degree + entry.institution}>
            <h3>{entry.degree}</h3><p>{entry.institution}</p>
          </div>)}
          {profile.languages.length > 0 && <h2>Languages</h2>}
          {profile.languages.map(lang => <p key={lang.name}>{lang.name} · {lang.proficiency}</p>)}
        </aside>
      </div>
    </article>
  )
}
