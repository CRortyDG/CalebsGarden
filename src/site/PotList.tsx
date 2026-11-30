import type { Pot } from '@/projects';

/** The sites in the Just planted card: each name opens the live site, tools inside it sit underneath. */
export function PotList({ pots }: { pots: Pot[] }) {
  return (
    <ul className="sheet-seeds" aria-label="Sites">
      {pots.map((p) => (
        <li key={p.href}>
          <a className="sheet-pot-name" href={p.href}>
            {p.name} <span aria-hidden="true">↗</span>
          </a>
          <span className="sheet-pot-host">{p.hostLabel}</span>
          <p>{p.what}</p>
          {p.inside && p.inside.length > 0 && (
            <ul className="sheet-pot-inside" aria-label={`Inside ${p.name}`}>
              {p.inside.map((t) => (
                <li key={t.href}>
                  <a className="sheet-pot-name" href={t.href}>{t.name}</a>
                  <span className="sheet-pot-host">{t.hostLabel}</span>
                  <p>{t.what}</p>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}
