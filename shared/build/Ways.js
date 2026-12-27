import { OPENINGS, PROPS } from './Catalogue.js';
import { levelHeights, openingAnchor } from './Compile.js';
import * as G from './Geometry.js';

export const DOOR_CLEAR = 1.65, PANE_CLEAR = 1.3;
const LOCAL = { x: 0, y: 0, rot: 0 }, hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const zone = ([x, y], n, wide, pane) => { const v = pane ? Math.min(wide + 0.2, 2.4) / 2 : wide / 2 + 0.1, u = pane ? PANE_CLEAR : DOOR_CLEAR, a = Math.abs(n[0]), b = Math.abs(n[1]); return [x - u * a - v * b, y - u * b - v * a, x + u * a + v * b, y + u * b + v * a]; };
const isPane = kind => OPENINGS[kind]?.fill === 'glass', isWay = kind => isPane(kind) || ['door', 'open'].includes(OPENINGS[kind]?.fill);
export function ways(b, level) {
    const out = [];
    for (const o of b.openings || []) {
        if ((o.level || 0) !== level || !isWay(o.kind || 'window')) continue; const k = (b.blocks || []).find(q => q.id === o.block); if (!k) continue; const p = openingAnchor(LOCAL, k, o), w = o.w || OPENINGS[o.kind || 'window'].w; let n = null;
        if (k.shape === 'round') { const a = ((o.angle || 0) + (k.rot || 0)) * G.DEG; n = [Math.cos(a), Math.sin(a)]; } else if (k.shape === 'poly') { const i = (o.edge || 0) % k.points.length, a = k.points[i], c = k.points[(i + 1) % k.points.length], L = G.dist(a, c) || 1; n = [(c[1] - a[1]) / L, -(c[0] - a[0]) / L]; } else n = /[ew]/.test(o.side || 's') ? [1, 0] : [0, 1];
        out.push({ p, n, w, pane: isPane(o.kind || 'window'), kind: o.kind || 'window', id: o.id });
    }
    for (const q of b.walls || []) if ((q.level || 0) === level) {
        const L = q.path.slice(1).reduce((n, p, i) => n + G.dist(p, q.path[i]), 0);
        for (const o of q.openings || []) { if (!isWay(o.kind)) continue; let s = L * (o.at ?? 0.5), i = 0; while (i + 2 < q.path.length && s > G.dist(q.path[i], q.path[i + 1])) s -= G.dist(q.path[i], q.path[++i]); const a = q.path[i], c = q.path[i + 1], l = G.dist(a, c) || 1; out.push({ p: G.lerp(a, c, s / l), n: [(c[1] - a[1]) / l, -(c[0] - a[0]) / l], w: o.w || OPENINGS[o.kind].w, pane: isPane(o.kind), kind: o.kind, inner: true }); }
    }
    return out;
}
export const zones = (b, level) => ways(b, level).map(q => zone(q.p, q.n, q.w, q.pane));

const ringOf = p => { const [w, d] = PROPS[p.kind].size, k = p.scale || 1, a = (p.yaw || 0) * G.DEG, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), u = (w * c + d * s) / 2 * k, v = (w * s + d * c) / 2 * k; return [p.x - u, p.y - v, p.x + u, p.y + v]; };
export function fronts(map, heightAt) {
    const free = [];
    for (const b of map.buildings || []) { if (!b.blocks?.length) continue; const F = levelHeights(b); for (let l = 0; l < F.length - 1; l++) for (const q of ways(b, l)) { if (q.inner) continue; const p = G.place([q.p], b)[0], n = G.rotatePt(q.n, (b.rot || 0) * G.DEG); if ([1, -1].some(k => Math.abs(heightAt(p[0] + n[0] * k, p[1] + n[1] * k) - F[l]) < 1.3)) free.push({ z: zone(p, n, q.w, q.pane), shut: /roller|garage/.test(q.kind) }); } }
    return free;
}
export const inFront = (list, p) => !!PROPS[p.kind]?.mat && list.some(f => !f.shut && hit(ringOf(p), f.z));
export function clearOutside(map, heightAt, keep = () => false) {
    const free = fronts(map, heightAt);
    const before = map.props.length; map.props = map.props.filter(p => !PROPS[p.kind]?.mat || p.h > 1 || !free.some(f => hit(ringOf(p), f.z) && !keep(p, f))); return before - map.props.length;
}

export function stateOf(store, part) {
    if (part.broken) return 'open'; const a = part.line[0], b = part.line.at(-1), A = G.lerp(a[0], a[3], 0.5), B = G.lerp(b[1], b[2], 0.5), L = G.dist(A, B) || 1, u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], n = [-u[1], u[0]], floor = (part.opening?.h0 ?? part.h0) - (part.opening?.sill || 0) - 1, at = (t, k) => [Math.floor(A[0] + u[0] * t + n[0] * k), Math.floor(A[1] + u[1] * t + n[1] * k)];
    const line = (x, y) => (x + 0.5 - A[0]) * n[0] + (y + 0.5 - A[1]) * n[1], along = (x, y) => (x + 0.5 - A[0]) * u[0] + (y + 0.5 - A[1]) * u[1];
    let stood = false, ground = [0, 0];
    for (let t = 0.2; t < L; t += 0.4) for (const k of [0.5, -0.5, 1.1, -1.1]) { const [x, y] = at(t, k); if (x < 0 || y < 0 || x >= store.width || y >= store.depth) ground[k > 0 ? 0 : 1] = -99; for (const s of store.surfaces(x, y)) { ground[k > 0 ? 0 : 1]++; if (s.headroom < 2 || Math.abs(s.z - floor) > 0.7) continue; stood = true; const side = Math.sign(line(x, y)); for (const l of store.links(s)) { const e = line(l.x, l.y), w = (along(x, y) + along(l.x, l.y)) / 2; if (Math.sign(e) !== side && w > -0.6 && w < L + 0.6 && Math.abs(l.x - x) + Math.abs(l.y - y) <= 2 && (l.x === x || l.y === y || l.kind === 'walk')) return 'open'; } } }
    return stood ? (part.kind === 'window' && [0, 1].some(i => ground[i] === 0 && ![1.8, 2.6, 3.6].some(k => { const [x, y] = at(L / 2, i ? -k : k); return store.surfaces(x, y).length; })) ? 'void' : 'shut') : 'high';
}
export const wayParts = store => store.parts.filter(p => (p.kind === 'door' || p.kind === 'window') && /\/openings\//.test(p.ref || '') && p.line?.length);
export const shutWays = store => wayParts(store).filter(p => stateOf(store, p) === 'shut');
export const blockedWays = store => shutWays(store).map(p => `${p.ref}: nobody can get through this ${p.kind}`);

export function openWays(map, store) {
    let changed = 0;
    for (const p of shutWays(store)) {
        const [, id, list, ref] = p.ref.split('/'), b = map.buildings.find(q => q.id === id); if (!b || list !== 'openings') continue; const o = b.openings.find(q => q.id === ref); if (!o) continue; const l = o.level || 0, q = ways(b, l).find(w => w.id === o.id), z = q && zone(q.p, q.n, q.w + 0.6, q.pane), F = levelHeights(b);
        const stuff = (b.props || []).filter(k => !k.main && PROPS[k.kind]?.mat && Math.abs((k.h ?? F[k.level || 0]) - F[l]) < 0.6 && z && hit(ringOf(k), z)), frame = q && zone(G.place([q.p], b)[0], G.rotatePt(q.n, (b.rot || 0) * G.DEG), q.w + 0.6, q.pane), yard = frame ? map.props.filter(k => !k.main && !(k.h > 1) && PROPS[k.kind]?.mat && hit(ringOf(k), frame)) : [];
        if (stuff.length) b.props = b.props.filter(k => !stuff.includes(k)); if (yard.length) map.props = map.props.filter(k => !yard.includes(k)); if (!stuff.length && !yard.length) b.openings = b.openings.filter(k => k !== o); changed++;
    }
    return changed;
}
