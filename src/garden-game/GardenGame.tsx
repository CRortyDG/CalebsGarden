'use client';

// Keep it green: a small game about what running websites costs. Each pot is one of my sites;
// each day grows one plant per pot, with a leaf for every LEAF people. madtown.today's
// visitors are real; Dungeon Garden and calebs.garden don't publish counts, so they play an
// example and say so. Every visit drinks water (what serving it costs). Each month you pick
// how to pay for it and can start a dig: the real fixes I've planned, which take evenings
// while people keep arriving. Run dry and leaves wilt. Then it grows to millions.

import './garden-game.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { seededRandom, seedFrom } from '@/overgrowth/vines';
import {
  BARRELS,
  CAN,
  DG,
  DIGS,
  ROOM_DAILY_LIMIT,
  TAP,
  WELL_DAILY_VISITS,
  barrelFor,
  dbDailyLimit,
  dig,
  per1000,
  water,
  type DigId,
  type SiteId,
  type WaterId,
} from './economy';
import {
  SITE_IDS,
  autoplay,
  canStart,
  changePick,
  dgFreeCap,
  growthMonths,
  monthsOf,
  monthOf,
  mostOfBarrel,
  newSim,
  people,
  playDay,
  sourceOf,
  startDig,
  totalsOf,
  type Enabled,
  type GameDay,
  type Month,
  type Pick,
  type Played,
  type Sim,
  type Source,
  type Totals,
  type Why,
} from './sim';

export type { GameDay } from './sim';

/** One leaf is this many people. */
export const LEAF = 10;
/** The smaller pots get smaller leaves, so a game night still looks like a plant. */
const LEAF_OF: Record<SiteId, number> = { madtown: LEAF, dg: 1, cg: 2 };
const DAY_MS = 190;

const SITE: Record<SiteId, { name: string; short: string; real: boolean; what: string }> = {
  madtown: { name: 'madtown.today', short: 'madtown', real: true, what: 'my Madison puzzle site. Real daily visitors.' },
  dg: {
    name: 'Dungeon Garden',
    short: 'Dungeon Garden',
    real: false,
    what: `my D&D table app. No public count yet, so it plays an example: ten tables about 20 nights into their campaigns, each playing one night a week, ${DG.people} people a table.`,
  },
  cg: { name: 'calebs.garden', short: 'calebs.garden', real: false, what: 'this site. It doesn’t count readers, so it plays an example: a few dozen a day.' },
};

const SOURCE_COLOR: Record<Source | 'rain' | 'paid', string> = {
  can: '#c9b27a',
  tap: '#d98a5b',
  barrel: '#5f95a4',
  well: '#8fd0e0',
  rain: '#9fb8c4',
  paid: '#b48ad6',
};
const SOURCE_NAME: Record<Source, string> = { can: 'watering can', tap: 'garden tap', barrel: 'rain barrel', well: 'the well' };
const WHY: Record<Why, string> = {
  dry: 'madtown’s water ran out for the month',
  slow: 'madtown’s database can’t answer that many calls a second',
  freeWell: 'madtown’s free well only gives 100,000 requests a day',
  room: 'madtown’s one room can’t hold that many people',
  dgOld: `Dungeon Garden’s free plan fits about ${DG.freeSessionsOld} sessions a day for older tables (each wake re-reads the whole ledger)`,
  dgNew: `Dungeon Garden’s free plan fits about ${DG.freeSessionsNew} sessions a day`,
};

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const money = (n: number) =>
  n > 0 && n < 0.1 ? `$${n.toFixed(3)}` : n < 100 ? `$${n.toFixed(2)}` : n >= 1e6 ? `$${+(n / 1e6).toFixed(2)} million` : `$${fmt(n)}`;
const big = (n: number) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)} million` : fmt(n));
const dayName = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
const shortDate = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const on = (e: Enabled) => SITE_IDS.filter((id) => e[id]);

type Pause = { kind: 'month' } | { kind: 'dug'; id: DigId } | { kind: 'trouble'; site: SiteId; why: Why } | null;

/** A way out when a pot starts wilting part-way through a month. */
interface Fix {
  key: string;
  name: string;
  sum: string;
  swatch: Source | 'rain' | 'paid' | 'dig';
  apply: (s: Sim) => Sim;
}

/** What can be done about a pot wilting today, from tomorrow; empty when nothing helps before next month. */
function fixesFor(site: SiteId, why: Why, sim: Sim, days: GameDay[], months: Month[]): Fix[] {
  const i = sim.played.length;
  const m = monthOf(months, i);
  if (m < 0 || !sim.picks[m]) return [];
  const out: Fix[] = [];
  const digFix = (id: DigId) => {
    if (!canStart(sim).some((d) => d.id === id)) return;
    const d = dig(id);
    const ready = i + d.days < months[m].to;
    out.push({
      key: `dig-${id}`,
      name: d.name,
      sum: `${d.days === 1 ? 'an evening' : `${d.days} evenings`}${ready ? '' : ', done next month'}`,
      swatch: 'dig',
      apply: (s) => startDig(s, id),
    });
  };
  if (site === 'madtown' && (why === 'dry' || why === 'slow')) {
    const now = water(sim.picks[m].water);
    let used = 0;
    for (let k = months[m].from; k < i; k++) used += sim.played[k].pots.madtown?.green ?? 0;
    const rest = days.slice(i, months[m].to);
    const need = used + rest.reduce((a, d) => a + d.madtown, 0);
    const busiest = Math.max(0, ...rest.map((d) => d.madtown));
    if (why === 'dry' && now.id !== TAP.id) out.push({ key: 'tap', name: 'Switch to the tap', sum: 'pay per drop from tomorrow', swatch: 'tap', apply: (s) => changePick(s, months, { water: TAP.id }) });
    const bigger = BARRELS.filter((b) => b.flat > now.flat && b.holds > now.holds - 1);
    const fits = bigger.find((b) => b.holds >= need && dbDailyLimit(b.perSecond) >= busiest) ?? (why === 'slow' ? bigger.find((b) => b.perSecond > now.perSecond) : bigger.at(-1));
    if (fits) {
      out.push({
        key: fits.id,
        name: `A bigger barrel, ${fits.size}`,
        sum: `${money(fits.flat - (sourceOf(now.id) === 'barrel' ? now.flat : 0))} more this month`,
        swatch: 'barrel',
        apply: (s) => changePick(s, months, { water: fits.id }),
      });
    }
    digFix('rooms');
  }
  if (site === 'madtown' && why === 'freeWell') digFix('move');
  if (site === 'madtown' && why === 'room') digFix('split');
  if (site === 'dg' && (why === 'dgOld' || why === 'dgNew')) {
    if (!sim.picks[m].dgPaid) out.push({ key: 'paid', name: 'Move to Workers Paid', sum: '$5 for the month, no daily cap', swatch: 'paid', apply: (s) => changePick(s, months, { dgPaid: true }) });
    digFix('ledger');
  }
  return out;
}

const TROUBLE: Record<Why, { title: string; body: (n: string) => string }> = {
  dry: { title: 'madtown ran out of water.', body: (n) => `The month’s water is gone, so the site can’t answer anyone until the 1st. About ${n} people today got an error page.` },
  slow: {
    title: 'madtown’s database can’t keep up.',
    body: (n) => `Every open tab asks it 15 times a minute. At the busy hour that’s more calls a second than the plan answers, so about ${n} people today got errors.`,
  },
  freeWell: { title: 'The free well runs dry by evening.', body: (n) => `Cloudflare’s free plan stops at 100,000 requests a day. About ${n} people today came after it did.` },
  room: { title: 'madtown’s room is full.', body: (n) => `One room holds about ${big(ROOM_DAILY_LIMIT)} people a day. About ${n} more couldn’t get in.` },
  dgOld: {
    title: 'Dungeon Garden hit the free plan’s limit.',
    body: (n) => `Older tables re-read their whole ledger on every wake, so the free plan fits about ${DG.freeSessionsOld} sessions a day. ${n} players got turned away today.`,
  },
  dgNew: { title: 'Dungeon Garden hit the free plan’s limit.', body: (n) => `The free plan fits about ${DG.freeSessionsNew} sessions a day. ${n} players got turned away today.` },
};

/** Round up to two significant figures, for a target that reads like a number a person picked. */
const roundUp = (n: number) => {
  if (n <= 0) return 0;
  const p = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
  return Math.ceil(n / p) * p;
};
export interface Goals {
  served: number;
  usd: number;
  evenings: number;
}
/** The three stars: serve nearly everyone, spend no more than a bit over the full plan, and dig no more evenings than it does. */
const goalsOf = (plan: Totals, planEvenings: number): Goals => ({ served: 99, usd: roundUp(plan.usd * 1.25), evenings: planEvenings });
const starsOf = (t: Totals, evenings: number, g: Goals) => {
  const served = t.people ? (t.green / t.people) * 100 : 100;
  return [served >= g.served, t.usd <= g.usd, evenings <= g.evenings];
};
const RANK = ['Brown thumb', 'Weekend gardener', 'Green thumb', 'Head gardener'];
const withGrowth = (d: GameDay[]) => [...d, ...growthMonths(d)];

export function GardenGame({ days: realDays }: { days: GameDay[] }) {
  const [growOn, setGrowOn] = useState(true);
  const [days, setDays] = useState(() => withGrowth(realDays));
  const [asked, setAsked] = useState<string[]>([]); // "month:site" troubles already shown
  const months = useMemo(() => monthsOf(days), [days]);
  const [enabled, setEnabled] = useState<Enabled>({ madtown: true, dg: true, cg: true });
  const [started, setStarted] = useState(false);
  const [sim, setSim] = useState<Sim>(() => newSim());
  const [ack, setAck] = useState(-1); // last finished-dig day the player has seen
  const [choice, setChoice] = useState<Pick & { dig: DigId | null }>({ water: BARRELS[0].id, dgPaid: false, dig: null });
  const [barrel, setBarrel] = useState(BARRELS[0].id);
  const [fast, setFast] = useState(false);
  const [tip, setTip] = useState<{ i: number; x: number } | null>(null);
  const [note, setNote] = useState<{ i: number; text: string } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const growRef = useRef(1);

  const pots = on(enabled);
  const done = sim.played.length;
  const over = done >= days.length;
  const monthAt = (i: number) => months.findIndex((m) => i >= m.from && i < m.to);
  const current = over ? months.length : monthAt(done);
  const lastFinished = sim.played.at(-1)?.finished;
  const pause: Pause =
    !started || over
      ? null
      : lastFinished && ack < done - 1 && canStart(sim).length > 0
        ? { kind: 'dug', id: lastFinished }
        : sim.picks.length <= current
          ? { kind: 'month' }
          : troubleAt();
  function troubleAt(): Pause {
    const last = sim.played.at(-1);
    if (!last || done <= months[current].from) return null;
    for (const id of SITE_IDS) {
      const p = last.pots[id];
      if (p?.wilted && p.why && !asked.includes(`${current}:${id}`) && fixesFor(id, p.why, sim, days, months).length) return { kind: 'trouble', site: id, why: p.why };
    }
    return null;
  }
  const grown = days.some((d) => d.madeUp);
  const realDaysCount = days.filter((d) => !d.madeUp).length;

  // bring each month's plan card into view when it opens (not the very first one, which is already there)
  useEffect(() => {
    if (!pause || sim.played.length === 0) return;
    document.querySelector('.gg-plan')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
  }, [pause?.kind, sim.played.length]);

  // play the next day when nothing is waiting on the player
  useEffect(() => {
    if (!started || over || pause) return;
    const t = setTimeout(
      () => {
        const i = sim.played.length;
        setSim((s) => playDay(s, days, months, i));
        const fin = sim.digging && sim.digging.left === 1 ? sim.digging.id : null;
        const e = days[i].event;
        if (fin) setNote({ i, text: dig(fin).done });
        else if (e) setNote({ i, text: e });
        growRef.current = 0;
      },
      fast ? 40 : DAY_MS,
    );
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, done, pause?.kind, over, fast]);

  // draw the beds: one band per pot, one plant per day played, the newest growing in
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const played = sim.played;
    let raf = 0;
    const draw = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const pad = 14;
      const step = (w - pad * 2) / Math.max(1, days.length - 1);
      const labels = 22;
      const bandH = (h - labels) / pots.length;
      const busy = days.some((d) => d.madeUp);
      ctx.font = '500 10px ui-monospace, monospace';
      ctx.textBaseline = 'top';

      // month lines and names; short names, or none, where they'd run into each other
      let lastEnd = -Infinity;
      for (const m of months) {
        const x = pad + m.from * step - step / 2;
        if (m.from > 0) {
          ctx.strokeStyle = 'rgba(184, 201, 168, 0.18)';
          ctx.setLineDash([3, 4]);
          ctx.beginPath();
          ctx.moveTo(x, 4);
          ctx.lineTo(x, h - labels);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        const x10 = days[m.from].madeUp;
        ctx.fillStyle = x10 ? '#f0b35c' : '#8fa283';
        const lx = Math.max(4, x + 4);
        const room = (months.find((n) => n.from > m.from)?.from ?? days.length) * step + pad - step / 2 - lx - 6;
        const short = (n: number) => (n >= 1000 ? `${n / 1000}k` : `${n}`);
        const name = [x10 ? `${m.name.slice(0, 3)} x${x10.toLocaleString('en-US')}` : m.name, x10 ? `x${short(x10)}` : m.name.slice(0, 3)]
          .map((n) => n.toUpperCase())
          .find((n) => ctx.measureText(n).width <= room);
        if (name && lx > lastEnd) {
          ctx.fillText(name, lx, h - labels + 7);
          lastEnd = lx + ctx.measureText(name).width + 4;
        }
      }

      pots.forEach((site, b) => {
        const top0 = b * bandH;
        const ground = top0 + bandH - 6;
        const room = bandH - 26;
        const tallest = Math.max(1, ...days.map((d) => people(d, site)));
        const height = (v: number) => (busy ? Math.log10(1 + v) / Math.log10(1 + tallest) : v / tallest);
        // soil
        ctx.fillStyle = '#1a120b';
        ctx.fillRect(0, ground, w, 6);
        // the pot's name
        ctx.fillStyle = '#b8c9a8';
        ctx.fillText(
          `${SITE[site].name.toUpperCase()}${SITE[site].real ? '' : ' (EXAMPLE)'} · A LEAF = ${LEAF_OF[site]} ${LEAF_OF[site] === 1 ? 'PERSON' : 'PEOPLE'}`,
          8,
          top0 + 6,
        );

        for (let i = 0; i < played.length; i++) {
          const d = days[i];
          const r = played[i].pots[site];
          if (!r) continue;
          const total = r.green + r.wilted;
          const x = pad + i * step;
          // where the water came from, as a strip of soil
          const strip = site === 'madtown' ? SOURCE_COLOR[played[i].source ?? 'barrel'] : site === 'dg' && played[i].dgPaid ? SOURCE_COLOR.paid : SOURCE_COLOR.rain;
          ctx.fillStyle = strip;
          ctx.globalAlpha = 0.75;
          ctx.fillRect(x - step / 2, ground, step + 0.5, 3);
          ctx.globalAlpha = 1;
          if (total === 0) continue;

          const R = seededRandom(seedFrom(`${site}${d.date}`));
          const grow = i === played.length - 1 && !reduce ? Math.min(1, growRef.current) : 1;
          const top = ground - Math.max(6, height(total) * room) * grow;
          const lean = (R() - 0.5) * 6;
          const mostlyDry = r.green < r.wilted;
          ctx.strokeStyle = mostlyDry ? '#6b5434' : '#3f6a30';
          ctx.lineWidth = Math.max(1.2, Math.min(2.6, step * 0.22));
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x, ground);
          const droop = r.wilted > 0 ? Math.min(14, step * 0.9) : 0;
          ctx.quadraticCurveTo(x + lean, (ground + top) / 2, x + lean + droop * 0.6, top + droop * 0.5);
          ctx.stroke();

          // leaves: green from the bottom up, wilted at the top; busy days cap the leaves drawn,
          // so a leaf there stands for more people, and the share stays true
          const leaves = Math.min(Math.max(1, Math.round(total / LEAF_OF[site])), Math.max(8, Math.floor(room / 3)));
          const greenLeaves = Math.round((r.green / total) * leaves);
          const shown = Math.ceil(leaves * grow);
          const len = Math.max(3.5, Math.min(8, step * 0.75));
          for (let k = 0; k < shown; k++) {
            const f = (k + 0.5) / leaves;
            const ly = ground - (ground - top) * f;
            const lx = x + lean * f + (r.wilted > 0 ? droop * 0.6 * f * f : 0);
            const side = k % 2 ? 1 : -1;
            const wilted = k >= greenLeaves;
            const a = wilted ? (side > 0 ? 1.1 : Math.PI - 1.1) + (R() - 0.5) * 0.4 : (side > 0 ? -0.5 : Math.PI + 0.5) + (R() - 0.5) * 0.6;
            ctx.save();
            ctx.translate(lx, ly);
            ctx.rotate(a);
            ctx.fillStyle = wilted ? (R() < 0.5 ? '#8a6b3a' : '#a88c4c') : R() < 0.5 ? '#5d8c44' : '#79a852';
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.quadraticCurveTo(len * 0.5, -len * 0.38, len, 0);
            ctx.quadraticCurveTo(len * 0.5, len * 0.38, 0, 0);
            ctx.fill();
            ctx.restore();
          }
          // a bud on days something happened; blue where a dig finished
          const fin = played[i].finished;
          if (grow === 1 && ((d.event && b === 0) || (fin && dig(fin).site === site))) {
            ctx.fillStyle = fin && dig(fin).site === site ? '#8fd0e0' : '#f0b35c';
            ctx.beginPath();
            ctx.arc(x + lean + droop * 0.6, top - 4, Math.max(2.2, Math.min(4, step * 0.3)), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      });
      if (growRef.current < 1) {
        growRef.current += fast ? 0.5 : 0.12;
        raf = requestAnimationFrame(draw);
      }
    };
    draw();
    const ro = new ResizeObserver(() => draw());
    ro.observe(canvas);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim.played, days, months, fast, started, enabled]);

  const totals = totalsOf(sim.played, days);
  const lastMonth = current > 0 && pause?.kind === 'month' ? months[current - 1] : null;

  // what I actually do (the barrel that fits, Dungeon Garden on the free plan, no digs), and
  // the whole plan started on day one, over the same days and pots
  const mine = useMemo(() => autoplay(days, months, enabled), [days, months, enabled]);
  const plan = useMemo(
    () => autoplay(days, months, enabled, ['settings', 'ledger', 'rooms', 'move', 'split'], true),
    [days, months, enabled],
  );

  const begin = () => {
    setAsked([]);
    setSim(newSim(enabled));
    setStarted(true);
    setNote(null);
  };
  const startMonth = () => {
    setNote(null);
    setSim((s) => {
      let next = { ...s, picks: [...s.picks, { water: s.built.rooms ? BARRELS[0].id : choice.water, dgPaid: choice.dgPaid }] };
      if (choice.dig && canStart(next).some((d) => d.id === choice.dig)) next = startDig(next, choice.dig);
      return next;
    });
    setChoice((c) => ({ ...c, dig: null }));
  };
  const afterDig = (id: DigId | null) => {
    setAck(done - 1);
    setNote(null);
    if (id) setSim((s) => startDig(s, id));
  };
  const restart = () => {
    setDays(growOn ? withGrowth(realDays) : realDays);
    setAsked([]);
    setSim(newSim(enabled));
    setAck(-1);
    setChoice({ water: BARRELS[0].id, dgPaid: false, dig: null });
    setBarrel(BARRELS[0].id);
    setNote(null);
    setStarted(false);
  };
  const grow = () => {
    setNote(null);
    setDays((d) => [...d, ...growthMonths(d)]);
  };

  const m = current < months.length ? months[current] : null;
  // while a month is being planned, the pots still show last month's setup
  const pick = m ? (sim.picks[current] ?? sim.picks.at(-1)) : undefined;
  const source: Source | null = !enabled.madtown ? null : sim.built.rooms ? 'well' : pick ? sourceOf(pick.water) : null;

  // The forecast: play the coming month on a copy, once per option, so every choice shows
  // what it would cost and (where you can see it) whether anyone would go without.
  const forecast = useMemo(() => {
    if (pause?.kind !== 'month' || !m) return null;
    const run = (p: Pick, digId: DigId | null) => {
      let s: Sim = { ...sim, picks: [...sim.picks.slice(0, current), { ...p, water: sim.built.rooms ? BARRELS[0].id : p.water }] };
      if (digId && canStart(s).some((d) => d.id === digId)) s = startDig(s, digId);
      for (let i = m.from; i < m.to; i++) s = playDay(s, days, months, i);
      return totalsOf(s.played, days, m.from, m.to);
    };
    const base = { water: choice.water, dgPaid: choice.dgPaid };
    const waterIds = [CAN.id, TAP.id, barrel];
    return {
      all: run(base, choice.dig),
      water: Object.fromEntries(waterIds.map((id) => [id, run({ ...base, water: id }, choice.dig)])) as Record<string, Totals>,
      dg: [run({ ...base, dgPaid: false }, choice.dig), run({ ...base, dgPaid: true }, choice.dig)] as const,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pause?.kind, current, choice, barrel, sim.played.length, sim.built, sim.digging, days, months]);

  // when a pot starts wilting part-way through a month: each way out, played to the month's end
  const trouble = useMemo(() => {
    if (pause?.kind !== 'trouble' || !m) return null;
    // only the pot in trouble, so another pot's wilting doesn't muddy the choice
    const site = pause.site;
    const rest = (s: Sim) => {
      for (let i = s.played.length; i < m.to; i++) s = playDay(s, days, months, i);
      const p = totalsOf(s.played, days, done, m.to).pots[site]!;
      return { usd: p.waterUsd + p.greenhouseUsd, wilted: p.wilted, people: p.people };
    };
    const fixes = fixesFor(pause.site, pause.why, sim, days, months);
    return { fixes: fixes.map((f) => ({ ...f, out: rest(f.apply(sim)) })), wilt: rest(sim) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pause?.kind, done, sim.picks, sim.digging, days, months]);
  const resolve = (fix: Fix | null) => {
    if (pause?.kind !== 'trouble') return;
    setAsked((a) => [...a, `${current}:${pause.site}`]);
    setNote(null);
    if (fix) setSim((s) => fix.apply(s));
  };
  const goals = goalsOf(totalsOf(plan.played, days), plan.evenings);

  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const step = (box.width - 28) / Math.max(1, days.length - 1);
    const i = Math.round((e.clientX - box.left - 14) / step);
    if (i >= 0 && i < sim.played.length) setTip({ i, x: Math.max(100, Math.min(box.width - 100, 14 + i * step)) });
    else setTip(null);
  };

  if (!started)
    return (
      <Intro
        days={realDays}
        enabled={enabled}
        setEnabled={setEnabled}
        grow={growOn}
        setGrow={(g) => {
          setGrowOn(g);
          setDays(g ? withGrowth(realDays) : realDays);
        }}
        goals={goals}
        onStart={begin}
      />
    );

  const t = sim.played[tip?.i ?? -1];
  const lastDay = !pause && !over ? sim.played.at(-1) : undefined;
  const servedPct = totals.people ? (totals.green / totals.people) * 100 : 100;
  const monthNo = Math.min(current + 1, months.length);

  return (
    <div className="gg">
      <div className="gg-board" aria-live="polite">
        <div className="gg-when">
          <span>{done > 0 ? dayName(days[Math.min(done, days.length) - 1].date) : m ? `${m.name} 1` : ''}</span>
          <span>
            Day {done} of {days.length}
            {days[Math.max(0, done - 1)]?.madeUp ? `, a made-up month at ${days[done - 1].madeUp!.toLocaleString('en-US')}× the people` : ''}
          </span>
          <span className="gg-progress" aria-hidden="true">
            <i style={{ width: `${(done / days.length) * 100}%` }} />
          </span>
        </div>
        <dl className="gg-score">
          <div className={totals.wilted ? 'is-bad' : ''}>
            <dt>Served</dt>
            <dd>{totals.people ? (servedPct > 99.9 || servedPct < 0.1 ? Math.round(servedPct) : servedPct.toFixed(1)) : 100}%</dd>
            <small>{totals.wilted ? `${big(totals.wilted)} went without` : `${big(totals.green)} people`}</small>
          </div>
          <div>
            <dt>Spent</dt>
            <dd>{money(totals.usd)}</dd>
            <small>{money(per1000(totals.usd, totals.people))} per 1,000 visits</small>
          </div>
          <div>
            <dt>Your evenings</dt>
            <dd>{sim.evenings}</dd>
            <small>{sim.digging ? `digging: ${sim.digging.left} to go` : 'spent digging'}</small>
          </div>
        </dl>
        <GoalRow goals={goals} t={totals} evenings={sim.evenings} final={over} />
      </div>

      <div className="gg-bed">
        <canvas
          ref={canvasRef}
          className="gg-canvas"
          style={{ height: `clamp(${130 * pots.length + 30}px, ${15 * pots.length + 8}vw, ${165 * pots.length + 30}px)` }}
          role="img"
          aria-label={`A garden with ${pots.length} ${pots.length === 1 ? 'pot' : 'pots'} (${pots.map((p) => SITE[p].name).join(', ')}), one plant per day, ${done} of ${days.length} days grown. One leaf is ${LEAF} people on madtown, fewer on the smaller pots.`}
          onPointerMove={onMove}
          onPointerLeave={() => setTip(null)}
          onPointerDown={onMove}
        />
        {tip && t && (
          <div className="gg-tip" style={{ left: tip.x }}>
            <b>
              {dayName(days[tip.i].date)}
              {days[tip.i].madeUp ? ' (made up)' : ''}
            </b>
            {pots.map((id) => {
              const p = t.pots[id];
              if (!p) return null;
              return (
                <span key={id} className={p.wilted ? 'is-bad' : ''}>
                  {SITE[id].short}: {big(p.green + p.wilted)} people{p.wilted ? `, ${big(p.wilted)} wilted` : ''}
                  {p.waterUsd + p.greenhouseUsd > 0 ? `, ${money(p.waterUsd + p.greenhouseUsd)}` : ''}
                </span>
              );
            })}
            {days[tip.i].event && <span className="gg-tip-event">{days[tip.i].event}</span>}
            {t.finished && <span className="gg-tip-dug">Finished: {dig(t.finished).name.toLowerCase()}</span>}
          </div>
        )}
        {note && !pause && !over && (
          <p className="gg-note" key={note.i}>
            {dayName(days[note.i].date)}: {note.text}
          </p>
        )}
      </div>

      <p className="gg-key">
        <span className="gg-key-item">
          <span className="gg-leaf" aria-hidden="true" /> a plant is one day, a leaf is people (how many is on each pot)
        </span>
        <span className="gg-key-item">
          <span className="gg-leaf is-dry" aria-hidden="true" /> a brown leaf is people the site couldn&apos;t serve
        </span>
        <span className="gg-key-item">
          <span className="gg-bud" aria-hidden="true" /> something happened
        </span>
      </p>

      {!over && done > 0 && (
        <ul className="gg-pots-now">
          {pots.map((id) => (
            <PotNow key={id} id={id} sim={sim} pick={pick} source={source} spent={totals.pots[id]} today={lastDay?.pots[id]} />
          ))}
        </ul>
      )}

      {!pause && !over && (
        <p className="gg-controls">
          <button type="button" className="gg-speed" aria-pressed={fast} onClick={() => setFast((f) => !f)}>
            {fast ? '▶▶ Fast' : '▶ Normal speed'}
          </button>
          <span>
            Playing {m?.name}
            {days[done]?.madeUp ? `, at ${days[done].madeUp!.toLocaleString('en-US')}× the people` : ''}. Tap a plant to see its day.
          </span>
        </p>
      )}

      {pause?.kind === 'month' && m && forecast && (
        <section className="gg-plan" aria-labelledby="gg-pick-title">
          <header className="gg-plan-head">
            <p className="gg-plan-kicker">
              Month {monthNo} of {months.length}
              {days[m.from].madeUp ? ` · made up: ${days[m.from].madeUp!.toLocaleString('en-US')}× today's traffic` : ''}
            </p>
            <h2 id="gg-pick-title">{current === 0 ? `Plan ${m.name}` : `${m.name}: keep your plan, or change it?`}</h2>
            {lastMonth && <Bill name={lastMonth.name} t={totalsOf(sim.played, days, lastMonth.from, lastMonth.to)} />}
            <MonthAhead days={days} m={m} sim={sim} />
            {grown && !days[m.from].madeUp && (
              <p className="gg-coming">
                Coming up: {months.filter((mo) => days[mo.from].madeUp).length} made-up months, 10× to 10,000× the people. The big digs take weeks, so start them
                before you need them.
              </p>
            )}
          </header>

          {enabled.madtown && (
            <fieldset className="gg-site">
              <legend>
                <b>madtown.today</b> <span>where its water comes from</span>
              </legend>
              {sim.built.rooms ? (
                <p className="gg-fixed">
                  The well: no barrel to buy.{' '}
                  {sim.built.move ? 'On the $5 plan it has no daily limit; you pay a little per request.' : `The free plan refills it daily, up to about ${fmt(WELL_DAILY_VISITS)} visits.`}
                  {!sim.built.split && ` One room holds about ${big(ROOM_DAILY_LIMIT)} people a day.`}
                </p>
              ) : (
                <>
                  <div className="gg-options" role="radiogroup" aria-label="madtown's water">
                    {[CAN.id, TAP.id, barrel].map((id) => {
                      const w = water(id);
                      const f = forecast.water[id]?.pots.madtown;
                      const isBarrel = sourceOf(id) === 'barrel';
                      const picked = isBarrel ? sourceOf(choice.water) === 'barrel' : choice.water === id;
                      return (
                        <label key={isBarrel ? 'barrel' : id} className={`gg-option${picked ? ' is-on' : ''}`}>
                          <input
                            type="radio"
                            name="gg-water"
                            checked={picked}
                            onChange={() => setChoice((c) => ({ ...c, water: isBarrel ? barrel : id }))}
                          />
                          <Swatch kind={sourceOf(id)} />
                          <span className="gg-option-name">{isBarrel ? 'Rain barrel' : w.name}</span>
                          <span className="gg-option-sum">{isBarrel ? `$${w.flat.toLocaleString('en-US')} flat` : w.flat ? `$${w.flat}` : sourceOf(id) === 'can' ? 'free' : 'per drop'}</span>
                          {f && <Outcome usd={f.waterUsd + f.greenhouseUsd} house={f.greenhouseUsd} wilted={f.wilted} people={f.people} known={!!sim.built.meter} />}
                        </label>
                      );
                    })}
                  </div>
                  <p className="gg-explain-one">
                    {sourceOf(choice.water) === 'barrel' && (
                      <span className="gg-size">
                        Barrel size{' '}
                        <select
                          value={barrel}
                          aria-label="Barrel size"
                          onChange={(e) => {
                            setBarrel(e.target.value);
                            setChoice((c) => ({ ...c, water: e.target.value }));
                          }}
                        >
                          {BARRELS.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.size}, ${b.flat.toLocaleString('en-US')} a month
                            </option>
                          ))}
                        </select>
                      </span>
                    )}
                    {water(choice.water).pitch}
                  </p>
                  <details className="gg-real">
                    <summary>What this really is</summary>
                    <p>
                      {water(choice.water).real}
                      {sourceOf(choice.water) === 'barrel' &&
                        ` It answers ${fmt(water(choice.water).perSecond)} calls a second, enough for about ${big(dbDailyLimit(water(choice.water).perSecond))} people a day.`}{' '}
                      The price shown also counts madtown&apos;s greenhouse,{' '}
                      {sim.built.move ? 'Cloudflare at $5 a month.' : 'Vercel, where its pages run: a $20 minimum that grows with traffic.'}
                    </p>
                  </details>
                </>
              )}
            </fieldset>
          )}

          {enabled.dg && (
            <fieldset className="gg-site">
              <legend>
                <b>Dungeon Garden</b> <span>which Cloudflare plan</span>
              </legend>
              <div className="gg-options is-two" role="radiogroup" aria-label="Dungeon Garden's plan">
                {[false, true].map((paid, k) => {
                  const f = forecast.dg[k].pots.dg;
                  return (
                    <label key={String(paid)} className={`gg-option${choice.dgPaid === paid ? ' is-on' : ''}`}>
                      <input type="radio" name="gg-dg" checked={choice.dgPaid === paid} onChange={() => setChoice((c) => ({ ...c, dgPaid: paid }))} />
                      <Swatch kind={paid ? 'paid' : 'rain'} />
                      <span className="gg-option-name">{paid ? 'Workers Paid' : 'Free plan'}</span>
                      <span className="gg-option-sum">{paid ? '$5, no daily cap' : `$0, ${dgFreeCap(sim.built)} sessions a day`}</span>
                      {f && <Outcome usd={f.waterUsd + f.greenhouseUsd} wilted={f.wilted} people={f.people} known unit="people" />}
                    </label>
                  );
                })}
              </div>
              <details className="gg-real">
                <summary>What this really is</summary>
                <p>
                  Cloudflare&apos;s free plan allows 100,000 requests a day.{' '}
                  {sim.built.ledger
                    ? 'A session is about 412 of them.'
                    : 'Older tables run out of rows read first: each wake re-reads the whole ledger, about 395,000 rows a session at 20 nights in, against 5 million a day.'}{' '}
                  Workers Paid includes 10 million requests and 1 million room requests a month, then $0.30 and $0.15 a million.
                </p>
              </details>
            </fieldset>
          )}

          {enabled.cg && (
            <p className="gg-fixed">
              <b>calebs.garden</b> is files from a cache, so there&apos;s nothing to pay for.
            </p>
          )}

          <DigPicker sim={sim} value={choice.dig} onChange={(d) => setChoice((c) => ({ ...c, dig: d }))} />

          <div className="gg-go-row">
            <button type="button" className="button is-primary gg-go" onClick={startMonth}>
              Play {m.name} →
            </button>
            <Outcome
              usd={forecast.all.usd}
              wilted={forecast.all.wilted}
              people={forecast.all.people}
              known={!!(sim.built.meter || !enabled.madtown || sim.built.rooms)}
              lead="This month, about"
            />
          </div>
        </section>
      )}

      {pause?.kind === 'trouble' && trouble && (
        <section className="gg-plan is-trouble" aria-labelledby="gg-trouble-title">
          <header className="gg-plan-head">
            <p className="gg-plan-kicker">
              {dayName(days[done - 1].date)} · {SITE[pause.site].name}
            </p>
            <h2 id="gg-trouble-title">{TROUBLE[pause.why].title}</h2>
            <p className="gg-step">{TROUBLE[pause.why].body(big(sim.played[done - 1].pots[pause.site]?.wilted ?? 0))} What now? Each choice shows {SITE[pause.site].short} for the rest of {m?.name}.</p>
          </header>
          <div className="gg-options">
            {trouble.fixes.map((f) => (
              <button key={f.key} type="button" className="gg-option is-button" onClick={() => resolve(f)}>
                {f.swatch === 'dig' ? <Icon kind="spade" /> : <Swatch kind={f.swatch} />}
                <span className="gg-option-name">{f.name}</span>
                <span className="gg-option-sum">{f.sum}</span>
                <Outcome usd={f.out.usd} wilted={f.out.wilted} people={f.out.people} known />
              </button>
            ))}
            <button type="button" className="gg-option is-button is-wilt" onClick={() => resolve(null)}>
              <Swatch kind="rain" />
              <span className="gg-option-name">Let it wilt</span>
              <span className="gg-option-sum">change nothing until next month</span>
              <Outcome usd={trouble.wilt.usd} wilted={trouble.wilt.wilted} people={trouble.wilt.people} known />
            </button>
          </div>
        </section>
      )}

      {pause?.kind === 'dug' && (
        <section className="gg-plan" aria-labelledby="gg-dug-title">
          <header className="gg-plan-head">
            <p className="gg-plan-kicker">Dig finished</p>
            <h2 id="gg-dug-title">{dig(pause.id).done}</h2>
            <p className="gg-step">Start the next one now? People keep coming while you work.</p>
          </header>
          <div className="gg-dig-list">
            {canStart(sim).map((d) => (
              <button key={d.id} type="button" className="gg-dig is-button" onClick={() => afterDig(d.id)}>
                <span className="gg-dig-name">{d.name}</span>
                <span className="gg-dig-meta">
                  {SITE[d.site].short} · {d.days === 1 ? 'an evening' : `${d.days} evenings`}
                </span>
                <span className="gg-dig-pitch">{d.pitch}</span>
              </button>
            ))}
          </div>
          <button type="button" className="gg-link" onClick={() => afterDig(null)}>
            Not now, keep watering
          </button>
        </section>
      )}

      {over && (
        <End
          you={totals}
          youEvenings={sim.evenings}
          mine={totalsOf(mine.played, days)}
          plan={totalsOf(plan.played, days)}
          planEvenings={plan.evenings}
          mineBarrel={enabled.madtown ? mostOfBarrel(mine, days, months) : 0}
          enabled={enabled}
          days={days}
          months={months}
          played={sim.played}
          realDays={realDaysCount}
          grown={grown}
          goals={goals}
          onGrow={grow}
          onRestart={restart}
        />
      )}
    </div>
  );
}

/** A pot's state while the days play: how it's watered, what it has cost, and whether it's wilting. */
function PotNow(props: { id: SiteId; sim: Sim; pick?: Pick; source: Source | null; spent?: Totals['pots'][SiteId]; today?: Played['pots'][SiteId] }) {
  const { id, sim, pick, source, spent, today } = props;
  const setup =
    id === 'madtown'
      ? `${source ? SOURCE_NAME[source] : 'not picked yet'}${source === 'barrel' && pick ? ` (${water(pick.water).size})` : ''} · ${sim.built.move ? 'Cloudflare' : 'Vercel'}`
      : id === 'dg'
        ? pick
          ? pick.dgPaid
            ? 'Workers Paid'
            : 'free plan'
          : 'not picked yet'
        : 'a cache: free';
  const meter = id === 'madtown' && source && source !== 'tap' && source !== 'well';
  const holds = pick ? water(pick.water).holds : 1;
  return (
    <li className={`gg-potnow${today?.why ? ' is-bad' : ''}`}>
      <span className="gg-potnow-name">
        <Swatch kind={id === 'madtown' ? (source ?? 'barrel') : id === 'dg' ? (pick?.dgPaid ? 'paid' : 'rain') : 'rain'} />
        <b>{SITE[id].name}</b>
        {!SITE[id].real && <em>example</em>}
      </span>
      <span className="gg-potnow-setup">{setup}</span>
      <span className="gg-potnow-spent">{money((spent?.waterUsd ?? 0) + (spent?.greenhouseUsd ?? 0))} so far</span>
      {meter &&
        (sim.built.meter ? (
          <span className="gg-meter" title="Water left this month">
            <i style={{ width: `${Math.max(0, Math.min(1, sim.waterLeft / holds)) * 100}%` }} />
          </span>
        ) : (
          <span className="gg-meter is-unknown" title="No meter yet: you can't see how much water is left">
            water left: ?
          </span>
        ))}
      <span className="gg-potnow-state">{today?.why ? `Wilting: ${WHY[today.why]}` : today ? 'Everyone served' : ''}</span>
    </li>
  );
}

/** What a choice would do this month: its price, and whether anyone goes without. */
function Outcome(props: { usd: number; house?: number; wilted: number; people: number; known: boolean; unit?: string; lead?: string }) {
  const { usd, house, wilted, people, known, lead } = props;
  return (
    <span className={`gg-outcome${known && wilted ? ' is-bad' : ''}`}>
      {lead ? `${lead} ` : ''}
      <b>{money(usd)}</b>
      {house ? <small>incl. {money(house)} greenhouse</small> : null}
      {known ? (
        wilted ? (
          <em>{wilted >= people ? 'nobody served' : `${big(wilted)} go without`}</em>
        ) : (
          <em className="is-ok">everyone served</em>
        )
      ) : (
        <em className="is-unknown">will it last? needs the meter</em>
      )}
    </span>
  );
}

function Swatch({ kind }: { kind: Source | 'rain' | 'paid' }) {
  return <i className="gg-swatch" style={{ background: SOURCE_COLOR[kind] }} aria-hidden="true" />;
}

/** The three stars, live: green once earned for good, red once lost for good, plain while it could go either way. */
function GoalRow({ goals, t, evenings, final }: { goals: Goals; t: Totals; evenings: number; final: boolean }) {
  const [served, cheap, quick] = starsOf(t, evenings, goals);
  // spending and evenings only go up, so a miss is for good; served can still recover
  const items: [string, boolean | null | 'warn'][] = [
    [`Serve ${goals.served}%`, final ? served : served ? null : 'warn'],
    [`Spend under ${money(goals.usd)}`, cheap ? (final ? true : null) : false],
    [`Dig ${goals.evenings} evenings or fewer`, quick ? (final ? true : null) : false],
  ];
  return (
    <ul className="gg-goals" aria-label="Stars">
      {items.map(([label, state]) => (
        <li key={label} className={state === true ? 'is-won' : state === false ? 'is-lost' : state === 'warn' ? 'is-warn' : ''}>
          <span aria-hidden="true">{state === false ? '☆' : '★'}</span> {label}
          {state === false && <span className="gg-sr"> (missed)</span>}
        </li>
      ))}
    </ul>
  );
}

function Intro(props: {
  days: GameDay[];
  enabled: Enabled;
  setEnabled: (e: Enabled) => void;
  grow: boolean;
  setGrow: (g: boolean) => void;
  goals: Goals;
  onStart: () => void;
}) {
  const { days, enabled, setEnabled, goals } = props;
  const first = days[0];
  const last = days.at(-1)!;
  const count = on(enabled).length;
  return (
    <section className="gg gg-intro" aria-labelledby="gg-intro-title">
      <h2 id="gg-intro-title">How to play</h2>
      <ol className="gg-steps">
        <li>
          <Icon kind="plant" />
          <p>
            <b>Each pot is one of my sites.</b> Every day grows a plant; every leaf is people who came.
          </p>
        </li>
        <li>
          <Icon kind="drop" />
          <p>
            <b>Every visit costs water.</b> Each month, pick how to pay: free but limited, pay per drop, or a flat barrel. Run out and leaves turn brown.
          </p>
        </li>
        <li>
          <Icon kind="spade" />
          <p>
            <b>Dig to fix leaks.</b> The digs are real fixes I&apos;ve planned. They cut the bill but cost your evenings, and big ones take weeks.
          </p>
        </li>
        <li>
          <Icon kind="house" />
          <p>
            <b>When something breaks, you choose.</b> The game stops the day a pot starts wilting, and shows what each way out would cost.
          </p>
        </li>
      </ol>
      <div className="gg-goal">
        <p>
          <b>Three stars</b> to win. Each target is what doing every dig from day one would take, with a little room.
        </p>
        <ul className="gg-goals is-intro">
          <li>★ Serve {goals.served}% of people</li>
          <li>★ Spend under {money(goals.usd)}</li>
          <li>★ Dig {goals.evenings} evenings or fewer</li>
        </ul>
      </div>
      <label className={`gg-grow-pick${props.grow ? ' is-on' : ''}`}>
        <input type="checkbox" checked={props.grow} onChange={(e) => props.setGrow(e.target.checked)} />
        <span>
          <b>Grow it to millions</b> {days.length} real days ({shortDate(first.date)} to {shortDate(last.date)}), then four made-up months at 10×, 100×, 1,000× and
          10,000× the people. The prices stay real.
        </span>
      </label>

      <fieldset className="gg-pots">
        <legend>Your pots</legend>
        {(Object.keys(SITE) as SiteId[]).map((id) => (
          <label key={id} className={`gg-pot${enabled[id] ? ' is-on' : ''}`} title={SITE[id].what}>
            <input type="checkbox" checked={enabled[id]} disabled={enabled[id] && count === 1} onChange={() => setEnabled({ ...enabled, [id]: !enabled[id] })} />
            <b>{SITE[id].name}</b>
            {SITE[id].real ? <em className="is-real">real visitors</em> : <em>example traffic</em>}
          </label>
        ))}
      </fieldset>
      <button type="button" className="button is-primary gg-start" onClick={props.onStart}>
        Start the first month →
      </button>
    </section>
  );
}

function Icon({ kind }: { kind: 'plant' | 'drop' | 'house' | 'spade' }) {
  return (
    <svg className={`gg-icon is-${kind}`} viewBox="0 0 40 40" aria-hidden="true">
      {kind === 'plant' && (
        <>
          <path d="M20 36 Q19 24 21 10" stroke="#3f6a30" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <path d="M20 28 q-8 -2 -11 -8 q8 0 11 8z" fill="#79a852" />
          <path d="M20.5 20 q8 -2 11 -8 q-8 0 -11 8z" fill="#5d8c44" />
          <path d="M21 13 q-6 -2 -8 -7 q6 0 8 7z" fill="#a88c4c" />
          <rect x="6" y="35" width="28" height="3" fill="#5f95a4" rx="1" />
        </>
      )}
      {kind === 'drop' && <path d="M20 5 C14 15 10 20 10 26 a10 10 0 0 0 20 0 C30 20 26 15 20 5z" fill="#5f95a4" />}
      {kind === 'house' && (
        <>
          <path d="M6 18 L20 7 L34 18 V35 H6z" fill="none" stroke="#b8c9a8" strokeWidth="2" strokeLinejoin="round" />
          <path d="M13 35 V24 H27 V35" fill="none" stroke="#b8c9a8" strokeWidth="1.5" />
          <path d="M20 33 q-1 -6 1 -11" stroke="#79a852" strokeWidth="2" fill="none" />
        </>
      )}
      {kind === 'spade' && (
        <>
          <path d="M20 4 V22" stroke="#c9b27a" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M14 22 h12 v6 a6 6 0 0 1 -12 0z" fill="#b8c9a8" />
          <path d="M15 4 h10" stroke="#c9b27a" strokeWidth="2.5" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

function MonthAhead({ days, m, sim }: { days: GameDay[]; m: Month; sim: Sim }) {
  const n = m.to - m.from;
  const slice = days.slice(m.from, m.to);
  const items: { id: SiteId; text: string; warn?: string }[] = [];
  if (sim.enabled.madtown) {
    const visits = slice.reduce((s, d) => s + d.madtown, 0);
    let warn: string | undefined;
    if (!sim.built.rooms && days[m.from].madeUp) {
      const fits = BARRELS.find((b) => b.holds >= visits);
      warn = fits ? `the smallest barrel that holds it is ${fits.size}` : 'no barrel holds that much';
      if (dbDailyLimit(BARRELS.at(-1)!.perSecond) < visits / n) warn += ', and no database is fast enough';
    }
    items.push({ id: 'madtown', text: `${big(visits / n)} people a day`, warn });
  }
  if (sim.enabled.dg) {
    const sessions = slice.reduce((s, d) => s + d.dg, 0);
    const busiest = Math.max(0, ...slice.map((d) => d.dg));
    items.push({
      id: 'dg',
      text: `${big(sessions)} game nights, up to ${big(busiest)} a day`,
      warn: busiest > dgFreeCap(sim.built) ? `more than the free plan's ${dgFreeCap(sim.built)} a day` : undefined,
    });
  }
  if (sim.enabled.cg) {
    const readers = slice.reduce((s, d) => s + d.cg, 0);
    items.push({ id: 'cg', text: `${big(readers / n)} readers a day` });
  }
  return (
    <ul className="gg-ahead" aria-label="Coming this month">
      {items.map((it) => (
        <li key={it.id}>
          <span>{SITE[it.id].short}</span> {it.text}
          {it.warn && <em>: {it.warn}</em>}
        </li>
      ))}
    </ul>
  );
}

function DigPicker({ sim, value, onChange }: { sim: Sim; value: DigId | null; onChange: (d: DigId | null) => void }) {
  const builtNames = DIGS.filter((d) => sim.built[d.id]).map((d) => d.name.toLowerCase());
  if (sim.digging) {
    return (
      <p className="gg-fixed">
        <b>Digging:</b> {dig(sim.digging.id).name.toLowerCase()}, {sim.digging.left} {sim.digging.left === 1 ? 'evening' : 'evenings'} to go.
      </p>
    );
  }
  const open = canStart(sim);
  if (!open.length) return builtNames.length ? <p className="gg-fixed">Every dig is done.</p> : null;
  return (
    <fieldset className="gg-digs">
      <legend>
        <b>Start a dig?</b> <span>optional, one at a time</span>
      </legend>
      {builtNames.length > 0 && <p className="gg-built">Done: {builtNames.join(', ')}.</p>}
      <div className="gg-dig-list">
        {open.map((d) => (
          <label key={d.id} className={`gg-dig${value === d.id ? ' is-on' : ''}`}>
            <input type="checkbox" checked={value === d.id} onChange={() => onChange(value === d.id ? null : d.id)} />
            <span className="gg-dig-name">{d.name}</span>
            <span className="gg-dig-meta">
              {SITE[d.site].short} · {d.days === 1 ? 'an evening' : `${d.days} evenings`}
            </span>
            <span className="gg-dig-pitch">{d.pitch}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Bill({ name, t }: { name: string; t: Totals }) {
  const parts = SITE_IDS.filter((id) => t.pots[id]).map((id) => {
    const p = t.pots[id]!;
    return `${SITE[id].short} ${money(p.waterUsd + p.greenhouseUsd)}`;
  });
  return (
    <p className="gg-month-done">
      <b>{name}:</b> {t.wilted ? `${big(t.wilted)} went without` : 'everyone served'}, {money(t.usd)} ({parts.join(', ')}).
    </p>
  );
}

function End(props: {
  you: Totals;
  youEvenings: number;
  mine: Totals;
  plan: Totals;
  planEvenings: number;
  mineBarrel: number;
  enabled: Enabled;
  days: GameDay[];
  months: Month[];
  played: Played[];
  realDays: number;
  grown: boolean;
  goals: Goals;
  onGrow: () => void;
  onRestart: () => void;
}) {
  const { you, mine, plan, mineBarrel, months, days, grown, enabled, goals } = props;
  const stars = starsOf(you, props.youEvenings, goals);
  const won = stars.filter(Boolean).length;
  const n = months.length;
  const span = grown ? `${n} months, ${months.filter((m) => days[m.from].madeUp).length} of them made up` : `${n} months, ${props.realDays} days`;
  const rows: [string, Totals, number][] = [
    ['You', you, props.youEvenings],
    ['What I do now', mine, 0],
    ['Every dig, from day one', plan, props.planEvenings],
  ];
  const beatMe = you.wilted <= mine.wilted && you.usd < mine.usd;
  return (
    <section className="gg-end" aria-labelledby="gg-end-title">
      <p className="gg-stars" aria-label={`${won} of 3 stars`}>
        <span aria-hidden="true">{stars.map((st) => (st ? '★' : '☆')).join('')}</span> {RANK[won]}
      </p>
      <GoalRow goals={goals} t={you} evenings={props.youEvenings} final />
      <h2 id="gg-end-title">
        {you.wilted === 0 ? 'Everyone got served.' : `${big(you.wilted)} people got no water.`} {money(per1000(you.usd, you.people))} per 1,000 visits.
      </h2>
      <p className="gg-span">Totals over {span}.</p>
      <div className="gg-table-wrap">
        <table className="gg-table is-compare">
          <thead>
            <tr>
              <th scope="col" />
              <th scope="col">Served</th>
              <th scope="col">Wilted</th>
              <th scope="col">Spent</th>
              <th scope="col">A month</th>
              <th scope="col">Per 1,000</th>
              <th scope="col">Evenings</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, t, ev]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{big(t.green)}</td>
                <td className={t.wilted ? 'is-bad' : ''}>{big(t.wilted)}</td>
                <td>{money(t.usd)}</td>
                <td>{money(t.usd / n)}</td>
                <td>{money(per1000(t.usd, t.people))}</td>
                <td>{ev}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="gg-span">
        What I do now: no digs, the barrel that fits each month{enabled.dg ? ', Dungeon Garden on the free plan' : ''}. Every dig: all of them in order from the
        first day{enabled.dg ? ', and Dungeon Garden on $5 in months the free plan can’t carry' : ''}.
      </p>

      <h3 className="gg-sub">Your pots</h3>
      <div className="gg-table-wrap">
        <table className="gg-table">
          <thead>
            <tr>
              <th scope="col">Pot</th>
              <th scope="col">People</th>
              <th scope="col">Served</th>
              <th scope="col">Spent</th>
              <th scope="col">Per 1,000</th>
            </tr>
          </thead>
          <tbody>
            {SITE_IDS.filter((id) => you.pots[id]).map((id) => {
              const p = you.pots[id]!;
              const usd = p.waterUsd + p.greenhouseUsd;
              return (
                <tr key={id}>
                  <th scope="row">
                    {SITE[id].name}
                    {SITE[id].real ? '' : ' (example)'}
                  </th>
                  <td>{big(p.people)}</td>
                  <td className={p.wilted ? 'is-bad' : ''}>{pct(p.green, p.people)}</td>
                  <td>{money(usd)}</td>
                  <td>{money(per1000(usd, p.people))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {grown && (
        <>
          <h3 className="gg-sub">Your bill, month by month</h3>
          <div className="gg-table-wrap">
            <table className="gg-table">
              <thead>
                <tr>
                  <th scope="col">Month</th>
                  <th scope="col">People a day</th>
                  <th scope="col">Served</th>
                  {SITE_IDS.filter((id) => enabled[id] && id !== 'cg').map((id) => (
                    <th key={id} scope="col">
                      {SITE[id].short}
                    </th>
                  ))}
                  <th scope="col">Per 1,000</th>
                </tr>
              </thead>
              <tbody>
                {months.map((m) => {
                  const t = totalsOf(props.played, days, m.from, m.to);
                  const x = days[m.from].madeUp;
                  return (
                    <tr key={m.key}>
                      <th scope="row">
                        {m.name}
                        {x ? ` ×${x.toLocaleString('en-US')}` : ''}
                      </th>
                      <td>{big(t.people / (m.to - m.from))}</td>
                      <td className={t.wilted ? 'is-bad' : ''}>{pct(t.green, t.people)}</td>
                      {SITE_IDS.filter((id) => enabled[id] && id !== 'cg').map((id) => (
                        <td key={id}>{money((t.pots[id]?.waterUsd ?? 0) + (t.pots[id]?.greenhouseUsd ?? 0))}</td>
                      ))}
                      <td>{money(per1000(t.usd, t.people))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {!grown ? (
        <>
          <p>
            {beatMe ? 'You ran it cheaper than I do. ' : ''}
            {enabled.madtown &&
              `I haven't dug yet. madtown pays for the smallest barrel every month, and no month drank more than ${Math.max(1, Math.round(mineBarrel * 100))}% of it. The bigger bill is its greenhouse: Vercel charges for every open tab asking every 4 seconds whether anything changed. `}
            {enabled.dg && 'Dungeon Garden costs nothing at this size: its rooms sleep, so a quiet table isn’t billed. '}
            {enabled.cg && 'calebs.garden is files from a cache, so readers cost nothing at all.'}
          </p>
          <p>
            At this size, it&apos;s pocket money either way, and some digs cost more evenings than they save. The digs matter when it grows. What happens at ten
            times the people, then a hundred, a thousand, ten thousand? Those months are made up, and say so. The prices aren&apos;t.
          </p>
          <div className="gg-end-actions">
            <button type="button" className="button is-primary" onClick={props.onGrow}>
              Keep going: grow it to millions
            </button>
            <button type="button" className="gg-link" onClick={props.onRestart}>
              Play again
            </button>
          </div>
        </>
      ) : (
        <>
          {enabled.madtown && (
            <p>
              madtown breaks in order as it grows. First the barrel runs dry, so you buy a bigger one. Then no barrel is fast enough: every open tab asks the
              database 15 times a minute, and even the biggest plan answers 16,000 calls a second. Then the greenhouse turns into real money, because Vercel charges
              for every one of those calls too. The fixes: stop paying for tabs that are only waiting (the well), pay per request on a cheap plan (the move), and
              when one room can&apos;t hold everyone, give each neighbourhood its own.
            </p>
          )}
          {enabled.dg && (
            <p>
              Dungeon Garden&apos;s wall comes early and it isn&apos;t money: older tables hit the free plan&apos;s daily row limit at about 12 sessions a day,
              because every wake re-reads the whole ledger. Reading only the new lines takes that to about 240 a day, and $5 a month removes the cap. After that, a
              session costs fractions of a cent.
            </p>
          )}
          {enabled.cg && (
            <p>
              calebs.garden stayed free the whole way, because a reader only ever touches files in a cache. At a few hundred thousand readers a day a real CDN
              would start charging for bandwidth; the game doesn&apos;t count that.
            </p>
          )}
          <SplitBill played={props.played} days={days} months={months} you={you} mine={mine} plan={plan} />
          <p>
            That&apos;s the point of the garden: not the biggest plant, but the most people served for the least water.{' '}
            <a href="/notes/what-madtown-today-actually-costs">Read the madtown plan</a>.
          </p>
          <div className="gg-end-actions">
            <button type="button" className="button is-primary" onClick={props.onRestart}>
              Play again
            </button>
          </div>
        </>
      )}
    </section>
  );
}

const CHIP_IN = [1, 3, 5];
/** 1 in 10 up to 1 in 100,000, on a log slider. */
const oneIn = (v: number) => Math.round(10 ** (1 + (v / 100) * 4));

/**
 * The finale: the biggest bill is too much for one person, but it is tiny split across everyone it serves.
 * Uses people a day, not a month's visits, so someone who comes back every day still counts once.
 */
function SplitBill(props: { played: Played[]; days: GameDay[]; months: Month[]; you: Totals; mine: Totals; plan: Totals }) {
  const { played, days, months, you, mine, plan } = props;
  const [amount, setAmount] = useState(3);
  const [v, setV] = useState(50);
  const worst = months
    .map((m) => ({ m, t: totalsOf(played, days, m.from, m.to) }))
    .reduce((a, b) => (b.t.usd > a.t.usd ? b : a));
  const bill = worst.t.usd;
  const daily = worst.t.people / (worst.m.to - worst.m.from);
  if (bill < 1 || daily < 1) return null;
  const need = Math.ceil(bill / amount);
  const rate = oneIn(v);
  const backers = Math.floor(daily / rate);
  const raised = backers * amount;
  const covered = raised / bill;
  const n = months.length;
  const avgYou = you.usd / n;
  const avgMine = mine.usd / n;
  const avgPlan = plan.usd / n;
  const each = bill / daily;
  const eachText = each < 0.001 ? 'less than a tenth of a cent' : each < 0.01 ? `${+(each * 100).toFixed(2)}¢` : money(each);
  const needOf = (usd: number) => Math.ceil(usd / amount);
  return (
    <section className="gg-split" aria-labelledby="gg-split-title">
      <h3 className="gg-sub" id="gg-split-title">
        Who pays?
      </h3>
      <p className="gg-split-big">
        Your biggest month cost <b>{money(bill)}</b>. That&apos;s too much for one person to carry. But {big(daily)} people came on a normal day that month, and
        split across them it&apos;s <b>{eachText}</b> each.
      </p>
      <p>
        So it only takes a few. At{' '}
        <span className="gg-split-amounts" role="group" aria-label="Each person chips in">
          {CHIP_IN.map((a) => (
            <button key={a} type="button" className={`gg-split-amount${a === amount ? ' is-on' : ''}`} aria-pressed={a === amount} onClick={() => setAmount(a)}>
              ${a}
            </button>
          ))}
        </span>{' '}
        a month each, the bill needs <b>{fmt(need)}</b> people
        {need >= daily ? ', more than came, so this size needs bigger gifts or a smaller bill.' : <>, which is 1 in {fmt(daily / need)} of a day&apos;s visitors.</>}
      </p>
      <label className="gg-split-rate">
        <span>
          If 1 in <b>{fmt(rate)}</b> chips in
        </span>
        <input
          type="range"
          min={0}
          max={100}
          value={v}
          className="gl-range"
          aria-valuetext={`1 in ${fmt(rate)}`}
          onChange={(e) => setV(+e.target.value)}
        />
      </label>
      <div className="gg-split-bar" aria-hidden="true">
        <span className={covered >= 1 ? 'is-full' : ''} style={{ width: `${Math.min(100, covered * 100)}%` }} />
      </div>
      <p className="gg-split-out" role="status">
        {fmt(backers)} people, {money(raised)} a month:{' '}
        {covered >= 1 ? <b>the bill is paid{covered >= 2 ? `, ${fmt(covered)} times over` : ''}.</b> : <b>{Math.floor(covered * 100)}% of the bill.</b>}
      </p>
      {avgMine > avgYou * 1.2 ? (
        <p>
          Your digs matter here too. With no digs the average month is {money(avgMine)} and needs {fmt(needOf(avgMine))} people at ${amount}; yours is{' '}
          {money(avgYou)} and needs {fmt(needOf(avgYou))}. A cheaper garden asks less of fewer people.
        </p>
      ) : avgYou > avgPlan * 1.2 ? (
        <p>
          This is where the digs pay off. Your average month is {money(avgYou)} and needs {fmt(needOf(avgYou))} people at ${amount}. With every dig it&apos;s{' '}
          {money(avgPlan)} and needs {fmt(needOf(avgPlan))}. A cheaper garden asks less of fewer people.
        </p>
      ) : null}
      <p className="gg-span">
        This part is my theory, not a measurement: if a site serves enough people and the bill is out in the open, a small share will chip in. That&apos;s why the
        plan is to show madtown&apos;s real bill in public.
      </p>
    </section>
  );
}

const pct = (a: number, b: number) => (!b ? '–' : a > 0 && a / b < 0.01 ? '<1%' : `${Math.floor((a / b) * 100)}%`);
