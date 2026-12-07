import { MAT, AIR } from '../voxel/Materials.js';
import { createMap } from './modern/MapKit.js';
import { DOCKS_PROPS } from './PropCatalog.js';
import { hashString } from '../util/Rng.js';

export const PRISON_BLOCK_ID = 'prison-block';

export function buildPrisonBlock({ seed = 1 } = {}) {
    const W = 60, D = 44;
    const m = createMap({ id: PRISON_BLOCK_ID, width: W, depth: D, height: 14, seed, datum: 1, ground: 'concrete' });
    const { store, rng } = m;
    const alt = (hashString(`prison:${seed}`) & 1) === 1;
    const shift = hashString(`prison:s:${seed}`) % 2;

    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) store.squareCorners.add(`${x},${y}`);

    const inCompound = (x, y) => x >= 1 && x <= W - 2 && y >= 1 && y <= D - 2;
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        if (!inCompound(x, y)) {
            for (let z = 0; z < store.height; z++) store.set(x, y, z, AIR);
        } else {
            store.set(x, y, 0, MAT.bedrock);
            store.set(x, y, 1, MAT.concrete);
        }
    }

    m.ground(2, 14, 14, 29, 'concrete', 1);
    m.roadX(17, 26, 2, 14, { dash: true, curb: 'concrete' });
    m.ground(13, 14, 15, 29, 'paving', 1);
    m.ground(15, 15, 45, 28, 'paving', 1);
    m.ground(18, 18, 24, 25, 'concrete', 1);
    m.ground(36, 18, 42, 25, 'concrete', 1);
    m.ground(16, 15, 23, 16, 'lawn', 1);
    m.ground(36, 15, 43, 16, 'lawn', 1);
    m.ground(16, 27, 23, 28, 'lawn', 1);
    m.ground(36, 27, 43, 28, 'lawn', 1);
    for (let x = 18; x <= 24; x += 2) store.set(x, 21, 1, MAT.road_mark);
    for (let x = 36; x <= 42; x += 2) store.set(x, 22, 1, MAT.road_mark);

    for (let y = 1; y <= D - 2; y++) for (let x = 1; x <= W - 2; x++) {
        const edge = x === 1 || x === W - 2 || y === 1 || y === D - 2;
        if (!edge) continue;
        const bastion = ((x <= 3 || x >= W - 4) && (y <= 3 || y >= D - 4))
            || (x === 1 && y >= 15 && y <= 28)
            || ((y === 1 || y === D - 2) && x % 10 === 0)
            || (x === W - 2 && y % 9 === 0);
        store.set(x, y, 2, MAT.concrete_wall);
        store.set(x, y, 3, bastion ? MAT.concrete_wall : MAT.chainlink);
        if (bastion) store.set(x, y, 4, MAT.concrete_wall);
    }

    const buildingsById = new Map();
    const makeBuilding = (id, name, x0, y0, w, d, storeys) => {
        const b = {
            id, name, x0, y0, w, d,
            baseZ: 1, storeys, top: 1 + storeys * 3,
            exits: [], stairs: [], escapes: [], access: [], windows: [], doors: [], rooms: []
        };
        m.buildings.push(b);
        buildingsById.set(id, b);
        return b;
    };

    const addRoom = (buildingId, storey, kind, x0, y0, x1, y1, floorMat = null) => {
        const b = buildingsById.get(buildingId);
        const fz = 1 + storey * 3;
        const rid = m.ctx.nextRoomId();
        const cells = [];
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            cells.push([x, y]);
            store.set(x, y, fz, MAT[floorMat || 'concrete']);
            for (let h = 1; h <= 2; h++) store.set(x, y, fz + h, AIR);
            store.rooms[store.index(x, y, fz + 1)] = rid;
            store.rooms[store.index(x, y, fz + 2)] = rid;
        }
        const room = { id: rid, kind, buildingId, storey, floorZ: fz, cells, gameplay: true };
        m.ctx.rooms.push(room);
        b.rooms.push(room);
        return room;
    };

    const fillSlab = (x0, y0, x1, y1, z, matKey = 'concrete') => {
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) store.set(x, y, z, MAT[matKey]);
    };

    const wallSeg = (x0, y0, x1, y1, zBase, matKey = 'concrete_wall', doors = [], windows = [], doorMat = 'door') => {
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            const isDoor = doors.some(([dx, dy]) => dx === x && dy === y);
            const isWin = windows.some(([wx, wy]) => wx === x && wy === y);
            if (isDoor) {
                store.set(x, y, zBase + 1, MAT[doorMat]);
                store.set(x, y, zBase + 2, MAT[doorMat]);
            } else if (isWin) {
                store.set(x, y, zBase + 1, MAT[matKey]);
                store.set(x, y, zBase + 2, MAT.glass);
            } else {
                store.set(x, y, zBase + 1, MAT[matKey]);
                store.set(x, y, zBase + 2, MAT[matKey]);
            }
        }
    };

    const regDoor = (buildingId, x, y, floor, locked = false) => {
        buildingsById.get(buildingId).doors.push({ x, y, z: 1 + floor * 3, locked });
    };

    const railLine = (x0, y0, x1, y1, z, railType = 'prison') => {
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            store.set(x, y, z, MAT.railing);
            m.ctx.hints[`${x},${y},${z}`] = { railType };
        }
    };

    const roofParapet = (x0, y0, x1, y1, z, railType = 'prison') => {
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            if (x !== x0 && x !== x1 && y !== y0 && y !== y1) continue;
            const corner = (x <= x0 + 1 || x >= x1 - 1) && (y <= y0 + 1 || y >= y1 - 1);
            if (corner) {
                store.set(x, y, z, MAT.concrete_wall);
            } else {
                store.set(x, y, z, MAT.railing);
                m.ctx.hints[`${x},${y},${z}`] = { railType };
            }
        }
    };

    const addStair = (buildingId, sx0, sy0, axis, dir, baseZ, yaw) => {
        for (let i = 0; i < 3; i++) {
            const x = sx0 + (axis === 'x' ? i * dir : 0);
            const y = sy0 + (axis === 'y' ? i * dir : 0);
            const sz = baseZ + 1 + i;
            for (let z = baseZ + 1; z < sz; z++) store.set(x, y, z, MAT.concrete);
            store.set(x, y, sz, MAT.steel_stair);
            m.ctx.hints[`${x},${y},${sz}`] = { stairYaw: yaw };
            for (let z = sz + 1; z <= baseZ + 5; z++) store.set(x, y, z, AIR);
        }
        const lx = sx0 + (axis === 'x' ? 3 * dir : 0);
        const ly = sy0 + (axis === 'y' ? 3 * dir : 0);
        store.set(lx, ly, baseZ + 3, MAT.concrete);
        for (let z = baseZ + 4; z <= baseZ + 5; z++) store.set(lx, ly, z, AIR);
        const bx = sx0 - (axis === 'x' ? dir : 0);
        const by = sy0 - (axis === 'y' ? dir : 0);
        store.set(bx, by, baseZ + 3, AIR);
        m.reserve(Math.min(bx, lx), Math.min(by, ly), Math.max(bx, lx), Math.max(by, ly));
        void buildingId;
    };

    makeBuilding('intake_nw', 'West Intake & Barracks', 3, 3, 10, 10, 2);
    fillSlab(3, 3, 12, 12, 4, 'concrete');
    fillSlab(3, 3, 12, 12, 7, 'concrete');
    wallSeg(3, 3, 12, 3, 1, 'concrete_wall', [], [[5, 3], [6, 3], [9, 3], [10, 3]]);
    wallSeg(3, 3, 3, 12, 1, 'concrete_wall', [], [[3, 6], [3, 9]]);
    wallSeg(3, 12, 12, 12, 1, 'concrete_wall', [[6, 12], [7, 12]], [[4, 12], [10, 12]]);
    wallSeg(12, 3, 12, 12, 1, 'concrete_wall', [[12, 7], [12, 8]]);
    wallSeg(8, 4, 8, 11, 1, 'brick', [[8, 8], [8, 9]], [[8, 5], [8, 6]], 'door');
    store.set(8, 5, 2, MAT.chainlink); store.set(8, 5, 3, MAT.chainlink);
    store.set(8, 6, 2, MAT.chainlink); store.set(8, 6, 3, MAT.chainlink);
    addRoom('intake_nw', 0, 'lobby', 4, 4, 7, 11, 'ceramic');
    addRoom('intake_nw', 0, 'armory', 9, 4, 11, 11, 'tile_dark');
    regDoor('intake_nw', 6, 12, 0);
    regDoor('intake_nw', 8, 8, 0);
    regDoor('intake_nw', 12, 7, 0);
    m.line(4, 9, 2, 'y', 'desk', 1, 1);
    store.set(10, 5, 2, MAT.bed); store.set(11, 5, 2, MAT.bed);
    store.set(10, 10, 2, MAT.bench);

    wallSeg(3, 3, 12, 3, 4, 'concrete_wall', [], [[6, 3], [9, 3]]);
    wallSeg(3, 3, 3, 12, 4, 'concrete_wall', [], [[3, 6], [3, 9]]);
    wallSeg(3, 12, 12, 12, 4, 'concrete_wall', [], [[5, 12], [6, 12], [9, 12], [10, 12]]);
    wallSeg(12, 3, 12, 12, 4, 'concrete_wall', [[12, 9], [12, 10]], [[12, 5], [12, 6]]);
    addRoom('intake_nw', 1, 'barracks', 4, 4, 11, 11, 'oak_floor');
    addStair('intake_nw', 5, 4, 'x', 1, 1, 0);
    regDoor('intake_nw', 12, 9, 1);
    store.set(4, 7, 5, MAT.bed); store.set(4, 8, 5, MAT.bed);
    store.set(10, 5, 5, MAT.bed); store.set(11, 5, 5, MAT.bed);
    m.line(5, 10, 2, 'x', 'desk', 1, 4);
    m.line(9, 7, 2, 'y', 'cabinet', 1, 4);
    roofParapet(3, 3, 12, 12, 8);
    store.set(6, 5, 8, MAT.appliance); store.set(7, 5, 8, MAT.appliance);
    m.ctx.hints['6,5,8'] = { piece: 'hvac', yaw: 0 };
    m.ctx.hints['7,5,8'] = { piece: 'hvac', yaw: 0 };

    makeBuilding('guardhouse_sw', 'South Screening & Comms', 3, 31, 10, 10, 2);
    fillSlab(3, 31, 12, 40, 4, 'concrete');
    fillSlab(3, 31, 12, 40, 7, 'concrete');
    wallSeg(3, 31, 12, 31, 1, 'concrete_wall', [[6, 31], [7, 31]], [[4, 31], [10, 31]]);
    wallSeg(3, 31, 3, 40, 1, 'concrete_wall', [], [[3, 34], [3, 37]]);
    wallSeg(3, 40, 12, 40, 1, 'concrete_wall', [], [[5, 40], [6, 40], [9, 40], [10, 40]]);
    wallSeg(12, 31, 12, 40, 1, 'concrete_wall', [[12, 35], [12, 36]]);
    wallSeg(8, 32, 8, 39, 1, 'brick', [[8, 35], [8, 36]]);
    addRoom('guardhouse_sw', 0, 'lobby', 4, 32, 7, 39, 'ceramic');
    addRoom('guardhouse_sw', 0, 'storeroom', 9, 32, 11, 39, 'tile_dark');
    regDoor('guardhouse_sw', 6, 31, 0);
    regDoor('guardhouse_sw', 8, 35, 0);
    regDoor('guardhouse_sw', 12, 35, 0);
    m.line(4, 34, 2, 'y', 'desk', 1, 1);
    m.line(10, 33, 2, 'y', 'cabinet', 1, 1);
    m.line(10, 37, 2, 'y', 'crate', 1, 1);

    wallSeg(3, 31, 12, 31, 4, 'concrete_wall', [], [[5, 31], [6, 31], [9, 31], [10, 31]]);
    wallSeg(3, 31, 3, 40, 4, 'concrete_wall', [], [[3, 34], [3, 37]]);
    wallSeg(3, 40, 12, 40, 4, 'concrete_wall', [], [[6, 40], [9, 40]]);
    wallSeg(12, 31, 12, 40, 4, 'concrete_wall', [[12, 33], [12, 34]], [[12, 37], [12, 38]]);
    addRoom('guardhouse_sw', 1, 'office', 4, 32, 11, 39, 'carpet');
    addStair('guardhouse_sw', 5, 39, 'x', 1, 1, 0);
    regDoor('guardhouse_sw', 12, 33, 1);
    m.line(5, 33, 2, 'x', 'desk', 1, 4);
    m.line(9, 36, 2, 'y', 'cabinet', 1, 4);
    store.set(4, 36, 5, MAT.bed); store.set(4, 37, 5, MAT.bed);
    roofParapet(3, 31, 12, 40, 8);
    store.set(6, 37, 8, MAT.appliance); store.set(7, 37, 8, MAT.appliance);
    m.ctx.hints['6,37,8'] = { piece: 'hvac', yaw: 0 };
    m.ctx.hints['7,37,8'] = { piece: 'hvac', yaw: 0 };

    makeBuilding('cellblock_north', 'North Cellblock Tier', 15, 3, 29, 12, 2);
    fillSlab(15, 3, 43, 14, 4, 'concrete');
    fillSlab(15, 3, 43, 13, 7, 'concrete');
    wallSeg(15, 3, 43, 3, 1, 'concrete_wall', [], [[19, 3], [20, 3], [29, 3], [30, 3], [38, 3], [39, 3]]);
    wallSeg(15, 3, 15, 14, 1, 'concrete_wall', [[15, 11], [15, 12]]);
    wallSeg(43, 3, 43, 14, 1, 'concrete_wall', [[43, 11], [43, 12]]);
    wallSeg(15, 14, 43, 14, 1, 'concrete_wall', [[20, 14], [21, 14], [37, 14], [38, 14]], [[25, 14], [26, 14], [32, 14], [33, 14]]);
    wallSeg(16, 9, 42, 9, 1, 'brick', [[19 + shift, 9], [28 + shift, 9], [38 - shift, 9]], []);
    for (const bx of [17, 21, 26, 31, 36, 40]) {
        store.set(bx, 9, 2, MAT.chainlink); store.set(bx, 9, 3, MAT.chainlink);
    }
    wallSeg(24, 4, 24, 8, 1, 'brick', [[24, 6]]);
    wallSeg(34, 4, 34, 8, 1, 'brick', [[34, 6]]);
    addRoom('cellblock_north', 0, 'barracks', 16, 4, 23, 8, 'ceramic');
    addRoom('cellblock_north', 0, 'barracks', 25, 4, 33, 8, 'ceramic');
    addRoom('cellblock_north', 0, 'barracks', 35, 4, 42, 8, 'ceramic');
    addRoom('cellblock_north', 0, 'hall', 16, 10, 42, 13, 'tile_dark');
    regDoor('cellblock_north', 19 + shift, 9, 0);
    regDoor('cellblock_north', 28 + shift, 9, 0);
    regDoor('cellblock_north', 38 - shift, 9, 0);
    regDoor('cellblock_north', 24, 6, 0);
    regDoor('cellblock_north', 34, 6, 0);
    regDoor('cellblock_north', 15, 11, 0);
    regDoor('cellblock_north', 43, 11, 0);
    regDoor('cellblock_north', 20, 14, 0);
    regDoor('cellblock_north', 37, 14, 0);
    for (const bx of [17, 26, 36]) { store.set(bx, 5, 2, MAT.bed); store.set(bx + 1, 5, 2, MAT.bed); }
    for (const bx of [20, 30, 40]) store.set(bx, 5, 2, MAT.bench);
    m.line(28, 12, 2, 'x', 'bench', 1, 1);

    wallSeg(15, 3, 43, 3, 4, 'concrete_wall', [], [[19, 3], [20, 3], [29, 3], [30, 3], [38, 3], [39, 3]]);
    wallSeg(15, 3, 15, 13, 4, 'concrete_wall', [[15, 9], [15, 10]]);
    wallSeg(43, 3, 43, 13, 4, 'concrete_wall', [[43, 11], [43, 12]]);
    wallSeg(16, 9, 42, 9, 4, 'concrete_wall', [[19, 9], [28 + shift, 9], [37, 9]], [[17, 9], [21, 9], [26, 9], [31, 9], [39, 9]]);
    wallSeg(24, 4, 24, 8, 4, 'brick', [[24, 6]]);
    wallSeg(34, 4, 34, 8, 4, 'brick', [[34, 6]]);
    for (let x = 16; x <= 42; x++) store.set(x, 13, 4, MAT.concrete);
    wallSeg(24, 13, 24, 13, 4, 'concrete_wall');
    wallSeg(28, 13, 28, 13, 4, 'concrete_wall');
    wallSeg(31, 13, 31, 13, 4, 'concrete_wall');
    railLine(16, 13, 21, 13, 5, 'prison');
    store.set(23, 13, 5, MAT.railing); m.ctx.hints['23,13,5'] = { railType: 'prison' };
    railLine(25, 13, 27, 13, 5, 'prison');
    railLine(32, 13, 35, 13, 5, 'prison');
    railLine(37, 13, 42, 13, 5, 'prison');
    addRoom('cellblock_north', 1, 'office', 16, 4, 23, 8, 'oak_floor');
    addRoom('cellblock_north', 1, 'barracks', 25, 4, 33, 8, 'ceramic');
    addRoom('cellblock_north', 1, 'armory', 35, 4, 42, 8, 'tile_dark');
    addRoom('cellblock_north', 1, 'hall', 16, 10, 42, 12, 'concrete');
    addStair('cellblock_north', 17, 11, 'x', 1, 1, 0);
    addStair('cellblock_north', 41, 11, 'x', -1, 1, Math.PI);
    regDoor('cellblock_north', 19, 9, 1);
    regDoor('cellblock_north', 28 + shift, 9, 1);
    regDoor('cellblock_north', 37, 9, 1);
    regDoor('cellblock_north', 24, 6, 1);
    regDoor('cellblock_north', 34, 6, 1);
    regDoor('cellblock_north', 15, 9, 1);
    regDoor('cellblock_north', 43, 11, 1);
    m.line(18, 5, 2, 'x', 'desk', 1, 4);
    store.set(27, 5, 5, MAT.bed); store.set(28, 5, 5, MAT.bed);
    m.line(37, 5, 2, 'x', 'crate', 2, 4);

    roofParapet(15, 3, 43, 13, 8);
    store.set(24, 13, 8, AIR);
    for (const [hx, hy] of [[21, 6], [38, 6]]) {
        store.set(hx, hy, 8, MAT.appliance); store.set(hx + 1, hy, 8, MAT.appliance);
        m.ctx.hints[`${hx},${hy},8`] = { piece: 'hvac', yaw: 0 };
        m.ctx.hints[`${hx + 1},${hy},8`] = { piece: 'hvac', yaw: 0 };
    }
    m.line(28, 10, 3, 'x', 'sandbag', 1, 7);
    m.line(30, 6, 2, 'x', 'crate', 2, 7);

    makeBuilding('mess_infirmary', 'Mess Hall & Infirmary Wing', 15, 29, 29, 12, 2);
    fillSlab(15, 29, 43, 40, 4, 'concrete');
    fillSlab(15, 30, 43, 40, 7, 'concrete');
    wallSeg(15, 40, 43, 40, 1, 'concrete_wall', [], [[19, 40], [20, 40], [29, 40], [30, 40], [38, 40], [39, 40]]);
    wallSeg(15, 29, 15, 40, 1, 'concrete_wall', [[15, 34], [15, 35]]);
    wallSeg(43, 29, 43, 40, 1, 'concrete_wall', [[43, 31], [43, 32]]);
    wallSeg(15, 29, 43, 29, 1, 'concrete_wall', [[20, 29], [21, 29], [29, 29], [30, 29], [38, 29], [39, 29]], [[17, 29], [25, 29], [34, 29]]);
    wallSeg(24, 30, 24, 39, 1, 'concrete_wall', [[24, 32], [24, 37]], [[24, 34], [24, 35]]);
    wallSeg(34, 30, 34, 39, 1, 'brick', [[34, 32], [34, 37]], []);
    addRoom('mess_infirmary', 0, 'lobby', 16, 30, 23, 39, 'ceramic');
    addRoom('mess_infirmary', 0, 'dining', 25, 30, 33, 39, 'oak_floor');
    addRoom('mess_infirmary', 0, 'kitchen', 35, 30, 42, 39, 'tile_dark');
    regDoor('mess_infirmary', 20, 29, 0);
    regDoor('mess_infirmary', 29, 29, 0);
    regDoor('mess_infirmary', 38, 29, 0);
    regDoor('mess_infirmary', 24, 32, 0);
    regDoor('mess_infirmary', 24, 37, 0);
    regDoor('mess_infirmary', 34, 32, 0);
    regDoor('mess_infirmary', 34, 37, 0);
    regDoor('mess_infirmary', 15, 34, 0);
    regDoor('mess_infirmary', 43, 31, 0);
    m.line(17, 36, 3, 'x', 'desk', 1, 1);
    m.line(18, 38, 2, 'x', 'bench', 1, 1);
    m.line(27, 33, 3, 'x', 'desk', 1, 1);
    m.line(27, 37, 3, 'x', 'bench', 1, 1);
    m.line(36, 36, 2, 'x', 'appliance', 1, 1);
    m.line(39, 36, 2, 'x', 'cabinet', 1, 1);

    wallSeg(15, 40, 43, 40, 4, 'concrete_wall', [], [[19, 40], [20, 40], [29, 40], [30, 40], [38, 40], [39, 40]]);
    wallSeg(15, 30, 15, 40, 4, 'concrete_wall', [[15, 33], [15, 34]]);
    wallSeg(43, 30, 43, 40, 4, 'concrete_wall', [[43, 31], [43, 32]]);
    wallSeg(16, 34, 42, 34, 4, 'concrete_wall', [[19, 34], [28 + shift, 34], [37, 34]], [[17, 34], [21, 34], [26, 34], [32, 34], [39, 34]]);
    wallSeg(24, 35, 24, 39, 4, 'brick', [[24, 37]]);
    wallSeg(34, 35, 34, 39, 4, 'brick', [[34, 37]]);
    for (let x = 16; x <= 42; x++) store.set(x, 30, 4, MAT.concrete);
    wallSeg(24, 30, 24, 30, 4, 'concrete_wall');
    wallSeg(28, 30, 28, 30, 4, 'concrete_wall');
    wallSeg(31, 30, 31, 30, 4, 'concrete_wall');
    railLine(16, 30, 21, 30, 5, 'prison');
    store.set(23, 30, 5, MAT.railing); m.ctx.hints['23,30,5'] = { railType: 'prison' };
    railLine(25, 30, 27, 30, 5, 'prison');
    railLine(32, 30, 35, 30, 5, 'prison');
    railLine(37, 30, 42, 30, 5, 'prison');
    addRoom('mess_infirmary', 1, 'clinic', 16, 35, 23, 39, 'ceramic');
    addRoom('mess_infirmary', 1, 'library', 25, 35, 33, 39, 'oak_floor');
    addRoom('mess_infirmary', 1, 'office', 35, 35, 42, 39, 'carpet');
    addRoom('mess_infirmary', 1, 'hall', 16, 31, 42, 33, 'concrete');
    addStair('mess_infirmary', 17, 32, 'x', 1, 1, 0);
    addStair('mess_infirmary', 41, 32, 'x', -1, 1, Math.PI);
    regDoor('mess_infirmary', 19, 34, 1);
    regDoor('mess_infirmary', 28 + shift, 34, 1);
    regDoor('mess_infirmary', 37, 34, 1);
    regDoor('mess_infirmary', 24, 37, 1);
    regDoor('mess_infirmary', 34, 37, 1);
    regDoor('mess_infirmary', 15, 33, 1);
    regDoor('mess_infirmary', 43, 31, 1);
    store.set(19, 38, 5, MAT.bed); store.set(20, 38, 5, MAT.bed);
    m.line(17, 36, 2, 'x', 'cabinet', 1, 4);
    m.line(28, 37, 3, 'x', 'shelf', 1, 4);
    m.line(37, 37, 2, 'x', 'desk', 1, 4);

    roofParapet(15, 30, 43, 40, 8);
    store.set(24, 30, 8, AIR);
    for (const [hx, hy] of [[21, 37], [38, 37]]) {
        store.set(hx, hy, 8, MAT.appliance); store.set(hx + 1, hy, 8, MAT.appliance);
        m.ctx.hints[`${hx},${hy},8`] = { piece: 'hvac', yaw: 0 };
        m.ctx.hints[`${hx + 1},${hy},8`] = { piece: 'hvac', yaw: 0 };
    }
    m.line(28, 32, 3, 'x', 'sandbag', 1, 7);
    m.line(30, 36, 2, 'x', 'crate', 2, 7);

    makeBuilding('panopticon', 'Central Panopticon Tower', 25, 17, 10, 10, 3);
    fillSlab(25, 17, 34, 26, 4, 'concrete');
    fillSlab(25, 17, 34, 26, 7, 'concrete');
    fillSlab(25, 17, 34, 26, 10, 'roof_metal');
    wallSeg(25, 17, 34, 17, 1, 'concrete_wall', [[29, 17], [30, 17]], [[27, 17], [32, 17]]);
    wallSeg(25, 26, 34, 26, 1, 'concrete_wall', [[29, 26], [30, 26]], [[27, 26], [32, 26]]);
    wallSeg(25, 17, 25, 26, 1, 'concrete_wall', [[25, 21], [25, 22]], [[25, 19], [25, 24]]);
    wallSeg(34, 17, 34, 26, 1, 'concrete_wall', [[34, 21], [34, 22]], [[34, 19], [34, 24]]);
    addRoom('panopticon', 0, 'hall', 26, 18, 33, 25, 'tile_dark');
    regDoor('panopticon', 29, 17, 0);
    regDoor('panopticon', 29, 26, 0);
    regDoor('panopticon', 25, 21, 0);
    regDoor('panopticon', 34, 21, 0);
    m.line(28, 22, 2, 'x', 'desk', 1, 1);

    wallSeg(25, 17, 34, 17, 4, 'concrete_wall', [[29, 17], [30, 17]], [[27, 17], [32, 17]]);
    wallSeg(25, 26, 34, 26, 4, 'concrete_wall', [[29, 26], [30, 26]], [[27, 26], [32, 26]]);
    wallSeg(25, 17, 25, 26, 4, 'concrete_wall', [], [[25, 19], [25, 20], [25, 23], [25, 24]]);
    wallSeg(34, 17, 34, 26, 4, 'concrete_wall', [[34, 21], [34, 22]], [[34, 19], [34, 24]]);
    addRoom('panopticon', 1, 'meeting', 26, 18, 33, 25, 'concrete');
    addStair('panopticon', 27, 19, 'x', 1, 1, 0);
    regDoor('panopticon', 29, 17, 1);
    regDoor('panopticon', 29, 26, 1);
    regDoor('panopticon', 34, 21, 1);
    m.line(27, 21, 2, 'x', 'desk', 1, 4);
    m.line(31, 20, 2, 'y', 'cabinet', 1, 4);
    store.set(27, 23, 5, MAT.sandbag);

    for (let y = 17; y <= 26; y++) for (let x = 25; x <= 34; x++) {
        const edge = x === 25 || x === 34 || y === 17 || y === 26;
        if (!edge) continue;
        const corner = (x <= 26 || x >= 33) && (y <= 18 || y >= 25);
        if (corner) {
            store.set(x, y, 8, MAT.concrete_wall);
            store.set(x, y, 9, MAT.concrete_wall);
        } else {
            store.set(x, y, 8, MAT.railing);
            m.ctx.hints[`${x},${y},8`] = { railType: 'prison' };
            store.set(x, y, 9, AIR);
        }
    }
    addRoom('panopticon', 2, 'office', 26, 18, 33, 25, 'paving');
    addStair('panopticon', 27, 24, 'x', 1, 4, 0);
    m.line(28, 20, 2, 'x', 'desk', 1, 7);
    store.set(32, 21, 8, MAT.crate);
    for (const [cx, cy] of [[25, 17], [34, 17], [25, 26], [34, 26]]) store.set(cx, cy, 11, MAT.emergency_light);

    makeBuilding('warden_wing', 'East Warden Command Wing', 46, 4, 11, 36, 2);
    fillSlab(46, 4, 56, 39, 4, 'concrete');
    fillSlab(46, 4, 56, 39, 7, 'concrete');
    wallSeg(46, 4, 56, 4, 1, 'concrete_wall', [], [[49, 4], [53, 4]]);
    wallSeg(56, 4, 56, 39, 1, 'concrete_wall', [], [[56, 9], [56, 21], [56, 22], [56, 34]]);
    wallSeg(46, 39, 56, 39, 1, 'concrete_wall', [], [[49, 39], [53, 39]]);
    wallSeg(46, 4, 46, 39, 1, 'concrete_wall', [[46, 9], [46, 21], [46, 22], [46, 34]], [[46, 17], [46, 18], [46, 25], [46, 26]]);
    wallSeg(47, 14, 55, 14, 1, 'brick', [[50, 14]]);
    wallSeg(47, 29, 55, 29, 1, 'brick', [[50, 29]]);
    addRoom('warden_wing', 0, 'utility', 47, 5, 55, 13, 'ceramic');
    addRoom('warden_wing', 0, 'lobby', 47, 15, 55, 28, 'tile_dark');
    addRoom('warden_wing', 0, 'utility', 47, 30, 55, 38, 'concrete');
    regDoor('warden_wing', 46, 9, 0);
    regDoor('warden_wing', 46, 21, 0);
    regDoor('warden_wing', 46, 34, 0);
    regDoor('warden_wing', 50, 14, 0);
    regDoor('warden_wing', 50, 29, 0);
    m.line(52, 7, 3, 'y', 'cabinet', 1, 1);
    m.line(49, 22, 2, 'y', 'desk', 1, 1);
    m.line(49, 33, 2, 'x', 'appliance', 1, 1);
    store.set(53, 35, 2, MAT.barrel_powder);

    wallSeg(46, 4, 56, 4, 4, 'concrete_wall', [], [[49, 4], [53, 4]]);
    wallSeg(56, 4, 56, 39, 4, 'concrete_wall', [], [[56, 9], [56, 21], [56, 22], [56, 34]]);
    wallSeg(46, 39, 56, 39, 4, 'concrete_wall', [], [[49, 39], [53, 39]]);
    wallSeg(46, 4, 46, 39, 4, 'concrete_wall', [[46, 11], [46, 12], [46, 21], [46, 22], [46, 31], [46, 32]], [[46, 17], [46, 18], [46, 25], [46, 26], [46, 35]]);
    wallSeg(47, 14, 55, 14, 4, 'brick', [[50, 14]]);
    wallSeg(47, 29, 55, 29, 4, 'brick', [[50, 29]]);
    addRoom('warden_wing', 1, 'meeting', 47, 5, 55, 13, 'carpet');
    addRoom('warden_wing', 1, 'office', 47, 15, 55, 28, 'oak_floor');
    addRoom('warden_wing', 1, 'office', 47, 30, 55, 38, 'ceramic');
    addStair('warden_wing', 51, 18, 'x', 1, 1, 0);
    regDoor('warden_wing', 46, 11, 1);
    regDoor('warden_wing', 46, 21, 1);
    regDoor('warden_wing', 46, 31, 1);
    regDoor('warden_wing', 50, 14, 1);
    regDoor('warden_wing', 50, 29, 1);
    m.line(49, 7, 2, 'x', 'desk', 1, 4);
    m.line(50, 21, 2, 'y', 'desk', 1, 4);
    m.line(54, 21, 2, 'y', 'shelf', 1, 4);
    m.line(49, 34, 2, 'x', 'cabinet', 1, 4);

    roofParapet(46, 4, 56, 39, 8);
    addStair('warden_wing', 51, 27, 'x', 1, 4, 0);
    for (const [hx, hy] of [[50, 8], [50, 34]]) {
        store.set(hx, hy, 8, MAT.appliance); store.set(hx + 1, hy, 8, MAT.appliance);
        m.ctx.hints[`${hx},${hy},8`] = { piece: 'hvac', yaw: 0 };
        m.ctx.hints[`${hx + 1},${hy},8`] = { piece: 'hvac', yaw: 0 };
    }
    m.line(49, 20, 3, 'y', 'crate', 2, 7);

    const bridges = [];
    const buildBridge = (x0, y0, x1, y1, z, axis = 'x') => {
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            const side = axis === 'x' ? (y === y0 || y === y1) : (x === x0 || x === x1);
            store.set(x, y, z, side ? MAT.concrete : MAT.tile_dark);
            for (let h = 1; h <= 3; h++) store.set(x, y, z + h, AIR);
        }
        const span = axis === 'x' ? x1 - x0 + 1 : y1 - y0 + 1;
        for (let t = 0; t < span; t++) {
            const pier = span > 2 && (t === 0 || t === span - 1 || t === 3 || t === 7);
            if (axis === 'x') {
                const x = x0 + t;
                for (const y of [y0, y1]) {
                    store.set(x, y, z + 1, MAT.concrete_wall);
                    store.set(x, y, z + 2, pier ? MAT.concrete_wall : MAT.glass);
                }
            } else {
                const y = y0 + t;
                for (const x of [x0, x1]) {
                    store.set(x, y, z + 1, MAT.concrete_wall);
                    store.set(x, y, z + 2, pier ? MAT.concrete_wall : MAT.glass);
                }
            }
        }
        m.reserve(x0, y0, x1, y1);
        bridges.push({ x0, y0, w: x1 - x0 + 1, d: y1 - y0 + 1, deckZ: z });
    };

    buildBridge(13, 8, 14, 11, 4, 'x');
    buildBridge(13, 32, 14, 35, 4, 'x');
    buildBridge(28, 14, 31, 16, 4, 'y');
    buildBridge(28, 27, 31, 29, 4, 'y');
    buildBridge(44, 10, 45, 13, 4, 'x');
    buildBridge(44, 30, 45, 33, 4, 'x');
    buildBridge(35, 20, 45, 23, 4, 'x');

    m.ladder(22, 15, 0, -1);
    m.ladder(36, 15, 0, -1);
    m.ladder(22, 28, 0, 1);
    m.ladder(36, 28, 0, 1);
    m.ladder(24, 14, 0, -1);
    m.ladder(24, 29, 0, 1);

    m.car(5, 15, 'x', 1, [0.16, 0.20, 0.24], 1);
    m.car(8, 26, 'x', -1, [0.18, 0.22, 0.27], 1);
    m.line(4, 24, 2, 'x', 'jersey', 1, 1);
    m.line(12, 20, 2, 'y', 'sandbag', 1, 1);

    const yardOff = alt ? 1 : 0;
    m.line(18 + yardOff, 17, 2, 'x', 'crate', 2, 1);
    m.line(18 + yardOff, 25, 2, 'x', 'crate', 2, 1);
    m.line(22, 20, 2, 'y', 'sandbag', 1, 1);
    m.line(37 - yardOff, 17, 2, 'x', 'sandbag', 1, 1);
    m.line(37 - yardOff, 25, 2, 'x', 'sandbag', 1, 1);
    m.line(41, 20, 2, 'y', 'crate', 2, 1);
    store.set(20, 23, 2, MAT.barrel_powder);
    store.set(39, 19, 2, MAT.barrel_powder);

    for (const [lx, ly, z] of [
        [3, 16, 2], [3, 27, 2], [17, 16, 2], [17, 27, 2],
        [43, 16, 2], [43, 27, 2], [29, 18, 2], [29, 25, 2],
        [19, 6, 5], [39, 6, 5], [19, 37, 5], [39, 37, 5],
        [51, 8, 5], [51, 22, 5], [51, 35, 5], [29, 21, 8]
    ]) {
        store.set(lx, ly, z, MAT.emergency_light);
    }
    for (const [fx, fy, yaw] of [[15, 16, -Math.PI / 4], [15, 27, Math.PI / 4], [44, 16, -3 * Math.PI / 4], [44, 27, 3 * Math.PI / 4]]) {
        m.decorAt('floodlight', fx, fy, { z: 2, yaw, free: true });
    }
    for (const [wx, wy, yaw] of [[11, 22, 0], [22, 18, Math.PI / 2], [38, 25, -Math.PI / 2]]) {
        m.decorAt('work_light', wx, wy, { z: 2, yaw, free: true });
    }
    for (const [px, py, z] of [[20, 11, 3], [30, 11, 3], [39, 11, 3], [20, 34, 3], [29, 34, 3], [39, 34, 3], [20, 6, 6], [29, 6, 6], [39, 6, 6], [20, 37, 6], [29, 37, 6], [39, 37, 6], [51, 22, 6]]) {
        m.decorAt('pendant_lamp', px, py, { z, free: true });
    }
    for (const [dx, dy, z] of [[18, 4, 2], [29, 4, 2], [39, 4, 2], [18, 39, 2], [29, 39, 2], [39, 39, 2], [54, 10, 5], [54, 22, 5], [54, 35, 5]]) {
        m.decorAt('wall_vent', dx, dy, { z, free: true });
    }

    m.reserve(4, 15, 13, 27);
    m.reserve(13, 3, 15, 40);
    m.reserve(44, 4, 46, 39);
    m.reserve(16, 13, 42, 15);
    m.reserve(16, 28, 42, 30);
    const cover = m.scatter(DOCKS_PROPS, { maxGap: 5, targetShare: 0.15 });

    const spawns = {
        player: [[4, 18], [6, 18], [4, 21], [6, 21], [4, 24], [6, 24]].map(([x, y]) => ({ x, y, z: 1 })),
        enemy: [
            { type: 'warden_foe', group: 0, at: { x: 30, y: 20, z: 1 } },
            { type: 'cultist', group: 0, at: { x: 27, y: 24, z: 1 } },
            { type: 'archer', group: 1, at: { x: 28, y: 21, z: 7 } },
            { type: 'cultist', group: 1, at: { x: 31, y: 22, z: 4 } },
            { type: 'archer', group: 2, at: { x: 29, y: 6, z: 4 } },
            { type: 'pyromancer', group: 2, at: { x: 21, y: 11, z: 4 } },
            { type: 'brute', group: 3, at: { x: 29, y: 36, z: 1 } },
            { type: 'cultist', group: 3, at: { x: 21, y: 32, z: 4 } },
            { type: 'warden_foe', group: 4, at: { x: 52, y: 20, z: 4 } },
            { type: 'cultist', group: 4, at: { x: 52, y: 24, z: 1 } }
        ]
    };

    return m.finish({
        name: 'Black-Site Prison',
        spawns,
        objective: {
            kind: 'eliminate',
            text: 'Breach Black-Site Prison from West Sally Port, seize the Panopticon Tiers, and clear the Warden Wing.'
        },
        meta: {
            kind: 'prison-block',
            theme: 'Prison',
            lighting: 'noir',
            generated: true,
            streetDatum: 1,
            defaultCut: 4,
            cutLevels: [4, 7, 10, Infinity],
            floorNames: { 4: 'Floor 1', 7: 'Floor 2', 10: 'Floor 3' },
            terrain: { bridges },
            coverProps: cover.placed.length,
            lightSpacing: 99
        }
    });
}
