import { pieces, pieceUrl, SERIES_NAME } from '../case-studies/_shared/series';
import { livePosts, postUrl } from '../notes/_parts/posts';
import { projects, site } from '@/projects';

export const revalidate = 3600; // hourly, so a scheduled note appears within the hour of its day

const SITE = 'https://calebs.garden';

/** llms.txt (llmstxt.org): a plain map of the site for language models and other readers. */
export function GET() {
  const live = projects.filter((p) => p.type === 'project' && p.href);
  const pots = projects.flatMap((p) => p.pots ?? []);
  const text = `# calebs.garden

> Caleb Rortvedt builds free or nearly free software sized to its community: tools for one city or one group of people, without accounts, cheap enough to give away. This site holds the projects, the case studies on how they're built, and dated notes.

## Projects

${live.map((p) => `- [${p.name}](${p.href}): ${p.about || p.blurb}`).join('\n')}

## Pots

Smaller sites of their own, newer than the projects above.

${pots.map((p) => `- [${p.name}](${p.href}): ${p.what}${(p.inside ?? []).map((t) => ` Inside it: [${t.name}](${t.href}), ${t.what.charAt(0).toLowerCase()}${t.what.slice(1)}`).join('')}`).join('\n')}

## Experience

- [Experience](${SITE}/experience): Caleb Rortvedt's jobs (infrastructure engineer at N3XT; sole developer at Civic Media; hosting and full-stack at Design.Garden; ISP field and data center work at 5NINES), what he owned at each, and the tests, CI, security audit, deploys, backups and incidents behind his own apps. He loves full-stack product work; contact hello@calebs.garden.

## Case studies: ${SERIES_NAME}

${pieces.map((p) => `- [${p.title}](${SITE}${pieceUrl(p.slug)}): ${p.blurb}`).join('\n')}

## Notes

${livePosts().map((p) => `- [${p.title}](${SITE}${postUrl(p.slug)}) (${p.date}): ${p.summary}`).join('\n')}

## Optional

- [Everything in full](${SITE}/llms-full.txt): every case study and note as plain text in one file.
- [Notes RSS feed](${SITE}/notes/feed.xml)
- [Code on GitHub](${site.github})
`;
  return new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
