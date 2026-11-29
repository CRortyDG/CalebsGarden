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
  dgFreeCap,
  growthMonths,
  monthsOf,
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

type Pause = { kind: 'month' } | { kind: 'dug'; id: DigId } | null;

export function GardenGame({ days: realDays }: { days: GameDay[] }) {
  const [days, setDays] = useState(realDays);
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
          : null;
  const grown = days.some((d) => d.madeUp);
  const realDaysCount = days.filter((d) => !d.madeUp).length;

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
        ctx.fillText(`${SITE[site].name.toUpperCase()}${SITE[site].real ? '' : ' (EXAMPLE)'}`, 8, top0 + 6);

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
          const leaves = Math.min(Math.max(1, Math.round(total / LEAF)), Math.max(8, Math.floor(room / 3)));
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
    setDays(realDays);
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
  const pick = m ? sim.picks[current] : undefined;
  const source: Source | null = !enabled.madtown ? null : sim.built.rooms ? 'well' : pick ? sourceOf(pick.water) : null;
  const tank =
    source && !pause && !over
      ? source === 'well'
        ? { label: sim.built.move ? 'no limit' : `${big(WELL_DAILY_VISITS)}/day`, fill: 1, title: 'madtown’s well' }
        : source === 'tap'
          ? { label: 'on tap', fill: 1, title: 'the tap never runs dry' }
          : sim.built.meter
            ? { label: big(sim.waterLeft), fill: sim.waterLeft / water(pick!.water).holds, title: 'visits of water left' }
            : { label: '?', fill: -1, title: 'no meter: you can’t see it' }
      : null;

  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const step = (box.width - 28) / Math.max(1, days.length - 1);
    const i = Math.round((e.clientX - box.left - 14) / step);
    if (i >= 0 && i < sim.played.length) setTip({ i, x: Math.max(100, Math.min(box.width - 100, 14 + i * step)) });
    else setTip(null);
  };

  if (!started) return <Intro days={days} enabled={enabled} setEnabled={setEnabled} onStart={begin} />;

  const t = sim.played[tip?.i ?? -1];
  const lastWhy = !pause && !over ? pots.map((id) => sim.played.at(-1)?.pots[id]?.why).filter((w): w is Why => !!w) : [];

  return (
    <div className="gg">
      <div className="gg-hud" aria-live="polite">
        <span>
          <b>{big(totals.green)}</b> served
        </span>
        <span className={totals.wilted ? 'is-bad' : ''}>
          <b>{big(totals.wilted)}</b> wilted
        </span>
        <span>
          <b>{money(totals.usd)}</b> spent
        </span>
        <span title="What 1,000 visits cost you so far. Lower is better.">
          <b>{money(per1000(totals.usd, totals.people))}</b> per 1,000 visits
        </span>
        <span title="Evenings of your own time spent digging">
          <b>{sim.evenings}</b> {sim.evenings === 1 ? 'evening' : 'evenings'} dug
        </span>
        {done > 0 && !over && <span className="gg-date">{dayName(days[done - 1].date)}</span>}
      </div>

      <div className="gg-status" hidden={over}>
        {enabled.madtown && (
          <span>
            <i style={{ background: source ? SOURCE_COLOR[source] : 'transparent' }} /> madtown water: {source ? SOURCE_NAME[source] : 'not picked'}
            {' · '}greenhouse: {sim.built.move ? 'Cloudflare, $5' : sim.built.settings ? 'Vercel, sprinklers off' : 'Vercel'}
          </span>
        )}
        {enabled.dg && (
          <span>
            <i style={{ background: pick?.dgPaid ? SOURCE_COLOR.paid : SOURCE_COLOR.rain }} /> Dungeon Garden: {pick ? (pick.dgPaid ? 'Workers Paid, $5' : 'free plan') : 'not picked'}
          </span>
        )}
        {sim.digging && (
          <span className="gg-digging">
            Digging: {dig(sim.digging.id).name.toLowerCase()}, {sim.digging.left} {sim.digging.left === 1 ? 'evening' : 'evenings'} left
          </span>
        )}
      </div>

      <div className="gg-bed">
        <canvas
          ref={canvasRef}
          className="gg-canvas"
          style={{ height: `clamp(${150 * pots.length + 40}px, ${18 * pots.length + 10}vw, ${180 * pots.length + 40}px)` }}
          role="img"
          aria-label={`A garden with ${pots.length} ${pots.length === 1 ? 'pot' : 'pots'} (${pots.map((p) => SITE[p].name).join(', ')}), one plant per day, ${done} of ${days.length} days grown. One leaf is ${LEAF} people.`}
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
        {tank && (
          <div className="gg-tank" title={tank.title} aria-label={`madtown water: ${tank.label}, ${tank.title}`}>
            {tank.fill >= 0 && <span className={`gg-tank-fill${source === 'well' ? ' is-well' : ''}`} style={{ height: `${tank.fill * 100}%` }} />}
            <span className="gg-tank-label">
              {tank.label}
              <small>{tank.title}</small>
            </span>
          </div>
        )}
      </div>

      {lastWhy.length > 0 && (
        <p className="gg-warn" role="status">
          Wilting: {lastWhy.map((w) => WHY[w]).join('; ')}.
        </p>
      )}

      <p className="gg-key">
        <span className="gg-leaf" aria-hidden="true" /> a leaf = {LEAF} people
        <span className="gg-leaf is-dry" aria-hidden="true" /> wilted = people the site couldn&apos;t serve
        <span className="gg-bud" aria-hidden="true" /> something happened
        <span className="gg-soil" aria-hidden="true" /> soil = where the water came from (tap a plant)
      </p>

      {pause?.kind === 'month' && m && (
        <section className="gg-pick" aria-labelledby="gg-pick-title">
          {lastMonth && <Bill name={lastMonth.name} t={totalsOf(sim.played, days, lastMonth.from, lastMonth.to)} />}
          <h2 id="gg-pick-title">
            {current === 0
              ? `It's ${m.name}. How will you keep it green?`
              : days[m.from].madeUp
                ? `Made up: ${m.name} at ${days[m.from].madeUp!.toLocaleString('en-US')} times today's traffic.`
                : `${m.name}'s bills are due. Keep everything, or switch?`}
          </h2>
          <MonthAhead days={days} m={m} sim={sim} />

          <DigPicker sim={sim} value={choice.dig} onChange={(d) => setChoice((c) => ({ ...c, dig: d }))} />

          {enabled.madtown && (
            <fieldset className="gg-choose">
              <legend>madtown.today&apos;s water</legend>
              {sim.built.rooms ? (
                <p className="gg-step">
                  The well: no barrel to buy.{' '}
                  {sim.built.move ? 'On the $5 plan it has no daily limit, and you pay a little per request.' : `The free plan refills it every day, up to about ${fmt(WELL_DAILY_VISITS)} visits.`}
                  {!sim.built.split && ` One room holds about ${big(ROOM_DAILY_LIMIT)} people a day.`}
                </p>
              ) : (
                <div className="gg-supplies">
                  {[CAN, TAP].map((o) => (
                    <label key={o.id} className={`gg-supply${choice.water === o.id ? ' is-on' : ''}`}>
                      <input type="radio" name="gg-water" checked={choice.water === o.id} onChange={() => setChoice((c) => ({ ...c, water: o.id }))} />
                      <span className="gg-supply-name">
                        <i style={{ background: SOURCE_COLOR[sourceOf(o.id)] }} /> {o.name}
                      </span>
                      <span className="gg-supply-pitch">{o.pitch}</span>
                      <span className="gg-supply-real">{o.real}</span>
                    </label>
                  ))}
                  <label className={`gg-supply${sourceOf(choice.water) === 'barrel' ? ' is-on' : ''}`}>
                    <input type="radio" name="gg-water" checked={sourceOf(choice.water) === 'barrel'} onChange={() => setChoice((c) => ({ ...c, water: barrel }))} />
                    <span className="gg-supply-name">
                      <i style={{ background: SOURCE_COLOR.barrel }} /> Rain barrel
                    </span>
                    <span className="gg-size">
                      Size{' '}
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
                    <span className="gg-supply-pitch">{water(barrel).pitch}</span>
                    <span className="gg-supply-real">
                      {water(barrel).real} It answers {fmt(water(barrel).perSecond)} calls a second, enough for about {big(dbDailyLimit(water(barrel).perSecond))} people a
                      day.
                    </span>
                  </label>
                </div>
              )}
            </fieldset>
          )}

          {enabled.dg && (
            <fieldset className="gg-choose">
              <legend>Dungeon Garden&apos;s plan</legend>
              <div className="gg-supplies">
                <label className={`gg-supply${!choice.dgPaid ? ' is-on' : ''}`}>
                  <input type="radio" name="gg-dg" checked={!choice.dgPaid} onChange={() => setChoice((c) => ({ ...c, dgPaid: false }))} />
                  <span className="gg-supply-name">
                    <i style={{ background: SOURCE_COLOR.rain }} /> Rain: the free plan
                  </span>
                  <span className="gg-supply-pitch">$0. Fits about {dgFreeCap(sim.built)} sessions a day, then the rest wilt until midnight UTC.</span>
                  <span className="gg-supply-real">
                    Cloudflare&apos;s free plan: 100,000 requests a day.{' '}
                    {sim.built.ledger
                      ? 'A session is about 412 of them.'
                      : 'Older tables run out of rows read first: each wake re-reads the whole ledger, about 395,000 rows a session at 20 nights in, against 5 million a day.'}
                  </span>
                </label>
                <label className={`gg-supply${choice.dgPaid ? ' is-on' : ''}`}>
                  <input type="radio" name="gg-dg" checked={choice.dgPaid} onChange={() => setChoice((c) => ({ ...c, dgPaid: true }))} />
                  <span className="gg-supply-name">
                    <i style={{ background: SOURCE_COLOR.paid }} /> Workers Paid
                  </span>
                  <span className="gg-supply-pitch">$5 a month, then fractions of a cent a session. No daily cap.</span>
                  <span className="gg-supply-real">10M requests and 1M room requests a month included, then $0.30 and $0.15 a million. Images past 10 GB at $0.015 a GB.</span>
                </label>
              </div>
            </fieldset>
          )}

          {enabled.cg && !enabled.madtown && !enabled.dg && <p className="gg-step">calebs.garden is files from a cache. There&apos;s nothing to pick.</p>}

          <button type="button" className="button is-primary gg-go" onClick={startMonth}>
            Start {m.name}
            {choice.dig ? `, and ${dig(choice.dig).name.toLowerCase()}` : ''}
          </button>
        </section>
      )}

      {pause?.kind === 'dug' && (
        <section className="gg-pick" aria-labelledby="gg-dug-title">
          <h2 id="gg-dug-title">{dig(pause.id).done}</h2>
          <p className="gg-step">Start the next dig now? People keep coming while you work, and each dig takes your evenings.</p>
          <div className="gg-supplies">
            {canStart(sim).map((d) => (
              <button key={d.id} type="button" className="gg-supply" onClick={() => afterDig(d.id)}>
                <span className="gg-supply-name">
                  {d.name} <small>{d.days === 1 ? 'an evening' : `${d.days} evenings`}</small>
                </span>
                <span className="gg-supply-pitch">{d.pitch}</span>
                <span className="gg-supply-real">{d.real}</span>
              </button>
            ))}
            <button type="button" className="gg-supply is-quiet" onClick={() => afterDig(null)}>
              <span className="gg-supply-name">Not now</span>
              <span className="gg-supply-pitch">Keep watering. You can start one when the next month begins.</span>
            </button>
          </div>
        </section>
      )}

      {!pause && !over && (
        <p className="gg-controls">
          {m?.name}
          {days[done]?.madeUp ? ' (made up)' : ''}.
          <button type="button" className="gg-link" onClick={() => setFast((f) => !f)}>
            {fast ? 'Slow down' : 'Faster'}
          </button>
        </p>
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
          onGrow={grow}
          onRestart={restart}
        />
      )}
    </div>
  );
}

function Intro(props: { days: GameDay[]; enabled: Enabled; setEnabled: (e: Enabled) => void; onStart: () => void }) {
  const { days, enabled, setEnabled } = props;
  const first = days[0];
  const last = days.at(-1)!;
  const count = on(enabled).length;
  return (
    <section className="gg gg-intro" aria-labelledby="gg-intro-title">
      <h2 id="gg-intro-title">What you&apos;re looking at</h2>
      <ol className="gg-explain">
        <li>
          <Icon kind="plant" />
          <p>
            <b>Each pot is one of my sites, and each plant is one day.</b> A leaf is {LEAF} people who used it that day. Busy days grow tall plants.
          </p>
        </li>
        <li>
          <Icon kind="drop" />
          <p>
            <b>Every visit drinks water:</b> what it costs to serve. Some water falls free, like rain. Some you pay for. Run out and leaves wilt: those are people
            the site couldn&apos;t serve.
          </p>
        </li>
        <li>
          <Icon kind="house" />
          <p>
            <b>madtown also lives in a greenhouse:</b> Vercel, where its pages run. It has a $20 minimum and charges more the busier it gets.
          </p>
        </li>
        <li>
          <Icon kind="spade" />
          <p>
            <b>You can dig.</b> The digs are the real fixes I&apos;ve planned. Each takes evenings of work while people keep coming, so ask whether the saving is
            worth your evenings.
          </p>
        </li>
      </ol>

      <fieldset className="gg-pots">
        <legend>Which pots are in your garden?</legend>
        {(Object.keys(SITE) as SiteId[]).map((id) => (
          <label key={id} className={`gg-pot${enabled[id] ? ' is-on' : ''}`}>
            <input
              type="checkbox"
              checked={enabled[id]}
              disabled={enabled[id] && count === 1}
              onChange={() => setEnabled({ ...enabled, [id]: !enabled[id] })}
            />
            <span>
              <b>{SITE[id].name}</b>
              {SITE[id].real ? <em className="is-real">real counts</em> : <em>example traffic</em>}
              <small>{SITE[id].what}</small>
            </span>
          </label>
        ))}
      </fieldset>

      <p className="gg-goal">
        <b>The goal:</b> keep everyone served for as little money, and as few evenings, as you can. You&apos;ll play {days.length} days, {shortDate(first.date)}{' '}
        to {shortDate(last.date)}, in about two minutes. Each month you pick how to pay and maybe start a dig; then the days play themselves. After that, you can
        grow it to millions.
      </p>
      <button type="button" className="button is-primary" onClick={props.onStart}>
        Start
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
  const lines: string[] = [];
  if (sim.enabled.madtown) {
    const visits = slice.reduce((s, d) => s + d.madtown, 0);
    let line = `madtown: about ${big(visits / n)} people a day, ${big(visits)} visits this month.`;
    if (!sim.built.rooms && days[m.from].madeUp) {
      const fits = BARRELS.find((b) => b.holds >= visits);
      line += fits ? ` The smallest barrel that holds it is the ${fits.size} one.` : ' No barrel holds that much.';
      if (dbDailyLimit(BARRELS.at(-1)!.perSecond) < visits / n) line += ' And no database answers that many calls a second at the 4-second poll.';
    }
    lines.push(line);
  }
  if (sim.enabled.dg) {
    const sessions = slice.reduce((s, d) => s + d.dg, 0);
    const busiest = Math.max(0, ...slice.map((d) => d.dg));
    let line = `Dungeon Garden: ${big(sessions)} sessions, ${big(busiest)} on the busiest day.`;
    if (busiest > dgFreeCap(sim.built)) line += ` More than the free plan's ${dgFreeCap(sim.built)} a day.`;
    lines.push(line);
  }
  if (sim.enabled.cg && days[m.from].madeUp) {
    const readers = slice.reduce((s, d) => s + d.cg, 0);
    lines.push(`calebs.garden: ${big(readers / n)} readers a day, all from the cache.`);
  }
  if (!lines.length) return null;
  return (
    <ul className="gg-ahead">
      {lines.map((l) => (
        <li key={l}>{l}</li>
      ))}
    </ul>
  );
}

function DigPicker({ sim, value, onChange }: { sim: Sim; value: DigId | null; onChange: (d: DigId | null) => void }) {
  if (sim.digging) {
    return (
      <p className="gg-step">
        Still digging: {dig(sim.digging.id).name.toLowerCase()}, {sim.digging.left} {sim.digging.left === 1 ? 'evening' : 'evenings'} left.
      </p>
    );
  }
  const open = canStart(sim);
  if (!open.length) return null;
  const builtNames = DIGS.filter((d) => sim.built[d.id]).map((d) => d.name.toLowerCase());
  return (
    <fieldset className="gg-digs">
      <legend>
        Start a dig this month? <span>Optional. One at a time. Each takes your evenings.</span>
      </legend>
      {builtNames.length > 0 && <p className="gg-built">Done: {builtNames.join(', ')}.</p>}
      <div className="gg-dig-list">
        {open.map((d) => (
          <label key={d.id} className={`gg-dig${value === d.id ? ' is-on' : ''}`}>
            <input type="checkbox" checked={value === d.id} onChange={() => onChange(value === d.id ? null : d.id)} />
            <span className="gg-dig-name">
              {d.name} <small>{d.days === 1 ? 'an evening' : `${d.days} evenings`}</small>
            </span>
            <span className="gg-dig-for">{SITE[d.site].name}</span>
            <span className="gg-dig-pitch">{d.pitch}</span>
            <span className="gg-supply-real">{d.real}</span>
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
      {name}: {big(t.green)} served{t.wilted ? `, ${big(t.wilted)} wilted` : ''}. {parts.join(', ')}. That&apos;s <b>{money(per1000(t.usd, t.people))}</b> per 1,000
      visits.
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
  onGrow: () => void;
  onRestart: () => void;
}) {
  const { you, mine, plan, mineBarrel, months, days, grown, enabled } = props;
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

const pct = (a: number, b: number) => (!b ? '–' : a > 0 && a / b < 0.01 ? '<1%' : `${Math.floor((a / b) * 100)}%`);
