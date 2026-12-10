import type { NextConfig } from 'next';

const TSL_HOST = 'townsquare.software';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // /daily is a personal, unlisted single-file tracker (public/daily.html).
  // Data lives in the visitor's browser only. Kept out of search and the sitemap.
  async rewrites() {
    return {
      // townsquare.software is Town Square Labs' own domain: its front page is /tsl.
      beforeFiles: [{ source: '/', has: [{ type: 'host', value: TSL_HOST }], destination: '/tsl' }],
      afterFiles: [{ source: '/daily', destination: '/daily.html' }],
      fallback: [],
    };
  },
  async redirects() {
    return [
      // One address for the company page.
      { source: '/tsl', has: [{ type: 'host', value: 'calebs.garden' }], destination: `https://${TSL_HOST}/`, permanent: false },
      { source: '/tsl', has: [{ type: 'host', value: TSL_HOST }], destination: '/', permanent: false },
    ];
  },
  async headers() {
    return ['/daily', '/daily.html'].map((source) => ({
      source,
      headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
    }));
  },
};

export default nextConfig;
