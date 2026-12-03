import { MATERIALS, AIR } from '../voxel/Materials.js';
import { WALL_KEYS } from '../voxel/ConnectedShapes.js';

export const TERRAIN_KEYS = new Set([
    'lawn', 'grass', 'forest_floor', 'soil', 'sand', 'snow', 'gravel',
    'asphalt', 'road_mark', 'road', 'cobble', 'paving', 'concrete',
    'road_slope', 'cobble_slope'
]);

export const NATURAL_KEYS = new Set([
    'lawn', 'grass', 'forest_floor', 'soil', 'sand', 'snow', 'gravel'
]);

const PIN_ABOVE_KEYS = new Set([
    ...WALL_KEYS, 'glass', 'door', 'door_open', 'door_locked', 'lantern',
    'stairs_stone', 'stairs_wood', 'steel_stair', 'sidewalk_stair',
    'ladder', 'railing', 'grate', 'steel_post', 'jersey',
    'water', 'deep_water', 'ice', 'deep_ice', 'lava',
    'planter', 'privacy_fence', 'fence', 'chainlink', 'drystone', 'sandbag',
    'pump', 'container', 'dumpster'
]);

const ROAD_KEYS = new Set(['asphalt', 'road_mark', 'road', 'road_slope', 'cobble_slope']);

function hash2(x, y) {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x, y) {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hash2(x0, y0), b = hash2(x0 + 1, y0), c = hash2(x0, y0 + 1), d = hash2(x0 + 1, y0 + 1);
    return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
}

export function buildMapSurface(store) {
    const W = store.width, D = store.depth, H = store.height;
    const VW = W + 1, VD = D + 1;
    const groundZ = new Int16Array(W * D).fill(-1);
    const terrainFlags = new Uint8Array(W * D);

    for (let y = 0; y < D; y++) {
        for (let x = 0; x < W; x++) {
            let bestZ = -1;
            for (let z = 1; z < H; z++) {
                const id = store.get(x, y, z);
                if (id === AIR) break;
                const m = MATERIALS[id];
                if (!m || !m.solid || m.liquid) break;
                if (TERRAIN_KEYS.has(m.key)) bestZ = z;
                else break;
            }
            if (bestZ < 1) continue;
            const cellKey = MATERIALS[store.get(x, y, bestZ)]?.key;
            const aboveId = bestZ + 1 < H ? store.get(x, y, bestZ + 1) : AIR;
            const aboveKey = MATERIALS[aboveId]?.key;
            if (ROAD_KEYS.has(cellKey)) {
                terrainFlags[x + y * W] = 2;
            } else if (PIN_ABOVE_KEYS.has(aboveKey)) {
                terrainFlags[x + y * W] = 2;
            } else if ((store.roomAt?.(x, y, bestZ + 1) ?? -1) >= 0) {
                terrainFlags[x + y * W] = 2;
            } else if (aboveId !== AIR && MATERIALS[aboveId]?.solid) {
                terrainFlags[x + y * W] = 2;
            } else {
                terrainFlags[x + y * W] = 1;
            }
            groundZ[x + y * W] = bestZ;
        }
    }

    const pinned = new Uint8Array(VW * VD);
    const cornerH = new Float32Array(VW * VD);
    const baseH = new Float32Array(VW * VD);

    for (let vy = 0; vy <= D; vy++) {
        for (let vx = 0; vx <= W; vx++) {
            let minZ = Infinity, maxZ = -Infinity, sumZ = 0, count = 0;
            let forcePin = false;
            let allNatural = true;
            let anyRoadSlope = false;
            for (const [dx, dy] of [[-1, -1], [0, -1], [0, 0], [-1, 0]]) {
                const cx = vx + dx, cy = vy + dy;
                if (cx < 0 || cy < 0 || cx >= W || cy >= D) {
                    forcePin = true;
                    continue;
                }
                const idx = cx + cy * W;
                const gz = groundZ[idx];
                if (gz < 1) {
                    forcePin = true;
                    allNatural = false;
                    continue;
                }
                if (terrainFlags[idx] !== 1) forcePin = true;
                if (store.curveCells?.has(`${cx},${cy},${gz}`)) forcePin = true;
                if (store.scars?.has(`${cx},${cy},${gz}`)) forcePin = true;
                const k = MATERIALS[store.get(cx, cy, gz)]?.key;
                if (!NATURAL_KEYS.has(k)) allNatural = false;
                if (ROAD_KEYS.has(k)) forcePin = true;
                if (gz < minZ) minZ = gz;
                if (gz > maxZ) maxZ = gz;
                sumZ += gz;
                count++;
            }
            const vi = vx + vy * VW;
            if (!count) {
                pinned[vi] = 1;
                cornerH[vi] = 1;
                baseH[vi] = 1;
                continue;
            }
            if (maxZ - minZ >= 2 || forcePin || vx === 0 || vy === 0 || vx === W || vy === D) {
                pinned[vi] = 1;
                const h = maxZ + 1;
                cornerH[vi] = h;
                baseH[vi] = h;
            } else if (maxZ - minZ === 1 || anyRoadSlope) {
                const h = sumZ / count + 1;
                cornerH[vi] = h;
                baseH[vi] = h;
            } else {
                const h = maxZ + 1;
                cornerH[vi] = h;
                baseH[vi] = h;
            }
        }
    }

    let tmp = new Float32Array(cornerH);
    for (let pass = 0; pass < 4; pass++) {
        for (let vy = 1; vy < D; vy++) {
            for (let vx = 1; vx < W; vx++) {
                const vi = vx + vy * VW;
                if (pinned[vi]) continue;
                const avg = (
                    cornerH[vi - 1] + cornerH[vi + 1] +
                    cornerH[vi - VW] + cornerH[vi + VW]
                ) * 0.25;
                tmp[vi] = avg * 0.65 + baseH[vi] * 0.35;
            }
        }
        cornerH.set(tmp);
    }

    for (let vy = 1; vy < D; vy++) {
        for (let vx = 1; vx < W; vx++) {
            const vi = vx + vy * VW;
            if (pinned[vi]) continue;
            let nearPin = false;
            let allNat = true;
            for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
                if (pinned[(vx + dx) + (vy + dy) * VW]) nearPin = true;
            }
            if (nearPin) continue;
            for (const [dx, dy] of [[-1, -1], [0, -1], [0, 0], [-1, 0]]) {
                const cx = vx + dx, cy = vy + dy;
                const gz = groundZ[cx + cy * W];
                const k = gz >= 1 ? MATERIALS[store.get(cx, cy, gz)]?.key : null;
                if (!NATURAL_KEYS.has(k) || ROAD_KEYS.has(k)) {
                    allNat = false;
                    break;
                }
            }
            if (!allNat) continue;
            const n = smoothNoise(vx * 0.21, vy * 0.21) * 0.65 + smoothNoise(vx * 0.45 + 11.3, vy * 0.45 + 7.1) * 0.35;
            cornerH[vi] += (n - 0.5) * 0.22;
        }
    }

    const isTerrainCell = (x, y, z) => {
        if (x < 0 || y < 0 || x >= W || y >= D) return false;
        const idx = x + y * W;
        if (groundZ[idx] !== z || terrainFlags[idx] !== 1) return false;
        if (store.curveCells?.has(`${x},${y},${z}`)) return false;
        return TERRAIN_KEYS.has(MATERIALS[store.get(x, y, z)]?.key);
    };

    const cornerHeight = (vx, vy, z, drop = 0) => {
        const cx = Math.max(0, Math.min(W, vx));
        const cy = Math.max(0, Math.min(D, vy));
        const vi = cx + cy * VW;
        const raw = cornerH[vi];
        if (pinned[vi]) {
            return Math.abs(raw - (z + 1)) <= 0.01 ? raw - drop : z + 1 - drop;
        }
        if (Math.abs(raw - (z + 1)) > 0.72) return z + 1 - drop;
        return raw - drop;
    };

    const heightAt = (wx, wy, z, dropFn = null) => {
        const ix = Math.max(0, Math.min(W - 1, Math.floor(wx)));
        const iy = Math.max(0, Math.min(D - 1, Math.floor(wy)));
        const id = store.get(ix, iy, z);
        const key = MATERIALS[id]?.key;
        const drop = dropFn ? dropFn(key, ix, iy, z) : 0;
        if (!isTerrainCell(ix, iy, z)) return z + 1 - drop;
        const tx = Math.max(0, Math.min(1, wx - ix));
        const ty = Math.max(0, Math.min(1, wy - iy));
        const h00 = cornerHeight(ix, iy, z, drop);
        const h10 = cornerHeight(ix + 1, iy, z, drop);
        const h11 = cornerHeight(ix + 1, iy + 1, z, drop);
        const h01 = cornerHeight(ix, iy + 1, z, drop);
        return (h00 * (1 - tx) + h10 * tx) * (1 - ty) + (h01 * (1 - tx) + h11 * tx) * ty;
    };

    const cornerNormal = (vx, vy, z) => {
        const hL = cornerHeight(vx - 1, vy, z);
        const hR = cornerHeight(vx + 1, vy, z);
        const hD = cornerHeight(vx, vy - 1, z);
        const hU = cornerHeight(vx, vy + 1, z);
        const nx = (hL - hR) * 0.5;
        const ny = (hD - hU) * 0.5;
        const nz = 1;
        const len = Math.hypot(nx, ny, nz) || 1;
        return [nx / len, ny / len, nz / len];
    };

    return {
        version: store.version,
        width: W,
        depth: D,
        groundZ,
        pinned,
        cornerH,
        isTerrainCell,
        cornerHeight,
        heightAt,
        cornerNormal
    };
}

export function ensureMapSurface(store) {
    if (!store) return null;
    if (store.surfaceField && store.surfaceField.version === store.version) return store.surfaceField;
    store.surfaceField = buildMapSurface(store);
    return store.surfaceField;
}
