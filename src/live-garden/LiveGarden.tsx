'use client';

// The live garden: every site is a pot, each plant is that site's visits a day, free tiers
// are rain and the paid bill is a rain barrel. "Roots" turns it into the technical view:
// under each pot, what one visit does and what each request costs.

import './live-garden.css';
import { useEffect, useState } from 'react';
import { seededRandom, seedFrom } from '@/overgrowth/vines';
import type { GardenSnapshot, PotNumbers } from './data';
import { Roots } from './Roots';
import { SITES, type Crop } from './sites';

type View = 'garden' | 'roots';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const money = (n: number) => (n >= 10 || Number.isInteger(n) ? `$${fmt(n)}` : `$${n.toFixed(2)}`);
/** Counts under 10 aren't shown exactly, the same rule as madtown's public stats. */
const people = (n: number) => (n < 10 ? 'under 10' : fmt(n));

/** Plant height, 0..1: log scale so 10 and 1,000 visits a day both read. */
const size = (perDay: number) => Math.max(0.12, Math.min(1, Math.log10(1 + perDay) / Math.log10(1 + 2000)));

const f1 = (n: number) => n.toFixed(1);
/** A pointed leaf, base at 0,0, pointing along +x. */
const pointed = (l: number) => `M0 0 Q${f1(l * 0.5)} ${f1(-l * 0.38)} ${f1(l)} 0 Q${f1(l * 0.5)} ${f1(l * 0.38)} 0 0`;
/** A round leaf (pumpkin, basil). */
const round = (l: number) =>
  `M0 0 Q${f1(l * 0.15)} ${f1(-l * 0.62)} ${f1(l * 0.62)} ${f1(-l * 0.5)} Q${f1(l * 1.05)} 0 ${f1(l * 0.62)} ${f1(l * 0.5)} Q${f1(l * 0.15)} ${f1(l * 0.62)} 0 0`;

function Leaf({ x, y, a, d, k, light }: { x: number; y: number; a: number; d: string; k: number; light?: boolean }) {
  return (
    <path
      className={`lg-leaf ${light ? 'is-light' : ''}`}
      style={{ '--d': `${0.25 + k * 0.035}s` } as React.CSSProperties}
      transform={`translate(${f1(x)} ${f1(y)}) rotate(${a.toFixed(0)})`}
      d={d}
    />
  );
}

/** A point on a cubic from the soil (80,192) up to the stem's top. */
function stemAt(t: number, sway: number, h: number) {
  const u = 1 - t;
  const top = 192 - h;
  const x = u * u * u * 80 + 3 * u * u * t * (80 + sway * 0.2) + 3 * u * t * t * (80 + sway) + t * t * t * (80 + sway * 0.6);
  const y = u * u * u * 192 + 3 * u * u * t * (192 - h * 0.35) + 3 * u * t * t * (192 - h * 0.7) + t * t * t * top;
  return { x, y };
}
const stemPath = (sway: number, h: number) =>
  `M80 192 C ${f1(80 + sway * 0.2)} ${f1(192 - h * 0.35)}, ${f1(80 + sway)} ${f1(192 - h * 0.7)}, ${f1(80 + sway * 0.6)} ${f1(192 - h)}`;

// madtown: a staked tomato; more visits, more trusses of fruit
function Tomato({ s, seed, fruit }: { s: number; seed: string; fruit: number }) {
  // seeded fresh each render, so the server and the browser draw the same plant
  const R = seededRandom(seedFrom(seed));
  const h = 50 + s * 140;
  const sway = (R() - 0.5) * 24;
  const count = Math.round(8 + s * 22);
  return (
    <>
      <path className="lg-stake" d={`M${80 + sway * 0.4 + 9} 196 V${f1(192 - h * 0.92)}`} />
      <path className="lg-stem" d={stemPath(sway, h)} />
      {Array.from({ length: count }, (_, k) => {
        const t = 0.12 + (k / count) * 0.88;
        const p = stemAt(t, sway, h);
        const side = k % 2 ? 1 : -1;
        return <Leaf key={k} k={k} x={p.x} y={p.y} a={side > 0 ? -25 - R() * 25 : -155 + R() * 25} d={pointed(11 + (1 - t) * 9 + R() * 4)} light={R() < 0.5} />;
      })}
      {Array.from({ length: fruit }, (_, k) => {
        const t = 0.25 + (k / Math.max(1, fruit)) * 0.6;
        const p = stemAt(t, sway, h);
        const side = k % 2 ? 1 : -1;
        return <circle key={k} className="lg-fruit is-tomato" style={{ '--d': `${1 + k * 0.12}s` } as React.CSSProperties} cx={f1(p.x + side * (7 + R() * 4))} cy={f1(p.y + 6)} r={f1(4.5 + R() * 2)} />;
      })}
    </>
  );
}

// Dungeon Garden: a pumpkin vine spilling over the rim
function Pumpkin({ s, seed, fruit }: { s: number; seed: string; fruit: number }) {
  // seeded fresh each render, so the server and the browser draw the same plant
  const R = seededRandom(seedFrom(seed));
  const reach = 40 + s * 60;
  const vine = `M78 192 C 70 ${f1(160 - s * 30)}, ${f1(96 + reach * 0.3)} ${f1(140 - s * 30)}, ${f1(100 + reach * 0.5)} 186 S ${f1(118 + reach * 0.4)} 236, ${f1(120 + reach * 0.45)} 252`;
  const leaves = Math.round(4 + s * 7);
  return (
    <>
      <path className="lg-stem is-vine" d={vine} />
      {Array.from({ length: leaves }, (_, k) => {
        const x = 56 + (k / leaves) * (40 + reach * 0.5) + R() * 8;
        const y = 178 - Math.sin((k / leaves) * Math.PI) * (16 + s * 34) + R() * 8;
        return <Leaf key={k} k={k} x={x} y={y} a={-90 + (R() - 0.5) * 120} d={round(16 + s * 10 + R() * 5)} light={R() < 0.4} />;
      })}
      {Array.from({ length: fruit }, (_, k) => {
        const big = k === 0;
        const cx = big ? 66 + R() * 6 : 98 + k * 10;
        const cy = big ? 183 : 176 - k * 4;
        const rx = big ? 13 + s * 6 : 8;
        const ry = rx * 0.78;
        return (
          <g key={k} className="lg-fruit is-pumpkin" style={{ '--d': `${1 + k * 0.15}s` } as React.CSSProperties}>
            <ellipse cx={cx} cy={cy} rx={rx} ry={ry} />
            <path className="lg-rib" d={`M${cx} ${f1(cy - ry)} V${f1(cy + ry)} M${f1(cx - rx * 0.5)} ${f1(cy - ry * 0.85)} Q${f1(cx - rx * 0.62)} ${cy} ${f1(cx - rx * 0.5)} ${f1(cy + ry * 0.85)} M${f1(cx + rx * 0.5)} ${f1(cy - ry * 0.85)} Q${f1(cx + rx * 0.62)} ${cy} ${f1(cx + rx * 0.5)} ${f1(cy + ry * 0.85)}`} />
            <path className="lg-stalk" d={`M${cx} ${f1(cy - ry)} l2 -5`} />
          </g>
        );
      })}
    </>
  );
}

// calebs.garden: a sunflower, the home page's flower
function Sunflower({ s, seed }: { s: number; seed: string }) {
  // seeded fresh each render, so the server and the browser draw the same plant
  const R = seededRandom(seedFrom(seed));
  const h = 70 + s * 120;
  const sway = (R() - 0.5) * 14;
  const top = stemAt(1, sway, h);
  const head = 9 + s * 9;
  return (
    <>
      <path className="lg-stem is-thick" d={stemPath(sway, h)} />
      {[0.22, 0.42, 0.62].map((t, k) => {
        const p = stemAt(t, sway, h);
        return (
          <g key={k}>
            <Leaf k={k * 2} x={p.x} y={p.y} a={-20 - R() * 15} d={round(20 + s * 8 - k * 3)} light />
            <Leaf k={k * 2 + 1} x={p.x} y={p.y + 4} a={-160 + R() * 15} d={round(19 + s * 8 - k * 3)} />
          </g>
        );
      })}
      <g className="lg-fruit is-sunflower" style={{ '--d': '1.1s' } as React.CSSProperties} transform={`translate(${f1(top.x)} ${f1(top.y)})`}>
        {Array.from({ length: 14 }, (_, k) => (
          <ellipse key={k} className="lg-petal" cx="0" cy={f1(-head - 4)} rx="3.4" ry="7" transform={`rotate(${(k * 360) / 14})`} />
        ))}
        <circle className="lg-seedhead" r={f1(head)} />
      </g>
    </>
  );
}

// the seedling tools: a pot of herbs
function Herbs({ s, seed }: { s: number; seed: string }) {
  // seeded fresh each render, so the server and the browser draw the same plant
  const R = seededRandom(seedFrom(seed));
  const stems = 6;
  return (
    <>
      {Array.from({ length: stems }, (_, i) => {
        const lean = (i - (stems - 1) / 2) * 9 + (R() - 0.5) * 6;
        const h = 30 + s * 60 + R() * 18;
        const tx = 80 + lean * 1.6;
        const ty = 192 - h;
        const d = `M${80 + lean * 0.3} 192 Q${f1(80 + lean * 0.6)} ${f1(192 - h * 0.6)} ${f1(tx)} ${f1(ty)}`;
        const pairs = 3;
        return (
          <g key={i}>
            <path className="lg-stem is-thin" d={d} />
            {Array.from({ length: pairs }, (_, k) => {
              const t = 0.45 + (k / pairs) * 0.55;
              const x = (1 - t) * (1 - t) * (80 + lean * 0.3) + 2 * (1 - t) * t * (80 + lean * 0.6) + t * t * tx;
              const y = (1 - t) * (1 - t) * 192 + 2 * (1 - t) * t * (192 - h * 0.6) + t * t * ty;
              const l = 7 + (1 - t) * 5 + s * 3;
              return (
                <g key={k}>
                  <Leaf k={i * 3 + k} x={x} y={y} a={-40 + lean} d={round(l)} light={k === pairs - 1} />
                  <Leaf k={i * 3 + k} x={x} y={y} a={-140 + lean} d={round(l)} />
                </g>
              );
            })}
          </g>
        );
      })}
    </>
  );
}

function Plant({ id, crop, perDay }: { id: string; crop: Crop; perDay: number | null }) {
  const ghost = perDay === null;
  const s = ghost ? 0.55 : size(perDay);
  // fruit for the fruiting crops: one for every few dozen visits a day, a fixed few when not counted
  const fruit = ghost ? 2 : Math.max(1, Math.min(9, Math.round(Math.sqrt(perDay) / 2.4)));
  return (
    <g className={`lg-plant is-${crop} ${ghost ? 'is-ghost' : ''}`}>
      {crop === 'tomato' && <Tomato s={s} seed={id} fruit={fruit} />}
      {crop === 'pumpkin' && <Pumpkin s={s} seed={id} fruit={Math.min(3, fruit)} />}
      {crop === 'sunflower' && <Sunflower s={s} seed={id} />}
      {crop === 'herbs' && <Herbs s={s} seed={id} />}
    </g>
  );
}

/** A free tier: a small cloud raining on just this pot. */
function Rain({ seed }: { seed: string }) {
  const R = seededRandom(seedFrom(seed + 'rain'));
  return (
    <g className="lg-potrain">
      <path className="lg-potcloud" d="M50 26 Q38 26 41 17 Q43 10 53 12 Q57 2 70 4 Q79 -2 88 6 Q100 2 105 12 Q118 11 118 20 Q119 28 108 26 Z" />
      {Array.from({ length: 11 }, (_, i) => (
        <line
          key={i}
          x1={f1(48 + i * 6.4 + R() * 3)}
          x2={f1(48 + i * 6.4 + R() * 3)}
          y1="32"
          y2="42"
          style={{ animationDelay: `${(R() * 1.4).toFixed(2)}s` } as React.CSSProperties}
        />
      ))}
    </g>
  );
}

function Pot({ p, open, onOpen }: { p: PotNumbers; open: boolean; onOpen: () => void }) {
  const s = p.site;
  const per1000 = p.month ? (s.monthlyUsd / p.month) * 1000 : null;
  return (
    <div className={`lg-pot is-${s.water} ${open ? 'is-open' : ''}`}>
      <button type="button" className="lg-pot-hit" onClick={onOpen} aria-expanded={open} aria-controls={`lg-card-${s.id}`}>
        <svg viewBox="0 0 160 260" className="lg-pot-art" aria-hidden="true">
          {s.water === 'rain' && <Rain seed={s.id} />}
          <Plant id={s.id} crop={s.crop} perDay={p.perDay} />
          <path className="lg-pot-body" d="M38 196 H122 L112 252 H48 Z" />
          <rect className="lg-pot-rim" x="32" y="188" width="96" height="12" rx="3" />
        </svg>
        <span className="lg-pot-name">{s.name}</span>
        <span className="lg-pot-count">{p.perDay === null ? 'not counted yet' : `${people(p.perDay)} a day`}</span>
      </button>
      <div className="lg-card" id={`lg-card-${s.id}`} role="region" aria-label={s.name} hidden={!open}>
        <p className="lg-card-what">{s.what}</p>
        <dl>
          <dt>Visits a day</dt>
          <dd>{p.perDay === null ? 'not counted yet' : people(p.perDay)}</dd>
          <dt>Water</dt>
          <dd>{s.monthlyUsd ? `${money(s.monthlyUsd)} a month` : 'free (rain)'}</dd>
          {per1000 !== null && (
            <>
              <dt>Per 1,000 visits</dt>
              <dd>{money(per1000)}</dd>
            </>
          )}
        </dl>
        <p className="lg-card-note">{s.waterNote}</p>
        <a href={s.href}>Visit {s.name} →</a>
      </div>
    </div>
  );
}

function Barrel({ used }: { used: number | null }) {
  const fill = used === null ? 0 : Math.min(1, used);
  return (
    <div className="lg-barrel" aria-label={used === null ? 'Rain barrel: the paid plan' : `Rain barrel: the paid plan, ${Math.round(used * 100)}% used this month`}>
      <svg viewBox="0 0 150 260" aria-hidden="true">
        <defs>
          <clipPath id="lg-barrel-in">
            <path d="M22 96 Q16 170 24 246 H96 Q104 170 98 96 Z" />
          </clipPath>
        </defs>
        {/* water: what's left this month after madtown drank its share */}
        <g clipPath="url(#lg-barrel-in)">
          <rect className="lg-barrel-water" x="10" y={96 + 150 * fill} width="100" height={150 * (1 - fill)} />
        </g>
        <path className="lg-barrel-body" d="M22 96 Q16 170 24 246 H96 Q104 170 98 96 Z" />
        <path className="lg-barrel-hoop" d="M19 130 H101 M18 212 H102" />
        {/* the pipe out to madtown's pot */}
        <path className="lg-pipe" d="M98 226 H170" />
      </svg>
      <span className="lg-barrel-label">
        Paid water
        <small>{used === null ? 'the database plan' : `${Math.round(used * 100)}% used this month`}</small>
      </span>
    </div>
  );
}

export function LiveGarden({ data }: { data: GardenSnapshot }) {
  const [view, setView] = useState<View>('garden');
  const [open, setOpen] = useState<string | null>(null);
  const [rootSite, setRootSite] = useState(SITES[0].id);

  // #roots opens the technical view, so it can be linked to
  useEffect(() => {
    const read = () => setView(window.location.hash === '#roots' ? 'roots' : 'garden');
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  const show = (v: View) => {
    setView(v);
    history.replaceState(null, '', v === 'roots' ? '#roots' : window.location.pathname);
  };
  // a tap outside a card closes it
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !(e.target as Element).closest('.lg-pot') && setOpen(null);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const paid = data.pots.filter((p) => p.site.water === 'barrel');
  const free = data.pots.filter((p) => p.site.water === 'rain');
  const uncounted = data.pots.filter((p) => p.perDay === null).length;

  return (
    <main className={`lg is-${view}`}>
      <header className="lg-top">
        <a className="lg-back" href="/">
          ← calebs.garden
        </a>
        <div className="lg-switch" role="group" aria-label="View">
          <button type="button" aria-pressed={view === 'garden'} onClick={() => show('garden')}>
            Garden
          </button>
          <button type="button" aria-pressed={view === 'roots'} onClick={() => show('roots')}>
            Roots
          </button>
        </div>
      </header>

      <div className="lg-head">
        <h1>{view === 'garden' ? 'The garden' : 'The roots'}</h1>
        {view === 'garden' ? (
          <p className="lg-lead">
            Each pot is one of my sites. This week they served about <b>{fmt(data.perDay)} visits a day</b> for <b>{money(data.monthlyUsd)} a month</b>.
            The goal isn&apos;t a bigger plant. It&apos;s more pots, serving more people, on less water.
          </p>
        ) : (
          <p className="lg-lead">
            Under each pot, the roots: every drop is a request on its way down, and orange is water wasted on requests nobody needed. Tap anything, or open the detailed map for every part and price.
          </p>
        )}
        {data.per1000 !== null && (
          <p className="lg-score">
            <b>{money(data.per1000)}</b> per 1,000 visits
            {data.barrelUsed !== null && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="lg-score-part">
                  the paid barrel is <b>{Math.round(data.barrelUsed * 100)}%</b> used
                </span>
              </>
            )}
          </p>
        )}
      </div>

      <div className="lg-stage">
        <div className="lg-scene" aria-hidden={view !== 'garden'} inert={view !== 'garden' ? true : undefined}>
          <div className="lg-shelf">
            <Barrel used={data.barrelUsed} />
            {[...paid, ...free].map((p) => (
              <Pot key={p.site.id} p={p} open={open === p.site.id} onOpen={() => setOpen(open === p.site.id ? null : p.site.id)} />
            ))}
          </div>
        </div>

        <div className="lg-under" aria-hidden={view !== 'roots'} inert={view !== 'roots' ? true : undefined}>
          <Roots site={SITES.find((x) => x.id === rootSite) ?? SITES[0]} sites={SITES} onSite={setRootSite} active={view === 'roots'} />
        </div>
      </div>

      <footer className="lg-foot">
        {view === 'garden' ? (
          <span>
            A cloud means a free tier, the barrel is the one paid plan, and plant size is visits a day this week (log scale).
            {uncounted > 0 && ` Outlines aren't counted yet.`}
          </span>
        ) : (
          <span>Cloudflare and Upstash prices are their published rates (checked 29 Nov 2026). madtown&apos;s use comes from its database usage page; Dungeon Garden&apos;s from a metered test of a 4-hour game night.</span>
        )}
        <a href="/garden/play">Try running it yourself →</a>
      </footer>
    </main>
  );
}
