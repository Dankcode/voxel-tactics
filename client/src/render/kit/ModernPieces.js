import { VEHICLE_PIECES } from './VehiclePieces.js';
import { wreckFragment } from './RoadVehicles.js';
import {TRAFFIC_PIECES} from './TrafficPieces.js';
import {STREET_PROP_PIECES} from './StreetPropPieces.js';
import {RAILING_PIECES} from './RailingPieces.js';

import * as THREE from 'three';
import { WALL_T, ARM, box, merge, softBox, blob, cyl, disc, profileX, profileZ, rng } from './Geo.js';

const sb = (w, h, d, r, x = 0, y = 0, z = 0, seg = 1) => softBox(w, h, d, r, seg).translate(x, y + h / 2, z);
const legs4 = (w, d, h, t = 0.045, y = 0) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => box(t, h, t, a * (w / 2 - t), y, b * (d / 2 - t)));
const P = (meta, build) => ({ meta, build });

const wallTrims = {
    mcap_core: P({ group: 'modern-wall', text: 'Dark metal flashing on an exposed modern wall top' }, () => [{ slot: 'frame', geometry: box(WALL_T + 0.1, 0.06, WALL_T + 0.1, 0, 1) }]),
    mcap_arm: P({ group: 'modern-wall' }, () => [{ slot: 'frame', geometry: box(ARM, 0.06, WALL_T + 0.1, WALL_T / 2 + ARM / 2, 1) }]),
    plinth_core: P({ group: 'modern-wall', text: 'Skirting / plinth at the foot of a wall' }, () => [{ slot: 'plinth', geometry: box(WALL_T + 0.04, 0.1, WALL_T + 0.04) }]),
    plinth_arm: P({ group: 'modern-wall' }, () => [{ slot: 'plinth', geometry: box(ARM, 0.1, WALL_T + 0.04, WALL_T / 2 + ARM / 2) }]),
    glaze: P({ group: 'glazing', text: 'Full-width glazing panel with half mullions at both cell edges (+X run)' }, () => [
        { slot: 'glass', geometry: box(0.94, 1, 0.03) },
        { slot: 'frame', geometry: merge([box(0.05, 1, 0.1, -0.475), box(0.05, 1, 0.1, 0.475)]) }
    ]),
    glaze_sill: P({ group: 'glazing', text: 'Bottom rail and outside sill under a glazing run' }, () => [
        { slot: 'frame', geometry: merge([box(1, 0.06, 0.1), box(1, 0.035, WALL_T + 0.12, 0, -0.005)]) }
    ]),
    glaze_head: P({ group: 'glazing', text: 'Head rail over a glazing run' }, () => [{ slot: 'frame', geometry: box(1, 0.07, 0.1, 0, 0.93) }]),
    mdoor_lower: P({ group: 'modern-door', text: 'Flush timber door in a slim frame (lower voxel)' }, () => [
        { slot: 'frame', geometry: merge([box(0.07, 1, WALL_T + 0.02, -0.465), box(0.07, 1, WALL_T + 0.02, 0.465)]) },
        { slot: 'leaf', geometry: box(0.86, 1, 0.05) },
        { slot: 'chrome', geometry: merge([box(0.025, 0.32, 0.03, 0.33, 0.42, 0.05), box(0.025, 0.32, 0.03, 0.33, 0.42, -0.05)]) }
    ]),
    mdoor_upper: P({ group: 'modern-door' }, () => [
        { slot: 'frame', geometry: merge([box(0.07, 0.86, WALL_T + 0.02, -0.465), box(0.07, 0.86, WALL_T + 0.02, 0.465), box(1, 0.05, WALL_T + 0.02, 0, 0.84)]) },
        { slot: 'leaf', geometry: box(0.86, 0.84, 0.05) },
        { slot: 'self', geometry: box(1, 0.11, WALL_T, 0, 0.89) }
    ]),
    mdoor_open_lower: P({ group: 'modern-door', text: 'Open door, leaf swung toward +Z' }, () => [
        { slot: 'frame', geometry: merge([box(0.07, 1, WALL_T + 0.02, -0.465), box(0.07, 1, WALL_T + 0.02, 0.465)]) },
        { slot: 'leaf', geometry: box(0.05, 1, 0.84, -0.41, 0, 0.45) }
    ]),
    mdoor_open_upper: P({ group: 'modern-door' }, () => [
        { slot: 'frame', geometry: merge([box(0.07, 0.86, WALL_T + 0.02, -0.465), box(0.07, 0.86, WALL_T + 0.02, 0.465), box(1, 0.05, WALL_T + 0.02, 0, 0.84)]) },
        { slot: 'leaf', geometry: box(0.05, 0.84, 0.84, -0.41, 0, 0.45) },
        { slot: 'self', geometry: box(1, 0.11, WALL_T, 0, 0.89) }
    ]),
    gdoor_lower: P({ group: 'modern-door', text: 'Glazed storefront door with push bar' }, () => [
        { slot: 'frame', geometry: merge([box(0.07, 1, WALL_T, -0.465), box(0.07, 1, WALL_T, 0.465), box(0.86, 0.14, 0.06), box(0.05, 1, 0.06, -0.405), box(0.05, 1, 0.06, 0.405)]) },
        { slot: 'glass', geometry: box(0.76, 0.86, 0.025, 0, 0.14) },
        { slot: 'chrome', geometry: merge([box(0.7, 0.03, 0.03, 0, 0.5, 0.06), box(0.7, 0.03, 0.03, 0, 0.5, -0.06)]) }
    ]),
    gdoor_upper: P({ group: 'modern-door' }, () => [
        { slot: 'frame', geometry: merge([box(0.07, 0.95, WALL_T, -0.465), box(0.07, 0.95, WALL_T, 0.465), box(1, 0.07, 0.1, 0, 0.86), box(0.05, 0.86, 0.06, -0.405), box(0.05, 0.86, 0.06, 0.405)]) },
        { slot: 'glass', geometry: merge([box(0.76, 0.86, 0.025), box(0.86, 0.07, 0.025, 0, 0.93)]) }
    ]),
    gdoor_open_lower: P({ group: 'modern-door' }, () => [
        { slot: 'frame', geometry: merge([box(0.07, 1, WALL_T, -0.465), box(0.07, 1, WALL_T, 0.465), box(0.06, 0.14, 0.84, -0.41, 0, 0.45)]) },
        { slot: 'glass', geometry: box(0.025, 0.86, 0.76, -0.41, 0.14, 0.45) }
    ]),
    gdoor_open_upper: P({ group: 'modern-door' }, () => [
        { slot: 'frame', geometry: merge([box(0.07, 0.95, WALL_T, -0.465), box(0.07, 0.95, WALL_T, 0.465), box(1, 0.07, 0.1, 0, 0.86)]) },
        { slot: 'glass', geometry: box(0.025, 0.86, 0.76, -0.41, 0, 0.45) }
    ]),
    roller_lower: P({ group: 'modern-door', text: 'Roller shutter (warehouse) lower voxel' }, () => [
        { slot: 'frame', geometry: merge([box(0.06, 1, WALL_T + 0.04, -0.47), box(0.06, 1, WALL_T + 0.04, 0.47), box(0.94, 0.05, 0.1)]) },
        { slot: 'shutter', geometry: box(0.94, 1, 0.05) }
    ]),
    roller_upper: P({ group: 'modern-door' }, () => [
        { slot: 'frame', geometry: merge([box(0.06, 1, WALL_T + 0.04, -0.47), box(0.06, 1, WALL_T + 0.04, 0.47), box(1, 0.2, 0.34, 0, 0.8, -0.04)]) },
        { slot: 'shutter', geometry: box(0.94, 0.8, 0.05) }
    ]),
    roller_open_lower: P({ group: 'modern-door' }, () => [{ slot: 'frame', geometry: merge([box(0.06, 1, WALL_T + 0.04, -0.47), box(0.06, 1, WALL_T + 0.04, 0.47)]) }]),
    roller_open_upper: P({ group: 'modern-door' }, () => [
        { slot: 'frame', geometry: merge([box(0.06, 1, WALL_T + 0.04, -0.47), box(0.06, 1, WALL_T + 0.04, 0.47), box(1, 0.2, 0.34, 0, 0.8, -0.04)]) },
        { slot: 'shutter', geometry: disc(0.12, 0.94, 12, 0, 0.88, -0.02).rotateY(Math.PI / 2) }
    ]),
    column: P({ group: 'structure', text: 'Fluted cylindrical steel canopy column with chamfered capital and plinth' }, () => [
        { slot: 'plinth', geometry: merge([cyl(0.16, 0.20, 0.14, 12, 0, 0), sb(0.32, 0.08, 0.32, 0.02, 0, 0.92)]) },
        { slot: 'iron', geometry: merge([cyl(0.125, 0.135, 0.80, 12, 0, 0.12), cyl(0.155, 0.14, 0.08, 12, 0, 0.86)]) }
    ]),

    ladder: P({ group: 'structure', overhang: true, text: 'Steel ladder middle segment (rails and high-vis rungs embedded against wall)' }, () => [
        { slot: 'chrome', geometry: merge([
            box(0.055, 1.04, 0.055, -0.22, -0.02, -0.36), box(0.055, 1.04, 0.055, 0.22, -0.02, -0.36)
        ]) },
        { slot: 'steel_yellow', geometry: merge(
            [0.12, 0.37, 0.62, 0.87].map(y => box(0.44, 0.044, 0.044, 0, y, -0.36))
        ) },
        { slot: 'iron', geometry: merge([
            box(0.06, 0.06, 0.22, -0.22, 0.45, -0.45), box(0.06, 0.06, 0.22, 0.22, 0.45, -0.45)
        ]) }
    ]),
    ladder_bottom: P({ group: 'structure', overhang: true, text: 'Bottom ladder segment with twin wall standoffs (anchored to floor via ladder_foot)' }, () => [
        { slot: 'chrome', geometry: merge([
            box(0.055, 1.06, 0.055, -0.22, -0.04, -0.36), box(0.055, 1.06, 0.055, 0.22, -0.04, -0.36)
        ]) },
        { slot: 'steel_yellow', geometry: merge(
            [0.12, 0.37, 0.62, 0.87].map(y => box(0.44, 0.044, 0.044, 0, y, -0.36))
        ) },
        { slot: 'iron', geometry: merge([
            box(0.06, 0.06, 0.22, -0.22, 0.22, -0.45), box(0.06, 0.06, 0.22, 0.22, 0.22, -0.45),
            box(0.06, 0.06, 0.22, -0.22, 0.72, -0.45), box(0.06, 0.06, 0.22, 0.22, 0.72, -0.45)
        ]) }
    ]),
    ladder_foot: P({ group: 'structure', overhang: true, text: 'Grounded bolted floor baseplate and extension rails reaching into ladder_bottom' }, () => [
        { slot: 'iron', geometry: box(0.62, 0.06, 0.28, 0, -0.02, -0.36) },
        { slot: 'steel_yellow', geometry: box(0.58, 0.035, 0.08, 0, 0.02, -0.24) },
        { slot: 'chrome', geometry: merge([
            box(0.055, 0.56, 0.055, -0.22, -0.06, -0.36), box(0.055, 0.56, 0.055, 0.22, -0.06, -0.36)
        ]) }
    ]),
    ladder_top: P({ group: 'structure', overhang: true, text: 'Top ladder segment: low-profile grab arches returning flush into bolted upper-floor plate' }, () => [
        { slot: 'chrome', geometry: merge([
            box(0.055, 1.04, 0.055, -0.22, -0.02, -0.36), box(0.055, 1.04, 0.055, 0.22, -0.02, -0.36),
            box(0.055, 0.26, 0.055, -0.22, 0.98, -0.36), box(0.055, 0.26, 0.055, 0.22, 0.98, -0.36),
            box(0.055, 0.055, 0.38, -0.22, 1.185, -0.53), box(0.055, 0.055, 0.38, 0.22, 1.185, -0.53),
            box(0.055, 0.38, 0.055, -0.22, 0.84, -0.70), box(0.055, 0.38, 0.055, 0.22, 0.84, -0.70)
        ]) },
        { slot: 'steel_yellow', geometry: merge([
            ...[0.12, 0.37, 0.62, 0.87].map(y => box(0.44, 0.044, 0.044, 0, y, -0.36)),
            box(0.62, 0.045, 0.10, 0, 1.00, -0.54)
        ]) },
        { slot: 'iron', geometry: merge([
            box(0.66, 0.08, 0.32, 0, 0.96, -0.64),
            box(0.06, 0.06, 0.22, -0.22, 0.45, -0.45), box(0.06, 0.06, 0.22, 0.22, 0.45, -0.45)
        ]) }
    ]),
    ladder_wall_brace: P({ group: 'structure', overhang: true, text: 'Extended steel wall standoff struts anchoring ladders into slim walls' }, () => [
        { slot: 'iron', geometry: merge([
            box(0.055, 0.055, 0.48, -0.22, 0.45, -0.60), box(0.055, 0.055, 0.48, 0.22, 0.45, -0.60)
        ]) }
    ]),
    climb_pipe: P({ group: 'structure', overhang: true, text: 'Climbable steel pier utility pipe bolted to a wall (−Z)' }, () => [
        { slot: 'chrome', geometry: merge([cyl(0.105, 0.105, 1.04, 12, 0, -0.02, -0.34), cyl(0.135, 0.135, 0.06, 12, 0, 0.22, -0.34), cyl(0.135, 0.135, 0.06, 12, 0, 0.78, -0.34)]) },
        { slot: 'steel_yellow', geometry: merge([cyl(0.142, 0.142, 0.045, 12, 0, 0.23, -0.34), cyl(0.142, 0.142, 0.045, 12, 0, 0.79, -0.34)]) },
        { slot: 'iron', geometry: merge([box(0.24, 0.055, 0.22, 0, 0.25, -0.45), box(0.24, 0.055, 0.22, 0, 0.81, -0.45)]) }
    ]),
    climb_pipe_bottom: P({ group: 'structure', overhang: true, text: 'Bottom climbing pipe anchored into ground flange via climb_pipe_foot' }, () => [
        { slot: 'chrome', geometry: merge([cyl(0.105, 0.105, 1.06, 12, 0, -0.04, -0.34), cyl(0.135, 0.135, 0.06, 12, 0, 0.78, -0.34)]) },
        { slot: 'steel_yellow', geometry: cyl(0.142, 0.142, 0.045, 12, 0, 0.79, -0.34) },
        { slot: 'iron', geometry: merge([
            box(0.26, 0.06, 0.24, 0, 0.28, -0.46),
            box(0.26, 0.06, 0.24, 0, 0.78, -0.46)
        ]) }
    ]),
    climb_pipe_foot: P({ group: 'structure', overhang: true, text: 'Grounded bolted floor collar flange and extension leg reaching into climb_pipe_bottom' }, () => [
        { slot: 'iron', geometry: cyl(0.20, 0.23, 0.12, 12, 0, -0.04, -0.34) },
        { slot: 'steel_yellow', geometry: cyl(0.17, 0.18, 0.045, 12, 0, 0.06, -0.34) },
        { slot: 'chrome', geometry: cyl(0.105, 0.105, 0.56, 12, 0, -0.06, -0.34) }
    ]),
    climb_pipe_top: P({ group: 'structure', overhang: true, text: 'Top climbing pipe elbow curving compactly over the rim and bolting flush into the floor deck' }, () => [
        { slot: 'chrome', geometry: merge([
            cyl(0.105, 0.105, 1.04, 12, 0, -0.02, -0.34),
            cyl(0.135, 0.135, 0.06, 12, 0, 0.72, -0.34),
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
                new THREE.Vector3(0, 0.96, -0.34),
                new THREE.Vector3(0, 1.24, -0.34),
                new THREE.Vector3(0, 1.24, -0.68),
                new THREE.Vector3(0, 0.84, -0.72)
            ]), 14, 0.102, 10, false)
        ]) },
        { slot: 'steel_yellow', geometry: merge([
            cyl(0.142, 0.142, 0.045, 12, 0, 0.73, -0.34),
            cyl(0.145, 0.145, 0.04, 12, 0, 1.03, -0.72)
        ]) },
        { slot: 'iron', geometry: merge([
            box(0.26, 0.06, 0.24, 0, 0.72, -0.46),
            cyl(0.20, 0.22, 0.09, 12, 0, 0.96, -0.72)
        ]) }
    ]),
    highway_y_strut: P({ group: 'decor', overhang: true, text: 'Diagonal concrete Y-pier strut flaring from central stem (+Z)' }, () => [
        { slot: 'plinth', geometry: merge([
            box(1.65, 2.7, 0.72, 0, -1.35, 0).rotateX(0.58).translate(0, 1.02, 0.76),
            box(1.7, 0.56, 1.08, 0, 1.56, 1.04)
        ]) }
    ]),
    highway_portal_bent: P({ group: 'decor', overhang: true, text: 'Monolithic concrete portal bent straddling road sidewalks without blocking carriageway' }, () => [
        { slot: 'plinth', geometry: profileZ([
            [-4.04, 1.04], [4.04, 1.04],
            [4.04, 0.08], [3.96, -0.35], [3.96, -3.55], [4.14, -3.72], [4.14, -4.02],
            [2.90, -4.02], [2.90, -3.72], [3.02, -3.55], [3.02, -1.55],
            [2.78, -0.92], [2.35, -0.38], [1.72, -0.06], [1.15, 0.02],
            [-1.15, 0.02],
            [-1.72, -0.06], [-2.35, -0.38], [-2.78, -0.92], [-3.02, -1.55],
            [-3.02, -3.55], [-2.90, -3.72], [-2.90, -4.02],
            [-4.14, -4.02], [-4.14, -3.72], [-3.96, -3.55], [-3.96, -0.35], [-4.04, 0.08]
        ], 1.12) }
    ]),
    road_scaffold_bent: P({ group: 'decor', overhang: true, text: 'Monolithic concrete arched trestle bent under flat elevated road scaffold' }, () => [
        { slot: 'plinth', geometry: profileZ([
            [-3.04, 1.04], [3.04, 1.04],
            [3.04, -0.02], [2.02, -0.02],
            [1.92, 0.24], [1.56, 0.44], [0.96, 0.54], [0, 0.56],
            [-0.96, 0.54], [-1.56, 0.44], [-1.92, 0.24],
            [-2.02, -0.02], [-3.04, -0.02]
        ], 1.08) }
    ])
};

const sofaBase = (back = 0.42, arm = 0) => {
    const parts = [sb(1.0, 0.3, 0.84, 0.06, 0, 0.1, 0.02), sb(1.0, back, 0.22, 0.08, 0, 0.36, -0.31), sb(arm ? 0.84 : 0.98, 0.13, 0.6, 0.05, arm * 0.07, 0.4, 0.08)];
    if (arm) parts.push(sb(0.18, 0.56, 0.84, 0.07, arm * 0.41, 0.1, 0.02));
    return [{ slot: 'self', geometry: merge(parts) }, { slot: 'frame', geometry: merge(legs4(0.9, 0.74, 0.1, 0.04)) }];
};
const cushion = x => ({ slot: 'accent', geometry: sb(0.34, 0.3, 0.1, 0.04, x, 0.5, -0.17).rotateX(-0.2) });
const kitchenBody = (extra = []) => [
    { slot: 'lacquer', geometry: merge([box(1, 0.76, 0.6, 0, 0.08, -0.2)]) },
    { slot: 'plinth', geometry: box(1, 0.08, 0.54, 0, 0, -0.23) },
    { slot: 'worktop', geometry: box(1, 0.05, 0.66, 0, 0.84, -0.17) },
    { slot: 'frame', geometry: merge([box(0.012, 0.66, 0.01, 0, 0.12, 0.105), box(0.98, 0.012, 0.01, 0, 0.6, 0.105)]) },
    { slot: 'chrome', geometry: merge([box(0.26, 0.02, 0.025, -0.24, 0.7, 0.12), box(0.26, 0.02, 0.025, 0.24, 0.7, 0.12)]) },

    { slot: 'lacquer', geometry: box(1, 0.5, 0.34, 0, 1.36, -0.33) },
    ...extra
];
const shelvesWithGoods = (seed, depth = 0.8, levels = [0.08, 0.5, 0.92], twoSided = true) => {
    const r = rng(seed), goods = { goods_a: [], goods_b: [], goods_c: [] };
    for (const y of levels) for (const side of twoSided ? [-1, 1] : [1]) {
        let x = -0.44;
        while (x < 0.42) {
            const w = 0.1 + r() * 0.14, h = 0.12 + r() * 0.2;
            const key = ['goods_a', 'goods_b', 'goods_c'][Math.floor(r() * 3)];
            const ww = Math.min(w, 0.46 - x);
            goods[key].push(box(ww, h, depth * 0.36, x + ww / 2, y + 0.03, side * depth * 0.22));
            x += w + 0.02;
        }
    }
    return Object.entries(goods).filter(([, l]) => l.length).map(([slot, l]) => ({ slot, geometry: merge(l) }));
};

const furniture = {
    sofa: P({ group: 'furniture', text: 'Sofa section (back −Z)' }, () => [...sofaBase(), cushion(0.2)]),
    sofa_end_l: P({ group: 'furniture', text: 'Sofa end with the arm at −X' }, () => [...sofaBase(0.42, -1), cushion(0)]),
    sofa_end_r: P({ group: 'furniture', text: 'Sofa end with the arm at +X' }, () => sofaBase(0.42, 1)),
    booth: P({ group: 'furniture', text: 'Diner booth bench, high back' }, () => [
        { slot: 'self', geometry: merge([sb(1, 0.4, 0.6, 0.05, 0, 0, 0.05), sb(1, 0.6, 0.18, 0.06, 0, 0.36, -0.36)]) },
        { slot: 'frame', geometry: box(1, 0.06, 0.5, 0, 0, 0.05) }
    ]),
    bed_head: P({ group: 'furniture', text: 'Bed half with headboard and pillow (head −Z)' }, () => [
        { slot: 'wood', geometry: merge([box(1, 0.2, 1, 0, 0.04), box(1, 0.85, 0.08, 0, 0.04, -0.46)]) },
        { slot: 'linen', geometry: merge([sb(0.98, 0.2, 0.92, 0.06, 0, 0.24, 0.04), sb(0.62, 0.14, 0.3, 0.06, 0, 0.42, -0.26)]) },
        { slot: 'self', geometry: sb(1, 0.07, 0.42, 0.03, 0, 0.42, 0.29) }
    ]),
    bed_foot: P({ group: 'furniture', text: 'Bed half at the foot, duvet and throw' }, () => [
        { slot: 'wood', geometry: box(1, 0.2, 1, 0, 0.04) },
        { slot: 'linen', geometry: sb(0.98, 0.2, 0.96, 0.06, 0, 0.24, -0.02) },
        { slot: 'self', geometry: sb(1, 0.08, 0.96, 0.04, 0, 0.42, -0.02) },
        { slot: 'accent', geometry: sb(1.02, 0.04, 0.32, 0.02, 0, 0.49, 0.22) }
    ]),
    bed_head_single: P({ group: 'furniture' }, () => [
        { slot: 'wood', geometry: merge([box(0.9, 0.2, 1, 0, 0.04), box(0.9, 0.7, 0.07, 0, 0.04, -0.46)]) },
        { slot: 'linen', geometry: merge([sb(0.86, 0.2, 0.92, 0.06, 0, 0.24, 0.04), sb(0.55, 0.13, 0.28, 0.06, 0, 0.42, -0.26)]) },
        { slot: 'self', geometry: sb(0.9, 0.07, 0.42, 0.03, 0, 0.42, 0.29) }
    ]),
    bed_foot_single: P({ group: 'furniture' }, () => [
        { slot: 'wood', geometry: box(0.9, 0.2, 1, 0, 0.04) },
        { slot: 'linen', geometry: sb(0.86, 0.2, 0.96, 0.06, 0, 0.24, -0.02) },
        { slot: 'self', geometry: sb(0.9, 0.08, 0.96, 0.04, 0, 0.42, -0.02) }
    ]),
    kitchen: P({ group: 'furniture', text: 'Base cabinet, worktop and wall cupboard (back −Z)', overhang: true }, () => kitchenBody()),
    kitchen_sink: P({ group: 'furniture', overhang: true }, () => kitchenBody([
        { slot: 'chrome', geometry: merge([box(0.5, 0.012, 0.34, 0, 0.885, -0.12), cyl(0.015, 0.015, 0.26, 6, 0, 0.88, -0.38), box(0.03, 0.025, 0.18, 0, 1.12, -0.3)]) }
    ])),
    kitchen_hob: P({ group: 'furniture', overhang: true }, () => kitchenBody([
        { slot: 'screen', geometry: box(0.6, 0.012, 0.46, 0, 0.885, -0.15) },
        { slot: 'chrome', geometry: box(0.7, 0.12, 0.4, 0, 1.6, -0.3) }
    ])),
    island: P({ group: 'furniture', text: 'Kitchen island with an overhanging worktop' }, () => [
        { slot: 'lacquer', geometry: box(1, 0.78, 0.66, 0, 0.06, -0.1) },
        { slot: 'plinth', geometry: box(0.96, 0.06, 0.6, 0, 0, -0.1) },
        { slot: 'worktop', geometry: box(1.02, 0.06, 0.98, 0, 0.84, 0.02) }
    ]),
    fridge_lower: P({ group: 'furniture', text: 'Tall fridge, lower voxel' }, () => [
        { slot: 'self', geometry: sb(0.9, 1.0, 0.74, 0.03, 0, 0, -0.1) },
        { slot: 'frame', geometry: merge([box(0.006, 1, 0.01, 0, 0, 0.275), box(0.88, 0.01, 0.01, 0, 0.62, 0.275)]) },
        { slot: 'chrome', geometry: merge([box(0.025, 0.4, 0.03, -0.05, 0.62, 0.3), box(0.025, 0.4, 0.03, 0.05, 0.62, 0.3)]) }
    ]),
    fridge_upper: P({ group: 'furniture' }, () => [
        { slot: 'self', geometry: sb(0.9, 0.9, 0.74, 0.03, 0, 0, -0.1) },
        { slot: 'frame', geometry: box(0.006, 0.9, 0.01, 0, 0, 0.275) },
        { slot: 'chrome', geometry: merge([box(0.025, 0.36, 0.03, -0.05, 0.05, 0.3), box(0.025, 0.36, 0.03, 0.05, 0.05, 0.3)]) }
    ]),
    washer: P({ group: 'furniture', text: 'Washing machine' }, () => [
        { slot: 'self', geometry: sb(0.86, 0.86, 0.7, 0.04, 0, 0, -0.1) },
        { slot: 'chrome', geometry: new THREE.TorusGeometry(0.22, 0.03, 8, 20).translate(0, 0.42, 0.26) },
        { slot: 'glass', geometry: disc(0.2, 0.02, 16, 0, 0.42, 0.25) }
    ]),
    tv_unit: P({ group: 'furniture', text: 'Low media cabinet (TV sits on it as decor)' }, () => [
        { slot: 'wood', geometry: sb(1, 0.42, 0.5, 0.02, 0, 0.1, -0.2) },
        { slot: 'frame', geometry: merge([...legs4(0.9, 0.4, 0.1, 0.03).map(g => g.translate(0, 0, -0.2)), box(0.98, 0.006, 0.01, 0, 0.32, 0.055)]) }
    ]),
    wardrobe_lower: P({ group: 'furniture', text: 'Tall cupboard / wardrobe / filing cabinet, lower voxel' }, () => [
        { slot: 'lacquer', geometry: box(0.98, 1, 0.6, 0, 0, -0.18) },
        { slot: 'frame', geometry: merge([box(0.008, 1, 0.01, 0, 0, 0.125), box(0.98, 0.06, 0.56, 0, 0, -0.2)]) },
        { slot: 'chrome', geometry: merge([box(0.02, 0.3, 0.03, -0.06, 0.62, 0.14), box(0.02, 0.3, 0.03, 0.06, 0.62, 0.14)]) }
    ]),
    wardrobe_upper: P({ group: 'furniture' }, () => [
        { slot: 'lacquer', geometry: box(0.98, 0.9, 0.6, 0, 0, -0.18) },
        { slot: 'frame', geometry: box(0.008, 0.9, 0.01, 0, 0, 0.125) }
    ]),
    desk_end_l: P({ group: 'furniture', text: 'Desk / table end (legs at −X)' }, () => [
        { slot: 'self', geometry: box(1, 0.05, 0.72, 0, 0.7) },
        { slot: 'frame', geometry: merge([box(0.05, 0.7, 0.05, -0.44, 0, -0.3), box(0.05, 0.7, 0.05, -0.44, 0, 0.3), box(0.04, 0.04, 0.6, -0.44, 0.08)]) }
    ]),
    desk_end_r: P({ group: 'furniture' }, () => [
        { slot: 'self', geometry: box(1, 0.05, 0.72, 0, 0.7) },
        { slot: 'frame', geometry: merge([box(0.05, 0.7, 0.05, 0.44, 0, -0.3), box(0.05, 0.7, 0.05, 0.44, 0, 0.3), box(0.04, 0.04, 0.6, 0.44, 0.08)]) }
    ]),
    desk_mid: P({ group: 'furniture' }, () => [{ slot: 'self', geometry: box(1, 0.05, 0.72, 0, 0.7) }]),
    workbench: P({ group: 'furniture', text: 'Steel workbench with a vice, tools and a pegboard', overhang: true }, () => [
        { slot: 'wood', geometry: box(1, 0.08, 0.7, 0, 0.78, -0.12) },
        { slot: 'iron', geometry: merge([...legs4(0.96, 0.66, 0.78, 0.05).map(g => g.translate(0, 0, -0.12)), box(0.96, 0.03, 0.62, 0, 0.18, -0.12), box(1, 0.7, 0.03, 0, 0.86, -0.47)]) },
        { slot: 'goods_a', geometry: merge([box(0.18, 0.12, 0.12, -0.3, 0.86, -0.1), box(0.08, 0.3, 0.04, 0.2, 1.1, -0.44)]) }
    ]),
    bookcase_lower: P({ group: 'furniture', text: 'Bookcase (two voxels)' }, () => [
        { slot: 'wood', geometry: merge([box(0.04, 1, 0.36, -0.48, 0, -0.3), box(0.04, 1, 0.36, 0.48, 0, -0.3), box(1, 0.03, 0.36, 0, 0.02, -0.3), box(1, 0.03, 0.36, 0, 0.48, -0.3), box(1, 1, 0.02, 0, 0, -0.48)]) },
        ...shelvesWithGoods(41, 0.36, [0.05, 0.51], false).map(p => ({ ...p, geometry: p.geometry.translate(0, 0, -0.38) }))
    ]),
    bookcase_upper: P({ group: 'furniture' }, () => [
        { slot: 'wood', geometry: merge([box(0.04, 0.9, 0.36, -0.48, 0, -0.3), box(0.04, 0.9, 0.36, 0.48, 0, -0.3), box(1, 0.03, 0.36, 0, 0.42, -0.3), box(1, 0.04, 0.36, 0, 0.88, -0.3), box(1, 0.9, 0.02, 0, 0, -0.48)]) },
        ...shelvesWithGoods(43, 0.36, [0, 0.45], false).map(p => ({ ...p, geometry: p.geometry.translate(0, 0, -0.38) }))
    ]),
    store_shelf_lower: P({ group: 'furniture', text: 'Double-sided store gondola with goods' , overhang: true }, () => [
        { slot: 'frame', geometry: merge([box(1, 1, 0.04), box(1, 0.08, 0.8), box(1, 0.025, 0.78, 0, 0.5)]) },
        ...shelvesWithGoods(7, 0.8, [0.08, 0.52])
    ]),
    store_shelf_upper: P({ group: 'furniture' , overhang: true }, () => [
        { slot: 'frame', geometry: merge([box(1, 0.75, 0.04), box(1, 0.025, 0.7, 0, 0.0), box(1, 0.04, 0.12, 0, 0.72)]) },
        ...shelvesWithGoods(9, 0.7, [0.02, 0.38])
    ]),
    market_stall: P({ group: 'furniture', text: 'Market vendor counter with slatted crates and striped front' }, () => [
        { slot: 'wood', geometry: merge([...legs4(.94, .8, .7, .07), box(1, .08, .86, 0, .7), box(1, .48, .06, 0, .18, .38), ...[-.46, 0, .46].map(x => box(.04, .18, .8, x, .78))]) },
        { slot: 'goods_a', geometry: merge([box(.3, .12, .55, -.23, .79), box(.3, .18, .55, .23, .79)]) },
        { slot: 'accent', geometry: merge([-.3, 0, .3].map(x => box(.12, .42, .02, x, .2, .42))) }
    ]),
    bakery_case: P({ group: 'furniture', text: 'Glass bakery display with bread trays' }, () => [
        { slot: 'wood', geometry: box(1, .5, .8) },
        { slot: 'frame', geometry: merge([box(1, .04, .8, 0, .52), box(1, .04, .8, 0, .94), ...legs4(.96, .76, .42, .035, .54)]) },
        { slot: 'glass', geometry: merge([box(1, .38, .02, 0, .56, .39), box(1, .02, .76, 0, .96)]) },
        { slot: 'wood', geometry: merge([-.3, 0, .3].map(x => sb(.18, .12, .42, .05, x, .56))) }
    ]),
    chest_freezer: P({ group: 'furniture', text: 'Low chest freezer with split sliding glass lids' }, () => [
        { slot: 'lacquer', geometry: merge([box(1, .8, .84), box(1, .08, .9, 0, .8)]) },
        { slot: 'glass', geometry: merge([box(.44, .025, .7, -.24, .89), box(.44, .025, .7, .24, .89)]) },
        { slot: 'chrome', geometry: box(.03, .04, .76, 0, .88) },
        { slot: 'accent', geometry: box(.92, .12, .02, 0, .58, .43) }
    ]),
    packing_table: P({ group: 'furniture', text: 'Shipping bench with cartons, tape and a parcel scale' }, () => [
        { slot: 'iron', geometry: merge([...legs4(.94, .74, .68, .06), box(.9, .04, .64, 0, .18)]) },
        { slot: 'wood', geometry: box(1, .07, .8, 0, .68) },
        { slot: 'goods_c', geometry: merge([box(.34, .24, .32, -.25, .75), box(.28, .14, .26, .24, .75)]) },
        { slot: 'chrome', geometry: box(.3, .04, .3, .24, .74) }
    ]),
    conveyor: P({ group: 'furniture', text: 'Modular parcel roller conveyor' }, () => [
        { slot: 'iron', geometry: merge([...legs4(.94, .66, .62, .05), box(1, .1, .05, 0, .61, -.36), box(1, .1, .05, 0, .61, .36)]) },
        { slot: 'chrome', geometry: merge(Array.from({ length: 6 }, (_, i) => cyl(.045, .045, .64, 8).rotateX(Math.PI / 2).translate(-.42 + i * .168, .67, -.32))) },
        { slot: 'goods_a', geometry: box(.36, .22, .4, 0, .72) }
    ]),
    cable_spool: P({ group: 'furniture', text: 'Timber cable reel, low circular cover' }, () => [
        { slot: 'wood', geometry: merge([cyl(.46, .46, .08, 12).translate(0, .05, 0), cyl(.46, .46, .08, 12).translate(0, .82, 0)]) },
        { slot: 'iron', geometry: cyl(.3, .3, .7, 12).translate(0, .12, 0) }
    ]),
    parts_bin: P({ group: 'furniture', text: 'Hardware sorting bins in a steel cabinet' }, () => [
        { slot: 'frame', geometry: merge([box(1, .78, .07, 0, 0, -.4), box(1, .06, .8), box(1, .06, .8, 0, .75)]) },
        { slot: 'goods_c', geometry: merge(Array.from({ length: 6 }, (_, i) => box(.27, .24, .6, -.32 + i % 3 * .32, .09 + Math.floor(i / 3) * .32, -.02))) },
        { slot: 'chrome', geometry: merge(Array.from({ length: 6 }, (_, i) => box(.13, .025, .02, -.32 + i % 3 * .32, .23 + Math.floor(i / 3) * .32, .29))) }
    ]),
    produce_display: P({group:'furniture',text:'Low sloping produce bins, open timber trays'},()=>[
        {slot:'wood',geometry:merge([...legs4(.92,.75,.5,.07),box(1,.08,.85,0,.48),box(1,.1,.85,0,.78),...[-.46,0,.46].map(x=>box(.035,.16,.85,x,.55))])},
        {slot:'goods_a',geometry:merge(Array.from({length:12},(_,i)=>cyl(.075,.075,.1,6).translate(-.36+(i%4)*.24,.6, -.29+Math.floor(i/4)*.27)))},
        {slot:'goods_b',geometry:merge(Array.from({length:8},(_,i)=>cyl(.065,.065,.09,6).translate(-.33+(i%4)*.22,.87,-.24+Math.floor(i/4)*.34)))}
    ]),
    pegboard_lower: P({group:'furniture',text:'Wall pegboard with hanging tools and shallow bins'},()=>[
        {slot:'frame',geometry:merge([box(1,1,.06,0,0,-.43),box(1,.06,.45,0,.05,-.22),box(1,.06,.35,0,.52,-.27)])},
        {slot:'chrome',geometry:merge(Array.from({length:5},(_,i)=>box(.035,.3,.07,-.36+i*.18,.64,-.34)))},
        {slot:'goods_c',geometry:merge(Array.from({length:4},(_,i)=>box(.14,.25,.22,-.34+i*.23,.12,-.16)))}
    ]),
    pegboard_upper: P({group:'furniture',text:'Pegboard head with hanging hardware'},()=>[
        {slot:'frame',geometry:merge([box(1,.9,.06,0,0,-.43),box(1,.05,.12,0,.85,-.4)])},
        {slot:'chrome',geometry:merge(Array.from({length:5},(_,i)=>box(.04,.4,.06,-.36+i*.18,.16,-.34)))}
    ]),
    warehouse_rack_lower: P({group:'furniture',text:'Open steel pallet racking with wide beams'},()=>[
        {slot:'iron',geometry:merge([...legs4(.98,.82,1,.07),box(1,.09,.84,0,.1),box(1,.09,.84,0,.9)])},
        {slot:'wood',geometry:merge([box(.9,.07,.7,0,.2),box(.9,.07,.7,0,.3)])},
        {slot:'goods_a',geometry:box(.65,.4,.6,0,.38)}
    ]),
    warehouse_rack_upper: P({group:'furniture',text:'Upper steel rack with bundled stock'},()=>[
        {slot:'iron',geometry:merge([...legs4(.98,.82,.95,.07),box(1,.09,.84,0,.85)])},
        {slot:'wood',geometry:box(.9,.07,.7,0,.03)},
        {slot:'goods_c',geometry:merge([box(.25,.54,.55,-.28,.1),box(.25,.54,.55,.03,.1),box(.25,.54,.55,.32,.1)])}
    ]),
    cooler_lower: P({ group: 'furniture', text: 'Glass-door drinks cooler' }, () => [
        { slot: 'self', geometry: merge([box(1, 1, 0.08, 0, 0, -0.4), box(0.05, 1, 0.8, -0.475), box(0.05, 1, 0.8, 0.475), box(1, 0.1, 0.8)]) },
        ...shelvesWithGoods(13, 0.6, [0.12, 0.55], false).map(p => ({ ...p, geometry: p.geometry.translate(0, 0, -0.1) })),
        { slot: 'glass', geometry: box(0.92, 0.9, 0.02, 0, 0.1, 0.38) }
    ]),
    cooler_upper: P({ group: 'furniture' }, () => [
        { slot: 'self', geometry: merge([box(1, 0.9, 0.08, 0, 0, -0.4), box(0.05, 0.9, 0.8, -0.475), box(0.05, 0.9, 0.8, 0.475), box(1, 0.16, 0.8, 0, 0.74)]) },
        ...shelvesWithGoods(17, 0.6, [0.0, 0.38], false).map(p => ({ ...p, geometry: p.geometry.translate(0, 0, -0.1) })),
        { slot: 'glass', geometry: box(0.92, 0.74, 0.02, 0, 0, 0.38) },
        { slot: 'lamp', geometry: box(0.9, 0.06, 0.04, 0, 0.8, 0.4) }
    ]),
    checkout: P({ group: 'furniture', text: 'Checkout counter with a belt' }, () => [
        { slot: 'lacquer', geometry: sb(1, 0.8, 0.7, 0.03) },
        { slot: 'screen', geometry: box(0.96, 0.03, 0.5, 0, 0.8, 0.04) },
        { slot: 'accent', geometry: box(1, 0.5, 0.02, 0, 0.12, 0.36) }
    ]),
    counter: P({ group: 'furniture', text: 'Service counter (diner, reception)' }, () => [
        { slot: 'accent', geometry: box(1, 0.86, 0.08, 0, 0, 0.3) },
        { slot: 'lacquer', geometry: box(1, 0.86, 0.6, 0, 0, -0.04) },
        { slot: 'worktop', geometry: box(1, 0.05, 0.84, 0, 0.86, 0.04) }
    ]),
    vanity: P({ group: 'furniture', text: 'Vanity unit with a basin and a mirror', overhang: true }, () => [
        { slot: 'wood', geometry: box(0.9, 0.5, 0.5, 0, 0.3, -0.24) },
        { slot: 'porcelain', geometry: merge([box(0.9, 0.06, 0.52, 0, 0.8, -0.23), sb(0.44, 0.1, 0.32, 0.04, 0, 0.86, -0.2)]) },
        { slot: 'chrome', geometry: merge([cyl(0.015, 0.015, 0.2, 6, 0, 0.86, -0.42), box(0.6, 0.6, 0.02, 0, 1.15, -0.49)]) }
    ]),
    pallet: P({ group: 'cover', text: 'Wrapped boxes on a pallet' }, () => [
        { slot: 'wood', geometry: merge([box(0.96, 0.03, 0.96, 0, 0.11), box(0.96, 0.03, 0.96), ...[-0.4, 0, 0.4].map(x => box(0.1, 0.08, 0.96, x, 0.03))]) },
        { slot: 'cardboard', geometry: merge([sb(0.44, 0.38, 0.9, 0.02, -0.23, 0.14), sb(0.44, 0.38, 0.9, 0.02, 0.23, 0.14), sb(0.44, 0.38, 0.44, 0.02, -0.23, 0.53, -0.23), sb(0.44, 0.38, 0.44, 0.02, 0.23, 0.53, 0.23), sb(0.44, 0.38, 0.44, 0.02, 0.23, 0.53, -0.23)]) }
    ]),
    pallet_top: P({ group: 'cover' }, () => [{ slot: 'cardboard', geometry: merge([sb(0.44, 0.34, 0.44, 0.02, -0.23, 0, -0.23), sb(0.44, 0.34, 0.44, 0.02, 0.23, 0, 0.23), sb(0.44, 0.34, 0.9, 0.02, -0.23, 0.36)]) }]),
    locker_lower: P({ group: 'furniture', text: 'Steel lockers' , overhang: true }, () => [
        { slot: 'self', geometry: box(0.98, 1, 0.5, 0, 0, -0.24) },
        { slot: 'frame', geometry: merge([box(0.006, 1, 0.01, 0, 0, 0.012), box(0.006, 1, 0.01, -0.33, 0, 0.012), box(0.006, 1, 0.01, 0.33, 0, 0.012), ...[-0.16, 0.16, 0.49, -0.49].map(x => box(0.12, 0.012, 0.012, x * 0.98, 0.84, 0.015))]) }
    ]),
    locker_upper: P({ group: 'furniture' }, () => [
        { slot: 'self', geometry: box(0.98, 0.86, 0.5, 0, 0, -0.24) },
        { slot: 'frame', geometry: merge([box(0.006, 0.86, 0.01, 0, 0, 0.012), box(0.006, 0.86, 0.01, -0.33, 0, 0.012), box(0.006, 0.86, 0.01, 0.33, 0, 0.012)]) }
    ])
};

const outdoor = {
    grass_clump: P({group:'decor',text:'Tuft of meadow grass'}, () => {
        const rand = rng(431);
        return [{slot:'meadow',geometry:merge(Array.from({length:15}, () => {
            const angle = rand()*Math.PI*2, r = rand()*.18;
            return cyl(.001,.017,.085+rand()*.105,4).rotateZ(rand()*.8).rotateY(angle)
                .translate(Math.cos(angle)*r,-.018,Math.sin(angle)*r);
        }))}];
    }),
    hospital_entry: P({group:'decor',text:'Illuminated hospital entrance marquee'}, () => [
        {slot:'frame',geometry:box(2.85,.11,1.08,0,-.18,.51)},
        {slot:'sign_blue',geometry:box(2.85,.39,.12,0,-.46,1.03)},
        {slot:'lamp_cool',geometry:merge([box(.1,.32,.02,0,-.42,1.1),box(.32,.1,.02,0,-.31,1.1),
            box(.94,.035,.02,-.83,-.28,1.1),box(.94,.035,.02,.83,-.28,1.1)])}
    ]),
    planter: P({ group: 'cover', text: 'Concrete planter trough with planting (+X run)' , overhang: true }, () => [
        { slot: 'self', geometry: sb(0.98, 0.62, 0.8, 0.05) },
        { slot: 'soil', geometry: box(0.88, 0.04, 0.7, 0, 0.58) },
        { slot: 'leaves', geometry: merge([blob(0.24, 1, 3, [1.2, 0.8, 1], 0.3).translate(-0.22, 0.74, 0), blob(0.22, 1, 8, [1, 1.1, 1], 0.3).translate(0.2, 0.76, 0.05)]) },
        { slot: 'flowers', geometry: merge([blob(0.07, 0, 2).translate(-0.05, 0.86, 0.2), blob(0.07, 0, 4).translate(0.32, 0.84, -0.18), blob(0.06, 0, 5).translate(-0.36, 0.82, -0.16)]) }
    ]),
    privacy_fence: P({ group: 'cover', text: 'Horizontal cedar slat fence with a post (+X run)' }, () => [
        { slot: 'post', geometry: box(0.1, 1, 0.1, -0.45) },
        { slot: 'self', geometry: merge(Array.from({ length: 6 }, (_, i) => box(1, 0.13, 0.05, 0, 0.02 + i * 0.165))) }
    ]),
    privacy_fence_top: P({ group: 'cover', text: 'Upper voxel of a tall fence, with a cap rail' }, () => [
        { slot: 'post', geometry: box(0.1, 0.86, 0.1, -0.45) },
        { slot: 'self', geometry: merge(Array.from({ length: 5 }, (_, i) => box(1, 0.13, 0.05, 0, 0.0 + i * 0.165))) },
        { slot: 'post', geometry: box(1, 0.05, 0.09, 0, 0.82) }
    ]),
    chainlink: P({ group: 'cover', text: 'Chain-link panel (see-through, bullets pass)' }, () => [
        { slot: 'iron', geometry: merge([cyl(0.03, 0.03, 1, 8, -0.47), box(1, 0.03, 0.03, 0, 0.05)]) },
        { slot: 'mesh', geometry: box(0.96, 0.95, 0.01, 0, 0.05) }
    ]),
    chainlink_top: P({ group: 'cover' }, () => [
        { slot: 'iron', geometry: merge([cyl(0.03, 0.03, 0.9, 8, -0.47), box(1, 0.035, 0.035, 0, 0.86)]) },
        { slot: 'mesh', geometry: box(0.96, 0.86, 0.01) }
    ]),
    jersey: P({ group: 'cover', text: 'Tapered concrete jersey barrier with chamfered crown and chevron reflector (+X run)' }, () => [
        { slot: 'self', geometry: profileZ([[-0.33, 0], [0.33, 0], [0.31, 0.08], [0.14, 0.26], [0.09, 0.75], [0.05, 0.82], [-0.05, 0.82], [-0.09, 0.75], [-0.14, 0.26], [-0.31, 0.08]], 0.98) },
        { slot: 'steel_yellow', geometry: merge([box(0.22, 0.08, 0.03, -0.25, 0.56, 0.09), box(0.22, 0.08, 0.03, 0.25, 0.56, 0.09), box(0.22, 0.08, 0.03, -0.25, 0.56, -0.09), box(0.22, 0.08, 0.03, 0.25, 0.56, -0.09)]) }
    ]),
    bench: P({ group: 'cover', text: 'Park bench (back −Z)' }, () => [
        { slot: 'self', geometry: merge([...[0, 1, 2].map(i => box(1, 0.04, 0.12, 0, 0.42, -0.14 + i * 0.14)), ...[0, 1].map(i => box(1, 0.1, 0.035, 0, 0.56 + i * 0.16, -0.27).rotateX(-0.12))]) },
        { slot: 'iron', geometry: merge([box(0.05, 0.42, 0.5, -0.42, 0, -0.02), box(0.05, 0.42, 0.5, 0.42, 0, -0.02), box(0.05, 0.4, 0.05, -0.42, 0.42, -0.27), box(0.05, 0.4, 0.05, 0.42, 0.42, -0.27)]) }
    ]),
    bin: P({ group: 'cover', text: 'Wheelie bin' }, () => [
        { slot: 'self', geometry: sb(0.56, 0.86, 0.62, 0.05, 0, 0.06) },
        { slot: 'lid', geometry: merge([sb(0.6, 0.05, 0.68, 0.02, 0, 0.92), box(0.5, 0.05, 0.05, 0, 0.84, -0.33)]) },
        { slot: 'tyre', geometry: merge([disc(0.08, 0.06, 10, -0.24, 0.08, -0.26).rotateY(0), disc(0.08, 0.06, 10, 0.24, 0.08, -0.26)]).rotateY(Math.PI / 2).rotateY(-Math.PI / 2) }
    ]),
    pump: P({ group: 'cover', text: 'Fuel pump (explodes)' }, () => [
        { slot: 'plinth', geometry: sb(0.9, 0.12, 0.7, 0.03) },
        { slot: 'self', geometry: sb(0.62, 0.88, 0.42, 0.04, 0, 0.12) },
        { slot: 'screen', geometry: merge([box(0.36, 0.2, 0.02, 0, 0.66, 0.21), box(0.36, 0.2, 0.02, 0, 0.66, -0.21)]) },
        { slot: 'red', geometry: merge([box(0.64, 0.12, 0.44, 0, 0.88), box(0.12, 0.2, 0.08, 0.26, 0.4, 0.24)]) },
        { slot: 'tyre', geometry: new THREE.TorusGeometry(0.12, 0.012, 6, 12, Math.PI).translate(0.26, 0.4, 0.27) }
    ]),
    hedge: P({ group: 'foliage', text: 'Clipped box hedge (concealment, bullets pass)' }, () => [
        { slot: 'hedge', geometry: merge([sb(1.0, 0.8, 0.86, 0.14, 0, 0, 0, 2), blob(0.22, 1, 6, [1.6, 0.5, 1.1], 0.2).translate(0.05, 0.8, 0)]) }
    ]),
    shelf_unit: P({ group: 'furniture' }, () => [{ slot: 'frame', geometry: box(1, 1, 0.5) }]),
    hvac: P({ group: 'cover', text: 'Rooftop HVAC unit (beveled louver casing and shrouded fan)' }, () => [
        { slot: 'self', geometry: sb(0.94, 0.68, 0.84, 0.06, 0, 0, 0, 2) },
        { slot: 'frame', geometry: merge([...Array.from({ length: 6 }, (_, i) => box(0.84, 0.02, 0.015, 0, 0.12 + i * 0.09, 0.415)), sb(0.96, 0.06, 0.86, 0.025, 0, 0.68)]) },
        { slot: 'chrome', geometry: merge([cyl(0.32, 0.34, 0.06, 16, 0, 0.74), box(0.56, 0.015, 0.04, 0, 0.805), box(0.04, 0.015, 0.56, 0, 0.805)]) }
    ])
};

export function container(ribCount = 24) {

    const ribs = [];
    for (let i = 0; i < ribCount; i++) {
        const x = -2.3 + i * (4.6 / (ribCount - 1));
        ribs.push(box(0.08, 1.7, 0.04, x, 0.12, 0.93), box(0.08, 1.7, 0.04, x, 0.12, -0.93));
    }
    return [
        { slot: 'self', geometry: merge([box(4.9, 1.84, 1.84, 0, 0.06), ...ribs, box(4.8, 0.08, 1.8, 0, 1.88)]) },
        { slot: 'frame', geometry: merge([...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => box(0.14, 1.96, 0.14, a * 2.39, 0, b * 0.9)), box(4.92, 0.08, 0.1, 0, 1.88, 0.92), box(4.92, 0.08, 0.1, 0, 1.88, -0.92), box(4.92, 0.12, 1.94)]) },
        { slot: 'chrome', geometry: merge([...[-0.6, -0.25, 0.25, 0.6].map(z => box(0.04, 1.6, 0.04, 2.47, 0.16, z))]) }
    ];
}
function dumpster() {
    return [
        { slot: 'self', geometry: profileX([[-0.94, 0.12], [0.94, 0.12], [0.99, 0.46], [0.98, 0.84], [-0.98, 0.84], [-0.99, 0.46]], 0.84, 0.05) },
        { slot: 'frame', geometry: merge([box(1.94, 0.05, 0.90, 0, 0.12), box(0.06, 0.68, 0.88, -0.52, 0.14), box(0.06, 0.68, 0.88, 0.52, 0.14)]) },
        { slot: 'lid', geometry: merge([sb(0.94, 0.06, 0.90, 0.02, -0.49, 0.84).rotateX(0.04), sb(0.94, 0.06, 0.90, 0.02, 0.49, 0.84)]) },
        { slot: 'tyre', geometry: merge([[-0.8, -0.3], [0.8, -0.3], [-0.8, 0.3], [0.8, 0.3]].map(([x, z]) => disc(0.07, 0.05, 8, x, 0.07, z))) }
    ];
}
function treeRound(seed) {
    const r = rng(seed), blobs = [];
    for (let i = 0; i < 6; i++) {
        const a = r() * 6.28, d = 0.35 + r() * 0.45;
        blobs.push(blob(0.62 + r() * 0.3, 1, seed + i * 7, [1, 0.85, 1], 0.32).translate(Math.cos(a) * d, 3.1 + r() * 1.0, Math.sin(a) * d));
    }
    blobs.push(blob(0.85, 1, seed + 99, [1, 0.9, 1], 0.28).translate(0, 3.9, 0));
    return [
        { slot: 'bark', geometry: merge([cyl(0.1, 0.17, 2.8, 9), cyl(0.05, 0.08, 0.9, 6).rotateZ(0.6).translate(0.25, 2.1, 0), cyl(0.05, 0.08, 0.8, 6).rotateZ(-0.7).translate(-0.24, 2.3, 0.1)]) },
        { slot: 'leaves', geometry: merge(blobs) }
    ];
}
function treeConifer(seed) {
    const r = rng(seed), tiers = [];
    for (let i = 0; i < 5; i++) {
        const y = 0.9 + i * 0.85, rad = 1.05 - i * 0.18;
        tiers.push(new THREE.ConeGeometry(rad, 1.4, 9, 2).translate((r() - 0.5) * 0.08, y + 0.7, (r() - 0.5) * 0.08));
    }
    return [
        { slot: 'bark', geometry: cyl(0.08, 0.13, 1.6, 7) },
        { slot: 'needles', geometry: merge(tiers) }
    ];
}

function treeOak(seed) {
    const r = rng(seed), blobs = [];
    for (let i = 0; i < 11; i++) {
        const a = r() * 6.28, d = 0.45 + r() * 0.95;
        blobs.push(blob(0.6 + r() * 0.35, 1, seed + i * 11, [1, 0.72, 1], 0.36).translate(Math.cos(a) * d, 2.7 + r() * 0.9, Math.sin(a) * d));
    }
    blobs.push(blob(1.0, 1, seed + 77, [1.1, 0.7, 1.1], 0.3).translate(0, 3.5, 0));
    const bark = [cyl(0.15, 0.27, 2.4, 10)];
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + r(); bark.push(cyl(0.05, 0.1, 1.2, 6).rotateZ(0.9).rotateY(a).translate(Math.cos(a) * 0.2, 1.9, Math.sin(a) * 0.2)); }
    return [{ slot: 'bark', geometry: merge(bark) }, { slot: 'leaves', geometry: merge(blobs) }];
}
function treeBirch(seed) {
    const r = rng(seed), blobs = [];
    for (let i = 0; i < 7; i++) blobs.push(blob(0.36 + r() * 0.2, 1, seed + i * 5, [1, 1.25, 1], 0.4).translate((r() - 0.5) * 0.6, 3.1 + i * 0.36, (r() - 0.5) * 0.6));
    return [{ slot: 'bark', geometry: merge([cyl(0.05, 0.09, 4.4, 8), cyl(0.03, 0.05, 1.1, 5).rotateZ(-0.5).translate(0.2, 2.6, 0)]) }, { slot: 'leaves', geometry: merge(blobs) }];
}
function treeOrnamental(seed) {
    const r = rng(seed), blobs = [blob(0.78, 1, seed, [1, 0.9, 1], 0.24).translate(0, 2.55, 0)];
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + r() * 0.6; blobs.push(blob(0.4 + r() * 0.15, 1, seed + i * 3, [1, 0.9, 1], 0.3).translate(Math.cos(a) * 0.45, 2.35 + r() * 0.5, Math.sin(a) * 0.45)); }
    return [{ slot: 'bark', geometry: cyl(0.06, 0.1, 2.1, 8) }, { slot: 'leaves', geometry: merge(blobs) }];
}
function treeCypress(seed) {
    const r = rng(seed), blobs = [];
    for (let i = 0; i < 8; i++) blobs.push(blob(0.62 - i * 0.055, 1, seed + i * 9, [1, 1.35, 1], 0.22).translate((r() - 0.5) * 0.12, 1.3 + i * 0.6, (r() - 0.5) * 0.12));
    return [{ slot: 'bark', geometry: cyl(0.07, 0.12, 1.4, 7) }, { slot: 'needles', geometry: merge(blobs) }];
}

const objects = {
    car: P({ group: 'vehicle', text: 'Parked car, whole object (4 × 2 cells, front +X)', footprint: [4, 2], overhang: true }, VEHICLE_PIECES.car_sedan.build),
    container: P({ group: 'vehicle', text: 'Shipping container (5 × 2 × 2 cells)', footprint: [5, 2], overhang: true }, () => container()),
    dumpster: P({ group: 'cover', text: 'Dumpster (2 × 1 cells)', footprint: [2, 1], overhang: true }, () => dumpster()),
    wreck_cabin: P({ group:'vehicle', text:'Collapsed window frame and folded roof panel' }, () => [
        {slot:'wreck',geometry:profileX([[-.43,.23],[-.21,.39],[.16,.33],[.43,.15],[.36,.13],[-.20,.33]],.76)},
        {slot:'frame',geometry:merge([box(.055,.30,.055).rotateZ(-.42).translate(-.35,.025,.34),box(.055,.22,.055).rotateZ(.44).translate(.32,.025,-.34)])}
    ]),
    wreck: P({ group: 'vehicle', text: 'Burnt-out wreck fragment (a damaged vehicle cell)' }, wreckFragment),
    tree_round: P({ group: 'foliage', text: 'Deciduous street tree (whole object)', overhang: true }, () => treeRound(17)),
    tree_conifer: P({ group: 'foliage', text: 'Conifer (whole object)', overhang: true }, () => treeConifer(29)),
    tree_oak: P({ group: 'foliage', text: 'Broad oak, wide low crown (whole object)', overhang: true }, () => treeOak(41)),
    tree_birch: P({ group: 'foliage', text: 'Birch, slender trunk and tall oval crown (whole object)', overhang: true }, () => treeBirch(53)),
    tree_ornamental: P({ group: 'foliage', text: 'Ornamental street tree, compact round head (whole object)', overhang: true }, () => treeOrnamental(61)),
    tree_cypress: P({ group: 'foliage', text: 'Columnar cypress (whole object)', overhang: true }, () => treeCypress(67)),
    fountain: P({ group: 'outdoor', overhang: true, text: 'Modern plaza fountain: low granite basin (2 x 2 cells), flush apron, bubbler jets and a sheet-water block' }, () => {
        const jets = [];
        for (const jx of [-0.55, 0, 0.55]) for (const jz of [-0.55, 0, 0.55]) if (jx || jz) jets.push(cyl(0.035, 0.05, 0.34, 8, jx, 0.3, jz), cyl(0.07, 0.035, 0.05, 8, jx, 0.64, jz));
        return [
            { slot: 'plinth', geometry: merge([
                sb(3.7, 0.025, 3.7, 0.01, 0, 0, 0),
                sb(2.0, 0.16, 2.0, 0.05, 0, 0, 0)
            ]) },
            { slot: 'quoin', geometry: merge([
                sb(2.02, 0.32, 0.16, 0.06, 0, 0.12, -0.93),
                sb(2.02, 0.32, 0.16, 0.06, 0, 0.12, 0.93),
                sb(0.16, 0.32, 1.7, 0.06, -0.93, 0.12, 0),
                sb(0.16, 0.32, 1.7, 0.06, 0.93, 0.12, 0),
                sb(0.5, 0.42, 0.5, 0.04, 0, 0.16, 0)
            ]) },
            { slot: 'glass_dark', geometry: sb(0.46, 0.06, 0.46, 0.02, 0, 0.58, 0) },
            { slot: 'fountain_water', geometry: merge([
                box(1.7, 0.03, 1.7, 0, 0.3, 0),
                box(0.52, 0.4, 0.52, 0, 0.18, 0),
                ...jets
            ]) }
        ];
    })
};

const decor = {
    checkpoint_sign: P({group:'decor',text:'Checkpoint sign; visual only'}, () => [
        {slot:'iron',geometry:merge([box(.04,.9,.04,-.3),box(.04,.9,.04,.3)])},
        {slot:'canvas_white',geometry:box(.8,.3,.04,0,.6)},
        {slot:'red',geometry:box(.72,.05,.045,0,.72)}]),
    rooftop_vent: P({group:'decor',text:'Roof exhaust; visual only'}, () => [
        {slot:'frame',geometry:merge([box(.7,.12,.7),box(.4,.45,.4,0,.12),box(.6,.06,.6,0,.57)])}]),
    cable_spool: P({group:'decor',text:'Cable spool dressing; visual only'}, () => [
        {slot:'wood',geometry:merge([cyl(.36,.36,.06,12),cyl(.36,.36,.06,12,0,.6)])},
        {slot:'self_dark',geometry:cyl(.23,.23,.54,12,0,.06)}]),

    rug: P({ group: 'decor', text: 'Rug, 1 × 1 (scaled per instance)' }, () => [{ slot: 'rug', geometry: sb(1, 0.02, 1, 0.008, 0, 0.001) }]),
    coffee_table: P({ group: 'decor' }, () => [{ slot: 'wood', geometry: sb(0.9, 0.05, 0.5, 0.02, 0, 0.32) }, { slot: 'frame', geometry: merge(legs4(0.82, 0.42, 0.32, 0.03)) }]),
    floor_lamp: P({ group: 'decor', light: true }, () => [{ slot: 'frame', geometry: merge([cyl(0.12, 0.14, 0.03, 12), cyl(0.012, 0.012, 1.45, 6)]) }, { slot: 'shade', geometry: cyl(0.12, 0.17, 0.24, 14, 0, 1.4) }]),
    plant: P({ group: 'decor' }, () => [{ slot: 'pot', geometry: cyl(0.16, 0.12, 0.32, 12) }, { slot: 'leaves', geometry: merge([blob(0.24, 1, 11, [1, 1.2, 1], 0.35).translate(0, 0.55, 0)]) }]),
    plant_tall: P({ group: 'decor' }, () => [{ slot: 'pot', geometry: cyl(0.17, 0.13, 0.36, 12) }, { slot: 'bark', geometry: cyl(0.02, 0.025, 0.9, 5, 0, 0.3) }, { slot: 'leaves', geometry: merge([blob(0.26, 1, 21, [1, 1.3, 1], 0.4).translate(0, 1.25, 0), blob(0.18, 1, 23).translate(0.12, 0.95, 0.06)]) }]),
    tv: P({ group: 'decor' }, () => [{ slot: 'screen', geometry: box(0.95, 0.55, 0.04, 0, 0.1, -0.15) }, { slot: 'frame', geometry: merge([box(0.3, 0.02, 0.16, 0, 0, -0.15), box(0.05, 0.1, 0.03, 0, 0, -0.15)]) }]),
    wall_art: P({ group: 'decor', text: 'Framed print on a wall (+Z faces the room)' }, () => [{ slot: 'frame', geometry: box(0.7, 0.5, 0.03, 0, 0.2, -0.04) }, { slot: 'canvas', geometry: box(0.6, 0.4, 0.035, 0, 0.25, -0.03) }]),
    stool: P({ group: 'decor' }, () => [{ slot: 'self_dark', geometry: cyl(0.16, 0.16, 0.05, 12, 0, 0.62) }, { slot: 'chrome', geometry: merge([cyl(0.02, 0.02, 0.62, 6), cyl(0.15, 0.15, 0.02, 12)]) }]),
    nightstand: P({ group: 'decor', light: true }, () => [{ slot: 'wood', geometry: sb(0.42, 0.45, 0.38, 0.02, 0, 0.02, -0.25) }, { slot: 'shade', geometry: cyl(0.07, 0.1, 0.14, 10, 0, 0.62, -0.25) }, { slot: 'frame', geometry: cyl(0.01, 0.01, 0.16, 5, 0, 0.47, -0.25) }]),
    office_chair: P({ group: 'decor' }, () => [{ slot: 'self_dark', geometry: merge([sb(0.44, 0.08, 0.42, 0.03, 0, 0.42), sb(0.42, 0.45, 0.06, 0.03, 0, 0.5, 0.22)]) }, { slot: 'chrome', geometry: merge([cyl(0.025, 0.025, 0.4, 6, 0, 0.02), ...[0, 1, 2, 3, 4].map(i => box(0.03, 0.03, 0.28, 0, 0.03, 0.14).rotateY(i * 1.256))]) }]),
    monitor: P({ group: 'decor' }, () => [{ slot: 'screen', geometry: box(0.5, 0.3, 0.025, 0, 0.12, -0.15) }, { slot: 'frame', geometry: merge([box(0.18, 0.015, 0.12, 0, 0, -0.15), box(0.03, 0.14, 0.02, 0, 0, -0.17)]) }]),
    toilet: P({ group: 'decor' }, () => [{ slot: 'porcelain', geometry: merge([sb(0.36, 0.4, 0.44, 0.1, 0, 0, 0.0), sb(0.36, 0.34, 0.14, 0.03, 0, 0.36, -0.22)]) }]),
    shower: P({ group: 'decor' }, () => [{ slot: 'porcelain', geometry: box(0.86, 0.06, 0.86) }, { slot: 'glass', geometry: merge([box(0.86, 1.7, 0.015, 0, 0.06, 0.42), box(0.015, 1.7, 0.86, 0.42, 0.06, 0)]) }, { slot: 'chrome', geometry: merge([cyl(0.012, 0.012, 1.6, 5, -0.38, 0.1, -0.4), cyl(0.08, 0.08, 0.015, 10, -0.3, 1.66, -0.38)]) }]),
    cafe_table: P({ group: 'decor' }, () => [{ slot: 'worktop', geometry: cyl(0.32, 0.32, 0.04, 16, 0, 0.7) }, { slot: 'chrome', geometry: merge([cyl(0.025, 0.025, 0.7, 6), cyl(0.18, 0.2, 0.02, 12)]) }]),
    register: P({ group: 'decor' }, () => [{ slot: 'screen', geometry: merge([box(0.3, 0.12, 0.26, 0, 0, -0.1), box(0.26, 0.18, 0.02, 0, 0.12, -0.18)]) }]),
    streetlight: P({ group:'decor', light:true, text:'Curb-mounted LED road lantern; tapered mast, swept arm toward +Z' },()=>[
        {slot:'iron',geometry:merge([
            cyl(.047,.075,3.45,12),cyl(.13,.16,.18,12),box(.12,.25,.11,0,.18,0),
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0,3.18,0),new THREE.Vector3(0,3.43,.18),new THREE.Vector3(0,3.52,.65),new THREE.Vector3(0,3.48,1.06)]),10,.038,6,false),
            sb(.25,.075,.46,.025,0,3.42,1.06)
        ])},
        {slot:'lamp',geometry:sb(.19,.018,.34,.009,0,3.409,1.09)}
    ]),
    streetlight_double: P({ group: 'decor', light: true, overhang: true, text: 'Boulevard dual-arm LED avenue mast; arms project toward +Z and −Z' }, () => {
        const arm = dir => merge([
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 4.1, 0), new THREE.Vector3(0, 4.38, 0.22 * dir), new THREE.Vector3(0, 4.48, 0.72 * dir), new THREE.Vector3(0, 4.44, 1.1 * dir)]), 10, 0.04, 6, false),
            sb(0.26, 0.08, 0.46, 0.025, 0, 4.38, 1.1 * dir)
        ]);
        return [
            { slot: 'iron', geometry: merge([cyl(0.06, 0.095, 4.45, 12), cyl(0.16, 0.2, 0.24, 12), arm(1), arm(-1)]) },
            { slot: 'lamp_cool', geometry: merge([sb(0.2, 0.02, 0.34, 0.008, 0, 4.365, 1.12), sb(0.2, 0.02, 0.34, 0.008, 0, 4.365, -1.12)]) }
        ];
    }),
    highway_gantry_light: P({ group: 'decor', light: true, overhang: true, text: 'Tall highway parapet luminaire mast projecting cantilevered hood over lanes (+Z)' }, () => [
        { slot: 'iron', geometry: merge([
            cyl(0.055, 0.085, 4.55, 10), cyl(0.14, 0.16, 0.2, 10),
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 4.25, 0), new THREE.Vector3(0, 4.58, 0.35), new THREE.Vector3(0, 4.65, 1.05)]), 8, 0.04, 6, false),
            sb(0.32, 0.09, 0.52, 0.02, 0, 4.58, 1.12)
        ]) },
        { slot: 'lamp_cool', geometry: sb(0.26, 0.022, 0.42, 0.008, 0, 4.565, 1.14) }
    ]),
    park_lamp: P({ group: 'decor', light: true, overhang: true, text: 'Pedestrian cast-iron park lamp post with warm spherical globe' }, () => [
        { slot: 'iron', geometry: merge([cyl(0.045, 0.065, 2.7, 10), cyl(0.13, 0.17, 0.22, 10), cyl(0.09, 0.05, 0.08, 10, 0, 2.66), cyl(0.08, 0.02, 0.08, 8, 0, 2.98)]) },
        { slot: 'lamp_amber', geometry: new THREE.SphereGeometry(0.19, 12, 10).translate(0, 2.86, 0) }
    ]),
    sodium_mast: P({ group: 'decor', light: true, overhang: true, text: 'Industrial high-pressure sodium gooseneck yard lamp (+Z)' }, () => [
        { slot: 'iron', geometry: merge([
            cyl(0.055, 0.08, 3.7, 10), cyl(0.15, 0.18, 0.22, 10),
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 3.5, 0), new THREE.Vector3(0, 3.92, 0.22), new THREE.Vector3(0, 3.9, 0.65), new THREE.Vector3(0, 3.66, 0.78)]), 10, 0.032, 6, false),
            cyl(0.1, 0.24, 0.12, 12, 0, 3.55, 0.78)
        ]) },
        { slot: 'lamp_amber', geometry: new THREE.SphereGeometry(0.11, 10, 8).translate(0, 3.52, 0.78) }
    ]),
    bollard_light: P({ group: 'decor', light: true, text: 'Modern architectural LED pathway bollard' }, () => {
        const louvers = [0, 1, 2, 3].map(i => box(0.02, 0.16, 0.02, Math.cos(i * Math.PI / 2) * 0.09, 0.64, Math.sin(i * Math.PI / 2) * 0.09));
        return [
            { slot: 'iron', geometry: merge([cyl(0.095, 0.105, 0.64, 12), cyl(0.13, 0.14, 0.04, 12), cyl(0.115, 0.115, 0.06, 12, 0, 0.8), ...louvers]) },
            { slot: 'lamp', geometry: cyl(0.085, 0.085, 0.16, 12, 0, 0.64) }
        ];
    }),
    wall_sconce: P({ group: 'decor', light: true, text: 'Architectural up/down wall sconce (back at −Z faces room/street)' }, () => [
        { slot: 'iron', geometry: merge([box(0.18, 0.24, 0.08, 0, 0.15, -0.44), sb(0.22, 0.28, 0.14, 0.02, 0, 0.14, -0.36)]) },
        { slot: 'lamp', geometry: merge([cyl(0.065, 0.065, 0.04, 10, 0, 0.42, -0.35), cyl(0.065, 0.065, 0.04, 10, 0, 0.11, -0.35)]) }
    ]),
    work_light: P({ group: 'decor', light: true, overhang: true, text: 'Portable yellow tripod dual-halogen construction/security worklight' }, () => {
        const legs = [0, 1, 2].map(i => cyl(0.02, 0.025, 0.75, 6).rotateX(-0.42).translate(0, 0, 0.3).rotateY(i * Math.PI * 2 / 3));
        return [
            { slot: 'steel_yellow', geometry: merge([...legs, cyl(0.032, 0.04, 0.92, 8, 0, 0.62), box(0.68, 0.05, 0.05, 0, 1.54, 0)]) },
            { slot: 'iron', geometry: merge([sb(0.24, 0.2, 0.1, 0.02, -0.22, 1.58, 0.02), sb(0.24, 0.2, 0.1, 0.02, 0.22, 1.58, 0.02)]) },
            { slot: 'lamp_cool', geometry: merge([box(0.18, 0.14, 0.03, -0.22, 1.61, 0.07), box(0.18, 0.14, 0.03, 0.22, 1.61, 0.07)]) }
        ];
    }),
    pendant_lamp: P({ group: 'decor', light: true, text: 'Suspended interior ceiling pendant lamp with warm diffuser' }, () => [
        { slot: 'iron', geometry: merge([cyl(0.014, 0.014, 0.36, 6, 0, 0.6), cyl(0.045, 0.24, 0.14, 14, 0, 0.48)]) },
        { slot: 'lamp', geometry: new THREE.SphereGeometry(0.08, 10, 8).translate(0, 0.44, 0) }
    ]),
    floodlight: P({ group: 'decor', light: true, overhang: true, text: 'Twin-head high-mast security floodlight with concrete base' }, () => [
        { slot: 'plinth', geometry: cyl(0.18, 0.22, 0.24, 10) },
        { slot: 'iron', geometry: merge([cyl(0.06, 0.09, 4.4, 8), box(0.95, 0.07, 0.07, 0, 4.4, 0), sb(0.28, 0.22, 0.12, 0.02, -0.32, 4.18, 0.02), sb(0.28, 0.22, 0.12, 0.02, 0.32, 4.18, 0.02)]) },
        { slot: 'lamp_cool', geometry: merge([box(0.22, 0.16, 0.04, -0.32, 4.21, 0.08).rotateX(-0.25), box(0.22, 0.16, 0.04, 0.32, 4.21, 0.08).rotateX(-0.25)]) }
    ]),
    mailbox: P({ group: 'decor' }, () => [{ slot: 'frame', geometry: box(0.06, 0.9, 0.06) }, { slot: 'self_dark', geometry: sb(0.22, 0.26, 0.4, 0.06, 0, 0.9) }]),
    hydrant: P({ group: 'decor' }, () => [{ slot: 'red', geometry: merge([cyl(0.1, 0.12, 0.5, 10), new THREE.SphereGeometry(0.1, 10, 6).translate(0, 0.5, 0), disc(0.05, 0.36, 8, 0, 0.32, 0).rotateY(Math.PI / 2)]) }]),
    flowers: P({ group: 'decor' }, () => [{ slot: 'leaves', geometry: blob(0.22, 1, 31, [1.4, 0.5, 1.4], 0.4).translate(0, 0.1, 0) }, { slot: 'flowers', geometry: merge([0, 1, 2, 3, 4].map(i => blob(0.05, 0, i + 3).translate(Math.cos(i * 1.3) * 0.2, 0.22, Math.sin(i * 1.3) * 0.2))) }]),
    shrub: P({ group: 'decor' }, () => [{ slot: 'hedge', geometry: blob(0.42, 1, 37, [1.2, 0.9, 1.1], 0.3).translate(0, 0.32, 0) }]),
    patio_set: P({ group: 'decor', text: 'Outdoor table with four chairs' }, () => [
        { slot: 'wood', geometry: merge([box(1.2, 0.05, 0.75, 0, 0.7), ...legs4(1.1, 0.65, 0.7, 0.05)]) },
        { slot: 'frame', geometry: merge([[-0.35, 0.62], [0.35, 0.62], [-0.35, -0.62], [0.35, -0.62]].flatMap(([x, z]) => [box(0.4, 0.04, 0.38, x, 0.42, z), box(0.4, 0.42, 0.04, x, 0.44, z + Math.sign(z) * 0.18), ...legs4(0.36, 0.34, 0.42, 0.025).map(g => g.translate(x, 0, z))])) }
    ]),
    umbrella: P({ group: 'decor' }, () => [{ slot: 'chrome', geometry: cyl(0.02, 0.02, 2.1, 6) }, { slot: 'canvas_white', geometry: new THREE.ConeGeometry(1.1, 0.35, 8, 1, true).translate(0, 2.1, 0) }]),
    drain: P({ group: 'decor' }, () => [{ slot: 'frame', geometry: box(0.5, 0.012, 0.32, 0, 0.002) }]),
    bollard: P({ group: 'decor' }, () => [{ slot: 'iron', geometry: merge([cyl(0.14, 0.18, 0.5, 10), cyl(0.2, 0.2, 0.06, 10, 0, 0.5)]) }]),
    bus_stop: P({ group: 'decor', text: 'Bus shelter (glass panels, roof, bench)', overhang: true }, () => [
        { slot: 'iron', geometry: merge([box(0.06, 2.2, 0.06, -1.4, 0, -0.5), box(0.06, 2.2, 0.06, 1.4, 0, -0.5), box(0.06, 2.2, 0.06, -1.4, 0, 0.4), box(0.06, 2.2, 0.06, 1.4, 0, 0.4)]) },
        { slot: 'glass', geometry: merge([box(2.8, 1.8, 0.02, 0, 0.2, -0.5), box(0.02, 1.8, 0.9, -1.4, 0.2, -0.05)]) },
        { slot: 'frame', geometry: merge([box(3.0, 0.08, 1.2, 0, 2.2), box(2.2, 0.05, 0.36, 0, 0.45, -0.3)]) }
    ]),
    gate_sign: P({ group: 'decor' }, () => [{ slot: 'iron', geometry: merge([box(0.06, 1.9, 0.06, -0.5), box(0.06, 1.9, 0.06, 0.5)]) }, { slot: 'canvas_white', geometry: box(1.1, 0.5, 0.03, 0, 1.4) }]),
    crane_leg: P({ group: 'decor', overhang: true }, () => [{ slot: 'steel_yellow', geometry: merge([box(0.4, 6, 0.4), box(0.3, 0.3, 3.2, 0, 5.8, 1.4), box(0.08, 4.2, 0.08, 0, 1.2, 1.2).rotateX(0.6)]) }]),
    price_sign: P({ group: 'decor', light: true }, () => [{ slot: 'iron', geometry: merge([box(0.12, 3.2, 0.12, -0.5), box(0.12, 3.2, 0.12, 0.5)]) }, { slot: 'canvas_white', geometry: box(1.4, 1.1, 0.12, 0, 2.6) }, { slot: 'lamp', geometry: box(1.2, 0.3, 0.13, 0, 2.7) }]),
    air_pump: P({ group: 'decor' }, () => [{ slot: 'red', geometry: sb(0.3, 1.1, 0.24, 0.04) }]),
    motel_sign: P({ group: 'decor', light: true }, () => [{ slot: 'iron', geometry: box(0.16, 4, 0.16) }, { slot: 'red', geometry: sb(1.6, 1.0, 0.18, 0.06, 0, 3.6) }, { slot: 'lamp', geometry: box(1.3, 0.25, 0.2, 0, 3.95) }]),
    canopy: P({ group: 'decor', text: 'Forecourt canopy roof, 1 × 1 (scaled per instance; carried by steel columns)' }, () => [
        { slot: 'lacquer', geometry: box(1, 0.36, 1, 0, 0.04) },
        { slot: 'red', geometry: box(1.004, 0.12, 1.004, 0, 0.18) },
        { slot: 'lamp', geometry: box(0.7, 0.02, 0.7, 0, 0.02) }
    ]),
    stepping: P({ group: 'decor' }, () => [{ slot: 'plinth', geometry: sb(0.5, 0.03, 0.4, 0.01, 0, 0.0) }]),

    cash_stack: P({ group: 'decor', text: 'Bundled cash on a table (story beat)' }, () => [{ slot: 'flowers', geometry: merge([box(0.18, 0.06, 0.1, -0.12, 0, -0.1), box(0.18, 0.06, 0.1, 0.1, 0, -0.06), box(0.18, 0.06, 0.1, -0.02, 0.06, -0.1)]) }]),
    rifle_rack: P({ group: 'decor', text: 'Rifles laid on a crate (arms cache beat)' }, () => [{ slot: 'iron', geometry: merge([box(0.8, 0.04, 0.08, 0, 0.02, -0.12), box(0.8, 0.04, 0.08, 0, 0.02, 0.06), box(0.12, 0.08, 0.1, 0.36, 0.02, -0.12), box(0.12, 0.08, 0.1, 0.36, 0.02, 0.06)]) }]),
    litter: P({ group: 'decor', text: 'Wind-blown litter and cans; story grime' }, () => [{ slot: 'canvas_white', geometry: merge([box(0.16, 0.004, 0.2, -0.2, 0.002, 0.15).rotateY(0.9), box(0.14, 0.004, 0.18, 0.22, 0.002, -0.1).rotateY(-0.4)]) }, { slot: 'red', geometry: merge([cyl(0.03, 0.03, 0.1, 6).rotateZ(Math.PI / 2).translate(0.05, 0.03, 0.2), cyl(0.03, 0.03, 0.1, 6).rotateZ(Math.PI / 2).rotateY(1.1).translate(-0.12, 0.03, -0.22)]) }]),
    puddle: P({ group: 'decor', text: 'Standing water stain; story grime' }, () => [{ slot: 'self_dark', geometry: merge([blob(0.32, 0, 51, [1.6, 0.02, 1], 0.1).translate(0, 0.004, 0), blob(0.18, 0, 53, [1.2, 0.02, 1], 0.1).translate(0.3, 0.004, 0.18)]) }]),
    cracks: P({ group: 'decor', text: 'Cracked paving and patched asphalt; story grime' }, () => [{ slot: 'frame', geometry: merge([box(0.7, 0.006, 0.03, 0, 0.003, 0).rotateY(0.5), box(0.4, 0.006, 0.03, 0.25, 0.003, 0.2).rotateY(-0.6), box(0.3, 0.006, 0.03, -0.3, 0.003, -0.15).rotateY(1.3)]) }]),
    weeds: P({ group: 'decor', text: 'Weeds pushing through the seams; story grime' }, () => [{ slot: 'leaves', geometry: merge([0, 1, 2, 3].map(i => blob(0.08, 1, 61 + i, [1, 1.6, 1], 0.3).translate(Math.cos(i * 1.7) * 0.25, 0.08, Math.sin(i * 1.7) * 0.25))) }]),
    trash_bags: P({ group: 'decor', text: 'Bin bags against a wall (+Z faces out); story deco' }, () => [{ slot: 'self_dark', geometry: merge([blob(0.2, 1, 71, [1.1, 0.9, 1], 0.2).translate(-0.18, 0.17, -0.25), blob(0.18, 1, 73, [1, 0.85, 1.1], 0.2).translate(0.16, 0.15, -0.28), blob(0.16, 1, 77, [1, 0.8, 1], 0.2).translate(0, 0.13, -0.05)]) }]),
    pallet_stack: P({ group: 'decor', text: 'Pallets leaned on a wall (+Z faces out); story deco' }, () => [{ slot: 'wood', geometry: merge([0, 1, 2].map(i => box(0.9, 0.08, 0.7, 0, 0.05 + i * 0.1, -0.1))) }]),
    pipe_run: P({ group: 'decor', text: 'Downpipe and conduit on a facade (+Z faces out); story deco' }, () => [{ slot: 'iron', geometry: merge([cyl(0.04, 0.04, 2.6, 6).translate(0, 1.3, -0.4), box(0.5, 0.05, 0.05, 0.2, 0.06, -0.4), box(0.06, 0.06, 0.08, 0, 1.2, -0.44)]) }]),
    graffiti: P({ group: 'decor', text: 'Tag sprayed on a facade (+Z faces out); story deco' }, () => [{ slot: 'red', geometry: merge([box(0.5, 0.08, 0.01, -0.1, 1.0, -0.48).rotateZ(0.2), box(0.35, 0.07, 0.01, 0.15, 1.15, -0.48).rotateZ(-0.3)]) }, { slot: 'canvas_white', geometry: box(0.3, 0.06, 0.01, 0.1, 0.9, -0.485).rotateZ(0.1) }]),
    papers: P({ group: 'decor', text: 'Scattered papers (clutter noise)' }, () => [{ slot: 'canvas_white', geometry: merge([box(0.22, 0.004, 0.3, -0.15, 0.002, 0.1).rotateY(0.4), box(0.22, 0.004, 0.3, 0.12, 0.002, -0.12).rotateY(-0.7), box(0.22, 0.004, 0.3, 0.05, 0.006, 0.18).rotateY(1.2)]) }]),
    debris: P({ group: 'decor', text: 'Broken furniture and plaster (ransacked room)' }, () => [{ slot: 'wood', geometry: merge([box(0.5, 0.05, 0.08, -0.05, 0.02, 0).rotateY(0.6), box(0.36, 0.05, 0.08, 0.12, 0.05, 0.1).rotateY(-0.9)]) }, { slot: 'plinth', geometry: merge([blob(0.09, 0, 41).translate(0.2, 0.04, -0.2), blob(0.07, 0, 43).translate(-0.25, 0.03, 0.22)]) }]),
    cordon: P({ group: 'decor', text: 'Police sawhorse barrier at a closed road (world edge)' }, () => [{ slot: 'iron', geometry: merge([box(0.04, 0.9, 0.3, -0.42, 0, 0), box(0.04, 0.9, 0.3, 0.42, 0, 0)]) }, { slot: 'red', geometry: merge([box(1, 0.16, 0.04, 0, 0.62, 0.02), box(1, 0.12, 0.04, 0, 0.34, 0.02)]) }, { slot: 'lamp', geometry: box(0.1, 0.08, 0.1, -0.42, 0.92, 0) }]),
    wall_sign: P({ group: 'decor', light: true, text: 'Shop or street sign on a facade (+Z faces out); the board takes the building accent' }, () => [{ slot: 'canvas_white', geometry: sb(0.9, 0.36, 0.08, 0.02, 0, 0.3, 0) }, { slot: 'lamp', geometry: box(0.8, 0.06, 0.02, 0, 0.62, 0.045) }]),
    wall_vent: P({ group: 'decor', text: 'Louvred wall vent (+Z faces out)' }, () => [{ slot: 'frame', geometry: merge([box(0.5, 0.4, 0.04, 0, 0.2, 0), ...[0, 1, 2, 3].map(i => box(0.44, 0.03, 0.05, 0, 0.27 + i * 0.08, 0.02).rotateX(0.5))]) }])
};

const circulation={
    escape_rail:P({group:'circulation',overhang:true,text:'Fire-escape perimeter guardrail anchored with toe-board and balusters'},()=>[
        {slot:'self',geometry:merge([
            box(.13,.08,.11,-.46,-.06,.44),box(.13,.08,.11,.46,-.06,.44),
            box(1,.16,.05,0,0,.45),box(.96,.035,.045,0,.50,.45),
            box(.035,.72,.035,-.24,.16,.45),box(.035,.72,.035,0,.16,.45),box(.035,.72,.035,.24,.16,.45),
            box(.055,.92,.055,-.46,0,.45),box(.055,.92,.055,.46,0,.45),
            box(1,.05,.07,0,.865,.45)
        ])}
    ]),
    steel_post:P({group:'circulation'},()=>[{slot:'self',geometry:box(.15,1,.15)}]),
    grate:P({group:'circulation'},()=>[{slot:'self',geometry:merge([box(1,.1,.08,0,.9,-.45),box(1,.1,.08,0,.9,.45),...Array.from({length:7},(_,i)=>box(.035,.055,1,-.45+i*.15,.945,0))])}]),
};
const tacticalFurniture = {
    aid_station: P({group:'furniture',text:'Aid supply cabinet; destructible half cover'}, () => [
        {slot:'canvas_white',geometry:sb(.9,.85,.62,.025)},
        {slot:'red',geometry:merge([box(.28,.07,.02,0,.49,.32),box(.07,.28,.02,0,.385,.32)])},
        {slot:'frame',geometry:box(.92,.04,.64,0,.85)}]),
    tool_chest: P({group:'furniture',text:'Workshop drawers; destructible half cover'}, () => [
        {slot:'red',geometry:sb(.86,.78,.64,.02,0,.08)},
        {slot:'chrome',geometry:merge([.22,.4,.58,.76].map(y=>box(.6,.025,.025,0,y,.335)))},
        {slot:'frame',geometry:box(.9,.05,.68,0,.86)}]),
    server_lower: P({group:'furniture',text:'Server rack base; appliance collision'}, () => [
        {slot:'frame',geometry:sb(.78,1,.7,.02)},
        {slot:'screen',geometry:merge([.15,.4,.65,.9].map(y=>box(.62,.14,.02,0,y-.07,.36)))}]),
    server_upper: P({group:'furniture',text:'Server rack top; appliance collision'}, () => [
        {slot:'frame',geometry:sb(.78,1,.7,.02)},
        {slot:'screen',geometry:merge([.15,.4,.65,.9].map(y=>box(.62,.14,.02,0,y-.07,.36)))},
        {slot:'lamp',geometry:merge([.15,.4,.65,.9].map(y=>box(.03,.025,.025,.24,y,.375)))}]),
};
export const MODERN_PIECES = { ...TRAFFIC_PIECES, ...STREET_PROP_PIECES, ...RAILING_PIECES, ...tacticalFurniture, ...circulation, ...wallTrims, ...furniture, ...outdoor, ...objects, ...decor };

export const MODERN_OVERHANG = new Set(Object.entries(MODERN_PIECES).filter(([, p]) => p.meta.overhang || p.meta.group === 'decor').map(([id]) => id));

export const DECOR_LIGHTS = new Set(Object.entries(decor).filter(([, p]) => p.meta.light).map(([id]) => id));
