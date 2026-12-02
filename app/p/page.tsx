import type { Metadata } from 'next';
import { SealedPage } from './SealedPage';

// Private pages shared by link. Each one is encrypted (scripts/seal-page.mjs) and opens only
// with the key in the link's #fragment, so the repo and the server hold nothing readable.
export const metadata: Metadata = {
  title: 'Private link',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function PrivatePage() {
  return <SealedPage />;
}
