import { MAT, AIR } from '../voxel/Materials.js';

export function planMetroTrack(plot) {
    if (!plot?.metro) return null;
    const { W, D, datum = 4, seed = 1 } = plot;
    const G = datum;
    const trackZ = G - 1;
    const platZ = G;
    const mezzZ = G + 3;

    const trackNorthY0 = 14;
    const islandY0 = 16;
    const islandY1 = 22;
    const trackSouthY0 = 23;
    const crossWestX1 = 5;
    const crossEastX0 = W - 6;

    const bridgeW = 3;
    const spanWestX0 = 13;
    const spanWestX1 = spanWestX0 + bridgeW - 1;
    const spanEastX0 = W - 16;
    const spanEastX1 = spanEastX0 + bridgeW - 1;
    const northGalleryY0 = 8;
    const northGalleryY1 = 10;
    const southGalleryY0 = D - 11;
    const southGalleryY1 = D - 9;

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
        platY0: 11,
        platY1: 27,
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
        crossWestX1, crossEastX0,
        spanWestX0, spanWestX1, spanEastX0, spanEastX1,
        northGalleryY0, northGalleryY1, southGalleryY0, southGalleryY1,
        trackZ, platZ, mezzZ
    } = metro;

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
                const isPlatform = (y >= 11 && y <= 13) || (y >= islandY0 && y <= islandY1) || (y >= 25 && y <= 27);
                const isTile = isPlatform || (y >= 2 && y <= 10) || inEndCrossing;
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

    const bx0 = 19, bx1 = 28, by0 = 2, by1 = 5;
    for (let y = by0; y <= by1; y++) {
        for (let x = bx0; x <= bx1; x++) {
            setFloor(x, y, platZ, MAT.ceramic);
            const edge = x === bx0 || x === bx1 || y === by0 || y === by1;
            if (!edge) continue;
            const door = ((x === bx0 || x === bx1) && (y === 3 || y === 4)) || (y === by1 && (x === 23 || x === 24));
            if (door) continue;
            s.set(x, y, platZ + 1, MAT.concrete_wall);
            s.set(x, y, platZ + 2, MAT.glass);
        }
    }
    m.line(21, 3, 2, 'x', 'desk', 1, platZ);
    m.line(25, 3, 2, 'x', 'desk', 1, platZ);
    m.decorAt('pendant_lamp', 23.5, 3.5, { z: platZ + 3, free: true });

    const gateY = 9;
    for (const [gx0, gx1] of [[7, 9], [16, 18], [22, 25], [29, 31], [38, 40]]) {
        for (let x = gx0; x <= gx1; x++) {
            s.set(x, gateY, platZ + 1, MAT.jersey);
            m.ctx.hints[`${x},${gateY},${platZ + 1}`] = { railType: 'transit' };
        }
    }
    m.line(4, 5, 3, 'y', 'bench', 1, platZ);
    m.line(43, 5, 3, 'y', 'bench', 1, platZ);
    m.line(7, 3, 2, 'x', 'planter', 1, platZ);
    m.line(39, 3, 2, 'x', 'planter', 1, platZ);
    m.line(12, 4, 2, 'x', 'cabinet', 1, platZ);
    m.line(34, 4, 2, 'x', 'cabinet', 1, platZ);

    for (const lx of [7, 22, 39]) m.line(lx, 11, 2, 'x', 'bench', 1, platZ);
    for (const lx of [7, 22, 39]) m.line(lx, 27, 2, 'x', 'bench', 1, platZ);

    for (const px of [9, 22, 37]) {
        buildPillar(px, islandY0 + 1, platZ + 3);
        buildPillar(px, islandY1 - 1, platZ + 3);
    }
    m.line(18, 19, 3, 'x', 'crate', 2, platZ);
    m.line(27, 19, 3, 'x', 'crate', 2, platZ);
    m.line(8, 19, 2, 'x', 'bench', 1, platZ);
    m.line(38, 19, 2, 'x', 'bench', 1, platZ);
    s.set(16, 19, platZ + 1, MAT.planter);
    s.set(31, 19, platZ + 1, MAT.planter);

    m.line(8, 33, 3, 'x', 'crate', 2, platZ);
    m.line(21, 33, 5, 'x', 'desk', 1, platZ);
    m.line(36, 33, 3, 'x', 'crate', 2, platZ);
    m.line(17, 36, 2, 'x', 'cabinet', 1, platZ);
    m.line(29, 36, 2, 'x', 'cabinet', 1, platZ);
    s.set(23, 37, platZ + 1, MAT.pump);
    s.set(25, 37, platZ + 1, MAT.barrel_powder);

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
        for (const py of [northGalleryY0, 12, islandY0 + 1, islandY1 - 1, 26, southGalleryY1]) {
            for (const px of [spanX0, spanX1]) {
                for (let z = 1; z < mezzZ; z++) s.set(px, py, z, MAT.concrete_wall);
            }
        }
    }

    for (let x = spanWestX0; x <= spanEastX1; x++) {
        for (let y = northGalleryY0; y <= northGalleryY1; y++) buildMezzCell(x, y);
        for (let y = southGalleryY0; y <= southGalleryY1; y++) buildMezzCell(x, y);
    }
    for (const gx of [20, 27]) {
        for (let z = 1; z < mezzZ; z++) {
            s.set(gx, northGalleryY0, z, MAT.concrete_wall);
            s.set(gx, southGalleryY1, z, MAT.concrete_wall);
        }
    }

    for (const coverX of [19, 24, 28]) {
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

    const shift = Math.abs(seed | 0) % 3;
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

    for (const rx of [7, 22, 39]) {
        m.decorAt('metro_roundel', rx, 12, { z: platZ + 1, yaw: 0, free: true });
        m.decorAt('metro_roundel', rx, 26, { z: platZ + 1, yaw: Math.PI, free: true });
        m.decorAt('bollard_light', rx + 2, 13, { z: platZ + 1, free: true });
        m.decorAt('bollard_light', rx + 2, 25, { z: platZ + 1, free: true });
    }
    for (const lx of [8, 18, 29, 39]) {
        m.decorAt('pendant_lamp', lx, 6, { z: platZ + 2, free: true });
        m.decorAt('pendant_lamp', lx, 33, { z: platZ + 2, free: true });
        m.decorAt('pendant_lamp', lx, 19, { z: platZ + 2, free: true });
    }
    for (const bx of [spanWestX0 + 1, spanEastX0 + 1]) {
        m.decorAt('bollard_light', bx, 15, { z: mezzZ + 1, free: true });
        m.decorAt('bollard_light', bx, 24, { z: mezzZ + 1, free: true });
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
        platY0: 11,
        platY1: 27,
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
