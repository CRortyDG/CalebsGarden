// The water supplies in the garden game: the ways madtown.today's database could be paid for.
// Every visitor "drinks" the database calls a visit makes. The numbers are rough and say so on
// the page; the barrel's limit is the one c measured (src/madtown-stats.ts).

import { MADTOWN_CAPACITY_PER_DAY, MADTOWN_MONTHLY_USD } from '@/madtown-stats';

/**
 * About how many database calls one visitor-day costs madtown today: ~50 million calls in
 * 1 to 22 November 2026 (Upstash usage tab) over ~350 visitors a day.
 */
export const CALLS_PER_VISIT = 6500;

export type SupplyId = 'can' | 'tap' | 'barrel';

export interface Supply {
  id: SupplyId;
  name: string;
  /** What it is in real life, one line. */
  real: string;
  /** Flat dollars a month. */
  flat: number;
  /** Dollars per visit on top (pay as you go). */
  perVisit: number;
  /** Visits the month's water covers before plants wilt, or Infinity. */
  holds: number;
  pitch: string;
}

export const SUPPLIES: Supply[] = [
  {
    id: 'can',
    name: 'Watering can',
    real: 'The free tier: about 500,000 database calls a month.',
    flat: 0,
    perVisit: 0,
    holds: Math.round(500_000 / CALLS_PER_VISIT),
    pitch: 'Free. Holds about 75 visits for the whole month.',
  },
  {
    id: 'tap',
    name: 'Garden tap',
    real: 'Pay as you go: about 20¢ per 100,000 database calls.',
    flat: 0,
    perVisit: (0.2 * CALLS_PER_VISIT) / 100_000,
    holds: Infinity,
    pitch: 'Never runs dry. You pay for every drop, about 1.3¢ a visit.',
  },
  {
    id: 'barrel',
    name: 'Rain barrel',
    real: 'A fixed plan: the 250 MB Upstash database, a flat $15 a month.',
    flat: MADTOWN_MONTHLY_USD,
    perVisit: 0,
    holds: (MADTOWN_CAPACITY_PER_DAY ?? 2000) * 30,
    pitch: `A flat $${MADTOWN_MONTHLY_USD}. Holds about ${((MADTOWN_CAPACITY_PER_DAY ?? 2000) * 30).toLocaleString('en-US')} visits a month.`,
  },
];

export const supply = (id: SupplyId) => SUPPLIES.find((s) => s.id === id)!;
