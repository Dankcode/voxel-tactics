// Black-Site Prison (id 'prison-block'): armored maximum-security detention block replacing the old Spaceship Deck,
// featuring a West Booking/Intake airlock vestibule, central yard flanked by North & South cell wings with raised
// two-tier railed cellblock galleries (+3 blocks via ladders & steel stairs), and an East Warden Command Tower.
import { MAT, AIR } from '../voxel/Materials.js';
import { createMap } from './modern/MapKit.js';
import { DOCKS_PROPS } from './PropCatalog.js';

export const PRISON_BLOCK_ID = 'prison-block';

export function buildPrisonBlock({ seed = 1 } = {}) {
    const W = 58, D = 38;
    const m = createMap({ id: PRISON_BLOCK_ID, width: W, depth: D, height: 14, seed, datum: 1, ground: 'concrete' });
    const { store } = m;

    // Force crisp square architectural corners across the cellblock so straight observation windows never warp or emit curved glass.
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) store.squareCorners.add(`${x},${y}`);

    // 1. Clean rectangular maximum-security detention perimeter inside outer margin (x = 3..54, y = 3..34).
    const inCompound = (x, y) => x >= 3 && x <= 54 && y >= 3 && y <= D - 4;
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        if (!inCompound(x, y)) {
            for (let z = 0; z < store.height; z++) store.set(x, y, z, AIR);
        } else {
            store.set(x, y, 0, MAT.bedrock);
            store.set(x, y, 1, MAT.tile_dark);
        }
    }

    // 2. Reinforced Perimeter Walls (concrete_wall + straight framed observation windows along outer walls, zero corner glass).
    for (let y = 3; y <= D - 4; y++) for (let x = 3; x <= 54; x++) {
        const edge = x === 3 || x === 54 || y === 3 || y === D - 4;
        if (!edge) continue;
        const corner = (x <= 4 || x >= 53) && (y <= 4 || y >= D - 5);
        const obsWindow = !corner && (y === 3 || y === D - 4) && x >= 17 && x <= 35 && (x % 7 === 3 || x % 7 === 4);
        if (obsWindow) {
            store.set(x, y, 2, MAT.concrete_wall);
            store.set(x, y, 3, MAT.glass);
        } else {
            store.set(x, y, 2, MAT.concrete_wall);
            store.set(x, y, 3, MAT.concrete_wall);
        }
    }

    // 3. Wing Flooring & Detention Cell Partitioning.
    // North Cell Wing (y = 5..10, x = 15..36) in ceramic; South Security Wing (y = 27..32) in concrete; Central Yard in concrete/paving.
    m.ground(15, 5, 36, 10, 'ceramic', 1);
    m.ground(15, 27, 36, 32, 'concrete', 1);
    m.ground(15, 12, 38, 25, 'paving', 1);

    // West Security Airlock Partition (x = 14) separating Intake Vestibule (x = 4..13) from Central Cellblock Yard (x = 15..38).
    for (let y = 4; y <= D - 5; y++) {
        if (y === 8 || y === 17 || y === 20 || y === 30) {
            store.set(14, y, 2, MAT.door);
            store.set(14, y, 3, MAT.door);
        } else if (y === 18 || y === 19) {
            // Flat 2-wide observation glass between concrete_wall frames.
            store.set(14, y, 2, MAT.concrete_wall);
            store.set(14, y, 3, MAT.glass);
        } else {
            store.set(14, y, 2, MAT.concrete_wall);
            store.set(14, y, 3, MAT.concrete_wall);
        }
    }

    // Cellblock North & South Wing walls (y = 11 & y = 26) with heavy cell doors & barred chainlink security bays (no flaky glass).
    for (const wy of [11, 26]) {
        for (let x = 15; x <= 36; x++) {
            if (x === 18 || x === 25 || x === 33) {
                store.set(x, wy, 2, MAT.door);
                store.set(x, wy, 3, MAT.door);
            } else if (x % 4 === 0 && x > 16 && x < 35) {
                store.set(x, wy, 2, MAT.chainlink);
                store.set(x, wy, 3, MAT.chainlink);
            } else {
                store.set(x, wy, 2, MAT.brick);
                store.set(x, wy, 3, MAT.brick);
            }
        }
    }

    // Individual detention cell dividers inside North (y = 5..10) & South (y = 27..32) wings + prison bunks & benches.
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

    // 4. Elevated 2nd-Tier Cellblock Guard Galleries (z = 4) + Safety Cover Railings & Vertical Ladders.
    for (const cy0 of [12, 24]) {
        for (let y = cy0; y <= cy0 + 1; y++) for (let x = 16; x <= 38; x++) {
            store.set(x, y, 4, MAT.grate);
        }
        const railY = cy0 === 12 ? 13 : 24;
        for (let x = 16; x <= 36; x++) {
            if (x === 21 || x === 30) continue; // Keep ladder & stair openings clear
            store.set(x, railY, 5, MAT.railing);
            m.ctx.hints[`${x},${railY},5`] = { railType: 'industrial' };
        }
        for (const px of [16, 23, 30, 37]) {
            store.set(px, railY, 0, MAT.bedrock);
            store.set(px, railY, 2, MAT.steel_post);
            store.set(px, railY, 3, MAT.steel_post);
        }
        store.set(25, cy0 === 12 ? 12 : 25, 5, MAT.crate);
        store.set(34, cy0 === 12 ? 12 : 25, 5, MAT.crate);
    }
    // North & South Gallery vertical ladders at x = 21.
    store.set(21, 13, 4, MAT.concrete); store.set(21, 12, 4, MAT.concrete);
    store.set(21, 14, 2, MAT.ladder); store.set(21, 14, 3, MAT.ladder); store.set(21, 14, 4, MAT.ladder);
    for (let z = 2; z <= 4; z++) store.set(21, 13, z, MAT.steel_post);
    store.set(21, 24, 4, MAT.concrete); store.set(21, 25, 4, MAT.concrete);
    store.set(21, 23, 2, MAT.ladder); store.set(21, 23, 3, MAT.ladder); store.set(21, 23, 4, MAT.ladder);
    for (let z = 2; z <= 4; z++) store.set(21, 24, z, MAT.steel_post);

    // 5. Elevated East Warden Control Tower (x = 40..52, y = 11..26 at z = 4) reached by Twin Steel Stairways + Center Ladder.
    for (let y = 11; y <= 26; y++) for (let x = 40; x <= 52; x++) {
        if (!inCompound(x, y)) continue;
        if (x >= 40 && x <= 42 && (y === 14 || y === 23)) continue;
        store.set(x, y, 4, MAT.concrete);
        if (x === 40 && y >= 15 && y <= 22 && y !== 18 && y !== 19) store.set(x, y, 5, MAT.railing);
    }
    for (const px of [40, 46, 51]) for (const py of [15, 22]) {
        if (!inCompound(px, py)) continue;
        for (let z = 2; z <= 3; z++) store.set(px, py, z, MAT.steel_post);
    }
    for (const sy of [14, 23]) {
        for (let i = 0; i < 3; i++) {
            const sx = 40 + i, sz = 2 + i;
            for (let z = 2; z < sz; z++) store.set(sx, sy, z, MAT.steel_post);
            store.set(sx, sy, sz, MAT.steel_stair);
            m.ctx.hints[`${sx},${sy},${sz}`] = { stairYaw: 0 };
        }
        for (let i = 0; i < 3; i++) for (let h = 5; h <= 7; h++) store.set(40 + i, sy, h, AIR);
    }
    for (let z = 2; z <= 4; z++) store.set(40, 18, z, MAT.concrete);
    store.set(40, 18, 5, AIR);
    m.ladder(39, 18, 1, 0);

    // 6. Intake Checkpoints, Yard Barricades, Cafeteria/Yard Cover, & Warden Consoles (ZERO glowing crystal blocks).
    m.line(10, 15, 2, 'y', 'crate', 2, 1);
    m.line(10, 21, 2, 'y', 'crate', 2, 1);
    m.line(7, 13, 3, 'x', 'sandbag', 1, 1);
    m.line(7, 24, 3, 'x', 'sandbag', 1, 1);

    // Central Detention Yard cover & guard booths.
    m.line(18, 17, 3, 'x', 'crate', 2, 1);
    m.line(26, 20, 3, 'x', 'crate', 2, 1);
    m.line(23, 15, 2, 'x', 'bench', 1, 1);
    m.line(33, 17, 2, 'y', 'sandbag', 1, 1);
    store.set(27, 16, 2, MAT.barrel_powder);
    store.set(34, 21, 2, MAT.barrel_powder);

    // Cell Wing security desks & lockers (no crystals).
    m.line(17, 9, 2, 'x', 'desk', 1, 1);
    m.line(32, 9, 2, 'x', 'cabinet', 1, 1);
    m.line(17, 28, 2, 'x', 'appliance', 1, 1);
    m.line(25, 28, 2, 'x', 'crate', 1, 1);
    store.set(34, 29, 2, MAT.barrel_powder);

    // East Warden Control desks, lockers & barricades (z = 4).
    m.line(44, 16, 2, 'y', 'desk', 1, 4);
    m.line(44, 20, 2, 'y', 'desk', 1, 4);
    m.line(47, 17, 3, 'y', 'cabinet', 1, 4);
    store.set(49, 18, 5, MAT.desk);
    store.set(49, 19, 5, MAT.desk);

    // Prison lighting & vents: bulkhead emergency strobes, high-mast yard floodlights, portable worklights, and corridor pendants.
    for (const [lx, ly, z] of [[8, 12, 2], [8, 25, 2], [17, 6, 2], [35, 6, 2], [17, 31, 2], [35, 31, 2], [45, 13, 5], [45, 24, 5]]) {
        store.set(lx, ly, z, MAT.emergency_light);
    }
    for (const [fx, fy, yaw] of [[15, 14, 0], [36, 24, Math.PI]]) {
        m.decorAt('floodlight', fx, fy, { z: 2, yaw, free: true });
    }
    for (const [wx, wy, yaw] of [[9, 19, Math.PI / 2], [29, 16, -Math.PI / 2]]) {
        m.decorAt('work_light', wx, wy, { z: 2, yaw, free: true });
    }
    for (const [px, py, z] of [[22, 8, 3], [31, 8, 3], [22, 29, 3], [31, 29, 3]]) {
        m.decorAt('pendant_lamp', px, py, { z, free: true });
    }
    for (const [dx, dy, z] of [[16, 10, 2], [23, 10, 2], [31, 10, 2], [16, 27, 2], [23, 27, 2], [31, 27, 2], [43, 12, 5], [43, 25, 5], [50, 16, 5], [50, 21, 5], [6, 17, 2], [6, 20, 2]]) {
        m.decorAt('wall_vent', dx, dy, { z, free: true });
    }

    // PLAN-17: sandbags in the open bay under the warden tower deck. Without them seed 3's random scatter left that
    // ground-level bay 7 cells from any cover (design gate: ≤ 6).
    m.line(48, 19, 2, 'y', 'sandbag', 1, 1);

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
            { type: 'pyromancer', group: 2, at: { x: 26, y: 8, z: 1 } },
            { type: 'brute', group: 2, at: { x: 27, y: 30, z: 1 } },
            { type: 'warden_foe', group: 3, at: { x: 46, y: 17, z: 4 } },
            { type: 'cultist', group: 3, at: { x: 46, y: 21, z: 4 } }
        ]
    };

    return m.finish({
        name: 'Black-Site Prison',
        spawns,
        objective: {
            kind: 'eliminate',
            text: 'Breach the Black-Site Prison from West Booking through the cellblock galleries and clear the Warden Tower.'
        },
        meta: {
            kind: 'prison-block',
            theme: 'Prison',
            lighting: 'noir',
            streetDatum: 1,
            defaultCut: 4,
            cutLevels: [1, 4, 7, Infinity],
            coverProps: cover.placed.length,
            lightSpacing: 99
        }
    });
}
