import { MAT, AIR } from '../voxel/Materials.js';

export function planMetroTrack(plot) {
    if (!plot?.metro) return null;
    const { W, mainRow, crossCols = [], datum = 4, insertion = null } = plot;
    if (mainRow == null) return null;

    const y0 = mainRow * 8;
    const y1 = mainRow * 8 + 7;
    const platY0 = y0;
    const islandY0 = y0 + 3;
    const islandY1 = y0 + 4;
    const platY1 = y1;
    const trackNorthY0 = y0 + 1;
    const trackSouthY0 = y0 + 5;
    const x0 = 0;
    const x1 = W - 1;
    const trackZ = datum + 5;
    const platZ = trackZ + 1;
    const insX = insertion?.x ?? 3;

    const platLen = Math.min(18, Math.max(12, W - 20));
    let platX0 = Math.floor((W - platLen) / 2);
    if (insX < W / 2 && platX0 < insX + 8) platX0 = Math.min(W - 8 - platLen, insX + 8);
    if (insX >= W / 2 && platX0 + platLen > insX - 8) platX0 = Math.max(8, insX - 8 - platLen);
    const platX1 = platX0 + platLen - 1;

    const inCrossStreet = x => crossCols.some(col => x >= col * 8 && x <= col * 8 + 7);
    const nearInsertion = x => Math.abs(x - insX) <= 3;

    const piers = [];
    for (let x = 5; x <= W - 6; x += 7) {
        let px = x;
        if (inCrossStreet(px) || nearInsertion(px)) {
            if (px - 2 >= 5 && !inCrossStreet(px - 2) && !nearInsertion(px - 2)) px -= 2;
            else if (px + 2 <= W - 6 && !inCrossStreet(px + 2) && !nearInsertion(px + 2)) px += 2;
            else continue;
        }
        if (piers.length && Math.abs(px - piers.at(-1)) < 5) continue;
        piers.push(px);
    }

    const protectedCoords = [];
    for (const px of piers) {
        for (let y = mainRow * 8; y <= mainRow * 8 + 7; y++) protectedCoords.push([px, y]);
    }

    return {
        kind: plot.metro,
        x0, x1, y0, y1,
        platX0, platX1, platY0, platY1,
        islandY0, islandY1,
        trackNorthY0, trackSouthY0,
        trackZ, platZ,
        piers,
        inCrossStreetCols: crossCols,
        protectedCoords
    };
}

export function compileMetroTrack(m, metro, layout) {
    if (!metro) return null;
    const s = m.store;
    const G = m.G;
    const { x0, x1, y0, y1, platX0, platX1, platY0, platY1, islandY0, islandY1, trackNorthY0, trackSouthY0, trackZ, piers = [] } = metro;
    const platZ = metro.platZ ?? (trackZ + 1);
    const W = layout.width, D = layout.depth;
    const inCrossCarriageway = x => (metro.inCrossStreetCols || []).some(c => x >= c * 8 && x <= c * 8 + 7);
    const isBuildingAt = (x, y) => (layout.buildings || []).some(b => x >= b.x0 && x < b.x0 + b.w && y >= b.y0 && y < b.y0 + b.d);

    const pierSet = new Set();
    for (const px of piers) {
        if (inCrossCarriageway(px)) continue;
        pierSet.add(px);
        for (const py of [y0, y1]) {
            if (!s.inBounds(px, py, trackZ)) continue;
            s.set(px, py, 0, MAT.bedrock);
            for (let z = 1; z < trackZ; z++) s.set(px, py, z, MAT.concrete_wall);
        }
        for (const cy of [islandY0, islandY1]) {
            if (s.inBounds(px, cy, trackZ - 1)) s.set(px, cy, trackZ - 1, MAT.concrete);
        }
    }
    for (const ex of [x0, x1]) {
        for (const py of [y0, y1]) {
            s.set(ex, py, 0, MAT.bedrock);
            for (let z = 1; z < trackZ; z++) s.set(ex, py, z, MAT.concrete_wall);
        }
        pierSet.add(ex);
    }

    for (const sx of [platX0, Math.floor((platX0 + platX1) / 2), platX1]) {
        if (inCrossCarriageway(sx)) continue;
        for (const py of [platY0, platY1]) {
            if (!s.inBounds(sx, py, trackZ)) continue;
            s.set(sx, py, 0, MAT.bedrock);
            for (let z = 1; z < trackZ; z++) s.set(sx, py, z, MAT.concrete_wall);
        }
    }

    for (let x = x0; x <= x1; x++) {
        const inPlat = x >= platX0 && x <= platX1;
        for (let y = y0; y <= y1; y++) {
            if (!s.inBounds(x, y, platZ + 3)) continue;
            const isPier = pierSet.has(x) && (y === y0 || y === y1);
            if (!isPier) {
                for (let z = G + 2; z < trackZ; z++) s.set(x, y, z, AIR);
            }
            const inTrackNorth = y === trackNorthY0 || y === trackNorthY0 + 1;
            const inTrackSouth = y === trackSouthY0 || y === trackSouthY0 + 1;
            const isIsland = y === islandY0 || y === islandY1;
            const isOuterPlat = y === platY0 || y === platY1;
            if (inTrackNorth || inTrackSouth) {
                s.set(x, y, trackZ, MAT.gravel);
                for (let z = trackZ + 1; z <= platZ + 3 && z < s.height; z++) s.set(x, y, z, AIR);
            } else if (isIsland) {
                if (inPlat) {
                    s.set(x, y, trackZ, MAT.concrete);
                    s.set(x, y, platZ, MAT.tile_dark);
                    for (let z = platZ + 1; z <= platZ + 3 && z < s.height; z++) s.set(x, y, z, AIR);
                } else {
                    s.set(x, y, trackZ, MAT.concrete);
                    for (let z = trackZ + 1; z <= platZ + 3 && z < s.height; z++) s.set(x, y, z, AIR);
                }
            } else if (isOuterPlat) {
                if (inPlat) {
                    s.set(x, y, trackZ, MAT.concrete);
                    s.set(x, y, platZ, MAT.tile_dark);
                    for (let z = platZ + 1; z <= platZ + 3 && z < s.height; z++) s.set(x, y, z, AIR);
                    if (x !== x0 && x !== x1) {
                        s.set(x, y, platZ + 1, MAT.railing);
                        m.ctx.hints[`${x},${y},${platZ + 1}`] = { railType: 'transit' };
                    }
                } else {
                    s.set(x, y, trackZ, MAT.concrete);
                    for (let z = trackZ + 1; z <= platZ + 3 && z < s.height; z++) s.set(x, y, z, AIR);
                    const mat = x === x0 || x === x1 ? MAT.concrete_wall : MAT.railing;
                    s.set(x, y, trackZ + 1, mat);
                    if (mat === MAT.railing) m.ctx.hints[`${x},${y},${trackZ + 1}`] = { railType: 'transit' };
                }
            }
        }
    }

    for (const bx of [platX0, platX1]) {
        const towardWest = bx === platX0;
        const stepX = towardWest ? 1 : -1;
        const stairsBaseX = towardWest ? bx - (platZ - G) : bx + (platZ - G);
        for (const sy of [platY0, platY1]) {
            if (stairsBaseX < 2 || stairsBaseX > W - 3 || isBuildingAt(stairsBaseX, sy)) continue;
            let ok = true;
            for (let i = 0; i < platZ - G; i++) {
                const sx = stairsBaseX + stepX * i;
                if (sx < 1 || sx >= W - 1 || isBuildingAt(sx, sy)) { ok = false; break; }
            }
            if (!ok) continue;
            for (let i = 0; i < platZ - G; i++) {
                const sx = stairsBaseX + stepX * i;
                const sz = G + 1 + i;
                for (let z = 1; z < sz; z++) s.set(sx, sy, z, MAT.concrete);
                s.set(sx, sy, sz, MAT.steel_stair);
                m.ctx.hints[`${sx},${sy},${sz}`] = { stairYaw: stepX > 0 ? 0 : Math.PI };
                for (let z = sz + 1; z <= platZ + 3 && z < s.height; z++) s.set(sx, sy, z, AIR);
            }
            s.set(bx, sy, platZ + 1, AIR);
        }
    }

    for (const cy of [islandY0, islandY1]) {
        for (const sx of [platX0, platX1]) {
            s.set(sx, cy, platZ, MAT.steel_stair);
            m.ctx.hints[`${sx},${cy},${platZ}`] = { stairYaw: sx === platX0 ? Math.PI : 0 };
        }
    }

    const ladderPiers = piers.filter(px => px >= 5 && px <= W - 6 && !inCrossCarriageway(px) && (px < platX0 - 6 || px > platX1 + 6));
    const ladders = [];
    for (let i = 0; i < Math.min(2, ladderPiers.length); i++) {
        const lx = ladderPiers[i], useNorth = i % 2 === 0;
        const backY = useNorth ? y0 : y1, ladY = useNorth ? y0 - 1 : y1 + 1;
        if (!s.inBounds(lx, ladY, trackZ + 2) || isBuildingAt(lx, ladY)) continue;
        if (!s.isSolid(lx, ladY, G)) {
            s.set(lx, ladY, 0, MAT.bedrock);
            for (let z = 1; z <= G; z++) s.set(lx, ladY, z, MAT.concrete);
        }
        for (let z = G + 1; z <= trackZ + 2 && z < s.height; z++) s.set(lx, ladY, z, AIR);
        for (let z = G + 1; z <= trackZ; z++) {
            s.set(lx, ladY, z, MAT.ladder);
            m.ctx.hints[`${lx},${ladY},${z}`] = { piece: 'climb_pipe' };
            ladders.push({ x: lx, y: ladY, z, pipe: true });
        }
        s.set(lx, backY, trackZ + 1, AIR);
        s.set(lx, backY, trackZ + 2, AIR);
    }

    const carNorthX = Math.max(4, Math.min(W - 14, platX0 + 1));
    const carSouthX = Math.max(4, Math.min(W - 14, platX1 - 9));
    m.vehicle('metro_car', carNorthX, trackNorthY0, 'x', 1, null, trackZ);
    m.vehicle('metro_car', carSouthX, trackSouthY0, 'x', -1, null, trackZ);

    for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) m.reserve(x, y, x, y);
    }

    for (let x = 2; x <= W - 3; x += 2) {
        if (!(x >= carNorthX && x <= carNorthX + 9)) {
            m.decorAt('metro_track_tie', x, trackNorthY0 + 0.5, { z: trackZ + 1, yaw: 0, free: true });
        }
        if (!(x >= carSouthX && x <= carSouthX + 9)) {
            m.decorAt('metro_track_tie', x, trackSouthY0 + 0.5, { z: trackZ + 1, yaw: 0, free: true });
        }
    }
    for (let x = 7; x <= W - 8; x += 12) {
        m.decorAt('metro_catenary', x, trackNorthY0 + 0.5, { z: trackZ + 1, yaw: 0, free: true });
        m.decorAt('metro_catenary', x, trackSouthY0 + 0.5, { z: trackZ + 1, yaw: Math.PI, free: true });
    }
    for (const rx of [platX0 + 2, platX1 - 2]) {
        m.decorAt('metro_roundel', rx, platY0, { z: platZ + 1, yaw: 0, free: true });
        m.decorAt('metro_roundel', rx, platY1, { z: platZ + 1, yaw: Math.PI, free: true });
    }
    for (const bx of [platX0 + 4, platX1 - 4]) {
        m.decorAt('bollard_light', bx, platY0, { z: platZ + 1, free: true });
        m.decorAt('bollard_light', bx, platY1, { z: platZ + 1, free: true });
    }

    if (m.terrainMeta?.dz) {
        for (let x = x0; x <= x1; x++) {
            for (let y = y0; y <= y1; y++) {
                m.terrainMeta.dz[x + y * W] = (y === platY0 || y === platY1 || y === islandY0 || y === islandY1) && x >= platX0 && x <= platX1 ? platZ - G : trackZ - G;
                if (m.terrainMeta.kindMap) m.terrainMeta.kindMap[x + y * W] = 'bridge';
            }
        }
    }

    if (m.terrainMeta?.ladders) m.terrainMeta.ladders.push(...ladders);

    return { x0, x1, y0, y1, platX0, platX1, platY0, platY1, trackZ, platZ, carNorthX, carSouthX, ladders: ladders.length };
}
