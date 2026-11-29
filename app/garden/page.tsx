import type { Metadata } from 'next';
import { LiveGarden } from '@/live-garden/LiveGarden';
import { getLiveGarden } from '@/live-garden/data';

// Rebuilt every 15 minutes; the site feeds underneath are kept for 12 hours, so each site is
// asked at most twice a day.
export const revalidate = 900;

const description =
  'All of my sites as one live garden: each pot is a site, each plant is its visits a day, and the water is what it costs. Switch to Roots for what every request costs under the hood.';

export const metadata: Metadata = {
  title: 'The garden',
  description,
  alternates: { canonical: '/garden' },
  openGraph: { type: 'website', title: 'The garden · calebs.garden', description, url: '/garden' },
};

export default async function GardenPage() {
  const data = await getLiveGarden();
  return <LiveGarden data={data} />;
}
