// Field Training Compound ('tutorial-grounds'): an interactive training ground built for new players
// to practice recon & deducing hidden enemy positions, cover/movement, destruction, breaching, and tactics.
import { MAT } from '../voxel/Materials.js';
import { createMap } from './modern/MapKit.js';
import { DOCKS_PROPS } from './PropCatalog.js';

export const TUTORIAL_GROUNDS_ID = 'tutorial-grounds';

export function buildTutorialGrounds({ seed = 1 } = {}) {
    const W = 44, D = 36;
    const m = createMap({ id: TUTORIAL_GROUNDS_ID, width: W, depth: D, height: 14, seed, ground: 'lawn' });
    const { store } = m;
    const G = 1;

    // Streets & walkways.
    m.ground(2, 19, W - 3, 21, 'asphalt');
    m.ground(18, 2, 19, D - 3, 'paving');
    for (let x = 4; x < W - 4; x += 4) m.ground(x, 20, x + 1, 20, 'road_mark');

    // South squad staging shield: barriers & sandbags protect insertion while providing explicit cover spots.
    m.line(14, 28, 3, 'x', 'jersey');
    m.line(21, 28, 3, 'x', 'jersey');
    m.line(15, 25, 4, 'x', 'sandbag');

    // West firing & destruction range: sandbags, glazed brick wall, timber wall, crates, explosive drums, parked car.
    m.line(5, 23, 4, 'x', 'sandbag');
    m.line(4, 15, 4, 'x', 'brick', 2);
    m.line(8, 15, 3, 'x', 'siding', 2);
    store.set(6, 15, G + 2, MAT.glass);
    store.set(9, 15, G + 2, MAT.glass);
    m.line(6, 17, 2, 'x', 'crate', 1);
    m.line(11, 17, 1, 'x', 'barrel_powder');
    m.line(12, 17, 1, 'x', 'barrel_water');
    m.line(13, 22, 1, 'x', 'barrel_powder');
    m.line(14, 22, 1, 'x', 'crate', 1);
    m.car(11, 20, 'x', 1, [0.28, 0.55, 0.78]);

    // Buildings: two-storey Field Office (center) & single-storey Fuel Depot (east).
    m.building({ id: 'office', name: 'Field Office', program: 'office', x0: 16, y0: 5, w: 12, d: 10, storeys: 2, front: 's' });
    m.building({ id: 'depot', name: 'Fuel Depot', program: 'garage', x0: 31, y0: 7, w: 9, d: 8, storeys: 1, front: 'w', roof: 'pitched' });

    // Fuel Depot yard: chain-reaction fuel drums, crates, sandbags, and a second vehicle across the street.
    m.line(29, 12, 1, 'x', 'barrel_powder');
    m.line(29, 13, 1, 'x', 'barrel_powder');
    m.line(30, 14, 2, 'x', 'crate', 1);
    m.line(29, 23, 3, 'x', 'sandbag');
    m.car(33, 20, 'x', -1, [0.85, 0.68, 0.14]);

    // Shallow water feature (elemental cryo/water practice), hedges, trees, streetlights for lighting & cover balance.
    for (let y = 25; y <= 28; y++) for (let x = 29; x <= 34; x++) {
        store.set(x, y, G, MAT.water);
    }
    m.hedge(4, 26, 6, 'x');
    m.hedge(35, 25, 5, 'y');
    m.line(10, 29, 2, 'x', 'planter');
    m.line(19, 32, 1, 'x', 'sandbag');
    m.line(25, 25, 2, 'x', 'jersey');
    m.line(22, 20, 2, 'x', 'jersey');
    m.line(27, 20, 2, 'x', 'jersey');
    m.line(37, 22, 2, 'y', 'crate');
    m.line(7, 9, 2, 'x', 'crate');
    m.tree(6, 6, 'round');
    m.tree(39, 29, 'conifer');
    m.tree(14, 31, 'round');
    m.tree(28, 32, 'round');
    m.decorAt('streetlight', 17, 22, { yaw: 0 });
    m.decorAt('streetlight', 29, 22, { yaw: 0 });
    m.decorAt('streetlight', 17, 18, { yaw: Math.PI });
    m.decorAt('streetlight', 30, 18, { yaw: Math.PI });
    m.decorAt('streetlight', 7, 22, { yaw: 0 });
    m.decorAt('streetlight', 38, 18, { yaw: Math.PI });
    m.decorAt('hydrant', 15, 22, { yaw: 0 });
    m.decorAt('hydrant', 28, 22, { yaw: 0 });

    // Scatter light street props while keeping spawn, range lane, cover staging tiles, and road corridors clear.
    m.reserve(15, 26, 23, 34);
    m.reserve(7, 10, 9, 12);
    const cover = m.scatter(DOCKS_PROPS, { maxGap: 3, targetShare: 0.32 });

    const spawns = {
        player: [
            { x: 16, y: 30, z: G },
            { x: 19, y: 30, z: G },
            { x: 22, y: 30, z: G },
            { x: 17, y: 33, z: G },
            { x: 20, y: 33, z: G },
            { x: 23, y: 33, z: G }
        ],
        enemy: [
            { type: 'cultist', group: 0, at: { x: 8, y: 11 } },
            { type: 'archer', group: 1, room: { building: 'office', storey: 1, index: 0 } },
            { type: 'cultist', group: 2, room: { building: 'office', storey: 0, index: 0 } },
            { type: 'cultist', group: 3, room: { building: 'depot', storey: 0, index: 0 } }
        ]
    };

    return m.finish({
        name: 'Field Training Compound',
        spawns,
        objective: { kind: 'eliminate', text: 'Field Training: practice recon, movement, destruction, and clear all hostiles.' },
        meta: { kind: 'tutorial-grounds', lighting: 'day', theme: 'Training', defaultCut: 4, coverProps: cover.placed.length }
    });
}
