import { MAT, materialById } from '../voxel/Materials.js';

export const FORMULA_VERSION = 4;

export const FORMULA = Object.freeze({
    F1: { name: 'Flow first', text: 'Plan the insertion → objective main line and 1–2 flanks before parcels; place parcels by distance to these lines.' },
    F2: { name: 'Playable band', text: 'Playable lots are those within `band` cells of a play line; the rest is the closed-off world ring.', band: 9 },
    F3: { name: 'Storeys', text: 'Objective/HQ buildings have 3–4 floors; every other building has at most 2. Basements do not count.', objective: [3, 4], other: [1, 2] },
    F4: { name: 'Big parcels & galleries', text: 'Fewer, larger buildings with perimeter stair cores, interior atrium galleries overlooking lower floors, and accessible exterior balconies.' },
    F5: { name: 'Multi-access play spaces', text: 'Large buildings feature balconies, extension terraces, and exterior catwalks reachable via interior doors and exterior steel stairs.' },
    F6: { name: 'Openings', text: 'One opening cell holds one thing: a door, a window or nothing. Windows face out of their own wall.' },
    F7: { name: 'Edges', text: 'Every drop of 2+ voxels from a walkable deck has a continuous railing, wall or parapet, except at stairs, ladders and doors.' },
    F8: { name: 'Roads first', text: 'Roads and driveways are final before vehicles; every parked vehicle can drive out to a road. Wrecks are exempt.' },
    F9: { name: 'Enclosures', text: 'Fences, chain-link, hedges and low walls are whole runs closing a side or a lot, joined by corners, with one gate per side.' },
    F10: { name: 'Real proportions', text: 'Props use real-world sizes converted to cells (car 4 × 2, bench 2 × 1).' },
    F11: { name: 'Closed world', text: 'The playable edge is closed by story props (roadblock, wreck, rubble, cordon); never a bare map edge.' },
    F12: { name: 'Interior-only maps', text: 'Ceilings never block the camera; no windows to the outside.' }
});

export const WRECKS = new Set(['abandoned_car', 'wreck']);
export const VEHICLES = new Set(['car', 'truck', 'bus', 'abandoned_car', 'semitrailer', 'eighteen_wheeler']);
const ROAD = new Set([MAT.asphalt, MAT.road_mark].filter(v => v != null));
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function storeyRange(kind, objective = false) {
    return objective ? FORMULA.F3.objective : FORMULA.F3.other;
}
export function clampStoreys([lo, hi], objective = false) {
    const [a, b] = storeyRange(null, objective);
    return [Math.max(a, Math.min(b, lo)), Math.max(a, Math.min(b, hi))];
}
export function auditStoreys(buildings = [], objectiveId = null) {
    const out = [];
    for (const b of buildings) {
        const obj = !!(b.objective || (objectiveId && b.id === objectiveId));
        const [lo, hi] = storeyRange(null, obj);
        if (b.storeys < lo || b.storeys > hi) out.push({ rule: 'F3', id: b.id, storeys: b.storeys, allowed: [lo, hi] });
    }
    return out;
}

function vehicleHints(hints) {
    const out = [];
    for (const [key, h] of Object.entries(hints || {})) if (h && VEHICLES.has(h.piece) && h.cells) out.push({ key, hint: h });
    return out;
}
export function canDriveOut(store, hint, others = new Set()) {
    const cells = hint.cells.map(c => c.split(',').map(Number));
    const gz = Math.min(...cells.map(c => c[2])) - 1;
    const own = new Set(cells.map(([x, y]) => `${x},${y}`));
    const seen = new Set(own), q = cells.map(([x, y]) => [x, y]);
    const W = store.width, D = store.depth;
    for (let i = 0; i < q.length; i++) {
        const [x, y] = q[i];
        for (const [dx, dy] of N4) {
            const nx = x + dx, ny = y + dy, k = `${nx},${ny}`;
            if (nx < 0 || ny < 0 || nx >= W || ny >= D) return true;
            if (seen.has(k) || others.has(k)) continue;
            if (!ROAD.has(store.get(nx, ny, gz))) continue;
            if (store.isSolid(nx, ny, gz + 1) || store.isSolid(nx, ny, gz + 2)) continue;
            seen.add(k); q.push([nx, ny]);
        }
    }
    return false;
}
export function auditVehicleAccess(store, hints) {
    const all = vehicleHints(hints), out = [];
    for (const v of all) {
        if (WRECKS.has(v.hint.piece)) continue;
        const others = new Set(all.filter(o => o !== v).flatMap(o => o.hint.cells.map(c => c.split(',').slice(0, 2).join(','))));
        if (!canDriveOut(store, v.hint, others)) out.push({ rule: 'F8', piece: v.hint.piece, at: v.key });
    }
    return out;
}
export function enforceVehicleAccess(store, hints) {
    const bad = auditVehicleAccess(store, hints);
    for (const b of bad) {
        const h = hints[b.at];
        if (h.piece === 'car') h.piece = 'abandoned_car';
        h.wrecked = true;
        h.tint = [0.27, 0.25, 0.22];
    }
    return bad;
}

const ENCLOSURE_MATS = ['privacy_fence', 'chainlink', 'hedge'].map(k => MAT[k]).filter(v => v != null);
export function auditEnclosures(store, { minRun = 4 } = {}) {
    const W = store.width, D = store.depth, cells = new Map();
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) for (let z = 0; z < store.height; z++) {
        const id = store.get(x, y, z);
        if (ENCLOSURE_MATS.includes(id)) { cells.set(`${x},${y}`, id); break; }
    }
    const seen = new Set(), runs = [];
    for (const [k, id] of cells) {
        if (seen.has(k)) continue;
        const q = [k]; seen.add(k);
        for (let i = 0; i < q.length; i++) {
            const [x, y] = q[i].split(',').map(Number);
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                const n = `${x + dx},${y + dy}`;
                if (cells.get(n) === id && !seen.has(n)) { seen.add(n); q.push(n); }
            }
        }
        runs.push({ material: materialById(id).key, cells: q.length, at: q[0] });
    }
    return { runs, short: runs.filter(r => r.cells < minRun).map(r => ({ rule: 'F9', ...r })) };
}

const GUARD = new Set(['railing', 'ladder', 'stair', 'glass_railing', 'parapet', 'glass'].map(k => MAT[k]).filter(v => v != null));
export function auditRailings(store, { minDrop = 2, minZ = null, ignore = () => false } = {}) {
    const W = store.width, D = store.depth, H = store.height, out = [];
    const top = (x, y, below) => { for (let z = below; z >= 0; z--) if (store.isSolid(x, y, z)) return z; return -1; };
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) for (let z = (minZ ?? 1); z < H - 2; z++) {
        if (OWN_GUARD.has(store.get(x, y, z))) continue;
        const m = store.material(x, y, z);
        if (!m.solid || !m.walkable || store.isSolid(x, y, z + 1) || store.isSolid(x, y, z + 2)) continue;
        if (ignore(x, y, z)) continue;
        for (const [dx, dy] of N4) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= W || ny >= D) continue;
            if (store.isSolid(nx, ny, z) || store.isSolid(nx, ny, z + 1)) continue;
            const drop = z - top(nx, ny, z);
            if (drop < minDrop) continue;
            const guard = GUARD.has(store.get(x, y, z + 1)) || GUARD.has(store.get(nx, ny, z + 1)) || GUARD.has(store.get(nx, ny, z));
            if (!guard) out.push({ rule: 'F7', x, y, z, dir: [dx, dy], drop });
        }
    }
    return out;
}

export function auditBand(layout) {
    const lots = layout?.plot?.lots || [];
    const ring = lots.filter(l => l.ring).length, total = lots.filter(l => !l.void).length;
    return { ring, total, playableShare: total ? (total - ring) / total : 1 };
}

export function auditMap({ mission, layout }) {
    const store = mission.store, hints = mission.visual?.hints || store.hints || {};
    return {
        version: FORMULA_VERSION,
        storeys: auditStoreys(layout?.buildings || mission.buildings || [], layout?.objectiveBuilding || null),
        vehicles: auditVehicleAccess(store, hints),
        enclosures: auditEnclosures(store).short,
        band: auditBand(layout)
    };
}

const OWN_GUARD = new Set(['grate', 'steel_stair'].map(k => MAT[k]).filter(v => v != null));
const ACCESS = new Set(['door', 'door_open', 'door_locked', 'ladder', 'stairs_wood', 'stairs_stone', 'steel_stair'].map(k => MAT[k]).filter(v => v != null));
function walkableAt(store, x, y, z) {
    if (!store.inBounds(x, y, z + 2)) return false;
    const m = store.material(x, y, z);
    return m.solid && m.walkable !== false && !store.isSolid(x, y, z + 1) && !store.isSolid(x, y, z + 2) && store.get(x, y, z + 1) !== MAT.railing;
}
function staysConnected(store, x, y, z, r = 4) {
    const nbs = N4.map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => walkableAt(store, a, b, z));
    if (nbs.length <= 1) return nbs.length === 1;
    const seen = new Set([`${nbs[0][0]},${nbs[0][1]}`]), q = [nbs[0]];
    for (let i = 0; i < q.length; i++) {
        const [a, b] = q[i];
        for (const [dx, dy] of N4) {
            const nx = a + dx, ny = b + dy, k = `${nx},${ny}`;
            if ((nx === x && ny === y) || seen.has(k) || Math.abs(nx - x) > r || Math.abs(ny - y) > r || !walkableAt(store, nx, ny, z)) continue;
            seen.add(k); q.push([nx, ny]);
        }
    }
    return nbs.every(([a, b]) => seen.has(`${a},${b}`));
}
export function guardDrops(store, { minZ = 1, hints = null, keepOpen = [], decor = null } = {}) {
    const placed = [], skipped = [];
    const open = new Set(keepOpen.map(([x, y]) => `${x},${y}`));
    for (const e of auditRailings(store, { minZ })) {
        const { x, y, z } = e;
        if (open.has(`${x + e.dir[0]},${y + e.dir[1]}`) || open.has(`${x},${y}`)) { skipped.push(e); continue; }
        if (store.get(x, y, z + 1) === MAT.railing) continue;
        if (OWN_GUARD.has(store.get(x, y, z))) { skipped.push(e); continue; }
        const nearAccess = [[0, 0], ...N4].some(([dx, dy]) => [z, z + 1, z + 2, z - 1].some(zz => ACCESS.has(store.get(x + dx, y + dy, zz))));
        const [dx, dy] = e.dir;
        const atFlight = hints?.[`${x+dx},${y+dy},${z-1}`]?.stairTop === z || hints?.[`${x+dx},${y+dy},${z-2}`]?.stairTop === z;
        if (decor && atFlight && store.get(x,y,z+1) === MAT.air) {
            decor.push({kind:'escape_rail', x, y, z:z+1, yaw:Math.atan2(dx,dy)});
            placed.push(e);
            continue;
        }
        if (nearAccess || !staysConnected(store, x, y, z)) { skipped.push(e); continue; }
        store.set(x, y, z + 1, MAT.railing);
        if (hints) hints[`${x},${y},${z + 1}`] = { railType: 'industrial' };
        placed.push(e);
    }
    return { placed: placed.length, skipped: skipped.length };
}
