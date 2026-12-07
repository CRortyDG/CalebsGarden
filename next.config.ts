import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // /daily is a personal, unlisted single-file tracker (public/daily.html).
  // Data lives in the visitor's browser only. Kept out of search and the sitemap.
  async rewrites() {
    return [{ source: '/daily', destination: '/daily.html' }];
  },
  async headers() {
    return ['/daily', '/daily.html'].map((source) => ({
      source,
      headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
    }));
  },
};

export default nextConfig;
