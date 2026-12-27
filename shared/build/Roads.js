import * as G from './Geometry.js';
import { levelArea, openingAnchor } from './Compile.js';
import { ROOM_SETS } from './RoomSets.js';
import { OPENINGS, PROPS } from './Catalogue.js';

export const WHEELS = new Set(['sedan', 'pickup', 'truck', 'bus', 'police', 'van', 'suv', 'semi', 'wreck']);
const N = 2, HALF = 1.5, WET = /water|acid|(?<!s)oil|molten|spring|sewage/, R = v => Math.round(v * 100) / 100, snap = v => Math.round(v * 2) / 2;

export function groundGrid(map) {
    const W = map.width * N, D = map.depth * N, high = new Float32Array(W * D).fill(0.12), kind = new Array(W * D).fill(map.surface || 'paving'), way = new Uint8Array(W * D), cell = (x, y) => y * W + x;
    const cover = ([x0, y0, x1, y1], fn) => { for (let y = Math.max(0, Math.floor(y0 * N)); y < Math.min(D, Math.ceil(y1 * N)); y++) for (let x = Math.max(0, Math.floor(x0 * N)); x < Math.min(W, Math.ceil(x1 * N)); x++) fn(cell(x, y), x, y); };
    const boundsOf = a => { const p = a.flat(2); return [Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1]))]; };
    const fill = (a, fn) => { if (a.length) cover(boundsOf(a), (i, x, y) => { if (G.pointInArea(a, (x + 0.5) / N, (y + 0.5) / N)) fn(i, (x + 0.5) / N, (y + 0.5) / N); }); };
    const along = (r, k, fn) => { for (let i = 0; i + 1 < r.path.length; i++) { const [a, b] = [r.path[i], r.path[i + 1]], L = G.dist(a, b) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; cover([Math.min(a[0], b[0]) - k, Math.min(a[1], b[1]) - k, Math.max(a[0], b[0]) + k, Math.max(a[1], b[1]) + k], (c, x, y) => { const p = [(x + 0.5) / N - a[0], (y + 0.5) / N - a[1]], t = Math.max(0, Math.min(L, p[0] * u[0] + p[1] * u[1])); if (Math.hypot(p[0] - u[0] * t, p[1] - u[1] * t) <= k) fn(c); }); } };
    for (const r of map.roads || []) along(r, (r.width || 7) / 2 + (r.walk ?? 2), i => { kind[i] = 'paving'; high[i] = 0.12; });
    for (const g of map.ground || []) {
        const a = G.shapeArea(g), h = g.h ?? 0.12; let up = null;
        if (g.ramp && a.length) { const d = G.rotatePt([1, 0], (g.ramp.dir || 0) * G.DEG), v = a.flat(2).map(p => p[0] * d[0] + p[1] * d[1]), lo = Math.min(...v), hi = Math.max(...v); up = (x, y) => h + (g.ramp.to - h) * Math.max(0, Math.min(1, (x * d[0] + y * d[1] - lo) / (hi - lo))); }
        fill(a, (i, x, y) => { high[i] = up ? up(x, y) : h; kind[i] = g.surface || 'paving'; way[i] = g.lane || g.drive || g.surface === 'asphalt' ? 1 : 0; });
    }
    for (const r of map.roads || []) along(r, (r.width || 7) / 2, i => { kind[i] = r.surface || 'asphalt'; high[i] = 0; way[i] = 1; });
    return { N, W, D, high, kind, way, cell, cover, fill };
}
export function spread(far, W, D, step = 1 / N) {
    const q = Math.SQRT2 * step;
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let v = far[i]; if (x) v = Math.min(v, far[i - 1] + step); if (y) v = Math.min(v, far[i - W] + step, x ? far[i - W - 1] + q : 1e3, x + 1 < W ? far[i - W + 1] + q : 1e3); far[i] = v; }
    for (let y = D - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; let v = far[i]; if (x + 1 < W) v = Math.min(v, far[i + 1] + step); if (y + 1 < D) v = Math.min(v, far[i + W] + step, x + 1 < W ? far[i + W + 1] + q : 1e3, x ? far[i + W - 1] + q : 1e3); far[i] = v; }
    return far;
}
const placeOf = b => ({ x: b.x || 0, y: b.y || 0, rot: b.rot || 0 });
export const WIDE = 1.2, CLEAR = 1.3;
export function exits(map) {
    const { width: W, depth: D } = map, out = []; for (const g of map.ground || []) {
        if (!g.lane || (g.shape || 'box') !== 'box' || g.rot || g.ramp || Math.abs(g.h ?? 0.12) > 0.3) continue; const cx = g.x + g.w / 2, cy = g.y + g.d / 2, add = (a, b, width) => width >= 2.6 && out.push({ path: [a, b], width, walk: 0, curve: false, surface: g.surface || 'asphalt', h: g.h ?? 0.12, lane: g.id });
        if (g.x < 0.3) add([g.x + g.w, cy], [0, cy], g.d); if (g.x + g.w > W - 0.3) add([g.x, cy], [W, cy], g.d); if (g.y < 0.3) add([cx, g.y + g.d], [cx, 0], g.w); if (g.y + g.d > D - 0.3) add([cx, g.y], [cx, D], g.w);
    }
    return out;
}
function network(map) {
    const g = groundGrid(map), { W, D, high, kind, way, cell, cover, fill } = g, far = new Float32Array(W * D).fill(1e3), shut = i => { far[i] = 0; };
    for (let i = 0; i < W * D; i++) if (WET.test(kind[i])) shut(i);
    for (const v of map.voids || []) fill(G.shapeArea(v), shut);
    for (const s of map.steps || []) { const run = s.run || (s.h1 - s.h0) / 0.8, w = (s.width || 2) / 2 + 0.3; fill(G.area(G.place([[0, -w], [run, -w], [run, w], [0, w]], { x: s.x, y: s.y, rot: s.yaw || 0 })), shut); }
    for (const b of map.buildings || []) {
        if (b.buried || b.within) continue; if (b.blocks?.length && !b.structure) fill(levelArea(b, 0), shut);
        for (const q of b.walls || []) if (b.structure) for (let i = 0; i + 1 < q.path.length; i++) {
            const [c, e] = G.place([q.path[i], q.path[i + 1]], placeOf(b)), L = G.dist(c, e), n = Math.ceil(L * 3) || 1;
            for (let k = 0; k <= n; k++) { const t = k / n; if ((q.openings || []).some(o => /arch|breach|gate/.test(o.kind) && (o.w || 2) >= 2.2 && Math.abs((o.at ?? 0.5) - t) * L < (o.w || 2) / 2 + 0.2)) continue; const p = G.lerp(c, e, t); cover([p[0] - 0.2, p[1] - 0.2, p[0] + 0.2, p[1] + 0.2], shut); }
        }
        if (b.structure || !b.blocks?.length) for (const k of b.decks || []) fill(G.shapeArea(k, placeOf(b)), i => { const up = k.h - high[i]; if (up > 0.3 && up < 3.2) shut(i); });
    }
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) for (const [i, j] of [[1, 0], [0, 1]]) if (x + i < W && y + j < D && Math.abs(high[cell(x, y)] - high[cell(x + i, y + j)]) > 0.3) shut(high[cell(x, y)] < high[cell(x + i, y + j)] ? cell(x, y) : cell(x + i, y + j));
    spread(far, W, D); const wide = new Float32Array(W * D), tied = new Uint8Array(W * D), open = i => far[i] >= CLEAR;
    const measure = () => { for (let i = 0; i < W * D; i++) wide[i] = way[i] && far[i] > 0 ? 1e3 : 0; spread(wide, W, D); tied.fill(0); flood(); };
    const seeds = []; for (const r of [...(map.roads || []), ...exits(map)]) for (const [p, q] of [[r.path[0], r.path[1]], [r.path.at(-1), r.path.at(-2)]]) if (p[0] < 0.6 || p[1] < 0.6 || p[0] > map.width - 0.6 || p[1] > map.depth - 0.6) { const L = G.dist(p, q) || 1; for (let k = 0.3, n = 0; k < L && n < 6; k += 0.5) { const x = Math.floor((p[0] + (q[0] - p[0]) / L * k) * N), y = Math.floor((p[1] + (q[1] - p[1]) / L * k) * N); if (x >= 0 && y >= 0 && x < W && y < D) { seeds.push(cell(x, y)); n++; } } }
    const flood = () => { const queue = seeds.filter(i => wide[i] >= WIDE && !tied[i]); for (const i of queue) tied[i] = 1; while (queue.length) { const i = queue.pop(), x = i % W, y = (i - x) / W; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = x + a, v = y + b, j = cell(u, v); if (u >= 0 && v >= 0 && u < W && v < D && !tied[j] && wide[j] >= WIDE) { tied[j] = 1; queue.push(j); } } } };
    measure();
    return { ...g, far, wide, tied, open, measure };
}
function doors(map) {
    const out = []; for (const b of map.buildings || []) if (b.blocks?.length && !b.structure && !b.buried && !b.within) for (const o of b.openings || []) if (/roller|garage_door/.test(o.kind) && !(o.level > 0)) {
        const k = b.blocks.find(q => q.id === o.block), p = openingAnchor(b, k, o), n = G.rotatePt({ n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[o.side || 's'], (b.rot || 0) * G.DEG); out.push({ b, o, x: p[0] + n[0] * 2.2, y: p[1] + n[1] * 2.2, n, p, w: o.w || OPENINGS[o.kind]?.w || 3 });
    }
    return out;
}
export const carsIn = b => (b.props || []).some(p => WHEELS.has(p.kind)) || (b.rooms || []).some(r => r.set && (ROOM_SETS[r.set]?.scenes[r.scene] || []).some(p => WHEELS.has(p.kind)));
const near = (net, x, y, r = 1.3) => { let hit = false; net.cover([x - r, y - r, x + r, y + r], i => { if (net.tied[i]) hit = true; }); return hit; };
const sizeOf = p => { const [w, d] = PROPS[p.kind]?.size || [4.4, 1.9], a = (p.yaw || 0) * G.DEG, k = p.scale || 1; return { long: Math.max(w, d) * k, ring: G.place([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(q => [q[0] * k * 0.9, q[1] * k * 0.9]), { x: p.x, y: p.y, rot: p.yaw || 0 }), a }; };
const crosses = (b, r) => { const [x0, y0, x1, y1] = Array.isArray(b) ? b : [b.x0, b.y0, b.x1, b.y1]; return x0 < r[2] && r[0] < x1 && y0 < r[3] && r[1] < y1; };
const wheelsOn = (net, p) => { let all = 0, on = 0; net.fill(G.area(sizeOf(p).ring), i => { all++; if (net.way[i]) on++; }); return all ? on / all : 0; };
const parked = (net, p) => near(net, p.x, p.y) && wheelsOn(net, p) >= 0.6;
const apron = (net, d) => { const t = [-d.n[1], d.n[0]], w = Math.max(0, d.w / 2 - 0.5); let all = 0, on = 0; for (let k = 0.5; k < 2.3; k += 0.5) for (const m of [-w, 0, w]) { const x = Math.floor((d.p[0] + d.n[0] * k + t[0] * m) * N), y = Math.floor((d.p[1] + d.n[1] * k + t[1] * m) * N); if (x < 0 || y < 0 || x >= net.W || y >= net.D) continue; all++; if (net.way[net.cell(x, y)]) on++; } return all > 0 && on / all > 0.8; };
const served = (net, d) => near(net, d.x, d.y) && apron(net, d);
const lotsOf = map => (map.ground || []).filter(g => !g.drive && !g.ramp && !g.court && (g.lane || g.surface === 'asphalt') && G.shapeArea(g).length);
const lotTied = (net, g) => { let hit = false, some = false; net.fill(G.shapeArea(g), i => { if (net.wide[i] >= WIDE) some = true; if (net.tied[i]) hit = true; }); return hit || !some; };
export const empty = b => { b.props = (b.props || []).filter(p => !WHEELS.has(p.kind)); for (const r of b.rooms || []) if (r.set && (ROOM_SETS[r.set]?.scenes[r.scene] || []).some(p => WHEELS.has(p.kind))) { r.set = 'workshop'; r.scene = null; delete r.theme; } };
export function settle(map) {
    const net = network(map), instead = ['sandbags', 'crates', 'rubble', 'barrier'];
    for (const p of map.props) if (WHEELS.has(p.kind) && !(p.h > 1) && !parked(net, p)) { p.kind = instead[Math.abs(Math.round(p.x * 3 + p.y * 7)) % instead.length]; delete p.tint; delete p.scale; delete p.art; }
    for (const d of doors(map)) if (!served(net, d)) { d.o.kind = 'double_door'; delete d.o.w; delete d.o.h; }
    const list = doors(map); for (const b of map.buildings || []) if (carsIn(b) && !b.structure && b.blocks?.length && !list.some(d => d.b === b)) empty(b); for (const p of map.props) if (WHEELS.has(p.kind) && !(p.h > 1)) straight(map, p);
    return map;
}
export function stranded(map) {
    const net = network(map), out = map.props.filter(p => WHEELS.has(p.kind) && !(p.h > 1) && !parked(net, p)).map(p => `${p.kind} at ${p.x},${p.y} has no road out`), list = doors(map);
    for (const d of list) if (!served(net, d)) out.push(`${d.b.name}: garage door ${d.o.id || ''} has no driveway to a road`);
    for (const b of map.buildings || []) if (carsIn(b) && !b.structure && b.blocks?.length && !list.some(d => d.b === b)) out.push(`${b.name}: vehicles inside but no garage door`);
    for (const r of map.roads || []) { let hit = false; net.fill(G.area(G.place([[0, -0.6], [G.dist(r.path[0], r.path[1]), -0.6], [G.dist(r.path[0], r.path[1]), 0.6], [0, 0.6]], { x: r.path[0][0], y: r.path[0][1], rot: Math.atan2(r.path[1][1] - r.path[0][1], r.path[1][0] - r.path[0][0]) / G.DEG })), i => { if (net.tied[i]) hit = true; }); if (!hit) out.push(`road ${r.id || ''} joins no other road`); }
    for (const g of lotsOf(map)) if (!lotTied(net, g)) out.push(`${g.pad ? 'parking' : g.lane ? 'lane' : 'yard'} ${g.id || ''} at ${g.x},${g.y} has no way in`);
    return out;
}
function routes(net) {
    const { W, D, tied, open, far, way, wide } = net, best = new Float32Array(W * D * 4).fill(1e9), from = new Int32Array(W * D * 4).fill(-1); let size = 0, costs = new Float64Array(4096), states = new Int32Array(4096);
    const push = (c, s) => { if (size === costs.length) { const a = new Float64Array(size * 2), b = new Int32Array(size * 2); a.set(costs); b.set(states); costs = a; states = b; } let i = size++; while (i) { const p = (i - 1) >> 1; if (costs[p] <= c) break; costs[i] = costs[p]; states[i] = states[p]; i = p; } costs[i] = c; states[i] = s; };
    const pop = () => { const c = costs[--size], s = states[size]; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i, v = c; if (l < size && costs[l] < v) { m = l; v = costs[l]; } if (r < size && costs[r] < v) m = r; if (m === i) break; costs[i] = costs[m]; states[i] = states[m]; i = m; } costs[i] = c; states[i] = s; };
    const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]]; for (let i = 0; i < W * D; i++) if (tied[i]) for (let d = 0; d < 4; d++) { best[i * 4 + d] = 0; push(0, i * 4 + d); }
    while (size) {
        const c = costs[0], s = states[0]; pop(); if (c > best[s] + 1e-6) continue; const d = s & 3, i = s >> 2, x = i % W, y = (i - x) / W; if (c > 32) break;
        for (let e = 0; e < 4; e++) { if ((e ^ d) === 2) continue; const u = x + DIR[e][0], v = y + DIR[e][1]; if (u < 0 || v < 0 || u >= W || v >= D) continue; const j = v * W + u; if (!open(j) && !(way[j] && wide[j] > 0.7)) continue; const step = tied[j] ? 0 : (way[j] ? 0.25 : 0.5) + (far[j] < 1.5 ? 0.2 : 0), k = c + step + (e === d || tied[i] ? 0 : 4), t = j * 4 + e; if (k < best[t] - 1e-6) { best[t] = k; from[t] = s; push(k, t); } }
    }
    return { best, from };
}
export function layDrives(s) {
    const map = s.map, net = network(map), { W, high, cell, tied, way } = net, main = map.roads?.[0], made = 'asphalt', surface = map.drives || (main && main.surface && main.surface !== 'asphalt' ? main.surface : map.ground.find(g => g.lane && g.surface && g.surface !== 'asphalt')?.surface || made), lanes = []; let plan = null;
    const other = surface === 'gravel' ? 'soil' : surface === 'soil' ? 'gravel' : /cobble|paving/.test(surface) ? 'gravel' : surface === 'asphalt' ? 'concrete' : 'asphalt';
    const lay = (x, y, w, d, flat) => {
        const lo = flat ? x : y, hi = lo + (flat ? w : d), across = flat ? d : w; let from = null, on = null;
        const curved = map.ground.findIndex(g => !g.drive && (g.lane || g.surface === 'asphalt') && (g.shape || 'box') !== 'box' && crosses(G.areaBounds(G.shapeArea(g)), [x, y, x + w, y + d]));
        const under = v => { const got = {}, at = {}, bare = []; for (let k = 0.25; k < across; k += 0.5) { const u = Math.floor((flat ? v : x + k) * N), q = Math.floor((flat ? y + k : v) * N); if (u < 0 || q < 0 || u >= W || q >= net.D || way[cell(u, q)]) continue; const n = net.kind[cell(u, q)], h = levelAt(cell(u, q)); bare.push(k); got[n] = (got[n] || 0) + 1; at[h] = (at[h] || 0) + 1; } const most = o => Object.keys(o).sort((a, b) => o[b] - o[a])[0]; return bare.length ? [most(got), Number(most(at)), bare[0] - 0.25, bare.at(-1) + 0.25] : null; };
        const strip = v => { if (on && v - from > 0.4) { const [k, h, p, q] = curved < 0 ? on : [on[0], on[1], 0, across], along = snap(v - from), at = snap(from); map.ground.splice(curved < 0 ? map.ground.length : curved, 0, { id: `drive${map.ground.length + 1}`, shape: 'box', ...(flat ? { x: at, y: R(y + p), w: along, d: R(q - p) } : { x: R(x + p), y: at, w: R(q - p), d: along }), surface: k === surface ? other : surface, h, drive: true }); } };
        for (let v = lo; v < hi - 0.01; v += 0.5) { const k = under(Math.min(v + 0.25, hi - 0.01)); if (String(curved < 0 ? k : k?.slice(0, 2)) !== String(curved < 0 ? on : on?.slice(0, 2))) { strip(v); on = k; from = v; } } strip(hi);
        net.cover([x, y, x + w, y + d], i => { way[i] = 1; }); lanes.push(Object.assign([x, y, x + w, y + d], { wheels: true }));
    };
    const levelAt = i => (Math.abs(high[i]) < 0.3 ? 0.05 : R(high[i]));
    const reach = (cells0, { prefer = null, first = 2, most = 28 } = {}) => {
        plan ||= routes(net); let at = -1, low = 1e9; for (const i of cells0) for (let d = 0; d < 4; d++) { const c = plan.best[i * 4 + d] + (prefer != null && d % 2 !== prefer ? 3 : 0); if (c < low) { low = c; at = i * 4 + d; } } if (at < 0 || low > most) return false;
        const cells = []; for (let q = at; q >= 0; q = plan.from[q]) { cells.push(q >> 2); if (tied[q >> 2]) break; } const pts = cells.map(i => [(i % W + 0.5) / N, (Math.floor(i / W) + 0.5) / N]), turns = [pts[0]]; for (let i = 1; i + 1 < pts.length; i++) if ((pts[i][0] - pts[i - 1][0]) * (pts[i + 1][1] - pts[i][1]) !== (pts[i][1] - pts[i - 1][1]) * (pts[i + 1][0] - pts[i][0])) turns.push(pts[i]); turns.push(pts.at(-1));
        for (let i = 0; i + 1 < turns.length; i++) {
            const [a, b] = [turns[i], turns[i + 1]], flat = Math.abs(a[1] - b[1]) < 0.01, k = flat ? 0 : 1, end = i + 2 === turns.length ? 0.5 : HALF, start = i ? HALF : first, up = a[k] < b[k], lo = snap(up ? a[k] - start : b[k] - end), hi = snap(up ? b[k] + end : a[k] + start), mid = snap(a[1 - k] - HALF);
            if (flat) lay(lo, mid, hi - lo, 3, true); else lay(mid, lo, 3, hi - lo, false);
        }
        net.measure(); plan = null; const [a, b] = turns; return { yaw: b && Math.abs(a[1] - b[1]) < 0.01 ? (s.chance(0.5) ? 0 : 180) : s.chance(0.5) ? 90 : -90 };
    };
    const around = (x, y, r = 0.8) => { const l = []; net.cover([x - r, y - r, x + r, y + r], i => l.push(i)); return l; };
    for (const r of map.roads || []) { const far = p => p[0] < 0.6 || p[1] < 0.6 || p[0] > map.width - 0.6 || p[1] > map.depth - 0.6, a = r.path[0], b = r.path[1]; if (!far(a) && !far(r.path.at(-1)) && !near(net, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) reach([...around(...a), ...around(...r.path.at(-1))]); }
    for (const g of lotsOf(map)) if (!lotTied(net, g)) { const cells = []; net.fill(G.shapeArea(g), i => { if (net.wide[i] >= WIDE) cells.push(i); }); if (!reach(cells, { first: 1 })) { if (g.lane) delete g.lane; if (g.surface === 'asphalt') g.surface = 'concrete'; net.fill(G.shapeArea(g), i => { way[i] = 0; }); net.measure(); plan = null; } }
    for (const d of doors(map)) {
        if (!near(net, d.x, d.y) && !reach(around(d.x, d.y), { prefer: Math.abs(d.n[1]) > 0.5 ? 1 : 0, first: 1.5 })) { if (carsIn(d.b)) empty(d.b); d.o.kind = 'double_door'; delete d.o.w; delete d.o.h; continue; }
        if (apron(net, d)) continue; const flat = Math.abs(d.n[0]) > 0.5, w = snap(d.w + 0.4), far = [d.p[0] + d.n[0] * 2.5, d.p[1] + d.n[1] * 2.5], x = snap(Math.min(d.p[0], far[0])), y = snap(Math.min(d.p[1], far[1]));
        if (flat) lay(x, snap(d.p[1] - w / 2), 2.5, w, true); else lay(snap(d.p[0] - w / 2), y, w, 2.5, false); net.measure(); plan = null;
    }
    map.props = map.props.filter(p => {
        if (!WHEELS.has(p.kind) || p.h > 1) return true; if (parked(net, p)) { straight(map, p); return true; } const pad = map.ground.some(g => g.pad && p.x > g.x && p.x < g.x + g.w && p.y > g.y && p.y < g.y + g.d);
        const go = reach(around(p.x, p.y), { first: R(sizeOf(p).long / 2 + 0.3), most: pad || p.main ? 28 : 16 }); if (!go) { if (p.kind !== 'wreck') return false; p.kind = s.pick(['rubble', 'crates', 'pallets']); return true; } if (!pad) p.yaw = go.yaw; return parked(net, p);
    });
    return lanes;
}
function straight(map, p) {
    if (p.kind === 'police' || p.main) return; const slack = p.kind === 'wreck' ? 26 : 14; for (const r of map.roads || []) for (let i = 0; i + 1 < r.path.length; i++) { const a = r.path[i], b = r.path[i + 1], L = G.dist(a, b) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], t = (p.x - a[0]) * u[0] + (p.y - a[1]) * u[1], off = Math.abs((p.x - a[0]) * u[1] - (p.y - a[1]) * u[0]); if (t < 0 || t > L || off > (r.width || 7) / 2) continue; const way = Math.atan2(u[1], u[0]) / G.DEG, turn = (((p.yaw || 0) - way) % 180 + 270) % 180 - 90; if (Math.abs(turn) > slack) p.yaw = R(way + (turn > 0 ? 1 : -1) * (p.kind === 'wreck' ? 18 : 4)); return; }
}
