'use client';

import './overgrowth.css';
import { useEffect, useRef, useState } from 'react';
import { about, experience, site, type Project } from '@/projects';
import { ProjectDetails } from '@/site/ProjectDetails';
import { ProjectList } from '@/site/ProjectList';
import { SeedList } from '@/site/SeedList';
import type { Usage } from '@/usage';
import { formatDate, postUrl, type Post } from '../../app/notes/_parts/posts';
import { Flower } from './Flower';
import { growStem } from './stem';
import { growVines } from './vines';
import { rain } from './rain';
import { GARDEN_IDEAS, WaterLedger, WaterScene, type GardenIdea, type WaterNumbers } from './WaterKey';

/**
 * Overgrowth: an ordinary scrolling page. The name and a labelled bud per
 * project are on the first screen; scrolling grows a stem down the page and
 * each project is a section branching off it; the page ends below ground.
 * All the text is real page text. The stem and vines are decoration on top.
 */
const fmt = (n: number) => n.toLocaleString('en-US');

export function Overgrowth({ projects, usage, notes = [] }: { projects: Project[]; usage?: Usage; notes?: Post[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const indexRef = useRef<HTMLDialogElement>(null);
  const regrowRef = useRef<() => void>(() => {});
  const [indexOpen, setIndexOpen] = useState(false);
  const waterRef = useRef<HTMLDivElement>(null);
  // prototype: ?garden=gauge|rain|soil makes the vines carry the real numbers;
  // ?people= and ?usd= try other numbers (to see the garden at 50 or 1,900 a day)
  const [garden, setGarden] = useState<{ idea: GardenIdea; n: WaterNumbers } | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const idea = q.get('garden') as GardenIdea | null;
    const real = usage?.projects[0];
    if (!idea || !GARDEN_IDEAS.includes(idea) || !usage) return;
    const people = Number(q.get('people')) || usage.perDay;
    if (people === null) return;
    setGarden({ idea, n: { people, usd: Number(q.get('usd')) || usage.monthlyUsd, capacity: real?.capacityPerDay } });
  }, [usage]);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    // with no ?garden= this is the hero as it is today; the real numbers wait for the idea to be read
    if (new URLSearchParams(window.location.search).get('garden') && !garden) return;
    const hero = root.querySelector<HTMLElement>('.og-hero')!;
    const stem = growStem(root);
    const n = garden?.n;
    const setGrow = (f: number) => waterRef.current?.style.setProperty('--grow', String(f));
    const vines = growVines(
      hero,
      'hero',
      undefined,
      n ? { people: n.people, thirst: n.capacity ? n.people / n.capacity : 0, onGrow: setGrow } : {},
    );
    let shower = garden?.idea === 'rain' ? rain(hero, n!.usd) : null;
    regrowRef.current = () => {
      stem.regrow();
      vines.regrow();
      if (garden?.idea === 'rain') {
        shower?.stop();
        shower = rain(hero, n!.usd);
      }
    };
    // a shared link such as calebs.garden/#dungeon-garden lands on that section
    // (#candlefair, from before the rename, still lands on Dungeon Garden)
    const hash = decodeURIComponent(window.location.hash.slice(1));
    const id = hash === 'candlefair' ? 'dungeon-garden' : hash;
    if (id) document.getElementById(id)?.scrollIntoView();
    return () => {
      stem.stop();
      vines.stop();
      shower?.stop();
    };
  }, [garden]);

  useEffect(() => {
    const dialog = indexRef.current;
    if (!dialog) return;
    if (indexOpen && !dialog.open) dialog.showModal();
    if (!indexOpen && dialog.open) dialog.close();
  }, [indexOpen]);

  return (
    <>
      <div className="og" ref={ref}>
        <svg className="og-stemlayer" aria-hidden="true" />

        <header className="og-hero">
          <canvas aria-hidden="true" />
          {garden && <WaterScene ref={waterRef} idea={garden.idea} n={garden.n} />}
          <a className="og-mark" href="/" aria-label={`${site.name}, home`}>
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path
                d="M8 15V7M8 9C8 5 5 4 2 4c0 3 2 5 6 5M8 7c0-3 2.5-5 6-5 0 3.5-2.5 5-6 5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            {site.name}
          </a>
          <h1>{site.headline}</h1>
          <p className="og-tagline">{site.intro}</p>
          {garden && <WaterLedger idea={garden.idea} n={garden.n} />}
          {usage && !garden && (
            <p className="og-ledger">
              {usage.perDay !== null && (
                <>
                  <b>{fmt(usage.perDay)}</b> people a day
                  <span aria-hidden="true"> · </span>
                </>
              )}
              <b>${fmt(usage.monthlyUsd)}</b> a month to run it all
            </p>
          )}
          {usage?.projects[0]?.costNote && <p className="og-ledger-note">{usage.projects[0].costNote}</p>}
          {usage?.projects[0]?.costNote && (
            <p className="og-ledger-note">
              {usage.projects[0].capacityPerDay ? (
                <>
                  At today&apos;s usage, that ${fmt(usage.monthlyUsd)} plan carries about {fmt(usage.projects[0].capacityPerDay)} people a day before it needs
                  an upgrade.{' '}
                </>
              ) : null}
              Does it need to cost this much? No. <a href="/notes/what-madtown-today-actually-costs">Here’s my plan to cut it</a>.
            </p>
          )}
          <nav className="og-buds" aria-label="Projects">
            {projects.map(
              (p) =>
                (p.type !== 'empty' || p.seeds?.length) && (
                  <a key={p.id} className="og-bud" href={`#${p.id}`}>
                    <span className="og-bud-name">{p.name}</span>
                    {p.blurb && <span className="og-bud-note">{p.blurb}</span>}
                    <span className="og-bud-arrow" aria-hidden="true">
                      ↓
                    </span>
                  </a>
                ),
            )}
          </nav>
        </header>

        <div className="og-rows">
          {projects.map((p, i) => (
            <section
              key={p.id}
              id={p.id}
              className={`og-row ${i % 2 ? 'is-right' : 'is-left'}`}
              style={{ '--i': i } as React.CSSProperties}
              aria-labelledby={`og-${p.id}`}
            >
              <span className="og-flower">
                <Flower status={p.status} tone={i} />
              </span>
              <div className={`og-card ${p.type === 'project' ? '' : 'is-small'}`}>
                {p.type === 'project' ? (
                  <ProjectDetails project={p} titleId={`og-${p.id}`} usage={usage?.projects.find((u) => u.id === p.id)} />
                ) : (
                  <div className="sheet-body">
                    <h2 id={`og-${p.id}`}>{p.name}</h2>
                    {p.blurb && <p className="sheet-blurb">{p.blurb}</p>}
                    {p.about && <p className="sheet-about">{p.about}</p>}
                    {p.seeds && p.seeds.length > 0 && <SeedList seeds={p.seeds} />}
                    {p.id === 'notes' && notes.length > 0 && (
                      <ol className="og-latest" aria-label="Latest notes">
                        {notes.map((n) => (
                          <li key={n.slug}>
                            <a href={postUrl(n.slug)}>
                              <time dateTime={n.date}>{formatDate(n.date)}</time>
                              <span className="og-latest-title">{n.title}</span>
                              <span className="og-latest-summary">{n.summary}</span>
                            </a>
                          </li>
                        ))}
                      </ol>
                    )}
                    {p.href && (
                      <div className="sheet-actions">
                        <a className="button is-primary" href={p.href}>
                          {p.id === 'notes' && notes.length > 0 ? 'All notes' : `Open ${p.name.toLowerCase()}`}
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>
          ))}
        </div>

        <footer className="og-ground">
          <nav className="og-roots" aria-label="More">
            {site.links.map((l) => (
              <a key={l.href} className="og-root-tip" href={l.href}>
                {l.label}
              </a>
            ))}
            <a className="og-root-tip" href="/case-studies/">
              Case studies
            </a>
            <a className="og-root-tip" href="/notes">
              Notes
            </a>
            <a className="og-root-tip" href="/experience">
              Experience
            </a>
            <a className="og-root-tip" href="#top" onClick={(e) => (e.preventDefault(), window.scrollTo({ top: 0 }))}>
              Back to the top
            </a>
          </nav>
          <section id="experience" className="og-jobs" aria-labelledby="og-jobs-title">
            <h2 id="og-jobs-title">Roots</h2>
            <p className="og-jobs-about">{about}</p>
            <ol>
              {experience.map((j) => (
                <li key={j.id} className="og-job">
                  <span className="og-job-when">{j.when}</span>
                  <span className="og-job-role">{j.role}</span>
                  <span className="og-job-org">{j.org}</span>
                  <span className="og-job-what">{j.what}</span>
                </li>
              ))}
            </ol>
            <p className="og-jobs-more">
              <a href="/experience">The full story: what I owned at each job, and the receipts →</a>
            </p>
          </section>
          {site.gate.welcome.length > 0 && site.links[0] && (
            <section id="say-hello" className="og-gate" aria-labelledby="og-gate-title">
              <h2 id="og-gate-title">{site.gate.title}</h2>
              <ul>
                {site.gate.welcome.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
              <p className="og-gate-write">
                Write to me at <a href={site.links[0].href}>{site.links[0].href.replace(/^mailto:/, '')}</a>
              </p>
            </section>
          )}
          <p>
            © {new Date().getFullYear()} Caleb · {site.name}
          </p>
        </footer>
      </div>

      <nav className="chrome" aria-label="Site">
        <a href="/experience">Experience</a>
        <button type="button" onClick={() => setIndexOpen(true)}>
          Index
        </button>
        <button
          type="button"
          onClick={() => regrowRef.current()}
          title="Grow the vines and the stem again, a little differently"
          aria-label="Regrow"
        >
          <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
            <path
              d="M8 15V7M8 9C8 5 5 4 2 4c0 3 2 5 6 5M8 7c0-3 2.5-5 6-5 0 3.5-2.5 5-6 5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="chrome-label">Regrow</span>
        </button>
      </nav>

      <dialog
        ref={indexRef}
        className="index-panel"
        aria-labelledby="index-title"
        onClose={() => setIndexOpen(false)}
        onClick={(e) => {
          // the backdrop, or any link (the page then scrolls to that project)
          if (e.target === indexRef.current || (e.target as Element).closest('a')) setIndexOpen(false);
        }}
      >
        <button className="sheet-close" type="button" onClick={() => setIndexOpen(false)} aria-label="Close">
          ×
        </button>
        <h2 id="index-title">Index</h2>
        <ProjectList projects={projects} />
      </dialog>
    </>
  );
}
