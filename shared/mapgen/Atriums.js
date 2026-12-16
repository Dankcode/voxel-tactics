import { MAT, AIR, materialById } from '../voxel/Materials.js';
const OPEN_KEYS = new Set(['glass', 'door', 'door_open', 'door_locked']);

export const ATRIUM_PROGRAMS = new Set([
    'office', 'shop', 'library', 'warehouse', 'clinic', 'police_precinct',
    'market', 'grocery', 'hardware', 'diner', 'motel', 'garage',
    'apartment', 'walkup', 'house', 'duplex', 'bar', 'fire_station'
]);
const SKIP_ROOMS = new Set(['restroom', 'bathroom', 'utility', 'bedroom', 'stair', 'armory']);
const MIN_SIDE = 4;

const cellsOf = r => (r.cells || []).map(k => (Array.isArray(k) ? k : String(k).split(',').map(Number)));

export function largestRect(cells) {
    const set = new Set(cells.map(([x, y]) => `${x},${y}`));
    const xs = cells.map(c => c[0]), ys = cells.map(c => c[1]);
    if (!xs.length) return null;
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    let best = null;
    for (let ay = y0; ay <= y1; ay++) for (let ax = x0; ax <= x1; ax++) {
        if (!set.has(`${ax},${ay}`)) continue;
        let maxW = Infinity;
        for (let by = ay; by <= y1; by++) {
            let w = 0;
            while (ax + w <= x1 && w < maxW && set.has(`${ax + w},${by}`)) w++;
            if (!w) break;
            maxW = Math.min(maxW, w);
            const h = by - ay + 1;
            if (!best || maxW * h > best.w * best.h || (maxW * h === best.w * best.h && Math.min(maxW, h) > Math.min(best.w, best.h))) best = { x: ax, y: ay, w: maxW, h };
        }
    }
    return best;
}

const STAIRS = new Set(['stairs_wood', 'stairs_stone', 'steel_stair', 'ladder'].map(k => MAT[k]).filter(v => v != null));

export function carveAtriums(store, rooms, buildings, { hints = null, decor = null } = {}) {
    const out = [];
    for (const b of buildings) {
        if (!ATRIUM_PROGRAMS.has(b.program) || (b.storeys ?? 1) < 2) continue;
        const upper = rooms.filter(r => r.buildingId === b.id && r.storey === 1 && r.gameplay !== false && !SKIP_ROOMS.has(r.kind));
        const ground = rooms.filter(r => r.buildingId === b.id && r.storey === 0);
        let pick = null;
        const z0 = ground[0]?.floorZ ?? null;
        const openBelow = (x, y, slabZ) => {
            const zb = z0 ?? slabZ - 3;
            for (let z = zb + 1; z < slabZ; z++) if (OPEN_KEYS.has(materialById(store.get(x, y, z)).key)) return false;
            for (let z = zb; z <= slabZ + 3; z++) if (STAIRS.has(store.get(x, y, z))) return false;
            return true;
        };
        for (const r of upper) {
            const rect = largestRect(cellsOf(r).filter(([x, y]) => openBelow(x, y, r.floorZ)));
            if (!rect || Math.min(rect.w, rect.h) < MIN_SIDE) continue;
            if (!pick || rect.w * rect.h > pick.rect.w * pick.rect.h) pick = { room: r, rect };
        }
        if (!pick) continue;
        const { room, rect } = pick, slabZ = room.floorZ;
        const voidCells = [], lipCells = [];
        for (let y = rect.y; y < rect.y + rect.h; y++) for (let x = rect.x; x < rect.x + rect.w; x++) {
            const lip = x === rect.x || y === rect.y || x === rect.x + rect.w - 1 || y === rect.y + rect.h - 1;
            (lip ? lipCells : voidCells).push([x, y]);
        }
        const clearBelow = voidCells.every(([x, y]) => openBelow(x, y, slabZ));
        const keep = cellsOf(room).filter(([x, y]) => x < rect.x || y < rect.y || x >= rect.x + rect.w || y >= rect.y + rect.h);
        if (keep.length < 4) continue;
        const lipOk = lipCells.every(([x, y]) => store.isSolid(x, y, slabZ) && !STAIRS.has(store.get(x, y, slabZ + 1)));
        if (!clearBelow || !lipOk) continue;
        const changes = [], set = (x, y, z, v) => { changes.push([x, y, z, store.get(x, y, z)]); store.set(x, y, z, v); };
        const walk = (x, y) => store.isSolid(x, y, slabZ) && !store.isSolid(x, y, slabZ + 1) && !store.isSolid(x, y, slabZ + 2) && store.get(x, y, slabZ + 1) !== MAT.railing;
        const upperRooms = rooms.filter(r => r.buildingId === b.id && r.storey === 1 && r.gameplay !== false);
        const landings = [];
        for (let y = b.y0; y < b.y0 + b.d; y++) for (let x = b.x0; x < b.x0 + b.w; x++) {
            if (!walk(x, y)) continue;
            const nearStair = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => [slabZ - 1, slabZ, slabZ + 1].some(z => STAIRS.has(store.get(x + dx, y + dy, z))));
            if (nearStair) landings.push([x, y]);
        }
        const reachAll = () => {
            if (!landings.length) return true;
            const seen = new Set(landings.filter(([x, y]) => walk(x, y)).map(([x, y]) => `${x},${y}`)), q = [...seen].map(k => k.split(',').map(Number));
            for (let i = 0; i < q.length; i++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const nx = q[i][0] + dx, ny = q[i][1] + dy, k = `${nx},${ny}`;
                if (seen.has(k) || nx < b.x0 || ny < b.y0 || nx >= b.x0 + b.w || ny >= b.y0 + b.d || !walk(nx, ny)) continue;
                seen.add(k); q.push([nx, ny]);
            }
            return upperRooms.every(r => cellsOf(r).filter(([x, y]) => walk(x, y)).every(([x, y]) => seen.has(`${x},${y}`)));
        };
        const before = true;
        for (const [x, y] of voidCells) {
            set(x, y, slabZ, AIR);
            for (let z = slabZ + 1; z < slabZ + 3; z++) if (store.get(x, y, z) !== AIR && !materialById(store.get(x, y, z)).structural) set(x, y, z, AIR);
        }
        for (const [x, y] of lipCells) {
            const above = store.get(x, y, slabZ + 1);
            if (above !== AIR && materialById(above).structural !== false) continue;
            set(x, y, slabZ + 1, MAT.railing);
        }
        if (before && !reachAll()) { for (let i = changes.length - 1; i >= 0; i--) { const [x, y, z, v] = changes[i]; store.set(x, y, z, v); } continue; }
        if (hints) {
            for (const [x, y] of voidCells) for (let z = slabZ; z < slabZ + 3; z++) delete hints[`${x},${y},${z}`];
            for (const [x, y] of lipCells) if (store.get(x, y, slabZ + 1) === MAT.railing) hints[`${x},${y},${slabZ + 1}`] = { railType: 'transit' };
        }
        if (decor) for (let i = decor.length - 1; i >= 0; i--) {
            const d = decor[i], cx = Math.floor(d.x), cy = Math.floor(d.y);
            if (d.z > slabZ && d.z <= slabZ + 3 && cx >= rect.x && cy >= rect.y && cx < rect.x + rect.w && cy < rect.y + rect.h) decor.splice(i, 1);
        }
        const gone = new Set([...voidCells, ...lipCells].map(([x, y]) => `${x},${y}`));
        room.cells = (room.cells || []).filter(k => !gone.has(Array.isArray(k) ? k.join(',') : String(k)));
        room.atrium = { x: rect.x, y: rect.y, w: rect.w, h: rect.h, slabZ };
        b.atrium = room.atrium;
        out.push({ building: b.id, room: room.id, kind: room.kind, ...room.atrium, voids: voidCells.length });
    }
    return out;
}

export const BALCONY_PROGRAMS = new Set([
    'apartment', 'walkup', 'house', 'duplex', 'tenement', 'motel', 'townhouse',
    'office', 'shop', 'warehouse', 'clinic', 'library', 'police_precinct',
    'bar', 'fire_station', 'corner_store', 'pharmacy'
]);
const SIDE = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };
const NO_OVERHANG = new Set(['asphalt', 'road_mark', 'water', 'deep_water', 'road'].map(k => MAT[k]).filter(v => v != null));
const STAIR_YAW = (dx, dy) => (dx === 1 ? 0 : dy === 1 ? -Math.PI / 2 : dx === -1 ? Math.PI : Math.PI / 2);

function gameplayRoomCell(store, rooms, x, y, floorZ) {
    if (!store.inBounds(x, y, floorZ + 2)) return false;
    if (!store.isSolid(x, y, floorZ) || store.isSolid(x, y, floorZ + 1) || store.isSolid(x, y, floorZ + 2)) return false;
    const rid = store.roomAt(x, y, floorZ + 1);
    if (rid < 0) return false;
    const rm = rooms?.find(r => r.id === rid);
    return !rm || rm.gameplay !== false;
}

function tryPlaceExteriorStair(store, { bx, by, baseZ, slabZ, upX, upY, buildings, hints }) {
    const steps = [];
    for (let i = 0; i < 4; i++) steps.push({ x: bx - upX * (3 - i), y: by - upY * (3 - i), stepIdx: i });
    const appX = bx - upX * 4, appY = by - upY * 4;
    const allCells = [...steps.map(s => [s.x, s.y]), [appX, appY]];
    for (const [cx, cy] of allCells) {
        if (!store.inBounds(cx, cy, slabZ + 2)) return false;
        if (!store.isSolid(cx, cy, baseZ) || NO_OVERHANG.has(store.get(cx, cy, baseZ))) return false;
        if (buildings?.some(o => cx >= o.x0 && cx < o.x0 + o.w && cy >= o.y0 && cy < o.y0 + o.d)) return false;
        for (let z = baseZ + 1; z <= slabZ + 2; z++) if (store.get(cx, cy, z) !== AIR) return false;
    }
    const yaw = STAIR_YAW(upX, upY);
    for (const st of steps) {
        if (st.stepIdx === 0) {
            store.set(st.x, st.y, baseZ + 1, MAT.steel_stair);
            if (hints) hints[`${st.x},${st.y},${baseZ + 1}`] = { stairTop: slabZ, stairYaw: yaw };
        } else if (st.stepIdx === 1) {
            store.set(st.x, st.y, baseZ + 1, MAT.steel_post);
            store.set(st.x, st.y, baseZ + 2, MAT.steel_stair);
            if (hints) hints[`${st.x},${st.y},${baseZ + 2}`] = { stairTop: slabZ, stairYaw: yaw };
        } else if (st.stepIdx === 2) {
            for (let z = baseZ + 1; z <= baseZ + 2; z++) store.set(st.x, st.y, z, MAT.steel_post);
            store.set(st.x, st.y, slabZ, MAT.steel_stair);
            if (hints) hints[`${st.x},${st.y},${slabZ}`] = { stairTop: slabZ, stairYaw: yaw };
        } else {
            for (let z = baseZ + 1; z < slabZ; z++) store.set(st.x, st.y, z, MAT.steel_post);
            store.set(st.x, st.y, slabZ, MAT.grate);
        }
    }
    return { landing: { x: steps[3].x, y: steps[3].y, z: slabZ }, foot: { x: appX, y: appY, z: baseZ } };
}

export function addBalconies(store, layoutBuildings, { hints = null, G = 4, rooms = [] } = {}) {
    const out = [];
    const blocksExistingDoor = (b, x, y) => (b.exits || []).some(e => Math.abs(b.x0 + e.x - x) + Math.abs(b.y0 + e.y - y) <= 2);
    for (const b of layoutBuildings || []) {
        if (!BALCONY_PROGRAMS.has(b.program) || (b.storeys ?? 1) < 2) continue;
        const base = b.baseZ ?? G, slabZ = base + 3;
        const candidateSides = [b.front, 'n', 's', 'w', 'e'].filter((s, i, a) => s && a.indexOf(s) === i && !(b.archetype === 'colonnade' && s === b.front));
        const made = [];
        for (const side of candidateSides) {
            if (made.length >= 2) break;
            const [dx, dy] = SIDE[side], along = dx === 0 ? [1, 0] : [0, 1];
            const facadeLen = dx === 0 ? b.w : b.d;
            const anchors = [];
            for (const f of b.facade || []) {
                if (f.storey !== 1 || !['window', 'glazing', 'band'].includes(f.kind)) continue;
                const onSide = side === 'n' ? f.y === 0 : side === 's' ? f.y === b.d - 1 : side === 'w' ? f.x === 0 : f.x === b.w - 1;
                if (onSide) anchors.push(b.front === 'n' || side === 'n' || side === 's' ? f.x : f.y);
            }
            for (let off = 2; off < facadeLen - 2; off += 2) if (!anchors.includes(off)) anchors.push(off);
            for (const anchor of anchors) {
                if (made.length >= 2) break;
                const wx = side === 'n' || side === 's' ? b.x0 + anchor : (side === 'w' ? b.x0 : b.x0 + b.w - 1);
                const wy = side === 'w' || side === 'e' ? b.y0 + anchor : (side === 'n' ? b.y0 : b.y0 + b.d - 1);
                if (made.some(m => Math.abs(m[0] - wx) + Math.abs(m[1] - wy) < 5)) continue;
                if (blocksExistingDoor(b, wx, wy)) continue;
                const ix = wx - dx, iy = wy - dy;
                if (!gameplayRoomCell(store, rooms, ix, iy, slabZ)) continue;
                const tSpan = anchor >= 2 && anchor <= facadeLen - 3 ? [-2, -1, 0, 1, 2] : [-1, 0, 1];
                const cells = [];
                for (const k of [1, 2]) for (const t of tSpan) cells.push({ x: wx + dx * k + along[0] * t, y: wy + dy * k + along[1] * t, row: k, t });
                const ok = cells.every(({ x, y }) => {
                    if (!store.inBounds(x, y, slabZ + 2)) return false;
                    if (!store.isSolid(x, y, base) || NO_OVERHANG.has(store.get(x, y, base))) return false;
                    if (layoutBuildings.some(o => x >= o.x0 && x < o.x0 + o.w && y >= o.y0 && y < o.y0 + o.d)) return false;
                    for (let z = base + 1; z < store.height; z++) if (store.get(x, y, z) !== AIR) return false;
                    return true;
                });
                if (!ok) continue;
                for (const c of cells) {
                    store.set(c.x, c.y, slabZ, MAT.concrete);
                    if (c.row === 2 || c.t === tSpan[0] || c.t === tSpan.at(-1)) {
                        store.set(c.x, c.y, slabZ + 1, MAT.railing);
                        if (hints) hints[`${c.x},${c.y},${slabZ + 1}`] = { railType: 'industrial' };
                    }
                }
                store.set(wx, wy, slabZ + 1, MAT.door_open);
                store.set(wx, wy, slabZ + 2, MAT.door_open);
                if (hints) { delete hints[`${wx},${wy},${slabZ + 1}`]; delete hints[`${wx},${wy},${slabZ + 2}`]; }
                store.windowOpenings?.delete(`${wx},${wy},${slabZ}`);
                let access = null;
                if (!made.length) {
                    for (const dirSign of [1, -1]) {
                        const endT = dirSign > 0 ? tSpan.at(-1) : tSpan[0];
                        const landX = wx + dx + along[0] * (endT + dirSign);
                        const landY = wy + dy + along[1] * (endT + dirSign);
                        access = tryPlaceExteriorStair(store, {
                            bx: landX, by: landY, baseZ: base, slabZ,
                            upX: along[0] * -dirSign, upY: along[1] * -dirSign,
                            buildings: layoutBuildings, hints
                        });
                        if (access) {
                            const railX = wx + dx + along[0] * endT;
                            const railY = wy + dy + along[1] * endT;
                            if (store.get(railX, railY, slabZ + 1) === MAT.railing) store.set(railX, railY, slabZ + 1, AIR);
                            break;
                        }
                    }
                }
                made.push([wx, wy]);
                out.push({ building: b.id, x: wx, y: wy, z: slabZ, side, width: tSpan.length, exteriorStair: !!access });
            }
        }
    }
    return out;
}

export function addExtensionTerraces(store, layoutBuildings, { hints = null, G = 4, rooms = [] } = {}) {
    const out = [];
    for (const wing of layoutBuildings || []) {
        if ((wing.storeys ?? 1) !== 1 || wing.roof === 'pitched') continue;
        const base = wing.baseZ ?? G, slabZ = base + 3;
        const main = layoutBuildings.find(m => m !== wing && (m.storeys ?? 1) >= 2 && (m.baseZ ?? G) === base && (
            m.x0 + m.w === wing.x0 || wing.x0 + wing.w === m.x0 || m.y0 + m.d === wing.y0 || wing.y0 + wing.d === m.y0
        ));
        if (!main) continue;
        let seamCells = [];
        if (main.x0 + main.w === wing.x0 || wing.x0 + wing.w === main.x0) {
            const onRight = main.x0 + main.w === wing.x0;
            const wx = onRight ? main.x0 + main.w - 1 : main.x0, outX = onRight ? 1 : -1;
            const yLo = Math.max(main.y0, wing.y0) + 1, yHi = Math.min(main.y0 + main.d, wing.y0 + wing.d) - 2;
            for (let y = yLo; y <= yHi; y++) seamCells.push({ wx, wy: y, dx: outX, dy: 0 });
        } else {
            const onBottom = main.y0 + main.d === wing.y0;
            const wy = onBottom ? main.y0 + main.d - 1 : main.y0, outY = onBottom ? 1 : -1;
            const xLo = Math.max(main.x0, wing.x0) + 1, xHi = Math.min(main.x0 + main.w, wing.x0 + wing.w) - 2;
            for (let x = xLo; x <= xHi; x++) seamCells.push({ wx: x, wy, dx: 0, dy: outY });
        }
        const doorSpot = seamCells.find(({ wx, wy, dx, dy }) => {
            const ix = wx - dx, iy = wy - dy;
            const tx = wx + dx * 2, ty = wy + dy * 2;
            if (!gameplayRoomCell(store, rooms, ix, iy, slabZ)) return false;
            if (!store.isSolid(tx, ty, slabZ) || store.isSolid(tx, ty, slabZ + 1) || store.isSolid(tx, ty, slabZ + 2)) return false;
            const edgeMid = store.get(wx + dx, wy + dy, slabZ + 1);
            return edgeMid === AIR || edgeMid === MAT.concrete_wall || edgeMid === MAT.brick || edgeMid === MAT.stucco || edgeMid === MAT.siding || edgeMid === MAT.railing;
        });
        if (!doorSpot) continue;
        const { wx, wy, dx, dy } = doorSpot;
        store.set(wx, wy, slabZ + 1, MAT.door_open);
        store.set(wx, wy, slabZ + 2, MAT.door_open);
        if (hints) { delete hints[`${wx},${wy},${slabZ + 1}`]; delete hints[`${wx},${wy},${slabZ + 2}`]; }
        store.windowOpenings?.delete(`${wx},${wy},${slabZ}`);
        store.set(wx + dx, wy + dy, slabZ + 1, AIR);
        store.set(wx + dx, wy + dy, slabZ + 2, AIR);
        let stairAccess = false;
        const wingSides = [
            { x: wing.x0, y: wing.y0 + (wing.d >> 1), ox: -1, oy: 0 },
            { x: wing.x0 + wing.w - 1, y: wing.y0 + (wing.d >> 1), ox: 1, oy: 0 },
            { x: wing.x0 + (wing.w >> 1), y: wing.y0, ox: 0, oy: -1 },
            { x: wing.x0 + (wing.w >> 1), y: wing.y0 + wing.d - 1, ox: 0, oy: 1 }
        ];
        for (const ws of wingSides) {
            const ax = ws.x + ws.ox, ay = ws.y + ws.oy;
            const res = tryPlaceExteriorStair(store, {
                bx: ax, by: ay, baseZ: base, slabZ,
                upX: -ws.ox, upY: -ws.oy,
                buildings: layoutBuildings, hints
            });
            if (res) {
                store.set(ws.x, ws.y, slabZ + 1, AIR);
                stairAccess = true;
                break;
            }
        }
        out.push({ wing: wing.id, main: main.id, x: wx, y: wy, z: slabZ, exteriorStair: stairAccess });
    }
    return out;
}

export function addExteriorCatwalks(store, layoutBuildings, { hints = null, G = 4, rooms = [] } = {}) {
    const out = [];
    const linked = new Set();
    const bs = layoutBuildings || [];
    for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
        const a = bs[i], b = bs[j];
        if ((a.storeys ?? 1) < 2 || (b.storeys ?? 1) < 2 || (a.baseZ ?? G) !== (b.baseZ ?? G)) continue;
        if (linked.has(a.id) || linked.has(b.id)) continue;
        const base = a.baseZ ?? G, slabZ = base + 3;
        const gapX = b.x0 - (a.x0 + a.w), gapXRev = a.x0 - (b.x0 + b.w);
        const gapY = b.y0 - (a.y0 + a.d), gapYRev = a.y0 - (b.y0 + b.d);
        let dir = null, A = a, B = b, gap = 0, lo = 0, hi = 0;
        if (gapX >= 2 && gapX <= 5) {
            lo = Math.max(a.y0, b.y0) + 1; hi = Math.min(a.y0 + a.d, b.y0 + b.d) - 3;
            if (hi >= lo) { dir = 'x'; gap = gapX; }
        } else if (gapXRev >= 2 && gapXRev <= 5) {
            lo = Math.max(a.y0, b.y0) + 1; hi = Math.min(a.y0 + a.d, b.y0 + b.d) - 3;
            if (hi >= lo) { dir = 'x'; A = b; B = a; gap = gapXRev; }
        } else if (gapY >= 2 && gapY <= 5) {
            lo = Math.max(a.x0, b.x0) + 1; hi = Math.min(a.x0 + a.w, b.x0 + b.w) - 3;
            if (hi >= lo) { dir = 'y'; gap = gapY; }
        } else if (gapYRev >= 2 && gapYRev <= 5) {
            lo = Math.max(a.x0, b.x0) + 1; hi = Math.min(a.x0 + a.w, b.x0 + b.w) - 3;
            if (hi >= lo) { dir = 'y'; A = b; B = a; gap = gapYRev; }
        }
        if (!dir) continue;
        const mid = (lo + hi) >> 1;
        const candidates = [mid, lo, hi].filter((v, idx, arr) => v >= lo && v <= hi && arr.indexOf(v) === idx);
        let placed = false;
        for (const w0 of candidates) {
            if (placed) break;
            const bridgeCells = [], doorCells = [];
            let valid = true;
            if (dir === 'x') {
                const xStart = A.x0 + A.w, xEnd = B.x0 - 1;
                for (let u = w0; u <= w0 + 1 && valid; u++) {
                    if (!gameplayRoomCell(store, rooms, xStart - 2, u, slabZ) || !gameplayRoomCell(store, rooms, xEnd + 2, u, slabZ)) valid = false;
                    doorCells.push([xStart - 1, u], [xEnd + 1, u]);
                    for (let x = xStart; x <= xEnd && valid; x++) {
                        if (!store.inBounds(x, u, slabZ + 2) || NO_OVERHANG.has(store.get(x, u, base))) valid = false;
                        if (bs.some(o => x >= o.x0 && x < o.x0 + o.w && u >= o.y0 && u < o.y0 + o.d)) valid = false;
                        for (let z = base + 1; z < store.height; z++) if (store.get(x, u, z) !== AIR) valid = false;
                        bridgeCells.push({ x, y: u, edge: u === w0 ? -1 : 1 });
                    }
                }
            } else {
                const yStart = A.y0 + A.d, yEnd = B.y0 - 1;
                for (let u = w0; u <= w0 + 1 && valid; u++) {
                    if (!gameplayRoomCell(store, rooms, u, yStart - 2, slabZ) || !gameplayRoomCell(store, rooms, u, yEnd + 2, slabZ)) valid = false;
                    doorCells.push([u, yStart - 1], [u, yEnd + 1]);
                    for (let y = yStart; y <= yEnd && valid; y++) {
                        if (!store.inBounds(u, y, slabZ + 2) || NO_OVERHANG.has(store.get(u, y, base))) valid = false;
                        if (bs.some(o => u >= o.x0 && u < o.x0 + o.w && y >= o.y0 && y < o.y0 + o.d)) valid = false;
                        for (let z = base + 1; z < store.height; z++) if (store.get(u, y, z) !== AIR) valid = false;
                        bridgeCells.push({ x: u, y, edge: u === w0 ? -1 : 1 });
                    }
                }
            }
            if (!valid || !bridgeCells.length) continue;
            for (const c of bridgeCells) {
                store.set(c.x, c.y, slabZ, MAT.grate);
            }
            const [dx0, dy0] = doorCells[0];
            const [dx1, dy1] = doorCells[1];
            for (const [dx, dy] of [doorCells[0], doorCells[1]]) {
                store.set(dx, dy, slabZ + 1, MAT.door_open);
                store.set(dx, dy, slabZ + 2, MAT.door_open);
                if (hints) { delete hints[`${dx},${dy},${slabZ + 1}`]; delete hints[`${dx},${dy},${slabZ + 2}`]; }
                store.windowOpenings?.delete(`${dx},${dy},${slabZ}`);
            }
            linked.add(a.id); linked.add(b.id);
            out.push({ from: A.id, to: B.id, dir, gap, x: dx0, y: dy0, x2: dx1, y2: dy1, z: slabZ });
            placed = true;
        }
    }
    return out;
}

export function addColonnades(store, layoutBuildings, { hints = null, G = 4 } = {}) {
    const out = [];
    for (const b of layoutBuildings || []) {
        if (b.archetype !== 'colonnade' || (b.storeys ?? 1) < 2 || !b.front) continue;
        const [dx, dy] = SIDE[b.front], base = b.baseZ ?? G, slabZ = base + 3;
        const len = b.front === 'n' || b.front === 's' ? b.w : b.d;
        const wallAt = t => b.front === 'n' ? [b.x0 + t, b.y0] : b.front === 's' ? [b.x0 + t, b.y0 + b.d - 1] : b.front === 'w' ? [b.x0, b.y0 + t] : [b.x0 + b.w - 1, b.y0 + t];
        const free = t => [1, 2].every(k => {
            const [wx, wy] = wallAt(t), x = wx + dx * k, y = wy + dy * k;
            if (!store.inBounds(x, y, slabZ + 2) || NO_OVERHANG.has(store.get(x, y, base)) || !store.isSolid(x, y, base)) return false;
            for (let z = base + 1; z <= slabZ + 2; z++) if (store.get(x, y, z) !== AIR) return false;
            return true;
        });
        let best = null;
        for (let t = 1; t < len - 1; t++) {
            if (!free(t)) continue;
            let e = t; while (e + 1 < len - 1 && free(e + 1)) e++;
            if (!best || e - t > best[1] - best[0]) best = [t, e];
            t = e;
        }
        if (!best || best[1] - best[0] < 4) continue;
        const [t0, t1] = best;
        for (let t = t0; t <= t1; t++) {
            const [wx, wy] = wallAt(t);
            for (const k of [1, 2]) store.set(wx + dx * k, wy + dy * k, slabZ, MAT.concrete);
            if ((t - t0) % 3 === 0 || t === t1) for (let z = base + 1; z < slabZ; z++) store.set(wx + dx * 2, wy + dy * 2, z, MAT.stone);
        }
        const mid = Math.round((t0 + t1) / 2), [dxw, dyw] = wallAt(mid);
        store.set(dxw, dyw, slabZ + 1, MAT.door_open); store.set(dxw, dyw, slabZ + 2, MAT.door_open);
        if (hints) { delete hints[`${dxw},${dyw},${slabZ + 1}`]; delete hints[`${dxw},${dyw},${slabZ + 2}`]; }
        store.windowOpenings?.delete(`${dxw},${dyw},${slabZ}`);
        out.push({ building: b.id, side: b.front, from: wallAt(t0), to: wallAt(t1), z: slabZ, door: [dxw, dyw] });
    }
    return out;
}
