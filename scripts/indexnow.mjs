// Tells Bing (and the other IndexNow engines) which pages exist, so new notes are picked up
// the day they go out. Bing's index feeds ChatGPT search and Copilot. The key is public by
// design: IndexNow checks it at https://calebs.garden/<key>.txt to confirm the site is ours.
const KEY = '63c8a0a75bcabfd4ef48d544518a991b';
const SITE = 'https://calebs.garden';

const xml = await (await fetch(`${SITE}/sitemap.xml`)).text();
const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
urls.push(`${SITE}/llms.txt`, `${SITE}/llms-full.txt`);
const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: 'calebs.garden', key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList: urls }),
});
console.log(`IndexNow: ${res.status} for ${urls.length} URLs`);
if (res.status >= 400) process.exit(1);
