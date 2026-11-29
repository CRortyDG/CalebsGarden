'use client';

// Keep it green: a small game played on madtown.today's real visitor counts. Each day grows one
// plant with a leaf for every LEAF people who visited. Every visit drinks water (the database)
// and the site lives in a greenhouse (where it's hosted); both cost money. Each month you pick
// how to pay for the water, and you can dig: the real fixes from madtown's migration plan, which
// take days of work while visitors keep arriving. Run dry and leaves wilt. At the end it shows
// what I actually do, and what the plan would have cost.

import './garden-game.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { seededRandom, seedFrom } from '@/overgrowth/vines';
import { BARRELS, CAN, DIGS, ROOM_DAILY_LIMIT, TAP, WELL_DAILY_VISITS, barrelFor, dbDailyLimit, dig, per1000, water, type DigId, type WaterId } from './economy';
import {
  autoplay,
  growthMonths,
  canStart,
  monthsOf,
  mostOfBarrel,
  newSim,
  playDay,
  startDig,
  sourceOf,
  totalsOf,
  type GameDay,
  type Month,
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

const SOURCE_COLOR: Record<Source, string> = { can: '#c9b27a', tap: '#d98a5b', barrel: '#5f95a4', well: '#8fd0e0' };
const SOURCE_NAME: Record<Source, string> = { can: 'watering can', tap: 'garden tap', barrel: 'rain barrel', well: 'the well' };
const WHY: Record<Why, string> = {
  dry: 'the water ran out for the month',
  slow: 'the database can’t answer that many calls a second',
  freeWell: 'the free plan’s well only gives 100,000 requests a day',
  room: 'one room can’t hold that many people',
};

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const money = (n: number) => (n > 0 && n < 0.1 ? `$${n.toFixed(3)}` : n < 100 ? `$${n.toFixed(2)}` : n >= 1e6 ? `$${+(n / 1e6).toFixed(2)} million` : `$${fmt(n)}`);
const big = (n: number) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)} million` : fmt(n));
const dayName = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
const shortDate = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

type Pause = { kind: 'month' } | { kind: 'dug'; id: DigId } | null;

export function GardenGame({ days: realDays }: { days: GameDay[]; real?: string }) {
  const [days, setDays] = useState(realDays);
  const months = useMemo(() => monthsOf(days), [days]);
  const [started, setStarted] = useState(false);
  const [sim, setSim] = useState<Sim>(newSim);
  const [ack, setAck] = useState(-1); // last finished-dig day the player has seen
  const [nextDig, setNextDig] = useState<DigId | null>(null);
  const [barrel, setBarrel] = useState(BARRELS[0].id);
  const [fast, setFast] = useState(false);
  const [tip, setTip] = useState<{ i: number; x: number } | null>(null);
  const [note, setNote] = useState<{ i: number; text: string } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const growRef = useRef(1);

  const done = sim.played.length;
  const over = done >= days.length;
  const monthAt = (i: number) => months.findIndex((m) => i >= m.from && i < m.to);
  const current = over ? months.length : monthAt(done);
  const lastFinished = sim.played.at(-1)?.finished;
  const pause: Pause = !started || over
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

  // draw the bed: one plant per day played, the newest growing in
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
      const ground = h - 26;
      const pad = 14;
      const step = (w - pad * 2) / Math.max(1, days.length - 1);
      // a log scale, so the made-up busy month fits beside the real one
      const busy = days.some((d) => d.madeUp);
      const tallest = Math.max(...days.map((d) => d.visitors), 1);
      const height = (v: number) => (busy ? Math.log10(1 + v) / Math.log10(1 + tallest) : v / tallest);
      const room = ground - 34;

      // soil, and the month lines
      ctx.fillStyle = '#1a120b';
      ctx.fillRect(0, ground, w, h - ground);
      ctx.font = '500 10px ui-monospace, monospace';
      ctx.textBaseline = 'top';
      for (const m of months) {
        const x = pad + m.from * step - step / 2;
        if (m.from > 0) {
          ctx.strokeStyle = 'rgba(184, 201, 168, 0.18)';
          ctx.setLineDash([3, 4]);
          ctx.beginPath();
          ctx.moveTo(x, 8);
          ctx.lineTo(x, ground);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.fillStyle = days[m.from].madeUp ? '#f0b35c' : '#8fa283';
        const x10 = days[m.from].madeUp;
        ctx.fillText((x10 ? `${m.name.slice(0, 3)} x${x10.toLocaleString('en-US')}` : m.name).toUpperCase(), Math.max(4, x + 4), ground + 10);
      }

      for (let i = 0; i < played.length; i++) {
        const d = days[i];
        const r = played[i];
        const R = seededRandom(seedFrom(d.date));
        const grow = i === played.length - 1 && !reduce ? Math.min(1, growRef.current) : 1;
        const x = pad + i * step;

        // where the water came from, as a strip of soil under the plant
        ctx.fillStyle = SOURCE_COLOR[r.source];
        ctx.globalAlpha = 0.75;
        ctx.fillRect(x - step / 2, ground, step + 0.5, 4);
        ctx.globalAlpha = 1;

        const top = ground - Math.max(8, height(d.visitors) * room) * grow;
        const lean = (R() - 0.5) * 6;
        const dryAll = r.green < r.wilted;
        ctx.strokeStyle = dryAll ? '#6b5434' : '#3f6a30';
        ctx.lineWidth = Math.max(1.2, Math.min(2.6, step * 0.22));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, ground);
        const droop = r.wilted > 0 ? Math.min(14, step * 0.9) : 0;
        ctx.quadraticCurveTo(x + lean, (ground + top) / 2, x + lean + droop * 0.6, top + droop * 0.5);
        ctx.stroke();

        // leaves: green ones from the bottom up, wilted ones at the top. Busy days cap the
        // leaves drawn, so a leaf there stands for more people; the share stays true.
        const leavesReal = Math.max(1, Math.round(d.visitors / LEAF));
        const leaves = Math.min(leavesReal, 80);
        const greenLeaves = Math.round((r.green / Math.max(1, d.visitors)) * leaves);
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
        // a bud on days something happened; a little spade where a dig finished
        if ((d.event || r.finished) && grow === 1) {
          ctx.fillStyle = r.finished ? '#8fd0e0' : '#f0b35c';
          ctx.beginPath();
          ctx.arc(x + lean + droop * 0.6, top - 4, Math.max(2.2, Math.min(4, step * 0.3)), 0, Math.PI * 2);
          ctx.fill();
        }
      }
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
  }, [sim.played, days, months, fast, started]);

  const totals = totalsOf(sim.played, days);
  const lastMonth = current > 0 && pause?.kind === 'month' ? months[current - 1] : null;

  // what I actually do (the barrel, no digs), and the whole plan started on day one, over the same days
  const mine = useMemo(() => autoplay(days, months), [days, months]);
  const plan = useMemo(() => autoplay(days, months, ['settings', 'rooms', 'move', 'split']), [days, months]);

  const begin = () => {
    setStarted(true);
    setNote(null);
  };
  const startMonth = (pick: WaterId) => {
    setNote(null);
    setSim((s) => {
      let next = { ...s, picks: [...s.picks, pick] };
      if (nextDig && canStart(next).some((d) => d.id === nextDig)) next = startDig(next, nextDig);
      return next;
    });
    setNextDig(null);
  };
  const afterDig = (id: DigId | null) => {
    setAck(done - 1);
    setNote(null);
    if (id) setSim((s) => startDig(s, id));
  };
  const restart = () => {
    setDays(realDays);
    setSim(newSim());
    setAck(-1);
    setNextDig(null);
    setBarrel(BARRELS[0].id);
    setNote(null);
  };
  const grow = () => {
    setNote(null);
    setDays((d) => [...d, ...growthMonths(d)]);
  };

  const m = current < months.length ? months[current] : null;
  const pick = m ? sim.picks[current] : undefined;
  const source: Source | null = sim.built.rooms ? 'well' : pick ? sourceOf(pick) : null;
  const tank =
    source && !pause && !over
      ? source === 'well'
        ? { label: sim.built.move ? 'no limit' : `${big(WELL_DAILY_VISITS)}/day`, fill: 1, title: 'the well' }
        : source === 'tap'
          ? { label: 'on tap', fill: 1, title: 'the tap never runs dry' }
          : sim.built.meter
            ? { label: big(sim.waterLeft), fill: sim.waterLeft / water(pick!).holds, title: 'visits of water left' }
            : { label: '?', fill: -1, title: 'no meter: you can’t see it' }
      : null;

  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const step = (box.width - 28) / Math.max(1, days.length - 1);
    const i = Math.round((e.clientX - box.left - 14) / step);
    if (i >= 0 && i < sim.played.length) setTip({ i, x: Math.max(80, Math.min(box.width - 80, 14 + i * step)) });
    else setTip(null);
  };

  if (!started) return <Intro days={days} onStart={begin} />;

  const t = sim.played[tip?.i ?? -1];

  return (
    <div className="gg">
      <div className="gg-hud" aria-live="polite">
        <span>
          <b>{fmt(totals.green)}</b> served
        </span>
        <span className={totals.wilted ? 'is-bad' : ''}>
          <b>{fmt(totals.wilted)}</b> wilted
        </span>
        <span>
          <b>{money(totals.usd)}</b> spent
        </span>
        <span title="What 1,000 visits cost you so far. Lower is better.">
          <b>{money(per1000(totals.usd, totals.visits))}</b> per 1,000 visits
        </span>
        {done > 0 && !over && <span className="gg-date">{dayName(days[done - 1].date)}</span>}
      </div>

      <div className="gg-status" hidden={over}>
        <span>
          <i style={{ background: source ? SOURCE_COLOR[source] : 'transparent' }} /> Water: {source ? SOURCE_NAME[source] : 'not picked'}
        </span>
        <span>Greenhouse: {sim.built.move ? 'Cloudflare, $5' : sim.built.settings ? 'Vercel, sprinklers off' : 'Vercel'}</span>
        {sim.digging && (
          <span className="gg-digging">
            Digging: {dig(sim.digging.id).name.toLowerCase()}, {sim.digging.left} {sim.digging.left === 1 ? 'day' : 'days'} left
          </span>
        )}
      </div>

      <div className="gg-bed">
        <canvas
          ref={canvasRef}
          className="gg-canvas"
          role="img"
          aria-label={`A garden bed with one plant for each day of madtown.today, ${done} of ${days.length} days grown. One leaf is ${LEAF} people.`}
          onPointerMove={onMove}
          onPointerLeave={() => setTip(null)}
          onPointerDown={onMove}
        />
        {tip && t && (
          <div className="gg-tip" style={{ left: tip.x }}>
            <b>{dayName(days[tip.i].date)}</b>
            <span>{big(days[tip.i].visitors)} people{days[tip.i].madeUp ? ' (made up)' : ''}</span>
            {t.wilted > 0 ? <span className="is-bad">{big(t.wilted)} got no water: {WHY[t.why ?? 'dry']}</span> : <span>all watered</span>}
            <span>
              from the {SOURCE_NAME[t.source]}, {money(t.waterUsd + t.greenhouseUsd)} that day
            </span>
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
          <div className="gg-tank" title={tank.title} aria-label={`Water: ${tank.label}, ${tank.title}`}>
            {tank.fill >= 0 && <span className={`gg-tank-fill${source === 'well' ? ' is-well' : ''}`} style={{ height: `${tank.fill * 100}%` }} />}
            <span className="gg-tank-label">
              {tank.label}
              <small>{tank.title}</small>
            </span>
          </div>
        )}
      </div>

      {!pause && !over && sim.played.at(-1)?.why && (
        <p className="gg-warn" role="status">
          Wilting: {WHY[sim.played.at(-1)!.why!]}.
        </p>
      )}

      <p className="gg-key">
        <span className="gg-leaf" aria-hidden="true" /> a leaf = {LEAF} people who visited
        <span className="gg-leaf is-dry" aria-hidden="true" /> wilted = people the site couldn&apos;t serve
        <span className="gg-bud" aria-hidden="true" /> something happened
        <span className="gg-soil" aria-hidden="true" /> soil colour = where the water came from (tap a plant)
      </p>

      {pause?.kind === 'month' && m && (
        <section className="gg-pick" aria-labelledby="gg-pick-title">
          {lastMonth && <Bill name={lastMonth.name} t={totalsOf(sim.played, days, lastMonth.from, lastMonth.to)} />}
          <h2 id="gg-pick-title">
            {current === 0
              ? `It's ${m.name}. How will you water madtown.today?`
              : days[m.from].madeUp
                ? `Made up: ${m.name} at ${days[m.from].madeUp!.toLocaleString('en-US')} times today's traffic.`
                : `${m.name}'s bill is due. Keep it, or switch?`}
          </h2>
          <MonthAhead days={days} m={m} />

          <DigPicker sim={sim} value={nextDig} onChange={setNextDig} />

          {sim.built.rooms ? (
            <div className="gg-supplies">
              <button type="button" className="gg-supply" onClick={() => startMonth(BARRELS[0].id)}>
                <span className="gg-supply-name">Draw from the well</span>
                <span className="gg-supply-pitch">
                  No barrel to buy. {sim.built.move ? 'On the $5 plan it has no daily limit, and you pay a little per request.' : `The free plan refills it every day, up to about ${fmt(WELL_DAILY_VISITS)} visits.`}
                  {!sim.built.split && ` One room holds about ${big(ROOM_DAILY_LIMIT)} people a day.`}
                </span>
                <span className="gg-supply-real">Start {m.name}</span>
              </button>
            </div>
          ) : (
            <>
              <p className="gg-step">{nextDig ? 'Then pick the water, and the month starts:' : 'Pick the water, and the month starts:'}</p>
              <div className="gg-supplies">
                {[CAN, TAP].map((o) => (
                  <button key={o.id} type="button" className="gg-supply" onClick={() => startMonth(o.id)}>
                    <span className="gg-supply-name">
                      <i style={{ background: SOURCE_COLOR[sourceOf(o.id)] }} /> {o.name}
                    </span>
                    <span className="gg-supply-pitch">{o.pitch}</span>
                    <span className="gg-supply-real">{o.real}</span>
                  </button>
                ))}
                <div className="gg-supply is-barrel">
                  <span className="gg-supply-name">
                    <i style={{ background: SOURCE_COLOR.barrel }} /> Rain barrel
                  </span>
                  <label className="gg-size">
                    Size{' '}
                    <select value={barrel} onChange={(e) => setBarrel(e.target.value)}>
                      {BARRELS.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.size}, ${b.flat.toLocaleString('en-US')} a month
                        </option>
                      ))}
                    </select>
                  </label>
                  <span className="gg-supply-pitch">{water(barrel).pitch}</span>
                  <span className="gg-supply-real">
                    {water(barrel).real} It answers {fmt(water(barrel).perSecond)} calls a second, enough for about {big(dbDailyLimit(water(barrel).perSecond))} people a day.
                  </span>
                  <button type="button" className="button is-primary gg-use" onClick={() => startMonth(barrel)}>
                    Use this barrel
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {pause?.kind === 'dug' && (
        <section className="gg-pick" aria-labelledby="gg-dug-title">
          <h2 id="gg-dug-title">{dig(pause.id).done}</h2>
          <p className="gg-step">Start the next dig now? Visitors keep coming while you work.</p>
          <div className="gg-supplies">
            {canStart(sim).map((d) => (
              <button key={d.id} type="button" className="gg-supply" onClick={() => afterDig(d.id)}>
                <span className="gg-supply-name">{d.name}</span>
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
          {m?.name}, {SOURCE_NAME[source ?? 'barrel']}.
          <button type="button" className="gg-link" onClick={() => setFast((f) => !f)}>
            {fast ? 'Slow down' : 'Faster'}
          </button>
        </p>
      )}

      {over && (
        <End
          you={totals}
          mine={totalsOf(mine.played, days)}
          plan={totalsOf(plan.played, days)}
          mineBarrel={mostOfBarrel(mine, days, months)}
          days={days}
          months={months}
          played={sim.played}
          realDays={realDaysCount}
          grown={grown}
          onGrow={grow}
          onRestart={restart}
        />
      )}

      <NextDoor />
    </div>
  );
}

function Intro({ days, onStart }: { days: GameDay[]; onStart: () => void }) {
  const first = days[0];
  const last = days.at(-1)!;
  return (
    <section className="gg gg-intro" aria-labelledby="gg-intro-title">
      <h2 id="gg-intro-title">What you&apos;re looking at</h2>
      <ol className="gg-explain">
        <li>
          <Icon kind="plant" />
          <p>
            <b>Each plant is one real day</b> of madtown.today, my little Madison puzzle site. A leaf is {LEAF} people who visited that day. Busy days grow
            tall plants.
          </p>
        </li>
        <li>
          <Icon kind="drop" />
          <p>
            <b>Every visit drinks water.</b> The water is the database the site needs to answer anyone, and it costs money. Run out and leaves wilt: those
            are people the site couldn&apos;t serve.
          </p>
        </li>
        <li>
          <Icon kind="house" />
          <p>
            <b>The garden lives in a greenhouse:</b> Vercel, where the site runs. It has a $20 minimum and charges more the busier the garden gets.
          </p>
        </li>
        <li>
          <Icon kind="spade" />
          <p>
            <b>You can dig.</b> The digs are the real fixes I&apos;ve planned for madtown, a few borrowed from Dungeon Garden. Each takes days of work while
            visitors keep coming.
          </p>
        </li>
      </ol>
      <p className="gg-goal">
        <b>The goal:</b> serve everyone for as little money as you can. You&apos;ll play {days.length} real days, {shortDate(first.date)} to{' '}
        {shortDate(last.date)}, in about two minutes. Each month you pick the water and maybe start a dig; then the days play themselves. After that, you can grow it to millions.
      </p>
      <button type="button" className="button is-primary" onClick={onStart}>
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

function DigPicker({ sim, value, onChange }: { sim: Sim; value: DigId | null; onChange: (d: DigId | null) => void }) {
  if (sim.digging) {
    return (
      <p className="gg-step">
        Still digging: {dig(sim.digging.id).name.toLowerCase()}, {sim.digging.left} {sim.digging.left === 1 ? 'day' : 'days'} left.
      </p>
    );
  }
  const open = canStart(sim);
  if (!open.length) return null;
  const builtNames = DIGS.filter((d) => sim.built[d.id]).map((d) => d.name.toLowerCase());
  return (
    <fieldset className="gg-digs">
      <legend>
        Start a dig this month? <span>Optional. One at a time.</span>
      </legend>
      {builtNames.length > 0 && <p className="gg-built">Done: {builtNames.join(', ')}.</p>}
      <div className="gg-dig-list">
        {open.map((d) => (
          <label key={d.id} className={`gg-dig${value === d.id ? ' is-on' : ''}`}>
            <input type="checkbox" checked={value === d.id} onChange={() => onChange(value === d.id ? null : d.id)} />
            <span className="gg-dig-name">
              {d.name} <small>{d.days === 1 ? 'an evening' : `${d.days} days`}</small>
            </span>
            <span className="gg-dig-pitch">{d.pitch}</span>
            <span className="gg-supply-real">{d.real}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Bill({ name, t }: { name: string; t: Totals }) {
  return (
    <p className="gg-month-done">
      {name}: {fmt(t.green)} served{t.wilted ? `, ${fmt(t.wilted)} wilted` : ''}. Water {money(t.waterUsd)}, greenhouse {money(t.greenhouseUsd)}, so{' '}
      <b>{money(per1000(t.usd, t.visits))}</b> per 1,000 visits.
    </p>
  );
}

function MonthAhead({ days, m }: { days: GameDay[]; m: Month }) {
  let visits = 0;
  for (let i = m.from; i < m.to; i++) visits += days[i].visitors;
  const perDay = visits / (m.to - m.from);
  if (!days[m.from].madeUp) return null;
  const fits = barrelFor(visits);
  const fitsAll = BARRELS.some((b) => b.holds >= visits);
  const fast = dbDailyLimit(fits.perSecond) >= perDay * 1.0;
  return (
    <p className="gg-ahead">
      Coming: about <b>{big(perDay)} people a day</b>, {big(visits)} visits this month.{' '}
      {fitsAll ? `The smallest barrel that holds it is the ${fits.size} one, $${fits.flat.toLocaleString('en-US')}.` : 'No barrel holds that much.'}{' '}
      {!fast && 'And no database answers that many calls a second, at the 4-second poll.'}
    </p>
  );
}

function End(props: {
  you: Totals;
  mine: Totals;
  plan: Totals;
  mineBarrel: number;
  days: GameDay[];
  months: Month[];
  played: Played[];
  realDays: number;
  grown: boolean;
  onGrow: () => void;
  onRestart: () => void;
}) {
  const { you, mine, plan, mineBarrel, months, days, grown } = props;
  const n = months.length;
  const span = grown ? `${n} months, ${months.filter((m) => days[m.from].madeUp).length} of them made up` : `${n} real months, ${props.realDays} days`;
  const rows: [string, Totals][] = [
    ['You', you],
    ['What I do now: the barrel that fits, no digs', mine],
    ['The plan, started on day one', plan],
  ];
  const beatMe = you.wilted <= mine.wilted && you.usd < mine.usd;
  return (
    <section className="gg-end" aria-labelledby="gg-end-title">
      <h2 id="gg-end-title">
        {you.wilted === 0 ? 'Everyone got watered.' : `${big(you.wilted)} people got no water.`} {money(per1000(you.usd, you.visits))} per 1,000 visits.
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
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, t]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{big(t.green)}</td>
                <td className={t.wilted ? 'is-bad' : ''}>{big(t.wilted)}</td>
                <td>{money(t.usd)}</td>
                <td>{money(t.usd / n)}</td>
                <td>{money(per1000(t.usd, t.visits))}</td>
              </tr>
            ))}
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
                  <th scope="col">Water</th>
                  <th scope="col">Greenhouse</th>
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
                      <td>{big(t.visits / (m.to - m.from))}</td>
                      <td className={t.wilted ? 'is-bad' : ''}>{Math.floor((t.green / Math.max(1, t.visits)) * 100)}%</td>
                      <td>{money(t.waterUsd)}</td>
                      <td>{money(t.greenhouseUsd)}</td>
                      <td>{money(per1000(t.usd, t.visits))}</td>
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
            {beatMe ? 'You ran it cheaper than I do. ' : ''}I haven&apos;t dug yet. I pay for the smallest barrel every month, and no month drank more than{' '}
            {Math.max(1, Math.round(mineBarrel * 100))}% of it, so most of that $15 buys water nobody drinks. The bigger bill is the greenhouse: Vercel grows with
            every open tab, because each one asks the database whether anything changed every 4 seconds. Together that&apos;s about $45 a month.
          </p>
          <p>
            At this size, it&apos;s pocket money either way. The digs matter when it grows. What happens at ten times the people, then a hundred, a thousand, ten
            thousand? Those months are made up, and say so. The prices aren&apos;t.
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
          <p>
            Things break in order as it grows. First the barrel runs dry, so you buy a bigger one. Then no barrel is fast enough: every open tab asks the
            database 15 times a minute, and even the biggest plan answers only 16,000 calls a second. Then the greenhouse bill turns into real money, because
            Vercel charges for every one of those calls too.
          </p>
          <p>
            The fixes are the same ones at every size: stop paying for tabs that are only waiting (the well), pay per request on a cheap plan (the move), and
            when one room can&apos;t hold everyone, give each neighbourhood its own. That&apos;s how ten thousand times the people can cost less per visit than today.{' '}
            <a href="/notes/what-madtown-today-actually-costs">Read the plan</a>.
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

function NextDoor() {
  return (
    <aside className="gg-next" aria-labelledby="gg-next-title">
      <h3 id="gg-next-title">Next door: Dungeon Garden</h3>
      <p>
        My D&amp;D table app has the same kind of live room, but it was built on Cloudflare from the start. Each campaign is a room that sleeps when nobody is
        playing, so a quiet week costs nothing. A game night is a few hundred requests out of the free plan&apos;s 100,000 a day, and the bill is $0. It also shows
        every DM a meter of what their table would cost if the free plan ran out. Two of the digs here, the meter and the well, are its ideas.
      </p>
    </aside>
  );
}
