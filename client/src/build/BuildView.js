import * as THREE from 'three';
import { resolveLooks, SKINS } from '../../../shared/build/Catalogue.js';
import { materialById } from '../../../shared/voxel/Materials.js';
import { DEG, pointInArea, dist, lerp, planGap, offsetLine } from '../../../shared/build/Geometry.js';
import { Looks, LightGrid, litByGrid, lightUniforms } from './Looks.js';
import { Buffers, PartPainter } from './PartMesh.js';
import { buildSurround } from './Surround.js';

const CAP = { color: '#4a5157', rough: 1 };
const at2 = p => `${Math.round(p[0] * 50)},${Math.round(p[1] * 50)}`;
const keyOf = p => `${p.building || ''}|${p.level || 0}|${p.kind === 'floor' && p.roof ? 'roof' : p.kind === 'roof' ? 'roof' : ''}`;

export class BuildView {
    constructor(parent, store, library, kit, { map, compiled = store.build, preview = false, interiors = 'furnished' } = {}) {
        this.blank = interiors === 'blank'; this.storeys = new Map(compiled.buildings.map(b => [b.id, b.structure ? 0 : b.levels]));
        this.parent = parent; this.store = store; this.library = library; this.kit = kit; this.map = map; this.compiled = compiled; this.preview = preview;
        this.group = new THREE.Group(); this.group.name = 'build';
        parent.add(this.group);
        this.looks = new Looks(library);
        this.groups = new Map(); this.dirty = new Set(); this.pendingChunks = this.dirty;
        this.stats = { meshes: 0, lastRebuildMs: 0 };
        this.cutZ = Infinity; this.chunks = { size: 1 };
        this.kitMats = new Map();
        this.lookTables = new Map();
        this.indexParts();
        this.painter = new PartPainter(p => this.looksOf(p), this);
        for (const p of store.parts) this.enlist(p);
        this.listener = (p, what) => this.onPart(p, what);
        store.partListeners.add(this.listener);
        this.marks = new Marks(this.group);
        this.dress();
    }
    dress() {
        this.paintRoads(); this.placeDecor();
        if (this.surround) { this.group.remove(this.surround); this.surround.traverse(o => o.geometry?.dispose()); }
        this.surround = this.map ? buildSurround(this.map, this.compiled, this.looksOf({}), this.looks, this.painter) : null;
        if (this.surround) { for (const m of this.instances((this.surround.userData.trees || []).map(model => ({ model })))) this.surround.add(m); this.group.add(this.surround); }
    }

    looksOf(p) {
        const own = p.skin || null, key = JSON.stringify(own);
        let t = this.lookTables.get(key);
        if (!t) { t = { ...resolveLooks(this.map?.skin, this.ownSkin(own)), cap: CAP }; this.lookTables.set(key, t); }
        return t;
    }
    ownSkin(own) {
        const base = typeof this.map?.skin === 'string' ? this.map.skin : this.map?.skin?.extends;
        if (!own || !SKINS[base]?.tint || own.keep) return own;
        const looks = resolveLooks(own), shift = SKINS[base].looks, out = {};
        for (const k of Object.keys(looks)) out[k] = { ...looks[k], ...(shift[k] || {}) };
        return { looks: out };
    }
    setSkin(skin) { this.map = { ...this.map, skin }; this.lookTables.clear(); this.repaint(); }
    repaint() { for (const k of this.groups.keys()) this.dirty.add(k); this.dress(); this.flush(); }

    indexParts() {
        lightUniforms.uStreet.value = this.compiled.base;
        this.size = [this.store.width, this.store.depth];
        this.ends = new Map(); this.edges = new Map(); this.members = new Map();
        for (const p of this.store.parts) {
            if (p.kind === 'wall' && p.line) { const a = p.line[0], b = p.line.at(-1); for (const [side, m] of [[0, lerp(a[0], a[3], 0.5)], [1, lerp(b[1], b[2], 0.5)]]) this.push(this.ends, `${at2(m)}|${Math.round(p.h0 * 10)}`, { p, side }); }
            if (p.kind === 'floor') for (const s of p.solids) for (const f of s.faces) if (f.kind === 'side') this.push(this.edges, this.edgeKey(f.pts[0], f.pts[1], s.z1), p);
        }
    }
    push(map, k, v) { const l = map.get(k); if (l) l.push(v); else map.set(k, [v]); }
    edgeKey(a, b, h) { const k = [at2(a), at2(b)].sort(); return `${k[0]}|${k[1]}|${Math.round(h * 20)}`; }
    wallEnd(p, side) {
        const q = side ? p.line.at(-1) : p.line[0], m = side ? lerp(q[1], q[2], 0.5) : lerp(q[0], q[3], 0.5);
        const others = (this.ends.get(`${at2(m)}|${Math.round(p.h0 * 10)}`) || []).filter(e => e.p !== p);
        if (!others.length) return 'end';
        return others.some(e => !e.p.broken) ? (p.opening || others.some(e => !e.p.broken && e.p.opening) || others.some(e => !e.p.broken && Math.abs(e.p.h1 - p.h1) > 0.01) ? 'cheek' : 'joined') : 'torn';
    }
    floorEdge(a, b, h, p) { const l = (this.edges.get(this.edgeKey(a, b, h)) || []).filter(q => q !== p); return !l.length ? (this.sharesEdge(p, a, b) ? 'joined' : 'end') : l.some(q => !q.broken) ? 'joined' : 'torn'; }
    sharesEdge(p, a, b) { const k = [at2(a), at2(b)].sort().join('|'); let n = 0; for (const s of p.solids) for (const f of s.faces) if (f.kind === 'side' && [at2(f.pts[0]), at2(f.pts[1])].sort().join('|') === k) n++; return n > 1; }
    groundTop(x, y) { if (x < 0 || y < 0 || x >= this.size[0] || y >= this.size[1]) return null; let top = null; for (const { p, s } of this.store.bucket(x, y)) if (p.kind === 'ground' && planGap(s, x, y) < 1e-3) top = Math.max(top ?? -9, s.topAt(x, y)); return top; }
    support(x, y, h) { if (x < 0 || y < 0 || x >= this.size[0] || y >= this.size[1]) return null; let best = null; for (const { p, s } of this.store.bucket(x, y)) if (p.walk && !p.broken && planGap(s, x, y) < 1e-3) { const t = s.topAt(x, y); if (t <= h + 0.2 && (best == null || t > best)) best = t; } return best != null && h - best < 0.9 ? best : null; }
    standsOn(p) { const q = p.line[0]; return this.support((q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2, p.h0) != null; }
    inward(p, a, b) { const m = lerp(a, b, 0.5), L = dist(a, b), n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L], h = p.h0 - this.compiled.base; void h; const room = (k) => this.store.roomAt(m[0] + n[0] * k, m[1] + n[1] * k, p.h0 - 0.5) >= 0; return room(0.9) ? 1 : room(-0.9) ? -1 : 1; }

    enlist(p) { const k = keyOf(p); this.push(this.members, k, p); if (!this.groups.has(k)) this.groups.set(k, { key: k, building: p.building, level: p.level || 0, roof: k.endsWith('roof'), meshes: [], bottom: Infinity }); const g = this.groups.get(k); g.bottom = Math.min(g.bottom, ...p.solids.map(s => s.z0)); this.dirty.add(k); }
    onPart(p, what) {
        if (what === 'placed') this.enlist(p);
        this.dirty.add(keyOf(p));
        if (what === 'broken' && p.building) for (const k of this.groups.keys()) if (k.startsWith(`${p.building}|${p.level}|`)) this.dirty.add(k);
    }
    rebuildAll() { for (const k of this.groups.keys()) this.dirty.add(k); this.flush(); this.applyVisibility(); }
    rebuildBoxes() { this.applyVisibility(); }
    flush({ maxMs = Infinity } = {}) {
        this.refreshLight();
        if (!this.dirty.size) return 0;
        const t = performance.now(); let n = 0;
        for (const k of [...this.dirty]) { this.dirty.delete(k); this.rebuild(k); n++; if (performance.now() - t > maxMs) break; }
        this.stats.lastRebuildMs = performance.now() - t;
        this.applyVisibility();
        return n;
    }
    tick(maxMs = 6) { if (this.dirty.size) this.flush({ maxMs }); }
    rebuild(key) {
        const g = this.groups.get(key); if (!g) return;
        for (const m of g.meshes) { this.group.remove(m); if (!m.isInstancedMesh) m.geometry.dispose(); else m.dispose(); }
        g.meshes = [];
        const bySkin = new Map(), models = [];
        for (const p of this.members.get(key) || []) {
            if (p.kind === 'prop' && !(this.blank && this.indoors(p))) { if (!p.broken) models.push(p); continue; }
            const sk = JSON.stringify(p.skin || null); if (!bySkin.has(sk)) bySkin.set(sk, { bufs: new Buffers(), looks: this.looksOf(p) });
            this.painter.paint(bySkin.get(sk).bufs, p);
        }
        for (const { bufs, looks } of bySkin.values()) for (const [slot, b] of bufs.map) {
            if (!b.idx.length) continue;
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
            geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3)); geo.setIndex(b.idx);
            const mesh = new THREE.Mesh(geo, this.looks.get(looks[slot] || looks.wall, { glass: slot === 'glass' }));
            mesh.castShadow = slot !== 'glass' && !key.startsWith('|0|'); mesh.receiveShadow = true; mesh.renderOrder = slot === 'glass' ? 3 : 0; mesh.userData.slot = slot;
            this.group.add(mesh); g.meshes.push(mesh);
        }
        for (const m of this.instances(models.map(p => ({ model: p.model, skin: p.skin, hurt: p.hp / p.maxHp, self: materialById(p.material).key })))) { this.group.add(m); g.meshes.push(m); }
        this.stats.meshes = this.group.children.length;
    }
    instances(list) {
        const inst = new Map(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(), v = new THREE.Vector3(), c = new THREE.Color();
        for (const { model, skin, hurt = 1, self = 'metal' } of list) {
            const tint = new THREE.Color(this.looksOf({ skin }).props.color).multiply(new THREE.Color(model.tint || '#ffffff')).multiplyScalar(0.7 + 0.3 * hurt);
            for (const [id, dx, dy, dh] of model.pieces) {
                const parts = this.kit?.piece(id); if (!parts) continue;
                const a = model.rot * DEG, k = model.scale || 1, ox = (dx * Math.cos(a) - dy * Math.sin(a)) * k, oy = (dx * Math.sin(a) + dy * Math.cos(a)) * k;
                q.setFromAxisAngle(up, -a); s.setScalar(k); v.set(model.at[0] + ox, model.at[2] + dh * k, model.at[1] + oy); m4.compose(v, q, s);
                parts.forEach((part, i) => { const key = `${id}|${i}`; let e = inst.get(key); if (!e) inst.set(key, e = { part, id, self: SELF[id] || self, mats: [], cols: [] }); e.mats.push(m4.clone()); e.cols.push(tint.r, tint.g, tint.b); });
            }
        }
        void c;
        return [...inst.values()].map(e => {
            const mesh = new THREE.InstancedMesh(e.part.geometry, this.kitMaterial(e.part.slot, e.self), e.mats.length);
            e.mats.forEach((m, i) => mesh.setMatrixAt(i, m)); mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(e.cols), 3);
            mesh.castShadow = !/glass|glow|lamp|rug/.test(e.part.slot); mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.userData.kit = true;
            return mesh;
        });
    }
    kitMaterial(slot, self) {
        const k = `${slot}|${self}`; let m = this.kitMats.get(k);
        if (!m) { const src = this.kit.material(slot, self, null); m = src.clone(); m.onBeforeCompile = src.onBeforeCompile; if (!m.emissiveIntensity || !src.emissive?.getHex()) litByGrid(m); const base = src.customProgramCacheKey?.() || ''; m.customProgramCacheKey = () => `${base}-grid`; this.kitMats.set(k, m); }
        return m;
    }
    indoors(p) { return !!p.building && (p.level || 0) < (this.storeys.get(p.building) || 0); }
    placeDecor() {
        for (const m of this.decorMeshes || []) { this.group.remove(m); m.dispose(); }
        this.decorMeshes = []; const by = new Map();
        for (const d of this.compiled.decor) if (!(this.blank && this.indoors(d) && !/lamp|light|sconce|lantern/.test(d.model.pieces[0]?.[0] || ''))) this.push(by, `${d.building || ''}|${d.level || 0}`, d);
        for (const [k, list] of by) for (const m of this.instances(list)) { const [b, l] = k.split('|'); m.userData.group = { building: b || null, level: +l, bottom: Math.min(...list.map(d => d.model.at[2])) }; this.group.add(m); this.decorMeshes.push(m); }
    }
    paintRoads() {
        if (this.roadMesh) { this.group.remove(this.roadMesh); this.roadMesh.geometry.dispose(); }
        const bufs = new Buffers(), L = this.looksOf({}), h = this.compiled.base + 0.012, P = this.painter;
        const inRoad = (x, y) => this.groundTop(x, y) != null && Math.abs(this.groundTop(x, y) - this.compiled.base) < 0.02;
        for (const r of this.compiled.paint) {
            const strip = (off, w, on, gap) => {
                const a = offsetLine(r.path, off + w / 2, false), b = offsetLine(r.path, off - w / 2, false); let s = 0;
                for (let i = 0; i < r.path.length - 1; i++) {
                    const len = dist(r.path[i], r.path[i + 1]);
                    for (let u = 0; u < len;) {
                        const phase = (s + u) % (on + gap), draw = phase < on, next = Math.min(len, u + Math.min(1.2, draw ? on - phase : on + gap - phase) + 1e-4);
                        if (draw && next - u > 0.05) { const q = [lerp(a[i], a[i + 1], u / len), lerp(a[i], a[i + 1], next / len), lerp(b[i], b[i + 1], next / len), lerp(b[i], b[i + 1], u / len)], m = lerp(q[0], q[2], 0.5); if (inRoad(...m) && !this.compiled.paint.some(o => o !== r && pointInArea(o.area, ...m))) P.out(bufs, 'paint', L, [0, 0, 1], q.map(p => [...p, h])); }
                        u = next;
                    }
                    s += len;
                }
            };
            strip(0, 0.13, 2.2, 2.6); strip(r.width / 2 - 0.35, 0.1, 1e6, 0); strip(-r.width / 2 + 0.35, 0.1, 1e6, 0);
        }
        const b = bufs.map.get('paint'); if (!b) return;
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3)); geo.setIndex(b.idx);
        this.roadMesh = new THREE.Mesh(geo, this.looks.get(L.paint)); this.roadMesh.receiveShadow = true; this.group.add(this.roadMesh);
    }

    shows(g) {
        if (g.bottom >= this.cutZ - 0.05) return false;
        const top = g.building && this.buildingView?.ceilingOf?.(g.building);
        return !(Number.isFinite(top) && g.bottom >= top - 0.05);
    }
    applyVisibility() {
        for (const g of this.groups.values()) { const on = this.shows(g); for (const m of g.meshes) m.visible = on; }
        for (const m of this.decorMeshes || []) m.visible = this.shows(m.userData.group);
        this.marks.apply(this);
    }
    setCut(top) { this.cutZ = Number.isFinite(top) ? top : Infinity; this.applyVisibility(); this.refreshLight(true); }
    setXray() {} setVisual() {} refreshConcealment() {}
    refreshLight(force = false) {
        if (this.preview || !this.lightAt) return;
        const changed = this.onBeforeFlush?.()?.length, seen = this.interiorVisibility?.seen?.size || 0, stamp = `${this.store.version}|${seen}|${this.interiorVisibility?.revealed?.size || 0}`;
        if (!force && !changed && stamp === this.lightStamp) return;
        this.lightStamp = stamp;
        this.grid ||= new LightGrid(this.store.width, this.store.height, this.store.depth);
        const dim = this.interiorVisibility;
        this.grid.fill((x, y, z) => { const c = this.lightAt(x, y, z); return dim?.hiddenAt(x, y, z) ? [c[0] * 0.3, c[1] * 0.33, c[2] * 0.42] : c; });
        this.grid.use();
    }
    addImpact(at, id) {
        const part = this.store.parts[id], p = [at.x, at.y, at.h]; if (!part || part.broken) return;
        let best = null;
        for (const s of part.solids) for (const f of s.faces) { const off = Math.abs(f.n[0] * p[0] + f.n[1] * p[1] + f.n[2] * p[2] - f.d); if (!best || off < best.off) best = { off, f }; }
        if (best && best.off < 0.2) this.marks.add(p, best.f.n, 0.07 + Math.random() * 0.05, 'hole', part);
    }
    addScorch(x, y, h, r) { this.marks.add([x, y, h + 0.015], [0, 0, 1], r, 'scorch', null); }
    dispose() {
        this.store.partListeners.delete(this.listener);
        for (const g of this.groups.values()) for (const m of g.meshes) { if (m.isInstancedMesh) m.dispose(); else m.geometry.dispose(); }
        this.marks.dispose(); this.looks.dispose(); this.grid?.dispose(); this.parent.remove(this.group);
        for (const m of this.kitMats.values()) m.dispose();
    }
}
const SELF = { jersey: 'jersey', planter: 'planter', sandbags: 'sandbag', crate: 'crate', container: 'container', hedge: 'hedge', rock: 'rock', barrel: 'barrel_powder', bench: 'bench', bin: 'bin', dumpster: 'dumpster', pump: 'pump', pallet: 'pallet', drystone: 'drystone', table: 'desk' };

class Marks {
    constructor(parent, max = 320) {
        this.parent = parent; this.max = max; this.list = [];
        this.meshes = Object.fromEntries(['hole', 'scorch'].map(kind => {
            const mat = new THREE.MeshBasicMaterial({ map: markTexture(kind), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
            const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), mat, max); m.count = 0; m.frustumCulled = false; m.renderOrder = 2; parent.add(m);
            return [kind, m];
        }));
    }
    add(p, n, r, kind, part) { this.list.push({ p, n, r, kind, part, spin: Math.random() * 6.28 }); if (this.list.length > this.max) this.list.shift(); this.apply(this.view); }
    apply(view) {
        this.view = view || this.view; const at = { hole: 0, scorch: 0 }, m = new THREE.Matrix4(), z = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion(), s = new THREE.Vector3(), spin = new THREE.Quaternion();
        for (const k of this.list) {
            if (k.part?.broken || (this.view && k.p[2] > this.view.cutZ)) continue;
            q.setFromUnitVectors(z, new THREE.Vector3(k.n[0], k.n[2], k.n[1]).normalize()).multiply(spin.setFromAxisAngle(z, k.spin));
            m.compose(new THREE.Vector3(k.p[0] + k.n[0] * 0.012, k.p[2] + k.n[2] * 0.012, k.p[1] + k.n[1] * 0.012), q, s.setScalar(k.r));
            this.meshes[k.kind].setMatrixAt(at[k.kind]++, m);
        }
        for (const [k, mesh] of Object.entries(this.meshes)) { mesh.count = at[k]; mesh.instanceMatrix.needsUpdate = true; }
    }
    dispose() { for (const m of Object.values(this.meshes)) { this.parent.remove(m); m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); m.dispose(); } }
}
function markTexture(kind) {
    const n = 64, d = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const u = (x + 0.5) / n * 2 - 1, v = (y + 0.5) / n * 2 - 1, a = Math.atan2(v, u), wob = 0.12 * Math.sin(a * 5 + 1) + 0.08 * Math.sin(a * 9), r = Math.hypot(u, v) * (1 + wob), i = (y * n + x) * 4;
        const core = kind === 'hole' ? Math.max(0, 1 - r / 0.42) : 0, soft = Math.max(0, 1 - r / 0.95);
        const alpha = kind === 'hole' ? Math.min(1, core * 4) * 0.95 + soft * 0.35 : soft ** 0.8 * 0.75, c = kind === 'hole' && core <= 0 ? 150 : 14;
        d[i] = c; d[i + 1] = c * 0.96; d[i + 2] = c * 0.9; d[i + 3] = Math.min(255, alpha * 255);
    }
    const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
}
