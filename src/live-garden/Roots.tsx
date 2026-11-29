'use client';

// The roots: the technical view of one pot. An architecture map in four rows (your device,
// the edge, the part doing the work, where data lives) with the requests drawn as roots
// between the parts, plus "one visit, itemized". Layers add detail only when asked for, so
// the default stays quiet: Requests is on; Wire, Cost, Data, Limits and Planned are off.
// Tapping a request (in the list or on the map) pins it: its root and both ends light up.

import { useLayoutEffect, useRef, useState } from 'react';
import { RootsArt } from './RootsArt';
import { LAYERS, TIERS, type Layer, type RootEdge, type Site } from './sites';

interface Drawn {
  d: string;
  x: number;
  y: number;
  edge: RootEdge;
  n: number;
}

/** A soft root between two boxes: down from the bottom of the upper one to the top of the lower one. */
function rootPath(a: DOMRect, b: DOMRect, box: DOMRect, bend: number) {
  const ax = a.left + a.width / 2 - box.left;
  const bx = b.left + b.width / 2 - box.left;
  let ay: number, by: number;
  if (Math.abs(a.top - b.top) < 4) {
    // same row: side to side, sagging down
    const l = a.left < b.left;
    const x1 = (l ? a.right : a.left) - box.left;
    const x2 = (l ? b.left : b.right) - box.left;
    const y = a.top + a.height / 2 - box.top;
    const d = `M${x1} ${y} C ${x1 + (x2 - x1) * 0.3} ${y + 26}, ${x1 + (x2 - x1) * 0.7} ${y + 26}, ${x2} ${y}`;
    return { d, x: (x1 + x2) / 2, y: y + 19 };
  }
  const down = a.top < b.top;
  ay = (down ? a.bottom : a.top) - box.top;
  by = (down ? b.top : b.bottom) - box.top;
  const c1x = ax + bend;
  const c2x = bx - bend;
  const my = (ay + by) / 2;
  const d = `M${ax} ${ay} C ${c1x} ${my}, ${c2x} ${my}, ${bx} ${by}`;
  // the curve's midpoint
  return { d, x: (ax + c1x * 3 + c2x * 3 + bx) / 8, y: my };
}

export function Roots({ site, sites, onSite, active }: { site: Site; sites: Site[]; onSite: (id: string) => void; active: boolean }) {
  // the picture first; the detailed map is one tap away
  const [mode, setMode] = useState<'art' | 'map'>('art');
  const [on, setOn] = useState<Set<Layer>>(() => new Set(['requests']));
  const [hover, setHover] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  const hot = hover ?? pinned;
  const box = useRef<HTMLDivElement>(null);
  const [drawn, setDrawn] = useState<Drawn[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });

  const has = (l: Layer) => on.has(l);
  const toggle = (l: Layer) =>
    setOn((s) => {
      const n = new Set(s);
      if (n.has(l)) n.delete(l);
      else n.add(l);
      return n;
    });

  const r = site.roots;
  const nodes = r.nodes.filter((n) => !n.planned || has('planned'));
  const ids = new Set(nodes.map((n) => n.id));
  const edges = r.edges.filter((e) => (!e.planned || has('planned')) && ids.has(e.from) && ids.has(e.to));
  const layerKey = [...on].sort().join(',');
  const hotEdge = hot ? edges[hot - 1] : undefined;
  const pin = (n: number) => setPinned((p) => (p === n ? null : n));
  const pick = (id: string) => {
    setPinned(null);
    onSite(id);
  };

  // measure the boxes and draw the roots between them; again whenever the layout moves
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const draw = () => {
      const b = el.getBoundingClientRect();
      const rect = (id: string) => el.querySelector(`[data-node="${id}"]`)?.getBoundingClientRect();
      const out: Drawn[] = [];
      edges.forEach((edge, i) => {
        const a = rect(edge.from);
        const c = rect(edge.to);
        if (!a || !c) return;
        const p = rootPath(a, c, b, (i % 2 ? -1 : 1) * 18);
        out.push({ ...p, edge, n: i + 1 });
      });
      setDrawn(out);
      setSize({ w: b.width, h: el.scrollHeight });
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site.id, layerKey]);

  return (
    <div className={`lr is-${mode}`}>
      <div className="lr-bar">
        <div className="lr-mode" role="group" aria-label="Show the roots as">
          <button type="button" aria-pressed={mode === 'art'} onClick={() => setMode('art')}>
            Picture
          </button>
          <button type="button" aria-pressed={mode === 'map'} onClick={() => setMode('map')}>
            Detailed map
          </button>
        </div>
        <div className="lr-sites" role="tablist" aria-label="Site">
          {sites.map((s) => (
            <button key={s.id} type="button" role="tab" aria-selected={s.id === site.id} onClick={() => pick(s.id)}>
              {s.name}
            </button>
          ))}
        </div>
        {mode === 'map' && (
          <div className="lr-layers" role="group" aria-label="Layers">
            {LAYERS.map((l) => (
              <button key={l.id} type="button" className={`lr-chip is-${l.id}`} aria-pressed={has(l.id)} title={l.hint} onClick={() => toggle(l.id)}>
                {l.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {mode === 'art' && (
        <RootsArt
          sites={sites}
          site={site}
          active={active}
          onMap={(id) => {
            pick(id);
            setMode('map');
          }}
        />
      )}

      {mode === 'map' && (
        <div className="lr-body">
          <div className="lr-map" ref={box}>
            <svg className="lr-wires" width={size.w} height={size.h} aria-hidden="true">
              {drawn.map((w) => (
                <g
                  key={w.n}
                  className={`lr-wire ${w.edge.leak ? 'is-leak' : ''} ${w.edge.planned ? 'is-planned' : ''} ${hot === w.n ? 'is-hot' : ''} ${hot && hot !== w.n ? 'is-dim' : ''}`}
                >
                  <path d={w.d} />
                  {has('requests') && (
                    <>
                      <circle cx={w.x} cy={w.y} r="9" onPointerEnter={() => setHover(w.n)} onPointerLeave={() => setHover(null)} onClick={() => pin(w.n)} />
                      <text x={w.x} y={w.y + 3.5}>
                        {w.n}
                      </text>
                    </>
                  )}
                </g>
              ))}
            </svg>
            {TIERS.map((t, ti) => {
              const row = nodes.filter((n) => n.tier === ti);
              if (!row.length) return null;
              return (
                <section key={t} className="lr-tier" aria-label={t}>
                  <h3>{t}</h3>
                  <div className="lr-row">
                    {row.map((n) => (
                      <div
                        key={n.id}
                        className={`lr-node ${n.planned ? 'is-planned' : ''} ${hotEdge && (hotEdge.from === n.id || hotEdge.to === n.id) ? 'is-hot' : ''}`}
                        data-node={n.id}
                      >
                        <b>
                          {n.name}
                          {n.planned && <em>planned</em>}
                        </b>
                        <span className="lr-tech">{n.tech}</span>
                        {has('wire') && n.runs && <span className="lr-ann is-wire">{n.runs}</span>}
                        {has('cost') && n.cost && <span className="lr-ann is-cost">{n.cost}</span>}
                        {has('data') && n.data && <span className="lr-ann is-data">{n.data}</span>}
                        {has('limits') && n.limits && <span className="lr-ann is-limits">{n.limits}</span>}
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}
            <p className="lr-legend" aria-hidden="true">
              <span className="is-root">a root: requests between two parts</span>
              <span className="is-leak">the leak</span>
              {has('planned') && <span className="is-planned">planned</span>}
            </p>
          </div>

          <aside className="lr-side">
            {has('requests') && (
              <ol className="lr-reqs" aria-label="Requests">
                {drawn.map((w) => {
                  const from = r.nodes.find((n) => n.id === w.edge.from)?.name;
                  const to = r.nodes.find((n) => n.id === w.edge.to)?.name;
                  return (
                    <li key={w.n} className={`${w.edge.leak ? 'is-leak' : ''} ${w.edge.planned ? 'is-planned' : ''} ${hot === w.n ? 'is-hot' : ''}`}>
                      <button
                        type="button"
                        className="lr-req"
                        aria-pressed={pinned === w.n}
                        onPointerEnter={() => setHover(w.n)}
                        onPointerLeave={() => setHover(null)}
                        onClick={() => pin(w.n)}
                      >
                        <span className="lr-num">{w.n}</span>
                        <span>
                          <b>
                            {from} → {to}
                          </b>
                          {w.edge.label}
                          {w.edge.leak && <em> The leak: {w.edge.leak}</em>}
                          {has('wire') && w.edge.wire && <span className="lr-ann is-wire">{w.edge.wire}</span>}
                          {has('cost') && w.edge.cost && <span className="lr-ann is-cost">{w.edge.cost}</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}

            <div className="lr-visit">
              <h3>One visit, itemized</h3>
              <table>
                <thead>
                  <tr>
                    <th scope="col">What</th>
                    <th scope="col">How often</th>
                    <th scope="col">Uses</th>
                    <th scope="col">Each</th>
                  </tr>
                </thead>
                <tbody>
                  {r.items.map((it) => (
                    <tr key={it.what}>
                      <th scope="row">{it.what}</th>
                      <td>{it.often}</td>
                      <td>{it.uses}</td>
                      <td className="lr-each">{it.each}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="lr-per">{r.perVisit}</p>
              <p className="lr-note">{r.note}</p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
