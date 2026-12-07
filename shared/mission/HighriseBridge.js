import { MAT, AIR } from '../voxel/Materials.js';
import { createMap } from './modern/MapKit.js';
import { DOWNTOWN_PROPS } from './PropCatalog.js';

export const HIGHRISE_BRIDGE_ID = 'highrise-bridge';

export function buildHighriseBridge({ seed = 1 } = {}) {
    const W = 60, D = 38;
    const G = 4;
    const m = createMap({ id: HIGHRISE_BRIDGE_ID, width: W, depth: D, height: 16, seed, datum: G, ground: 'paving' });
    const { store } = m;

    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        const edgeVoid = x < 2 || x > W - 3 || y < 2 || y > D - 3;
        const gapVoid = x >= 18 && x <= 41;
        if (edgeVoid || gapVoid) {
            for (let z = 0; z < store.height; z++) store.set(x, y, z, AIR);
        }
    }

    m.ground(2, 2, 17, D - 3, 'paving', G);
    m.ground(42, 2, W - 3, D - 3, 'paving', G);
    m.ground(3, 16, 15, 31, 'tile_dark', G);
    m.ground(44, 16, 56, 31, 'tile_dark', G);

    m.building({
        id: 'west_tower',
        name: 'West Tower Atrium',
        program: 'office',
        x0: 4, y0: 4, w: 12, d: 11,
        baseZ: G, storeys: 2,
        front: 'e', wall: 'concrete_wall',
        roofAccess: true
    });
    m.building({
        id: 'east_tower',
        name: 'East Tower Command',
        program: 'office',
        x0: 44, y0: 4, w: 12, d: 11,
        baseZ: G, storeys: 2,
        front: 'w', wall: 'concrete_wall',
        roofAccess: true
    });

    for (const bx0 of [12, 42]) {
        for (let y = 17; y <= 22; y++) for (let x = bx0; x <= bx0 + 5; x++) {
            store.set(x, y, 0, MAT.bedrock);
            store.set(x, y, 1, MAT.concrete);
            for (let z = 2; z <= G + 3; z++) store.set(x, y, z, AIR);
        }
    }

    for (let z = 1; z <= G; z++) store.set(11, 20, z, MAT.concrete);
    store.set(11, 20, G + 1, AIR);
    for (let i = 0; i < 3; i++) {
        const sx = 12 + i, sz = G - i;
        for (let z = 1; z < sz; z++) store.set(sx, 20, z, MAT.concrete);
        store.set(sx, 20, sz, MAT.steel_stair);
        m.ctx.hints[`${sx},20,${sz}`] = { stairYaw: Math.PI };
    }
    for (let z = 1; z <= G; z++) store.set(13, 16, z, MAT.concrete);
    store.set(13, 16, G + 1, AIR);
    m.ladder(13, 17, 0, -1);

    for (let z = 1; z <= G; z++) store.set(48, 20, z, MAT.concrete);
    store.set(48, 20, G + 1, AIR);
    for (let i = 0; i < 3; i++) {
        const sx = 47 - i, sz = G - i;
        for (let z = 1; z < sz; z++) store.set(sx, 20, z, MAT.concrete);
        store.set(sx, 20, sz, MAT.steel_stair);
        m.ctx.hints[`${sx},20,${sz}`] = { stairYaw: 0 };
    }
    for (let z = 1; z <= G; z++) store.set(46, 23, z, MAT.concrete);
    store.set(46, 23, G + 1, AIR);
    m.ladder(46, 22, 0, 1);

    for (let x = 18; x <= 41; x++) {
        for (let y = 18; y <= 21; y++) {
            if (x % 6 === 0 && (y === 18 || y === 21)) {
                store.set(x, y, 0, MAT.bedrock);
                store.set(x, y, 1, MAT.concrete);
            } else {
                store.set(x, y, 1, MAT.grate);
            }
            if (y === 18 || y === 21) store.set(x, y, 2, MAT.railing);
        }
    }

    for (let x = 17; x <= 42; x++) {
        const pillarX = (x - 18) % 6 === 0;
        for (let y = 24; y <= 31; y++) {
            if (x >= 18 && x <= 41) {
                store.set(x, y, G, MAT.tile_dark);
                for (let z = G + 1; z <= G + 3; z++) store.set(x, y, z, AIR);
                if (y === 24 || y === 31) {
                    if (pillarX) {
                        store.set(x, y, G + 1, MAT.concrete_wall);
                        store.set(x, y, G + 2, MAT.concrete_wall);
                    } else if (x % 2 === 0) {
                        store.set(x, y, G + 1, MAT.concrete_wall);
                        store.set(x, y, G + 2, MAT.glass);
                    } else {
                        store.set(x, y, G + 1, MAT.glass);
                        store.set(x, y, G + 2, MAT.glass);
                    }
                }
            }
        }
    }

    for (const px of [24, 35]) for (const py of [24, 31]) {
        store.set(px, py, 0, MAT.bedrock);
        for (let z = 1; z < G; z++) store.set(px, py, z, MAT.steel_post);
    }

    m.line(21, 27, 2, 'x', 'planter', 1, G);
    m.line(26, 26, 2, 'x', 'crate', 2, G);
    m.line(28, 29, 2, 'x', 'sandbag', 1, G);
    m.line(33, 27, 2, 'x', 'planter', 1, G);
    m.line(37, 26, 2, 'y', 'jersey', 1, G);
    m.line(37, 29, 2, 'y', 'sandbag', 1, G);
    store.set(24, 29, G + 1, MAT.barrel_powder);
    store.set(31, 26, G + 1, MAT.crate);
    store.set(31, 26, G + 2, MAT.crate);

    for (let y = 8; y <= 9; y++) {
        for (let z = G + 4; z <= G + 5; z++) {
            store.set(15, y, z, MAT.door_open);
            store.set(44, y, z, MAT.door_open);
        }
        m.ctx.hints[`15,${y},${G + 4}`] = { doubleDoor: y === 8 ? 1 : -1 };
        m.ctx.hints[`44,${y},${G + 4}`] = { doubleDoor: y === 8 ? 1 : -1 };
    }
    for (const wy of [7, 10]) {
        for (const wx of [15, 44]) {
            for (let z = G + 4; z <= G + 5; z++) {
                if (store.get(wx, wy, z) === MAT.glass) store.set(wx, wy, z, MAT.concrete_wall);
            }
            store.windowOpenings?.delete(`${wx},${wy},${G + 3}`);
        }
    }
    for (let x = 16; x <= 43; x++) {
        for (let y = 7; y <= 10; y++) {
            store.set(x, y, G + 3, MAT.grate);
            if (y === 7 || y === 10) store.set(x, y, G + 4, MAT.railing);
        }
    }

    for (const px of [24, 35]) for (const py of [7, 10]) {
        store.set(px, py, 0, MAT.bedrock);
        for (let z = 1; z < G + 3; z++) store.set(px, py, z, MAT.steel_post);
    }

    for (let y = 3; y <= D - 4; y++) {
        if (y < 24 || y > 31) {
            if (y !== 19 && y !== 20 && store.get(17, y, G + 1) === AIR && store.isSolid(17, y, G)) store.set(17, y, G + 1, MAT.railing);
            if (y !== 19 && y !== 20 && store.get(42, y, G + 1) === AIR && store.isSolid(42, y, G)) store.set(42, y, G + 1, MAT.railing);
        }
    }
    m.line(8, 20, 3, 'y', 'planter', 1, G);
    m.line(8, 27, 3, 'x', 'sandbag', 1, G);
    m.line(49, 20, 3, 'y', 'crate', 2, G);
    m.line(49, 28, 3, 'x', 'sandbag', 1, G);

    for (const [lx, ly] of [[17, 25], [29, 25], [41, 25], [17, 30], [29, 30], [41, 30], [6, 17], [6, 31], [52, 17], [52, 31], [19, 8], [39, 9]]) {
        m.decorAt('wall_vent', lx, ly, { z: G + 1, free: true });
    }
    m.decorAt('checkpoint_sign', 17, 27, { z: G + 1 });
    m.decorAt('checkpoint_sign', 42, 27, { z: G + 1 });

    m.reserve(3, 24, 10, 34);
    m.reserve(11, 16, 16, 23);
    m.reserve(42, 16, 48, 23);
    const cover = m.scatter(DOWNTOWN_PROPS, { maxGap: 4, targetShare: 0.34 });

    const spawns = {
        player: [[4, 29], [6, 29], [4, 31], [6, 31], [4, 33], [6, 33]].map(([x, y]) => ({ x, y, z: G })),
        enemy: [
            { type: 'warden_foe', group: 0, at: { x: 29, y: 27, z: G } },
            { type: 'cultist', group: 0, at: { x: 35, y: 28, z: G } },
            { type: 'brute', group: 1, at: { x: 30, y: 19, z: 1 } },
            { type: 'archer', group: 1, at: { x: 34, y: 8, z: G + 3 } },
            { type: 'cultist', group: 2, room: { building: 'east_tower', storey: 0, kind: 'lobby' } },
            { type: 'archer', group: 2, room: { building: 'east_tower', storey: 1, index: 0 } },
            { type: 'pyromancer', group: 3, at: { x: 50, y: 25, z: G } },
            { type: 'cultist', group: 3, roof: 'east_tower' }
        ]
    };

    return m.finish({
        name: 'Highrise Connector Bridge',
        spawns,
        objective: {
            kind: 'eliminate',
            text: 'Cross the three-tier highrise skybridges and eliminate the Syndicate force in the East Tower.'
        },
        meta: {
            kind: 'highrise-bridge',
            theme: 'Highrise',
            lighting: 'overcast',
            generated: true,
            streetDatum: G,
            defaultCut: G + 3,
            cutLevels: [1, G, G + 3, G + 6, Infinity],
            coverProps: cover.placed.length,
            lightSpacing: 99
        }
    });
}
