import type { Metadata } from 'next';
import { Archivo, Fraunces, Source_Serif_4, Yellowtail } from 'next/font/google';
import './tsl.css';

// Town Square Labs, Caleb's company. Lives here until it has its own domain.
// Copy rule: short, plain, only things Caleb would say out loud. Partners and
// deals stay unnamed here.

const display = Fraunces({ subsets: ['latin'], style: ['normal', 'italic'], variable: '--tsl-display' });
const body = Source_Serif_4({ subsets: ['latin'], weight: ['400', '600'], variable: '--tsl-body' });
const label = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--tsl-label' });
const script = Yellowtail({ subsets: ['latin'], weight: '400', variable: '--tsl-script' });

const description = 'Town Square Labs makes daily local sites: madtown.today and the .today network. Independent software company in Madison, Wisconsin.';

export const metadata: Metadata = {
  title: { absolute: 'Town Square Labs' },
  description,
  icons: { icon: '/tsl/beaker.svg' },
  openGraph: { type: 'website', title: 'Town Square Labs', description, url: '/tsl' },
  // Kept out of search until it moves to its own domain.
  robots: { index: false, follow: true },
};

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
    <div className={`tsl ${display.variable} ${body.variable} ${label.variable} ${script.variable}`}>
      <div className="stripe" />
      <header className="sign">
        <div className="page">
          <h1>
            <img src="/tsl/beaker.svg" alt="" />
            Town Square Labs
          </h1>
          <div className="row label">
            <span>Madison, Wisconsin</span>
            <span>Independent software company</span>
            <a href="#contact">Work with us &rarr;</a>
          </div>
        </div>
      </header>

      <main className="page">
        <section className="lead">
          <div>
            <span className="script">Good morning, neighbors</span>
            <p className="headline">
              Software for <em>shared life.</em>
            </p>
            <p className="deck">
              We make daily local sites. A question of the day, a few short games, and what&rsquo;s on around town.
            </p>
          </div>
          <div className="hours">
            <div className="script">Open</div>
            <div className="label">for partnerships</div>
          </div>
        </section>

        <section className="cols">
          <div className="story">
            <span className="label">Flagship</span>
            <h2>madtown.today is Madison&rsquo;s morning page</h2>
            <div className="text">
              <p>
                Every morning a few hundred people in Madison open the same page. They answer the question of the day,
                play a couple of games, and see what&rsquo;s going on.
              </p>
              <p>
                It grew without ads. Local businesses sponsor the games, so it stays open to everyone.{' '}
                <a href="https://madtown.today">Play today&rsquo;s at madtown.today.</a>
              </p>
            </div>
          </div>
          <div>
            <div className="box">
              <span className="label">By the numbers</span>
              <div className="num">
                <b>350+</b>
                <span>people a day</span>
              </div>
              <div className="num">
                <b>800+</b>
                <span>games played a day</span>
              </div>
              <div className="num">
                <b>$0</b>
                <span>spent on ads</span>
              </div>
              <small>December 2026</small>
            </div>
          </div>
        </section>

        <section className="cols">
          <div className="story">
            <span className="label">The .today network</span>
            <h2>One page a day, town by town</h2>
            <ul className="towns">
              {TOWNS.map((t) => (
                <li key={t.domain}>
                  <span>
                    {t.live ? <a href={`https://${t.domain}`}><b>{t.domain}</b></a> : <b>{t.domain}</b>}
                    <span className="where">{t.place}</span>
                  </span>
                  <span className={t.live ? 'pill on' : 'pill'}>{t.live ? 'Live' : 'Coming soon'}</span>
                </li>
              ))}
            </ul>
            <a className="more" href="https://wisco.today/network">
              See the map &rarr;
            </a>
          </div>
          <div>
            <span className="label">How a town starts</span>
            <p>
              Each town gets its own site, its own games and its own question of the day, written for people who live
              there. We start with someone local who knows the place.
            </p>
          </div>
        </section>

        <section className="three">
          <div>
            <span className="script">For</span>
            <h3>Local media</h3>
            <p>Put our daily games and questions on your site. Your readers play them on your page.</p>
          </div>
          <div>
            <span className="script">For</span>
            <h3>Sponsors</h3>
            <p>Your name on a game people play every morning. No banner ads, just &ldquo;made possible by.&rdquo;</p>
          </div>
          <div>
            <span className="script">For</span>
            <h3>Cities and civic groups</h3>
            <p>Reach people where they already are each day, and hear back from them.</p>
          </div>
        </section>

        <section className="cols lower">
          <div>
            <h2>From the back room</h2>
            <div className="brief">
              <b>More towns</b>
              <span className="st">Building</span>
              <p>Six new .today sites are built and getting ready to launch.</p>
            </div>
            <div className="brief">
              <b>Dungeon Garden</b>
              <span className="st">Playtesting</span>
              <p>A companion for in-person tabletop games: a shared TV and phones for players.</p>
            </div>
          </div>
          <div id="contact">
            <h2>Classifieds</h2>
            <div className="ad">
              <span className="script">Wanted</span>
              <div className="big">Towns worth building for</div>
              <p>Newsrooms, sponsors, cities and local groups. Tell us what you&rsquo;re working on.</p>
              <a href={CONTACT}>Get in touch</a>
            </div>
          </div>
        </section>

        <footer className="label">
          <span>&copy; 2026 Town Square Labs LLC</span>
          <span>
            Founded by Caleb &middot; <a href="https://calebs.garden">calebs.garden</a>
          </span>
        </footer>
      </main>
    </div>
  );
}
