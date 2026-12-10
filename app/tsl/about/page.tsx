import type { Metadata } from 'next';
import { CALEB_ID, CONTACT, ORG_ID, SITE, TslChrome, ldJson, organization } from '../chrome';

// About Town Square Labs and the people behind it. Served at townsquare.software/about.
// Written so a search engine or an AI answer gets the same plain facts every time:
// same name, same title, same one-line description, linked both ways with calebs.garden.
// Copy rule: short, plain, only things Caleb would say out loud. Deals and partners stay unnamed;
// Caleb's past employers (as on calebs.garden/experience) are fine.

const description =
  'Town Square Labs is an independent software company in Madison, Wisconsin, founded in 2026 by Caleb Rortvedt. It makes madtown.today and the .today network of daily local sites.';

export const metadata: Metadata = {
  title: { absolute: 'About Town Square Labs' },
  description,
  alternates: { canonical: `${SITE}/about` },
  openGraph: { type: 'profile', title: 'About Town Square Labs', description, url: `${SITE}/about` },
};

/** Caleb's public profiles (also his sameAs in the structured data). */
const CALEB_LINKS: { label: string; href: string }[] = [
  { label: 'calebs.garden', href: 'https://calebs.garden' },
  { label: 'Work history', href: 'https://calebs.garden/experience' },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/calebrortvedt/' },
  { label: 'GitHub', href: 'https://github.com/CRortyDG' },
];

/** Co-founder. Caleb OK'd listing her 2026-12-10. Her LinkedIn is private, so no links. */
type Founder = { name: string; title: string; bio: string; links: { label: string; href: string }[] };
const SAM = {
  name: 'Sam Friemuth',
  title: 'Co-founder',
  bio: 'Sam co-founded Town Square Labs with Caleb in 2026.',
  links: [],
} as Founder | null;

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'AboutPage',
      '@id': `${SITE}/about#page`,
      url: `${SITE}/about`,
      name: 'About Town Square Labs',
      description,
      about: { '@id': ORG_ID },
      mainEntity: { '@id': ORG_ID },
    },
    {
      ...organization,
      ...(SAM ? { founder: [{ '@id': CALEB_ID }, { '@type': 'Person', name: SAM.name, jobTitle: SAM.title, worksFor: { '@id': ORG_ID } }] } : {}),
    },
    {
      '@type': 'Person',
      '@id': CALEB_ID,
      name: 'Caleb Rortvedt',
      jobTitle: 'Founder',
      worksFor: { '@id': ORG_ID },
      url: 'https://calebs.garden/experience',
      homeLocation: { '@type': 'Place', name: 'Madison, Wisconsin' },
      description:
        'Founder of Town Square Labs, a software company in Madison, Wisconsin. Made madtown.today, the daily page for Madison. As the only developer at Civic Media, Wisconsin\'s statewide radio network, built the one platform that runs all 25 of its sites.',
      knowsAbout: ['Web development', 'Next.js', 'Cloud infrastructure', 'Local media', 'Daily puzzle games'],
      sameAs: CALEB_LINKS.map((l) => l.href).filter((h) => !h.endsWith('/experience')),
    },
  ],
};

export default function About() {
  return (
    <TslChrome home={false}>
      <script type="application/ld+json" dangerouslySetInnerHTML={ldJson(jsonLd)} />
      <main>
        <section className="front about-front">
          <div>
            <span className="label kicker">About</span>
            <h1 className="headline">
              Who makes <em>the .today sites.</em>
            </h1>
            <p className="deck">
              Town Square Labs is a small software company in Madison, Wisconsin. We make daily local sites, starting with
              madtown.today.
            </p>
            <div className="byline label">Founded 2026 &middot; Madison, Wisconsin</div>
          </div>
        </section>

        <figure className="pull">
          <blockquote>
            Most platforms want 1 million users. I want <em>1,000 users, 1,000 times.</em>
          </blockquote>
          <figcaption className="label">Caleb Rortvedt, Founder</figcaption>
        </figure>

        <section className="row3 people" id="people">
          <div className={SAM ? 'person' : 'person wide'} id="caleb">
            <span className="label">Founder</span>
            <h2>Caleb Rortvedt</h2>
            <p>
              Caleb started Town Square Labs in 2026, after madtown.today took off. He builds the products himself, from
              the games to the servers they run on.
            </p>
            <p>
              He has spent about eight years building for the web in Madison. As the only developer at Civic
              Media, Wisconsin&rsquo;s statewide radio network, he built the one platform that runs all 25 of its
              sites. Before that he
              ran hosting for more than 150 client sites at Design.Garden. Today he is also a banking infrastructure
              engineer.
            </p>
            <p className="links label">
              {CALEB_LINKS.map((l, i) => (
                <span key={l.href}>
                  {i > 0 && ' · '}
                  <a href={l.href} rel="me">
                    {l.label}
                  </a>
                </span>
              ))}
            </p>
          </div>
          {SAM ? (
            <div className="person" id="sam">
              <span className="label">{SAM.title}</span>
              <h2>{SAM.name}</h2>
              <p>{SAM.bio}</p>
              {SAM.links.length > 0 && (
                <p className="links label">
                  {SAM.links.map((l, i) => (
                    <span key={l.href}>
                      {i > 0 && ' · '}
                      <a href={l.href}>{l.label}</a>
                    </span>
                  ))}
                </p>
              )}
            </div>
          ) : null}
          <div>
            <span className="label">The record</span>
            <div className="tbl">
              <div>
                <span>Founded</span>
                <b>2026</b>
              </div>
              <div>
                <span>Based in</span>
                <b>Madison, WI</b>
              </div>
              <div>
                <span>Towns live</span>
                <b>8</b>
              </div>
              <div>
                <span>States</span>
                <b>WI, MN, IL, IA</b>
              </div>
            </div>
          </div>
        </section>

        <section className="lines">
          <div className="line">
            <span className="label">What we make</span>
            <h3>madtown.today</h3>
            <p>
              Madison&rsquo;s morning page: a question of the day, a few short games, and what&rsquo;s on around town.
              350+ people open it every day.
            </p>
          </div>
          <div className="line">
            <span className="label">What we make</span>
            <h3>The .today network</h3>
            <p>
              The same idea, town by town: Milwaukee, Eau Claire, Rochester, Galesburg, Burlington and more. Each town gets
              its own games and its own question.
            </p>
          </div>
          <div className="line">
            <span className="label">How we work</span>
            <h3>Local first</h3>
            <p>
              No ad networks and no paywalls. Nobody needs an account to play. Local businesses sponsor the games, and
              that pays for the sites.
            </p>
          </div>
        </section>

        <section className="lower">
          <div>
            <span className="label">From the lab</span>
            <div className="brief">
              <b>Dungeon Garden</b>
              <span className="label st">Playtesting</span>
              <p>A companion for in-person tabletop games: a shared TV and phones for players.</p>
            </div>
          </div>
          <div id="contact">
            <div className="wanted">
              <span className="label">Classifieds</span>
              <div className="w">Say hello.</div>
              <p>Press, partners, or a town that wants its own page.</p>
              <a className="label" href={CONTACT}>
                Get in touch
              </a>
            </div>
          </div>
        </section>
      </main>
    </TslChrome>
  );
}
