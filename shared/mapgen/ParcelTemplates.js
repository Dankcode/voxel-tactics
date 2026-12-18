import { BAY_PIECES, ENCLOSURE_BASES, enclosureCorner } from './LotCatalogue.js';
import { plotLot } from './PlotCatalogue.js';
import { hashString } from '../util/Rng.js';

const LB = 4;
const SIDE_VEC = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };
const VEC_SIDE = v => (v[0] === 0 ? (v[1] < 0 ? 'n' : 's') : (v[0] < 0 ? 'w' : 'e'));
const LOCAL_VEC = { front: [0, -1], back: [0, 1], left: [-1, 0], right: [1, 0] };

const toLot = { n: (u, v) => [u, v], s: (u, v) => [3 - u, 3 - v], w: (u, v) => [v, 3 - u], e: (u, v) => [3 - v, u] };
const rotVec = { n: ([a, b]) => [a, b], s: ([a, b]) => [-a, -b], w: ([a, b]) => [b, -a], e: ([a, b]) => [-b, a] };
const worldSide = (F, side) => VEC_SIDE(rotVec[F](LOCAL_VEC[side]));

export const PARCEL_LAYOUTS = Object.freeze({

    vacant_lot: [[0, 0, 'chainlink', 'front'], [2, 0, 'chainlink', 'front'], [3, 0, 'chainlink', 'front'],
        [0, 1, 'chainlink', 'left'], [0, 2, 'chainlink', 'left'], [0, 3, 'chainlink', 'left'], [0, 0, 'chainlink', 'left'],
        [3, 0, 'chainlink', 'right'], [3, 1, 'chainlink', 'right'], [3, 2, 'chainlink', 'right'], [3, 3, 'chainlink', 'right'],
        [1, 3, 'chainlink', 'back'], [2, 3, 'chainlink', 'back'], [0, 3, 'chainlink', 'back'], [3, 3, 'chainlink', 'back']],

    construction_site: [[0, 0, 'chainlink', 'front'], [1, 0, 'chainlink', 'front'], [3, 0, 'chainlink', 'front'],
        [0, 0, 'chainlink', 'left'], [0, 1, 'chainlink', 'left'], [0, 2, 'chainlink', 'left'], [0, 3, 'chainlink', 'left'],
        [3, 0, 'chainlink', 'right'], [3, 1, 'chainlink', 'right'], [3, 2, 'chainlink', 'right'], [3, 3, 'chainlink', 'right'],
        [0, 3, 'chainlink', 'back'], [1, 3, 'chainlink', 'back'], [2, 3, 'chainlink', 'back'], [3, 3, 'chainlink', 'back'],
        [1, 2, 'jersey', 'front'], [2, 2, 'jersey', 'front']],

    depot_yard: [[0, 0, 'bollard', 'front'], [3, 0, 'bollard', 'front'], [0, 1, 'chainlink', 'left'], [0, 2, 'chainlink', 'left'], [0, 3, 'chainlink', 'left'], [3, 1, 'chainlink', 'right'], [3, 2, 'chainlink', 'right'], [3, 3, 'chainlink', 'right'], [0, 3, 'chainlink', 'back'], [1, 3, 'chainlink', 'back'], [2, 3, 'chainlink', 'back'], [3, 3, 'chainlink', 'back']],

    parking_lot: [[0, 0, 'bollard', 'front'], [3, 0, 'bollard', 'front'], [0, 3, 'low_wall', 'back'], [3, 3, 'low_wall', 'back']],

    alley: [],

    plaza: [[0, 0, 'planter', 'front'], [3, 0, 'planter', 'front'], [0, 2, 'bench', 'left'], [3, 2, 'bench', 'right'], [0, 3, 'tall_planter', 'back'], [3, 3, 'tall_planter', 'back']],
    subway_plaza: [[0, 0, 'planter', 'front'], [3, 0, 'planter', 'front'], [0, 3, 'bench', 'back'], [3, 3, 'bench', 'back']],
    overlook_plaza: [[0, 0, 'planter', 'front'], [3, 0, 'planter', 'front'], [1, 1, 'bench', 'front'], [2, 1, 'bench', 'front'], [0, 3, 'tall_planter', 'back'], [3, 3, 'tall_planter', 'back']],
    courtyard_park: [[0, 1, 'tree', null], [3, 1, 'tree', null], [1, 2, 'bench', 'front'], [2, 2, 'bench', 'front'], [0, 3, 'hedge', 'back'], [3, 3, 'hedge', 'back']],
    amphitheater_steps: [[0, 0, 'planter', 'front'], [3, 0, 'planter', 'front'], [1, 2, 'bench', 'front'], [2, 2, 'bench', 'front'], [0, 3, 'tall_planter', 'back'], [3, 3, 'tall_planter', 'back']],
    loading_yard: [[0, 0, 'bollard', 'front'], [3, 0, 'bollard', 'front'], [0, 1, 'chainlink', 'left'], [0, 2, 'chainlink', 'left'], [0, 3, 'chainlink', 'left'], [3, 1, 'chainlink', 'right'], [3, 2, 'chainlink', 'right'], [3, 3, 'chainlink', 'right'], [0, 3, 'chainlink', 'back'], [1, 3, 'chainlink', 'back'], [2, 3, 'chainlink', 'back'], [3, 3, 'chainlink', 'back']],
    motor_pool: [[0, 0, 'bollard', 'front'], [3, 0, 'bollard', 'front'], [0, 1, 'chainlink', 'left'], [0, 2, 'chainlink', 'left'], [0, 3, 'chainlink', 'left'], [3, 1, 'chainlink', 'right'], [3, 2, 'chainlink', 'right'], [3, 3, 'chainlink', 'right'], [0, 3, 'chainlink', 'back'], [1, 3, 'chainlink', 'back'], [2, 3, 'chainlink', 'back'], [3, 3, 'chainlink', 'back']],

    pocket_park: [[0, 0, 'hedge', 'left'], [0, 1, 'hedge', 'left'], [0, 2, 'hedge', 'left'], [0, 3, 'hedge', 'left'],
        [3, 0, 'hedge', 'right'], [3, 1, 'hedge', 'right'], [3, 2, 'hedge', 'right'], [3, 3, 'hedge', 'right'],
        [1, 3, 'hedge', 'back'], [2, 3, 'hedge', 'back'], [1, 1, 'tree', null], [2, 2, 'tree', null], [2, 1, 'bench', 'left']],

    backyard: [[0, 1, 'fence', 'left'], [0, 2, 'fence', 'left'], [0, 3, 'fence', 'left'], [3, 1, 'fence', 'right'], [3, 2, 'fence', 'right'],
        [3, 3, 'fence', 'right'], [1, 3, 'fence', 'back'], [2, 3, 'fence', 'back'], [0, 0, 'hedge', 'front'], [3, 0, 'hedge', 'front'], [2, 1, 'tree', null]],
    community_garden: [[0, 0, 'tree', null], [3, 0, 'tree', null], [0, 1, 'planter', 'left'], [0, 2, 'planter', 'left'],
        [3, 1, 'planter', 'right'], [3, 2, 'planter', 'right'], [1, 3, 'hedge', 'back'], [2, 3, 'hedge', 'back'],
        [0, 3, 'bench', 'back'], [3, 3, 'bench', 'back']],
    civic_green: [[0, 1, 'tree', null], [3, 1, 'tree', null], [0, 2, 'bench', 'left'], [3, 2, 'bench', 'right'],
        [0, 3, 'low_wall', 'back'], [3, 3, 'low_wall', 'back'], [1, 3, 'hedge', 'back'], [2, 3, 'hedge', 'back']]
});

export const PARCEL_VARIANTS = Object.freeze({
    vacant_lot: [
        PARCEL_LAYOUTS.vacant_lot,
        [[0, 0, 'chainlink', 'front'], [2, 0, 'chainlink', 'front'], [3, 0, 'chainlink', 'front'], [1, 2, 'drystone', 'front']],
        [[0, 0, 'drystone', 'front'], [3, 0, 'drystone', 'front'], [2, 2, 'tree', null]]
    ],
    construction_site: [
        PARCEL_LAYOUTS.construction_site,
        [[0, 0, 'chainlink', 'front'], [1, 0, 'chainlink', 'front'], [2, 0, 'chainlink', 'front'], [3, 0, 'chainlink', 'front'], [0, 2, 'jersey', 'front'], [2, 2, 'jersey', 'front'], [3, 3, 'tree', null]]
    ],
    depot_yard: [
        PARCEL_LAYOUTS.depot_yard,
        [[0, 1, 'bollard', 'left'], [0, 2, 'low_wall', 'left'], [2, 3, 'chainlink', 'back'], [3, 3, 'chainlink', 'back'], { vehicle: 'truck', u: 1, v: 2, dir: 'front' }],
        [[0, 1, 'bollard', 'left'], [3, 1, 'bollard', 'right'], [0, 3, 'low_wall', 'back'], [3, 3, 'low_wall', 'back'], { vehicle: 'abandoned_car', u: 1, v: 2, dir: 'front' }]
    ],
    parking_lot: [
        PARCEL_LAYOUTS.parking_lot,
        [[0, 0, 'bollard', 'front'], [3, 0, 'bollard', 'front'], [0, 3, 'low_wall', 'back'], [3, 3, 'low_wall', 'back'], [1, 1, 'jersey', 'front']],
        [[0, 0, 'bollard', 'front'], [3, 0, 'bollard', 'front'], [0, 3, 'jersey', 'back'], [3, 3, 'jersey', 'back'], [2, 1, 'bollard', 'front']]
    ],
    plaza: [
        PARCEL_LAYOUTS.plaza,
        [[0, 0, 'planter', 'front'], [3, 0, 'planter', 'front'], [1, 1, 'low_wall', 'front'], [2, 1, 'low_wall', 'front'], [1, 2, 'bench', 'front'], [2, 2, 'bench', 'front'], [0, 3, 'tall_planter', 'back'], [3, 3, 'tall_planter', 'back']],
        [[0, 0, 'planter', 'front'], [3, 0, 'planter', 'front'], [1, 1, 'cafe_patio', 'front'], [2, 1, 'cafe_patio', 'front'], [0, 3, 'low_wall', 'back'], [3, 3, 'low_wall', 'back']]
    ],
    subway_plaza: [
        PARCEL_LAYOUTS.subway_plaza,
        [[0, 0, 'planter', 'front'], [3, 0, 'planter', 'front'], [1, 2, 'bench', 'front'], [2, 2, 'bench', 'front'], [0, 3, 'tall_planter', 'back'], [3, 3, 'tall_planter', 'back']]
    ],
    pocket_park: [
        PARCEL_LAYOUTS.pocket_park,
        [[0, 1, 'hedge', 'left'], [0, 2, 'hedge', 'left'], [3, 1, 'hedge', 'right'], [3, 2, 'hedge', 'right'], [1, 1, 'tree', null], [2, 2, 'tree', null], [1, 3, 'bench', 'back']],
        [[1, 1, 'tree', null], [2, 1, 'tree', null], [0, 3, 'low_wall', 'back'], [3, 3, 'low_wall', 'back'], [1, 2, 'bench', 'front']]
    ],
    backyard: [
        PARCEL_LAYOUTS.backyard,
        [[0, 1, 'fence', 'left'], [0, 2, 'fence', 'left'], [3, 1, 'fence', 'right'], [3, 2, 'fence', 'right'], [1, 1, 'tree', null], [2, 3, 'low_wall', 'back']]
    ],

    market_square: [
        [[0, 0, 'planter', 'front'], [3, 0, 'planter', 'front'], [1, 1, 'market_stall', 'front'], [2, 1, 'market_stall', 'front'], [0, 3, 'cafe_patio', 'back'], [3, 3, 'cafe_patio', 'back']],
        [[0, 0, 'market_stall', 'left'], [0, 3, 'tree', null], [3, 3, 'market_stall', 'back']]
    ],
    civic_plaza: [
        [[0, 0, 'tall_planter', 'front'], [3, 0, 'tall_planter', 'front'], [1, 1, 'low_wall', 'front'], [2, 2, 'tree', null], [0, 3, 'bench', 'back'], [3, 3, 'bench', 'back']],
        [[0, 0, 'planter', 'front'], [3, 0, 'planter', 'front'], [1, 2, 'bench', 'front'], [2, 2, 'bench', 'front'], [0, 3, 'tall_planter', 'back'], [3, 3, 'tall_planter', 'back']]
    ],
    transit_bay: [
        [[0, 0, 'bollard', 'front'], [3, 0, 'bollard', 'front'], [1, 3, 'bench', 'back'], [2, 3, 'bench', 'back'], { vehicle: 'bus', u: 0, v: 2, dir: 'front' }],
        [[0, 3, 'planter', 'back'], [3, 3, 'planter', 'back'], { vehicle: 'abandoned_car', u: 1, v: 2, dir: 'front' }]
    ],
    container_depot: [
        [[0, 1, 'bollard', 'left'], [2, 3, 'low_wall', 'back'], [3, 3, 'low_wall', 'back'], { vehicle: 'truck', u: 0, v: 2, dir: 'front' }],
        [[0, 0, 'bollard', 'front'], [3, 0, 'bollard', 'front'], { vehicle: 'container', u: 0, v: 2, dir: 'front' }]
    ],
    fuel_forecourt: [
        [[0, 0, 'bollard', 'front'], [3, 0, 'bollard', 'front'], [1, 1, 'fuel_pump', 'front'], [2, 1, 'fuel_pump', 'front'], [0, 3, 'planter', 'back'], [3, 3, 'planter', 'back']],
        [[1, 1, 'fuel_pump', 'front'], [2, 1, 'fuel_pump', 'front'], { vehicle: 'abandoned_car', u: 1, v: 2, dir: 'front' }]
    ],
    checkpoint_yard: [
        [[0, 0, 'checkpoint', 'front'], [3, 0, 'checkpoint', 'front'], [0, 2, 'drystone', 'left'], [3, 2, 'drystone', 'right'], [2, 3, 'drystone', 'back']],
        [[1, 0, 'checkpoint', 'front'], [2, 0, 'checkpoint', 'front'], { vehicle: 'truck', u: 0, v: 2, dir: 'front' }]
    ],
    canal_dock: [
        [[0, 0, 'bollard', 'front'], [3, 0, 'bollard', 'front'], [1, 2, 'bench', 'front'], [2, 2, 'bench', 'front']],
        [[0, 0, 'planter', 'front'], [3, 0, 'planter', 'front'], { vehicle: 'truck', u: 0, v: 2, dir: 'front' }]
    ],
    courtyard_park: [
        PARCEL_LAYOUTS.courtyard_park,
        [[0, 0, 'planter', 'front'], [3, 0, 'planter', 'front'], [1, 2, 'tree', null], [2, 2, 'bench', 'front'], [0, 3, 'hedge', 'back'], [3, 3, 'hedge', 'back']]
    ],
    amphitheater_steps: [
        PARCEL_LAYOUTS.amphitheater_steps,
        [[0, 0, 'planter', 'front'], [3, 0, 'planter', 'front'], [0, 2, 'bench', 'left'], [3, 2, 'bench', 'right'], [1, 3, 'tall_planter', 'back'], [2, 3, 'tall_planter', 'back']]
    ],
    loading_yard: [
        PARCEL_LAYOUTS.loading_yard,
        [[0, 0, 'bollard', 'front'], [3, 0, 'bollard', 'front'], [1, 3, 'low_wall', 'back'], [2, 3, 'low_wall', 'back'], { vehicle: 'truck', u: 0, v: 2, dir: 'front' }]
    ],
    motor_pool: [
        PARCEL_LAYOUTS.motor_pool,
        [[0, 0, 'bollard', 'front'], [3, 0, 'bollard', 'front'], [0, 3, 'low_wall', 'back'], { vehicle: 'truck', u: 1, v: 2, dir: 'front' }]
    ],
    overlook_plaza: [
        PARCEL_LAYOUTS.overlook_plaza,
        [[0, 0, 'planter', 'front'], [3, 0, 'planter', 'front'], [1, 1, 'tree', null], [0, 3, 'low_wall', 'back'], [3, 3, 'low_wall', 'back']]
    ]
});

const YARD_EDGES = Object.freeze({
    yard_garden: { street: 'hedge', boundary: 'fence', gateEvery: 3 },
    yard_industrial: { street: null, boundary: 'chainlink', gateEvery: 4 },
    yard_paved: { street: 'planter', boundary: null, cornersOnly: true }
});

export function lotFrontage(plot, lot) {
    for (const s of ['s', 'n', 'w', 'e']) { const [dx, dy] = SIDE_VEC[s]; if (plotLot(plot, lot.lx + dx, lot.ly + dy)?.road) return s; }
    return null;
}

function pieceId(base, side, F) {
    if (base === 'tree' || base === 'rubble' || base === 'boulder') return base;
    if (base === 'dumpster') return F === 'n' || F === 's' ? 'dumpster_x' : 'dumpster_y';
    if (!side) return BAY_PIECES[base] ? base : null;
    const id = `${base}_${worldSide(F, side)}`;
    return BAY_PIECES[id] ? id : null;
}

function pinVehicle(pins, bayGrid, bx0, by0, u, v, F, base, dir, bayOk) {
    const parts = base === 'bus' ? 4 : base === 'truck' || base === 'container' ? 3 : 2;
    const alongAxis = F === 'n' || F === 's' ? (dir === 'front' || dir === 'back' ? 'x' : 'y') : (dir === 'front' || dir === 'back' ? 'y' : 'x');
    const step = alongAxis === 'x' ? [1, 0] : [0, 1];
    const [si, sj] = toLot[F](u, v);
    const startX = alongAxis === 'x' ? bx0 + Math.min(si, LB - parts) : bx0 + si;
    const startY = alongAxis === 'y' ? by0 + Math.min(sj, LB - parts) : by0 + sj;
    const coords = Array.from({ length: parts }, (_, k) => [startX + step[0] * k, startY + step[1] * k, `${base}_${alongAxis}_${'abcd'[k]}`]);
    if (coords.every(([bx, by, id]) => {
        const bay = bayGrid.at(bx, by), p = BAY_PIECES[id];
        return bay && p && !bay.blocked && !bay.protected.length && !pins.has(`${bx},${by}`) && bayOk(bay, p);
    })) {
        for (const [bx, by, id] of coords) pins.set(`${bx},${by}`, id);
    }
}

export const LOW_WALL_SWAP = Object.freeze({
    plaza: 'planter', civic_plaza: 'planter', overlook_plaza: 'planter', subway_plaza: 'planter', market_square: 'planter',
    parking_lot: 'planter', depot_yard: 'jersey', container_depot: 'jersey', loading_yard: 'jersey', motor_pool: 'jersey',
    checkpoint_yard: 'jersey', pocket_park: 'hedge'
});
const MIRROR_SIDE = Object.freeze({ left: 'right', right: 'left' });
const VEHICLE_PARTS = Object.freeze({ bus: 4, truck: 3, container: 3 });

export function shapeLayout(kind, layout) {
    if (!layout) return layout;
    const swap = LOW_WALL_SWAP[kind];
    const items = layout.map(it => Array.isArray(it) && it[2] === 'low_wall' && swap ? [it[0], it[1], swap, it[3]] : it);
    const taken = new Set();
    for (const it of items) {
        if (Array.isArray(it)) { taken.add(`${it[0]},${it[1]}`); continue; }
        if (!it?.vehicle) continue;
        const parts = VEHICLE_PARTS[it.vehicle] || 2, along = (it.dir || 'front') === 'front' || it.dir === 'back';
        for (let k = 0; k < parts; k++) taken.add(along ? `${Math.min(it.u, LB - parts) + k},${it.v}` : `${it.u},${Math.min(it.v, LB - parts) + k}`);
    }
    const left = new Map(items.filter(it => Array.isArray(it) && it[0] < LB / 2).map(it => [`${it[0]},${it[1]}`, it]));
    const out = items.map(it => {
        if (!Array.isArray(it) || it[0] < LB / 2) return it;
        const twin = left.get(`${LB - 1 - it[0]},${it[1]}`);
        return twin ? [it[0], it[1], twin[2], MIRROR_SIDE[twin[3]] || twin[3]] : it;
    });
    for (const it of items) {
        if (!Array.isArray(it)) continue;
        const [u, v, base, side] = it, mu = LB - 1 - u;
        if (mu === u || taken.has(`${mu},${v}`)) continue;
        taken.add(`${mu},${v}`);
        out.push([mu, v, base, MIRROR_SIDE[side] || side]);
    }
    return out;
}

export function planParcelPins(plot, bayGrid, lotKindAt, lotPoolOf, opts = {}) {
    const seed = opts?.seed ?? plot?.seed ?? 1;
    const pins = new Map();
    const bayOk = (bay, p) => {
        if (!p || bay.blocked || bay.cls === 'sidewalk' || bay.cls === 'driveway' || bay.cls === 'carriageway' || bay.cls.startsWith('lane_') || bay.cls.startsWith('parking_')) return false;
        const surf = bay.cls.startsWith('parking_') ? 'asphalt' : bay.cls.startsWith('lane_') ? 'lane' : bay.cls;
        if (p.surfaces && !p.surfaces.includes(surf)) return false;
        if (p.cells.some(([x, y]) => bay.protected.some(([px, py]) => px === x && py === y))) return false;
        if ((p.base === 'tree' || p.base === 'dumpster') && bay.protected.length) return false;
        return true;
    };
    const set = (bx, by, id) => {
        const bay = bayGrid.at(bx, by), p = BAY_PIECES[id];
        if (!id || !bay || !bayOk(bay, p)) return;
        const prev = pins.get(`${bx},${by}`), corner = prev && enclosureCorner(prev, id);
        if (corner && !bayOk(bay, BAY_PIECES[corner])) return;
        pins.set(`${bx},${by}`, corner || id);
    };
    for (const lot of plot.lots) {
        if (lot.road) continue;
        const kind = lotKindAt(lot); if (!kind) continue;
        const F = lotFrontage(plot, lot) || 's';
        const bx0 = lot.lx * LB, by0 = lot.ly * LB;
        if (kind === 'container_yard') { containerYard(pins, bayGrid, bx0, by0, F, `${seed}:${lot.lx},${lot.ly}`); continue; }
        const variants = PARCEL_VARIANTS[kind];
        const layout = shapeLayout(kind, variants ? variants[hashString(`${seed}:${lot.lx},${lot.ly}:${kind}`) % variants.length] : PARCEL_LAYOUTS[kind]);
        if (layout) {
            for (const item of layout) {
                if (!Array.isArray(item) && item?.vehicle) { pinVehicle(pins, bayGrid, bx0, by0, item.u, item.v, F, item.vehicle, item.dir || 'front', bayOk); continue; }
                const [u, v, base, side] = item;
                const [i, j] = toLot[F](u, v);
                set(bx0 + i, by0 + j, pieceId(base, side, F));
            }
            continue;
        }

        const yard = YARD_EDGES[lotPoolOf(kind)]; if (!yard) continue;
        for (const s of ['n', 's', 'w', 'e']) {
            const [dx, dy] = SIDE_VEC[s], n = plotLot(plot, lot.lx + dx, lot.ly + dy);
            if (n && !n.road && lotKindAt(n) === kind) continue;
            const base = n?.road ? yard.street : yard.boundary; if (!base) continue;
            for (let t = 0; t < LB; t++) {
                if (yard.cornersOnly && t !== 0 && t !== LB - 1) continue;
                if (yard.gateEvery && t === 1) continue;
                const [i, j] = s === 'n' ? [t, 0] : s === 's' ? [t, LB - 1] : s === 'w' ? [0, t] : [LB - 1, t];
                set(bx0 + i, by0 + j, BAY_PIECES[`${base}_${s}`] ? `${base}_${s}` : null);
            }
        }
    }
    pruneLoneEnclosures(pins);
    return pins;
}

export function pruneLoneEnclosures(pins) {
    const base = id => BAY_PIECES[id]?.base;
    for (const [key, id] of [...pins]) {
        if (!ENCLOSURE_BASES.includes(base(id))) continue;
        const [bx, by] = key.split(',').map(Number);
        const linked = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => base(pins.get(`${bx + dx},${by + dy}`)) === base(id));
        if (!linked) pins.delete(key);
    }
    return pins;
}

function containerYard(pins, bayGrid, bx0, by0, F, seed = '1') {
    const alongY = (hashString(`${seed}:caxis`) & 1) === 1;
    const used = new Set();
    if (alongY) {
        const cols = F === 'e' ? [0, 2] : [1, 3], j0 = F === 's' ? 0 : 1;
        for (const i of cols) {
            const parts = ['container_y_a', 'container_y_b', 'container_y_c'].map((id, k) => [bx0 + i, by0 + j0 + k, id]);
            if (parts.every(([bx, by]) => { const b = bayGrid.at(bx, by); return b && !b.blocked && !b.protected.length; })) for (const [bx, by, id] of parts) { pins.set(`${bx},${by}`, id); used.add(`${bx},${by}`); }
        }
    } else {
        const rows = F === 's' ? [0, 2] : [1, 3], i0 = F === 'w' ? 1 : 0;
        for (const j of rows) {
            const parts = ['container_x_a', 'container_x_b', 'container_x_c'].map((id, k) => [bx0 + i0 + k, by0 + j, id]);
            if (parts.every(([bx, by]) => { const b = bayGrid.at(bx, by); return b && !b.blocked && !b.protected.length; })) for (const [bx, by, id] of parts) { pins.set(`${bx},${by}`, id); used.add(`${bx},${by}`); }
        }
    }
    for (let t = 0; t < LB; t++) {
        if (t === 1) continue;
        const [i, j] = F === 'n' ? [t, 0] : F === 's' ? [t, 3] : F === 'w' ? [0, t] : [3, t];
        const bx = bx0 + i, by = by0 + j, b = bayGrid.at(bx, by);
        if (!b || b.blocked || used.has(`${bx},${by}`) || b.protected.length) continue;
        pins.set(`${bx},${by}`, `chainlink_${F}`);
    }
}

export function planStreetTrees(bayGrid) {
    const pins = new Map();
    const isRoad = b => b && (b.cls === 'carriageway' || b.cls.startsWith('lane_') || b.cls.startsWith('parking_'));
    for (const b of bayGrid.bays) {
        if (b.blocked || b.cls !== 'sidewalk' || b.protected.length || (b.bx + b.by) % 4 !== 2) continue;
        const nbs = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([ox, oy]) => bayGrid.at(b.bx + ox, b.by + oy));
        if (nbs.some(n => !n || n.blocked)) continue;
        if (nbs.filter(isRoad).length > 1) continue;
        pins.set(`${b.bx},${b.by}`, 'tree');
    }
    return pins;
}

export function planRoadsideCover(plot, bayGrid, buildings = [], seed = 1) {
    const pins = new Map();
    if (!plot || plot.sewer || plot.rooftop || plot.prison || plot.lab || plot.metro === 'station') return pins;
    const isRoad = b => b && (b.cls === 'carriageway' || b.cls.startsWith('lane_'));
    const aprons = new Set();
    for (const b of buildings) for (const d of b.exits || []) {
        const out = SIDE_VEC[d.side];
        if (!out) continue;
        const sv = [out[1], out[0]];
        for (let depth = 1; depth <= 2; depth++) for (let sd = -1; sd <= 1; sd++) {
            aprons.add(`${b.x0 + d.x + out[0] * depth + sv[0] * sd},${b.y0 + d.y + out[1] * depth + sv[1] * sd}`);
        }
    }
    const bases = ['planter', 'bollard', 'tall_planter', 'bench'];
    for (const b of bayGrid.bays) {
        if (b.blocked || b.cls !== 'sidewalk' || b.protected.length) continue;
        const lot = plotLot(plot, b.bx >> 2, b.by >> 2);
        if (!lot?.road || (lot.road.n && (lot.road.e || lot.road.w)) || (lot.road.s && (lot.road.e || lot.road.w))) continue;
        const dirs = Object.entries(SIDE_VEC).filter(([, [ox, oy]]) => isRoad(bayGrid.at(b.bx + ox, b.by + oy)));
        if (dirs.length !== 1) continue;
        const [side] = dirs[0];
        const ns = side === 'n' || side === 's', along = ns ? b.bx : b.by, block = along >> 2;
        const street = `${plot.family}:${seed}:${ns ? 'h' : 'v'}:${block}`;
        if ((along + hashString(street)) % 3 !== 0) continue;
        const cells = [[b.x, b.y], [b.x + 1, b.y], [b.x, b.y + 1], [b.x + 1, b.y + 1]];
        if (cells.some(([x, y]) => aprons.has(`${x},${y}`))) continue;
        const nbs = Object.values(SIDE_VEC).map(([ox, oy]) => bayGrid.at(b.bx + ox, b.by + oy));
        if (nbs.some(nb => nb && pins.has(`${nb.bx},${nb.by}`))) continue;
        const base = bases[hashString(`${street}:kerb`) % bases.length];
        const id = `${base}_${side}`;
        if (BAY_PIECES[id]) pins.set(`${b.bx},${b.by}`, id);
    }
    return pins;
}
