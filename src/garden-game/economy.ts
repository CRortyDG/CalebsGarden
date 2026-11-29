// The money side of Keep it green (/garden/play): what a day of madtown.today costs, under
// each choice the player can make. Two bills, like the real site:
//   - water: the database every visit drinks from (Upstash Redis today; a Durable Object "well" later)
//   - the greenhouse: where the site itself runs (Vercel Pro today; Cloudflare Workers later)
// And four digs, the real migration plan from /notes/what-madtown-today-actually-costs, plus
// Dungeon Garden's meter.
//
// Prices checked on 29 November 2026:
//   https://upstash.com/pricing/redis  (Free: 500K commands a month. Pay as you go: $0.20 per
//     100K commands. Fixed 250MB: $10 a month + $5 per read region, 50 GB bandwidth.)
//   https://developers.cloudflare.com/workers/platform/pricing/  (Free: 100,000 requests a day,
//     10 ms CPU. Paid: $5 a month, 10M requests, then $0.30 per million. Durable Objects free:
//     100,000 requests a day; paid: 1M a month then $0.15 per million; incoming WebSocket
//     messages count 20 to a request.)
//   Vercel's numbers are one real billing cycle (24 Oct to 21 Nov 2026), from the costs note.

import { MADTOWN_CAPACITY_PER_DAY } from '@/madtown-stats';

/** The visitor-days in that Vercel cycle, from madtown's own stats. */
const CYCLE_VISITS = 10_914;

/** Database calls one visitor-day costs today: ~50M calls in 1 to 22 Nov over ~350 a day. Mostly the 4-second room poll. */
export const CALLS_PER_VISIT = 6500;

/** After the Durable Object: about a couple of thousand billed requests a day for ~376 people. */
export const WELL_REQUESTS_PER_VISIT = 5.3;
/** After the move: a visit is about 20 to 50 Worker requests (page, puzzles, vote, room). */
export const WORKER_REQUESTS_PER_VISIT = 35;

export type WaterId = 'can' | 'tap' | 'barrel';

export interface Water {
  id: WaterId;
  name: string;
  /** What it is in real life, one line. */
  real: string;
  /** Flat dollars a month, paid when the month starts. */
  flat: number;
  /** Dollars per visit (pay as you go). */
  perVisit: number;
  /** Visits a month's water covers, or Infinity. */
  holds: number;
  pitch: string;
}

const BARREL_HOLDS = (MADTOWN_CAPACITY_PER_DAY ?? 2000) * 30;

export const WATERS: Water[] = [
  {
    id: 'can',
    name: 'Watering can',
    real: 'Upstash’s free tier: 500,000 database calls a month.',
    flat: 0,
    perVisit: 0,
    holds: Math.round(500_000 / CALLS_PER_VISIT),
    pitch: `Free. Holds about ${Math.round(500_000 / CALLS_PER_VISIT)} visits for the whole month.`,
  },
  {
    id: 'tap',
    name: 'Garden tap',
    real: 'Upstash pay as you go: $0.20 per 100,000 database calls.',
    flat: 0,
    perVisit: (0.2 * CALLS_PER_VISIT) / 100_000,
    holds: Infinity,
    pitch: `Never runs dry. You pay for every drop, about ${((0.2 * CALLS_PER_VISIT) / 1000).toFixed(1)}¢ a visit.`,
  },
  {
    id: 'barrel',
    name: 'Rain barrel',
    real: 'Upstash’s 250 MB fixed plan: $10, plus $5 for a second region. 50 GB of traffic a month.',
    flat: 15,
    perVisit: 0,
    holds: BARREL_HOLDS,
    pitch: `A flat $15. Holds about ${BARREL_HOLDS.toLocaleString('en-US')} visits a month. This is what I use.`,
  },
];
export const water = (id: WaterId) => WATERS.find((w) => w.id === id)!;

/** The well (a Durable Object): free up to 100,000 requests a day on the free plan, no daily cap on the paid one. */
export const WELL_DAILY_VISITS = Math.floor(100_000 / WELL_REQUESTS_PER_VISIT);

export type DigId = 'meter' | 'settings' | 'rooms' | 'move';

export interface Dig {
  id: DigId;
  name: string;
  days: number;
  /** Dig that has to be finished first. */
  after?: DigId;
  pitch: string;
  real: string;
  done: string;
}

export const DIGS: Dig[] = [
  {
    id: 'meter',
    name: 'Put a meter on the pot',
    days: 1,
    pitch: 'See how much water is left before it runs out.',
    real: 'Dungeon Garden’s idea: every DM sees what their table costs against the free tier. madtown has no such screen yet.',
    done: 'The meter is on. The tank in the corner now shows the water left.',
  },
  {
    id: 'settings',
    name: 'Turn off the sprinklers',
    days: 1,
    pitch: 'An evening in the settings. The greenhouse bill drops to its $20 minimum.',
    real: 'Turn off Vercel’s Observability Plus (46% of the bill) and stop building a preview of all 275 branches.',
    done: 'Sprinklers off. Logging and preview builds stop costing money.',
  },
  {
    id: 'rooms',
    name: 'Dig a well: rooms that sleep',
    days: 7,
    pitch: 'About a week. Then visits barely drink, and the barrel isn’t needed.',
    real: 'Move Who’s here to a Cloudflare Durable Object, like Dungeon Garden’s tables. No more open tabs asking every 4 seconds.',
    done: 'The well is dug. Open tabs stop drinking; only people doing something do. Water is free from here.',
  },
  {
    id: 'move',
    name: 'Move to a cheaper greenhouse',
    days: 18,
    after: 'rooms',
    pitch: 'Two to three weeks. Then the whole site costs $5 a month.',
    real: 'Move the Next.js site off Vercel onto Cloudflare Workers, beside the Durable Object.',
    done: 'Moved. The site and the well both run on Cloudflare’s $5 plan.',
  },
];
export const dig = (id: DigId) => DIGS.find((d) => d.id === id)!;

/** What's done so far. */
export type Built = Partial<Record<DigId, true>>;

// The greenhouse, from the Vercel cycle above. Fixed lines a month, and lines that grow with visits.
const VERCEL = {
  fee: 20, // Pro, includes $20 of usage
  builds: 5.25,
  storage: 2.24,
  observability: 13.45 / CYCLE_VISITS,
  functions: 7.05 / CYCLE_VISITS,
  analyticsAndCdn: (1.15 + 0.15) / CYCLE_VISITS,
};

export const VERCEL_FEE = VERCEL.fee;

/** One day of Vercel usage (before the $20 credit) for `visits` people. Fixed lines are spread over 30 days. */
export function vercelDay(visits: number, built: Built): number {
  const fixed = built.settings ? 2 : VERCEL.builds + VERCEL.storage;
  const perVisit =
    (built.settings ? 0 : VERCEL.observability) +
    // most function calls are the room poll, which the well removes
    VERCEL.functions * (built.rooms ? 0.1 : 1) +
    VERCEL.analyticsAndCdn;
  return fixed / 30 + perVisit * visits;
}

/** Workers Paid: $5 a month with 10M requests, then $0.30 a million. Durable Objects: 1M included, then $0.15 a million. */
export const WORKERS = { fee: 5, included: 10_000_000, perMillion: 0.3, doIncluded: 1_000_000, doPerMillion: 0.15 };

/** Cost per 1,000 visits, the garden's one number. */
export const per1000 = (usd: number, visits: number) => (visits > 0 ? (usd / visits) * 1000 : 0);
