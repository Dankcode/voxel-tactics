import { fullSearch } from '../world/PathSearch.js';
import { streetClearance } from '../world/RoadMarkingFormula.js';
import { buildingBudget } from './ExteriorSolver.js';
import { coverAt, COVER } from '../voxel/Cover.js';
import { DEAD_GROUND_MAX, DEAD_REACH } from '../mission/MissionMetrics.js';

export const GRADE_PASS = 8;
export const GRADE_MAX = 10;

const SOFT = new Set(['tree', 'bollard', 'car', 'fence', 'hedge', 'chainlink', 'privacy_fence', 'hydrant', 'street_sign', 'jersey', 'barrier']);
const STORY_FLOOR = 2.5;
const LEVEL_MIN_NODES = 12;
export const EMPTY_PATCH_MAX = DEAD_GROUND_MAX;
export const EMPTY_REACH = DEAD_REACH;

export const GRADE_CRITERIA = Object.freeze([
    { id: 'cover', label: 'Cover along the route', test: c => c.coverGap <= 6 && c.outdoorCover >= 0.22 },
    { id: 'advance', label: 'Advance never fully exposed', test: c => c.advanceExposure <= 7 },
    { id: 'sightlines', label: 'Mid-range sightlines', test: c => c.sightlineMedian >= 4.5 && c.sightlineMedian <= 14 },
    { id: 'flanks', label: 'Two or more flank lanes', test: c => c.lanes >= 2 },
    { id: 'contact', label: 'Safe spawn, delayed first contact', test: c => c.spawnSafe >= 1 && c.firstContact >= 12 },
    { id: 'buildings', label: 'Few, large buildings', test: c => c.buildings <= c.budget + 1 && (c.buildings === 0 || c.meanFootprint >= 140) },
    { id: 'open', label: 'No dead open ground', test: c => c.emptyPatch <= EMPTY_PATCH_MAX },
    { id: 'clutter', label: 'Lived-in clutter, not clean', test: c => c.storyPer100 >= STORY_FLOOR },
    { id: 'depth', label: 'Three or more fighting levels', test: c => c.levels >= 3 },
    { id: 'props', label: 'Props clear of junctions and doors', test: c => c.badProps <= Math.max(1, Math.floor(c.props * 0.03)) }
]);

function exteriorDoorRing(mission) {
    const ring = new Set();
    for (const b of mission.buildings || []) for (const d of b.doors || []) {
        if (d.storey && !d.escape) continue;
        for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) ring.add(`${d.x + dx},${d.y + dy}`);
    }
    return ring;
}

export function badPropCells(mission, layout) {
    const pieces = (layout?.pieces || []).filter(p => !SOFT.has(p.base));
    const clear = streetClearance(mission.store).near, doors = exteriorDoorRing(mission);
    const inside = (x, y) => (mission.buildings || []).some(b => x >= b.x0 && x < b.x0 + b.w && y >= b.y0 && y < b.y0 + b.d);
    const bad = [];
    for (const p of pieces) {
        const cells = p.cells || [[p.x, p.y]];
        if (cells.some(([x, y]) => !inside(x, y) && (clear.has(`${x},${y}`) || doors.has(`${x},${y}`)))) bad.push(p);
    }
    return { bad, total: pieces.length };
}

export function emptyPatch(mission, search) {
    const store = mission.store, nodes = [];
    for (const k of search.costs.keys()) { const [x, y, z] = k.split(',').map(Number); if (store.roomAt(x, y, z + 1) < 0) nodes.push({ x, y, z }); }
    const key = n => `${n.x},${n.y},${n.z}`, byKey = new Map(nodes.map(n => [key(n), n])), dist = new Map(), queue = [];
    for (const n of nodes) { const c = coverAt(store, n.x, n.y, n.z); if (Math.max(c.n, c.e, c.s, c.w) >= COVER.HALF) { dist.set(key(n), 0); queue.push(n); } }
    const step = (n, f) => { for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const dz of [0, 1, -1]) { const m = byKey.get(`${n.x + dx},${n.y + dy},${n.z + dz}`); if (m) f(m); } };
    for (let i = 0; i < queue.length; i++) { const n = queue[i], d = dist.get(key(n)); step(n, m => { if (!dist.has(key(m))) { dist.set(key(m), d + 1); queue.push(m); } }); }
    const empty = nodes.filter(n => (dist.get(key(n)) ?? 99) >= EMPTY_REACH), seen = new Set(), emptySet = new Set(empty.map(key));
    let best = 0, at = null;
    for (const n of empty) {
        if (seen.has(key(n))) continue;
        const q = [n]; seen.add(key(n));
        for (let i = 0; i < q.length; i++) step(q[i], m => { const k = key(m); if (emptySet.has(k) && !seen.has(k)) { seen.add(k); q.push(m); } });
        if (q.length > best) { best = q.length; at = q[Math.floor(q.length / 2)]; }
    }
    return { size: best, at };
}

export function measureGrade(mission, { layout = null, family = null } = {}) {
    const m = mission.metrics || {};
    const buildings = (mission.buildings || []).filter(b => !b.wing);
    const search = fullSearch(mission.store, mission.spawns.player[0]);
    const perZ = new Map();
    for (const k of search.costs.keys()) { const z = +k.slice(k.lastIndexOf(',') + 1); perZ.set(z, (perZ.get(z) || 0) + 1); }
    const levels = [...perZ.values()].filter(n => n >= LEVEL_MIN_NODES).length;
    const story = (mission.visual?.decor || []).length + (layout?.pieces || []).filter(p => p.story || p.clutter).length;
    const { bad, total } = badPropCells(mission, layout);
    return {
        coverGap: m.coverGap ?? 99, outdoorCover: m.outdoorCover ?? 0, advanceExposure: m.advanceExposure ?? 99,
        sightlineMedian: m.sightlineMedian ?? 0, lanes: m.lanes ?? 0, spawnSafe: m.spawnSafe ?? 0, firstContact: m.firstContact ?? 0,
        buildings: buildings.length, budget: buildingBudget(family || mission.meta?.plot),
        meanFootprint: buildings.length ? buildings.reduce((s, b) => s + b.w * b.d, 0) / buildings.length : 0,
        storyPer100: search.costs.size ? story / search.costs.size * 100 : 0,
        levels, badProps: bad.length, props: total, emptyPatch: emptyPatch(mission, search).size
    };
}

export function gradeMap(mission, ctx = {}) {
    const measures = measureGrade(mission, ctx);
    const items = GRADE_CRITERIA.map(c => ({ id: c.id, label: c.label, ok: !!c.test(measures) }));
    const score = items.filter(i => i.ok).length;
    return { score, max: GRADE_MAX, pass: score >= GRADE_PASS, items, measures };
}
