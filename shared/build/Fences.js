import * as G from './Geometry.js';
import { levelArea, smoothPath } from './Compile.js';
import { PROPS } from './Catalogue.js';

const HARD = /paving|cobble|concrete|slab|asphalt|gravel|boards|deck|tile/, STEP = 0.25, REACH = 2.25, INSET = 0.1, SPARE = 0.2, SHORT = 0.8, LONG = 4, R = v => Math.round(v * 100) / 100;
const reachOf = a => { const k = G.areaBounds(a); return Array.isArray(k) ? k : [k.x0, k.y0, k.x1, k.y1]; };
const drives = (p, o) => /road|yard/.test(p || '') && /road|yard/.test(o || '') && (p === 'road' || o === 'road');
const inBox = (k, x, y, m = 0) => x > k[0] - m && y > k[1] - m && x < k[2] + m && y < k[3] + m;
const offLine = (path, x, y) => { let best = 1e9; for (let i = 0; i + 1 < path.length; i++) { const a = path[i], b = path[i + 1], L = G.dist(a, b) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], t = Math.max(0, Math.min(L, (x - a[0]) * u[0] + (y - a[1]) * u[1])); best = Math.min(best, Math.hypot(x - a[0] - u[0] * t, y - a[1] - u[1] * t)); } return best; };

export function waysOf(map) {
    const roads = (map.roads || []).map(r => ({ path: smoothPath(r.path, r.curve !== false), half: (r.width || 7) / 2, walk: r.walk ?? 2 }));
    const plates = (map.ground || []).map(g => ({ g, a: G.shapeArea(g) })).filter(q => q.a.length).map(({ g, a }) => {
        const box = reachOf(a), w = box[2] - box[0], d = box[3] - box[1], thin = Math.min(w, d), hard = HARD.test(g.surface || 'paving');
        return { a, box, h: g.h ?? 0.12, ramp: !!g.ramp, kind: g.lane || g.drive ? 'road' : g.surface === 'asphalt' ? 'yard' : hard && !g.ramp && thin <= 4.2 && Math.max(w, d) >= thin * 2 ? 'path' : null };
    });
    const at = (x, y) => {
        if (roads.some(r => offLine(r.path, x, y) < r.half)) return { h: 0, kind: 'road' };
        for (let i = plates.length - 1; i >= 0; i--) { const q = plates[i]; if (inBox(q.box, x, y) && G.pointInArea(q.a, x, y)) return q; }
        return { h: 0.12, kind: roads.some(r => r.walk && offLine(r.path, x, y) < r.half + r.walk) ? 'walk' : null };
    };
    return { at, on: (x, y, h) => { const q = at(x, y); return q.kind && Math.abs(q.h - h) < 0.45 ? q.kind : null; } };
}

export function offRoads(map) {
    const ways = waysOf(map), homes = (map.buildings || []).filter(b => b.blocks?.length && !b.structure && !b.buried).map(b => { const a = levelArea(b, 0); return { a, box: reachOf(a) }; });
    const inside = (x, y) => homes.some(q => inBox(q.box, x, y, 0.35) && [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]].some(([u, v]) => G.pointInArea(q.a, x + u, y + v)));
    const scan = (a, b, h, off = 0) => {
        const L = G.dist(a, b), n = Math.max(1, Math.round(L / STEP)), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], v = [-u[1], u[0]], out = [];
        for (let i = 0; i < n; i++) { const s = (i + 0.5) * L / n, x = a[0] + u[0] * s + v[0] * off, y = a[1] + u[1] * s + v[1] * off, one = ways.on(x + v[0] * INSET, y + v[1] * INSET, h), two = ways.on(x - v[0] * INSET, y - v[1] * INSET, h); out.push({ s, x, y, v, kind: one && two ? one : null, near: one || two, gate: drives(ways.on(x + v[0] * 0.6, y + v[1] * 0.6, h), ways.on(x - v[0] * 0.6, y - v[1] * 0.6, h)), bad: Math.abs(ways.at(x, y).h - h) > 0.45 }); }
        return out;
    };
    const guards = (q, h) => [1, -1].some(k => ways.at(q.x + q.v[0] * k * 0.9, q.y + q.v[1] * k * 0.9).h < h - 0.6);
    const walled = (q, h) => [1, -1].some(k => [0.4, 0.9, 1.4].some(o => ways.at(q.x + q.v[0] * k * o, q.y + q.v[1] * k * o).h > h + 0.9)), facing = q => [1, -1].some(k => [0.5, 1.2, 1.8].some(o => inside(q.x + q.v[0] * k * o, q.y + q.v[1] * k * o))), moved = new Set();
    let changed = 0;
    for (const b of map.buildings || []) {
        if (!b.structure || !b.walls?.length || b.rot) continue; const h = b.h ?? 0.12, place = p => [p[0] + (b.x || 0), p[1] + (b.y || 0)], walls = b.walls.filter(q => !(q.level > 0));
        for (const w of walls) for (let i = 0; i + 1 < w.path.length; i++) {
            const a = place(w.path[i]), e = place(w.path[i + 1]), L = G.dist(a, e); if (L < SHORT) continue; const now = scan(a, e, h), poor = now.filter(q => q.bad).length, on = now.filter(q => q.kind && !guards(q, h)); if (on.length * STEP < Math.min(LONG, L * 0.4)) continue;
            let best = null; for (let k = STEP; k <= REACH; k += STEP) for (const off of [k, -k]) { const there = scan(a, e, h, off); if (there.some(q => q.x < 0.3 || q.y < 0.3 || q.x > map.width - 0.3 || q.y > map.depth - 0.3 || inside(q.x, q.y)) || there.filter(q => q.bad).length > poor) continue; const left = there.filter(q => q.near).length; if (left < on.length * 0.4 && (!best || left < best.left - 2)) best = { off, left }; }
            if (!best) continue; const v = now[0].v, by = [v[0] * best.off, v[1] * best.off], ends = [w.path[i], w.path[i + 1]].map(p => p.slice());
            for (const q of walls) q.path = q.path.map(p => (ends.some(c => G.dist(c, p) < 0.05) ? [R(p[0] + by[0]), R(p[1] + by[1])] : p)); moved.add(w); changed++;
        }
        const kept = []; for (const w of b.walls) {
            if (w.level > 0) { kept.push(w); continue; } const total = w.path.slice(1).reduce((n, p, i) => n + G.dist(p, w.path[i]), 0), cuts = []; let from = 0, last = null;
            for (let i = 0; i + 1 < w.path.length; i++) { const L = G.dist(w.path[i], w.path[i + 1]); if (L < 0.01) continue; const list = scan(place(w.path[i]), place(w.path[i + 1]), h), half = L / list.length / 2; for (const q of list) if ((q.kind && q.kind !== 'yard' || q.gate || walled(q, h) || moved.has(w) && facing(q)) && !guards(q, h)) { const s = from + q.s; if (last && s - half - last[1] < SHORT) last[1] = s + half; else cuts.push(last = [s - half, s + half]); } from += L; }
            const gaps = cuts.filter(c => c[1] - c[0] > 0.2).map(c => [c[0] - SPARE, c[1] + SPARE]); if (!gaps.length) { kept.push(w); continue; } changed++; let s0 = 0, n = 0;
            for (const [c0, c1] of [...gaps, [total, total]]) { if (c0 - s0 >= SHORT) kept.push(piece(w, s0, c0, total, n++)); s0 = Math.max(s0, c1); }
        }
        b.walls = kept;
    }
    map.buildings = map.buildings.filter(b => !b.structure || b.walls?.length || b.decks?.length || b.stairs?.length || b.ladders?.length || b.props?.length || b.gaps?.length || b.openings?.length || b.posts?.length || !changed);
    map.props = map.props.filter(p => {
        if (p.kind !== 'hedge' || p.h > 1) return true; const a = (p.yaw || 0) * G.DEG, u = [Math.cos(a), Math.sin(a)], v = [-u[1], u[0]], half = PROPS.hedge.size[0] * (p.scale || 1) / 2 - 0.15, deep = PROPS.hedge.size[1] / 2 - 0.12, h = p.h ?? ways.at(p.x, p.y).h, free = (x, y) => [-1, 0, 1].every(k => [-1, 1].every(d => !/road|walk|path/.test(ways.on(x + u[0] * half * k + v[0] * deep * d, y + u[1] * half * k + v[1] * deep * d, h) || '')));
        if (free(p.x, p.y)) return true; changed++; for (let k = 0.5; k <= 1.5; k += 0.5) for (const d of [k, -k]) { const x = p.x + v[0] * d, y = p.y + v[1] * d; if (free(x, y) && !inside(x, y) && x > 1 && y > 1 && x < map.width - 1 && y < map.depth - 1 && Math.abs(ways.at(x, y).h - h) < 0.1) { p.x = R(x); p.y = R(y); return true; } } return false;
    });
    return changed;
}
function piece(w, s0, s1, total, n) {
    const path = []; let from = 0; const at = s => { let k = 0; for (let i = 0; i + 1 < w.path.length; i++) { const L = G.dist(w.path[i], w.path[i + 1]); if (s <= k + L + 1e-6 || i + 2 === w.path.length) return G.lerp(w.path[i], w.path[i + 1], Math.min(1, (s - k) / (L || 1))).map(R); k += L; } return w.path[0]; };
    path.push(at(s0)); w.path.forEach((p, i) => { if (i) from += G.dist(p, w.path[i - 1]); if (from > s0 + 0.05 && from < s1 - 0.05) path.push(p); }); path.push(at(s1));
    const openings = (w.openings || []).map(o => ({ o, s: (o.at ?? 0.5) * total, half: (o.w || 1.8) / 2 })).filter(q => q.s - q.half > s0 && q.s + q.half < s1).map(({ o, s }) => ({ ...o, at: Math.round((s - s0) / (s1 - s0) * 1000) / 1000 }));
    return { ...w, id: n ? `${w.id}${'abcdefghijk'[n - 1] || n}` : w.id, path, openings };
}
