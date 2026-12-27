import * as THREE from 'three';
import { merged } from './Looks.js';
import { surfaceLayer, surfaceMaterial } from './Sheets.js';
import { crownShadow, mergedCrown } from './Trees.js';

const F = Float32Array, I8 = Int8Array, U8 = Uint8Array;
export const SCHEMAS = Object.freeze({
    surface: { position: [F, 3], normal: [I8, 4], aAt: [F, 3], aN0: [I8, 4], aA: [U8, 4], aB: [U8, 4], aC: [U8, 4] },
    plain: { position: [F, 3], normal: [I8, 4], uv: [F, 2], color: [F, 3] },
    crown: { position: [F, 3], normal: [I8, 4], uv: [F, 2], aA: [U8, 4], aB: [U8, 4] }
});
const HIDDEN = 0, SOLID = 1, CUT = 2;
export const SHOW = Object.freeze({ HIDDEN, SOLID, CUT });
const ink = v => Math.min(255, Math.sqrt(Math.max(0, v) / 2) * 255);

class Chunk {
    constructor(spec) {
        this.spec = spec; this.n = 0; this.m = 0; this.room = 64; this.idx = new Uint32Array(192); this.near = null; this.low = Infinity; this.data = {};
        for (const [k, [T, size]] of Object.entries(SCHEMAS[spec.schema])) this.data[k] = new T(this.room * size);
    }
    grow(verts, count) {
        if (this.n + verts > this.room) {
            this.room = Math.max(this.n + verts, this.room * 2);
            for (const [k, a] of Object.entries(this.data)) { const b = new a.constructor(this.room * SCHEMAS[this.spec.schema][k][1]); b.set(a); this.data[k] = b; }
            if (this.near) { const b = new Uint16Array(this.room * 4); b.set(this.near); this.near = b; }
        }
        if (this.m + count > this.idx.length) { const b = new Uint32Array(Math.max(this.m + count, this.idx.length * 2)); b.set(this.idx); this.idx = b; }
    }
    mark(from, to, near) {
        this.near ||= new Uint16Array(this.room * 4); const h = near.half ||= near.map(v => THREE.DataUtils.toHalfFloat(v));
        for (let i = from; i < to; i++) { this.near[i * 4] = h[0]; this.near[i * 4 + 1] = h[1]; this.near[i * 4 + 2] = h[2]; this.near[i * 4 + 3] = h[3]; }
    }
}

class Layer {
    constructor(batch, spec) {
        this.batch = batch; this.spec = spec; this.segs = new Map(); this.pending = new Map(); this.room = 0; this.used = 0; this.stale = false; this.attrs = null; this.edge = false;
        const make = (material, order = spec.order || 0) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), material); m.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); Object.assign(m, { frustumCulled: false, castShadow: !!spec.cast, receiveShadow: true, renderOrder: order, visible: false, matrixAutoUpdate: false }); if (spec.schema === 'crown') m.customDepthMaterial = crownShadow(); batch.group.add(m); return m; };
        this.solid = make(spec.material(false)); this.cut = make(spec.material(true)); this.cap = null;
    }
    put(id, chunk) { this.pending.set(id, chunk); this.stale = true; }
    drop(id) { if (this.pending.delete(id) | this.segs.delete(id)) this.stale = true; }
    commit() {
        if (!this.pending.size) return;
        const parts = SCHEMAS[this.spec.schema], marked = this.edge || [...this.pending.values()].some(c => c.near); let need = this.used;
        for (const [id, c] of this.pending) { const s = this.segs.get(id); if (!s || s.room < c.n) need += Math.ceil(c.n * 1.1); }
        if (!this.attrs || need > this.room || marked && !this.edge) this.rebuffer(marked);
        for (const [id, c] of this.pending) {
            let s = this.segs.get(id); if (!s || s.room < c.n) { s = { at: this.used, room: Math.min(this.room - this.used, Math.ceil(c.n * 1.1)) }; this.used += s.room; this.segs.set(id, s); }
            s.n = c.n; s.low = c.low; s.idx = c.idx.slice(0, c.m);
            for (const [k, [, size]] of Object.entries(parts)) this.write(this.attrs[k], s.at * size, c.data[k].subarray(0, c.n * size));
            if (this.edge) this.write(this.attrs.aNear, s.at * 4, c.near ? c.near.subarray(0, c.n * 4) : new Uint16Array(c.n * 4));
        }
        this.pending.clear();
    }
    write(attr, at, values) { attr.array.set(values, at); if (attr.fresh) return; attr.addUpdateRange(at, values.length); attr.needsUpdate = true; }
    rebuffer(marked) {
        const parts = SCHEMAS[this.spec.schema], old = this.attrs, keep = [...this.segs].filter(([id]) => !this.pending.has(id)); let total = 0;
        for (const [, s] of keep) total += s.n; for (const c of this.pending.values()) total += Math.ceil(c.n * 1.1) + 8;
        const again = !!old; this.room = Math.ceil(total * (again ? 1.3 : 1.05)) + 64; this.edge = marked; this.solid.geometry.dispose(); this.cut.geometry.dispose();
        const all = { ...parts, ...(marked ? { aNear: [Uint16Array, 4] } : {}) }, next = {}; let at = 0;
        for (const [k, [T, size]] of Object.entries(all)) { next[k] = k === 'aNear' ? new THREE.Float16BufferAttribute(new T(this.room * size), size) : new THREE.BufferAttribute(new T(this.room * size), size, T !== F); next[k].fresh = true; const a = next[k]; a.onUploadCallback = () => { a.fresh = false; }; }
        for (const [, s] of keep) { for (const [k, [, size]] of Object.entries(all)) if (old[k]) next[k].array.set(old[k].array.subarray(s.at * size, (s.at + s.n) * size), at * size); s.at = at; s.room = s.n; at += s.n; }
        for (const id of this.pending.keys()) this.segs.delete(id);
        this.used = at; this.attrs = next; for (const m of [this.solid, this.cut]) for (const [k, a] of Object.entries(next)) if (k !== 'aNear' || m === this.cut) m.geometry.setAttribute(k, a);
    }
    flush() {
        if (!this.stale) return false; this.stale = false; this.commit();
        const segs = [...this.segs].map(([id, s]) => ({ s, mode: this.batch.modes.get(id) ?? SOLID })).filter(q => q.mode && q.s.idx.length).sort((a, b) => b.s.low - a.s.low);
        for (const [mode, mesh] of [[SOLID, this.solid], [CUT, this.cut]]) {
            const list = segs.filter(q => q.mode === mode), count = list.reduce((n, q) => n + q.s.idx.length, 0); mesh.visible = count > 0; if (!count) continue;
            let index = mesh.geometry.index; const fresh = !index || index.array.length < count; if (fresh) { index = new THREE.BufferAttribute(new Uint32Array(Math.ceil(count * (index ? 1.3 : 1.05))), 1); mesh.geometry.setIndex(index); }
            const to = index.array; let k = 0; for (const { s } of list) { const { idx, at } = s; for (let i = 0; i < idx.length; i++) to[k++] = idx[i] + at; }
            if (!fresh) { index.clearUpdateRanges(); index.addUpdateRange(0, count); index.needsUpdate = true; } mesh.geometry.setDrawRange(0, count);
        }
        if (this.spec.cap && this.edge && !this.cap) { this.cap = new THREE.Mesh(this.cut.geometry, this.batch.capMaterial()); Object.assign(this.cap, { frustumCulled: false, matrixAutoUpdate: false }); this.batch.group.add(this.cap); }
        if (this.cap) this.cap.visible = this.cut.visible;
        return true;
    }
    dispose() { for (const m of [this.solid, this.cut, this.cap]) if (m) { this.batch.group.remove(m); m.geometry.dispose(); } }
}

export class Batch {
    constructor(group, { looks, capMaterial }) { this.group = group; this.looks = looks; this.capMaterial = capMaterial; this.layers = new Map(); this.modes = new Map(); this.version = 0; this.mats = new Map(); this.specs = new Map(); }
    surface(twoSided, near) { const k = `${twoSided}${near}`; if (!this.mats.has(k)) this.mats.set(k, surfaceMaterial({ twoSided, near })); return this.mats.get(k); }
    bake() { return new Bake(this); }
    set(id, bake) {
        for (const [key, layer] of this.layers) if (!bake?.chunks.has(key)) layer.drop(id);
        if (!bake) { this.modes.delete(id); return; }
        for (const [key, chunk] of bake.chunks) { if (!this.layers.has(key)) this.layers.set(key, new Layer(this, chunk.spec)); this.layers.get(key).put(id, chunk); }
    }
    show(id, mode) { if ((this.modes.get(id) ?? SOLID) === mode) return; this.modes.set(id, mode); for (const l of this.layers.values()) if (l.segs.has(id) || l.pending.has(id)) l.stale = true; }
    flush() { let any = false; for (const l of this.layers.values()) any = l.flush() || any; if (any) this.version++; return any; }
    loose(bake, origin = null) {
        const g = new THREE.Group();
        for (const { spec, n, m, data, idx } of bake.chunks.values()) {
            const geo = new THREE.BufferGeometry(); for (const [k, [T, size]] of Object.entries(SCHEMAS[spec.schema])) geo.setAttribute(k, new THREE.BufferAttribute(data[k].slice(0, n * size), size, T !== F));
            geo.setIndex(new THREE.BufferAttribute(idx.slice(0, m), 1)); if (origin) geo.translate(-origin[0], -origin[1], -origin[2]);
            const mesh = new THREE.Mesh(geo, spec.material(false)); Object.assign(mesh, { castShadow: !!spec.cast, receiveShadow: true, renderOrder: spec.order || 0 }); if (spec.schema === 'crown') mesh.customDepthMaterial = crownShadow(); g.add(mesh);
        }
        return g;
    }
    dispose() { for (const l of this.layers.values()) l.dispose(); this.layers.clear(); for (const m of this.mats.values()) m.dispose(); this.mats.clear(); }
}

const nm = new THREE.Matrix3(), c0 = new THREE.Color(), plainOf = new WeakMap();
function flat(geometry) {
    let p = plainOf.get(geometry); if (p) return p; const take = a => { if (!a) return null; if (a.isBufferAttribute && a.array instanceof F) return { array: a.array, itemSize: a.itemSize, count: a.count }; const o = new F(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) o[i * a.itemSize + k] = a.getComponent(i, k); return { array: o, itemSize: a.itemSize, count: a.count }; }, g = geometry.attributes;
    if (!g.normal) geometry.computeVertexNormals(); p = { position: take(g.position), normal: take(geometry.attributes.normal), uv: take(g.uv), color: take(g.color), index: geometry.index?.array || null }; plainOf.set(geometry, p); return p;
}
class Bake {
    constructor(batch) { this.batch = batch; this.chunks = new Map(); this.box = [Infinity, Infinity, -Infinity, -Infinity, -Infinity]; }
    chunk(key, spec) { let c = this.chunks.get(key); if (!c) { let s = this.batch.specs.get(key); if (!s) this.batch.specs.set(key, s = spec()); this.chunks.set(key, c = new Chunk(s)); } return c; }
    seen(c, x, y, z) { const b = this.box; if (x < b[0]) b[0] = x; if (z < b[1]) b[1] = z; if (x > b[2]) b[2] = x; if (z > b[3]) b[3] = z; if (y > b[4]) b[4] = y; if (y < c.low) c.low = y; }

    shell(slot, b, look, { cast = true, wet = 0, outdoor = false } = {}) {
        const verts = b.pos.length / 3; if (!b.idx.length) return;
        const glass = slot === 'glass';
        if (this.batch.looks.bare && !glass && !look.liquid) look = { color: this.batch.looks.clayColor(look, slot), rough: 0.95 };
        const damp = wet && outdoor ? wet : 0, own = glass || look.liquid || look.tex || (look.opacity ?? 1) < 1 || look.emissive && look.glow; cast = cast && !glass;
        if (own) {
            const c = this.chunk(`look|${JSON.stringify(look)}|${glass}|${damp}|${cast}`, () => ({ schema: 'plain', cast, cap: !glass, order: glass ? 3 : look.liquid ? 4 : 0, material: near => this.batch.looks.get(look, { glass, wet: damp, near }) })), at = c.n; c.grow(verts, b.idx.length); const { position: P, normal: N, uv: U, color: C } = c.data;
            for (let i = 0; i < verts; i++) { const j = at + i; for (let k = 0; k < 3; k++) { P[j * 3 + k] = b.pos[i * 3 + k]; N[j * 4 + k] = b.nor[i * 3 + k] * 127; C[j * 3 + k] = b.col[i * 3 + k]; } U[j * 2] = b.uv[i * 2]; U[j * 2 + 1] = b.uv[i * 2 + 1]; this.seen(c, b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2]); }
            this.finish(c, at, verts, b.idx, b.near); return;
        }
        const c = this.chunk(`surface|${cast}`, () => ({ schema: 'surface', cast, cap: true, material: near => this.batch.surface(false, near) })), at = c.n; c.grow(verts, b.idx.length);
        const { position: P, normal: N, aAt: T, aN0: N0, aA: A, aB: B, aC: C } = c.data, k = (1 - 0.2 * damp) * (look.gain || 1), whole = c0.set(look.color || '#ffffff'), inks = (look.sheet ? look.colors : ['#ffffff', '#ffffff', '#ffffff']).map(h => { const q = new THREE.Color(h); return [ink(q.r * whole.r * k), ink(q.g * whole.g * k), ink(q.b * whole.b * k)]; });
        c0.set(look.color || '#ffffff'); const page = look.sheet ? surfaceLayer(look.sheet) : 0, rough = Math.round((damp ? Math.max(0.22, (look.rough ?? 0.88) - 0.55 * damp) : look.rough ?? 0.88) * 255), kind = look.sheet ? 127 : 0;
        for (let i = 0; i < verts; i++) {
            const j = at + i, s = Math.sqrt(b.col[i * 3]), x = b.pos[i * 3], y = b.pos[i * 3 + 1], z = b.pos[i * 3 + 2]; P[j * 3] = x; P[j * 3 + 1] = y; P[j * 3 + 2] = z; for (let q = 0; q < 3; q++) { N[j * 4 + q] = b.nor[i * 3 + q] * 127; A[j * 4 + q] = Math.min(255, inks[0][q] * s); B[j * 4 + q] = Math.min(255, inks[1][q] * s); C[j * 4 + q] = Math.min(255, inks[2][q] * s); }
            T[j * 3] = b.uv[i * 2]; T[j * 3 + 1] = b.uv[i * 2 + 1]; N0[j * 4 + 2] = 127; N0[j * 4 + 3] = kind; A[j * 4 + 3] = page; B[j * 4 + 3] = rough; this.seen(c, x, y, z);
        }
        this.finish(c, at, verts, b.idx, b.near);
    }
    finish(c, at, verts, idx, near) {
        for (let i = 0; i < idx.length; i++) c.idx[c.m + i] = idx[i] + at; c.m += idx.length; c.n += verts;
        if (near) for (let i = 0; i < verts; i++) if (near[i * 4 + 3]) { let j = i + 1; while (j < verts && near[j * 4] === near[i * 4] && near[j * 4 + 1] === near[i * 4 + 1] && near[j * 4 + 2] === near[i * 4 + 2] && near[j * 4 + 3]) j++; c.mark(at + i, at + j, near.slice(i * 4, i * 4 + 4)); i = j - 1; }
    }

    painted({ pos, nor, uv, tone, near, cast, material }) {
        const verts = pos.length / 3, c = this.chunk(`paint|${material.uuid}|${cast}`, () => ({ schema: 'plain', cast, cap: true, material: near => merged(material, near) })), at = c.n; c.grow(verts, verts); const { position: P, normal: N, uv: U, color: C } = c.data;
        for (let i = 0; i < verts; i++) { const j = at + i; for (let k = 0; k < 3; k++) { P[j * 3 + k] = pos[i * 3 + k]; N[j * 4 + k] = nor[i * 3 + k] * 127; C[j * 3 + k] = tone[i]; } U[j * 2] = uv[i * 2]; U[j * 2 + 1] = uv[i * 2 + 1]; c.idx[c.m + i] = j; this.seen(c, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); }
        c.m += verts; c.n += verts; if (near) c.mark(at, at + verts, near);
    }

    model({ geometry, matrix, look = null, colors = null, hurt = 1, twoSided = false, material = null, tint = null, cast = true, crown = false, near = null, order = 0 }) {
        const g = flat(geometry), verts = g.position.count, index = g.index, count = index ? index.length : verts, e = matrix.elements, schema = look ? crown ? 'crown' : 'surface' : 'plain';
        const c = this.chunk(look ? `${schema}|${crown ? '' : twoSided}|${cast}` : `mat|${material.uuid}|${cast}`, () => ({ schema, cast, cap: !crown && !material?.transparent, order, material: near => (crown ? mergedCrown(near) : look ? this.batch.surface(twoSided, near) : merged(material, near)) })), at = c.n;
        c.grow(verts, count); nm.setFromMatrix4(matrix); const n = nm.elements, len = Math.hypot(n[0], n[1], n[2]) || 1, P = c.data.position, N = c.data.normal, pos = g.position.array, nor = g.normal.array;
        for (let i = 0; i < verts; i++) {
            const j = at + i, x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], a = nor[i * 3], b = nor[i * 3 + 1], d = nor[i * 3 + 2], X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
            P[j * 3] = X; P[j * 3 + 1] = Y; P[j * 3 + 2] = Z; N[j * 4] = (n[0] * a + n[3] * b + n[6] * d) / len * 127; N[j * 4 + 1] = (n[1] * a + n[4] * b + n[7] * d) / len * 127; N[j * 4 + 2] = (n[2] * a + n[5] * b + n[8] * d) / len * 127; this.seen(c, X, Y, Z);
        }
        if (look) {
            const [A, B, C] = [c.data.aA, c.data.aB, c.data.aC], inks = colors.map(q => [ink(q[0] * hurt), ink(q[1] * hurt), ink(q[2] * hurt)]);
            if (crown) { const U = c.data.uv, uv = g.uv.array, tone = g.color.array; for (let i = 0; i < verts; i++) { const j = at + i, s = Math.sqrt(tone[i * 3]); U[j * 2] = uv[i * 2]; U[j * 2 + 1] = uv[i * 2 + 1]; for (let q = 0; q < 3; q++) { A[j * 4 + q] = Math.min(255, inks[0][q] * s); B[j * 4 + q] = Math.min(255, inks[1][q] * s); } } }
            else {
                const T = c.data.aAt, N0 = c.data.aN0, page = look.sheet ? surfaceLayer(look.sheet) : 0, rough = Math.round((look.rough ?? 0.88) * 255), k = 1 / (look.scale || 1), ox = e[12] * 0.37, oz = e[14] * 0.61, glow = look.glow === true ? 255 : look.glow ? Math.round(look.glow * 127.5) : 0;
                for (let i = 0; i < verts; i++) { const j = at + i; T[j * 3] = (pos[i * 3] + ox) * k; T[j * 3 + 1] = pos[i * 3 + 1] * k; T[j * 3 + 2] = (pos[i * 3 + 2] + oz) * k; for (let q = 0; q < 3; q++) { N0[j * 4 + q] = nor[i * 3 + q] * 127; A[j * 4 + q] = inks[0][q]; B[j * 4 + q] = inks[1][q]; C[j * 4 + q] = inks[2][q]; } N0[j * 4 + 3] = 64; A[j * 4 + 3] = page; B[j * 4 + 3] = rough; C[j * 4 + 3] = glow; }
            }
        } else {
            const U = c.data.uv, C = c.data.color, uv = g.uv?.array, own = material.vertexColors && g.color, size = own ? g.color.itemSize : 0;
            for (let i = 0; i < verts; i++) { const j = at + i; if (uv) { U[j * 2] = uv[i * 2]; U[j * 2 + 1] = uv[i * 2 + 1]; } for (let q = 0; q < 3; q++) C[j * 3 + q] = tint[q] * (own ? g.color.array[i * size + q] : 1); }
        }
        if (index) for (let i = 0; i < count; i++) c.idx[c.m + i] = index[i] + at; else for (let i = 0; i < count; i++) c.idx[c.m + i] = i + at;
        c.m += count; c.n += verts; if (near) c.mark(at, at + verts, near);
    }
}
