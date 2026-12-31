import * as G from './Geometry.js';
import { clearRails } from './RailRoom.js';

const CELL = 3, STEP = 0.1, LEAST = 0.3, DEEP = 0.12, FAR = 0.5, LARGE = 4, HEIGHTS = [0.25, 0.5, 0.85], SLABS = 0.3;
export const HARD = new Set(['wall', 'door', 'window', 'post', 'roof', 'stair']);
export const boxOf = s => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of s.ring) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; } return [a, b, c, d]; };
export const inRing = (ring, x, y) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [p, q] = ring[j]; if ((b > y) !== (q > y) && x < (p - a) * (y - b) / (q - b) + a) c = !c; } return c; };
const sides = r => r.map((p, i) => { const q = r[(i + 1) % r.length], l = G.dist(p, q) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; });
export function pushOut(a, b) {
    let best = null; for (const n of [...sides(a), ...sides(b)]) { let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const p of a) { const v = p[0] * n[0] + p[1] * n[1]; a0 = Math.min(a0, v); a1 = Math.max(a1, v); } for (const p of b) { const v = p[0] * n[0] + p[1] * n[1]; b0 = Math.min(b0, v); b1 = Math.max(b1, v); } const o = Math.min(a1 - b0, b1 - a0); if (o <= 1e-6) return null; if (!best || o < best.deep) best = { deep: o, by: a1 - b0 < b1 - a0 ? [-n[0] * o, -n[1] * o] : [n[0] * o, n[1] * o] }; }
    return best;
}
export const railed = p => p.line?.length && (p.kind === 'railing' || p.kind === 'wall' && p.mat === 'privacy_fence' && !p.opening);

export function untangle({ parts, decor, warn, buildings = [], lamps = [], lights = [] }) {
    const cells = new Map(), key = (x, y) => Math.floor(x / CELL) * 4096 + Math.floor(y / CELL), spread = (b, fn) => { for (let x = Math.floor(b[0] / CELL); x <= Math.floor(b[2] / CELL); x++) for (let y = Math.floor(b[1] / CELL); y <= Math.floor(b[3] / CELL); y++) fn(x * 4096 + y); };
    const put = p => { for (const s of p.solids) { const q = { p, s, b: boxOf(s) }; spread(q.b, k => { const l = cells.get(k); if (l) l.push(q); else cells.set(k, [q]); }); } }, gone = new Set();
    for (const p of parts) if (HARD.has(p.kind) && !p.colossal || p.kind === 'prop' || railed(p)) put(p);
    const around = b => { const out = new Set(); spread(b, k => { for (const q of cells.get(k) || []) if (!gone.has(q.p) && q.b[0] < b[2] && q.b[2] > b[0] && q.b[1] < b[3] && q.b[3] > b[1]) out.add(q); }); return out; };
    const grown = p => p.kind === 'post' && p.prop === 'rubble' || p.ref === 'rubble', clash = (p, ring, z0, z1, top) => {
        let worst = null; for (const { p: o, s } of around(boxOf({ ring }))) { if (o === p || railed(o) || grown(o) || Math.min(z1, s.z1) - Math.max(z0, s.z0) < 0.15 || o.kind === 'prop' && (o.model?.at[2] ?? 0) > top - 0.05 || o.kind === 'roof' || /^w_/.test(p.prop || '') && o.kind === 'wall') continue; const hit = pushOut(ring, s.ring); if (hit && hit.deep >= DEEP && (!worst || hit.deep > worst.deep)) worst = { ...hit, o }; } return worst;
    };
    const size = new Map(parts.filter(p => p.kind === 'prop' && p.model && p.solids.length).map(p => [p, Math.abs(G.signedArea(p.solids[0].ring))])), lead = p => size.get(p) > LARGE || /^w_/.test(p.prop || '') && size.get(p) > 1;
    for (const p of [...size.keys()].sort((a, b) => size.get(a) - size.get(b) || b.id - a.id)) {
        if (p.walk || p.colossal) continue; const s = p.solids[0], z1 = Math.max(...p.solids.map(q => q.z1)), first = clash(p, s.ring, s.z0, z1, z1); if (!first) continue;
        let by = [0, 0], hit = first; for (let n = 0; n < 3 && hit; n++) { by = [by[0] + hit.by[0] * 1.02, by[1] + hit.by[1] * 1.02]; if (Math.hypot(...by) > FAR) break; hit = clash(p, s.ring.map(q => [q[0] + by[0], q[1] + by[1]]), s.z0, z1, z1); }
        const on = decor.filter(d => d.model.at[2] > s.z0 + 0.2 && d.model.at[2] < z1 + 0.6 && inRing(s.ring, d.model.at[0], d.model.at[1])), top = parts.filter(o => o !== p && o.kind === 'prop' && o.model && Math.abs(o.model.at[2] - z1) < 0.06 && inRing(s.ring, o.model.at[0], o.model.at[1]));
        if (hit || Math.hypot(...by) > FAR) { if (lead(p) || top.length) continue; gone.add(p); for (const d of on) decor.splice(decor.indexOf(d), 1); warn(p.ref, `${p.prop} stands inside another part and was left out.`); continue; }
        const move = m => ({ ...m, at: [...G.roundPt([m.at[0] + by[0], m.at[1] + by[1]]), m.at[2]] }); for (const q of [p, ...top]) { q.model = move(q.model); q.solids = q.solids.map(v => G.solid(v.ring.map(c => G.roundPt([c[0] + by[0], c[1] + by[1]])), v.z0, v.z1)); } for (const d of on) d.model = move(d.model); put(p);
    }
    const trimmed = (list, blocks) => { const out = []; for (const p of list) {
        if (gone.has(p)) continue; if (!railed(p)) { out.push(p); continue; }
        const own = /\/walls\//.test(p.ref), quads = []; let cut = false; for (const q of p.line) {
            const A = G.lerp(q[0], q[3], 0.5), B = G.lerp(q[1], q[2], 0.5), L = G.dist(A, B), n = Math.max(1, Math.round(L / STEP)), u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], list = [...around([Math.min(A[0], B[0]) - 0.2, Math.min(A[1], B[1]) - 0.2, Math.max(A[0], B[0]) + 0.2, Math.max(A[1], B[1]) + 0.2])].filter(({ p: o, s, b }) => o !== p && o.kind !== 'prop' && !(own && o.building === p.building) && Math.min(s.z1, p.h1) - Math.max(s.z0, p.h0) > 0.2 && (o.kind !== 'post' || Math.min(b[2] - b[0], b[3] - b[1]) > 0.3)), homes = buildings.filter(b => b.id !== p.building && !b.structure && b.areas?.[0]?.length && p.h0 < b.floors.at(-1) && p.h1 > b.floors[0] - SLABS && Math.max(A[0], B[0]) > b.box[0] && Math.min(A[0], B[0]) < b.box[2] && Math.max(A[1], B[1]) > b.box[1] && Math.min(A[1], B[1]) < b.box[3]), stops = blocks.filter(s => s.z0 < p.h1 && s.z1 > p.h0 + 0.1 && G.dist(s.ring[0], A) < L + 8); if (!list.length && !homes.length && !stops.length) { quads.push(q); continue; }
            const shut = (x, y) => stops.some(s => inRing(s.ring, x, y)) || homes.some(b => { const l = Math.max(0, b.floors.findLastIndex(f => f <= p.h0 + 0.5)); return b.areas[Math.min(l, b.areas.length - 1)]?.length && G.pointInArea(b.areas[Math.min(l, b.areas.length - 1)], x, y); }) || list.some(({ p: o, s }) => {
                if (railed(o)) { if (o.kind !== p.kind || o.id > p.id || Math.abs(o.h0 - p.h0) > 0.2 || gone.has(o)) return false; return o.line.some(r => { const a = G.lerp(r[0], r[3], 0.5), b = G.lerp(r[1], r[2], 0.5), l = G.dist(a, b) || 1, v = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], t = (x - a[0]) * v[0] + (y - a[1]) * v[1]; return Math.abs(u[0] * v[1] - u[1] * v[0]) < 0.12 && t > 0.02 && t < l - 0.02 && Math.abs((x - a[0]) * v[1] - (y - a[1]) * v[0]) < 0.14; }); }
                if (!inRing(s.ring, x, y)) return false; const high = s.topAt(x, y); return HEIGHTS.some(h => p.h0 + h > s.z0 + 0.02 && p.h0 + h < high - 0.05);
            });
            const free = []; let from = null; for (let i = 0; i < n; i++) { const [x, y] = G.lerp(A, B, (i + 0.5) / n), bad = shut(x, y); if (!bad && from == null) from = i; if (bad && from != null) { free.push([from, i]); from = null; } } if (from != null) free.push([from, n]); if (free.length === 1 && free[0][0] === 0 && free[0][1] === n) { quads.push(q); continue; }
            cut = true; for (const [i, j] of free) if ((j - i) / n * L >= LEAST) quads.push([G.lerp(q[0], q[1], i / n), G.lerp(q[0], q[1], j / n), G.lerp(q[3], q[2], j / n), G.lerp(q[3], q[2], i / n)].map(G.roundPt));
        }
        if (!cut) { out.push(p); continue; } let run = []; const flush = () => { if (run.length) out.push({ ...p, line: run, solids: run.map(q => G.solid(q, p.h0, p.h1)) }); run = []; }; for (const q of quads) { if (run.length && G.dist(run.at(-1)[1], q[0]) > 0.02) flush(); run.push(q); } flush(); if (!quads.length) gone.add(p);
    }
    return out; };
    const first = trimmed(parts, []), { parts: roomy, blocks } = clearRails({ parts: first, decor, lamps, lights, warn }), kept = blocks.length ? trimmed(roomy, blocks) : roomy;
    kept.forEach((p, i) => { if (p.id !== i) p.id = i; }); return kept;
}
