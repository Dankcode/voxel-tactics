import { MAT, AIR, materialById } from '../voxel/Materials.js';
import { WALL_KEYS } from '../voxel/ConnectedShapes.js';
const OPEN_KEYS = new Set(['glass', 'door', 'door_open', 'door_locked']);

export const ATRIUM_PROGRAMS = new Set(['office', 'shop', 'library', 'warehouse', 'clinic', 'police_precinct', 'market', 'grocery', 'hardware', 'diner', 'motel', 'garage']);
const SKIP_ROOMS = new Set(['restroom', 'bathroom', 'utility', 'bedroom', 'stair', 'armory']);
const MIN_SIDE = 5;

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

export const BALCONY_PROGRAMS = new Set(['apartment', 'walkup', 'house', 'duplex', 'tenement', 'motel', 'townhouse']);
const SIDE = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };
const NO_OVERHANG = new Set(['asphalt', 'road_mark', 'water', 'deep_water'].map(k => MAT[k]).filter(v => v != null));
export function addBalconies(store, layoutBuildings, { hints = null, G = 4 } = {}) {
    const out = [];
    for (const b of layoutBuildings || []) {
        if (!BALCONY_PROGRAMS.has(b.program) || (b.storeys ?? 1) < 2 || !b.front) continue;
        const [dx, dy] = SIDE[b.front], slabZ = (b.baseZ ?? G) + 3, along = dx === 0 ? [1, 0] : [0, 1];
        const made = [];
        for (const f of b.facade || []) {
            if (f.storey !== 1 || !['window', 'glazing'].includes(f.kind) || made.length >= 2) continue;
            const wx = b.x0 + f.x, wy = b.y0 + f.y;
            const onFront = b.front === 'n' ? f.y === 0 : b.front === 's' ? f.y === b.d - 1 : b.front === 'w' ? f.x === 0 : f.x === b.w - 1;
            if (!onFront || made.some(m => Math.abs(m[0] - wx) + Math.abs(m[1] - wy) < 4)) continue;
            const cells = [];
            for (const k of [1, 2]) for (const t of [-1, 0, 1]) cells.push({ x: wx + dx * k + along[0] * t, y: wy + dy * k + along[1] * t, row: k, t });
            const ok = cells.every(({ x, y }) => {
                if (!store.inBounds(x, y, slabZ + 2)) return false;
                if (NO_OVERHANG.has(store.get(x, y, b.baseZ ?? G))) return false;
                for (let z = (b.baseZ ?? G) + 1; z <= slabZ + 2; z++) if (store.get(x, y, z) !== AIR) return false;
                return true;
            });
            if (!ok) continue;
            for (const c of cells) {
                store.set(c.x, c.y, slabZ, MAT.concrete);
                if (c.row === 2 || c.t !== 0) { store.set(c.x, c.y, slabZ + 1, MAT.railing); if (hints) hints[`${c.x},${c.y},${slabZ + 1}`] = { railType: 'canal' }; }
            }
            store.set(wx, wy, slabZ + 1, MAT.door_open); store.set(wx, wy, slabZ + 2, MAT.door_open);
            if (hints) { delete hints[`${wx},${wy},${slabZ + 1}`]; delete hints[`${wx},${wy},${slabZ + 2}`]; }
            store.windowOpenings?.delete(`${wx},${wy},${slabZ}`);
            made.push([wx, wy]);
            out.push({ building: b.id, x: wx, y: wy, z: slabZ, side: b.front });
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
