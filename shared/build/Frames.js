import * as K from './BuildingKit.js';
import * as G from './Geometry.js';
import { groundGrid } from './Roads.js';
import { levelOf, R } from './Sites.js';
import { shift } from './Outskirts.js';
import { DEFAULTS, FRAMES } from './FrameKinds.js';

const WET = /water|acid|(?<!s)oil|molten|spring|sewage/, SIDES = ['n', 'e', 's', 'w'];

export function trim(s, cut) {
    const m = s.map, W = m.width, D = m.depth, at = b => ({ x: b.x || 0, y: b.y || 0, rot: b.rot || 0 }), foot = b => (b.blocks?.length && !b.buried && !b.within ? b.blocks.flatMap(k => G.place(G.place(G.shapeRing(k), { x: k.x || 0, y: k.y || 0, rot: k.rot || 0 }), at(b))) : []);
    const c = { n: 0, e: 0, s: 0, w: 0, ...cut }, feet = m.buildings.map(foot).filter(q => q.length).map(q => [Math.min(...q.map(p => p[0])), Math.min(...q.map(p => p[1])), Math.max(...q.map(p => p[0])), Math.max(...q.map(p => p[1]))]);
    const steps = m.steps.map(q => { const run = q.run || (q.h1 - q.h0) / 0.8, w = (q.width || 2) / 2, p = G.place([[-1.5, -w], [run + 1.5, w], [-1.5, w], [run + 1.5, -w]], { x: q.x, y: q.y, rot: q.yaw || 0 }); return [Math.min(...p.map(v => v[0])), Math.min(...p.map(v => v[1])), Math.max(...p.map(v => v[0])), Math.max(...p.map(v => v[1]))]; });
    const spans = m.buildings.filter(b => b.structure && !b.rot).flatMap(b => (b.decks || []).filter(k => k.shape === 'box' && k.h > 1.5 && k.look !== 'road' && Math.min(k.w, k.d) < 4 && Math.max(k.w, k.d) > 5).map(k => { const x = (b.x || 0) + k.x, y = (b.y || 0) + k.y; return k.w > k.d ? [x - 5, y, x + k.w + 5, y + k.d] : [x, y - 5, x + k.w, y + k.d + 5]; }));
    const split = (side, v) => [...feet, ...steps, ...spans].some(([x0, y0, x1, y1]) => { const [a, b] = side === 'w' || side === 'e' ? [x0, x1] : [y0, y1], line = side === 'w' || side === 'n' ? v : (side === 'e' ? W : D) - v; return side === 'w' || side === 'n' ? a < line + 2.4 && b > line - 0.4 && b > line : b > line - 2.4 && a < line + 0.4 && a < line; });
    const o = m.objective, held = [...m.spawns.player.map(p => [p[0], p[1], 2.4]), ...(o?.zone ? [[o.zone.x0, o.zone.y0, 1.6], [o.zone.x1, o.zone.y1, 1.6]] : []), ...(o?.item ? [[o.item.x, o.item.y, 2]] : []), ...m.props.filter(p => p.main).map(p => [p.x, p.y, 2.4])];
    for (const [x, y, r] of held) { c.w = Math.min(c.w, Math.floor(x - r)); c.n = Math.min(c.n, Math.floor(y - r)); c.e = Math.min(c.e, Math.floor(W - x - r)); c.s = Math.min(c.s, Math.floor(D - y - r)); }
    for (const k of SIDES) while (c[k] > 0 && split(k, c[k])) c[k]--; if (!SIDES.some(k => c[k] > 0)) return s;
    const box = [c.w, c.n, W - c.e, D - c.s], inside = (x, y, r = 0) => x > box[0] + r && y > box[1] + r && x < box[2] - r && y < box[3] - r;
    m.buildings = m.buildings.filter(b => { const f = foot(b); if (f.length) return inside(...f.reduce((a, p) => [a[0] + p[0] / f.length, a[1] + p[1] / f.length], [0, 0])); if (b.blocks?.length) return inside(b.x, b.y); return true; });
    for (const b of m.buildings) if (!b.blocks?.length) {
        const o = at(b), mid = p => G.place([p], o)[0]; if (o.rot) continue; b.ladders = (b.ladders || []).filter(l => inside(...mid([l.x, l.y]), 0.8)); b.props = (b.props || []).filter(p => inside(...mid([p.x, p.y]), 0.8)); b.stairs = (b.stairs || []).filter(t => inside(...mid([t.x, t.y]), 1)); b.gaps = (b.gaps || []).filter(q => inside(...mid([q.x, q.y])));
        b.decks = (b.decks || []).map(k => { if (k.shape !== 'box') return k; const x0 = Math.max(box[0], o.x + k.x), y0 = Math.max(box[1], o.y + k.y), x1 = Math.min(box[2], o.x + k.x + k.w), y1 = Math.min(box[3], o.y + k.y + k.d); return x1 - x0 < 1 || y1 - y0 < 1 ? null : { ...k, x: R(x0 - o.x), y: R(y0 - o.y), w: R(x1 - x0), d: R(y1 - y0) }; }).filter(Boolean);
        b.walls = (b.walls || []).filter(q => q.path.every(p => inside(...mid(p), -0.3)));
    }
    m.ground = m.ground.map(g => { if ((g.shape || 'box') !== 'box' || g.rot) return g; const x0 = Math.max(box[0], g.x), y0 = Math.max(box[1], g.y), x1 = Math.min(box[2], g.x + g.w), y1 = Math.min(box[3], g.y + g.d); return x1 - x0 < 0.2 || y1 - y0 < 0.2 ? null : { ...g, x: R(x0), y: R(y0), w: R(x1 - x0), d: R(y1 - y0) }; }).filter(Boolean);
    m.steps = m.steps.filter((q, i) => inside((steps[i][0] + steps[i][2]) / 2, (steps[i][1] + steps[i][3]) / 2)); m.props = m.props.filter(p => inside(p.x, p.y, 0.6)); m.spawns.enemy = m.spawns.enemy.filter(p => inside(p.x, p.y, 1)); if (m.lights) m.lights = m.lights.filter(p => inside(p.x, p.y));
    m.roads = m.roads.filter(r => r.path.some((p, i) => i && [0, 0.25, 0.5, 0.75, 1].some(t => inside(...G.lerp(r.path[i - 1], p, t), 1))));
    m.width = s.W = W - c.w - c.e; m.depth = s.D = D - c.n - c.s; shift(s, -c.w, -c.n, W, D); return s;
}

function survey(s, clear) {
    const m = s.map, g = groundGrid(m), { N, high, way, kind } = g, W = m.width, D = m.depth, free = new Uint8Array(W * D).fill(1), wall = new Uint8Array(W * D), level = new Float32Array(W * D), joins = [];
    const paint = (box, to, v) => { for (let y = Math.max(0, Math.floor(box[1] + 0.01)); y < Math.min(D, Math.ceil(box[3] - 0.01)); y++) for (let x = Math.max(0, Math.floor(box[0] + 0.01)); x < Math.min(W, Math.ceil(box[2] - 0.01)); x++) to[y * W + x] = v; }, shut = box => paint(box, free, 0);
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) { const i = (y * N + 1) * g.W + x * N + 1; level[y * W + x] = high[i]; if (WET.test(kind[i]) || way[i] === 1) shut([x - 1, y - 1, x + 2, y + 2]); }
    for (const r of m.roads || []) for (let i = 0; i + 1 < r.path.length; i++) { const [a, b] = [r.path[i], r.path[i + 1]], L = G.dist(a, b), k = (r.width || 7) / 2 + (r.walk ?? 2) + 0.6; for (let t = 0; t <= L; t += 0.8) { const p = G.lerp(a, b, t / L); shut([p[0] - k, p[1] - k, p[0] + k, p[1] + k]); } }
    for (const q of m.steps || []) { const run = q.run || (q.h1 - q.h0) / 0.8, w = (q.width || 2) / 2 + 1.2, p = t => G.place([[t, 0]], { x: q.x, y: q.y, rot: q.yaw || 0 })[0]; for (let t = -3.4; t <= run + 3.4; t += 0.8) { const [x, y] = p(t); shut([x - w, y - w, x + w, y + w]); } joins.push([p(-0.8), p(run + 0.8)], [p(0.3), p(run / 2)]); }
    for (const b of m.buildings) {
        const at = { x: b.x || 0, y: b.y || 0, rot: b.rot || 0 };
        if (b.blocks?.length && !b.within && !b.buried) for (const k of b.blocks) { const q = G.place(G.place(G.shapeRing(k), { x: k.x || 0, y: k.y || 0, rot: k.rot || 0 }), at), box = [Math.min(...q.map(p => p[0])), Math.min(...q.map(p => p[1])), Math.max(...q.map(p => p[0])), Math.max(...q.map(p => p[1]))]; shut([box[0] - clear, box[1] - clear, box[2] + clear, box[3] + clear]); if (!(k.from > 0)) paint(box, wall, 1); }
        for (const k of b.decks || []) { const q = G.shapeArea(k, at).flat(2); if (q.length) shut([Math.min(...q.map(p => p[0])) - 2, Math.min(...q.map(p => p[1])) - 2, Math.max(...q.map(p => p[0])) + 2, Math.max(...q.map(p => p[1])) + 2]); }
        if (b.structure) for (const q of b.walls || []) for (let i = 0; i + 1 < q.path.length; i++) { const [a, e] = G.place([q.path[i], q.path[i + 1]], at), L = G.dist(a, e); for (let t = 0; t <= L; t += 0.8) { const p = G.lerp(a, e, L ? t / L : 0); shut([p[0] - 1.2, p[1] - 1.2, p[0] + 1.2, p[1] + 1.2]); } }
        for (const q of b.stairs || []) for (let t = -2.4; t <= (q.run || 4) + 2.4; t += 0.8) { const [x, y] = G.place(G.place([[t, 0]], { x: q.x, y: q.y, rot: q.yaw || 0 }), at)[0]; shut([x - 1.8, y - 1.8, x + 1.8, y + 1.8]); }
        for (const q of b.ladders || []) { const [[x, y], u, v] = G.place([[q.x, q.y], [q.x + Math.cos((q.yaw || 0) * G.DEG), q.y + Math.sin((q.yaw || 0) * G.DEG)], [q.x - Math.cos((q.yaw || 0) * G.DEG), q.y - Math.sin((q.yaw || 0) * G.DEG)]], at); shut([x - 2, y - 2, x + 2, y + 2]); joins.push([u, v]); }
    }
    const often = new Map(); for (const v of level) { const k = Math.round(v * 2); often.set(k, (often.get(k) || 0) + 1); } const usual = [...often].sort((a, b) => b[1] - a[1])[0][0] / 2; for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) if (level[y * W + x] < usual - 0.6) shut([x - 2, y - 2, x + 3, y + 3]);
    for (const p of m.props) if (p.main || /^w_/.test(p.kind)) shut([p.x - 3, p.y - 3, p.x + 3, p.y + 3]); for (const p of m.spawns.player) shut([p[0] - 5, p[1] - 5, p[0] + 5, p[1] + 5]); for (const p of m.spawns.enemy) shut([p.x - 2, p.y - 2, p.x + 2, p.y + 2]);
    const o = m.objective; if (o?.zone) shut([o.zone.x0 - 2.4, o.zone.y0 - 2.4, o.zone.x1 + 2.4, o.zone.y1 + 2.4]); if (o?.item) shut([o.item.x - 2, o.item.y - 2, o.item.x + 2, o.item.y + 2]);
    for (const v of m.voids || []) { const q = G.shapeArea(v).flat(2); if (q.length) { const box = [Math.min(...q.map(p => p[0])), Math.min(...q.map(p => p[1])), Math.max(...q.map(p => p[0])), Math.max(...q.map(p => p[1]))]; paint(box, wall, 1); shut(box); } }
    const links = new Map(); for (const [a, b] of joins) { const i = Math.floor(a[1]) * W + Math.floor(a[0]), j = Math.floor(b[1]) * W + Math.floor(b[0]); (links.get(i) || links.set(i, []).get(i)).push(j); (links.get(j) || links.set(j, []).get(j)).push(i); }
    const reach = () => { const p = m.spawns.player[0] || [W / 2, D / 2], from = Math.floor(p[1]) * W + Math.floor(p[0]), seen = new Uint8Array(W * D), queue = [from]; seen[from] = 1; for (let n = 0; n < queue.length; n++) { const i = queue[n], x = i % W, y = (i - x) / W; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + u, Y = y + v, j = Y * W + X; if (X < 0 || Y < 0 || X >= W || Y >= D || seen[j] || wall[j] || Math.abs(level[j] - level[i]) > 0.7) continue; seen[j] = 1; queue.push(j); } for (const j of links.get(i) || []) if (j >= 0 && j < W * D && !seen[j] && !wall[j]) { seen[j] = 1; queue.push(j); } } return seen; };
    return { W, D, free, wall, level, reach, paint };
}
function deepest(q, side, most, least) {
    const { W, D, free } = q, flat = side === 'n' || side === 's', L = flat ? W : D, T = Math.floor((flat ? D : W) * most.deep), up = new Array(L).fill(0), cell = (a, t) => (side === 'n' ? t * W + a : side === 's' ? (D - 1 - t) * W + a : side === 'w' ? a * W + t : a * W + W - 1 - t);
    for (let a = 0; a < L; a++) while (up[a] < T && free[cell(a, up[a])]) up[a]++; let best = null; const wide = Math.floor(L * most.wide);
    for (let a = 0; a < L; a++) { let low = up[a]; for (let e = a; e < L && e - a < wide; e++) { low = Math.min(low, up[e]); if (low < least.deep) break; const w = e - a + 1; if (w < least.wide) continue; const corner = a === 0 || e === L - 1, v = w * low * (corner ? 1.35 : 1) * (Math.min(w, low) >= 9 ? 1.2 : 1); if (!best || v > best.v) best = { v, corner, side, box: side === 'n' ? [a, 0, w, low] : side === 's' ? [a, D - low, w, low] : side === 'w' ? [0, a, low, w] : [W - low, a, low, w] }; } }
    return best;
}
export function silhouette(s, { share = 0.8, most = 5, deep = 0.34, wide = 0.6, kinds = ['lot', 'grove', 'stock'], clear = 3, least = { deep: 5, wide: 8 } } = {}) {
    const m = s.map, q = survey(s, clear), { W, D, free, wall, paint } = q, order = s.shuffle(kinds), bites = []; let left = W * D * (1 - share), before = q.reach();
    for (let n = 0; n < most * 3 && bites.length < most && left > 40; n++) {
        const best = SIDES.map(k => deepest(q, k, { deep, wide }, least)).filter(Boolean).sort((a, b) => b.v - a.v)[0]; if (!best) break; let [x, y, w, d] = best.box; if (w * d > left * 1.5) { if (w > d) { const to = Math.max(least.wide, Math.floor(left * 1.3 / d)); if (x + w >= W && x > 0) x += w - to; w = to; } else { const to = Math.max(least.wide, Math.floor(left * 1.3 / w)); if (y + d >= D && y > 0) y += d - to; d = to; } }
        const box = [x, y, x + w, y + d], held = wall.slice(); let gone = 0; for (let v = y; v < y + d; v++) for (let u = x; u < x + w; u++) if (before[v * W + u]) gone++; paint(box, wall, 1); const now = q.reach(), had = before.reduce((a, v) => a + v, 0), has = now.reduce((a, v) => a + v, 0);
        paint([x - 1, y - 1, x + w + 1, y + d + 1], free, 0); if (had - has - gone > 3) { wall.set(held); continue; }
        before = now; left -= w * d; const tall = Math.min(w, d) >= 6, pool = order.filter(k => k !== 'lot' || tall && Math.max(w, d) <= 26), kind = (pool.length ? pool : ['grove'])[bites.length % Math.max(1, pool.length)]; bites.push({ x, y, w, d, kind }); (m.voids ||= []).push({ id: `bite${bites.length}`, shape: 'box', x, y, w, d }); if (kind === 'lot') closed(s, bites.at(-1));
        m.props = m.props.filter(p => !(p.x > x - 0.8 && p.y > y - 0.8 && p.x < x + w + 0.8 && p.y < y + d + 0.8)); m.spawns.enemy = m.spawns.enemy.filter(p => !(p.x > x && p.y > y && p.x < x + w && p.y < y + d)); if (m.marks) m.marks = m.marks.filter(q => !q.path.some(p => p[0] > x - 0.2 && p[1] > y - 0.2 && p[0] < x + w + 0.2 && p[1] < y + d + 0.2));
    }
    m.frame = { ...m.frame, bites }; return s;
}
function closed(s, { x, y, w, d }) {
    const { width: W, depth: D } = s.map, pad = 0.5, x0 = x > 0 ? x + pad : x, y0 = y > 0 ? y + pad : y, x1 = x + w < W ? x + w - pad : x + w, y1 = y + d < D ? y + d - pad : y + d, bw = x1 - x0, bd = y1 - y0, floors = Math.min(bw, bd) > 8 && s.chance(0.6) ? 2 : 1, looks = s.map.buildings.filter(b => b.blocks?.length && !b.structure && !b.buried).map(b => b.skin), b = K.shell(s.pick(['Closed shop', 'Boarded house', 'Sealed store', 'Locked depot']), R(bw), R(bd), floors, { skin: 'downtown', material: 'brick' }).block('a', { shape: 'box', w: R(bw), d: R(bd), from: 0, to: floors - 1 });
    const h = levelOf(s.map, x + w / 2, y + d / 2); for (const [side, L, on] of [['n', bw, y > 0], ['s', bw, y + d < D], ['w', bd, x > 0], ['e', bd, x + w < W]]) if (on) for (let l = 0; l < floors; l++) { const n = Math.max(1, Math.floor(L / 5.4)); for (let i = 0; i < n; i++) b.open('shutter', 'a', { side, at: (i + 0.5) / n }, l, l ? { w: 2, h: 1.5, sill: 0.9 } : { w: 2.8, h: 2.3 }); }
    const doc = K.plain(b), n = s.map.buildings.length + 1; Object.assign(doc, { id: `lot${n}`, x: R(x0), y: R(y0), rot: 0, h: Math.abs(h - 0.12) > 0.1 ? R(h + 0.08) : doc.h, solid: true, ...(looks.length ? { skin: s.pick(looks) } : {}) }); s.map.buildings.push(doc);
}

export function sidesFor(s, sides) {
    const m = s.map, list = Array.isArray(sides) ? sides : DEFAULTS[m.outside] || DEFAULTS.plain, out = {}; SIDES.forEach((k, i) => { out[k] = list[i % list.length]; });
    m.frame = { bites: [], ...m.frame, sides: out }; return s;
}
export function dams(s) {
    const m = s.map, flood = k => /^(water|river)$/.test(FRAMES[k]?.shape || ''), f = m.frame; if (!f || !(Object.values(f.sides || {}).some(flood) || (f.bites || []).some(b => flood(b.kind)))) return s;
    const g = groundGrid(m), { N } = g, W = m.width, D = m.depth, low = (x, y) => { const i = g.cell(Math.floor(x * N), Math.floor(y * N)); return g.high[i] < -1.6; };
    for (const side of SIDES) { const flat = side === 'n' || side === 's', L = flat ? W : D; let from = null; for (let a = 0; a <= L; a++) { const deep = a < L && (flat ? low(a + 0.5, side === 'n' ? 0.5 : D - 0.5) : low(side === 'w' ? 0.5 : W - 0.5, a + 0.5)); if (deep && from == null) from = a; if (!deep && from != null) { m.ground.push({ id: `dam${m.ground.length}`, shape: 'box', x: flat ? from : side === 'w' ? 0 : W - 0.5, y: flat ? (side === 'n' ? 0 : D - 0.5) : from, w: flat ? a - from : 0.5, d: flat ? 0.5 : a - from, h: 0.12, surface: 'concrete', rail: true }); from = null; } } }
    return s;
}
export function shape(s, form) {
    const m = s.map; if (!form || ['dark', 'roofs'].includes(m.outside)) return s; if (form.cut) trim(s, form.cut); if (m.outside !== 'void') sidesFor(s, form.sides);
    if (form.share < 1) silhouette(s, { share: form.share, kinds: m.outside === 'void' ? ['gap'] : form.kinds }); return s;
}
