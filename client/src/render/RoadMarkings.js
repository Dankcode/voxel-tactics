// PLAN-12 road paint: thin, centred markings drawn over asphalt (no painted voxel cells).
// Street carriageways keep dashed centre lines + junction zebra crossings; elevated highway overpasses
// draw simple straight continuous highway lines on their own group with ZERO crosswalks so hiding the
// overpass on zoom hides its road paint cleanly without affecting the street below.
import * as THREE from 'three';
import { MAT } from '../../../shared/voxel/Materials.js';
import { renderFor } from './RenderTable.js';

const LINE = 0.12, DASH = 2, BAR = 0.36, BAR_GAP = 0.34;
const isRoadId = id => id === MAT.asphalt || id === MAT.road_mark;

/** Pure planner (testable): road cells -> { dashes, bars, overpassQuads }. */
export function planRoadPaint(store, isRoad = isRoadId, opts = {}) {
    const W = store.width, D = store.depth, H = store.height;
    const streetDatum = opts?.streetDatum ?? null;
    const ov = opts?.overpass || null;
    const inOverpass = (x, y, z) => (ov && z >= ov.deckZ - 1 && x >= (ov.x0 ?? 0) && x <= (ov.x1 ?? W - 1) && y >= ov.y0 && y <= ov.y1)
        || (streetDatum != null && z >= streetDatum + 5);

    const top = new Int16Array(W * D).fill(-1);
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        // When an elevated overpass is present, still discover street-level asphalt underneath for street markings!
        let picked = -1;
        if (ov) {
            for (let z = Math.min(H - 1, ov.deckZ - 1); z >= 0; z--) {
                if (store.isSolid(x, y, z)) {
                    if (isRoad(store.get(x, y, z)) && !inOverpass(x, y, z)) picked = z;
                    break;
                }
            }
        } else {
            const z = store.topSolid(x, y);
            if (z >= 0 && isRoad(store.get(x, y, z)) && !inOverpass(x, y, z)) picked = z;
        }
        top[x + y * W] = picked;
    }

    const road = (x, y) => x >= 0 && y >= 0 && x < W && y < D ? top[x + y * W] : -1;
    const dashes = [], bars = [];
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

    // Elevated highway overpass: simple straight continuous lines along the roadway with zero crosswalks.
    const overpassQuads = [];
    if (ov && Number.isFinite(ov.deckZ)) {
        const x0 = Math.max(1, ov.x0 ?? 0);
        const x1 = Math.min(W - 2, ov.x1 ?? (W - 1));
        const deckZ = ov.deckZ;
        const lineRows = ov.wide
            ? [{ y: ov.y0 + 2, sampleY: ov.y0 + 1, color: 'white' }, { y: ov.y0 + 6, sampleY: ov.y0 + 5, color: 'white' }]
            : [{ y: ov.y0 + 3, sampleY: ov.y0 + 2, color: 'yellow' }];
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

    return { dashes, bars, overpassQuads };
}

/** Rectangles from the inferred planner as quads (one colour: white). */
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
            const { dashes, bars, overpassQuads: ovQ } = planRoadPaint(store, isRoadId, opts);
            streetQuads.push(...[...dashes, ...bars].map(rectQuad));
            overpassQuads.push(...ovQ);
        }

        const emit = (targetGroup, list) => {
            for (const [color, material] of [['white', this.material], ['yellow', this.yellow]]) {
                const pos = [], idx = [];
                for (const q of list) {
                    if ((q.color === 'yellow' ? 'yellow' : 'white') !== color) continue;
                    const h = q.z + 1 - drop + 0.012, b = pos.length / 3;
                    for (const [x, y] of q.c) pos.push(x, h, y);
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
