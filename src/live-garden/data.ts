// The live garden's numbers: one snapshot built from each site's own daily totals, read on
// the server and cached (madtown's feed is kept for 12 hours). Totals only, never per person.
// A site with no public count yet gets null, and its pot says so instead of guessing.

import { getMadtownStats, MADTOWN_CAPACITY_PER_DAY } from '@/madtown-stats';
import { SITES, type Site } from './sites';

export interface PotNumbers {
  site: Site;
  /** Visits a day, average of the last full week, or null when the site isn't counted yet. */
  perDay: number | null;
  /** Visits in the last 30 full days, or null. */
  month: number | null;
}

export interface GardenSnapshot {
  pots: PotNumbers[];
  /** Sum of the counted pots' visits a day. */
  perDay: number;
  /** What the garden costs a month, all pots. */
  monthlyUsd: number;
  /** Dollars per 1,000 visits over the last 30 days, or null with nothing counted. */
  per1000: number | null;
  /** Share of the paid barrel used in the last 30 days (madtown's plan), or null. */
  barrelUsed: number | null;
  /** The last full day counted, YYYY-MM-DD, or null. */
  through: string | null;
}

export async function getLiveGarden(): Promise<GardenSnapshot> {
  const stats = await getMadtownStats();
  // newest first; leave out today, which is still filling in
  const full = stats?.days.slice(1) ?? [];
  const week = full.slice(0, 7);
  const month = full.slice(0, 30);
  const avg = (ds: { visitors: number }[]) => (ds.length ? Math.round(ds.reduce((s, d) => s + d.visitors, 0) / ds.length) : null);
  // scale a partial month up to 30 days so the cost per visit compares like for like
  const monthVisits = month.length ? Math.round((month.reduce((s, d) => s + d.visitors, 0) * 30) / month.length) : null;

  const pots: PotNumbers[] = SITES.map((site) =>
    site.id === 'madtown' ? { site, perDay: avg(week), month: monthVisits } : { site, perDay: null, month: null },
  );
  const counted = pots.filter((p) => p.month !== null);
  const visits = counted.reduce((s, p) => s + (p.month ?? 0), 0);
  const monthlyUsd = SITES.reduce((s, x) => s + x.monthlyUsd, 0);
  return {
    pots,
    perDay: counted.reduce((s, p) => s + (p.perDay ?? 0), 0),
    monthlyUsd,
    per1000: visits ? (monthlyUsd / visits) * 1000 : null,
    barrelUsed: monthVisits !== null && MADTOWN_CAPACITY_PER_DAY ? monthVisits / (MADTOWN_CAPACITY_PER_DAY * 30) : null,
    through: full[0]?.date ?? null,
  };
}
