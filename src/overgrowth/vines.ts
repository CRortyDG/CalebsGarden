// Decorative vines that grow around the name on the first screen. They are
// different on every visit, lean toward the pointer while they grow, and keep
// clear of the text and the buds (on a phone they grow on behind the text,
// faded, since there is no room around it). Clicking bare ground plants a new sprout, and
// regrow() clears them and grows a fresh set.
//
// kind 'band' is the same vines as a calling card across the top of an inner
// page (a case study or a note): they grow in from the edges and on behind the
// page's header text, faint where they cross it, at every width.
//
// A seed makes the growth the same every time (the link-preview cards use the
// page's address as the seed, so each page has its own garden that never changes).

const TAU = Math.PI * 2;

interface Agent {
  x: number;
  y: number;
  a: number;
  home: number;
  width: number;
  life: number;
}
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A small seeded random number generator (mulberry32), so a seed always grows the same vines. */
export function seededRandom(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** A number from a string, for seeding: the same text always gives the same number. */
export function seedFrom(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Real numbers the vines can carry (prototype, ?garden= on the home page).
 * people: people a day; the vines grow longer with more of them and carry exactly
 * one leaf per LEAF_PEOPLE. thirst: people a day over what the monthly cost carries
 * (0 = plenty of water, 1 = at the limit); the leaves dry from green to straw past 0.6.
 */
export interface VineData {
  people?: number;
  thirst?: number;
  /** called with 0..1 as the vines grow, and 1 when they are done */
  onGrow?: (f: number) => void;
}
/** How many people one leaf stands for. */
export const LEAF_PEOPLE = 1;
/** The people a day the vines were drawn for, so today's garden looks like the old one. */
const BASE_PEOPLE = 350;

export function growVines(
  hero: HTMLElement,
  kind: 'hero' | 'band' = 'hero',
  seed?: number,
  data: VineData = {},
): { stop: () => void; regrow: () => void } {
  const canvas = hero.querySelector('canvas');
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return { stop: () => {}, regrow: () => {} };
  const reduceMq = matchMedia('(prefers-reduced-motion: reduce)');

  let w = 1, h = 1;
  let agents: Agent[] = [];
  let keepOut: Box[] = [];
  // on a phone: lines of text the vines may pass behind, drawn faint there
  let under: Box[] = [];
  const pointer = { x: 0, y: 0, on: false, overText: false };
  let raf = 0;
  let visible = true;

  const R = seed === undefined ? Math.random : seededRandom(seed);

  // counted leaves: one per LEAF_PEOPLE, spread along the vines as they grow
  const counted = typeof data.people === 'number';
  let leavesLeft = 0;
  let leavesAll = 0;
  let leafChance = 0.065;
  let stepsDone = 0;
  let stepsGuess = 1;
  let guessed = true;
  let trail: { x: number; y: number; a: number; w: number }[] = [];
  // longer vines for more people (gently: twice the people is about 1.4 times the vine)
  const lifeScale = counted ? Math.max(0.25, Math.min(1.7, Math.sqrt((data.people ?? 0) / BASE_PEOPLE))) : 1;
  const thirst = Math.max(0, data.thirst ?? 0);
  // past 0.6 of what the water carries, the leaves start to dry toward straw
  const dry = Math.max(0, Math.min(1, (thirst - 0.6) / 0.5));
  const mix = (a: string, b: string, t: number) => {
    const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
    return `rgb(${[0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t)).join(',')})`;
  };
  const leafCol = () => mix(R() < 0.5 ? '#5d8c44' : '#79a852', R() < 0.5 ? '#b59a4a' : '#8a6b3a', dry * (0.6 + R() * 0.4));

  function leaf(x: number, y: number, len: number, a: number, col: string) {
    ctx!.save();
    ctx!.translate(x, y);
    ctx!.rotate(a);
    ctx!.fillStyle = col;
    ctx!.beginPath();
    ctx!.moveTo(0, 0);
    ctx!.quadraticCurveTo(len * 0.5, -len * 0.38, len, 0);
    ctx!.quadraticCurveTo(len * 0.5, len * 0.38, 0, 0);
    ctx!.fill();
    ctx!.restore();
  }

  function plant() {
    const box = hero.getBoundingClientRect();
    w = Math.max(1, box.width);
    h = Math.max(1, box.height);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas!.width = Math.round(w * dpr);
    canvas!.height = Math.round(h * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx!.clearRect(0, 0, w, h);

    // On a phone the text fills the width and the hero runs past the first
    // screen, so vines from the hero's foot would grow out of sight, and
    // vines that kept clear of the text would only have the bare edges. There
    // they start on the first screen and grow right through, behind each line
    // of text, drawn faint where they cross it so the words stay easy to read.
    const phone = matchMedia('(max-width: 760px)').matches;
    const band = kind === 'band';
    const boxOf = (r: DOMRect, pad: number) => ({ x: r.left - box.left - pad, y: r.top - box.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 });
    const text = band ? 'h1, .cs-kicker, .cs-dek, .back' : 'h1, .og-tagline, .og-ledger, .og-ledger-note';
    // text and buds the vines must stay away from
    keepOut = band
      ? []
      : [...hero.querySelectorAll(phone ? '.og-buds, .og-mark' : `${text}, .og-buds, .og-mark`)].map((el) =>
          boxOf(el.getBoundingClientRect(), phone ? 12 : 26),
        );
    under = phone || band
      ? [...hero.querySelectorAll(text)].flatMap((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return [...range.getClientRects()].filter((r) => r.width > 0).map((r) => boxOf(r, 3));
        })
      : [];

    const thick = Math.max(2.5, Math.min(5, w * 0.004));
    agents = [];
    const seed = (x: number, y: number, a: number, life = 200 + R() * 220) =>
      agents.push({ x, y, a, home: a, width: thick * (0.7 + R() * 0.6), life: life * lifeScale });
    if (counted) {
      leavesAll = leavesLeft = Math.min(3000, Math.round((data.people ?? 0) / LEAF_PEOPLE));
      trail = [];
      stepsDone = 0;
      guessed = false;
    }
    const up = -Math.PI / 2;
    const jit = (n: number) => (R() - 0.5) * n;
    if (band) {
      // the header sits in a column in the middle; vines come in from both
      // edges and the top corners, and a little way up from below the sides
      const run = () => (phone ? 220 : 260) + R() * (phone ? 160 : 260);
      seed(-4, h * (0.08 + R() * 0.12), 0.35 + jit(0.4), run());
      seed(w + 4, h * (0.06 + R() * 0.12), Math.PI - 0.35 + jit(0.4), run());
      seed(-4, h * (0.45 + R() * 0.2), -0.15 + jit(0.5), run());
      seed(w + 4, h * (0.4 + R() * 0.2), Math.PI + 0.15 + jit(0.5), run());
      if (!phone) {
        seed(w * (0.04 + R() * 0.06), h + 4, up + 0.35 + jit(0.3), run());
        seed(w * (0.9 + R() * 0.06), h + 4, up - 0.35 + jit(0.3), run());
        seed(w * (0.2 + R() * 0.1), -4, Math.PI / 2 + jit(0.6));
        seed(w * (0.7 + R() * 0.1), -4, Math.PI / 2 + jit(0.6));
      }
      return;
    }
    if (phone) {
      // the first screen's foot, where the buds begin, or the hero's if shorter
      const foot = Math.min(h, window.innerHeight - box.top);
      const top = under.length ? Math.min(...under.map((k) => k.y)) : foot * 0.3;
      const long = () => 280 + R() * 200;
      // up the left margin from the foot of the first screen, twice
      seed(w * 0.05, foot + 4, up + 0.1 + jit(0.2), long());
      // up from the bottom right corner, across the tagline
      seed(w + 4, foot * (0.8 + R() * 0.1), Math.PI + 0.6 + jit(0.3), long());
      // down from the top corners, over the headline
      seed(-4, top - 20 + R() * 30, 0.45 + jit(0.3), long());
      seed(w + 4, top - 10 + R() * 40, Math.PI - 0.45 + jit(0.3), long());
      // in from both sides through the middle of the text
      seed(-4, foot * (0.5 + R() * 0.12), jit(0.6), long());
      seed(w + 4, foot * (0.4 + R() * 0.12), Math.PI + jit(0.6), long());
      return;
    }
    // from the ground, at the edges
    for (const fx of [0.03, 0.12, 0.88, 0.97]) seed(fx * w, h + 4, up + (fx < 0.5 ? 0.25 : -0.25) + (R() - 0.5) * 0.4);
    // creeping in from the sides and the top corners
    if (w > 700) {
      seed(-4, h * (0.25 + R() * 0.3), (R() - 0.5) * 0.5);
      seed(w + 4, h * (0.25 + R() * 0.3), Math.PI + (R() - 0.5) * 0.5);
      seed(w * (0.08 + R() * 0.1), -4, Math.PI / 2 + (R() - 0.5) * 0.4);
      seed(w * (0.82 + R() * 0.1), -4, Math.PI / 2 + (R() - 0.5) * 0.4);
    }
  }

  function turn(from: number, to: number, rate: number) {
    const d = ((to - from + Math.PI * 3) % TAU) - Math.PI;
    return from + d * rate;
  }

  function step() {
    if (!guessed) {
      // a guess at how many steps the vines will take (branches add about half again),
      // so the leaves spread along them instead of bunching at the start
      guessed = true;
      stepsGuess = Math.max(1, agents.reduce((s, g) => s + g.life, 0) * 1.5);
      leafChance = Math.min(0.5, leavesAll / stepsGuess);
    }
    const next: Agent[] = [];
    for (const g of agents) {
      // wander around the heading it set out on, leaning toward the pointer
      g.a = turn(g.a, g.home, 0.02) + (R() - 0.5) * 0.34;
      if (pointer.on && !pointer.overText) g.a = turn(g.a, Math.atan2(pointer.y - g.y, pointer.x - g.x), 0.03);
      // look a little ahead: turn away from text before reaching it
      const ax = g.x + Math.cos(g.a) * 22;
      const ay = g.y + Math.sin(g.a) * 22;
      let inside = false;
      for (const k of keepOut) {
        if (ax > k.x && ax < k.x + k.w && ay > k.y && ay < k.y + k.h) {
          const away = Math.atan2(g.y - (k.y + k.h / 2), (g.x - (k.x + k.w / 2)) * (k.h / k.w));
          g.a = turn(g.a, away, 0.4);
          g.home = away;
        }
        if (g.x > k.x && g.x < k.x + k.w && g.y > k.y && g.y < k.y + k.h) inside = true;
      }
      // a vine that still ends up over the text just stops
      if (inside) continue;
      // behind a line of text (phones) the vine carries on, but faint
      let faint = false;
      for (const k of under) if (g.x > k.x && g.x < k.x + k.w && g.y > k.y && g.y < k.y + k.h) faint = true;
      const nx = g.x + Math.cos(g.a) * 1.8;
      const ny = g.y + Math.sin(g.a) * 1.8;
      // faint = the vine's own colour sunk most of the way into the sky (a solid
      // colour, not transparency, so the overlapping steps don't bead)
      ctx!.strokeStyle = faint ? '#1a2a17' : g.width > 2 ? '#35592a' : '#4d7a3a';
      ctx!.lineWidth = g.width;
      ctx!.lineCap = 'round';
      ctx!.beginPath();
      ctx!.moveTo(g.x, g.y);
      ctx!.lineTo(nx, ny);
      ctx!.stroke();
      g.x = nx;
      g.y = ny;
      g.life--;
      g.width *= 0.9978;
      if (counted) {
        stepsDone++;
        if (!faint && stepsDone % 5 === 0) trail.push({ x: g.x, y: g.y, a: g.a, w: g.width });
        if (leavesLeft > 0 && R() < leafChance) {
          leaf(g.x, g.y, 5 + g.width * 3.2, g.a + (R() < 0.5 ? 1 : -1) * (0.9 + R() * 0.5), faint ? '#22361d' : leafCol());
          leavesLeft--;
        }
      } else if (R() < (faint ? 0.03 : 0.065))
        leaf(g.x, g.y, 5 + g.width * 3.2, g.a + (R() < 0.5 ? 1 : -1) * (0.9 + R() * 0.5), faint ? '#22361d' : R() < 0.5 ? '#5d8c44' : '#79a852');
      if (R() < 0.011 && agents.length + next.length < 40 && g.width > 1.2) {
        const a = g.a + (R() < 0.5 ? 1 : -1) * (0.5 + R() * 0.6);
        next.push({ x: g.x, y: g.y, a, home: a, width: g.width * 0.7, life: 80 + R() * 150 });
      }
      if (g.life > 0 && g.width > 0.5 && g.x > -30 && g.x < w + 30 && g.y > -30 && g.y < h + 30) next.push(g);
    }
    agents = next;
  }

  // when the vines stop with leaves still owed, hang them along the vines grown so far,
  // so the count is always exact
  function finish() {
    if (!counted) return;
    while (leavesLeft > 0 && trail.length) {
      const t = trail[Math.floor(R() * trail.length)];
      leaf(t.x, t.y, 5 + t.w * 3.2, t.a + (R() < 0.5 ? 1 : -1) * (0.9 + R() * 0.5), leafCol());
      leavesLeft--;
    }
    data.onGrow?.(1);
  }
  function tick() {
    for (let i = 0; i < 2 && agents.length; i++) step();
    if (counted) data.onGrow?.(Math.min(0.99, stepsDone / stepsGuess));
    if (agents.length && visible) raf = requestAnimationFrame(tick);
    else {
      raf = 0;
      if (!agents.length) finish();
    }
  }
  function run() {
    if (reduceMq.matches) {
      for (let i = 0; i < 2400 && agents.length; i++) step();
      finish();
      return;
    }
    if (!raf && agents.length && visible) raf = requestAnimationFrame(tick);
  }

  const onMove = (e: PointerEvent) => {
    const box = hero.getBoundingClientRect();
    pointer.x = e.clientX - box.left;
    pointer.y = e.clientY - box.top;
    pointer.on = true;
    // a pointer resting on the name or the buds should not pull every vine onto them
    pointer.overText = keepOut.some((k) => pointer.x > k.x && pointer.x < k.x + k.w && pointer.y > k.y && pointer.y < k.y + k.h);
  };
  const onLeave = () => (pointer.on = false);
  const onClick = (e: MouseEvent) => {
    if ((e.target as Element).closest('a, button')) return;
    const box = hero.getBoundingClientRect();
    const a = -Math.PI / 2 + (R() - 0.5) * 1.2;
    agents.push({ x: e.clientX - box.left, y: e.clientY - box.top, a, home: a, width: 2.6, life: 90 + R() * 70 });
    run();
  };

  let lastW = 0;
  const ro = new ResizeObserver(() => {
    const nw = Math.round(hero.clientWidth);
    if (nw === lastW) return;
    lastW = nw;
    plant();
    run();
  });
  const io = new IntersectionObserver((es) => {
    visible = es[0].isIntersecting;
    if (visible) run();
  });

  const start = () => {
    lastW = Math.round(hero.clientWidth);
    plant();
    run();
    ro.observe(hero);
    io.observe(hero);
  };
  // wait for the fonts so the keep-out boxes match the real text
  let cancelled = false;
  let started = false;
  (document.fonts?.ready ?? Promise.resolve()).then(() => {
    if (cancelled) return;
    started = true;
    start();
  });

  hero.addEventListener('pointermove', onMove);
  hero.addEventListener('pointerleave', onLeave);
  hero.addEventListener('click', onClick);

  const regrow = () => {
    if (!started) return;
    plant();
    run();
  };

  const stop = () => {
    cancelled = true;
    cancelAnimationFrame(raf);
    ro.disconnect();
    io.disconnect();
    hero.removeEventListener('pointermove', onMove);
    hero.removeEventListener('pointerleave', onLeave);
    hero.removeEventListener('click', onClick);
  };
  return { stop, regrow };
}
