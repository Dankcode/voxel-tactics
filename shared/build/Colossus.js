import { R } from './Sites.js';
import { wreck } from './Wreckage.js';

const DEG = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rim = s => { const e = [clamp(s.boss.x, 0, s.W), clamp(s.boss.y, 0, s.D)], v = [s.boss.x - e[0], s.boss.y - e[1]], l = Math.hypot(...v) || 1; return { e, n: [v[0] / l, v[1] / l], t: [-v[1] / l, v[0] / l] }; };
const out = (s, gap, slide = 0) => { const { e, n, t } = rim(s); return [R(e[0] + n[0] * gap + t[0] * slide), R(e[1] + n[1] * gap + t[1] * slide)]; };
const facing = s => { const { n } = rim(s); return R(Math.atan2(-n[1], -n[0]) / DEG); };

export const COLOSSI = {
    saucer(s, k) { const r = k.size / 2, [x, y] = out(s, r * 0.72); return [{ x, y, h: 1.7, yaw: facing(s) + 14, tilt: 17, size: k.size }]; },
    orb(s, k) { const r = k.size / 2, [x, y] = out(s, r + 3, 5); return [{ x, y, h: k.hover ?? -1.2, yaw: facing(s), size: k.size }]; },
    globe(s, k) { const [x, y] = out(s, k.size / 2 + 4, -4); return [{ x, y, h: 0, yaw: facing(s), size: k.size }]; },
    wheel(s, k) { const [x, y] = out(s, 9, -6); return [{ x, y, h: 0, yaw: facing(s) + 24, size: k.size }]; },
    monolith(s, k) { const [x, y] = out(s, 10, -5); return [{ x, y, h: -0.5, yaw: facing(s) + 12, size: k.size }]; },
    pillars(s, k) { return [[8, -17, 1], [13, 3, 0.86], [7, 21, 0.94], [21, -33, 1.12], [25, 13, 1.18], [18, 36, 1]].map(([g, t, q]) => { const [x, y] = out(s, g, t); return { x, y, h: -0.6, yaw: s.pick([0, 8, -11, 90, 82]), size: R(k.size * q) }; }); },
    faces(s, k) { return [[12, -20, 1, 6], [15, 6, 1.15, -8], [11, 27, 0.82, 14]].slice(0, k.n || 3).map(([g, t, q, turn], i) => { const [x, y] = out(s, g, t); return { x, y, h: -2.4 - i * 0.6, yaw: facing(s) + turn, tilt: -10 - i * 4, size: R(k.size * q), variant: i }; }); },
    hands(s, k) { return [[13, -15, 1, -10], [16, 13, 0.86, 16], [26, 34, 1.05, 30]].slice(0, k.n || 3).map(([g, t, q, turn], i) => { const [x, y] = out(s, g, t); return { x, y, h: -1.5, yaw: facing(s) + turn, tilt: 7, size: R(k.size * q), variant: i }; }); },
    chair(s, k) { const [x, y] = out(s, 18, 0); return [{ x, y, h: 0, yaw: facing(s), size: k.size }]; },
    bells(s, k) { return [[9, -20, 1], [13, 0, 1.18], [9, 21, 0.9]].map(([g, t, q], i) => { const [x, y] = out(s, g, t); return { x, y, h: 0, yaw: facing(s) + [12, -6, 20][i], size: R(k.size * q), variant: i }; }); },
    airship(s, k) { const [x, y] = out(s, 12, -6), [u, v] = out(s, 44, 26); return [{ x, y, h: 17, yaw: 24, size: k.size, drop: 24 }, { x: u, y: v, h: 26, yaw: -14, size: R(k.size * 0.8), drop: 34, variant: 1 }]; },
    excavator(s, k) { const { t } = rim(s), [x, y] = out(s, 21, 6); return [{ x, y, h: s.boss.floor ?? 0, yaw: R(facing(s) + (t[0] > 0 ? -16 : 16)), size: k.size }]; },
    eyes(s, k) { return [[k.size * 0.9 + 1, -13, 1], [k.size * 0.95 + 2, 9, 1.18], [k.size + 9, 29, 0.85], [k.size + 13, -33, 0.95]].slice(0, k.n || 4).map(([g, t, q], i) => { const [x, y] = out(s, g, t); return { x, y, h: (k.low ?? 1.2) + [0, 1.4, 0, 2.4][i], yaw: facing(s) + [6, -8, -22, 20][i], tilt: 9, size: R(k.size * q), variant: i }; }); },
    stalks(s, k) { return [[5, -21, 0.8], [8, -5, 1], [5.4, 12, 0.72], [12, 24, 1.1], [15, -13, 1.2]].slice(0, k.n || 5).map(([g, t, q], i) => { const [x, y] = out(s, g, t); return { x, y, h: -0.6, yaw: facing(s) + [20, -4, -24, -10, 8][i], size: R(k.size * q), variant: i }; }); },
    mushrooms(s, k) { return [[6, -23, 0.7], [11, -7, 1.1], [6.4, 11, 0.8], [15, 25, 1.2], [21, -19, 1.35], [23, 7, 1.25]].map(([g, t, q], i) => { const [x, y] = out(s, g, t); return { x, y, h: -0.4, yaw: i * 57, size: R(k.size * q), variant: i }; }); },
    shards(s, k) { return [[5, -23, 0.55], [9, -11, 1], [6, 2, 0.62], [12, 12, 1.15], [6, 23, 0.7], [20, -2, 1.3], [18, -27, 0.95]].map(([g, t, q], i) => { const [x, y] = out(s, g, t); return { x, y, h: -1, yaw: i * 71, tilt: [9, -6, 16, 4, -14, 7, 12][i], size: R(k.size * q), variant: i }; }); },
    tentacles(s, k) { return [[9, -26, 0.8], [12, -9, 1.05], [8, 6, 0.9], [14, 20, 1.15], [9, 33, 0.75], [22, -38, 1.2]].map(([g, t, q], i) => { const [x, y] = out(s, g, t); return { x, y, h: -3, yaw: facing(s) + [18, -8, 10, -14, 6, 20][i], size: R(k.size * q), variant: i }; }); },
    dish(s, k) { const [x, y] = out(s, 21, 4); return [{ x, y, h: 0, yaw: facing(s) + 14, size: k.size }]; },
    lighthouse(s, k) { const { t } = rim(s), [x, y] = [R(clamp(s.boss.x, 0, s.W) + (s.boss.x > s.W / 2 ? 1 : -1) * 27 * Math.abs(t[0]) + rim(s).n[0] * 8), R(rim(s).e[1] + rim(s).n[1] * 8)]; return [{ x, y, h: -1.4, yaw: facing(s), size: k.size }]; },
    gate(s, k) { const [x, y] = out(s, 14, 3); return [{ x, y, h: -1, yaw: facing(s), size: k.size }]; },
    rocket(s, k) { const [x, y] = out(s, 18, 6); return [{ x, y, h: 0, yaw: facing(s) + 20, size: k.size }]; },
    towers(s, k) { return [[10, -20, 1], [15, -3, 1.2], [9, 13, 0.84], [22, 26, 1.05]].map(([g, t, q], i) => { const [x, y] = out(s, g, t); return { x, y, h: -1, yaw: [0, 12, -8, 20][i], size: R(k.size * q), variant: i }; }); },
    ship(s, k) { const [x, y] = out(s, 11, 2); return [{ x, y, h: -2, yaw: facing(s) + 68, tilt: 17, size: k.size }]; },
    ribs(s, k) {
        const { t } = rim(s), high = k.size || 22, half = high * 0.62, gap = half + 5, n = 8, step = high * 0.27, along = R(Math.atan2(t[1], t[0]) / DEG), list = Array.from({ length: n }, (_, i) => { const off = i - (n - 1) / 2, [x, y] = out(s, gap, off * step - 4), q = 1 - Math.abs(off) * 0.05; return { x, y, h: (k.low ?? 0) - 0.6, yaw: facing(s), size: R(half * 2 * q), high: R(high * q), part: 'rib', variant: i }; });
        const [x, y] = out(s, gap, -4), [u, v] = out(s, gap + 2, step * n / 2 + high * 0.55); return [...list, { x, y, h: R((k.low ?? 0) - 0.6 + high), yaw: along, size: R(step * n + 8), part: 'spine' }, { x: u, y: v, h: (k.low ?? 0) - 1.2, yaw: R(along - 16), size: k.skull || R(high * 1.1), part: 'skull' }];
    },
    iris(s, k) { const a = s.boss.pupil; return a ? [{ x: a[0], y: a[1], h: a[2] + 0.02, yaw: s.span(0, 360) | 0, size: k.size * 2, inside: true, flat: true }] : []; },
    trunk(s, k) {
        const r = k.size, [x, y] = out(s, r + 3, 4), a0 = facing(s), base = { x, y, h: -0.6, yaw: 0, size: r, roots: [] };
        for (const [i, a] of [-76, -44, -14, 18, 47, 80].entries()) { const L = [22, 17, 12, 13, 18, 24][i], pts = []; let q = (a0 + a) * DEG; for (let t = r * 0.82; t < r + L; t += 1.9) { q += s.span(-0.05, 0.05) + (a > 0 ? 0.03 : -0.03); const p = [R(x + Math.cos(q) * t), R(y + Math.sin(q) * t)]; if (p[0] > -0.6 && p[1] > -0.6 && p[0] < s.W + 0.6 && p[1] < s.D + 0.6) break; pts.push(p); } base.roots.push({ pts, r: [1.7, 0.24] }); } return [base];
    }
};
function blight(s, w, k) {
    const { e, n, t } = rim(s), organic = /stalks|eyes|tentacles|mushrooms|hands|shards/.test(k.kind), near = p => (p[0] - e[0]) * n[0] + (p[1] - e[1]) * n[1], put = (kind, x, y, o = {}) => { if (x > 1 && y > 1 && x < s.W - 1 && y < s.D - 1) s.prop(kind, R(x), R(y), Math.floor(s.span(0, 360)), o); };
    const list = s.map.buildings.filter(b => !b.structure && !b.solid && b.blocks?.length && !b.scars && !b.buried).map(b => ({ b, d: near([b.x, b.y]) })).sort((a, c) => c.d - a.d); for (const { b } of list.slice(0, 1)) wreck(s, b, { r: s.span(2.8, 3.8) });
    const c = s.span(-10, 10); for (let i = 0; i < 16; i++) { const deep = Math.abs(s.span(-1, 1) * s.span(0, 1)) * 15 + 1, side = c + s.span(-1, 1) * (6 + deep * 0.7), x = e[0] - n[0] * deep + t[0] * side, y = e[1] - n[1] * deep + t[1] * side; put(i % 4 === 0 ? 'rubble' : i % 4 === 1 ? 'debris' : 'cracks', x, y, i % 4 > 1 ? { scale: R(s.span(1.2, 2.3)) } : {}); if (organic && i % 3 === 0) put(k.sprout || 'roots', x + s.span(-1.4, 1.4), y + s.span(-1.4, 1.4), { scale: R(s.span(0.7, 1.3)), ...(k.growth ? { art: k.growth } : {}) }); }
}
export function summon(s, w) {
    const k = w.boss; if (!k || !COLOSSI[k.kind] || !s.boss) return; const made = COLOSSI[k.kind](s, k).map((q, i) => ({ id: `boss${i + 1}`, kind: k.kind, art: k.art, seed: s.seed, ...q })); s.map.colossi = made; if (!made.every(q => q.inside && !q.feet?.length)) blight(s, w, k);
}
