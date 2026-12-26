import * as G from './Geometry.js';
import { stalls } from './ConceptSites.js';
import { R } from './Sites.js';

const TINTS = ['#4c5157', '#8a8478', '#6a3f38', '#4b6880', '#4c5a48', '#77797a', '#a39c86'], snap = v => Math.round(v * 2) / 2;
const low = (s, list, { height = 1.7, material = 'chainlink', thickness } = {}) => { const b = s.structure({ name: 'Yard walls' }); list.forEach(([path, gates = [], o = {}], i) => { const L = path.slice(1).reduce((n, p, k) => n + G.dist(p, path[k]), 0); b.walls.push({ id: `w${i + 1}`, path: path.map(p => p.map(R)), level: 0, height: o.height || height, material, ...(thickness ? { thickness } : {}), openings: gates.map(([d, w, kind = 'arch']) => ({ kind, at: R(d / L), w })) }); }); return b; };
const KINDS = {
    park(s, on, [x0, y0, x1, y1], c) {
        if (c.kind !== 'lawn') c.lay('lawn'); const w = x1 - x0, d = y1 - y0, hedge = (x, y, yaw) => on('hedge', x, y, yaw);
        for (const k of [0.22, 0.78]) { if (!s.chance(0.2)) hedge(x0 + w * k, y0 + 0.6, 0); if (!s.chance(0.2)) hedge(x0 + w * k, y1 - 0.6, 0); if (d > 9) { if (!s.chance(0.3)) hedge(x0 + 0.6, y0 + d * k, 90); if (!s.chance(0.3)) hedge(x1 - 0.6, y0 + d * k, 90); } }
        for (const [u, v] of s.shuffle([[0.25, 0.3], [0.72, 0.28], [0.3, 0.72], [0.76, 0.7], [0.5, 0.5]]).slice(0, 4)) on(s.pick(s.leafy), x0 + w * u + s.span(-0.6, 0.6), y0 + d * v + s.span(-0.5, 0.5), 0, s.leafArt ? { art: s.leafArt } : {}); on('bench', x0 + w * 0.5, y0 + d * 0.24, 0); on('bench', x0 + w * 0.46, y0 + d * 0.78, 180); on('park_lamp', x0 + w * 0.62, y0 + d * 0.5); on('shrub', x0 + w * 0.12, y0 + d * 0.5);
    },
    parking(s, on, [x0, y0, x1, y1], c) {
        c.lay('asphalt', 0.05); const w = x1 - x0, d = y1 - y0, n = Math.floor((w - 0.6) / 2.8), fill = m => { const at = s.shuffle(Array.from({ length: n }, (_, i) => i)).slice(0, m); return at.map(i => [i, s.pick(['sedan', 'suv', 'pickup', 'sedan', 'van']), { tint: s.pick(TINTS) }]); };
        stalls(s, x0 + 0.3, y0 + 0.2, n * 2.8, 5, { n, cars: fill(Math.max(1, Math.round(n * 0.45))) }); if (d > 11.4) stalls(s, x0 + 0.3, y1 - 5.2, n * 2.8, 5, { n, face: -1, cars: fill(Math.max(1, Math.round(n * 0.4))) }); on('streetlight', x0 + w / 2, y0 - 0.2, 0); on('barrier', x0 + w * s.span(0.3, 0.7), y0 + d * 0.56, s.span(-20, 20)); on('cart', x1 - 1.6, y0 + d * 0.5, 40);
    },
    stock(s, on, [x0, y0, x1, y1], c) {
        c.lay(c.kind === 'gravel' ? 'concrete' : 'gravel'); const w = x1 - x0, d = y1 - y0, tint = () => ({ tint: s.pick(['#7c4339', '#4a6070', '#8f855a', '#626c50']) });
        low(s, [[[[x0, y0], [x1, y0]], [[w * 0.3, 2.2, 'breach']]], [[[x1, y0], [x1, y1]], [[d * 0.5, 4.2]]], ...(s.chance(0.5) ? [[[[x0, y1], [x1, y1]], [[w * 0.6, 3.6]]]] : [])], { height: 2 }); on('container', x0 + 3.2, y0 + 1.6, 0, tint()); on('container', x0 + 1.6, y0 + 6.4, 90, tint()); if (w > 13) on('container', x0 + 9.4, y0 + 2, 0, tint()); on('load', x0 + w * 0.5, y0 + d * 0.62); on('load', x0 + w * 0.5 + 1.4, y0 + d * 0.62, 90); on('pallets', x0 + w * 0.72, y0 + d * 0.4); on('crates', x0 + w * 0.8, y0 + d * 0.78, 90); on('barrel', x0 + w * 0.36, y0 + d * 0.84); on('spool', x0 + w * 0.3, y0 + d * 0.5); on('work_light', x0 + w * 0.6, y0 + d * 0.3, 160);
    },
    court(s, on, [x0, y0, x1, y1], c) {
        c.lay(c.kind === 'concrete' ? 'asphalt' : 'concrete'); const w = x1 - x0, d = y1 - y0, m = 1.2, marks = s.map.marks ||= [], line = (a, b, u, v) => marks.push({ path: [[R(a), R(b)], [R(u), R(v)]], width: 0.12, ...(c.h == null ? {} : { h: c.h }) }); line(x0 + m, y0 + m, x1 - m, y0 + m); line(x1 - m, y0 + m, x1 - m, y1 - m); line(x1 - m, y1 - m, x0 + m, y1 - m); line(x0 + m, y1 - m, x0 + m, y0 + m); line((x0 + x1) / 2, y0 + m, (x0 + x1) / 2, y1 - m);
        low(s, [[[[x0, y1], [x0, y0], [x1, y0]], [[d * 0.5, 2.2], [d + w * 0.7, 2.4, 'breach']]]], { height: 2.4 }); on('bench', x0 + w * 0.3, y1 - 0.5, 180); on('bench', x0 + w * 0.66, y1 - 0.5, 180); on('barrier_long', x0 + w * 0.34, y0 + d * 0.42, 74); on('sandbags', x0 + w * 0.68, y0 + d * 0.6, 100); on('crates', x0 + w * 0.8, y0 + d * 0.26); on('bin', x1 - 0.8, y1 - 0.8); on('barrel', x0 + w * 0.52, y0 + d * 0.74);
    },
    ruin(s, on, [x0, y0, x1, y1], c) {
        void c; const w = x1 - x0, d = y1 - y0; low(s, [[[[x0 + 1, y0 + d * 0.7], [x0 + 1, y0 + 1], [x0 + w * 0.62, y0 + 1]], [[d * 0.35, 2, 'breach'], [d * 0.7 + w * 0.3, 1.8]], { height: 1.9 }], [[[x1 - 1, y0 + d * 0.4], [x1 - 1, y1 - 1], [x0 + w * 0.5, y1 - 1]], [[d * 0.3, 1.9], [d * 0.6 + w * 0.2, 2.2, 'breach']], { height: 1.1 }]], { material: 'brick', thickness: 0.3 });
        on('rubble', x0 + w * 0.7, y0 + 1.4, 20); on('rubble', x0 + 1.8, y0 + d * 0.82, 100); on('debris', x0 + w * 0.4, y0 + d * 0.4); on('cracks', x0 + w * 0.6, y0 + d * 0.62); on('crates', x0 + w * 0.3, y0 + d * 0.3, 30); on('barrel', x0 + w * 0.76, y0 + d * 0.7); on('sandbags', x0 + w * 0.54, y0 + d * 0.5, 15); if (s.leafy) on(s.pick(s.leafy), x0 + w * 0.24, y0 + d * 0.6, 0, s.leafArt ? { art: s.leafArt } : {}); on('shrub', x0 + w * 0.86, y0 + d * 0.2);
    },
    market(s, on, [x0, y0, x1, y1], c) {
        void c; const w = x1 - x0, d = y1 - y0; for (const [v, yaw] of [[0.28, 0], [0.72, 180]]) for (let u = 1.6; u < w - 1; u += 2.9) if (!s.chance(0.25)) on(s.chance(0.78) ? 'stall' : 'produce', x0 + u, y0 + d * v + s.span(-0.2, 0.2), yaw); on('crates', x0 + w * 0.5, y0 + 0.9, 0); on('planter_long', x0 + w * 0.5, y1 - 1, 0); on('bin', x0 + 0.8, y0 + d * 0.5); on('papers', x0 + w * 0.4, y0 + d * 0.5, 30); on('park_lamp', x0 + w * 0.5, y0 + d * 0.5); on('cart', x1 - 1.2, y0 + d * 0.5, 60);
    }
};
export const zoneKinds = (s, o = {}) => (o.zones ? s.shuffle(o.zones) : s.shuffle([...(s.leafy ? ['park', 'park'] : ['ruin']), 'parking', 'stock', 'court', 'ruin', 'market']));
export function zone(s, kind, box, { h = null, surface = s.map.surface || 'paving' } = {}) {
    const q = box.map(snap), up = h == null || Math.abs(h - 0.12) < 0.05 ? null : R(h), on = (k, x, y, yaw = 0, o = {}) => s.prop(k, x, y, yaw, { ...(up == null ? {} : { h: up }), ...o });
    const c = { kind: surface, h: up, lay: (look, at = null) => s.ground({ x: q[0], y: q[1], w: q[2] - q[0], d: q[3] - q[1], surface: look, ...(up != null ? { h: up } : at != null ? { h: at } : {}) }) }; KINDS[kind](s, on, q, c); return s;
}
