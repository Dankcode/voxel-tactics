import { MAT, materialById } from '../voxel/Materials.js';
import { hashString } from '../util/Rng.js';
import { streetClearance } from '../world/RoadMarkingFormula.js';

const unit = s => (hashString(s) >>> 0) / 4294967296;
const SIDES = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };

export const GRIME_LEVEL = Object.freeze({
    highway_viaduct: 1.4, highway_overpass: 1.3, industrial: 1.3, harbor: 1.2, canal_district: 1.2, tunnel_pass: 1.0, sewer_works: 1.5, metro_line: 1.0,
    old_quarter: 1.0, downtown: 1.0, undercity: 1.0, border_crossing: 1.0, military_outpost: 0.8, cartel_compound: 0.7, mountain_village: 0.8, airfield: 0.9,
    hillside_avenue: 0.9, suburb: 0.6, medical_district: 0.6, prison_complex: 1.1, skyscraper_rooftop: 0.5, lab_descent: 1.4
});

export const OCCUPANT_DECO = Object.freeze({
    residential: ['trash_bags', 'pipe_run', 'wall_vent', 'trash_bags'],
    commercial: ['graffiti', 'trash_bags', 'pipe_run', 'wall_vent'],
    industrial: ['pallet_stack', 'pipe_run', 'graffiti', 'pallet_stack'],
    civic: ['pipe_run', 'wall_vent', 'trash_bags'],
    rural: ['pallet_stack', 'trash_bags', 'pipe_run'],
    military: ['pallet_stack', 'pipe_run', 'wall_vent']
});

const OCCUPANT_OF = Object.freeze({
    residential: 'residential', hillside: 'residential', park: 'residential', historic: 'commercial', commercial: 'commercial', highrise: 'commercial',
    industrial: 'industrial', dock: 'industrial', yard: 'industrial', canal: 'industrial', basin: 'industrial', desert: 'military', highland: 'rural'
});

export const GRIME_BY_GROUND = Object.freeze({
    asphalt: ['cracks', 'puddle', 'litter', 'cracks'], road: ['cracks', 'puddle'], road_mark: ['cracks'], concrete: ['litter', 'cracks', 'puddle', 'weeds'],
    paving: ['litter', 'weeds', 'cracks'], cobble: ['weeds', 'litter', 'puddle'], stone_floor: ['litter', 'cracks'], gravel: ['weeds', 'litter'],
    dirt: ['weeds', 'puddle'], sand: ['litter'], grate: ['puddle', 'papers'], tile_dark: ['papers', 'litter', 'cracks'], carpet: ['papers'], ceramic: ['papers']
});

export function occupantFor(building) {
    if (['police_precinct', 'library', 'civic_hall', 'clinic', 'fire_station'].includes(building.program)) return 'civic';
    return OCCUPANT_OF[building.district] || 'commercial';
}

function standZ(store, x, y, near) {
    const surfs = store.surfaces(x, y).filter(s => s.headroom >= 2);
    if (!surfs.length) return null;
    const s = surfs.reduce((a, b) => (Math.abs(b.z - near) < Math.abs(a.z - near) ? b : a));
    return Math.abs(s.z - near) <= 1 ? s.z : null;
}

export function dressStory(mission, { family = null, seed = 1 } = {}) {
    const store = mission.store, decor = mission.visual.decor, G = mission.meta?.streetDatum ?? store.datum ?? 1;
    const level = GRIME_LEVEL[family] ?? 1;
    const buildings = mission.buildings || [];
    const inside = (x, y) => buildings.some(b => x >= b.x0 && x < b.x0 + b.w && y >= b.y0 && y < b.y0 + b.d);
    const clear = streetClearance(store).near;
    const taken = new Set(decor.map(d => `${Math.round(d.x)},${Math.round(d.y)}`));
    const doorRing = new Set();
    for (const b of buildings) for (const d of b.doors || []) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) doorRing.add(`${d.x + dx},${d.y + dy}`);
    const spawns = new Set([...(mission.spawns?.player || []), ...(mission.spawns?.enemy || []).map(e => e.pos || e)].filter(Boolean).map(p => `${p.x},${p.y}`));
    const added = { wall: 0, grime: 0 };
    const free = (x, y) => !taken.has(`${x},${y}`) && !doorRing.has(`${x},${y}`) && !spawns.has(`${x},${y}`);

    for (const b of buildings) {
        if (b.wing && unit(`${seed}:${b.id}:wingdeco`) < 0.5) continue;
        const set = OCCUPANT_DECO[occupantFor(b)], base = b.baseZ ?? G;
        const edges = [];
        for (let x = b.x0 + 1; x < b.x0 + b.w - 1; x++) edges.push([x, b.y0, 'n'], [x, b.y0 + b.d - 1, 's']);
        for (let y = b.y0 + 1; y < b.y0 + b.d - 1; y++) edges.push([b.x0, y, 'w'], [b.x0 + b.w - 1, y, 'e']);
        let gap = 0;
        for (const [wx, wy, side] of edges) {
            gap--;
            if (gap > 0) continue;
            const [ox, oy] = SIDES[side], x = wx + ox, y = wy + oy;
            if (!store.inBounds(x, y, base + 2) || inside(x, y) || !free(x, y) || clear.has(`${x},${y}`)) continue;
            if (!store.isSolid(wx, wy, base + 1)) continue;
            const z = standZ(store, x, y, base);
            if (z == null) continue;
            if (unit(`${seed}:${b.id}:${x},${y}:wall`) > 0.16 * level) continue;
            const kind = set[Math.floor(unit(`${seed}:${b.id}:${x},${y}:kind`) * set.length)];
            decor.push({ kind, x, y, z: z + 1, yaw: Math.atan2(ox, oy), side, free: true, story: true });
            taken.add(`${x},${y}`); added.wall++; gap = 3;
        }
    }

    for (let y = 1; y < store.depth - 1; y++) for (let x = 1; x < store.width - 1; x++) {
        if (inside(x, y) || !free(x, y)) continue;
        const r = unit(`${seed}:${x},${y}:grime`);
        if (r > 0.05 * level) continue;
        const surfs = store.surfaces(x, y).filter(s => s.headroom >= 2);
        if (!surfs.length) continue;
        const s = surfs[surfs.length - 1], key = materialById(store.get(x, y, s.z)).key, set = GRIME_BY_GROUND[key];
        if (!set || store.get(x, y, s.z) === MAT.water) continue;
        const kind = set[Math.floor(unit(`${seed}:${x},${y}:gk`) * set.length)];
        if (kind === 'weeds' && !['concrete', 'paving', 'cobble', 'gravel', 'dirt'].includes(key)) continue;
        decor.push({ kind, x, y, z: s.z + 1, yaw: unit(`${seed}:${x},${y}:yaw`) * Math.PI * 2, free: true, grime: true });
        taken.add(`${x},${y}`); added.grime++;
    }
    mission.meta.story = added;
    return added;
}
