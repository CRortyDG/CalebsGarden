'use client';

// Keep it green: a small game played on madtown.today's real visitor counts. Each day grows
// one plant with a leaf for every LEAF people who visited; each month you pick how to pay for
// the water (the database every visit drinks from). Run dry and the rest of the month's
// leaves wilt. At the end it shows what I actually do, and what it costs.

import './garden-game.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { seededRandom, seedFrom } from '@/overgrowth/vines';
import { SUPPLIES, supply, type SupplyId } from './supplies';

/** One leaf is this many people. */
export const LEAF = 10;
const DAY_MS = 190;

export interface GameDay {
  date: string;
  visitors: number;
  /** A few words on what happened that day, if anything. */
  event?: string;
}

interface Played {
  green: number;
  wilted: number;
  usd: number;
  /** water left after this day, in visits */
  left: number;
}

interface Month {
  key: string;
  name: string;
  from: number;
  to: number; // exclusive
}

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const money = (n: number) => (n < 10 ? `$${n.toFixed(2)}` : `$${fmt(n)}`);
const monthName = (key: string) => new Date(`${key}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
const dayName = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

/** Billing months; a stub of fewer than 7 days at the start is folded into the next month. */
function monthsOf(days: GameDay[]): Month[] {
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

export function GardenGame({ days, real }: { days: GameDay[]; real: SupplyId }) {
  const months = useMemo(() => monthsOf(days), [days]);
  const [picks, setPicks] = useState<SupplyId[]>([]);
  const [played, setPlayed] = useState<Played[]>([]);
  const [fast, setFast] = useState(false);
  const [tip, setTip] = useState<{ i: number; x: number } | null>(null);
  const [note, setNote] = useState<{ i: number; text: string } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const growRef = useRef(1);

  const done = played.length;
  const monthOf = (i: number) => months.findIndex((m) => i >= m.from && i < m.to);
  const current = done < days.length ? monthOf(done) : months.length;
  const choosing = current < months.length && picks.length === current;
  const over = done >= days.length;

  // play the next day whenever this month's water has been chosen
  useEffect(() => {
    if (over || choosing) return;
    const t = setTimeout(
      () => {
        setPlayed((p) => {
          const i = p.length;
          const m = monthOf(i);
          const s = supply(picks[m]);
          const fresh = i === months[m].from;
          const water = fresh ? s.holds : p[i - 1].left;
          const v = days[i].visitors;
          const green = Math.min(v, water);
          const usd = (fresh ? s.flat : 0) + v * s.perVisit;
          return [...p, { green, wilted: v - green, usd, left: water - green }];
        });
        const e = days[done].event;
        if (e) setNote({ i: done, text: e });
        growRef.current = 0;
      },
      fast ? 40 : DAY_MS,
    );
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, choosing, over, fast]);

  // draw the bed: one plant per day played, the newest growing in
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    const draw = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(w * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const ground = h - 26;
      const pad = 14;
      const step = (w - pad * 2) / Math.max(1, days.length - 1);
      const tallest = Math.max(...days.map((d) => d.visitors), 1);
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
        ctx.fillStyle = '#8fa283';
        ctx.fillText(m.name.toUpperCase(), Math.max(4, x + 4), ground + 8);
      }

      for (let i = 0; i < played.length; i++) {
        const d = days[i];
        const r = played[i];
        const R = seededRandom(seedFrom(d.date));
        const grow = i === played.length - 1 && !reduce ? Math.min(1, growRef.current) : 1;
        const x = pad + i * step;
        const top = ground - Math.max(8, (d.visitors / tallest) * room) * grow;
        const lean = (R() - 0.5) * 6;
        const dryAll = r.green === 0;
        // stem; a plant with wilted leaves droops at the tip
        ctx.strokeStyle = dryAll ? '#6b5434' : '#3f6a30';
        ctx.lineWidth = Math.max(1.2, Math.min(2.6, step * 0.22));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, ground);
        const droop = r.wilted > 0 ? Math.min(14, step * 0.9) : 0;
        ctx.quadraticCurveTo(x + lean, (ground + top) / 2, x + lean + droop * 0.6, top + droop * 0.5);
        ctx.stroke();

        // leaves: green ones from the bottom up, wilted ones at the top
        const leaves = Math.max(1, Math.round(d.visitors / LEAF));
        const greenLeaves = Math.round(r.green / LEAF);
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
        // a bud on days something happened
        if (d.event && grow === 1) {
          ctx.fillStyle = '#f0b35c';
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
  }, [played, days, months, fast]);

  // totals so far
  const totals = played.reduce((t, r) => ({ green: t.green + r.green, wilted: t.wilted + r.wilted, usd: t.usd + r.usd }), { green: 0, wilted: 0, usd: 0 });
  const lastMonth = current > 0 ? months[current - 1] : null;
  const monthTotals = (m: Month) =>
    played.slice(m.from, m.to).reduce((t, r) => ({ green: t.green + r.green, wilted: t.wilted + r.wilted, usd: t.usd + r.usd }), { green: 0, wilted: 0, usd: 0 });

  // what c's own choice comes to over the same days
  const realRun = useMemo(() => {
    const s = supply(real);
    let usd = 0, wilted = 0, mostUsed = 0;
    for (const m of months) {
      usd += s.flat;
      let water = s.holds;
      for (let i = m.from; i < m.to; i++) {
        const v = days[i].visitors;
        usd += v * s.perVisit;
        wilted += Math.max(0, v - water);
        water = Math.max(0, water - v);
      }
      if (Number.isFinite(s.holds)) mostUsed = Math.max(mostUsed, (s.holds - water) / s.holds);
    }
    return { usd, wilted, mostUsed };
  }, [days, months, real]);

  const pick = (id: SupplyId) => {
    setNote(null);
    setPicks((p) => [...p, id]);
  };
  const restart = () => {
    setPicks([]);
    setPlayed([]);
    setNote(null);
  };

  const m = current < months.length ? months[current] : null;
  const s = m && picks[current] ? supply(picks[current]) : null;
  const left = played.at(-1)?.left;
  const tank = s && Number.isFinite(s.holds) ? { left: done > m!.from ? left! : s.holds, holds: s.holds } : null;

  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const step = (box.width - 28) / Math.max(1, days.length - 1);
    const i = Math.round((e.clientX - box.left - 14) / step);
    if (i >= 0 && i < played.length) setTip({ i, x: Math.max(70, Math.min(box.width - 70, 14 + i * step)) });
    else setTip(null);
  };

  return (
    <div className="gg">
      <div className="gg-hud" aria-live="polite">
        <span>
          <b>{fmt(totals.green)}</b> kept green
        </span>
        <span className={totals.wilted ? 'is-bad' : ''}>
          <b>{fmt(totals.wilted)}</b> wilted
        </span>
        <span>
          <b>{money(totals.usd)}</b> spent
        </span>
        {played.length > 0 && !over && <span className="gg-date">{dayName(days[done - 1].date)}</span>}
      </div>

      <div className="gg-bed">
        <canvas
          ref={canvasRef}
          className="gg-canvas"
          role="img"
          aria-label={`A garden bed with one plant for each day of madtown.today, ${played.length} of ${days.length} days grown. One leaf is ${LEAF} people.`}
          onPointerMove={onMove}
          onPointerLeave={() => setTip(null)}
          onPointerDown={onMove}
        />
        {tip && (
          <div className="gg-tip" style={{ left: tip.x }}>
            <b>{dayName(days[tip.i].date)}</b>
            <span>{fmt(days[tip.i].visitors)} people</span>
            {played[tip.i].wilted > 0 ? (
              <span className="is-bad">{fmt(played[tip.i].wilted)} got no water</span>
            ) : (
              <span>all watered</span>
            )}
            {days[tip.i].event && <span className="gg-tip-event">{days[tip.i].event}</span>}
          </div>
        )}
        {note && !choosing && !over && (
          <p className="gg-note" key={note.i}>
            {dayName(days[note.i].date)}: {note.text}
          </p>
        )}
        {tank && !choosing && (
          <div className="gg-tank" aria-label={`Water left this month: ${fmt(tank.left)} of ${fmt(tank.holds)} visits`}>
            <span className="gg-tank-fill" style={{ height: `${(tank.left / tank.holds) * 100}%` }} />
            <span className="gg-tank-label">
              {fmt(tank.left)}
              <small>visits of water left</small>
            </span>
          </div>
        )}
      </div>

      <p className="gg-key">
        <span className="gg-leaf" aria-hidden="true" /> one leaf = {LEAF} people who visited that day
        <span className="gg-leaf is-dry" aria-hidden="true" /> a wilted leaf = {LEAF} people the site couldn&apos;t serve
        <span className="gg-bud" aria-hidden="true" /> something happened (hover the plant)
      </p>

      {choosing && m && (
        <section className="gg-pick" aria-labelledby="gg-pick-title">
          {lastMonth && (
            <p className="gg-month-done">
              {lastMonth.name}: {fmt(monthTotals(lastMonth).green)} kept green, {fmt(monthTotals(lastMonth).wilted)} wilted, {money(monthTotals(lastMonth).usd)}.
            </p>
          )}
          <h2 id="gg-pick-title">{current === 0 ? `It's ${m.name}. How will you water madtown.today?` : `${m.name}'s bill is due. Keep it, or switch?`}</h2>
          <div className="gg-supplies">
            {SUPPLIES.map((o) => (
              <button key={o.id} type="button" className="gg-supply" onClick={() => pick(o.id)}>
                <span className="gg-supply-name">{o.name}</span>
                <span className="gg-supply-pitch">{o.pitch}</span>
                <span className="gg-supply-real">{o.real}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {!choosing && !over && (
        <p className="gg-controls">
          Watering with the <b>{s?.name.toLowerCase()}</b> in {m?.name}.{' '}
          <button type="button" className="gg-link" onClick={() => setFast((f) => !f)}>
            {fast ? 'Slow down' : 'Faster'}
          </button>
        </p>
      )}

      {over && (
        <section className="gg-end" aria-labelledby="gg-end-title">
          <h2 id="gg-end-title">
            {totals.wilted === 0 ? 'Everyone got watered.' : `${fmt(totals.wilted)} people got no water.`} You spent {money(totals.usd)}.
          </h2>
          <p>
            I use the <b>{supply(real).name.toLowerCase()}</b> every month: {money(realRun.usd)} over these {days.length} days,{' '}
            {realRun.wilted ? `${fmt(realRun.wilted)} wilted` : 'nobody wilted'}
            {realRun.mostUsed > 0 ? `, and no month drank more than ${Math.max(1, Math.round(realRun.mostUsed * 100))}% of the barrel` : ''}.
          </p>
          <p>
            So most of that $15 buys water nobody drinks. The tap would charge for every drop, and the can runs dry in a day. That&apos;s why I&apos;m
            digging a well next: moving madtown.today to Cloudflare, which should bring the whole thing to about $5 a month. <a href="/notes/what-madtown-today-actually-costs">Read the plan</a>.
          </p>
          <button type="button" className="button is-primary" onClick={restart}>
            Play again
          </button>
        </section>
      )}
    </div>
  );
}
