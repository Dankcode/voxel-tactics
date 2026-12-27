import * as K from './BuildingKit.js';
import * as G from './Geometry.js';
import { groundGrid } from './Roads.js';
import { levelOf, R } from './Sites.js';

const WET = /water|acid|(?<!s)oil|molten|spring|sewage/, SOFT = /lawn|moss|soil|sand|snow|ash/, HOME = /house|bungalow|home/i, STEP = 0.8, SIDES = { e: [1, 0], w: [-1, 0], n: [0, -1], s: [0, 1] }, TURN = { n: -90, s: 90, e: 0, w: 180 };
const HOMES = [c => K.bungalow(c), c => K.townhouse(c), c => K.cabin(c, { w: 7 }), c => K.shop(c, { w: 10 })];

export function shift(s, dx, dy, W, D) {
    const m = s.map, at = o => { o.x = R((o.x || 0) + dx); o.y = R((o.y || 0) + dy); }, line = p => p.map(([x, y]) => [R(x + dx), R(y + dy)]), out = v => ({ ...v, ...(v.x == null ? {} : { x: v.x < 0 ? v.x : v.x > W ? v.x + m.width - W : v.x + dx, y: v.y < 0 ? v.y : v.y > D ? v.y + m.depth - D : v.y + dy }) });
    for (const l of [m.props, m.ground, m.steps, m.lights || [], m.buildings, m.spawns.enemy]) l.forEach(at); for (const v of m.voids || []) if (v.shape === 'rects') v.rects = v.rects.map(([x, y, w, d]) => [x + dx, y + dy, w, d]); else at(v);
    for (const r of m.roads) r.path = line(r.path); for (const q of m.marks || []) q.path = line(q.path); m.spawns.player = m.spawns.player.map(([x, y, ...h]) => [R(x + dx), R(y + dy), ...h]); s.free = (s.free || []).map(b => Object.assign([b[0] + dx, b[1] + dy, b[2] + dx, b[3] + dy], b.lean ? { lean: true } : {}));
    const o = m.objective; if (o?.zone) { o.zone.x0 += dx; o.zone.x1 += dx; o.zone.y0 += dy; o.zone.y1 += dy; } if (o?.item) at(o.item); if (m.lane) { m.lane.x0 += dx; m.lane.x1 += dx; m.lane.y0 += dy; m.lane.y1 += dy; }
    if (s.boss) { const b = s.boss, p = ([x, y, ...h]) => { const q = out({ x, y }); return [q.x, q.y, ...h]; }; s.boss = { ...b, ...out({ x: b.x, y: b.y }), ...(b.pupil ? { pupil: p(b.pupil) } : {}) }; }
}
function lengthen(s, box, wing) {
    const [x0, y0, x1, y1] = box; for (const r of s.map.roads) for (const [end, next] of [[0, 1], [r.path.length - 1, r.path.length - 2]]) { const p = r.path[end], q = r.path[next], far = [p[0] <= x0 + 0.5 && 'w', p[0] >= x1 - 0.5 && 'e', p[1] <= y0 + 0.5 && 'n', p[1] >= y1 - 0.5 && 's'].filter(k => k && wing[k]); if (!far.length) continue; const l = G.dist(p, q) || 1, u = [(p[0] - q[0]) / l, (p[1] - q[1]) / l], k = far[0], need = wing[k] / Math.max(0.35, Math.abs(k === 'w' || k === 'e' ? u[0] : u[1])); r.path[end] = [R(p[0] + u[0] * need), R(p[1] + u[1] * need)]; }
    for (const b of s.map.buildings) if (b.structure) for (const k of b.decks || []) if (k.shape === 'box' && k.h > 2) { const X = (b.x || 0) + k.x, Y = (b.y || 0) + k.y; if (X <= x0 + 0.1 && wing.w) { k.x -= wing.w; k.w += wing.w; } if (X + k.w >= x1 - 0.1 && X <= x0 + 0.1 + (wing.w ? 0 : 99) && wing.e) k.w += wing.e; if (Y <= y0 + 0.1 && wing.n) { k.y -= wing.n; k.d += wing.n; } if (Y + k.d >= y1 - 0.1 && wing.s) k.d += wing.s; }
}
function runs(s, grid, side, box) {
    const [x0, y0, x1, y1] = box, flat = side === 'e' || side === 'w', a0 = flat ? y0 : x0, a1 = flat ? y1 : x1, list = [], N = grid.N; const probe = a => { const x = flat ? (side === 'e' ? x1 - 0.3 : x0 + 0.3) : a, y = flat ? a : side === 's' ? y1 - 0.3 : y0 + 0.3, i = grid.cell(Math.floor(x * N), Math.floor(y * N)); return { h: R(grid.high[i]), kind: grid.kind[i], way: grid.way[i] === 1, x, y }; };
    for (let a = a0 + 0.25; a < a1; a += 0.5) { const q = probe(a), last = list.at(-1); if (last && Math.abs(last.h - q.h) < 0.03 && last.kind === q.kind && last.way === q.way) last.b = a + 0.25; else list.push({ a: a - 0.25, b: a + 0.25, h: q.h, kind: q.kind, way: q.way, wet: WET.test(q.kind), x: q.x, y: q.y }); } return list;
}
const railAt = (s, x, y) => { let rail = false; for (const g of s.map.ground) if (g.h != null && G.pointInArea(G.shapeArea(g), x, y)) rail = g.rail ?? false; return rail; };
const boxOf = b => { const r = G.place(b.blocks.flatMap(k => { const q = k.shape === 'round' ? [[k.x - k.r, k.y - k.r], [k.x + k.r, k.y + k.r]] : k.shape === 'poly' ? k.points.map(p => [p[0] + (k.x || 0), p[1] + (k.y || 0)]) : [[k.x || 0, k.y || 0], [(k.x || 0) + k.w, (k.y || 0) + k.d]]; return [[Math.min(...q.map(p => p[0])), Math.min(...q.map(p => p[1]))], [Math.max(...q.map(p => p[0])), Math.max(...q.map(p => p[1]))]]; }).concat((b.decks || []).filter(k => k.shape === 'box').flatMap(k => [[k.x, k.y], [k.x + k.w, k.y + k.d]])), { x: b.x || 0, y: b.y || 0, rot: b.rot || 0 }); return [Math.min(...r.map(p => p[0])), Math.min(...r.map(p => p[1])), Math.max(...r.map(p => p[0])), Math.max(...r.map(p => p[1]))]; };
const cut = (a, b, m = 0) => a[0] < b[2] + m && b[0] < a[2] + m && a[1] < b[3] + m && b[1] < a[3] + m;
const crowds = (a, b, gap = 4) => { const gx = Math.max(b[0] - a[2], a[0] - b[2]), gy = Math.max(b[1] - a[3], a[1] - b[3]); return gx < 0 && gy < 0 || gx < gap && gy < gap && (gx < 0 || gy < 0 || Math.hypot(Math.max(0, gx), Math.max(0, gy)) < gap * 0.6); };

export function outskirts(s, wing, o = {}) {
    const m = s.map, W = s.W, D = s.D, g = { e: 0, w: 0, n: 0, s: 0, ...wing }, dx = g.w, dy = g.n; m.width = W + g.e + g.w; m.depth = D + g.n + g.s; shift(s, dx, dy, W, D); s.W = m.width; s.D = m.depth; const core = [dx, dy, dx + W, dy + D]; lengthen(s, core, g);
    const grid = groundGrid(m), taken = m.buildings.filter(b => !b.structure && b.blocks?.length && !b.buried && !b.within).map(boxOf), stairs = m.steps.map(q => { const a = q.yaw * G.DEG, run = q.run || (q.h1 - q.h0) / STEP, w = (q.width || 2) / 2 + 0.4, p = [[-1.4, -w], [run + 1.4, w], [-1.4, w], [run + 1.4, -w]].map(v => { const r = G.rotatePt(v, a); return [q.x + r[0], q.y + r[1]]; }); return [Math.min(...p.map(v => v[0])), Math.min(...p.map(v => v[1])), Math.max(...p.map(v => v[0])), Math.max(...p.map(v => v[1]))]; }), kits = o.build?.length ? o.build : HOMES, plans = [];
    for (const side of ['e', 'w', 'n', 's']) {
        if (!g[side]) continue; const flat = side === 'e' || side === 'w', list = runs(s, grid, side, core), Q = g[side]; if (flat && list.length) { list[0].a -= g.n; list.at(-1).b += g.s; }
        const rect = (a, b, p, q) => { const lo = side === 'e' ? core[2] + p : side === 'w' ? core[0] - q : side === 's' ? core[3] + p : core[1] - q; return flat ? [lo, a, lo + q - p, b] : [a, lo, b, lo + q - p]; };
        for (const r of list) { const [x0, y0, x1, y1] = rect(r.a, r.b, 0, Q), plain = Math.abs(r.h - 0.12) < 0.03 && r.kind === (m.surface || 'paving'); if (!plain && !(r.way && Math.abs(r.h) < 0.02) && r.b - r.a > 0.4) m.ground.push({ id: `wing${m.ground.length + 1}`, shape: 'box', x: R(x0), y: R(y0), w: R(x1 - x0), d: R(y1 - y0), h: r.h, surface: r.kind, ...(r.way ? { lane: true } : {}), rail: Math.abs(r.h) > 0.6 || r.h === 0.12 && !plain ? railAt(s, r.x, r.y) : false }); }
        plans.push({ side, flat, list, Q, rect });
    }
    for (const p of plans) links(s, p, stairs);
    for (const p of plans) if (!p.flat) for (const [side, at] of [['w', 0], ['e', -1]]) { const q = plans.find(v => v.side === side), run = p.list.at(at), end = q && (p.side === 's' ? q.list.at(-1) : q.list[0]); if (!end || !run || end.wet || end.way !== run.way || Math.abs(end.h - run.h) > 0.05 || end.b - end.a < p.Q) continue; const more = Math.min(g[side] - 1, 12); if (at) run.b += more; else run.a -= more; }
    for (const p of [...plans].sort((a, b) => b.Q - a.Q)) lots(s, p, { taken, stairs, kits, o }); push(s, core, g, taken); s.core = core; return s;
}
function links(s, { side, flat, list, Q, rect }, stairs) {
    const joined = []; for (const r of list) { const last = joined.at(-1); if (last && Math.abs(last.h - r.h) < 0.5) last.b = r.b; else joined.push({ ...r }); }
    for (let i = 0; i + 1 < joined.length; i++) {
        const [p, q] = [joined[i], joined[i + 1]], up = q.h - p.h, rise = Math.abs(up); if (rise < 0.55 || rise > 4.4 || p.wet || q.wet) continue; const low = up > 0 ? p : q, high = up > 0 ? q : p, at = p.b, run = rise / STEP, to = flat ? (up > 0 ? 's' : 'n') : up > 0 ? 'e' : 'w', out = Q - 2.6 - (i % 2) * Math.max(0, Math.min(5, Q - 9)), box = rect(at - 0.01, at + 0.01, out - 0.1, out + 0.1), x = flat ? (box[0] + box[2]) / 2 : at, y = flat ? at : (box[1] + box[3]) / 2, v = SIDES[to];
        if (high.b - high.a > run + 2.4) { s.steps({ x: R(x - v[0] * 0.05), y: R(y - v[1] * 0.05), yaw: TURN[to], h0: low.h < 0.05 && low.h > -0.05 ? 0.12 : low.h, h1: high.h, width: 2.4 }); stairs.push([Math.min(x, x + v[0] * run) - (flat ? 1.8 : 1.6), Math.min(y, y + v[1] * run) - (flat ? 1.6 : 1.8), Math.max(x, x + v[0] * run) + (flat ? 1.8 : 1.6), Math.max(y, y + v[1] * run) + (flat ? 1.6 : 1.8)]); }
        else { const b = s.ropes ||= s.structure({ name: 'Ladders' }); b.ladders.push({ id: `l${b.ladders.length + 1}`, x: R(x - v[0] * 0.14 - (b.x || 0)), y: R(y - v[1] * 0.14 - (b.y || 0)), yaw: TURN[to], h0: low.h, h1: high.h }); stairs.push([x - 1.4, y - 1.4, x + 1.4, y + 1.4]); }
    }
}
function lots(s, { side, flat, list, Q, rect }, { taken, stairs, kits, o }) {
    const m = s.map, used = s.usedKits ||= m.buildings.reduce((n, b) => Object.assign(n, { [b.name]: (n[b.name] || 0) + 1 }), {}), inward = { e: 'w', w: 'e', n: 's', s: 'n' }[side], wayNear = (i, d) => { for (let k = i + d, n = 0; k >= 0 && k < list.length && n < 3; k += d, n++) { if (list[k].way) return true; if (Math.abs(list[k].h - list[i].h) > 0.5) return false; } return false; };
    list.forEach((r, i) => {
        if (r.way && r.b - r.a < 12 || r.wet || r.b - r.a < 3.4 || r.kind === 'paving' && r.b - r.a < 4 && m.surface !== 'paving') return; const span = r.b - r.a, before = flat && wayNear(i, -1), after = flat && wayNear(i, 1); const from = r.a, to = r.b;
        const place = (lo, hi, want) => {
            const pool = s.shuffle(kits).slice(0, 6).map(make => make(s.c)).map(b => ({ b, k: (b.size || [b.w, b.d]).reduce((n, v) => n * v, 1) * s.span(0.8, 1.2) })).sort((u, v) => v.k - u.k).map(v => v.b).filter(b => (used[b.name] || 0) < (HOME.test(b.name) ? 2 : 1) && (s.lots || 0) < (HOME.test(b.name) ? 6 : 4)); for (const b of pool) {
                const [bw, bd] = b.size || [b.w, b.d], along = flat === (want === 'n' || want === 's') ? bd : bw, deep = flat === (want === 'n' || want === 's') ? bw : bd; if (along > hi - lo - 2.4 || deep > Q - 2.6) continue;
                for (let t = 0; t < 14; t++) { const setback = s.span(0.6, 1.4), a = want === 'n' && flat || want === 'w' && !flat ? lo + setback : want === 's' && flat || want === 'e' && !flat ? hi - setback - along : lo + 1.2 + s.span(0, Math.max(0, hi - lo - along - 2.4)), p = s.span(Math.min(1.6 + t * 0.35, Q - deep - 1), Q - deep - 1), q = rect(a, a + along, p, p + deep).map(Math.round), box = [q[0], q[1], q[0] + (flat ? deep : along), q[1] + (flat ? along : deep)]; if (box[0] < 0.6 || box[1] < 0.6 || box[2] > s.W - 0.6 || box[3] > s.D - 0.6) continue; if (taken.some(k => crowds(box, k)) || stairs.some(k => cut(box, k, 0.3))) continue; s.put(b, box[0], box[1], want, Math.abs(r.h - 0.12) > 0.1 ? { h: R(r.h + 0.08) } : {}); taken.push(box); used[b.name] = (used[b.name] || 0) + 1; s.lots = (s.lots || 0) + 1; return { a, along }; }
            }
            return null;
        };
        const room = Q >= 10.5; if (room && span > 9.5) {
            if (flat) { const first = place(from, to, before ? 'n' : after ? 's' : inward); if (first && span > 26) place(...(before ? [first.a + first.along + 4.2, to] : [from, first.a - 4.2]), after && before ? 's' : before ? 'n' : after ? 's' : inward); }
            else for (let t = from + 0.6, n = 0; t < to - 9 && n < 4; n++) { const made = place(t, Math.min(to, t + 52), inward); if (made) t = made.a + made.along + 4.2; else t += 9; }
        }
    });
    for (const r of list) if (r.way && !SOFT.test(r.kind) && r.b - r.a > 3 && r.b - r.a < 9) kerb(s, r, { flat, Q, rect, main: Math.abs(r.h) < 0.02 && r.kind === 'asphalt' });
}
function kerb(s, r, { flat, Q, rect, main }) {
    const mid = (r.a + r.b) / 2, half = (r.b - r.a) / 2, spot = (p, k) => { const q = rect(mid + k - 0.01, mid + k + 0.01, p, p + 0.02); return [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2]; }, yaw = flat ? 0 : 90, h = main ? null : r.h, up = h == null ? {} : { h };
    if (s.chance(0.7)) { const [x, y] = spot(Q * s.span(0.35, 0.6), half - 1.1); s.prop(s.pick(['sedan', 'pickup', 'suv', 'van']), x, y, yaw + (s.chance(0.5) ? 180 : 0), { tint: s.pick(['#4c5157', '#8a8478', '#6a3f38', '#4b6880', '#4c5a48']), ...up }); } if (main && s.chance(0.5)) { const [x, y] = spot(Q * s.span(0.55, 0.8), -half + 1.1); s.prop(s.pick(['sedan', 'truck', 'wreck']), x, y, yaw, { tint: s.pick(['#77797a', '#a39c86', '#6a4a3a']) }); }
    if (main) for (const k of [-1, 1]) { const [x, y] = spot(Q * 0.5, k * (half + 0.4)); s.prop('streetlight', x, y, flat ? (k < 0 ? 0 : 180) : k < 0 ? -90 : 90); const [u, v] = spot(Q * (k < 0 ? 0.2 : 0.82), k * (half + 0.8)); s.prop(s.pick(['planter', 'bench', 'bin', 'planter']), u, v, yaw); }
    if (s.chance(0.6)) { const [x, y] = spot(Q * s.span(0.7, 0.9), s.span(-0.6, 0.6)); s.prop(s.pick(['barrier_long', 'sandbags', 'crates', 'barrier']), x, y, yaw + 90 + s.span(-12, 12), up); }
}
function push(s, core, g, taken) {
    const m = s.map, clear = (x, y) => x > 2 && y > 2 && x < s.W - 2 && y < s.D - 2 && !taken.some(b => x > b[0] - 2.4 && x < b[2] + 2.4 && y > b[1] - 2.4 && y < b[3] + 2.4), move = (x, y, h) => {
        const near = [['w', x - core[0]], ['e', core[2] - x], ['n', y - core[1]], ['s', core[3] - y]].filter(([k, d]) => g[k] && d < 8.5).sort((a, b) => a[1] - b[1])[0]; if (!near) return null; const v = SIDES[near[0]], far = near[1] + g[near[0]] - 3.4;
        for (let d = far; d > 5; d -= 1) for (const off of [0, 2, -2, 4, -4, 6, -6]) { const X = x + v[0] * d + (v[0] ? 0 : off), Y = y + v[1] * d + (v[0] ? off : 0); if (clear(X, Y) && Math.abs(levelOf(m, X, Y) - (h ?? 0.12)) < 0.3 && !m.ground.some(q => WET.test(q.surface || '') && G.pointInArea(G.shapeArea(q), X, Y))) return [R(X), R(Y)]; } return null;
    };
    const p = m.spawns.player[0]; if (p && m.spawns.player.length < 6) { const to = move(p[0], p[1], p[2]); if (to) m.spawns.player[0] = [...to, ...(p[2] == null ? [] : [p[2]])]; }
    const z = m.objective?.zone; if (z && m.objective.kind === 'extract') { const cx = (z.x0 + z.x1) / 2, cy = (z.y0 + z.y1) / 2, to = move(cx, cy, z.h); if (to) { const k = [to[0] - cx, to[1] - cy]; z.x0 = R(z.x0 + k[0]); z.x1 = R(z.x1 + k[0]); z.y0 = R(z.y0 + k[1]); z.y1 = R(z.y1 + k[1]); } }
    const area = s.W * s.D; if (m.spawns.squads) m.spawns.squads += area > 6600 ? 2 : area > 4700 ? 1 : 0;
}
const halves = n => (n < 7 ? [0, 0] : n <= 27 ? [n, 0] : [Math.ceil(n / 2), Math.floor(n / 2)]);
export const wingsFor = (W, D, keep = {}, [tw, td] = [88, 70]) => {
    const [e, w] = halves(tw - W), given = (keep.n || 0) + (keep.s || 0), rest = td - D - given, [a, b] = halves(rest), free = ['s', 'n'].filter(k => keep[k] == null), out = { e, w, n: keep.n || 0, s: keep.s || 0 };
    if (free.length === 2) { out.s = a; out.n = b; } else if (free.length === 1 && rest >= 7) out[free[0]] = rest;
    return { ...out, ...(keep.e == null ? {} : { e: keep.e }), ...(keep.w == null ? {} : { w: keep.w }) };
};
