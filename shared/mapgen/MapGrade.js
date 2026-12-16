import { fullSearch } from '../world/PathSearch.js';
import { streetClearance } from '../world/RoadMarkingFormula.js';
import { buildingBudget } from './ExteriorSolver.js';

export const GRADE_PASS = 8;
export const GRADE_MAX = 10;

const SOFT = new Set(['tree', 'bollard', 'car', 'fence', 'hedge', 'chainlink', 'privacy_fence', 'hydrant', 'street_sign', 'jersey', 'barrier']);
const STORY_FLOOR = 2.5;
const LEVEL_MIN_NODES = 12;

export const GRADE_CRITERIA = Object.freeze([
    { id: 'cover', label: 'Cover along the route', test: c => c.coverGap <= 6 && c.outdoorCover >= 0.22 },
    { id: 'advance', label: 'Advance never fully exposed', test: c => c.advanceExposure <= 7 },
    { id: 'sightlines', label: 'Mid-range sightlines', test: c => c.sightlineMedian >= 4.5 && c.sightlineMedian <= 14 },
    { id: 'flanks', label: 'Two or more flank lanes', test: c => c.lanes >= 2 },
    { id: 'contact', label: 'Safe spawn, delayed first contact', test: c => c.spawnSafe >= 1 && c.firstContact >= 12 },
    { id: 'density', label: 'Few buildings per map', test: c => c.buildings <= c.budget + 1 },
    { id: 'scale', label: 'Large open buildings', test: c => c.buildings === 0 || c.meanFootprint >= 140 },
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
        levels, badProps: bad.length, props: total
    };
}

export function gradeMap(mission, ctx = {}) {
    const measures = measureGrade(mission, ctx);
    const items = GRADE_CRITERIA.map(c => ({ id: c.id, label: c.label, ok: !!c.test(measures) }));
    const score = items.filter(i => i.ok).length;
    return { score, max: GRADE_MAX, pass: score >= GRADE_PASS, items, measures };
}
