import { MAT, AIR } from '../voxel/Materials.js';
import { streetClearance } from '../world/RoadMarkingFormula.js';
import { STOREY } from '../mission/modern/ModernBuilder.js';
import { hashString } from '../util/Rng.js';
import { surfaceZAt } from './TerrainFeatures.js';

const CLEARABLE = new Set([
    MAT.door, MAT.door_open, MAT.glass, MAT.brick, MAT.stucco, MAT.concrete_wall,
    MAT.siding, MAT.plaster, MAT.stone, MAT.timber, MAT.city_wall,
    MAT.cabinet, MAT.shelving, MAT.desk, MAT.sofa, MAT.appliance, MAT.furniture, MAT.shelf, MAT.bed
].filter(v => v !== undefined));

const WALL_MATS = new Set([
    MAT.brick, MAT.stucco, MAT.concrete_wall, MAT.siding, MAT.plaster,
    MAT.stone, MAT.timber, MAT.city_wall, MAT.glass
].filter(v => v !== undefined));

const STAIR_MATS = new Set([MAT.stairs_wood, MAT.stairs_stone, MAT.steel_stair].filter(v => v !== undefined));

const SKYBRIDGE_BIOMES = new Set([
    'downtown', 'industrial', 'harbor', 'old_quarter',
    'canal_district', 'hillside_avenue', 'highway_overpass', 'highway_viaduct', 'suburb'
]);

const CLEAN_PARK_LOTS = new Set(['pocket_park', 'plaza', 'civic_green', 'courtyard_park', 'backyard']);

const unit = s => (hashString(s) >>> 0) / 4294967296;

const hasStairOrLocked = (s, x, y, z) => {
    const v = s.get(x, y, z + 1);
    return v === MAT.door_locked || STAIR_MATS.has(v);
};

const roomAtCell = (m, s, x, y, z) => {
    const rid = s.roomAt(x, y, z + 1);
    if (rid < 0) return null;
    return m.ctx.rooms.find(r => r.id === rid) || null;
};

const roomPreservesWindow = (s, room, overwrittenKeys) => {
    if (!room) return true;
    const z = room.floorZ;
    let remaining = 0;
    for (const [rx, ry] of room.cells || []) {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const wx = rx + dx, wy = ry + dy;
            if (overwrittenKeys.has(`${wx},${wy}`)) continue;
            if (!s.inBounds(wx, wy, z + 2)) continue;
            if (s.get(wx, wy, z + 1) === MAT.glass || s.get(wx, wy, z + 2) === MAT.glass) remaining++;
        }
    }
    return remaining >= 1;
};

export function buildEnclosedConnector(m, spec) {
    const s = m.store;
    const {
        id,
        axis,
        span,
        offsets = [-1, 0, 1, 2],
        walkOffsets = [0, 1],
        center,
        z,
        wallMat = MAT.concrete_wall,
        floorMat = MAT.tile_dark,
        roofMat = MAT.concrete,
        sideWindowMat = MAT.glass,
        doorwayKind = 'double',
        facades = null,
        storey = 1,
        buildingId = id,
        from = null,
        to = null,
        registerRoom = true,
        groundFoundation = false
    } = spec;

    const at = (t, w) => (axis === 'y' ? [center + w, t] : [t, center + w]);
    const outerMin = offsets[0], outerMax = offsets.at(-1);
    const walkCells = [];

    for (let t = span[0]; t <= span[1]; t++) {
        for (const w of offsets) {
            const [x, y] = at(t, w);
            if (!s.inBounds(x, y, z + (roofMat != null ? 3 : 2))) continue;
            s.squareCorners.add(`${x},${y}`);
            if (groundFoundation) {
                s.set(x, y, 0, MAT.bedrock);
                for (let kz = 1; kz < z; kz++) s.set(x, y, kz, MAT.concrete);
            }
            if (w === outerMin || w === outerMax) {
                s.set(x, y, z, MAT.concrete);
                s.set(x, y, z + 1, wallMat);
                if (sideWindowMat === MAT.glass) {
                    const isPillar = t === span[0] || t === span[1] || (t - span[0]) % 3 === 0;
                    s.set(x, y, z + 2, isPillar ? wallMat : MAT.glass);
                    if (!isPillar) m.ctx.hints[`${x},${y},${z + 2}`] = { windowStyle: 'ribbon' };
                    else delete m.ctx.hints[`${x},${y},${z + 2}`];
                } else if (sideWindowMat === MAT.chainlink) {
                    const isRib = t === span[0] || t === span[1] || (t - span[0]) % 2 === 0;
                    s.set(x, y, z + 2, isRib ? wallMat : MAT.chainlink);
                } else {
                    s.set(x, y, z + 2, wallMat);
                }
            } else {
                s.set(x, y, z, floorMat);
                s.set(x, y, z + 1, AIR);
                s.set(x, y, z + 2, AIR);
                delete m.ctx.hints[`${x},${y},${z + 1}`];
                delete m.ctx.hints[`${x},${y},${z + 2}`];
                walkCells.push([x, y]);
            }
            if (roofMat != null) s.set(x, y, z + 3, roofMat);
            m.reserve(x, y, x, y);
        }
    }

    if (facades?.length) {
        const jambOffsets = [outerMin, outerMax];
        for (const [wallT, inT] of facades) {
            for (const w of jambOffsets) {
                const [fx, fy] = at(wallT, w);
                if (!s.inBounds(fx, fy, z + 2)) continue;
                s.squareCorners.add(`${fx},${fy}`);
                for (let h = 1; h <= 2; h++) {
                    s.set(fx, fy, z + h, wallMat);
                    delete m.ctx.hints[`${fx},${fy},${z + h}`];
                }
                if (roofMat != null && s.inBounds(fx, fy, z + 3)) s.set(fx, fy, z + 3, roofMat);
                s.windowOpenings?.delete(`${fx},${fy},${z}`);
            }
            for (const w of walkOffsets) {
                for (const t of [wallT, inT]) {
                    const [x, y] = at(t, w);
                    if (!s.inBounds(x, y, z + 2)) continue;
                    s.squareCorners.add(`${x},${y}`);
                    for (let h = 1; h <= 2; h++) {
                        const v = s.get(x, y, z + h);
                        if (t === wallT || CLEARABLE.has(v)) {
                            s.set(x, y, z + h, AIR);
                            delete m.ctx.hints[`${x},${y},${z + h}`];
                        }
                    }
                    s.windowOpenings?.delete(`${x},${y},${z}`);
                }
            }
            if (doorwayKind === 'double' && walkOffsets.length >= 2) {
                for (let di = 0; di < 2; di++) {
                    const [dx, dy] = at(wallT, walkOffsets[di]);
                    if (!s.inBounds(dx, dy, z + 2)) continue;
                    s.set(dx, dy, z + 1, MAT.door_open);
                    s.set(dx, dy, z + 2, MAT.door_open);
                    m.ctx.hints[`${dx},${dy},${z + 1}`] = { doubleDoor: di === 0 ? 1 : -1 };
                    m.ctx.hints[`${dx},${dy},${z + 2}`] = { doubleDoor: di === 0 ? 1 : -1 };
                }
            }
        }
    }

    if (registerRoom && walkCells.length) {
        const roomId = m.ctx.nextRoomId();
        for (const [x, y] of walkCells) {
            for (let h = 1; h <= 2; h++) s.rooms[s.index(x, y, z + h)] = roomId;
        }
        m.ctx.rooms.push({
            id: roomId,
            buildingId,
            storey,
            kind: 'corridor',
            gameplay: true,
            cells: walkCells,
            floorZ: z,
            lit: true,
            doors: []
        });
    }

    const midT = Math.floor((span[0] + span[1]) / 2);
    const [lx, ly] = at(midT, outerMin);
    if (s.inBounds(lx, ly, z + 2) && s.isSolid(lx, ly, z + 2) && s.get(lx, ly, z + 2) !== MAT.glass) {
        const inDir = axis === 'y' ? [0.42, 0] : [0, 0.42];
        const yaw = axis === 'y' ? Math.PI / 2 : 0;
        m.decorAt('wall_sconce', lx + inDir[0], ly + inDir[1], { z: z + 2, yaw, free: true });
    }

    const corners = [at(span[0], outerMin), at(span[1], outerMax)];
    const x0 = Math.min(corners[0][0], corners[1][0]);
    const y0 = Math.min(corners[0][1], corners[1][1]);
    const x1 = Math.max(corners[0][0], corners[1][0]);
    const y1 = Math.max(corners[0][1], corners[1][1]);
    return {
        id,
        from,
        to,
        axis,
        x0,
        y0,
        w: x1 - x0 + 1,
        d: y1 - y0 + 1,
        z,
        deckZ: z,
        floorZ: z,
        roofZ: z + 3,
        storey,
        enclosed: true,
        cells: walkCells.length
    };
}

function tryBuildingConnector(m, layout, a, b, family) {
    const s = m.store;
    const baseZ = a.baseZ ?? m.G;
    if ((b.baseZ ?? m.G) !== baseZ) return null;
    if (a.storeys < 2 || b.storeys < 2) return null;
    const z = baseZ + STOREY;
    if (z + 3 >= s.height - 1) return null;

    let axis = null, lo = 0, hi = -1, span = null, facades = null;
    const xGapA = b.x0 - (a.x0 + a.w);
    const xGapB = a.x0 - (b.x0 + b.w);
    const yGapA = b.y0 - (a.y0 + a.d);
    const yGapB = a.y0 - (b.y0 + b.d);

    if (xGapA >= 2 && xGapA <= 12) {
        axis = 'x';
        lo = Math.max(a.y0 + 1, b.y0 + 1);
        hi = Math.min(a.y0 + a.d - 2, b.y0 + b.d - 2);
        span = [a.x0 + a.w, b.x0 - 1];
        facades = [[a.x0 + a.w - 1, a.x0 + a.w - 2, a.x0 + a.w - 3], [b.x0, b.x0 + 1, b.x0 + 2]];
    } else if (xGapB >= 2 && xGapB <= 12) {
        axis = 'x';
        lo = Math.max(a.y0 + 1, b.y0 + 1);
        hi = Math.min(a.y0 + a.d - 2, b.y0 + b.d - 2);
        span = [b.x0 + b.w, a.x0 - 1];
        facades = [[b.x0 + b.w - 1, b.x0 + b.w - 2, b.x0 + b.w - 3], [a.x0, a.x0 + 1, a.x0 + 2]];
    } else if (yGapA >= 2 && yGapA <= 12) {
        axis = 'y';
        lo = Math.max(a.x0 + 1, b.x0 + 1);
        hi = Math.min(a.x0 + a.w - 2, b.x0 + b.w - 2);
        span = [a.y0 + a.d, b.y0 - 1];
        facades = [[a.y0 + a.d - 1, a.y0 + a.d - 2, a.y0 + a.d - 3], [b.y0, b.y0 + 1, b.y0 + 2]];
    } else if (yGapB >= 2 && yGapB <= 12) {
        axis = 'y';
        lo = Math.max(a.x0 + 1, b.x0 + 1);
        hi = Math.min(a.x0 + a.w - 2, b.x0 + b.w - 2);
        span = [b.y0 + b.d, a.y0 - 1];
        facades = [[b.y0 + b.d - 1, b.y0 + b.d - 2, b.y0 + b.d - 3], [a.y0, a.y0 + 1, a.y0 + 2]];
    }
    if (!axis || hi - lo + 1 < 4 || !span) return null;

    const offsets = [-1, 0, 1, 2];
    const walkOffsets = [0, 1];
    const ov = layout.terrain?.overpass || m.terrainMeta?.overpassBuilt || null;
    const mid = Math.floor((lo + hi - 1) / 2);
    const candidates = [mid, mid - 1, mid + 1, mid - 2, mid + 2, mid - 3, mid + 3]
        .filter((c, i, arr) => arr.indexOf(c) === i && c - 1 >= lo && c + 2 <= hi);

    for (const c of candidates) {
        const at = (t, w) => (axis === 'y' ? [c + w, t] : [t, c + w]);
        let clearSpan = true;
        for (let t = span[0]; t <= span[1] && clearSpan; t++) {
            for (const w of offsets) {
                const [x, y] = at(t, w);
                if (!s.inBounds(x, y, z + 3)) { clearSpan = false; break; }
                if (ov && y >= ov.y0 - 1 && y <= ov.y1 + 1 && z + 3 >= ov.deckZ - 1) { clearSpan = false; break; }
                for (let h = 0; h <= 3; h++) {
                    if (s.get(x, y, z + h) !== AIR) { clearSpan = false; break; }
                }
            }
        }
        if (!clearSpan) continue;

        const overwrittenKeys = new Set();
        for (const [wallT] of facades) for (const w of offsets) {
            const [wx, wy] = at(wallT, w);
            overwrittenKeys.add(`${wx},${wy}`);
        }

        let landingsOk = true;
        for (const [wallT, inT, deepT] of facades) {
            for (const w of walkOffsets) {
                const [wx, wy] = at(wallT, w);
                const [ix, iy] = at(inT, w);
                const [dx, dy] = at(deepT, w);
                if (!s.isSolid(wx, wy, z) || !s.isSolid(ix, iy, z)) { landingsOk = false; break; }
                if (hasStairOrLocked(s, wx, wy, z) || hasStairOrLocked(s, ix, iy, z)) { landingsOk = false; break; }
                const r1 = roomAtCell(m, s, ix, iy, z);
                const r2 = roomAtCell(m, s, dx, dy, z);
                if (!r1 || r1.gameplay === false || r1.kind === 'hall') { landingsOk = false; break; }
                if (!r2 || r2.id !== r1.id) { landingsOk = false; break; }
                if (WALL_MATS.has(s.get(ix, iy, z + 1))) { landingsOk = false; break; }
                if (!roomPreservesWindow(s, r1, overwrittenKeys)) { landingsOk = false; break; }
                for (const [nx, ny] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                    const adj = roomAtCell(m, s, ix + nx, iy + ny, z);
                    if (adj && adj.gameplay === false) { landingsOk = false; break; }
                }
                if (!landingsOk) break;
            }
            if (!landingsOk) break;
        }
        if (!landingsOk) continue;

        const wallMat = ['old_quarter', 'canal_district'].includes(family) ? MAT.brick : MAT.concrete_wall;
        return buildEnclosedConnector(m, {
            id: `sector-bridge-1-${a.id}-${b.id}`,
            from: a.id,
            to: b.id,
            axis,
            span,
            offsets,
            walkOffsets,
            center: c,
            z,
            wallMat,
            floorMat: MAT.tile_dark,
            roofMat: MAT.concrete,
            sideWindowMat: MAT.glass,
            doorwayKind: 'double',
            facades: facades.map(([wallT, inT]) => [wallT, inT]),
            storey: 1
        });
    }
    return null;
}

export function compileSectorConnectors(m, layout) {
    const family = layout?.plot?.family || 'downtown';
    if (!SKYBRIDGE_BIOMES.has(family) || layout?.plot?.picture) return [];
    const multi = (m.buildings || []).filter(b => b.storeys >= 2);
    if (multi.length < 2) return [];

    const pairs = [];
    for (let i = 0; i < multi.length; i++) {
        for (let j = i + 1; j < multi.length; j++) {
            const a = multi[i], b = multi[j];
            if (a.objective || b.objective) continue;
            const score = unit(`${layout.id}:${a.id}:${b.id}:conn`);
            pairs.push({ a, b, score });
        }
    }
    pairs.sort((p, q) => q.score - p.score);

    const built = [];
    const connected = new Set();
    m.sectorBridges ||= [];
    m.sectorTunnels ||= [];
    for (const { a, b } of pairs) {
        if (built.length >= 2) break;
        if (connected.has(a.id) && connected.has(b.id)) continue;
        const res = tryBuildingConnector(m, layout, a, b, family);
        if (!res) continue;
        built.push(res);
        connected.add(a.id);
        connected.add(b.id);
        m.sectorBridges.push({ x0: res.x0, y0: res.y0, w: res.w, d: res.d, deckZ: res.deckZ });
        m.sectorTunnels.push({ x0: res.x0, y0: res.y0, w: res.w, d: res.d, floorZ: res.floorZ, roofZ: res.roofZ });
    }
    return built;
}

export function compileTacticalWalls(m, layout, mats, aprons = null) {
    const family = layout?.plot?.family || 'downtown';
    if (['sewer_works', 'metro_line', 'prison_complex', 'skyscraper_rooftop'].includes(family)) return [];
    if (layout?.plot?.picture) return [];

    const s = m.store, W = layout.width, D = layout.depth, G = m.G;
    const terrain = layout.terrain;
    const lotMap = new Map((layout.plot?.lots || []).map(l => [`${l.lx},${l.ly}`, l]));
    const ins = layout.insertion || { x: 3, y: Math.floor(D / 2) };
    const ov = terrain?.overpass || m.terrainMeta?.overpassBuilt || null;
    const wallMat = ['old_quarter', 'canal_district', 'suburb'].includes(family) ? MAT.brick : MAT.concrete_wall;
    const built = [];

    const canPlaceWallCell = (x, y, baseZ, allowRoad = false) => {
        if (x < 4 || y < 4 || x >= W - 4 || y >= D - 4) return false;
        if (Math.hypot(x - ins.x, y - ins.y) < 5) return false;
        const lot = lotMap.get(`${Math.floor(x / 8)},${Math.floor(y / 8)}`);
        if (!lot || lot.void) return false;
        if (!allowRoad && lot.road) return false;
        if (CLEAN_PARK_LOTS.has(lot.kind)) return false;
        if (m.keep?.has(`${x},${y}`) || m.connectorPaths?.has(`${x},${y}`) || aprons?.has(`${x},${y}`)) return false;
        if (m.connectorFootprint?.has(`${x},${y}`)) return false;
        if (terrain?.slopeMask?.[x + y * W] || terrain?.stairSolid?.has(`${x},${y}`) || terrain?.stairApproach?.has(`${x},${y}`)) return false;
        if (terrain?.climbTops?.has(`${x},${y}`) || terrain?.climbFeet?.has(`${x},${y}`)) return false;
        if (ov && y >= ov.y0 - 2 && y <= ov.y1 + 2) return false;
        if (layout.buildings.some(b => x >= b.x0 - 2 && x <= b.x0 + b.w + 1 && y >= b.y0 - 2 && y <= b.y0 + b.d + 1)) return false;
        if (!s.inBounds(x, y, baseZ + 3)) return false;
        if (!s.isSolid(x, y, baseZ) || s.material(x, y, baseZ).liquid) return false;
        if (surfaceZAt(s, x, y, baseZ) !== baseZ) return false;
        if (s.isSolid(x, y, baseZ + 1) || s.isSolid(x, y, baseZ + 2)) return false;
        if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => s.get(x + dx, y + dy, baseZ + 1) === MAT.trunk)) return false;
        return true;
    };

    const stampWall = (cells, baseZ, mat = wallMat, breachIdx = -1) => {
        for (let i = 0; i < cells.length; i++) {
            const [x, y] = cells[i];
            if (i === breachIdx) continue;
            s.squareCorners.add(`${x},${y}`);
            s.set(x, y, baseZ + 1, i === 0 || i === cells.length - 1 ? MAT.concrete_wall : mat);
            s.set(x, y, baseZ + 2, i === 0 || i === cells.length - 1 ? MAT.concrete_wall : mat);
            m.reserve(x, y, x, y);
        }
        built.push({ cells: cells.filter((_, i) => i !== breachIdx), z: baseZ });
    };

    const usedZones = [];
    const nearBuilt = (x, y, r = 6) => usedZones.some(([ux, uy]) => Math.hypot(x - ux, y - uy) < r);

    for (const lot of layout.plot?.lots || []) {
        if (built.length >= 4) break;
        if (lot.road || lot.void || CLEAN_PARK_LOTS.has(lot.kind)) continue;
        const lx0 = lot.lx * 8, ly0 = lot.ly * 8;
        if (nearBuilt(lx0 + 4, ly0 + 4, 8)) continue;
        const horiz = unit(`${layout.id}:wall:${lot.lx},${lot.ly}`) < 0.5;
        const baseZ = surfaceZAt(s, lx0 + 4, ly0 + 4, G);
        const cells = [];
        for (let t = 1; t <= 6; t++) {
            cells.push(horiz ? [lx0 + t, ly0 + 3] : [lx0 + 3, ly0 + t]);
        }
        const breachIdx = 3;
        if (cells.every(([x, y], idx) => idx === breachIdx || canPlaceWallCell(x, y, baseZ, false))) {
            stampWall(cells, baseZ, wallMat, breachIdx);
            usedZones.push([lx0 + 4, ly0 + 4]);
        }
    }

    const junctionNear = streetClearance(s).near;
    let roadWalls = 0;
    let flip = false;
    for (const lot of layout.plot?.lots || []) {
        if (roadWalls >= 3 || built.length >= 6) break;
        if (!lot.road || lot.void) continue;
        const r = lot.road;
        const straightX = (r.e || r.w) && !r.n && !r.s;
        const straightY = (r.n || r.s) && !r.e && !r.w;
        if (!straightX && !straightY) continue;
        const lx0 = lot.lx * 8, ly0 = lot.ly * 8;
        if (nearBuilt(lx0 + 4, ly0 + 4, 10)) continue;
        const baseZ = surfaceZAt(s, lx0 + 4, ly0 + 4, G);
        const sideA = flip;
        flip = !flip;
        const lane = sideA ? 2 : 5;
        const cells = straightX
            ? [[lx0 + 2, ly0 + lane], [lx0 + 3, ly0 + lane], [lx0 + 4, ly0 + lane], [lx0 + 5, ly0 + lane]]
            : [[lx0 + lane, ly0 + 2], [lx0 + lane, ly0 + 3], [lx0 + lane, ly0 + 4], [lx0 + lane, ly0 + 5]];
        if (cells.every(([x, y]) => canPlaceWallCell(x, y, baseZ, true) && !junctionNear.has(`${x},${y}`))) {
            for (const [x, y] of cells) { s.set(x, y, baseZ + 1, MAT.jersey); m.reserve(x, y, x, y); }
            built.push({ cells, z: baseZ });
            usedZones.push([lx0 + 4, ly0 + 4]);
            roadWalls++;
        }
    }
    return built;
}
