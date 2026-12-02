// Elevated Rapid-Transit Metro Track generator & compiler for `metro_line`.
// Builds an edge-to-edge elevated concrete rail viaduct (z = G + 5) over city blocks with open street
// headroom underneath, twin steel rails on sleepers, overhead catenary portals, elevated station boarding
// platforms with circular Metro Roundel emblems, parked 10-cell modern metro railcar, and vertical pier
// climbing pipes & maintenance ladders.
import { MAT, AIR } from '../voxel/Materials.js';

/**
 * Plan deterministic elevated metro viaduct & station platform footprint during layout generation.
 */
export function planMetroTrack(plot) {
    if (!plot?.metro) return null;
    const { W, mainRow, crossCols = [], datum = 4, insertion = null } = plot;
    if (mainRow == null) return null;

    const y0 = mainRow * 8 + 2;
    const y1 = mainRow * 8 + 5;
    const platY0 = mainRow * 8 + 1;
    const platY1 = mainRow * 8 + 6;
    const x0 = 0;
    const x1 = W - 1;
    const trackZ = datum + 5;
    const insX = insertion?.x ?? 3;

    const platLen = Math.min(14, Math.max(10, W - 24));
    let platX0 = Math.floor((W - platLen) / 2);
    if (insX < W / 2 && platX0 < insX + 7) platX0 = Math.min(W - 10 - platLen, insX + 7);
    if (insX >= W / 2 && platX0 + platLen > insX - 7) platX0 = Math.max(10, insX - 7 - platLen);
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
        trackZ,
        piers,
        inCrossStreetCols: crossCols,
        protectedCoords
    };
}

/**
 * Compile the elevated metro viaduct, steel rails, catenary portals, station platforms, parked metro car,
 * and vertical pier pipes/ladders onto `m.store`.
 */
export function compileMetroTrack(m, metro, layout) {
    if (!metro) return null;
    const s = m.store;
    const G = m.G;
    const { x0, x1, y0, y1, platX0, platX1, platY0, platY1, trackZ, piers = [] } = metro;
    const W = layout.width, D = layout.depth;
    const inCrossCarriageway = x => (metro.inCrossStreetCols || []).some(c => x >= c * 8 && x <= c * 8 + 7);
    const isBuildingAt = (x, y) => (layout.buildings || []).some(b => x >= b.x0 && x < b.x0 + b.w && y >= b.y0 && y < b.y0 + b.d);

    // 1. Structural Piers along viaduct outer curbs + end abutments (grounded to bedrock, keeping street clear).
    const pierSet = new Set();
    for (const px of piers) {
        if (inCrossCarriageway(px)) continue;
        pierSet.add(px);
        for (const py of [y0, y1]) {
            if (!s.inBounds(px, py, trackZ)) continue;
            s.set(px, py, 0, MAT.bedrock);
            for (let z = 1; z < trackZ; z++) s.set(px, py, z, MAT.concrete_wall);
        }
        for (const cy of [y0 + 1, y1 - 1]) {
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

    // Extra support columns under elevated station platform corners (avoiding cross-street carriageways).
    for (const sx of [platX0, Math.floor((platX0 + platX1) / 2), platX1]) {
        if (inCrossCarriageway(sx)) continue;
        for (const py of [platY0, platY1]) {
            if (!s.inBounds(sx, py, trackZ)) continue;
            s.set(sx, py, 0, MAT.bedrock);
            for (let z = 1; z < trackZ; z++) s.set(sx, py, z, MAT.concrete_wall);
        }
    }

    // 2. Elevated Track Viaduct + Ballasted Twin Track Bed (z = trackZ).
    for (let x = x0; x <= x1; x++) {
        const inPlat = x >= platX0 && x <= platX1;
        for (let y = y0; y <= y1; y++) {
            if (!s.inBounds(x, y, trackZ + 3)) continue;
            const isPier = pierSet.has(x) && (y === y0 || y === y1);
            const isCorbel = pierSet.has(x) && (y === y0 + 1 || y === y1 - 1) && x !== x0 && x !== x1;
            if (!isPier) {
                const clearTop = isCorbel ? trackZ - 1 : trackZ;
                if (y === y0 || y === y1) {
                    for (let z = G + 1; z < clearTop; z++) s.set(x, y, z, AIR);
                } else {
                    for (let z = G + 2; z < clearTop; z++) s.set(x, y, z, AIR);
                }
            }
            const isTrack = y === y0 + 1 || y === y0 + 2;
            s.set(x, y, trackZ, isTrack ? MAT.gravel : inPlat ? MAT.tile_dark : MAT.concrete);
            for (let z = trackZ + 1; z <= trackZ + 4 && z < s.height; z++) s.set(x, y, z, AIR);
        }

        if (inPlat) {
            for (const py of [platY0, platY1]) {
                if (!s.inBounds(x, py, trackZ + 3)) continue;
                for (let z = G + 2; z < trackZ; z++) {
                    if (!s.isSolid(x, py, z)) continue;
                    s.set(x, py, z, AIR);
                }
                s.set(x, py, trackZ, MAT.tile_dark);
                for (let z = trackZ + 1; z <= trackZ + 4 && z < s.height; z++) s.set(x, py, z, AIR);
                // Continuous station platform outer safety railings along the elevated drop edge.
                if (x !== x0 && x !== x1) {
                    s.set(x, py, trackZ + 1, MAT.railing);
                    m.ctx.hints[`${x},${py},${trackZ + 1}`] = { railType: 'transit' };
                }
            }
        } else {
            for (const ey of [y0, y1]) {
                const mat = x === x0 || x === x1 ? MAT.concrete_wall : MAT.railing;
                s.set(x, ey, trackZ + 1, mat);
                if (mat === MAT.railing) m.ctx.hints[`${x},${ey},${trackZ + 1}`] = { railType: 'transit' };
            }
        }
    }

    // 3. Parked Elevated Metro Railcar (10 × 2 along center twin tracks at station) BEFORE reserving deck cells.
    const carX = Math.max(4, Math.min(W - 14, platX0 + Math.floor((platX1 - platX0 - 9) / 2)));
    m.vehicle('metro_car', carX, y0 + 1, 'x', 1, null, trackZ);

    // Reserve elevated track & platform surfaces now that the railcar has claimed its cells.
    for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) m.reserve(x, y, x, y);
        if (x >= platX0 && x <= platX1) {
            m.reserve(x, platY0, x, platY0);
            m.reserve(x, platY1, x, platY1);
        }
    }

    // Map-edge buffer stops + circular no-entry signs at x = 0 and x = W - 1.
    for (const ex of [x0, x1]) {
        for (const ty of [y0 + 1, y0 + 2]) {
            s.set(ex, ty, trackZ + 1, MAT.jersey);
            m.decorAt('cordon', ex, ty, { z: trackZ + 2, yaw: Math.PI / 2, free: true });
        }
    }
    if (W >= 8) {
        m.decorAt('no_entry_sign', 1, y0 + 1, { z: trackZ + 1, yaw: Math.PI / 2, free: true });
        m.decorAt('no_entry_sign', W - 2, y0 + 2, { z: trackZ + 1, yaw: -Math.PI / 2, free: true });
    }

    // 4. Vertical Pier Access Pipes & Ladders outside station platforms ascending ground G -> trackZ.
    const candidatePiers = piers.filter(px => px >= 5 && px <= W - 6 && !inCrossCarriageway(px) && (px < platX0 - 1 || px > platX1 + 1));
    const ladderSpots = [];
    for (const px of candidatePiers) {
        if (!ladderSpots.length || px - ladderSpots.at(-1) >= 7) ladderSpots.push(px);
        if (ladderSpots.length >= 4) break;
    }
    if (ladderSpots.length < 3) {
        for (const px of candidatePiers) {
            if (!ladderSpots.includes(px)) ladderSpots.push(px);
            if (ladderSpots.length >= 3) break;
        }
    }
    const ladders = [];
    for (let i = 0; i < ladderSpots.length; i++) {
        const lx = ladderSpots[i];
        const canNorth = y0 - 1 >= 1 && !isBuildingAt(lx, y0 - 1);
        const canSouth = y1 + 1 <= D - 2 && !isBuildingAt(lx, y1 + 1);
        if (!canNorth && !canSouth) continue;
        const useNorth = (i % 2 === 0 && canNorth) || !canSouth;
        const backY = useNorth ? y0 : y1;
        const ladY = useNorth ? y0 - 1 : y1 + 1;
        if (!s.inBounds(lx, ladY, trackZ + 2)) continue;
        if (!s.isSolid(lx, ladY, G)) {
            s.set(lx, ladY, 0, MAT.bedrock);
            for (let z = 1; z <= G; z++) s.set(lx, ladY, z, MAT.concrete);
        }
        for (let z = G + 1; z <= trackZ + 2 && z < s.height; z++) s.set(lx, ladY, z, AIR);
        const usePipe = i % 2 === 0;
        for (let z = G + 1; z <= trackZ; z++) {
            s.set(lx, ladY, z, MAT.ladder);
            if (usePipe) m.ctx.hints[`${lx},${ladY},${z}`] = { piece: 'climb_pipe' };
            ladders.push({ x: lx, y: ladY, z, pipe: usePipe });
        }
        s.set(lx, backY, trackZ + 1, AIR);
        s.set(lx, backY, trackZ + 2, AIR);
    }

    // 5. Steel Running Rails, Overhead Catenary Portals, Platform Bollards & Circular Metro Roundels.
    for (let x = 2; x <= W - 3; x += 2) {
        if (x >= carX && x <= carX + 9) continue;
        m.decorAt('metro_track_tie', x, y0 + 1.5, { z: trackZ + 1, yaw: 0, free: true });
    }
    for (let x = 7; x <= W - 8; x += 10) {
        m.decorAt('metro_catenary', x, y0 + 1.5, { z: trackZ + 1, yaw: 0, free: true });
    }
    for (const rx of [platX0 + 2, platX1 - 2]) {
        m.decorAt('metro_roundel', rx, y0, { z: trackZ + 1, yaw: 0, free: true });
        m.decorAt('metro_roundel', rx, y1, { z: trackZ + 1, yaw: Math.PI, free: true });
    }
    for (const bx of [platX0 + 4, platX1 - 4]) {
        m.decorAt('bollard_light', bx, platY0, { z: trackZ + 1, free: true });
        m.decorAt('bollard_light', bx, platY1, { z: trackZ + 1, free: true });
    }
    // Street-level Metro Roundel totems beside the station underneath.
    for (const [rx, ry, yaw] of [[platX0 + 1, platY0 - 1, Math.PI], [platX1 - 1, platY1 + 1, 0]]) {
        if (s.inBounds(rx, ry, G + 2) && !isBuildingAt(rx, ry) && !s.isSolid(rx, ry, G + 1)) {
            m.decorAt('metro_roundel', rx, ry, { z: G + 1, yaw, free: true });
        }
    }

    if (m.terrainMeta?.dz) {
        for (let x = x0; x <= x1; x++) {
            for (let y = y0; y <= y1; y++) {
                m.terrainMeta.dz[x + y * W] = trackZ - G;
                if (m.terrainMeta.kindMap) m.terrainMeta.kindMap[x + y * W] = 'bridge';
            }
            if (x >= platX0 && x <= platX1) {
                for (const py of [platY0, platY1]) {
                    m.terrainMeta.dz[x + py * W] = trackZ - G;
                    if (m.terrainMeta.kindMap) m.terrainMeta.kindMap[x + py * W] = 'bridge';
                }
            }
        }
    }
    if (m.terrainMeta?.ladders) m.terrainMeta.ladders.push(...ladders);

    return { x0, x1, y0, y1, platX0, platX1, platY0, platY1, trackZ, carX, ladders: ladders.length };
}
