import { MAT, AIR } from '../voxel/Materials.js';
import { createMap } from './modern/MapKit.js';
import { DOWNTOWN_PROPS } from './PropCatalog.js';
import { hashString } from '../util/Rng.js';

export const SKYSCRAPER_ROOFTOP_ID = 'skyscraper-rooftop';

export function buildSkyscraperRooftop({ seed = 1 } = {}) {
    const W = 54, D = 40;
    const G = 4;
    const m = createMap({ id: SKYSCRAPER_ROOFTOP_ID, width: W, depth: D, height: 16, seed, datum: G, ground: 'paving' });
    const { store, rng } = m;
    const pentShiftY = (hashString(`roof:${seed}`) % 3) - 1;

    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        if (x < 2 || x > W - 3 || y < 2 || y > D - 3) {
            for (let z = 0; z < store.height; z++) store.set(x, y, z, AIR);
        }
    }

    m.ground(2, 2, W - 3, D - 3, 'paving', G);
    m.ground(3, 12, 13, 27, 'concrete', G);

    const hx0 = 40, hy0 = 16;
    m.ground(hx0, hy0, hx0 + 6, hy0 + 6, 'tile_dark', G);
    for (let y = hy0 + 1; y <= hy0 + 5; y++) {
        store.set(hx0 + 1, y, G, MAT.road_mark);
        store.set(hx0 + 5, y, G, MAT.road_mark);
    }
    for (let x = hx0 + 2; x <= hx0 + 4; x++) store.set(x, hy0 + 3, G, MAT.road_mark);
    for (const [lx, ly] of [[hx0, hy0], [hx0 + 6, hy0], [hx0, hy0 + 6], [hx0 + 6, hy0 + 6]]) {
        store.set(lx, ly, G + 1, MAT.emergency_light);
    }

    for (let y = 2; y <= D - 3; y++) for (let x = 2; x <= W - 3; x++) {
        const edge = x === 2 || x === W - 3 || y === 2 || y === D - 3;
        if (!edge) continue;
        store.set(x, y, G + 1, MAT.railing);
        m.ctx.hints[`${x},${y},${G + 1}`] = { railType: 'transit' };
    }

    for (let y = 31; y <= 36; y++) for (let x = 14; x <= 38; x++) {
        store.set(x, y, 0, MAT.bedrock);
        store.set(x, y, 1, MAT.concrete);
        for (let z = 2; z <= G + 3; z++) store.set(x, y, z, AIR);
        if (y === 36) {
            store.set(x, y, 2, MAT.railing);
            m.ctx.hints[`${x},${y},2`] = { railType: 'industrial' };
        }
    }

    for (let x = 13; x <= 39; x++) {
        for (let z = 1; z <= G; z++) store.set(x, 30, z, MAT.concrete);
        store.set(x, 30, G, MAT.cobble);
        if (x !== 19 && x !== 33) {
            store.set(x, 30, G + 1, MAT.railing);
            m.ctx.hints[`${x},30,${G + 1}`] = { railType: 'industrial' };
        }
    }

    for (let z = 1; z <= G; z++) store.set(14, 32, z, MAT.concrete);
    store.set(14, 32, G, MAT.paving);
    store.set(14, 32, G + 1, AIR);
    for (let i = 0; i < 3; i++) {
        const sx = 15 + i;
        const sz = G - i;
        for (let z = 1; z < sz; z++) store.set(sx, 32, z, MAT.concrete);
        store.set(sx, 32, sz, MAT.steel_stair);
        m.ctx.hints[`${sx},32,${sz}`] = { stairYaw: Math.PI };
    }

    for (const lx of [19, 33]) {
        for (let z = 1; z <= G; z++) store.set(lx, 30, z, MAT.concrete);
        store.set(lx, 30, G + 1, AIR);
        m.ladder(lx, 31, 0, -1);
    }

    m.line(21, 33, 2, 'x', 'crate', 2, 1);
    m.line(26, 33, 3, 'x', 'sandbag', 1, 1);
    m.line(34, 33, 2, 'x', 'crate', 1, 1);
    store.set(24, 32, 2, MAT.appliance); store.set(25, 32, 2, MAT.appliance);
    m.ctx.hints['24,32,2'] = { piece: 'hvac', yaw: 0 };
    m.ctx.hints['25,32,2'] = { piece: 'hvac', yaw: 0 };

    m.building({
        id: 'penthouse',
        name: 'Penthouse Suite',
        program: 'office',
        x0: 19, y0: 11 + pentShiftY, w: 15, d: 13,
        baseZ: G, storeys: 2,
        front: 'w', wall: 'concrete_wall',
        roofAccess: true
    });

    m.line(10, 14, 4, 'y', 'concrete_wall', 2, G);
    m.line(10, 21, 4, 'y', 'concrete_wall', 2, G);
    m.line(12, 13, 3, 'x', 'planter', 1, G);
    m.line(12, 25, 3, 'x', 'planter', 1, G);

    m.line(16, 6, 3, 'x', 'planter', 1, G);
    m.line(24, 5, 2, 'x', 'crate', 2, G);
    m.line(32, 6, 3, 'x', 'sandbag', 1, G);
    for (const [hx, hy] of [[21, 6], [28, 7]]) {
        store.set(hx, hy, G + 1, MAT.appliance); store.set(hx + 1, hy, G + 1, MAT.appliance);
        m.ctx.hints[`${hx},${hy},${G + 1}`] = { piece: 'hvac', yaw: 0 };
        m.ctx.hints[`${hx + 1},${hy},${G + 1}`] = { piece: 'hvac', yaw: 0 };
    }

    m.line(17, 26, 2, 'x', 'crate', 2, G);
    m.line(25, 27, 3, 'x', 'sandbag', 1, G);
    m.line(34, 26, 2, 'x', 'jersey', 1, G);
    if (rng.next() < 0.5) m.line(37, 13, 3, 'x', 'planter', 1, G);

    for (const [dx, dy] of [[6, 13], [6, 25], [15, 9], [15, 28], [35, 9], [35, 28]]) {
        m.decorAt('wall_vent', dx, dy, { z: G + 1, free: true });
    }
    m.decorAt('work_light', 22, 35, { z: 2, yaw: 0, free: true });
    m.decorAt('work_light', 32, 35, { z: 2, yaw: Math.PI / 4, free: true });
    for (const [fx, fy] of [[12, 14], [12, 26], [16, 7]]) {
        m.decorAt('flowers', fx, fy, { z: G + 2, free: true });
    }
    m.decorAt('checkpoint_sign', 11, 18, { z: G + 1 });

    m.reserve(3, 13, 10, 25);
    m.reserve(14, 30, 39, 36);
    m.reserve(hx0 - 1, hy0 - 1, hx0 + 7, hy0 + 7);
    const cover = m.scatter(DOWNTOWN_PROPS, { maxGap: 4, targetShare: 0.3 });

    const spawns = {
        player: [[4, 15], [6, 15], [4, 18], [6, 18], [4, 22], [6, 22]].map(([x, y]) => ({ x, y, z: G })),
        enemy: [
            { type: 'warden_foe', group: 0, room: { building: 'penthouse', storey: 0, kind: 'lobby' } },
            { type: 'cultist', group: 0, room: { building: 'penthouse', storey: 1, index: 0 } },
            { type: 'archer', group: 1, roof: 'penthouse' },
            { type: 'cultist', group: 1, at: { x: 43, y: 14, z: G } },
            { type: 'brute', group: 2, at: { x: 43, y: 24, z: G } },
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
            text: 'Secure the executive skyscraper roof and hold the compact east helipad for extraction.',
            zone: { x0: hx0, y0: hy0, x1: hx0 + 6, y1: hy0 + 6, z: G, dz: 1 },
            rounds: 3,
            needed: 2
        },
        meta: {
            kind: 'skyscraper-rooftop',
            theme: 'Highrise',
            lighting: 'dusk',
            generated: true,
            streetDatum: G,
            defaultCut: G + 3,
            cutLevels: [1, G, G + 3, G + 6, Infinity],
            coverProps: cover.placed.length,
            lightSpacing: 99
        }
    });
}
