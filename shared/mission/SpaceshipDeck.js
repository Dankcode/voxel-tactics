// Spaceship Deck (id 'spaceship-deck'): sci-fi vessel interior framed by deep space void, featuring
// aft boarding airlock, cargo bay with raised steel mezzanine catwalks (+3 blocks via stairs & ladders),
// Port Cryo/Medbay and Starboard Fusion Reactor wings, and an elevated bow Command Bridge.
import { MAT, AIR } from '../voxel/Materials.js';
import { createMap } from './modern/MapKit.js';
import { DOCKS_PROPS } from './PropCatalog.js';

export const SPACESHIP_DECK_ID = 'spaceship-deck';

export function buildSpaceshipDeck({ seed = 1 } = {}) {
    const W = 58, D = 38;
    const m = createMap({ id: SPACESHIP_DECK_ID, width: W, depth: D, height: 14, seed, datum: 1, ground: 'tile_dark' });
    const { store } = m;

    // 1. Carve faceted starship silhouette out of open space void.
    const inHull = (x, y) => {
        if (x < 3 || x > 54 || y < 3 || y > D - 4) return false;
        if (x < 11) {
            const taper = Math.max(0, (11 - x) * 0.6);
            return y >= 5 + taper && y <= D - 6 - taper;
        }
        if (x > 39) {
            const bow = Math.floor((x - 39) * 0.72);
            return y >= 4 + bow && y <= D - 5 - bow;
        }
        return y >= 4 && y <= D - 5;
    };

    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        if (!inHull(x, y)) {
            for (let z = 0; z < store.height; z++) store.set(x, y, z, AIR);
        } else {
            store.set(x, y, 0, MAT.bedrock);
            store.set(x, y, 1, MAT.tile_dark);
        }
    }

    // 2. Armored Outer Hull Bulkhead (2-high metal/concrete_wall with glowing viewports).
    for (let y = 2; y < D - 2; y++) for (let x = 2; x < W - 2; x++) {
        if (!inHull(x, y)) continue;
        const border = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !inHull(x + dx, y + dy));
        if (!border) continue;
        const viewport = (x >= 16 && x <= 36 && x % 5 === 2) || (x >= 48 && y >= 15 && y <= 22);
        if (viewport) {
            store.set(x, y, 2, MAT.metal);
            store.set(x, y, 3, MAT.glass);
        } else {
            store.set(x, y, 2, MAT.metal);
            store.set(x, y, 3, MAT.siding);
        }
    }

    // 3. Compartment Flooring & Bulkheads.
    // Port Medbay/Cryo floor (y = 6..10, x = 15..36) in bright ceramic; Starboard Reactor floor (y = 27..31) in steel grate.
    m.ground(15, 6, 36, 10, 'ceramic', 1);
    m.ground(15, 27, 36, 31, 'grate', 1);
    m.ground(15, 13, 38, 24, 'concrete', 1); // Central Cargo Hangar deck
    // Aft bulkhead separating Boarding Airlock (x = 4..13) from Midship (x = 15..38).
    for (let y = 5; y <= D - 6; y++) {
        if (!inHull(14, y)) continue;
        if (y === 8 || y === 17 || y === 20 || y === 29) {
            store.set(14, y, 2, MAT.door); store.set(14, y, 3, MAT.door);
        } else if (y === 18 || y === 19) {
            store.set(14, y, 2, MAT.siding); store.set(14, y, 3, MAT.glass);
        } else {
            store.set(14, y, 2, MAT.siding); store.set(14, y, 3, MAT.siding);
        }
    }
    // Interior wing bulkheads (Port wall at y = 11, Starboard wall at y = 26) with multiple breachable doors & glass ports!
    for (const wy of [11, 26]) {
        for (let x = 15; x <= 36; x++) {
            if (x === 18 || x === 25 || x === 33) {
                store.set(x, wy, 2, MAT.door); store.set(x, wy, 3, MAT.door);
            } else if (x % 4 === 0) {
                store.set(x, wy, 2, MAT.siding); store.set(x, wy, 3, MAT.glass);
            } else {
                store.set(x, wy, 2, MAT.siding); store.set(x, wy, 3, MAT.siding);
            }
        }
    }

    // 4. Port & Starboard Hangar Mezzanine Catwalks (3 blocks elevated: z = 4) + Ladders & Steel Stairs!
    for (const cy0 of [12, 24]) {
        for (let y = cy0; y <= cy0 + 1; y++) for (let x = 16; x <= 38; x++) {
            store.set(x, y, 4, MAT.grate);
        }
        // Railing overlooking hangar center (cy0 === 12 -> edge y=13; cy0 === 24 -> edge y=24).
        const railY = cy0 === 12 ? 13 : 24;
        for (let x = 16; x <= 36; x++) {
            if (x === 21 || x === 30) continue; // Keep ladder & stair openings clear
            store.set(x, railY, 5, MAT.railing);
        }
        // Vertical support steel posts down to bedrock under catwalk corners.
        for (const px of [16, 23, 30, 37]) {
            store.set(px, railY, 0, MAT.bedrock);
            store.set(px, railY, 2, MAT.steel_post);
            store.set(px, railY, 3, MAT.steel_post);
        }
        // Cover crates up on the mezzanine (z = 5).
        store.set(25, cy0 === 12 ? 12 : 25, 5, MAT.crate);
        store.set(34, cy0 === 12 ? 12 : 25, 5, MAT.crate);
    }
    // Vertical ladders up to Mezzanine catwalks at x = 21 (Port side: leaning north on y=12; Starboard side: leaning south on y=25).
    store.set(21, 13, 4, MAT.concrete); store.set(21, 12, 4, MAT.concrete);
    store.set(21, 14, 2, MAT.ladder); store.set(21, 14, 3, MAT.ladder); store.set(21, 14, 4, MAT.ladder);
    for (let z = 2; z <= 4; z++) store.set(21, 13, z, MAT.steel_post);
    store.set(21, 24, 4, MAT.concrete); store.set(21, 25, 4, MAT.concrete);
    store.set(21, 23, 2, MAT.ladder); store.set(21, 23, 3, MAT.ladder); store.set(21, 23, 4, MAT.ladder);
    for (let z = 2; z <= 4; z++) store.set(21, 24, z, MAT.steel_post);

    // 5. Elevated Bow Command Bridge (x = 40..52, y = 11..26 at z = 4) reached by Twin Steel Stairways + Center Ladder!
    for (let y = 11; y <= 26; y++) for (let x = 40; x <= 52; x++) {
        if (!inHull(x, y)) continue;
        // Skip interior stairwell cutouts at x = 40..42, y = 14 and y = 23.
        if (x >= 40 && x <= 42 && (y === 14 || y === 23)) continue;
        store.set(x, y, 4, MAT.concrete);
        if (x === 40 && y >= 15 && y <= 22 && y !== 18 && y !== 19) store.set(x, y, 5, MAT.railing);
    }
    // Bridge support piers down to bedrock (open under-deck service tunnel x=40..44, y=15..22!).
    for (const px of [40, 46, 51]) for (const py of [15, 22]) {
        if (!inHull(px, py)) continue;
        for (let z = 2; z <= 3; z++) store.set(px, py, z, MAT.steel_post);
    }
    // Twin Steel Stairways ascending East (+X) up from Cargo Bay (z = 1) onto Command Bridge (z = 4) at y = 14 & y = 23.
    for (const sy of [14, 23]) {
        for (let i = 0; i < 3; i++) {
            const sx = 40 + i, sz = 2 + i;
            for (let z = 2; z < sz; z++) store.set(sx, sy, z, MAT.steel_post);
            store.set(sx, sy, sz, MAT.steel_stair);
            m.ctx.hints[`${sx},${sy},${sz}`] = { stairYaw: 0 };
        }
        // Clear headroom above stairs.
        for (let i = 0; i < 3; i++) for (let h = 5; h <= 7; h++) store.set(40 + i, sy, h, AIR);
    }
    // Center maintenance ladder at x = 39, y = 18 climbing onto Command Bridge x = 40, y = 18.
    for (let z = 2; z <= 4; z++) store.set(40, 18, z, MAT.concrete);
    store.set(40, 18, 5, AIR);
    m.ladder(39, 18, 1, 0);

    // 6. Cargo Pods, Reactor Cores, Consoles, & Blast Shields.
    // Airlock blast shields (shielding spawns from central hangar line of sight!).
    m.line(10, 15, 2, 'y', 'crate', 2, 1);
    m.line(10, 21, 2, 'y', 'crate', 2, 1);
    m.line(7, 13, 3, 'x', 'sandbag', 1, 1);
    m.line(7, 24, 3, 'x', 'sandbag', 1, 1);

    // Central Hangar cargo containers & barrels.
    m.container(18, 16, 'x', null, 1);
    m.container(27, 19, 'x', null, 1);
    m.line(24, 15, 2, 'x', 'crate', 2, 1);
    m.line(33, 17, 2, 'y', 'sandbag', 1, 1);
    store.set(26, 16, 2, MAT.barrel_powder);
    store.set(34, 21, 2, MAT.barrel_powder);

    // Port Medbay beds/consoles & Cryo crystal pods.
    for (const [cx, cy] of [[19, 7], [28, 7], [34, 8]]) {
        store.set(cx, cy, 2, MAT.crystal);
        store.set(cx, cy, 3, MAT.crystal);
    }
    m.line(21, 9, 2, 'x', 'desk', 1, 1);
    m.line(30, 9, 2, 'x', 'cabinet', 1, 1);

    // Starboard Fusion Reactor cores & coolant drums.
    for (const [rx, ry] of [[21, 29], [30, 29]]) {
        store.set(rx, ry, 2, MAT.crystal);
        store.set(rx, ry, 3, MAT.crystal);
        store.set(rx + 1, ry, 2, MAT.metal);
    }
    m.line(17, 28, 2, 'x', 'appliance', 1, 1);
    m.line(25, 28, 2, 'x', 'crate', 1, 1);
    store.set(24, 30, 2, MAT.barrel_powder);
    store.set(34, 28, 2, MAT.barrel_powder);

    // Forward Command Bridge consoles (z = 4).
    m.line(44, 16, 2, 'y', 'desk', 1, 4);
    m.line(44, 20, 2, 'y', 'desk', 1, 4);
    m.line(47, 17, 3, 'y', 'crate', 1, 4);
    store.set(49, 18, 5, MAT.crystal);
    store.set(49, 19, 5, MAT.desk);

    // Lighting & sci-fi ship decor (> 10).
    for (const [lx, ly, z] of [[8, 12, 2], [8, 25, 2], [17, 7, 2], [35, 7, 2], [17, 30, 2], [35, 30, 2], [45, 13, 5], [45, 24, 5]]) {
        store.set(lx, ly, z, MAT.emergency_light);
    }
    for (const [dx, dy, z] of [[16, 10, 2], [23, 10, 2], [31, 10, 2], [16, 27, 2], [23, 27, 2], [31, 27, 2], [43, 12, 5], [43, 25, 5], [50, 16, 5], [50, 21, 5], [6, 17, 2], [6, 20, 2]]) {
        m.decorAt('wall_vent', dx, dy, { z, free: true });
    }

    // Reserve airlock spawns & doorways before seed-varied scatter.
    m.reserve(4, 15, 13, 22);
    m.reserve(13, 6, 15, 31);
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
        name: 'Syndicate Cruiser Deck',
        spawns,
        objective: {
            kind: 'eliminate',
            text: 'Breach the Syndicate cruiser from Aft Airlock to Forward Command Bridge and eliminate all hostiles.'
        },
        meta: {
            kind: 'spaceship-deck',
            theme: 'Spaceship',
            lighting: 'night-ops',
            streetDatum: 1,
            defaultCut: 4,
            cutLevels: [1, 4, 7, Infinity],
            coverProps: cover.placed.length,
            lightSpacing: 99
        }
    });
}
