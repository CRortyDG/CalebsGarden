// Keep it green's rules, as plain functions: one call plays one day. No React here, so the
// page can also work out what "doing nothing" (what I actually do) and "the whole plan on day
// one" would have cost over the same days.

import {
  DIGS,
  VERCEL_FEE,
  WELL_DAILY_VISITS,
  WELL_REQUESTS_PER_VISIT,
  WORKER_REQUESTS_PER_VISIT,
  WORKERS,
  dig,
  vercelDay,
  water,
  type Built,
  type DigId,
  type WaterId,
} from './economy';

export interface GameDay {
  date: string;
  visitors: number;
  /** A few words on what happened that day, if anything. */
  event?: string;
  /** True for the made-up busy month at the end. */
  madeUp?: boolean;
}

export interface Month {
  key: string;
  name: string;
  from: number;
  to: number; // exclusive
}

/** Where this day's water came from. */
export type Source = WaterId | 'well';

export interface Played {
  green: number;
  wilted: number;
  waterUsd: number;
  greenhouseUsd: number;
  source: Source;
  /** Water left after this day in visits, Infinity for none to run out of. */
  left: number;
  /** A dig that finished at the end of this day. */
  finished?: DigId;
}

export interface Sim {
  played: Played[];
  /** One water pick per month started (ignored once the well is dug). */
  picks: WaterId[];
  built: Built;
  digging: { id: DigId; left: number } | null;
  // this month's running numbers
  waterLeft: number;
  vercelUsage: number;
  onVercel: boolean;
  workersPaid: boolean;
  workerRequests: number;
  wellRequests: number;
}

export const newSim = (): Sim => ({
  played: [],
  picks: [],
  built: {},
  digging: null,
  waterLeft: 0,
  vercelUsage: 0,
  onVercel: false,
  workersPaid: false,
  workerRequests: 0,
  wellRequests: 0,
});

const monthName = (key: string) => new Date(`${key}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });

/** Billing months; a stub of fewer than 7 days at the start is folded into the next month. */
export function monthsOf(days: GameDay[]): Month[] {
  const out: Month[] = [];
  days.forEach((d, i) => {
    const key = d.date.slice(0, 7);
    const last = out.at(-1);
    if (last && last.key === key) last.to = i + 1;
    else out.push({ key, name: monthName(key), from: i, to: i + 1 });
  });
  if (out.length > 1 && out[0].to - out[0].from < 7) {
    const stub = out.shift()!;
    out[0].from = stub.from;
  }
  return out;
}

/** Digs that could be started now. */
export const canStart = (s: Sim) =>
  s.digging ? [] : DIGS.filter((d) => !s.built[d.id] && (!d.after || s.built[d.after]));

export function startDig(s: Sim, id: DigId): Sim {
  return { ...s, digging: { id, left: dig(id).days } };
}

/** Play day `i`. `fresh` is true on the first day of a billing month. */
export function playDay(s: Sim, days: GameDay[], months: Month[], i: number): Sim {
  const m = months.findIndex((mo) => i >= mo.from && i < mo.to);
  const fresh = i === months[m].from;
  const v = days[i].visitors;
  const built = s.built;
  let { waterLeft, vercelUsage, onVercel, workersPaid, workerRequests, wellRequests } = s;
  let waterUsd = 0;
  let greenhouseUsd = 0;

  // a new bill: water and greenhouse start over
  if (fresh) {
    vercelUsage = 0;
    workerRequests = 0;
    wellRequests = 0;
    onVercel = false;
    workersPaid = false;
    if (!built.rooms) {
      const w = water(s.picks[m]);
      waterLeft = w.holds;
      waterUsd += w.flat;
    }
  }

  // water
  let green: number;
  let source: Source;
  if (built.rooms) {
    source = 'well';
    if (built.move) {
      green = v;
      const before = Math.max(0, wellRequests - WORKERS.doIncluded);
      wellRequests += v * WELL_REQUESTS_PER_VISIT;
      waterUsd += ((Math.max(0, wellRequests - WORKERS.doIncluded) - before) / 1e6) * WORKERS.doPerMillion;
    } else {
      // the free plan's well fills again every day, up to 100,000 requests
      green = Math.min(v, WELL_DAILY_VISITS);
    }
    waterLeft = Infinity;
  } else {
    const w = water(s.picks[m]);
    source = w.id;
    green = Math.min(v, waterLeft);
    waterLeft -= green;
    waterUsd += v * w.perVisit;
  }

  // greenhouse
  if (built.move) {
    if (!workersPaid) {
      greenhouseUsd += WORKERS.fee;
      workersPaid = true;
    }
    const before = Math.max(0, workerRequests - WORKERS.included);
    workerRequests += v * WORKER_REQUESTS_PER_VISIT;
    greenhouseUsd += ((Math.max(0, workerRequests - WORKERS.included) - before) / 1e6) * WORKERS.perMillion;
  } else {
    if (!onVercel) {
      greenhouseUsd += VERCEL_FEE;
      onVercel = true;
    }
    const before = Math.max(0, vercelUsage - VERCEL_FEE);
    vercelUsage += vercelDay(v, built);
    greenhouseUsd += Math.max(0, vercelUsage - VERCEL_FEE) - before;
  }

  // digging happens through the day; it's working from tomorrow
  let digging = s.digging;
  let nextBuilt = built;
  let finished: DigId | undefined;
  if (digging) {
    digging = { ...digging, left: digging.left - 1 };
    if (digging.left <= 0) {
      finished = digging.id;
      nextBuilt = { ...built, [digging.id]: true };
      digging = null;
    }
  }

  return {
    ...s,
    played: [...s.played, { green, wilted: v - green, waterUsd, greenhouseUsd, source, left: waterLeft, finished }],
    built: nextBuilt,
    digging,
    waterLeft,
    vercelUsage,
    onVercel,
    workersPaid,
    workerRequests,
    wellRequests,
  };
}

export interface Totals {
  visits: number;
  green: number;
  wilted: number;
  waterUsd: number;
  greenhouseUsd: number;
  usd: number;
}

export function totalsOf(played: Played[], days: GameDay[], from = 0, to = played.length): Totals {
  const t = { visits: 0, green: 0, wilted: 0, waterUsd: 0, greenhouseUsd: 0, usd: 0 };
  for (let i = from; i < Math.min(to, played.length); i++) {
    const r = played[i];
    t.visits += days[i].visitors;
    t.green += r.green;
    t.wilted += r.wilted;
    t.waterUsd += r.waterUsd;
    t.greenhouseUsd += r.greenhouseUsd;
  }
  t.usd = t.waterUsd + t.greenhouseUsd;
  return t;
}

/** Play every day with fixed choices: a water pick for each month, and digs started in order on day one. */
export function autoplay(days: GameDay[], months: Month[], pickFor: WaterId, digs: DigId[] = []): Sim {
  let s = newSim();
  const queue = [...digs];
  for (let i = 0; i < days.length; i++) {
    const m = months.findIndex((mo) => i === mo.from);
    if (m >= 0) s = { ...s, picks: [...s.picks, pickFor] };
    if (!s.digging && queue.length && canStart(s).some((d) => d.id === queue[0])) s = startDig(s, queue.shift()!);
    s = playDay(s, days, months, i);
  }
  return s;
}

/** The most of a month's barrel any month drank, 0 to 1. */
export function mostOfBarrel(s: Sim, days: GameDay[], months: Month[]): number {
  let most = 0;
  for (const m of months) {
    const holds = water('barrel').holds;
    let used = 0;
    for (let i = m.from; i < m.to; i++) if (s.played[i]?.source === 'barrel') used += s.played[i].green;
    most = Math.max(most, used / holds);
  }
  return most;
}

/** A made-up busy month after the real days: the last 4 weeks again, ten times over, with a quiet start and a big spike. */
export function busyMonth(days: GameDay[]): GameDay[] {
  const real = days.filter((d) => !d.madeUp);
  const last = real.at(-1)!;
  const tail = real.slice(-28);
  const start = new Date(`${last.date}T12:00:00Z`);
  const out: GameDay[] = [];
  const y = start.getUTCMonth() === 11 ? start.getUTCFullYear() + 1 : start.getUTCFullYear();
  const mo = (start.getUTCMonth() + 1) % 12;
  const len = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  for (let d = 1; d <= len; d++) {
    const date = new Date(Date.UTC(y, mo, d)).toISOString().slice(0, 10);
    const base = tail[(d - 1) % tail.length].visitors;
    // the city finds it: three times busier for the first week, then ten times, with a spike day
    const x = d <= 7 ? 3 : d === 12 ? 25 : 10;
    out.push({
      date,
      visitors: Math.round(base * x),
      madeUp: true,
      event: d === 8 ? 'Made up: a local paper writes about it' : d === 12 ? 'Made up: it trends on Reddit for a day' : undefined,
    });
  }
  return out;
}
