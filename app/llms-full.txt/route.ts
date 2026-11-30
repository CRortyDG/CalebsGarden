import { pieces, pieceUrl, SERIES_NAME } from '../case-studies/_shared/series';
import { livePosts, postUrl } from '../notes/_parts/posts';
import { AUTHOR, SITE } from '@/identity';

export const revalidate = 3600;

/** The readable part of one of our own pages: the "In short" box and the article, as plain text. */
function readable(html: string): string {
  const pick = (cls: string, tag: string) => html.match(new RegExp(`<${tag}[^>]*class="${cls}"[^>]*>([\\s\\S]*?)</${tag}>`))?.[1] ?? '';
  const toText = (h: string) =>
    h
      .replace(/<(script|style)[\s\S]*?<\/\1>/g, '')
      .replace(/<\/(p|li|h[1-6]|blockquote|tr|figcaption)>/g, '\n\n')
      .replace(/<br\s*\/?>/g, '\n')
      .replace(/<h([2-4])[^>]*>/g, (_, n) => '#'.repeat(Number(n) + 1) + ' ')
      .replace(/<li[^>]*>/g, '- ')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#x27;|&#39;/g, "'")
      .replace(/&nbsp;/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n\s*\n\s*\n+/g, '\n\n')
      .trim();
  const short = toText(pick('cs-short', 'aside')).replace(/^In short\s*/, '');
  const body = toText(pick('cs-prose', 'article'));
  return [short && `In short: ${short}`, body].filter(Boolean).join('\n\n');
}

async function page(path: string, fallback: string): Promise<string> {
  try {
    const res = await fetch(`${SITE}${path}`, { next: { revalidate } });
    if (res.ok) return readable(await res.text()) || fallback;
  } catch {
    // The site couldn't reach itself (a local build with no network): use the summary.
  }
  return fallback;
}

/**
 * llms-full.txt: every case study and note in full, in one plain-text file, so a language
 * model can read the whole site in one fetch. Built from the live pages, so it never drifts
 * from what people see.
 */
export async function GET() {
  const studies = await Promise.all(
    pieces.map(async (p) => `## ${p.title}\n\n${SITE}${pieceUrl(p.slug)} · ${p.date} · by ${AUTHOR}\n\n${await page(pieceUrl(p.slug), p.blurb)}`),
  );
  const notes = await Promise.all(
    livePosts().map(async (p) => `## ${p.title}\n\n${SITE}${postUrl(p.slug)} · ${p.date} · by ${AUTHOR}\n\n${await page(postUrl(p.slug), p.summary)}`),
  );
  const text = `# calebs.garden, in full

> Everything ${AUTHOR} has written on calebs.garden: the "${SERIES_NAME}" case studies and the dated notes. ${AUTHOR} is a software engineer in Madison, Wisconsin who builds free or nearly free software sized to its community. Who he is and what he's worked on: ${SITE}/experience. A shorter map of the site: ${SITE}/llms.txt.

# Case studies: ${SERIES_NAME}

${studies.join('\n\n---\n\n')}

# Notes

${notes.join('\n\n---\n\n')}
`;
  return new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
