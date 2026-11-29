'use client';

// Prototype (?garden= on the home page): the hero's vines carry the real numbers.
// The leaves are people (one per LEAF_PEOPLE a day) and the running cost is water:
//   gauge: a rain gauge staked in the ground, filled to this month's dollars
//   rain:  the month's cost falls once as rain, one drop per DROP_CENTS
//   soil:  a soil-moisture meter: how wet the soil is is how much of what the money
//          carries is still free; the leaves dry toward straw as usage nears it
// All numbers are the same cached daily aggregates the ledger already shows.

import { forwardRef } from 'react';
import { LEAF_PEOPLE } from './vines';
import { DROP_CENTS } from './rain';

export type GardenIdea = 'gauge' | 'rain' | 'soil';
export const GARDEN_IDEAS: GardenIdea[] = ['gauge', 'rain', 'soil'];

const fmt = (n: number) => n.toLocaleString('en-US');
export const leafCount = (people: number) => Math.min(3000, Math.round(people / LEAF_PEOPLE));

export interface WaterNumbers {
  people: number;
  usd: number;
  capacity?: number;
}

/** The ledger line under the tagline, reworded as a key to the picture. */
export function WaterLedger({ idea, n }: { idea: GardenIdea; n: WaterNumbers }) {
  const leaves = (
    <>
      <b>{fmt(leafCount(n.people))}</b> leaves, {LEAF_PEOPLE === 1 ? 'one for each person a day' : `one for every ${LEAF_PEOPLE} people a day`}
    </>
  );
  const dot = <span aria-hidden="true"> · </span>;
  if (idea === 'gauge')
    return (
      <p className="og-ledger">
        {leaves}
        {dot}
        <b>${fmt(n.usd)}</b> of water a month in the gauge
      </p>
    );
  if (idea === 'rain')
    return (
      <p className="og-ledger">
        {leaves}
        {dot}
        <b>{fmt(Math.round((n.usd * 100) / DROP_CENTS))}</b> raindrops, one for every {DROP_CENTS}¢ of the ${fmt(n.usd)} a month
      </p>
    );
  return (
    <p className="og-ledger">
      {leaves}
      {dot}
      <b>${fmt(n.usd)}</b> a month keeps the soil wet for {n.capacity ? <>about {fmt(n.capacity)}</> : 'them'}
    </p>
  );
}

/** The thing in the scene: a rain gauge, a rain canvas or a moisture meter. --grow (0..1) fills it as the vines grow. */
export const WaterScene = forwardRef<HTMLDivElement, { idea: GardenIdea; n: WaterNumbers }>(function WaterScene({ idea, n }, ref) {
  if (idea === 'rain') return <canvas className="og-rain" aria-hidden="true" />;
  if (idea === 'gauge') {
    // the scale runs to the next $5 above the cost, so there is always a little headroom
    const top = Math.max(5, Math.ceil((n.usd + 1) / 5) * 5);
    const ticks = Array.from({ length: top / 5 + 1 }, (_, i) => i * 5);
    const H = 150;
    const y = (usd: number) => 16 + H - (usd / top) * H;
    return (
      <div className="og-water og-gauge" ref={ref} aria-hidden="true">
        <svg viewBox="0 0 84 210" width="84" height="210">
          {/* the stake into the ground */}
          <path d="M30 180v26" stroke="#8a6b4a" strokeWidth="4" strokeLinecap="round" />
          {/* water, clipped to the tube and raised as the vines grow */}
          <clipPath id="og-gauge-tube">
            <rect x="20" y="10" width="20" height="172" rx="10" />
          </clipPath>
          <g clipPath="url(#og-gauge-tube)">
            <rect className="og-gauge-water" x="20" y={y(n.usd)} width="20" height={182 - y(n.usd)} />
          </g>
          <rect x="20" y="10" width="20" height="172" rx="10" fill="none" stroke="#b8c9a8" strokeOpacity="0.55" strokeWidth="1.5" />
          <path d="M25 18v150" stroke="#e9f0df" strokeOpacity="0.18" strokeWidth="2" strokeLinecap="round" />
          {ticks.map((t) => (
            <g key={t}>
              <path d={`M40 ${y(t)}h6`} stroke="#b8c9a8" strokeOpacity="0.6" />
              <text x="50" y={y(t) + 3.5} className="og-water-tick">
                ${t}
              </text>
            </g>
          ))}
        </svg>
        <span className="og-water-label">
          ${fmt(n.usd)}
          <small>a month</small>
        </span>
      </div>
    );
  }
  // soil: wetness is the share of what the money carries that is still free
  const wet = n.capacity ? Math.max(0, Math.min(1, 1 - n.people / n.capacity)) : 0.5;
  const turnTo = -70 + wet * 140;
  return (
    <div className="og-water og-soil" ref={ref} aria-hidden="true" style={{ '--needle': `${turnTo}deg` } as React.CSSProperties}>
      <svg viewBox="0 0 120 170" width="120" height="170">
        <path d="M60 104v62" stroke="#b8c9a8" strokeOpacity="0.6" strokeWidth="3" strokeLinecap="round" />
        <circle cx="60" cy="60" r="48" fill="#131d13" stroke="#27391f" strokeWidth="2" />
        {/* dry (straw) to wet (water) arc */}
        <defs>
          <linearGradient id="og-soil-arc" x1="0" x2="1">
            <stop offset="0" stopColor="#b59a4a" />
            <stop offset="0.5" stopColor="#6fa04c" />
            <stop offset="1" stopColor="#5f95a4" />
          </linearGradient>
        </defs>
        <path d="M23 73a39 39 0 1 1 74 0" fill="none" stroke="url(#og-soil-arc)" strokeWidth="6" strokeLinecap="round" />
        <text x="22" y="92" className="og-water-tick">
          DRY
        </text>
        <text x="82" y="92" className="og-water-tick">
          WET
        </text>
        <g className="og-soil-needle">
          <path d="M60 60V26" stroke="#e9f0df" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="60" cy="60" r="4" fill="#e9f0df" />
        </g>
      </svg>
      <span className="og-water-label">
        {fmt(n.people)}
        <small>of ~{n.capacity ? fmt(n.capacity) : '?'} a day</small>
      </span>
    </div>
  );
});
