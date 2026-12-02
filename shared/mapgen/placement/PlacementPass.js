// PLAN-17: run a theme's placement rules on a generated map (ExteriorCompiler calls this after the biome dressing).
// This is the adapter between map data and the pure engine in Placement.js: it finds the candidate cells for each
// rule's `where`, rejects cells near existing decor, doors and reserved cells, and appends the results to the
// map's decor (visual only — no voxel writes, so cover, paths and the tactical gates are untouched).
import { planPlacements } from './Placement.js';
import { PLACEMENT_RULES } from './PlacementRules.js';
import { surfaceZAt } from '../TerrainFeatures.js';

const ROAD = new Set(['asphalt', 'road', 'road_mark']);
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * @param m       the MapKit map being compiled (store, buildings, keep, ctx.decor, G)
 * @param opts    { layout, mats, ruleIds, seed }
 * @returns       the decor entries added
 */
export function runPlacementPass(m, { layout, mats, ruleIds = [], seed = 1 }) {
    const rules = ruleIds.map(id => PLACEMENT_RULES[id]).filter(r => r && (r.layer ?? 'decor') === 'decor');
    if (!rules.length) return [];
    const s = m.store, W = layout.width, D = layout.depth, G = m.G;
    const inside = (x, y) => layout.buildings.find(b => x >= b.x0 && x < b.x0 + b.w && y >= b.y0 && y < b.y0 + b.d) || null;
    const nearExit = (x, y) => layout.buildings.some(b => (b.exits || []).some(d => Math.hypot(b.x0 + d.x - x, b.y0 + d.y - y) < 2.2));
    const isRoad = (x, y) => x >= 0 && y >= 0 && x < W && y < D && ROAD.has(mats[x + y * W]);
    const groundZ = (x, y) => {
        if (m.keep.has(`${x},${y}`) || layout.terrain?.slopeMask?.[x + y * W] || m.connectorFootprint?.has?.(`${x},${y}`)) return null;
        const z = surfaceZAt(s, x, y, G);
        if (!s.inBounds(x, y, z + 2) || !s.isSolid(x, y, z) || s.get(x, y, z + 1) !== 0 || s.get(x, y, z + 2) !== 0) return null;
        const under = s.material(x, y, z);
        return under.liquid ? null : z;
    };
    const cache = new Map();
    const candidatesFor = where => {
        if (cache.has(where)) return cache.get(where);
        const out = [];
        for (let y = 1; y < D - 1; y++) for (let x = 1; x < W - 1; x++) {
            const b = inside(x, y);
            if (where === 'roof') {
                if (!b || b.lowRoof || b.closedRoof || x === b.x0 || y === b.y0 || x === b.x0 + b.w - 1 || y === b.y0 + b.d - 1) continue;
                const z = s.topSolid(x, y);
                if (z < 0 || !s.inBounds(x, y, z + 1) || s.roomAt(x, y, z + 1) >= 0 || s.material(x, y, z).liquid) continue;
                out.push({ x, y, z: z + 1 });
                continue;
            }
            if (b || nearExit(x, y)) continue;
            const z = groundZ(x, y);
            if (z == null) continue;
            const road = isRoad(x, y), roadBeside = N4.some(([dx, dy]) => isRoad(x + dx, y + dy));
            const wall = N4.find(([dx, dy]) => inside(x + dx, y + dy));
            if (where === 'sidewalk' && !road && roadBeside && !wall) out.push({ x, y, z: z + 1, yaw: 0 });
            else if (where === 'road_edge' && road && N4.some(([dx, dy]) => !isRoad(x + dx, y + dy) && x + dx > 0 && y + dy > 0 && x + dx < W - 1 && y + dy < D - 1)) out.push({ x, y, z: z + 1, yaw: 0 });
            else if (where === 'wall_outside' && !road && wall) out.push({ x, y, z: z + 1, yaw: Math.atan2(-wall[0], -wall[1]) });
            else if (where === 'open_ground' && !road && !roadBeside && !wall) out.push({ x, y, z: z + 1 });
        }
        cache.set(where, out);
        return out;
    };
    const decor = m.ctx.decor, added = [];
    const occupied = (x, y, r) => decor.some(d => Math.hypot(d.x - x, d.y - y) < Math.max(r, 0.75));
    for (const rule of rules) {
        const placed = planPlacements(rule, candidatesFor(rule.where), { seed: `${seed}:${m.id}:${rule.id}`, occupied });
        for (const p of placed) {
            const d = { kind: p.kind, x: p.x, y: p.y, z: p.z, yaw: p.yaw, free: true, placement: rule.id };
            decor.push(d); added.push(d);
        }
    }
    return added;
}
