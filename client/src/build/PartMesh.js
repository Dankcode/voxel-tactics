import { lookAt } from '../../../shared/build/Surfaces.js';
import { DEG, rotatePt, lerp, dist } from '../../../shared/build/Geometry.js';

export class Buffers {
    constructor() { this.map = new Map(); }
    get(slot) { let b = this.map.get(slot); if (!b) this.map.set(slot, b = { pos: [], nor: [], uv: [], col: [], idx: [], cut: [], foot: [] }); return b; }
}
const hash = (a, b = 0, c = 0) => { let h = (Math.round(a * 97) * 374761393 + Math.round(b * 97) * 668265263 + Math.round(c * 97) * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

const UNDER = 0.03;
export const NEVER = [300, 0], ANYHOW = [0, 0];
export const fromFloor = h => [200, Math.round(h * 100)];
const half = deg => ((Math.round(deg) % 180) + 180) % 180 || 180;
export const ladderCut = (p, floor) => (floor == null ? NEVER : [half(p.ladder.yaw), Math.round(floor * 100)]);
export function cutOf(p) {
    if (p.cut) return p.cut; if (p.kind === 'prop') return p.cut = ANYHOW;
    if (!['wall', 'window', 'door'].includes(p.kind) || p.parapet || !p.line?.length || p.kind === 'door' && !p.opening?.sectional) return p.cut = NEVER;
    const a = p.line[0][0], b = p.line.at(-1)[1], o = p.opening;
    return p.cut = dist(a, b) < 1e-3 ? NEVER : [half(Math.atan2(-(b[0] - a[0]), b[1] - a[1]) / DEG), Math.round((o ? o.h0 - (o.sill || 0) : p.h0) * 100)];
}
function face(b, pts, n, uv, scale, shade, normals = null, cut = NEVER, foot = null) {
    const s = b.pos.length / 3;
    pts.forEach((p, i) => {
        const m = normals?.[i] || n;
        b.pos.push(p[0], p[2], p[1]); b.nor.push(m[0], m[2], m[1]);
        const t = uv(p, i); b.uv.push(t[0] / scale, t[1] / scale);
        const k = shade(p); b.col.push(k, k, k); b.cut.push(cut[0], cut[1]); const low = foot?.(p, n); b.foot.push(low == null ? 9 : Math.max(0, p[2] - low));
    });
    for (let i = 1; i < pts.length - 1; i++) b.idx.push(s, s + i + 1, s + i);
}
const flatUv = p => [p[0], p[1]];
const one = () => 1;

export class PartPainter {
    constructor(looksOf, index) { this.looksOf = looksOf; this.index = index; this.cut = NEVER; this.foot = null; this.soft = null; }
    out(bufs, slot, looks, n, pts, uv = null, shade = one, normals = null) {
        const look = lookAt(looks, slot);
        const along = Math.hypot(n[0], n[1]) > 0.3 ? [-n[1], n[0]] : null;
        face(bufs.get(slot), pts, n, uv || (along ? p => [p[0] * along[0] + p[1] * along[1], p[2]] : flatUv), look.scale || 1, shade, normals, this.cut, this.foot);
    }
    prism(bufs, slot, looks, q, z0, z1, { skip = [], top = true, bottom = false, shade = one, smooth = false } = {}) {
        const n = q.length;
        for (let i = 0; i < n; i++) {
            if (skip.includes(i)) continue;
            const a = q[i], b = q[(i + 1) % n], L = dist(a, b); if (L < 1e-4) continue;
            const nn = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L, 0];
            this.out(bufs, slot, looks, nn, [[...a, z0], [...b, z0], [...b, z1], [...a, z1]], null, shade, n === 4 && !(i & 1) && smooth ? bend(q, i, nn) : null);
        }
        if (top) this.out(bufs, slot, looks, [0, 0, 1], q.map(p => [...p, z1]), null, shade);
        if (bottom) this.out(bufs, slot, looks, [0, 0, -1], [...q].reverse().map(p => [...p, z0]), null, shade);
    }
    band(bufs, slot, looks, line, out, inn, z0, z1, opts) {
        for (const q of line) this.prism(bufs, slot, looks, shift(q, out, inn), z0, z1, { bottom: true, smooth: true, ...opts });
    }
    paint(bufs, part) {
        this.cut = cutOf(part); if (part.broken) { this.ruin(bufs, part); this.cut = NEVER; return; }
        const fn = this[`draw_${part.kind}`];
        if (fn) fn.call(this, bufs, part, this.looksOf(part)); this.cut = NEVER;
    }

    stretches(p, ring) {
        const out = [], h = (a, b, len) => this.index.footing(...[0, 1].map(k => (a[k] + b[k]) / 2 + [(b[1] - a[1]) / len, -(b[0] - a[0]) / len][k] * 0.05)); ring.forEach((a, i) => {
            const b = ring[(i + 1) % ring.length], len = dist(a, b), n = Math.round(len); if (p.top == null || n < 3) { out.push([a, b]); return; }
            const near = Array.from({ length: n }, (_, k) => h(lerp(a, b, k / n), lerp(a, b, (k + 1) / n), len / n)); let from = 0; for (let k = 1; k <= n; k++) if (k === n || near[k] !== near[from]) { out.push([from ? lerp(a, b, from / n) : a, k === n ? b : lerp(a, b, k / n)]); from = k; }
        }); return out;
    }
    edges(p, ring) {
        const list = this.stretches(p, ring).map(([a, b]) => { const len = dist(a, b), n = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len], m = lerp(a, b, 0.5), [W, D] = this.index.size, rim = m[0] < 0.01 || m[1] < 0.01 || m[0] > W - 0.01 || m[1] > D - 0.01, low = rim ? null : this.index.footing(m[0] + n[0] * 0.05, m[1] + n[1] * 0.05), shut = !rim && this.index.lidded?.(m[0] + n[0] * 0.3, m[1] + n[1] * 0.3, p.top), high = q => p.top ?? p.solids.find(s => s.ring.some(r => dist(r, q) < 1e-3))?.topAt(...q) ?? 0, drop = low == null || shut ? -1 : Math.max(high(a), high(b)) - low; return { a, b, n, shut, edge: drop < 0.01 ? null : drop < 0.4 ? 'kerb' : 'bank' }; });
        return list.map((s, i) => { const meet = o => { if (o === s || o.edge !== s.edge || !s.edge) return s.n; const m = [s.n[0] + o.n[0], s.n[1] + o.n[1]], k = 2 / (m[0] * m[0] + m[1] * m[1] || 1); return k > 4 ? s.n : [m[0] * k, m[1] * k]; }, va = meet(list[(i + list.length - 1) % list.length]), vb = meet(list[(i + 1) % list.length]); return { a: s.a, b: s.b, shut: s.shut, mitre: (q, k) => { const v = q === s.a ? va : vb; return [q[0] + v[0] * k, q[1] + v[1] * k]; } }; });
    }
    draw_ground(bufs, p, L) {
        const lift = L[p.look]?.liquid ? 0.14 : 0;
        for (const s of p.solids) for (const f of s.faces) if (f.kind === 'top') this.out(bufs, p.look, L, f.n, lift ? f.pts.map(q => [q[0], q[1], q[2] + lift]) : f.pts, flatUv);
        if (lift) for (const poly of p.outline) for (const ring of poly) ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], len = dist(a, b), n = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len], m = lerp(a, b, 0.5), other = this.index.groundTop(m[0] + n[0] * 0.05, m[1] + n[1] * 0.05); if (len > 1e-3 && other != null && other < (p.top ?? 0) + lift - 0.01) this.out(bufs, p.look, L, [...n, 0], [[...a, other], [...b, other], [...b, p.top + lift], [...a, p.top + lift]]); });
        for (const poly of p.outline) for (const ring of poly) for (const { a, b, mitre, shut } of this.edges(p, ring)) {
            if (shut) continue;
            const len = dist(a, b), n = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len], m = lerp(a, b, 0.5);
            const [W, D] = this.index.size;
            if (m[0] < 0.01 || m[1] < 0.01 || m[0] > W - 0.01 || m[1] > D - 0.01) continue;
            const top = q => p.top ?? p.solids.find(s => s.ring.some(r => dist(r, q) < 1e-3))?.topAt(...q) ?? 0;
            const low = this.index.footing(m[0] + n[0] * 0.05, m[1] + n[1] * 0.05), other = low != null && p.lid ? Math.max(low, p.solids[0].z0) : low, ta = top(a), tb = top(b);
            if (other == null && this.index.map?.outside === 'void') { const w = -0.9, lo = Math.min(ta, tb) - 2.6; this.out(bufs, 'bank', L, [...n, 0], [[a[0] + n[0] * w, a[1] + n[1] * w, lo], [b[0] + n[0] * w, b[1] + n[1] * w, lo], [...b, tb], [...a, ta]], null, q => 0.25 + 0.75 * Math.max(0, (q[2] - lo) / 2.6)); continue; }
            if (other == null && this.index.map?.outside === 'roofs') { this.out(bufs, 'wall', L, [...n, 0], [[...a, -3], [...b, -3], [...b, tb], [...a, ta]]); continue; }
            if (other == null || other >= Math.max(ta, tb) - 0.01) continue;
            const kerb = Math.max(ta, tb) - other < 0.4; if (!kerb) this.soft?.(a, b, n, other);
            this.out(bufs, kerb ? 'kerb' : 'bank', L, [...n, 0], [[...a, other - 0.02], [...b, other - 0.02], [...b, tb], [...a, ta]], null, q => (kerb ? 1 : 0.62 + 0.38 * Math.min(1, (q[2] - other) / 1.6)));
            if (!kerb && !p.lid) {
                const e = 0.07, w = -0.3, at = (q, k, h) => [...mitre(q, k), h];
                this.out(bufs, 'coping', L, [...n, 0], [at(a, e, ta - 0.2), at(b, e, tb - 0.2), at(b, e, tb + 0.03), at(a, e, ta + 0.03)]);
                this.out(bufs, 'coping', L, [0, 0, 1], [at(a, e, ta + 0.03), at(b, e, tb + 0.03), at(b, w, tb + 0.03), at(a, w, ta + 0.03)]);
            }
            if (kerb) { const w = -0.16, a2 = mitre(a, w), b2 = mitre(b, w); this.out(bufs, 'kerb', L, [0, 0, 1], [[...a, ta + 0.004], [...b, tb + 0.004], [...b2, tb + 0.004], [...a2, ta + 0.004]]); }
        }
    }

    draw_floor(bufs, p, L) {
        const under = p.level > 0 || p.deck;
        for (const s of p.solids) for (const f of s.faces) {
            if (f.kind === 'top') this.out(bufs, this.index.plainFloor?.(p) ? 'blank_floor' : p.look, L, f.n, L[p.look]?.liquid ? f.pts.map(q => [q[0], q[1], q[2] + 0.12]) : f.pts, flatUv);
            else if (f.kind === 'bottom') { if (under) this.out(bufs, p.deck ? 'slab' : 'wall_inner', L, f.n, f.pts, flatUv, () => 0.8); }
            else {
                const a = f.pts[0], b = f.pts[1], state = this.index.floorEdge(a, b, s.z1, p);
                if (state === 'joined') continue;
                this.out(bufs, state === 'torn' ? 'core' : p.deck ? 'trim' : 'slab', L, f.n, f.pts);
                if (state === 'torn') this.shards(bufs, L, [a[0], a[1]], [b[0], b[1]], f.n, s.z0, s.z1, true);
            }
        }
    }
    draw_roof(bufs, p, L) {
        for (const s of p.solids) for (const f of s.faces) {
            if (f.kind === 'top') { const up = Math.hypot(f.n[0], f.n[1]) || 1, d = [f.n[0] / up, f.n[1] / up]; this.out(bufs, 'pitched', L, f.n, f.pts, q => [q[0] * -d[1] + q[1] * d[0], (q[0] * d[0] + q[1] * d[1]) / Math.max(0.3, f.n[2])]); }
            else this.out(bufs, f.kind === 'bottom' ? 'wall_inner' : 'trim', L, f.n, f.pts);
        }
    }

    draw_wall(bufs, p, L) {
        const hurt = 1 - 0.3 * (1 - p.hp / p.maxHp);
        if (p.mat === 'privacy_fence') return this.fence(bufs, p, L, hurt);
        if (p.shut) return this.slats(bufs, p, L, hurt);
        if (p.plain) { for (const s of p.solids) for (const f of s.faces) this.out(bufs, 'wall', L, f.n, f.pts, null, () => hurt); return; }
        const inner = p.outer && !p.parapet ? 'wall_inner' : p.look, foot = p.h0, earth = p.outer && !p.parapet ? this.sunk(p) : null, high = p.outer && !p.parapet ? Math.min(p.h1, earth ?? p.h1) - UNDER : p.h1;
        const shade = q => hurt * (0.84 + 0.16 * Math.min(1, (q[2] - foot) / 0.7));
        const n = p.line.length, o = p.opening;
        const slabs = o ? [...(o.h0 - p.h0 > 0.02 ? [[p.h0, o.h0]] : []), ...(high - o.h1 > 0.02 ? [[o.h1, high]] : [])] : [[p.h0, high]];
        const flat = !p.parapet;
        p.line.forEach((q, i) => {
            const u = (p.s0 || 0) + (p.line.slice(0, i).reduce((s, r) => s + dist(r[0], r[1]), 0));
            for (const [z0, z1] of slabs) {
                for (const [e, own] of [[0, p.look], [2, inner]]) {
                    const a = q[e], b = q[e + 1], len = dist(a, b), nn = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len, 0], a0 = e ? u + len : u, dir = e ? -1 : 1;
                    const style = flat && own === 'wall_inner' ? this.index.roomStyle?.(p, (a[0] + b[0]) / 2 + nn[0] * 0.3, (a[1] + b[1]) / 2 + nn[1] * 0.3) : null, rail = p.h0 + 1.05, split = style?.dado && z0 < rail && z1 > rail, bands = style?.bands || (style?.band ? [[1.5, 1.9, style.band]] : null), cuts = bands ? [z0, ...[...(style.dado ? [rail] : []), ...bands.flatMap(c => [p.h0 + c[0], p.h0 + c[1]])].filter(v => v > z0 + 0.01 && v < z1 - 0.01).sort((c, d) => c - d), z1] : null, on = v => bands.find(c => v > p.h0 + c[0] && v < p.h0 + c[1])?.[2] || (style.dado && v < rail ? style.dado : style.wall);
                    for (const [y0, y1, slot] of cuts ? cuts.slice(1).map((v, k) => [cuts[k], v, on((cuts[k] + v) / 2)]) : style ? (split ? [[z0, rail, style.dado], [rail, z1, style.wall]] : [[z0, z1, style.dado && z1 <= rail ? style.dado : style.wall]]) : [[z0, z1, own]]) this.out(bufs, slot, L, nn, [[...a, y0], [...b, y0], [...b, y1], [...a, y1]], (pt, k) => [k === 0 || k === 3 ? a0 : a0 + dir * len, pt[2]], shade, bend(q, e, nn));
                }
                if (z1 === high && !p.parapet) this.out(bufs, p.low ? 'trim' : 'cap', L, [0, 0, 1], q.map(r => [...r, z1]));
                else if (o && z1 === o.h0) this.out(bufs, 'trim', L, [0, 0, 1], q.map(r => [...r, z1]));
                if (o && z0 === o.h1) this.out(bufs, inner, L, [0, 0, -1], [...q].reverse().map(r => [...r, z0]));
            }
        });
        for (const [side, a, b] of [[0, p.line[0][3], p.line[0][0]], [1, p.line[n - 1][1], p.line[n - 1][2]]]) {
            const len = dist(a, b), nn = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len, 0], state = this.index.wallEnd(p, side);
            for (const [z0, z1] of slabs) {
                if (state === 'joined') continue;
                this.out(bufs, state === 'torn' ? 'core' : inner, L, nn, [[...a, z0], [...b, z0], [...b, z1], [...a, z1]], null, shade);
                if (state === 'torn') this.shards(bufs, L, a, b, nn, z0, z1, false);
            }
        }
        if (o) {
            const first = p.line[0], last = p.line[n - 1];
            void first; void last;
        }
        if (p.parapet) { this.band(bufs, 'trim', L, p.line, 0.05, -0.29, p.h1 - 0.02, p.h1 + 0.07); return; }
        if (p.outer && earth == null) {
            const doorway = o && o.sill < 0.1;
            if (p.level === 0 && !doorway) this.band(bufs, L.plinth ? 'plinth' : 'trim', L, p.line, 0.035, -0.02, p.h0 - 0.1, p.h0 + Math.min(0.38, o ? Math.max(0.05, o.sill) : 0.38), { bottom: false });
            this.band(bufs, 'trim', L, p.line, 0.045, -0.02, p.h1 - 0.26, p.h1 - 0.02);
            if (L.quoin && p.bends) for (const [on, q, at] of [[p.bends[0], p.line[0], 0], [p.bends[1], p.line[n - 1], 1]]) if (on) { const w = 0.13 / dist(q[0], q[1]); if (w < 0.5) this.prism(bufs, 'quoin', L, shift(slice(q, at ? 1 - w : 0, at ? 1 : w), 0.025, -0.02), p.h0, p.h1 - 0.25); }
        }
        if (p.outer || p.look === 'wall_inner') {
            if (!(o && o.sill < 0.12)) for (const q of p.line) this.prism(bufs, 'trim', L, shiftIn(q, 0.018), p.h0, p.h0 + 0.1);
        }
        if (o) this.frame(bufs, p, o, L);
    }
    sunk(p) {
        const q = p.line[Math.floor(p.line.length / 2)], L = dist(q[0], q[1]) || 1, m = lerp(q[0], q[1], 0.5), top = this.index.groundTop?.(m[0] + (q[1][1] - q[0][1]) / L * 0.2, m[1] - (q[1][0] - q[0][0]) / L * 0.2); return top != null && top > p.h1 - 0.45 ? top : null;
    }
    slats(bufs, p, L, hurt) {
        const n = Math.max(3, Math.round((p.h1 - p.h0) / 0.13)), high = (p.h1 - p.h0) / n;
        for (const q of p.line) {
            for (let i = 0; i < n; i++) this.prism(bufs, 'slats', L, shift(q, i % 2 ? 0.012 : 0, null, i % 2 ? 0.012 : 0), p.h0 + i * high, p.h0 + (i + 1) * high, { top: false, shade: () => hurt * (i % 2 ? 1 : 0.8) });
            this.prism(bufs, 'slats', L, shift(q, 0.05, null, 0.05), p.h0, p.h0 + 0.07, { shade: () => hurt * 0.7 }); this.prism(bufs, 'slats', L, shift(q, 0.12, null, 0.02), p.h1 - 0.26, p.h1, { bottom: true, shade: () => hurt * 0.9 });
        }
    }
    fence(bufs, p, L, hurt) {
        if (p.opening) return;
        p.line.forEach((q, i) => {
            const len = dist(q[0], q[1]), n = Math.max(1, Math.round(len / 0.17)), mid = [0, 1, 2, 3].map(k => lerp(q[k], q[3 - k], 0.5)), board = (t0, t1, out, inn, z0, z1, o) => this.prism(bufs, 'fence', L, shift(slice([mid[0], mid[1], mid[1], mid[0]], t0, t1), out, inn), z0, z1, o);
            for (let k = 0; k < n; k++) { const r = hash(q[0][0] + k * 0.7, q[0][1] + k * 0.3, p.h0), top = p.h1 - 0.02 - (r > 0.93 ? 0.22 : r * 0.05), tone = hurt * (0.78 + 0.3 * hash(k, q[0][0], q[0][1])); board((k + 0.05) / n, (k + 0.95) / n, 0.035, 0.005, p.h0 + 0.04, top, { shade: () => tone }); }
            for (const h of [0.32, 0.72]) board(0, 1, 0.005, -0.045, p.h0 + (p.h1 - p.h0) * h, p.h0 + (p.h1 - p.h0) * h + 0.09, { bottom: true, shade: () => hurt * 0.8 });
            for (const t of i === p.line.length - 1 ? [0, 1] : [0]) { const w = 0.05 / len, at = Math.max(w, Math.min(1 - w, t)); board(at - w, at + w, 0.05, -0.06, p.h0 - 0.1, p.h1 + 0.06, { shade: () => hurt * 0.86 }); }
        });
    }
    frame(bufs, p, o, L) {
        if (o.torn) return;
        const slot = p.outer ? 'frame' : 'trim', w = 0.07, first = p.line[0], last = p.line.at(-1), z0 = Math.max(o.h0, p.h0), z1 = o.h1;
        const reveal = 0.03, cut = this.cut; this.cut = NEVER;
        for (const [q, t0, t1] of [[first, 0, Math.min(0.5, w / dist(first[0], first[1]))], [last, 1 - Math.min(0.5, w / dist(last[0], last[1])), 1]]) this.prism(bufs, slot, L, shift(slice(q, t0, t1), reveal, null, reveal), z0, z1);
        for (const q of p.line) {
            this.prism(bufs, slot, L, shift(q, reveal, null, reveal), z1 - w, z1, { bottom: true });
            if (o.sill > 0.03 && p.outer) this.prism(bufs, 'trim', L, shift(q, 0.09, null, 0.04), z0 - 0.05, z0 + 0.03, { bottom: true });
        }
        this.cut = cut; if (o.shutter) for (const q of p.line) this.prism(bufs, 'metal', L, shift(q, 0.12, null, 0.02), z1 - 0.3, z1 + 0.05, { bottom: true });
    }
    draw_window(bufs, p, L) {
        const o = p.opening, total = p.line.reduce((s, q) => s + dist(q[0], q[1]), 0);
        for (const q of p.line) this.prism(bufs, 'glass', L, shift(q, -0.02, null, -0.02), p.h0 + 0.02, p.h1 - 0.02, { skip: [1, 3], top: false }); this.cut = NEVER;
        const bar = (s) => { let at = s; for (const q of p.line) { const len = dist(q[0], q[1]); if (at <= len + 1e-6) { const t = at / len, w = 0.03 / len; this.prism(bufs, 'frame', L, shift(slice(q, Math.max(0, t - w), Math.min(1, t + w)), 0.012, null, 0.012), p.h0, p.h1, { top: false }); return; } at -= len; } };
        const panes = o.panes || 1;
        for (let i = 1; i < panes; i++) bar(total * i / panes);
        if (o.h1 - o.h0 > 1.7) for (const q of p.line) this.prism(bufs, 'frame', L, shift(q, 0.01, null, 0.01), o.h0 + (o.h1 - o.h0) * 0.72, o.h0 + (o.h1 - o.h0) * 0.72 + 0.05, { bottom: true });
    }
    draw_door(bufs, p, L) {
        const leaves = p.opening.leaves || 1, a = lerp(p.line[0][0], p.line[0][3], 0.5), b = lerp(p.line.at(-1)[1], p.line.at(-1)[2], 0.5), total = dist(a, b), dir = [(b[0] - a[0]) / total, (b[1] - a[1]) / total];
        const base = Math.atan2(dir[1], dir[0]) / DEG, inward = this.index.inward(p, a, b);
        for (let i = 0; i < leaves; i++) {
            const w = total / leaves - 0.08, hinge = i ? [b[0] - dir[0] * 0.05, b[1] - dir[1] * 0.05] : [a[0] + dir[0] * 0.05, a[1] + dir[1] * 0.05];
            const turn = (i ? 180 : 0) + base + (p.open ? (i ? -1 : 1) * inward * 82 : 0);
            const quad = (u0, u1, v0, v1) => { const q = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(c => { const r = rotatePt(c, turn * DEG); return [r[0] + hinge[0], r[1] + hinge[1]]; }); return q; };
            const slot = p.material_locked ? 'metal' : 'door', z0 = p.h0 + 0.02, z1 = p.h1 - 0.08;
            if (p.opening.slide) {
                const half = total / 2, shift = p.open ? (i ? 1 : -1) * (half - 0.1) : 0, off = p.open ? -0.17 * inward : 0, slab = (u0, u1, t, h0, h1, look, o) => this.prism(bufs, look, L, [[u0, -t], [u1, -t], [u1, t], [u0, t]].map(([u, v]) => [a[0] + dir[0] * (u + shift) - dir[1] * (v + off), a[1] + dir[1] * (u + shift) + dir[0] * (v + off)]), h0, h1, o), u0 = i * half + 0.012, u1 = u0 + half - 0.024;
                slab(u0, u1, 0.03, z0, z0 + 0.98, 'wall'); slab(u0, u1, 0.03, z1 - 0.16, z1, 'wall', { bottom: true }); for (const [v0, v1] of [[u0, u0 + 0.13], [u1 - 0.13, u1]]) slab(v0, v1, 0.03, z0 + 0.98, z1 - 0.16, 'wall'); slab(u0 + 0.13, u1 - 0.13, 0.01, z0 + 0.98, z1 - 0.16, 'glass', { top: false }); slab(u0 + 0.1, u1 - 0.1, 0.036, z0 + 0.94, z0 + 0.99, 'frame', { bottom: true }); slab(i ? u0 - 0.012 : u1 - 0.03, i ? u0 + 0.03 : u1 + 0.012, 0.036, z0, z1, 'frame'); continue;
            }
            if (p.opening.sectional) {
                const slat = (u0, u1, t, h0, h1, look, o) => this.prism(bufs, look, L, [[u0, -t], [u1, -t], [u1, t], [u0, t]].map(([u, v]) => [a[0] + dir[0] * u - dir[1] * v, a[1] + dir[1] * u + dir[0] * v]), h0, h1, o);
                if (p.open) { slat(0.04, total - 0.04, 0.05, z1 - 0.3, z1, 'shutter', { bottom: true }); break; }
                const rows = 4, high = (z1 - z0) / rows, cols = Math.max(2, Math.round(total / 0.98));
                for (let r = 0; r < rows; r++) {
                    slat(0.03, total - 0.03, 0.025, z0 + r * high, z0 + (r + 1) * high - 0.025, 'shutter');
                    for (let k = 0; k < cols; k++) slat(0.1 + k * (total - 0.1) / cols, (k + 1) * (total - 0.1) / cols, r === rows - 1 ? 0.032 : 0.036, z0 + (r + 0.2) * high, z0 + (r + 0.78) * high, r === rows - 1 ? 'pane' : 'shutter', r === rows - 1 ? { bottom: true } : { bottom: true, shade: () => 0.9 });
                }
                slat(total / 2 - 0.12, total / 2 + 0.12, 0.05, z0 + 0.62, z0 + 0.67, 'metal', { bottom: true }); break;
            }
            if (p.opening.glazed) {
                for (const [u0, u1] of [[0, 0.09], [w - 0.09, w]]) this.prism(bufs, 'frame', L, quad(u0, u1, -0.025, 0.025), z0, z1);
                for (const [h0, h1] of [[z0, z0 + 0.2], [z1 - 0.1, z1]]) this.prism(bufs, 'frame', L, quad(0.09, w - 0.09, -0.025, 0.025), h0, h1, { bottom: true });
                this.prism(bufs, 'glass', L, quad(0.09, w - 0.09, -0.008, 0.008), z0 + 0.2, z1 - 0.1, { skip: [1, 3], top: false });
            } else {
                this.prism(bufs, slot, L, quad(0, w, -0.025, 0.025), z0, z1);
                for (const [h0, h1] of [[0.2, 0.95], [1.12, 1.95]]) for (const v of [-1, 1]) this.prism(bufs, slot, L, v < 0 ? quad(0.14, w - 0.14, -0.034, -0.02) : quad(0.14, w - 0.14, 0.02, 0.034), z0 + h0, Math.min(z1 - 0.1, z0 + h1), { bottom: true, shade: () => 0.86 });
            }
            this.prism(bufs, 'metal', L, quad(w - 0.12, w - 0.05, -0.07, 0.07), z0 + 0.98, z0 + 1.04, { bottom: true });
        }
    }
    bar(bufs, slot, L, a, b, w, h, shade = one) {
        const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], flat = Math.hypot(dx, dy); if (flat < 1e-4) return;
        const u = [dx / flat, dy / flat], len = Math.hypot(flat, dz), up = [-u[0] * dz / len, -u[1] * dz / len, flat / len], on = [u[0] * flat / len, u[1] * flat / len, dz / len], back = n => n.map(v => -v);
        const at = (p, s, k) => [p[0] + u[1] * w / 2 * s, p[1] - u[0] * w / 2 * s, p[2] + h / 2 * k], side = (n, ...pts) => this.out(bufs, slot, L, n, pts, null, shade);
        side([u[1], -u[0], 0], at(a, 1, -1), at(b, 1, -1), at(b, 1, 1), at(a, 1, 1)); side([-u[1], u[0], 0], at(b, -1, -1), at(a, -1, -1), at(a, -1, 1), at(b, -1, 1));
        side(up, at(a, 1, 1), at(b, 1, 1), at(b, -1, 1), at(a, -1, 1)); side(back(up), at(a, -1, -1), at(b, -1, -1), at(b, 1, -1), at(a, 1, -1));
        side(back(on), at(a, -1, -1), at(a, 1, -1), at(a, 1, 1), at(a, -1, 1)); side(on, at(b, 1, -1), at(b, -1, -1), at(b, -1, 1), at(b, 1, 1));
    }
    wedge(bufs, slot, cap, L, q, low, tops, over = 0) {
        q.forEach((a, i) => { const k = (i + 1) % q.length, b = q[k], len = dist(a, b); if (len > 1e-4) this.out(bufs, slot, L, [(b[1] - a[1]) / len, -(b[0] - a[0]) / len, 0], [[...a, low], [...b, low], [...b, tops[k]], [...a, tops[i]]], null, p => 0.72 + 0.28 * Math.min(1, (p[2] - low) / 1.4)); });
        const mid = q.reduce((n, p) => [n[0] + p[0] / q.length, n[1] + p[1] / q.length], [0, 0]), wide = q.map(p => { const v = [p[0] - mid[0], p[1] - mid[1]], l = Math.hypot(...v) || 1; return [p[0] + v[0] / l * over, p[1] + v[1] / l * over]; });
        const e0 = [q[1][0] - q[0][0], q[1][1] - q[0][1], tops[1] - tops[0]], e1 = [q[3][0] - q[0][0], q[3][1] - q[0][1], tops[3] - tops[0]], n = [e0[1] * e1[2] - e0[2] * e1[1], e0[2] * e1[0] - e0[0] * e1[2], e0[0] * e1[1] - e0[1] * e1[0]], l = Math.hypot(...n) || 1;
        if (over) wide.forEach((a, i) => { const k = (i + 1) % q.length, b = wide[k], len = dist(a, b); if (len > 1e-4) this.out(bufs, cap, L, [(b[1] - a[1]) / len, -(b[0] - a[0]) / len, 0], [[...a, tops[i] - 0.02], [...b, tops[k] - 0.02], [...b, tops[k] + 0.06], [...a, tops[i] + 0.06]]); });
        this.out(bufs, cap, L, n.map(v => v / l), wide.map((p, i) => [...p, tops[i] + (over ? 0.06 : 0)]));
    }
    balustrade(bufs, L, a, b, { ends = [true, true], drop = 0, high = 0.96, mids = true } = {}) {
        const len = dist(a, b); if (len < 0.05) return;
        const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], at = (t, h) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + h], wood = /^wood/.test(L.rail?.sheet || '');
        const post = (slot, t, s, z0, z1) => { const p = at(t, 0), v = [-u[1], u[0]]; this.prism(bufs, slot, L, [[-s, -s], [s, -s], [s, s], [-s, s]].map(([x, y]) => [p[0] + u[0] * x + v[0] * y, p[1] + u[1] * x + v[1] * y]), p[2] + z0, p[2] + z1); };
        if (L.rail_glass && mids) {
            const n = Math.max(1, Math.round(len / 1.1)), v = [-u[1], u[0]]; this.bar(bufs, 'rail', L, at(0, high - 0.02), at(1, high - 0.02), 0.07, 0.05); this.bar(bufs, 'rail', L, at(0, 0.06), at(1, 0.06), 0.05, 0.05);
            const quad = [-1, 1].map(k => [at(0, 0.1), at(1, 0.1), at(1, high - 0.08), at(0, high - 0.08)].map(p => [p[0] + v[0] * 0.006 * k, p[1] + v[1] * 0.006 * k, p[2]])); this.out(bufs, 'rail_glass', L, [-v[0], -v[1], 0], quad[0]); this.out(bufs, 'rail_glass', L, [v[0], v[1], 0], quad[1].reverse());
            for (let i = 0; i <= n; i++) if (i && i < n || ends[i ? 1 : 0]) post('rail', i / n, 0.028, -drop, high - 0.03); return;
        }
        if (wood && mids) {
            const n = Math.max(1, Math.round(len / 0.2)); this.bar(bufs, 'rail', L, at(0, high - 0.03), at(1, high - 0.03), 0.075, 0.055); this.bar(bufs, 'baluster', L, at(0, 0.13), at(1, 0.13), 0.045, 0.04);
            for (let i = 1; i < n; i++) post('baluster', i / n, 0.013, 0.13 - drop * 0, high - 0.05);
            ends.forEach((on, i) => { if (on) { post('baluster', i, 0.042, -drop, high + 0.05); post('rail', i, 0.058, high + 0.05, high + 0.09); } }); return;
        }
        const n = Math.max(1, Math.round(len / 1.3)); this.bar(bufs, 'rail', L, at(0, high - 0.025), at(1, high - 0.025), 0.052, 0.05); if (mids) for (const h of [0.34, 0.63]) this.bar(bufs, 'rail', L, at(0, h * high), at(1, h * high), 0.022, 0.022);
        for (let i = 0; i <= n; i++) if (i && i < n || ends[i ? 1 : 0]) post('rail', i / n, i && i < n ? 0.02 : 0.03, -drop, high - (i && i < n ? 0.04 : -0.01));
    }
    draw_stair(bufs, p, L) {
        if (p.step) { for (const s of p.solids) for (const f of s.faces) this.out(bufs, p.look, L, f.n, f.pts, null, f.kind === 'side' ? () => 0.82 : one); if (p.edge) { const [a, b] = p.edge; this.bar(bufs, 'rail', L, [a[0], a[1], a[2] + 0.93], [b[0], b[1], b[2] + 0.93], 0.05, 0.05); this.bar(bufs, 'rail', L, [a[0], a[1], a[2] + 0.5], [b[0], b[1], b[2] + 0.5], 0.022, 0.022); this.prism(bufs, 'rail', L, [[-0.016, -0.016], [0.016, -0.016], [0.016, 0.016], [-0.016, 0.016]].map(q => [b[0] + q[0], b[1] + q[1]]), b[2] - 0.05, b[2] + 0.92); } return; }
        const { at, yaw, run, width, h0, h1, solid, sides = ['open', 'open'], cheeks } = p.flight, steps = Math.max(2, Math.round((h1 - h0) / 0.18)), go = run / steps, rise = (h1 - h0) / steps, half = width / 2;
        const spot = (u, v) => { const r = rotatePt([u, v], yaw * DEG); return [r[0] + at[0], r[1] + at[1]]; }, quad = (u0, u1, v0, v1) => [spot(u0, v0), spot(u1, v0), spot(u1, v1), spot(u0, v1)], line = u => h0 + rise + (h1 - h0) * u / run;
        for (let i = 0; i < steps; i++) {
            const top = h0 + rise * (i + 1);
            this.prism(bufs, p.look, L, quad(i * go - (solid ? 0 : 0.03), (i + 1) * go, -half, half), solid ? h0 : top - 0.06, top, { bottom: !solid, shade: q => (q[2] > top - 0.01 ? 1 : 0.78) });
            this.prism(bufs, 'trim', L, quad(i * go - 0.02, i * go + 0.035, -half, half), top - 0.03, top + 0.005);
        }
        if (!solid) for (const v of [-half + 0.03, half - 0.03]) this.bar(bufs, 'rail', L, [...spot(0, v), line(0) - 0.2], [...spot(run, v), line(run) - 0.2], 0.05, 0.26);
        for (const [i, side] of [-1, 1].entries()) {
            const kind = sides[i];
            if (cheeks) {
                const v0 = side > 0 ? half : -half - 0.26, v1 = v0 + 0.26, low = Math.min(h0, p.flight.foot ?? h0) - 0.05, lift = 0.2, block = (u, z) => this.wedge(bufs, 'bank', 'coping', L, quad(u - 0.2, u + 0.2, v0 - 0.05, v1 + 0.05), low, [z, z, z, z], 0.05);
                this.wedge(bufs, 'bank', 'coping', L, quad(0, run, v0, v1), low, [line(0) + lift, line(run) + lift, line(run) + lift, line(0) + lift], 0.02); block(0, line(0) + 0.42); block(run + 0.05, line(run) + 0.42);
                if (h1 - h0 > 1.3) { const v = (v0 + v1) / 2; this.balustrade(bufs, L, [...spot(0.2, v), line(0.2) + lift], [...spot(run - 0.15, v), line(run - 0.15) + lift], { drop: 0.05, high: 0.76, mids: false }); }
            } else if (kind === 'wall') {
                const v = side * (half - 0.07), a = [...spot(0.1, v), line(0.1) + 0.9], b = [...spot(run - 0.1, v), line(run - 0.1) + 0.9]; this.bar(bufs, 'rail', L, a, b, 0.05, 0.05);
                for (const t of [0.12, 0.5, 0.88]) { const c = lerp(a, b, t), q = spot(run * t, side * (half + 0.12)), z = a[2] + (b[2] - a[2]) * t - 0.05; this.bar(bufs, 'rail', L, [c[0], c[1], z], [q[0], q[1], z], 0.03, 0.03); }
            } else { const v = side * (half - 0.05); this.balustrade(bufs, L, [...spot(0.07, v), line(0.07)], [...spot(run - 0.07, v), line(run - 0.07)], { drop: rise + 0.03 }); }
        }
    }
    draw_railing(bufs, p, L) {
        if (p.mesh) return this.mesh(bufs, p, L);
        const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, p.h0], last = p.line.length - 1;
        p.line.forEach((q, i) => this.balustrade(bufs, L, mid(q[0], q[3]), mid(q[1], q[2]), { high: p.h1 - p.h0, ends: [i === 0, i === last] }));
    }
    mesh(bufs, p, L) {
        for (const q of p.line) {
            const len = dist(q[0], q[1]), wires = Math.max(2, Math.round(len / 0.22)), rows = Math.round((p.h1 - p.h0) / 0.22), thin = shift(q, -0.022, null, -0.022);
            for (const h of [p.h0 + 0.06, p.h1 - 0.05]) this.prism(bufs, 'metal', L, q, h, h + 0.05, { bottom: true });
            for (let i = 1; i < wires; i++) this.prism(bufs, 'metal', L, slice(thin, i / wires - 0.005 / len, i / wires + 0.005 / len), p.h0 + 0.1, p.h1 - 0.04, { top: false });
            for (let i = 1; i < rows; i++) this.prism(bufs, 'metal', L, thin, p.h0 + i * 0.22, p.h0 + i * 0.22 + 0.01);
            for (const t of [0, 1 - 0.07 / len]) this.prism(bufs, 'metal', L, slice(q, t, t + 0.07 / len), p.h0, p.h1 + 0.05);
        }
    }
    draw_ladder(bufs, p, L) {
        const { at, yaw, h0, h1 } = p.ladder, quad = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(c => { const r = rotatePt(c, yaw * DEG); return [r[0] + at[0], r[1] + at[1]]; });
        for (const v of [-0.26, 0.21]) this.prism(bufs, 'metal', L, quad(-0.03, 0.03, v, v + 0.05), h0, h1 + 0.95);
        for (let h = h0 + 0.25; h < h1 + 0.1; h += 0.29) this.prism(bufs, 'metal', L, quad(-0.018, 0.018, -0.22, 0.22), h, h + 0.036, { bottom: true, skip: [1, 3] });
    }
    draw_prop(bufs, p, L) {
        for (const s of p.solids) {
            this.prism(bufs, 'blank', L, s.ring, s.z0, s.z1, { shade: q => 0.78 + 0.22 * Math.min(1, (q[2] - s.z0) / Math.max(0.1, s.z1 - s.z0)) });
            this.prism(bufs, 'blank', L, s.ring.map((q, i, r) => { const c = r.reduce((n, v) => [n[0] + v[0] / r.length, n[1] + v[1] / r.length], [0, 0]); return [q[0] + (c[0] - q[0]) * 0.1, q[1] + (c[1] - q[1]) * 0.1]; }), s.z1, s.z1 + 0.012, { shade: () => 0.86 });
        }
    }
    draw_post(bufs, p, L) { if (p.colossal) return; for (const s of p.solids) this.prism(bufs, p.look, L, s.ring, s.z0, s.z1); }

    shards(bufs, L, a, b, n, z0, z1, flat) {
        const len = dist(a, b), step = 0.32, count = Math.max(2, Math.round((flat ? len : z1 - z0) / step));
        for (let i = 0; i < count; i++) {
            const r = hash(a[0] + i * 0.37, a[1], z0 + i), reach = 0.05 + r * 0.24, k0 = i / count, k1 = (i + 1) / count;
            if (flat) { const p0 = lerp(a, b, k0), p1 = lerp(a, b, k1), t = lerp(p0, p1, 0.3 + r * 0.4), q = [p0, [t[0] + n[0] * reach, t[1] + n[1] * reach], p1]; this.prism(bufs, 'core', L, tri(q), z0 + 0.02, z1 - 0.02, { bottom: true }); }
            else { const h0 = z0 + (z1 - z0) * k0, h1 = z0 + (z1 - z0) * k1, m = 0.02 + hash(i, a[0], a[1]) * 0.05, p0 = lerp(a, b, m / len), p1 = lerp(a, b, 1 - m / len); this.prism(bufs, 'core', L, tri([p0, [p0[0] + n[0] * reach, p0[1] + n[1] * reach], [p1[0] + n[0] * reach * 0.7, p1[1] + n[1] * reach * 0.7], p1]), h0, h1, { bottom: true }); }
        }
    }
    ruin(bufs, p) {
        if (p.kind !== 'wall' || p.plain) return;
        const L = this.looksOf(p), low = p.h0;
        if (!this.index.standsOn(p)) return;
        for (const q of p.line) {
            const len = dist(q[0], q[1]), n = Math.max(1, Math.round(len / 0.3));
            for (let i = 0; i < n; i++) this.prism(bufs, 'core', L, slice(q, i / n, (i + 1) / n), low, low + 0.04 + hash(q[0][0] + i, q[0][1], p.id) * 0.2);
            for (let i = 0; i < Math.ceil(len * 5); i++) {
                const r = k => hash(p.id + k * 1.7, i * 3.1, q[0][0] + k), t = r(1), c = lerp(lerp(q[0], q[1], t), lerp(q[3], q[2], t), r(2) * 7 - 3), w = 0.06 + r(3) * 0.17, ang = r(4) * 6.3;
                const g = this.index.support(c[0], c[1], low); if (g == null) continue;
                const quad = [[-w, -w * 0.7], [w, -w * 0.6], [w * 0.8, w * 0.7], [-w * 0.7, w * 0.6]].map(v => { const s = rotatePt(v, ang); return [c[0] + s[0], c[1] + s[1]]; });
                this.prism(bufs, r(5) > 0.6 ? 'wall' : 'core', L, quad, g, g + 0.04 + r(6) * 0.15, { shade: () => 0.75 + r(7) * 0.3 });
            }
        }
    }
}
function bend(q, e, n) {
    const lean = (o, i) => { const v = e ? [i[0] - o[0], i[1] - o[1]] : [o[0] - i[0], o[1] - i[1]], l = Math.hypot(...v) || 1, m = [v[0] / l, v[1] / l, 0]; return m[0] * n[0] + m[1] * n[1] > 0.9 ? m : n; };
    const a = lean(q[0], q[3]), b = lean(q[1], q[2]);
    return e ? [b, a, a, b] : [a, b, b, a];
}
const slice = (q, t0, t1) => [lerp(q[0], q[1], t0), lerp(q[0], q[1], t1), lerp(q[3], q[2], t1), lerp(q[3], q[2], t0)];
const tri = q => { let a = 0; q.forEach((p, i) => { const r = q[(i + 1) % q.length]; a += p[0] * r[1] - r[0] * p[1]; }); return a < 0 ? [...q].reverse() : q; };
function shift(q, out, inn, back = 0) {
    const L = dist(q[0], q[1]) || 1, n = [(q[1][1] - q[0][1]) / L, -(q[1][0] - q[0][0]) / L];
    const lean = (o, i) => { const v = [o[0] - i[0], o[1] - i[1]], k = v[0] * n[0] + v[1] * n[1]; return k > 1e-4 ? [v[0] / k, v[1] / k] : n; }, a = lean(q[0], q[3]), b = lean(q[1], q[2]), mv = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k];
    return inn == null ? [mv(q[0], a, out), mv(q[1], b, out), mv(q[2], b, -back), mv(q[3], a, -back)] : [mv(q[0], a, out), mv(q[1], b, out), mv(q[1], b, inn), mv(q[0], a, inn)];
}
function shiftIn(q, by) { const L = dist(q[3], q[2]) || 1, n = [-(q[2][1] - q[3][1]) / L, (q[2][0] - q[3][0]) / L], mv = (p, k) => [p[0] + n[0] * k, p[1] + n[1] * k]; return [q[3], q[2], mv(q[2], by), mv(q[3], by)]; }
