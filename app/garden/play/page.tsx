import type { Metadata } from 'next';
import Link from 'next/link';
import '../../case-studies/_shared/case-study.css';
import { MADTOWN_EVENTS } from '@/madtown-events';
import { getMadtownTimeline } from '@/madtown-timeline';
import { GardenGame, LEAF, type GameDay } from '@/garden-game/GardenGame';
import { CALLS_PER_VISIT, WORKER_REQUESTS_PER_VISIT } from '@/garden-game/economy';

export const revalidate = 900; // like /madtown: the timeline fetch itself is kept for 12 hours

const description =
  'A small game on madtown.today’s real visitor numbers: every leaf is people who visited, and every drop of water is what the site costs. Pick how to pay for it, dig the fixes I’ve planned, and keep the garden green for as little as you can.';

export const metadata: Metadata = {
  title: 'Keep it green',
  description,
  alternates: { canonical: '/garden/play' },
  openGraph: { type: 'article', title: 'Keep it green · calebs.garden', description, url: '/garden/play' },
};

export default async function GardenPlayPage() {
  const data = await getMadtownTimeline();
  // whole days with a count, oldest first; the timeline's day one is partial, so it starts the day after
  const days: GameDay[] = (data?.days ?? [])
    .filter((d) => d.visitors !== null)
    .slice(1)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({ date: d.date, visitors: d.visitors!, event: MADTOWN_EVENTS.find((e) => e.date === d.date)?.title }));

  return (
    <main className="cs cs-essay">
      <p className="back">
        <Link href="/garden">← the garden</Link>
      </p>
      <header className="cs-head">
        <p className="cs-kicker">A small game</p>
        <h1>Keep it green</h1>
        <p className="cs-dek">Run madtown.today yourself, on its real visitors, and try to serve everyone for less than I do.</p>
      </header>

      {days.length > 7 ? (
        <GardenGame days={days} />
      ) : (
        <p>madtown.today&apos;s numbers couldn&apos;t be read just now. The garden tries again every 15 minutes.</p>
      )}

      <h2>How the numbers work</h2>
      <p>
        The visitors are real: madtown.today&apos;s daily counts, the same ones behind <Link href="/madtown">day by day</Link>. A visitor is one browser on one
        Madison day, and a leaf is {LEAF} of them. The made-up busy month at the end is the last four weeks again, ten times over, and says so.
      </p>
      <p>
        The water is the database. Today one visitor-day costs madtown about {CALLS_PER_VISIT.toLocaleString('en-US')} database calls, mostly open tabs asking
        whether anything changed. The can, tap and barrel are Upstash&apos;s free tier, pay-as-you-go price and the $15 fixed plan I&apos;m on, and the
        barrel&apos;s limit is the one I measured on it. The greenhouse is Vercel, priced from one real billing cycle: a $20 minimum, plus logging, functions and
        builds that grow with traffic.
      </p>
      <p>
        The digs are the steps in <Link href="/notes/what-madtown-today-actually-costs">the migration plan</Link>, with my own guesses at how long each takes.
        After the well, a visit is about 5 requests to a Durable Object instead of thousands of database calls; after the move, about {WORKER_REQUESTS_PER_VISIT}{' '}
        requests to a Worker on Cloudflare&apos;s $5 plan. Those are estimates until the move happens. Prices were checked on 29 November 2026. A real site
        wouldn&apos;t wilt all at once, it would start failing for some people, but that&apos;s what the brown leaves stand for.
      </p>
    </main>
  );
}
