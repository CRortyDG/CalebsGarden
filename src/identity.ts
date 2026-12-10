import { experience, site } from './projects';

/**
 * Who writes this site, as schema.org data for search engines and AI readers. Every
 * article points its author at PERSON_ID, so the notes, case studies and /experience
 * all resolve to the same person instead of an unconnected "Caleb" on each page.
 */
export const SITE = 'https://calebs.garden';
export const PERSON_ID = `${SITE}/#caleb`;
export const WEBSITE_ID = `${SITE}/#website`;

/** Short reference used as `author` / `publisher` on each article. */
export const AUTHOR = site.authorName;
export const authorRef = { '@type': 'Person', '@id': PERSON_ID, name: AUTHOR, url: `${SITE}/experience` };

export const person = {
  '@type': 'Person',
  '@id': PERSON_ID,
  name: AUTHOR,
  givenName: 'Caleb',
  familyName: 'Rortvedt',
  url: `${SITE}/experience`,
  email: site.links.find((l) => l.href.startsWith('mailto:'))?.href.replace(/^mailto:/, ''),
  jobTitle: experience[0]?.role,
  description: site.intro,
  homeLocation: { '@type': 'Place', name: 'Madison, Wisconsin' },
  knowsAbout: [
    'Small community software',
    'Local-first and account-free web apps',
    'Low-cost hosting',
    'Next.js',
    'Cloudflare Workers and Durable Objects',
    'Kubernetes and Terraform',
    'Tabletop role-playing game tools',
  ],
  // Caleb's company. Same @id as the Organization on townsquare.software, so the two sites connect.
  worksFor: {
    '@type': 'Organization',
    '@id': 'https://townsquare.software/#org',
    name: 'Town Square Labs',
    url: 'https://townsquare.software/',
  },
  sameAs: [site.github, 'https://townsquare.software/about'],
};

export const website = {
  '@type': 'WebSite',
  '@id': WEBSITE_ID,
  name: site.name,
  url: SITE,
  inLanguage: 'en-US',
  author: { '@id': PERSON_ID },
  publisher: { '@id': PERSON_ID },
};

/** JSON for a <script type="application/ld+json">, with "<" escaped so text can't close the tag. */
export const ldJson = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');
