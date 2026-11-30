// Deterministic, generation-derived building callsigns & tactical location descriptions.
// Pure (no DOM, no RNG mutation, no voxel edits): safe for mission builders, battle reports, and client HUD.

export const PROGRAM_LABELS = Object.freeze({
    office: 'Office',
    warehouse: 'Warehouse',
    shop: 'Shop',
    diner: 'Diner',
    house: 'House',
    apartment: 'Apartments',
    garage: 'Garage',
    motel: 'Motel',
    bar: 'Tavern',
    duplex: 'Duplex',
    walkup: 'Walk-Up',
    trailer: 'Trailer',
    corner_store: 'Corner Store',
    laundromat: 'Laundromat',
    lockup: 'Lockup',
    clinic: 'Clinic',
    library: 'Library',
    fire_station: 'Firehouse',
    police_precinct: 'Precinct',
    pharmacy: 'Pharmacy',
    bunker: 'Bunker',
    tower: 'Tower',
    station: 'Station',
    townhouse: 'Townhouse',
    bungalow: 'Bungalow'
});

const TRADE_LABELS = Object.freeze({
    grocery: 'Grocery',
    hardware: 'Hardware',
    market: 'Market',
    packing: 'Packing Depot',
    cold_storage: 'Cold Storage',
    dispatch: 'Dispatch',
    barroom: 'Tavern',
    laundry: 'Laundromat',
    ward: 'Clinic',
    reading: 'Library',
    armory: 'Armory',
    convenience: 'Corner Store'
});

const GENERIC_NAME = /^(b\d+|objective|building[-_\s]?\d*|struct[-_\s]?\d*)$/i;
const FLOOR_ORDINAL = ['1st floor', '2nd floor', '3rd floor', '4th floor'];

function letterCode(i) {
    const a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    if (i < a.length) return a[i];
    return a[i % a.length] + (Math.floor(i / a.length) + 1);
}

function baseLabel(b) {
    if (b.realName && String(b.realName).trim()) return String(b.realName).trim();
    if (b.name && String(b.name).trim() && !GENERIC_NAME.test(String(b.name).trim())) {
        return String(b.name).trim();
    }
    const groundRooms = (b.rooms || []).filter(r => (r.storey ?? 0) === 0);
    for (const r of groundRooms) {
        if (TRADE_LABELS[r.kind]) return TRADE_LABELS[r.kind];
    }
    const prog = b.program || b.role;
    if (prog && PROGRAM_LABELS[prog]) return PROGRAM_LABELS[prog];
    if (prog) return String(prog).replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    return 'Structure';
}

/**
 * Deterministically assign `.tag` and `.tagCode` onto every building record in `mission.buildings`.
 * Idempotent and read-only on voxel/RNG state so deterministic map hashes remain unchanged.
 */
export function tagMissionBuildings(mission) {
    const list = mission?.buildings;
    if (!Array.isArray(list) || !list.length) return [];
    const byId = new Map(list.map(b => [b.id, b]));
    const wings = [];
    const mains = [];
    for (const b of list) {
        const parentId = typeof b.wing === 'string' ? b.wing : typeof b.wingOf === 'string' ? b.wingOf : null;
        if (parentId && byId.has(parentId) && parentId !== b.id) wings.push([b, byId.get(parentId)]);
        else mains.push(b);
    }

    mains.sort((a, c) =>
        ((c.objective ? 1 : 0) - (a.objective ? 1 : 0))
        || ((a.y0 ?? 0) - (c.y0 ?? 0))
        || ((a.x0 ?? 0) - (c.x0 ?? 0))
        || String(a.id || '').localeCompare(String(c.id || ''))
    );

    const usedTags = new Set();
    const reserveUnique = candidate => {
        let out = candidate, n = 2;
        while (usedTags.has(out)) { out = `${candidate} #${n++}`; }
        usedTags.add(out);
        return out;
    };

    mains.forEach((b, i) => {
        const label = baseLabel(b);
        const code = letterCode(i);
        b.tagCode = b.objective ? 'OBJ' : code;
        const raw = b.objective ? `${label} [OBJ]` : `${label} ${code}`;
        b.tag = reserveUnique(raw);
    });

    for (const [w, parent] of wings) {
        w.tagCode = `${parent.tagCode || 'B'}-W`;
        w.tag = reserveUnique(`${parent.tag} Wing`);
    }

    return list;
}

export function buildingCenter(mission, b, storey = 0) {
    const base = b.baseZ ?? b.rooms?.[0]?.floorZ ?? (mission?.meta?.streetDatum ?? 1);
    const clamped = Math.max(0, Math.min(b.storeys || 1, storey));
    return {
        x: Math.floor((b.x0 ?? 0) + (b.w ?? 1) / 2),
        y: Math.floor((b.y0 ?? 0) + (b.d ?? 1) / 2),
        z: clamped >= (b.storeys || 1) ? (b.top ?? base + (b.storeys || 1) * 3) : base + clamped * 3
    };
}

export function buildingDirectory(mission) {
    return tagMissionBuildings(mission).map(b => ({
        id: b.id,
        tag: b.tag,
        tagCode: b.tagCode,
        program: b.program || b.role || 'structure',
        storeys: b.storeys || 1,
        objective: !!b.objective,
        focus: buildingCenter(mission, b, b.objective ? Math.max(0, (b.storeys || 1) - 1) : 0)
    }));
}

export function buildingAt(mission, x, y) {
    const bx = Math.floor(x), by = Math.floor(y);
    for (const b of mission?.buildings || []) {
        if (bx >= b.x0 && bx < b.x0 + b.w && by >= b.y0 && by < b.y0 + b.d) return b;
    }
    return null;
}

export function nearestBuilding(mission, x, y, maxDist = 5) {
    const bx = Math.floor(x), by = Math.floor(y);
    let best = null, bd = maxDist;
    for (const b of mission?.buildings || []) {
        const dx = Math.max(b.x0 - bx, 0, bx - (b.x0 + b.w - 1));
        const dy = Math.max(b.y0 - by, 0, by - (b.y0 + b.d - 1));
        const d = Math.hypot(dx, dy);
        if (d <= bd) { bd = d; best = b; }
    }
    return best;
}

export function floorLabelFor(mission, building, z) {
    const base = building?.baseZ ?? building?.rooms?.[0]?.floorZ ?? (mission?.meta?.streetDatum ?? 1);
    const storeys = building?.storeys || 1;
    const top = building?.top ?? base + storeys * 3;
    if (z >= top) return { name: 'roof', storey: storeys, onRoof: true };
    const storey = Math.max(0, Math.floor((z - base) / 3));
    return {
        name: FLOOR_ORDINAL[storey] || `${storey + 1}th floor`,
        storey,
        onRoof: false
    };
}

function sectorLabel(mission, x, y) {
    const W = mission?.store?.width || 48, D = mission?.store?.depth || 48;
    const rx = x / Math.max(1, W), ry = y / Math.max(1, D);
    const ns = ry < 0.34 ? 'North' : ry > 0.66 ? 'South' : '';
    const ew = rx < 0.34 ? 'West' : rx > 0.66 ? 'East' : '';
    if (ns && ew) return `${ns}-${ew} Sector`;
    if (ns || ew) return `${ns || ew} Sector`;
    return 'Central Sector';
}

const COMPASS_8 = ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'];
const COMPASS_VEC = Object.freeze({
    east: [1, 0],
    southeast: [Math.SQRT1_2, Math.SQRT1_2],
    south: [0, 1],
    southwest: [-Math.SQRT1_2, Math.SQRT1_2],
    west: [-1, 0],
    northwest: [-Math.SQRT1_2, -Math.SQRT1_2],
    north: [0, -1],
    northeast: [Math.SQRT1_2, -Math.SQRT1_2]
});

function hashCoord(x, y, z, salt = 0) {
    let h = (Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(z | 0, 83492791) ^ Math.imul(salt | 0, 2654435761)) >>> 0;
    h ^= h >>> 16;
    h = Math.imul(h, 0x7feb352d) >>> 0;
    h ^= h >>> 15;
    return h >>> 0;
}

/**
 * Compute a deterministic rough search-zone center for an outdoor/underground estimated location,
 * guaranteed to stay offset from `(pos.x, pos.y)` so clicking never pinpoints a hidden unit.
 */
export function roughAreaCenter(mission, pos, { minOffset = 3, grid = 6, salt = 0 } = {}) {
    const W = Math.max(4, mission?.store?.width || 48);
    const D = Math.max(4, mission?.store?.depth || 48);
    const streetDatum = mission?.meta?.streetDatum ?? 1;
    const px = Math.floor(pos?.x ?? 0);
    const py = Math.floor(pos?.y ?? 0);
    const pz = Math.floor(pos?.z ?? streetDatum);

    const minC = W >= 6 ? 2 : 1, maxX = Math.max(minC, W - (W >= 6 ? 3 : 2));
    const minCY = D >= 6 ? 2 : 1, maxY = Math.max(minCY, D - (D >= 6 ? 3 : 2));
    let fx = Math.max(minC, Math.min(maxX, Math.floor(px / grid) * grid + Math.floor(grid / 2)));
    let fy = Math.max(minCY, Math.min(maxY, Math.floor(py / grid) * grid + Math.floor(grid / 2)));

    if (Math.hypot(fx - px, fy - py) < minOffset) {
        const h = hashCoord(px, py, pz, salt);
        const start = h % COMPASS_8.length;
        const r = minOffset + (hashCoord(px, py, pz, salt + 7) % 2);
        let best = { x: fx, y: fy, d: Math.hypot(fx - px, fy - py) };
        for (let i = 0; i < COMPASS_8.length; i++) {
            const [vx, vy] = COMPASS_VEC[COMPASS_8[(start + i) % COMPASS_8.length]];
            const cx = Math.max(1, Math.min(W - 2, Math.round(px + vx * r)));
            const cy = Math.max(1, Math.min(D - 2, Math.round(py + vy * r)));
            const d = Math.hypot(cx - px, cy - py);
            if (d >= minOffset) { fx = cx; fy = cy; best = null; break; }
            if (d > best.d) best = { x: cx, y: cy, d };
        }
        if (best) { fx = best.x; fy = best.y; }
    }
    return { x: fx, y: fy, z: pz, estimated: true, lastSeen: false, radius: 4 };
}

function isPlausibleLastSeen(mission, pos, lastSeen, victim = null) {
    if (!lastSeen || !Number.isFinite(lastSeen.x) || !Number.isFinite(lastSeen.y)) return false;
    const bPos = buildingAt(mission, pos.x, pos.y);
    const bSeen = buildingAt(mission, lastSeen.x, lastSeen.y);
    if (bPos && bSeen && bPos.id === bSeen.id) return true;
    if (Math.hypot(lastSeen.x - pos.x, lastSeen.y - pos.y) > 12) return false;
    if (victim) {
        const v1x = pos.x - victim.x, v1y = pos.y - victim.y;
        const v2x = lastSeen.x - victim.x, v2y = lastSeen.y - victim.y;
        const l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
        if (l1 > 0.5 && l2 > 0.5 && ((v1x * v2x + v1y * v2y) / (l1 * l2)) < 0.45) return false;
    }
    return true;
}

/**
 * Resolve a world cell `{ x, y, z }` into a tagged building + floor phrase & camera focus target.
 * When `estimated: true`, resolves either a plausible `lastSeen` location or a coarse area center
 * (building floor center indoors, or an offset rough sector outdoors/underground) — never the exact hidden cell.
 */
export function describeLocation(mission, pos, { estimated = false, lastSeen = null } = {}) {
    tagMissionBuildings(mission);
    const px = Math.floor(pos?.x ?? 0);
    const py = Math.floor(pos?.y ?? 0);
    const streetDatum = mission?.meta?.streetDatum ?? 1;
    const pz = Math.floor(pos?.z ?? streetDatum);

    if (estimated && isPlausibleLastSeen(mission, { x: px, y: py, z: pz }, lastSeen)) {
        const sx = Math.floor(lastSeen.x), sy = Math.floor(lastSeen.y), sz = Math.floor(lastSeen.z ?? streetDatum);
        const seenLoc = describeLocation(mission, { x: sx, y: sy, z: sz }, { estimated: false });
        return {
            ...seenLoc,
            focus: { x: sx, y: sy, z: sz, estimated: true, lastSeen: true, radius: 1.4 },
            estimated: true,
            lastSeen: true
        };
    }

    const b = buildingAt(mission, px, py);
    if (b) {
        const fl = floorLabelFor(mission, b, pz);
        const focus = estimated
            ? buildingCenter(mission, b, fl.storey)
            : { x: px, y: py, z: pz, estimated: false };
        focus.estimated = !!estimated;
        focus.lastSeen = false;
        if (estimated) focus.radius = Math.max(3, Math.round(Math.max(b.w ?? 4, b.d ?? 4) * 0.45));
        const phrase = fl.onRoof ? `roof of ${b.tag}` : `${fl.name} of ${b.tag}`;
        return {
            tag: b.tag,
            tagCode: b.tagCode,
            buildingId: b.id,
            insideBuilding: true,
            floorName: fl.name,
            storey: fl.storey,
            onRoof: fl.onRoof,
            phrase,
            locationPreposition: fl.onRoof ? 'on the roof of' : `on the ${fl.name} of`,
            focus,
            estimated: !!estimated,
            lastSeen: false
        };
    }

    const isUnderground = pz < streetDatum && (pz <= 1 || !!mission?.meta?.underground?.cells?.some(c => c.x === px && c.y === py));
    if (isUnderground) {
        const focus = estimated
            ? roughAreaCenter(mission, { x: px, y: py, z: pz }, { minOffset: 3, grid: 6, salt: 11 })
            : { x: px, y: py, z: pz, estimated: false, lastSeen: false };
        return {
            tag: 'Underground',
            tagCode: 'UG',
            buildingId: null,
            insideBuilding: false,
            floorName: 'underground',
            storey: -1,
            onRoof: false,
            phrase: 'Underground Tunnel',
            locationPreposition: 'in',
            focus,
            estimated: !!estimated,
            lastSeen: false
        };
    }

    const near = nearestBuilding(mission, px, py, 5);
    if (near) {
        const focus = estimated
            ? roughAreaCenter(mission, { x: px, y: py, z: streetDatum }, { minOffset: 3, grid: 6, salt: 23 })
            : { x: px, y: py, z: pz, estimated: false, lastSeen: false };
        return {
            tag: near.tag,
            tagCode: near.tagCode,
            buildingId: near.id,
            insideBuilding: false,
            floorName: 'street',
            storey: 0,
            onRoof: false,
            phrase: `street outside ${near.tag}`,
            locationPreposition: 'outside',
            focus,
            estimated: !!estimated,
            lastSeen: false
        };
    }

    const sector = sectorLabel(mission, px, py);
    const focus = estimated
        ? roughAreaCenter(mission, { x: px, y: py, z: streetDatum }, { minOffset: 3, grid: 6, salt: 37 })
        : { x: px, y: py, z: pz, estimated: false, lastSeen: false };
    return {
        tag: sector,
        tagCode: 'SEC',
        buildingId: null,
        insideBuilding: false,
        floorName: 'street',
        storey: 0,
        onRoof: false,
        phrase: sector,
        locationPreposition: 'in',
        focus,
        estimated: !!estimated,
        lastSeen: false
    };
}

/** Compute 8-way compass direction from `from` toward `to` (-y = north, +x = east). */
export function compassDirection(from, to) {
    const dx = (to?.x ?? 0) - (from?.x ?? 0);
    const dy = (to?.y ?? 0) - (from?.y ?? 0);
    if (Math.hypot(dx, dy) < 1e-4) return 'nearby';
    const ang = Math.atan2(dy, dx);
    const idx = ((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8;
    return COMPASS_8[idx];
}

/**
 * Resolve incoming attack direction + estimated origin for hits from an unknown/hidden source.
 * Uses a plausible `lastSeen` location if one exists; otherwise focuses the building floor center
 * indoors or projects a rough quantized compass estimate outdoors (never leaking exact unseen tiles).
 */
export function describeIncomingDirection(mission, victim, attacker, { lastSeen = null } = {}) {
    const direction = compassDirection(victim, attacker);
    const streetDatum = mission?.meta?.streetDatum ?? 1;
    if (isPlausibleLastSeen(mission, attacker, lastSeen, victim)) {
        const sx = Math.floor(lastSeen.x), sy = Math.floor(lastSeen.y), sz = Math.floor(lastSeen.z ?? streetDatum);
        const seenLoc = describeLocation(mission, { x: sx, y: sy, z: sz }, { estimated: false });
        return {
            ...seenLoc,
            direction,
            focus: { x: sx, y: sy, z: sz, estimated: true, lastSeen: true, radius: 1.4 },
            estimated: true,
            lastSeen: true,
            phrase: `${direction} (${seenLoc.phrase})`
        };
    }

    const loc = describeLocation(mission, attacker, { estimated: true });
    let focus = loc.focus;
    if (!loc.insideBuilding && direction !== 'nearby') {
        const W = Math.max(4, mission?.store?.width ?? 64), D = Math.max(4, mission?.store?.depth ?? 64);
        const vx0 = victim?.x ?? 0, vy0 = victim?.y ?? 0;
        const ax = attacker?.x ?? 0, ay = attacker?.y ?? 0;
        const [vx, vy] = COMPASS_VEC[direction];
        const trueDist = Math.hypot(ax - vx0, ay - vy0);
        const estDist = Math.max(4, Math.min(12, Math.round(trueDist * 0.55)));
        const clamp = (cx, cy) => [Math.max(1, Math.min(W - 2, cx)), Math.max(1, Math.min(D - 2, cy))];

        let [fx, fy] = clamp(Math.round(vx0 + vx * estDist), Math.round(vy0 + vy * estDist));
        if (Math.hypot(fx - ax, fy - ay) < 3) {
            const trials = [
                [-3, estDist], [3, estDist],
                [0, Math.max(2, estDist - 3)], [0, estDist + 4],
                [-4, Math.max(3, Math.round(trueDist * 0.5))], [4, Math.max(3, Math.round(trueDist * 0.5))]
            ];
            let best = { x: fx, y: fy, d: Math.hypot(fx - ax, fy - ay) };
            for (const [perp, fwd] of trials) {
                const [cx, cy] = clamp(Math.round(vx0 + vx * fwd - vy * perp), Math.round(vy0 + vy * fwd + vx * perp));
                if ((cx - vx0) * vx + (cy - vy0) * vy <= 0) continue;
                const d = Math.hypot(cx - ax, cy - ay);
                if (d >= 3) { fx = cx; fy = cy; best = null; break; }
                if (d > best.d) best = { x: cx, y: cy, d };
            }
            if (best) { fx = best.x; fy = best.y; }
        }
        focus = {
            x: fx,
            y: fy,
            z: Math.floor(victim?.z ?? streetDatum),
            estimated: true,
            lastSeen: false,
            radius: 4.5
        };
    }
    return {
        ...loc,
        direction,
        focus,
        estimated: true,
        lastSeen: false,
        phrase: `${direction} (${loc.phrase})`
    };
}
