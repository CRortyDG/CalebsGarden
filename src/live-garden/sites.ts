// The pots in the live garden (/garden/live): one per site, what it costs, and its roots,
// meaning what one visit does under the hood and what each request costs.
// Prices: madtown's from src/madtown-stats.ts; Dungeon Garden's are Cloudflare's published
// Workers Paid rates, the same ones its Hosting costs box uses (checked 2026-11-15).

import { MADTOWN_CAPACITY_PER_DAY, MADTOWN_MONTHLY_USD } from '@/madtown-stats';

export type Water = 'barrel' | 'rain';

/** One step in a site's roots: a thing that runs, and what it costs. */
export interface RootNode {
  name: string;
  /** What it is, a few words. */
  what: string;
  /** What it costs, plain words. */
  cost: string;
  /** A planned part that isn't built yet. */
  planned?: boolean;
}
/** The line from one node to the next: what travels down it per visit. */
export interface RootLink {
  label: string;
  /** A leak: traffic nobody asked for. */
  leak?: boolean;
}

export interface SiteRoots {
  nodes: RootNode[];
  /** nodes.length - 1 links, between consecutive nodes */
  links: RootLink[];
  /** One line: the cost of one request, or one visit. */
  perRequest: string;
  /** One line on where the money goes. */
  note: string;
}

export interface Site {
  id: string;
  name: string;
  href: string;
  what: string;
  /** dollars a month that this site's own traffic costs */
  monthlyUsd: number;
  water: Water;
  /** What the water is, one line. */
  waterNote: string;
  roots: SiteRoots;
}

/** About how many database commands one madtown visitor-day makes (Upstash usage tab, 1 to 22 November 2026). */
export const MADTOWN_COMMANDS_PER_VISIT = 6500;

export const SITES: Site[] = [
  {
    id: 'madtown',
    name: 'madtown.today',
    href: 'https://madtown.today',
    what: 'A daily homepage: four puzzles, a question for the town, a Gazette.',
    monthlyUsd: MADTOWN_MONTHLY_USD,
    water: 'barrel',
    waterNote: `A flat $${MADTOWN_MONTHLY_USD} database plan that carries about ${(MADTOWN_CAPACITY_PER_DAY ?? 2000).toLocaleString('en-US')} people a day.`,
    roots: {
      nodes: [
        { name: 'Your browser', what: 'An open madtown tab', cost: 'free' },
        { name: 'Next.js site', what: 'Pages and the API', cost: 'not counted here' },
        { name: 'Redis database', what: 'Upstash, 250 MB fixed plan: counters, presence, the guestbook', cost: `$${MADTOWN_MONTHLY_USD} a month, flat` },
        { name: 'Durable Object', what: 'Planned: one live room over WebSockets that sleeps when nobody is doing anything', cost: 'about $0 at this size', planned: true },
      ],
      links: [
        { label: 'a page load, then the room every 4 s while 2+ people are on (15 a minute per tab)', leak: true },
        { label: 'about 12 commands per room check; about 6,500 per visitor a day' },
        { label: 'the plan: room checks move here and stop costing commands' },
      ],
      perRequest: `About 0.14¢ a visit, or about 22¢ per million database commands, because the $${MADTOWN_MONTHLY_USD} is flat.`,
      note: 'Most commands are open tabs asking whether anything changed. That leak is what the move to a Durable Object fixes.',
    },
  },
  {
    id: 'dungeon-garden',
    name: 'Dungeon Garden',
    href: 'https://dnd.calebs.garden',
    what: 'A D&D table companion: the TV, the phones and the DM screen in one live room.',
    monthlyUsd: 0,
    water: 'rain',
    waterNote: "Cloudflare's free tier: 100,000 requests a day.",
    roots: {
      nodes: [
        { name: 'Phones, TV, DM laptop', what: 'Everyone at the table', cost: 'free' },
        { name: 'Cloudflare Worker', what: 'Serves the app and the API, about 1 ms of CPU a request', cost: 'free tier; $0.30 per million after' },
        { name: 'Game room', what: 'One Durable Object per table, holding the live game. Sleeps when nobody plays', cost: '$0.15 per million requests after the free tier' },
        { name: 'Saved game + images', what: 'SQLite inside the room; images and clips in R2', cost: '$1 per million rows written, after 50 million' },
      ],
      links: [
        { label: 'one live connection per screen; messages billed 20 to 1' },
        { label: 'a request when someone acts, nothing while the table is quiet' },
        { label: 'rows written as the game changes; an upload per image' },
      ],
      perRequest: 'About $0.30 per million requests on the paid plan. Today it all fits in the free tier, so $0.',
      note: 'The cost follows what people do, not how long a tab stays open.',
    },
  },
  {
    id: 'calebs-garden',
    name: 'calebs.garden',
    href: '/',
    what: 'This site: projects, case studies and notes.',
    monthlyUsd: 0,
    water: 'rain',
    waterNote: 'Pages built ahead of time, on a free plan.',
    roots: {
      nodes: [
        { name: 'Your browser', what: 'Reading a page', cost: 'free' },
        { name: 'Pre-built pages', what: 'Rebuilt at most twice a day', cost: 'free plan' },
        { name: "madtown's public numbers", what: 'Counts only, read when a page rebuilds', cost: 'free' },
      ],
      links: [{ label: 'one request per page, served from a cache' }, { label: 'twice a day at most, whoever is reading' }],
      perRequest: 'About $0 a request: the pages are files, served from a cache.',
      note: 'Readers never reach a database, so more readers cost nothing.',
    },
  },
  {
    id: 'seedlings',
    name: 'Seedling tools',
    href: '/#seedlings',
    what: 'The writing desk and the reel maker: small tools that run in your browser.',
    monthlyUsd: 0,
    water: 'rain',
    waterNote: 'Nothing to pay for: the work happens on your device.',
    roots: {
      nodes: [
        { name: 'Your browser', what: 'Does all the work: recording, cutting, saving', cost: 'your device' },
        { name: 'The page itself', what: 'Downloaded once, like any page', cost: 'free plan' },
      ],
      links: [{ label: 'one download; your files never leave your device' }],
      perRequest: '$0: there is no server doing the work.',
      note: "The cheapest root is no root: work that can happen on your device stays there.",
    },
  },
];
