import * as G from './Geometry.js';
import { groundGrid } from './Roads.js';
import { R } from './Sites.js';

export const LANDING = 2.6, RUN = 0.8;
const WET = /water|acid|(?<!s)oil|molten|spring|sewage/, near = (a, b, r) => Math.abs(a - b) < r;
const box = p => [Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1]))];
const cut = (a, b, m = 0) => a[0] < b[2] + m && b[0] < a[2] + m && a[1] < b[3] + m && b[1] < a[3] + m;
export const runOf = q => q.run || (q.h1 - q.h0) / RUN;
export const stretch = (q, u0, u1, side = 0) => { const w = (q.width || 2) / 2 + side; return box(G.place([[u0, -w], [u1, -w], [u1, w], [u0, w]], { x: q.x, y: q.y, rot: q.yaw || 0 })); };
export const landingsOf = (q, deep = LANDING) => { const run = runOf(q); return [{ end: 'foot', h: q.h0, r: stretch(q, -deep, 0) }, { end: 'top', h: q.h1, r: stretch(q, run, run + deep) }]; };
const poles = (map, b) => (b.structure ? [...(b.pillars || []).map(k => ({ x: k.x, y: k.y, r: (k.r || 0.3) + 0.2 })), ...(b.walls || []).flatMap(w => w.path.slice(1).map((e, i) => ({ line: [w.path[i], e] })))] : []).map(k => ({ ...k, b }));

export function landingCheck(map) {
    const g = groundGrid(map), { N } = g, W = map.width, D = map.depth, wet = i => WET.test(g.kind[i]), holes = (map.voids || []).map(v => G.shapeArea(v)).filter(a => a.length);
    const houses = map.buildings.filter(b => b.blocks?.length && !b.structure && !b.buried && !b.within).map(b => ({ b, r: box(b.blocks.flatMap(k => G.place(G.place(G.shapeRing(k), { x: k.x || 0, y: k.y || 0, rot: k.rot || 0 }), { x: b.x || 0, y: b.y || 0, rot: b.rot || 0 }))) }));
    const decks = map.buildings.filter(b => b.structure).flatMap(b => (b.decks || []).map(k => ({ h: k.h ?? 0, a: G.shapeArea(k, { x: b.x || 0, y: b.y || 0, rot: b.rot || 0 }) }))).filter(k => k.a.length);
    const walls = map.buildings.flatMap(b => poles(map, b)).map(k => { const p = k.line ? G.place(k.line, { x: k.b.x || 0, y: k.b.y || 0, rot: k.b.rot || 0 }) : null; return p ? box(p).map((v, i) => v + (i < 2 ? -0.1 : 0.1)) : null; }).filter(Boolean);
    const each = (r, fn) => { for (let y = Math.floor((r[1] + 0.12) * N); y < Math.ceil((r[3] - 0.12) * N); y++) for (let x = Math.floor((r[0] + 0.12) * N); x < Math.ceil((r[2] - 0.12) * N); x++) { if (x < 0 || y < 0 || x >= g.W || y >= g.D) return false; if (!fn(g.cell(x, y), (x + 0.5) / N, (y + 0.5) / N)) return false; } return true; };
    const level = (r, h) => each(r, (i, x, y) => decks.some(k => near(k.h, h, 0.3) && G.pointInArea(k.a, x, y)) || near(g.high[i], h, 0.3) && !wet(i) && !holes.some(a => G.pointInArea(a, x, y)));
    const flat = (r, h) => (r[0] < 0.2 || r[1] < 0.2 || r[2] > W - 0.2 || r[3] > D - 0.2 ? 'edge' : houses.some(k => cut(r, k.r, -0.1)) ? 'house' : walls.some(k => cut(r, k, -0.1)) ? 'wall' : level(r, h) ? '' : 'level');
    const crowd = (q, others) => { const ends = landingsOf(q), body = stretch(q, 0, runOf(q), 0.2); for (const o of others) { if (o === q || o.id === q.id) continue; const far = landingsOf(o), solid = stretch(o, 0, runOf(o), 0.2); if (cut(body, solid) || far.some(e => cut(e.r, body, -0.05)) || ends.some(e => cut(e.r, solid, -0.05))) return `next to ${o.id}`; if (ends.some(e => far.some(f => near(e.h, f.h, 0.5) && cut(e.r, f.r, -0.3))) && Math.abs(((q.yaw || 0) - (o.yaw || 0)) % 360) > 1) return `next to ${o.id}`; } return ''; };
    const roofed = q => { const r = stretch(q, 0, runOf(q) - 0.4); return !each(r, (i, x, y) => !decks.some(k => k.h > q.h0 + 0.4 && k.h < q.h1 + 2.2 && G.pointInArea(k.a, x, y))); };
    const fault = (q, others = map.steps, deep = LANDING) => { if (roofed(q)) return 'under a deck'; for (const e of landingsOf(q, deep)) { const w = flat(e.r, e.h); if (w) return `${e.end} ${w}`; } return crowd(q, others); };
    const under = q => { const r = stretch(q, 0, runOf(q)); return level(r, q.h0) ? 'low' : level(r, q.h1) ? 'high' : ''; };
    return { fault, under, flat, crowd, houses, grid: g };
}
export function landings(s) {
    const m = s.map, moved = []; if (!m.steps?.length) return moved; const c = landingCheck(m), lost = [];
    const wallNear = q => m.buildings.some(b => b.structure && [...(b.walls || [])].some(w => w.path.some((e, i) => i && cut(box(G.place([w.path[i - 1], e], { x: b.x || 0, y: b.y || 0, rot: b.rot || 0 })), stretch(q, -1, runOf(q) + 1, 0.4)))));
    for (const q of [...m.steps]) {
        const why = c.fault(q); if (!why || (q.yaw || 0) % 90) continue; const run = runOf(q), u = G.rotatePt([1, 0], (q.yaw || 0) * G.DEG), v = [-u[1], u[0]], mode = c.under(q), fixed = !mode || q.fixed || wallNear(q); let best = null;
        if (!fixed) for (const deep of [LANDING, 2]) {
            for (let n = 0; n <= 36 && !best; n++) for (const k of n ? [n / 2, -n / 2] : [0]) for (const width of [q.width || 2, 1.8]) for (const swap of [0, 1]) {
                if (best || width > (q.width || 2)) continue; const back = swap ? (mode === 'high' ? -run : run) : 0, t = { ...q, width, x: R(q.x + v[0] * k + u[0] * back), y: R(q.y + v[1] * k + u[1] * back) }; if (c.fault(t, m.steps, deep) || c.under(t) !== (swap ? (mode === 'high' ? 'low' : 'high') : mode)) continue;
                if (c.houses.some(h => cut(stretch(t, -0.4, run + 0.4, 0.5), h.r))) continue; best = t;
            }
            if (best) break;
        }
        if (best) { moved.push(`${q.id} ${why}`); Object.assign(q, best); continue; }
        if (mode && !q.fixed && c.fault(q, m.steps, 1.8)) { const at = mode === 'high' ? 0 : run, b = s.ropes ||= s.structure({ name: 'Ladders' }), p = [q.x + u[0] * (at + (mode === 'high' ? 0.05 : -0.05) - 0.14), q.y + u[1] * (at + (mode === 'high' ? 0.05 : -0.05) - 0.14)]; m.steps = m.steps.filter(o => o !== q); b.ladders.push({ id: `l${b.ladders.length + 1}`, x: R(p[0] - (b.x || 0)), y: R(p[1] - (b.y || 0)), yaw: q.yaw || 0, h0: q.h0, h1: q.h1 }); moved.push(`${q.id} ${why} ladder`); continue; }
        lost.push({ q, why, fixed });
    }
    Object.defineProperty(m, 'landings', { value: Object.assign(moved, { lost }), enumerable: false, configurable: true }); return m.landings;
}
