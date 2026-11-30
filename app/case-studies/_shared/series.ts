/** The "Small software" series: one hub essay and three case studies drawn from Dungeon Garden and madtown.today. */
export type Piece = {
  slug: string;
  title: string;
  blurb: string;
  /** The day it went out (YYYY-MM-DD), and the last real change to it. */
  date: string;
  updated?: string;
  /** Notes that back this piece up, linked under it once they're out. */
  notes: string[];
};

export const SERIES_NAME = 'Small software';

export const pieces: Piece[] = [
  {
    slug: 'sized-to-its-community',
    title: 'Software sized to its community',
    blurb: 'Why global scale is the wrong default for a lot of software, and what I build instead.',
    date: '2026-11-22',
    notes: ['one-person-fifty-apps', 'can-free-software-pay-for-itself', 'why-i-dont-put-ai-in-my-apps'],
  },
  {
    slug: 'the-browser-is-the-account',
    title: 'The browser is the account',
    blurb: 'How madtown.today and Dungeon Garden let people in without sign-ups, and what that gives up.',
    date: '2026-11-22',
    updated: '2026-11-25',
    notes: ['who-comes-back', 'proving-it-wasnt-ai-written'],
  },
  {
    slug: 'cheap-enough-to-give-away',
    title: 'Cheap enough to give away',
    blurb: 'What it takes for a tool to cost close to nothing when nobody is using it.',
    date: '2026-11-22',
    notes: ['what-madtown-today-actually-costs', 'build-the-meter-first', 'local-radio-for-third-spaces'],
  },
  {
    slug: 'built-for-one-place',
    title: 'Built for one place',
    blurb: 'A homepage for one city and a companion for one table: what changes when you know exactly who it is for.',
    date: '2026-11-22',
    notes: ['who-comes-back', 'three-tests-that-didnt-win', 'ticketing-run-by-cities'],
  },
];

export const pieceUrl = (slug: string) => `/case-studies/${slug}`;
