import * as G from './Geometry.js';
import { themeOf } from './Surfaces.js';
import { OPENINGS, PROPS, ROOM_STYLES, SURFACES, WALL_MATERIALS } from './Catalogue.js';
import { layoutRoom, overGap, ROOM_SETS } from './RoomSets.js';
import { materialByKey } from '../voxel/Materials.js';
import { ruin } from './Ruin.js';
import { untangle } from './Overlaps.js';

export const WALL = 0.24, INNER = 0.14, SLAB = 0.24;
export const SECTION = 1.6;
const FLOOR_TILE = 1.6;
export const LEVEL_HEIGHT = 3.2;
const STAIR_SLOPE = 0.8;

const LAMPS = new Set(['streetlight_double', 'sodium_mast', 'bollard_light', 'work_light', 'wall_sconce', 'pendant_lamp', 'floodlight', 'metro_strip', 'lab_core']);
const num = (v, d) => (Number.isFinite(v) ? v : d);
export const buildingLevels = b => (b.levels?.length ? b.levels : [{}]).map(l => ({ height: LEVEL_HEIGHT, ...l }));
export function levelHeights(b) {
    const out = [num(b.h, 0.2)];
    for (const l of buildingLevels(b)) out.push(out.at(-1) + l.height);
    return out;
}
export const blockRing = (b, block) => block.shape === 'rects' ? (G.shapeArea(block, b)[0]?.[0] || [[0, 0], [1, 0], [1, 1]]) : G.place(G.place(G.shapeRing(block), { x: block.x || 0, y: block.y || 0, rot: block.rot || 0 }), { x: b.x || 0, y: b.y || 0, rot: b.rot || 0 });
const covers = (block, level, count) => level >= num(block.from, 0) && level <= num(block.to, count - 1);
export const levelArea = (b, level, count = buildingLevels(b).length) => G.union((b.blocks || []).filter(k => covers(k, level, count)).map(k => G.shapeArea(k, { x: b.x || 0, y: b.y || 0, rot: b.rot || 0 })));

const MASS = { grove: [[1.6, 2.6]], heap: [[2.2, 1.7]], stock: [[1.6, 2.5]], bluff: [[1.6, 2.2], [3.4, 4.4]] };
const SILL = 1.1;
export function openingAnchor(b, block, o) {
    if (o.point) return G.place([o.point], { x: b.x || 0, y: b.y || 0, rot: b.rot || 0 })[0];
    let p;
    if (block.shape === 'round') { const a = num(o.angle, 0) * G.DEG; p = [Math.cos(a) * block.r, Math.sin(a) * block.r]; }
    else if (block.shape === 'poly') { const i = num(o.edge, 0) % block.points.length; p = G.lerp(block.points[i], block.points[(i + 1) % block.points.length], num(o.at, 0.5)); }
    else {
        const t = num(o.at, 0.5), { w, d } = block;
        p = { n: [w * t, 0], s: [w * t, d], w: [0, d * t], e: [w, d * t] }[o.side || 's'];
    }
    return G.place(G.place([p], { x: block.x || 0, y: block.y || 0, rot: block.rot || 0 }), { x: b.x || 0, y: b.y || 0, rot: b.rot || 0 })[0];
}

export function smoothPath(points, curve = true) {
    if (!curve || points.length < 3) return points;
    const out = [], P = i => points[Math.max(0, Math.min(points.length - 1, i))];
    for (let i = 0; i < points.length - 1; i++) {
        const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)], n = Math.max(2, Math.ceil(G.dist(b, c) / 1.5));
        for (let k = 0; k < n; k++) {
            const t = k / n, q = j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
            out.push([q(0), q(1)]);
        }
    }
    return [...out, points.at(-1)].map(G.roundPt);
}
export function ribbon(path, width) {
    const l = G.offsetLine(path, width / 2, false), r = G.offsetLine(path, -width / 2, false);
    return G.union(path.slice(0, -1).map((_, i) => G.area([l[i], l[i + 1], r[i + 1], r[i]].map(G.roundPt))));
}
export function arcPath(points, bulge = 0) {
    if (!bulge) return points;
    const out = [points[0]];
    for (let i = 0; i < points.length - 1; i++) {
        const a = points[i], b = points[i + 1], L = G.dist(a, b), n = Math.max(4, Math.ceil(L / 0.5)), nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L;
        for (let k = 1; k <= n; k++) { const t = k / n, off = 4 * bulge * t * (1 - t), p = G.lerp(a, b, t); out.push([p[0] + nx * off, p[1] + ny * off]); }
    }
    return out.map(G.roundPt);
}

const copyInfo = q => ({ ...q, ...Object.fromEntries(Object.entries(q).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, v.slice()])) });
export function compileMap(doc, memo = null) {
    const parts = [], warnings = [], lights = [], lamps = [], decor = [], paint = [], marks = [], buildings = [];
    const warn = (ref, text) => warnings.push({ ref, text });
    const lowest = Math.min(0, ...(doc.ground || []).map(g => num(g.h, 0)), ...(doc.buildings || []).map(b => num(b.h, 0)));
    const base = Math.ceil(-lowest) + 1;
    const add = p => {
        const m = materialByKey(p.mat);
        const part = { id: parts.length, kind: 'prop', look: 'props', whole: true, on: null, building: null, level: 0, ...p, material: m.id, hp: p.hp ?? (Number.isFinite(m.hp) ? m.hp : 0xffff) };
        part.maxHp = part.hp; parts.push(part);
        return part;
    };
    const H = h => h + base;

    const bounds = G.area([[0, 0], [doc.width, 0], [doc.width, doc.depth], [0, doc.depth]]);
    const pits = (doc.buildings || []).filter(b => !b.within).map(b => ({ id: b.id, h: num(b.h, 0.2), under: SURFACES[b.under]?.look || 'soil', buried: b.buried ? buildingLevels(b).length : 0, a: b.buried ? G.union(buildingLevels(b).map((_, l) => levelArea(b, l))) : levelArea(b, 0).map(poly => poly.map(r => G.offsetLine(r, -0.12, true).map(G.roundPt))) }));
    const risers = (doc.buildings || []).flatMap(b => levelHeights(b).slice(1).map((h, i) => ({ h, a: levelArea(b, Math.min(i + 1, buildingLevels(b).length - 1)) })));
    const steps = (doc.steps || []).map(s => {
        const h0 = num(s.h0, 0.12), h1 = num(s.h1, 2.4), run = num(s.run, (h1 - h0) / STAIR_SLOPE), width = num(s.width, 2), yaw = num(s.yaw, 0);
        return { s, at: [s.x, s.y], yaw, run, width, h0, h1, d: G.rotatePt([1, 0], yaw * G.DEG), foot: G.place([[0, -width / 2], [run, -width / 2], [run, width / 2], [0, width / 2]], { x: s.x, y: s.y, rot: yaw }).map(G.roundPt) };
    });
    const layers = [{ id: 'base', surface: doc.surface || 'paving', h: 0.12, a: bounds }];
    for (const g of doc.ground || []) {
        const a = G.shapeArea(g);
        layers.push({ id: g.id, surface: g.surface || 'paving', h: num(g.h, 0.12), a: G.intersect(a, bounds), ramp: g.ramp, ring: a.flat(2), way: !!(g.lane || g.drive || g.surface === 'asphalt') });
    }
    for (const r of doc.roads || []) {
        const path = smoothPath(r.path, r.curve !== false), width = num(r.width, 7);
        if (r.walk !== 0) layers.splice(1, 0, { id: `${r.id}/walk`, surface: 'paving', h: 0.12, a: G.intersect(ribbon(path, width + 2 * num(r.walk, 2)), bounds) });
        layers.push({ id: r.id, surface: r.surface || 'asphalt', h: 0, a: G.intersect(ribbon(path, width), bounds), way: true });
        if (r.paint !== false) paint.push({ path, width, base, area: ribbon(path, width) });
    }
    const voids = (doc.voids || []).map(v => G.shapeArea(v));
    const roadArea = G.union(layers.filter(l => l.h === 0).map(l => l.a));
    layers.forEach((l, i) => {
        const s = SURFACES[l.surface] || SURFACES.paving;
        const seen = G.subtract(l.a, ...layers.slice(i + 1).map(o => o.a), ...voids, ...steps.filter(s => l.h > s.h0 + 0.3).map(s => G.area(s.foot))), a = G.subtract(seen, ...pits.filter(p => p.h - l.h < 1).map(p => p.a));
        l.left = a; l.open = seen; l.look = s;
        let top = H(l.h);
        if (l.ramp) {
            const d = G.rotatePt([1, 0], num(l.ramp.dir, 0) * G.DEG), v = l.ring.map(p => p[0] * d[0] + p[1] * d[1]), lo = Math.min(...v), hi = Math.max(...v);
            top = p => H(l.h + (l.ramp.to - l.h) * Math.max(0, Math.min(1, (p[0] * d[0] + p[1] * d[1] - lo) / (hi - lo))));
        }
        l.top = top; l.heightAt = typeof top === 'number' ? () => l.h : p => top(p) - base; if (!a.length) return;
        add({ kind: 'ground', mat: s.mat, look: s.look, walk: true, whole: false, ref: `ground/${l.id}`, slope: !!l.ramp,
            solids: a.flatMap(poly => G.convexPieces(poly)).map(ring => G.solid(ring, 0, top)), outline: a, top: typeof top === 'number' ? top : null });
    });
    for (const p of pits) p.a = G.subtract(p.a, ...pits.filter(q => q.h < p.h - 1 && q.a.length).map(q => q.a));
    for (const p of pits) if (p.a.length) add({ kind: 'ground', mat: 'soil', look: p.under, walk: true, whole: false, ref: 'ground/under', slope: false, solids: p.a.flatMap(poly => G.convexPieces(poly)).map(ring => G.solid(ring, 0, H(p.h - 0.75))), outline: [], top: H(p.h - 0.75) });
    for (const b of doc.buildings || []) if (b.buried && buildingLevels(b).length > 1) {
        const F = levelHeights(b); let held = levelArea(b, 0);
        for (let l = 1; l < buildingLevels(b).length; l++) { const own = levelArea(b, l), bare = G.subtract(own, held), floor = Math.min(F[l], ...(b.decks || []).map(k => num(k.h, F[l])).filter(h => h > F[l - 1] + 1.5)); held = G.union([held, own]); if (bare.length) add({ kind: 'ground', mat: 'soil', look: 'soil', walk: true, whole: false, ref: 'ground/under', slope: false, solids: bare.flatMap(poly => G.convexPieces(poly)).map(ring => G.solid(ring, 0, H(floor - 0.6))), outline: [], top: H(floor - 0.6) }); }
    }
    function groundAt(x, y) { let top = 0.12; for (const l of layers) if (l.a.length && G.pointInArea(l.a, x, y)) top = l.heightAt ? l.heightAt([x, y]) : l.h; return top; }
    for (const s of steps) {
        const height = p => s.h0 + (s.h1 - s.h0) * ((p[0] - s.at[0]) * s.d[0] + (p[1] - s.at[1]) * s.d[1]) / s.run;
        add({ kind: 'stair', mat: 'stairs_stone', look: 'stair', walk: true, whole: false, slope: true, ref: `steps/${s.s.id}`, flight: { at: s.at, yaw: s.yaw, run: s.run, width: s.width, h0: H(s.h0), h1: H(s.h1), solid: true, cheeks: true }, solids: [G.solid(s.foot, H(Math.min(0, s.h0) - 0.1), p => H(height(p) + 0.001))] });
    }
    const landings = (doc.buildings || []).flatMap(b => [...(b.gaps || []).filter(q => q.h != null).map(q => [q.x, q.y, q.h]), ...(b.blocks?.length ? [] : b.ladders || []).map(l => [l.x + Math.cos((l.yaw || 0) * G.DEG) * 0.35, l.y + Math.sin((l.yaw || 0) * G.DEG) * 0.35, l.h1])].map(([x, y, h]) => ({ p: G.place([[x, y]], { x: b.x || 0, y: b.y || 0, rot: b.rot || 0 })[0], h })));
    doc.ground?.forEach(g => {
        const l = layers.find(o => o.id === g.id && o.ring), stone = g.rail === 'stone' || g.rail === 'ruin'; if (!g.rail || !l?.left) return;
        for (const poly of l.left) for (const ring of poly) for (const stretch of G.cutLine(ring, true, [], 1.6)) {
            const pts = strip(ring, true, stretch, ...(stone ? [-0.02, -0.4] : [-0.08, -0.14])), mid = centre(pts), out = nudge(ring, stretch, 0.35);
            if (out[0] < 0.4 || out[1] < 0.4 || out[0] > doc.width - 0.4 || out[1] > doc.depth - 0.4 || groundAt(...out) > l.h - 1) continue;
            if (pits.some(p => Math.abs(p.h - l.h) < 1 && G.pointInArea(p.a, ...out)) || risers.some(r => Math.abs(r.h - l.h) < 1 && G.pointInArea(r.a, ...out)) || steps.some(s => [0, s.run / 2, s.run].some(k => G.dist(mid, [s.at[0] + s.d[0] * k, s.at[1] + s.d[1] * k]) < s.width / 2 + (k === s.run ? 0.75 : 0.1)))) continue;
            if (landings.some(q => Math.abs(q.h - l.h) < 0.6 && G.dist(q.p, mid) < 1.4) || g.rail === 'ruin' && Math.abs(Math.sin(mid[0] * 7.3 + mid[1] * 3.9) * 91) % 1 < 0.3) continue;
            if (stone) { add({ kind: 'wall', parapet: true, mat: 'stone', look: 'bank', whole: true, ref: `ground/${g.id}`, h0: H(l.h), h1: H(l.h) + 0.86, line: pts, solids: pts.map(q => G.solid(q, H(l.h), H(l.h) + 0.86)) }); continue; }
            add({ kind: 'railing', mat: 'railing', look: 'metal', ref: `ground/${g.id}`, h0: H(l.h), h1: H(l.h) + 1.02, line: pts, solids: pts.map(q => G.solid(q, H(l.h), H(l.h) + 1.02)) });
        }
    });

    for (const m of doc.marks || []) marks.push({ path: m.path, width: num(m.width, 0.12), color: m.color === 'yellow' ? 'paint_yellow' : 'paint', dash: m.dash || null, h: num(m.h, groundAt(...m.path[0])) + base });
    if (memo) { const under = JSON.stringify([base, doc.surface, doc.ground, doc.roads, doc.steps, doc.voids, doc.skin]); if (memo.under !== under) { memo.clear(); memo.under = under; } }
    for (const b of doc.buildings || []) {
        const key = memo && JSON.stringify(b), known = memo?.get(key), lists = [parts, buildings, lights, lamps, decor, warnings, marks], from = lists.map(l => l.length);
        if (known) { known.forEach((l, i) => { for (const q of l) lists[i].push(i ? (i === 1 ? copyInfo(q) : { ...q }) : { ...q, id: parts.length }); }); continue; }
        compileBuilding(b); if (memo) memo.set(key, lists.map((l, i) => l.slice(from[i]).map(q => (i === 1 ? copyInfo(q) : { ...q }))));
    }

    function compileBuilding(b) {
        const ref = `buildings/${b.id}`, levels = buildingLevels(b), n = levels.length, F = levelHeights(b);
        const wallMat = WALL_MATERIALS[b.material] || 'concrete_wall';
        const areas = levels.map((_, l) => levelArea(b, l, n)).concat([[]]);
        const toMap = p => G.place([p], { x: b.x || 0, y: b.y || 0, rot: b.rot || 0 })[0];
        const box = G.areaBounds(areas.filter(a => a.length).flat().length ? G.union(areas) : [[[[b.x || 0, b.y || 0]]]]);
        const info = { id: b.id, name: b.name || b.id, solid: !!b.solid, ...(b.buried ? { buried: true } : {}), ...(b.within ? { within: b.within } : {}), structure: !b.blocks?.length, box, floors: F.map(H), levels: n, rot: b.rot || 0, finish: b.finish || null, theme: b.theme, inner: b.inner, rooms: (b.rooms || []).filter(q => ROOM_STYLES[q.style]).map(q => ({ level: num(q.level, 0), style: q.style, theme: q.theme, look: q.look, area: G.shapeArea({ shape: 'box', ...q }, { x: b.x || 0, y: b.y || 0, rot: b.rot || 0 }) })) };
        info.areas = areas.slice(0, n); buildings.push(info);
        const used = new Set(), sets = (b.rooms || []).filter(q => ROOM_SETS[q.set]);
        for (const q of sets) info.rooms.push({ id: q.id, level: num(q.level, 0), set: q.set, style: ROOM_SETS[q.set].style, theme: q.theme, look: q.look, area: G.shapeArea({ shape: 'box', x: q.x, y: q.y, w: q.w, d: q.d }, { x: b.x || 0, y: b.y || 0, rot: b.rot || 0 }) });

        const holes = levels.map(() => []).concat([[]]), torn = levels.map(() => []).concat([[]]), arrivals = (b.gaps || []).map(g => ({ p: toMap([g.x, g.y]), h: num(g.h, F[num(g.level, n)]) }));
        const stairs = (b.stairs || []).map(s => {
            const from = num(s.level, 0), h0 = num(s.h0, F[from]), h1 = num(s.h1, F[Math.min(n, from + 1)]), rise = h1 - h0;
            const yaw = num(s.yaw, 0) + (b.rot || 0), at = toMap([s.x, s.y]), width = num(s.width, 1.4);
            if (s.kind === 'spiral') {
                at[0] = Math.round(at[0]); at[1] = Math.round(at[1]);
                const r = Math.min(1.45, num(s.r, 1.45)), turns = Math.max(0.75, rise / 3.4), foot = G.place(G.shapeRing({ shape: 'round', r: r + 0.1 }), { x: at[0], y: at[1] });
                const end = (yaw * G.DEG + turns * Math.PI * 2);
                arrivals.push({ p: [at[0] + Math.cos(end) * (r + 0.4), at[1] + Math.sin(end) * (r + 0.4)], h: h1 }, { p: [at[0] + Math.cos(yaw * G.DEG) * (r + 0.4), at[1] + Math.sin(yaw * G.DEG) * (r + 0.4)], h: h0 });
                return { s, kind: 'spiral', at, yaw, r, turns, h0, h1, foot };
            }
            const run = num(s.run, rise / STAIR_SLOPE), rect = G.place([[0, -width / 2], [run, -width / 2], [run, width / 2], [0, width / 2]], { x: at[0], y: at[1], rot: yaw });
            const d = G.rotatePt([1, 0], yaw * G.DEG);
            arrivals.push({ p: [at[0] + d[0] * (run - 0.4), at[1] + d[1] * (run - 0.4)], h: h1, rim: true }, { p: [at[0] + d[0] * (run + 0.5), at[1] + d[1] * (run + 0.5)], h: h1 }, { p: [at[0] - d[0] * 0.5, at[1] - d[1] * 0.5], h: h0 });
            return { s, kind: 'straight', at, yaw, run, width, h0, h1, foot: rect, d };
        });
        for (const st of stairs) for (let l = 1; l <= n; l++) {
            if (F[l] <= st.h0 + 0.5 || F[l] > st.h1 + 0.05) continue;
            if (st.kind === 'spiral') { holes[l].push(G.area(st.foot)); continue; }
            const t0 = Math.max(0, Math.min(st.run, (F[l] - SLAB - 1.95 - (st.h1 - st.h0) / st.run - st.h0) / (st.h1 - st.h0) * st.run)), t1 = Math.min(st.run, (F[l] - st.h0) / (st.h1 - st.h0) * st.run), w = st.width / 2 + 0.05;
            holes[l].push(G.area(G.place([[t0, -w], [t1, -w], [t1, w], [t0, w]], { x: st.at[0], y: st.at[1], rot: st.yaw })));
        }
        for (const l of b.ladders || []) { const p = toMap([l.x, l.y]), d = G.rotatePt([1, 0], (num(l.yaw, 0) + (b.rot || 0)) * G.DEG); arrivals.push({ p: [p[0] + d[0] * 0.7, p[1] + d[1] * 0.7], h: num(l.h1, F[n]) }); }
        for (const h of b.hatches || []) { const a = G.shapeArea(h, { x: b.x || 0, y: b.y || 0, rot: b.rot || 0 }), l = num(h.level, 1); holes[l]?.push(a); if (h.rail === false) torn[l]?.push(a); }

        const railing = (a, h, level, r, skip = () => false) => {
            for (const poly of a) for (const ring of poly) for (const stretch of G.cutLine(ring, true, [], 1.1)) {
                const pts = strip(ring, true, stretch, -0.03, -0.09), mid = centre(pts);
                if (skip(mid, nudge(ring, stretch, 0.3)) || arrivals.some(q => !q.rim && Math.abs(q.h - h) < 0.6 && G.dist(q.p, mid) < 1.05)) continue;
                add({ kind: 'railing', mat: 'railing', look: 'metal', skin: b.skin, ref: r, building: b.id, level, h0: H(h), h1: H(h) + 1.02, line: pts, solids: pts.map(q => G.solid(q, H(h), H(h) + 1.02)) });
            }
        };

        for (let l = 0; l < n; l++) {
            const a = areas[l], f = F[l], c = F[l + 1] - (b.buried ? SLAB : 0), lref = `${ref}/levels/${l}`, skin = b.skin;
            innerWalls(l, f, c, skin);
            if (!a.length) continue;
            const cut = G.subtract(a, ...holes[l]);
            const flood = levels[l].flood, floorMat = l ? 'carpet' : 'oak_floor';
            const laid = info.rooms.filter(q => q.level === l), rest = laid.length ? G.subtract(cut, ...laid.map(q => q.area)) : cut, base = themeOf({ style: Array.isArray(b.finish) ? b.finish[l] : b.finish, theme: b.theme, look: b.inner })?.floor || levels[l].look || (l ? 'floor_upper' : 'floor');
            if (!b.solid) for (const [zone, look] of [[rest, base], ...laid.map(q => [G.intersect(cut, q.area), themeOf(q).floor])]) if (zone.length) for (const tile of G.tiles(zone, FLOOR_TILE)) add({ kind: 'floor', mat: flood || levels[l].floor || floorMat, look: flood || look, walk: true, whole: false, skin, ref: lref, building: b.id, level: l, solids: tile.flatMap(p => G.convexPieces(p)).map(r => G.solid(r, H(f - (l ? SLAB : 0.4)), H(f))) });
            if (l || b.over) railing(G.subtract(G.intersect(G.union(holes[l]), a), ...torn[l]), f, l, lref, m => !G.pointInArea(a, m[0], m[1]) || nearWall(a, m) || stairs.some(s => Math.abs(s.h1 - f) < 0.1 && s.kind === 'straight' && G.dist(m, [s.at[0] + s.d[0] * s.run, s.at[1] + s.d[1] * s.run]) < 0.5));

            const openings = (b.openings || []).filter(o => o.block && num(o.level, 0) === l).map(o => ({ o, block: (b.blocks || []).find(k => k.id === o.block) }));
            for (const { o, block } of openings) if (!block) warn(`${ref}/openings/${o.id}`, `Block "${o.block}" does not exist.`);
            for (const poly of a) for (const ring of poly) {
                const spans = [];
                for (const { o, block } of openings) {
                    if (!block || used.has(o.id)) continue;
                    const hit = attach(ring, true, openingAnchor(b, block, o), o);
                    if (!hit) continue;
                    used.add(o.id);
                    if (!hit.clear) warn(`${ref}/openings/${o.id}`, 'Does not fit on this wall: too close to a corner.');
                    else if (spans.some(q => q.s0 < hit.s1 + 0.1 && hit.s0 < q.s1 + 0.1)) warn(`${ref}/openings/${o.id}`, 'Overlaps another opening, so it is left out.');
                    else spans.push(hit);
                }
                wall(ring, true, spans, { t: WALL, outer: true, f, c, mat: wallMat, look: 'wall', ref: `${ref}/blocks`, level: l, b, skin });
            }
            for (const { o, block } of openings) if (block && !used.has(o.id)) { used.add(o.id); warn(`${ref}/openings/${o.id}`, 'This side was merged into another block, so the opening is hidden.'); }

            const exposed = G.subtract(a, areas[l + 1]);
            if (exposed.length) roof(exposed, l, F[l + 1], areas[l + 1]);
        }

        function innerWalls(l, f, c, skin) {
            for (const w of (b.walls || []).filter(w => num(w.level, 0) === l)) {
                const path = G.place(arcPath(w.path, w.bulge), { x: b.x || 0, y: b.y || 0, rot: b.rot || 0 }), spans = [], total = G.lineLength(path, false);
                for (const o of w.openings || []) {
                    const hit = attach(path, false, pointAt(path, num(o.at, 0.5) * total), o);
                    if (hit?.clear) spans.push(hit); else warn(`${ref}/walls/${w.id}`, 'An opening does not fit on this wall.');
                }
                const h0 = f + num(w.lift, 0), h1 = w.height ? h0 + w.height : c - SLAB;
                wall(path, false, spans, { t: num(w.thickness, INNER), f: h0, c: h1, mat: WALL_MATERIALS[w.material || 'drywall'], look: 'wall_inner', ref: `${ref}/walls/${w.id}`, level: l, b, skin: w.skin || skin, low: !!w.height && w.height < 2 });
            }
        }
        function roof(exposed, l, h, above) {
            const opt = b.roof || {}, rref = `${ref}/roof`, whole = !above.length;
            if (b.buried) { lids(exposed, l, h, rref); return; }
            if (opt.kind === 'none') return;
            if (opt.kind === 'gable' || opt.kind === 'dome') {
                const own = (b.blocks || []).filter(k => covers(k, l, n) && (whole ? !k.deck : k.pitch && num(k.to, n - 1) === l));
                for (const k of own) pitched(k, h, l, { ...opt, ...(k.along ? { along: k.along } : {}), ...(k.rise ? { rise: k.rise } : {}) }, rref);
                if (own.length) exposed = G.subtract(exposed, ...own.map(k => G.shapeArea(k, { x: b.x || 0, y: b.y || 0, rot: b.rot || 0 })));
                if (whole && !(b.blocks || []).some(k => k.deck) || !exposed.length) return;
            }
            const cut = G.subtract(exposed, ...holes[l + 1]), flush = l + 1 <= num(opt.flush, 0), look = flush ? opt.look || 'paving' : opt.edge === 'rail' ? opt.look || 'boards' : 'roof';
            railing(G.subtract(G.intersect(G.union(holes[l + 1]), exposed), ...torn[l + 1]), h, l + 1, rref, m => stairs.some(s => Math.abs(s.h1 - h) < 0.1 && s.kind === 'straight' && G.dist(m, [s.at[0] + s.d[0] * s.run, s.at[1] + s.d[1] * s.run]) < 0.5));
            for (const tile of G.tiles(cut, FLOOR_TILE)) add({ kind: 'floor', roof: true, mat: 'concrete', look, walk: true, whole: false, skin: b.skin, ref: rref, building: b.id, level: l + 1, solids: tile.flatMap(p => G.convexPieces(p)).map(r => G.solid(r, H(h - SLAB), H(h))) });
            if (opt.edge === 'rail') { railing(exposed, h, l + 1, rref, (m, out) => above.length && G.pointInArea(above, ...out) || Math.abs(groundAt(...out) - h) < 0.6); return; }
            const p = num(opt.parapet, 0.9);
            if (!(p > 0.05) || flush) return;
            for (const poly of exposed) for (const ring of poly) for (const stretch of G.cutLine(ring, true, [], SECTION)) {
                const quads = strip(ring, true, stretch, 0, -WALL), mid = centre(quads);
                if (above.length && G.pointInArea(above, ...nudge(ring, stretch, 0.2)) || Math.abs(groundAt(...nudge(ring, stretch, 0.4)) - h) < 0.6) continue;
                const ea = quads[0][0], eb = quads.at(-1)[1], el = G.dist(ea, eb) || 1, off = p => { const t = Math.max(0, Math.min(1, ((p[0] - ea[0]) * (eb[0] - ea[0]) + (p[1] - ea[1]) * (eb[1] - ea[1])) / el ** 2)); return G.dist(p, G.lerp(ea, eb, t)); };
                if (arrivals.some(q => Math.abs(q.h - h) < 0.6 && (!q.rim && G.dist(q.p, mid) < 1 || off(q.p) < 0.78))) continue;
                add({ kind: 'wall', parapet: true, mat: wallMat, look: 'wall', whole: true, skin: b.skin, ref: rref, building: b.id, level: l + 1, h0: H(h), h1: H(h + p), line: quads, outer: true, solids: quads.map(q => G.solid(q, H(h), H(h + p))) });
            }
        }
        function lids(exposed, l, h, rref) {
            const cut = G.subtract(exposed, ...holes[n]), others = pits.filter(p => p.id !== b.id && !p.buried);
            for (const q of layers) {
                const left = q.open?.length ? G.subtract(G.intersect(q.open, cut), ...others.filter(p => p.h - q.h < 1 && p.h > h).map(p => p.a)) : []; if (!left.length) continue;
                for (const poly of left) add({ kind: 'ground', lid: true, mat: q.look.mat, look: q.look.look, walk: true, whole: false, ref: rref, building: b.id, level: n, slope: !!q.ramp, solids: G.convexPieces(poly).map(r => G.solid(r, H(h - SLAB), q.top)), outline: [poly], top: typeof q.top === 'number' ? q.top : null });
            }
            if (l === n - 1) railing(G.subtract(G.union(holes[n]), ...torn[n]), F[n], n, rref, m => stairs.some(s => Math.abs(s.h1 - F[n]) < 0.1 && s.kind === 'straight' && G.dist(m, [s.at[0] + s.d[0] * s.run, s.at[1] + s.d[1] * s.run]) < 0.5));
        }
        function pitched(k, h, l, opt, rref) {
            const over = 0.35, tr = pts => G.place(G.place(pts, { x: k.x || 0, y: k.y || 0, rot: k.rot || 0 }), { x: b.x || 0, y: b.y || 0, rot: b.rot || 0 });
            if (k.shape === 'round') {
                const R = k.r + 0.1, rise = num(opt.rise, R * 0.6), N = Math.max(12, Math.ceil(R * 5)), bands = 5;
                for (let i = 0; i < bands; i++) {
                    const a0 = i / bands * Math.PI / 2, a1 = (i + 1) / bands * Math.PI / 2, r0 = R * Math.cos(a0), r1 = Math.max(0.02, R * Math.cos(a1)), z0 = h + rise * Math.sin(a0), z1 = h + rise * Math.sin(a1);
                    for (let g = 0; g < N; g += 2) {
                        const solids = [0, 1].map(q => {
                            const p = (r, i2) => [Math.cos(i2 / N * Math.PI * 2) * r, Math.sin(i2 / N * Math.PI * 2) * r], quad = tr([p(r0, g + q), p(r0, g + q + 1), p(r1, g + q + 1), p(r1, g + q)]);
                            const c0 = tr([[0, 0]])[0], mid = (r0 + r1) / 2, height = pt => { const r = G.dist(pt, c0) / Math.cos(Math.PI / N); return z0 + (z1 - z0) * Math.max(0, Math.min(1, (r0 - G.dist(pt, c0)) / (r0 - r1 || 1))); };
                            void mid;
                            return G.solid(quad, pt => H(height(pt) - 0.14), pt => H(height(pt)));
                        });
                        add({ kind: 'roof', mat: 'roof_metal', look: 'pitched', skin: b.skin, ref: rref, building: b.id, level: l + 1, solids });
                    }
                }
                return;
            }
            if (k.shape === 'poly' || k.shape === 'rects') { warn(rref, 'Pitched roofs need a box or round block.'); return; }
            const { w, d } = k, alongX = opt.along ? opt.along === 'x' : w >= d, span = alongX ? d : w, length = alongX ? w : d, rise = num(opt.rise, Math.min(2.6, span * 0.34));
            const pt = (u, v) => (alongX ? [u, v] : [v, u]), n2 = Math.max(1, Math.round((length + 2 * over) / 2));
            const inv = p => { const q = G.rotatePt([p[0] - (b.x || 0), p[1] - (b.y || 0)], -(b.rot || 0) * G.DEG), r = G.rotatePt([q[0] - (k.x || 0), q[1] - (k.y || 0)], -(k.rot || 0) * G.DEG); return alongX ? r[1] : r[0]; };
            const pitch = v => rise * (1 - Math.abs(v - span / 2) / (span / 2));
            for (let i = 0; i < n2; i++) for (const side of [0, 1]) {
                const u0 = -over + (length + 2 * over) * i / n2, u1 = -over + (length + 2 * over) * (i + 1) / n2, v0 = side ? span / 2 : -over, v1 = side ? span + over : span / 2;
                const slab = (a, e, q, w, low, high) => G.solid(tr([pt(a, q), pt(e, q), pt(e, w), pt(a, w)]), p => H(h + pitch(inv(p)) + low), p => H(h + pitch(inv(p)) + high)), eave = side ? [v1, v1 + 0.05] : [v0 - 0.05, v0], solids = [slab(u0, u1, v0, v1, -0.02, 0.14), slab(u0, u1, ...eave, -0.1, 0.12)];
                if (i === 0) solids.push(slab(u0 - 0.05, u0, v0, v1, -0.1, 0.17)); if (i === n2 - 1) solids.push(slab(u1, u1 + 0.05, v0, v1, -0.1, 0.17));
                add({ kind: 'roof', mat: 'roof_metal', look: 'pitched', skin: b.skin, ref: rref, building: b.id, level: l + 1, solids });
            }
            for (const u of [0, length - WALL]) for (const side of [0, 1]) {
                const v0 = side ? span / 2 : 0, v1 = side ? span : span / 2;
                add({ kind: 'wall', mat: wallMat, look: 'wall', outer: true, plain: true, skin: b.skin, ref: rref, building: b.id, level: l + 1, h0: H(h), h1: H(h + rise), solids: [G.solid(tr([pt(u, v0), pt(u + WALL, v0), pt(u + WALL, v1), pt(u, v1)]), H(h), p => H(h + Math.max(0.001, pitch(inv(p)))))] });
            }
        }

        const frame = { x: b.x || 0, y: b.y || 0, rot: b.rot || 0 }, deckH = d => num(d.h, F[num(d.level, 1)]), deckArea = new Map((b.decks || []).map(d => [d, G.shapeArea(d, frame)]));
        for (const d of b.decks || []) {
            const shape = deckArea.get(d), h = deckH(d), l = d.storey ?? Math.max(0, F.findLastIndex(v => v <= h + 0.05)), dref = `${ref}/decks/${d.id}`;
            if (!shape.length) continue;
            const own = areas[Math.min(l, n - 1)], inside = own.length && G.pointInArea(own, ...centre([G.convexPieces(shape[0])[0]]));
            const a = inside || !own.length ? shape : G.subtract(shape, own);
            const cut = G.subtract(a, ...stairs.filter(s => s.h1 >= h - 0.05 && s.h0 < h - 0.5).map(s => G.area(s.foot)));
            for (const tile of G.tiles(cut, FLOOR_TILE)) add({ kind: 'floor', deck: true, mat: d.material === 'timber' ? 'deck' : 'concrete', look: d.look || 'slab', walk: true, whole: false, skin: b.skin, ref: dref, building: b.id, level: l, solids: tile.flatMap(p => G.convexPieces(p)).map(r => G.solid(r, H(h - 0.18), H(h))) });
            const level = [...deckArea].filter(([o]) => o !== d && Math.abs(deckH(o) - h) < 0.3).map(([, v]) => v);
            if (d.rail !== false) railing(a, h, l, dref, (m, out) => nearWall(own, m) || level.some(v => G.pointInArea(v, ...out)));
            if (d.posts) for (const p of G.simplify(shape[0][0])) add({ kind: 'post', mat: 'steel_post', look: 'metal', ref: dref, building: b.id, level: 0, skin: b.skin, solids: [G.solid(G.place(G.shapeRing({ shape: 'round', r: 0.09 }), { x: p[0], y: p[1] }), H(0.05), H(h - 0.18))] });
        }

        for (const c of b.canopies || []) canopy(c);
        for (const c of b.chimneys || []) {
            const ring = (g = 0) => G.place([[-g, -g], [c.w + g, -g], [c.w + g, c.d + g], [-g, c.d + g]], frame && { x: c.x, y: c.y }).map(p => G.place([p], frame)[0]), top = num(c.h1, F[n] + 3), marks = [...F.slice(0, n), F[n], top].filter((v, i, a) => !i || v > a[i - 1] + 0.05);
            for (let i = 0; i + 1 < marks.length; i++) add({ kind: 'post', mat: 'brick', look: 'chimney', skin: b.skin, ref: `${ref}/chimneys/${c.id}`, building: b.id, level: Math.min(i, n), solids: [G.solid(ring(), H(i ? marks[i] : 0), H(marks[i + 1])), ...(i + 2 === marks.length ? [G.solid(ring(0.07), H(top), H(top + 0.14))] : [])] });
        }
        function canopy(c) {
            const cref = `${ref}/canopies/${c.id}`, l = num(c.level, 0), hi = num(c.h1, F[l + 1] - 0.12), lo = num(c.h0, hi - 0.62), side = c.side || 's', wide = side === 's' || side === 'n', span = wide ? c.d : c.w, run = wide ? c.w : c.d, over = 0.3, n2 = Math.max(1, Math.round((run + 2 * over) / 2.2));
            const at = (u, v) => { const o = side === 's' || side === 'e' ? v : span - v; return wide ? [c.x + u, c.y + o] : [c.x + o, c.y + u]; }, tr = pts => G.place(pts, frame);
            const depth = p => { const q = G.rotatePt([p[0] - frame.x, p[1] - frame.y], -frame.rot * G.DEG), o = wide ? q[1] - c.y : q[0] - c.x; return side === 's' || side === 'e' ? o : span - o; }, height = p => hi + (lo - hi) * depth(p) / span;
            const slab = (u0, u1, v0, v1, low, high) => G.solid(tr([at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]), p => H(height(p) + low), p => H(height(p) + high)), common = { mat: 'roof_metal', look: 'pitched', skin: b.skin, ref: cref, building: b.id, level: l + 1 };
            for (let i = 0; i < n2; i++) {
                const u0 = -over + (run + 2 * over) * i / n2, u1 = -over + (run + 2 * over) * (i + 1) / n2;
                add({ kind: 'roof', ...common, walk: true, slope: true, solids: [slab(u0, u1, 0, span + over, -0.08, 0.06), slab(u0, u1, span + over, span + over + 0.05, -0.16, 0.08)] });
            }
            const edge = lo - 0.08, posts = c.posts || Array.from({ length: Math.max(2, Math.round(run / 3) + 1) }, (_, i, a) => run * i / (a.length - 1));
            for (const u of posts) { const k = u < 0.2 ? 0.1 : u > run - 0.2 ? -0.1 : 0; add({ kind: 'post', mat: 'timber', look: 'trim', skin: b.skin, ref: cref, building: b.id, level: l, solids: [G.solid(tr([at(u + k - 0.08, span - 0.2), at(u + k + 0.08, span - 0.2), at(u + k + 0.08, span - 0.04), at(u + k - 0.08, span - 0.04)]), H(F[l] - 0.2), H(edge))] }); }
            add({ kind: 'roof', ...common, solids: [G.solid(tr([at(0, span - 0.2), at(run, span - 0.2), at(run, span - 0.04), at(0, span - 0.04)]), H(edge - 0.2), H(edge))] });
        }

        stairs.forEach(st => {
            const sref = `${ref}/stairs/${st.s.id}`, common = { kind: 'stair', mat: 'stairs_stone', look: st.s.look || 'stair', walk: true, whole: false, slope: true, skin: b.skin, ref: sref, building: b.id, level: num(st.s.level, 0) };
            if (st.kind === 'spiral') {
                const N = Math.ceil(st.turns * 16), inner = 0.22;
                for (let i = 0; i < N; i++) {
                    const a0 = st.yaw * G.DEG + st.turns * Math.PI * 2 * i / N, a1 = st.yaw * G.DEG + st.turns * Math.PI * 2 * (i + 1) / N, p = (r, a) => [st.at[0] + Math.cos(a) * r, st.at[1] + Math.sin(a) * r], h = st.h0 + (st.h1 - st.h0) * (i + 1) / N;
                    const low = H(h - (st.h1 - st.h0) / N), rail = i > 1 && i < N - 2 ? { edge: [[...p(st.r - 0.04, a0), low], [...p(st.r - 0.04, a1), H(h)]] } : {};
                    add({ ...common, step: true, ...rail, solids: [G.solid([p(inner, a0), p(st.r, a0), p(st.r, a1), p(inner, a1)].map(G.roundPt), H(h - 0.16), H(h))] });
                }
                add({ kind: 'post', mat: 'steel_post', look: 'metal', ref: sref, building: b.id, level: num(st.s.level, 0), skin: b.skin, solids: [G.solid(G.place(G.shapeRing({ shape: 'round', r: 0.16 }), { x: st.at[0], y: st.at[1] }), H(st.h0), H(st.h1 + 1))] });
                return;
            }
            const along = p => (p[0] - st.at[0]) * st.d[0] + (p[1] - st.at[1]) * st.d[1], height = p => st.h0 + (st.h1 - st.h0) * along(p) / st.run;
            const own = areas[Math.min(num(st.s.level, 0), n - 1)] || [], paths = (b.walls || []).filter(q => num(q.level, 0) === num(st.s.level, 0) && num(q.height, 9) > 1.4).map(q => q.path.map(toMap)), spot = (t, v) => { const r = G.rotatePt([st.run * t, v], st.yaw * G.DEG); return [st.at[0] + r[0], st.at[1] + r[1]]; };
            const sides = [-1, 1].map(k => ([0.2, 0.5, 0.8].every(t => { const q = spot(t, k * (st.width / 2 + 0.22)); return st.s.open !== true && nearWall(own, q) || paths.some(w => G.project(w, false, q).off < 0.4); }) ? 'wall' : 'open'));
            add({ ...common, flight: { at: st.at, yaw: st.yaw, run: st.run, width: st.width, h0: H(st.h0), h1: H(st.h1), solid: st.s.open !== true, sides },
                solids: [G.solid(st.foot, st.s.open ? p => H(Math.max(st.h0, height(p) - 0.45)) : H(st.h0), p => H(height(p) + 0.001))] });
        });
        for (const l of b.ladders || []) {
            const p = toMap([l.x, l.y]), yaw = num(l.yaw, 0) + (b.rot || 0), h0 = num(l.h0, num(l.level, null) != null ? F[l.level] : 0.12), h1 = num(l.h1, F[n]);
            add({ kind: 'ladder', mat: 'ladder', look: 'metal', skin: b.skin, ref: `${ref}/ladders/${l.id}`, building: b.id, level: 0, ladder: { at: p, yaw, h0: H(h0), h1: H(h1) }, solids: [G.solid(G.place([[-0.08, -0.25], [0.08, -0.25], [0.08, 0.25], [-0.08, 0.25]], { x: p[0], y: p[1], rot: yaw }), H(h0), H(h1 + 1))] });
        }
        const local = { x: 0, y: 0, rot: 0 }, plan = new Map(), areaAt = l => { if (!plan.has(l)) plan.set(l, levelArea({ ...b, ...local }, l, n)); return plan.get(l); }, gapAt = l => (x, y) => { const p = toMap([x, y]); return holes[l].some(a => G.pointInArea(a, p[0], p[1])); }, decks = (b.decks || []).map(k => ({ a: G.shapeArea(k), h: num(k.h, F[num(k.level, 1)]) })), bareAt = l => (x, y) => gapAt(l)(x, y) || !(l < n && G.pointInArea(areaAt(l), x, y)) && !G.pointInArea(areaAt(l - 1), x, y) && !decks.some(k => Math.abs(k.h - F[l]) < 0.3 && G.pointInArea(k.a, x, y));
        for (const q of sets) {
            const l = num(q.level, 0), set = ROOM_SETS[q.set], nx = Math.max(1, Math.round(q.w / 5)), ny = Math.max(1, Math.round(q.d / 5));
            for (const p of layoutRoom(b, q, F, areaAt, (k, o) => openingAnchor(local, k, o), [], gapAt(l))) prop(p, { x: b.x || 0, y: b.y || 0, rot: b.rot || 0 }, F[l], `${ref}/rooms/${q.id}/items/${p.id}`, b.id, l, b.skin);
            if (q.lamps !== false) for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) prop({ kind: set.lamp || 'strip_light', x: q.x + (i + 0.5) * q.w / nx, y: q.y + (j + 0.5) * q.d / ny }, { x: b.x || 0, y: b.y || 0, rot: b.rot || 0 }, F[l + 1] - 0.29, `${ref}/rooms/${q.id}/lamp`, b.id, l, b.skin);
        }
        for (const given of b.props || []) {
            let p = given; const on = p.h == null ? num(p.level, 0) : F.findIndex(f => Math.abs(f - p.h) < 0.05), what = PROPS[p.kind];
            if (on > 0 && what && !what.pillar && !what.ceiling && !what.hang && overGap(p, bareAt(on)) > 1) {
                p = [0.5, 1, 1.5].flatMap(k => [[k, 0], [-k, 0], [0, k], [0, -k]]).map(([dx, dy]) => ({ ...given, x: given.x + dx, y: given.y + dy })).find(q => !overGap(q, bareAt(on)));
                if (!p) { warn(`${ref}/props/${given.id}`, `${given.kind} stands over an opening in the floor and was left out.`); continue; }
            }
            prop(p, { x: b.x || 0, y: b.y || 0, rot: b.rot || 0 }, num(p.h, F[num(p.level, 0)]), `${ref}/props/${p.id}`, b.id, p.storey ?? (p.h == null ? num(p.level, 0) : Math.max(0, F.findLastIndex(f => f <= p.h + 0.05))), b.skin);
        }
    }

    function wall(line, closed, spans, o) {
        if (o.mat === 'glass' || o.mat === 'chainlink' || o.mat === 'railing') {
            const t = o.mat === 'glass' ? 0.04 : 0.03;
            for (const stretch of G.cutLine(line, closed, spans, SECTION)) {
                if (stretch.opening) continue;
                const quads = strip(line, closed, stretch, t, -t), common = { ref: o.ref, building: o.b.id, level: o.level, skin: o.skin, h0: H(o.f), h1: H(o.c), line: quads, solids: quads.map(q => G.solid(q, H(o.f), H(o.c))) };
                add(o.mat === 'glass' ? { kind: 'window', mat: 'glass', look: 'glass', opening: { panes: 1, h0: H(o.f), h1: H(o.c), sill: 0 }, ...common } : { kind: 'railing', mat: o.mat, look: 'metal', mesh: o.mat === 'chainlink', ...common });
            }
            return;
        }
        const { t, f, c } = o, common = { ref: o.ref, building: o.b.id, level: o.level, skin: o.skin };
        const off = closed ? [0, -t] : [t / 2, -t / 2], total = G.lineLength(line, closed), bends = closed ? [...G.hardCorners(line, true), total] : [], turn = v => bends.some(c => Math.abs(c - v) < 0.02);
        for (const stretch of G.cutLine(line, closed, spans, SECTION)) {
            const quads = strip(line, closed, stretch, ...off), op = stretch.opening;
            if (!op) { add({ kind: 'wall', mat: o.mat, look: o.look, low: !!o.low, outer: !!o.outer, s0: stretch.s0, ...(o.outer ? { bends: [turn(stretch.s0), turn(stretch.s0 + stretch.length)] } : {}), ...common, h0: H(f), h1: H(c), line: quads, solids: quads.map(q => G.solid(q, H(f), H(c))) }); continue; }
            const def = op.def, h0 = f + def.sill, h1 = !closed && c - f < 2.3 ? c : Math.min(c - (closed ? SLAB : 0.05), h0 + def.h), oref = o.outer ? `buildings/${o.b.id}/openings/${op.id}` : o.ref;
            const solids = [];
            if (def.sill > 0.02) solids.push(...quads.map(q => G.solid(q, H(f), H(h0))));
            if (c - h1 > 0.02) solids.push(...quads.map(q => G.solid(q, H(h1), H(c))));
            const opening = { ...def, h0: H(h0), h1: H(h1), line: quads, torn: !!def.torn };
            if (solids.length) add({ kind: 'wall', mat: o.mat, look: o.look, outer: !!o.outer, s0: stretch.s0, ...common, ref: oref, h0: H(f), h1: H(c), line: quads, opening, solids });
            if (def.fill === 'open') continue;
            const thin = strip(line, closed, stretch, (off[0] + off[1]) / 2 + 0.035, (off[0] + off[1]) / 2 - 0.035);
            const fill = { ...common, ref: oref, h0: H(h0), h1: H(h1), line: thin, opening, solids: thin.map(q => G.solid(q, H(h0), H(h1))) };
            if (def.fill === 'shut') { add({ ...fill, kind: 'wall', mat: 'siding', look: 'shutter', shut: true, outer: !!o.outer }); continue; }
            if (def.fill === 'glass') add({ ...fill, kind: 'window', mat: 'glass', look: 'glass' });
            else add({ ...fill, kind: 'door', mat: op.o.locked ? 'door_locked' : op.o.open ? 'door_open' : 'door', look: 'door', open: !!op.o.open && !op.o.locked, tiles: doorTiles(thin, f) });
        }
    }
    function attach(line, closed, p, o) {
        const def = { ...OPENINGS[o.kind || 'window'], ...Object.fromEntries(['w', 'h', 'sill', 'panes'].filter(k => Number.isFinite(o[k])).map(k => [k, o[k]])), kind: o.kind || 'window' }; if (def.fill === 'glass' && (def.sill > SILL || def.h < 1.05)) { const top = Math.max(def.sill + def.h, Math.min(def.sill, SILL) + 1.05); def.sill = Math.min(def.sill, SILL); def.h = top - def.sill; }
        let hit = G.project(line, closed, p);
        if (!hit || hit.off > 0.4) return null;
        if (def.sill < 0.1 && def.fill !== 'glass' && def.fill !== 'shut') {
            const q = pointAt(line, hit.s), wide = def.w >= 1.8, c = wide ? [Math.round(q[0]), Math.round(q[1])] : [Math.floor(q[0]) + 0.5, Math.floor(q[1]) + 0.5];
            const snapped = [c, [c[0] + 1, c[1]], [c[0] - 1, c[1]], [c[0], c[1] + 1], [c[0], c[1] - 1]].map(v => G.project(line, closed, v)).filter(v => v.off < 0.75).sort((a, b) => Math.abs(a.s - hit.s) - Math.abs(b.s - hit.s))[0];
            if (snapped && Math.abs(snapped.s - hit.s) < 1.1) hit = snapped;
        }
        const total = G.lineLength(line, closed), near = G.hardCorners(line, closed), lo = Math.max(closed ? 0 : 0.05, ...near.filter(s => s <= hit.s + 1e-6)), hi = Math.min(closed ? total : total - 0.05, ...near.filter(s => s > hit.s + 1e-6));
        const w = def.w / 2 + 0.12, slide = def.sill < 0.1 && def.fill !== 'glass' ? 0 : 1.2, s = Math.max(lo + w, Math.min(hi - w, hit.s));
        return { id: o.id, o, def, s0: s - def.w / 2, s1: s + def.w / 2, clear: hi - lo >= 2 * w && Math.abs(s - hit.s) <= slide + 0.01 };
    }
    function doorTiles(quads, f) {
        const a = quads[0][0], b = quads.at(-1)[1], n = Math.max(1, Math.round(G.dist(a, b))), out = [], c = centre(quads);
        void c;
        for (let i = 0; i < n; i++) { const p = G.lerp(G.lerp(a, quads[0][3], 0.5), G.lerp(b, quads.at(-1)[2], 0.5), (i + 0.5) / n); out.push([Math.floor(p[0]), Math.floor(p[1]), H(f) - 1]); }
        return out;
    }

    function blockAt(at, size, rot) { if (!size) return at; const turned = Math.abs(Math.round(rot / 90)) % 2, [w, d] = turned ? [size[1], size[0]] : size, snap = (v, n) => (Math.round(n) % 2 ? Math.floor(v) + 0.5 : Math.round(v)); return [snap(at[0], w), snap(at[1], d)]; }
    function pier(at, [w, d], rot, h0, h1) { const ring = m => G.place([[-w / 2 - m, -d / 2 - m], [w / 2 + m, -d / 2 - m], [w / 2 + m, d / 2 + m], [-w / 2 - m, d / 2 + m]], { x: at[0], y: at[1], rot }), cap = h1 - h0 > 2.4 && Math.min(w, d) > 0.8; return cap ? [G.solid(ring(0), h0, h1 - 0.34), G.solid(ring(0.12), h1 - 0.34, h1)] : [G.solid(ring(0), h0, h1)]; }
    function prop(p, frame, h, ref, building = null, level = 0, skin = null) {
        const def = p.kind === 'piece' ? { size: [num(p.w, 0), num(p.d, 0), num(p.tall, 0)], mat: p.mat || null, pieces: p.pieces || [[p.piece, 0, 0, 0]], round: p.round } : PROPS[p.kind];
        if (!def) { warn(ref, `Unknown prop "${p.kind}".`); return; }
        const rot = num(p.yaw, 0) + (frame.rot || 0), k = num(p.scale, 1), [w, d, tall] = def.size.map(v => v * k), block = def.block && k >= 0.55 && Math.abs(rot % 90) < 0.5 ? [p.w || 1, p.d || 1] : null, at = blockAt(G.place([[p.x, p.y]], frame)[0], block, rot);
        const model = { pieces: def.pieces, at: [at[0], at[1], H(h)], rot, scale: k, tint: p.tint || def.tint || null, ...(p.art || def.art ? { art: p.art || def.art } : {}), wreck: def.wreck || null, ...(def.boxes ? { boxes: def.boxes } : {}) };
        if (def.light) { const q = G.place([[def.light[0], def.light[1]]], { x: at[0], y: at[1], rot })[0]; lights.push({ x: q[0], y: q[1], h: H(h) + def.light[2] - (def.ceiling || 0), color: p.color || def.color || '#ffd9a0', ref }); lamps.push({ ref, kind: { ceiling_pendant: 'pendant_lamp', w_tube_light: 'metro_strip', w_highbay: 'hall_lamp' }[def.pieces[0][0]] || def.pieces[0][0], x: at[0] - 0.5, y: at[1] - 0.5, z: H(h) - (def.ceiling || 0), yaw: -rot * G.DEG, ...(p.color || def.lit ? { color: parseInt((p.color || def.lit).slice(1), 16) } : {}), ...(def.ceiling || def.hang ? { hang: true } : {}), ...(def.drop ? { drop: def.drop, level: 15 } : {}) }); }
        if (def.lamp || !def.light && LAMPS.has(def.pieces[0]?.[0])) lamps.push({ ref, kind: def.pieces[0][0], x: at[0] - 0.5, y: at[1] - 0.5, z: H(h), yaw: -rot * G.DEG });
        if (def.pillar) { const top = num(p.tall, tall); add({ kind: 'post', mat: def.mat, look: p.look || (block ? 'slab' : 'trim'), skin, ref, building, level, solids: pier(at, block ? block.map(v => v - 0.06) : [w, w], rot, H(h), H(h + top)) }); return; }
        if (def.rubble) {
            const chunks = [[-0.62, -0.1, 0.42, 0.5, 0.7, 12], [0.02, 0.12, 0.5, 0.46, 0.92, -24], [0.62, -0.08, 0.4, 0.44, 0.62, 38], [-0.3, 0.45, 0.32, 0.2, 0.34, 60], [0.42, 0.48, 0.3, 0.2, 0.28, -15], [0.3, -0.5, 0.34, 0.18, 0.36, 20]];
            const solids = chunks.map(([u, v, a, b, top, turn], i) => { const r = G.place(G.place([[-a, -b * 0.8], [a * 0.7, -b], [a, b * 0.6], [-a * 0.5, b]], { x: u, y: v, rot: turn }), { x: at[0], y: at[1], rot }).map(G.roundPt), c = G.place([[u, v]], { x: at[0], y: at[1], rot })[0], d = G.rotatePt([1, 0], (turn * 3 + i * 70 + rot) * G.DEG); return G.solid(r, H(h) - 0.1, q => H(h) + top * (0.86 + 0.32 * ((q[0] - c[0]) * d[0] + (q[1] - c[1]) * d[1]))); });
            add({ kind: 'post', prop: p.kind, mat: def.mat, look: 'slab', skin, ref, building, level, solids }); return;
        }
        if (!def.mat) { decor.push({ ref, kind: p.kind, model, building, level, skin, ceiling: !!def.ceiling, ...(def.hang ? { hang: true } : {}) }); return; }
        const ring = G.place(def.round ? G.shapeRing({ shape: 'round', r: w / 2 }) : [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], { x: at[0], y: at[1], rot });
        const height = def.solidH || tall, solids = [G.solid(ring, H(h), H(h) + (def.low ? def.low[0] : height))];
        if (def.low) solids.push(G.solid(G.place([[-w * 0.27, -d * 0.42], [w * 0.27, -d * 0.42], [w * 0.27, d * 0.42], [-w * 0.27, d * 0.42]], { x: at[0], y: at[1], rot }), H(h) + def.low[0], H(h) + height));
        add({ kind: 'prop', prop: p.kind, mat: def.mat, look: 'props', walk: !!def.walkTop, skin, ref, building, level, model, solids, ...(def.hp ? { hp: def.hp } : {}) });
    }
    for (const p of doc.props || []) { const on = !(p.h < -1) && pits.find(q => q.buried && G.pointInArea(q.a, p.x, p.y)); prop(p, {}, num(p.h, groundAt(p.x, p.y) + num(p.lift, 0)), `props/${p.id}`, on ? on.id : null, on ? on.buried : 0); }
    for (const b of doc.frame?.bites || []) for (const [inset, tall] of MASS[b.kind] || []) if (Math.min(b.w, b.d) > inset * 2 + 0.6) { const ring = [[b.x + (b.x > 0.1 ? inset : 0), b.y + (b.y > 0.1 ? inset : 0)], [b.x + b.w - (b.x + b.w < doc.width - 0.1 ? inset : 0), b.y + b.d - (b.y + b.d < doc.depth - 0.1 ? inset : 0)]], near = Math.min(...[[b.x - 0.5, b.y + b.d / 2], [b.x + b.w + 0.5, b.y + b.d / 2], [b.x + b.w / 2, b.y - 0.5], [b.x + b.w / 2, b.y + b.d + 0.5]].filter(([x, y]) => x > 0 && y > 0 && x < doc.width && y < doc.depth && !voids.some(a => G.pointInArea(a, x, y))).map(q => groundAt(...q)), 1e3); if (near > 900) continue; add({ kind: 'post', prop: 'colossus', mat: 'stone', look: 'colossus', ref: `frame/${b.kind}`, hp: 0xffff, colossal: true, solids: [G.solid([ring[0], [ring[1][0], ring[0][1]], ring[1], [ring[0][0], ring[1][1]]], H(near) - 1, H(near + tall))] }); }
    for (const q of doc.colossi || []) for (const f of q.feet || []) add({ kind: 'post', prop: 'colossus', mat: 'stone', look: 'colossus', ref: `colossi/${q.id}`, hp: 0xffff, colossal: true, solids: [G.solid(G.shapeRing({ shape: 'round', r: f.r }).map(p => G.roundPt([p[0] + f.x, p[1] + f.y])), H(f.h0 - 0.3), H(f.h1))] });
    for (const l of doc.lights || []) lamps.push({ kind: 'glow', x: l.x - 0.5, y: l.y - 0.5, z: H(num(l.h, 3)), yaw: 0, hang: true, level: Math.min(15, Math.round(num(l.range, 8) * 1.5)), range: num(l.range, 8), color: parseInt((l.color || '#ffd9a0').slice(1), 16) });
    for (const l of doc.lights || []) lights.push({ x: l.x, y: l.y, h: H(num(l.h, 3)), color: l.color || '#ffd9a0', range: l.range, power: l.power });

    const whole = untangle({ parts, decor, warn, buildings, lamps, lights }), top = Math.max(base + 6, ...whole.map(p => Math.max(...p.solids.map(s => s.z1))));
    const topAt = (x, y) => { for (let i = layers.length - 1; i >= 0; i--) if (layers[i].a.length && G.pointInArea(layers[i].a, x, y)) return { h: layers[i].heightAt ? layers[i].heightAt([x, y]) : layers[i].h, look: layers[i].look.look, surface: layers[i].surface, way: !!layers[i].way }; return { h: 0.12, look: 'paving', surface: 'paving', way: false }; };
    const done = { width: doc.width, depth: doc.depth, height: Math.ceil(top) + 2, base, parts: whole, buildings, warnings, lights, lamps, decor, paint, marks, roadArea, topAt };
    const scars = (doc.buildings || []).flatMap(b => (b.scars || []).map(s => { const [x, y] = G.place([[s.x, s.y]], { x: b.x || 0, y: b.y || 0, rot: b.rot || 0 })[0]; return { x, y, h: H(num(s.h, levelHeights(b)[num(s.level, 0)] + 1.6)), r: num(s.r, 3), building: b.id }; }));
    return scars.length ? ruin(done, scars) : done;
}

function strip(line, closed, stretch, out, inn) {
    const a = G.offsetLine(line, out, closed), b = G.offsetLine(line, inn, closed), n = line.length;
    return stretch.pieces.map(({ edge, t0, t1 }) => {
        const j = (edge + 1) % n, p0 = line[edge], p1 = line[j], L = G.dist(p0, p1), u = [(p1[0] - p0[0]) / L, (p1[1] - p0[1]) / L], nrm = [u[1], -u[0]];
        const at = (side, t, amount) => (t < 1e-4 ? side[edge] : t > 1 - 1e-4 ? side[j] : [p0[0] + u[0] * L * t + nrm[0] * amount, p0[1] + u[1] * L * t + nrm[1] * amount]);
        return [at(a, t0, out), at(a, t1, out), at(b, t1, inn), at(b, t0, inn)].map(G.roundPt);
    });
}
const centre = quads => { const p = quads.flat(); return [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length]; };
function pointAt(line, s) {
    for (let i = 0; ; i++) { const a = line[i % line.length], b = line[(i + 1) % line.length], L = G.dist(a, b); if (s <= L + 1e-9 || i > 2 * line.length) return G.lerp(a, b, L ? Math.min(1, s / L) : 0); s -= L; }
}
function nudge(line, stretch, by) {
    const { edge, t0, t1 } = stretch.pieces[Math.floor(stretch.pieces.length / 2)], a = line[edge], b = line[(edge + 1) % line.length], L = G.dist(a, b), p = G.lerp(a, b, (t0 + t1) / 2);
    return [p[0] + (b[1] - a[1]) / L * by, p[1] - (b[0] - a[0]) / L * by];
}
const nearWall = (a, p) => a.some(poly => poly.some(r => G.project(r, true, p).off < 0.35));
