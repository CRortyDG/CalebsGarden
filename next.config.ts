import type { NextConfig } from 'next';

const TSL_HOST = 'townsquare.software';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // /daily is a personal, unlisted single-file tracker (public/daily.html).
  // Data lives in the visitor's browser only. Kept out of search and the sitemap.
  async rewrites() {
    return {
      // townsquare.software is Town Square Labs' own domain: its front page is /tsl.
      beforeFiles: [
        { source: '/', has: [{ type: 'host', value: TSL_HOST }], destination: '/tsl' },
        // Its own icons and home screen name, for browsers that ask for the default paths.
        { source: '/favicon.ico', has: [{ type: 'host', value: TSL_HOST }], destination: '/tsl/favicon.ico' },
        { source: '/apple-touch-icon.png', has: [{ type: 'host', value: TSL_HOST }], destination: '/tsl/apple-touch-icon.png' },
        { source: '/manifest.webmanifest', has: [{ type: 'host', value: TSL_HOST }], destination: '/tsl/manifest.webmanifest' },
        { source: '/about', has: [{ type: 'host', value: TSL_HOST }], destination: '/tsl/about' },
        // Private pages, under the company's name: townsquare.software/p#<key>.
        { source: '/p', has: [{ type: 'host', value: TSL_HOST }], destination: '/tsl/p' },
        // Its own robots.txt and sitemap, so search engines index the company pages under its own name.
        { source: '/robots.txt', has: [{ type: 'host', value: TSL_HOST }], destination: '/tsl/robots.txt' },
        { source: '/sitemap.xml', has: [{ type: 'host', value: TSL_HOST }], destination: '/tsl/sitemap.xml' },
      ],
      afterFiles: [{ source: '/daily', destination: '/daily.html' }],
      fallback: [],
    };
  },
  async redirects() {
    return [
      // One address for the company page.
      { source: '/tsl', has: [{ type: 'host', value: 'calebs.garden' }], destination: `https://${TSL_HOST}/`, permanent: false },
      { source: '/tsl', has: [{ type: 'host', value: TSL_HOST }], destination: '/', permanent: false },
      { source: '/tsl/about', has: [{ type: 'host', value: 'calebs.garden' }], destination: `https://${TSL_HOST}/about`, permanent: false },
      { source: '/tsl/about', has: [{ type: 'host', value: TSL_HOST }], destination: '/about', permanent: false },
      { source: '/tsl/p', has: [{ type: 'host', value: TSL_HOST }], destination: '/p', permanent: false },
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
