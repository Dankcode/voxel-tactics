import { curveCell } from '../../../shared/voxel/DoubleTileCurves.js';
import { emitConnectedWater } from './ConnectedWater.js';
import { MATERIALS, AIR } from '../../../shared/voxel/Materials.js';
import { CHUNK } from '../../../shared/voxel/VoxelStore.js';
import { renderFor, KIND_GROUP } from './RenderTable.js';
import { straightCells } from '../../../shared/mission/BuildingEra.js';
import { isBuildingSlab, slabWallInfo } from './kit/KitView.js';
import { WALL_THICKNESS, curvedCornerFootprint } from '../../../shared/voxel/ConnectedShapes.js';
import { ensureMapSurface } from '../../../shared/world/MapSurface.js';

const SLAB_THICK = 0.2;
export const DEFAULT_BEVEL = 0.09;
export const MAX_BEVEL = 0.16;
const WALL_INSET = (1 - WALL_THICKNESS) / 2;

const FACES = [
    { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], u: 0, v: 1, top: true },
    { n: [0, 0, -1], c: [[0, 1, 0], [1, 1, 0], [1, 0, 0], [0, 0, 0]], u: 0, v: 1 },
    { n: [1, 0, 0], c: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], u: 1, v: 2 },
    { n: [-1, 0, 0], c: [[0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]], u: 1, v: 2, flipU: true },
    { n: [0, 1, 0], c: [[1, 1, 0], [0, 1, 0], [0, 1, 1], [1, 1, 1]], u: 0, v: 2, flipU: true },
    { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], u: 0, v: 2 }
];

function hash2(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function hash3(x, y, z) { return hash2(x * 31 + z * 7919, y); }

export function valueNoise(x, y) {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hash2(x0, y0), b = hash2(x0 + 1, y0), c = hash2(x0, y0 + 1), d = hash2(x0 + 1, y0 + 1);
    return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
}

function opaqueAt(store, x, y, z) {
    const id = store.get(x, y, z);
    if (id === AIR) return false;
    const m = MATERIALS[id];
    return m.render === 'solid' || m.render === 'foliage';
}

export function meshChunk(store, cx, cy, cz, options = {}) {
    const out = new Map();
    const bufFor = (key, r) => {
        let b = out.get(key);
        if (!b) out.set(key, b = { key, group: KIND_GROUP[r.kind || 'opaque'], positions: [], normals: [], uvs: [], colors: [], rims: [], grids: [], indices: [] });
        return b;
    };
    const x0 = cx * CHUNK, y0 = cy * CHUNK, z0 = cz * CHUNK;
    const tint = options.tint || null;
    const vertexTint = options.vertexTint || null;
    const cut = options.cutZ ?? Infinity;
    const kit = options.kit || (() => null);
    const opaque = (x, y, z) => z < cut && !options.hidden?.(x,y,z) && opaqueAt(store, x, y, z);
    const isSlab = (x, y, z) => z < cut && !options.hidden?.(x, y, z) && isBuildingSlab(store, x, y, z);
    const hides = (x, y, z) => opaque(x, y, z) && (!kit(store, x, y, z) || curveCell(store,x,y,z)?.underlay!=null) && !isSlab(x, y, z);
    const apron = !!options.apron;
    const straight = straightCells(store);

    const scars = store.scars;
    let scarNear = null;
    if (scars?.size > 0) {
        const S = CHUNK, S2 = S * S;
        const zHi = Math.min(z0 + S, store.height, cut);
        for (const k of scars) {
            const p1 = k.indexOf(','), p2 = k.indexOf(',', p1 + 1);
            const sx = +k.slice(0, p1), sy = +k.slice(p1 + 1, p2), sz = +k.slice(p2 + 1);
            if (sx < x0 - 1 || sx > x0 + S || sy < y0 - 1 || sy > y0 + S || sz < z0 || sz > zHi) continue;
            scarNear ||= new Uint8Array(S * S * S);
            for (const dz of [0, -1]) {
                const lz = sz + dz - z0;
                if (lz < 0 || lz >= S) continue;
                for (let dy = -1; dy <= 1; dy++) {
                    const ly = sy + dy - y0;
                    if (ly < 0 || ly >= S) continue;
                    for (let dx = -1; dx <= 1; dx++) {
                        if (!dx && !dy) continue;
                        const lx = sx + dx - x0;
                        if (lx >= 0 && lx < S) scarNear[lz * S2 + ly * S + lx] = 1;
                    }
                }
            }
        }
    }
    const brokenNear = scarNear
        ? (x, y, z) => scarNear[(z - z0) * CHUNK * CHUNK + (y - y0) * CHUNK + (x - x0)] === 1
        : () => false;
    const W = store.width, D = store.depth;
    const inMap = (x, y) => x >= 0 && y >= 0 && x < W && y < D;
    const aoCorner = (f, x, y, z, dx, dy, dz) => {
        const face = FACES[f];
        let occ = 0;
        const cxw = x + dx, cyw = y + dy, czw = z + dz;
        const sx = dx ? 0 : -1, sy = dy ? 0 : -1, sz = dz ? 0 : -1;
        const ox = face.n[0] ? (face.n[0] > 0 ? 0 : -1) : null, oy = face.n[1] ? (face.n[1] > 0 ? 0 : -1) : null, oz = face.n[2] ? (face.n[2] > 0 ? 0 : -1) : null;
        for (const ddx of ox !== null ? [ox] : [sx, sx + 1]) for (const ddy of oy !== null ? [oy] : [sy, sy + 1]) for (const ddz of oz !== null ? [oz] : [sz, sz + 1]) {
            if (opaque(cxw + ddx, cyw + ddy, czw + ddz)) occ++;
        }
        return 1 - Math.min(3, Math.max(0, occ - 1)) * 0.2;
    };

    const quad = (buf, pts, n, uvs, ks, t, rim = [0, 0, 0, 0], grid = 0) => {
        const start = buf.positions.length / 3;
        const a = pts[0], b = pts[1], c = pts[2];

        const u = [b[0] - a[0], b[2] - a[2], b[1] - a[1]], v = [c[0] - a[0], c[2] - a[2], c[1] - a[1]];
        const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const flip = cr[0] * n[0] + cr[1] * n[2] + cr[2] * n[1] < 0;
        pts.forEach((p, i) => {
            buf.positions.push(p[0], p[2], p[1]);
            buf.normals.push(n[0], n[2], n[1]);
            buf.uvs.push(uvs[i][0], uvs[i][1]);
            const r = renderFor(buf.key);
            const k = ks[i] * (r.macro ? 1 - r.macro + 2*r.macro*valueNoise(p[0]/7.3,p[1]/7.3) : 1);
            const vt = vertexTint ? vertexTint(p[0], p[1], p[2], n) : t;
            buf.colors.push(k * (vt ? vt[0] : 1), k * (vt ? vt[1] : 1), k * (vt ? vt[2] : 1));
            buf.rims.push(...rim); buf.grids.push(grid);
        });
        if (flip) {
            buf.indices.push(start, start + 2, start + 1);
            if (pts.length === 4) buf.indices.push(start, start + 3, start + 2);
        } else {
            buf.indices.push(start, start + 1, start + 2);
            if (pts.length === 4) buf.indices.push(start, start + 2, start + 3);
        }
    };
    const dropOf = key => renderFor(key).drop || 0;
    const surface = ensureMapSurface(store);
    const SIDE = [{ d: [0, -1], f: 5 }, { d: [1, 0], f: 2 }, { d: [0, 1], f: 4 }, { d: [-1, 0], f: 3 }];
    const emitTri = (buf, pts, nrms, uvs, ks, t, rim = [0, 0, 0, 0], grid = 0) => {
        const start = buf.positions.length / 3;
        const a = pts[0], b = pts[1], c = pts[2];
        const u = [b[0] - a[0], b[2] - a[2], b[1] - a[1]], v = [c[0] - a[0], c[2] - a[2], c[1] - a[1]];
        const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const n = nrms[0];
        const flip = cr[0] * n[0] + cr[1] * n[2] + cr[2] * n[1] < 0;
        const r = renderFor(buf.key);
        pts.forEach((p, i) => {
            const ni = nrms[i] || n;
            buf.positions.push(p[0], p[2], p[1]);
            buf.normals.push(ni[0], ni[2], ni[1]);
            buf.uvs.push(uvs[i][0], uvs[i][1]);
            const k = ks[i] * (r.macro ? 1 - r.macro + 2 * r.macro * valueNoise(p[0] / 7.3, p[1] / 7.3) : 1);
            const vt = vertexTint ? vertexTint(p[0], p[1], p[2], ni) : t;
            buf.colors.push(k * (vt ? vt[0] : 1), k * (vt ? vt[1] : 1), k * (vt ? vt[2] : 1));
            buf.rims.push(...rim); buf.grids.push(grid);
        });
        if (flip) buf.indices.push(start, start + 2, start + 1);
        else buf.indices.push(start, start + 1, start + 2);
    };

    const patch = (buf, rows, cols, pos, nrm, uvOf, kOf, t, rim = [0, 0, 0, 0], grid = 0) => {
        const start = buf.positions.length / 3;
        for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
            const p = pos(i, j), n = nrm(i, j), rr = renderFor(buf.key);
            const k = kOf(i, j) * (rr.macro ? 1 - rr.macro + 2 * rr.macro * valueNoise(p[0] / 7.3, p[1] / 7.3) : 1);
            buf.positions.push(p[0], p[2], p[1]); buf.normals.push(n[0], n[2], n[1]);
            const uv = uvOf(p, n); buf.uvs.push(uv[0], uv[1]);
            const vt = vertexTint ? vertexTint(p[0], p[1], p[2], n) : t;
            buf.colors.push(k * (vt ? vt[0] : 1), k * (vt ? vt[1] : 1), k * (vt ? vt[2] : 1));
            buf.rims.push(...rim); buf.grids.push(grid);
        }
        const at = (i, j) => start + i * (cols + 1) + j;

        const P = (i, j) => pos(i, j);
        let flip = false;
        {
            const a = P(0, 0), b = P(Math.min(1, rows), 0), c = P(0, Math.min(1, cols)), n = nrm(0, 0);
            const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
            let cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
            if (Math.hypot(...cr) < 1e-9) {
                const d = P(Math.min(1, rows), Math.min(1, cols));
                const w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
                cr = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
                if (Math.hypot(...cr) < 1e-9) cr = [w[1] * v[2] - w[2] * v[1], w[2] * v[0] - w[0] * v[2], w[0] * v[1] - w[1] * v[0]];
            }

            flip = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] > 0;
        }
        for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
            const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
            if (flip) buf.indices.push(a, c, b, a, d, c); else buf.indices.push(a, b, c, a, c, d);
        }
    };
    const SEG = 3;
    const CORNERS = [[0, 0, 0, 3], [1, 0, 0, 1], [1, 1, 1, 2], [0, 1, 2, 3]];
    const OUT = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    function emitContouredTerrain(x, y, z, m, base, var0, t) {
        const key = m.key === 'road_slope' ? 'asphalt' : m.key === 'cobble_slope' ? 'cobble' : m.key;
        const r0 = key === m.key ? base : renderFor(key);
        const topDrawn = !hides(x, y, z + 1);
        const capped = topDrawn && z + 1 >= cut && store.get(x, y, z + 1) !== AIR && opaqueAt(store, x, y, z + 1) && !kit(store, x, y, z + 1);
        const live = topDrawn && !capped;
        const my = live ? dropOf(key) : 0;
        const scale = r0.scale || 1, faceUv = r0.uv === 'face';
        const uvTop = p => (faceUv ? [p[0] - x, p[1] - y] : [p[0] / scale, p[1] / scale]);
        const cCoords = [[0, 0], [1, 0], [1, 1], [0, 1]];
        const cHeights = cCoords.map(([dx, dy]) => (live ? surface.cornerHeight(x + dx, y + dy, z, my) : z + 1));
        const cNormals = cCoords.map(([dx, dy]) => (live ? surface.cornerNormal(x + dx, y + dy, z) : [0, 0, 1]));
        const flat = live
            && Math.abs(cHeights[0] - cHeights[1]) < 1e-4
            && Math.abs(cHeights[0] - cHeights[2]) < 1e-4
            && Math.abs(cHeights[0] - cHeights[3]) < 1e-4
            && Math.abs(cNormals[0][2] - 1) < 1e-4
            && Math.abs(cNormals[1][2] - 1) < 1e-4
            && Math.abs(cNormals[2][2] - 1) < 1e-4
            && Math.abs(cNormals[3][2] - 1) < 1e-4;
        const exposedSide = live && !brokenNear(x, y, z) && SIDE.some(({ d: [dx, dy] }) => (!inMap(x + dx, y + dy) ? !apron : !hides(x + dx, y + dy, z)));
        if (flat && exposedSide) { emitRounded(x, y, z, m, base, var0, t); return; }
        const cornerK = (dx, dy, h) => {
            const elev = capped ? 0.55 : (1 + Math.min(0.2, 0.025 * Math.max(0, h - 2)));
            return var0 * elev * aoCorner(0, x, y, z, dx, dy, 1);
        };
        if (topDrawn) {
            const buf = bufFor(key, r0);
            let grid = 0, rim = [0, 0, 0, 0];
            if (!capped) {
                grid = m.walkable && !(z + 1 < cut && store.isSolid(x, y, z + 1)) ? 1 : 0;
                if (grid) rim = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => {
                    if (store.isSolid(x + dx, y + dy, z) || !inMap(x + dx, y + dy)) return 0;
                    let dd = 1; while (dd < 4 && z - dd >= 0 && !store.isSolid(x + dx, y + dy, z - dd)) dd++;
                    return dd;
                });
            }
            if (flat || !live) {
                const pts = cCoords.map(([dx, dy], i) => [x + dx, y + dy, cHeights[i]]);
                const ks = cCoords.map(([dx, dy], i) => cornerK(dx, dy, cHeights[i]));
                quad(buf, pts, [0, 0, 1], pts.map(uvTop), ks, t, rim, grid);
            } else {
                const start = buf.positions.length / 3;
                const pushV = (px, py, pz, nrm, kVal) => {
                    buf.positions.push(px, pz, py);
                    buf.normals.push(nrm[0], nrm[2], nrm[1]);
                    const uv = uvTop([px, py, pz]);
                    buf.uvs.push(uv[0], uv[1]);
                    const km = kVal * (r0.macro ? 1 - r0.macro + 2 * r0.macro * valueNoise(px / 7.3, py / 7.3) : 1);
                    const vt = vertexTint ? vertexTint(px, py, pz, nrm) : t;
                    buf.colors.push(km * (vt ? vt[0] : 1), km * (vt ? vt[1] : 1), km * (vt ? vt[2] : 1));
                    buf.rims.push(...rim); buf.grids.push(grid);
                };
                const cornerKs = cCoords.map(([dx, dy], i) => cornerK(dx, dy, cHeights[i]));
                cCoords.forEach(([dx, dy], i) => pushV(x + dx, y + dy, cHeights[i], cNormals[i], cornerKs[i]));
                const midH = (cHeights[0] + cHeights[1] + cHeights[2] + cHeights[3]) * 0.25;
                const midN = cNormals.reduce((acc, n) => [acc[0] + n[0], acc[1] + n[1], acc[2] + n[2]], [0, 0, 0]);
                const mLen = Math.hypot(...midN) || 1;
                const midK = (cornerKs[0] + cornerKs[1] + cornerKs[2] + cornerKs[3]) * 0.25;
                pushV(x + 0.5, y + 0.5, midH, [midN[0] / mLen, midN[1] / mLen, midN[2] / mLen], midK);
                for (let i = 0; i < 4; i++) {
                    const j = (i + 1) & 3;
                    buf.indices.push(start + i, start + 4, start + j);
                }
            }
        }
        const sideKey = r0.side ? (live ? r0.side : 'soil') : key;
        const rs = r0.side ? renderFor(sideKey) : r0;
        const sbuf = bufFor(sideKey, rs), sScale = rs.scale || 1, sFace = rs.uv === 'face';
        const kSide = var0 * 0.96;
        const edgePairs = [[0, 1], [1, 2], [2, 3], [3, 0]];
        SIDE.forEach(({ d: [dx, dy], f }, i) => {
            const nx = x + dx, ny = y + dy;
            const [ciA, ciB] = edgePairs[i];
            const hTopA = cHeights[ciA], hTopB = cHeights[ciB];
            const cxA = x + cCoords[ciA][0], cyA = y + cCoords[ciA][1];
            const cxB = x + cCoords[ciB][0], cyB = y + cCoords[ciB][1];
            const outOfBounds = !inMap(nx, ny);
            const hiddenN = !outOfBounds && hides(nx, ny, z);
            let hBotA = z, hBotB = z;
            if (outOfBounds && apron) return;
            if (hiddenN) {
                if (!live) return;
                const nLive = !hides(nx, ny, z + 1) && z + 1 < cut;
                if (!nLive) return;
                const nRawKey = MATERIALS[store.get(nx, ny, z)].key;
                const nKey = nRawKey === 'road_slope' ? 'asphalt' : nRawKey === 'cobble_slope' ? 'cobble' : nRawKey;
                const nd = dropOf(nKey);
                if (nd <= my + 0.01) return;
                const nTerrain = surface.isTerrainCell(nx, ny, z);
                hBotA = nTerrain ? surface.cornerHeight(cxA, cyA, z, nd) : z + 1 - nd;
                hBotB = nTerrain ? surface.cornerHeight(cxB, cyB, z, nd) : z + 1 - nd;
            }
            if (hTopA <= hBotA + 1e-4 && hTopB <= hBotB + 1e-4) return;
            const face = FACES[f];
            const pts = [[cxA, cyA, hBotA], [cxB, cyB, hBotB], [cxB, cyB, hTopB], [cxA, cyA, hTopA]];
            const uvOf = p => {
                const l = [p[0] - x, p[1] - y, p[2] - z];
                let u = sFace ? l[face.u] : p[face.u] / sScale, v = sFace ? l[face.v] : p[face.v] / sScale;
                if (face.flipU) u = sFace ? 1 - u : -u;
                return [u, v];
            };
            const ks = pts.map((_, li) => kSide * (li < 2 ? 0.92 : 1));
            quad(sbuf, pts, [face.n[0], face.n[1], 0], pts.map(uvOf), ks, t);
        });
        if (!hides(x, y, z - 1) && z > 0) {
            const buf = bufFor(key, r0);
            const pts = [[x, y, z], [x + 1, y, z], [x + 1, y + 1, z], [x, y + 1, z]];
            quad(buf, pts, [0, 0, -1], pts.map(uvTop), pts.map(() => var0 * 0.7), t);
        }
    }
    function emitDestructionHole(hx, hy, hz, t) {
        const surv = (nx, ny) => {
            if (!inMap(nx, ny) || hz >= cut || options.hidden?.(nx, ny, hz)) return null;
            const id = store.get(nx, ny, hz);
            if (id === AIR) return null;
            const m = MATERIALS[id];
            if (!m.solid || m.liquid || m.shatters) return null;
            if (kit(store, nx, ny, hz, id)) return null;
            if (opaque(nx, ny, hz + 1)) return null;
            return { m, slab: isSlab(nx, ny, hz) };
        };
        const N = surv(hx, hy - 1), S = surv(hx, hy + 1), W = surv(hx - 1, hy), E = surv(hx + 1, hy);
        if (!N && !S && !W && !E) return;
        const cornerPairs = [
            [-1, -1, W, N],
            [1, -1, E, N],
            [1, 1, E, S],
            [-1, 1, W, S]
        ];
        const ARC_STEPS = 7;
        const phase = hash2(hx, hy) * Math.PI * 2;
        const radAt = th => 0.50 - 0.08 * Math.sin(th * 2) + 0.028 * Math.sin(th * 5 + phase);
        for (const [su, sv, uInfo, vInfo] of cornerPairs) {
            if (!uInfo || !vInfo || !surv(hx + su, hy + sv)) continue;
            const m = uInfo.m, base = renderFor(m.key), drop = dropOf(m.key);
            const scale = base.scale || 1, faceUv = base.uv === 'face';
            const uvTop = p => (faceUv ? [p[0] - hx, p[1] - hy] : [p[0] / scale, p[1] / scale]);
            const topBuf = bufFor(m.key, base);
            const isSlabHole = uInfo.slab || vInfo.slab;
            const wallKey = isSlabHole ? m.key : 'soil';
            const wallBase = renderFor(wallKey), wallBuf = bufFor(wallKey, wallBase);
            const T = hz + 1 - drop;
            const lipZ = T - (isSlabHole ? 0.03 : 0.085);
            const botZ = isSlabHole ? Math.max(hz, T - SLAB_THICK) : (hz + 0.02);
            const cx = hx + (su > 0 ? 1 : 0), cy = hy + (sv > 0 ? 1 : 0);
            const ox = hx + 0.5, oy = hy + 0.5;
            const arcPts = [];
            for (let k = 0; k <= ARC_STEPS; k++) {
                const th = (k / ARC_STEPS) * (Math.PI / 2);
                const r = radAt(th);
                const ax = ox + su * r * Math.cos(th);
                const ay = oy + sv * r * Math.sin(th);
                arcPts.push([ax, ay, th]);
            }
            const C = [cx, cy, T];
            const kCorner = 0.94, kLip = isSlabHole ? 0.84 : 0.72, kBot = isSlabHole ? 0.62 : 0.44;
            for (let k = 0; k < ARC_STEPS; k++) {
                const [ax0, ay0, th0] = arcPts[k], [ax1, ay1, th1] = arcPts[k + 1];
                const P0 = [ax0, ay0, lipZ], P1 = [ax1, ay1, lipZ];
                emitTri(topBuf, [C, P0, P1], [[0, 0, 1], [0, 0, 1], [0, 0, 1]], [C, P0, P1].map(uvTop), [kCorner, kLip, kLip], t);
                const mx = (ax0 + ax1) * 0.5 - ox, my = (ay0 + ay1) * 0.5 - oy;
                const ml = Math.hypot(mx, my) || 1;
                const inNrm = [-mx / ml, -my / ml, isSlabHole ? 0 : 0.45];
                const inLen = Math.hypot(...inNrm) || 1;
                const wn = [inNrm[0] / inLen, inNrm[1] / inLen, inNrm[2] / inLen];
                const insetScale = isSlabHole ? 1 : 0.48;
                const B0 = [ox + (ax0 - ox) * insetScale, oy + (ay0 - oy) * insetScale, botZ];
                const B1 = [ox + (ax1 - ox) * insetScale, oy + (ay1 - oy) * insetScale, botZ];
                emitTri(wallBuf, [P0, B0, B1], [wn, wn, wn], [[th0, lipZ], [th0, botZ], [th1, botZ]], [kLip, kBot, kBot], t);
                emitTri(wallBuf, [P0, B1, P1], [wn, wn, wn], [[th0, lipZ], [th1, botZ], [th1, lipZ]], [kLip, kBot, kLip], t);
                if (isSlabHole && hz > 0 && !hides(hx, hy, hz - 1)) {
                    const Cb = [cx, cy, botZ];
                    emitTri(wallBuf, [Cb, B1, B0], [[0, 0, -1], [0, 0, -1], [0, 0, -1]], [Cb, B1, B0].map(uvTop), [kBot, kBot, kBot], t);
                }
            }
        }
        const straightSides = [
            { info: W, sideMask: [N, S], p0: [hx, hy], p1: [hx, hy + 1], inD: [1, 0], nrm: [1, 0, 0.35] },
            { info: E, sideMask: [N, S], p0: [hx + 1, hy + 1], p1: [hx + 1, hy], inD: [-1, 0], nrm: [-1, 0, 0.35] },
            { info: N, sideMask: [W, E], p0: [hx + 1, hy], p1: [hx, hy], inD: [0, 1], nrm: [0, 1, 0.35] },
            { info: S, sideMask: [W, E], p0: [hx, hy + 1], p1: [hx + 1, hy + 1], inD: [0, -1], nrm: [0, -1, 0.35] }
        ];
        for (const sSide of straightSides) {
            if (!sSide.info) continue;
            if (sSide.sideMask[0] && sSide.sideMask[1]) continue;
            const m = sSide.info.m, base = renderFor(m.key), drop = dropOf(m.key);
            const scale = base.scale || 1, faceUv = base.uv === 'face';
            const uvTop = p => (faceUv ? [p[0] - hx, p[1] - hy] : [p[0] / scale, p[1] / scale]);
            const topBuf = bufFor(m.key, base);
            const wallKey = sSide.info.slab ? m.key : 'soil';
            const wallBuf = bufFor(wallKey, renderFor(wallKey));
            const T = hz + 1 - drop;
            const lipZ = T - (sSide.info.slab ? 0.025 : 0.075);
            const botZ = sSide.info.slab ? Math.max(hz, T - SLAB_THICK) : (hz + 0.02);
            const nl = Math.hypot(...sSide.nrm) || 1;
            const wn = sSide.nrm.map(v => v / nl);
            const SEG_E = 4;
            for (let k = 0; k < SEG_E; k++) {
                const u0 = k / SEG_E, u1 = (k + 1) / SEG_E;
                const d0 = (u0 > 0 && u0 < 1) ? 0.11 + 0.045 * Math.sin(u0 * Math.PI * 3 + phase) : 0;
                const d1 = (u1 > 0 && u1 < 1) ? 0.11 + 0.045 * Math.sin(u1 * Math.PI * 3 + phase) : 0;
                const e0 = [sSide.p0[0] + (sSide.p1[0] - sSide.p0[0]) * u0, sSide.p0[1] + (sSide.p1[1] - sSide.p0[1]) * u0, T];
                const e1 = [sSide.p0[0] + (sSide.p1[0] - sSide.p0[0]) * u1, sSide.p0[1] + (sSide.p1[1] - sSide.p0[1]) * u1, T];
                const l0 = [e0[0] + sSide.inD[0] * d0, e0[1] + sSide.inD[1] * d0, lipZ];
                const l1 = [e1[0] + sSide.inD[0] * d1, e1[1] + sSide.inD[1] * d1, lipZ];
                quad(topBuf, [e0, e1, l1, l0], [0, 0, 1], [e0, e1, l1, l0].map(uvTop), [0.94, 0.94, 0.78, 0.78], t);
                const bDepth = sSide.info.slab ? 0 : 0.16;
                const b0 = [l0[0] + sSide.inD[0] * bDepth, l0[1] + sSide.inD[1] * bDepth, botZ];
                const b1 = [l1[0] + sSide.inD[0] * bDepth, l1[1] + sSide.inD[1] * bDepth, botZ];
                quad(wallBuf, [l0, l1, b1, b0], wn, [[u0, lipZ], [u1, lipZ], [u1, botZ], [u0, botZ]], [0.76, 0.76, 0.5, 0.5], t);
            }
        }
    }

    function emitRounded(x, y, z, m, base, var0, t) {
        const r0 = base;
        const topDrawn = !hides(x, y, z + 1);
        const capped = topDrawn && z + 1 >= cut && store.get(x, y, z + 1) !== AIR && opaqueAt(store, x, y, z + 1) && !kit(store, x, y, z + 1);
        const live = topDrawn && !capped;
        const my = live ? dropOf(m.key) : 0;
        const T = z + 1 - my;
        const R = Math.min(MAX_BEVEL, r0.bevel ?? DEFAULT_BEVEL);
        const rT = live ? R : 0;
        const ex = [false, false, false, false], curb = [0, 0, 0, 0];
        SIDE.forEach(({ d: [dx, dy] }, i) => {
            const nx = x + dx, ny = y + dy;
            if (!inMap(nx, ny)) { ex[i] = !apron; return; }
            if (!hides(nx, ny, z)) { ex[i] = true; return; }
            if (!live) return;
            const nLive = !hides(nx, ny, z + 1) && z + 1 < cut;
            const nd = nLive ? dropOf(MATERIALS[store.get(nx, ny, z)].key) : 0;
            if (nd > my + 0.01) curb[i] = nd - my;
        });
        const convex = CORNERS.map(([, , a, b]) => ex[a] && ex[b]);
        const ins = i => (ex[i] ? rT : 0);
        const key = m.key, scale = r0.scale || 1, faceUv = r0.uv === 'face';
        const uvTop = p => (faceUv ? [p[0] - x, p[1] - y] : [p[0] / scale, p[1] / scale]);

        let grid = 0, rim = [0, 0, 0, 0], elev = 1;
        if (topDrawn) {
            const buf = bufFor(key, r0);
            if (!capped) {
                grid = m.walkable && !(z + 1 < cut && store.isSolid(x, y, z + 1)) ? 1 : 0;
                if (grid) rim = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => {
                    if (store.isSolid(x + dx, y + dy, z) || !inMap(x + dx, y + dy)) return 0;
                    let dd = 1; while (dd < 4 && z - dd >= 0 && !store.isSolid(x + dx, y + dy, z - dd)) dd++;
                    return dd;
                });
                elev = 1 + Math.min(0.2, 0.025 * Math.max(0, z - 1));
            }
            const x0 = x + ins(3), x1 = x + 1 - ins(1), y0 = y + ins(0), y1 = y + 1 - ins(2);
            const kTop = var0 * elev * (capped ? 0.55 : 1);
            const pts = [[x0, y0, T], [x1, y0, T], [x1, y1, T], [x0, y1, T]];
            const ks = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b2]) => kTop * aoCorner(0, x, y, z, a, b2, 1));
            quad(buf, pts, [0, 0, 1], pts.map(uvTop), ks, t, rim, grid);
            if (live && rT > 0) {

                SIDE.forEach(({ d: [dx, dy] }, i) => {
                    if (!ex[i]) return;

                    const along = dx === 0 ? [1, 0] : [0, 1];
                    const cs = CORNERS.filter(([, , a, b2]) => a === i || b2 === i);
                    const lo = cs.find(c => (along[0] ? c[0] : c[1]) === 0), hi = cs.find(c => (along[0] ? c[0] : c[1]) === 1);
                    const s0 = convex[CORNERS.indexOf(lo)] ? rT : 0, s1 = 1 - (convex[CORNERS.indexOf(hi)] ? rT : 0);

                    const base0 = dx === 1 ? x + 1 - rT : dx === -1 ? x + rT : null, baseY = dy === 1 ? y + 1 - rT : dy === -1 ? y + rT : null;
                    patch(buf, SEG, 1, (ii, jj) => {
                        const ph = (ii / SEG) * Math.PI / 2, s2 = jj ? s1 : s0;
                        const px = along[0] ? x + s2 : base0 + dx * rT * Math.sin(ph);
                        const py = along[1] ? y + s2 : baseY + dy * rT * Math.sin(ph);
                        return [px, py, T - rT + rT * Math.cos(ph)];
                    }, (ii) => { const ph = (ii / SEG) * Math.PI / 2; return [dx * Math.sin(ph), dy * Math.sin(ph), Math.cos(ph)]; },
                    uvTop, (ii) => kTop * (1 - 0.12 * ii / SEG), t, rim, 0);
                });

                CORNERS.forEach(([cx, cy, a, b2], c) => {
                    if (!convex[c]) return;
                    const ccx = cx ? x + 1 - rT : x + rT, ccy = cy ? y + 1 - rT : y + rT;
                    const nA = OUT[a], nB = OUT[b2];
                    patch(buf, SEG, SEG, (ii, jj) => {
                        const ph = (ii / SEG) * Math.PI / 2, th = (jj / SEG) * Math.PI / 2;
                        const hx = Math.cos(th) * nA[0] + Math.sin(th) * nB[0], hy = Math.cos(th) * nA[1] + Math.sin(th) * nB[1];
                        return [ccx + rT * Math.sin(ph) * hx, ccy + rT * Math.sin(ph) * hy, T - rT + rT * Math.cos(ph)];
                    }, (ii, jj) => {
                        const ph = (ii / SEG) * Math.PI / 2, th = (jj / SEG) * Math.PI / 2;
                        const hx = Math.cos(th) * nA[0] + Math.sin(th) * nB[0], hy = Math.cos(th) * nA[1] + Math.sin(th) * nB[1];
                        return [Math.sin(ph) * hx, Math.sin(ph) * hy, Math.cos(ph)];
                    }, uvTop, (ii) => kTop * (1 - 0.12 * ii / SEG), t, rim, 0);
                });
            }
        }

        const sideKey = r0.side ? (live ? r0.side : 'soil') : key;
        const rs = r0.side ? renderFor(sideKey) : r0;
        const sbuf = bufFor(sideKey, rs), sScale = rs.scale || 1, sFace = rs.uv === 'face';
        const topSide = live ? T - rT : z + 1;
        const kSide = var0 * 0.96;
        SIDE.forEach(({ d: [dx, dy], f }, i) => {
            let bottom = z, top = topSide;
            if (!ex[i]) {
                if (!(curb[i] > 0)) return;
                bottom = z + 1 - (my + curb[i]); top = T;
            }
            const face = FACES[f];
            const along = dx === 0 ? [1, 0] : [0, 1];
            const cs = CORNERS.filter(([, , a, b2]) => a === i || b2 === i);
            const lo = cs.find(c => (along[0] ? c[0] : c[1]) === 0), hi = cs.find(c => (along[0] ? c[0] : c[1]) === 1);
            const cut0 = ex[i] && convex[CORNERS.indexOf(lo)] ? R : 0, cut1 = ex[i] && convex[CORNERS.indexOf(hi)] ? R : 0;
            const fx = dx === 1 ? x + 1 : dx === -1 ? x : null, fy = dy === 1 ? y + 1 : dy === -1 ? y : null;
            const P = (s2, h) => [along[0] ? x + s2 : fx, along[1] ? y + s2 : fy, h];
            const pts = [P(cut0, bottom), P(1 - cut1, bottom), P(1 - cut1, top), P(cut0, top)];
            const uvOf = p => {
                const l = [p[0] - x, p[1] - y, p[2] - z];
                let u = sFace ? l[face.u] : p[face.u] / sScale, v = sFace ? l[face.v] : p[face.v] / sScale;
                if (face.flipU) u = sFace ? 1 - u : -u;
                return [u, v];
            };
            const ks = pts.map((p, li) => kSide * (li < 2 ? 0.92 : 1) * aoCorner(f, x, y, z, along[0] ? (li === 0 || li === 3 ? 0 : 1) : (dx > 0 ? 1 : 0), along[1] ? (li === 0 || li === 3 ? 0 : 1) : (dy > 0 ? 1 : 0), li < 2 ? 0 : 1));
            quad(sbuf, pts, [face.n[0], face.n[1], 0], pts.map(uvOf), ks, t);
        });
        CORNERS.forEach(([cx, cy, a, b2], c) => {
            if (!convex[c]) return;
            const ccx = cx ? x + 1 - R : x + R, ccy = cy ? y + 1 - R : y + R;
            const nA = OUT[a], nB = OUT[b2];
            patch(sbuf, 1, SEG, (ii, jj) => {
                const th = (jj / SEG) * Math.PI / 2;
                return [ccx + R * (Math.cos(th) * nA[0] + Math.sin(th) * nB[0]), ccy + R * (Math.cos(th) * nA[1] + Math.sin(th) * nB[1]), ii ? topSide : z];
            }, (ii, jj) => { const th = (jj / SEG) * Math.PI / 2; return [Math.cos(th) * nA[0] + Math.sin(th) * nB[0], Math.cos(th) * nA[1] + Math.sin(th) * nB[1], 0]; },
            (p) => [(p[0] + p[1]) / sScale, p[2] / sScale], (ii) => kSide * (ii ? 1 : 0.92), t);
        });

        if (!hides(x, y, z - 1) && z > 0) {
            const buf = bufFor(m.key, r0);
            const pts = [[x, y, z], [x + 1, y, z], [x + 1, y + 1, z], [x, y + 1, z]];
            quad(buf, pts, [0, 0, -1], pts.map(p => [p[0] / scale, p[1] / scale]), pts.map(() => var0 * 0.7), t);
        }
    }

    function emitThinSlab(x, y, z, m, base, var0, t) {
        const sw = slabWallInfo(store, x, y, z);
        const T = z + 1 - dropOf(m.key);
        const B = Math.max(z, T - SLAB_THICK);
        const slabInset = sw?.aboveKey ? 0.315 : WALL_INSET;
        const insetW = sw && !opaque(x - 1, y, z) ? slabInset : 0;
        const insetE = sw && !opaque(x + 1, y, z) ? slabInset : 0;
        const insetN = sw && !opaque(x, y - 1, z) ? slabInset : 0;
        const insetS = sw && !opaque(x, y + 1, z) ? slabInset : 0;
        const x0p = x + insetW, x1p = x + 1 - insetE, y0p = y + insetN, y1p = y + 1 - insetS;
        const key = m.key, r0 = base, scale = r0.scale || 1, faceUv = r0.uv === 'face';
        const buf = bufFor(key, r0);
        const uvTop = p => (faceUv ? [p[0] - x, p[1] - y] : [p[0] / scale, p[1] / scale]);

        const arc = sw && !sw.square && (insetW || insetE) && (insetN || insetS)
            ? curvedCornerFootprint(sw.mask, 1 - 2 * slabInset) : null;
        if (arc) {
            const cx = x + (sw.mask & 1 ? 1 : 0), cy = y + (sw.mask & 2 ? 1 : 0);
            const edge = arc.slice(0, arc.length / 2).map(([u, v]) => [x + u, y + v]);
            const top = !hides(x, y, z + 1), bottom = z > 0 && !hides(x, y, z - 1);
            for (let i = 1; i < edge.length; i++) {
                const a = edge[i - 1], b = edge[i];
                const dx = a[0] + b[0] - 2 * cx, dy = a[1] + b[1] - 2 * cy, len = Math.hypot(dx, dy);
                const side = [[...a, B], [...b, B], [...b, T], [...a, T]];
                quad(buf, side, [dx / len, dy / len, 0], side.map(([u, v, h]) => [(u + v) / scale, h / scale]), side.map(() => var0), t);
                if (top) {
                    const pts = [[cx, cy, T], [...a, T], [...b, T]];
                    quad(buf, pts, [0, 0, 1], pts.map(uvTop), pts.map(() => var0), t);
                }
                if (bottom) {
                    const pts = [[cx, cy, B], [...a, B], [...b, B]];
                    quad(buf, pts, [0, 0, -1], pts.map(uvTop), pts.map(() => var0 * 0.72), t);
                }
            }
            return;
        }

        if (!hides(x, y, z + 1)) {
            const elev = 1 + Math.min(0.2, 0.025 * Math.max(0, z - 1));
            const grid = m.walkable && !(z + 1 < cut && store.isSolid(x, y, z + 1)) ? 1 : 0;
            const rim = grid ? [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => {
                if (store.isSolid(x + dx, y + dy, z) || !inMap(x + dx, y + dy)) return 0;
                let dd = 1; while (dd < 4 && z - dd >= 0 && !store.isSolid(x + dx, y + dy, z - dd)) dd++;
                return dd;
            }) : [0, 0, 0, 0];
            const pts = [[x0p, y0p, T], [x1p, y0p, T], [x1p, y1p, T], [x0p, y1p, T]];
            const ks = pts.map(p => var0 * elev * aoCorner(0, x, y, z, p[0] > x + 0.5 ? 1 : 0, p[1] > y + 0.5 ? 1 : 0, 1));
            quad(buf, pts, [0, 0, 1], pts.map(uvTop), ks, t, rim, grid);
        }
        const sideFaces = [
            { dx: 0, dy: -1, f: 5, pts: [[x0p, y0p, B], [x1p, y0p, B], [x1p, y0p, T], [x0p, y0p, T]] },
            { dx: 1, dy: 0, f: 2, pts: [[x1p, y0p, B], [x1p, y1p, B], [x1p, y1p, T], [x1p, y0p, T]] },
            { dx: 0, dy: 1, f: 4, pts: [[x1p, y1p, B], [x0p, y1p, B], [x0p, y1p, T], [x1p, y1p, T]] },
            { dx: -1, dy: 0, f: 3, pts: [[x0p, y1p, B], [x0p, y0p, B], [x0p, y0p, T], [x0p, y1p, T]] }
        ];
        for (const sf of sideFaces) {
            const nx = x + sf.dx, ny = y + sf.dy;
            if (isSlab(nx, ny, z) || hides(nx, ny, z)) continue;
            const face = FACES[sf.f];
            const uvOf = p => {
                const l = [p[0] - x, p[1] - y, p[2] - z];
                let u = faceUv ? l[face.u] : p[face.u] / scale, v = faceUv ? l[face.v] : p[face.v] / scale;
                if (face.flipU) u = faceUv ? 1 - u : -u;
                return [u, v];
            };
            quad(buf, sf.pts, [face.n[0], face.n[1], 0], sf.pts.map(uvOf), sf.pts.map((_, li) => var0 * (li < 2 ? 0.88 : 0.96)), t);
        }
        if (z > 0 && !hides(x, y, z - 1)) {
            const pts = [[x0p, y0p, B], [x1p, y0p, B], [x1p, y1p, B], [x0p, y1p, B]];
            quad(buf, pts, [0, 0, -1], pts.map(uvTop), pts.map(() => var0 * 0.72), t);
        }
    }
    const emitGhost = (x, y, z, m, base) => {
        const buf = bufFor(m.key, base);
        for (let f = 0; f < 6; f++) {
            const face = FACES[f], nx = x + face.n[0], ny = y + face.n[1], nz = z + face.n[2];
            const nid = store.inBounds(nx, ny, nz) ? store.get(nx, ny, nz) : AIR;
            if (nid !== AIR && (nid === m.id || opaqueAt(store, nx, ny, nz))) continue;
            const pts = face.c.map(([a, b, c]) => [x + a, y + b, z + c]);
            quad(buf, pts, face.n, pts.map(([a, b]) => [a / 3, b / 3]), pts.map(() => 1));
        }
    };
    for (let z = z0; z < Math.min(z0 + CHUNK, store.height); z++)
        for (let y = y0; y < Math.min(y0 + CHUNK, store.depth); y++)
            for (let x = x0; x < Math.min(x0 + CHUNK, store.width); x++) {
                const id = store.get(x, y, z);
                if (id === AIR) continue;
                const m = MATERIALS[id];
                const base = renderFor(m.key);
                if (base.kind === 'ghost') { emitGhost(x, y, z, m, base); continue; }
                if (z >= cut || options.hidden?.(x,y,z)) continue;
                if (m.render === 'none' || kit(store, x, y, z, id)) continue;
                const g = KIND_GROUP[base.kind || 'opaque'];
                const jitter = 1;
                const macro = 1;
                const t = tint ? tint(x, y, z, m) : null;
                if (m.liquid || m.key === 'ice' || m.key === 'deep_ice') {
                    const key = m.key === 'deep_water' ? 'water' : m.key === 'deep_ice' ? 'ice' : m.key;
                    emitConnectedWater(store,x,y,z,m.key,bufFor(key,renderFor(key)),quad,t,cut);
                    continue;
                }
                if (g === 0 && isBuildingSlab(store, x, y, z, id)) { emitThinSlab(x, y, z, m, base, jitter * macro, t); continue; }
                if (g === 0 && options.rounded !== false && !straight(x, y) && surface.isTerrainCell(x, y, z)) { emitContouredTerrain(x, y, z, m, base, jitter * macro, t); continue; }
                if (g === 0 && options.rounded !== false && !straight(x, y) && (!brokenNear(x, y, z) || options.roundBreaks !== false)) { emitRounded(x, y, z, m, base, jitter * macro, t); continue; }
                for (let f = 0; f < 6; f++) {
                    const face = FACES[f];
                    const nx = x + face.n[0], ny = y + face.n[1], nz = z + face.n[2];
                    const nid = nz >= cut || options.hidden?.(nx,ny,nz) ? AIR : store.get(nx, ny, nz);
                    if (g === 0) { if (hides(nx, ny, nz)) continue; }
                    else if (nid === id || hides(nx, ny, nz)) continue;

                    const capped = face.top && nz >= cut && store.get(nx, ny, nz) !== AIR && opaqueAt(store, nx, ny, nz) && !kit(store, nx, ny, nz);
                    if (m.liquid && f !== 0 && nid !== AIR) continue;

                    let key = m.key, r = base;
                    if (!face.top && base.side && f !== 1) {
                        key = (z + 1 >= cut || store.get(x, y, z + 1) === AIR) ? base.side : 'soil';
                        r = renderFor(key);
                    }
                    const buf = bufFor(key, r);
                    const faceUv = r.uv === 'face', scale = r.scale || 1;

                    let grid = 0, rim = [0, 0, 0, 0], elev = 1;
                    if (face.top && g === 0 && !capped) {
                        grid = m.walkable && !(z + 1 < cut && store.isSolid(x, y, z + 1)) ? 1 : 0;
                        if (grid) rim = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => {
                            if (store.isSolid(x + dx, y + dy, z)) return 0;
                            let d = 1; while (d < 4 && z - d >= 0 && !store.isSolid(x + dx, y + dy, z - d)) d++;
                            return d;
                        });
                        elev = 1 + Math.min(0.24, 0.03 * Math.max(0, z - 1));
                    }
                    const start = buf.positions.length / 3;
                    const ao = [];
                    for (const [dx, dy, dz] of face.c) {

                        let occ = 0;
                        if (g === 0) {
                            const cxw = x + dx, cyw = y + dy, czw = z + dz;
                            const sx = dx ? 0 : -1, sy = dy ? 0 : -1, sz = dz ? 0 : -1;
                            const ox = face.n[0] ? (face.n[0] > 0 ? 0 : -1) : null, oy = face.n[1] ? (face.n[1] > 0 ? 0 : -1) : null, oz = face.n[2] ? (face.n[2] > 0 ? 0 : -1) : null;
                            for (const ddx of ox !== null ? [ox] : [sx, sx + 1]) for (const ddy of oy !== null ? [oy] : [sy, sy + 1]) for (const ddz of oz !== null ? [oz] : [sz, sz + 1]) {
                                if (opaque(cxw + ddx, cyw + ddy, czw + ddz)) occ++;
                            }
                        }
                        const seam = 1;
                        const k = jitter * macro * elev * seam * (1 - Math.min(3, Math.max(0, occ - 1)) * 0.2) * (capped ? 0.55 : 1);
                        ao.push(k);
                        buf.positions.push(x + dx, z + dz, y + dy);
                        buf.normals.push(face.n[0], face.n[2], face.n[1]);
                        const w = [x + dx, y + dy, z + dz], l = [dx, dy, dz];
                        let u = faceUv ? l[face.u] : w[face.u] / scale, v = faceUv ? l[face.v] : w[face.v] / scale;
                        if (face.flipU) u = faceUv ? 1 - u : -u;
                        buf.uvs.push(u, v);
                        const vt = vertexTint ? vertexTint(x + dx, y + dy, z + dz, face.n) : t;
                        buf.colors.push(k * (vt ? vt[0] : 1), k * (vt ? vt[1] : 1), k * (vt ? vt[2] : 1));
                        buf.rims.push(...rim); buf.grids.push(grid);
                    }

                    if (ao[0] + ao[2] >= ao[1] + ao[3]) buf.indices.push(start, start + 2, start + 1, start, start + 3, start + 2);
                    else buf.indices.push(start + 1, start + 3, start + 2, start + 1, start, start + 3);
                }
            }
    if (scars?.size && options.rounded !== false) {
        const zHi = Math.min(z0 + CHUNK, store.height, cut);
        for (const k of scars) {
            const p1 = k.indexOf(','), p2 = k.indexOf(',', p1 + 1);
            const sx = +k.slice(0, p1), sy = +k.slice(p1 + 1, p2), sz = +k.slice(p2 + 1);
            if (sx < x0 || sx >= x0 + CHUNK || sy < y0 || sy >= y0 + CHUNK || sz < z0 || sz >= zHi) continue;
            if (options.hidden?.(sx, sy, sz) || store.isSolid(sx, sy, sz)) continue;
            const st = tint ? tint(sx, sy, sz, MATERIALS[0]) : null;
            emitDestructionHole(sx, sy, sz, st);
        }
    }
    return [...out.values()];
}
