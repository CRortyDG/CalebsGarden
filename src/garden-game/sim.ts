// Keep it green's rules, as plain functions: one call plays one day. No React here, so the
// page can also work out what "doing nothing" (what I actually do) and "the whole plan on day
// one" would have cost over the same days.

import {
  DIGS,
  ROOM_DAILY_LIMIT,
  VERCEL_FEE,
  WELL_DAILY_VISITS,
  WELL_REQUESTS_PER_VISIT,
  WORKER_CPU_MS,
  WORKER_REQUESTS_PER_VISIT,
  WORKERS,
  barrelFor,
  dbDailyLimit,
  dig,
  tapTraffic,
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
  /** For made-up months: how many times today's traffic. */
  madeUp?: number;
}

export interface Month {
  key: string;
  name: string;
  from: number;
  to: number; // exclusive
}

/** Where this day's water came from. */
export type Source = 'can' | 'tap' | 'barrel' | 'well';
export const sourceOf = (id: WaterId): Source => (id === 'can' || id === 'tap' ? id : 'barrel');

/** Why leaves wilted on a day. */
export type Why = 'dry' | 'slow' | 'freeWell' | 'room';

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
  why?: Why;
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
  workerCpu: number;
  wellRequests: number;
  tapVisits: number;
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
  workerCpu: 0,
  wellRequests: 0,
  tapVisits: 0,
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
  let { waterLeft, vercelUsage, onVercel, workersPaid, workerRequests, workerCpu, wellRequests, tapVisits } = s;
  let waterUsd = 0;
  let greenhouseUsd = 0;

  // a new bill: water and greenhouse start over
  if (fresh) {
    vercelUsage = 0;
    workerRequests = 0;
    workerCpu = 0;
    wellRequests = 0;
    tapVisits = 0;
    onVercel = false;
    workersPaid = false;
    if (!built.rooms) {
      const w = water(s.picks[m]);
      waterLeft = w.holds;
      waterUsd += w.flat;
    }
  }

  // water, and whatever caps how many people get it today
  let green = v;
  let why: Why | undefined;
  const cap = (n: number, reason: Why) => {
    if (n < green) {
      green = Math.max(0, n);
      why = reason;
    }
  };
  let source: Source;
  if (built.rooms) {
    source = 'well';
    if (!built.split) cap(ROOM_DAILY_LIMIT, 'room');
    if (built.move) {
      const before = Math.max(0, wellRequests - WORKERS.doIncluded);
      wellRequests += green * WELL_REQUESTS_PER_VISIT;
      waterUsd += ((Math.max(0, wellRequests - WORKERS.doIncluded) - before) / 1e6) * WORKERS.doPerMillion;
    } else {
      // the free plan's well fills again every day, up to 100,000 requests
      cap(WELL_DAILY_VISITS, 'freeWell');
    }
    waterLeft = Infinity;
  } else {
    const w = water(s.picks[m]);
    source = sourceOf(w.id);
    cap(waterLeft, 'dry');
    cap(dbDailyLimit(w.perSecond), 'slow');
    waterLeft -= green;
    waterUsd += green * w.perVisit;
    if (w.id === 'tap') {
      const before = tapTraffic(tapVisits);
      tapVisits += green;
      waterUsd += tapTraffic(tapVisits) - before;
    }
  }

  // greenhouse
  if (built.move) {
    if (!workersPaid) {
      greenhouseUsd += WORKERS.fee;
      workersPaid = true;
    }
    const before = Math.max(0, workerRequests - WORKERS.included) * WORKERS.perMillion + Math.max(0, workerCpu - WORKERS.cpuIncluded) * WORKERS.cpuPerMillion;
    workerRequests += v * WORKER_REQUESTS_PER_VISIT;
    workerCpu += v * WORKER_REQUESTS_PER_VISIT * WORKER_CPU_MS;
    const after = Math.max(0, workerRequests - WORKERS.included) * WORKERS.perMillion + Math.max(0, workerCpu - WORKERS.cpuIncluded) * WORKERS.cpuPerMillion;
    greenhouseUsd += (after - before) / 1e6;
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
    played: [...s.played, { green, wilted: v - green, waterUsd, greenhouseUsd, source, left: waterLeft, finished, why }],
    built: nextBuilt,
    digging,
    waterLeft,
    vercelUsage,
    onVercel,
    workersPaid,
    workerRequests,
    workerCpu,
    wellRequests,
    tapVisits,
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

/** Play every day with fixed choices: the barrel that fits each month, and digs started in order on day one. */
export function autoplay(days: GameDay[], months: Month[], digs: DigId[] = []): Sim {
  let s = newSim();
  const queue = [...digs];
  for (let i = 0; i < days.length; i++) {
    const m = months.find((mo) => i === mo.from);
    if (m) {
      let visits = 0;
      for (let k = m.from; k < m.to; k++) visits += days[k].visitors;
      s = { ...s, picks: [...s.picks, barrelFor(visits).id] };
    }
    if (!s.digging && queue.length && canStart(s).some((d) => d.id === queue[0])) s = startDig(s, queue.shift()!);
    s = playDay(s, days, months, i);
  }
  return s;
}

/** The most of a month's barrel any month drank, 0 to 1. */
export function mostOfBarrel(s: Sim, days: GameDay[], months: Month[]): number {
  let most = 0;
  months.forEach((m, k) => {
    if (days[m.from].madeUp) return;
    const holds = water(s.picks[k]).holds;
    let used = 0;
    for (let i = m.from; i < m.to; i++) if (s.played[i]?.source === 'barrel') used += s.played[i].green;
    most = Math.max(most, used / holds);
  });
  return most;
}

/** Made-up months after the real days: the last 4 weeks again, 10, 100, 1,000 and 10,000 times over, one month each. */
export function growthMonths(days: GameDay[]): GameDay[] {
  const real = days.filter((d) => !d.madeUp);
  const tail = real.slice(-28);
  const last = new Date(`${real.at(-1)!.date}T12:00:00Z`);
  const out: GameDay[] = [];
  [10, 100, 1000, 10_000].forEach((x, k) => {
    const y = last.getUTCFullYear() + Math.floor((last.getUTCMonth() + 1 + k) / 12);
    const mo = (last.getUTCMonth() + 1 + k) % 12;
    const len = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
    for (let d = 1; d <= len; d++) {
      const spike = d === 12 && k === 0;
      out.push({
        date: new Date(Date.UTC(y, mo, d)).toISOString().slice(0, 10),
        visitors: Math.round(tail[(d - 1) % tail.length].visitors * x * (spike ? 2.5 : 1)),
        madeUp: x,
        event: d === 1 ? `Made up: ${x.toLocaleString('en-US')} times today’s traffic` : spike ? 'Made up: it trends on Reddit for a day' : undefined,
      });
    }
  });
  return out;
}
