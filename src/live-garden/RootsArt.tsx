'use client';

// The roots as a picture: a slice of soil under the pots, drawn from the same data as the map.
// Each root is a path requests travel, and every drop moving down it is a request, at that
// path's own pace. Orange drops are the leak: water that slips off the root and soaks away
// (requests nobody needed). Bulbs sit at the edge, tubers do the work, and data lives in
// pools and geodes at the bottom. A pale thread of mycelium joins two sites that really talk.
// Hover or tap anything for what it is; the detailed map is one tap from there.

import { useEffect, useRef, useState } from 'react';
import { seededRandom, seedFrom } from '@/overgrowth/vines';
import type { RootEdge, RootNode, Site } from './sites';

type Kind = 'crown' | 'bulb' | 'tuber' | 'pool' | 'geode';
const kindOf = (n: RootNode): Kind => n.art ?? (['crown', 'bulb', 'tuber', 'pool'] as const)[n.tier];

interface Pt {
  x: number;
  y: number;
}
interface ArtNode {
  site: Site;
  node: RootNode;
  kind: Kind;
  x: number;
  y: number;
  /** half width and half height of the shape */
  rx: number;
  ry: number;
}
interface ArtRoot {
  site: Site;
  edge: RootEdge;
  pts: Pt[];
  /** running length at each point */
  len: number[];
  w0: number;
  w1: number;
  hairs: { t: number; a: number; l: number }[];
  /** when it starts and ends growing, 0..1 of the grow */
  g0: number;
  g1: number;
}
interface Drop {
  r: ArtRoot;
  /** distance along the root, px */
  d: number;
  /** a leaked drop has left the root and is falling */
  fall?: { x: number; y: number; vx: number; vy: number; life: number };
  leakAt?: number;
}
interface Hit {
  kind: 'node' | 'root';
  site: Site;
  node?: RootNode;
  edge?: RootEdge;
  x: number;
  y: number;
}

const GROW_MS = 2600;
const SURFACE = 100;

function token(el: Element, name: string, fallback: string) {
  return getComputedStyle(el).getPropertyValue(name).trim() || fallback;
}

/** Points along a soft, wobbly root from a to b. */
function rootLine(a: Pt, b: Pt, R: () => number): Pt[] {
  const dy = b.y - a.y;
  const c1 = { x: a.x + (R() - 0.5) * 50, y: a.y + dy * 0.45 };
  const c2 = { x: b.x + (R() - 0.5) * 50, y: b.y - dy * 0.35 };
  const phase = R() * Math.PI * 2;
  const amp = 3 + R() * 4;
  const out: Pt[] = [];
  const N = 44;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const u = 1 - t;
    const x = u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x;
    const y = u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y;
    out.push({ x, y });
  }
  // a little wander, sideways to the line, zero at both ends
  return out.map((p, i) => {
    const t = i / N;
    const q = out[Math.min(N, i + 1)];
    const o = out[Math.max(0, i - 1)];
    const tx = q.x - o.x;
    const ty = q.y - o.y;
    const m = Math.hypot(tx, ty) || 1;
    const w = Math.sin(t * Math.PI * 3 + phase) * Math.sin(t * Math.PI) * amp;
    return { x: p.x + (-ty / m) * w, y: p.y + (tx / m) * w };
  });
}

function lengths(pts: Pt[]) {
  const out = [0];
  for (let i = 1; i < pts.length; i++) out.push(out[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return out;
}

/** The point (and direction) at distance d along a root. */
function along(r: ArtRoot, d: number) {
  const { pts, len } = r;
  let i = 1;
  while (i < len.length - 1 && len[i] < d) i++;
  const a = pts[i - 1];
  const b = pts[i];
  const f = Math.max(0, Math.min(1, (d - len[i - 1]) / (len[i] - len[i - 1] || 1)));
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    dx: b.x - a.x,
    dy: b.y - a.y,
  };
}

/** Lay out every shown site: pots along the top, their parts by depth below. */
function layout(sites: Site[], W: number, H: number) {
  const nodes: ArtNode[] = [];
  const roots: ArtRoot[] = [];
  const col = W / sites.length;
  const deep = H - SURFACE - 46;
  sites.forEach((site, si) => {
    const R = seededRandom(seedFrom(`roots-art:${site.id}`));
    const cx = col * (si + 0.5);
    const at = new Map<string, ArtNode>();
    for (let tier = 0; tier < 4; tier++) {
      const row = site.roots.nodes.filter((n) => n.tier === tier);
      const spread = Math.min(col * (sites.length === 1 ? 0.3 : 0.34), 130);
      row.forEach((node, k) => {
        const kind = kindOf(node);
        const off = row.length === 1 ? (tier ? (R() - 0.5) * 30 : 0) : (k - (row.length - 1) / 2) * spread * (row.length > 2 ? 0.9 : 1.1);
        const y = tier === 0 ? SURFACE + 4 : SURFACE + (deep * (tier - 0.25)) / 3 + (R() - 0.5) * 26 + (k % 2) * 18;
        const size = kind === 'pool' ? (node.id === 'redis' ? 1.25 : 1) : 1;
        const [rx, ry] =
          kind === 'crown' ? [10, 6] : kind === 'bulb' ? [13, 15] : kind === 'tuber' ? [21, 13] : kind === 'pool' ? [44 * size, 15 * size] : [17, 15];
        const a: ArtNode = {
          site,
          node,
          kind,
          x: cx + off,
          y,
          rx: Math.min(rx, col * 0.32),
          ry,
        };
        at.set(node.id, a);
        nodes.push(a);
      });
    }
    site.roots.edges.forEach((edge) => {
      const a = at.get(edge.from);
      const b = at.get(edge.to);
      if (!a || !b) return;
      // roots always grow downward; the drops still travel from → to
      const [top, bottom] = a.y <= b.y ? [a, b] : [b, a];
      const start = { x: top.x, y: top.y + top.ry * 0.7 };
      const end = { x: bottom.x, y: bottom.y - bottom.ry * 0.8 };
      let pts = rootLine(start, end, R);
      if (top !== a) pts = pts.reverse();
      const t0 = Math.min(a.node.tier, b.node.tier);
      const w0 = Math.max(2.2, 7 - t0 * 1.7) * (edge.planned ? 0.6 : 1);
      const hairs = Array.from({ length: 5 + Math.floor(R() * 5) }, () => ({
        t: 0.15 + R() * 0.75,
        a: (R() - 0.5) * 2.2,
        l: 6 + R() * 14,
      }));
      roots.push({
        site,
        edge,
        pts,
        len: lengths(pts),
        w0,
        w1: Math.max(1.3, w0 * 0.42),
        hairs,
        g0: t0 * 0.24,
        g1: t0 * 0.24 + 0.4,
      });
    });
  });
  return { nodes, roots };
}

/** A drop of water as a small glowing sprite, drawn once per colour. */
function sprite(color: string, dpr: number) {
  const c = document.createElement('canvas');
  const s = 16 * dpr;
  c.width = c.height = s;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, color);
  grd.addColorStop(0.28, color);
  grd.addColorStop(1, 'transparent');
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  return c;
}

export function RootsArt({
  sites,
  site,
  active,
  onMap,
}: {
  sites: Site[];
  /** On a phone only this one is drawn. */
  site: Site;
  active: boolean;
  /** Open the detailed map at a site. */
  onMap: (id: string) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [hit, setHit] = useState<Hit | null>(null);
  const [pinned, setPinned] = useState(false);
  const hitRef = useRef<Hit | null>(null);
  hitRef.current = hit;
  const sceneRef = useRef<{ nodes: ArtNode[]; roots: ArtRoot[] } | null>(null);

  useEffect(() => {
    const el = wrap.current;
    const canvas = cv.current;
    if (!el || !canvas || !active) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const phone = window.matchMedia('(max-width: 760px)').matches;
    const shown = phone ? [site] : sites;

    const C = {
      sky: token(el, '--lg-sky', '#0c130d'),
      soil: token(el, '--lg-soil', '#1a120b'),
      root: token(el, '--lg-root', '#8a6b4a'),
      water: token(el, '--la-drop', '#9fd3e0'),
      leak: token(el, '--lg-leak', '#e08a5b'),
      text: token(el, '--lg-text', '#e9f0df'),
      dim: token(el, '--lg-dim', '#8fa283'),
      bulb: token(el, '--la-bulb', '#d8c39a'),
      tuber: token(el, '--la-tuber', '#a77b52'),
      pool: token(el, '--lg-water', '#5f95a4'),
      geode: token(el, '--la-geode', '#a99be0'),
      myc: token(el, '--la-myc', '#e7e2cf'),
      pot: token(el, '--la-pot', '#86593a'),
      leaf: token(el, '--lg-leaf', '#5d8c44'),
      potDark: token(el, '--la-pot-dark', '#5e3f28'),
      deep: token(el, '--la-deep', '#0b0805'),
    };

    let W = 0;
    let H = 0;
    let dpr = 1;
    let soil: HTMLCanvasElement | null = null;
    let blue: HTMLCanvasElement | null = null;
    let orange: HTMLCanvasElement | null = null;
    let scene = { nodes: [] as ArtNode[], roots: [] as ArtRoot[] };
    let drops: Drop[] = [];
    const t0 = performance.now();
    let last = t0;
    let raf = 0;

    const paintSoil = () => {
      const c = document.createElement('canvas');
      c.width = W * dpr;
      c.height = H * dpr;
      const g = c.getContext('2d')!;
      g.scale(dpr, dpr);
      const R = seededRandom(seedFrom('soil'));
      g.fillStyle = C.sky;
      g.fillRect(0, 0, W, SURFACE);
      const grd = g.createLinearGradient(0, SURFACE, 0, H);
      grd.addColorStop(0, C.soil);
      grd.addColorStop(1, C.deep);
      g.fillStyle = grd;
      g.fillRect(0, SURFACE, W, H - SURFACE);
      // strata
      g.lineWidth = 1;
      for (let k = 1; k <= 5; k++) {
        const y0 = SURFACE + ((H - SURFACE) * k) / 6;
        g.strokeStyle = `rgba(255, 235, 200, ${0.035 - k * 0.004})`;
        g.beginPath();
        for (let x = 0; x <= W; x += 12) g.lineTo(x, y0 + Math.sin(x / 70 + k * 2) * 5 + Math.sin(x / 23 + k) * 2);
        g.stroke();
      }
      // pebbles and grain
      for (let i = 0; i < (W * H) / 4200; i++) {
        const x = R() * W;
        const y = SURFACE + 8 + R() * (H - SURFACE - 8);
        g.fillStyle = `rgba(${170 + R() * 50}, ${150 + R() * 40}, ${120 + R() * 30}, ${0.05 + R() * 0.08})`;
        g.beginPath();
        g.ellipse(x, y, 1.5 + R() * 5, 1 + R() * 3, R() * 3, 0, Math.PI * 2);
        g.fill();
      }
      for (let i = 0; i < (W * H) / 260; i++) {
        g.fillStyle = `rgba(255, 240, 210, ${R() * 0.05})`;
        g.fillRect(R() * W, SURFACE + R() * (H - SURFACE), 1, 1);
      }
      // the ground line, and the pots sitting on it
      g.fillStyle = '#2b1d12';
      g.fillRect(0, SURFACE - 3, W, 6);
      shown.forEach((s, i) => {
        const cx = (W / shown.length) * (i + 0.5);
        g.fillStyle = C.potDark;
        g.beginPath();
        g.moveTo(cx - 34, SURFACE - 40);
        g.lineTo(cx + 34, SURFACE - 40);
        g.lineTo(cx + 25, SURFACE + 2);
        g.lineTo(cx - 25, SURFACE + 2);
        g.closePath();
        g.fill();
        g.fillStyle = C.pot;
        g.fillRect(cx - 38, SURFACE - 48, 76, 10);
        // a sprout, so it reads as a pot of something growing
        const R2 = seededRandom(seedFrom(`sprout:${s.id}`));
        const tip = { x: cx + (R2() - 0.5) * 8, y: SURFACE - 76 };
        g.strokeStyle = C.leaf;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(cx, SURFACE - 48);
        g.quadraticCurveTo(cx + (R2() - 0.5) * 12, SURFACE - 62, tip.x, tip.y);
        g.stroke();
        g.fillStyle = C.leaf;
        for (const side of [-1, 1]) {
          g.save();
          g.translate(tip.x, tip.y + 6);
          g.rotate(side * (0.35 + R2() * 0.3) * -1);
          g.beginPath();
          g.ellipse(side * 9, 0, 9, 3.6, 0, 0, Math.PI * 2);
          g.fill();
          g.restore();
        }
        g.textAlign = 'right';
        g.fillStyle = C.text;
        g.font = `600 12px ${getComputedStyle(el).getPropertyValue('--display') || 'sans-serif'}`;
        g.fillText(s.name, cx - 46, SURFACE - 30);
        g.fillStyle = C.dim;
        g.font = `400 10px ${getComputedStyle(el).getPropertyValue('--mono') || 'monospace'}`;
        g.fillText(s.monthlyUsd ? `$${s.monthlyUsd} a month` : 'free tier', cx - 46, SURFACE - 16);
      });
      return c;
    };

    const size = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = el.clientWidth;
      if (!W) return;
      H = phone ? 560 : Math.max(560, Math.min(720, Math.round(W * 0.5)));
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      canvas.style.height = `${H}px`;
      scene = layout(shown, W, H);
      sceneRef.current = scene;
      drops = [];
      soil = paintSoil();
      blue = sprite(C.water, dpr);
      orange = sprite(C.leak, dpr);
    };

    const pathRoot = (r: ArtRoot, upto: number) => {
      // the root as a filled, tapering shape up to `upto` (0..1)
      const n = Math.max(2, Math.ceil(r.pts.length * upto));
      const L: Pt[] = [];
      const Rt: Pt[] = [];
      for (let i = 0; i < n; i++) {
        const p = r.pts[i];
        const q = r.pts[Math.min(r.pts.length - 1, i + 1)];
        const o = r.pts[Math.max(0, i - 1)];
        const tx = q.x - o.x;
        const ty = q.y - o.y;
        const m = Math.hypot(tx, ty) || 1;
        const t = i / (r.pts.length - 1);
        const w = (r.w0 + (r.w1 - r.w0) * t) / 2;
        L.push({ x: p.x + (-ty / m) * w, y: p.y + (tx / m) * w });
        Rt.push({ x: p.x - (-ty / m) * w, y: p.y - (tx / m) * w });
      }
      ctx.beginPath();
      ctx.moveTo(L[0].x, L[0].y);
      for (const p of L) ctx.lineTo(p.x, p.y);
      for (let i = Rt.length - 1; i >= 0; i--) ctx.lineTo(Rt[i].x, Rt[i].y);
      ctx.closePath();
    };

    const drawNode = (a: ArtNode, alpha: number, hot: boolean) => {
      if (alpha <= 0) return;
      const { x, y, rx, ry, kind, node } = a;
      ctx.save();
      ctx.globalAlpha = alpha * (node.planned ? 0.55 : 1);
      if (node.planned) ctx.setLineDash([4, 4]);
      ctx.lineWidth = hot ? 2.4 : 1.3;
      if (kind === 'crown') {
        ctx.fillStyle = C.root;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === 'bulb') {
        // an onion: round body, a point at the top
        ctx.beginPath();
        ctx.moveTo(x, y - ry * 1.25);
        ctx.bezierCurveTo(x + rx * 0.4, y - ry * 0.9, x + rx * 1.1, y - ry * 0.4, x + rx, y + ry * 0.2);
        ctx.bezierCurveTo(x + rx * 0.9, y + ry, x - rx * 0.9, y + ry, x - rx, y + ry * 0.2);
        ctx.bezierCurveTo(x - rx * 1.1, y - ry * 0.4, x - rx * 0.4, y - ry * 0.9, x, y - ry * 1.25);
        ctx.closePath();
        const g = ctx.createRadialGradient(x - rx * 0.3, y - ry * 0.2, 1, x, y, rx * 1.4);
        g.addColorStop(0, '#f3e6c6');
        g.addColorStop(1, C.bulb);
        ctx.fillStyle = node.planned ? 'transparent' : g;
        ctx.fill();
        ctx.strokeStyle = hot ? C.text : 'rgba(80, 55, 30, 0.9)';
        ctx.stroke();
        // its skin lines
        ctx.globalAlpha *= 0.35;
        ctx.beginPath();
        ctx.moveTo(x, y - ry * 1.1);
        ctx.quadraticCurveTo(x - rx * 0.6, y, x - rx * 0.2, y + ry * 0.75);
        ctx.moveTo(x, y - ry * 1.1);
        ctx.quadraticCurveTo(x + rx * 0.6, y, x + rx * 0.2, y + ry * 0.75);
        ctx.stroke();
      } else if (kind === 'tuber') {
        const R = seededRandom(seedFrom(node.id + a.site.id));
        ctx.beginPath();
        for (let i = 0; i <= 20; i++) {
          const t = (i / 20) * Math.PI * 2;
          const k = 1 + Math.sin(t * 3 + R() * 6) * 0.06;
          ctx.lineTo(x + Math.cos(t) * rx * k, y + Math.sin(t) * ry * k);
        }
        ctx.closePath();
        const g = ctx.createRadialGradient(x - rx * 0.35, y - ry * 0.4, 1, x, y, rx * 1.2);
        g.addColorStop(0, '#c79a6c');
        g.addColorStop(1, C.tuber);
        ctx.fillStyle = node.planned ? 'transparent' : g;
        ctx.fill();
        ctx.strokeStyle = hot ? C.text : 'rgba(60, 38, 20, 0.9)';
        ctx.stroke();
        if (!node.planned) {
          ctx.fillStyle = 'rgba(70, 45, 25, 0.6)';
          for (let i = 0; i < 4; i++) {
            ctx.beginPath();
            ctx.arc(x + (R() - 0.5) * rx * 1.2, y + (R() - 0.5) * ry, 1.3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (kind === 'pool') {
        // water held underground: a lens of blue with light on it
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        const g = ctx.createLinearGradient(0, y - ry, 0, y + ry);
        g.addColorStop(0, '#8cc2cf');
        g.addColorStop(1, '#22414a');
        ctx.fillStyle = node.planned ? 'transparent' : g;
        ctx.fill();
        ctx.strokeStyle = hot ? C.text : node.planned ? C.pool : 'rgba(20, 40, 45, 0.9)';
        ctx.stroke();
        if (!node.planned) {
          const now = performance.now() / 1000;
          ctx.strokeStyle = 'rgba(230, 250, 255, 0.35)';
          ctx.lineWidth = 1;
          for (let k = 0; k < 3; k++) {
            const sx = x - rx * 0.5 + ((now * 6 + k * 23) % (rx * 0.9));
            ctx.beginPath();
            ctx.moveTo(sx, y - ry * 0.35 + k * 4);
            ctx.lineTo(sx + 10, y - ry * 0.35 + k * 4);
            ctx.stroke();
          }
        }
      } else {
        // a geode: a cracked stone full of crystals
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0.2, 0, Math.PI * 2);
        ctx.fillStyle = '#3a3036';
        ctx.fill();
        ctx.strokeStyle = hot ? C.text : 'rgba(20, 15, 18, 0.9)';
        ctx.stroke();
        ctx.fillStyle = C.geode;
        for (let k = 0; k < 7; k++) {
          const t = (k / 7) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(x + Math.cos(t) * rx * 0.7, y + Math.sin(t) * ry * 0.7);
          ctx.lineTo(x + Math.cos(t + 0.35) * rx * 0.2, y + Math.sin(t + 0.35) * ry * 0.2);
          ctx.lineTo(x + Math.cos(t + 0.6) * rx * 0.68, y + Math.sin(t + 0.6) * ry * 0.68);
          ctx.closePath();
          ctx.globalAlpha = alpha * (0.5 + (k % 3) * 0.2);
          ctx.fill();
        }
      }
      ctx.restore();
      if (kind !== 'crown') {
        ctx.save();
        ctx.globalAlpha = alpha * (hot ? 1 : 0.5);
        ctx.fillStyle = hot ? C.text : C.dim;
        ctx.font = `400 10px ${getComputedStyle(el).getPropertyValue('--mono') || 'monospace'}`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = C.soil;
        ctx.strokeText(node.name, x, y + ry + 13);
        ctx.fillText(node.name, x, y + ry + 13);
        ctx.restore();
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const g = still ? 1 : Math.min(1, (now - t0) / GROW_MS);
      const hot = hitRef.current;
      if (!W || !soil) {
        if (!still) raf = requestAnimationFrame(frame);
        return;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (soil) ctx.drawImage(soil, 0, 0, W, H);

      // the mycelium: a pale thread between two sites that really talk
      const a = scene.nodes.find((n) => n.site.id === 'calebs-garden' && n.node.id === 'mtt');
      const b = scene.nodes.find((n) => n.site.id === 'madtown' && n.node.id === 'public');
      if (a && b && g >= 1) {
        ctx.save();
        ctx.strokeStyle = C.myc;
        ctx.lineWidth = 0.8;
        ctx.globalAlpha = 0.18 + Math.sin(now / 900) * 0.06;
        const midY = Math.max(a.y, b.y) + 70;
        for (let k = 0; k < 3; k++) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y + a.ry);
          ctx.bezierCurveTo(a.x - 60 - k * 18, midY + k * 10, b.x + 60 + k * 14, midY - k * 8, b.x, b.y + b.ry);
          ctx.stroke();
        }
        ctx.restore();
      }

      // roots
      for (const r of scene.roots) {
        const p = Math.max(0, Math.min(1, (g - r.g0) / (r.g1 - r.g0)));
        if (p <= 0) continue;
        const isHot = hot?.edge === r.edge;
        ctx.save();
        ctx.globalAlpha = r.edge.planned ? 0.4 : hot && !isHot ? 0.55 : 1;
        if (r.edge.planned) {
          ctx.setLineDash([5, 6]);
          ctx.strokeStyle = C.root;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          const n = Math.ceil(r.pts.length * p);
          for (let i = 0; i < n; i++) ctx.lineTo(r.pts[i].x, r.pts[i].y);
          ctx.stroke();
        } else {
          pathRoot(r, p);
          ctx.fillStyle = isHot ? '#b88d62' : C.root;
          ctx.fill();
          ctx.strokeStyle = r.edge.leak ? 'rgba(224, 138, 91, 0.55)' : 'rgba(40, 26, 14, 0.6)';
          ctx.lineWidth = 1;
          ctx.stroke();
          // root hairs
          ctx.strokeStyle = C.root;
          ctx.lineWidth = 0.8;
          ctx.globalAlpha *= 0.55;
          for (const h of r.hairs) {
            if (h.t > p) continue;
            const q = along(r, h.t * r.len[r.len.length - 1]);
            const ang = Math.atan2(q.dy, q.dx) + Math.PI / 2 + h.a;
            ctx.beginPath();
            ctx.moveTo(q.x, q.y);
            ctx.quadraticCurveTo(
              q.x + Math.cos(ang) * h.l * 0.6,
              q.y + Math.sin(ang) * h.l * 0.4 + 3,
              q.x + Math.cos(ang) * h.l,
              q.y + Math.sin(ang) * h.l + 4,
            );
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // nodes, each fading in as its roots reach it
      for (const n of scene.nodes) {
        const alpha = n.node.tier === 0 ? 1 : Math.max(0, Math.min(1, (g - n.node.tier * 0.24 - 0.05) / 0.18));
        drawNode(n, alpha, hot?.node === n.node);
      }

      // the drops: one stream per root, at that path's pace
      if (g >= 1 && blue && orange) {
        if (!still) {
          for (const r of scene.roots) {
            const flow = r.edge.planned ? 0 : (r.edge.flow ?? 1);
            if (Math.random() < flow * dt)
              drops.push({
                r,
                d: 0,
                leakAt: r.edge.leak && Math.random() < 0.6 ? 0.25 + Math.random() * 0.6 : undefined,
              });
          }
          if (drops.length > 600) drops.splice(0, drops.length - 600);
        } else if (!drops.length) {
          // a still picture: a few drops resting along each busy root
          for (const r of scene.roots) {
            if (r.edge.planned) continue;
            const n = Math.min(5, Math.ceil((r.edge.flow ?? 1) * 1.2));
            for (let k = 0; k < n; k++) drops.push({ r, d: ((k + 0.5) / n) * r.len[r.len.length - 1] });
          }
        }
        const keep: Drop[] = [];
        for (const d of drops) {
          const total = d.r.len[d.r.len.length - 1];
          if (d.fall) {
            if (!still) {
              d.fall.vy += 60 * dt;
              d.fall.x += d.fall.vx * dt;
              d.fall.y += d.fall.vy * dt;
              d.fall.life -= dt * 0.7;
            }
            if (d.fall.life <= 0 || d.fall.y > H) continue;
            ctx.globalAlpha = Math.max(0, d.fall.life);
            ctx.drawImage(orange, d.fall.x - 8, d.fall.y - 8, 16, 16);
            keep.push(d);
            continue;
          }
          if (!still) d.d += (d.r.edge.leak ? 70 : 85) * dt;
          if (d.d >= total) continue;
          const q = along(d.r, d.d);
          if (d.leakAt !== undefined && d.d / total >= d.leakAt) {
            // it slips off the root and soaks away
            const side = Math.random() < 0.5 ? -1 : 1;
            d.fall = {
              x: q.x,
              y: q.y,
              vx: side * (10 + Math.random() * 16),
              vy: 6,
              life: 1,
            };
            keep.push(d);
            continue;
          }
          ctx.globalAlpha = hot && hot.edge !== d.r.edge && hot.site === d.r.site ? 0.45 : 1;
          ctx.drawImage(d.r.edge.leak ? orange : blue, q.x - 8, q.y - 8, 16, 16);
          keep.push(d);
        }
        drops = keep;
        ctx.globalAlpha = 1;
      }

      if (!still || g < 1) raf = requestAnimationFrame(frame);
    };

    size();
    raf = requestAnimationFrame(frame);
    // a still picture still redraws when something is hovered
    let redraw = 0;
    const poke = () => {
      if (!still) return;
      cancelAnimationFrame(redraw);
      redraw = requestAnimationFrame(frame);
    };
    const ro = new ResizeObserver(() => {
      if (Math.abs(el.clientWidth - W) < 2) return;
      size();
      poke();
    });
    ro.observe(el);
    const stillPoke = () => poke();
    el.addEventListener('lr-art-hover', stillPoke);
    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(redraw);
      ro.disconnect();
      el.removeEventListener('lr-art-hover', stillPoke);
      sceneRef.current = null;
    };
  }, [active, site, sites]);

  const find = (x: number, y: number): Hit | null => {
    const s = sceneRef.current;
    if (!s) return null;
    for (const n of s.nodes) {
      if (n.kind === 'crown') continue;
      if (((x - n.x) / (n.rx + 8)) ** 2 + ((y - n.y) / (n.ry + 8)) ** 2 <= 1)
        return {
          kind: 'node',
          site: n.site,
          node: n.node,
          x: n.x,
          y: n.y + n.ry,
        };
    }
    let best: Hit | null = null;
    let bd = 12;
    for (const r of s.roots) {
      for (const p of r.pts) {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bd) {
          bd = d;
          best = { kind: 'root', site: r.site, edge: r.edge, x: p.x, y: p.y };
        }
      }
    }
    return best;
  };
  const point = (e: React.PointerEvent) => {
    const b = cv.current!.getBoundingClientRect();
    return find(e.clientX - b.left, e.clientY - b.top);
  };
  const changed = () => wrap.current?.dispatchEvent(new Event('lr-art-hover'));

  const nameOf = (s: Site, id: string) => s.roots.nodes.find((n) => n.id === id)?.name ?? id;
  const W = wrap.current?.clientWidth ?? 0;

  return (
    <div className="la">
      <div
        className="la-stage"
        ref={wrap}
        onPointerMove={(e) => {
          if (pinned || e.pointerType !== 'mouse' || (e.target as Element).closest('.la-card')) return;
          setHit(point(e));
          changed();
        }}
        onPointerLeave={() => {
          if (!pinned) {
            setHit(null);
            changed();
          }
        }}
        onClick={(e) => {
          if ((e.target as Element).closest('.la-card')) return;
          const h = point(e as unknown as React.PointerEvent);
          setHit(h);
          setPinned(!!h);
          changed();
        }}
      >
        <canvas
          ref={cv}
          className="la-canvas"
          role="img"
          aria-label="The roots under each pot, drawn as a picture. The detailed map lists every part in text."
        />
        {hit && (
          <div
            className="la-card"
            style={
              {
                left: Math.max(8, Math.min(W - 268, hit.x - 130)),
                top: hit.y + 14,
              } as React.CSSProperties
            }
            onClick={(e) => e.stopPropagation()}
          >
            <span className="la-card-site">{hit.site.name}</span>
            {hit.node ? (
              <>
                <b>
                  {hit.node.name}
                  {hit.node.planned && <em> planned</em>}
                </b>
                <span>{hit.node.tech}</span>
                {hit.node.cost && <span className="is-cost">{hit.node.cost}</span>}
              </>
            ) : hit.edge ? (
              <>
                <b>
                  {nameOf(hit.site, hit.edge.from)} → {nameOf(hit.site, hit.edge.to)}
                  {hit.edge.planned && <em> planned</em>}
                </b>
                <span>{hit.edge.label}</span>
                {hit.edge.leak && <span className="is-leak">The leak: {hit.edge.leak}</span>}
                {hit.edge.cost && <span className="is-cost">{hit.edge.cost}</span>}
              </>
            ) : null}
            <button type="button" onClick={() => onMap(hit.site.id)}>
              Open the detailed map →
            </button>
          </div>
        )}
      </div>
      <p className="la-legend">
        <span className="is-drop">a request, travelling its root</span>
        <span className="is-leak">water wasted: requests nobody needed</span>
        <span className="is-bulb">bulbs sit at the edge</span>
        <span className="is-tuber">tubers do the work</span>
        <span className="is-pool">pools and geodes hold the data</span>
        <span className="is-myc">mycelium: two sites that talk</span>
      </p>
    </div>
  );
}
