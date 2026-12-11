// Live numbers for townsquare.software (app/tsl): which .today towns are up and how many
// people played each one yesterday, read from each site's public stats feed
// (/api/public-stats, the same one townsquare.today's map reads; madtowntoday
// lib/today-network-stats.ts). A site whose feed is down but whose robots.txt answers still
// counts as up, just without numbers. Read at most hourly; any failure is null, never a throw.

/** The .today towns. Mirrors madtowntoday lib/today-network.ts (STATE_HUBS + NETWORK_SITES),
 *  less medcity.today, hidden here while nobody maintains it (c, 2026-12-11). */
/** `fresh`: launched December 2026; shown as New rather than with its own small early numbers. */
export const TSL_TOWNS: { domain: string; place: string; fresh?: boolean }[] = [
  { domain: 'madtown.today', place: 'Madison, Wisconsin' },
  { domain: 'wisco.today', place: 'All of Wisconsin', fresh: true },
  { domain: 'mke.today', place: 'Milwaukee', fresh: true },
  { domain: 'bronzeville.today', place: 'Bronzeville, Milwaukee', fresh: true },
  { domain: 'sawdust.today', place: 'Eau Claire and the Chippewa Valley', fresh: true },
  { domain: 'galesburg.today', place: 'Galesburg, Illinois', fresh: true },
  { domain: 'snakealley.today', place: 'Burlington, Iowa', fresh: true },
];

export type TownCounts = {
  /** Last complete day, YYYY-MM-DD. */
  date: string;
  yesterday: number;
  games: number | null;
  sinceLaunch: number;
  /** Here 3+ of the last 7 days, when the feed has it. */
  regulars: number | null;
};

export type TownRow = { domain: string; place: string; fresh?: boolean; live: boolean; counts: TownCounts | null };

export type TslNetwork = {
  towns: TownRow[];
  /** False when no site answered at all (our own network trouble), so the page keeps its typed-in copy. */
  checked: boolean;
};

const HOUR = 3600;
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

type Feed = {
  visitorsSinceLaunch?: unknown;
  days?: { date?: unknown; visitors?: unknown; gamesFinished?: unknown }[];
  regulars?: { regulars?: unknown; weekBrowsers?: unknown };
};

export function shapeTownCounts(feed: Feed): TownCounts | null {
  const since = num(feed?.visitorsSinceLaunch);
  const day = Array.isArray(feed?.days) ? feed.days[0] : undefined;
  const visitors = num(day?.visitors);
  if (since === null || visitors === null || typeof day?.date !== 'string') return null;
  const regulars = num(feed.regulars?.regulars);
  return {
    date: day.date,
    yesterday: visitors,
    games: num(day.gamesFinished),
    sinceLaunch: since,
    regulars: regulars !== null && num(feed.regulars?.weekBrowsers) ? regulars : null,
  };
}

async function countsFor(domain: string): Promise<TownCounts | null> {
  try {
    const res = await fetch(`https://${domain}/api/public-stats`, { next: { revalidate: HOUR }, signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;
    return shapeTownCounts((await res.json()) as Feed);
  } catch {
    return null;
  }
}

async function answers(domain: string): Promise<boolean> {
  try {
    const res = await fetch(`https://${domain}/robots.txt`, { next: { revalidate: HOUR }, signal: AbortSignal.timeout(6000) });
    return res.ok;
  } catch {
    return false;
  }
}

export async function getTslNetwork(): Promise<TslNetwork> {
  const towns = await Promise.all(
    TSL_TOWNS.map(async (t) => {
      const counts = await countsFor(t.domain);
      return { ...t, counts, live: counts !== null || (await answers(t.domain)) };
    }),
  );
  const checked = towns.some((t) => t.live);
  // Nothing answered: that's us, not eight towns at once. Show them all as live, without numbers.
  return { towns: checked ? towns : towns.map((t) => ({ ...t, live: true })), checked };
}
