// Prototype (?garden=rain): the month's running cost falls once as rain while the
// vines grow, one drop for every DROP_CENTS, and gathers in a thin puddle along the
// ground. It rains once per visit and stops; under reduced motion only the puddle is drawn.

/** How many cents one raindrop stands for. */
export const DROP_CENTS = 10;

export function rain(hero: HTMLElement, usd: number, seconds = 5): { stop: () => void } {
  const canvas = hero.querySelector<HTMLCanvasElement>('canvas.og-rain');
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return { stop: () => {} };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const box = hero.getBoundingClientRect();
  const w = Math.max(1, box.width);
  const h = Math.max(1, box.height);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const total = Math.round((usd * 100) / DROP_CENTS);
  // the ground the rain lands on: the hero's foot, where the vines come up
  const ground = h - 24;
  type Drop = { x: number; y: number; v: number; at: number; splash: number; land: number };
  const drops: Drop[] = Array.from({ length: total }, (_, i) => ({
    x: 12 + Math.random() * (w - 24),
    y: -20 - Math.random() * 60,
    // some land short, on the ground between the vines, not all on one line
    land: ground - Math.random() * 90,
    v: 9 + Math.random() * 5,
    // spread evenly over the shower, with a little jitter
    at: ((i + Math.random()) / total) * seconds * 1000,
    splash: -1,
  }));

  // the ground soaks it up: a band of wet soil along the foot that deepens with every drop
  let landed = 0;
  function puddle() {
    if (!landed) return;
    const f = landed / total;
    const band = 20 + f * 50;
    const g = ctx!.createLinearGradient(0, h - band, 0, h);
    g.addColorStop(0, 'rgba(95, 149, 164, 0)');
    g.addColorStop(1, `rgba(95, 149, 164, ${0.08 + f * 0.22})`);
    ctx!.fillStyle = g;
    ctx!.fillRect(0, h - band, w, band);
  }

  if (reduce) {
    landed = total;
    puddle();
    return { stop: () => {} };
  }

  let raf = 0;
  const t0 = performance.now();
  function frame(now: number) {
    const t = now - t0;
    ctx!.clearRect(0, 0, w, h);
    puddle();
    let live = 0;
    for (const d of drops) {
      if (t < d.at) {
        live++;
        continue;
      }
      if (d.splash < 0) {
        d.y += d.v;
        if (d.y >= d.land) {
          d.splash = 0;
          landed++;
        } else {
          live++;
          ctx!.strokeStyle = 'rgba(160, 200, 214, 0.55)';
          ctx!.lineWidth = 1.4;
          ctx!.beginPath();
          ctx!.moveTo(d.x, d.y - 11);
          ctx!.lineTo(d.x, d.y);
          ctx!.stroke();
        }
      } else if (d.splash < 10) {
        live++;
        d.splash++;
        ctx!.strokeStyle = `rgba(160, 200, 214, ${0.5 - d.splash * 0.05})`;
        ctx!.lineWidth = 1;
        ctx!.beginPath();
        ctx!.ellipse(d.x, d.land + 3, 2 + d.splash * 0.9, 1 + d.splash * 0.3, 0, 0, Math.PI * 2);
        ctx!.stroke();
      }
    }
    if (live) raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return { stop: () => cancelAnimationFrame(raf) };
}
