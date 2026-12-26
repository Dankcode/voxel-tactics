import pc from 'polygon-clipping';
import earcut from 'earcut';

export const DEG = Math.PI / 180;
const r4 = v => Math.round(v * 1e4) / 1e4;
export const roundPt = ([x, y]) => [r4(x), r4(y)];
export const rotatePt = ([x, y], a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
export const place = (pts, { x = 0, y = 0, rot = 0 } = {}) => pts.map(p => { const q = rotatePt(p, rot * DEG); return roundPt([q[0] + x, q[1] + y]); });
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export const signedArea = ring => ring.reduce((s, p, i) => { const q = ring[(i + 1) % ring.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

export function arcPoints(cx, cy, r, a0, a1, maxStep = 0.55) {
    const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) * r / maxStep), Math.ceil(Math.abs(a1 - a0) / (15 * DEG)));
    return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
}

export function shapeRing(s) {
    if (s.shape === 'round') return arcPoints(0, 0, s.r, 0, Math.PI * 2).slice(0, -1).map(roundPt);
    if (s.shape === 'poly') return s.points.map(roundPt);
    const { w, d } = s, r = Math.min(s.corner || 0, w / 2, d / 2);
    if (!(r > 0.05)) return [[0, 0], [w, 0], [w, d], [0, d]];
    const q = Math.PI / 2;
    return [...arcPoints(r, r, r, 2 * q, 3 * q), ...arcPoints(w - r, r, r, 3 * q, 4 * q), ...arcPoints(w - r, d - r, r, 0, q), ...arcPoints(r, d - r, r, q, 2 * q)]
        .map(roundPt).filter((p, i, a) => dist(p, a[(i + a.length - 1) % a.length]) > 1e-3);
}

export const rectRing = ([x, y, w, d]) => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]];
export function shapeArea(s, ...frames) {
    const put = ring => area(frames.reduce((r, f) => place(r, f), place(ring, { x: s.x || 0, y: s.y || 0, rot: s.rot || 0 })));
    return s.shape === 'rects' ? union(s.rects.map(r => put(rectRing(r)))) : put(shapeRing(s));
}

const open = ring => (ring.length > 1 && dist(ring[0], ring.at(-1)) < 1e-9 ? ring.slice(0, -1) : ring);
export function simplify(ring) {
    let pts = open(ring).filter((p, i, a) => dist(p, a[(i + a.length - 1) % a.length]) > 1e-3);
    pts = pts.filter((p, i) => {
        const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
        return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-4 * (dist(a, p) + dist(p, b));
    });
    return pts;
}
const wrap = ring => [[...ring, ring[0]]];
const tidy = mp => mp.map(poly => poly.map(simplify).filter(r => r.length > 2 && Math.abs(signedArea(r)) > 0.01)).filter(p => p.length);

export const area = ring => (ring.length > 2 ? [[ring]] : []);
const toPc = a => a.map(poly => poly.map(r => [...r, r[0]]));
const apart = (a, b) => a[0] >= b[2] || b[0] >= a[2] || a[1] >= b[3] || b[1] >= a[3];
const extents = a => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const poly of a) for (const [x, y] of poly[0]) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; } return [x0, y0, x1, y1]; };
const isBox = a => { if (a.length !== 1 || a[0].length !== 1 || a[0][0].length !== 4) return false; const [p, q, r, t] = a[0][0]; return p[0] === q[0] && q[1] === r[1] && r[0] === t[0] && t[1] === p[1] || p[1] === q[1] && q[0] === r[0] && r[1] === t[1] && t[0] === p[0]; };
const boxArea = (x0, y0, x1, y1) => ((x1 - x0) * (y1 - y0) > 0.01 ? [[[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]] : []);
export const union = areas => { const l = areas.filter(a => a.length); return !l.length ? [] : l.length === 1 && l[0].length === 1 ? tidy(l[0]) : tidy(pc.union(...l.map(toPc))); };
export const subtract = (a, ...b) => { if (!a.length) return []; const e = extents(a), l = b.filter(x => x.length && !apart(e, extents(x))).map(toPc); return l.length ? tidy(pc.difference(toPc(a), ...l)) : a; };
export const intersect = (a, b) => {
    if (!a.length || !b.length) return []; const e = extents(a), f = extents(b); if (apart(e, f)) return [];
    if (isBox(a) && isBox(b)) return boxArea(Math.max(e[0], f[0]), Math.max(e[1], f[1]), Math.min(e[2], f[2]), Math.min(e[3], f[3]));
    return tidy(pc.intersection(toPc(a), toPc(b)));
};
const crossesBox = (a, x0, y0, x1, y1) => {
    for (const poly of a) for (const r of poly) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [px, py] = r[j], [qx, qy] = r[i]; if (px <= x0 && qx <= x0 || px >= x1 && qx >= x1 || py <= y0 && qy <= y0 || py >= y1 && qy >= y1) continue;
        let t0 = 0, t1 = 1; const dx = qx - px, dy = qy - py;
        if (dx) { const u = (x0 - px) / dx, v = (x1 - px) / dx; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); }
        if (dy) { const u = (y0 - py) / dy, v = (y1 - py) / dy; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); }
        if (t0 < t1) return true;
    }
    return false;
};

export function pointInRing(ring, x, y) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[i], b = ring[j];
        if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    return inside;
}
export const pointInArea = (a, x, y) => a.some(poly => pointInRing(poly[0], x, y) && !poly.slice(1).some(h => pointInRing(h, x, y)));

export function boundsOf(pts) {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of pts) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
    return b;
}
export const areaBounds = a => boundsOf(a.flat(2));

export function convexPieces(poly) {
    const ring = poly[0];
    if (poly.length === 1 && ring.length < 9 && isConvex(ring)) return [ring];
    const flat = [], holes = [];
    poly.forEach((r, i) => { if (i) holes.push(flat.length / 2); for (const p of r) flat.push(p[0], p[1]); });
    const idx = earcut(flat, holes), out = [];
    for (let i = 0; i < idx.length; i += 3) out.push([0, 1, 2].map(k => [flat[idx[i + k] * 2], flat[idx[i + k] * 2 + 1]]));
    return out.filter(t => Math.abs(signedArea(t)) > 1e-4);
}
export function isConvex(ring) {
    let sign = 0;
    for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length], c = ring[(i + 2) % ring.length];
        const k = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
        if (Math.abs(k) < 1e-9) continue;
        if (sign && Math.sign(k) !== sign) return false;
        sign = Math.sign(k);
    }
    return true;
}

export function tiles(a, size) {
    if (!a.length) return [];
    const [x0, y0, x1, y1] = areaBounds(a), nx = Math.max(1, Math.round((x1 - x0) / size)), ny = Math.max(1, Math.round((y1 - y0) / size));
    const sx = (x1 - x0) / nx, sy = (y1 - y0) / ny, out = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const c = [[x0 + i * sx, y0 + j * sy], [x0 + (i + 1) * sx, y0 + j * sy], [x0 + (i + 1) * sx, y0 + (j + 1) * sy], [x0 + i * sx, y0 + (j + 1) * sy]].map(roundPt);
        if (!crossesBox(a, c[0][0] + 1e-3, c[0][1] + 1e-3, c[2][0] - 1e-3, c[2][1] - 1e-3)) { if (pointInArea(a, (c[0][0] + c[2][0]) / 2, (c[0][1] + c[2][1]) / 2)) out.push([[c]]); continue; }
        const piece = intersect(a, area(c));
        if (piece.length) out.push(piece);
    }
    return out;
}

export function offsetLine(pts, amount, closed) {
    const n = pts.length;
    return pts.map((p, i) => {
        const a = closed || i > 0 ? pts[(i + n - 1) % n] : null, b = closed || i < n - 1 ? pts[(i + 1) % n] : null;
        const nrm = (s, e) => { const l = dist(s, e) || 1; return [(e[1] - s[1]) / l, -(e[0] - s[0]) / l]; };
        const n1 = a ? nrm(a, p) : nrm(p, b), n2 = b ? nrm(p, b) : n1;
        const m = [n1[0] + n2[0], n1[1] + n2[1]], l = Math.hypot(...m);
        if (l < 0.2) return [p[0] + n1[0] * amount, p[1] + n1[1] * amount];
        const k = Math.min(2.5, 2 / (l * l) * l) / l;
        return [p[0] + m[0] * amount * k, p[1] + m[1] * amount * k];
    });
}

export function project(pts, closed, p) {
    let s = 0, best = null;
    for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length], L = dist(a, b);
        const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (L * L))) : 0;
        const off = dist(p, lerp(a, b, t));
        if (!best || off < best.off - 1e-9) best = { s: s + t * L, off, edge: i };
        s += L;
    }
    return best;
}
function isHard(pts, closed, i) {
    const n = pts.length; if (!closed && (i === 0 || i === n - 1)) return true;
    const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n], u = Math.atan2(b[1] - a[1], b[0] - a[0]), v = Math.atan2(c[1] - b[1], c[0] - b[0]);
    return Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u))) > 32 * DEG;
}
export function hardCorners(pts, closed) { const out = []; let s = 0; pts.forEach((p, i) => { if (isHard(pts, closed, i)) out.push(s); s += dist(p, pts[(i + 1) % pts.length]); }); return out; }
export function lineLength(pts, closed) { let s = 0; for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) s += dist(pts[i], pts[(i + 1) % pts.length]); return s; }

export function cutLine(pts, closed, openings, maxLen) {
    const n = pts.length, count = n - (closed ? 0 : 1), starts = [0];
    for (let i = 0; i < count; i++) starts.push(starts[i] + dist(pts[i], pts[(i + 1) % n]));
    const total = starts[count];
    const hard = i => isHard(pts, closed, i);
    const marks = new Set([0, total]);
    for (let i = 0; i < count; i++) if (hard(i)) marks.add(starts[i]);
    for (const o of openings) { marks.add(Math.max(0, o.s0)); marks.add(Math.min(total, o.s1)); }
    const cuts = [...marks].sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > 1e-3);
    const out = [];
    for (let k = 0; k < cuts.length - 1; k++) {
        const from = cuts[k], to = cuts[k + 1], mid = (from + to) / 2;
        const opening = openings.find(o => mid > o.s0 && mid < o.s1) || null;
        const parts = opening ? 1 : Math.max(1, Math.ceil((to - from) / maxLen - 0.15));
        for (let q = 0; q < parts; q++) {
            const s0 = from + (to - from) * q / parts, s1 = from + (to - from) * (q + 1) / parts, pieces = [];
            for (let i = 0; i < count; i++) {
                const L = starts[i + 1] - starts[i], lo = Math.max(s0, starts[i]), hi = Math.min(s1, starts[i + 1]);
                if (hi - lo > 1e-3) pieces.push({ edge: i, t0: (lo - starts[i]) / L, t1: (hi - starts[i]) / L });
            }
            if (pieces.length) out.push({ pieces, opening, length: s1 - s0, s0 });
        }
    }
    return out;
}

export function solid(poly, bottom, top, extra = null) {
    const ring = signedArea(poly) < 0 ? [...poly].reverse() : poly;
    const zb = typeof bottom === 'function' ? bottom : () => bottom, zt = typeof top === 'function' ? top : () => top;
    const lo = ring.map(p => [p[0], p[1], zb(p)]), hi = ring.map(p => [p[0], p[1], zt(p)]);
    const faces = [], n = ring.length;
    const addFace = (pts, kind, edge) => {
        const pl = planeOf(pts);
        if (pl) faces.push({ pts, n: [pl[0], pl[1], pl[2]], d: pl[3], kind, edge });
    };
    addFace(hi, 'top'); addFace([...lo].reverse(), 'bottom');
    for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, pts = [lo[i], lo[j], hi[j], hi[i]].filter((p, k, a) => { const q = a[(k + 3) % 4]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1e-6; });
        if (pts.length > 2) addFace(pts, 'side', i);
    }
    const b = boundsOf(ring);
    return { ring, faces, z0: Math.min(...lo.map(p => p[2])), z1: Math.max(...hi.map(p => p[2])), box: b, topAt: (x, y) => zt([x, y]), ...extra };
}
function planeOf(pts) {
    let n = [0, 0, 0];
    for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const l = Math.hypot(...n); if (l < 1e-9) return null;
    n = n.map(v => v / l);
    const c = pts.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]).map(v => v / pts.length);
    return [...n, n[0] * c[0] + n[1] * c[1] + n[2] * c[2]];
}
export const insideSolid = (s, x, y, h, slack = 0) => s.faces.every(f => f.n[0] * x + f.n[1] * y + f.n[2] * h <= f.d + slack);

export function raySolid(s, o, d, max) {
    let t0 = 0, t1 = max, face = null;
    for (const f of s.faces) {
        const a = f.n[0] * d[0] + f.n[1] * d[1] + f.n[2] * d[2], b = f.d - (f.n[0] * o[0] + f.n[1] * o[1] + f.n[2] * o[2]);
        if (Math.abs(a) < 1e-12) { if (b < 0) return null; continue; }
        const t = b / a;
        if (a < 0) { if (t > t0) { t0 = t; face = f; } } else if (t < t1) t1 = t;
        if (t0 > t1) return null;
    }
    return { t: t0, exit: t1, normal: face ? face.n : null };
}
export function planGap(s, x, y) {
    let g = -Infinity;
    for (const f of s.faces) if (f.kind === 'side') { const l = Math.hypot(f.n[0], f.n[1]) || 1, p = f.pts[0]; g = Math.max(g, ((x - p[0]) * f.n[0] + (y - p[1]) * f.n[1]) / l); }
    return g;
}
