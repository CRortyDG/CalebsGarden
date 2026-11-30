import { projects } from '@/projects';
import { Overgrowth } from '@/overgrowth/Overgrowth';
import { getUsage } from '@/usage';
import type { Metadata } from 'next';
import { livePosts } from './notes/_parts/posts';
import { ldJson, person, website } from '@/identity';

export const metadata: Metadata = { alternates: { canonical: '/', types: { 'application/rss+xml': '/notes/feed.xml' } } };

const homeLd = { '@context': 'https://schema.org', '@graph': [website, person] };

// The live counts are fetched on the server and the page is rebuilt at most twice a day.
export const revalidate = 43200; // REVALIDATE_SECONDS in src/madtown-stats.ts

// The whole page is rendered on the server as real text and links; the stem,
// vines and flowers are drawn on top once scripts run.
export default async function Home() {
  const usage = await getUsage();
  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(homeLd) }} />
      <Overgrowth projects={projects} usage={usage} notes={livePosts().slice(0, 3)} />
    </main>
  );
}
