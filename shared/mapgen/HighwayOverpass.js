// High full-span Highway Overpass generator & compiler for `highway_overpass` and `highway_viaduct`.
// Builds a towering multi-lane concrete highway deck (z = G + 6) stretching cleanly across the entire map (x = 0 .. W - 1)
// with open underpass headroom underneath, widely spaced heavy concrete Y-scaffolds grounded cleanly on the street/earth,
// steel cover guardrails, occasional vertical climbable pier pipes, overhead gantry lights, simplified highway signs,
// and staggered abandoned vehicles (without random mid-lane barricades).
import { MAT, AIR } from '../voxel/Materials.js';

/**
 * Plan deterministic full-map elevated overpass footprint during layout generation so piece placement
 * avoids Y-piers and occasional pipe landings while cross streets and canals stay open underneath.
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
    const inCrossStreet = x => crossCols.some(col => (x >= col * 8 && x <= col * 8 + 7) || (x + 1 >= col * 8 && x + 1 <= col * 8 + 7));
    const nearInsertion = x => Math.abs(x - insX) <= 3 || Math.abs(x + 1 - insX) <= 3;

    // Fewer, grander Y-piers widely spaced across the map (2–3 across 48 cells).
    const piers = [];
    for (let x = 9; x <= W - 10; x += 16) {
        let px = x;
        if (inCrossStreet(px) || nearInsertion(px)) {
            let found = null;
            for (const off of [-2, 2, -4, 4, -6, 6]) {
                const cand = x + off;
                if (cand >= 6 && cand <= W - 8 && !inCrossStreet(cand) && !nearInsertion(cand)) { found = cand; break; }
            }
            if (found == null) continue;
            px = found;
        }
        if (piers.length && Math.abs(px - piers.at(-1)) < 11) continue;
        piers.push(px);
    }
    if (piers.length < 2) {
        for (const fallback of [Math.floor(W * 0.22), Math.floor(W * 0.54), Math.floor(W * 0.78)]) {
            if (fallback >= 5 && fallback <= W - 7 && !inCrossStreet(fallback) && !nearInsertion(fallback) && !piers.some(p => Math.abs(p - fallback) < 9)) {
                piers.push(fallback);
            }
            if (piers.length >= 2) break;
        }
        piers.sort((a, b) => a - b);
    }

    // Reserve Y-pier central stem & ladder landing apron cells so bay pieces never collide with them.
    const protectedCoords = [];
    const midA = wide ? y0 + 3 : y0 + 2;
    const midB = wide ? y0 + 4 : y0 + 3;
    for (const px of piers) {
        for (let dx = -1; dx <= 2; dx++) {
            for (let y = Math.max(0, midA - 1); y <= Math.min((plot.D || 40) - 1, midB + 1); y++) {
                const x = px + dx;
                if (x >= 0 && x < W) protectedCoords.push([x, y]);
            }
        }
    }

    return {
        kind: plot.overpass,
        wide,
        x0, x1, y0, y1,
        midA, midB,
        deckZ,
        piers,
        inCrossStreetCols: crossCols,
        protectedCoords
    };
}

/**
 * Compile the towering end-to-end highway overpass onto `m.store` after terrain base and bay pieces.
 * Uses widely spaced large concrete Y-scaffolds grounded cleanly on the surface (never digging through earth)
 * and occasional vertical climbing pipes along the central piers.
 */
export function compileHighwayOverpass(m, overpass, layout) {
    if (!overpass) return null;
    const s = m.store;
    const G = m.G;
    const { x0, x1, y0, y1, deckZ, piers = [], wide = false } = overpass;
    const midA = overpass.midA ?? (wide ? y0 + 3 : y0 + 2);
    const midB = overpass.midB ?? (wide ? y0 + 4 : y0 + 3);
    const W = layout.width, D = layout.depth;
    const inCrossCarriageway = x => (overpass.inCrossStreetCols || []).some(c => x >= c * 8 && x <= c * 8 + 7);
    const isBuildingAt = (x, y) => (layout.buildings || []).some(b => x >= b.x0 && x < b.x0 + b.w && y >= b.y0 && y < b.y0 + b.d);

    const surfaceTop = (x, y) => {
        for (let z = Math.min(s.height - 1, deckZ - 3); z >= 1; z--) {
            if (s.isSolid(x, y, z) && s.get(x, y, z) !== MAT.water) return z;
        }
        return G;
    };

    // Clear the underpass air volume first so wide street lanes under the deck remain completely passable.
    for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) {
            if (!s.inBounds(x, y, deckZ + 3)) continue;
            const groundZ = surfaceTop(x, y);
            for (let z = groundZ + 1; z < deckZ; z++) s.set(x, y, z, AIR);
        }
    }

    // 1. Large, widely spaced Concrete Y-Scaffolds (2×2 central stem grounded ON street/earth + high flared Y-arms).
    const builtPiers = [];
    for (const px of piers) {
        if (inCrossCarriageway(px) || inCrossCarriageway(px + 1)) continue;
        if (px < 3 || px + 1 > W - 4) continue;
        if (s.get(px, midA, G) === MAT.water || s.get(px, midB, G) === MAT.water) continue;
        builtPiers.push(px);

        for (const sx of [px, px + 1]) {
            for (const sy of [midA, midB]) {
                if (!s.inBounds(sx, sy, deckZ)) continue;
                const surfZ = surfaceTop(sx, sy);
                // Anchor base collar strictly above ground without digging through earth below surfZ.
                for (let z = surfZ + 1; z <= deckZ - 1; z++) s.set(sx, sy, z, MAT.concrete_wall);
            }
            // High flared Y-arms & capital beam supporting full width under deckZ (above unit headroom!).
            for (let y = y0 + 1; y <= y1 - 1; y++) {
                if (s.inBounds(sx, y, deckZ - 2)) s.set(sx, y, deckZ - 2, MAT.concrete);
            }
            for (let y = y0; y <= y1; y++) {
                if (s.inBounds(sx, y, deckZ - 1)) s.set(sx, y, deckZ - 1, MAT.concrete);
            }
        }
        // Sculpted diagonal concrete Y-struts flaring outward from both sides of the central stem.
        if (deckZ - 3 >= G + 2) {
            m.decorAt('highway_y_strut', px + 0.5, midA - 0.5, { z: deckZ - 3, yaw: Math.PI, free: true });
            m.decorAt('highway_y_strut', px + 0.5, midB + 0.5, { z: deckZ - 3, yaw: 0, free: true });
        }
    }

    // 2. Elevated End-to-End Highway Deck at z = deckZ (clean continuous asphalt + outer parapets & center divider).
    for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) {
            if (!s.inBounds(x, y, deckZ + 3)) continue;
            const isOuter = y === y0 || y === y1;
            const isMedian = wide && (y === midA || y === midB);
            s.set(x, y, deckZ, isOuter || isMedian ? MAT.concrete : MAT.asphalt);
            for (let z = deckZ + 1; z <= deckZ + 4 && z < s.height; z++) s.set(x, y, z, AIR);
        }

        // Outer guardrails: continuous highway W-beam cover railings (with solid map-edge anchors).
        for (const ey of [y0, y1]) {
            const mat = x === x0 || x === x1 ? MAT.concrete_wall : MAT.railing;
            s.set(x, ey, deckZ + 1, mat);
            if (mat === MAT.railing) m.ctx.hints[`${x},${ey},${deckZ + 1}`] = { railType: 'highway' };
        }

        // Divided interstate concrete median barrier down center of wide `highway_overpass` (with clean crossover gaps).
        if (wide && x > x0 + 3 && x < x1 - 3 && x % 10 < 7) {
            s.set(x, midA, deckZ + 1, MAT.jersey);
        }
    }

    // 3. Staggered Highway Vehicles along driving lanes BEFORE reserving deck cells (`m.keep`).
    //    No random mid-lane jersey roadblocks — vehicles provide realistic highway cover.
    const carSlots = wide
        ? [
            [Math.floor(W * 0.14), y0 + 1, 1],
            [Math.floor(W * 0.40), y0 + 5, -1],
            [Math.floor(W * 0.66), y0 + 1, 1],
            [Math.floor(W * 0.84), y0 + 5, -1]
        ]
        : [
            [Math.floor(W * 0.16), y0 + 1, 1],
            [Math.floor(W * 0.44), y0 + 3, -1],
            [Math.floor(W * 0.74), y0 + 1, 1]
        ];
    for (let i = 0; i < carSlots.length; i++) {
        const [cx, cy, dir] = carSlots[i];
        if (cx < 4 || cx + 4 >= W - 3) continue;
        if (i % 2 === 1) m.vehicle('abandoned_car', cx, cy, 'x', dir, null, deckZ);
        else m.car(cx, cy, 'x', dir, null, deckZ);
    }

    // Reserve deck driving/median footprint so other street props never overlap.
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) m.reserve(x, y, x, y);

    // Map-edge highway closures + circular no-entry signs at x = 0 and x = W - 1 across deck lanes.
    for (const ex of [x0, x1]) {
        for (let y = y0 + 1; y <= y1 - 1; y++) {
            s.set(ex, y, deckZ + 1, MAT.jersey);
            if ((y - y0) % 2 === 1) m.decorAt('cordon', ex, y, { z: deckZ + 2, yaw: Math.PI / 2, free: true });
        }
    }
    if (W >= 8) {
        m.decorAt('no_entry_sign', 1, y0 + 2, { z: deckZ + 1, yaw: Math.PI / 2, free: true, mounted: true });
        m.decorAt('no_entry_sign', W - 2, wide ? y0 + 5 : y0 + 2, { z: deckZ + 1, yaw: -Math.PI / 2, free: true, mounted: true });
    }

    // 4. Occasional Vertical Pier Climbing Pipes (1–2 shafts bolted right onto the Y-pier central stem).
    const pipePiers = builtPiers.length <= 2 ? builtPiers.slice() : [builtPiers[0], builtPiers.at(-1)];
    const pipeExitSet = new Set();
    const ladders = [];
    for (let i = 0; i < pipePiers.length; i++) {
        const px = pipePiers[i];
        const py = i % 2 === 0 ? midA : midB;
        const candidates = [px - 1, px + 2];
        const lx = candidates.find(cx => cx >= 2 && cx <= W - 3 && !inCrossCarriageway(cx) && !isBuildingAt(cx, py) && s.get(cx, py, G) !== MAT.water);
        if (lx == null || !s.inBounds(lx, py, deckZ + 2)) continue;
        const surfZ = surfaceTop(lx, py);
        if (!s.isSolid(lx, py, surfZ)) continue;

        // Solid concrete pier column directly behind `(lx, py)` up to `deckZ` ensures clean pipe attachment & deck exit.
        const backX = lx < px ? px : px + 1;
        for (let z = surfZ + 1; z <= deckZ; z++) {
            if (!s.isSolid(backX, py, z)) s.set(backX, py, z, MAT.concrete_wall);
        }
        s.set(backX, py, deckZ, wide && (py === midA || py === midB) ? MAT.concrete : MAT.asphalt);
        // Open median barrier above the pipe head so climbing units step straight onto adjacent highway lanes!
        s.set(backX, py, deckZ + 1, AIR);
        s.set(backX, py, deckZ + 2, AIR);
        for (const adjY of [py - 1, py + 1]) {
            if (adjY >= y0 && adjY <= y1 && s.get(backX, adjY, deckZ + 1) === MAT.jersey) {
                s.set(backX, adjY, deckZ + 1, AIR);
            }
        }
        for (let z = surfZ + 1; z <= deckZ + 2 && z < s.height; z++) s.set(lx, py, z, AIR);
        for (let z = surfZ + 1; z <= deckZ; z++) {
            s.set(lx, py, z, MAT.ladder);
            m.ctx.hints[`${lx},${py},${z}`] = { piece: 'climb_pipe' };
            ladders.push({ x: lx, y: py, z, pipe: true });
        }
        pipeExitSet.add(`${backX},${py}`);
    }

    // 5. Overhead Highway Gantry Lights, Simplified Highway Signs, and Circular Speed Signs.
    for (let x = 8; x <= W - 9; x += 14) {
        m.decorAt('highway_gantry_light', x, y0, { z: deckZ + 1, yaw: 0, free: true });
        const sx = Math.min(W - 6, x + 7);
        if (sx >= 6) m.decorAt('highway_gantry_light', sx, y1, { z: deckZ + 1, yaw: Math.PI, free: true });
    }
    const g1x = Math.max(5, Math.floor(W * 0.28));
    const g2x = Math.min(W - 6, Math.floor(W * 0.72));
    const exX = Math.floor(W * 0.5);
    m.decorAt('highway_gantry_sign', g1x, y0, { z: deckZ + 1, yaw: 0, free: true });
    m.decorAt('highway_gantry_sign', g2x, y1, { z: deckZ + 1, yaw: Math.PI, free: true });
    m.decorAt('highway_exit_sign', exX, y0, { z: deckZ + 1, yaw: -Math.PI / 2, free: true, mounted: true });
    m.decorAt('speed_sign', Math.max(4, Math.min(W - 5, 8)), y0, { z: deckZ + 1, yaw: -Math.PI / 2, free: true, mounted: true });
    m.decorAt('speed_sign', Math.max(4, Math.min(W - 5, W - 9)), y1, { z: deckZ + 1, yaw: Math.PI / 2, free: true, mounted: true });

    if (m.terrainMeta?.dz) {
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
            m.terrainMeta.dz[x + y * W] = deckZ - G;
            if (m.terrainMeta.kindMap) m.terrainMeta.kindMap[x + y * W] = 'bridge';
        }
    }
    if (m.terrainMeta?.ladders) m.terrainMeta.ladders.push(...ladders);

    return {
        x0, x1, y0, y1,
        wide, deckZ,
        piers: builtPiers.length,
        ramps: 0,
        ladders: ladders.length
    };
}
