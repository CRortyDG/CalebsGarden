import type { Metadata, Viewport } from 'next';
import { Archivo, Fraunces, Source_Serif_4 } from 'next/font/google';
import './tsl.css';

// Town Square Labs, Caleb's company. Served at townsquare.software (see next.config.ts).
// Copy rule: short, plain, only things Caleb would say out loud. Partners and
// deals stay unnamed here.

const display = Fraunces({ subsets: ['latin'], axes: ['opsz'], style: ['normal', 'italic'], variable: '--tsl-display' });
const body = Source_Serif_4({ subsets: ['latin'], weight: ['400', '600'], variable: '--tsl-body' });
const label = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--tsl-label' });

const description = 'Town Square Labs makes daily local sites: madtown.today and the .today network. Independent software company in Madison, Wisconsin.';

export const metadata: Metadata = {
  title: { absolute: 'Town Square Labs' },
  description,
  applicationName: 'Town Square Labs',
  // Its own home screen name and beaker icon, not the garden's.
  manifest: '/tsl/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/tsl/beaker.svg', type: 'image/svg+xml' },
      { url: '/tsl/favicon-32.png', sizes: '32x32', type: 'image/png' },
    ],
    apple: { url: '/tsl/apple-touch-icon.png', sizes: '180x180' },
  },
  appleWebApp: { title: 'Town Square Labs' },
  alternates: { canonical: 'https://townsquare.software/' },
  openGraph: { type: 'website', title: 'Town Square Labs', description, url: 'https://townsquare.software/' },
};

export const viewport: Viewport = { themeColor: '#c7571f' };

const CONTACT = 'mailto:caleb@madtown.today?subject=Town%20Square%20Labs';

/** The .today towns. Mirrors madtowntoday lib/today-network.ts; flip `live` when a town launches. */
const TOWNS: { domain: string; place: string; live: boolean }[] = [
  { domain: 'madtown.today', place: 'Madison, Wisconsin', live: true },
  { domain: 'medcity.today', place: 'Rochester, Minnesota', live: true },
  { domain: 'wisco.today', place: 'All of Wisconsin', live: false },
  { domain: 'mke.today', place: 'Milwaukee', live: false },
  { domain: 'bronzeville.today', place: 'Bronzeville, Milwaukee', live: false },
  { domain: 'sawdust.today', place: 'Eau Claire and the Chippewa Valley', live: false },
  { domain: 'galesburg.today', place: 'Galesburg, Illinois', live: false },
  { domain: 'snakealley.today', place: 'Burlington, Iowa', live: false },
];

export default function TownSquareLabs() {
  return (
    <div className={`tsl ${display.variable} ${body.variable} ${label.variable}`}>
      <div className="strip">
        <div className="page label">
          <span>Independent software company</span>
          <a href="#contact">Work with us &rarr;</a>
        </div>
      </div>

      <div className="page">
        <header className="mast">
          <div className="ear">
            <span className="label">Today&rsquo;s forecast</span>
            <b>Neighborly</b>
            350+ people each morning
          </div>
          <h1 className="name">
            Town Square<i>LABS</i>
          </h1>
          <div className="ear r">
            <span className="label">Est. 2026</span>
            <b>Vol. 1, No. 1</b>
            Madison, Wisconsin
          </div>
        </header>
        <nav className="sections label" aria-label="Sections">
          <a href="#flagship">Flagship</a>
          <a href="#network">The network</a>
          <a href="#for">Who it&rsquo;s for</a>
          <a href="#contact">Classifieds</a>
        </nav>

        <main>
          <section className="front">
            <div>
              <span className="label kicker">What we do</span>
              <p className="headline">
                Software for <em>shared life.</em>
              </p>
              <p className="deck">
                We make daily local sites. A question of the day, a few short games, and what&rsquo;s on around town.
              </p>
              <div className="byline label">Town Square Labs &middot; Madison, Wisconsin</div>
            </div>
            <figure className="fig">
              <div className="plate">
                <img className="b" src="/tsl/beaker.svg" alt="" />
                <img className="s" src="/tsl/seal.svg" alt="" />
              </div>
              <figcaption className="cap">
                <b>Fig. 1.</b> The beaker, labeled TSL No. 1. Every product starts in the lab.
              </figcaption>
            </figure>
          </section>

          <section className="row3" id="flagship">
            <div>
              <span className="label">Flagship</span>
              <h2>madtown.today</h2>
              <p>
                Madison&rsquo;s morning page. A question of the day, a few short games, and what&rsquo;s going on around
                town. Local businesses sponsor the games.
              </p>
              <p>
                <a href="https://madtown.today">Play today&rsquo;s &rarr;</a>
              </p>
            </div>
            <div>
              <span className="label">By the numbers</span>
              <div className="big">350+</div>
              <p>people open it every day, with no advertising behind it.</p>
            </div>
            <div>
              <span className="label">The box score</span>
              <div className="tbl">
                <div>
                  <span>Daily visitors</span>
                  <b>350+</b>
                </div>
                <div>
                  <span>Games played a day</span>
                  <b>800+</b>
                </div>
                <div>
                  <span>Ad spend</span>
                  <b>$0</b>
                </div>
                <div>
                  <span>Underwritten by</span>
                  <b>Locals</b>
                </div>
              </div>
              <p className="note">December 2026</p>
            </div>
          </section>

          <section className="row3" id="network">
            <div className="wide">
              <span className="label">The .today network</span>
              <h2>One page a day, town by town</h2>
              <ul className="towns">
                {TOWNS.map((t) => (
                  <li key={t.domain}>
                    <span>
                      {t.live ? (
                        <a href={`https://${t.domain}`}>
                          <b>{t.domain}</b>
                        </a>
                      ) : (
                        <b>{t.domain}</b>
                      )}
                      <span className="where">{t.place}</span>
                    </span>
                    <span className={t.live ? 'label st on' : 'label st'}>{t.live ? 'Live' : 'Coming soon'}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <span className="label">How a town starts</span>
              <p>
                Each town gets its own site, its own games and its own question of the day, written for people who live
                there. We start with someone local who knows the place.
              </p>
              <p>
                <a href="https://wisco.today/network">See the map &rarr;</a>
              </p>
            </div>
          </section>

          <section className="lines" id="for">
            <div className="line">
              <span className="label">Section A</span>
              <h3>Local media</h3>
              <p>Put our daily games and questions on your site. Your readers play them on your page.</p>
            </div>
            <div className="line">
              <span className="label">Section B</span>
              <h3>Sponsors</h3>
              <p>Your name on a game people play every morning. No banner ads, just &ldquo;made possible by.&rdquo;</p>
            </div>
            <div className="line">
              <span className="label">Section C</span>
              <h3>Cities and civic groups</h3>
              <p>Reach people where they already are each day, and hear back from them.</p>
            </div>
          </section>

          <section className="lower">
            <div>
              <span className="label">From the lab</span>
              <div className="brief">
                <b>More towns</b>
                <span className="label st">Building</span>
                <p>Six new .today sites are built and getting ready to launch.</p>
              </div>
              <div className="brief">
                <b>Dungeon Garden</b>
                <span className="label st">Playtesting</span>
                <p>A companion for in-person tabletop games: a shared TV and phones for players.</p>
              </div>
            </div>
            <div id="contact">
              <div className="wanted">
                <span className="label">Classifieds</span>
                <div className="w">Help wanted.</div>
                <p>Have a town worth building for? Newsrooms, sponsors, cities and local groups welcome.</p>
                <a className="label" href={CONTACT}>
                  Get in touch
                </a>
              </div>
            </div>
          </section>
        </main>

        <footer className="label">
          <span>&copy; 2026 Town Square Labs LLC</span>
          <span>
            Founded by Caleb &middot; <a href="https://calebs.garden">calebs.garden</a>
          </span>
        </footer>
      </div>
    </div>
  );
}
