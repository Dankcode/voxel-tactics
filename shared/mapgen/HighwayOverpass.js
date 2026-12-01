// XCOM-style high full-span Highway Overpass generator & compiler for `highway_overpass` and `highway_viaduct`.
// Builds a towering multi-lane concrete highway deck (z = G + 6) stretching cleanly across the entire map (x = 0 .. W - 1)
// with 5 full voxels of open underpass clearance underneath, zero stairways dropping down, heavy concrete piers with
// capital corbels between cross streets, steel cover guardrails, vertical climbable pier pipes & ladders, overhead
// gantry lights, simplified highway signs (boards + circular badges), abandoned vehicles & jersey barriers.
import { MAT, AIR } from '../voxel/Materials.js';

/**
 * Plan deterministic full-map elevated overpass footprint during layout generation so piece placement
 * avoids piers and pipe/ladder landings while cross streets and canals stay open underneath.
 */
export function planHighwayOverpass(plot) {
    if (!plot?.overpass) return null;
    const { W, mainRow, crossCols = [], datum = 4, insertion = null } = plot;
    if (mainRow == null) return null;

    const wide = plot.overpass === 'urban';
    const y0 = wide ? mainRow * 8 : mainRow * 8 + 1;
    const y1 = wide ? mainRow * 8 + 7 : mainRow * 8 + 6;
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

    // Reserve pier & vertical pipe/ladder apron cells along both highway edges so bay pieces never collide with them.
    const protectedCoords = [];
    for (const px of piers) {
        for (let y = Math.max(0, y0 - 2); y <= Math.min((plot.D || 40) - 1, y1 + 2); y++) protectedCoords.push([px, y]);
    }

    return {
        kind: plot.overpass,
        wide,
        x0, x1, y0, y1,
        deckZ,
        piers,
        inCrossStreetCols: crossCols,
        protectedCoords
    };
}

/**
 * Compile the towering end-to-end XCOM highway overpass onto `m.store` after terrain base and bay pieces.
 * `highway_overpass` spans a full 8-wide divided interstate with vertical climbing pipes (`climb_pipe`);
 * `highway_viaduct` spans 6-wide above industrial blocks and the N-S canal with alternating pipes & ladders.
 */
export function compileHighwayOverpass(m, overpass, layout) {
    if (!overpass) return null;
    const s = m.store;
    const G = m.G;
    const { x0, x1, y0, y1, deckZ, piers = [], wide = false } = overpass;
    const W = layout.width, D = layout.depth;
    const inCrossCarriageway = (x) => (overpass.inCrossStreetCols || []).some(c => x >= c * 8 && x <= c * 8 + 7);
    const isBuildingAt = (x, y) => (layout.buildings || []).some(b => x >= b.x0 && x < b.x0 + b.w && y >= b.y0 && y < b.y0 + b.d);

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
        for (const cy of [y0 + 1, y1 - 1]) {
            if (s.inBounds(px, cy, deckZ - 1)) s.set(px, cy, deckZ - 1, MAT.concrete);
        }
    }
    for (const ex of [x0, x1]) {
        for (const py of [y0, y1]) {
            s.set(ex, py, 0, MAT.bedrock);
            for (let z = 1; z < deckZ; z++) s.set(ex, py, z, MAT.concrete_wall);
        }
        pierSet.add(ex);
    }

    // 2. Elevated End-to-End Highway Deck at z = deckZ (5 voxels of open headroom underneath!).
    const midMedianA = y0 + 3, midMedianB = y0 + 4;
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
                    for (let z = G + 2; z < clearTop; z++) s.set(x, y, z, AIR);
                }
            }
            const isOuter = y === y0 || y === y1;
            const isMedian = wide && (y === midMedianA || y === midMedianB);
            const dash = x % 4 === 1 || x % 4 === 2;
            const isStripe = dash && (wide ? (y === y0 + 2 || y === y0 + 5) : y === y0 + 2);
            s.set(x, y, deckZ, isOuter || isMedian ? MAT.concrete : isStripe ? MAT.road_mark : MAT.asphalt);
            for (let z = deckZ + 1; z <= deckZ + 4 && z < s.height; z++) s.set(x, y, z, AIR);
        }

        // Edge guardrails: steel cover railings + concrete jersey dividers every 6 cells along north & south rims.
        for (const ey of [y0, y1]) {
            const mat = x === x0 || x === x1 ? MAT.concrete_wall : (x - x0) % 6 === 3 ? MAT.jersey : MAT.railing;
            s.set(x, ey, deckZ + 1, mat);
        }

        // Divided interstate concrete jersey median down center of wide `highway_overpass` (with crossover gaps).
        if (wide && x > x0 + 2 && x < x1 - 2 && x % 8 < 5) {
            s.set(x, midMedianA, deckZ + 1, MAT.jersey);
        }
    }

    // 3. Staggered Highway Vehicles & Concrete Barriers BEFORE reserving deck cells (`m.keep`).
    const carSlots = wide
        ? [
            [Math.floor(W * 0.14), y0 + 1, 1],
            [Math.floor(W * 0.36), y0 + 5, -1],
            [Math.floor(W * 0.58), y0 + 1, 1],
            [Math.floor(W * 0.78), y0 + 5, -1]
        ]
        : [
            [Math.floor(W * 0.14), y0 + 1, 1],
            [Math.floor(W * 0.36), y0 + 3, -1],
            [Math.floor(W * 0.60), y0 + 1, 1],
            [Math.floor(W * 0.80), y0 + 3, -1]
        ];
    for (let i = 0; i < carSlots.length; i++) {
        const [cx, cy, dir] = carSlots[i];
        if (cx < 3 || cx + 3 >= W - 2) continue;
        if (i % 2 === 1) m.vehicle('abandoned_car', cx, cy, 'x', dir, null, deckZ);
        else m.car(cx, cy, 'x', dir, null, deckZ);
    }
    const barrierSlots = wide
        ? [[Math.floor(W * 0.25), y0 + 6], [Math.floor(W * 0.48), y0 + 2], [Math.floor(W * 0.70), y0 + 6], [Math.floor(W * 0.89), y0 + 2]]
        : [[Math.floor(W * 0.25), y0 + 3], [Math.floor(W * 0.48), y0 + 1], [Math.floor(W * 0.70), y0 + 3], [Math.floor(W * 0.90), y0 + 1]];
    for (const [jx, jy] of barrierSlots) {
        if (jx >= 3 && jx + 1 <= W - 4 && !s.isSolid(jx, jy, deckZ + 1) && !s.isSolid(jx + 1, jy, deckZ + 1)) {
            s.set(jx, jy, deckZ + 1, MAT.jersey);
            s.set(jx + 1, jy, deckZ + 1, MAT.jersey);
        }
    }

    // Reserve deck surface now that deck vehicles are placed.
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) m.reserve(x, y, x, y);

    // Map-edge highway cordons + circular no-entry signs at x = 0 and x = W - 1 across deck lanes.
    for (const ex of [x0, x1]) {
        for (let y = y0 + 1; y <= y1 - 1; y++) {
            s.set(ex, y, deckZ + 1, MAT.jersey);
            if ((y - y0) % 2 === 1) m.decorAt('cordon', ex, y, { z: deckZ + 2, yaw: Math.PI / 2, free: true });
        }
    }
    if (W >= 8) {
        m.decorAt('no_entry_sign', 1, y0 + 2, { z: deckZ + 1, yaw: Math.PI / 2, free: true });
        m.decorAt('no_entry_sign', W - 2, wide ? y0 + 5 : y0 + 2, { z: deckZ + 1, yaw: -Math.PI / 2, free: true });
    }

    // 4. Vertical Pier Access Pipes & Ladders (3–4 shafts ascending from ground G up to deckZ).
    const candidatePiers = piers.filter(px => px >= 5 && px <= W - 6 && !inCrossCarriageway(px));
    const ladderSpots = [];
    for (const px of candidatePiers) {
        if (!ladderSpots.length || px - ladderSpots.at(-1) >= 8) ladderSpots.push(px);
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
        const canNorth = y0 - 1 >= 1 && !isBuildingAt(lx, y0 - 1);
        const canSouth = y1 + 1 <= D - 2 && !isBuildingAt(lx, y1 + 1);
        if (!canNorth && !canSouth) continue;
        const useNorth = (i % 2 === 0 && canNorth) || !canSouth;
        const backY = useNorth ? y0 : y1;
        const ladY = useNorth ? y0 - 1 : y1 + 1;
        if (!s.inBounds(lx, ladY, deckZ + 2)) continue;
        if (!s.isSolid(lx, ladY, G)) {
            s.set(lx, ladY, 0, MAT.bedrock);
            for (let z = 1; z <= G; z++) s.set(lx, ladY, z, MAT.concrete);
        }
        for (let z = G + 1; z <= deckZ + 2 && z < s.height; z++) s.set(lx, ladY, z, AIR);
        const usePipe = wide || i % 2 === 0;
        for (let z = G + 1; z <= deckZ; z++) {
            s.set(lx, ladY, z, MAT.ladder);
            if (usePipe) m.ctx.hints[`${lx},${ladY},${z}`] = { piece: 'climb_pipe' };
            ladders.push({ x: lx, y: ladY, z, pipe: usePipe });
        }
        // Clear guardrail off top exit cell `(lx, backY, deckZ + 1)` so units step cleanly onto the deck.
        s.set(lx, backY, deckZ + 1, AIR);
        s.set(lx, backY, deckZ + 2, AIR);
        ladderExitSet.add(`${lx},${backY}`);
    }

    // 5. Overhead Highway Gantry Lights, Simplified Highway Signs, and Circular Speed Signs.
    for (let x = 6; x <= W - 7; x += 10) {
        if (!ladderExitSet.has(`${x},${y0}`)) {
            m.decorAt('highway_gantry_light', x, y0, { z: deckZ + 1, yaw: 0, free: true });
        }
        const sx = Math.min(W - 5, x + 5);
        if (sx >= 5 && !ladderExitSet.has(`${sx},${y1}`)) {
            m.decorAt('highway_gantry_light', sx, y1, { z: deckZ + 1, yaw: Math.PI, free: true });
        }
    }
    const pickRimX = (tx, y) => {
        for (let d = 0; d <= 3; d++) {
            for (const cx of [tx + d, tx - d]) {
                if (cx >= 4 && cx <= W - 5 && !ladderExitSet.has(`${cx},${y}`)) return cx;
            }
        }
        return tx;
    };
    const g1x = pickRimX(Math.floor(W * 0.28), y0);
    const g2x = pickRimX(Math.floor(W * 0.72), y1);
    const exX = pickRimX(Math.floor(W * 0.5), y0);
    m.decorAt('highway_gantry_sign', g1x, y0, { z: deckZ + 1, yaw: 0, free: true });
    m.decorAt('highway_gantry_sign', g2x, y1, { z: deckZ + 1, yaw: Math.PI, free: true });
    m.decorAt('highway_exit_sign', exX, y0, { z: deckZ + 1, yaw: -Math.PI / 2, free: true });
    m.decorAt('speed_sign', pickRimX(8, y0), y0, { z: deckZ + 1, yaw: -Math.PI / 2, free: true });
    m.decorAt('speed_sign', pickRimX(W - 9, y1), y1, { z: deckZ + 1, yaw: Math.PI / 2, free: true });

    if (m.terrainMeta?.dz) {
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
            m.terrainMeta.dz[x + y * W] = deckZ - G;
            if (m.terrainMeta.kindMap) m.terrainMeta.kindMap[x + y * W] = 'bridge';
        }
    }
    if (m.terrainMeta?.ladders) m.terrainMeta.ladders.push(...ladders);

    return { x0, x1, y0, y1, wide, deckZ, ramps: 0, ladders: ladders.length };
}
