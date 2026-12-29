import { filled, pick, quantile, view } from './splat.mjs';

const RES = 8, CELL = 1 / RES, median = l => quantile(l, 0.5), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), luma = c => 0.21 * c[0] + 0.72 * c[1] + 0.07 * c[2];
export const mid = r => [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2], wide = r => r[2] - r[0], deep = r => r[3] - r[1];
export const overlap = (a, b, m = 0) => a[0] < b[2] + m && a[2] > b[0] - m && a[1] < b[3] + m && a[3] > b[1] - m;

function grow(m, W, H, r) { let a = m; for (const [dx, dy] of [[1, 0], [0, 1]]) { const o = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = -r; k <= r; k++) { const X = x + k * dx, Y = y + k * dy; if (X >= 0 && Y >= 0 && X < W && Y < H && a[Y * W + X]) { o[y * W + x] = 1; break; } } a = o; } return a; }
const flip = m => Uint8Array.from(m, v => +!v), close = (m, W, H, r) => flip(grow(flip(grow(m, W, H, r)), W, H, r));
function blobs(m, W, H, least = 1) {
    const seen = new Uint8Array(W * H), out = [];
    for (let s = 0; s < W * H; s++) if (m[s] && !seen[s]) { const list = [s]; seen[s] = 1; for (let k = 0; k < list.length; k++) { const o = list[k], x = o % W, y = Math.floor(o / W); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy, q = Y * W + X; if (X >= 0 && Y >= 0 && X < W && Y < H && m[q] && !seen[q]) { seen[q] = 1; list.push(q); } } } if (list.length >= least) out.push(list); }
    return out;
}
const rectOf = (list, W, q = 0) => { const x = list.map(o => (o % W + 0.5) * CELL), y = list.map(o => (Math.floor(o / W) + 0.5) * CELL); return [quantile(x, q) - CELL / 2, quantile(y, q) - CELL / 2, quantile(x, 1 - q) + CELL / 2, quantile(y, 1 - q) + CELL / 2]; };
function snug(list, W) {
    const P = list.map(o => [(o % W + 0.5) * CELL, (Math.floor(o / W) + 0.5) * CELL]); let best = null;
    for (let d = 0; d < 90; d += 3) { const a = d * Math.PI / 180, C = Math.cos(a), S = Math.sin(a), u = P.map(([x, y]) => C * x + S * y), v = P.map(([x, y]) => -S * x + C * y), u0 = quantile(u, 0.01), u1 = quantile(u, 0.99), v0 = quantile(v, 0.01), v1 = quantile(v, 0.99), w = u1 - u0 + CELL, h = v1 - v0 + CELL, s = w * h * (d ? 1 : 0.93); if (!best || s < best.s) best = { s, a, w, h, cu: (u0 + u1) / 2, cv: (v0 + v1) / 2 }; }
    let { a, w, h, cu, cv } = best; const at = [Math.cos(a) * cu - Math.sin(a) * cv, Math.sin(a) * cu + Math.cos(a) * cv]; if (h > w) { [w, h] = [h, w]; a += Math.PI / 2; } if (a > Math.PI / 2 + 0.01) a -= Math.PI; return { at, w, d: h, angle: a };
}
function parts(list, W, deepest = 3) {
    const s = snug(list, W), size = s.w * s.d, fill = list.length * CELL * CELL / size; if (!deepest || fill > 0.62 || s.w < 2.6 || list.length < 24) return [list];
    const r = rectOf(list, W), area = l => { const q = rectOf(l, W, 0.01); return Math.min((q[2] - q[0]) * (q[3] - q[1]), l.length > 12 ? (t => t.w * t.d)(snug(l, W)) : 1e9); }; let best = null;
    for (const axis of [0, 1]) for (let c = r[axis] + 0.6; c < r[axis + 2] - 0.5; c += 0.375) { const a = [], b = []; for (const o of list) (((axis ? Math.floor(o / W) : o % W) + 0.5) * CELL < c ? a : b).push(o); if (a.length < 6 || b.length < 6) continue; const v = area(a) + area(b); if (!best || v < best.v) best = { v, a, b }; }
    return best && best.v < size * 0.78 ? [...parts(best.a, W, deepest - 1), ...parts(best.b, W, deepest - 1)] : [list];
}
function wings(list, W, H) {
    const step = 4, w = Math.ceil(W / step), h = Math.ceil(H / step), sum = new Uint8Array(w * h), out = []; for (const o of list) sum[Math.floor(Math.floor(o / W) / step) * w + Math.floor(o % W / step)]++; const m = Uint8Array.from(sum, v => +(v >= step * step * 0.6)), size = step * CELL, least = Math.round(3.4 / size);
    for (let turn = 0; turn < 6; turn++) {
        const up = new Int16Array(w); let best = null; for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) up[x] = m[y * w + x] ? up[x] + 1 : 0; for (let x = 0; x < w; x++) { let low = up[x]; for (let e = x; e < w && up[e]; e++) { low = Math.min(low, up[e]); const a = (e - x + 1) * low; if (e - x + 1 >= least && low >= least && (!best || a > best.a)) best = { a, x0: x, x1: e + 1, y0: y - low + 1, y1: y + 1 }; } } }
        if (!best || best.a * size * size < 14) break; for (let y = best.y0; y < best.y1; y++) for (let x = best.x0; x < best.x1; x++) m[y * w + x] = 0; out.push([best.x0 * size, best.y0 * size, best.x1 * size, best.y1 * size]);
    }
    return out;
}
const inset = (r, m) => [r[0] + m, r[1] + m, r[2] - m, r[3] - m];
const cells = (r, W, H) => { const out = []; for (let y = Math.max(0, Math.round(r[1] * RES)); y < Math.min(H, Math.round(r[3] * RES)); y++) for (let x = Math.max(0, Math.round(r[0] * RES)); x < Math.min(W, Math.round(r[2] * RES)); x++) out.push(y * W + x); return out; };
const colourOf = (T, list) => [0, 1, 2].map(k => median(list.map(o => T.rgb[o * 3 + k])));

export const SIDES = { n: { u: [1, 0, 0], to: [0, 0, -1] }, s: { u: [1, 0, 0], to: [0, 0, 1] }, w: { u: [0, 0, 1], to: [-1, 0, 0] }, e: { u: [0, 0, 1], to: [1, 0, 0] } };
export function wallView(S, r, side, top, { res = 20, inner = false, back = Math.min(2.6, 0.32 * Math.min(wide(r), deep(r))), out = 0.35 } = {}) {
    const flat = side === 'n' || side === 's', line = { n: r[1], s: r[3], w: r[0], e: r[2] }[side], outward = side === 'n' || side === 'w' ? -1 : 1, lo = flat ? r[0] : r[1], hi = flat ? r[2] : r[3], { u, to } = SIDES[side];
    const ids = pick(S, (x, y, z) => { const a = flat ? x : z, d = ((flat ? z : x) - line) * outward; return a > lo - 0.3 && a < hi + 0.3 && y > 0.06 && y < top && d < out && d > -back; });
    return view(S, ids, { u, v: [0, 1, 0], to: inner ? to.map(v => -v) : to, res, box: [lo, 0, hi, top] });
}

function openings(S, r, side, eaves, storeys, open, most = 1.02) {
    const V = wallView(S, r, side, eaves, open ? { back: 1.2, out: 0.3 } : {}), { W, H } = V, F = filled(V), mask = new Uint8Array(W * H), low = Math.round(0.35 * V.res), body = [];
    if (open) { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) mask[y * W + x] = +(V.alpha[y * W + x] < 0.45); } else {
        for (let y = low; y < H; y++) for (let x = 0; x < W; x += 2) body.push(y * W + x); const m = colourOf(F, body), M = m.map(v => Math.cbrt(v)), far = o => Math.hypot(...M.map((v, k) => Math.cbrt(F.rgb[o * 3 + k]) - v)), all = body.map(far), limit = Math.max(0.085, quantile(all, 0.5) * 2.4, quantile(all, 0.96) * 0.42);
        for (let y = low; y < H; y++) for (let x = 0; x < W; x++) mask[y * W + x] = +(far(y * W + x) > limit);
    }
    const k = close(mask, W, H, 3), tidy = flip(grow(flip(k), W, H, 3)), wide2 = grow(tidy, W, H, 3), L = W / V.res, out = [], storey = eaves / storeys;
    for (const list of blobs(wide2, W, H, 60)) {
        const x = list.map(o => o % W), y = list.map(o => Math.floor(o / W)), a = Math.min(...x) / V.res, b = (Math.max(...x) + 1) / V.res, y0 = Math.min(...y) / V.res, y1 = (Math.max(...y) + 1) / V.res, w = b - a, h = y1 - y0, fill = list.length / (w * h * V.res * V.res); if (process.env.SPLAT_DEBUG) console.log('   patch', side, (a / L).toFixed(2), y0.toFixed(1), y1.toFixed(1), 'w', w.toFixed(1), 'fill', fill.toFixed(2));
        if (w < 0.55 || h < 0.7 || w > 4.2 || h > storey * most || fill < 0.55 || a < 0.15 || b > L - 0.15) continue; const level = clamp(Math.floor((y0 + y1) / 2 / storey), 0, storeys - 1), base = y0 - level * storey;
        out.push({ side, at: (a + b) / 2 / L, w: w / L, y0, y1, level, door: level === 0 && base < 0.5 && h > 1.2, wall: L });
    }
    return out;
}

export function readLayout(S, { storey = 3.2, log = () => {} } = {}) {
    const all = pick(S, () => true), T = view(S, all, { u: [1, 0, 0], v: [0, 0, 1], to: [0, 1, 0], res: RES, box: [0, 0, S.width, S.depth] }), { W, H } = T, high = Float32Array.from(T.depth, (v, i) => (T.alpha[i] > 0.4 ? v : 0)), band = new Uint8Array(W * H);
    for (const i of all) { const x = Math.floor(S.p[i * 3] * RES), y = S.p[i * 3 + 1], z = Math.floor(S.p[i * 3 + 2] * RES); if (S.a[i] > 0.3 && y > 0.55 && y < 1.9 && x >= 0 && z >= 0 && x < W && z < H) band[z * W + x] = 1; }
    const ring = close(band, W, H, 2), used = new Uint8Array(W * H), site = { width: S.width, depth: S.depth, buildings: [], canopies: [], trees: [], objects: [], fences: [], posts: [] }, claim = (r, m = 0.3) => { for (const o of cells(inset(r, -m), W, H)) used[o] = 1; };
    const hedge = (r, side) => { const flat = side === 'n' || side === 's', L = flat ? wide(r) : deep(r), n = Math.max(4, Math.round(L / 0.25)), line = { n: r[1], s: r[3], w: r[0], e: r[2] }[side], q = side === 'n' || side === 'w' ? 1 : -1; let hit = 0; for (let i = 0; i < n; i++) { const a = (flat ? r[0] : r[1]) + (i + 0.5) / n * L; let ok = false; for (let d = -0.4; d <= 0.8 && !ok; d += CELL) { const [x, y] = flat ? [a, line + d * q] : [line + d * q, a], X = Math.floor(x * RES), Y = Math.floor(y * RES); ok = X >= 0 && Y >= 0 && X < W && Y < H && !!ring[Y * W + X]; } hit += ok; } return hit / n; };
    const tall = close(Uint8Array.from(high, v => +(v > 2.25)), W, H, 3); let list = blobs(tall, W, H, 6).map(l => ({ l, r: rectOf(l, W, 0.004) })).sort((a, b) => wide(b.r) * deep(b.r) - wide(a.r) * deep(a.r));
    const tallOnly = l => { const m = new Uint8Array(W * H); for (const o of l) m[o] = 1; return flip(grow(flip(m), W, H, 7)).reduce((n, v) => n + v, 0) * CELL * CELL; };
    for (const q of list) q.mass = tallOnly(q.l);
    for (let i = 0; i < list.length; i++) for (let j = list.length - 1; j > i; j--) { const a = list[i].r, b = list[j].r, m = mid(b); if (list[i].mass < 8 && wide(a) > 5 && deep(a) > 5 && m[0] > a[0] && m[0] < a[2] && m[1] > a[1] && m[1] < a[3]) { list[i].l.push(...list[j].l); list[i].r = rectOf(list[i].l, W, 0.004); list.splice(j, 1); } }
    const gable = (w, r, top) => {
        const rim = side => { const k = 0.35, q = { n: [w[0], w[1], w[2], w[1] + k], s: [w[0], w[3] - k, w[2], w[3]], w: [w[0], w[1], w[0] + k, w[3]], e: [w[2] - k, w[1], w[2], w[3]] }[side]; return cells(q, W, H).map(o => high[o]).filter(v => v > 1); }, e = Object.fromEntries('nesw'.split('').map(s => { const v = rim(s); return [s, v.length ? quantile(v, 0.3) : top]; })), core = cells(inset(w, 0.3), W, H).map(o => high[o]), ridge = quantile(core, 0.93), alongX = (e.n + e.s) / 2 <= (e.w + e.e) / 2, eaves = Math.max(1.8, Math.min(alongX ? Math.min(e.n, e.s) : Math.min(e.w, e.e), ridge));
        return { r: w, roofed: r, eaves, ridge, pitched: ridge - eaves > 0.9, along: alongX ? 'x' : 'y', colour: colourOf(T, cells(inset(w, 0.4), W, H)) };
    };
    const inward = (r, side, beside) => { if (beside) return 0; const flat = side === 'n' || side === 's', line = { n: r[1], s: r[3], w: r[0], e: r[2] }[side], q = side === 'n' || side === 'w' ? 1 : -1, L = flat ? wide(r) : deep(r), n = Math.round(L / 0.25), hit = d => { let k = 0; for (let i = 0; i < n; i++) { const a = (flat ? r[0] : r[1]) + (i + 0.5) / n * L, [x, y] = flat ? [a, line + d * q] : [line + d * q, a], X = Math.floor(x * RES), Y = Math.floor(y * RES); k += X >= 0 && Y >= 0 && X < W && Y < H && !!band[Y * W + X]; } return k / n; }, all = []; for (let d = -0.375; d <= 2; d += CELL) all.push([d, hit(d)]); const best = Math.max(...all.map(v => v[1])); return best < 0.25 ? 0 : all.find(v => v[1] > best * 0.7)[0]; };
    for (const { l, r, mass } of list) {
        const area = l.length * CELL * CELL, foot = l.filter(o => ring[o]).length * CELL * CELL, hs = l.map(o => high[o]).filter(v => v > 0.4), top = quantile(hs, 0.95), rough = median(l.filter(o => o % W && o % W < W - 1).map(o => Math.abs(high[o + 1] - 2 * high[o] + high[o - 1]))), full = area / (wide(r) * deep(r));
        const feet = l.filter(o => ring[o]), rows = (a, b, f) => { const n = Math.max(1, Math.round((b - a) * RES)), c = new Float32Array(n); for (const o of feet) { const k = Math.floor(f(o) - a * RES); if (k >= 0 && k < n) c[k]++; } return c; }, edge = (c, a) => { const lim = quantile(c, 0.98) * 0.4; let i = 0, j = c.length - 1; while (i < j && c[i] < lim) i++; while (j > i && c[j] < lim) j--; return [a + i * CELL, a + (j + 1) * CELL]; };
        let w = r; if (feet.length > 40) { const q = rectOf(feet, W, 0.01), ex = edge(rows(q[0], q[2], o => o % W), q[0]), ez = edge(rows(q[1], q[3], o => Math.floor(o / W)), q[1]); w = [ex[0], ez[0], ex[1], ez[1]]; }
        const sound = wide(w) > 3 && deep(w) > 3, walls = Object.fromEntries('nesw'.split('').map(s => [s, hedge(sound ? w : r, s)])), around = (walls.n + walls.e + walls.s + walls.w) / 4, inside = cells(inset(r, 1.1), W, H), floor = inside.length ? median(inside.map(o => high[o])) : 9, big = Math.min(wide(r), deep(r)); log(`tall ${r.map(v => v.toFixed(1))} area ${area.toFixed(1)} foot ${foot.toFixed(1)} top ${top.toFixed(1)} rough ${rough.toFixed(2)} full ${full.toFixed(2)} walls ${around.toFixed(2)} inside ${floor.toFixed(1)}`);
        const at = mid(r), colour = colourOf(T, l);
        if (mass > 18 && full < 0.8) {
            const roofs = wings(l, W, H), touch = (a, b) => overlap(a, b, 0.7), parts = roofs.map((q, i) => { const hit = side => { const [cx, cy] = mid(q), p = { n: [cx, q[1] - 0.8], s: [cx, q[3] + 0.8], w: [q[0] - 0.8, cy], e: [q[2] + 0.8, cy] }[side]; return roofs.some((o, j) => j !== i && p[0] > o[0] && p[0] < o[2] && p[1] > o[1] && p[1] < o[3]); }, [n, e, s2, w2] = 'nesw'.split('').map(side => inward(q, side, hit(side))), g = gable([q[0] + w2, q[1] + n, q[2] - e, q[3] - s2], q, top); return g; }), groups = [];
            parts.forEach((p, i) => parts.forEach((q, j) => { if (i === j) return; const over = (a, b, k) => Math.min(a[k + 2], b[k + 2]) - Math.max(a[k], b[k]); for (const k of [0, 1]) if (over(p.r, q.r, 1 - k) > 2 && q.r[k] - p.r[k + 2] > -0.6 && q.r[k] - p.r[k + 2] < 2.4) { const cut = Math.round((q.r[k] + p.r[k + 2]) / 2); p.r[k + 2] = cut; q.r[k] = cut; } }));
            parts.forEach((p, i) => { const own = groups.filter(g => g.some(j => touch(roofs[i], roofs[j]) && Math.abs(parts[j].eaves - p.eaves) < 1.3)); const next = [i, ...own.flat()]; for (const g of own) groups.splice(groups.indexOf(g), 1); groups.push(next); });
            for (const g of groups) { const list2 = g.map(i => parts[i]), box = [Math.min(...list2.map(p => p.r[0])), Math.min(...list2.map(p => p.r[1])), Math.max(...list2.map(p => p.r[2])), Math.max(...list2.map(p => p.r[3]))], legs = g.reduce((n, i) => n + 'nesw'.split('').reduce((m2, side) => m2 + hedge(parts[i].r, side), 0) / 4, 0) / g.length; if (legs < 0.2) { const q = roofs[g[0]]; site.canopies.push({ r: q, h: parts[g[0]].ridge, colour: parts[g[0]].colour, under: [] }); continue; } const eaves = median(list2.map(p => p.eaves)); site.buildings.push({ kind: 'house', r: box, parts: list2, colour: list2[0].colour, eaves, storeys: clamp(Math.round(eaves * 1.15 / storey), 1, 2), chimney: null }); }
            for (const q of roofs) claim(q, 0.45); continue;
        }
        if (mass < 18 && big >= 4 && floor < 1.3 && around > 0.4 && wide(r) * deep(r) > 20) { site.buildings.push({ kind: 'ruin', r, colour, eaves: median(hs), storeys: 1, walls }); claim(r); continue; }
        if (area < 1 && foot < 0.8) { site.posts.push({ at, h: top, colour }); claim(r); continue; }
        if (rough > 0.12 && (foot < area * 0.3 || full < 0.62) || full < 0.45 && foot < 2) { const trunk = l.filter(o => band[o]); site.trees.push({ at: trunk.length ? mid(rectOf(trunk, W, 0.1)) : at, h: top, w: Math.max(wide(r), deep(r)), green: colour[1] > colour[0] * 1.08 && colour[1] > colour[2] * 1.05, dark: luma(colour) < 0.06, colour }); claim(r, 0.1); continue; }
        if (big >= 2.4 && area > 8 && (around < 0.42 || !sound) && foot < area * 0.4) { const legs = blobs(Uint8Array.from(ring, (v, o) => +(v && used[o] === 0 && o % W * CELL > r[0] && o % W * CELL < r[2] && o / W * CELL > r[1] && o / W * CELL < r[3])), W, H, 3).map(q => ({ at: mid(rectOf(q, W)), size: q.length * CELL * CELL })); site.canopies.push({ r, h: median(hs), colour, under: legs.filter(q => q.size > 0.25 && q.size < 4) }); claim(r); continue; }
        if (big >= 4 && area > 24 && around > 0.45 && sound && full > 0.8) {
            const g = gable(w, r, top), { ridge, eaves } = g; if (area < 40 && !g.pitched && 'nesw'.split('').reduce((n, side) => n + openings(S, w, side, eaves, 1, false).length, 0) < 3) continue;
            const stack = blobs(Uint8Array.from(high, (v, o) => +(v > ridge + 0.45 && o % W * CELL > w[0] && o % W * CELL < w[2] && o / W * CELL > w[1] && o / W * CELL < w[3])), W, H, 3).map(q => ({ q, r: rectOf(q, W) })).filter(q => wide(q.r) < 1.8 && deep(q.r) < 1.8).sort((a, b) => b.q.length - a.q.length)[0];
            site.buildings.push({ kind: 'house', ...g, colour, storeys: clamp(Math.round(eaves * 1.15 / storey), 1, 2), chimney: stack ? { at: mid(stack.r), h: quantile(stack.q.map(o => high[o]), 0.9) } : null }); claim(r); continue;
        }
        list.rest = [...(list.rest || []), l];
    }
    const lowMask = Uint8Array.from(high, (v, o) => +(v > 0.42 && !used[o])), small = blobs(close(lowMask, W, H, 1), W, H, 4).flatMap(l => parts(l, W));
    for (let l of small) {
        const peak = quantile(l.map(o => high[o]), 0.9), solid = l.filter(o => high[o] > peak * 0.5); if (peak > 1.5 && solid.length > 40 && solid.length < l.length * 0.8) { const m = new Uint8Array(W * H); for (const o of solid) m[o] = 1; l = blobs(m, W, H, 4).sort((a, b) => b.length - a.length)[0]; }
        const s = snug(l, W), area = l.length * CELL * CELL, hs = l.map(o => high[o]).filter(v => v > 0.35); if (!hs.length) continue; const h = quantile(hs, 0.93), fill = area / (s.w * s.d), spread = quantile(hs, 0.85) - quantile(hs, 0.2), colour = colourOf(T, l), foot = l.filter(o => ring[o]).length / l.length;
        if (foot < 0.5 && site.trees.some(t => Math.hypot(t.at[0] - s.at[0], t.at[1] - s.at[1]) < t.w / 2 + 0.8)) continue; const rim2 = Math.min(s.at[0], s.at[1], S.width - s.at[0], S.depth - s.at[1]), o = { ...s, h, fill, spread, colour, cells: l.length }; if (Math.min(s.w, s.d) < 0.62 && s.w < 1.1) { site.posts.push({ at: s.at, h, colour }); continue; }
        if (rim2 < 1.8 && s.w > 3 && (s.d < 0.75 || fill < 0.5)) { site.fences.push({ ...o, line: true }); continue; }
        if (h > 2.4 && foot < 0.3 && area > 1.5) { site.trees.push({ at: s.at, h, w: s.w, green: colour[1] > colour[0] * 1.08, dark: luma(colour) < 0.06, colour }); continue; }
        if (h < 0.55 && area < 0.6 || fill < 0.42 || h < 0.5 && fill < 0.5) continue; const bumps = l.filter(q => q % W && q % W < W - 1 && high[q] > 0.3).map(q => Math.abs(high[q + 1] - 2 * high[q] + high[q - 1])); o.rough = bumps.length ? quantile(bumps, 0.6) : 0;
        const ratio = s.w / s.d; const leafy = colour[1] > colour[2] * 1.8 && o.rough > 0.14 || colour[1] > colour[0] * 1.05 && colour[1] > colour[2] * 1.4 && o.rough > 0.045; if (h < 0.62 && fill < 0.7) continue; o.kind = leafy && Math.max(s.w, s.d) < 5 && ratio < 2.4 ? 'bush' : ratio > 2.8 && s.d < 1.75 && h < 2 ? 'wall' : s.w > 4 && s.w < 10 && s.d > 1.3 && s.d < 3.6 && ratio > 1.6 && h > 1.05 && fill > 0.72 ? spread < 0.22 && h > 1.7 && fill > 0.85 && s.w > 4.4 ? 'container' : h < 2.35 && spread >= 0.22 ? 'car' : h >= 2.35 && s.w > 4.4 ? 'truck' : 'stack' : h > 1.35 && Math.min(s.w, s.d) > 1 ? 'stack' : Math.max(s.w, s.d) < 1.5 ? 'drum' : 'heap'; site.objects.push(o);
    }
    for (const side of 'nesw') { const flat = side === 'n' || side === 's', edge = { n: 0, s: S.depth, w: 0, e: S.width }[side], line = site.posts.filter(p => p.h < 2.2 && Math.abs((flat ? p.at[1] : p.at[0]) - edge) < 3).sort((a, b) => (flat ? a.at[0] - b.at[0] : a.at[1] - b.at[1])); if (line.length < 4) continue; const off = median(line.map(p => (flat ? p.at[1] : p.at[0]))); let run = []; const close2 = () => { if (run.length > 1) site.fences.push({ side, off, from: run[0], to: run.at(-1), h: 1.2 }); run = []; }; for (const p of line) { const a = flat ? p.at[0] : p.at[1]; if (run.length && a - run.at(-1) > 6.5) close2(); run.push(a); p.fence = true; } close2(); }
    site.posts = site.posts.filter(p => !p.fence && !site.trees.some(t => Math.hypot(t.at[0] - p.at[0], t.at[1] - p.at[1]) < Math.max(3, t.w)));
    for (const b of site.buildings) {
        if (b.parts?.length === 1) { Object.assign(b, b.parts[0]); b.parts = null; } b.parts ||= [b]; if (b.storeys > 1) { const seen = b.parts.flatMap(p => 'nesw'.split('').flatMap(side => openings(S, p.r, side, p.eaves, 1, false, 0.62).concat(openings(S, p.r, side, p.eaves, 2, false)).map(o => (o.y0 + o.y1) / 2 / p.eaves))); if (process.env.SPLAT_DEBUG) console.log('rows', b.eaves.toFixed(1), seen.map(v => v.toFixed(2)).join(' ')); if (seen.length && seen.filter(v => v > 0.66 && v < 0.86).length < seen.length * 0.25) b.storeys = 1; }
        for (const p of b.parts) { if (p !== b) Object.assign(p, { kind: b.kind, storeys: b.storeys }); p.openings = 'nesw'.split('').flatMap(side => openings(S, p.r, side, p.eaves, b.storeys, b.kind === 'ruin')); const flats = 'nesw'.split('').map(side => filled(wallView(S, p.r, side, p.eaves, { res: 8 }))); p.wall = [0, 1, 2].map(k => median(flats.flatMap(q => { const o = []; for (let i = Math.floor(q.W * q.H * 0.15); i < q.W * q.H; i += 3) o.push(q.rgb[i * 3 + k]); return o; }))); }
        const outside = (p, o) => { const q = p.r, x = q[0] + wide(q) * o.at, y = q[1] + deep(q) * o.at, [a, c] = { n: [x, q[1] - 0.8], s: [x, q[3] + 0.8], w: [q[0] - 0.8, y], e: [q[2] + 0.8, y] }[o.side]; return !b.parts.some(t => t !== p && a > t.r[0] && a < t.r[2] && c > t.r[1] && c < t.r[3]); };
        for (const p of b.parts) p.openings = p.openings.filter(o => outside(p, o)); if (b.parts.length > 1) { b.openings = b.parts.flatMap(p => p.openings); b.wall = b.parts[0].wall; }
    }
    const wet = Uint8Array.from(high, (v, o) => +(v < 0.5 && !used[o] && T.rgb[o * 3 + 2] > T.rgb[o * 3] * 1.9 && T.rgb[o * 3 + 1] > T.rgb[o * 3] * 1.5)); site.pools = blobs(wet, W, H, 500).map(l => ({ r: rectOf(l, W, 0.01), fill: l.length * CELL * CELL })).filter(p => wide(p.r) > 2.5 && deep(p.r) > 2.5 && p.fill / (wide(p.r) * deep(p.r)) > 0.7);
    const land = []; for (let o = 0; o < W * H; o += 7) if (high[o] < 0.3 && !used[o] && T.alpha[o] > 0.6) land.push(o); site.land = colourOf(T, land); const fits = site.buildings.map(b => (b.storeys * 3.2 + 0.4) / b.eaves); site.fit = fits.length ? median(fits) : 1; site.top = T; site.high = high; site.used = used; return site;
}
