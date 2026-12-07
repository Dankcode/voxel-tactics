import * as THREE from 'three';
import { MAT } from '../../../shared/voxel/Materials.js';
import { renderFor } from './RenderTable.js';
import { ensureMapSurface } from '../../../shared/world/MapSurface.js';

const LINE = 0.12, DASH = 2, BAR = 0.36, BAR_GAP = 0.34;
const isRoadId = id => id === MAT.asphalt || id === MAT.road_mark;

export function planRoadPaint(store, isRoad = isRoadId, opts = {}) {
    const W = store.width, D = store.depth, H = store.height;
    const streetDatum = opts?.streetDatum ?? null;
    const ov = opts?.overpass || null;
    const inOverpass = (x, y, z) => (ov && z >= ov.deckZ - 1 && x >= (ov.x0 ?? 0) && x <= (ov.x1 ?? W - 1) && y >= ov.y0 && y <= ov.y1)
        || (streetDatum != null && z >= streetDatum + 5);

    const top = new Int16Array(W * D).fill(-1);
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        let picked = -1;
        const surfs = store.surfaces(x, y);
        for (let i = surfs.length - 1; i >= 0; i--) {
            const z = surfs[i].z;
            if (ov && z >= ov.deckZ) continue;
            if (isRoad(store.get(x, y, z)) && !inOverpass(x, y, z)) { picked = z; break; }
        }
        if (picked < 0 && !ov) {
            const z = store.topSolid(x, y);
            if (z >= 0 && isRoad(store.get(x, y, z)) && !inOverpass(x, y, z)) picked = z;
        }
        top[x + y * W] = picked;
    }

    const parkingLots = opts?.parkingLots || [];
    const parkingMask = new Set();
    for (const lot of parkingLots) {
        const x1 = lot.x0 + (lot.w ?? 8) - 1, y1 = lot.y0 + (lot.d ?? 8) - 1;
        for (let y = Math.max(0, lot.y0); y <= Math.min(D - 1, y1); y++) {
            for (let x = Math.max(0, lot.x0); x <= Math.min(W - 1, x1); x++) parkingMask.add(x + y * W);
        }
        if (lot.apron) {
            for (let y = Math.max(0, lot.apron.y0); y <= Math.min(D - 1, lot.apron.y1); y++) {
                for (let x = Math.max(0, lot.apron.x0); x <= Math.min(W - 1, lot.apron.x1); x++) parkingMask.add(x + y * W);
            }
        }
    }

    const road = (x, y) => x >= 0 && y >= 0 && x < W && y < D && !parkingMask.has(x + y * W) ? top[x + y * W] : -1;
    const dashes = [], bars = [], stalls = [];
    const bands = { x: new Map(), y: new Map() };
    for (const axis of ['x', 'y']) {
        const outer = axis === 'x' ? W : D, inner = axis === 'x' ? D : W;
        for (let a = 0; a < outer; a++) {
            let b = 0;
            while (b < inner) {
                const at = i => axis === 'x' ? road(a, i) : road(i, a), z = at(b);
                if (z < 0) { b++; continue; }
                let e = b; while (e + 1 < inner && at(e + 1) === z) e++;
                const len = e - b + 1;
                if (len >= 3 && len <= 6 && at(b - 1) !== z && at(e + 1) !== z) for (let i = b; i <= e; i++) bands[axis].set(axis === 'x' ? a + i * W : i + a * W, { lo: b, len, z });
                b = e + 1;
            }
        }
    }
    for (const [axis, band] of Object.entries(bands)) for (const [key, s] of band) {
        const x = key % W, y = Math.floor(key / W), along = axis === 'x' ? x : y;
        if (s.lo !== (axis === 'x' ? y : x)) continue;
        const c = s.lo + s.len / 2;
        if (Math.floor(along / DASH) % 2 === 0) dashes.push(axis === 'x' ? { x0: x, x1: x + 1, y0: c - LINE / 2, y1: c + LINE / 2, z: s.z } : { x0: c - LINE / 2, x1: c + LINE / 2, y0: y, y1: y + 1, z: s.z });
        for (const dir of [-1, 1]) {
            const nx = axis === 'x' ? x + dir : x, ny = axis === 'x' ? y : y + dir;
            if (road(nx, ny) !== s.z || band.has(nx + ny * W)) continue;
            for (let o = s.lo + 0.25; o + BAR <= s.lo + s.len - 0.2; o += BAR + BAR_GAP)
                bars.push(axis === 'x' ? { x0: x + 0.1, x1: x + 0.9, y0: o, y1: o + BAR, z: s.z } : { x0: o, x1: o + BAR, y0: y + 0.1, y1: y + 0.9, z: s.z });
        }
    }

    const stallLots = parkingLots.filter(l => ['parking_lot', 'transit_bay', 'motor_pool'].includes(l.kind));
    const lotTopZ = lot => {
        const counts = new Map();
        const w = lot.w ?? 8, d = lot.d ?? 8;
        for (let y = lot.y0; y < lot.y0 + d; y++) for (let x = lot.x0; x < lot.x0 + w; x++) {
            if (x < 0 || y < 0 || x >= W || y >= D) continue;
            const z = top[x + y * W];
            if (z >= 0) counts.set(z, (counts.get(z) || 0) + 1);
        }
        let best = -1, bestCount = 0;
        for (const [z, c] of counts) if (c > bestCount) { best = z; bestCount = c; }
        return best;
    };
    const intactAsphalt = (x, y, z) => {
        const ix = Math.floor(x), iy = Math.floor(y);
        return ix >= 0 && iy >= 0 && ix < W && iy < D && top[ix + iy * W] === z && !store.isSolid(ix, iy, z + 1);
    };
    for (const lot of stallLots) {
        const lz = lotTopZ(lot);
        if (lz < 0) continue;
        const x0 = lot.x0, y0 = lot.y0, w = lot.w ?? 8, d = lot.d ?? 8;
        const ewAisle = lot.side === 'e' || lot.side === 'w';
        if (!ewAisle) {
            for (const o of [1, 3, 5, 7]) {
                const cy = y0 + o;
                if (cy <= y0 + 0.2 || cy >= y0 + d - 0.2) continue;
                if (intactAsphalt(x0 + 0.5, cy, lz) && intactAsphalt(x0 + 1.8, cy, lz)) {
                    stalls.push({ x0: x0 + 0.15, x1: x0 + 2.35, y0: cy - 0.045, y1: cy + 0.045, z: lz });
                }
                if (intactAsphalt(x0 + w - 0.5, cy, lz) && intactAsphalt(x0 + w - 1.8, cy, lz)) {
                    stalls.push({ x0: x0 + w - 2.35, x1: x0 + w - 0.15, y0: cy - 0.045, y1: cy + 0.045, z: lz });
                }
            }
            for (let by = y0 + 1; by < y0 + d - 1; by++) {
                if (intactAsphalt(x0 + 0.2, by + 0.5, lz)) stalls.push({ x0: x0 + 0.15, x1: x0 + 0.23, y0: by, y1: by + 1, z: lz });
                if (intactAsphalt(x0 + w - 0.2, by + 0.5, lz)) stalls.push({ x0: x0 + w - 0.23, x1: x0 + w - 0.15, y0: by, y1: by + 1, z: lz });
            }
        } else {
            for (const o of [1, 3, 5, 7]) {
                const cx = x0 + o;
                if (cx <= x0 + 0.2 || cx >= x0 + w - 0.2) continue;
                if (intactAsphalt(cx, y0 + 0.5, lz) && intactAsphalt(cx, y0 + 1.8, lz)) {
                    stalls.push({ x0: cx - 0.045, x1: cx + 0.045, y0: y0 + 0.15, y1: y0 + 2.35, z: lz });
                }
                if (intactAsphalt(cx, y0 + d - 0.5, lz) && intactAsphalt(cx, y0 + d - 1.8, lz)) {
                    stalls.push({ x0: cx - 0.045, x1: cx + 0.045, y0: y0 + d - 2.35, y1: y0 + d - 0.15, z: lz });
                }
            }
            for (let bx = x0 + 1; bx < x0 + w - 1; bx++) {
                if (intactAsphalt(bx + 0.5, y0 + 0.2, lz)) stalls.push({ x0: bx, x1: bx + 1, y0: y0 + 0.15, y1: y0 + 0.23, z: lz });
                if (intactAsphalt(bx + 0.5, y0 + d - 0.2, lz)) stalls.push({ x0: bx, x1: bx + 1, y0: y0 + d - 0.23, y1: y0 + d - 0.15, z: lz });
            }
        }
    }

    const overpassQuads = [];
    if (ov && Number.isFinite(ov.deckZ)) {
        const x0 = Math.max(1, ov.x0 ?? 0);
        const x1 = Math.min(W - 2, ov.x1 ?? (W - 1));
        const deckZ = ov.deckZ;
        const lineRows = [];
        const mid = (ov.y0 + ov.y1 + 1) / 2;
        lineRows.push({ y: mid - 0.14, sampleY: Math.floor(mid) - 1, color: 'yellow' });
        lineRows.push({ y: mid + 0.14, sampleY: Math.floor(mid), color: 'yellow' });
        for (const row of lineRows) {
            let runStart = null;
            for (let x = x0; x <= x1 + 1; x++) {
                const intact = x <= x1 && isRoad(store.get(x, row.sampleY, deckZ)) && isRoad(store.get(x, row.sampleY + 1, deckZ));
                if (intact && runStart === null) runStart = x;
                else if (!intact && runStart !== null) {
                    overpassQuads.push({
                        c: [[runStart, row.y - LINE / 2], [x, row.y - LINE / 2], [x, row.y + LINE / 2], [runStart, row.y + LINE / 2]],
                        z: deckZ,
                        color: row.color,
                        overpass: true
                    });
                    runStart = null;
                }
            }
        }
    }

    return { dashes, bars, stalls, overpassQuads };
}

const rectQuad = r => ({ c: [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]], z: r.z, color: 'white' });

export class RoadMarkings {
    constructor(scene) {
        this.scene = scene;
        this.group = new THREE.Group();
        this.group.name = 'road-paint';
        this.streetGroup = new THREE.Group();
        this.overpassGroup = new THREE.Group();
        this.group.add(this.streetGroup, this.overpassGroup);
        scene.scene.add(this.group);
        this.material = new THREE.MeshStandardMaterial({ color: 0xe9e4d4, roughness: 0.85, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        this.yellow = new THREE.MeshStandardMaterial({ color: 0xd8a43a, roughness: 0.85, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        this.cut = Infinity;
        this.z = 0;
        this.overpassVisible = true;
    }

    build(store, plan = null, opts = {}) {
        this.clear();
        const drop = renderFor('asphalt').drop || 0;
        const streetQuads = [];
        const overpassQuads = [];

        if (plan?.quads?.length) {
            const valid = plan.quads.filter(q => {
                const cx = Math.floor((q.c[0][0] + q.c[2][0]) / 2), cy = Math.floor((q.c[0][1] + q.c[2][1]) / 2);
                if (cx < 0 || cy < 0 || cx >= store.width || cy >= store.depth) return false;
                const z = store.topSolid(cx, cy);
                return z === q.z && isRoadId(store.get(cx, cy, z));
            });
            streetQuads.push(...valid);
        } else {
            const { dashes, bars, stalls, overpassQuads: ovQ } = planRoadPaint(store, isRoadId, opts);
            streetQuads.push(...[...dashes, ...bars, ...(stalls || [])].map(rectQuad));
            overpassQuads.push(...ovQ);
        }

        const surface = ensureMapSurface(store);
        const roadDropOf = k => renderFor(k === 'road_slope' ? 'asphalt' : k === 'cobble_slope' ? 'cobble' : k).drop || 0;
        const paintY = (x, y, q) => {
            if (!q.overpass && surface) {
                const ix = Math.max(0, Math.min(store.width - 1, Math.floor(x)));
                const iy = Math.max(0, Math.min(store.depth - 1, Math.floor(y)));
                if (surface.isTerrainCell(ix, iy, q.z)) return surface.heightAt(x, y, q.z, roadDropOf) + 0.015;
            }
            return q.z + 1 - drop + 0.012;
        };
        const emit = (targetGroup, list) => {
            for (const [color, material] of [['white', this.material], ['yellow', this.yellow]]) {
                const pos = [], idx = [];
                for (const q of list) {
                    if ((q.color === 'yellow' ? 'yellow' : 'white') !== color) continue;
                    const b = pos.length / 3;
                    for (const [x, y] of q.c) pos.push(x, paintY(x, y, q), y);
                    const [a, c1, c2] = q.c, cross = (c1[0] - a[0]) * (c2[1] - a[1]) - (c1[1] - a[1]) * (c2[0] - a[0]);
                    if (cross > 0) idx.push(b, b + 2, b + 1, b, b + 3, b + 2); else idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
                    if (!q.overpass) this.z = Math.max(this.z, q.z);
                }
                if (!idx.length) continue;
                const g = new THREE.BufferGeometry();
                g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
                g.setIndex(idx);
                g.computeVertexNormals();
                const mesh = new THREE.Mesh(g, material);
                mesh.receiveShadow = true;
                mesh.renderOrder = 2;
                targetGroup.add(mesh);
            }
        };

        emit(this.streetGroup, streetQuads);
        emit(this.overpassGroup, overpassQuads);
        this.setCut(this.cut);
        this.setOverpassVisible(this.overpassVisible);
    }

    setOverpassVisible(visible) {
        this.overpassVisible = !!visible;
        if (this.overpassGroup) this.overpassGroup.visible = this.overpassVisible;
    }

    setCut(top) { this.cut = top; this.streetGroup.visible = !(top <= this.z); }

    clear() {
        for (const grp of [this.streetGroup, this.overpassGroup]) {
            for (const c of [...grp.children]) { grp.remove(c); c.geometry.dispose(); }
        }
        this.z = 0;
    }
}
