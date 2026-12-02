// Skyscraper Rooftop (id 'skyscraper-rooftop'): tactical high-rise roof combat 30+ storeys above the street,
// featuring an open perimeter drop-off, a 2-storey glass executive penthouse, an east helipad, HVAC chillers,
// and a 3-block-lower mechanical maintenance ledge linked by vertical ladders and service stairs.
import { MAT, AIR } from '../voxel/Materials.js';
import { createMap } from './modern/MapKit.js';
import { DOWNTOWN_PROPS } from './PropCatalog.js';

export const SKYSCRAPER_ROOFTOP_ID = 'skyscraper-rooftop';

export function buildSkyscraperRooftop({ seed = 1 } = {}) {
    const W = 54, D = 40;
    const G = 4;
    const m = createMap({ id: SKYSCRAPER_ROOFTOP_ID, width: W, depth: D, height: 16, seed, datum: G, ground: 'paving' });
    const { store } = m;

    // 1. Carve dramatic sheer drop-off around the outer skyscraper perimeter (2 tiles wide).
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        if (x < 2 || x > W - 3 || y < 2 || y > D - 3) {
            for (let z = 0; z < store.height; z++) store.set(x, y, z, AIR);
        }
    }

    // Main rooftop zones.
    m.ground(2, 2, W - 3, D - 3, 'paving', G);
    m.ground(3, 12, 13, 27, 'concrete', G);      // West elevator core / squad insertion plaza
    m.ground(37, 11, 49, 28, 'tile_dark', G);    // East helipad deck

    // Helipad markings ("H") and emergency perimeter beacons.
    for (let y = 16; y <= 23; y++) { store.set(41, y, G, MAT.road_mark); store.set(45, y, G, MAT.road_mark); }
    for (let x = 42; x <= 44; x++) store.set(x, 19, G, MAT.road_mark);
    for (const [lx, ly] of [[37, 11], [49, 11], [37, 28], [49, 28]]) {
        store.set(lx, ly, G + 1, MAT.emergency_light);
        m.decorAt('floodlight', lx, Math.max(3, Math.min(D - 4, ly + (ly < 20 ? 1 : -1))), { z: G + 1, yaw: Math.PI / 2 });
    }

    // 2. Rooftop perimeter parapet walls, corner pilasters, and glass windscreens.
    for (let y = 2; y <= D - 3; y++) for (let x = 2; x <= W - 3; x++) {
        const edge = x === 2 || x === W - 3 || y === 2 || y === D - 3;
        if (!edge) continue;
        if ((x + y) % 7 === 0) {
            store.set(x, y, G + 1, MAT.concrete_wall);
            store.set(x, y, G + 2, MAT.concrete_wall);
        } else if (x % 4 === 0 || y % 4 === 0) {
            store.set(x, y, G + 1, MAT.concrete_wall);
            store.set(x, y, G + 2, MAT.glass);
        } else {
            store.set(x, y, G + 1, MAT.railing);
            m.ctx.hints[`${x},${y},${G + 1}`] = { railType: 'transit' };
        }
    }

    // 3. Lower Mechanical / Maintenance Wing along the south ledge (3-block vertical drop: z = 4 -> z = 1).
    for (let y = 31; y <= 36; y++) for (let x = 14; x <= 38; x++) {
        store.set(x, y, 0, MAT.bedrock);
        store.set(x, y, 1, MAT.concrete);
        for (let z = 2; z <= G + 3; z++) store.set(x, y, z, AIR);
        if (y === 36) {
            store.set(x, y, 2, MAT.railing);
            m.ctx.hints[`${x},${y},2`] = { railType: 'industrial' };
        }
    }
    // Retaining north wall between upper deck (y = 30) and lower ledge (y = 31..36).
    for (let x = 13; x <= 39; x++) {
        for (let z = 1; z <= G; z++) store.set(x, 30, z, MAT.concrete);
        store.set(x, 30, G, MAT.cobble);
        if (x !== 19 && x !== 33) {
            store.set(x, 30, G + 1, MAT.railing);
            m.ctx.hints[`${x},30,${G + 1}`] = { railType: 'industrial' };
        }
    }
    // 3-step steel service stairs descending East at west end (x = 15..17, y = 32) from upper deck (x = 14 -> x = 13 wall is open).
    for (let z = 1; z <= G; z++) store.set(14, 32, z, MAT.concrete);
    store.set(14, 32, G, MAT.paving);
    store.set(14, 32, G + 1, AIR);
    for (let i = 0; i < 3; i++) {
        const sx = 15 + i;
        const sz = G - i; // 4, 3, 2 (step down east into z=1 floor at x=18)
        for (let z = 1; z < sz; z++) store.set(sx, 32, z, MAT.concrete);
        store.set(sx, 32, sz, MAT.steel_stair);
        m.ctx.hints[`${sx},32,${sz}`] = { stairYaw: Math.PI }; // climbs toward West (-X)
    }
    // Two vertical maintenance ladders along the north retaining wall (y = 31 leaning on y = 30).
    for (const lx of [19, 33]) {
        for (let z = 1; z <= G; z++) store.set(lx, 30, z, MAT.concrete);
        store.set(lx, 30, G + 1, AIR);
        m.ladder(lx, 31, 0, -1);
    }
    // Mechanical wing cover & chillers on z = 1.
    m.line(21, 33, 2, 'x', 'crate', 2, 1);
    m.line(26, 33, 3, 'x', 'sandbag', 1, 1);
    m.line(30, 34, 1, 'x', 'barrel_powder', 1, 1);
    m.line(34, 33, 2, 'x', 'crate', 1, 1);
    store.set(24, 32, 2, MAT.appliance); store.set(25, 32, 2, MAT.appliance);
    m.ctx.hints['24,32,2'] = { piece: 'hvac', yaw: 0 };
    m.ctx.hints['25,32,2'] = { piece: 'hvac', yaw: 0 };

    // 4. Central 2-storey Penthouse Suite on the upper roof (z = 4 -> 7 -> 10).
    m.building({
        id: 'penthouse',
        name: 'Penthouse Suite',
        program: 'office',
        x0: 19, y0: 11, w: 15, d: 13,
        baseZ: G, storeys: 2,
        front: 'w', wall: 'concrete_wall',
        roofAccess: true
    });

    // 5. West elevator bulkhead shelter & tactical cover islands across north, south, and east approaches.
    m.line(10, 14, 4, 'y', 'concrete_wall', 2, G);
    m.line(10, 21, 4, 'y', 'concrete_wall', 2, G);
    m.line(12, 13, 3, 'x', 'planter', 1, G);
    m.line(12, 25, 3, 'x', 'planter', 1, G);

    // North terrace chillers, vents, skylights, and crates.
    m.line(16, 6, 3, 'x', 'planter', 1, G);
    m.line(24, 5, 2, 'x', 'crate', 2, G);
    m.line(32, 6, 3, 'x', 'sandbag', 1, G);
    m.line(38, 7, 2, 'x', 'crate', 1, G);
    for (const [hx, hy] of [[21, 6], [28, 8], [39, 5]]) {
        store.set(hx, hy, G + 1, MAT.appliance); store.set(hx + 1, hy, G + 1, MAT.appliance);
        m.ctx.hints[`${hx},${hy},${G + 1}`] = { piece: 'rooftop_ac', yaw: 0 };
        m.ctx.hints[`${hx + 1},${hy},${G + 1}`] = { piece: 'rooftop_ac', yaw: 0 };
    }

    // South terrace & east helipad approach cover.
    m.line(17, 26, 2, 'x', 'crate', 2, G);
    m.line(25, 27, 3, 'x', 'sandbag', 1, G);
    m.line(34, 26, 2, 'x', 'jersey', 1, G);
    m.line(39, 15, 3, 'y', 'sandbag', 1, G);
    m.line(39, 21, 3, 'y', 'sandbag', 1, G);
    m.line(46, 15, 2, 'y', 'crate', 2, G);
    m.line(46, 22, 2, 'y', 'crate', 1, G);
    store.set(44, 25, G + 1, MAT.barrel_powder);
    store.set(42, 13, G + 1, MAT.barrel_water);

    // Rooftop decor (plenty > 10).
    for (const [dx, dy] of [[6, 13], [6, 25], [15, 9], [15, 28], [35, 9], [35, 28], [41, 12], [48, 25]]) {
        m.decorAt('rooftop_vent', dx, dy, { z: G + 1 });
    }
    for (const [bx, by] of [[38, 14], [38, 25], [48, 14], [48, 25]]) {
        m.decorAt('bollard_light', bx, by, { z: G + 1, free: true });
    }
    m.decorAt('work_light', 22, 35, { z: 2, yaw: 0, free: true });
    m.decorAt('work_light', 32, 35, { z: 2, yaw: Math.PI / 4, free: true });
    for (const [fx, fy] of [[12, 14], [12, 26], [16, 7], [38, 28]]) {
        m.decorAt('flowers', fx, fy, { z: G + 2, free: true });
    }
    m.decorAt('checkpoint_sign', 11, 18, { z: G + 1 });

    // Seed-varied scatter cover on open rooftop zones.
    m.reserve(3, 13, 10, 25);
    m.reserve(14, 30, 39, 36);
    m.reserve(40, 16, 46, 22);
    const cover = m.scatter(DOWNTOWN_PROPS, { maxGap: 4, targetShare: 0.34 });

    const spawns = {
        player: [[4, 15], [6, 15], [4, 18], [6, 18], [4, 22], [6, 22]].map(([x, y]) => ({ x, y, z: G })),
        enemy: [
            { type: 'warden_foe', group: 0, room: { building: 'penthouse', storey: 0, kind: 'lobby' } },
            { type: 'cultist', group: 0, room: { building: 'penthouse', storey: 1, index: 0 } },
            { type: 'archer', group: 1, roof: 'penthouse' },
            { type: 'cultist', group: 1, at: { x: 44, y: 15, z: G } },
            { type: 'brute', group: 2, at: { x: 45, y: 23, z: G } },
            { type: 'pyromancer', group: 2, at: { x: 35, y: 6, z: G } },
            { type: 'cultist', group: 3, at: { x: 27, y: 34, z: 1 } },
            { type: 'archer', group: 3, at: { x: 36, y: 34, z: 1 } }
        ]
    };

    return m.finish({
        name: 'Skyscraper Rooftop',
        spawns,
        objective: {
            kind: 'hold',
            text: 'Secure the executive skyscraper roof and hold the east helipad for extraction.',
            zone: { x0: 40, y0: 15, x1: 47, y1: 23, z: G, dz: 1 },
            rounds: 3,
            needed: 2
        },
        meta: {
            kind: 'skyscraper-rooftop',
            theme: 'Highrise',
            lighting: 'dusk',
            streetDatum: G,
            defaultCut: G + 3,
            cutLevels: [1, G, G + 3, G + 6, Infinity],
            coverProps: cover.placed.length,
            lightSpacing: 99
        }
    });
}
