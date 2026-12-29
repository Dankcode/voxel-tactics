import * as THREE from 'three';
import { litByGrid } from './Looks.js';
import { ANYHOW, Buffers, cutOf, NEVER } from './PartMesh.js';

const r1 = v => Math.round(v * 10) / 10, sets = new Map();
export const sideOf = (x, y, z) => { const a = Math.abs(x), b = Math.abs(y), c = Math.abs(z); return b >= a && b >= c ? (y > 0 ? 2 : 3) : a >= c ? (x > 0 ? 0 : 1) : z > 0 ? 4 : 5; };
export const onSide = (side, x, y, z) => (side < 2 ? [z, y] : side < 4 ? [x, z] : [x, y]);
export const boxOf = p => { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (const s of p.solids) { for (const [x, y] of s.ring) { b[0] = Math.min(b[0], x); b[2] = Math.min(b[2], y); b[3] = Math.max(b[3], x); b[5] = Math.max(b[5], y); } b[1] = Math.min(b[1], s.z0); b[4] = Math.max(b[4], s.z1); } return b; };
export const paintKey = p => `${p.kind}|${p.model?.pieces?.[0]?.[0] || ''}|${p.building || ''}|${p.level || 0}|${boxOf(p).map(r1).join()}`;

export function pickPaint(map, search = typeof location === 'undefined' ? '' : location.search) { const pick = map?.paint && new URLSearchParams(search).get('paint'); return !pick ? map : { ...map, paint: pick === 'off' ? undefined : pick === 'zimage' ? `${map.paint}-zimage` : map.paint }; }

export function loadPaint(name) {
    if (!sets.has(name)) sets.set(name, (async () => {
        const at = `/assets/worlds/${name}/paint`, [data, map] = await Promise.all([fetch(`${at}.json`).then(r => { if (!r.ok) throw Error(`No paint for ${name}`); return r.json(); }), new THREE.TextureLoader().loadAsync(`${at}.webp`)]);
        Object.assign(map, { colorSpace: THREE.SRGBColorSpace, flipY: false, anisotropy: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); return new Paint(data, map);
    })().catch(e => { sets.delete(name); throw e; }));
    return sets.get(name);
}

const bytes = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
function unpack(mesh, [W, H]) {
    const read = (Kind, key) => new Kind(bytes(mesh[key]).buffer), pos = read(Uint16Array, 'pos'), nor = read(Int8Array, 'nor'), uv = read(Uint16Array, 'uv'), out = { pos: [], nor: [], uv: [] };
    for (const i of read(Uint16Array, 'idx')) { for (let k = 0; k < 3; k++) { out.pos.push(mesh.at[k] + pos[i * 3 + k] / 2000); out.nor.push(nor[i * 3 + k] / 127); } out.uv.push(uv[i * 2] / 8 / W, uv[i * 2 + 1] / 8 / H); }
    return out;
}

export class Paint {
    constructor(data, map) { this.data = data; this.map = map; this.mixed = !!data.mixed; this.parts = new Map(Object.entries(data.parts)); for (const e of this.parts.values()) if (e.mesh) e.mesh = unpack(e.mesh, data.size); this.material = litByGrid(new THREE.MeshStandardMaterial({ map, roughness: 0.92, metalness: 0 })); this.known = new WeakMap(); }
    of(p) {
        let q = this.known.get(p); if (q) return q; q = this.parts.get(paintKey(p));
        if (!q && this.mixed) return null;
        if (!q) { const b = boxOf(p), c = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2]; let near = Infinity, best = null; for (const e of this.parts.values()) { const d = Math.hypot(...e.c.map((v, i) => v - c[i])) + (e.k === 'ground' ? 50 : 0); if (d < near) { near = d; best = e; } } q = { dot: best.dot, core: best.core, sides: [] }; }
        this.known.set(p, q); return q;
    }
    uv(q, side, x, y, z, torn) {
        const s = torn ? null : q.sides[side], [W, H] = this.data.size; if (!s) { const d = torn ? q.core : q.dot; return [d[0] / W, d[1] / H]; }
        const [a, b] = onSide(side, x, y, z), k = this.data.density * (s[6] || 1); return [(s[0] + Math.max(0, Math.min(s[4], (a - s[2]) * k))) / W, (s[1] + Math.max(0, Math.min(s[5], (b - s[3]) * k))) / H];
    }
}

const eA = new THREE.Vector3(), eB = new THREE.Vector3(), eC = new THREE.Vector3(), eN = new THREE.Vector3(), flatEdge = new THREE.Vector3(), flat = new THREE.Matrix3();
export function trianglesOf(view, p, { falling = false } = {}) {
    const out = { pos: [], nor: [], side: [], torn: [], tone: [], cut: [], glass: null }, add = (tri, nor, torn, tone, cut = ANYHOW) => {
        eA.fromArray(tri, 0); eB.fromArray(tri, 3); eC.fromArray(tri, 6); eN.subVectors(eB, eA).cross(eC.clone().sub(eA)); const L = eN.length(); if (L < 1e-9) return; eN.divideScalar(L); if (eN.x * nor[0] + eN.y * nor[1] + eN.z * nor[2] < 0) eN.negate();
        out.pos.push(...tri); out.nor.push(...nor); out.side.push(sideOf(eN.x, eN.y, eN.z)); out.torn.push(torn ? 1 : 0); out.tone.push(tone); for (let k = 0; k < 3; k++) out.cut.push(cut[0], cut[1]);
    };
    if (p.kind !== 'prop') {
        const bufs = new Buffers(); if (falling) view.painter[`draw_${p.kind}`](bufs, p, view.looksOf(p)); else view.painter.paint(bufs, p);
        for (const [slot, b] of bufs.map) {
            if (slot === 'glass') { out.glass = { map: new Map([[slot, b]]) }; continue; } const torn = slot === 'core' || p.broken;
            for (let i = 0; i < b.idx.length; i += 3) { const t = [], n = []; for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) { t.push(b.pos[b.idx[i + k] * 3 + j]); n.push(b.nor[b.idx[i + k] * 3 + j]); } add(t, n, torn, torn ? b.col[b.idx[i] * 3] : 1, [b.cut[b.idx[i] * 2], b.cut[b.idx[i] * 2 + 1]]); }
        }
        return out;
    }
    const v = new THREE.Vector3(); out.pieces = [];
    view.pieces([{ model: p.model, skin: p.skin, hurt: 1, self: 'metal', building: p.building, level: p.level || 0 }], q => {
        if (q.part.crown) return; if (/glass/.test(q.part.slot)) { out.pieces.push({ ...q, matrix: q.matrix.clone() }); return; }
        const g = q.part.geometry; if (!g.attributes.normal) g.computeVertexNormals(); const P = g.attributes.position, N = g.attributes.normal, I = g.index, n = I ? I.count : P.count; flat.setFromMatrix4(q.matrix);
        for (let i = 0; i < n; i += 3) { const t = [], m = []; for (let k = 0; k < 3; k++) { const j = I ? I.getX(i + k) : i + k; v.fromBufferAttribute(P, j).applyMatrix4(q.matrix); t.push(v.x, v.y, v.z); v.fromBufferAttribute(N, j).applyMatrix3(flat).normalize(); m.push(v.x, v.y, v.z); } add(t, m, false, 1, q.cut); }
    });
    return out;
}

function bakeMixed(view, paint, p, bake, { cast, falling }) {
    const q = paint.of(p), looks = view.looksOf(p), hurt = 1 - 0.3 * (1 - Math.max(0, p.hp) / (p.maxHp || 1)), cut = falling ? NEVER : cutOf(p);
    if (q?.mesh) { const { pos, nor, uv } = q.mesh; bake.painted({ pos, nor, uv, tone: Array(pos.length / 3).fill(hurt), cut: Array(pos.length / 3).fill(cut).flat(), cast, material: paint.material }); return bake; }
    const bufs = new Buffers(); if (falling) view.painter[`draw_${p.kind}`](bufs, p, looks); else view.painter.paint(bufs, p); if (!q || p.broken) { view.shells(bufs, looks, { cast }, bake); return bake; }
    const pos = [], nor = [], uv = [], cuts = [];
    for (const [slot, b] of bufs.map) {
        if (slot === 'glass' || slot === 'core') continue; const rest = [];
        for (let i = 0; i < b.idx.length; i += 3) {
            const v = [0, 1, 2].map(k => b.idx[i + k] * 3); eA.fromArray(b.pos, v[0]); eB.fromArray(b.pos, v[1]); eC.fromArray(b.pos, v[2]); eN.subVectors(eB, eA).cross(flatEdge.subVectors(eC, eA)); if (eN.x * b.nor[v[0]] + eN.y * b.nor[v[0] + 1] + eN.z * b.nor[v[0] + 2] < 0) eN.negate();
            const side = sideOf(eN.x, eN.y, eN.z); if (!q.sides[side]) { rest.push(b.idx[i], b.idx[i + 1], b.idx[i + 2]); continue; }
            for (const j of v) { pos.push(b.pos[j], b.pos[j + 1], b.pos[j + 2]); cuts.push(b.cut[j / 3 * 2], b.cut[j / 3 * 2 + 1]); nor.push(b.nor[j], b.nor[j + 1], b.nor[j + 2]); uv.push(...paint.uv(q, side, b.pos[j], b.pos[j + 1], b.pos[j + 2], false)); }
        }
        b.idx = rest;
    }
    if (pos.length) bake.painted({ pos, nor, uv, tone: Array(pos.length / 3).fill(hurt), cut: cuts, cast, material: paint.material });
    view.shells(bufs, looks, { cast }, bake); return bake;
}

export function bakePaint(view, paint, p, bake, { cast = true, falling = false } = {}) {
    if (paint.mixed) return bakeMixed(view, paint, p, bake, { cast, falling });
    const t = trianglesOf(view, p, { falling }), q = paint.of(p), uv = [], tone = [], hurt = 1 - 0.3 * (1 - Math.max(0, p.hp) / (p.maxHp || 1));
    for (let i = 0; i < t.side.length; i++) for (let k = 0; k < 3; k++) { const j = i * 9 + k * 3; uv.push(...paint.uv(q, t.side[i], t.pos[j], t.pos[j + 1], t.pos[j + 2], t.torn[i])); tone.push((p.broken || falling ? 1 : hurt) * t.tone[i]); }
    if (t.side.length) bake.painted({ pos: t.pos, nor: t.nor, uv, tone, cut: t.cut, cast, material: paint.material });
    if (t.glass) view.shells(t.glass, view.looksOf(p), { cast: false }, bake); if (t.pieces?.length) for (const g of t.pieces) bake.model({ geometry: g.part.geometry, matrix: g.matrix, look: g.look, colors: g.colors, hurt: g.hurt, twoSided: g.twoSided, cast: false, cut: g.cut, crown: false, tint: g.color, material: g.look ? null : g.part.material || view.kitMaterial(g.part.slot, g.self) });
    return bake;
}
