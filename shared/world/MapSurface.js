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
            if (bestZ >= 1) groundZ[x + y * W] = bestZ;
        }
    }

    const pinned = new Uint8Array(VW * VD).fill(1);
    const cornerH = new Float32Array(VW * VD).fill(1);

    for (let vy = 0; vy <= D; vy++) {
        for (let vx = 0; vx <= W; vx++) {
            let maxZ = -Infinity;
            for (const [dx, dy] of [[-1, -1], [0, -1], [0, 0], [-1, 0]]) {
                const cx = vx + dx, cy = vy + dy;
                if (cx < 0 || cy < 0 || cx >= W || cy >= D) continue;
                const gz = groundZ[cx + cy * W];
                if (gz > maxZ) maxZ = gz;
            }
            cornerH[vx + vy * VW] = maxZ >= 1 ? maxZ + 1 : 1;
        }
    }

    const isTerrainCell = () => false;

    const cornerHeight = (_vx, _vy, z, drop = 0) => z + 1 - drop;

    const heightAt = (wx, wy, z, dropFn = null) => {
        const ix = Math.max(0, Math.min(W - 1, Math.floor(wx)));
        const iy = Math.max(0, Math.min(D - 1, Math.floor(wy)));
        const key = MATERIALS[store.get(ix, iy, z)]?.key;
        const drop = dropFn ? dropFn(key, ix, iy, z) : 0;
        return z + 1 - drop;
    };

    const cornerNormal = () => [0, 0, 1];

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
