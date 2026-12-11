import type { ReactNode } from 'react';
import { Archivo, Fraunces, Source_Serif_4 } from 'next/font/google';
import './tsl.css';

// Shared paper, masthead, section nav and footer for townsquare.software pages.

const display = Fraunces({ subsets: ['latin'], axes: ['opsz'], style: ['normal', 'italic'], variable: '--tsl-display' });
const body = Source_Serif_4({ subsets: ['latin'], weight: ['400', '600'], variable: '--tsl-body' });
const label = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--tsl-label' });

export const SITE = 'https://townsquare.software';
export const CONTACT = 'mailto:caleb@madtown.today?subject=Town%20Square%20Labs';
export const ORG_ID = `${SITE}/#org`;
export const CALEB_ID = 'https://calebs.garden/#caleb';

/** Same escaping as src/identity.ts: keeps "</script>" out of inline JSON-LD. */
export function ldJson(data: unknown) {
  return { __html: JSON.stringify(data).replace(/</g, '\\u003c') };
}

/** The company, as search engines and AI answers should read it. */
export const organization = {
  '@type': 'Organization',
  '@id': ORG_ID,
  name: 'Town Square Labs',
  legalName: 'Town Square Labs LLC',
  url: `${SITE}/`,
  logo: `${SITE}/tsl/icon-512.png`,
  description: 'Independent software company in Madison, Wisconsin. Makes madtown.today and the .today network of daily local sites.',
  foundingDate: '2026',
  foundingLocation: { '@type': 'Place', name: 'Madison, Wisconsin' },
  areaServed: ['Wisconsin', 'Minnesota', 'Illinois', 'Iowa'],
  founder: { '@id': CALEB_ID },
  // Its products (not sameAs: those are other sites, not the company).
  brand: [
    { '@type': 'Brand', name: 'madtown.today', url: 'https://madtown.today' },
    { '@type': 'Brand', name: 'The .today network', url: 'https://townsquare.today' },
  ],
};

export function TslChrome({
  home,
  people,
  children,
}: {
  home: boolean;
  /** People across the .today towns yesterday, live; left out it reads the typed-in "350+ each morning". */
  people?: number;
  children: ReactNode;
}) {
  // On the home page the nav jumps within the page; elsewhere it goes back to it.
  const at = (id: string) => (home ? `#${id}` : `/#${id}`);
  return (
    <div className={`tsl ${display.variable} ${body.variable} ${label.variable}`}>
      <div className="strip">
        <div className="page label">
          <span>Independent software company</span>
          <a href={at('contact')}>Work with us &rarr;</a>
        </div>
      </div>

      <div className="page">
        <header className="mast">
          <div className="ear">
            <span className="label">Today&rsquo;s forecast</span>
            <b>Neighborly</b>
            {people ? `${people.toLocaleString('en-US')} people played yesterday` : '350+ people each morning'}
          </div>
          {home ? (
            <h1 className="name">
              Town Square<i>LABS</i>
            </h1>
          ) : (
            <a className="name" href="/">
              Town Square<i>LABS</i>
            </a>
          )}
          <div className="ear r">
            <span className="label">Est. 2026</span>
            <b>Vol. 1, No. 1</b>
            Madison, Wisconsin
          </div>
        </header>
        <nav className="sections label" aria-label="Sections">
          <a href={at('flagship')}>Flagship</a>
          <a href={at('network')}>The network</a>
          <a href={at('for')}>Who it&rsquo;s for</a>
          <a href="/about">About</a>
          <a href={at('contact')}>Classifieds</a>
        </nav>

        {children}

        <footer className="label">
          <span>&copy; 2026 Town Square Labs LLC</span>
          <span>
            <a href="/about">About</a> &middot; Founded by <a href="/about#caleb">Caleb Rortvedt</a> &middot;{' '}
            <a href="https://calebs.garden">calebs.garden</a>
          </span>
        </footer>
      </div>
    </div>
  );
}
