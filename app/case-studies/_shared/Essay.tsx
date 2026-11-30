import type { Metadata } from 'next';
import Link from 'next/link';
import './case-study.css';
import { pieces, pieceUrl, SERIES_NAME } from './series';
import { VineBand } from '@/overgrowth/VineBand';
import { IdleVines } from '@/overgrowth/IdleVines';
import { ogImage } from '@/og/image';
import { AUTHOR, authorRef, ldJson, SITE } from '@/identity';
import { allPosts, isLive, postUrl } from '../../notes/_parts/posts';

/** Metadata for one piece of the series, with its own Open Graph card. */
export function essayMetadata(slug: string, description: string, image = ogImage(`case-studies/${slug}`)): Metadata {
  const p = pieces.find((x) => x.slug === slug)!;
  const url = pieceUrl(slug);
  return {
    title: p.title,
    description,
    alternates: { canonical: url },
    openGraph: { type: 'article', title: p.title, description, url, publishedTime: p.date, modifiedTime: p.updated ?? p.date, images: [{ url: image, width: 1200, height: 630, alt: p.title }] },
    twitter: { card: 'summary_large_image', title: p.title, description, images: [image] },
  };
}

/**
 * The frame every piece shares: series line, title, an "In short" summary that can be quoted on
 * its own, the essay, and the rest of the series at the end. Plain server markup.
 */
export function Essay({
  slug,
  dek,
  inShort,
  about,
  children,
}: {
  slug: string;
  dek: string;
  inShort: React.ReactNode;
  about: { name: string; url: string }[];
  children: React.ReactNode;
}) {
  const i = pieces.findIndex((x) => x.slug === slug);
  const p = pieces[i];
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: p.title,
    description: dek,
    datePublished: p.date,
    dateModified: p.updated ?? p.date,
    image: `${SITE}${ogImage(`case-studies/${slug}`)}`,
    author: authorRef,
    publisher: authorRef,
    isAccessibleForFree: true,
    isPartOf: { '@type': 'CreativeWorkSeries', name: SERIES_NAME, url: `${SITE}/case-studies` },
    about: about.map((a) => ({ '@type': 'SoftwareApplication', name: a.name, url: a.url })),
    mainEntityOfPage: `${SITE}${pieceUrl(slug)}`,
  };
  const notes = p.notes.map((n) => allPosts.find((x) => x.slug === n)).filter((x) => x && isLive(x)) as typeof allPosts;
  return (
    <main className="cs cs-essay">
      <IdleVines />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(jsonLd) }} />
      <VineBand>
        <p className="back">
          <Link href="/case-studies">← {SERIES_NAME}</Link>
        </p>
        <header className="cs-head">
          <p className="cs-kicker">
            {SERIES_NAME} · {i + 1} of {pieces.length} · by {AUTHOR}
          </p>
          <h1>{p.title}</h1>
          <p className="cs-dek">{dek}</p>
        </header>
      </VineBand>
      <aside className="cs-short" aria-label="In short">
        <p className="cs-short-label">In short</p>
        {inShort}
      </aside>
      <article className="cs-prose">{children}</article>
      {notes.length > 0 && (
        <nav className="cs-series" aria-label="Notes behind this">
          <h2>Notes behind this</h2>
          <ol>
            {notes.map((x) => (
              <li key={x.slug}>
                <Link href={postUrl(x.slug)}>{x.title}</Link>
                <span>{x.summary}</span>
              </li>
            ))}
          </ol>
        </nav>
      )}
      <nav className="cs-series" aria-label={`More from ${SERIES_NAME}`}>
        <h2>{SERIES_NAME}</h2>
        <ol>
          {pieces.map((x) => (
            <li key={x.slug} aria-current={x.slug === slug ? 'page' : undefined}>
              {x.slug === slug ? <strong>{x.title}</strong> : <Link href={pieceUrl(x.slug)}>{x.title}</Link>}
              <span>{x.blurb}</span>
            </li>
          ))}
        </ol>
      </nav>
    </main>
  );
}

/** A short "where this comes from" line under a claim. */
export function Src({ kind }: { kind: 'record' | 'memory' | 'code' }) {
  const label = { record: 'On record', memory: 'From memory', code: 'In the code' }[kind];
  return <span className={`cs-source is-${kind}`}>{label}</span>;
}
