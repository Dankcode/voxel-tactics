import { gunzipSync } from 'node:zlib';

const LIN = Float32Array.from({ length: 1025 }, (_, i) => (i / 1024) ** 2.2);
const quantile = (list, q) => { const a = Float64Array.from(list).sort(); return a[Math.max(0, Math.min(a.length - 1, Math.round(q * (a.length - 1))))]; };
export { quantile };

export function readSpz(file) {
    const b = gunzipSync(file), magic = b.readUInt32LE(0), version = b.readUInt32LE(4), n = b.readUInt32LE(8), bits = b[13];
    if (magic !== 0x5053474e || version < 2 || version > 3) throw Error('This is not an SPZ splat of version 2 or 3.');
    let o = 16; const p = new Float32Array(n * 3), a = new Float32Array(n), c = new Float32Array(n * 3), cov = new Float32Array(n * 6), s = new Float32Array(n * 3), unit = 2 ** bits;
    for (let i = 0; i < n * 3; i++, o += 3) { let v = b[o] | b[o + 1] << 8 | b[o + 2] << 16; if (v & 0x800000) v -= 0x1000000; p[i] = v / unit; }
    for (let i = 0; i < n; i++) a[i] = b[o++] / 255;
    for (let i = 0; i < n * 3; i++) c[i] = LIN[Math.round(Math.max(0, Math.min(1, 0.5 + 0.28209479 * (b[o++] / 255 - 0.5) / 0.15)) * 1024)];
    for (let i = 0; i < n * 3; i++) s[i] = Math.exp(b[o++] / 16 - 10);
    const q = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
        if (version === 3) {
            let t = b.readUInt32LE(o), sum = 0; o += 4; const big = t >>> 30;
            for (let k = 3; k >= 0; k--) if (k !== big) { const v = (t & 511) / 511 * Math.SQRT1_2; q[k] = t >>> 9 & 1 ? -v : v; sum += v * v; t >>>= 10; }
            q[big] = Math.sqrt(Math.max(0, 1 - sum));
        } else { for (let k = 0; k < 3; k++) q[k] = b[o++] / 127.5 - 1; q[3] = Math.sqrt(Math.max(0, 1 - q[0] ** 2 - q[1] ** 2 - q[2] ** 2)); }
        const [x, y, z, w] = q, R = [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], e = [s[i * 3] ** 2, s[i * 3 + 1] ** 2, s[i * 3 + 2] ** 2];
        const m = (u, v) => R[u * 3] * R[v * 3] * e[0] + R[u * 3 + 1] * R[v * 3 + 1] * e[1] + R[u * 3 + 2] * R[v * 3 + 2] * e[2];
        cov.set([m(0, 0), -m(0, 1), -m(0, 2), m(1, 1), m(1, 2), m(2, 2)], i * 6); p[i * 3 + 1] *= -1; p[i * 3 + 2] *= -1;
    }
    return { n, p, a, c, cov };
}

function turn(S, angle) {
    const C = Math.cos(angle), D = Math.sin(angle), { p, cov } = S;
    for (let i = 0; i < S.n; i++) {
        const x = p[i * 3], z = p[i * 3 + 2]; p[i * 3] = C * x - D * z; p[i * 3 + 2] = D * x + C * z;
        const [xx, xy, xz, yy, yz, zz] = cov.subarray(i * 6, i * 6 + 6); cov.set([C * C * xx - 2 * C * D * xz + D * D * zz, C * xy - D * yz, C * D * (xx - zz) + (C * C - D * D) * xz, yy, D * xy + C * yz, D * D * xx + 2 * C * D * xz + C * C * zz], i * 6);
    }
}

export function toGame(S, metres = 50) {
    const ys = new Float64Array(400), { p, a } = S; let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < S.n; i++) { lo = Math.min(lo, p[i * 3 + 1]); hi = Math.max(hi, p[i * 3 + 1]); }
    for (let i = 0; i < S.n; i++) if (a[i] > 0.4) ys[Math.min(399, Math.floor((p[i * 3 + 1] - lo) / (hi - lo) * 400))]++;
    const at = ys.indexOf(Math.max(...ys)), ground = lo + (at + 0.5) / 400 * (hi - lo), near = []; for (let i = 0; i < S.n; i += 3) if (a[i] > 0.4 && Math.abs(p[i * 3 + 1] - ground) < 0.012) near.push([p[i * 3], p[i * 3 + 2]]);
    const span = angle => { const C = Math.cos(angle), D = Math.sin(angle), u = near.map(([x, z]) => C * x - D * z), v = near.map(([x, z]) => D * x + C * z); return (quantile(u, 0.996) - quantile(u, 0.004)) * (quantile(v, 0.996) - quantile(v, 0.004)); };
    let best = 0, area = span(0) * 0.985; for (let d = -44; d <= 45; d += 1) { const v = span(d * Math.PI / 180); if (v < area) { area = v; best = d; } }
    if (best) turn(S, best * Math.PI / 180);
    const xs = [], zs = []; for (let i = 0; i < S.n; i += 2) if (a[i] > 0.4 && Math.abs(p[i * 3 + 1] - ground) < 0.012) { xs.push(p[i * 3]); zs.push(p[i * 3 + 2]); }
    const ax = [], az = []; for (let i = 0; i < S.n; i += 5) if (a[i] > 0.4) { ax.push(p[i * 3]); az.push(p[i * 3 + 2]); }
    const x0 = Math.min(quantile(xs, 0.002), quantile(ax, 0.004)), x1 = Math.max(quantile(xs, 0.998), quantile(ax, 0.996)), z0 = Math.min(quantile(zs, 0.002), quantile(az, 0.004)), z1 = Math.max(quantile(zs, 0.998), quantile(az, 0.996)), k = metres / Math.max(x1 - x0, z1 - z0), W = Math.floor((x1 - x0) * k / 2) * 2, D = Math.floor((z1 - z0) * k / 2) * 2, ox = ((x1 - x0) * k - W) / 2, oz = ((z1 - z0) * k - D) / 2;
    for (let i = 0; i < S.n; i++) { p[i * 3] = (p[i * 3] - x0) * k - ox; p[i * 3 + 1] = (p[i * 3 + 1] - ground) * k; p[i * 3 + 2] = (p[i * 3 + 2] - z0) * k - oz; } for (let i = 0; i < S.cov.length; i++) S.cov[i] *= k * k;
    return Object.assign(S, { width: W, depth: D, turned: best, scale: k });
}

export function pick(S, test) { const out = []; for (let i = 0; i < S.n; i++) if (S.a[i] > 0.04 && test(S.p[i * 3], S.p[i * 3 + 1], S.p[i * 3 + 2])) out.push(i); return Int32Array.from(out); }

export function view(S, ids, { u, v, to, res, box }) {
    const { p, a, c, cov } = S, dot = (e, i) => e[0] * p[i * 3] + e[1] * p[i * 3 + 1] + e[2] * p[i * 3 + 2], quad = (e, f, i) => { const m = i * 6; return e[0] * (f[0] * cov[m] + f[1] * cov[m + 1] + f[2] * cov[m + 2]) + e[1] * (f[0] * cov[m + 1] + f[1] * cov[m + 3] + f[2] * cov[m + 4]) + e[2] * (f[0] * cov[m + 2] + f[1] * cov[m + 4] + f[2] * cov[m + 5]); };
    const [u0, v0, u1, v1] = box, W = Math.max(2, Math.ceil((u1 - u0) * res)), H = Math.max(2, Math.ceil((v1 - v0) * res)), rgb = new Float32Array(W * H * 3), alpha = new Float32Array(W * H), depth = new Float32Array(W * H), key = Float32Array.from(ids, i => dot(to, i)), order = Uint32Array.from(ids.keys()).sort((m, n) => key[m] - key[n]);
    for (const k of order) {
        const i = ids[k], A = quad(u, u, i) * res * res + 0.12, B = quad(u, v, i) * res * res, E = quad(v, v, i) * res * res + 0.12, det = A * E - B * B; if (det < 1e-9) continue;
        const x = (dot(u, i) - u0) * res - 0.5, y = (dot(v, i) - v0) * res - 0.5, ru = 3 * Math.sqrt(A), rv = 3 * Math.sqrt(E); if (ru > 90 || rv > 90) continue; const ia = E / det, ib = -B / det, ie = A / det;
        const x0 = Math.max(0, Math.ceil(x - ru)), x1 = Math.min(W - 1, Math.floor(x + ru)), y0 = Math.max(0, Math.ceil(y - rv)), y1 = Math.min(H - 1, Math.floor(y + rv)), r = c[i * 3], g = c[i * 3 + 1], b = c[i * 3 + 2];
        for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) { const dx = xx - x, dy = yy - y, q = ia * dx * dx + 2 * ib * dx * dy + ie * dy * dy; if (q > 9) continue; const w = a[i] * Math.exp(-0.5 * q), o = yy * W + xx, l = 1 - w; rgb[o * 3] = rgb[o * 3] * l + w * r; rgb[o * 3 + 1] = rgb[o * 3 + 1] * l + w * g; rgb[o * 3 + 2] = rgb[o * 3 + 2] * l + w * b; alpha[o] = alpha[o] * l + w; depth[o] = depth[o] * l + w * key[k]; }
    }
    for (let o = 0; o < W * H; o++) if (alpha[o] > 0.02) { for (let k = 0; k < 3; k++) rgb[o * 3 + k] /= alpha[o]; depth[o] /= alpha[o]; }
    return { W, H, rgb, alpha, depth, res, u0, v0 };
}

export function nearest(ok, W, H) {
    const from = new Int32Array(W * H).fill(-1), dist = new Float32Array(W * H).fill(1e9), at = (x, y, dx, dy) => { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) return; const f = from[Y * W + X]; if (f < 0) return; const d = Math.hypot(x - f % W, y - Math.floor(f / W)), o = y * W + x; if (d < dist[o]) { dist[o] = d; from[o] = f; } };
    for (let i = 0; i < W * H; i++) if (ok[i]) { from[i] = i; dist[i] = 0; }
    for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) { at(x, y, -1, 0); at(x, y, -1, -1); at(x, y, 0, -1); at(x, y, 1, -1); } for (let x = W - 1; x >= 0; x--) at(x, y, 1, 0); }
    for (let y = H - 1; y >= 0; y--) { for (let x = W - 1; x >= 0; x--) { at(x, y, 1, 0); at(x, y, 1, 1); at(x, y, 0, 1); at(x, y, -1, 1); } for (let x = 0; x < W; x++) at(x, y, -1, 0); }
    return { from, dist };
}

export function filled(V, ok = Uint8Array.from(V.alpha, a => +(a > 0.5))) {
    const { from, dist } = nearest(ok, V.W, V.H), rgb = new Float32Array(V.rgb.length); for (let o = 0; o < from.length; o++) if (from[o] >= 0) for (let k = 0; k < 3; k++) rgb[o * 3 + k] = V.rgb[from[o] * 3 + k];
    return { ...V, rgb, far: dist };
}

export function look(V, u, v, out) {
    const x = Math.max(0, Math.min(V.W - 1.001, (u - V.u0) * V.res - 0.5)), y = Math.max(0, Math.min(V.H - 1.001, (v - V.v0) * V.res - 0.5)), i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, o = (j * V.W + i) * 3, d = V.W * 3;
    for (let k = 0; k < 3; k++) out[k] = (V.rgb[o + k] * (1 - fx) + V.rgb[o + 3 + k] * fx) * (1 - fy) + (V.rgb[o + d + k] * (1 - fx) + V.rgb[o + d + 3 + k] * fx) * fy;
    return V.far ? V.far[j * V.W + i] / V.res : 0;
}
