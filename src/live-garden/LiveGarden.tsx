'use client';

// The live garden: every site is a pot, each plant is that site's visits a day, free tiers
// are rain and the paid bill is a rain barrel. "Roots" turns it into the technical view:
// under each pot, what one visit does and what each request costs.

import './live-garden.css';
import { useEffect, useState } from 'react';
import { seededRandom, seedFrom } from '@/overgrowth/vines';
import type { GardenSnapshot, PotNumbers } from './data';

type View = 'garden' | 'roots';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const money = (n: number) => (n >= 10 || Number.isInteger(n) ? `$${fmt(n)}` : `$${n.toFixed(2)}`);
/** Counts under 10 aren't shown exactly, the same rule as madtown's public stats. */
const people = (n: number) => (n < 10 ? 'under 10' : fmt(n));

/** Plant height, 0..1: log scale so 10 and 1,000 visits a day both read. */
const size = (perDay: number) => Math.max(0.12, Math.min(1, Math.log10(1 + perDay) / Math.log10(1 + 2000)));

function Plant({ id, perDay }: { id: string; perDay: number | null }) {
  const R = seededRandom(seedFrom(id));
  const ghost = perDay === null;
  const h = 40 + (ghost ? 0.55 : size(perDay)) * 150; // stem length in the 190-high plant area
  const top = 192 - h;
  const sway = (R() - 0.5) * 30;
  const stem = `M80 192 C ${80 + sway * 0.2} ${192 - h * 0.35}, ${80 + sway} ${192 - h * 0.7}, ${80 + sway * 0.6} ${top}`;
  // leaves along the stem; more for more visits, a fixed handful for a pot not counted yet
  const count = ghost ? 8 : Math.max(4, Math.min(34, Math.round(Math.sqrt(perDay ?? 0) * 1.6)));
  const leaves = Array.from({ length: count }, (_, k) => {
    const t = 0.15 + (k / count) * 0.85;
    // a point on the cubic, roughly
    const u = 1 - t;
    const x = u * u * u * 80 + 3 * u * u * t * (80 + sway * 0.2) + 3 * u * t * t * (80 + sway) + t * t * t * (80 + sway * 0.6);
    const y = u * u * u * 192 + 3 * u * u * t * (192 - h * 0.35) + 3 * u * t * t * (192 - h * 0.7) + t * t * t * top;
    const side = k % 2 ? 1 : -1;
    const len = 12 + (1 - t) * 10 + R() * 5;
    const a = side * (35 + R() * 25) - 90 + (side > 0 ? 90 : -90) * 0.4;
    return { x, y, len, a, k, light: R() < 0.5 };
  });
  return (
    <g className={`lg-plant ${ghost ? 'is-ghost' : ''}`}>
      <path className="lg-stem" d={stem} />
      {leaves.map((l) => (
        <path
          key={l.k}
          className={`lg-leaf ${l.light ? 'is-light' : ''}`}
          style={{ '--d': `${0.25 + l.k * 0.035}s` } as React.CSSProperties}
          transform={`translate(${l.x.toFixed(1)} ${l.y.toFixed(1)}) rotate(${l.a.toFixed(0)})`}
          d={`M0 0 Q${l.len * 0.5} ${-l.len * 0.38} ${l.len} 0 Q${l.len * 0.5} ${l.len * 0.38} 0 0`}
        />
      ))}
      {!ghost && <circle className="lg-bloom" cx={80 + sway * 0.6} cy={top - 3} r={perDay! >= 100 ? 6 : 4} />}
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
          <Plant id={s.id} perDay={p.perDay} />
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
        <path className="lg-pipe" d="M98 226 H150" />
      </svg>
      <span className="lg-barrel-label">
        Paid water
        <small>{used === null ? 'the database plan' : `${Math.round(used * 100)}% used this month`}</small>
      </span>
    </div>
  );
}

function Roots({ p }: { p: PotNumbers }) {
  const r = p.site.roots;
  return (
    <section className="lg-roots-col" aria-labelledby={`lg-roots-${p.site.id}`}>
      <h2 id={`lg-roots-${p.site.id}`}>{p.site.name}</h2>
      <ol className="lg-root-list">
        {r.nodes.map((n, i) => (
          <li key={n.name} className={n.planned ? 'is-planned' : ''}>
            <div className="lg-node">
              <b>{n.name}</b>
              <span>{n.what}</span>
              <span className="lg-node-cost">{n.cost}</span>
            </div>
            {r.links[i] && (
              <p className={`lg-link ${r.links[i].leak ? 'is-leak' : ''} ${r.nodes[i + 1]?.planned ? 'is-planned' : ''}`}>
                <svg viewBox="0 0 24 56" aria-hidden="true">
                  <path d={`M12 0 C ${i % 2 ? 4 : 20} 18, ${i % 2 ? 20 : 4} 38, 12 56`} />
                </svg>
                <span>{r.links[i].label}</span>
              </p>
            )}
          </li>
        ))}
      </ol>
      <p className="lg-per-request">{r.perRequest}</p>
      <p className="lg-roots-note">{r.note}</p>
    </section>
  );
}

export function LiveGarden({ data }: { data: GardenSnapshot }) {
  const [view, setView] = useState<View>('garden');
  const [open, setOpen] = useState<string | null>(null);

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
            What one visit touches under each pot, and what each request costs. Dashed roots are planned; the orange one is a leak.
          </p>
        )}
        {data.per1000 !== null && (
          <p className="lg-score">
            <b>{money(data.per1000)}</b> per 1,000 visits
            {data.barrelUsed !== null && (
              <>
                <span aria-hidden="true"> · </span>the paid barrel is <b>{Math.round(data.barrelUsed * 100)}%</b> used
              </>
            )}
          </p>
        )}
      </div>

      <div className="lg-stage">
        <div className="lg-scene" aria-hidden={view !== 'garden'} inert={view !== 'garden' ? true : undefined}>
          <div className="lg-sky" aria-hidden="true">
            <span className="lg-cloud">
              <svg viewBox="0 0 120 48">
                <path d="M16 40 Q2 40 6 28 Q8 18 22 20 Q26 6 44 8 Q56 0 68 10 Q84 4 92 18 Q112 16 112 30 Q114 42 98 40 Z" />
              </svg>
              <small>Free tiers fall as rain</small>
            </span>
            <span className="lg-rain">
              {Array.from({ length: 26 }, (_, i) => (
                <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i * 0.23) % 1.6}s` } as React.CSSProperties} />
              ))}
            </span>
          </div>
          <div className="lg-shelf">
            <Barrel used={data.barrelUsed} />
            {[...paid, ...free].map((p) => (
              <Pot key={p.site.id} p={p} open={open === p.site.id} onOpen={() => setOpen(open === p.site.id ? null : p.site.id)} />
            ))}
          </div>
        </div>

        <div className="lg-under" aria-hidden={view !== 'roots'} inert={view !== 'roots' ? true : undefined}>
          {data.pots.map((p) => (
            <Roots key={p.site.id} p={p} />
          ))}
        </div>
      </div>

      <footer className="lg-foot">
        {view === 'garden' ? (
          <span>
            Plant size is visits a day this week, on a log scale. Tap a pot for its numbers.
            {uncounted > 0 && ` ${uncounted} pots aren't counted yet, so they're drawn as outlines.`}
          </span>
        ) : (
          <span>Cloudflare prices are its published paid rates (checked 15 Nov 2026). madtown&apos;s come from its database usage page.</span>
        )}
        <a href="/garden/play">Try running it yourself →</a>
      </footer>
    </main>
  );
}
