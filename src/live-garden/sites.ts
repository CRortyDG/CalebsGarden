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

import { MADTOWN_CAPACITY_PER_DAY, MADTOWN_DB_PLAN_USD, MADTOWN_MONTHLY_USD } from '@/madtown-stats';

export type Water = 'barrel' | 'rain';
export type Crop = 'tomato' | 'pumpkin' | 'sunflower' | 'herbs';

/** The diagram's rows, top to bottom: just under the soil down to the deepest roots. */
export const TIERS = ['On your device', 'At the edge', 'Doing the work', 'Where it lives'] as const;
export type Tier = 0 | 1 | 2 | 3;

export type Layer = 'requests' | 'wire' | 'cost' | 'data' | 'limits' | 'planned';
export const LAYERS: { id: Layer; label: string; hint: string }[] = [
  { id: 'requests', label: 'Requests', hint: 'what travels down each root, and how often' },
  { id: 'wire', label: 'Wire', hint: 'protocols, timings, and where the code runs' },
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
  /** Wire layer: where the code runs, and how. */
  runs?: string;
  cost?: string;
  data?: string;
  limits?: string;
  /** Not built yet: shown only with the Planned layer. */
  planned?: boolean;
  /** How the picture draws it, when not the usual for its row (bulb, tuber, pool). */
  art?: 'bulb' | 'tuber' | 'pool' | 'geode';
}

export interface RootEdge {
  from: string;
  to: string;
  /** Requests layer: what travels along it, and how often. */
  label: string;
  /** Wire layer: the protocol, the cadence, what's inside. */
  wire?: string;
  /** Cost layer: what one of them costs. */
  cost?: string;
  /** Traffic nobody asked for: what the leak is, in one line. */
  leak?: string;
  /** The picture: drops a second along this root, a rough feel for how busy it is (default 1). */
  flow?: number;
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
const perMillion = (MADTOWN_DB_PLAN_USD / MADTOWN_COMMANDS_PER_MONTH) * 1e6; // about $0.22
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
    waterNote: `A flat $${MADTOWN_DB_PLAN_USD} database plan that carries about ${(MADTOWN_CAPACITY_PER_DAY ?? 2000).toLocaleString('en-US')} people a day.`,
    roots: {
      nodes: [
        {
          id: 'tab',
          name: 'Your browser tab',
          tier: 0,
          tech: 'React; a random browser id in local storage instead of an account',
          runs: 'Your device. Two timers run while the tab is open: one every 30 s, and one every 4 s when someone else is on',
          data: 'Your streaks and saved games stay in this browser, never on the server',
        },
        {
          id: 'edge',
          name: 'CDN',
          tier: 1,
          tech: "Vercel's edge network: static files and cached pages",
          runs: 'The nearest edge location; a cached page never reaches a server',
          cost: 'paid separately, not counted here',
          limits: 'Only approved sites may frame the embed games',
        },
        {
          id: 'public',
          name: 'Public numbers',
          tier: 1,
          tech: 'Counts-only JSON (/api/public-stats, /api/public-timeline)',
          runs: 'Cached at the edge, so a burst of readers is one database read',
          data: 'Totals per day. No ids, ever',
          cost: 'cached; read twice a day by calebs.garden',
        },
        {
          id: 'next',
          name: 'Next.js server',
          tier: 2,
          tech: 'Next.js 16: server-rendered pages and about 30 API routes',
          runs: 'Vercel Functions (Node.js), started on demand; one instance serves many requests at once',
          cost: 'paid separately, not counted here',
          limits: 'Every POST is rate-limited per address; over the limit gets a 429',
        },
        {
          id: 'cron',
          name: 'Daily job',
          tier: 2,
          tech: 'One scheduled check a day (the webring)',
          runs: 'A cron trigger calls one route once a day',
          cost: 'free',
        },
        {
          id: 'worker',
          name: 'Worker',
          tier: 2,
          tech: 'The same Next.js app, built for Cloudflare Workers with OpenNext',
          runs: 'V8 isolates in every Cloudflare location; no idle cost',
          cost: '$5 a month covers 10 million requests, then $0.30 per million',
          limits: '10 ms of CPU a request on the free plan, so it needs the paid one',
          planned: true,
        },
        {
          id: 'redis',
          name: 'Redis',
          tier: 3,
          tech: 'Upstash, 250 MB fixed plan, two regions',
          runs: 'A managed Redis reached over HTTPS, not a socket: each call is a REST request',
          cost: `$${MADTOWN_DB_PLAN_USD} a month, flat; about $${perMillion.toFixed(2)} per million commands at today's use`,
          data: "Daily counters, who's online, the guestbook, the shared canvas, today's puzzles. About 11 MB of 250 MB",
          limits: `50 GB of bandwidth a month runs out first: about ${(MADTOWN_CAPACITY_PER_DAY ?? 2000).toLocaleString('en-US')} people a day. Past that, no Upstash plan answers more than about 16,000 commands a second`,
        },
        {
          id: 'town',
          name: 'Town (Durable Object)',
          tier: 3,
          tech: "One live room over WebSockets that sleeps when nobody's doing anything",
          runs: 'One object in one Cloudflare location, with SQLite inside; the Hibernation API keeps sockets open while it sleeps',
          cost: 'about $0 at this size: billed per message, not per open tab',
          data: "Who's here, waves, live tallies; later everything Redis holds",
          limits: 'One object handles roughly 1,000 requests a second; past that, a room per neighbourhood',
          planned: true,
        },
      ],
      edges: [
        {
          from: 'tab',
          to: 'edge', flow: 3,
          label: 'the page, then every API call; files come back from the cache',
          wire: 'HTTPS (HTTP/2 or 3). Pages and files are cached; API calls pass through',
          cost: 'not counted here',
        },
        {
          from: 'edge',
          to: 'next', flow: 5,
          label: 'page renders and POSTs, plus a room check every 4 s while 2+ people are on and a heartbeat every 30 s',
          wire: 'GET /api/room every 4,000 ms; POST /api/presence every 30,000 ms. You count as here for 75 s after your last heartbeat',
          leak: 'Open tabs asking whether anything changed. The answer is almost always no.',
        },
        {
          from: 'next',
          to: 'redis', flow: 4,
          label: 'about 12 commands per room check, 4 per heartbeat',
          wire: 'One HTTPS round trip per pipeline, but every command inside it is billed. A first visit runs as one Lua script, so it is counted exactly once',
          cost: `${cmd(12)} per room check`,
        },
        { from: 'cron', to: 'redis', flow: 0.1, label: 'once a day', wire: 'A handful of commands' },
        {
          from: 'public',
          to: 'next', flow: 0.3,
          label: 'cached; the totals are worked out inside the database, so no ids ever leave it',
          wire: 'GET, kept at the edge; a miss costs a few HyperLogLog counts (PFCOUNT), not a list of people',
        },
        {
          from: 'edge',
          to: 'worker',
          label: 'the same routes, moved; Redis stays where it is at first',
          wire: 'Built and tested on dev.madtown.today first; going back is a DNS change',
          cost: '$0.0000003 a request past 10 million a month',
          planned: true,
        },
        {
          from: 'tab',
          to: 'town',
          label: 'one WebSocket per tab; a message only when something happens',
          wire: 'One upgrade request, then JSON frames both ways. Keep-alive pings are answered by Cloudflare without waking the room',
          cost: 'about $0.0000075 a message (billed 20 to 1)',
          planned: true,
        },
      ],
      items: [
        { what: 'Heartbeat (am I still here)', often: 'every 30 s while the tab is open', uses: '4 commands (8 on the first)', each: cmd(4) },
        { what: "Room check (Who's here, the canvas)", often: 'every 4 s while 2+ people are on', uses: 'about 12 commands', each: cmd(12) },
        { what: 'A puzzle, a vote, a wave', often: 'when you do something', uses: 'a few commands', each: cmd(4) },
        { what: 'One visitor-day, all in', often: 'measured, 1 to 22 Nov', uses: `about ${MADTOWN_COMMANDS_PER_VISIT.toLocaleString('en-US')} commands`, each: `$${((perMillion * MADTOWN_COMMANDS_PER_VISIT) / 1e6).toFixed(4)}` },
      ],
      perVisit: `About ${((perMillion * MADTOWN_COMMANDS_PER_VISIT) / 1e6 * 100).toFixed(2)}¢ a visitor-day, or about $${perMillion.toFixed(2)} per million database commands, because the $${MADTOWN_DB_PLAN_USD} database plan is flat.`,
      note: 'Most commands are open tabs asking whether anything changed: one tab left open for an hour makes about 900 room checks. Turn on Planned to see the fix: a room that only talks when something happens.',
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
        {
          id: 'screens',
          name: 'Phones, TV, DM laptop',
          tier: 0,
          tech: 'React app; each screen holds one WebSocket',
          runs: 'Your devices. A phone that goes to sleep reconnects when it wakes, waiting 1 to 15 s (plus a random bit) between tries',
          data: 'A seat key per player in the browser, no accounts',
        },
        {
          id: 'assets',
          name: 'Static assets',
          tier: 1,
          tech: 'The app itself, served by Cloudflare',
          runs: "Cloudflare's cache; these never start the Worker",
          cost: 'free and unmetered',
        },
        {
          id: 'worker',
          name: 'Worker',
          tier: 1,
          tech: 'Cloudflare Worker: the API and the door to each room, about 1 ms of CPU a request',
          runs: 'V8 isolates in the Cloudflare location nearest you; no idle cost',
          cost: '$0.30 per million requests, and $0.02 per million CPU-ms, past the paid plan',
          limits: 'Free tier: 100,000 requests a day, resets at midnight UTC; this runs out first for new tables. Creating, joining and guessing codes are rate-limited per address',
        },
        {
          id: 'room',
          name: 'Game room',
          tier: 2,
          tech: 'One Durable Object per table, hibernating WebSockets',
          runs: 'One single-threaded object, in one location, for the whole table: every change happens in order, so there are no conflicts to merge. Its own monthly alarm wakes it to check when it was last used',
          cost: '$0.15 per million requests; awake time $12.50 per million GB-s (about 30 ms at 128 MB per event)',
          data: 'A table untouched for 6 months is deleted, with its images',
          limits: 'Free tier: 100,000 room requests and 13,000 GB-s a day',
        },
        {
          id: 'registry',
          name: 'Registry',
          tier: 2,
          tech: 'One Durable Object that maps table codes to rooms',
          runs: 'Called only when a code is looked up or created',
          data: 'Codes and which room they open; nothing about players',
        },
        {
          id: 'sqlite',
          name: 'SQLite',
          tier: 3,
          tech: 'Inside each room: a doc table (one row: the whole game as JSON, with a version) and a ledger table (one row per gold change)',
          runs: 'On the same machine as the room, so a query is a function call, not a network trip',
          cost: 'rows read $0.001 per million, rows written $1.00 per million, past 25 billion and 50 million a month',
          data: 'The whole game: characters, maps, fights, rolls, the chronicle, the ledger',
          limits: 'Free tier: 5 million rows read and 100,000 rows written a day. Rows read runs out first for long campaigns',
        },
        {
          id: 'r2',
          name: 'Images and clips',
          tier: 3,
          art: 'geode',
          tech: 'Cloudflare R2 object storage',
          runs: 'Object storage with no charge for downloads',
          cost: '$4.50 per million uploads; $0.015 per GB-month past 10 GB',
          data: 'Maps, portraits, handouts and intro clips the DM uploads',
          limits: 'A site-wide storage ceiling and a cap on uploads, so no one can run up the bill',
        },
      ],
      edges: [
        { from: 'screens', to: 'assets', flow: 0.3, label: 'the app, once', wire: 'HTTPS GET; hashed file names, so they cache for good', cost: 'free' },
        {
          from: 'screens',
          to: 'worker', flow: 1.2,
          label: 'every command (a roll, a purchase, a scene), the view after a wake, uploads',
          wire: 'HTTPS POST for commands and GET for the view: about 412 a night for 7 screens over 4 hours',
          cost: '$0.0000003 each',
        },
        {
          from: 'worker',
          to: 'room', flow: 1.2,
          label: 'the command, passed on; and one live connection per screen for pushes back',
          wire: "A fetch to the room's stub, then a WebSocket upgrade handed to the room. Pings are answered by Cloudflare without waking it",
          cost: '$0.00000015 a request; pushes down a socket are free',
        },
        { from: 'worker', to: 'registry', flow: 0.2, label: 'look up a table code', wire: 'A call to one object, only on join and create' },
        {
          from: 'room',
          to: 'sqlite', flow: 2.5,
          label: 'on wake: the doc row and every ledger row; on a change: the doc row and any new ledger rows',
          wire: 'About 300 wakes a night. A new table reads about 11,000 rows; at 20 nights in, about 395,000',
          cost: '$0.0004 a night in rows read, at 20 nights in',
          leak: 'Every wake re-reads the whole ledger, so old campaigns cost more than new ones. The fix: read only the newest rows.',
        },
        { from: 'room', to: 'r2', flow: 0.2, label: 'an upload per image', wire: "PUT through the Worker's R2 binding, about 1 MB each", cost: '$0.0000045 each' },
      ],
      items: [
        { what: 'Opening the app', often: 'once per screen', uses: 'static files', each: '$0' },
        { what: 'Joining a table', often: 'once per screen', uses: '1 Worker request + 1 room request + 1 socket', each: '$0.00000045' },
        { what: 'A roll, a purchase, a scene', often: 'when someone acts', uses: '1 Worker request + 1 room request + 1 or 2 rows written; pushed to every screen for free', each: 'about $0.000002' },
        { what: 'A phone waking up', often: 'about 6 times an hour per phone', uses: '1 view refetch; the room wakes and re-reads the ledger', each: '$0.00000045 + rows read' },
        { what: 'Keep-alive ping', often: 'every few seconds per screen', uses: 'answered without waking the room', each: '$0' },
        { what: 'An image upload', often: 'when the DM adds one', uses: '1 Worker request + 1 R2 write', each: '$0.0000048' },
        { what: 'One game night, all in', often: '7 screens, 4 hours, measured', uses: '412 Worker + 387 room requests, 1.6 GB-s, 312 rows written', each: 'about $0.001' },
      ],
      perVisit: 'About a tenth of a cent a game night at paid prices. Whole nights fit in the free tier: about 240 a day for new tables, 12 a day once campaigns are 20 nights in. Today it costs $0.',
      note: "The cost follows what people do, not how long a tab stays open: a quiet table is asleep and isn't billed. Its one leak is reading the past again on every wake.",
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
        { id: 'reader', name: 'Your browser', tier: 0, tech: 'Plain HTML first; the vines and stems draw on top once scripts run', runs: 'Your device: the vines are drawn in code from a seed, not downloaded as images', data: 'Your theme choice, in this tab only' },
        { id: 'cdn', name: 'CDN cache', tier: 1, tech: 'Pre-built pages and link-preview images', runs: "Vercel's edge network, nearest location", cost: 'free' },
        { id: 'build', name: 'Next.js rebuild', tier: 2, tech: 'Incremental regeneration: a page rebuilds at most every 15 minutes to 12 hours', runs: 'A server function, started only to rebuild a stale page', cost: 'free' },
        { id: 'mtt', name: "madtown's public numbers", tier: 3, tech: 'Counts-only JSON, cached 12 hours', runs: 'madtown.today, through its edge cache', data: 'Daily totals; never per person' },
      ],
      edges: [
        { from: 'reader', to: 'cdn', flow: 1, label: 'one request per page, answered from the cache', wire: 'HTTPS GET; the HTML is already built, so the first byte is the page', cost: '$0' },
        { from: 'cdn', to: 'build', flow: 0.15, label: 'only when a page is stale', wire: 'Stale-while-revalidate: the reader gets the old page at once, and the new one is built behind it' },
        { from: 'build', to: 'mtt', flow: 0.06, label: 'at most twice a day, however many people read', wire: 'fetch() with a 12-hour revalidate and a 5 s timeout; a failed read is tried again on the next rebuild' },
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
        { id: 'device', name: 'Your browser', tier: 0, tech: 'Desk: records keystrokes and pauses. Reels: finds the beat, cuts, records the canvas with MediaRecorder', runs: 'Your device: Web Audio for the beat, canvas for the frames, MediaRecorder for the file', data: 'Drafts in IndexedDB on your device; your photos and clips never upload' },
        { id: 'files', name: 'The page itself', tier: 1, tech: 'Downloaded once, like any page', runs: 'The same edge cache as the rest of the site', cost: 'free' },
      ],
      edges: [{ from: 'device', to: 'files', flow: 0.3, label: 'one download; nothing comes back', wire: 'HTTPS GET, once. No API calls, no uploads', cost: '$0' }],
      items: [
        { what: 'Opening a tool', often: 'once', uses: 'one cached page', each: '$0' },
        { what: 'Writing, cutting, exporting', often: 'as much as you like', uses: 'your device', each: '$0' },
      ],
      perVisit: '$0: there is no server doing the work.',
      note: 'The cheapest root is no root: work that can happen on your device stays there.',
    },
  },
];
