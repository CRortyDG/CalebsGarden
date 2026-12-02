// Seals a private page: encrypts an HTML file so it can sit in this public repo and on the
// site, readable only by someone holding the link's key. The key lives in the link's
// #fragment, which browsers never send to the server, so it stays out of logs too.
//
//   node scripts/seal-page.mjs private.html            # new random key
//   node scripts/seal-page.mjs private.html <key>      # re-seal under an existing key
//
// Writes public/s/<id>.json (id = first 16 hex of SHA-256 of the key) and prints the link.
// Keep the plain HTML out of the repo. A lost key can't be recovered: seal again for a new link.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { webcrypto as crypto } from 'node:crypto';

const [file, given] = process.argv.slice(2);
if (!file) {
  console.error('usage: node scripts/seal-page.mjs <file.html> [key]');
  process.exit(1);
}
const b64url = (bytes) => Buffer.from(bytes).toString('base64url');
const keyBytes = given ? Buffer.from(given, 'base64url') : crypto.getRandomValues(new Uint8Array(16));
if (keyBytes.length !== 16) throw new Error('key must be 16 bytes, base64url');

const id = Buffer.from(await crypto.subtle.digest('SHA-256', keyBytes)).toString('hex').slice(0, 16);
const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt']);
const iv = crypto.getRandomValues(new Uint8Array(12));
const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, readFileSync(file));

mkdirSync('public/s', { recursive: true });
writeFileSync(`public/s/${id}.json`, JSON.stringify({ v: 1, iv: b64url(iv), ct: b64url(ct) }));
console.log(`public/s/${id}.json`);
console.log(`https://calebs.garden/p#${b64url(keyBytes)}`);
