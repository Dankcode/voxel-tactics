import { MAT, AIR } from '../voxel/Materials.js';

export function planHighwayOverpass(plot) {
    if (!plot?.overpass) return null;
    const { W, mainRow, crossCols = [], datum = 4, insertion = null } = plot;
    if (mainRow == null) return null;

    const wide = plot.overpass === 'urban';
    const legNorth = mainRow * 8;
    const legSouth = mainRow * 8 + 7;
    const y0 = wide ? legNorth : legNorth + 1;
    const y1 = wide ? legSouth : legSouth - 1;
    const x0 = 0;
    const x1 = W - 1;
    const deckZ = datum + 6;
    const insX = insertion?.x ?? 3;

    const inCrossStreet = x => crossCols.some(col => x >= col * 8 && x <= col * 8 + 7);
    const nearInsertion = x => Math.abs(x - insX) <= 3;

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

    const protectedCoords = [];
    const midA = wide ? y0 + 3 : y0 + 2;
    const midB = wide ? y0 + 4 : y0 + 3;
    for (const px of piers) {
        for (let dx = -1; dx <= 1; dx++) {
            for (const py of [legNorth, legSouth]) {
                const x = px + dx;
                if (x >= 0 && x < W && py >= 0 && py < (plot.D || 40)) protectedCoords.push([x, py]);
            }
        }
    }

    return {
        kind: plot.overpass,
        wide,
        x0, x1, y0, y1,
        legNorth, legSouth,
        midA, midB,
        deckZ,
        piers,
        inCrossStreetCols: crossCols,
        protectedCoords
    };
}

export function compileHighwayOverpass(m, overpass, layout) {
    if (!overpass) return null;
    const s = m.store;
    const G = m.G;
    const { x0, x1, y0, y1, deckZ, piers = [], wide = false } = overpass;
    const legNorth = overpass.legNorth ?? (wide ? y0 : y0 - 1);
    const legSouth = overpass.legSouth ?? (wide ? y1 : y1 + 1);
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

    for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) {
            if (!s.inBounds(x, y, deckZ + 3)) continue;
            const groundZ = surfaceTop(x, y);
            for (let z = groundZ + 1; z < deckZ; z++) s.set(x, y, z, AIR);
        }
    }

    const builtPiers = [];
    for (const px of piers) {
        if (inCrossCarriageway(px)) continue;
        if (px < 3 || px > W - 4) continue;
        if (legNorth < 0 || legSouth >= D) continue;
        if (isBuildingAt(px, legNorth) || isBuildingAt(px, legSouth)) continue;
        if (s.get(px, legNorth, G) === MAT.water || s.get(px, legSouth, G) === MAT.water) continue;
        builtPiers.push(px);

        for (const sy of [legNorth, legSouth]) {
            if (!s.inBounds(px, sy, deckZ)) continue;
            const surfZ = surfaceTop(px, sy);
            for (let z = surfZ + 1; z <= deckZ - 1; z++) s.set(px, sy, z, MAT.concrete);
        }
        for (let y = legNorth; y <= legSouth; y++) {
            if (s.inBounds(px, y, deckZ - 1)) s.set(px, y, deckZ - 1, MAT.concrete);
        }

        if (deckZ - 3 >= G + 2) {
            m.decorAt('highway_portal_bent', px, (legNorth + legSouth) / 2, { z: deckZ - 1, yaw: 0, free: true });
        }
    }

    for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) {
            if (!s.inBounds(x, y, deckZ + 3)) continue;
            s.set(x, y, deckZ, MAT.asphalt);
            for (let z = deckZ + 1; z <= deckZ + 4 && z < s.height; z++) s.set(x, y, z, AIR);
        }

        for (const ey of [y0, y1]) {
            s.set(x, ey, deckZ + 1, MAT.jersey);
        }

        if (wide && x > x0 + 3 && x < x1 - 3 && x % 10 < 7) {
            s.set(x, midA, deckZ + 1, MAT.jersey);
        }
    }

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

    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) m.reserve(x, y, x, y);

    const pipePiers = builtPiers.length <= 2 ? builtPiers.slice() : [builtPiers[0], builtPiers.at(-1)];
    const ladders = [];
    for (let i = 0; i < pipePiers.length; i++) {
        const px = pipePiers[i];
        const py = i % 2 === 0 ? legNorth : legSouth;
        const candidates = [px - 1, px + 1];
        const lx = candidates.find(cx => cx >= 2 && cx <= W - 3 && !inCrossCarriageway(cx) && !isBuildingAt(cx, py) && s.get(cx, py, G) !== MAT.water);
        if (lx == null || !s.inBounds(lx, py, deckZ + 2)) continue;
        const surfZ = surfaceTop(lx, py);
        if (!s.isSolid(lx, py, surfZ)) continue;

        for (let z = surfZ + 1; z < deckZ; z++) {
            if (!s.isSolid(px, py, z)) s.set(px, py, z, MAT.concrete);
        }
        s.set(px, py, deckZ, wide ? MAT.asphalt : MAT.concrete);
        s.set(px, py, deckZ + 1, AIR);
        s.set(px, py, deckZ + 2, AIR);
        if (!wide) {
            const edgeY = py === legNorth ? y0 : y1;
            if (s.get(px, edgeY, deckZ + 1) === MAT.jersey) s.set(px, edgeY, deckZ + 1, AIR);
        }
        for (let z = surfZ + 1; z <= deckZ + 2 && z < s.height; z++) s.set(lx, py, z, AIR);
        for (let z = surfZ + 1; z <= deckZ; z++) {
            s.set(lx, py, z, MAT.ladder);
            m.ctx.hints[`${lx},${py},${z}`] = { piece: 'climb_pipe' };
            ladders.push({ x: lx, y: py, z, pipe: true });
        }
    }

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
        legNorth, legSouth,
        wide, deckZ,
        piers: builtPiers.length,
        ramps: 0,
        ladders: ladders.length
    };
}
