// Parcel-integrated multi-level connecting corridors & highrise skywalks across facing multi-storey buildings.
// Produces enclosed glass-walled skybridges (2nd floor, z = baseZ + 3) and railed open truss skywalks
// (3rd floor, z = baseZ + 6) for highrise_corridors, highrise_plaza, and downtown operations.
import { MAT, AIR } from '../voxel/Materials.js';
import { STOREY } from '../mission/modern/ModernBuilder.js';

const CLEARABLE = new Set([
    MAT.door, MAT.door_open, MAT.glass, MAT.brick, MAT.stucco, MAT.concrete_wall,
    MAT.siding, MAT.plaster, MAT.cabinet, MAT.shelving, MAT.desk, MAT.sofa,
    MAT.appliance, MAT.furniture, MAT.shelf, MAT.bed
]);

const hasStairOrLocked = (s, x, y, z) => {
    const v = s.get(x, y, z + 1);
    return v === MAT.door_locked || [MAT.stairs_wood, MAT.stairs_stone, MAT.steel_stair].includes(v);
};

const isClosedRoom = (m, s, x, y, z) => {
    const rid = s.roomAt(x, y, z + 1);
    if (rid < 0) return false;
    const room = m.ctx.rooms.find(r => r.id === rid);
    return !!room && room.gameplay === false;
};

/** Try placing a connecting corridor or skywalk between buildings `a` and `b` at floor `storeyIdx` (1 -> +3, 2 -> +6). */
function tryCorridorBridge(m, a, b, { axis, lo, hi, span, storeyIdx, enclosed }) {
    const s = m.store;
    const G = m.G;
    const baseZ = a.baseZ ?? G;
    const z = baseZ + STOREY * storeyIdx;
    if (z + (enclosed ? 3 : 2) >= s.height) return null;

    // Choose center `c` within overlapping facade span [lo, hi], testing middle then nudged offsets.
    const mid = Math.floor((lo + hi) / 2);
    const spanLen = hi - lo + 1;
    const offsets = enclosed && spanLen >= 5 ? [-2, -1, 0, 1, 2] : [-1, 0, 1];
    const halfW = offsets.length === 5 ? 2 : 1;
    const walkOffsets = offsets.length === 5 ? [-1, 0, 1] : [0];
    if (spanLen < offsets.length) return null;

    const cands = [mid, mid - 1, mid + 1, mid - 2, mid + 2].filter(c => c - halfW >= lo && c + halfW <= hi);
    for (const c of cands) {
        const at = (t, w) => (axis === 'y' ? [c + w, t] : [t, c + w]);
        // 1. Span across the street/courtyard must be completely clear of solids/other bridges/overpasses.
        let clearSpan = true;
        const maxH = enclosed ? 3 : 2;
        for (let t = span[0]; t <= span[1] && clearSpan; t++) {
            for (const w of offsets) {
                const [x, y] = at(t, w);
                if (!s.inBounds(x, y, z + maxH) || s.isSolid(x, y, z)) { clearSpan = false; break; }
                for (let h = 0; h <= maxH; h++) {
                    if (s.get(x, y, z + h) !== AIR) { clearSpan = false; break; }
                }
            }
        }
        if (!clearSpan) continue;

        // 2. Facade walls and landings inside both towers must be solid floor and not sealed/stair/locked rooms.
        const facades = [[span[0] - 1, span[0] - 2], [span[1] + 1, span[1] + 2]];
        let landingsOk = true;
        for (const [wallT, inT] of facades) {
            for (const w of walkOffsets) {
                const [wx, wy] = at(wallT, w);
                const [ix, iy] = at(inT, w);
                if (!s.isSolid(wx, wy, z) || !s.isSolid(ix, iy, z)) { landingsOk = false; break; }
                if (hasStairOrLocked(s, wx, wy, z) || hasStairOrLocked(s, ix, iy, z)) { landingsOk = false; break; }
                if (isClosedRoom(m, s, ix, iy, z)) { landingsOk = false; break; }
                for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                    if (isClosedRoom(m, s, ix + dx, iy + dy, z)) { landingsOk = false; break; }
                }
            }
            if (!landingsOk) break;
        }
        if (!landingsOk) continue;

        // 3. Build the corridor / skywalk structure.
        const id = `corridor-${storeyIdx}-${a.id}-${b.id}`;
        const walkCells = [];
        const spanMid = Math.floor((span[0] + span[1]) / 2);

        for (let t = span[0]; t <= span[1]; t++) {
            for (const w of offsets) {
                const [x, y] = at(t, w);
                s.squareCorners.add(`${x},${y}`);
                if (enclosed) {
                    s.set(x, y, z, MAT.concrete);
                    if (Math.abs(w) === halfW) {
                        const pillar = (t - span[0]) % 3 === 0 || t === span[1];
                        s.set(x, y, z + 1, MAT.concrete_wall);
                        s.set(x, y, z + 2, pillar ? MAT.concrete_wall : MAT.glass);
                    } else {
                        s.set(x, y, z, MAT.tile_dark);
                        walkCells.push([x, y]);
                    }
                    s.set(x, y, z + 3, MAT.roof);
                } else {
                    s.set(x, y, z, MAT.grate);
                    if (Math.abs(w) === halfW) {
                        s.set(x, y, z + 1, MAT.railing);
                        m.ctx.hints[`${x},${y},${z + 1}`] = { railType: 'industrial' };
                    } else {
                        walkCells.push([x, y]);
                    }
                }
                m.reserve(x, y, x, y);
            }
        }

        // Optional low tactical cover inside wide enclosed corridors (`w = -1..1`, leaving `w = 0` or opposite side clear).
        if (enclosed && halfW === 2 && span[1] - span[0] >= 5) {
            const [cx, cy] = at(spanMid, -1);
            if (s.get(cx, cy, z + 1) === AIR) s.set(cx, cy, z + 1, MAT.jersey);
        }

        // 4. Open clean 2-high doorways in both connected towers and clear landing clutter.
        for (const [wallT, inT] of facades) {
            for (const w of walkOffsets) {
                for (const t of [wallT, inT]) {
                    const [x, y] = at(t, w);
                    for (let h = 1; h <= 2; h++) {
                        const v = s.get(x, y, z + h);
                        if (t === wallT || CLEARABLE.has(v)) {
                            s.set(x, y, z + h, AIR);
                            delete m.ctx.hints[`${x},${y},${z + h}`];
                        }
                    }
                }
            }
        }

        // Register enclosed corridor cells as a lit room so floor cutaway treats it like interior architecture.
        if (enclosed && walkCells.length) {
            const roomId = m.ctx.nextRoomId();
            for (const [x, y] of walkCells) {
                for (let h = 1; h <= 2; h++) s.rooms[s.index(x, y, z + h)] = roomId;
            }
            m.ctx.rooms.push({
                id: roomId, buildingId: id, storey: storeyIdx,
                kind: 'corridor', gameplay: true, cells: walkCells, floorZ: z, lit: true, doors: []
            });
        }
        return { id, from: a.id, to: b.id, axis, z, storey: storeyIdx, enclosed, cells: walkCells.length };
    }
    return null;
}

/**
 * Connect facing multi-storey buildings with parcel-integrated enclosed corridors (2nd floor) and
 * railed steel-grate skywalks (3rd floor).
 */
export function compileCorridorBridges(m, layout) {
    const family = layout.plot?.family || 'downtown';
    const isHighrise = family === 'highrise_corridors' || family === 'highrise_plaza';
    if (!isHighrise && family !== 'downtown') return [];

    const maxBridges = isHighrise ? 5 : 2;
    const minGap = 2;
    const maxGap = isHighrise ? 16 : 12;
    const towers = (layout.buildings || []).filter(b => b.storeys >= 2 && !b.wingOf);
    const pairs = [];

    for (let i = 0; i < towers.length; i++) {
        for (let j = i + 1; j < towers.length; j++) {
            const a = towers[i], b = towers[j];
            if ((a.baseZ ?? m.G) !== (b.baseZ ?? m.G)) continue;

            // Facing along Y axis (bridge runs N <-> S)
            const ox0 = Math.max(a.x0, b.x0) + 1;
            const ox1 = Math.min(a.x0 + a.w, b.x0 + b.w) - 2;
            const topB = a.y0 < b.y0 ? a : b;
            const botB = a.y0 < b.y0 ? b : a;
            const gapY = botB.y0 - (topB.y0 + topB.d);
            if (ox1 - ox0 >= 2 && gapY >= minGap && gapY <= maxGap) {
                pairs.push({
                    a: topB, b: botB, axis: 'y', lo: ox0, hi: ox1,
                    span: [topB.y0 + topB.d, botB.y0 - 1],
                    overlap: ox1 - ox0 + 1, gap: gapY
                });
            }

            // Facing along X axis (bridge runs W <-> E)
            const oy0 = Math.max(a.y0, b.y0) + 1;
            const oy1 = Math.min(a.y0 + a.d, b.y0 + b.d) - 2;
            const leftB = a.x0 < b.x0 ? a : b;
            const rightB = a.x0 < b.x0 ? b : a;
            const gapX = rightB.x0 - (leftB.x0 + leftB.w);
            if (oy1 - oy0 >= 2 && gapX >= minGap && gapX <= maxGap) {
                pairs.push({
                    a: leftB, b: rightB, axis: 'x', lo: oy0, hi: oy1,
                    span: [leftB.x0 + leftB.w, rightB.x0 - 1],
                    overlap: oy1 - oy0 + 1, gap: gapX
                });
            }
        }
    }

    // Prefer wider overlaps & shorter clean spans first, spreading links across distinct building pairs.
    pairs.sort((p, q) => (q.overlap >= 5) - (p.overlap >= 5) || p.gap - q.gap || q.overlap - p.overlap);

    const built = [];
    const connectedPairs = new Set();
    // Pass 1: 2nd-floor connecting bridges (enclosed glass corridors for highrise biomes; open railed skywalks for downtown)
    for (const p of pairs) {
        if (built.length >= maxBridges) break;
        const pairKey = [p.a.id, p.b.id].sort().join(':');
        if (connectedPairs.has(pairKey)) continue;
        const br = tryCorridorBridge(m, p.a, p.b, { ...p, storeyIdx: 1, enclosed: isHighrise });
        if (br) {
            built.push(br);
            connectedPairs.add(pairKey);
        }
    }

    // Pass 2 (highrise biomes): add 3rd-floor steel truss skywalks (z = baseZ + 6) for true vertical multi-tier corridors.
    if (isHighrise && built.length < maxBridges) {
        for (const p of pairs) {
            if (built.length >= maxBridges) break;
            if (p.a.storeys < 3 || p.b.storeys < 3) continue;
            const br = tryCorridorBridge(m, p.a, p.b, { ...p, storeyIdx: 2, enclosed: false });
            if (br) built.push(br);
        }
    }

    return built;
}
