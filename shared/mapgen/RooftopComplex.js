import { MAT, AIR } from '../voxel/Materials.js';
import { createRng, hashString } from '../util/Rng.js';
import { DOWNTOWN_PROPS, PROP_CATALOG } from '../mission/PropCatalog.js';

export function planSkyscraperRooftop(plot, seed = 1) {
    const W = plot.W || 56, D = plot.D || 48, G = plot.datum ?? 4;
    const rng = createRng(hashString(`skyscraper_rooftop:${seed}`));
    const mirrorX = rng.next() < 0.5;
    const mirrorY = rng.next() < 0.5;
    const pentShiftX = rng.pick([-2, 0, 2]);
    const pentShiftY = rng.pick([-1, 0, 1]);
    const widePent = rng.next() < 0.5;
    const pentW = widePent ? 17 : 15;
    const pentD = 13;

    const tx = x => (mirrorX ? W - 1 - x : x);
    const ty = y => (mirrorY ? D - 1 - y : y);
    const rectT = (x0, y0, w, d) => ({
        x0: mirrorX ? W - (x0 + w) : x0,
        y0: mirrorY ? D - (y0 + d) : y0,
        w,
        d
    });

    const pentBaseX0 = 19 + pentShiftX;
    const pentBaseY0 = 15 + pentShiftY;
    const pentRect = rectT(pentBaseX0, pentBaseY0, pentW, pentD);

    const buildings = [
        {
            id: 'penthouse',
            name: 'Penthouse Suite',
            program: 'office',
            ...pentRect,
            baseZ: G,
            storeys: 2,
            front: mirrorX ? 'e' : 'w',
            wall: 'concrete_wall',
            closedRoof: false,
            roofAccess: true
        }
    ];

    return {
        kind: 'skyscraper_rooftop',
        seed,
        W,
        D,
        datum: G,
        mirrorX,
        mirrorY,
        pentShiftX,
        pentShiftY,
        pentW,
        pentD,
        pentBaseX0,
        pentBaseY0,
        buildings,
        insertion: { x: tx(6), y: ty(22), side: mirrorX ? 'e' : 'w' },
        goal: { x: tx(44), y: ty(22) }
    };
}

export function compileSkyscraperRooftop(m, rooftop, layout, design) {
    if (!rooftop) return null;
    const s = m.store;
    const W = layout.width, D = layout.depth, G = m.G;
    const { mirrorX, mirrorY, pentBaseX0, pentBaseY0, pentW, pentD } = rooftop;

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
        if (x < 2 || x > W - 3 || y < 2 || y > D - 3) {
            for (let z = 0; z < s.height; z++) s.set(x, y, z, AIR);
        } else {
            s.set(x, y, 0, MAT.bedrock);
            for (let z = 1; z < G; z++) s.set(x, y, z, MAT.concrete);
            s.set(x, y, G, MAT.paving);
            for (let z = G + 1; z < s.height; z++) s.set(x, y, z, AIR);
        }
    }

    const groundT = (x0, y0, x1, y1, key, z = G) => {
        const b = boundsT(x0, y0, x1, y1);
        m.ground(b.x0, b.y0, b.x1, b.y1, key, z);
    };
    const setT = (x, y, z, key) => { s.set(tx(x), ty(y), z, MAT[key]); };
    const lineT = (x, y, len, axis, key, h = 1, z = G) => {
        for (let i = 0; i < len; i++) for (let k = 1; k <= h; k++) {
            s.set(tx(x + (axis === 'x' ? i : 0)), ty(y + (axis === 'y' ? i : 0)), z + k, MAT[key]);
        }
    };
    const hvacT = (x, y, z) => {
        const p1 = [tx(x), ty(y)], p2 = [tx(x + 1), ty(y)];
        s.set(p1[0], p1[1], z, MAT.appliance);
        s.set(p2[0], p2[1], z, MAT.appliance);
        m.ctx.hints[`${p1[0]},${p1[1]},${z}`] = { piece: 'hvac', yaw: 0 };
        m.ctx.hints[`${p2[0]},${p2[1]},${z}`] = { piece: 'hvac', yaw: 0 };
    };

    groundT(3, 14, 14, 30, 'concrete', G);

    const hx0 = 42, hy0 = 19;
    groundT(hx0, hy0, hx0 + 6, hy0 + 6, 'tile_dark', G);
    for (let y = hy0 + 1; y <= hy0 + 5; y++) {
        setT(hx0 + 1, y, G, 'road_mark');
        setT(hx0 + 5, y, G, 'road_mark');
    }
    for (let x = hx0 + 2; x <= hx0 + 4; x++) setT(x, hy0 + 3, G, 'road_mark');
    for (const [lx, ly] of [[hx0, hy0], [hx0 + 6, hy0], [hx0, hy0 + 6], [hx0 + 6, hy0 + 6]]) {
        setT(lx, ly, G + 1, 'emergency_light');
    }

    for (let y = 2; y <= D - 3; y++) for (let x = 2; x <= W - 3; x++) {
        const edge = x === 2 || x === W - 3 || y === 2 || y === D - 3;
        if (!edge) continue;
        s.set(x, y, G + 1, MAT.railing);
        m.ctx.hints[`${x},${y},${G + 1}`] = { railType: 'transit' };
    }

    const lowZ = G - 3;
    for (let ry = 37; ry <= 43; ry++) for (let rx = 14; rx <= 40; rx++) {
        const wx = tx(rx), wy = ty(ry);
        s.set(wx, wy, 0, MAT.bedrock);
        s.set(wx, wy, lowZ, MAT.concrete);
        for (let z = lowZ + 1; z <= G + 3; z++) s.set(wx, wy, z, AIR);
        if (ry === 43) {
            s.set(wx, wy, lowZ + 1, MAT.railing);
            m.ctx.hints[`${wx},${wy},${lowZ + 1}`] = { railType: 'industrial' };
        }
    }
    for (let rx = 13; rx <= 41; rx++) {
        const wx = tx(rx), wy = ty(36);
        for (let z = 1; z <= G; z++) s.set(wx, wy, z, MAT.concrete);
        s.set(wx, wy, G, MAT.cobble);
        if (rx !== 19 && rx !== 34) {
            s.set(wx, wy, G + 1, MAT.railing);
            m.ctx.hints[`${wx},${wy},${G + 1}`] = { railType: 'industrial' };
        }
    }

    const sxLand = tx(14), syLand = ty(39);
    for (let z = 1; z <= G; z++) s.set(sxLand, syLand, z, MAT.concrete);
    s.set(sxLand, syLand, G, MAT.paving);
    s.set(sxLand, syLand, G + 1, AIR);
    const stepYaw = yawT(-1, 0);
    for (let i = 0; i < 3; i++) {
        const wx = tx(15 + i), wy = ty(39);
        const sz = G - i;
        for (let z = 1; z <= lowZ; z++) s.set(wx, wy, z, MAT.concrete);
        for (let z = lowZ + 1; z <= sz; z++) {
            s.set(wx, wy, z, MAT.steel_stair);
            m.ctx.hints[`${wx},${wy},${z}`] = { stairTop: G, stairYaw: stepYaw };
        }
        m.tagStructure(wx, wy, 'rooftop-stair');
    }

    const ladders = [];
    for (const lx of [19, 34]) {
        const wx = tx(lx), wy = ty(36);
        for (let z = 1; z <= G; z++) s.set(wx, wy, z, MAT.concrete);
        s.set(wx, wy, G + 1, AIR);
        const res = m.ladder(tx(lx), ty(37), 0, mirrorY ? 1 : -1);
        for (let z = res.foot + 1; z <= res.top; z++) ladders.push({ x: res.x, y: res.y, z });
    }

    lineT(21, 40, 2, 'x', 'crate', 2, lowZ);
    lineT(27, 40, 3, 'x', 'sandbag', 1, lowZ);
    lineT(35, 40, 2, 'x', 'crate', 1, lowZ);
    hvacT(24, 39, lowZ + 1);

    const spec = rooftop.buildings[0];
    const b = {
        id: spec.id,
        name: spec.name,
        program: spec.program,
        x0: spec.x0,
        y0: spec.y0,
        w: spec.w,
        d: spec.d,
        baseZ: G,
        storeys: 2,
        top: G + 6,
        front: spec.front,
        wall: 'concrete_wall',
        curvedFrontage: true,
        closedRoof: false,
        entry: { x: tx(pentBaseX0), y: ty(pentBaseY0 + Math.floor(pentD / 2)) },
        exits: [{ x: tx(pentBaseX0), y: ty(pentBaseY0 + Math.floor(pentD / 2)), side: spec.front }],
        stairs: [],
        escapes: [],
        access: [{ module: 'roof_stair' }],
        windows: [],
        doors: [],
        rooms: []
    };
    m.buildings.push(b);

    const px0 = pentBaseX0, py0 = pentBaseY0, px1 = px0 + pentW - 1, py1 = py0 + pentD - 1;
    const F1 = G, F2 = G + 3, ROOF = G + 6;
    const fillSlabT = (x0, y0, x1, y1, z, matKey = 'concrete') => {
        const br = boundsT(x0, y0, x1, y1);
        for (let y = br.y0; y <= br.y1; y++) for (let x = br.x0; x <= br.x1; x++) s.set(x, y, z, MAT[matKey]);
    };
    const wallSegT = (x0, y0, x1, y1, zBase, matKey = 'concrete_wall', doors = [], windows = []) => {
        const storey = Math.max(0, Math.round((zBase - G) / 3));
        const br = boundsT(x0, y0, x1, y1);
        const doorSet = new Set(doors.map(([dx, dy]) => `${tx(dx)},${ty(dy)}`));
        const winSet = new Set(windows.map(([wx, wy]) => `${tx(wx)},${ty(wy)}`));
        for (let y = br.y0; y <= br.y1; y++) for (let x = br.x0; x <= br.x1; x++) {
            const k = `${x},${y}`;
            if (doorSet.has(k)) {
                s.set(x, y, zBase + 1, MAT.door);
                s.set(x, y, zBase + 2, MAT.door);
            } else if (winSet.has(k)) {
                s.set(x, y, zBase + 1, MAT[matKey]);
                s.set(x, y, zBase + 2, MAT.glass);
                m.ctx.hints[`${x},${y},${zBase + 2}`] = { windowStyle: 'ribbon' };
                b.windows.push({ x, y, z: zBase, storey });
            } else {
                s.set(x, y, zBase + 1, MAT[matKey]);
                s.set(x, y, zBase + 2, MAT[matKey]);
            }
        }
    };
    const addRoomT = (storey, kind, rx0, ry0, rx1, ry1, floorMat = 'concrete') => {
        const fz = G + storey * 3;
        const br = boundsT(rx0, ry0, rx1, ry1);
        const rid = m.ctx.nextRoomId();
        const cells = [];
        for (let y = br.y0; y <= br.y1; y++) for (let x = br.x0; x <= br.x1; x++) {
            cells.push([x, y]);
            s.set(x, y, fz, MAT[floorMat]);
            for (let h = 1; h <= 2; h++) s.set(x, y, fz + h, AIR);
            s.rooms[s.index(x, y, fz + 1)] = rid;
            s.rooms[s.index(x, y, fz + 2)] = rid;
        }
        const room = { id: rid, kind, buildingId: b.id, storey, floorZ: fz, cells, gameplay: true };
        m.ctx.rooms.push(room);
        b.rooms.push(room);
        return room;
    };
    const regDoorT = (x, y, floor) => {
        b.doors.push({ x: tx(x), y: ty(y), z: G + floor * 3, locked: false });
    };
    const addStairT = (sx0, sy0, axis, dir, baseZ) => {
        const ux = axis === 'x' ? dir : 0;
        const uy = axis === 'y' ? dir : 0;
        const yaw = yawT(ux, uy);
        const cells = [];
        for (let i = 0; i < 3; i++) {
            const x = tx(sx0 + ux * i), y = ty(sy0 + uy * i);
            const sz = baseZ + 1 + i;
            for (let z = baseZ + 1; z <= sz; z++) {
                s.set(x, y, z, MAT.steel_stair);
                m.ctx.hints[`${x},${y},${z}`] = { stairTop: baseZ + 3, stairYaw: yaw };
            }
            m.tagStructure(x, y, 'rooftop-stair');
            for (let z = sz + 1; z <= baseZ + 5 && z < s.height; z++) s.set(x, y, z, AIR);
            cells.push({ x, y, z: sz });
        }
        const lx = tx(sx0 + ux * 3), ly = ty(sy0 + uy * 3);
        s.set(lx, ly, baseZ + 3, MAT.concrete);
        for (let z = baseZ + 4; z <= baseZ + 5 && z < s.height; z++) s.set(lx, ly, z, AIR);
        const bx = tx(sx0 - ux), by = ty(sy0 - uy);
        s.set(bx, by, baseZ + 3, AIR);
        m.reserve(Math.min(bx, lx), Math.min(by, ly), Math.max(bx, lx), Math.max(by, ly));
        b.stairs.push({ floorZ: baseZ, cells });
    };

    const divX = px0 + Math.floor(pentW / 2);
    const doorMidY = py0 + Math.floor(pentD / 2);
    fillSlabT(px0, py0, px1, py1, F2, 'concrete');
    fillSlabT(px0, py0, px1, py1, ROOF, 'concrete');
    wallSegT(px0, py0, px1, py0, F1, 'concrete_wall', [[px0 + 4, py0]], [[px0 + 2, py0], [px0 + 7, py0], [px1 - 3, py0]]);
    wallSegT(px0, py1, px1, py1, F1, 'concrete_wall', [[px1 - 4, py1]], [[px0 + 3, py1], [px0 + 7, py1], [px1 - 2, py1]]);
    wallSegT(px0, py0, px0, py1, F1, 'concrete_wall', [[px0, doorMidY], [px0, doorMidY + 1]], [[px0, py0 + 3], [px0, py1 - 3]]);
    wallSegT(px1, py0, px1, py1, F1, 'concrete_wall', [[px1, doorMidY], [px1, doorMidY + 1]], [[px1, py0 + 3], [px1, py1 - 3]]);
    wallSegT(divX, py0 + 1, divX, py1 - 1, F1, 'brick', [[divX, py0 + 3], [divX, py1 - 3]]);
    addRoomT(0, 'lobby', px0 + 1, py0 + 1, divX - 1, py1 - 1, 'oak_floor');
    addRoomT(0, 'office', divX + 1, py0 + 1, px1 - 1, py1 - 1, 'carpet');
    regDoorT(px0, doorMidY, 0);
    regDoorT(px1, doorMidY, 0);
    regDoorT(px0 + 4, py0, 0);
    regDoorT(px1 - 4, py1, 0);
    regDoorT(divX, py0 + 3, 0);
    regDoorT(divX, py1 - 3, 0);
    lineT(px0 + 2, py0 + 2, 2, 'x', 'sofa', 1, F1);
    lineT(divX + 2, py0 + 5, 3, 'y', 'desk', 1, F1);
    lineT(px1 - 2, py1 - 4, 2, 'y', 'cabinet', 1, F1);

    wallSegT(px0, py0, px1, py0, F2, 'concrete_wall', [], [[px0 + 3, py0], [px0 + 4, py0], [px1 - 4, py0], [px1 - 3, py0]]);
    wallSegT(px0, py1, px1, py1, F2, 'concrete_wall', [], [[px0 + 3, py1], [px0 + 4, py1], [px1 - 4, py1], [px1 - 3, py1]]);
    wallSegT(px0, py0, px0, py1, F2, 'concrete_wall', [], [[px0, py0 + 3], [px0, py1 - 3]]);
    wallSegT(px1, py0, px1, py1, F2, 'concrete_wall', [], [[px1, py0 + 3], [px1, py1 - 3]]);
    wallSegT(divX, py0 + 1, divX, py1 - 1, F2, 'brick', [[divX, py0 + 3], [divX, py1 - 3]]);
    for (const x of [px0, px1]) for (const y of [py0, py1]) {
        const dx = x === px0 ? 1 : -1, dy = y === py0 ? 1 : -1;
        for (const [wx, wy] of [[tx(x + dx), ty(y)], [tx(x), ty(y + dy)]]) {
            for (const h of [1, 2]) {
                s.set(wx, wy, F2 + h, MAT.glass);
                m.ctx.hints[`${wx},${wy},${F2 + h}`] = { windowStyle: 'curtain' };
            }
            b.windows.push({ x: wx, y: wy, z: F2 + 2, storey: 1, kind: 'glazing' });
        }
    }
    addRoomT(1, 'meeting', px0 + 1, py0 + 1, divX - 1, py1 - 1, 'carpet');
    addRoomT(1, 'office', divX + 1, py0 + 1, px1 - 1, py1 - 1, 'oak_floor');
    addStairT(px0 + 2, py1 - 2, 'x', 1, F1);
    addStairT(px1 - 5, py0 + 2, 'x', 1, F2);
    regDoorT(divX, py0 + 3, 1);
    regDoorT(divX, py1 - 3, 1);
    lineT(px0 + 3, py0 + 4, 2, 'x', 'desk', 1, F2);
    lineT(divX + 2, py1 - 4, 2, 'x', 'cabinet', 1, F2);

    const rb = boundsT(px0, py0, px1, py1);
    for (let y = rb.y0; y <= rb.y1; y++) for (let x = rb.x0; x <= rb.x1; x++) {
        if (x !== rb.x0 && x !== rb.x1 && y !== rb.y0 && y !== rb.y1) continue;
        const corner = (x <= rb.x0 + 1 || x >= rb.x1 - 1) && (y <= rb.y0 + 1 || y >= rb.y1 - 1);
        if (corner) s.set(x, y, ROOF + 1, MAT.concrete_wall);
        else {
            s.set(x, y, ROOF + 1, MAT.railing);
            m.ctx.hints[`${x},${y},${ROOF + 1}`] = { railType: 'transit' };
        }
    }
    hvacT(px0 + 3, py0 + 5, ROOF + 1);
    lineT(px1 - 4, py1 - 4, 2, 'x', 'crate', 2, ROOF);

    const routeKeep = new Set([
        ...(layout.lineOfPlay?.main || []),
        ...(layout.lineOfPlay?.flanks || []).flatMap(f => f.path || [])
    ].map(([x, y]) => `${x},${y}`));
    for (const k of routeKeep) m.keep.add(k);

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

    safeLineT(10, 16, 4, 'y', 'concrete_wall', 2, G);
    safeLineT(10, 24, 4, 'y', 'concrete_wall', 2, G);
    safeLineT(12, 15, 3, 'x', 'planter', 1, G);
    safeLineT(12, 29, 3, 'x', 'planter', 1, G);

    safeLineT(16, 7, 3, 'x', 'planter', 1, G);
    safeLineT(25, 6, 2, 'x', 'crate', 2, G);
    safeLineT(33, 7, 3, 'x', 'sandbag', 1, G);
    hvacT(21, 7, G + 1);
    hvacT(29, 8, G + 1);

    safeLineT(17, 31, 2, 'x', 'crate', 2, G);
    safeLineT(25, 32, 3, 'x', 'sandbag', 1, G);
    safeLineT(34, 31, 2, 'x', 'planter', 1, G);

    for (const [dx, dy] of [[6, 15], [6, 29], [15, 11], [15, 33], [38, 11], [38, 33], [px0 + 5, py0 - 1], [px0 + 5, py1 + 1]]) {
        m.decorAt('wall_vent', tx(dx), ty(dy), { z: G + 1, free: true });
    }
    m.decorAt('work_light', tx(22), ty(42), { z: lowZ + 1, yaw: 0, free: true });
    m.decorAt('work_light', tx(33), ty(42), { z: lowZ + 1, yaw: Math.PI / 4, free: true });
    m.decorAt('work_light', tx(40), ty(18), { z: G + 1, yaw: -Math.PI / 4, free: true });
    m.decorAt('work_light', tx(40), ty(27), { z: G + 1, yaw: Math.PI / 4, free: true });
    for (const [fx, fy] of [[12, 16], [12, 30], [16, 8]]) {
        m.decorAt('flowers', tx(fx), ty(fy), { z: G + 2, free: true });
    }
    m.decorAt('checkpoint_sign', tx(11), ty(21), { z: G + 1, free: true });

    const rSpawn = boundsT(3, 15, 12, 29);
    const rLedge = boundsT(13, 36, 41, 43);
    const rHeli = boundsT(hx0 - 1, hy0 - 1, hx0 + 7, hy0 + 7);
    for (const r of [rSpawn, rLedge, rHeli]) m.reserve(r.x0, r.y0, r.x1, r.y1);
    const ROOFTOP_PROPS = {
        planter: DOWNTOWN_PROPS.planter,
        bench: DOWNTOWN_PROPS.bench,
        bins: DOWNTOWN_PROPS.bins,
        newsstand: DOWNTOWN_PROPS.newsstand,
        crate_stack: PROP_CATALOG.crate_stack
    };
    m.scatter(ROOFTOP_PROPS, { maxGap: 4, targetShare: 0.28 });

    const spawns = {
        player: [[4, 18], [6, 18], [4, 21], [6, 21], [4, 25], [6, 25]].map(([x, y]) => ({ x: tx(x), y: ty(y), z: G }))
    };
    const encounterAnchors = [
        { x: tx(px0 + 3), y: ty(py0 + 5), z: F1 },
        { x: tx(divX + 2), y: ty(py0 + 4), z: F2 },
        { x: tx(px0 + 5), y: ty(py0 + 6), z: ROOF },
        { x: tx(hx0 + 1), y: ty(hy0 + 1), z: G },
        { x: tx(hx0 + 5), y: ty(hy0 + 5), z: G },
        { x: tx(36), y: ty(9), z: G },
        { x: tx(27), y: ty(41), z: lowZ },
        { x: tx(37), y: ty(41), z: lowZ }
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
            { type: 'warden_foe', group: 0, at: { x: tx(px0 + 3), y: ty(py0 + 5), z: F1 } },
            { type: 'cultist', group: 0, at: { x: tx(divX + 2), y: ty(py0 + 4), z: F2 } },
            { type: 'archer', group: 1, at: { x: tx(px0 + 5), y: ty(py0 + 6), z: ROOF } },
            { type: 'cultist', group: 1, at: { x: tx(hx0 + 1), y: ty(hy0 + 1), z: G } },
            { type: 'brute', group: 2, at: { x: tx(hx0 + 5), y: ty(hy0 + 5), z: G } },
            { type: 'pyromancer', group: 2, at: { x: tx(36), y: ty(9), z: G } },
            { type: 'cultist', group: 3, at: { x: tx(27), y: ty(41), z: lowZ } },
            { type: 'archer', group: 3, at: { x: tx(37), y: ty(41), z: lowZ } }
        );
    }
    spawns.enemy = enemy;

    const heliBounds = boundsT(hx0, hy0, hx0 + 6, hy0 + 6);
    const kind = design?.mission?.kind || 'hold';
    const topRoom = b.rooms.find(r => r.storey === 1 && r.kind === 'office') || b.rooms[0];
    const topXs = (topRoom?.cells || [[tx(divX + 2), ty(py0 + 4)]]).map(c => c[0]);
    const topYs = (topRoom?.cells || [[tx(divX + 2), ty(py0 + 4)]]).map(c => c[1]);
    const objectiveZone = kind === 'recover'
        ? { x0: Math.min(...topXs), y0: Math.min(...topYs), x1: Math.max(...topXs), y1: Math.max(...topYs), z: topRoom?.floorZ ?? F2, dz: 0 }
        : { x0: heliBounds.x0, y0: heliBounds.y0, x1: heliBounds.x1, y1: heliBounds.y1, z: G, dz: 1 };
    const objectiveRoom = topRoom
        ? { room: { building: topRoom.buildingId, storey: topRoom.storey, kind: topRoom.kind, index: 0 }, label: 'Penthouse executive drive' }
        : null;

    return {
        spawns,
        objectiveZone,
        objectiveRoom,
        cutLevels: [G, G + 3, G + 6, Infinity],
        floorNames: { [G]: 'Ledge', [G + 3]: 'Roof Deck', [G + 6]: 'Penthouse F2' },
        defaultCut: G + 3,
        ladders
    };
}
