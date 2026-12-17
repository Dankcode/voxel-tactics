import * as THREE from 'three';
import { renderFor } from './RenderTable.js';

function hash(...n) { let h = 2166136261; for (const v of n) { h ^= (v * 2654435761) >>> 0; h = Math.imul(h, 16777619) >>> 0; } return (h >>> 0) / 4294967296; }

class Builder {
    constructor(uvScale = 2) { this.pos = []; this.nrm = []; this.col = []; this.uv = []; this.boxes = 0; this.uvScale = uvScale; }
    push(p, n, c) {
        this.pos.push(...p); this.nrm.push(...n); this.col.push(...c);
        const k = 1 / this.uvScale;
        if (n[1]) this.uv.push(p[0] * k, p[2] * k); else if (n[0]) this.uv.push(p[2] * k, p[1] * k); else this.uv.push(p[0] * k, p[1] * k);
    }
    box(x0, z0, x1, z1, y0, y1, c, { top = true, bottom = false } = {}) {
        const faces = [
            [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]],
            [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]],
            [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]],
            [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]]
        ];
        if (top) faces.push([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]]);
        if (bottom) faces.push([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]]);
        for (const [a, b, cc, d, n] of faces) for (const p of [a, b, cc, a, cc, d]) this.push(p, n, c);
        this.boxes++;
    }
    slab(x0, z0, x1, z1, y, c) {
        for (const p of [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z1], [x1, y, z0], [x0, y, z0]]) this.push(p, [0, 1, 0], c);
    }
    face(x0, z0, x1, z1, y0, y1, n, c) {
        const q = n[2] ? [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]] : [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]];
        const order = (n[2] > 0 || n[0] < 0) ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
        for (const i of order) this.push(q[i], n, c);
    }
    get empty() { return !this.pos.length; }
    mesh(material) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
        const m = new THREE.Mesh(g, material || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
        m.receiveShadow = true; m.castShadow = false;
        m.userData.worldRing = true; m.userData.noPick = true;
        return m;
    }
}

const CONNECTS = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };

export function ringRoadAt(world, lx, ly) {
    const inside = lx >= 0 && ly >= 0 && lx < world.LW && ly < world.LD;
    const roadOf = (x, y) => world.roads.find(r => r.lx === x && r.ly === y)?.road || null;
    if (inside) return roadOf(lx, ly);
    const cx = Math.max(0, Math.min(world.LW - 1, lx)), cy = Math.max(0, Math.min(world.LD - 1, ly));
    if (cx !== lx && cy !== ly) return null;
    const side = lx < 0 ? 'w' : lx >= world.LW ? 'e' : ly < 0 ? 'n' : 's';
    const edge = roadOf(cx, cy);
    if (!edge?.[side]) return null;
    return side === 'w' || side === 'e' ? { w: true, e: true, n: false, s: false } : { n: true, s: true, w: false, e: false };
}

const CONC = [0.5, 0.5, 0.48], CONC_DARK = [0.36, 0.36, 0.35], HAZARD = [0.86, 0.68, 0.12], HAZARD_DARK = [0.12, 0.12, 0.12], STEEL = [0.3, 0.32, 0.34];
const ROCK = [0.24, 0.22, 0.24], ROCK_DARK = [0.15, 0.14, 0.17];
const DROP = 16;

function edgeBox(b, L, side, lx, ly, u0, u1, v0, v1, y0, y1, c) {
    const bx = lx * L, bz = ly * L;
    if (side === 'n') b.box(bx + u0, bz - v1, bx + u1, bz - v0, y0, y1, c);
    else if (side === 's') b.box(bx + u0, bz + L + v0, bx + u1, bz + L + v1, y0, y1, c);
    else if (side === 'w') b.box(bx - v1, bz + u0, bx - v0, bz + u1, y0, y1, c);
    else b.box(bx + L + v0, bz + u0, bx + L + v1, bz + u1, y0, y1, c);
}

function barrier(b, L, kind, side, lx, ly, top, road) {
    const E = (u0, u1, v0, v1, y0, y1, c) => edgeBox(b, L, side, lx, ly, u0, u1, v0, v1, y0, y1, c);
    if (kind === 'wall') {
        E(-0.4, L + 0.4, 0, 0.7, top, top + 1.3, road ? STEEL : CONC);
        E(-0.4, L + 0.4, -0.05, 0.75, top + 1.3, top + 1.45, CONC_DARK);
        for (let u = 0; u < L; u += 2) E(u, u + 1, -0.03, 0, top + 0.2, top + 0.6, HAZARD);
        for (let u = 0; u <= L; u += 2) E(u - 0.07, u + 0.07, 0.28, 0.42, top + 1.45, top + 5.2, STEEL);
        E(-0.4, L + 0.4, 0.3, 0.4, top + 3.2, top + 3.3, STEEL);
        E(-0.4, L + 0.4, 0.3, 0.4, top + 5.1, top + 5.2, STEEL);
        for (let u = 1; u < L; u += 2) E(u - 0.5, u + 0.5, 0.2, 0.5, top + 5.25, top + 5.5, [0.42, 0.44, 0.46]);
        if (road) E(1, L - 1, -0.05, 0, top + 0.75, top + 1.15, HAZARD);
        return;
    }
    E(-0.05, L + 0.05, 0, 0.6, top - DROP, top + 0.02, ROCK);
    for (let u = 0; u < L; u += 1.6) E(u, u + 1.5, 0.3, 0.9 + hash(lx, ly, u * 13, 9), top - DROP, top - 1 - hash(lx, ly, u * 13, 9) * 5, ROCK_DARK);
    for (let u = 0.2; u <= L; u += 2) E(u - 0.07, u + 0.07, -0.25, -0.1, top, top + 1.1, STEEL);
    E(-0.05, L + 0.05, -0.25, -0.12, top + 0.95, top + 1.08, HAZARD);
}

export const INNER_INSET = 1;
export const PIT_DEPTH = 3;
const PIT_TINT = [0.42, 0.36, 0.3], RUBBLE_TINT = [0.55, 0.55, 0.53];

export function innerFill(world, playable) {
    const inside = (lx, ly) => lx >= 0 && ly >= 0 && lx < world.LW && ly < world.LD;
    const lots = world.ring.filter(r => inside(r.lx, r.ly));
    const key = (lx, ly) => `${lx},${ly}`;
    const isInner = new Set(lots.map(r => key(r.lx, r.ly)));
    const clusterOf = new Map(), clusters = [];
    for (const r of lots) {
        if (clusterOf.has(key(r.lx, r.ly))) continue;
        const c = { lots: [], flooded: false };
        const q = [r]; clusterOf.set(key(r.lx, r.ly), c);
        while (q.length) {
            const l = q.pop(); c.lots.push(l);
            for (const [dx, dy] of Object.values(CONNECTS)) {
                const k = key(l.lx + dx, l.ly + dy);
                if (!isInner.has(k) || clusterOf.has(k)) continue;
                clusterOf.set(k, c); q.push(lots.find(o => key(o.lx, o.ly) === k));
            }
        }
        const faces = c.lots.reduce((n, l) => n + Object.values(CONNECTS).filter(([dx, dy]) => playable(l.lx + dx, l.ly + dy)).length, 0);
        if (!faces) continue;
        const seed = Math.min(...c.lots.map(l => l.lx * 97 + l.ly));
        c.flooded = hash(seed, world.LW, 41) < 0.35;
        clusters.push(c);
    }
    const pits = new Set(clusters.flatMap(c => c.lots.map(l => key(l.lx, l.ly))));
    return { clusters, pitAt: (lx, ly) => pits.has(key(lx, ly)), isInner: (lx, ly) => isInner.has(key(lx, ly)) };
}

export function innerRect(L, lx, ly, playable) {
    const inset = (dx, dy) => playable(lx + dx, ly + dy) ? INNER_INSET : 0;
    return [lx * L + inset(-1, 0), ly * L + inset(0, -1), lx * L + L - inset(1, 0), ly * L + L - inset(0, 1)];
}

function drawInner(inner, { L, top, B, library, playable }) {
    const tex = key => (library ? renderFor(key)?.tex : null) ? [1, 1, 1] : null;
    let n = 0;
    for (const c of inner.clusters) {
        const floorY = top - PIT_DEPTH;
        for (const l of c.lots) {
            const r = innerRect(L, l.lx, l.ly, playable);
            const x0 = l.lx * L, z0 = l.ly * L;
            B('ground:soil').slab(x0, z0, x0 + L, z0 + L, floorY, tex('soil') ? PIT_TINT : BASE_COLOR.soil);
            for (let i = 0; i < 3 && !c.flooded; i++) {
                const cx = r[0] + 1 + hash(l.lx, l.ly, i, 11) * (r[2] - r[0] - 3), cz = r[1] + 1 + hash(l.lx, l.ly, i, 13) * (r[3] - r[1] - 3);
                const w = 0.8 + hash(l.lx, l.ly, i, 17) * 1.4, h = 0.3 + hash(l.lx, l.ly, i, 19) * 0.7;
                B('pit:concrete_wall').box(cx, cz, cx + w, cz + w * 0.7, floorY, floorY + h, tex('concrete_wall') ? RUBBLE_TINT : CONC_DARK);
            }
            if (c.flooded) B('glass').slab(x0, z0, x0 + L, z0 + L, top - 1.2, [0.08, 0.13, 0.15]);
            if (r[0] > x0) B('ground:concrete').slab(x0, z0, r[0], z0 + L, top, tex('concrete') || BASE_COLOR.concrete);
            if (r[2] < x0 + L) B('ground:concrete').slab(r[2], z0, x0 + L, z0 + L, top, tex('concrete') || BASE_COLOR.concrete);
            if (r[1] > z0) B('ground:concrete').slab(r[0], z0, r[2], r[1], top, tex('concrete') || BASE_COLOR.concrete);
            if (r[3] < z0 + L) B('ground:concrete').slab(r[0], r[3], r[2], z0 + L, top, tex('concrete') || BASE_COLOR.concrete);
            for (const [side, [dx, dy]] of Object.entries(CONNECTS)) {
                if (inner.pitAt(l.lx + dx, l.ly + dy)) continue;
                const wb = B('pit:concrete_wall'), wc = tex('concrete_wall') || BASE_COLOR.concrete_wall;
                const t = 0.25;
                const [a0, b0, a1, b1] = side === 'n' ? [r[0], r[1], r[2], r[1] + t] : side === 's' ? [r[0], r[3] - t, r[2], r[3]] : side === 'w' ? [r[0], r[1], r[0] + t, r[3]] : [r[2] - t, r[1], r[2], r[3]];
                wb.box(a0, b0, a1, b1, floorY, top, wc, { top: true });
                if (!playable(l.lx + dx, l.ly + dy)) continue;
                const fb = B('barrier'), along = side === 'n' || side === 's';
                const [f0, g0, f1, g1] = side === 'n' ? [r[0], r[1] - 0.12, r[2], r[1]] : side === 's' ? [r[0], r[3], r[2], r[3] + 0.12] : side === 'w' ? [r[0] - 0.12, r[1], r[0], r[3]] : [r[2], r[1], r[2] + 0.12, r[3]];
                fb.box(f0, g0, f1, g1, top + 0.48, top + 0.56, STEEL);
                fb.box(f0, g0, f1, g1, top + 1.0, top + 1.1, HAZARD);
                const len = along ? f1 - f0 : g1 - g0;
                for (let u = 0; u <= len; u += 2) {
                    const px = along ? f0 + u : (f0 + f1) / 2, pz = along ? (g0 + g1) / 2 : g0 + u;
                    fb.box(px - 0.06, pz - 0.06, px + 0.06, pz + 0.06, top, top + 1.12, STEEL);
                }
            }
            n++;
        }
    }
    return n;
}

export const FADE_TILES = 11;
export const SHROUD = 0x040506;
const SHROUD_RGB = [0.016, 0.02, 0.024];
const RES = 2, KEEP_BACK = 3;
const GROUND_KEYS = new Set(['asphalt', 'paving', 'concrete', 'lawn', 'gravel', 'sand', 'cobble', 'soil', 'sidewalk', 'grass', 'dirt']);
const WALLS = { city: ['concrete_wall', 'brick', 'stucco', 'concrete_wall'], suburban: ['brick', 'stucco', 'siding'], industrial: ['siding', 'concrete_wall'], desert: ['stucco'] };
const STOREYS = { city: [3, 6], suburban: [1, 2], industrial: [2, 3], desert: [1, 2] };
const BASE_COLOR = { asphalt: [0.2, 0.21, 0.22], paving: [0.55, 0.55, 0.53], concrete: [0.5, 0.5, 0.48], lawn: [0.27, 0.36, 0.2], gravel: [0.42, 0.4, 0.37], sand: [0.6, 0.52, 0.4], cobble: [0.45, 0.42, 0.38], soil: [0.33, 0.27, 0.2], brick: [0.55, 0.32, 0.25], stucco: [0.7, 0.66, 0.58], siding: [0.5, 0.53, 0.55], concrete_wall: [0.56, 0.56, 0.54], roof: [0.3, 0.3, 0.31], glass: [0.12, 0.15, 0.18] };

function smooth(e0, e1, x) { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }

export function shroudField(world, margin, playable) {
    const L = world.lot, x0 = -margin * L, z0 = -margin * L, w = (world.LW + 2 * margin) * L, h = (world.LD + 2 * margin) * L;
    const nx = w * RES, nz = h * RES, raw = new Float32Array(nx * nz);
    const grid = new Uint8Array(world.LW * world.LD);
    for (let ly = 0; ly < world.LD; ly++) for (let lx = 0; lx < world.LW; lx++) if (playable(lx, ly)) grid[lx + ly * world.LW] = 1;
    const rects = [];
    for (let ly = 0; ly < world.LD; ly++) for (let lx = 0; lx < world.LW; lx++) {
        if (!grid[lx + ly * world.LW]) continue;
        if (lx > 0 && ly > 0 && lx < world.LW - 1 && ly < world.LD - 1
            && grid[lx - 1 + ly * world.LW] && grid[lx + 1 + ly * world.LW]
            && grid[lx + (ly - 1) * world.LW] && grid[lx + (ly + 1) * world.LW]) continue;
        rects.push([lx * L, ly * L, lx * L + L, ly * L + L]);
    }
    const maxW = world.LW * L, maxD = world.LD * L;
    for (let j = 0; j < nz; j++) {
        const z = z0 + (j + 0.5) / RES;
        const inZ = z >= 0 && z < maxD, ly = inZ ? Math.floor(z / L) : -1;
        for (let i = 0; i < nx; i++) {
            const x = x0 + (i + 0.5) / RES;
            if (inZ && x >= 0 && x < maxW && grid[Math.floor(x / L) + ly * world.LW]) continue;
            let d2 = Infinity;
            for (let k = 0; k < rects.length; k++) {
                const r = rects[k];
                const dx = x < r[0] ? r[0] - x : x > r[2] ? x - r[2] : 0;
                const dz = z < r[1] ? r[1] - z : z > r[3] ? z - r[3] : 0;
                const q = dx * dx + dz * dz;
                if (q < d2) d2 = q;
            }
            raw[i + j * nx] = smooth(0.25, FADE_TILES, Math.sqrt(d2));
        }
    }
    const tmp = new Float32Array(nx * nz), R = 2;
    for (let pass = 0; pass < 2; pass++) {
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let a = 0, n = 0; for (let k = -R; k <= R; k++) { const ii = i + k; if (ii >= 0 && ii < nx) { a += raw[ii + j * nx]; n++; } } tmp[i + j * nx] = a / n; }
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let a = 0, n = 0; for (let k = -R; k <= R; k++) { const jj = j + k; if (jj >= 0 && jj < nz) { a += tmp[i + jj * nx]; n++; } } raw[i + j * nx] = a / n; }
    }
    const data = new Uint8Array(nx * nz);
    for (let i = 0; i < data.length; i++) data[i] = Math.round(Math.min(1, raw[i] * 0.985) * 255);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (i === 0 || j === 0 || i === nx - 1 || j === nz - 1) data[i + j * nx] = 255;
    const tex = new THREE.DataTexture(data, nx, nz, THREE.RedFormat, THREE.UnsignedByteType);
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    const at = (x, z) => { const i = Math.max(0, Math.min(nx - 1, Math.floor((x - x0) * RES))), j = Math.max(0, Math.min(nz - 1, Math.floor((z - z0) * RES))); return data[i + j * nx] / 255; };
    return { tex, rect: [x0, z0, w, h], at };
}

export function shroudMaterial(material, field) {
    material.onBeforeCompile = sh => {
        sh.uniforms.uShroud = { value: field.tex };
        sh.uniforms.uShroudRect = { value: new THREE.Vector4(...field.rect) };
        sh.uniforms.uShroudColor = { value: new THREE.Color(SHROUD) };
        sh.vertexShader = 'varying vec2 vShroudXZ;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n\tvShroudXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
        sh.fragmentShader = 'uniform sampler2D uShroud;\nuniform vec4 uShroudRect;\nuniform vec3 uShroudColor;\nvarying vec2 vShroudXZ;\n' + sh.fragmentShader.replace('#include <fog_fragment>', 'float shroudK = texture2D(uShroud, (vShroudXZ - uShroudRect.xy) / uShroudRect.zw).r;\n\tgl_FragColor.rgb = mix(gl_FragColor.rgb, uShroudColor, shroudK);\n#include <fog_fragment>');
    };
    material.customProgramCacheKey = () => 'world-shroud';
    material.userData.shroud = field;
    return material;
}

function materialFor(key, field, library) {
    const r = (library ? renderFor : () => null)(key);
    const map = r?.tex ? library.tex(r.tex, false) : null;
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness: 0.92, metalness: 0 });
    return shroudMaterial(m, field);
}

export function buildWorldRing(world, { margin = 3, ground = null, store = null, library = null } = {}) {
    if (!world) return null;
    const L = world.lot, top = (ground ?? world.datum) + 1 - 0.02, G = Math.round(ground ?? world.datum);
    const edge = world.edge || 'shadow';
    const kind = edge === 'containment' ? 'wall' : edge === 'drop' ? 'drop' : null;
    const low = kind === 'drop' ? DROP : 0, floor = top - low;
    const ringSet = new Set(world.ring.map(r => `${r.lx},${r.ly}`));
    const playable = (lx, ly) => lx >= 0 && ly >= 0 && lx < world.LW && ly < world.LD && !ringSet.has(`${lx},${ly}`);
    const playTile = (x, y) => playable(Math.floor(x / L), Math.floor(y / L));
    const field = shroudField(world, margin, playable);
    const builders = new Map();
    const B = key => { if (!builders.has(key)) builders.set(key, new Builder((library ? renderFor : () => null)(key)?.scale ?? 2)); return builders.get(key); };
    const W = world.LW * L, D = world.LD * L;
    const groundKeyAt = (x, y) => {
        if (!store) return null;
        const k = store.material(x, y, G)?.key;
        if (GROUND_KEYS.has(k)) return k;
        const t = store.topSolid(x, y), tk = t >= 0 ? store.material(x, y, t)?.key : null;
        return GROUND_KEYS.has(tk) && t <= G + 1 ? tk : null;
    };
    const nearestPlayable = (x, y) => {
        for (let r = 1; r <= L; r++) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
            const qx = x + dx, qy = y + dy;
            if (qx >= 0 && qy >= 0 && qx < W && qy < D && playTile(qx, qy)) return [qx, qy];
        }
        return null;
    };
    const fallback = { suburban: 'lawn', rural: 'soil', industrial: 'gravel', desert: 'sand', city: 'paving' }[world.style] || 'paving';
    const inner = kind === 'drop' ? null : innerFill(world, playable);
    const pitCell = (x, y) => inner?.pitAt(Math.floor(x / L), Math.floor(y / L)) && x >= 0 && y >= 0 && x < W && y < D;
    const x0 = -margin * L, z0 = -margin * L, x1 = W + margin * L, z1 = D + margin * L;
    const keyAt = new Map();
    for (let y = z0; y < z1; y++) {
        let run = null;
        const flush = () => {
            if (!run) return;
            const surface = renderFor(run.key);
            const tint = library && surface.tex ? [1, 1, 1] : (BASE_COLOR[run.key] || BASE_COLOR.paving);
            const height = surface.drop ? floor + 0.02 - surface.drop : floor;
            B(`ground:${run.key}`).slab(run.x, y, run.e, y + 1, height, tint);
            run = null;
        };
        for (let x = x0; x < x1; x++) {
            let key = null;
            if (!pitCell(x, y) && !(x >= 0 && y >= 0 && x < W && y < D && playTile(x, y)) && field.at(x + 0.5, y + 0.5) <= 0.995) {
                key = fallback;
                if (kind !== 'drop') {
                    const inside = x >= 0 && y >= 0 && x < W && y < D;
                    const src = inside ? nearestPlayable(x, y) : [Math.max(0, Math.min(W - 1, x)), Math.max(0, Math.min(D - 1, y))];
                    const k = src && playTile(...src) ? groundKeyAt(...src) : null;
                    const outward = inside ? 0 : Math.max(-x, x - W + 1, -y, y - D + 1);
                    if (k === 'asphalt' || (k && outward <= L)) key = k;
                }
                keyAt.set(`${x},${y}`, key);
            }
            if (run && run.key === key && key) { run.e = x + 1; continue; }
            flush();
            if (key) run = { key, x, e: x + 1 };
        }
        flush();
    }
    const rects = [];
    for (let ly = 0; ly < world.LD; ly++) for (let lx = 0; lx < world.LW; lx++) if (playable(lx, ly)) rects.push([lx * L, ly * L, lx * L + L, ly * L + L]);
    const playDist = (x, z) => { let d = Infinity; for (const [a, b, c, e] of rects) d = Math.min(d, Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - z, 0, z - e))); return d; };
    let blocks = 0;
    if (kind !== 'drop') for (let ly = -margin; ly < world.LD + margin; ly++) for (let lx = -margin; lx < world.LW + margin; lx++) {
        if (playable(lx, ly) || (lx >= 0 && ly >= 0 && lx < world.LW && ly < world.LD)) continue;
        let r = [lx * L + 1, ly * L + 1, lx * L + L - 1, ly * L + L - 1];
        const bad = (x, y) => keyAt.get(`${x},${y}`) === 'asphalt' || playDist(x + 0.5, y + 0.5) < KEEP_BACK + 0.8;
        for (let it = 0; it < 12; it++) {
            let hit = null;
            for (let y = r[1]; y < r[3] && !hit; y++) for (let x = r[0]; x < r[2] && !hit; x++) if (bad(x, y)) hit = [x, y];
            if (!hit) break;
            const [hx, hy] = hit, cut = [hx + 1 - r[0], hy + 1 - r[1], r[2] - hx, r[3] - hy];
            const side = cut.indexOf(Math.min(...cut));
            if (side === 0) r[0] = hx + 1; else if (side === 1) r[1] = hy + 1; else if (side === 2) r[2] = hx; else r[3] = hy;
            if (r[2] - r[0] < 3 || r[3] - r[1] < 3) { r = null; break; }
        }
        if (!r || r[2] - r[0] < 3 || r[3] - r[1] < 3) continue;
        if (Math.min(field.at(r[0], r[1]), field.at(r[2], r[1]), field.at(r[0], r[3]), field.at(r[2], r[3]), field.at((r[0] + r[2]) / 2, r[1]), field.at((r[0] + r[2]) / 2, r[3]), field.at(r[0], (r[1] + r[3]) / 2), field.at(r[2], (r[1] + r[3]) / 2)) > 0.93) continue;
        const style = WALLS[world.style] ? world.style : 'city';
        const walls = WALLS[style], wall = walls[Math.floor(hash(lx, ly, 3) * walls.length) % walls.length];
        const near = Math.min(playDist(r[0], r[1]), playDist(r[2], r[1]), playDist(r[0], r[3]), playDist(r[2], r[3]), playDist((r[0] + r[2]) / 2, r[1]), playDist((r[0] + r[2]) / 2, r[3]), playDist(r[0], (r[1] + r[3]) / 2), playDist(r[2], (r[1] + r[3]) / 2));
        const cap = Math.max(1, Math.floor(near / 4));
        const [s0, s1] = STOREYS[style], storeys = Math.min(cap, s0 + Math.floor(hash(lx, ly, 5) * (s1 - s0 + 1)));
        const hgt = storeys * 3, wb = B(`wall:${wall}`), tint = (library ? renderFor : () => null)(wall)?.tex ? [1, 1, 1] : BASE_COLOR[wall];
        wb.box(r[0], r[1], r[2], r[3], top, top + hgt, tint, { top: false });
        B('wall:roof').box(r[0] - 0.08, r[1] - 0.08, r[2] + 0.08, r[3] + 0.08, top + hgt, top + hgt + 0.35, (library ? renderFor : () => null)('roof')?.tex ? [0.8, 0.8, 0.8] : BASE_COLOR.roof);
        const glass = B('glass');
        for (let st = 0; st < storeys; st++) {
            const wy = top + st * 3 + 1.05;
            for (let x = r[0] + 0.6; x + 1.1 <= r[2] - 0.4; x += 2) { glass.face(x, r[1] - 0.03, x + 1.1, r[1] - 0.03, wy, wy + 1.15, [0, 0, -1], BASE_COLOR.glass); glass.face(x, r[3] + 0.03, x + 1.1, r[3] + 0.03, wy, wy + 1.15, [0, 0, 1], BASE_COLOR.glass); }
            for (let z = r[1] + 0.6; z + 1.1 <= r[3] - 0.4; z += 2) { glass.face(r[0] - 0.03, z, r[0] - 0.03, z + 1.1, wy, wy + 1.15, [-1, 0, 0], BASE_COLOR.glass); glass.face(r[2] + 0.03, z, r[2] + 0.03, z + 1.1, wy, wy + 1.15, [1, 0, 0], BASE_COLOR.glass); }
        }
        blocks++;
    }
    if (inner) blocks += drawInner(inner, { L, top, B, library, playable });
    const ext = margin * L + 160;
    B('skirt').slab(-ext, -ext, W + ext, D + ext, Math.min(0, floor) - 0.08, SHROUD_RGB);
    let segments = 0;
    const lights = [];
    if (kind) for (let ly = 0; ly < world.LD; ly++) for (let lx = 0; lx < world.LW; lx++) {
        if (!playable(lx, ly)) continue;
        for (const [side, [dx, dy]] of Object.entries(CONNECTS)) {
            if (playable(lx + dx, ly + dy)) continue;
            const road = (world.closures || []).some(c => c.lx === lx && c.ly === ly && c.side === side);
            barrier(B('barrier'), L, kind, side, lx, ly, top, road);
            segments++;
            if (kind === 'wall' && (lx + ly) % 2 === 0) {
                const mid = L / 2, out = 2.2;
                const pos = { n: [lx * L + mid, ly * L - out, 0], s: [lx * L + mid, ly * L + L + out, Math.PI], w: [lx * L - out, ly * L + mid, -Math.PI / 2], e: [lx * L + L + out, ly * L + mid, Math.PI / 2] }[side];
                lights.push({ kind: 'floodlight', x: pos[0] - 0.5, y: pos[1] - 0.5, z: Math.round(top), yaw: pos[2], free: true });
            }
        }
    }
    const group = new THREE.Group();
    let triangles = 0;
    for (const [key, b] of builders) {
        if (b.empty) continue;
        const k = key.split(':')[1] || null;
        const mat = key === 'skirt' ? new THREE.MeshBasicMaterial({ color: SHROUD, fog: false })
            : key === 'barrier' || key === 'glass' ? shroudMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: key === 'glass' ? 0.4 : 0.9, metalness: 0 }), field)
            : materialFor(k === 'roof' ? 'concrete' : k, field, library);
        const mesh = b.mesh(mat);
        mesh.name = `ring-${key}`;
        group.add(mesh);
        triangles += b.pos.length / 9;
    }
    group.userData.worldRing = true; group.userData.noPick = true;
    group.userData.stats = { boxes: blocks, triangles, barrier: kind || 'shadow', segments, lights: lights.length, meshes: group.children.length };
    group.userData.lights = lights;
    group.userData.shroud = field;
    group.castShadow = false;
    return group;
}
