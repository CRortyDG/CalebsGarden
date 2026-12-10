// robots.txt for townsquare.software (rewritten here by host in next.config.ts).
export const dynamic = 'force-static';

export function GET() {
  const body = ['User-agent: *', 'Allow: /', '', 'Sitemap: https://townsquare.software/sitemap.xml', ''].join('\n');
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
