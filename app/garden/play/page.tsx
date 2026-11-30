import type { Metadata } from 'next';
import Link from 'next/link';
import '../../case-studies/_shared/case-study.css';
import { MADTOWN_EVENTS } from '@/madtown-events';
import { getMadtownTimeline } from '@/madtown-timeline';
import { LEAF, type GameDay } from '@/garden-game/GardenGame';
import { Levels } from '@/garden-game/Levels';
import { withExamples } from '@/garden-game/sim';
import { CALLS_PER_VISIT, WORKER_REQUESTS_PER_VISIT } from '@/garden-game/economy';

export const revalidate = 900; // like /madtown: the timeline fetch itself is kept for 12 hours

const description =
  'Five short levels on what it costs to keep a website up, from one visitor to millions, on madtown.today’s real numbers. Then run the whole garden yourself.';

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
    .map((d) => withExamples(d.date, d.visitors!, MADTOWN_EVENTS.find((e) => e.date === d.date)?.title));

  return (
    <main className="cs cs-essay">
      <p className="back">
        <Link href="/garden">← the garden</Link>
      </p>
      <header className="cs-head">
        <p className="cs-kicker">A small game</p>
        <h1>Keep it green</h1>
        <p className="cs-dek">What does it actually cost to keep a website up? Five short levels, from one visitor to millions, on madtown.today&apos;s real numbers.</p>
      </header>

      {days.length > 7 ? (
        <Levels days={days} />
      ) : (
        <p>madtown.today&apos;s numbers couldn&apos;t be read just now. The garden tries again every 15 minutes.</p>
      )}

      <details className="gg-how">
        <summary>
          <h2>How the numbers work</h2>
          <span>Where every number comes from, and what isn&apos;t counted</span>
        </summary>
      <p>
        The visitors are real: madtown.today&apos;s daily counts, the same ones behind <Link href="/madtown">day by day</Link>. A visitor is one browser on one
        Madison day, and on madtown a leaf is {LEAF} of them (the smaller pots use smaller leaves, and each pot says how many). In level 5, after the real months, it grows: four made-up months at 10, 100, 1,000 and 10,000 times the last four weeks, up to a few million people a day. They say they're made up; the prices and limits are real.
      </p>
      <p>
        Dungeon Garden and calebs.garden don&apos;t publish counts, so they play an example: ten tables of six playing one night a week each, and a few dozen
        readers a day. Dungeon Garden&apos;s costs per session are measured: its capacity report replayed a four-hour session (a DM laptop, a TV and five
        phones) on the real code and counted every request, row and upload. That&apos;s also where the 12-sessions-a-day limit for older tables comes from.
      </p>
      <p>
        madtown&apos;s water is the database. Today one visitor-day costs madtown about {CALLS_PER_VISIT.toLocaleString('en-US')} database calls, mostly open tabs asking
        whether anything changed. Levels 1 and 4 draw each ask as about 7 database calls; that split is my estimate, the 6,500 a day is measured. The can, tap and barrel are Upstash&apos;s free tier, pay-as-you-go price and the $15 fixed plan I&apos;m on, and the
        barrel&apos;s limit is the one I measured on it. The greenhouse is Vercel, priced from one real billing cycle: a $20 minimum, plus logging, functions and
        builds that grow with traffic.
      </p>
      <p>
        The digs are the steps in <Link href="/notes/what-madtown-today-actually-costs">the migration plan</Link>, with my own guesses at how long each takes.
        After the well, a visit is about 5 requests to a Durable Object instead of thousands of database calls; after the move, about {WORKER_REQUESTS_PER_VISIT}{' '}
        requests to a Worker on Cloudflare&apos;s $5 plan. Those are estimates until the move happens. A real site wouldn&apos;t wilt all at
        once, it would start failing for some people, but that&apos;s what the brown leaves stand for.
      </p>
      <p>
        At the big sizes, three limits do the work. Upstash&apos;s fixed plans answer 10,000 to 16,000 calls a second, which at today&apos;s 4-second poll, with a
        morning rush three times the average, is about 44,000 to 70,000 people a day. One Durable Object handles about 1,000 requests a second, so one room tops
        out around 1.4 million people a day, at my guess of 20 room events a person. Workers charge for requests and CPU time but not bandwidth. Vercel&apos;s
        bandwidth past what the plan includes isn&apos;t counted, so its big-month bills are, if anything, low. Prices and limits were checked on 29 November 2026.
      </p>
      </details>
    </main>
  );
}
