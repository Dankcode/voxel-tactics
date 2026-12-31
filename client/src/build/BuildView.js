import * as THREE from 'three';
import { resolveLooks, SKINS } from '../../../shared/build/Catalogue.js';
import { hollowLook, lookAt, modelLook, repaintLook, themeOf } from '../../../shared/build/Surfaces.js';
import { materialById } from '../../../shared/voxel/Materials.js';
import { DEG, pointInArea, dist, lerp, planGap, offsetLine } from '../../../shared/build/Geometry.js';
import { Looks, LightGrid, litByGrid, lightUniforms, sightCut, SLOPE, STUB } from './Looks.js';
import { ANYHOW, Buffers, cutOf, fromFloor, ladderCut, NEVER, PartPainter } from './PartMesh.js';
import { modelMaterial, linear, surfaces } from './Sheets.js';
import { Batch, SHOW } from './Batch.js';
import { Clutter } from './Clutter.js';
import { contact, softUnder, strip } from './Contact.js';
import { isWonder, wonderParts } from './Wonders.js';
import { buildWeather, shelter } from './Weather.js';
import { liquidTime } from './Liquids.js';
import { WEATHERS } from '../../../shared/content/hazards.js';
import { GROUND_LOOKS, ROOF_LOOKS, TOLL_SHARE, WEATHER_TOLL, tollLevel } from '../../../shared/content/toll.js';
import { crownMaterial, isTree, treeParts, VARIANTS } from './Trees.js';
import { BlankMesh } from './BlankMesh.js';
import { bakePaint, loadPaint, pickPaint } from './Paint.js';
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
    constructor(parent, store, library, kit, { map, compiled = store.build, preview = false, interiors = 'furnished', traces = null } = {}) {
        this.traces = traces;
        this.bare = interiors === 'mesh'; this.blank = this.bare || interiors === 'blank'; this.storeys = new Map(compiled.buildings.map(b => [b.id, b.structure ? 0 : b.levels]));
        this.parent = parent; this.store = store; this.library = library; this.kit = kit; this.map = map = pickPaint(map); this.compiled = compiled; this.preview = preview;
        this.group = new THREE.Group(); this.group.name = 'build';
        parent.add(this.group);
        this.hollow = resolveSkin(map?.skin) === 'hollow'; this.foliage = this.hollow ? 'hollow' : map?.foliage || 'summer'; this.clutter = new Clutter(this.group);
        this.wet = WEATHERS[map?.weather]?.douse || map?.weather === 'blackrain' ? 0.75 : 0; this.looks = new Looks(library, { bare: this.bare }); this.plain = new BlankMesh(kit);
        this.batch = new Batch(this.group, { looks: this.looks });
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
        if (!this.bare && !map?.paint) for (const s of compiled.scars || []) this.addScorch(s.x, s.y, Math.max(compiled.base, s.h - 1.6) + 0.05, s.r * 0.95);
        this.solids = this.fetchSolids(); if (map?.paint && !this.blank) this.fetchPaint(map.paint);
    }
    fetchPaint(name) {
        const wait = loadPaint(name).then(paint => { this.looks.waiting.delete(wait); if (this.gone) return; this.paint = paint; this.marks.clear?.(); if (this.dressed) this.repaint(); }, e => { this.looks.waiting.delete(wait); console.warn(e.message); }); this.looks.waiting.add(wait); return wait;
    }
    fetchSolids() {
        const need = new Map(), want = (model, building, level) => { const s = solidFor(model, this.scopeOf(model, building, level)); if (s && !solidParts(s)) need.set(s.file, s); };
        for (const p of this.store.parts) if (p.kind === 'prop' && p.model) want(p.model, p.building, p.level); for (const d of this.compiled.decor) want(d.model, d.building, d.level); for (const q of this.map?.horizon || []) want({ pieces: [[q.kind, 0, 0, 0]], art: q.art, at: [q.x, q.y, 0] });
        if (!need.size) return Promise.resolve();
        const p = Promise.all([...need.values()].map(loadSolid)).then(() => { this.looks.waiting.delete(p); if (!this.gone && this.dressed) this.repaint(); }); this.looks.waiting.add(p); return p;
    }
    scopeOf(model, building, level = 0) { return { map: this.map?.id, style: building ? this.styleAt(building, level, model.at[0], model.at[1]) : '' }; }
    dress() {
        this.dressed = true; this.dust();
        if (this.paint) { this.batch.set('roads', null); this.clutter.clear?.(); } else this.paintRoads(); this.placeDecor(); if (!this.blank && !this.map?.paint) this.clutter.plan(this);
        if (this.surround) { this.group.remove(this.surround); this.surround.traverse(o => o.geometry?.dispose()); }
        if (this.colossi) { this.group.remove(this.colossi); for (const m of this.colossi.children) m.geometry.dispose(); this.colossi = null; } if (this.map?.colossi?.length && !this.preview) { this.colossi = buildColossi(this.map, this.compiled, this.looks, this.looksOf({})); this.group.add(this.colossi); }
        this.surround = this.map ? buildSurround(this.map, this.compiled, this.looksOf({}), this.painter) : null; this.batch.set('surround', this.surround ? this.shells(this.surround.userData.bufs, this.filmedRoofs(this.surround.userData.bufs, this.looksOf({})), { cast: false }) : null);
        if (this.surround) { for (const m of this.instances([...(this.surround.userData.trees || []), ...(this.map.horizon || []).map(q => ({ pieces: [[q.kind, 0, 0, 0]], at: [q.x, q.y, this.compiled.base + (q.h || 0)], rot: q.yaw || 0, scale: q.scale || 1, art: q.art, shade: q.shade ?? 0.55 }))].map(model => ({ model: { ...model, far: true }, hurt: model.shade ?? 1 })))) this.surround.add(m);
        if (this.weather) { this.group.remove(this.weather); this.weather.userData.dispose(); this.weather = null; } if (this.map?.weather && !this.preview) { this.roofs ||= shelter(this.store, this.compiled.base); this.weather = buildWeather(this.map.weather, ...this.size, this.compiled.base, this.map.weatherColor, this.roofs); if (this.weather) this.group.add(this.weather); }
        this.group.add(this.surround); }
    }

    looksOf(p) {
        const own = p.skin || null, key = JSON.stringify(own);
        let t = this.lookTables.get(key);
        if (!t) { t = { ...resolveLooks(this.map?.skin, this.ownSkin(own)), cap: CAP }; for (const [k, colors] of Object.entries(this.map?.palette || {})) for (const [id, look] of Object.entries(t)) if (look.sheet && (id === k || look.slot === k)) t[id] = { ...look, colors }; this.film(t); this.lookTables.set(key, t); }
        return t;
    }
    film(t) {
        for (const [ids, at] of [[ROOF_LOOKS, 1], [GROUND_LOOKS, 2]]) for (const id of ids) if (t[id]?.colors && !t[id].liquid) t[id] = this.filmed(t[id], at);
    }
    filmed(look, at) {
        const F = WEATHER_TOLL[this.map?.weather]?.film, k = Math.min(1.35, TOLL_SHARE[tollLevel(this.map?.toll)]); if (!F || !k || this.map.outside === 'dark') return look; const over = new THREE.Color(F[0]), c = new THREE.Color();
        return { ...look, colors: look.colors.map((q, i) => `#${c.set(q).lerp(over, Math.min(0.92, F[at] * k * (i === 1 ? 1.25 : 1))).getHexString()}`) };
    }
    filmedRoofs(bufs, looks) { const out = { ...looks }; for (const [slot, b] of bufs.map) if (b.idx.length && /^(shingles|roof_gravel|seam_roof|tar):|^far_(roof|pitched)|^(crop|hedgerow)$/.test(slot)) { const look = lookAt(looks, slot); if (look?.colors) out[slot] = this.filmed(look, 1); } return out; }
    dust() {
        const F = WEATHER_TOLL[this.map?.weather]?.film, k = this.map?.outside === 'dark' ? 0 : Math.min(1.35, TOLL_SHARE[tollLevel(this.map?.toll)]), c = new THREE.Color(F?.[0] || '#000000'); lightUniforms.uFilm.value.set(c.r, c.g, c.b, F && k ? Math.min(0.92, F[1] * k) : 0);
        if (F && k) lightUniforms.uRoofs.value = this.roofs = shelter(this.store, this.compiled.base, this.roofs || null);
    }
    addTrace(id, x, y, h, r) { if (!this.blank) this.clutter.strike(this, id, x, y, h, r); }
    lookFrom(point, camera, dt) {
        const s = this.sight ||= { on: 0, r: 0, at: new THREE.Vector3() }, U = lightUniforms;
        if (point) { const to = new THREE.Vector3(point.x, point.h, point.y); if (!s.on || Math.abs(s.at.y - point.h) > 1.6 || s.at.distanceTo(to) > 6) s.at.copy(to); else s.at.set(to.x, s.at.y + (to.y - s.at.y) * Math.min(1, dt * 12), to.z); s.r = point.r; }
        s.on += ((point ? 1 : 0) - s.on) * Math.min(1, dt * 11); if (point && s.on > 0.985) s.on = 1; if (!point && s.on < 0.05) s.on = 0;
        const dx = camera.position.x - s.at.x, dz = camera.position.z - s.at.z, L = Math.hypot(dx, dz), up = camera.position.y - s.at.y, w = s.r * s.on - (1 - s.on) * 2; U.uSights.value = s.on && L > 0.5 && up > 1 ? 1 : 0;
        if (U.uSights.value) { U.uSight.value.set(s.at.x, s.at.y, s.at.z, w); U.uSightTo.value.set(dx / L, dz / L, L / up, w); }
    }
    cutAway(x, y, h) {
        const U = lightUniforms, f = U.uSight.value, to = U.uSightTo.value, dx = x - f.x, dy = y - f.z, run = dx * to.x + dy * to.y, side = Math.abs(dy * to.x - dx * to.y);
        if (!U.uSights.value || f.w <= 0 || run < 0.3 || run - (h - f.y) * to.z >= to.w) return false;
        const p = this.store.partAt(Math.floor(x), Math.floor(y), Math.floor(h)), cut = p && cutOf(p.kind === 'door' ? { kind: 'wall', line: p.line, opening: p.opening, h0: p.h0 } : p); if (!cut || cut === NEVER || p.building && p.kind !== 'ladder' && !this.isOpen(p) || p.kind === 'prop' && Math.max(...p.solids.map(s => s.z1)) - Math.min(...p.solids.map(s => s.z0)) < LOW_OBJECT) return false;
        const a = cut[0] * DEG, facing = cut[0] && cut[0] < 181 ? Math.min(1, Math.max(0, (Math.abs(Math.cos(a) * to.x + Math.sin(a) * to.y) - 0.15) / 0.3)) : 1; return h > (cut[0] ? cut[1] / 100 : f.y) + STUB + Math.max(0, side - f.w) * SLOPE + (1 - facing) * 4;
    }
    addBite(spots) { if (!this.blank) this.clutter.bite(this, spots); }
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
    footing(x, y) { const top = this.groundTop(x, y); if (top != null || x < 0 || y < 0 || x >= this.size[0] || y >= this.size[1]) return top; for (const { p } of this.store.bucket(x, y)) if (p.kind === 'stair' && p.flight?.solid) return p.flight.h0; return null; }
    groundTop(x, y) { if (x < 0 || y < 0 || x >= this.size[0] || y >= this.size[1]) return null; let top = null; for (const { p, s } of this.store.bucket(x, y)) if (p.kind === 'ground' && planGap(s, x, y) < 1e-3) top = Math.max(top ?? -9, s.topAt(x, y)); return top; }
    support(x, y, h) { if (x < 0 || y < 0 || x >= this.size[0] || y >= this.size[1]) return null; let best = null; for (const { p, s } of this.store.bucket(x, y)) if (p.walk && !p.broken && planGap(s, x, y) < 1e-3) { const t = s.topAt(x, y); if (t <= h + 0.2 && (best == null || t > best)) best = t; } return best != null && h - best < 0.9 ? best : null; }
    lidded(x, y, h) { if (h == null) return false; let lid = false; for (const { p, s } of this.store.bucket(x, y)) { if (planGap(s, x, y) > 0.12 || p.broken) continue; if (p.kind === 'floor' && planGap(s, x, y) < 1e-3 && Math.abs(s.z1 - h) < 0.3) lid = true; if (['wall', 'window', 'door'].includes(p.kind) && s.z1 > h + 0.4) return false; } return lid; }
    standsOn(p) { const q = p.line[0]; return this.support((q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2, p.h0) != null; }
    inward(p, a, b) { const m = lerp(a, b, 0.5), L = dist(a, b), n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L], h = p.h0 - this.compiled.base; void h; const room = (k) => this.store.roomAt(m[0] + n[0] * k, m[1] + n[1] * k, p.h0 - 0.5) >= 0; return room(0.9) ? 1 : room(-0.9) ? -1 : 1; }

    keyOf(p) { const d = this.store.overheadOf(p); return d ? `${p.building || ''}|${p.level || 0}|deck${d.id}` : p.kind === 'ladder' ? `${p.building || ''}|${p.level || 0}|ladder` : keyOf(p); }
    enlist(p) { const k = this.keyOf(p); this.push(this.members, k, p); if (!this.groups.has(k)) this.groups.set(k, { key: k, building: p.building, level: p.level || 0, roof: k.endsWith('roof'), ladder: k.endsWith('ladder'), deck: /deck\d+$/.test(k) ? +k.split('deck').at(-1) : null, meshes: [], bottom: Infinity }); const g = this.groups.get(k); g.bottom = Math.min(g.bottom, ...p.solids.map(s => s.z0)); this.dirty.add(k); }
    onPart(p, what) {
        if (what === 'placed') this.enlist(p);
        this.dirty.add(this.keyOf(p));
        if (what === 'broken' && (p.kind === 'roof' || p.kind === 'floor')) this.leaking = true; if (what === 'broken' && ['roof', 'floor', 'wall'].includes(p.kind) && this.compiled.decor.length) this.unhung = true;
        if (what === 'broken' && p.building) for (const k of this.groups.keys()) if (k.startsWith(`${p.building}|${p.level}|`)) this.dirty.add(k);
    }
    rebuildAll() { for (const k of this.groups.keys()) this.dirty.add(k); this.flush(); this.applyVisibility(); }
    rebuildBoxes() { this.applyVisibility(); }
    flush({ maxMs = Infinity } = {}) {
        if (!this.dressed) this.dress();
        this.refreshLight();
        if (!this.dirty.size) return 0;
        const t = performance.now(); let n = 0;
        for (const k of [...this.dirty]) { this.dirty.delete(k); this.rebuild(k); n++; if (performance.now() - t > maxMs) break; }
        if (this.unhung && !this.dirty.size) { this.unhung = false; this.dropDecor(); }
        this.stats.lastRebuildMs = performance.now() - t;
        if (this.leaking && this.weather && !this.dirty.size) { this.leaking = false; shelter(this.store, this.compiled.base, this.roofs); }
        this.applyVisibility();
        return n;
    }
    tick(maxMs = 6) { if (surfaces.queue.length) surfaces.upload(this.library?.renderer); const whole = !!this.showing?.(); if (whole !== !!this.whole) { this.whole = whole; this.applyVisibility(); } if (this.camera && this.colossi?.visible) this.colossi.userData.update(this.camera(), !!this.showing?.()); this.stepFalling(); liquidTime.value = performance.now() / 1000; if (this.dirty.size) this.flush({ maxMs }); }
    rebuild(key) {
        const g = this.groups.get(key); if (!g) return;
        for (const m of g.meshes) { this.group.remove(m); m.dispose(); }
        g.meshes = []; if (g.ladder) { g.openAt = this.openFloor(g); for (const p of this.members.get(key) || []) p.cut = ladderCut(p, g.openAt); }
        const bySkin = new Map(), models = [], plain = [], bake = this.batch.bake();
        for (const p of this.members.get(key) || []) {
            if (this.paint && !(this.paint.mixed && p.kind === 'prop' && !this.paint.of(p))) { if (p.kind !== 'prop' || !p.broken) bakePaint(this, this.paint, p, bake, { cast: !key.startsWith('|0|') || p.kind === 'prop' }); continue; }
            if (p.kind === 'prop') { if (!p.broken) (this.blank && this.indoors(p) ? plain : models).push(p); continue; }
            const sk = JSON.stringify(p.skin || null); if (!bySkin.has(sk)) bySkin.set(sk, { bufs: new Buffers(), looks: this.looksOf(p) });
            this.painter.foot = contact(this, p, bake); this.painter.soft = p.kind === 'ground' ? (a, b, n, h) => strip(bake, a, b, n, h, h, 1.1, 0.66) : null; this.painter.paint(bySkin.get(sk).bufs, p); this.painter.foot = this.painter.soft = null;
        }
        for (const { bufs, looks } of bySkin.values()) this.shells(bufs, looks, { cast: !key.startsWith('|0|') }, bake);
        this.bakeModels(models.map(p => ({ model: p.model, skin: p.skin, hurt: p.hp / p.maxHp, self: materialById(p.material).key, building: p.building, level: p.level || 0 })), bake);
        for (const m of this.plain.meshes(plain.map(p => ({ model: p.model, hurt: p.hp / p.maxHp })))) { this.group.add(m); g.meshes.push(m); }
        this.batch.set(key, bake);
        this.stats.meshes = this.group.children.length;
    }
    shells(bufs, looks, { cast = true } = {}, bake = this.batch.bake()) { for (const [slot, b] of bufs.map) if (b.idx.length) bake.shell(slot, b, lookAt(looks, slot), { cast, wet: this.wet, outdoor: OUTDOOR.has(slot) }); return bake; }
    openFloor(g) { const l = g.building && this.buildingView?.levels?.get(g.building); return l === undefined || !g.building ? null : this.buildingView.byId?.get(g.building)?.floors[l] ?? null; }
    modeOf(g, on) { return !on ? SHOW.HIDDEN : g.building && !g.ladder && !this.isOpen(g) ? SHOW.WHOLE : SHOW.OPEN; }
    isOpen(g) { if (this.whole) return false; const open = g.building && !g.roof ? this.buildingView?.levels?.get(g.building) : undefined; return open !== undefined && (open === (g.level || 0) || (g.level || 0) < open && this.buildingView.under?.id === g.building); }
    seaColor() { const looks = this.looksOf({}), wet = [this.map?.sea, ...(this.map?.ground || []).map(g => g.surface), ...(this.map?.buildings || []).map(b => b.under)].find(s => s && looks[s]?.liquid); return wet ? looks[wet].color : null; }
    drop(fallen, { land = null, speed = 1, most = 30 } = {}) {
        const list = fallen.map(f => ({ f, p: this.store.parts[f.part] })).filter(({ p }) => p && ['floor', 'roof', 'wall', 'post', 'window'].includes(p.kind)), step = Math.max(1, list.length / most), made = [];
        for (let i = 0; i < list.length; i += step) {
            const { f, p } = list[Math.floor(i)], bufs = new Buffers(), looks = this.looksOf(p), c = [(f.box[0] + f.box[2]) / 2, (f.box[1] + f.box[3]) / 2], z1 = Math.max(...p.solids.map(s => s.z1)), h = (f.from + z1) / 2;
            if (!this.paint) this.painter[`draw_${p.kind}`](bufs, p, looks);
            const piece = this.batch.loose(this.paint ? bakePaint(this, this.paint, p, this.batch.bake(), { falling: true }) : this.shells(bufs, looks), [c[0], h, c[1]]);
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
    meets(p, m) { return (this.ends.get(`${at2(m)}|${Math.round(p.h0 * 10)}`) || []).map(e => e.p).filter(o => o !== p); }
    pieces(list, emit, ground = null) {
        const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(), v = new THREE.Vector3();
        for (const { model, skin, hurt = 1, self = 'metal', building = null, level = 0, hung = null } of list) {
            const wash = new THREE.Color(this.looksOf({ skin }).props.color), tint = wash.clone().multiply(new THREE.Color(model.tint || '#ffffff')).multiplyScalar(0.7 + 0.3 * hurt), set = building ? this.themeAt(building, level, model.at[0], model.at[1])?.set : null;
            const solid = solidFor(model, this.scopeOf(model, building, level)), made = solid && solidParts(solid);
            for (const [id, dx, dy, dh, size = 1, dress = null] of made ? [[solid.key, 0, 0, 0, solid.scale]] : model.pieces) {
                const seed = Math.abs(Math.round(model.at[0] * 7 + model.at[1] * 13)), tree = !made && isTree(id), parts = made || (tree ? treeParts(id, seed % VARIANTS, !EVERGREEN.test(id) && (this.foliage === 'bare' || this.foliage === 'hollow')) : isWonder(id) ? wonderParts(id, seed % VARIANTS, !!model.far) : this.kit?.piece(id)); if (!parts) continue;
                const a = model.rot * DEG, k = model.scale || 1, ox = (dx * Math.cos(a) - dy * Math.sin(a)) * k, oy = (dx * Math.sin(a) + dy * Math.cos(a)) * k;
                q.setFromAxisAngle(up, -a); s.setScalar(k * size * (tree ? 0.9 + (seed % 7) * 0.035 : 1)); v.set(model.at[0] + ox, model.at[2] + dh * k, model.at[1] + oy); m4.compose(v, q, s); const cut = hung || this.cutFor(parts, v, s.y), foot = ground && !hung && dh * k < 0.06 ? v.y : null; if (foot != null) ground(parts, v, a, s.y);
                parts.forEach((part, i) => {
                    if (this.bare && part.crown) return;
                    const again = part.mean ? repaintLook(part.slot, self, set || {}, { tint: model.tint, art: model.art, palette: this.map?.palette }) : null, coat = again && !again.glow ? repaint(part.mean, again.colors[0]) : null;
                    const own = SELF[id] || self, look = made ? null : modelLook(part.slot, own, set || {}, { foliage: EVERGREEN.test(id) && this.foliage !== 'hollow' && this.foliage !== 'dark' ? this.map?.surface === 'snow' ? '#3a5546/#aebcc2/#2a3f33' : '#3f5f3c/#557548/#2f4a30' : this.foliage, tint: model.tint, palette: this.map?.palette, art: dress || model.art });
                    const burnt = id === 'abandoned_car' || made && this.hollow ? 0.42 : 1, base = made ? wash.clone().multiplyScalar(0.7 + 0.3 * hurt) : tint, lit = !!again?.glow;
                    emit({ foot, key: `${id}|${i}|${look?.sheet || ''}${look?.glow || ''}|${tree || isWonder(id) ? seed % VARIANTS : ''}${lit ? 'lit' : ''}`, part, look, lit, self: own, matrix: m4, cut, twoSided: /^w|canvas|cloth|leaves|needles/.test(part.slot), cast: !/glass|glow|lamp|rug/.test(part.slot), hurt: 0.6 + 0.4 * hurt,
                        color: [base.r * burnt * (coat?.[0] ?? 1), base.g * burnt * (coat?.[1] ?? 1) * (burnt < 1 || !made ? 0.92 : 1), base.b * burnt * (coat?.[2] ?? 1) * (burnt < 1 || !made ? 0.86 : 1)], colors: look?.colors.map(c => { const l = linear(c); return [l.x * wash.r, l.y * wash.g, l.z * wash.b]; }) });
                });
            }
        }
    }
    cutFor(parts, at, scale) {
        let low = Infinity, high = -Infinity, wide = [Infinity, Infinity, -Infinity, -Infinity]; for (const { geometry: g } of parts) { if (!g.boundingBox) g.computeBoundingBox(); const { min, max } = g.boundingBox; wide = [Math.min(wide[0], min.x), Math.min(wide[1], min.z), Math.max(wide[2], max.x), Math.max(wide[3], max.z)]; low = Math.min(low, at.y + g.boundingBox.min.y * scale); high = Math.max(high, at.y + g.boundingBox.max.y * scale); }
        if (high - low > 3 && Math.min(wide[2] - wide[0], wide[3] - wide[1]) * scale < POLE) return NEVER; const floor = this.support(at.x, at.z, low); return floor == null ? ANYHOW : high - floor < LOW_OBJECT ? NEVER : fromFloor(floor);
    }
    bakeModels(list, bake) {
        this.pieces(list, ({ part, look, lit, self, matrix, cut, foot, twoSided, cast, hurt, color, colors }) => {
            if (this.bare && !/glass/.test(part.slot)) { bake.model({ geometry: part.geometry, matrix, look: null, colors: null, hurt, twoSided, cast, cut, crown: false, tint: [1, 1, 1], material: this.plain.material }); return; }
            bake.model({ geometry: part.geometry, matrix, look, colors, hurt, twoSided, cast, cut, foot, crown: !!part.crown, tint: color, material: look ? null : (lit && part.lamp || part.material) || this.kitMaterial(part.slot, self) });
        }, this.bare ? null : (parts, at, turn, scale) => softUnder(this, bake, parts, at, turn, scale));
        return bake;
    }
    instances(list) {
        const inst = new Map();
        this.pieces(list, q => { let e = inst.get(q.key); if (!e) inst.set(q.key, e = { ...q, mats: [], cols: [], layers: [[], [], []], hurts: [] }); e.mats.push(q.matrix.clone()); e.cols.push(...q.color); if (q.look) { q.colors.forEach((c, j) => e.layers[j].push(...c)); e.hurts.push(q.hurt); } });
        return [...inst.values()].map(e => {
            let geometry = e.part.geometry; const { look, part } = e;
            if (look) { const g = new THREE.BufferGeometry(); for (const k of part.crown ? ['position', 'normal', 'uv', 'color'] : ['position', 'normal']) g.setAttribute(k, geometry.attributes[k]); if (geometry.index) g.setIndex(geometry.index); g.boundingSphere = geometry.boundingSphere; ['aA', 'aB', 'aC'].forEach((k, j) => g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(e.layers[j]), 3))); g.setAttribute('aHurt', new THREE.InstancedBufferAttribute(new Float32Array(e.hurts), 1)); geometry = g; }
            const mesh = new THREE.InstancedMesh(geometry, this.bare && !/glass/.test(part.slot) ? this.plain.material : part.crown ? crownMaterial() : look ? this.sheetMaterial(look, e.twoSided) : (e.lit && part.lamp || part.material) || this.kitMaterial(part.slot, e.self), e.mats.length);
            e.mats.forEach((m, i) => mesh.setMatrixAt(i, m)); if (!look && !this.bare) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(e.cols), 3);
            mesh.castShadow = false; mesh.receiveShadow = true; mesh.computeBoundingSphere(); mesh.matrixAutoUpdate = false; mesh.userData.kit = true; mesh.userData.own = !!look;
            return mesh;
        });
    }
    sheetMaterial(look, twoSided) { const k = `sheet|${look.sheet}|${twoSided}|${look.glow || 0}`; let m = this.kitMats.get(k); if (!m) this.kitMats.set(k, m = modelMaterial(look, { twoSided, glow: look.glow })); return m; }
    kitMaterial(slot, self) {
        const k = `${slot}|${self}`; let m = this.kitMats.get(k);
        if (!m) { const src = this.kit.material(slot, self, null); m = src.clone(); m.onBeforeCompile = src.onBeforeCompile; if (!m.emissiveIntensity || !src.emissive?.getHex()) litByGrid(m); else sightCut(m); const base = src.customProgramCacheKey?.() || ''; const glows = !!m.emissiveIntensity && !!src.emissive?.getHex(); m.customProgramCacheKey = () => `${base}-grid-near${glows ? '-glow' : ''}`; this.kitMats.set(k, m); }
        return m;
    }
    hungOn(d) {
        const [x, y, h] = d.model.at, piece = d.model.pieces[0]; if (!d.hang && (piece?.[3] || 0) < 0.9 && !/sconce|wall_/.test(piece?.[0] || '')) return null;
        for (const [dx, dy] of [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) for (const { p, s } of this.store.bucket(x + dx, y + dy)) if (p.kind === 'wall' && h > p.h0 - 0.3 && h < p.h1 && planGap(s, x, y) < 0.45) return cutOf(p);
        return null;
    }
    plainFloor(p) { return this.blank && !p.roof && !p.deck && this.indoors(p); }
    indoors(p) { return !!p.building && (p.level || 0) < (this.storeys.get(p.building) || 0); }
    held(d) {
        const [x, y, h] = d.model.at; if (!d.ceiling) return !d.building || d.hang || !d.level && !this.store.build.scars || this.store.bucket(x, y).some(({ p, s }) => !p.broken && Math.abs(s.z1 - h) < 0.5 && planGap(s, x, y) < 0.05) || this.store.surfaces(Math.floor(x), Math.floor(y)).some(q => Math.abs(q.z + 1 - h) < 0.5) || !!this.hungOn(d); const top = h + (d.model.pieces[0]?.[3] || 0);
        return this.store.bucket(x, y).some(({ p, s }) => !p.broken && (p.kind === 'floor' || p.kind === 'roof') && s.z1 > top - 0.4 && planGap(s, x, y) < 1e-3);
    }
    dropDecor() { const up = this.compiled.decor.filter(d => this.held(d)).length; if (up !== this.decorUp) { this.placeDecor(); this.applyVisibility(); } }
    placeDecor() {
        const hung = this.compiled.decor.filter(d => this.held(d)); this.decorUp = hung.length;
        for (const m of this.decorMeshes || []) { this.group.remove(m); m.dispose(); } for (const g of this.decorGroups || []) this.batch.set(g.key, null);
        this.decorMeshes = []; this.decorGroups = []; const by = new Map();
        for (const d of hung) this.push(by, `${d.building || ''}|${d.level || 0}|${d.ceiling ? 'ceiling' : ''}|${this.store.overheadAt(d.model.at[0], d.model.at[1], d.model.at[2], d.building)?.id ?? ''}`, { ...d, hung: d.ceiling ? NEVER : this.hungOn(d) });
        const lit = d => /lamp|light|sconce|lantern|strip/.test(d.model.pieces[0]?.[0] || ''), quiet = d => this.blank && this.indoors(d) && !lit(d);
        for (const [k, list] of by) {
            const [b, l, , deck] = k.split('|'), g = { key: `decor|${k}`, deck: deck ? +deck : null, building: b || null, level: +l, bottom: Math.min(...list.map(d => d.model.at[2])) };
            this.batch.set(g.key, this.bakeModels(list.filter(d => !quiet(d)), this.batch.bake())); this.decorGroups.push(g);
            for (const m of this.plain.meshes(list.filter(quiet))) { m.userData.group = g; this.group.add(m); this.decorMeshes.push(m); }
        }
    }
    paintRoads() {
        const bufs = new Buffers(), L = this.looksOf({}), h = this.compiled.base + 0.012, P = this.painter, high = new Map(), sheetFor = (x, y, z) => { const d = z > this.compiled.base + 2 ? this.store.overheadAt(x, y, z) : null; if (!d) return bufs; if (!high.has(d.id)) high.set(d.id, new Buffers()); return high.get(d.id); };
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
                for (let u = 0; u < len;) { const phase = (s + u) % (on + gap), draw = phase < on, next = Math.min(len, u + Math.min(1.5, draw ? on - phase : on + gap - phase) + 1e-4); if (draw && next - u > 0.03) { const e = lerp(p, q, u / len), f = lerp(p, q, next / len); P.out(sheetFor(p[0], p[1], m.h), m.color, L, [0, 0, 1], [[e[0] - n[0], e[1] - n[1]], [f[0] - n[0], f[1] - n[1]], [f[0] + n[0], f[1] + n[1]], [e[0] + n[0], e[1] + n[1]]].map(v => [...v, m.h + 0.012])); } u = next; }
                s += len;
            }
        }
        this.batch.set('roads', this.shells(bufs, L, { cast: false })); this.paintedDecks = [...high.keys()]; for (const [id, b] of high) this.batch.set(`roads|${id}`, this.shells(b, L, { cast: false }));
    }

    shows(g) {
        if (this.buildingView?.shut?.(g)) return false; if (this.whole) return true; if (g.deck != null && this.buildingView?.gone?.has(g.deck)) return false;
        const open = g.roof && g.building ? this.buildingView?.levels?.get(g.building) : undefined;
        if (open !== undefined && g.level > open || g.bottom >= this.cutZ - 0.05) return false;
        const top = g.building && this.buildingView?.ceilingOf?.(g.building);
        return !(Number.isFinite(top) && g.bottom >= top - 0.05);
    }
    applyVisibility() {
        for (const g of this.groups.values()) { const on = this.shows(g); this.batch.show(g.key, this.modeOf(g, on)); if (g.ladder && this.openFloor(g) !== g.openAt) this.dirty.add(g.key); for (const m of g.meshes) m.visible = on; }
        for (const g of this.decorGroups || []) this.batch.show(g.key, this.modeOf(g, this.shows(g)));
        for (const m of this.decorMeshes || []) m.visible = this.shows(m.userData.group);
        const up = !this.buildingView?.under; for (const m of [this.surround, this.weather, this.colossi]) if (m) m.visible = up; for (const k of ['roads', 'surround']) this.batch.show(k, up ? SHOW.WHOLE : SHOW.HIDDEN);
        for (const id of this.paintedDecks || []) this.batch.show(`roads|${id}`, up && (this.whole || !this.buildingView?.gone?.has(id)) ? SHOW.WHOLE : SHOW.HIDDEN);
        this.batch.flush();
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
        if (this.coverStamp !== this.store.version) { this.coverStamp = this.store.version; const solid = (x, y, z) => this.store.isOpaque(x, y, z); this.grid.cover(solid); this.grid.enclose(solid); }
        this.grid.fill((x, y, z) => { const c = this.lightAt(x, y, z); return dim?.hiddenAt(x, y, z) ? hall ? [c[0] * 0.62, c[1] * 0.64, c[2] * 0.7] : [c[0] * 0.62, c[1] * 0.69, c[2] * 0.86] : c; });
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
        for (const g of this.groups.values()) for (const m of g.meshes) m.dispose(); this.batch.dispose();
        this.clutter.dispose(); this.marks.dispose(); lightUniforms.uSights.value = 0; this.looks.dispose(); this.plain.dispose(); this.grid?.dispose(); this.parent.remove(this.group);
        for (const m of this.kitMats.values()) m.dispose();
        for (const g of [this.surround, this.colossi]) g?.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); }); this.weather?.userData.dispose?.();
    }
}
const LOW_OBJECT = 2.2, POLE = 0.6;
const SELF = { jersey: 'jersey', planter: 'planter', sandbags: 'sandbag', crate: 'crate', container: 'container', hedge: 'hedge', rock: 'rock', barrel: 'barrel_powder', bench: 'bench', bin: 'bin', dumpster: 'dumpster', pump: 'pump', pallet: 'pallet', drystone: 'drystone', table: 'desk' };

class Marks {
    constructor(parent, max = 320) {
        this.parent = parent; this.max = max; this.list = [];
        this.meshes = Object.fromEntries(['hole', 'scorch'].map(kind => {
            const mat = sightCut(new THREE.MeshBasicMaterial({ map: markTexture(kind), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
            const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), mat, max); m.count = 0; m.frustumCulled = false; m.renderOrder = 2; parent.add(m);
            return [kind, m];
        }));
    }
    add(p, n, r, kind, part) { this.list.push({ p, n, r, kind, part, spin: Math.random() * 6.28 }); if (this.list.length > this.max) this.list.shift(); this.apply(this.view); }
    apply(view) {
        this.view = view || this.view; const at = { hole: 0, scorch: 0 }, m = new THREE.Matrix4(), z = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion(), s = new THREE.Vector3(), spin = new THREE.Quaternion();
        for (const k of this.list) {
            if (k.part?.broken || (this.view && (k.p[2] > this.view.cutZ || this.view.buildingView?.peeled?.(k.p[0], k.p[1], k.p[2] - 1) || this.view.buildingView?.shut?.({ building: k.part?.building, level: k.part?.level || 0 })))) continue;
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
