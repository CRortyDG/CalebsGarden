import type { Metadata } from 'next';
import { SealedPage } from '../../p/SealedPage';

// Private pages on townsquare.software (rewritten from /p there). Same sealed pages as
// calebs.garden/p, under the company's name and icons instead of the garden's.
export const metadata: Metadata = {
  title: { absolute: 'Town Square Labs' },
  applicationName: 'Town Square Labs',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
  icons: {
    icon: [
      { url: '/tsl/beaker.svg', type: 'image/svg+xml' },
      { url: '/tsl/favicon-32.png', sizes: '32x32', type: 'image/png' },
    ],
    apple: { url: '/tsl/apple-touch-icon.png', sizes: '180x180' },
  },
  openGraph: { type: 'website', title: 'Town Square Labs', url: 'https://townsquare.software/', images: ['/tsl/icon-512.png'] },
  twitter: { card: 'summary' },
};

export default function TslPrivatePage() {
  return <SealedPage />;
}
