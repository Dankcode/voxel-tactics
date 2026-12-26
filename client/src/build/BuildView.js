import * as THREE from 'three';
import { resolveLooks, SKINS } from '../../../shared/build/Catalogue.js';
import { hollowLook, lookAt, modelLook, repaintLook, themeOf } from '../../../shared/build/Surfaces.js';
import { materialById } from '../../../shared/voxel/Materials.js';
import { DEG, pointInArea, dist, lerp, planGap, offsetLine } from '../../../shared/build/Geometry.js';
import { Looks, LightGrid, litByGrid, lightUniforms, nearCut, capMaterial } from './Looks.js';
import { Buffers, nearOf, PartPainter } from './PartMesh.js';
import { modelMaterial, linear } from './Sheets.js';
import { Clutter } from './Clutter.js';
import { isWonder, wonderParts } from './Wonders.js';
import { buildWeather, shelter } from './Weather.js';
import { liquidTime } from './Liquids.js';
import { WEATHERS } from '../../../shared/content/hazards.js';
import { crownMaterial, crownShadow, isTree, treeParts, VARIANTS } from './Trees.js';
import { BlankMesh } from './BlankMesh.js';
import { buildSurround } from './Surround.js';
import { buildColossi } from './Colossi.js';
import { loadSolid, repaint, solidFor, solidParts } from './Solids.js';

const BLANK = Object.freeze({ wall: 'blank_wall' });
const resolveSkin = v => (typeof v === 'string' ? v : v?.extends);
const EVERGREEN = /conifer|cypress/;
const OUTDOOR = new Set(['road', 'paving', 'cobble', 'gravel', 'roof', 'pitched', 'kerb', 'coping', 'boards', 'fence', 'soil', 'lawn', 'moss', 'sand', 'ash', 'plate']);
const CAP = { color: '#4a5157', rough: 1 };
const at2 = p => `${Math.round(p[0] * 50)},${Math.round(p[1] * 50)}`;
const keyOf = p => `${p.building || ''}|${p.level || 0}|${p.kind === 'floor' && p.roof ? 'roof' : p.kind === 'roof' ? 'roof' : ''}`;

export class BuildView {
    constructor(parent, store, library, kit, { map, compiled = store.build, preview = false, interiors = 'furnished' } = {}) {
        this.blank = interiors === 'blank'; this.storeys = new Map(compiled.buildings.map(b => [b.id, b.structure ? 0 : b.levels]));
        this.parent = parent; this.store = store; this.library = library; this.kit = kit; this.map = map; this.compiled = compiled; this.preview = preview;
        this.group = new THREE.Group(); this.group.name = 'build';
        parent.add(this.group);
        this.hollow = resolveSkin(map?.skin) === 'hollow'; this.foliage = this.hollow ? 'hollow' : map?.foliage || 'summer'; this.clutter = new Clutter(this.group);
        this.wet = WEATHERS[map?.weather]?.douse || map?.weather === 'blackrain' ? 0.75 : 0; this.looks = new Looks(library); this.plain = new BlankMesh(kit);
        this.groups = new Map(); this.dirty = new Set(); this.pendingChunks = this.dirty;
        this.stats = { meshes: 0, lastRebuildMs: 0 };
        this.cutZ = Infinity; this.chunks = { size: 1 };
        this.kitMats = new Map(); this.falling = [];
        this.lookTables = new Map();
        this.indexParts();
        this.painter = new PartPainter(p => this.looksOf(p), this);
        for (const p of store.parts) this.enlist(p);
        this.listener = (p, what) => this.onPart(p, what);
        store.partListeners.add(this.listener);
        this.marks = new Marks(this.group);
        for (const s of compiled.scars || []) this.addScorch(s.x, s.y, Math.max(compiled.base, s.h - 1.6) + 0.05, s.r * 0.95);
        this.dress(); this.fetchSolids();
    }
    fetchSolids() {
        const need = new Map(), want = (model, building, level) => { const s = solidFor(model, this.scopeOf(model, building, level)); if (s && !solidParts(s)) need.set(s.file, s); };
        for (const p of this.store.parts) if (p.kind === 'prop' && p.model) want(p.model, p.building, p.level); for (const d of this.compiled.decor) want(d.model, d.building, d.level); for (const q of this.map?.horizon || []) want({ pieces: [[q.kind, 0, 0, 0]], art: q.art, at: [q.x, q.y, 0] });
        if (!need.size) return;
        const p = Promise.all([...need.values()].map(loadSolid)).then(() => { this.looks.waiting.delete(p); if (!this.gone) this.repaint(); }); this.looks.waiting.add(p);
    }
    scopeOf(model, building, level = 0) { return { map: this.map?.id, style: building ? this.styleAt(building, level, model.at[0], model.at[1]) : '' }; }
    dress() {
        this.paintRoads(); this.placeDecor(); if (!this.blank) this.clutter.plan(this);
        if (this.surround) { this.group.remove(this.surround); this.surround.traverse(o => o.geometry?.dispose()); }
        if (this.colossi) { this.group.remove(this.colossi); for (const m of this.colossi.children) m.geometry.dispose(); this.colossi = null; } if (this.map?.colossi?.length && !this.preview) { this.colossi = buildColossi(this.map, this.compiled, this.looks, this.looksOf({})); this.group.add(this.colossi); }
        this.surround = this.map ? buildSurround(this.map, this.compiled, this.looksOf({}), this.looks, this.painter) : null;
        if (this.surround) { for (const m of this.instances([...(this.surround.userData.trees || []), ...(this.map.horizon || []).map(q => ({ pieces: [[q.kind, 0, 0, 0]], at: [q.x, q.y, this.compiled.base + (q.h || 0)], rot: q.yaw || 0, scale: q.scale || 1, art: q.art, shade: q.shade ?? 0.55 }))].map(model => ({ model, hurt: model.shade ?? 1 })))) this.surround.add(m);
        if (this.weather) { this.group.remove(this.weather); this.weather.userData.dispose(); this.weather = null; } if (this.map?.weather && !this.preview) { this.roofs = shelter(this.store, this.compiled.base); this.weather = buildWeather(this.map.weather, ...this.size, this.compiled.base, this.map.weatherColor, this.roofs); if (this.weather) this.group.add(this.weather); }
        this.group.add(this.surround); }
    }

    looksOf(p) {
        const own = p.skin || null, key = JSON.stringify(own);
        let t = this.lookTables.get(key);
        if (!t) { t = { ...resolveLooks(this.map?.skin, this.ownSkin(own)), cap: CAP }; for (const [k, colors] of Object.entries(this.map?.palette || {})) for (const [id, look] of Object.entries(t)) if (look.sheet && (id === k || look.slot === k)) t[id] = { ...look, colors }; this.lookTables.set(key, t); }
        return t;
    }
    ownSkin(own) {
        const base = typeof this.map?.skin === 'string' ? this.map.skin : this.map?.skin?.extends;
        if (SKINS[base]?.dim) { const looks = resolveLooks(own); return { looks: { ...Object.fromEntries(Object.entries(looks).map(([k, v]) => [k, hollowLook(v)])), ...SKINS[base].looks } }; }
        if (!own || !SKINS[base]?.tint || own.keep) return own;
        const looks = resolveLooks(own), shift = SKINS[base].looks, out = {};
        for (const k of Object.keys(looks)) out[k] = { ...looks[k], ...(shift[k] || {}) };
        return { looks: out };
    }
    recolor(slot, colors) { this.map = { ...this.map, palette: { ...this.map?.palette, [slot]: colors } }; this.lookTables.clear(); this.repaint(); }
    setFoliage(foliage) { this.map = { ...this.map, foliage }; this.foliage = foliage; this.repaint(); }
    setSkin(skin) { this.map = { ...this.map, skin }; this.hollow = resolveSkin(skin) === 'hollow'; this.foliage = this.hollow ? 'hollow' : this.map.foliage || 'summer'; this.lookTables.clear(); this.repaint(); }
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
    roomOf(building, level, x, y) { this.rooms ||= new Map(this.compiled.buildings.map(b => [b.id, b])); const b = this.rooms.get(building); return { b, q: b?.rooms.find(r => r.level === level && pointInArea(r.area, x, y)) }; }
    styleAt(building, level, x, y) { const { b, q } = this.roomOf(building, level, x, y); return q?.style || (Array.isArray(b?.finish) ? b.finish[level] : b?.finish) || ''; }
    themeAt(building, level, x, y) {
        const { b, q } = this.roomOf(building, level, x, y); if (!b) return null;
        return themeOf(q || { style: Array.isArray(b.finish) ? b.finish[level] : b.finish, theme: b.theme, look: b.inner });
    }
    roomStyle(p, x, y) { return this.blank ? BLANK : this.themeAt(p.building, p.level || 0, x, y); }
    groundLook(x, y) { let best = null, top = -9; for (const { p, s } of this.store.bucket(x, y)) if (p.kind === 'ground' && planGap(s, x, y) < 1e-3 && s.topAt(x, y) > top) { top = s.topAt(x, y); best = p.look; } return best; }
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
        if (what === 'broken' && (p.kind === 'roof' || p.kind === 'floor')) this.leaking = true;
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
        if (this.leaking && this.weather && !this.dirty.size) { this.leaking = false; shelter(this.store, this.compiled.base, this.roofs); }
        this.applyVisibility();
        return n;
    }
    tick(maxMs = 6) { const whole = !!this.showing?.(); if (whole !== !!this.whole) { this.whole = whole; this.applyVisibility(); } if (this.camera && this.colossi?.visible) this.colossi.userData.update(this.camera(), !!this.showing?.()); this.stepFalling(); liquidTime.value = performance.now() / 1000; if (this.dirty.size) this.flush({ maxMs }); }
    rebuild(key) {
        const g = this.groups.get(key); if (!g) return;
        this.openUp(g, false);
        for (const m of g.meshes) { this.group.remove(m); if (!m.isInstancedMesh) m.geometry.dispose(); else m.dispose(); }
        g.meshes = [];
        const bySkin = new Map(), models = [], plain = [];
        for (const p of this.members.get(key) || []) {
            if (p.kind === 'prop') { if (!p.broken) (this.blank && this.indoors(p) ? plain : models).push(p); continue; }
            const sk = JSON.stringify(p.skin || null); if (!bySkin.has(sk)) bySkin.set(sk, { bufs: new Buffers(), looks: this.looksOf(p) });
            this.painter.paint(bySkin.get(sk).bufs, p);
        }
        for (const { bufs, looks } of bySkin.values()) for (const [slot, b] of bufs.map) {
            if (!b.idx.length) continue;
            const mesh = this.surface(slot, b, looks); mesh.castShadow = slot !== 'glass' && !key.startsWith('|0|');
            this.group.add(mesh); g.meshes.push(mesh);
        }
        for (const m of this.instances(models.map(p => ({ model: p.model, skin: p.skin, hurt: p.hp / p.maxHp, self: materialById(p.material).key, building: p.building, level: p.level || 0 })))) { this.group.add(m); g.meshes.push(m); }
        for (const m of this.plain.meshes(plain.map(p => ({ model: p.model, hurt: p.hp / p.maxHp })))) { this.group.add(m); g.meshes.push(m); }
        if (this.isOpen(g)) this.openUp(g, true);
        this.stats.meshes = this.group.children.length;
    }
    isOpen(g) { if (this.whole) return false; const open = g.building && !g.roof ? this.buildingView?.levels?.get(g.building) : undefined; return open !== undefined && (open === (g.level || 0) || (g.level || 0) < open && this.buildingView.under?.id === g.building); }
    openUp(g, open) {
        g.open = open;
        for (const m of g.meshes) { const near = m.geometry.userData.near; if (near) { if (open) m.geometry.setAttribute('aNear', near); else m.geometry.deleteAttribute('aNear'); } }
        for (const c of g.caps || []) this.group.remove(c);
        g.caps = open ? g.meshes.filter(m => m.geometry.userData.near && m.userData.slot && m.userData.slot !== 'glass').map(m => { const c = new THREE.Mesh(m.geometry, this.capMat ||= capMaterial()); this.group.add(c); return c; }) : null;
    }
    seaColor() { const looks = this.looksOf({}), wet = [this.map?.sea, ...(this.map?.ground || []).map(g => g.surface), ...(this.map?.buildings || []).map(b => b.under)].find(s => s && looks[s]?.liquid); return wet ? looks[wet].color : null; }
    surface(slot, b, looks) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3)); geo.setIndex(b.idx);
        if (b.near?.some(Boolean)) geo.userData.near = new THREE.Float32BufferAttribute(b.near, 4);
        const mesh = new THREE.Mesh(geo, this.looks.get(lookAt(looks, slot), { glass: slot === 'glass', wet: this.wet && OUTDOOR.has(slot) ? this.wet : 0 }));
        mesh.castShadow = slot !== 'glass'; mesh.receiveShadow = true; mesh.renderOrder = slot === 'glass' ? 3 : lookAt(looks, slot).liquid ? 4 : 0; mesh.userData.slot = slot;
        return mesh;
    }
    drop(fallen, { land = null, speed = 1, most = 30 } = {}) {
        const list = fallen.map(f => ({ f, p: this.store.parts[f.part] })).filter(({ p }) => p && ['floor', 'roof', 'wall', 'post', 'window'].includes(p.kind)), step = Math.max(1, list.length / most), made = [];
        for (let i = 0; i < list.length; i += step) {
            const { f, p } = list[Math.floor(i)], bufs = new Buffers(), looks = this.looksOf(p), c = [(f.box[0] + f.box[2]) / 2, (f.box[1] + f.box[3]) / 2], z1 = Math.max(...p.solids.map(s => s.z1)), h = (f.from + z1) / 2, piece = new THREE.Group();
            this.painter[`draw_${p.kind}`](bufs, p, looks);
            for (const [slot, b] of bufs.map) if (b.idx.length) { const m = this.surface(slot, b, looks); m.geometry.translate(-c[0], -h, -c[1]); piece.add(m); }
            piece.position.set(c[0], h, c[1]); this.group.add(piece);
            const r = Math.sin(f.part * 12.9) * 0.5 + 0.5;
            made.push({ piece, c, v: 0, wait: Math.min(0.5, made.length * 0.025) + r * 0.06, floor: f.to + Math.min(0.5, (z1 - f.from) / 2), tip: [(r - 0.5) * 2.4, (Math.cos(f.part * 7.7)) * 1.2], land, speed, done: null });
        }
        this.falling.push(...made);
        return Promise.all(made.map(m => new Promise(resolve => { m.done = resolve; })));
    }
    stepFalling() {
        const now = performance.now(), dt = Math.min(0.05, (now - (this.fellAt || now)) / 1000); this.fellAt = now;
        if (!this.falling.length) return;
        this.falling = this.falling.filter(m => {
            const d = dt * m.speed; if (m.wait > 0) { m.wait -= d; return true; }
            m.v += 15 * d; m.piece.position.y -= m.v * d; m.piece.rotation.x += m.tip[0] * d * 0.9; m.piece.rotation.z += m.tip[1] * d * 0.9;
            if (m.piece.position.y > m.floor) return true;
            m.land?.({ x: m.c[0], y: m.c[1], h: m.floor }); this.scrap(m.piece); m.done?.();
            return false;
        });
    }
    scrap(piece) { this.group.remove(piece); piece.traverse(o => o.geometry?.dispose()); }
    instances(list) {
        const inst = new Map(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(), v = new THREE.Vector3();
        for (const { model, skin, hurt = 1, self = 'metal', building = null, level = 0, near = null } of list) {
            const wash = new THREE.Color(this.looksOf({ skin }).props.color), tint = wash.clone().multiply(new THREE.Color(model.tint || '#ffffff')).multiplyScalar(0.7 + 0.3 * hurt), set = building ? this.themeAt(building, level, model.at[0], model.at[1])?.set : null;
            const solid = solidFor(model, this.scopeOf(model, building, level)), made = solid && solidParts(solid);
            for (const [id, dx, dy, dh, size = 1, dress = null] of made ? [[solid.key, 0, 0, 0, solid.scale]] : model.pieces) {
                const seed = Math.abs(Math.round(model.at[0] * 7 + model.at[1] * 13)), tree = !made && isTree(id), parts = made || (tree ? treeParts(id, seed % VARIANTS, !EVERGREEN.test(id) && (this.foliage === 'bare' || this.foliage === 'hollow')) : isWonder(id) ? wonderParts(id, seed % VARIANTS) : this.kit?.piece(id)); if (!parts) continue;
                const a = model.rot * DEG, k = model.scale || 1, ox = (dx * Math.cos(a) - dy * Math.sin(a)) * k, oy = (dx * Math.sin(a) + dy * Math.cos(a)) * k;
                q.setFromAxisAngle(up, -a); s.setScalar(k * size * (tree ? 0.9 + (seed % 7) * 0.035 : 1)); v.set(model.at[0] + ox, model.at[2] + dh * k, model.at[1] + oy); m4.compose(v, q, s);
                parts.forEach((part, i) => {
                    const again = part.mean ? repaintLook(part.slot, self, set || {}, { tint: model.tint, art: model.art, palette: this.map?.palette }) : null, coat = again && !again.glow ? repaint(part.mean, again.colors[0]) : null;
                    const own = SELF[id] || self, look = made ? null : modelLook(part.slot, own, set || {}, { foliage: EVERGREEN.test(id) && this.foliage !== 'hollow' && this.foliage !== 'dark' ? this.map?.surface === 'snow' ? '#3a5546/#aebcc2/#2a3f33' : '#3f5f3c/#557548/#2f4a30' : this.foliage, tint: model.tint, palette: this.map?.palette, art: dress || model.art }), key = `${id}|${i}|${look?.sheet || ''}${look?.glow || ''}|${tree || isWonder(id) ? seed % VARIANTS : ''}${again?.glow ? 'lit' : ''}`; let e = inst.get(key); if (!e) inst.set(key, e = { part, lit: !!again?.glow, id, self: own, look, mats: [], cols: [], layers: [[], [], []], hurt: [], near: [] });
                    e.mats.push(m4.clone()); e.near.push(...(near || [0, 0, 0, 0])); const burnt = id === 'abandoned_car' || made && this.hollow ? 0.42 : 1; const base = made ? wash.clone().multiplyScalar(0.7 + 0.3 * hurt) : tint; e.cols.push(base.r * burnt * (coat?.[0] ?? 1), base.g * burnt * (coat?.[1] ?? 1) * (burnt < 1 || !made ? 0.92 : 1), base.b * burnt * (coat?.[2] ?? 1) * (burnt < 1 || !made ? 0.86 : 1)); if (look) { look.colors.forEach((c, j) => { const l = linear(c); e.layers[j].push(l.x * wash.r, l.y * wash.g, l.z * wash.b); }); e.hurt.push(0.6 + 0.4 * hurt); }
                });
            }
        }
        return [...inst.values()].map(e => {
            let geometry = e.part.geometry; const { look } = e;
            if (look) { const g = new THREE.BufferGeometry(); for (const k of e.part.crown ? ['position', 'normal', 'uv', 'color'] : ['position', 'normal']) g.setAttribute(k, geometry.attributes[k]); if (geometry.index) g.setIndex(geometry.index); g.boundingSphere = geometry.boundingSphere; ['aA', 'aB', 'aC'].forEach((k, j) => g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(e.layers[j]), 3))); g.setAttribute('aHurt', new THREE.InstancedBufferAttribute(new Float32Array(e.hurt), 1)); geometry = g; }
            if (e.near.some(Boolean)) { if (!look) { const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(geometry.attributes)) g.setAttribute(k, a); if (geometry.index) g.setIndex(geometry.index); g.boundingSphere = geometry.boundingSphere; geometry = g; } geometry.userData.near = new THREE.InstancedBufferAttribute(new Float32Array(e.near), 4); }
            const mesh = new THREE.InstancedMesh(geometry, e.part.crown ? crownMaterial() : look ? this.sheetMaterial(look, /^w|canvas|cloth|leaves|needles/.test(e.part.slot)) : (e.lit && e.part.lamp || e.part.material) || this.kitMaterial(e.part.slot, e.self), e.mats.length);
            e.mats.forEach((m, i) => mesh.setMatrixAt(i, m)); if (!look) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(e.cols), 3);
            if (e.part.crown) mesh.customDepthMaterial = crownShadow(); mesh.castShadow = !/glass|glow|lamp|rug/.test(e.part.slot); mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.userData.kit = true; mesh.userData.own = !!look;
            return mesh;
        });
    }
    sheetMaterial(look, twoSided) { const k = `sheet|${look.sheet}|${twoSided}|${look.glow || 0}`; let m = this.kitMats.get(k); if (!m) this.kitMats.set(k, m = modelMaterial(look, { twoSided, glow: look.glow })); return m; }
    kitMaterial(slot, self) {
        const k = `${slot}|${self}`; let m = this.kitMats.get(k);
        if (!m) { const src = this.kit.material(slot, self, null); m = src.clone(); m.onBeforeCompile = src.onBeforeCompile; if (!m.emissiveIntensity || !src.emissive?.getHex()) litByGrid(m); else nearCut(m); const base = src.customProgramCacheKey?.() || ''; const glows = !!m.emissiveIntensity && !!src.emissive?.getHex(); m.customProgramCacheKey = () => `${base}-grid-near${glows ? '-glow' : ''}`; this.kitMats.set(k, m); }
        return m;
    }
    hungOn(d) {
        const [x, y, h] = d.model.at, piece = d.model.pieces[0]; if (!d.hang && (piece?.[3] || 0) < 0.9 && !/sconce|wall_/.test(piece?.[0] || '')) return null;
        for (const [dx, dy] of [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) for (const { p, s } of this.store.bucket(x + dx, y + dy)) if (p.kind === 'wall' && p.outer && p.building === d.building && h > p.h0 - 0.3 && h < p.h1 && planGap(s, x, y) < 0.45) return nearOf(p);
        return null;
    }
    plainFloor(p) { return this.blank && !p.roof && !p.deck && this.indoors(p); }
    indoors(p) { return !!p.building && (p.level || 0) < (this.storeys.get(p.building) || 0); }
    placeDecor() {
        for (const m of this.decorMeshes || []) { this.group.remove(m); m.dispose(); }
        this.decorMeshes = []; const by = new Map();
        for (const d of this.compiled.decor) this.push(by, `${d.building || ''}|${d.level || 0}|${d.ceiling ? 'ceiling' : ''}`, d.building && !d.ceiling ? { ...d, near: this.hungOn(d) } : d);
        const lit = d => /lamp|light|sconce|lantern|strip/.test(d.model.pieces[0]?.[0] || ''), quiet = d => this.blank && this.indoors(d) && !lit(d);
        for (const [k, list] of by) for (const m of [...this.instances(list.filter(d => !quiet(d))), ...this.plain.meshes(list.filter(quiet))]) { const [b, l] = k.split('|'); m.userData.group = { building: b || null, level: +l, bottom: Math.min(...list.map(d => d.model.at[2])) }; this.group.add(m); this.decorMeshes.push(m); }
    }
    paintRoads() {
        if (this.roadMesh) { this.group.remove(this.roadMesh); this.roadMesh.traverse(o => o.geometry?.dispose()); }
        const bufs = new Buffers(), L = this.looksOf({}), h = this.compiled.base + 0.012, P = this.painter;
        const inRoad = (x, y) => this.groundTop(x, y) != null && Math.abs(this.groundTop(x, y) - this.compiled.base) < 0.02;
        for (const r of this.compiled.paint) {
            const strip = (off, w, on, gap, slot = 'paint') => {
                const a = offsetLine(r.path, off + w / 2, false), b = offsetLine(r.path, off - w / 2, false); let s = 0;
                for (let i = 0; i < r.path.length - 1; i++) {
                    const len = dist(r.path[i], r.path[i + 1]);
                    for (let u = 0; u < len;) {
                        const phase = (s + u) % (on + gap), draw = phase < on, next = Math.min(len, u + Math.min(1.2, draw ? on - phase : on + gap - phase) + 1e-4);
                        if (draw && next - u > 0.05) { const q = [lerp(a[i], a[i + 1], u / len), lerp(a[i], a[i + 1], next / len), lerp(b[i], b[i + 1], next / len), lerp(b[i], b[i + 1], u / len)], m = lerp(q[0], q[2], 0.5); if (inRoad(...m) && !this.compiled.paint.some(o => o !== r && pointInArea(o.area, ...m))) P.out(bufs, slot, L, [0, 0, 1], q.map(p => [...p, h])); }
                        u = next;
                    }
                    s += len;
                }
            };
            strip(0, 0.13, 2.2, 2.6, 'paint_yellow'); strip(r.width / 2 - 0.35, 0.1, 1e6, 0); strip(-r.width / 2 + 0.35, 0.1, 1e6, 0);
        }
        for (const m of this.compiled.marks || []) {
            const on = m.dash?.[0] || 1e6, gap = m.dash?.[1] || 0; let s = 0;
            for (let i = 0; i + 1 < m.path.length; i++) {
                const p = m.path[i], q = m.path[i + 1], len = dist(p, q); if (len < 0.01) continue; const n = [-(q[1] - p[1]) / len * m.width / 2, (q[0] - p[0]) / len * m.width / 2];
                for (let u = 0; u < len;) { const phase = (s + u) % (on + gap), draw = phase < on, next = Math.min(len, u + Math.min(1.5, draw ? on - phase : on + gap - phase) + 1e-4); if (draw && next - u > 0.03) { const e = lerp(p, q, u / len), f = lerp(p, q, next / len); P.out(bufs, m.color, L, [0, 0, 1], [[e[0] - n[0], e[1] - n[1]], [f[0] - n[0], f[1] - n[1]], [f[0] + n[0], f[1] + n[1]], [e[0] + n[0], e[1] + n[1]]].map(v => [...v, m.h + 0.012])); } u = next; }
                s += len;
            }
        }
        this.roadMesh = new THREE.Group();
        for (const [slot, b] of bufs.map) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3)); geo.setIndex(b.idx); const mesh = new THREE.Mesh(geo, this.looks.get(L[slot])); mesh.receiveShadow = true; this.roadMesh.add(mesh); }
        this.group.add(this.roadMesh);
    }

    shows(g) {
        if (this.buildingView?.shut?.(g)) return false; if (this.whole) return true;
        const open = g.roof && g.building ? this.buildingView?.levels?.get(g.building) : undefined;
        if (open !== undefined && g.level > open || g.bottom >= this.cutZ - 0.05) return false;
        const top = g.building && this.buildingView?.ceilingOf?.(g.building);
        return !(Number.isFinite(top) && g.bottom >= top - 0.05);
    }
    applyVisibility() {
        for (const g of this.groups.values()) { const on = this.shows(g), open = on && this.isOpen(g); for (const m of g.meshes) m.visible = on; if (open !== !!g.open) this.openUp(g, open); }
        for (const m of this.decorMeshes || []) { m.visible = this.shows(m.userData.group); const near = m.geometry.userData.near; if (near) { if (this.isOpen(m.userData.group)) m.geometry.setAttribute('aNear', near); else m.geometry.deleteAttribute('aNear'); } }
        const up = !this.buildingView?.under; for (const m of [this.roadMesh, this.surround, this.weather, this.colossi]) if (m) m.visible = up;
        this.marks.apply(this); this.clutter.apply(this);
    }
    setCut(top) { this.cutZ = Number.isFinite(top) ? top : Infinity; this.applyVisibility(); this.refreshLight(true); }
    setXray() {} setVisual() {} refreshConcealment() {}
    refreshLight(force = false) {
        if (this.preview || !this.lightAt) return;
        const changed = this.onBeforeFlush?.()?.length, seen = this.interiorVisibility?.seen?.size || 0, stamp = `${this.store.version}|${seen}|${this.interiorVisibility?.revealed?.size || 0}`;
        if (!force && !changed && stamp === this.lightStamp) return;
        this.lightStamp = stamp;
        this.grid ||= new LightGrid(this.store.width, this.store.height, this.store.depth);
        const dim = this.interiorVisibility, hall = this.map?.outside === 'dark';
        if (this.coverStamp !== this.store.version) { this.coverStamp = this.store.version; this.grid.cover((x, y, z) => this.store.isOpaque(x, y, z)); }
        this.grid.fill((x, y, z) => { const c = this.lightAt(x, y, z); return dim?.hiddenAt(x, y, z) ? hall ? [c[0] * 0.62, c[1] * 0.64, c[2] * 0.7] : [c[0] * 0.3, c[1] * 0.33, c[2] * 0.42] : c; });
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
        this.gone = true; this.store.partListeners.delete(this.listener); for (const m of this.falling) { this.scrap(m.piece); m.done?.(); } this.falling = [];
        for (const g of this.groups.values()) for (const m of g.meshes) { if (m.isInstancedMesh) m.dispose(); else m.geometry.dispose(); }
        this.clutter.dispose(); this.marks.dispose(); this.looks.dispose(); this.plain.dispose(); this.grid?.dispose(); this.parent.remove(this.group);
        for (const m of this.kitMats.values()) m.dispose();
    }
}
const SELF = { jersey: 'jersey', planter: 'planter', sandbags: 'sandbag', crate: 'crate', container: 'container', hedge: 'hedge', rock: 'rock', barrel: 'barrel_powder', bench: 'bench', bin: 'bin', dumpster: 'dumpster', pump: 'pump', pallet: 'pallet', drystone: 'drystone', table: 'desk' };

class Marks {
    constructor(parent, max = 320) {
        this.parent = parent; this.max = max; this.list = [];
        this.meshes = Object.fromEntries(['hole', 'scorch'].map(kind => {
            const mat = nearCut(new THREE.MeshBasicMaterial({ map: markTexture(kind), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
            const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), mat, max); m.geometry.setAttribute('aNear', new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4)); m.count = 0; m.frustumCulled = false; m.renderOrder = 2; parent.add(m);
            return [kind, m];
        }));
    }
    add(p, n, r, kind, part) { this.list.push({ p, n, r, kind, part, spin: Math.random() * 6.28 }); if (this.list.length > this.max) this.list.shift(); this.apply(this.view); }
    apply(view) {
        this.view = view || this.view; const at = { hole: 0, scorch: 0 }, m = new THREE.Matrix4(), z = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion(), s = new THREE.Vector3(), spin = new THREE.Quaternion();
        for (const k of this.list) {
            if (k.part?.broken || (this.view && (k.p[2] > this.view.cutZ || this.view.buildingView?.shut?.({ building: k.part?.building, level: k.part?.level || 0 })))) continue;
            q.setFromUnitVectors(z, new THREE.Vector3(k.n[0], k.n[2], k.n[1]).normalize()).multiply(spin.setFromAxisAngle(z, k.spin));
            m.compose(new THREE.Vector3(k.p[0] + k.n[0] * 0.012, k.p[2] + k.n[2] * 0.012, k.p[1] + k.n[1] * 0.012), q, s.setScalar(k.r));
            const near = k.part && this.view?.isOpen?.({ building: k.part.building, level: k.part.level }) && nearOf(k.part); this.meshes[k.kind].geometry.attributes.aNear.setXYZW(at[k.kind], ...(near || [0, 0, 0, 0]));
            this.meshes[k.kind].setMatrixAt(at[k.kind]++, m);
        }
        for (const [k, mesh] of Object.entries(this.meshes)) { mesh.count = at[k]; mesh.instanceMatrix.needsUpdate = true; mesh.geometry.attributes.aNear.needsUpdate = true; }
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
