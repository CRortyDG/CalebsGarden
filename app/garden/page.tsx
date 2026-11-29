import type { Metadata } from 'next';
import Link from 'next/link';
import '../case-studies/_shared/case-study.css';
import { MADTOWN_EVENTS } from '@/madtown-events';
import { getMadtownTimeline } from '@/madtown-timeline';
import { GardenGame, LEAF, type GameDay } from '@/garden-game/GardenGame';
import { CALLS_PER_VISIT } from '@/garden-game/supplies';

export const revalidate = 900; // like /madtown: the timeline fetch itself is kept for 12 hours

const description =
  'A small game on madtown.today’s real visitor numbers: every leaf is people who visited, and every drop of water is what the site costs. Pick how to pay for the water and keep the garden green.';

export const metadata: Metadata = {
  title: 'Keep it green',
  description,
  alternates: { canonical: '/garden' },
  openGraph: { type: 'article', title: 'Keep it green · calebs.garden', description, url: '/garden' },
};

export default async function GardenPage() {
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
        <Link href="/">← calebs.garden</Link>
      </p>
      <header className="cs-head">
        <p className="cs-kicker">A small game</p>
        <h1>Keep it green</h1>
        <p className="cs-dek">
          This garden is madtown.today. Each plant is one real day since it launched, with a leaf for every {LEAF} people who visited. Every visit drinks
          water, which is the database the site runs on, and water costs money. You choose how to pay for it each month. Run dry and people wilt.
        </p>
      </header>

      {days.length > 7 ? (
        <GardenGame days={days} real="barrel" />
      ) : (
        <p>madtown.today&apos;s numbers couldn&apos;t be read just now. The garden tries again every 15 minutes.</p>
      )}

      <h2>How the numbers work</h2>
      <p>
        The visitors are real: madtown.today&apos;s daily counts, the same ones behind <Link href="/madtown">day by day</Link>. A visitor is one browser on one
        Madison day. The water is rough. One visitor-day costs madtown about {CALLS_PER_VISIT.toLocaleString('en-US')} database calls, mostly open tabs asking
        whether anything changed (<Link href="/notes/what-madtown-today-actually-costs">the note on costs</Link> explains why). The can and the tap use that number
        with the free and pay-as-you-go prices; the barrel&apos;s limit is the one I measured on the real plan. A real site wouldn&apos;t wilt all at once, it
        would start failing for some people, but that&apos;s what the brown leaves stand for.
      </p>
    </main>
  );
}
