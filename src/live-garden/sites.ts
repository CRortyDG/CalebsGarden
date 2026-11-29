// The pots in the live garden (/garden): one per site, what it costs, and its roots: an
// architecture map of what one visit touches and what each request costs.
//
// What's safe to show: public architecture and public price lists. Left out on purpose:
// rate-limit thresholds, key names, internal or admin routes, hostnames other than the
// public site, and anything about how abuse is detected.
//
// Sources: madtown.today's code (lib/room.ts FAST_POLL_MS, lib/presence.ts HEARTBEAT_MS and
// its command counts) and Upstash usage tab, 1 to 22 November 2026; Dungeon Garden's
// src/shared/hosting.ts (Cloudflare's published Workers Paid prices, checked 2026-11-15).

import { MADTOWN_CAPACITY_PER_DAY, MADTOWN_MONTHLY_USD } from '@/madtown-stats';

export type Water = 'barrel' | 'rain';
export type Crop = 'tomato' | 'pumpkin' | 'sunflower' | 'herbs';

/** The diagram's rows, top to bottom: just under the soil down to the deepest roots. */
export const TIERS = ['On your device', 'At the edge', 'Doing the work', 'Where it lives'] as const;
export type Tier = 0 | 1 | 2 | 3;

export type Layer = 'requests' | 'cost' | 'data' | 'limits' | 'planned';
export const LAYERS: { id: Layer; label: string; hint: string }[] = [
  { id: 'requests', label: 'Requests', hint: 'what travels down each root, and how often' },
  { id: 'cost', label: 'Cost', hint: 'what each part and each request costs' },
  { id: 'data', label: 'Data', hint: 'what is kept, and where' },
  { id: 'limits', label: 'Limits', hint: 'what runs out first' },
  { id: 'planned', label: 'Planned', hint: 'roots that are not grown yet' },
];

export interface RootNode {
  id: string;
  name: string;
  tier: Tier;
  /** The technology, always shown. */
  tech: string;
  cost?: string;
  data?: string;
  limits?: string;
  /** Not built yet: shown only with the Planned layer. */
  planned?: boolean;
}

export interface RootEdge {
  from: string;
  to: string;
  /** Requests layer: what travels along it, and how often. */
  label: string;
  /** Cost layer: what one of them costs. */
  cost?: string;
  /** Traffic nobody asked for. */
  leak?: boolean;
  planned?: boolean;
}

/** One line of "one visit, itemized". */
export interface VisitItem {
  what: string;
  often: string;
  /** What it uses, in the billed unit. */
  uses: string;
  /** What that costs, as a price. */
  each: string;
}

export interface SiteRoots {
  nodes: RootNode[];
  edges: RootEdge[];
  items: VisitItem[];
  /** The headline: one visit, or one request, in money. */
  perVisit: string;
  /** One line on where the money goes. */
  note: string;
}

export interface Site {
  id: string;
  name: string;
  href: string;
  what: string;
  crop: Crop;
  /** dollars a month that this site's own traffic costs */
  monthlyUsd: number;
  water: Water;
  /** What the water is, one line. */
  waterNote: string;
  roots: SiteRoots;
}

/** About how many database commands one madtown visitor-day makes (Upstash usage tab, 1 to 22 November 2026). */
export const MADTOWN_COMMANDS_PER_VISIT = 6500;
/** About 50 million commands in 22 days, scaled to 30. */
const MADTOWN_COMMANDS_PER_MONTH = 68_000_000;
const perMillion = (MADTOWN_MONTHLY_USD / MADTOWN_COMMANDS_PER_MONTH) * 1e6; // about $0.22
const cmd = (n: number) => `$${((perMillion * n) / 1e6).toFixed(7).replace(/0+$/, '')}`;

export const SITES: Site[] = [
  {
    id: 'madtown',
    name: 'madtown.today',
    href: 'https://madtown.today',
    what: 'A daily homepage: four puzzles, a question for the town, a Gazette.',
    crop: 'tomato',
    monthlyUsd: MADTOWN_MONTHLY_USD,
    water: 'barrel',
    waterNote: `A flat $${MADTOWN_MONTHLY_USD} database plan that carries about ${(MADTOWN_CAPACITY_PER_DAY ?? 2000).toLocaleString('en-US')} people a day.`,
    roots: {
      nodes: [
        {
          id: 'tab',
          name: 'Your browser tab',
          tier: 0,
          tech: 'React; a random browser id in local storage instead of an account',
          data: 'Your streaks and saved games stay in this browser',
        },
        {
          id: 'edge',
          name: 'CDN',
          tier: 1,
          tech: 'Static files and cached pages',
          cost: 'not counted here',
          limits: 'Only approved sites may frame the embed games',
        },
        {
          id: 'next',
          name: 'Next.js server',
          tier: 2,
          tech: 'Next.js 16: server-rendered pages and about 30 API routes',
          cost: 'not counted here',
          limits: 'Every POST is rate-limited per address; over the limit gets a 429',
        },
        {
          id: 'cron',
          name: 'Daily job',
          tier: 2,
          tech: 'One scheduled check a day (the webring)',
          cost: 'free',
        },
        {
          id: 'redis',
          name: 'Redis',
          tier: 3,
          tech: 'Upstash, 250 MB fixed plan, two regions',
          cost: `$${MADTOWN_MONTHLY_USD} a month, flat; about $${perMillion.toFixed(2)} per million commands at today's use`,
          data: "Daily counters, who's online, the guestbook, the shared canvas, today's puzzles. About 11 MB of 250 MB",
          limits: `50 GB of bandwidth a month runs out first: about ${(MADTOWN_CAPACITY_PER_DAY ?? 2000).toLocaleString('en-US')} people a day. 6 GB used 1 to 22 Nov`,
        },
        {
          id: 'town',
          name: 'Town (Durable Object)',
          tier: 3,
          tech: "One live room over WebSockets that sleeps when nobody's doing anything",
          cost: 'about $0 at this size: billed per message, not per open tab',
          data: "Who's here, waves, live tallies",
          planned: true,
        },
        {
          id: 'public',
          name: 'Public numbers',
          tier: 1,
          tech: 'Counts-only JSON (/api/public-stats, /api/public-timeline)',
          data: 'Totals per day. No ids, ever',
          cost: 'cached; read twice a day by calebs.garden',
        },
      ],
      edges: [
        { from: 'tab', to: 'edge', label: 'the page, then every API call; files come back from the cache', cost: 'not counted here' },
        { from: 'edge', to: 'next', label: "page renders and POSTs, plus a room check every 4 s while 2+ people are on and a heartbeat every 30 s", leak: true },
        { from: 'next', to: 'redis', label: 'about 12 commands per room check, 4 per heartbeat', cost: `${cmd(12)} per room check` },
        { from: 'cron', to: 'redis', label: 'once a day' },
        { from: 'public', to: 'next', label: 'cached; the totals are worked out inside the database, so no ids ever leave it' },
        { from: 'tab', to: 'town', label: 'one WebSocket per tab; a message only when something happens', planned: true },
      ],
      items: [
        { what: 'Heartbeat (am I still here)', often: 'every 30 s while the tab is open', uses: '4 commands (8 on the first)', each: cmd(4) },
        { what: "Room check (Who's here, the canvas)", often: 'every 4 s while 2+ people are on', uses: 'about 12 commands', each: cmd(12) },
        { what: 'A puzzle, a vote, a wave', often: 'when you do something', uses: 'a few commands', each: cmd(4) },
        { what: 'One visitor-day, all in', often: 'measured, 1 to 22 Nov', uses: `about ${MADTOWN_COMMANDS_PER_VISIT.toLocaleString('en-US')} commands`, each: `$${((perMillion * MADTOWN_COMMANDS_PER_VISIT) / 1e6).toFixed(4)}` },
      ],
      perVisit: `About ${((perMillion * MADTOWN_COMMANDS_PER_VISIT) / 1e6 * 100).toFixed(2)}¢ a visitor-day, or about $${perMillion.toFixed(2)} per million database commands, because the $${MADTOWN_MONTHLY_USD} is flat.`,
      note: 'Most commands are open tabs asking whether anything changed. Turn on Planned to see the fix: one room that only talks when something happens.',
    },
  },
  {
    id: 'dungeon-garden',
    name: 'Dungeon Garden',
    href: 'https://dnd.calebs.garden',
    what: 'A D&D table companion: the TV, the phones and the DM screen in one live room.',
    crop: 'pumpkin',
    monthlyUsd: 0,
    water: 'rain',
    waterNote: "Cloudflare's free tier: 100,000 requests a day.",
    roots: {
      nodes: [
        { id: 'screens', name: 'Phones, TV, DM laptop', tier: 0, tech: 'React app; each screen holds one WebSocket', data: 'A seat key per player in the browser, no accounts' },
        { id: 'assets', name: 'Static assets', tier: 1, tech: 'The app itself, served by Cloudflare', cost: 'free and unmetered' },
        {
          id: 'worker',
          name: 'Worker',
          tier: 1,
          tech: 'Cloudflare Worker: the API and the door to each room, about 1 ms of CPU a request',
          cost: '$0.30 per million requests, and $0.02 per million CPU-ms, past the paid plan',
          limits: 'Free tier: 100,000 requests a day, resets at midnight UTC. Creating, joining and guessing codes are rate-limited per address',
        },
        {
          id: 'room',
          name: 'Game room',
          tier: 2,
          tech: 'One Durable Object per table, SQLite inside, hibernating WebSockets',
          cost: '$0.15 per million requests; awake time $12.50 per million GB-s (about 30 ms at 128 MB per event)',
          data: 'The whole game: characters, maps, fights, rolls, the chronicle. Tables untouched for 6 months are deleted',
          limits: 'Free tier: 100,000 room requests and 13,000 GB-s a day; 100,000 rows written',
        },
        { id: 'registry', name: 'Registry', tier: 2, tech: 'One Durable Object that maps table codes to rooms', data: 'Codes and which room they open; nothing about players' },
        {
          id: 'r2',
          name: 'Images and clips',
          tier: 3,
          tech: 'Cloudflare R2 object storage',
          cost: '$4.50 per million uploads; $0.015 per GB-month past 10 GB',
          data: 'Maps, portraits, handouts and intro clips the DM uploads',
          limits: 'A site-wide storage ceiling and a cap on uploads, so no one can run up the bill',
        },
      ],
      edges: [
        { from: 'screens', to: 'assets', label: 'the app, once', cost: 'free' },
        { from: 'screens', to: 'worker', label: 'join, upload, a few API calls', cost: '$0.0000003 each' },
        { from: 'worker', to: 'room', label: 'one live connection per screen; messages billed 20 to 1', cost: '$0.0000075 per message' },
        { from: 'worker', to: 'registry', label: 'look up a table code' },
        { from: 'room', to: 'r2', label: 'an upload per image', cost: '$0.0000045 each' },
      ],
      items: [
        { what: 'Opening the app', often: 'once per screen', uses: 'static files', each: '$0' },
        { what: 'Joining a table', often: 'once per screen', uses: '1 Worker request + 1 room request', each: '$0.00000045' },
        { what: 'A roll, a move, a hit', often: 'when someone acts', uses: '1 socket message (1/20 of a request) + ~30 ms awake', each: '$0.00000055' },
        { what: 'Keep-alive ping', often: 'every few seconds per screen', uses: 'answered without waking the room', each: '$0' },
        { what: 'An image upload', often: 'when the DM adds one', uses: '1 Worker request + 1 R2 write', each: '$0.0000048' },
      ],
      perVisit: 'About $0.30 per million requests on the paid plan. A whole session fits in the free tier, so today it costs $0.',
      note: "The cost follows what people do, not how long a tab stays open: a quiet table is asleep and isn't billed.",
    },
  },
  {
    id: 'calebs-garden',
    name: 'calebs.garden',
    href: '/',
    what: 'This site: projects, case studies and notes.',
    crop: 'sunflower',
    monthlyUsd: 0,
    water: 'rain',
    waterNote: 'Pages built ahead of time and served from a cache.',
    roots: {
      nodes: [
        { id: 'reader', name: 'Your browser', tier: 0, tech: 'Plain HTML first; the vines and stems draw on top once scripts run', data: 'Your theme choice, in this tab only' },
        { id: 'cdn', name: 'CDN cache', tier: 1, tech: 'Pre-built pages and link-preview images', cost: 'free' },
        { id: 'build', name: 'Next.js rebuild', tier: 2, tech: 'Incremental regeneration: a page rebuilds at most every 15 minutes to 12 hours', cost: 'free' },
        { id: 'mtt', name: "madtown's public numbers", tier: 3, tech: 'Counts-only JSON, cached 12 hours', data: 'Daily totals; never per person' },
      ],
      edges: [
        { from: 'reader', to: 'cdn', label: 'one request per page, answered from the cache', cost: '$0' },
        { from: 'cdn', to: 'build', label: 'only when a page is stale' },
        { from: 'build', to: 'mtt', label: 'at most twice a day, however many people read' },
      ],
      items: [
        { what: 'Reading a page', often: 'per page', uses: 'one cached file', each: '$0' },
        { what: 'Rebuilding a page', often: 'at most every 15 min', uses: 'one server render', each: '$0' },
        { what: "Fetching madtown's numbers", often: 'twice a day', uses: 'one request', each: '$0' },
      ],
      perVisit: '$0 a request: the pages are files, served from a cache.',
      note: 'Readers never reach a database, so a thousand more readers cost nothing.',
    },
  },
  {
    id: 'seedlings',
    name: 'Seedling tools',
    href: '/#seedlings',
    what: 'The writing desk and the reel maker: small tools that run in your browser.',
    crop: 'herbs',
    monthlyUsd: 0,
    water: 'rain',
    waterNote: 'Nothing to pay for: the work happens on your device.',
    roots: {
      nodes: [
        { id: 'device', name: 'Your browser', tier: 0, tech: 'Desk: records keystrokes and pauses. Reels: finds the beat, cuts, records the canvas with MediaRecorder', data: 'Drafts in IndexedDB on your device; your photos and clips never upload' },
        { id: 'files', name: 'The page itself', tier: 1, tech: 'Downloaded once, like any page', cost: 'free' },
      ],
      edges: [{ from: 'device', to: 'files', label: 'one download; nothing comes back', cost: '$0' }],
      items: [
        { what: 'Opening a tool', often: 'once', uses: 'one cached page', each: '$0' },
        { what: 'Writing, cutting, exporting', often: 'as much as you like', uses: 'your device', each: '$0' },
      ],
      perVisit: '$0: there is no server doing the work.',
      note: 'The cheapest root is no root: work that can happen on your device stays there.',
    },
  },
];
