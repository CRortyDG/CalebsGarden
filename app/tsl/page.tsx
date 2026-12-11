import type { Metadata, Viewport } from 'next';
import { CONTACT, TslChrome, ldJson, organization } from './chrome';
import { getTslNetwork } from '@/tsl-network';

// Rebuilt at most hourly; the numbers come live from each town's public stats (src/tsl-network.ts).
export const revalidate = 3600;

// Town Square Labs, Caleb's company. Served at townsquare.software (see next.config.ts).
// Copy rule: short, plain, only things Caleb would say out loud. Partners and
// deals stay unnamed here.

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

const fmt = (n: number) => n.toLocaleString('en-US');
/** "2026-12-10" -> "Dec 10", read as a calendar day (no time zone shift). */
const day = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export default async function TownSquareLabs() {
  const { towns, checked } = await getTslNetwork();
  // madtown's own numbers; null keeps the typed-in December copy below.
  const mt = towns.find((t) => t.domain === 'madtown.today')?.counts ?? null;
  const live = towns.filter((t) => t.live);
  // A network total only when every live town's feed answered, so one slow feed never undercounts it.
  const playedYesterday = live.every((t) => t.counts) ? live.reduce((sum, t) => sum + (t.counts?.yesterday ?? 0), 0) : 0;
  return (
    <TslChrome home people={playedYesterday || mt?.yesterday}>
      <script type="application/ld+json" dangerouslySetInnerHTML={ldJson({ '@context': 'https://schema.org', ...organization })} />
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
              {mt ? (
                <>
                  <div className="big">{fmt(mt.yesterday)}</div>
                  <p>people opened it yesterday, with no advertising behind it.</p>
                </>
              ) : (
                <>
                  <div className="big">350+</div>
                  <p>people open it every day, with no advertising behind it.</p>
                </>
              )}
            </div>
            <div>
              <span className="label">The box score</span>
              <div className="tbl">
                <div>
                  <span>{mt?.regulars ? 'Regulars, here 3+ days a week' : 'Daily visitors'}</span>
                  <b>{mt?.regulars ? fmt(mt.regulars) : '350+'}</b>
                </div>
                <div>
                  <span>{mt ? 'Games played yesterday' : 'Games played a day'}</span>
                  <b>{mt?.games != null ? fmt(mt.games) : '800+'}</b>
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
              <p className="note">
                {mt ? (
                  <>
                    {day(mt.date)}, live from <a href="https://madtown.today/stats">madtown.today/stats</a>
                  </>
                ) : (
                  'December 2026'
                )}
              </p>
            </div>
          </section>

          <section className="row3" id="network">
            <div className="wide">
              <span className="label">The .today network</span>
              <h2>One page a day, town by town</h2>
              <ul className="towns">
                {towns.map((t) => (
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
                    <span className={t.live ? 'label st on' : 'label st'}>
                      {!t.live ? 'Coming soon' : t.fresh ? 'New' : 'Live'}
                    </span>
                  </li>
                ))}
              </ul>
              {checked && (
                <p className="note">
                  {playedYesterday > 0 ? <>{fmt(playedYesterday)} people played across the network yesterday &middot; </> : null}
                  {live.length} towns live, the newest opened December 2026
                </p>
              )}
            </div>
            <div>
              <span className="label">How a town starts</span>
              <p>
                Each town gets its own site, its own games and its own question of the day, written for people who live
                there. We start with someone local who knows the place.
              </p>
              <p>
                <a href="https://townsquare.today">See the map &rarr;</a>
              </p>
            </div>
          </section>

          <section className="lines" id="for">
            <div className="line">
              <span className="label">Section A</span>
              <h3>Local media</h3>
              <p>Put our daily games and questions on your site. Your readers play them on your page.</p>
              <p className="eg">
                <b>For example:</b> madtown&rsquo;s daily games already run inside a Madison publication&rsquo;s own
                pages, with a link back to the rest.
              </p>
            </div>
            <div className="line">
              <span className="label">Section B</span>
              <h3>Sponsors</h3>
              <p>Your name on a game people play every morning. No banner ads, just &ldquo;made possible by.&rdquo;</p>
              <p className="eg">
                <b>For example:</b> a local design studio puts its name under madtown&rsquo;s Chair Stack, played a few
                hundred times every morning. Sponsors book by the month.
              </p>
            </div>
            <div className="line">
              <span className="label">Section C</span>
              <h3>Cities and civic groups</h3>
              <p>Reach people where they already are each day, and hear back from them.</p>
              <p className="eg">
                <b>For example:</b> put a city question in the question of the day, and see how the town
                answered.
              </p>
            </div>
          </section>

          <section className="lower">
            <div>
              <span className="label">From the lab</span>
              <div className="brief">
                <b>More towns</b>
                <span className="label st">Next</span>
                <p>Want one for your town? Get in touch.</p>
              </div>
              <p className="note aside">
                Also in the lab: Dungeon Garden, a companion for in-person tabletop games. Playtesting.
              </p>
            </div>
            <div id="contact">
              <div className="wanted">
                <span className="label">Classifieds</span>
                <div className="w">Partners wanted.</div>
                <p>Newsrooms, sponsors, cities and local groups: tell us about your town and we&rsquo;ll write back.</p>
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
