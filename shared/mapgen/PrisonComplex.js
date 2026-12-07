import { MAT, AIR } from '../voxel/Materials.js';
import { createRng, hashString } from '../util/Rng.js';
import { DOCKS_PROPS } from '../mission/PropCatalog.js';

export function planPrisonComplex(plot, seed = 1) {
    const W = plot.W || 56, D = plot.D || 48, G = plot.datum ?? 4;
    const rng = createRng(hashString(`prison_complex:${seed}`));
    const mirrorX = rng.next() < 0.5;
    const mirrorY = rng.next() < 0.5;
    const panShiftX = rng.pick([-2, 0, 2]);
    const panShiftY = rng.pick([-1, 0, 1]);
    const cellDoorShift = rng.int(0, 1);
    const yardVariant = rng.int(0, 2);

    const tx = x => (mirrorX ? W - 1 - x : x);
    const ty = y => (mirrorY ? D - 1 - y : y);
    const rectT = (x0, y0, w, d) => ({
        x0: mirrorX ? W - (x0 + w) : x0,
        y0: mirrorY ? D - (y0 + d) : y0,
        w,
        d
    });

    const panBaseX0 = 23 + panShiftX;
    const panBaseY0 = 19 + panShiftY;
    const panRect = rectT(panBaseX0, panBaseY0, 10, 10);

    const rawWings = [
        { id: 'intake_nw', name: 'Intake & Barracks', ...rectT(2, 2, 10, 11), baseZ: G, storeys: 2, front: mirrorX ? 'w' : 'e', wall: 'concrete_wall', program: 'bunker', closedRoof: true },
        { id: 'guardhouse_sw', name: 'Screening & Comms', ...rectT(2, 35, 10, 11), baseZ: G, storeys: 2, front: mirrorX ? 'w' : 'e', wall: 'concrete_wall', program: 'bunker', closedRoof: true },
        { id: 'cellblock_north', name: 'Cellblock Tier A', ...rectT(14, 2, 28, 13), baseZ: G, storeys: 2, front: mirrorY ? 'n' : 's', wall: 'concrete_wall', program: 'office', closedRoof: true },
        { id: 'mess_infirmary', name: 'Mess & Infirmary Wing', ...rectT(14, 33, 28, 13), baseZ: G, storeys: 2, front: mirrorY ? 's' : 'n', wall: 'concrete_wall', program: 'office', closedRoof: true },
        { id: 'panopticon', name: 'Central Panopticon Tower', ...panRect, baseZ: G, storeys: 3, front: mirrorX ? 'e' : 'w', wall: 'concrete_wall', program: 'tower', closedRoof: true, roofAccess: true },
        { id: 'warden_wing', name: 'Warden Command Wing', ...rectT(44, 3, 10, 42), baseZ: G, storeys: 2, front: mirrorX ? 'e' : 'w', wall: 'concrete_wall', program: 'office', closedRoof: false, roofAccess: true }
    ];

    const sallyPt = { x: tx(4), y: ty(Math.floor(D / 2)) };
    const goalPt = { x: tx(43), y: ty(Math.floor(D / 2)) };

    return {
        kind: 'prison_complex',
        seed,
        W,
        D,
        datum: G,
        mirrorX,
        mirrorY,
        panShiftX,
        panShiftY,
        panBaseX0,
        panBaseY0,
        cellDoorShift,
        yardVariant,
        wings: rawWings,
        insertion: { x: sallyPt.x, y: sallyPt.y, side: mirrorX ? 'e' : 'w' },
        goal: goalPt
    };
}

export function compilePrisonComplex(m, prison, layout, design) {
    if (!prison) return null;
    const s = m.store;
    const W = layout.width, D = layout.depth, G = m.G;
    const { mirrorX, mirrorY, panBaseX0, panBaseY0, cellDoorShift, yardVariant } = prison;

    const tx = x => (mirrorX ? W - 1 - x : x);
    const ty = y => (mirrorY ? D - 1 - y : y);
    const boundsT = (x0, y0, x1, y1) => ({
        x0: Math.min(tx(x0), tx(x1)),
        y0: Math.min(ty(y0), ty(y1)),
        x1: Math.max(tx(x0), tx(x1)),
        y1: Math.max(ty(y0), ty(y1))
    });
    const yawT = (ux, uy) => {
        const vx = mirrorX ? -ux : ux;
        const vy = mirrorY ? -uy : uy;
        if (Math.abs(vx) >= Math.abs(vy)) return vx >= 0 ? 0 : Math.PI;
        return vy >= 0 ? -Math.PI / 2 : Math.PI / 2;
    };

    m.buildings.length = 0;
    m.ctx.rooms.length = 0;
    m.ctx.decor.length = 0;
    for (const k of Object.keys(m.ctx.hints)) delete m.ctx.hints[k];
    m.keep.clear();

    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) s.squareCorners.add(`${x},${y}`);

    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        s.set(x, y, 0, MAT.bedrock);
        for (let z = 1; z < G; z++) s.set(x, y, z, MAT.concrete);
        s.set(x, y, G, MAT.concrete);
        for (let z = G + 1; z < s.height; z++) s.set(x, y, z, AIR);
    }

    const groundT = (x0, y0, x1, y1, key, z = G) => {
        const b = boundsT(x0, y0, x1, y1);
        m.ground(b.x0, b.y0, b.x1, b.y1, key, z);
    };

    groundT(2, 16, 13, 31, 'concrete', G);
    groundT(2, 20, 13, 27, 'asphalt', G);
    for (let x = 3; x <= 12; x += 3) {
        s.set(tx(x), ty(23), G, MAT.road_mark);
        s.set(tx(x), ty(24), G, MAT.road_mark);
    }
    groundT(12, 16, 13, 31, 'paving', G);
    groundT(14, 16, 43, 31, 'paving', G);
    groundT(17, 19, 22, 28, 'concrete', G);
    groundT(35, 19, 41, 28, 'concrete', G);
    groundT(15, 16, 21, 17, 'lawn', G);
    groundT(35, 16, 42, 17, 'lawn', G);
    groundT(15, 30, 21, 31, 'lawn', G);
    groundT(35, 30, 42, 31, 'lawn', G);
    for (let x = 17; x <= 22; x += 2) s.set(tx(x), ty(23), G, MAT.road_mark);
    for (let x = 35; x <= 41; x += 2) s.set(tx(x), ty(24), G, MAT.road_mark);

    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        const edge = x === 0 || x === W - 1 || y === 0 || y === D - 1;
        if (!edge) continue;
        const bastion = ((x <= 2 || x >= W - 3) && (y <= 2 || y >= D - 3))
            || (x === tx(0) && y >= ty(16) && y <= ty(31) && Math.min(ty(16), ty(31)) <= y && y <= Math.max(ty(16), ty(31)))
            || ((y === 0 || y === D - 1) && x % 10 === 0)
            || ((x === 0 || x === W - 1) && y % 9 === 0);
        s.set(x, y, G + 1, MAT.concrete_wall);
        s.set(x, y, G + 2, bastion ? MAT.concrete_wall : MAT.chainlink);
        if (bastion) s.set(x, y, G + 3, MAT.concrete_wall);
    }

    const buildingsById = new Map();
    const wingById = new Map(prison.wings.map(w => [w.id, w]));

    const makeBuilding = id => {
        const spec = wingById.get(id);
        const b = {
            id: spec.id,
            name: spec.name,
            program: spec.program,
            x0: spec.x0,
            y0: spec.y0,
            w: spec.w,
            d: spec.d,
            baseZ: G,
            storeys: spec.storeys,
            top: G + spec.storeys * 3,
            front: spec.front,
            wall: 'concrete_wall',
            closedRoof: !!spec.closedRoof,
            entry: { x: spec.x0 + Math.floor(spec.w / 2), y: spec.y0 + Math.floor(spec.d / 2) },
            exits: [],
            stairs: [],
            escapes: [],
            access: spec.roofAccess ? [{ module: 'roof_stair' }] : [],
            windows: [],
            doors: [],
            rooms: []
        };
        m.buildings.push(b);
        buildingsById.set(id, b);
        return b;
    };

    const addRoom = (buildingId, storey, kind, rx0, ry0, rx1, ry1, floorMat = 'concrete') => {
        const b = buildingsById.get(buildingId);
        const fz = G + storey * 3;
        const { x0, y0, x1, y1 } = boundsT(rx0, ry0, rx1, ry1);
        const rid = m.ctx.nextRoomId();
        const cells = [];
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            cells.push([x, y]);
            s.set(x, y, fz, MAT[floorMat]);
            for (let h = 1; h <= 2; h++) s.set(x, y, fz + h, AIR);
            s.rooms[s.index(x, y, fz + 1)] = rid;
            s.rooms[s.index(x, y, fz + 2)] = rid;
        }
        const room = { id: rid, kind, buildingId, storey, floorZ: fz, cells, gameplay: true };
        m.ctx.rooms.push(room);
        b.rooms.push(room);
        return room;
    };

    const fillSlabT = (x0, y0, x1, y1, z, matKey = 'concrete') => {
        const b = boundsT(x0, y0, x1, y1);
        for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) s.set(x, y, z, MAT[matKey]);
    };

    const wallSegT = (buildingId, x0, y0, x1, y1, zBase, matKey = 'concrete_wall', doors = [], windows = [], doorMat = 'door') => {
        const b = buildingsById.get(buildingId);
        const storey = Math.max(0, Math.round((zBase - G) / 3));
        const br = boundsT(x0, y0, x1, y1);
        const doorSet = new Set(doors.map(([dx, dy]) => `${tx(dx)},${ty(dy)}`));
        const winSet = new Set(windows.map(([wx, wy]) => `${tx(wx)},${ty(wy)}`));
        for (let y = br.y0; y <= br.y1; y++) for (let x = br.x0; x <= br.x1; x++) {
            const k = `${x},${y}`;
            if (doorSet.has(k)) {
                s.set(x, y, zBase + 1, MAT[doorMat]);
                s.set(x, y, zBase + 2, MAT[doorMat]);
            } else if (winSet.has(k)) {
                s.set(x, y, zBase + 1, MAT[matKey]);
                s.set(x, y, zBase + 2, MAT.glass);
                m.ctx.hints[`${x},${y},${zBase + 2}`] = { windowStyle: 'ribbon' };
                b?.windows.push({ x, y, z: zBase, storey });
            } else {
                s.set(x, y, zBase + 1, MAT[matKey]);
                s.set(x, y, zBase + 2, MAT[matKey]);
            }
        }
    };

    const regDoorT = (buildingId, x, y, floor, locked = false, dblDir = 0) => {
        const wx = tx(x), wy = ty(y), fz = G + floor * 3;
        const b = buildingsById.get(buildingId);
        b.doors.push({ x: wx, y: wy, z: fz, locked });
        if (floor === 0 && !b.exits.length) {
            b.entry = { x: wx, y: wy };
            const side = wx === b.x0 ? 'w' : wx === b.x0 + b.w - 1 ? 'e' : wy === b.y0 ? 'n' : 's';
            b.exits.push({ x: wx, y: wy, side });
        }
        if (dblDir) m.ctx.hints[`${wx},${wy},${fz + 1}`] = { doubleDoor: dblDir };
    };

    const railLineT = (x0, y0, x1, y1, z, railType = 'prison') => {
        const br = boundsT(x0, y0, x1, y1);
        for (let y = br.y0; y <= br.y1; y++) for (let x = br.x0; x <= br.x1; x++) {
            s.set(x, y, z, MAT.railing);
            m.ctx.hints[`${x},${y},${z}`] = { railType };
        }
    };

    const roofParapetT = (x0, y0, x1, y1, z, railType = 'prison') => {
        const br = boundsT(x0, y0, x1, y1);
        for (let y = br.y0; y <= br.y1; y++) for (let x = br.x0; x <= br.x1; x++) {
            if (x !== br.x0 && x !== br.x1 && y !== br.y0 && y !== br.y1) continue;
            const corner = (x <= br.x0 + 1 || x >= br.x1 - 1) && (y <= br.y0 + 1 || y >= br.y1 - 1);
            if (corner) {
                s.set(x, y, z, MAT.concrete_wall);
            } else {
                s.set(x, y, z, MAT.railing);
                m.ctx.hints[`${x},${y},${z}`] = { railType };
            }
        }
    };

    const addStairT = (buildingId, sx0, sy0, axis, dir, baseZ) => {
        const b = buildingsById.get(buildingId);
        const ux = axis === 'x' ? dir : 0;
        const uy = axis === 'y' ? dir : 0;
        const yaw = yawT(ux, uy);
        const cells = [];
        for (let i = 0; i < 3; i++) {
            const rx = sx0 + ux * i, ry = sy0 + uy * i;
            const x = tx(rx), y = ty(ry);
            const sz = baseZ + 1 + i;
            for (let z = baseZ + 1; z < sz; z++) s.set(x, y, z, MAT.concrete);
            s.set(x, y, sz, MAT.steel_stair);
            m.ctx.hints[`${x},${y},${sz}`] = { stairYaw: yaw };
            for (let z = sz + 1; z <= baseZ + 5 && z < s.height; z++) s.set(x, y, z, AIR);
            cells.push({ x, y, z: sz });
        }
        const lx = tx(sx0 + ux * 3), ly = ty(sy0 + uy * 3);
        s.set(lx, ly, baseZ + 3, MAT.concrete);
        for (let z = baseZ + 4; z <= baseZ + 5 && z < s.height; z++) s.set(lx, ly, z, AIR);
        const bx = tx(sx0 - ux), by = ty(sy0 - uy);
        s.set(bx, by, baseZ + 3, AIR);
        m.reserve(Math.min(bx, lx), Math.min(by, ly), Math.max(bx, lx), Math.max(by, ly));
        b?.stairs.push({ floorZ: baseZ, cells });
    };

    const setT = (x, y, z, key) => { s.set(tx(x), ty(y), z, MAT[key]); };
    const lineT = (x, y, len, axis, key, h = 1, z = G) => {
        for (let i = 0; i < len; i++) for (let k = 1; k <= h; k++) {
            const cx = tx(x + (axis === 'x' ? i : 0));
            const cy = ty(y + (axis === 'y' ? i : 0));
            s.set(cx, cy, z + k, MAT[key]);
        }
    };
    const hvacT = (x, y, z, axis = 'x') => {
        const ax = axis === 'x' ? 1 : 0, ay = axis === 'y' ? 1 : 0;
        const p1 = [tx(x), ty(y)], p2 = [tx(x + ax), ty(y + ay)];
        s.set(p1[0], p1[1], z, MAT.appliance);
        s.set(p2[0], p2[1], z, MAT.appliance);
        m.ctx.hints[`${p1[0]},${p1[1]},${z}`] = { piece: 'hvac', yaw: 0 };
        m.ctx.hints[`${p2[0]},${p2[1]},${z}`] = { piece: 'hvac', yaw: 0 };
    };

    const F1 = G, F2 = G + 3, F3 = G + 6, ROOF3 = G + 9;

    makeBuilding('intake_nw');
    fillSlabT(2, 2, 11, 12, F2, 'concrete');
    fillSlabT(2, 2, 11, 12, F3, 'concrete');
    wallSegT('intake_nw', 2, 2, 11, 2, F1, 'concrete_wall', [], [[4, 2], [5, 2], [9, 2], [10, 2]]);
    wallSegT('intake_nw', 2, 2, 2, 12, F1, 'concrete_wall', [], [[2, 5], [2, 8]]);
    wallSegT('intake_nw', 2, 12, 11, 12, F1, 'concrete_wall', [[5, 12], [6, 12]], [[3, 12], [9, 12]]);
    wallSegT('intake_nw', 11, 2, 11, 12, F1, 'concrete_wall', [[11, 6], [11, 7]], [[11, 4], [11, 10]]);
    wallSegT('intake_nw', 7, 3, 7, 11, F1, 'brick', [[7, 7], [7, 8]], []);
    setT(7, 4, F1 + 1, 'chainlink'); setT(7, 4, F1 + 2, 'chainlink');
    setT(7, 5, F1 + 1, 'chainlink'); setT(7, 5, F1 + 2, 'chainlink');
    addRoom('intake_nw', 0, 'lobby', 3, 3, 6, 11, 'ceramic');
    addRoom('intake_nw', 0, 'armory', 8, 3, 10, 11, 'tile_dark');
    regDoorT('intake_nw', 5, 12, 0);
    regDoorT('intake_nw', 6, 12, 0);
    regDoorT('intake_nw', 7, 7, 0);
    regDoorT('intake_nw', 11, 6, 0);
    lineT(3, 8, 2, 'y', 'desk', 1, F1);
    setT(9, 4, F1 + 1, 'bed'); setT(10, 4, F1 + 1, 'bed');
    setT(9, 10, F1 + 1, 'bench');

    wallSegT('intake_nw', 2, 2, 11, 2, F2, 'concrete_wall', [], [[5, 2], [8, 2]]);
    wallSegT('intake_nw', 2, 2, 2, 12, F2, 'concrete_wall', [], [[2, 5], [2, 8]]);
    wallSegT('intake_nw', 2, 12, 11, 12, F2, 'concrete_wall', [], [[4, 12], [5, 12], [8, 12], [9, 12]]);
    wallSegT('intake_nw', 11, 2, 11, 12, F2, 'concrete_wall', [], [[11, 4], [11, 5], [11, 7]]);
    addRoom('intake_nw', 1, 'barracks', 3, 3, 10, 11, 'oak_floor');
    addStairT('intake_nw', 4, 4, 'x', 1, F1);
    setT(3, 6, F2 + 1, 'bed'); setT(3, 7, F2 + 1, 'bed');
    setT(9, 4, F2 + 1, 'bed'); setT(10, 4, F2 + 1, 'bed');
    lineT(4, 10, 2, 'x', 'desk', 1, F2);
    lineT(8, 6, 2, 'y', 'cabinet', 1, F2);
    roofParapetT(2, 2, 11, 12, F3 + 1);
    hvacT(5, 5, F3 + 1);

    makeBuilding('guardhouse_sw');
    fillSlabT(2, 35, 11, 45, F2, 'concrete');
    fillSlabT(2, 35, 11, 45, F3, 'concrete');
    wallSegT('guardhouse_sw', 2, 35, 11, 35, F1, 'concrete_wall', [[5, 35], [6, 35]], [[3, 35], [9, 35]]);
    wallSegT('guardhouse_sw', 2, 35, 2, 45, F1, 'concrete_wall', [], [[2, 38], [2, 42]]);
    wallSegT('guardhouse_sw', 2, 45, 11, 45, F1, 'concrete_wall', [], [[4, 45], [5, 45], [8, 45], [9, 45]]);
    wallSegT('guardhouse_sw', 11, 35, 11, 45, F1, 'concrete_wall', [[11, 39], [11, 40]], [[11, 37], [11, 43]]);
    wallSegT('guardhouse_sw', 7, 36, 7, 44, F1, 'brick', [[7, 39], [7, 40]]);
    addRoom('guardhouse_sw', 0, 'lobby', 3, 36, 6, 44, 'ceramic');
    addRoom('guardhouse_sw', 0, 'storeroom', 8, 36, 10, 44, 'tile_dark');
    regDoorT('guardhouse_sw', 5, 35, 0);
    regDoorT('guardhouse_sw', 6, 35, 0);
    regDoorT('guardhouse_sw', 7, 39, 0);
    regDoorT('guardhouse_sw', 11, 39, 0);
    lineT(3, 38, 2, 'y', 'desk', 1, F1);
    lineT(9, 37, 2, 'y', 'cabinet', 1, F1);
    lineT(9, 41, 2, 'y', 'crate', 1, F1);

    wallSegT('guardhouse_sw', 2, 35, 11, 35, F2, 'concrete_wall', [], [[4, 35], [5, 35], [8, 35], [9, 35]]);
    wallSegT('guardhouse_sw', 2, 35, 2, 45, F2, 'concrete_wall', [], [[2, 38], [2, 42]]);
    wallSegT('guardhouse_sw', 2, 45, 11, 45, F2, 'concrete_wall', [], [[5, 45], [8, 45]]);
    wallSegT('guardhouse_sw', 11, 35, 11, 45, F2, 'concrete_wall', [], [[11, 40], [11, 42], [11, 43]]);
    addRoom('guardhouse_sw', 1, 'office', 3, 36, 10, 44, 'carpet');
    addStairT('guardhouse_sw', 4, 43, 'x', 1, F1);
    lineT(4, 38, 2, 'x', 'desk', 1, F2);
    lineT(8, 40, 2, 'y', 'cabinet', 1, F2);
    setT(3, 41, F2 + 1, 'bed'); setT(3, 42, F2 + 1, 'bed');
    roofParapetT(2, 35, 11, 45, F3 + 1);
    hvacT(5, 41, F3 + 1);

    makeBuilding('cellblock_north');
    fillSlabT(14, 2, 41, 14, F2, 'concrete');
    fillSlabT(14, 2, 41, 13, F3, 'concrete');
    wallSegT('cellblock_north', 14, 2, 41, 2, F1, 'concrete_wall', [], [[18, 2], [19, 2], [27, 2], [28, 2], [36, 2], [37, 2]]);
    wallSegT('cellblock_north', 14, 2, 14, 14, F1, 'concrete_wall', [[14, 11], [14, 12]]);
    wallSegT('cellblock_north', 41, 2, 41, 14, F1, 'concrete_wall', [[41, 11], [41, 12]]);
    wallSegT('cellblock_north', 14, 14, 41, 14, F1, 'concrete_wall', [[19, 14], [20, 14], [35, 14], [36, 14]], [[24, 14], [25, 14], [30, 14], [31, 14]]);
    wallSegT('cellblock_north', 15, 9, 40, 9, F1, 'brick', [[18 + cellDoorShift, 9], [27 + cellDoorShift, 9], [36 - cellDoorShift, 9]], []);
    for (const bx of [16, 21, 25, 30, 35, 39]) {
        setT(bx, 9, F1 + 1, 'chainlink');
        setT(bx, 9, F1 + 2, 'chainlink');
    }
    wallSegT('cellblock_north', 23, 3, 23, 8, F1, 'brick', [[23, 5]]);
    wallSegT('cellblock_north', 33, 3, 33, 8, F1, 'brick', [[33, 5]]);
    addRoom('cellblock_north', 0, 'barracks', 15, 3, 22, 8, 'ceramic');
    addRoom('cellblock_north', 0, 'barracks', 24, 3, 32, 8, 'ceramic');
    addRoom('cellblock_north', 0, 'barracks', 34, 3, 40, 8, 'ceramic');
    addRoom('cellblock_north', 0, 'hall', 15, 10, 40, 13, 'tile_dark');
    regDoorT('cellblock_north', 18 + cellDoorShift, 9, 0);
    regDoorT('cellblock_north', 27 + cellDoorShift, 9, 0);
    regDoorT('cellblock_north', 36 - cellDoorShift, 9, 0);
    regDoorT('cellblock_north', 23, 5, 0);
    regDoorT('cellblock_north', 33, 5, 0);
    regDoorT('cellblock_north', 14, 11, 0);
    regDoorT('cellblock_north', 41, 11, 0);
    regDoorT('cellblock_north', 19, 14, 0);
    regDoorT('cellblock_north', 35, 14, 0);
    for (const bx of [16, 25, 35]) { setT(bx, 4, F1 + 1, 'bed'); setT(bx + 1, 4, F1 + 1, 'bed'); }
    for (const bx of [20, 29, 39]) setT(bx, 4, F1 + 1, 'bench');
    lineT(27, 12, 2, 'x', 'bench', 1, F1);

    wallSegT('cellblock_north', 14, 2, 41, 2, F2, 'concrete_wall', [], [[18, 2], [19, 2], [27, 2], [28, 2], [36, 2], [37, 2]]);
    wallSegT('cellblock_north', 14, 2, 14, 13, F2, 'concrete_wall', [], [[14, 5], [14, 7]]);
    wallSegT('cellblock_north', 41, 2, 41, 13, F2, 'concrete_wall', [], [[41, 5], [41, 7]]);
    wallSegT('cellblock_north', 15, 9, 40, 9, F2, 'concrete_wall', [[18, 9], [27 + cellDoorShift, 9], [36, 9]], [[16, 9], [20, 9], [25, 9], [30, 9], [38, 9]]);
    wallSegT('cellblock_north', 23, 3, 23, 8, F2, 'brick', [[23, 5]]);
    wallSegT('cellblock_north', 33, 3, 33, 8, F2, 'brick', [[33, 5]]);
    for (let x = 15; x <= 40; x++) setT(x, 13, F2, 'concrete');
    wallSegT('cellblock_north', 22, 13, 22, 13, F2, 'concrete_wall');
    wallSegT('cellblock_north', 33, 13, 33, 13, F2, 'concrete_wall');
    railLineT(15, 13, 20, 13, F2 + 1, 'prison');
    railLineT(23, 13, 25, 13, F2 + 1, 'prison');
    railLineT(30, 13, 32, 13, F2 + 1, 'prison');
    railLineT(34, 13, 36, 13, F2 + 1, 'prison');
    railLineT(38, 13, 40, 13, F2 + 1, 'prison');
    addRoom('cellblock_north', 1, 'office', 15, 3, 22, 8, 'oak_floor');
    addRoom('cellblock_north', 1, 'barracks', 24, 3, 32, 8, 'ceramic');
    addRoom('cellblock_north', 1, 'armory', 34, 3, 40, 8, 'tile_dark');
    addRoom('cellblock_north', 1, 'hall', 15, 10, 40, 12, 'concrete');
    addStairT('cellblock_north', 16, 11, 'x', 1, F1);
    addStairT('cellblock_north', 39, 11, 'x', -1, F1);
    regDoorT('cellblock_north', 18, 9, 1);
    regDoorT('cellblock_north', 27 + cellDoorShift, 9, 1);
    regDoorT('cellblock_north', 36, 9, 1);
    regDoorT('cellblock_north', 23, 5, 1);
    regDoorT('cellblock_north', 33, 5, 1);
    lineT(17, 4, 2, 'x', 'desk', 1, F2);
    setT(26, 4, F2 + 1, 'bed'); setT(27, 4, F2 + 1, 'bed');
    lineT(36, 4, 2, 'x', 'crate', 2, F2);
    roofParapetT(14, 2, 41, 13, F3 + 1);
    setT(22, 13, F3 + 1, 'air');
    setT(33, 13, F3 + 1, 'air');
    hvacT(20, 5, F3 + 1);
    hvacT(36, 5, F3 + 1);
    lineT(27, 10, 2, 'x', 'sandbag', 1, F3);
    lineT(28, 5, 2, 'x', 'crate', 2, F3);

    makeBuilding('mess_infirmary');
    fillSlabT(14, 33, 41, 45, F2, 'concrete');
    fillSlabT(14, 34, 41, 45, F3, 'concrete');
    wallSegT('mess_infirmary', 14, 45, 41, 45, F1, 'concrete_wall', [], [[18, 45], [19, 45], [27, 45], [28, 45], [36, 45], [37, 45]]);
    wallSegT('mess_infirmary', 14, 33, 14, 45, F1, 'concrete_wall', [[14, 35], [14, 36]]);
    wallSegT('mess_infirmary', 41, 33, 41, 45, F1, 'concrete_wall', [[41, 35], [41, 36]]);
    wallSegT('mess_infirmary', 14, 33, 41, 33, F1, 'concrete_wall', [[19, 33], [20, 33], [27, 33], [28, 33], [35, 33], [36, 33]], [[16, 33], [24, 33], [32, 33]]);
    wallSegT('mess_infirmary', 23, 34, 23, 44, F1, 'concrete_wall', [[23, 36], [23, 41]], [[23, 38], [23, 39]]);
    wallSegT('mess_infirmary', 33, 34, 33, 44, F1, 'brick', [[33, 36], [33, 41]], []);
    addRoom('mess_infirmary', 0, 'lobby', 15, 34, 22, 44, 'ceramic');
    addRoom('mess_infirmary', 0, 'dining', 24, 34, 32, 44, 'oak_floor');
    addRoom('mess_infirmary', 0, 'kitchen', 34, 34, 40, 44, 'tile_dark');
    regDoorT('mess_infirmary', 19, 33, 0);
    regDoorT('mess_infirmary', 27, 33, 0);
    regDoorT('mess_infirmary', 35, 33, 0);
    regDoorT('mess_infirmary', 23, 36, 0);
    regDoorT('mess_infirmary', 23, 41, 0);
    regDoorT('mess_infirmary', 33, 36, 0);
    regDoorT('mess_infirmary', 33, 41, 0);
    regDoorT('mess_infirmary', 14, 35, 0);
    regDoorT('mess_infirmary', 41, 35, 0);
    lineT(16, 40, 3, 'x', 'desk', 1, F1);
    lineT(17, 42, 2, 'x', 'bench', 1, F1);
    lineT(26, 38, 3, 'x', 'desk', 1, F1);
    lineT(26, 42, 3, 'x', 'bench', 1, F1);
    lineT(35, 40, 2, 'x', 'appliance', 1, F1);
    lineT(38, 40, 2, 'x', 'cabinet', 1, F1);

    wallSegT('mess_infirmary', 14, 45, 41, 45, F2, 'concrete_wall', [], [[18, 45], [19, 45], [27, 45], [28, 45], [36, 45], [37, 45]]);
    wallSegT('mess_infirmary', 14, 34, 14, 45, F2, 'concrete_wall', [], [[14, 40], [14, 42]]);
    wallSegT('mess_infirmary', 41, 34, 41, 45, F2, 'concrete_wall', [], [[41, 40], [41, 42]]);
    wallSegT('mess_infirmary', 15, 38, 40, 38, F2, 'concrete_wall', [[18, 38], [27 + cellDoorShift, 38], [36, 38]], [[16, 38], [20, 38], [25, 38], [30, 38], [38, 38]]);
    wallSegT('mess_infirmary', 23, 39, 23, 44, F2, 'brick', [[23, 41]]);
    wallSegT('mess_infirmary', 33, 39, 33, 44, F2, 'brick', [[33, 41]]);
    for (let x = 15; x <= 40; x++) setT(x, 34, F2, 'concrete');
    wallSegT('mess_infirmary', 22, 34, 22, 34, F2, 'concrete_wall');
    wallSegT('mess_infirmary', 33, 34, 33, 34, F2, 'concrete_wall');
    railLineT(15, 34, 20, 34, F2 + 1, 'prison');
    railLineT(23, 34, 25, 34, F2 + 1, 'prison');
    railLineT(30, 34, 32, 34, F2 + 1, 'prison');
    railLineT(34, 34, 36, 34, F2 + 1, 'prison');
    railLineT(38, 34, 40, 34, F2 + 1, 'prison');
    addRoom('mess_infirmary', 1, 'clinic', 15, 39, 22, 44, 'ceramic');
    addRoom('mess_infirmary', 1, 'library', 24, 39, 32, 44, 'oak_floor');
    addRoom('mess_infirmary', 1, 'office', 34, 39, 40, 44, 'carpet');
    addRoom('mess_infirmary', 1, 'hall', 15, 35, 40, 37, 'concrete');
    addStairT('mess_infirmary', 16, 36, 'x', 1, F1);
    addStairT('mess_infirmary', 39, 36, 'x', -1, F1);
    regDoorT('mess_infirmary', 18, 38, 1);
    regDoorT('mess_infirmary', 27 + cellDoorShift, 38, 1);
    regDoorT('mess_infirmary', 36, 38, 1);
    regDoorT('mess_infirmary', 23, 41, 1);
    regDoorT('mess_infirmary', 33, 41, 1);
    setT(18, 43, F2 + 1, 'bed'); setT(19, 43, F2 + 1, 'bed');
    lineT(16, 41, 2, 'x', 'cabinet', 1, F2);
    lineT(27, 42, 3, 'x', 'shelf', 1, F2);
    lineT(36, 42, 2, 'x', 'desk', 1, F2);
    roofParapetT(14, 34, 41, 45, F3 + 1);
    setT(22, 34, F3 + 1, 'air');
    setT(33, 34, F3 + 1, 'air');
    hvacT(20, 42, F3 + 1);
    hvacT(36, 42, F3 + 1);
    lineT(27, 36, 2, 'x', 'sandbag', 1, F3);
    lineT(28, 41, 2, 'x', 'crate', 2, F3);

    const px0 = panBaseX0, py0 = panBaseY0, px1 = px0 + 9, py1 = py0 + 9;
    makeBuilding('panopticon');
    fillSlabT(px0, py0, px1, py1, F2, 'concrete');
    fillSlabT(px0, py0, px1, py1, F3, 'concrete');
    fillSlabT(px0, py0, px1, py1, ROOF3, 'roof_metal');
    wallSegT('panopticon', px0, py0, px1, py0, F1, 'concrete_wall', [[px0 + 4, py0], [px0 + 5, py0]], [[px0 + 2, py0], [px0 + 7, py0]]);
    wallSegT('panopticon', px0, py1, px1, py1, F1, 'concrete_wall', [[px0 + 4, py1], [px0 + 5, py1]], [[px0 + 2, py1], [px0 + 7, py1]]);
    wallSegT('panopticon', px0, py0, px0, py1, F1, 'concrete_wall', [[px0, py0 + 4], [px0, py0 + 5]], [[px0, py0 + 2], [px0, py0 + 7]]);
    wallSegT('panopticon', px1, py0, px1, py1, F1, 'concrete_wall', [[px1, py0 + 4], [px1, py0 + 5]], [[px1, py0 + 2], [px1, py0 + 7]]);
    addRoom('panopticon', 0, 'hall', px0 + 1, py0 + 1, px1 - 1, py1 - 1, 'tile_dark');
    regDoorT('panopticon', px0 + 4, py0, 0);
    regDoorT('panopticon', px0 + 4, py1, 0);
    regDoorT('panopticon', px0, py0 + 4, 0);
    regDoorT('panopticon', px1, py0 + 4, 0);
    lineT(px0 + 3, py0 + 5, 2, 'x', 'desk', 1, F1);

    wallSegT('panopticon', px0, py0, px1, py0, F2, 'concrete_wall', [], [[px0 + 2, py0], [px0 + 7, py0]]);
    wallSegT('panopticon', px0, py1, px1, py1, F2, 'concrete_wall', [], [[px0 + 2, py1], [px0 + 7, py1]]);
    wallSegT('panopticon', px0, py0, px0, py1, F2, 'concrete_wall', [], [[px0, py0 + 2], [px0, py0 + 3], [px0, py0 + 6], [px0, py0 + 7]]);
    wallSegT('panopticon', px1, py0, px1, py1, F2, 'concrete_wall', [], [[px1, py0 + 2], [px1, py0 + 7]]);
    addRoom('panopticon', 1, 'meeting', px0 + 1, py0 + 1, px1 - 1, py1 - 1, 'concrete');
    addStairT('panopticon', px0 + 2, py0 + 2, 'x', 1, F1);
    lineT(px0 + 2, py0 + 4, 2, 'x', 'desk', 1, F2);
    lineT(px0 + 6, py0 + 3, 2, 'y', 'cabinet', 1, F2);
    setT(px0 + 2, py0 + 6, F2 + 1, 'sandbag');

    wallSegT('panopticon', px0, py0, px1, py0, F3, 'concrete_wall', [], [[px0 + 3, py0], [px0 + 6, py0]]);
    wallSegT('panopticon', px0, py1, px1, py1, F3, 'concrete_wall', [], [[px0 + 3, py1], [px0 + 6, py1]]);
    wallSegT('panopticon', px0, py0, px0, py1, F3, 'concrete_wall', [], [[px0, py0 + 3], [px0, py0 + 6]]);
    wallSegT('panopticon', px1, py0, px1, py1, F3, 'concrete_wall', [], [[px1, py0 + 3], [px1, py0 + 6]]);
    for (const [cx, cy] of [[px0 + 4, py0], [px0 + 5, py0], [px0 + 4, py1], [px0 + 5, py1], [px0, py0 + 4], [px0, py0 + 5], [px1, py0 + 4], [px1, py0 + 5]]) {
        setT(cx, cy, F3 + 1, 'railing');
        m.ctx.hints[`${tx(cx)},${ty(cy)},${F3 + 1}`] = { railType: 'prison' };
        setT(cx, cy, F3 + 2, 'air');
    }
    addRoom('panopticon', 2, 'hall', px0 + 1, py0 + 1, px1 - 1, py1 - 1, 'paving');
    addStairT('panopticon', px0 + 2, py0 + 7, 'x', 1, F2);
    lineT(px0 + 3, py0 + 3, 2, 'x', 'desk', 1, F3);
    setT(px0 + 7, py0 + 4, F3 + 1, 'crate');
    for (const [cx, cy] of [[px0, py0], [px1, py0], [px0, py1], [px1, py1]]) setT(cx, cy, ROOF3 + 1, 'emergency_light');

    makeBuilding('warden_wing');
    fillSlabT(44, 3, 53, 44, F2, 'concrete');
    fillSlabT(44, 3, 53, 44, F3, 'concrete');
    wallSegT('warden_wing', 44, 3, 53, 3, F1, 'concrete_wall', [], [[47, 3], [50, 3]]);
    wallSegT('warden_wing', 53, 3, 53, 44, F1, 'concrete_wall', [], [[53, 10], [53, 23], [53, 24], [53, 37]]);
    wallSegT('warden_wing', 44, 44, 53, 44, F1, 'concrete_wall', [], [[47, 44], [50, 44]]);
    wallSegT('warden_wing', 44, 3, 44, 44, F1, 'concrete_wall', [[44, 10], [44, 23], [44, 24], [44, 36]], [[44, 18], [44, 19], [44, 28], [44, 29]]);
    wallSegT('warden_wing', 45, 14, 52, 14, F1, 'brick', [[48, 14]]);
    wallSegT('warden_wing', 45, 33, 52, 33, F1, 'brick', [[48, 33]]);
    addRoom('warden_wing', 0, 'utility', 45, 4, 52, 13, 'ceramic');
    addRoom('warden_wing', 0, 'lobby', 45, 15, 52, 32, 'tile_dark');
    addRoom('warden_wing', 0, 'utility', 45, 34, 52, 43, 'concrete');
    regDoorT('warden_wing', 44, 10, 0);
    regDoorT('warden_wing', 44, 23, 0);
    regDoorT('warden_wing', 44, 36, 0);
    regDoorT('warden_wing', 48, 14, 0);
    regDoorT('warden_wing', 48, 33, 0);
    lineT(50, 7, 3, 'y', 'cabinet', 1, F1);
    lineT(47, 23, 2, 'y', 'desk', 1, F1);
    lineT(47, 37, 2, 'x', 'appliance', 1, F1);
    setT(51, 40, F1 + 1, 'barrel_powder');

    wallSegT('warden_wing', 44, 3, 53, 3, F2, 'concrete_wall', [], [[47, 3], [50, 3]]);
    wallSegT('warden_wing', 53, 3, 53, 44, F2, 'concrete_wall', [], [[53, 10], [53, 23], [53, 24], [53, 37]]);
    wallSegT('warden_wing', 44, 44, 53, 44, F2, 'concrete_wall', [], [[47, 44], [50, 44]]);
    wallSegT('warden_wing', 44, 3, 44, 44, F2, 'concrete_wall', [], [[44, 17], [44, 18], [44, 30], [44, 31], [44, 40]]);
    wallSegT('warden_wing', 45, 14, 52, 14, F2, 'brick', [[48, 14]]);
    wallSegT('warden_wing', 45, 33, 52, 33, F2, 'brick', [[48, 33]]);
    addRoom('warden_wing', 1, 'meeting', 45, 4, 52, 13, 'carpet');
    addRoom('warden_wing', 1, 'office', 45, 15, 52, 32, 'oak_floor');
    addRoom('warden_wing', 1, 'office', 45, 34, 52, 43, 'ceramic');
    addStairT('warden_wing', 49, 18, 'x', 1, F1);
    regDoorT('warden_wing', 48, 14, 1);
    regDoorT('warden_wing', 48, 33, 1);
    lineT(47, 7, 2, 'x', 'desk', 1, F2);
    lineT(48, 22, 2, 'y', 'desk', 1, F2);
    lineT(51, 22, 2, 'y', 'shelf', 1, F2);
    lineT(47, 38, 2, 'x', 'cabinet', 1, F2);

    roofParapetT(44, 3, 53, 44, F3 + 1);
    addStairT('warden_wing', 49, 29, 'x', 1, F2);
    hvacT(47, 8, F3 + 1);
    hvacT(47, 38, F3 + 1);
    lineT(47, 21, 3, 'y', 'crate', 2, F3);

    const bridges = [];
    const buildSkybridge = ({ id, rx0, ry0, rx1, ry1, axis = 'x', ends = ['door', 'door'] }) => {
        const br = boundsT(rx0, ry0, rx1, ry1);
        const walkCells = [];
        const span = axis === 'x' ? br.x1 - br.x0 + 1 : br.y1 - br.y0 + 1;
        for (let y = br.y0; y <= br.y1; y++) for (let x = br.x0; x <= br.x1; x++) {
            s.squareCorners.add(`${x},${y}`);
            const side = axis === 'x' ? (y === br.y0 || y === br.y1) : (x === br.x0 || x === br.x1);
            s.set(x, y, F2, side ? MAT.concrete : MAT.tile_dark);
            for (let h = 1; h <= 3; h++) s.set(x, y, F2 + h, AIR);
            if (!side) walkCells.push([x, y]);
        }
        for (let t = 0; t < span; t++) {
            const pier = span >= 4 && (t === 0 || t === span - 1 || t === Math.floor(span / 2));
            if (axis === 'x') {
                const x = br.x0 + t;
                for (const y of [br.y0, br.y1]) {
                    s.set(x, y, F2 + 1, MAT.concrete_wall);
                    s.set(x, y, F2 + 2, pier ? MAT.concrete_wall : MAT.glass);
                    if (!pier) m.ctx.hints[`${x},${y},${F2 + 2}`] = { windowStyle: 'ribbon' };
                }
            } else {
                const y = br.y0 + t;
                for (const x of [br.x0, br.x1]) {
                    s.set(x, y, F2 + 1, MAT.concrete_wall);
                    s.set(x, y, F2 + 2, pier ? MAT.concrete_wall : MAT.glass);
                    if (!pier) m.ctx.hints[`${x},${y},${F2 + 2}`] = { windowStyle: 'ribbon' };
                }
            }
        }
        const rid = m.ctx.nextRoomId();
        for (const [x, y] of walkCells) {
            for (let h = 1; h <= 2; h++) s.rooms[s.index(x, y, F2 + h)] = rid;
        }
        m.ctx.rooms.push({
            id: rid,
            buildingId: id,
            storey: 1,
            kind: 'corridor',
            gameplay: true,
            cells: walkCells,
            floorZ: F2,
            lit: true,
            doors: []
        });

        const endDefs = axis === 'x'
            ? [
                { wallX: br.x0 - 1, inX: br.x0 - 2, mode: mirrorX ? ends[1] : ends[0], wallSide: 'x', coordStart: br.y0, coordEnd: br.y1 },
                { wallX: br.x1 + 1, inX: br.x1 + 2, mode: mirrorX ? ends[0] : ends[1], wallSide: 'x', coordStart: br.y0, coordEnd: br.y1 }
            ]
            : [
                { wallY: br.y0 - 1, inY: br.y0 - 2, mode: mirrorY ? ends[1] : ends[0], wallSide: 'y', coordStart: br.x0, coordEnd: br.x1 },
                { wallY: br.y1 + 1, inY: br.y1 + 2, mode: mirrorY ? ends[0] : ends[1], wallSide: 'y', coordStart: br.x0, coordEnd: br.x1 }
            ];

        for (const ed of endDefs) {
            const flanks = [ed.coordStart, ed.coordEnd];
            const leaves = [ed.coordStart + 1, ed.coordStart + 2];
            for (const f of flanks) {
                const wx = ed.wallSide === 'x' ? ed.wallX : f;
                const wy = ed.wallSide === 'x' ? f : ed.wallY;
                s.squareCorners.add(`${wx},${wy}`);
                s.set(wx, wy, F2 + 1, MAT.concrete_wall);
                s.set(wx, wy, F2 + 2, MAT.concrete_wall);
                delete m.ctx.hints[`${wx},${wy},${F2 + 2}`];
            }
            for (let li = 0; li < leaves.length; li++) {
                const v = leaves[li];
                const wx = ed.wallSide === 'x' ? ed.wallX : v;
                const wy = ed.wallSide === 'x' ? v : ed.wallY;
                const ix = ed.wallSide === 'x' ? ed.inX : v;
                const iy = ed.wallSide === 'x' ? v : ed.inY;
                s.squareCorners.add(`${wx},${wy}`);
                s.set(ix, iy, F2 + 1, AIR);
                s.set(ix, iy, F2 + 2, AIR);
                delete m.ctx.hints[`${wx},${wy},${F2 + 1}`];
                delete m.ctx.hints[`${wx},${wy},${F2 + 2}`];
                if (ed.mode === 'door') {
                    s.set(wx, wy, F2 + 1, MAT.door);
                    s.set(wx, wy, F2 + 2, MAT.door);
                    m.ctx.hints[`${wx},${wy},${F2 + 1}`] = { doubleDoor: li === 0 ? 1 : -1 };
                    const host = m.buildings.find(b => wx >= b.x0 && wx < b.x0 + b.w && wy >= b.y0 && wy < b.y0 + b.d);
                    host?.doors.push({ x: wx, y: wy, z: F2, locked: false });
                } else {
                    s.set(wx, wy, F2 + 1, AIR);
                    s.set(wx, wy, F2 + 2, AIR);
                }
            }
        }

        m.reserve(br.x0, br.y0, br.x1, br.y1);
        bridges.push({ x0: br.x0, y0: br.y0, w: br.x1 - br.x0 + 1, d: br.y1 - br.y0 + 1, deckZ: F2 });
    };

    buildSkybridge({ id: 'bridge_nw', rx0: 12, ry0: 9, rx1: 13, ry1: 12, axis: 'x', ends: ['door', 'door'] });
    buildSkybridge({ id: 'bridge_sw', rx0: 12, ry0: 35, rx1: 13, ry1: 38, axis: 'x', ends: ['door', 'door'] });
    buildSkybridge({ id: 'bridge_ne', rx0: 42, ry0: 9, rx1: 43, ry1: 12, axis: 'x', ends: ['door', 'door'] });
    buildSkybridge({ id: 'bridge_se', rx0: 42, ry0: 35, rx1: 43, ry1: 38, axis: 'x', ends: ['door', 'door'] });
    buildSkybridge({ id: 'bridge_pan_n', rx0: px0 + 3, ry0: 14, rx1: px0 + 6, ry1: py0 - 1, axis: 'y', ends: ['open', 'door'] });
    buildSkybridge({ id: 'bridge_pan_s', rx0: px0 + 3, ry0: py1 + 1, rx1: px0 + 6, ry1: 33, axis: 'y', ends: ['door', 'open'] });
    buildSkybridge({ id: 'bridge_pan_e', rx0: px1 + 1, ry0: py0 + 3, rx1: 43, ry1: py0 + 6, axis: 'x', ends: ['door', 'door'] });

    const ladders = [];
    const addLadderT = (lx, ly, dx, dy) => {
        const res = m.ladder(tx(lx), ty(ly), mirrorX ? -dx : dx, mirrorY ? -dy : dy);
        for (let z = res.foot + 1; z <= res.top; z++) ladders.push({ x: res.x, y: res.y, z });
    };
    addLadderT(21, 15, 0, -1);
    addLadderT(37, 15, 0, -1);
    addLadderT(21, 32, 0, 1);
    addLadderT(37, 32, 0, 1);

    const routeKeep = new Set([
        ...(layout.lineOfPlay?.main || []),
        ...(layout.lineOfPlay?.flanks || []).flatMap(f => f.path || [])
    ].map(([x, y]) => `${x},${y}`));
    for (const k of routeKeep) m.keep.add(k);

    const rectFreeOfRoute = (cx0, cy0, w, d) => {
        for (let dy = 0; dy < d; dy++) for (let dx = 0; dx < w; dx++) {
            if (routeKeep.has(`${cx0 + dx},${cy0 + dy}`)) return false;
        }
        return true;
    };
    const safeCarT = (rx, ry, dir, color) => {
        const cx0 = tx(rx) - (mirrorX ? 3 : 0);
        const cy0 = ty(ry) - (mirrorY ? 1 : 0);
        for (const oy of [0, -1, 1, -2, 2]) {
            if (cy0 + oy >= 1 && cy0 + oy + 1 < D - 1 && rectFreeOfRoute(cx0, cy0 + oy, 4, 2)) {
                m.car(cx0, cy0 + oy, 'x', dir, color, F1);
                return;
            }
        }
    };
    const safeLineT = (rx, ry, len, axis, key, h = 1, z = G) => {
        for (const shift of [0, 1, -1, 2, -2]) {
            const sx = rx + (axis === 'y' ? shift : 0);
            const sy = ry + (axis === 'x' ? shift : 0);
            let ok = true;
            for (let i = 0; i < len; i++) {
                const wx = tx(sx + (axis === 'x' ? i : 0));
                const wy = ty(sy + (axis === 'y' ? i : 0));
                if (!s.inBounds(wx, wy, z + h) || s.isSolid(wx, wy, z + 1) || routeKeep.has(`${wx},${wy}`)) { ok = false; break; }
            }
            if (ok) { lineT(sx, sy, len, axis, key, h, z); return; }
        }
    };
    const safeSetT = (rx, ry, z, key) => {
        for (const [ox, oy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const wx = tx(rx + ox), wy = ty(ry + oy);
            if (s.inBounds(wx, wy, z) && !s.isSolid(wx, wy, z) && !routeKeep.has(`${wx},${wy}`)) {
                s.set(wx, wy, z, MAT[key]);
                return;
            }
        }
    };

    const carY1 = 17 + (yardVariant % 2);
    const carY2 = 28 - (yardVariant % 2);
    safeCarT(4, carY1, mirrorX ? -1 : 1, [0.16, 0.20, 0.24]);
    safeCarT(7, carY2, mirrorX ? 1 : -1, [0.18, 0.22, 0.27]);
    safeLineT(3, 25, 2, 'x', 'jersey', 1, F1);
    safeLineT(12, 22, 2, 'y', 'sandbag', 1, F1);

    const yardOff = yardVariant === 1 ? 1 : 0;
    safeLineT(17 + yardOff, 18, 2, 'x', 'crate', 2, F1);
    safeLineT(17 + yardOff, 28, 2, 'x', 'crate', 2, F1);
    safeLineT(21, 22, 2, 'y', 'sandbag', 1, F1);
    safeLineT(36 - yardOff, 18, 2, 'x', 'sandbag', 1, F1);
    safeLineT(36 - yardOff, 28, 2, 'x', 'sandbag', 1, F1);
    safeLineT(40, 22, 2, 'y', 'crate', 2, F1);
    safeSetT(19, 25, F1 + 1, 'barrel_powder');
    safeSetT(38, 21, F1 + 1, 'barrel_powder');

    for (const [lx, ly, z] of [
        [2, 18, F1 + 1], [2, 29, F1 + 1], [16, 17, F1 + 1], [16, 30, F1 + 1],
        [42, 17, F1 + 1], [42, 30, F1 + 1], [px0 + 4, py0 + 1, F1 + 1], [px0 + 4, py1 - 1, F1 + 1],
        [18, 5, F2 + 1], [37, 5, F2 + 1], [18, 41, F2 + 1], [37, 41, F2 + 1],
        [48, 8, F2 + 1], [48, 24, F2 + 1], [48, 38, F2 + 1], [px0 + 5, py0 + 4, F3 + 1]
    ]) {
        setT(lx, ly, z, 'emergency_light');
    }

    for (const [fx, fy, yaw] of [
        [14, 17, -Math.PI / 4], [14, 30, Math.PI / 4],
        [43, 17, -3 * Math.PI / 4], [43, 30, 3 * Math.PI / 4]
    ]) {
        const dyaw = yaw + (mirrorX ? Math.PI : 0);
        m.decorAt('floodlight', tx(fx), ty(fy), { z: F1 + 1, yaw: dyaw, free: true });
    }
    for (const [wx, wy, yaw] of [[10, 24, 0], [21, 20, Math.PI / 2], [37, 27, -Math.PI / 2]]) {
        m.decorAt('work_light', tx(wx), ty(wy), { z: F1 + 1, yaw, free: true });
    }
    for (const [px, py, z] of [
        [19, 11, F1 + 2], [29, 11, F1 + 2], [38, 11, F1 + 2],
        [19, 36, F1 + 2], [29, 36, F1 + 2], [38, 36, F1 + 2],
        [19, 5, F2 + 2], [28, 5, F2 + 2], [37, 5, F2 + 2],
        [19, 41, F2 + 2], [28, 41, F2 + 2], [37, 41, F2 + 2],
        [48, 24, F2 + 2]
    ]) {
        m.decorAt('pendant_lamp', tx(px), ty(py), { z, free: true });
    }
    for (const [dx, dy, z] of [
        [17, 3, F1 + 1], [28, 3, F1 + 1], [37, 3, F1 + 1],
        [17, 44, F1 + 1], [28, 44, F1 + 1], [37, 44, F1 + 1],
        [52, 9, F2 + 1], [52, 24, F2 + 1], [52, 39, F2 + 1]
    ]) {
        m.decorAt('wall_vent', tx(dx), ty(dy), { z, free: true });
    }

    const rSally = boundsT(2, 16, 13, 31);
    const rWest = boundsT(12, 2, 14, 45);
    const rEast = boundsT(41, 3, 44, 44);
    const rNorth = boundsT(14, 13, 41, 16);
    const rSouth = boundsT(14, 31, 41, 34);
    for (const r of [rSally, rWest, rEast, rNorth, rSouth]) m.reserve(r.x0, r.y0, r.x1, r.y1);
    m.scatter(DOCKS_PROPS, { maxGap: 5, targetShare: 0.10 });

    const spawns = {
        player: [[3, 20], [5, 20], [3, 23], [5, 23], [3, 26], [5, 26]].map(([x, y]) => ({ x: tx(x), y: ty(y), z: F1 }))
    };

    const encounterAnchors = [
        { x: tx(px0 + 4), y: ty(py0 + 4), z: F1 },
        { x: tx(px0 + 2), y: ty(py0 + 6), z: F3 },
        { x: tx(28), y: ty(5), z: F2 },
        { x: tx(28), y: ty(40), z: F1 },
        { x: tx(48), y: ty(23), z: F2 },
        { x: tx(48), y: ty(9), z: F1 },
        { x: tx(48), y: ty(38), z: F1 },
        { x: tx(38), y: ty(25), z: F1 }
    ];
    const enemy = [];
    const encounters = design?.encounters || [];
    let ai = 0;
    for (const e of encounters) for (const type of e.types) {
        const at = encounterAnchors[ai % encounterAnchors.length];
        ai++;
        enemy.push({ type, group: e.group, at: { ...at } });
    }
    if (!enemy.length) {
        enemy.push(
            { type: 'warden_foe', group: 0, at: { x: tx(px0 + 4), y: ty(py0 + 4), z: F1 } },
            { type: 'cultist', group: 0, at: { x: tx(px0 + 6), y: ty(py0 + 6), z: F1 } },
            { type: 'archer', group: 1, at: { x: tx(px0 + 3), y: ty(py0 + 5), z: F3 } },
            { type: 'cultist', group: 1, at: { x: tx(px0 + 6), y: ty(py0 + 4), z: F2 } },
            { type: 'archer', group: 2, at: { x: tx(28), y: ty(5), z: F2 } },
            { type: 'pyromancer', group: 2, at: { x: tx(20), y: ty(11), z: F2 } },
            { type: 'brute', group: 3, at: { x: tx(28), y: ty(40), z: F1 } },
            { type: 'cultist', group: 3, at: { x: tx(20), y: ty(36), z: F2 } },
            { type: 'warden_foe', group: 4, at: { x: tx(48), y: ty(23), z: F2 } },
            { type: 'cultist', group: 4, at: { x: tx(48), y: ty(26), z: F1 } }
        );
    }
    spawns.enemy = enemy;

    const wardenRooms = buildingsById.get('warden_wing')?.rooms.filter(r => r.storey === 1 && r.gameplay !== false) || [];
    const targetRoom = wardenRooms.find(r => r.kind === 'office') || wardenRooms[0] || buildingsById.get('panopticon')?.rooms.find(r => r.storey === 2);
    const xs = (targetRoom?.cells || [[tx(48), ty(23)]]).map(c => c[0]);
    const ys = (targetRoom?.cells || [[tx(48), ty(23)]]).map(c => c[1]);
    const objectiveZone = {
        x0: Math.min(...xs),
        y0: Math.min(...ys),
        x1: Math.max(...xs),
        y1: Math.max(...ys),
        z: targetRoom?.floorZ ?? F2,
        dz: 0
    };
    const objectiveRoom = targetRoom
        ? { room: { building: targetRoom.buildingId, storey: targetRoom.storey, kind: targetRoom.kind, index: 0 }, label: 'Warden cipher core' }
        : null;

    return {
        spawns,
        objectiveZone,
        objectiveRoom,
        bridges,
        cutLevels: [F2, F3, ROOF3, Infinity],
        floorNames: { [F2]: 'Floor 1', [F3]: 'Floor 2', [ROOF3]: 'Floor 3' },
        defaultCut: F2,
        ladders
    };
}
