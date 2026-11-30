// Keep it green's rules, as plain functions: one call plays one day for every pot that's
// switched on. No React here, so the page can also work out what "doing nothing" (what I
// actually do) and "the whole plan on day one" would have cost over the same days.

import {
  DG,
  DG_PAID,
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
  type SiteId,
  type WaterId,
} from './economy';

export const SITE_IDS: SiteId[] = ['madtown', 'dg', 'cg'];
export type Enabled = Record<SiteId, boolean>;

export interface GameDay {
  date: string;
  /** madtown.today: browsers that day (real). */
  madtown: number;
  /** Dungeon Garden: sessions that day (an example: there's no public count yet). */
  dg: number;
  /** calebs.garden: readers that day (an example: the site doesn't count). */
  cg: number;
  /** A few words on what happened that day, if anything. */
  event?: string;
  /** For made-up months: how many times today's traffic. */
  madeUp?: number;
}

/** People at a pot on a day. */
export const people = (d: GameDay, site: SiteId) => (site === 'dg' ? d.dg * DG.people : d[site]);

export interface Month {
  key: string;
  name: string;
  from: number;
  to: number; // exclusive
}

/** Where madtown's water came from on a day. */
export type Source = 'can' | 'tap' | 'barrel' | 'well';
export const sourceOf = (id: WaterId): Source => (id === 'can' || id === 'tap' ? id : 'barrel');

/** Why leaves wilted on a day. */
export type Why = 'dry' | 'slow' | 'freeWell' | 'room' | 'dgOld' | 'dgNew';

export interface PotDay {
  green: number;
  wilted: number;
  /** madtown: the database. Dungeon Garden: its Cloudflare plan. */
  waterUsd: number;
  /** madtown only: where the site runs. */
  greenhouseUsd: number;
  why?: Why;
}

export interface Played {
  pots: Partial<Record<SiteId, PotDay>>;
  /** madtown's water that day. */
  source?: Source;
  /** madtown's water left after this day, in visits; Infinity for none to run out of. */
  left: number;
  /** Dungeon Garden was on the paid plan. */
  dgPaid?: boolean;
  /** A dig that finished at the end of this day. */
  finished?: DigId;
}

export interface Pick {
  water: WaterId;
  dgPaid: boolean;
}

interface DgMonth {
  workerRequests: number;
  doRequests: number;
  gbSeconds: number;
  rowsWritten: number;
  rowsRead: number;
  r2Writes: number;
  feePaid: boolean;
}
const ZERO_DG: DgMonth = { workerRequests: 0, doRequests: 0, gbSeconds: 0, rowsWritten: 0, rowsRead: 0, r2Writes: 0, feePaid: false };

export interface Sim {
  enabled: Enabled;
  played: Played[];
  /** One pick per month started. */
  picks: Pick[];
  built: Built;
  digging: { id: DigId; left: number } | null;
  /** Evenings spent digging so far. */
  evenings: number;
  // madtown, this month
  waterLeft: number;
  vercelUsage: number;
  onVercel: boolean;
  workersPaid: boolean;
  workerRequests: number;
  workerCpu: number;
  wellRequests: number;
  tapVisits: number;
  // Dungeon Garden, this month, and its images, which pile up
  dg: DgMonth;
  dgImagesGb: number;
  /** Dollars owed for a change made part-way through a month, paid with the next day. */
  owed: number;
}

export const ALL_ON: Enabled = { madtown: true, dg: true, cg: true };

export const newSim = (enabled: Enabled = ALL_ON): Sim => ({
  enabled,
  played: [],
  picks: [],
  built: {},
  digging: null,
  evenings: 0,
  waterLeft: 0,
  vercelUsage: 0,
  onVercel: false,
  workersPaid: false,
  workerRequests: 0,
  workerCpu: 0,
  wellRequests: 0,
  tapVisits: 0,
  dg: ZERO_DG,
  dgImagesGb: 0,
  owed: 0,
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

/** Digs that could be started now, for the pots that are on. */
export const canStart = (s: Sim) =>
  // a meter is pointless once the well replaces the barrel
  s.digging ? [] : DIGS.filter((d) => s.enabled[d.site] && !s.built[d.id] && (!d.after || s.built[d.after]) && !(d.id === 'meter' && s.built.rooms));

export function startDig(s: Sim, id: DigId): Sim {
  return { ...s, digging: { id, left: dig(id).days } };
}

/** How many sessions a day Dungeon Garden's free plan carries. */
export const dgFreeCap = (built: Built) => (built.ledger ? DG.freeSessionsNew : DG.freeSessionsOld);

/** Overage on one allowance, in dollars, for a running total. */
const over = (used: number, a: { included: number; perMillion: number }) => (Math.max(0, used - a.included) / 1e6) * a.perMillion;
function dgMonthUsd(m: DgMonth): number {
  return (
    over(m.workerRequests, DG_PAID.workerRequests) +
    over(m.doRequests, DG_PAID.doRequests) +
    over(m.gbSeconds, DG_PAID.gbSeconds) +
    over(m.rowsWritten, DG_PAID.rowsWritten) +
    over(m.rowsRead, DG_PAID.rowsRead) +
    over(m.r2Writes, DG_PAID.r2Writes)
  );
}

/** Play day `i`. */
export function playDay(s: Sim, days: GameDay[], months: Month[], i: number): Sim {
  const m = months.findIndex((mo) => i >= mo.from && i < mo.to);
  const fresh = i === months[m].from;
  const day = days[i];
  const pick = s.picks[m];
  const built = s.built;
  let { waterLeft, vercelUsage, onVercel, workersPaid, workerRequests, workerCpu, wellRequests, tapVisits, dg, dgImagesGb } = s;
  const pots: Played['pots'] = {};
  let source: Source | undefined;

  if (fresh) {
    vercelUsage = 0;
    workerRequests = 0;
    workerCpu = 0;
    wellRequests = 0;
    tapVisits = 0;
    onVercel = false;
    workersPaid = false;
    dg = ZERO_DG;
  }

  // ---- madtown.today
  if (s.enabled.madtown) {
    const v = day.madtown;
    let waterUsd = s.owed;
    let greenhouseUsd = 0;
    if (fresh && !built.rooms) {
      const w = water(pick.water);
      waterLeft = w.holds;
      waterUsd += w.flat;
    }
    let green = v;
    let why: Why | undefined;
    const cap = (n: number, reason: Why) => {
      if (n < green) {
        green = Math.max(0, n);
        why = reason;
      }
    };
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
      const w = water(pick.water);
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
    if (built.move) {
      if (!workersPaid) {
        greenhouseUsd += WORKERS.fee;
        workersPaid = true;
      }
      const cost = () =>
        Math.max(0, workerRequests - WORKERS.included) * WORKERS.perMillion + Math.max(0, workerCpu - WORKERS.cpuIncluded) * WORKERS.cpuPerMillion;
      const before = cost();
      workerRequests += v * WORKER_REQUESTS_PER_VISIT;
      workerCpu += v * WORKER_REQUESTS_PER_VISIT * WORKER_CPU_MS;
      greenhouseUsd += (cost() - before) / 1e6;
    } else {
      if (!onVercel) {
        greenhouseUsd += VERCEL_FEE;
        onVercel = true;
      }
      const before = Math.max(0, vercelUsage - VERCEL_FEE);
      vercelUsage += vercelDay(v, built);
      greenhouseUsd += Math.max(0, vercelUsage - VERCEL_FEE) - before;
    }
    pots.madtown = { green, wilted: v - green, waterUsd, greenhouseUsd, why };
  }

  // ---- Dungeon Garden: sessions, on the free plan or Workers Paid
  if (s.enabled.dg) {
    const sessions = day.dg;
    let served = sessions;
    let usd = 0;
    let why: Why | undefined;
    if (!pick.dgPaid) {
      const capS = dgFreeCap(built);
      if (sessions > capS) {
        served = capS;
        why = built.ledger ? 'dgNew' : 'dgOld';
      }
    } else {
      if (!dg.feePaid) {
        usd += DG_PAID.fee;
        dg = { ...dg, feePaid: true };
      }
      const before = dgMonthUsd(dg);
      dg = {
        ...dg,
        workerRequests: dg.workerRequests + served * DG.workerRequests,
        doRequests: dg.doRequests + served * DG.doRequests,
        gbSeconds: dg.gbSeconds + served * DG.gbSeconds,
        rowsWritten: dg.rowsWritten + served * DG.rowsWritten,
        rowsRead: dg.rowsRead + served * (built.ledger ? DG.rowsReadNew : DG.rowsReadOld),
        r2Writes: dg.r2Writes + served * DG.r2Writes,
      };
      usd += dgMonthUsd(dg) - before;
      // images are billed by the GB-month past 10 GB; a day is a thirtieth of a month
      usd += (Math.max(0, dgImagesGb - DG_PAID.r2Storage.included) * DG_PAID.r2Storage.perGb) / 30;
    }
    dgImagesGb += served * DG.r2Gb;
    pots.dg = { green: served * DG.people, wilted: (sessions - served) * DG.people, waterUsd: usd, greenhouseUsd: 0, why };
  }

  // ---- calebs.garden: files from a cache, free
  if (s.enabled.cg) pots.cg = { green: day.cg, wilted: 0, waterUsd: 0, greenhouseUsd: 0 };

  // digging happens through the day; it's working from tomorrow
  let digging = s.digging;
  let nextBuilt = built;
  let finished: DigId | undefined;
  let evenings = s.evenings;
  if (digging) {
    evenings += 1;
    digging = { ...digging, left: digging.left - 1 };
    if (digging.left <= 0) {
      finished = digging.id;
      nextBuilt = { ...built, [digging.id]: true };
      digging = null;
    }
  }

  return {
    ...s,
    played: [...s.played, { pots, source, left: waterLeft, dgPaid: s.enabled.dg ? pick.dgPaid : undefined, finished }],
    built: nextBuilt,
    digging,
    evenings,
    waterLeft,
    vercelUsage,
    onVercel,
    workersPaid,
    workerRequests,
    workerCpu,
    wellRequests,
    tapVisits,
    dg,
    dgImagesGb,
    owed: s.enabled.madtown ? 0 : s.owed,
  };
}

/** The month a day falls in. */
export const monthOf = (months: Month[], i: number) => months.findIndex((m) => i >= m.from && i < m.to);

/**
 * Change this month's plan part-way through, from tomorrow. Another water keeps what's been
 * drunk: a bigger barrel costs the difference in price, the tap costs nothing up front.
 * Dungeon Garden onto Workers Paid pays its $5 with the next day.
 */
export function changePick(s: Sim, months: Month[], change: Partial<Pick>): Sim {
  const i = s.played.length;
  const m = monthOf(months, i);
  if (m < 0 || !s.picks[m]) return s;
  const old = s.picks[m];
  const next = { ...old, ...change };
  let { waterLeft, owed } = s;
  if (change.water && change.water !== old.water && !s.built.rooms) {
    const was = water(old.water);
    const now = water(change.water);
    let used = 0;
    for (let k = months[m].from; k < i; k++) used += s.played[k].pots.madtown?.green ?? 0;
    waterLeft = now.holds - used;
    owed += Math.max(0, now.flat - was.flat);
  }
  return { ...s, picks: s.picks.map((p, k) => (k === m ? next : p)), waterLeft, owed };
}

export interface Totals {
  people: number;
  green: number;
  wilted: number;
  usd: number;
  /** Per pot. */
  pots: Partial<Record<SiteId, { people: number; green: number; wilted: number; waterUsd: number; greenhouseUsd: number }>>;
}

export function totalsOf(played: Played[], days: GameDay[], from = 0, to = played.length): Totals {
  const t: Totals = { people: 0, green: 0, wilted: 0, usd: 0, pots: {} };
  for (let i = from; i < Math.min(to, played.length); i++) {
    for (const id of SITE_IDS) {
      const p = played[i].pots[id];
      if (!p) continue;
      const pt = (t.pots[id] ??= { people: 0, green: 0, wilted: 0, waterUsd: 0, greenhouseUsd: 0 });
      pt.people += p.green + p.wilted;
      pt.green += p.green;
      pt.wilted += p.wilted;
      pt.waterUsd += p.waterUsd;
      pt.greenhouseUsd += p.greenhouseUsd;
      t.people += p.green + p.wilted;
      t.green += p.green;
      t.wilted += p.wilted;
      t.usd += p.waterUsd + p.greenhouseUsd;
    }
  }
  return t;
}

/** The month's busiest day of Dungeon Garden sessions. */
const busiestDg = (days: GameDay[], m: Month) => Math.max(0, ...days.slice(m.from, m.to).map((d) => d.dg));

/**
 * Play every day with fixed rules: the barrel that fits each month; Dungeon Garden on the
 * free plan, or (when `payWhenNeeded`) on the paid one in months the free plan can't carry;
 * and digs started in order from day one.
 */
export function autoplay(days: GameDay[], months: Month[], enabled: Enabled, digs: DigId[] = [], payWhenNeeded = false): Sim {
  let s = newSim(enabled);
  const queue = digs.filter((id) => enabled[dig(id).site]);
  for (let i = 0; i < days.length; i++) {
    if (!s.digging && queue.length && canStart(s).some((d) => d.id === queue[0])) s = startDig(s, queue.shift()!);
    const m = months.find((mo) => i === mo.from);
    if (m) {
      let visits = 0;
      for (let k = m.from; k < m.to; k++) visits += days[k].madtown;
      // a dig that lands this month counts as done for the decision
      const soon: Built = { ...s.built, ...(s.digging && s.digging.left <= m.to - m.from ? { [s.digging.id]: true } : {}) };
      s = { ...s, picks: [...s.picks, { water: barrelFor(visits).id, dgPaid: payWhenNeeded && busiestDg(days, m) > dgFreeCap(soon) }] };
    }
    s = playDay(s, days, months, i);
  }
  return s;
}

/** The most of a month's barrel any real month drank, 0 to 1. */
export function mostOfBarrel(s: Sim, days: GameDay[], months: Month[]): number {
  let most = 0;
  months.forEach((m, k) => {
    if (days[m.from].madeUp || !s.picks[k]) return;
    const holds = water(s.picks[k].water).holds;
    let used = 0;
    for (let i = m.from; i < m.to; i++) if (s.played[i]?.source === 'barrel') used += s.played[i].pots.madtown?.green ?? 0;
    most = Math.max(most, used / holds);
  });
  return most;
}

/**
 * Example traffic for the pots with no public count, by day of the week (Sunday first):
 * Dungeon Garden as ten tables that each play one night a week, mostly at the weekend, and
 * calebs.garden as a few dozen readers a day. Both say they're examples on the page.
 */
const DG_WEEK = [1, 0, 1, 1, 2, 2, 3];
const CG_WEEK = [28, 44, 40, 38, 36, 30, 24];
export function withExamples(date: string, madtown: number, event?: string): GameDay {
  const dow = new Date(`${date}T12:00:00Z`).getUTCDay();
  return { date, madtown, dg: DG_WEEK[dow], cg: CG_WEEK[dow], event };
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
      const date = new Date(Date.UTC(y, mo, d)).toISOString().slice(0, 10);
      const like = tail[(d - 1) % tail.length];
      const spike = d === 12 && k === 0 ? 2.5 : 1;
      const ex = withExamples(date, 0);
      out.push({
        date,
        madtown: Math.round(like.madtown * x * spike),
        dg: Math.round(ex.dg * x),
        cg: Math.round(ex.cg * x),
        madeUp: x,
        event: d === 1 ? `Made up: ${x.toLocaleString('en-US')} times today’s traffic` : spike > 1 ? 'Made up: madtown trends on Reddit for a day' : undefined,
      });
    }
  });
  return out;
}
