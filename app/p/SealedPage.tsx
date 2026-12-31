'use client';

import { useEffect, useRef, useState } from 'react';

type Sealed = { v: 1; iv: string; ct: string };
type State = 'opening' | 'open' | 'locked';

const FONTS =
  'https://fonts.googleapis.com/css2?family=Archivo:wght@400;600;700&family=Fraunces:ital,opsz,wght@0,9..144,700;0,9..144,800;1,9..144,700&family=Instrument+Sans:wght@400;600&family=Newsreader:opsz,wght@6..72,300;6..72,400&family=Silkscreen&family=Yellowtail&display=swap';

const PAPER = '#faf3e6';

function fromB64url(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function open(keyText: string): Promise<string> {
  const keyBytes = fromB64url(keyText);
  if (keyBytes.length !== 16) throw new Error('bad key');
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', keyBytes));
  const id = Array.from(digest.slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
  const res = await fetch(`/s/${id}.json`, { cache: 'no-store' });
  if (!res.ok) throw new Error('not found');
  const sealed = (await res.json()) as Sealed;
  const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64url(sealed.iv) }, key, fromB64url(sealed.ct));
  return new TextDecoder().decode(plain);
}

/** Decrypts the page named by the link's #key and shows it in its own shadow root, so its styles stay its own. */
export function SealedPage() {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>('opening');

  useEffect(() => {
    const keyText = window.location.hash.slice(1);
    if (!keyText) return setState('locked');
    let cancelled = false;
    open(keyText)
      .then((html) => {
        if (cancelled || !host.current) return;
        if (!document.querySelector(`link[href="${FONTS}"]`)) {
          const link = document.createElement('link');
          link.rel = 'stylesheet';
          link.href = FONTS;
          document.head.appendChild(link);
        }
        const root = host.current.shadowRoot ?? host.current.attachShadow({ mode: 'open' });
        root.innerHTML = html;
        // Paint the whole viewport paper-colored so iOS rubber-band overscroll doesn't flash the site's dark background.
        document.documentElement.style.background = PAPER;
        document.body.style.background = PAPER;
        setState('open');
      })
      .catch(() => !cancelled && setState('locked'));
    return () => {
      cancelled = true;
      document.documentElement.style.background = '';
      document.body.style.background = '';
    };
  }, []);

  return (
    <main style={{ minHeight: '100vh', overflowX: 'clip', background: state === 'open' ? PAPER : undefined }}>
      <div ref={host} />
      {state === 'locked' && (
        <p style={{ maxWidth: '32rem', margin: '20vh auto', padding: '0 20px', textAlign: 'center' }}>
          This page opens from a private link. If you were sent one, use the whole link, including everything after the #.
        </p>
      )}
    </main>
  );
}
