import { ringFootprint } from '../voxel/DoubleTileCurves.js';
import { MAT, AIR } from '../voxel/Materials.js';
import { createRng, hashString } from '../util/Rng.js';

export const LAB_LEVELS = Object.freeze({ hall: 10, labs: [7, 4, 1] });
const RADIUS = 14.25, WELL = 6.5;
export const LAB_ROOM_BASE = 900;

export function planLabDescent(plot, seed = 1) {
    const W = plot.W || 32, D = plot.D || 32;
    const rng = createRng(hashString(`lab_descent:${seed}`));
    const mirrorX = rng.next() < 0.5, mirrorY = rng.next() < 0.5;
    const cx = Math.floor(W / 2), cy = Math.floor(D / 2);
    const foot = { x0: cx - 12, y0: cy - 12, x1: cx + 12, y1: cy + 3 };
    const parking = { x0: cx - 13, x1: cx + 13, y0: foot.y1 + 3, y1: D - 2 };
    const insertion = { x: cx, y: parking.y0 + 4, side: 's', z: LAB_LEVELS.hall };
    const hatch = { x: cx - 1, y: cy - 9 };
    const rowRng = [rng, createRng(hashString(`lab_descent:${seed}:south-row`))];
    const spaces = [parking.y0, parking.y1 - 3].flatMap((row, r) => [-1, 1].flatMap(side => {
        const R = rowRng[r], empty = R.pick([0, 1, 2]);
        return [0, 1, 2].map(i => ({
            x: cx + side * (5 + i * 3) - (side < 0 ? 1 : 0), y: row,
            occupied: empty !== i, dir: R.pick([-1, 1])
        }));
    }));
    const suites = Array.from({length: 3}, () => ({split: rng.pick([4, 5, 6]), island: rng.pick([9, 10]), bank: rng.next() < 0.5 ? -1 : 1}));
    return { kind: 'lab_descent', seed, W, D, mirrorX, mirrorY, cx, cy, foot, parking, spaces, hatch, suites, insertion,
        goal: { x: cx, y: cy }, chambers: [], connectors: [],
        passable: (x, y) => x > foot.x0 && x < foot.x1 && y > foot.y0 &&
            (y !== foot.y1 || Math.abs(x - cx) <= 1) &&
            !spaces.some(p => p.occupied && x >= p.x && x < p.x + 2 && y >= p.y && y < p.y + 4) };
}

function stairRun(m, cells, zLo) {
    const s = m.store;
    const dir = cells[1][1] - cells[0][1];
    cells.forEach(([x, y], i) => {
        for (let z = zLo + 1; z <= zLo + 1 + i; z++) {
            s.set(x, y, z, MAT.stairs_stone);
            m.ctx.hints[`${x},${y},${z}`] = { stairTop: zLo + cells.length, stairYaw: -dir * Math.PI / 2 };
        }
        m.tagStructure(x, y, 'lab-stair');
    });
    const before = [cells[0][0], cells[0][1] - dir];
    for (const [x, y] of [before, ...cells.slice(0, 2)]) {
        for (let z = zLo + 3; z <= zLo + 5; z++) s.set(x, y, z, AIR);
    }
}

export function compileLabDescent(m, lab, layout, design) {
    const s = m.store, { W, D, cx, cy, foot, parking, spaces, suites } = lab, L = LAB_LEVELS;
    const [analysis, storage, bottom] = L.labs;
    const sx = lab.mirrorX ? -1 : 1, sy = lab.mirrorY ? -1 : 1;
    m.buildings.length = 0; m.ctx.rooms.length = 0; m.ctx.decor.length = 0;
    for (const k of Object.keys(m.ctx.hints)) delete m.ctx.hints[k];
    m.keep.clear();
    const wall = (x, y, z, material) => {
        if (material === MAT.glass) s.set(x, y, z, MAT.concrete_wall);
        for (const h of [1, 2]) s.set(x, y, z + h, material);
    };
    const ring = (x, y, z, radius, material) => {
        wall(x, y, z, material);
        for (let h = 0; h <= 2; h++) {
            if (h === 0 && material !== MAT.glass) continue;
            s.curveCells.set(`${x},${y},${z + h}`, {
                kind: 'ring', radius, dx: x - cx, dy: y - cy, material: s.get(x, y, z + h), h
            });
        }
    };
    const preview = [], surface = [];
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        const u = x - cx, v = y - cy, a = Math.abs(u), b = Math.abs(v), r = Math.hypot(u, v);
        s.squareCorners.add(`${x},${y}`);
        for (let z = 0; z < s.height; z++) s.set(x, y, z, z === 0 ? MAT.bedrock : AIR);
        const outer = ringFootprint(RADIUS, u, v).length >= 3, inner = ringFootprint(WELL, u, v).length >= 3;
        if (outer || inner) s.squareCorners.delete(`${x},${y}`);
        for (const [i, z] of L.labs.entries()) {
            if (r > RADIUS && !outer) {
                for (let h = 0; h < 3; h++) s.set(x, y, z + h, MAT.tile_dark);
                continue;
            }
            if (r <= WELL && !inner && z !== bottom) continue;
            const floor = i === 1 ? MAT.concrete : MAT.ceramic;
            s.set(x, y, z, floor);
            if (outer) ring(x, y, z, RADIUS, MAT.concrete_wall);
            else if (inner && z !== bottom) ring(x, y, z, WELL, MAT.glass);
            else if (b === suites[i].split && a >= 10 && a <= 12) {
                wall(x, y, z, a === 10 ? MAT.concrete_wall : MAT.glass);
            } else if (a === 0 && b >= 12) {
                wall(x, y, z, b === 13 ? MAT.glass : MAT.concrete_wall);
            }
        }
        const outside = x < foot.x0 || x > foot.x1 || y < foot.y0 || y > foot.y1;
        if (outside) {
            const drive = y >= parking.y0 && (y <= parking.y1 || a <= 2);
            const border = y < foot.y1 && (a >= 14 || y < foot.y0 - 1);
            if (drive) s.squareCorners.delete(`${x},${y}`);
            s.set(x, y, L.hall, drive ? MAT.asphalt : border ? MAT.lawn : MAT.paving);
            if (border && (a === 14 || y === foot.y0 - 2)) s.set(x, y, L.hall + 1, MAT.brick);
            if (!border && !(drive && a <= 2) && (a === 14 || y === D - 1)) s.set(x, y, L.hall + 1, MAT.brick);
            continue;
        }
        s.set(x, y, L.hall, a < 5 ? MAT.stone_floor : MAT.oak_floor);
        const front = y === foot.y1;
        if (front && a <= 1) continue;
        if (front || y === foot.y0 || a === 12) {
            const window = a === 12 ? b % 4 >= 2 && !front : a >= 3 && a < 11 && a % 4 !== 1;
            wall(x, y, L.hall, window ? MAT.glass : MAT.brick);
        } else if ((a === 5 && (v < -4 || v >= -1)) || (v === -6 && a < 5 && a > 1)) {
            wall(x, y, L.hall, b % 4 === 0 || v === 2 ? MAT.concrete_wall : MAT.glass);
        }
    }

    for (const bay of spaces) {
        if (bay.occupied) m.car(bay.x, bay.y, 'y', bay.dir, null, L.hall);
        m.decorAt('lab_parking_bay', bay.x + .5, bay.y === parking.y0 ? bay.y + 4 : bay.y, { z: L.hall + 1, ...(bay.y === parking.y0 ? {} : { yaw: Math.PI }) });
    }
    for (let i = 0; i < 4; i++) {
        m.decorAt('lab_crossing', cx, parking.y0 + i, { z: L.hall + 1 });
    }
    for (const side of [-1, 1]) for (const y of [parking.y0 + 2, parking.y0 + 3]) {
        const x = cx + side * 4;
        if (s.get(x, y, L.hall + 1) === AIR) s.set(x, y, L.hall + 1, MAT.planter);
    }
    for (const side of [-1, 1]) {
        const post = cx + side * 2;
        s.set(post, foot.y1 + 1, L.hall + 1, MAT.steel_post);
        m.ctx.hints[`${post},${foot.y1 + 1},${L.hall + 1}`] = {piece: 'bollard'};
        for (let i = 6; i <= 9; i++) s.set(cx + side * i, foot.y1 + 1, L.hall + 1, MAT.planter);
        for (const offset of [3, 11]) m.decorAt('bollard_light', cx + side * offset, foot.y1 + 2, {z: L.hall + 1});
    }

    const stairs = [], previewSteps = new Set();
    for (const side of [-1, 1]) {
        for (const [lo, offset, dir] of [[storage, 10, sy], [bottom, 12, -sy]]) {
            for (const lane of [0, 1]) {
                const cells = [-1, 0, 1].map(d => [cx + side * (offset + lane), cy + dir * d]);
                stairRun(m, cells, lo);
                stairs.push(cells);
                m.decorAt('lab_threshold', cells[2][0], cy + dir * 2, {z: lo + 4, yaw: dir === 1 ? Math.PI : 0});
                if (lo === storage) for (const [x, y] of cells) previewSteps.add(`${x},${y}`);
            }
        }
    }
    const service = [];
    for (const side of [-1, 1]) {
        const x = cx + side * 10, cells = [0, 1, 2].map(d => [x, cy + 6 + d]);
        if (!cells.every(([cxx, cyy]) => s.get(cxx, cyy, analysis) !== AIR && s.get(cxx, cyy, analysis + 1) === AIR)) continue;
        stairRun(m, cells, analysis);
        stairs.push(cells);
        service.push(cells);
        for (const y of [cy + 5, cy + 6, cy + 7]) for (const rx of [x - 1, x + 1]) {
            if (s.get(rx, y, L.hall) !== AIR && s.get(rx, y, L.hall + 1) === AIR) s.set(rx, y, L.hall + 1, MAT.railing);
        }
        m.decorAt('lab_threshold', x, cy + 9, { z: L.hall + 1, yaw: 0 });
    }
    const hatch = [];
    for (const x of [lab.hatch.x, lab.hatch.x + 1]) for (const y of [lab.hatch.y, lab.hatch.y - 1]) {
        hatch.push([x, y]);
        s.set(x, y, L.hall, AIR);
    }

    for (const x of [lab.hatch.x, lab.hatch.x + 1]) {
        m.decorAt('lab_threshold', x, lab.hatch.y + 1, {z: L.hall + 1, yaw: Math.PI});
    }

    const station = (x, y, z, material, pieces, yaw = 0) => {
        if (![MAT.tile_dark, MAT.ceramic, MAT.concrete, MAT.oak_floor, MAT.stone_floor].includes(s.get(x, y, z))) return;
        if (s.get(x, y, z + 1) !== AIR || s.get(x, y, z + 2) !== AIR) return;
        pieces.forEach((piece, i) => {
            s.set(x, y, z + i + 1, material);
            m.ctx.hints[`${x},${y},${z + i + 1}`] = {piece, yaw};
        });
    };
    for (const side of [-1, 1]) {
        for (const t of [0, 1, 2]) {
            station(cx + side * (2 + t), cy - 2, L.hall, MAT.desk, [t === 1 ? 'lab_terminal' : 'lab_counter']);
            for (const row of [-8, -1]) {
                station(cx + side * (7 + t), cy + row, L.hall, MAT.desk, [t === 1 ? 'lab_terminal' : 'lab_counter'], row === -1 ? Math.PI : 0);
            }
        }
        station(cx + side * 2, lab.hatch.y, L.hall, MAT.cabinet, ['lab_console', 'lab_screen'], -side * Math.PI / 2);
        for (const end of [-1, 1]) {
            const yaw = end > 0 ? Math.PI : 0;
            for (const [i, z] of L.labs.entries()) {
                const plan = suites[i], bank = side === plan.bank;
                const bench = z === storage ? ['lab_counter', 'lab_reader', 'lab_counter'] : ['lab_sink', 'lab_counter', 'lab_terminal'];
                for (const [j, piece] of bench.entries()) station(cx + side * (4 + j), cy + end * plan.island, z, MAT.desk, [piece], yaw);
                for (const t of [3, 4, 5]) {
                    const cold = z === storage || (bank && z === analysis);
                    station(cx + side * t, cy + end * 12, z, MAT.cabinet, cold ? ['lab_chiller', 'lab_chiller_top'] : ['lab_drawers', 'lab_shelf'], yaw);
                }
                for (const t of [8, 9]) station(cx + side * 9, cy + end * t, z, MAT.appliance,
                    bank ? ['lab_console', 'lab_screen'] : ['lab_drawers', 'lab_shelf'], -side * Math.PI / 2);
                m.decorAt('wall_sconce', cx + side * 2, cy + end * 13, { z: z + 2, yaw, mounted: true });
            }
        }
    }
    m.decorAt('lab_atrium_inlay',cx,cy,{z:bottom+1,free:true});
    station(cx, cy, bottom, MAT.appliance, ['lab_core', 'lab_crown']);
    for (const side of [-1, 1]) for (const t of [-1, 0, 1]) {
        station(cx + t, cy + side * 5, bottom, MAT.desk, [t ? 'lab_counter' : 'lab_terminal'], side > 0 ? Math.PI : 0);
    }
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        const ground = s.get(x, y, L.hall), fixture = s.get(x, y, L.hall + 1);
        if (ground !== MAT.asphalt && ground !== MAT.paving && ground !== MAT.lawn) {
            surface.push([x, y, fixture === MAT.glass ? 'glass' :
                fixture === MAT.brick || fixture === MAT.concrete_wall ? 'wall' : fixture === AIR ? 'floor' : 'equipment']);
        }
        const base = s.get(x, y, analysis), above = s.get(x, y, analysis + 1);
        if (previewSteps.has(`${x},${y}`)) preview.push([x, y, 'stair']);
        else if ((Math.hypot(x - cx, y - cy) <= RADIUS || above === MAT.concrete_wall) && base !== AIR) preview.push([x, y, above === MAT.glass ? 'glass' :
            above === MAT.concrete_wall ? 'wall' : above !== AIR ? 'equipment' : 'floor']);
    }
    for (const [i, z] of [...L.labs.entries(), [L.labs.length, L.hall]]) {
        const rid = LAB_ROOM_BASE + i;
        for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
            const inside = z === L.hall ? x > foot.x0 && x < foot.x1 && y > foot.y0 && y < foot.y1 : Math.hypot(x - cx, y - cy) <= RADIUS;
            if (!inside || s.get(x, y, z) === AIR) continue;
            for (const h of [1, 2]) if (s.inBounds(x, y, z + h)) s.rooms[s.index(x, y, z + h)] = rid;
        }
    }
    lab.service = service;
    lab.preview = preview;
    lab.surface = surface;
    const player = Array.from({length: 6}, (_, i) => ({x: lab.insertion.x + sx * [0, -3, 3][i % 3], y: lab.insertion.y + 3 * Math.floor(i / 3), z: L.hall}));
    const enemy = [];
    const spawns = [[-9, 7], [9, 7], [-8, -8], [8, -8], [3, 11], [-3, 11], [9, 0], [-9, 0], [2, 9], [-2, 9]];
    const floors = [bottom, storage, analysis];
    const used = new Set();
    const far = [...spawns].sort((a, b) => a[1] - b[1]);
    for (const e of design.encounters) for (const type of e.types) {
        const z = floors[enemy.length % floors.length];
        const offset = enemy.length % spawns.length;
        const order = [...far.slice(offset % 4), ...far.slice(0, offset % 4)];
        const at = order.map(([x, y]) => ({x: cx + sx * x, y: cy + y, z})).find(p =>
            !used.has(`${p.x},${p.y},${p.z}`) && s.get(p.x, p.y, z + 1) === AIR && s.get(p.x, p.y, z + 2) === AIR);
        if (!at) throw Error('lab.spawn: insufficient clear floor space');
        used.add(`${at.x},${at.y},${at.z}`);
        enemy.push({type, group: e.group, at});
    }
    return {
        spawns: {player, enemy}, objectiveZone: {x0: cx - 3, y0: cy - 3, x1: cx + 3, y1: cy + 3, z: bottom, dz: 0},
        tunnels: [], dz: new Array(W * D).fill(0), bridges: [], culvertBridges: [], ladders: [],
        lanesGoal: { x: cx, y: cy - 4, z: bottom },
        cutLevels: [storage, analysis, L.hall, Infinity],
        floorNames: { [storage]: 'L3 · Atrium', [analysis]: 'L2 · Cold storage', [L.hall]: 'L1 · Analysis', Infinity: 'Embassy' },
        defaultCut: Infinity, lab: {hatch, stairs, service, parking, oneWay: {from: L.hall, to: analysis}}
    };
}
