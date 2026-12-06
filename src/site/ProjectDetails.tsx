import { statusLabel, type Project } from '@/projects';
import type { ProjectUsage } from '@/usage';

const fmt = (n: number) => n.toLocaleString('en-US');

/**
 * What the site says about one project, in its card on the page. Buttons go
 * in this order: Visit, Read how it was built, Source.
 */
export function ProjectDetails({ project, titleId, usage }: { project: Project; titleId: string; usage?: ProjectUsage }) {
  return (
    <>
      {project.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className="sheet-image"
          src={project.image.src}
          alt={project.image.alt}
          width={project.image.width}
          height={project.image.height}
          loading="lazy"
        />
      )}
      <div className="sheet-body">
        <p className={`status is-${project.status}`}>{statusLabel[project.status]}</p>
        <h2 id={titleId}>{project.name}</h2>
        {project.blurb && <p className="sheet-blurb">{project.blurb}</p>}
        {project.about && <p className="sheet-about">{project.about}</p>}
        {usage && (
          <dl className="sheet-stats">
            {usage.perDay !== null && (
              <div>
                <dt>People a day</dt>
                <dd>{fmt(usage.perDay)}</dd>
              </div>
            )}
            {usage.sinceLaunch !== null && (
              <div>
                <dt>Since launch</dt>
                <dd>{fmt(usage.sinceLaunch)}</dd>
              </div>
            )}
            <div>
              <dt>Costs a month</dt>
              <dd>${fmt(usage.monthlyUsd)}</dd>
            </div>
            {project.stats && (
              <a className="sheet-stats-link" href={project.stats} aria-label={`Live stats on ${project.hostLabel ?? project.name}`} title="Live stats">
                <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                  <path d="M3 17V10M8 17V4M13 17V8M18 17V12" />
                </svg>
                <span>Live stats</span>
              </a>
            )}
          </dl>
        )}
        {usage?.costNote && <p className="sheet-stats-note">{usage.costNote}</p>}
        {usage?.costNote && (
          <p className="sheet-stats-note">
            {usage.capacityPerDay ? (
              <>
                At today&apos;s usage, the ${fmt(usage.planUsd ?? usage.monthlyUsd)} database plan carries about {fmt(usage.capacityPerDay)} people a day before it needs an
                upgrade.{' '}
              </>
            ) : null}
            Does it need to cost this much? No. <a href="/notes/what-madtown-today-actually-costs">Here’s my plan to cut it</a>.
          </p>
        )}
        {project.highlights && project.highlights.length > 0 && (
          <ul className="sheet-highlights" aria-label="What's there">
            {project.highlights.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        )}
        {project.tags && project.tags.length > 0 && (
          <ul className="sheet-tags" aria-label="Built with">
            {project.tags.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        )}
        <div className="sheet-actions">
          {project.href && (
            <a className="button is-primary" href={project.href}>
              Visit {project.hostLabel ?? project.name} <span aria-hidden="true">↗</span>
            </a>
          )}
          {project.caseStudy && (
            <a className="button" href={project.caseStudy}>
              Read how it was built
            </a>
          )}
          {project.numbers && (
            <a className="button" href={project.numbers}>
              Watch it grow, day by day
            </a>
          )}
          {project.source && (
            <a className="button" href={project.source}>
              Source
            </a>
          )}
        </div>
      </div>
    </>
  );
}
