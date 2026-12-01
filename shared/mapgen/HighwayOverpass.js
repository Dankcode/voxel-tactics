// XCOM-style high full-span Highway Overpass generator & compiler for `highway_overpass` and `highway_viaduct`.
// Builds a towering multi-lane concrete highway deck (z = G + 6) stretching cleanly across the entire map (x = 0 .. W - 1)
// with 5 full voxels of open underpass clearance underneath, zero stairways dropping down, heavy concrete piers with
// capital corbels between cross streets, steel cover guardrails, vertical pier access ladders, overhead gantry lights,
// abandoned vehicles & jersey barriers.
import { MAT, AIR } from '../voxel/Materials.js';

/**
 * Plan deterministic full-map elevated overpass footprint during layout generation so piece placement
 * avoids piers and ladder landings while cross streets and canals stay open underneath.
 */
export function planHighwayOverpass(plot) {
    if (!plot?.overpass) return null;
    const { W, mainRow, crossCols = [], datum = 4, insertion = null } = plot;
    if (mainRow == null) return null;

    const y0 = mainRow * 8 + 1;
    const y1 = mainRow * 8 + 6;
    const x0 = 0;
    const x1 = W - 1;
    const deckZ = datum + 6;
    const insX = insertion?.x ?? 3;

    // Cross-street carriageways along crossCols occupy [col*8 .. col*8 + 7]; also stay clear of player drop zone.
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

    // Reserve pier & vertical ladder apron cells along both highway edges so bay pieces never collide with them.
    const protectedCoords = [];
    for (const px of piers) {
        for (let y = y0 - 2; y <= y1 + 2; y++) protectedCoords.push([px, y]);
    }

    return {
        kind: plot.overpass,
        x0, x1, y0, y1,
        deckZ,
        piers,
        inCrossStreetCols: crossCols,
        protectedCoords
    };
}

/**
 * Compile the towering end-to-end XCOM highway overpass onto `m.store` after terrain base and bay pieces.
 * No stairways are used; soldiers ascend from the street via vertical maintenance ladders bolted to support piers.
 */
export function compileHighwayOverpass(m, overpass, layout) {
    if (!overpass) return null;
    const s = m.store;
    const G = m.G;
    const { x0, x1, y0, y1, deckZ, piers = [] } = overpass;
    const W = layout.width;
    const inCrossCarriageway = (x) => (overpass.inCrossStreetCols || []).some(c => x >= c * 8 && x <= c * 8 + 7);

    // 1. Structural Piers along outer deck edges (grounded on bedrock, with corbel capitals supporting the high deck).
    const pierSet = new Set();
    for (const px of piers) {
        if (inCrossCarriageway(px)) continue;
        pierSet.add(px);
        for (const py of [y0, y1]) {
            if (!s.inBounds(px, py, deckZ)) continue;
            s.set(px, py, 0, MAT.bedrock);
            for (let z = 1; z < deckZ; z++) s.set(px, py, z, MAT.concrete_wall);
        }
        // Inner capital corbels right under deck underside (z = deckZ - 1), keeping center lanes completely clear.
        for (const cy of [y0 + 1, y1 - 1]) {
            if (s.inBounds(px, cy, deckZ - 1)) s.set(px, cy, deckZ - 1, MAT.concrete);
        }
    }
    // Full end abutment piers at x = 0 and x = W - 1 outer corners.
    for (const ex of [x0, x1]) {
        for (const py of [y0, y1]) {
            s.set(ex, py, 0, MAT.bedrock);
            for (let z = 1; z < deckZ; z++) s.set(ex, py, z, MAT.concrete_wall);
        }
        pierSet.add(ex);
    }

    // 2. Elevated End-to-End Highway Deck at z = deckZ (5 voxels of open headroom underneath!).
    for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) {
            if (!s.inBounds(x, y, deckZ + 3)) continue;
            const isPier = pierSet.has(x) && (y === y0 || y === y1);
            const isCorbel = pierSet.has(x) && (y === y0 + 1 || y === y1 - 1) && x !== x0 && x !== x1;
            if (!isPier) {
                const clearTop = isCorbel ? deckZ - 1 : deckZ;
                if (y === y0 || y === y1) {
                    for (let z = G + 1; z < clearTop; z++) s.set(x, y, z, AIR);
                } else {
                    // Leave ground-level street cover/vehicles at G + 1 intact while clearing z = G + 2 .. clearTop - 1.
                    for (let z = G + 2; z < clearTop; z++) s.set(x, y, z, AIR);
                }
            }
            const isOuter = y === y0 || y === y1;
            const isStripe = (y === y0 + 2 || y === y0 + 3) && (x % 4 === 1 || x % 4 === 2);
            s.set(x, y, deckZ, isOuter ? MAT.concrete : isStripe && y === y0 + 2 ? MAT.road_mark : MAT.asphalt);
            for (let z = deckZ + 1; z <= deckZ + 4 && z < s.height; z++) s.set(x, y, z, AIR);
            m.reserve(x, y, x, y);
        }

        // Edge guardrails: steel cover railings + concrete jersey dividers every 6 cells along north & south rims.
        for (const ey of [y0, y1]) {
            const mat = x === x0 || x === x1 ? MAT.concrete_wall : (x - x0) % 6 === 3 ? MAT.jersey : MAT.railing;
            s.set(x, ey, deckZ + 1, mat);
        }
    }

    // Map-edge highway cordons at x = 0 and x = W - 1 across deck lanes (leaving ground roads unobstructed below).
    for (const ex of [x0, x1]) {
        for (let y = y0 + 1; y <= y1 - 1; y++) {
            s.set(ex, y, deckZ + 1, MAT.jersey);
            if ((y - y0) % 2 === 1) m.decorAt('cordon', ex, y, { z: deckZ + 2, yaw: Math.PI / 2, free: true });
        }
    }

    // 3. Vertical Pier Maintenance Ladders (3–4 well-spaced shafts ascending from street G up to deckZ).
    const candidatePiers = piers.filter(px => px >= 5 && px <= W - 6 && !inCrossCarriageway(px));
    const ladderSpots = [];
    for (const px of candidatePiers) {
        if (!ladderSpots.length || px - ladderSpots.at(-1) >= 9) ladderSpots.push(px);
        if (ladderSpots.length >= 4) break;
    }
    if (ladderSpots.length < 3) {
        for (const px of candidatePiers) {
            if (!ladderSpots.includes(px)) ladderSpots.push(px);
            if (ladderSpots.length >= 3) break;
        }
    }
    const ladderExitSet = new Set();
    const ladders = [];
    for (let i = 0; i < ladderSpots.length; i++) {
        const lx = ladderSpots[i];
        const useNorth = i % 2 === 0;
        const backY = useNorth ? y0 : y1;
        const ladY = useNorth ? y0 - 1 : y1 + 1;
        if (!s.inBounds(lx, ladY, deckZ + 2)) continue;
        if (!s.isSolid(lx, ladY, G)) {
            s.set(lx, ladY, 0, MAT.bedrock);
            for (let z = 1; z <= G; z++) s.set(lx, ladY, z, MAT.concrete);
        }
        for (let z = G + 1; z <= deckZ + 2 && z < s.height; z++) s.set(lx, ladY, z, AIR);
        for (let z = G + 1; z <= deckZ; z++) {
            s.set(lx, ladY, z, MAT.ladder);
            ladders.push({ x: lx, y: ladY, z });
        }
        // Clear guardrail off top exit cell `(lx, backY, deckZ + 1)` so units step cleanly onto the deck.
        s.set(lx, backY, deckZ + 1, AIR);
        s.set(lx, backY, deckZ + 2, AIR);
        ladderExitSet.add(`${lx},${backY}`);
    }

    // 4. Overhead Highway Gantry Lights along both parapets lighting the high deck.
    for (let x = 6; x <= W - 7; x += 10) {
        if (!ladderExitSet.has(`${x},${y0}`)) {
            m.decorAt('highway_gantry_light', x, y0, { z: deckZ + 1, yaw: 0, free: true });
        }
        const sx = Math.min(W - 5, x + 5);
        if (sx >= 5 && !ladderExitSet.has(`${sx},${y1}`)) {
            m.decorAt('highway_gantry_light', sx, y1, { z: deckZ + 1, yaw: Math.PI, free: true });
        }
    }

    // 5. XCOM-Style Staggered Highway Vehicles & Jersey Barricades along the full span.
    const carSlots = [
        [Math.floor(W * 0.14), y0 + 1],
        [Math.floor(W * 0.36), y0 + 3],
        [Math.floor(W * 0.60), y0 + 1],
        [Math.floor(W * 0.80), y0 + 3]
    ];
    for (let i = 0; i < carSlots.length; i++) {
        const [cx, cy] = carSlots[i];
        if (cx < 3 || cx + 3 >= W - 2) continue;
        if (i % 2 === 1) m.vehicle('abandoned_car', cx, cy, 'x', 1, null, deckZ);
        else m.car(cx, cy, 'x', i === 0 ? 1 : -1, null, deckZ);
    }
    for (const [jx, jy] of [
        [Math.floor(W * 0.25), y0 + 3],
        [Math.floor(W * 0.48), y0 + 1],
        [Math.floor(W * 0.70), y0 + 3],
        [Math.floor(W * 0.90), y0 + 1]
    ]) {
        if (jx >= 3 && jx + 1 <= W - 4) {
            s.set(jx, jy, deckZ + 1, MAT.jersey);
            s.set(jx + 1, jy, deckZ + 1, MAT.jersey);
        }
    }

    if (m.terrainMeta?.dz) {
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
            m.terrainMeta.dz[x + y * W] = deckZ - G;
            if (m.terrainMeta.kindMap) m.terrainMeta.kindMap[x + y * W] = 'bridge';
        }
    }
    if (m.terrainMeta?.ladders) m.terrainMeta.ladders.push(...ladders);

    return { x0, x1, y0, y1, deckZ, ramps: 0, ladders: ladders.length };
}
