// sitemap.xml for townsquare.software (rewritten here by host in next.config.ts).
export const dynamic = 'force-static';

const PAGES = [
  { loc: 'https://townsquare.software/', priority: '1.0' },
  { loc: 'https://townsquare.software/about', priority: '0.8' },
];

export function GET() {
  const lastmod = new Date().toISOString().slice(0, 10);
  const urls = PAGES.map(
    (p) => `  <url><loc>${p.loc}</loc><lastmod>${lastmod}</lastmod><priority>${p.priority}</priority></url>`,
  ).join('\n');
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
