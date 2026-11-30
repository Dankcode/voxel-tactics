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

/**
 * Resolve a world cell `{ x, y, z }` into a tagged building + floor phrase & camera focus target.
 * When `estimated: true` inside a building, focuses the building floor center instead of leaking exact hidden tiles.
 */
export function describeLocation(mission, pos, { estimated = false } = {}) {
    tagMissionBuildings(mission);
    const px = Math.floor(pos?.x ?? 0);
    const py = Math.floor(pos?.y ?? 0);
    const streetDatum = mission?.meta?.streetDatum ?? 1;
    const pz = Math.floor(pos?.z ?? streetDatum);

    const b = buildingAt(mission, px, py);
    if (b) {
        const fl = floorLabelFor(mission, b, pz);
        const focus = estimated
            ? buildingCenter(mission, b, fl.storey)
            : { x: px, y: py, z: pz, estimated: false };
        focus.estimated = !!estimated;
        const phrase = fl.onRoof ? `roof of ${b.tag}` : `${fl.name} of ${b.tag}`;
        return {
            tag: b.tag,
            tagCode: b.tagCode,
            buildingId: b.id,
            floorName: fl.name,
            storey: fl.storey,
            onRoof: fl.onRoof,
            phrase,
            locationPreposition: fl.onRoof ? 'on the roof of' : `on the ${fl.name} of`,
            focus,
            estimated: !!estimated
        };
    }

    const isUnderground = pz < streetDatum && (pz <= 1 || !!mission?.meta?.underground?.cells?.some(c => c.x === px && c.y === py));
    if (isUnderground) {
        return {
            tag: 'Underground',
            tagCode: 'UG',
            buildingId: null,
            floorName: 'underground',
            storey: -1,
            onRoof: false,
            phrase: 'Underground Tunnel',
            locationPreposition: 'in',
            focus: { x: px, y: py, z: pz, estimated: !!estimated },
            estimated: !!estimated
        };
    }

    const near = nearestBuilding(mission, px, py, 5);
    if (near) {
        return {
            tag: near.tag,
            tagCode: near.tagCode,
            buildingId: near.id,
            floorName: 'street',
            storey: 0,
            onRoof: false,
            phrase: `street outside ${near.tag}`,
            locationPreposition: 'outside',
            focus: { x: px, y: py, z: pz, estimated: !!estimated },
            estimated: !!estimated
        };
    }

    const sector = sectorLabel(mission, px, py);
    return {
        tag: sector,
        tagCode: 'SEC',
        buildingId: null,
        floorName: 'street',
        storey: 0,
        onRoof: false,
        phrase: sector,
        locationPreposition: 'in',
        focus: { x: px, y: py, z: pz, estimated: !!estimated },
        estimated: !!estimated
    };
}

const COMPASS_8 = ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'];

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
 * Never reveals the exact unseen outdoor tile: indoors focuses the building floor center; outdoors
 * projects an estimated point partway along the incoming compass bearing from the victim.
 */
export function describeIncomingDirection(mission, victim, attacker) {
    const direction = compassDirection(victim, attacker);
    const loc = describeLocation(mission, attacker, { estimated: true });
    let focus = loc.focus;
    if (!loc.buildingId && direction !== 'nearby') {
        const dx = (attacker?.x ?? 0) - (victim?.x ?? 0);
        const dy = (attacker?.y ?? 0) - (victim?.y ?? 0);
        const d = Math.hypot(dx, dy) || 1;
        const estDist = Math.min(Math.max(4, d * 0.72), Math.max(4, d - 1.5));
        const W = mission?.store?.width ?? 64, D = mission?.store?.depth ?? 64;
        focus = {
            x: Math.max(1, Math.min(W - 2, Math.round((victim?.x ?? 0) + (dx / d) * estDist))),
            y: Math.max(1, Math.min(D - 2, Math.round((victim?.y ?? 0) + (dy / d) * estDist))),
            z: Math.floor(attacker?.z ?? victim?.z ?? (mission?.meta?.streetDatum ?? 1)),
            estimated: true
        };
    }
    return {
        ...loc,
        direction,
        focus,
        estimated: true,
        phrase: `${direction} (${loc.phrase})`
    };
}
