import { MAT } from '../voxel/Materials.js';
import { createMap } from './modern/MapKit.js';
import { DOCKS_PROPS } from './PropCatalog.js';

const RANGE_PROPS = Object.freeze({ crate_stack: DOCKS_PROPS.crate_stack, pallets: DOCKS_PROPS.pallets, jersey: DOCKS_PROPS.jersey, sandbags: DOCKS_PROPS.sandbags });

export const TUTORIAL_GROUNDS_ID = 'tutorial-grounds';

export const SHOOT_HOUSE_PROGRAM = Object.freeze({
    wall: 'concrete_wall', floor: 'concrete', wet: 'concrete', roof: 'flat',
    rows: [{ depth: 0.5, rooms: [{ kind: 'hall', w: 0.45 }, { kind: 'storeroom', w: 0.55 }] },
        { depth: 0.5, rooms: [{ kind: 'armory', w: 0.55 }, { kind: 'office', w: 0.45 }] }],
    entry: 'hall', back: ['armory', 'office'], side: ['storeroom']
});

export const TUTORIAL_LAYOUT = Object.freeze({
    spawns: [[15, 28], [18, 28], [21, 28], [11, 27], [17, 30], [20, 30]],
    coverSpot: { x: 15, y: 26 },
    laneTarget: { x: 18, y: 21 },
    abilitySpot: { x: 17, y: 25 },
    drumGuard: { x: 30, y: 21 },
    drumSpot: { x: 30, y: 21 },
    grenadeSpot: { x: 22, y: 25 },
    strikeSpot: { x: 30, y: 14 },
    watchSpot: { x: 12, y: 22 },
    house: { x0: 4, y0: 9, w: 14, d: 11 },
    tower: { x0: 26, y0: 5, w: 7, d: 7 }
});

export function buildTutorialGrounds({ seed = 1 } = {}) {
    const W = 38, D = 34, L = TUTORIAL_LAYOUT;
    const m = createMap({ id: TUTORIAL_GROUNDS_ID, width: W, depth: D, height: 14, seed, ground: 'concrete' });
    const { store } = m;
    const G = 1;

    m.ground(0, 0, W - 1, D - 1, 'paving');
    m.ground(2, 26, W - 3, D - 3, 'asphalt');

    m.building({ id: 'shoot_house', name: 'Shoot House', program: 'bunker', programDef: SHOOT_HOUSE_PROGRAM, ...L.house, storeys: 1, front: 's', entryAt: 0.45, furnish: true });
    m.building({ id: 'tower', name: 'Overwatch Tower', program: 'tower', ...L.tower, storeys: 2, front: 's', roofAccess: true });

    const T = L.tower, upper = G + 3;
    for (let x = T.x0 + 1; x < T.x0 + T.w - 1; x++) if (x !== T.x0 + 3) for (const z of [upper + 1, upper + 2]) if (store.material(x, T.y0 + T.d - 1, z).key === 'concrete_wall') store.set(x, T.y0 + T.d - 1, z, MAT.glass);
    for (let y = T.y0 + 2; y < T.y0 + T.d - 2; y++) for (const z of [upper + 1, upper + 2]) if (store.material(T.x0, y, z).key === 'concrete_wall') store.set(T.x0, y, z, MAT.glass);

    m.line(13, 25, 4, 'x', 'sandbag');
    m.line(19, 25, 2, 'x', 'sandbag');
    m.line(24, 26, 2, 'x', 'jersey');
    m.line(16, 32, 5, 'x', 'jersey');
    m.line(17, 22, 3, 'x', 'jersey');
    m.line(23, 17, 2, 'y', 'crate', 1);
    m.line(9, 23, 2, 'x', 'jersey');

    m.line(28, 20, 4, 'y', 'sandbag', 2);
    m.line(29, 23, 4, 'x', 'sandbag', 2);
    m.line(32, 20, 3, 'y', 'sandbag', 2);
    m.line(29, 20, 1, 'x', 'barrel_powder');
    m.line(31, 20, 1, 'x', 'barrel_powder');
    m.line(31, 22, 1, 'x', 'barrel_powder');
    m.line(29, 22, 1, 'x', 'crate', 1);

    m.line(34, 9, 3, 'y', 'crate', 2);
    m.line(24, 12, 1, 'x', 'barrel_water');
    m.container(33, 14, 'y', [0.2, 0.36, 0.5]);

    for (let z = G + 1; z <= G + 3; z++) {
        for (let x = 0; x < W; x++) { store.set(x, 0, z, MAT.chainlink); store.set(x, D - 1, z, MAT.chainlink); }
        for (let y = 0; y < D; y++) { store.set(0, y, z, MAT.chainlink); store.set(W - 1, y, z, MAT.chainlink); }
    }

    m.decorAt('floodlight', 2, 24, { yaw: Math.PI / 4 });
    m.decorAt('floodlight', 35, 24, { yaw: -Math.PI / 4 });
    m.decorAt('floodlight', 21, 8, { yaw: Math.PI });
    m.decorAt('work_light', 14, 21, { yaw: Math.PI });
    m.decorAt('work_light', 26, 17, { yaw: Math.PI / 2 });
    m.decorAt('bollard_light', 11, 24, { yaw: 0 });
    m.decorAt('bollard_light', 26, 24, { yaw: 0 });
    m.decorAt('checkpoint_sign', 13, 27, { yaw: 0 });
    m.decorAt('drain', 18, 29);
    m.decorAt('drain', 8, 25);
    m.decorAt('hydrant', 25, 28, { yaw: 0 });
    m.decorAt('hydrant', 3, 27, { yaw: 0 });

    m.reserve(11, 24, 25, 31);
    m.reserve(15, 19, 20, 23);
    m.reserve(5, 19, 13, 23);
    m.reserve(20, 23, 24, 27);
    m.reserve(27, 18, 33, 24);
    m.reserve(27, 12, 32, 16);
    const cover = m.scatter(RANGE_PROPS, { maxGap: 3, targetShare: 0.3 });

    const spawns = {
        player: L.spawns.map(([x, y]) => ({ x, y, z: G })),
        enemy: [
            { type: 'cultist', group: 0, pos: { x: L.laneTarget.x, y: L.laneTarget.y, z: G }, facing: 's' },
            { type: 'cultist', group: 1, pos: { x: L.drumGuard.x, y: L.drumGuard.y, z: G }, facing: 'sw' },
            { type: 'cultist', group: 2, room: { building: 'shoot_house', storey: 0, index: 0 } },
            { type: 'cultist', group: 3, room: { building: 'shoot_house', storey: 0, index: 2 } },
            { type: 'archer', group: 4, pos: { x: L.tower.x0 + 2, y: L.tower.y0 + L.tower.d - 2, z: G + 3 }, facing: 's' }
        ]
    };

    return m.finish({
        secure: false,
        name: 'Shoot House',
        spawns,
        objective: { kind: 'eliminate', text: 'Clear the shoot house: drop the range target, breach the front door and take the tower.' },
        meta: { kind: 'tutorial-grounds', lighting: 'dusk', theme: 'Training', defaultCut: 4, layout: L, coverProps: cover.placed.length, exposedTarget: true }
    });
}
