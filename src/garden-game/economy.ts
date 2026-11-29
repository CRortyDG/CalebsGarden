// The money side of Keep it green (/garden/play): what a day of madtown.today costs, under
// each choice the player can make, from today's few hundred people a day up to millions.
// Two bills, like the real site:
//   - water: the database every visit drinks from (Upstash Redis today; a Durable Object "well" later)
//   - the greenhouse: where the site itself runs (Vercel Pro today; Cloudflare Workers later)
// And the digs: the real migration plan from /notes/what-madtown-today-actually-costs, Dungeon
// Garden's meter, and what a site has to do once one room can't hold everyone.
//
// Prices and limits checked on 29 November 2026:
//   https://upstash.com/pricing/redis
//     Free: 500K commands a month. Pay as you go: $0.20 per 100K commands, 200 GB of bandwidth
//     free then $0.03 a GB, 10,000 commands a second. Fixed plans below (price + one read region).
//   https://developers.cloudflare.com/workers/platform/pricing/
//     Free: 100,000 requests a day. Paid: $5 a month with 10M requests then $0.30 a million, 30M CPU
//     ms then $0.02 a million ms, no charge for bandwidth.
//   https://developers.cloudflare.com/durable-objects/platform/pricing/ and /limits/
//     Free: 100,000 requests a day. Paid: 1M a month then $0.15 a million (incoming WebSocket
//     messages count 20 to one); hibernating objects aren't billed for duration. Soft limit of
//     about 1,000 requests a second per object.
//   Vercel's numbers are one real billing cycle (24 Oct to 21 Nov 2026), from the costs note.
//
// What's measured and what's a guess is said next to each number.

/** The visitor-days in that Vercel cycle, from madtown's own stats. */
const CYCLE_VISITS = 10_914;

/** Database calls one visitor-day costs today (measured): ~50M calls in 1 to 22 Nov over ~350 a day. Mostly the 4-second room poll. */
export const CALLS_PER_VISIT = 6500;
/** Database traffic per visitor-day (measured): 6 GB over 1 to 22 Nov at ~350 a day, so the 50 GB plan holds ~60,000 visits a month. */
const GB_PER_VISIT = 50 / 60_000;
/** Busiest hour against the average hour. A guess: people play the daily puzzles in the morning. */
export const PEAK = 3;

/** After the Durable Object: about a couple of thousand billed requests a day for ~376 people (estimate). */
export const WELL_REQUESTS_PER_VISIT = 5.3;
/** Things a room does for one visitor in a day: joining, waves, paint, everyone else's updates (estimate). */
export const ROOM_EVENTS_PER_VISIT = 20;
/** Durable Objects' documented soft limit for one object. */
export const ROOM_EVENTS_PER_SECOND = 1000;
/** After the move: a visit is about 20 to 50 Worker requests (page, puzzles, vote, room). */
export const WORKER_REQUESTS_PER_VISIT = 35;
/** Worker CPU per request, a guess between Dungeon Garden's ~1 ms and a server-rendered page. */
export const WORKER_CPU_MS = 3;

export type WaterId = string;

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
  /** For barrels: the plan size. */
  size?: string;
  /** Database calls a second it answers. */
  perSecond: number;
  pitch: string;
}

const money = (n: number) => `$${n.toLocaleString('en-US')}`;
const count = (n: number) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)} million` : Math.round(n).toLocaleString('en-US'));

/** Upstash's fixed plans: data size, price, the price of a second region, bandwidth in GB, commands a second. */
const FIXED: [string, number, number, number, number][] = [
  ['250 MB', 10, 5, 50, 10_000],
  ['1 GB', 20, 10, 100, 10_000],
  ['5 GB', 100, 50, 500, 10_000],
  ['10 GB', 200, 100, 1000, 10_000],
  ['50 GB', 400, 200, 5000, 10_000],
  ['100 GB', 800, 400, 10_000, 16_000],
  ['500 GB', 1500, 750, 20_000, 16_000],
];

export const BARRELS: Water[] = FIXED.map(([size, price, region, gb, perSecond], i) => {
  const holds = Math.round(gb / GB_PER_VISIT);
  return {
    id: `barrel-${i}`,
    size,
    name: i === 0 ? 'Rain barrel' : `Rain barrel, ${size}`,
    real: `Upstash’s ${size} fixed plan: ${money(price)}, plus ${money(region)} for a second region. ${gb >= 1000 ? `${gb / 1000} TB` : `${gb} GB`} of traffic a month.`,
    flat: price + region,
    perVisit: 0,
    holds,
    perSecond,
    pitch: `A flat ${money(price + region)}. Holds about ${count(holds)} visits a month.${i === 0 ? ' This is what I use.' : ''}`,
  };
});

export const CAN: Water = {
  id: 'can',
  name: 'Watering can',
  real: 'Upstash’s free tier: 500,000 database calls a month.',
  flat: 0,
  perVisit: 0,
  holds: Math.round(500_000 / CALLS_PER_VISIT),
  perSecond: 10_000,
  pitch: `Free. Holds about ${Math.round(500_000 / CALLS_PER_VISIT)} visits for the whole month.`,
};

export const TAP: Water = {
  id: 'tap',
  name: 'Garden tap',
  real: 'Upstash pay as you go: $0.20 per 100,000 database calls, and traffic past 200 GB at $0.03 a GB.',
  flat: 0,
  perVisit: (0.2 * CALLS_PER_VISIT) / 100_000,
  holds: Infinity,
  perSecond: 10_000,
  pitch: `Never runs dry. You pay for every drop, about ${((0.2 * CALLS_PER_VISIT) / 1000).toFixed(1)}¢ a visit.`,
};

export const WATERS: Water[] = [CAN, TAP, ...BARRELS];
export const water = (id: WaterId) => WATERS.find((w) => w.id === id) ?? BARRELS[0];
/** The smallest barrel that holds a month of `visits`, or the biggest. */
export const barrelFor = (visits: number) => BARRELS.find((b) => b.holds >= visits) ?? BARRELS.at(-1)!;

/** The tap's traffic charge for a month so far: free to 200 GB, then $0.03 a GB. */
export const tapTraffic = (visits: number) => Math.max(0, visits * GB_PER_VISIT - 200) * 0.03;

/** Most people a day one database answers, at its calls a second, with a busy hour of PEAK times the average. */
export const dbDailyLimit = (perSecond: number) => Math.floor((perSecond * 86_400) / (CALLS_PER_VISIT * PEAK));
/** Most people a day one room holds before its busy hour goes past the soft limit. */
export const ROOM_DAILY_LIMIT = Math.floor((ROOM_EVENTS_PER_SECOND * 86_400) / (ROOM_EVENTS_PER_VISIT * PEAK));
/** The well on the free plan: 100,000 requests a day. */
export const WELL_DAILY_VISITS = Math.floor(100_000 / WELL_REQUESTS_PER_VISIT);

export type DigId = 'meter' | 'settings' | 'rooms' | 'move' | 'split' | 'ledger';
export type SiteId = 'madtown' | 'dg' | 'cg';

export interface Dig {
  id: DigId;
  /** The pot it's for. */
  site: SiteId;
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
    site: 'madtown',
    name: 'Put a meter on the pot',
    days: 1,
    pitch: 'See how much water is left, and whether the month\u2019s water will last before you pick it.',
    real: 'Dungeon Garden’s idea: every DM sees what their table costs against the free tier. madtown has no such screen yet.',
    done: 'The meter is on. The tank in the corner now shows the water left.',
  },
  {
    id: 'settings',
    site: 'madtown',
    name: 'Turn off the sprinklers',
    days: 1,
    pitch: 'An evening in the settings. The greenhouse stops paying for logs and builds.',
    real: 'Turn off Vercel’s Observability Plus (46% of the bill) and stop building a preview of all 275 branches.',
    done: 'Sprinklers off. Logging and preview builds stop costing money.',
  },
  {
    id: 'rooms',
    site: 'madtown',
    name: 'Dig a well: rooms that sleep',
    days: 7,
    pitch: 'About a week. Then visits barely drink, and the barrel isn’t needed.',
    real: 'Move Who’s here to a Cloudflare Durable Object, like Dungeon Garden’s tables. No more open tabs asking every 4 seconds.',
    done: 'The well is dug. Open tabs stop drinking; only people doing something do. The barrel can go.',
  },
  {
    id: 'move',
    site: 'madtown',
    name: 'Move to a cheaper greenhouse',
    days: 18,
    after: 'rooms',
    pitch: 'Two to three weeks. Then the site pays per request: $5 a month, and very little more.',
    real: 'Move the Next.js site off Vercel onto Cloudflare Workers, beside the Durable Object.',
    done: 'Moved. The site and the well both run on Cloudflare’s $5 plan.',
  },
  {
    id: 'split',
    site: 'madtown',
    name: 'Split the room by neighbourhood',
    days: 5,
    after: 'rooms',
    pitch: `Only needed when it’s huge. One room holds about ${count(ROOM_DAILY_LIMIT)} people a day.`,
    real: 'One Durable Object handles about 1,000 requests a second. Give each part of town its own room, so no single room gets everyone.',
    done: 'The room is split. Each neighbourhood has its own, so there’s no ceiling on people any more.',
  },
  {
    id: 'ledger',
    site: 'dg',
    name: 'Read only the new lines',
    days: 3,
    pitch: 'A few evenings. Older tables stop hitting the free plan’s daily limit.',
    real: 'Every time a Dungeon Garden room wakes up, it re-reads the whole money ledger. About 20 nights in, that caps the free plan at about 12 sessions a day. Keep a running total instead.',
    done: 'Rooms now read only what’s new. The free plan fits about 240 sessions a day again, however old the table.',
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

/** Workers Paid: $5 a month with 10M requests and 30M CPU ms. Durable Objects: 1M requests included. */
export const WORKERS = {
  fee: 5,
  included: 10_000_000,
  perMillion: 0.3,
  cpuIncluded: 30_000_000,
  cpuPerMillion: 0.02,
  doIncluded: 1_000_000,
  doPerMillion: 0.15,
};

/** Cost per 1,000 visits, the garden's one number. */
export const per1000 = (usd: number, visits: number) => (visits > 0 ? (usd / visits) * 1000 : 0);

// ---------------------------------------------------------------- Dungeon Garden
// Measured in Dungeon Garden's capacity report (CAPACITY_REPORT.md, 14 Nov 2026): a local
// simulation of one session (a DM laptop, a TV and 5 phones for 4 hours) on the real code.

export const DG = {
  /** People at one session: the DM and five players. */
  people: 6,
  workerRequests: 412,
  doRequests: 387,
  /** Awake time with hibernating WebSockets, the report's conservative figure. */
  gbSeconds: 1.6,
  rowsWritten: 312,
  /** Rows read: a new campaign, and one about 20 nights in (the ledger is re-read on every wake). */
  rowsReadNew: 11_000,
  rowsReadOld: 395_000,
  /** One image upload an hour of about 1 MB, kept while the campaign is active. */
  r2Gb: 0.0035,
  r2Writes: 4,
  /** Free plan, sessions a UTC day before the first limit: rows read for established campaigns, Worker requests once that's fixed. */
  freeSessionsOld: 12,
  freeSessionsNew: 240,
};

/** Workers Paid allowances and prices that Dungeon Garden uses, a month. */
export const DG_PAID = {
  fee: 5,
  workerRequests: { included: 10_000_000, perMillion: 0.3 },
  doRequests: { included: 1_000_000, perMillion: 0.15 },
  gbSeconds: { included: 400_000, perMillion: 12.5 },
  rowsWritten: { included: 50_000_000, perMillion: 1 },
  rowsRead: { included: 25_000_000_000, perMillion: 0.001 },
  r2Writes: { included: 1_000_000, perMillion: 4.5 },
  /** GB-month of image storage. */
  r2Storage: { included: 10, perGb: 0.015 },
};
