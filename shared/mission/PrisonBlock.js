import { MAT, AIR } from '../voxel/Materials.js';
import { createMap } from './modern/MapKit.js';
import { DOCKS_PROPS } from './PropCatalog.js';
import { hashString } from '../util/Rng.js';

export const PRISON_BLOCK_ID = 'prison-block';

export function buildPrisonBlock({ seed = 1 } = {}) {
    const W = 58, D = 38;
    const m = createMap({ id: PRISON_BLOCK_ID, width: W, depth: D, height: 14, seed, datum: 1, ground: 'concrete' });
    const { store, rng } = m;
    const alt = (hashString(`prison:${seed}`) & 1) === 1;

    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) store.squareCorners.add(`${x},${y}`);

    const inCompound = (x, y) => x >= 3 && x <= 54 && y >= 3 && y <= D - 4;
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        if (!inCompound(x, y)) {
            for (let z = 0; z < store.height; z++) store.set(x, y, z, AIR);
        } else {
            store.set(x, y, 0, MAT.bedrock);
            store.set(x, y, 1, MAT.tile_dark);
        }
    }

    for (let y = 3; y <= D - 4; y++) for (let x = 3; x <= 54; x++) {
        const edge = x === 3 || x === 54 || y === 3 || y === D - 4;
        if (!edge) continue;
        const corner = (x <= 5 || x >= 52) && (y <= 5 || y >= D - 6);
        const obsWindow1 = !corner && (y === 3 || y === D - 4) && x >= 17 && x <= 35 && (x % 7 === 3 || x % 7 === 4);
        const obsWindow2 = !corner && (y === 3 || y === D - 4) && x >= 17 && x <= 50 && (x % 7 === 3 || x % 7 === 4);
        store.set(x, y, 2, MAT.concrete_wall);
        store.set(x, y, 3, obsWindow1 ? MAT.glass : MAT.concrete_wall);
        store.set(x, y, 5, MAT.concrete_wall);
        store.set(x, y, 6, obsWindow2 ? MAT.glass : MAT.concrete_wall);
    }

    m.ground(15, 4, 38, 10, 'ceramic', 1);
    m.ground(15, 27, 38, 33, 'concrete', 1);
    m.ground(15, 11, 39, 26, 'paving', 1);

    for (let y = 4; y <= D - 5; y++) {
        if (y === 8 || y === 17 || y === 20 || y === 30) {
            store.set(14, y, 2, MAT.door);
            store.set(14, y, 3, MAT.door);
        } else if (y === 18 || y === 19) {
            store.set(14, y, 2, MAT.concrete_wall);
            store.set(14, y, 3, MAT.glass);
        } else {
            store.set(14, y, 2, MAT.concrete_wall);
            store.set(14, y, 3, MAT.concrete_wall);
        }
    }

    const doorShift = alt ? 1 : 0;
    for (const wy of [11, 26]) {
        for (let x = 15; x <= 38; x++) {
            if (x === 18 + doorShift || x === 25 + doorShift || x === 33 - doorShift) {
                store.set(x, wy, 2, MAT.door);
                store.set(x, wy, 3, MAT.door);
            } else if (x % 4 === 0 && x > 16 && x < 36) {
                store.set(x, wy, 2, MAT.chainlink);
                store.set(x, wy, 3, MAT.chainlink);
            } else {
                store.set(x, wy, 2, MAT.brick);
                store.set(x, wy, 3, MAT.brick);
            }
        }
    }

    for (const cx of [21, 29]) {
        for (let y = 4; y <= 9; y++) {
            store.set(cx, y, 2, MAT.brick);
            store.set(cx, y, 3, MAT.brick);
        }
        for (let y = 28; y <= D - 5; y++) {
            store.set(cx, y, 2, MAT.brick);
            store.set(cx, y, 3, MAT.brick);
        }
    }
    for (const [bx, by] of [[17, 6], [24, 6], [32, 6], [17, 31], [24, 31], [32, 31]]) {
        store.set(bx, by, 2, MAT.bed);
        store.set(bx + 1, by, 2, MAT.bed);
    }

    for (let y = 4; y <= D - 5; y++) for (let x = 4; x <= 53; x++) {
        const inAtriumVoid = (x >= 16 && x <= 38 && y >= 14 && y <= 23) || (x >= 5 && x <= 12 && y >= 10 && y <= 27);
        if (inAtriumVoid) continue;
        store.set(x, y, 4, MAT.concrete);
    }
    for (const cy0 of [12, 24]) {
        for (let y = cy0; y <= cy0 + 1; y++) for (let x = 16; x <= 39; x++) {
            store.set(x, y, 4, MAT.grate);
        }
        const railY = cy0 === 12 ? 13 : 24;
        for (let x = 15; x <= 39; x++) {
            if (x === 21 || x === 30) continue;
            store.set(x, railY, 5, MAT.railing);
            m.ctx.hints[`${x},${railY},5`] = { railType: 'industrial' };
        }
    }
    for (let x = 15; x <= 38; x++) {
        if (x === 18 + doorShift || x === 26 || x === 34 - doorShift) {
            store.set(x, 11, 5, MAT.door); store.set(x, 11, 6, MAT.door);
            store.set(x, 26, 5, MAT.door); store.set(x, 26, 6, MAT.door);
        } else {
            store.set(x, 11, 5, x % 5 === 0 ? MAT.chainlink : MAT.brick);
            store.set(x, 11, 6, x % 5 === 0 ? MAT.chainlink : MAT.brick);
            store.set(x, 26, 5, x % 5 === 0 ? MAT.chainlink : MAT.brick);
            store.set(x, 26, 6, x % 5 === 0 ? MAT.chainlink : MAT.brick);
        }
    }
    for (const cx of [22, 31]) {
        for (let y = 4; y <= 10; y++) { store.set(cx, y, 5, MAT.brick); store.set(cx, y, 6, MAT.brick); }
        for (let y = 27; y <= D - 5; y++) { store.set(cx, y, 5, MAT.brick); store.set(cx, y, 6, MAT.brick); }
    }
    for (let y = 4; y <= D - 5; y++) {
        if (y === 7 || y === 12 || y === 25 || y === 30) continue;
        store.set(14, y, 5, y >= 15 && y <= 22 ? AIR : MAT.concrete_wall);
        store.set(14, y, 6, y >= 15 && y <= 22 ? AIR : MAT.concrete_wall);
    }
    for (let y = 11; y <= 26; y++) {
        if (y === 12 || y === 18 || y === 19 || y === 25) continue;
        store.set(39, y, 5, MAT.concrete_wall);
        store.set(39, y, 6, y === 16 || y === 21 ? MAT.glass : MAT.concrete_wall);
    }
    for (let y = 14; y <= 23; y++) {
        if (y !== 18 && y !== 19 && store.get(15, y, 4) !== AIR) {
            store.set(15, y, 5, MAT.railing);
            m.ctx.hints[`15,${y},5`] = { railType: 'industrial' };
        }
    }

    for (const [bx, by] of [[17, 6], [24, 6], [33, 6], [17, 31], [24, 31], [33, 31]]) {
        store.set(bx, by, 5, MAT.bed);
        store.set(bx + 1, by, 5, MAT.bed);
    }
    m.line(18, 9, 2, 'x', 'desk', 1, 4);
    m.line(27, 9, 2, 'x', 'cabinet', 1, 4);
    m.line(18, 28, 2, 'x', 'desk', 1, 4);
    m.line(27, 28, 2, 'x', 'cabinet', 1, 4);
    m.line(6, 6, 3, 'x', 'desk', 1, 4);
    m.line(6, 31, 3, 'x', 'desk', 1, 4);
    m.line(43, 6, 4, 'x', 'cabinet', 1, 4);
    m.line(43, 31, 4, 'x', 'cabinet', 1, 4);
    store.set(25, 12, 5, MAT.crate);
    store.set(34, 25, 5, MAT.crate);

    for (let y = 3; y <= D - 4; y++) for (let x = 3; x <= 54; x++) {
        const inAtriumRoofHole = x >= 17 && x <= 37 && y >= 15 && y <= 22;
        if (!inAtriumRoofHole) store.set(x, y, 7, MAT.roof);
    }

    for (let z = 2; z <= 4; z++) {
        store.set(23, 12, z, MAT.ladder);
        store.set(23, 25, z, MAT.ladder);
    }

    for (const sy of [14, 23]) {
        for (let i = 0; i < 3; i++) {
            const sx = 40 + i, sz = 2 + i;
            for (let z = 2; z < sz; z++) store.set(sx, sy, z, MAT.concrete);
            store.set(sx, sy, sz, MAT.steel_stair);
            m.ctx.hints[`${sx},${sy},${sz}`] = { stairYaw: 0 };
        }
        for (let i = 0; i < 3; i++) for (let h = 2 + i + 1; h <= 6; h++) store.set(40 + i, sy, h, AIR);
    }
    for (let sy of [6, 31]) {
        for (let i = 0; i < 3; i++) {
            const sx = 7 + i, sz = 2 + i;
            for (let z = 2; z < sz; z++) store.set(sx, sy, z, MAT.concrete);
            store.set(sx, sy, sz, MAT.steel_stair);
            m.ctx.hints[`${sx},${sy},${sz}`] = { stairYaw: 0 };
        }
        for (let i = 0; i < 3; i++) for (let h = 2 + i + 1; h <= 6; h++) store.set(7 + i, sy, h, AIR);
    }

    m.line(10, 15, 2, 'y', 'crate', 2, 1);
    m.line(10, 21, 2, 'y', 'crate', 2, 1);
    m.line(7, 13, 3, 'x', 'sandbag', 1, 1);
    m.line(7, 24, 3, 'x', 'sandbag', 1, 1);

    const yardOff = Math.floor(rng.next() * 2);
    m.line(18 + yardOff, 17, 3, 'x', 'crate', 2, 1);
    m.line(26 - yardOff, 20, 3, 'x', 'crate', 2, 1);
    m.line(23, 15, 2, 'x', 'bench', 1, 1);
    m.line(33, 17, 2, 'y', 'sandbag', 1, 1);
    store.set(27, 16, 2, MAT.barrel_powder);
    store.set(34, 21, 2, MAT.barrel_powder);

    m.line(17, 9, 2, 'x', 'desk', 1, 1);
    m.line(32, 9, 2, 'x', 'cabinet', 1, 1);
    m.line(17, 28, 2, 'x', 'appliance', 1, 1);
    m.line(25, 28, 2, 'x', 'crate', 1, 1);
    store.set(34, 29, 2, MAT.barrel_powder);

    m.line(44, 16, 2, 'y', 'desk', 1, 4);
    m.line(44, 20, 2, 'y', 'desk', 1, 4);
    m.line(47, 17, 3, 'y', 'cabinet', 1, 4);
    store.set(49, 18, 5, MAT.desk);
    store.set(49, 19, 5, MAT.desk);
    m.line(44, 14, 3, 'x', 'sandbag', 1, 4);
    m.line(44, 23, 3, 'x', 'crate', 2, 4);

    for (const [lx, ly, z] of [[8, 12, 2], [8, 25, 2], [17, 6, 2], [35, 6, 2], [17, 31, 2], [35, 31, 2], [17, 6, 5], [35, 6, 5], [17, 31, 5], [35, 31, 5], [45, 13, 5], [45, 24, 5], [8, 8, 5], [8, 29, 5]]) {
        store.set(lx, ly, z, MAT.emergency_light);
    }
    for (const [fx, fy, yaw] of [[15, 14, 0], [36, 24, Math.PI]]) {
        m.decorAt('floodlight', fx, fy, { z: 2, yaw, free: true });
    }
    for (const [wx, wy, yaw] of [[9, 19, Math.PI / 2], [29, 16, -Math.PI / 2]]) {
        m.decorAt('work_light', wx, wy, { z: 2, yaw, free: true });
    }
    for (const [px, py, z] of [[22, 8, 3], [31, 8, 3], [22, 29, 3], [31, 29, 3], [24, 8, 6], [24, 29, 6], [46, 18, 6]]) {
        m.decorAt('pendant_lamp', px, py, { z, free: true });
    }
    for (const [dx, dy, z] of [[16, 10, 2], [23, 10, 2], [31, 10, 2], [16, 27, 2], [23, 27, 2], [31, 27, 2], [43, 12, 5], [43, 25, 5], [50, 16, 5], [50, 21, 5], [6, 17, 2], [6, 20, 2]]) {
        m.decorAt('wall_vent', dx, dy, { z, free: true });
    }

    m.line(48, 19, 2, 'y', 'sandbag', 1, 1);

    m.buildings.push({
        id: 'prison_main', name: 'Black-Site Prison',
        x0: 3, y0: 3, w: 52, d: 32, baseZ: 1, storeys: 2, top: 7,
        exits: [], stairs: [], escapes: [], access: [], windows: [], doors: []
    });

    m.reserve(4, 15, 13, 22);
    m.reserve(13, 5, 15, 32);
    m.reserve(38, 12, 43, 25);
    const cover = m.scatter(DOCKS_PROPS, { maxGap: 4, targetShare: 0.3 });

    const spawns = {
        player: [[5, 17], [7, 17], [5, 19], [7, 19], [5, 21], [7, 21]].map(([x, y]) => ({ x, y, z: 1 })),
        enemy: [
            { type: 'warden_foe', group: 0, at: { x: 31, y: 17, z: 1 } },
            { type: 'cultist', group: 0, at: { x: 25, y: 21, z: 1 } },
            { type: 'archer', group: 1, at: { x: 27, y: 12, z: 4 } },
            { type: 'archer', group: 1, at: { x: 28, y: 25, z: 4 } },
            { type: 'pyromancer', group: 2, at: { x: 26, y: 8, z: 4 } },
            { type: 'brute', group: 2, at: { x: 27, y: 30, z: 4 } },
            { type: 'warden_foe', group: 3, at: { x: 46, y: 17, z: 4 } },
            { type: 'cultist', group: 3, at: { x: 46, y: 21, z: 4 } }
        ]
    };

    return m.finish({
        name: 'Black-Site Prison',
        spawns,
        objective: {
            kind: 'eliminate',
            text: 'Breach the Black-Site Prison from West Booking through the cellblock tiers and clear the Warden Tower.'
        },
        meta: {
            kind: 'prison-block',
            theme: 'Prison',
            lighting: 'noir',
            generated: true,
            streetDatum: 1,
            defaultCut: 4,
            cutLevels: [1, 4, 7, Infinity],
            coverProps: cover.placed.length,
            lightSpacing: 99
        }
    });
}
