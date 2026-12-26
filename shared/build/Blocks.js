import * as K from './BuildingKit.js';
import * as G from './Geometry.js';
import { fill } from './Facilities.js';
import { levelArea } from './Compile.js';
import { groundGrid } from './Roads.js';
import { levelOf, R } from './Sites.js';

const WET = /water|acid|(?<!s)oil|molten|spring|sewage/, GAP = 4, LONG = 32, DEEP = 18, F1 = K.floorAt(1);
const INNER = {
    office: { floor: 'vinyl:beige', wall: 'plaster:cream', set: { wood: 'pine', paint: 'blue' } }, store: { floor: 'concrete:warm', wall: 'plaster:#a9a797/#6f6d60/#8b8979', set: { paint: 'yellow', wood: 'pine', goods: 'faded' } },
    ward: { floor: 'vinyl:beige', wall: 'plaster:#c6cfc8/#7f8f86/#a4b2aa', dado: 'plaster:#6d8a80/#4a6158/#7f998f', set: { wood: 'white', paint: 'green' } }, class: { floor: 'vinyl:beige', wall: 'plaster:cream', dado: 'plaster:#7d9488/#55685f/#8aa096', set: { wood: 'pine', paint: 'green' } },
    lab: { floor: 'concrete:sealed', wall: 'metal_panel:#8b9296/#5c6266/#a4abae', set: { paint: 'blue', wood: 'white' } }, mess: { floor: 'planks:oak', wall: 'plaster:cream', dado: 'plaster:#8a5a44/#5f3d2e/#9a6b54', set: { wood: 'walnut', paint: 'red' } }
};
const USES = {
    offices: { name: ['Office block', 'Insurance house', 'Records office', 'Trade office'], floors: 2, rooms: ['office', 'mess', 'office'], up: ['office', 'office', 'store'], skins: ['downtown', 'brick', 'civic'] },
    clinic: { name: ['Clinic wing', 'Dental practice', 'Care home'], floors: 2, rooms: ['ward', 'office', 'ward'], up: ['ward', 'office', 'ward'], skins: ['lab', 'civic'] },
    school: { name: ['Night school', 'Training centre', 'Community college'], floors: 2, rooms: ['class', 'mess', 'class'], up: ['class', 'office', 'class'], skins: ['brick', 'civic'] },
    stores: { name: ['Hardware store', 'Furniture outlet', 'Wholesale market'], floors: 1, height: 3.8, rooms: ['store', 'mess', 'store'], glass: true, skins: ['downtown', 'brick'] },
    works: { name: ['Machine shop', 'Packing hall', 'Parts warehouse', 'Print works'], floors: 1, height: 5, rooms: ['store', 'lab', 'store'], bays: true, skins: ['industrial', 'brick'] },
    canteen: { name: ['Food hall', 'Social club', 'Tavern'], floors: 1, height: 3.8, rooms: ['mess', 'store', 'mess'], glass: true, skins: ['brick', 'civic'] },
    research: { name: ['Test laboratory', 'Sample store', 'Survey station'], floors: 2, rooms: ['lab', 'office', 'lab'], up: ['office', 'lab', 'store'], skins: ['lab', 'industrial'] },
    barn: { name: ['Barn', 'Grain store', 'Sawmill'], floors: 1, height: 4.6, rooms: ['store', 'store', 'store'], bays: true, gable: true, skins: ['timber', 'industrial'] },
    lodge: { name: ['Guest lodge', 'Village hall', 'Meeting house'], floors: 1, height: 3.6, rooms: ['mess', 'office', 'store'], gable: true, skins: ['timber', 'civic'] }
};
export const TOWN_USES = ['offices', 'stores', 'clinic', 'canteen', 'school', 'works', 'research'], PLANT_USES = ['works', 'offices', 'research', 'canteen', 'works', 'stores'], WILD_USES = ['barn', 'lodge', 'works', 'research', 'canteen'];

export function block(c, { w = 16, d = 11, use = 'offices', n = 0 } = {}) {
    const U = USES[use], two = U.floors > 1 && w >= 11 && d >= 9, skin = U.skins[n % U.skins.length], b = K.shell(U.name[n % U.name.length], w, d, two ? 2 : 1, { skin, material: { brick: 'brick', industrial: 'metal', timber: 'timber', civic: 'stone' }[skin] || 'concrete', ...(U.height ? { height: U.height } : {}) });
    const back = two ? c.pick([0, 0, 2.5, 3]) : 0, short = two && w > 22 && c.chance(0.55) ? Math.round(w * 0.64) : w, left = c.chance(0.5) ? 0 : w - short;
    b.block('a', { shape: 'box', w, d, from: 0, to: 0 }); if (two) b.block('u', { shape: 'box', x: left, w: short, d: d - back, from: 1, to: 1 });
    b.inner = INNER[U.rooms[0]]; const split = (from, to) => { const L = to - from, k = L < 14 ? 1 : 2, cut = k === 1 ? [] : [c.pick([0.36, 0.42, 0.58, 0.64])], at = [from, ...cut.map(v => Math.round(from + L * v)), to]; return at.slice(1).map((e, i) => [at[i], e]); };
    const taken = {}, spot = (kind, k, side, at, L, l, o = {}) => { const list = taken[`${k}${side}${l}`] ||= [], half = (o.w || 1.8) / 2 + 0.25; if (at - half < 0.5 || at + half > L - 0.5 || list.some(([p, q]) => Math.abs(p - at) < q + half)) return false; list.push([at, half]); b.open(kind, k, { side, at: at / L }, l, o); return true; };
    const rooms = split(0, w), look = (kind, x, w0, d0, l) => { b.rooms.push({ id: `f${b.rooms.length}`, style: 'office', x, y: 0, w: w0, d: d0, level: l, look: INNER[kind] }); };
    rooms.forEach(([x0, x1], i) => {
        const mid = (x0 + x1) / 2, L = x1 - x0, bay = U.bays && L > 7; spot(bay ? 'roller' : 'double_door', 'a', 's', mid, w, 0, bay ? { w: 3.8, h: 2.9 } : {}); for (const v of [L / 4 + 0.9, L / 2 - 1.8]) for (const m of [-1, 1]) spot(U.glass ? 'storefront' : U.bays ? 'strip' : 'wide_window', 'a', 's', mid + v * m, w, 0, U.glass ? { w: 2.8 } : { w: 2.2 });
        spot(i % 2 ? 'double_door' : 'door', 'a', 'n', Math.max(mid, 7.6), w, 0); for (const m of [-1, 1]) spot('window', 'a', 'n', mid + m * L * 0.32, w, 0, { w: 1.4 }); if (i) b.wall([[x0, 0.15], [x0, d - 0.15]], [{ kind: 'arch', at: R(d > 13 ? 0.3 : 0.62), w: 2.2 }, ...(d > 13 ? [{ kind: 'arch', at: 0.74, w: 2.2 }] : [])]);
    });
    spot('door', 'a', 'w', d * 0.62, d, 0); spot('window', 'a', 'w', d * 0.3, d, 0, { w: 1.4 }); spot(U.bays ? 'roller' : 'double_door', 'a', 'e', d * 0.55, d, 0, U.bays ? { w: 3.4, h: 2.8 } : {}); spot('window', 'a', 'e', d * 0.2, d, 0, { w: 1.4 });
    if (two) {
        const dd = d - back, up = split(left, left + short), wide = short > 18, flip = left > 0; b.stair(flip ? w - 1.8 : 1.8, 1.5, flip ? 180 : 0, 0); if (wide && (short === w || dd > 12)) b.stair(flip ? left + 1.6 : left + short - 1.6, Math.min(dd - 1.6, 7.4), -90, 0);
        up.forEach(([x0, x1], i) => { const mid = (x0 + x1) / 2 - left, L = x1 - x0; if (back) spot('glass_door', 'u', 's', mid, short, 1); for (const m of back ? [-1, 1] : [-1, 0, 1]) spot('wide_window', 'u', 's', mid + m * L * 0.32, short, 1, { w: 2.2 }); for (const m of [-1, 0, 1]) spot('window', 'u', 'n', mid + m * L * 0.3, short, 1, { w: 1.4 }); if (i) b.wall([[x0, 0.15], [x0, dd - 0.15]], [{ kind: 'arch', at: 0.7, w: 2.2 }], 1); });
        if (short < w) spot('double_door', 'u', left ? 'w' : 'e', dd > 12 ? dd - 1.8 : dd * 0.55, dd, 1); spot('wide_window', 'u', left ? 'e' : 'w', dd * 0.55, dd, 1); if (d >= 14 && short > 20) { const [x0, x1] = up[flip ? 0 : 1]; if (x1 - x0 > 8.5) b.hatch({ shape: 'box', x: x0 + 2.2, y: 4.6, w: Math.min(6, x1 - x0 - 4.6), d: Math.min(5, dd - 8.4) }, 1); }
        up.forEach(([x0, x1], i) => { const kind = U.up[(i + n) % U.up.length]; look(kind, x0, x1 - x0, dd, 1); fill(b, c, kind, x0, wide || i || flip ? 0.2 : 2.6, x1 - x0, wide || i || flip ? dd - 0.2 : dd - 2.6, 1); b.lamps([[(x0 + x1) / 2, dd / 2]], 1, 'tube_light', 90); });
        if (back) for (const x of [0.16, 0.84]) b.prop('planter', w * x, d - 1, 0, 0, { h: F1 }); if (short < w) b.prop('hvac', left ? left * 0.4 : (short + w) / 2, 4, 0, 0, { h: F1 }).prop('crates', left ? left * 0.6 : (short + w) / 2 + 1, d - 3, 0, 0, { h: F1 });
    }
    rooms.forEach(([x0, x1], i) => { const kind = U.rooms[(i + n) % U.rooms.length]; look(kind, x0, x1 - x0, d, 0); fill(b, c, kind, x0, 0.2, x1 - x0, d - 0.2, 0); b.lamps(d > 13 ? [[(x0 + x1) / 2, d * 0.3], [(x0 + x1) / 2, d * 0.72]] : [[(x0 + x1) / 2, d / 2]], 0, 'tube_light', 90); });
    if (U.gable && d < 15) b.roof = { kind: 'gable' }; else { const x = two && !left ? short * 0.3 : two ? left + short * 0.7 : w * 0.3; b.roofProp('hvac', x, 4).roofProp('vent', x + 3, 6); if (w > 18 && !two) b.roofProp('skylight', w * 0.62, d * 0.5); b.ladder(two ? (left ? w + 0.14 : -0.14) : -0.14, Math.min(2.6, d * 0.2), two && left ? 180 : 0, 0.12, b.top()); }
    return Object.assign(b, { use, size: [w, d] });
}

function largest(free, high, W, D) {
    const up = new Int16Array(W); let best = null;
    for (let y = 0; y < D; y++) {
        for (let x = 0; x < W; x++) { const i = y * W + x; up[x] = free[i] ? (y && up[x] && Math.abs(high[i - W] - high[i]) < 0.04 ? up[x] + 1 : 1) : 0; }
        for (let x = 0; x < W; x++) { let low = up[x]; const h0 = high[y * W + x]; if (!low) continue; for (let e = x; e < W; e++) { if (!up[e] || Math.abs(high[y * W + e] - h0) > 0.04) break; low = Math.min(low, up[e]); const w = Math.min(e - x + 1, low > e - x + 1 ? DEEP : LONG), d = Math.min(low, low > e - x + 1 ? LONG : DEEP), k = Math.min(w, d); if (k < 7) { if (low < 7) break; continue; } const v = w * d * (k >= 10 ? 1.15 : 1); if (!best || v > best.v) best = { v, x0: x, y0: y - low + 1, w: e - x + 1, d: low, h: h0 }; } }
    }
    return best;
}
export function infill(s, { uses = TOWN_USES, kits = [], share = 0.42, most = 12, gap = GAP } = {}) {
    const m = s.map, g = groundGrid(m), { N, high, kind, way, cover, fill: paint } = g, W = m.width, D = m.depth, free = new Uint8Array(W * D).fill(1), level = new Float32Array(W * D), names = {}; let built = 0, count = 0;
    const shut = ([x0, y0, x1, y1]) => { for (let y = Math.max(0, Math.floor(y0 + 0.01)); y < Math.min(D, Math.ceil(y1 - 0.01)); y++) for (let x = Math.max(0, Math.floor(x0 + 0.01)); x < Math.min(W, Math.ceil(x1 - 0.01)); x++) free[y * W + x] = 0; };
    const shade = (ring, r) => paint(ring, (i, x, y) => shut([x - r, y - r, x + r, y + r])), base = R(levelOf(m, -9, -9)); void base;
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) { let lo = 1e9, hi = -1e9; cover([x, y, x + 1, y + 1], i => { lo = Math.min(lo, high[i]); hi = Math.max(hi, high[i]); if (way[i] === 1) shut([x - 0.6, y - 0.6, x + 1.6, y + 1.6]); else if (WET.test(kind[i])) shut([x - 1, y - 1, x + 2, y + 2]); }); level[y * W + x] = lo; if (hi - lo > 0.2) shut([x - 1, y - 1, x + 2, y + 2]); }
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) for (const [i, j] of [[1, 0], [0, 1]]) if (x + i < W && y + j < D && Math.abs(level[y * W + x] - level[(y + j) * W + x + i]) > 0.2) { shut([x - 1, y - 1, x + 2, y + 2]); shut([x + i - 1, y + j - 1, x + i + 2, y + j + 2]); }
    for (const r of m.roads || []) for (let i = 0; i + 1 < r.path.length; i++) { const [a, b] = [r.path[i], r.path[i + 1]], L = G.dist(a, b), k = (r.width || 7) / 2 + (r.walk ?? 2) + 0.4; for (let t = 0; t <= L; t += 0.8) { const p = G.lerp(a, b, t / L); shut([p[0] - k, p[1] - k, p[0] + k, p[1] + k]); } }
    for (const v of m.voids || []) shade(G.shapeArea(v), 1.6); for (const q of m.steps || []) { const run = q.run || (q.h1 - q.h0) / 0.8, w = (q.width || 2) / 2 + 0.6; for (let t = -3; t <= run + 3; t += 0.8) { const [x, y] = G.place([[t, 0]], { x: q.x, y: q.y, rot: q.yaw || 0 })[0]; shut([x - w, y - w, x + w, y + w]); } }
    for (const b of m.buildings) {
        const at = { x: b.x || 0, y: b.y || 0, rot: b.rot || 0 }; if (b.blocks?.length && !b.within && !b.structure) { const list = b.buried ? [] : b.levels.map((_, l) => levelArea(b, l)); for (const a of list) shade(a, gap - 0.4); if (!b.buried) { const q = b.blocks.filter(k => !(k.from > 0)).flatMap(k => G.place(G.place(G.shapeRing(k), { x: k.x || 0, y: k.y || 0, rot: k.rot || 0 }), at)); if (q.length) shut([Math.min(...q.map(p => p[0])) - gap, Math.min(...q.map(p => p[1])) - gap, Math.max(...q.map(p => p[0])) + gap, Math.max(...q.map(p => p[1])) + gap]); } if (!b.buried) paint(list[0] || [], () => { built += 1 / N / N; }); for (const k of [...(b.decks || [])]) shade(G.shapeArea(k, at), 1.6); }
        if (b.structure) { for (const q of b.walls || []) for (let i = 0; i + 1 < q.path.length; i++) { const [a, e] = G.place([q.path[i], q.path[i + 1]], at), L = G.dist(a, e); for (let t = 0; t <= L; t += 0.8) { const p = G.lerp(a, e, L ? t / L : 0); shut([p[0] - 1.6, p[1] - 1.6, p[0] + 1.6, p[1] + 1.6]); } } for (const k of b.decks || []) shade(G.shapeArea(k, at), 2); }
        for (const q of b.stairs || []) if (q.open || b.structure || b.buried) { const run = q.run || 4; for (let t = -2.4; t <= run + 2; t += 0.8) { const [x, y] = G.place(G.place([[t, 0]], { x: q.x, y: q.y, rot: q.yaw || 0 }), at)[0]; shut([x - 1.6, y - 1.6, x + 1.6, y + 1.6]); } } for (const q of b.ladders || []) { const [x, y] = G.place([[q.x, q.y]], at)[0]; shut([x - 1.8, y - 1.8, x + 1.8, y + 1.8]); }
    }
    for (const p of m.props) if (p.main) shut([p.x - 4, p.y - 4, p.x + 4, p.y + 4]); for (const p of m.spawns.player) shut([p[0] - 3.6, p[1] - 3.6, p[0] + 3.6, p[1] + 3.6]); const o = m.objective; if (o?.zone) shut([o.zone.x0 - 1.6, o.zone.y0 - 1.6, o.zone.x1 + 1.6, o.zone.y1 + 1.6]); if (o?.item) shut([o.item.x - 2, o.item.y - 2, o.item.x + 2, o.item.y + 2]);
    for (const q of m.spawns.enemy) if (Math.abs((q.h ?? 0.12) - levelOf(m, q.x, q.y)) < 0.4) shut([q.x - 1, q.y - 1, q.x + 1, q.y + 1]); for (const q of [[0, 0, W, 1], [0, D - 1, W, D], [0, 0, 1, D], [W - 1, 0, W, D]]) shut(q);
    const pool = s.shuffle(uses), made = kits.map(make => ({ make, used: 0 }));
    while (count < most && built < share * W * D) {
        const r = largest(free, level, W, D); if (!r) break; const wide = r.w >= r.d, L = Math.min(wide ? r.w : r.d, LONG), T = Math.min(wide ? r.d : r.w, DEEP); if (Math.min(L, T) < 7 || L * T < 62) break;
        const near = (x, y) => { let best = 1e9; cover([x - 9, y - 9, x + 9, y + 9], (i, X, Y) => { if (way[i] === 1) best = Math.min(best, Math.hypot((X + 0.5) / N - x, (Y + 0.5) / N - y)); }); return best; }, mids = { n: [r.x0 + r.w / 2, r.y0], s: [r.x0 + r.w / 2, r.y0 + r.d], w: [r.x0, r.y0 + r.d / 2], e: [r.x0 + r.w, r.y0 + r.d / 2] }; let b = null;
        const fits = made.filter(k => k.used < 1).map(k => ({ k, b: k.make(s.c) })).filter(({ b: q }) => { const [u, v] = q.size || [q.w, q.d]; return !names[q.name] && u <= L && v <= T && u * v > L * T * 0.62 && !(q.stairs || []).some(t => t.x < 0 || t.y < 0 || t.x > u || t.y > v) && !(q.decks || []).some(t => t.shape === 'box' && (t.x < -0.2 || t.y < -0.2)); }).sort((p, q) => q.b.size[0] * q.b.size[1] - p.b.size[0] * p.b.size[1])[0];
        if (fits && s.chance(0.6)) { fits.k.used++; b = fits.b; } else { const use = pool[count % pool.length], n = names[use] = (names[use] || 0) + 1; b = block(s.c, { w: L, d: T, use, n: n - 1 + (s.seed % 3) }); }
        const [bw, bd] = b.size, face = (wide ? ['s', 'n'] : ['e', 'w']).sort((p, q) => near(...mids[p]) - near(...mids[q]))[0], fw = wide ? bw : bd, fd = wide ? bd : bw, left = near(r.x0, r.y0 + r.d / 2) <= near(r.x0 + r.w, r.y0 + r.d / 2), top = near(r.x0 + r.w / 2, r.y0) <= near(r.x0 + r.w / 2, r.y0 + r.d), x = left ? r.x0 : r.x0 + r.w - fw, y = top ? r.y0 : r.y0 + r.d - fd;
        s.put(b, x, y, face, Math.abs(r.h - 0.12) > 0.1 ? { h: R(r.h + 0.08) } : {}); names[b.name] = 1; shut([x - gap, y - gap, x + fw + gap, y + fd + gap]); built += fw * fd; count++;
        m.ground = m.ground.filter(q => !(q.pad && q.x < x + fw && q.x + q.w > x && q.y < y + fd && q.y + q.d > y));
    }
    s.filled = count; return s;
}

const LIGHT = /lamp|light$|streetlight|hydrant|sign|bollard/, TREE = /^tree|conifer|cypress|^shrub|boulder|w_crops|hedge|crop|track|^pillar|stall_line/, WHEEL = /^(sedan|suv|pickup|van|truck|bus|semi|wreck|police)$/;
export function declutter(s, PROPS) {
    const m = s.map, kept = [], gone = new Set(), order = m.props.map((p, i) => ({ p, i, k: p.main || /^w_/.test(p.kind) ? 0 : WHEEL.test(p.kind) ? 1 : PROPS[p.kind]?.mat ? 2 : 3, r: s.rng.next() })).sort((a, b) => a.k - b.k || a.r - b.r);
    for (const { p, k } of order) {
        if (p.lift != null || p.h != null && Math.abs(p.h - levelOf(m, p.x, p.y)) > 0.3 || LIGHT.test(p.kind) || p.kind === 'pillar' || p.kind === 'track' || k === 0) { if (k === 0) kept.push([p.x, p.y, 0]); continue; }
        const tree = TREE.test(p.kind), type = tree ? 9 : k, reach = tree ? 3.4 : k === 1 ? 6.4 : k === 2 ? 5.2 : 9; if (kept.some(([x, y, t]) => (t === 9) === tree && (tree || t <= k) && Math.hypot(x - p.x, y - p.y) < reach)) { gone.add(p); continue; } kept.push([p.x, p.y, type]);
    }
    m.props = m.props.filter(p => !gone.has(p)); return s;
}
