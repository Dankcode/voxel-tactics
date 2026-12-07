import { MAT, AIR } from '../voxel/Materials.js';

export function planMetroTrack(plot) {
    if (!plot?.metro) return null;
    const { W, D, datum = 4, seed = 1 } = plot;
    const G = datum;
    const trackZ = G - 1;
    const platZ = G;
    const mezzZ = G + 3;

    const midY = Math.floor(D / 2);
    const islandY0 = midY - 4;
    const islandY1 = midY + 3;
    const trackNorthY0 = islandY0 - 2;
    const trackSouthY0 = islandY1 + 1;
    const platY0 = Math.max(8, trackNorthY0 - 3);
    const platY1 = Math.min(D - 9, trackSouthY0 + 4);
    const crossWestX1 = 5;
    const crossEastX0 = W - 6;

    const bridgeW = 3;
    const spanWestX0 = Math.floor(W * 0.27);
    const spanWestX1 = spanWestX0 + bridgeW - 1;
    const spanEastX0 = W - Math.floor(W * 0.27) - bridgeW;
    const spanEastX1 = spanEastX0 + bridgeW - 1;
    const northGalleryY0 = Math.max(6, platY0 - 3);
    const northGalleryY1 = northGalleryY0 + 2;
    const southGalleryY0 = Math.min(D - 9, platY1 + 1);
    const southGalleryY1 = southGalleryY0 + 2;

    const protectedCoords = [];
    for (let x = 14; x <= W - 15; x += 6) {
        protectedCoords.push([x, trackNorthY0], [x, trackSouthY0]);
    }

    return {
        kind: 'station',
        seed,
        x0: 0,
        x1: W - 1,
        y0: trackNorthY0,
        y1: trackSouthY0 + 1,
        platX0: 1,
        platX1: W - 2,
        platY0,
        platY1,
        islandY0,
        islandY1,
        trackNorthY0,
        trackSouthY0,
        crossWestX1,
        crossEastX0,
        spanWestX0,
        spanWestX1,
        spanEastX0,
        spanEastX1,
        northGalleryY0,
        northGalleryY1,
        southGalleryY0,
        southGalleryY1,
        trackZ,
        platZ,
        mezzZ,
        protectedCoords
    };
}

export function compileMetroTrack(m, metro, layout) {
    if (!metro) return null;
    const s = m.store;
    const G = m.G;
    const W = layout.width, D = layout.depth;
    const {
        seed = 1,
        trackNorthY0, trackSouthY0, islandY0, islandY1,
        platY0, platY1,
        crossWestX1, crossEastX0,
        spanWestX0, spanWestX1, spanEastX0, spanEastX1,
        northGalleryY0, northGalleryY1, southGalleryY0, southGalleryY1,
        trackZ, platZ, mezzZ
    } = metro;
    const cx = Math.floor(W / 2);
    const midY = Math.floor((islandY0 + islandY1) / 2);
    const flankSet = new Set((layout.lineOfPlay?.flanks || []).flatMap(f => f.path || []).map(([x, y]) => `${x},${y}`));
    const isFlankClear = (x, y) => !flankSet.has(`${x},${y}`);

    const clearCol = (x, y, z0, z1) => {
        for (let z = z0; z <= z1 && z < s.height; z++) if (s.inBounds(x, y, z)) s.set(x, y, z, AIR);
    };
    const setFloor = (x, y, z, mat) => {
        if (!s.inBounds(x, y, z)) return;
        s.set(x, y, 0, MAT.bedrock);
        for (let k = 1; k < z; k++) s.set(x, y, k, MAT.concrete);
        s.set(x, y, z, mat);
        clearCol(x, y, z + 1, mezzZ + 3);
    };

    for (let y = 1; y <= D - 2; y++) {
        for (let x = 1; x <= W - 2; x++) {
            const inTrackN = y === trackNorthY0 || y === trackNorthY0 + 1;
            const inTrackS = y === trackSouthY0 || y === trackSouthY0 + 1;
            const inEndCrossing = x <= crossWestX1 || x >= crossEastX0;
            const inTrackPit = (inTrackN || inTrackS) && !inEndCrossing;

            if (inTrackPit) {
                setFloor(x, y, trackZ, MAT.gravel);
            } else {
                const isPlatform = (y >= platY0 && y < trackNorthY0) || (y >= islandY0 && y <= islandY1) || (y > trackSouthY0 + 1 && y <= platY1);
                const isTile = isPlatform || y < platY0 || inEndCrossing;
                setFloor(x, y, platZ, isTile ? MAT.tile_dark : MAT.stone_floor);
            }
        }
    }

    for (const bx of [0, W - 1]) {
        for (let y = trackNorthY0; y <= trackSouthY0 + 1; y++) {
            if (y > islandY1 || y < islandY0) {
                s.set(bx, y, 0, MAT.bedrock);
                for (let z = 1; z <= mezzZ + 3 && z < s.height; z++) s.set(bx, y, z, MAT.concrete_wall);
            }
        }
    }
    for (const portalX of [1, 2, W - 3, W - 2]) {
        for (const ty of [trackNorthY0, trackNorthY0 + 1, trackSouthY0, trackSouthY0 + 1]) {
            if (s.inBounds(portalX, ty, mezzZ)) s.set(portalX, ty, mezzZ, MAT.concrete);
        }
    }

    const buildPillar = (x, y, hTop = mezzZ + 1) => {
        if (!s.inBounds(x, y, hTop)) return;
        s.set(x, y, 0, MAT.bedrock);
        for (let z = 1; z <= hTop; z++) s.set(x, y, z, MAT.concrete_wall);
    };

    const bx0 = cx - 5, bx1 = cx + 4, by0 = 2, by1 = Math.min(6, northGalleryY0 - 4);
    for (let y = by0; y <= by1; y++) {
        for (let x = bx0; x <= bx1; x++) {
            setFloor(x, y, platZ, MAT.ceramic);
            const edge = x === bx0 || x === bx1 || y === by0 || y === by1;
            if (!edge) continue;
            const door = ((x === bx0 || x === bx1) && (y === by0 + 1 || y === by0 + 2)) || (y === by1 && (x === cx - 1 || x === cx)) || !isFlankClear(x, y);
            if (door) continue;
            s.set(x, y, platZ + 1, MAT.concrete_wall);
            s.set(x, y, platZ + 2, MAT.glass);
        }
    }
    const placeLineIfClear = (lx, ly, count, axis, matKey, h = 1, baseZ = platZ) => {
        for (let i = 0; i < count; i++) {
            const x = lx + (axis === 'x' ? i : 0);
            const y = ly + (axis === 'y' ? i : 0);
            if (!isFlankClear(x, y) || !s.inBounds(x, y, baseZ + h)) continue;
            for (let z = 1; z <= h; z++) s.set(x, y, baseZ + z, MAT[matKey]);
        }
    };
    placeLineIfClear(cx - 3, by0 + 1, 2, 'x', 'desk', 1, platZ);
    placeLineIfClear(cx + 1, by0 + 1, 2, 'x', 'desk', 1, platZ);
    m.decorAt('pendant_lamp', cx - 0.5, by0 + 1.5, { z: platZ + 3, free: true });

    const gateY = Math.max(by1 + 3, northGalleryY0 - 1);
    for (const [gx0, gx1] of [[7, 10], [17, 20], [cx - 2, cx + 1], [W - 21, W - 18], [W - 11, W - 8]]) {
        for (let x = gx0; x <= gx1; x++) {
            if (!isFlankClear(x, gateY)) continue;
            s.set(x, gateY, platZ + 1, MAT.railing);
            m.ctx.hints[`${x},${gateY},${platZ + 1}`] = { railType: 'transit' };
        }
    }
    placeLineIfClear(4, 5, 3, 'y', 'bench', 1, platZ);
    placeLineIfClear(W - 5, 5, 3, 'y', 'bench', 1, platZ);
    placeLineIfClear(7, 3, 2, 'x', 'planter', 1, platZ);
    placeLineIfClear(W - 9, 3, 2, 'x', 'planter', 1, platZ);
    placeLineIfClear(12, 4, 2, 'x', 'cabinet', 1, platZ);
    placeLineIfClear(W - 14, 4, 2, 'x', 'cabinet', 1, platZ);

    const benchXs = [7, cx - 2, W - 9];
    for (const lx of benchXs) placeLineIfClear(lx, platY0, 2, 'x', 'bench', 1, platZ);
    for (const lx of benchXs) placeLineIfClear(lx, platY1, 2, 'x', 'bench', 1, platZ);

    for (const px of [9, cx - 2, W - 11]) {
        if (isFlankClear(px, islandY0 + 1)) buildPillar(px, islandY0 + 1, platZ + 3);
        if (isFlankClear(px, islandY1 - 1)) buildPillar(px, islandY1 - 1, platZ + 3);
    }
    placeLineIfClear(cx - 6, midY, 3, 'x', 'crate', 2, platZ);
    placeLineIfClear(cx + 3, midY, 3, 'x', 'crate', 2, platZ);
    placeLineIfClear(8, midY, 2, 'x', 'bench', 1, platZ);
    placeLineIfClear(W - 10, midY, 2, 'x', 'bench', 1, platZ);
    if (isFlankClear(cx - 8, midY)) s.set(cx - 8, midY, platZ + 1, MAT.planter);
    if (isFlankClear(cx + 7, midY)) s.set(cx + 7, midY, platZ + 1, MAT.planter);

    const wingY = Math.min(D - 7, southGalleryY1 + 3);
    placeLineIfClear(8, wingY, 3, 'x', 'crate', 2, platZ);
    placeLineIfClear(cx - 2, wingY, 3, 'x', 'desk', 1, platZ);
    placeLineIfClear(W - 11, wingY, 3, 'x', 'crate', 2, platZ);
    placeLineIfClear(cx - 7, Math.min(D - 4, wingY + 3), 2, 'x', 'cabinet', 1, platZ);
    placeLineIfClear(cx + 5, Math.min(D - 4, wingY + 3), 2, 'x', 'cabinet', 1, platZ);
    if (isFlankClear(cx - 1, D - 3)) s.set(cx - 1, D - 3, platZ + 1, MAT.pump);
    if (isFlankClear(cx + 1, D - 3)) s.set(cx + 1, D - 3, platZ + 1, MAT.barrel_powder);

    const buildMezzCell = (x, y) => {
        if (!s.inBounds(x, y, mezzZ + 2)) return;
        s.set(x, y, mezzZ, MAT.concrete);
        clearCol(x, y, mezzZ + 1, mezzZ + 3);
    };

    for (const spanX0 of [spanWestX0, spanEastX0]) {
        const spanX1 = spanX0 + 2;
        for (let y = northGalleryY0; y <= southGalleryY1; y++) {
            for (let x = spanX0; x <= spanX1; x++) buildMezzCell(x, y);
        }
        for (const py of [northGalleryY0, platY0 + 1, islandY0 + 1, islandY1 - 1, platY1 - 1, southGalleryY1]) {
            for (const px of [spanX0, spanX1]) {
                for (let z = 1; z < mezzZ; z++) s.set(px, py, z, MAT.concrete_wall);
            }
        }
    }

    for (let x = spanWestX0; x <= spanEastX1; x++) {
        for (let y = northGalleryY0; y <= northGalleryY1; y++) buildMezzCell(x, y);
        for (let y = southGalleryY0; y <= southGalleryY1; y++) buildMezzCell(x, y);
    }
    for (const gx of [cx - 4, cx + 3]) {
        for (let z = 1; z < mezzZ; z++) {
            s.set(gx, northGalleryY0, z, MAT.concrete_wall);
            s.set(gx, southGalleryY1, z, MAT.concrete_wall);
        }
    }

    for (const coverX of [cx - 5, cx, cx + 4]) {
        s.set(coverX, northGalleryY0 + 1, mezzZ + 1, MAT.crate);
        s.set(coverX, southGalleryY1 - 1, mezzZ + 1, MAT.crate);
    }

    const stairEntries = new Set();
    const buildMezzStair = (sy, xBottom, dirX) => {
        for (let i = 0; i < 3; i++) {
            const sx = xBottom + dirX * i;
            const sz = platZ + 1 + i;
            s.set(sx, sy, 0, MAT.bedrock);
            for (let z = 1; z < sz; z++) s.set(sx, sy, z, MAT.concrete);
            s.set(sx, sy, sz, MAT.steel_stair);
            m.ctx.hints[`${sx},${sy},${sz}`] = { stairYaw: dirX > 0 ? 0 : Math.PI };
            clearCol(sx, sy, sz + 1, mezzZ + 3);
        }
        stairEntries.add(`${xBottom + dirX * 3},${sy}`);
    };
    buildMezzStair(northGalleryY0 + 1, spanWestX0 - 3, 1);
    buildMezzStair(northGalleryY0 + 1, spanEastX1 + 3, -1);
    buildMezzStair(southGalleryY1 - 1, spanWestX0 - 3, 1);
    buildMezzStair(southGalleryY1 - 1, spanEastX1 + 3, -1);

    const ladders = [];
    const pipeSpots = [
        [spanWestX1 + 1, islandY0 + 1, spanWestX1, islandY0 + 1],
        [spanEastX0 - 1, islandY1 - 1, spanEastX0, islandY1 - 1]
    ];
    for (const [lx, ly, bx, by] of pipeSpots) {
        if (!s.inBounds(lx, ly, mezzZ + 2)) continue;
        for (let z = platZ + 1; z <= mezzZ; z++) {
            s.set(bx, by, z, MAT.concrete_wall);
            s.set(lx, ly, z, MAT.ladder);
            m.ctx.hints[`${lx},${ly},${z}`] = { piece: 'climb_pipe' };
            ladders.push({ x: lx, y: ly, z, pipe: true });
        }
        clearCol(lx, ly, mezzZ + 1, mezzZ + 2);
        s.set(bx, by, mezzZ + 1, AIR);
        stairEntries.add(`${bx},${by}`);
    }

    const isMezzFloor = (x, y) => s.inBounds(x, y, mezzZ) && s.get(x, y, mezzZ) === MAT.concrete;
    for (let y = northGalleryY0; y <= southGalleryY1; y++) {
        for (let x = spanWestX0; x <= spanEastX1; x++) {
            if (!isMezzFloor(x, y) || stairEntries.has(`${x},${y}`)) continue;
            const exposed = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !isMezzFloor(x + dx, y + dy));
            if (exposed && s.get(x, y, mezzZ + 1) === AIR) {
                s.set(x, y, mezzZ + 1, MAT.railing);
                m.ctx.hints[`${x},${y},${mezzZ + 1}`] = { railType: 'transit' };
            }
        }
    }

    const shift = Math.abs(seed | 0) % 4;
    const carNorthX = spanWestX1 + 2 + shift;
    const carSouthX = spanEastX0 - 10 - shift;
    m.vehicle('metro_car', carNorthX, trackNorthY0, 'x', 1, null, trackZ);
    m.vehicle('metro_car', carSouthX, trackSouthY0, 'x', -1, null, trackZ);

    for (let x = crossWestX1 + 1; x < crossEastX0; x += 2) {
        if (!(x >= carNorthX && x <= carNorthX + 9)) {
            m.decorAt('metro_track_tie', x, trackNorthY0 + 0.5, { z: trackZ + 1, yaw: 0, free: true });
        }
        if (!(x >= carSouthX && x <= carSouthX + 9)) {
            m.decorAt('metro_track_tie', x, trackSouthY0 + 0.5, { z: trackZ + 1, yaw: 0, free: true });
        }
    }
    for (let x = 8; x <= W - 9; x += 10) {
        if (x >= spanWestX0 - 1 && x <= spanWestX1 + 1) continue;
        if (x >= spanEastX0 - 1 && x <= spanEastX1 + 1) continue;
        m.decorAt('metro_catenary', x, trackNorthY0 + 0.5, { z: trackZ + 1, yaw: 0, free: true });
        m.decorAt('metro_catenary', x, trackSouthY0 + 0.5, { z: trackZ + 1, yaw: Math.PI, free: true });
    }

    for (const rx of [7, cx - 2, W - 9]) {
        m.decorAt('metro_roundel', rx, platY0 + 1, { z: platZ + 1, yaw: 0, free: true });
        m.decorAt('metro_roundel', rx, platY1 - 1, { z: platZ + 1, yaw: Math.PI, free: true });
        m.decorAt('bollard_light', rx + 2, platY0 + 2, { z: platZ + 1, free: true });
        m.decorAt('bollard_light', rx + 2, platY1 - 2, { z: platZ + 1, free: true });
    }
    for (const lx of [8, cx - 6, cx + 5, W - 9]) {
        m.decorAt('pendant_lamp', lx, 6, { z: platZ + 2, free: true });
        m.decorAt('pendant_lamp', lx, wingY, { z: platZ + 2, free: true });
        m.decorAt('pendant_lamp', lx, midY, { z: platZ + 2, free: true });
    }
    for (const bx of [spanWestX0 + 1, spanEastX0 + 1]) {
        m.decorAt('bollard_light', bx, trackNorthY0 + 1, { z: mezzZ + 1, free: true });
        m.decorAt('bollard_light', bx, trackSouthY0 + 1, { z: mezzZ + 1, free: true });
    }
    for (const sx of [2, 3, W - 4, W - 3]) {
        if (s.inBounds(sx, trackNorthY0, trackZ + 2)) {
            m.decorAt('wall_sconce', sx, trackNorthY0 - 0.55, { z: trackZ + 2, yaw: 0, free: true });
            m.decorAt('wall_sconce', sx, trackSouthY0 + 1.55, { z: trackZ + 2, yaw: Math.PI, free: true });
        }
    }

    for (let x = 1; x <= W - 2; x++) {
        for (let y = 1; y <= D - 2; y++) m.reserve(x, y, x, y);
    }

    if (m.terrainMeta?.dz) {
        for (let y = 0; y < D; y++) {
            for (let x = 0; x < W; x++) {
                const inTrack = ((y === trackNorthY0 || y === trackNorthY0 + 1) || (y === trackSouthY0 || y === trackSouthY0 + 1)) && x > crossWestX1 && x < crossEastX0;
                m.terrainMeta.dz[x + y * W] = inTrack ? (trackZ - G) : (isMezzFloor(x, y) ? (mezzZ - G) : 0);
                if (m.terrainMeta.kindMap) m.terrainMeta.kindMap[x + y * W] = inTrack ? 'track' : (isMezzFloor(x, y) ? 'bridge' : 'station');
            }
        }
    }
    if (m.terrainMeta?.tunnels) {
        m.terrainMeta.tunnels.push(
            { x0: 1, y0: trackNorthY0, w: 3, d: trackSouthY0 - trackNorthY0 + 2, floorZ: trackZ, roofZ: mezzZ },
            { x0: W - 4, y0: trackNorthY0, w: 3, d: trackSouthY0 - trackNorthY0 + 2, floorZ: trackZ, roofZ: mezzZ }
        );
    }
    if (m.terrainMeta?.ladders) m.terrainMeta.ladders.push(...ladders);

    return {
        kind: 'station',
        x0: 0,
        x1: W - 1,
        y0: trackNorthY0,
        y1: trackSouthY0 + 1,
        platX0: 1,
        platX1: W - 2,
        platY0,
        platY1,
        trackNorthY0,
        trackSouthY0,
        trackZ,
        platZ,
        mezzZ,
        carNorthX,
        carSouthX,
        ladders: ladders.length
    };
}
