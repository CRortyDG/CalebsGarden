'use client';

// Keep it green, in five short levels. Each level is one idea about what running madtown.today
// costs, shown on one thing you can watch and one lever you can pull, and ends on one sentence
// worth remembering. The real names (Vercel, Upstash, Durable Objects) sit next to the garden
// ones. Level 5 is the whole game, once the ideas are in hand.

import { useEffect, useRef, useState } from 'react';
import { BARRELS, CALLS_PER_VISIT, CAN, PEAK, ROOM_DAILY_LIMIT, TAP, WELL_REQUESTS_PER_VISIT, dbDailyLimit, tapTraffic } from './economy';
import { GardenGame, type GameDay } from './GardenGame';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const big = (n: number) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)} million` : fmt(n));
const money = (n: number) => (n < 100 ? `$${n.toFixed(2)}` : `$${fmt(n)}`);
const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Database calls one "anything new?" costs: a guess that makes the measured 6,500 a visitor-day about an hour of open tab. */
const CALLS_PER_ASK = 7;
const ASK_EVERY = 4; // seconds, madtown's room poll
const FLAT = BARRELS[0];
const BIGGEST = BARRELS.at(-1)!;

const LEVELS = [
  { n: 1, title: 'One visitor', short: 'One visitor' },
  { n: 2, title: 'The allowance', short: 'Allowance' },
  { n: 3, title: 'Too many at once', short: 'At once' },
  { n: 4, title: 'The fix', short: 'The fix' },
  { n: 5, title: 'Run the whole garden', short: 'Run it' },
];

const KEY = 'keep-it-green-levels';
function loadDone(): number[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'number') : [];
  } catch {
    return [];
  }
}

export function Levels({ days }: { days: GameDay[] }) {
  const [level, setLevel] = useState(1);
  const [done, setDone] = useState<number[]>([]);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => setDone(loadDone()), []);

  const finish = (n: number) =>
    setDone((d) => {
      if (d.includes(n)) return d;
      const next = [...d, n];
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // private window: progress just isn't kept
      }
      return next;
    });
  const go = (n: number) => {
    setLevel(n);
    top.current?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
  };
  const isDone = done.includes(level);
  const next = () => go(Math.min(5, level + 1));

  return (
    <div className="gg gl" ref={top}>
      <nav className="gl-nav" aria-label="Levels">
        {LEVELS.map((l) => (
          <button key={l.n} type="button" className={`gl-chip${l.n === level ? ' is-here' : ''}${done.includes(l.n) ? ' is-done' : ''}`} aria-current={l.n === level ? 'step' : undefined} onClick={() => go(l.n)}>
            <span className="gl-chip-n">{done.includes(l.n) ? '✓' : l.n}</span>
            <span className="gl-chip-name">{l.short}</span>
          </button>
        ))}
      </nav>

      {level === 1 && <OneVisitor key={1} done={isDone} onDone={() => finish(1)} onNext={next} />}
      {level === 2 && <Allowance key={2} done={isDone} onDone={() => finish(2)} onNext={next} />}
      {level === 3 && <AtOnce key={3} done={isDone} onDone={() => finish(3)} onNext={next} />}
      {level === 4 && <TheFix key={4} done={isDone} onDone={() => finish(4)} onNext={next} />}
      {level === 5 && (
        <section className="gl-level" aria-labelledby="gl-title-5">
          <LevelHead n={5} title="Run the whole garden">
            Now all of it at once, on madtown&apos;s real visitors and then made-up growth: pay for the database each month, dig the fixes from level 4 while people keep
            coming, and decide what to do when something breaks. Dungeon Garden and this site come along as two smaller pots.
          </LevelHead>
          <GardenGame days={days} />
        </section>
      )}
    </div>
  );
}

type LevelProps = { done: boolean; onDone: () => void; onNext: () => void };

function LevelHead({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <header className="gl-head">
      <p className="gl-kicker">Level {n} of 5</p>
      <h2 id={`gl-title-${n}`}>{title}</h2>
      <p className="gl-setup">{children}</p>
    </header>
  );
}

function Task({ done, children }: { done: boolean; children: React.ReactNode }) {
  return (
    <p className={`gl-task${done ? ' is-done' : ''}`}>
      <span aria-hidden="true">{done ? '✓' : '→'}</span> {children}
    </p>
  );
}

function Takeaway({ children, onNext, last }: { children: React.ReactNode; onNext: () => void; last?: boolean }) {
  return (
    <div className="gl-takeaway" role="status">
      <p className="gl-kicker">Remember this</p>
      <p className="gl-lesson">{children}</p>
      {!last && (
        <button type="button" className="button is-primary" onClick={onNext}>
          Next level →
        </button>
      )}
    </div>
  );
}

/** A choice with one right answer; every answer explains itself. */
function Quiz(props: { q: string; options: { label: string; right?: boolean; why: string }[]; onRight: () => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const p = picked === null ? null : props.options[picked];
  return (
    <fieldset className="gl-quiz">
      <legend>{props.q}</legend>
      <div className="gl-quiz-options">
        {props.options.map((o, k) => (
          <button
            key={o.label}
            type="button"
            className={`gl-answer${picked === k ? (o.right ? ' is-right' : ' is-wrong') : ''}`}
            aria-pressed={picked === k}
            onClick={() => {
              setPicked(k);
              if (o.right) props.onRight();
            }}
          >
            {o.label}
          </button>
        ))}
      </div>
      {p && (
        <p className={`gl-why${p.right ? ' is-right' : ''}`} aria-live="polite">
          {p.right ? 'Yes. ' : 'Not quite. '}
          {p.why}
        </p>
      )}
    </fieldset>
  );
}

/** Seconds of make-believe time, running at `rate` per real second while `on`. */
function useClock(rate: number, on = true) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!on) return;
    if (reduced()) {
      // no animation: move in steps instead
      const id = setInterval(() => setT((x) => x + rate), 1000);
      return () => clearInterval(id);
    }
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      setT((x) => x + ((now - last) / 1000) * rate);
      last = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [rate, on]);
  return [t, (s: number) => setT((x) => x + s)] as const;
}

/** Phones get a narrower drawing, so its words stay readable. */
function useNarrow() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const q = matchMedia('(max-width: 640px)');
    const on = () => setNarrow(q.matches);
    on();
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return narrow;
}

const clock = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return h ? `${h} h ${String(m).padStart(2, '0')} min` : `${m}:${String(sec).padStart(2, '0')}`;
};

// ------------------------------------------------------------------ the little machine
// A tab, the server it talks to, and the database behind it, drawn as boxes in a row.

function Node(props: { x: number; y: number; w: number; label: string; real: string; tone: 'tab' | 'house' | 'water' | 'room'; hot?: boolean }) {
  const { x, y, w } = props;
  return (
    <g className={`gl-node is-${props.tone}${props.hot ? ' is-hot' : ''}`}>
      <rect x={x - w / 2} y={y - 34} width={w} height={68} rx={12} />
      <text x={x} y={y - 4} textAnchor="middle" className="gl-node-label">
        {props.label}
      </text>
      <text x={x} y={y + 16} textAnchor="middle" className="gl-node-real">
        {props.real}
      </text>
    </g>
  );
}

/** Where a dot is along a straight line, 0 to 1. */
const along = (a: [number, number], b: [number, number], p: number) => [a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p] as const;

/** madtown today: every 4 seconds the tab asks Vercel "anything new?", and Vercel asks Upstash. */
function AskingLane({ t, y = 70, compact }: { t: number; y?: number; compact?: boolean }) {
  const tab: [number, number] = [compact ? 55 : 70, y];
  const house: [number, number] = [compact ? 200 : 300, y];
  const water: [number, number] = [compact ? 340 : 530, y];
  const dots: React.ReactNode[] = [];
  const k0 = Math.max(0, Math.floor((t - 4) / ASK_EVERY));
  for (let k = k0; k * ASK_EVERY <= t; k++) {
    const age = t - k * ASK_EVERY; // seconds since this ask left the tab
    const news = k > 0 && k % 15 === 0; // about once a minute something did change
    if (age < 1) {
      const [x, yy] = along([tab[0] + 50, y], [house[0] - 60, y], age);
      dots.push(<circle key={`a${k}`} cx={x} cy={yy} r={5} className="gl-ask" />);
    } else if (age < 2) {
      for (let c = 0; c < CALLS_PER_ASK; c++) {
        const p = Math.min(1, Math.max(0, (age - 1) * 1.6 - c * 0.08));
        if (p <= 0 || p >= 1) continue;
        const [x, yy] = along([house[0] + 60, y], [water[0] - 60, y], p);
        dots.push(<circle key={`c${k}-${c}`} cx={x} cy={yy - 10 + (c % 3) * 8} r={3} className="gl-call" />);
      }
    } else if (age < 3.4) {
      const p = (age - 2) / 1.4;
      const [x, yy] = along([house[0], y], [tab[0], y], p);
      dots.push(
        <g key={`r${k}`} className={news ? 'gl-reply is-news' : 'gl-reply'}>
          <circle cx={x} cy={yy + 46} r={4} />
          <text x={x} y={yy + 62} textAnchor="middle">
            {news ? 'something new' : 'nothing new'}
          </text>
        </g>,
      );
    }
  }
  return (
    <g>
      <line x1={tab[0] + 50} y1={y} x2={house[0] - 60} y2={y} className="gl-wire" />
      <line x1={house[0] + 60} y1={y} x2={water[0] - 60} y2={y} className="gl-wire" />
      <Node x={tab[0]} y={y} w={100} label="A visitor's tab" real="madtown.today" tone="tab" />
      <Node x={house[0]} y={y} w={compact ? 110 : 120} label="The greenhouse" real="Vercel" tone="house" hot={t % ASK_EVERY < 1.2} />
      <Node x={water[0]} y={y} w={compact ? 110 : 120} label="The barrel" real="Upstash database" tone="water" hot={t % ASK_EVERY > 1 && t % ASK_EVERY < 2.2} />
      {dots}
    </g>
  );
}

// ------------------------------------------------------------------ level 1

function OneVisitor({ done, onDone, onNext }: LevelProps) {
  const [t, add] = useClock(4); // 4 seconds a second: one ask a second
  const asks = Math.floor(t / ASK_EVERY) + 1;
  const news = Math.floor(asks / 15);
  const narrow = useNarrow();
  return (
    <section className="gl-level" aria-labelledby="gl-title-1">
      <LevelHead n={1} title="One visitor">
        Someone opens madtown.today to play the daily puzzles and leaves the tab open. Watch what that tab does while they look at it.
      </LevelHead>

      <div className="gl-stage">
        <svg viewBox={`0 0 ${narrow ? 400 : 600} 140`} className="gl-svg" role="img" aria-label="A visitor's tab asks Vercel whether anything is new every 4 seconds, and Vercel asks the Upstash database each time.">
          <AskingLane t={t} y={50} compact={narrow} />
        </svg>
        <dl className="gl-meter">
          <div>
            <dt>Tab open</dt>
            <dd>{clock(t)}</dd>
          </div>
          <div>
            <dt>Asked “anything new?”</dt>
            <dd>{fmt(asks)}</dd>
          </div>
          <div>
            <dt>Something was new</dt>
            <dd>{fmt(news)}</dd>
          </div>
          <div>
            <dt>Database calls</dt>
            <dd>{fmt(asks * CALLS_PER_ASK)}</dd>
          </div>
        </dl>
        <p className="gl-controls">
          <button type="button" className="gl-btn" onClick={() => add(10 * 60)}>
            Skip 10 minutes
          </button>
          <button type="button" className="gl-btn" onClick={() => add(60 * 60)}>
            Skip an hour
          </button>
          <span>Time runs 4× fast: one ask a second.</span>
        </p>
      </div>

      <Task done={done}>Watch for a moment, then guess.</Task>
      <Quiz
        q="Across a whole day, about how many database calls does one madtown visitor cost?"
        onRight={onDone}
        options={[
          { label: 'About 15', why: `It's far more. The tab doesn't ask once per visit, it asks every ${ASK_EVERY} seconds for as long as it's open.` },
          { label: 'About 600', why: 'Closer, but still low. Each ask is a handful of database calls, not one, and tabs stay open.' },
          {
            label: `About ${fmt(CALLS_PER_VISIT)}`,
            right: true,
            why: `That's what madtown measured in November: about 50 million calls for about 350 people a day. Almost all of it is open tabs asking, and almost every answer is “nothing new”.`,
          },
        ]}
      />
      {done && (
        <Takeaway onNext={onNext}>
          Most of what madtown costs isn&apos;t people doing things. It&apos;s open tabs asking “anything new?” every {ASK_EVERY} seconds, and the answer is almost
          always no.
        </Takeaway>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ level 2

/** A month of `perDay` people on each way of paying for the database. */
function monthOn(perDay: number) {
  const visits = perDay * 30;
  const dryDay = (holds: number) => (holds >= visits ? 30 : Math.floor(holds / perDay));
  return {
    free: { usd: 0, served: dryDay(CAN.holds) },
    tap: { usd: visits * TAP.perVisit + tapTraffic(visits), served: 30 },
    flat: { usd: FLAT.flat, served: dryDay(FLAT.holds) },
  };
}

const slide = (v: number, lo: number, hi: number) => {
  const n = 10 ** (Math.log10(lo) + ((Math.log10(hi) - Math.log10(lo)) * v) / 100);
  const p = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
  return Math.round(n / p) * p;
};

function Allowance({ done, onDone, onNext }: LevelProps) {
  const [step, setStep] = useState(done ? 2 : 0);
  const [v, setV] = useState(36); // ~400 a day
  const [pick, setPick] = useState<string | null>(null);
  const perDay = step === 0 ? 400 : slide(v, 50, 20_000);
  const m = monthOn(perDay);
  useEffect(() => {
    if (step === 1 && m.flat.served < 30) {
      setStep(2);
      onDone();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, m.flat.served]);

  const plans = [
    { id: 'free', name: 'Watering can', real: 'Upstash free tier', what: '500,000 calls a month, then nothing', ...m.free },
    { id: 'tap', name: 'Garden tap', real: 'Upstash pay per call', what: '$0.20 per 100,000 calls, never runs out', ...m.tap },
    { id: 'flat', name: 'Rain barrel', real: `Upstash ${FLAT.size} plan`, what: `$${FLAT.flat} flat, about ${fmt(FLAT.holds)} visitors a month`, ...m.flat },
  ];
  return (
    <section className="gl-level" aria-labelledby="gl-title-2">
      <LevelHead n={2} title="The allowance">
        All those calls go to the database, and someone has to pay for them. There are three ways, and which one is cheapest depends on how many people come. Each
        strip is one month, a square a day; brown days are days the site had no water and showed errors.
      </LevelHead>

      <div className="gl-stage">
        <p className="gl-crowd">
          <b>{fmt(perDay)}</b> people a day
          {step === 0 ? <span> (madtown today)</span> : null}
        </p>
        {step > 0 && (
          <input
            type="range"
            min={0}
            max={100}
            value={v}
            className="gl-range"
            aria-label="People a day"
            aria-valuetext={`${fmt(perDay)} people a day`}
            onChange={(e) => setV(+e.target.value)}
          />
        )}
        <div className="gl-plans">
          {plans.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`gl-plan${pick === p.id ? (p.id === 'flat' ? ' is-right' : ' is-wrong') : ''}`}
              disabled={step !== 0}
              onClick={() => {
                setPick(p.id);
              }}
            >
              <span className="gl-plan-name">{p.name}</span>
              <span className="gl-plan-real">{p.real}</span>
              <span className="gl-plan-what">{p.what}</span>
              <span className="gl-strip" aria-label={`${p.served} of 30 days served`}>
                {Array.from({ length: 30 }, (_, d) => (
                  <i key={d} className={d < p.served ? '' : 'is-dry'} />
                ))}
              </span>
              <span className="gl-plan-cost">
                <b>{money(p.usd)}</b> {p.served < 30 ? <em>dry from day {p.served + 1}</em> : <em className="is-ok">every day served</em>}
              </span>
            </button>
          ))}
        </div>
      </div>

      <Task done={step > 0}>Pick the cheapest way to serve everyone at madtown&apos;s real size.</Task>
      {pick && step === 0 && (
        <p className={`gl-why${pick === 'flat' ? ' is-right' : ''}`} aria-live="polite">
          {pick === 'flat'
            ? `Yes: the ${FLAT.size} plan is what madtown is on. ${money(FLAT.flat)} a month for room it barely uses.`
            : pick === 'free'
              ? `The free tier runs dry on the first day: 500,000 calls is only about ${CAN.holds} visitors at ${fmt(CALLS_PER_VISIT)} calls each.`
              : `It never runs dry, but every call costs, and at ${fmt(CALLS_PER_VISIT)} calls a visitor that's ${money(m.tap.usd)} a month.`}
          {pick === 'flat' && (
            <button type="button" className="gl-btn is-go" onClick={() => setStep(1)}>
              Now let it grow →
            </button>
          )}
        </p>
      )}
      {step > 0 && <Task done={step > 1}>Drag the crowd up until the barrel runs dry before the month is out.</Task>}
      {step > 1 && (
        <p className="gl-why is-right">
          At about {fmt(Math.ceil(FLAT.holds / 30))} people a day the {FLAT.size} plan is used up early. A bigger barrel costs more ({BARRELS[1].size} is $
          {BARRELS[1].flat}, {BARRELS[2].size} is ${BARRELS[2].flat}), and the tap gets expensive fast, because it charges for all those “nothing new” calls.
        </p>
      )}
      {done && (
        <Takeaway onNext={onNext}>
          Free runs out almost at once, paying per call grows with every visitor, and a flat plan is cheap only until you outgrow it. Every option is paying for the
          same thing: the asking.
        </Takeaway>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ level 3

/** A day's shape: quiet at night, a morning rush PEAK times the average. Averages 1. */
const SHAPE = (() => {
  const raw = Array.from({ length: 96 }, (_, q) => {
    const h = q / 4;
    return 0.25 + Math.exp(-(((h - 8.5) / 1.6) ** 2)) * 1.6 + Math.exp(-(((h - 20) / 2.5) ** 2)) * 0.6 + (h > 6 && h < 23 ? 0.35 : 0);
  });
  const mean = raw.reduce((a, b) => a + b, 0) / raw.length;
  const max = Math.max(...raw);
  // stretch around the mean so the peak is PEAK times the average
  const k = (PEAK - 1) / (max / mean - 1);
  return raw.map((r) => Math.max(0.05, 1 + (r / mean - 1) * k));
})();

function AtOnce({ done, onDone, onNext }: LevelProps) {
  const [v, setV] = useState(25);
  const [biggest, setBiggest] = useState(false);
  const [broke, setBroke] = useState<{ small?: boolean; big?: boolean }>(done ? { small: true, big: true } : {});
  const perDay = slide(v, 1000, 300_000);
  const ceiling = biggest ? BIGGEST.perSecond : FLAT.perSecond;
  const avg = (perDay * CALLS_PER_VISIT) / 86_400;
  const curve = SHAPE.map((s) => s * avg);
  const peak = Math.max(...curve);
  const over = curve.reduce((a, c) => a + Math.max(0, c - ceiling), 0) / curve.reduce((a, c) => a + c, 0);
  const breaks = peak > ceiling;
  useEffect(() => {
    if (!breaks) return;
    setBroke((b) => ({ ...b, [biggest ? 'big' : 'small']: true }));
  }, [breaks, biggest]);
  useEffect(() => {
    if (broke.small && broke.big) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [broke.small, broke.big]);

  const narrow = useNarrow();
  // a narrower drawing on phones, so the axis and limit words stay readable
  const W = narrow ? 360 : 600;
  const H = 190;
  const top = Math.max(ceiling * 1.5, peak * 1.1);
  const y = (c: number) => H - 24 - (c / top) * (H - 40);
  const x = (q: number) => 40 + (q / 95) * (W - 56);
  const line = curve.map((c, q) => `${q ? 'L' : 'M'}${x(q).toFixed(1)},${y(c).toFixed(1)}`).join(' ');
  const clip = `M${x(0)},${y(ceiling)} H${x(95)} V${y(top)} H${x(0)} Z`;

  return (
    <section className="gl-level" aria-labelledby="gl-title-3">
      <LevelHead n={3} title="Too many at once">
        Running out isn&apos;t the only way to break. A database answers only so many calls a second, and people don&apos;t come evenly: the morning rush is about{' '}
        {PEAK}× the average. Here is one day of database calls a second.
      </LevelHead>

      <div className="gl-stage">
        <p className="gl-crowd">
          <b>{fmt(perDay)}</b> people a day · busiest moment <b>{fmt(peak)}</b> calls a second
        </p>
        <input
          type="range"
          min={0}
          max={100}
          value={v}
          className="gl-range"
          aria-label="People a day"
          aria-valuetext={`${fmt(perDay)} people a day`}
          onChange={(e) => setV(+e.target.value)}
        />
        <svg viewBox={`0 0 ${W} ${H}`} className="gl-svg is-chart" role="img" aria-label={`Calls a second through one day; the database's limit is ${fmt(ceiling)} a second.${breaks ? ` About ${Math.ceil(over * 100)}% of calls go over it.` : ''}`}>
          <defs>
            <clipPath id="gl-over">
              <path d={clip} />
            </clipPath>
          </defs>
          {[0, 6, 12, 18, 24].map((h) => (
            <text key={h} x={x(Math.min(95, h * 4))} y={H - 6} textAnchor={h === 24 ? 'end' : 'middle'} className="gl-axis">
              {h === 24 ? 'midnight' : h === 0 ? 'midnight' : h === 12 ? 'noon' : `${h % 12} ${h < 12 ? 'am' : 'pm'}`}
            </text>
          ))}
          <path d={`${line} L${x(95)},${y(0)} L${x(0)},${y(0)} Z`} className="gl-area" />
          <path d={`${line} L${x(95)},${y(0)} L${x(0)},${y(0)} Z`} className="gl-area is-over" clipPath="url(#gl-over)" />
          <path d={line} className="gl-curve" />
          <line x1={x(0)} x2={x(95)} y1={y(ceiling)} y2={y(ceiling)} className="gl-ceiling" />
          <text x={x(0)} y={y(ceiling) - 6} className="gl-ceiling-label">
            The database&apos;s limit: {fmt(ceiling)} calls a second
          </text>
        </svg>
        <p className="gl-controls">
          <label className={`gl-toggle${biggest ? ' is-on' : ''}`}>
            <input type="checkbox" checked={biggest} onChange={(e) => setBiggest(e.target.checked)} />
            Buy the biggest plan ({BIGGEST.size}, ${fmt(BIGGEST.flat)} a month)
          </label>
          <span className={breaks ? 'is-bad' : ''}>
            {breaks ? `It can't keep up: about ${Math.max(1, Math.round(over * 100))}% of calls fail in the rush.` : 'It keeps up all day.'}
          </span>
        </p>
      </div>

      <Task done={!!broke.small}>Drag the crowd up until the ${FLAT.flat} database can&apos;t keep up.</Task>
      <Task done={!!broke.big}>Then buy the biggest plan and find where that breaks too.</Task>
      {broke.small && !broke.big && (
        <p className="gl-why">
          It breaks at about {fmt(dbDailyLimit(FLAT.perSecond))} people a day. That&apos;s 100 times madtown today, but a single viral morning gets there.
        </p>
      )}
      {done && (
        <>
          <p className="gl-why is-right">
            ${fmt(BIGGEST.flat)} a month only moves the wall from about {fmt(dbDailyLimit(FLAT.perSecond))} to about {fmt(dbDailyLimit(BIGGEST.perSecond))} people a day.
            Spending 150 times more buys not even twice the room.
          </p>
          <Takeaway onNext={onNext}>
            A database answers only so many calls a second. Paying more lifts that ceiling a little; asking less lifts it a lot.
          </Takeaway>
        </>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ level 4

/** The fix: the tab keeps one quiet connection open to a room, and the room speaks only when something changes. */
function ToldLane({ t, y, compact }: { t: number; y: number; compact?: boolean }) {
  const tab: [number, number] = [compact ? 55 : 70, y];
  const room: [number, number] = [compact ? 200 : 300, y];
  const aside = compact ? 268 : 430;
  const every = 22; // something happens in the room now and then
  const k = Math.floor(t / every);
  const age = t - k * every;
  const dots: React.ReactNode[] = [];
  if (k > 0 && age < 1.4) {
    const [x, yy] = along([room[0] - 60, y], [tab[0] + 50, y], age / 1.4);
    dots.push(
      <g key={k} className="gl-reply is-news">
        <circle cx={x} cy={yy} r={5} />
        <text x={x} y={yy + 22} textAnchor="middle">
          {['someone joined', 'a new vote', 'someone waved'][k % 3]}
        </text>
      </g>,
    );
  }
  return (
    <g>
      <line x1={tab[0] + 50} y1={y} x2={room[0] - 60} y2={y} className="gl-wire is-open" />
      <text x={(tab[0] + room[0]) / 2 + 5} y={y - 12} textAnchor="middle" className="gl-wire-label">
        open, asleep
      </text>
      <Node x={tab[0]} y={y} w={100} label="A visitor's tab" real="madtown.today" tone="tab" />
      <Node x={room[0]} y={y} w={compact ? 116 : 120} label="A room that sleeps" real="Durable Object" tone="room" hot={k > 0 && age < 1.4} />
      <text x={aside} y={y - 4} className="gl-aside">
        no database to ask:
      </text>
      <text x={aside} y={y + 14} className="gl-aside">
        the room remembers
      </text>
      {dots}
    </g>
  );
}

function TheFix({ done, onDone, onNext }: LevelProps) {
  const [t, add] = useClock(4);
  const asks = Math.floor(t / ASK_EVERY) + 1;
  const told = Math.floor(t / 22);
  const narrow = useNarrow();
  return (
    <section className="gl-level" aria-labelledby="gl-title-4">
      <LevelHead n={4} title="The fix">
        Here is the same visitor twice. On top, madtown today. Below, the fix I&apos;ve planned: the tab keeps one quiet connection open to a room on Cloudflare,
        and the room speaks only when something actually changes. While nothing happens, the room sleeps and isn&apos;t billed.
      </LevelHead>

      <div className="gl-stage">
        <p className="gl-lane-name">Today: asking</p>
        <svg viewBox={`0 0 ${narrow ? 400 : 600} 140`} className="gl-svg" role="img" aria-label="Today: the tab asks every 4 seconds, and each ask reaches the database.">
          <AskingLane t={t} y={50} compact={narrow} />
        </svg>
        <p className="gl-lane-name is-fix">The fix: being told</p>
        <svg viewBox={`0 0 ${narrow ? 400 : 600} 130`} className="gl-svg" role="img" aria-label="The fix: the tab holds an open connection to a sleeping room, which sends a message only when something changes.">
          <ToldLane t={t} y={60} compact={narrow} />
        </svg>
        <dl className="gl-meter is-two">
          <div>
            <dt>Asking: requests</dt>
            <dd>{fmt(asks)}</dd>
          </div>
          <div>
            <dt>Asking: database calls</dt>
            <dd>{fmt(asks * CALLS_PER_ASK)}</dd>
          </div>
          <div className="is-fix">
            <dt>Told: messages</dt>
            <dd>{fmt(told)}</dd>
          </div>
          <div className="is-fix">
            <dt>Told: database calls</dt>
            <dd>0</dd>
          </div>
        </dl>
        <p className="gl-controls">
          <button type="button" className="gl-btn" onClick={() => add(60 * 60)}>
            Skip an hour
          </button>
          <span>Tab open {clock(t)}.</span>
        </p>
      </div>

      <table className="gl-compare">
        <thead>
          <tr>
            <th scope="col" />
            <th scope="col">Asking (today)</th>
            <th scope="col">Told (the fix)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">One visitor, a whole day</th>
            <td>{fmt(CALLS_PER_VISIT)} database calls</td>
            <td>about {WELL_REQUESTS_PER_VISIT} billed requests</td>
          </tr>
          <tr>
            <th scope="row">Most people a day</th>
            <td>about {fmt(dbDailyLimit(FLAT.perSecond))}</td>
            <td>about {big(ROOM_DAILY_LIMIT)} per room</td>
          </tr>
        </tbody>
      </table>

      <Task done={done}>Watch both for a bit, then answer.</Task>
      <Quiz
        q="Why does the fix cost so much less?"
        onRight={onDone}
        options={[
          { label: 'Cloudflare is cheaper than Upstash', why: 'Prices barely matter here. The fix removes almost all of the work, so there is almost nothing left to price.' },
          { label: 'Tabs stop asking; the room tells them', right: true, why: 'A visit goes from thousands of “anything new?” calls to a handful of messages that each carry real news.' },
          { label: 'Fewer people visit', why: 'Same visitor, same day. Only the way the tab finds out about changes is different.' },
        ]}
      />
      {done && (
        <Takeaway onNext={onNext}>
          Don&apos;t ask “anything new?”, get told. That one change takes a visit from thousands of calls to a handful, and lifts the ceiling from tens of thousands
          of people a day to over a million. Moving off Vercel then makes what&apos;s left cost $5 a month.
        </Takeaway>
      )}
    </section>
  );
}
