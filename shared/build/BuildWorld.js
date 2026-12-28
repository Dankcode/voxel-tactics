import { MATERIALS, MAT, AIR, coverWeight } from '../voxel/Materials.js';
import { CoordinateWorld } from './CoordinateWorld.js';
import { compileMap } from './Compile.js';
import { PROPS } from './Catalogue.js';
import * as G from './Geometry.js';
import { Structure } from './Structure.js';
import { rubblePart } from './Ruin.js';

export const STEP = 0.55;
export const CLIMB = 1.25;
export const SCALE = 2.05;
const PANE_MIN = 1;
export const DROP_MAX = 4.3, DROP_HARD = 9;
const SKY = 7.9;
export const BODY = 0.26, TALL = 1.75;
const LOW_BAND = 0.55, HIGH_BAND = 1.4;
const r3 = v => Math.round(v * 1000) / 1000;
const CARDINAL = [[1, 0], [-1, 0], [0, 1], [0, -1]], ROUND = [...CARDINAL, [1, 1], [1, -1], [-1, 1], [-1, -1]];

const hardship = fall => (fall > DROP_MAX ? 3 + (fall - DROP_MAX) : 0), hurt = fall => (fall > DROP_MAX ? { fall: Math.round(fall * 10) / 10 } : {});
const RAIL_LAST = 8, OPEN_GAP = Object.freeze({ wall: false, low: -Infinity, glass: null, panes: [], thing: null, high: null, shift: 0 });
let rays = 0;
export class BuildWorld extends CoordinateWorld {
    constructor(compiled, twin = null) {
        super(compiled.width, compiled.depth, compiled.height);
        this.build = compiled;
        this.datum = compiled.base - 1;
        this.supportGroups = [];
        this.parts = compiled.parts.map(p => ({ ...p, broken: !!p.broken }));
        this.buckets = Array.from({ length: this.width * this.depth }, () => []);
        this.doorAt = new Map();
        this.footing = new Map(); this.linkCache = new Map(); this.shaken = new Set(); this.calm = new Uint8Array(this.width * this.depth); this.tops = new Float32Array(this.width * this.depth).fill(-1); this.doorish = new Uint8Array(this.width * this.depth);
        this.partListeners = new Set();
        for (const p of this.parts) if (!p.broken) this.insert(p);
        if (twin) { this.footing = new Map(twin.footing); this.linkCache = new Map(twin.linkCache); this.roomCells = new Map(twin.roomCells); this.roomList = twin.roomList.map(r => ({ ...r })); }
        else this.findRooms();
    }

    insert(p) {
        p.seen = 0;
        p.solids.forEach(s => this.eachBucket(s.box, (list, x, y) => { list.push({ p, s }); const k = y * this.width + x; if (s.z1 > this.tops[k]) this.tops[k] = s.z1 + 0.01; }));
        if (p.kind === 'door') for (const [x, y, z] of p.tiles) { if (x >= 0 && y >= 0 && x < this.width && y < this.depth) this.doorish[y * this.width + x] = 1; this.doorAt.set(`${x},${y}`, [...(this.doorAt.get(`${x},${y}`) || []), { p, z }]); }
    }
    eachBucket([x0, y0, x1, y1], fn) {
        const W = this.width, D = this.depth;
        for (let y = Math.max(0, Math.floor(y0 - 1e-6)); y <= Math.min(D - 1, Math.floor(y1 + 1e-6)); y++)
            for (let x = Math.max(0, Math.floor(x0 - 1e-6)); x <= Math.min(W - 1, Math.floor(x1 + 1e-6)); x++) fn(this.buckets[y * W + x], x, y);
    }
    bucket(x, y) { return x >= 0 && y >= 0 && x < this.width && y < this.depth ? this.buckets[Math.floor(y) * this.width + Math.floor(x)] : EMPTY; }
    boxOf(p) { return p.box ||= p.solids.reduce((b, s) => [Math.min(b[0], s.box[0]), Math.min(b[1], s.box[1]), Math.max(b[2], s.box[2]), Math.max(b[3], s.box[3])], [Infinity, Infinity, -Infinity, -Infinity]); }
    partAtPoint(x, y, h) {
        const k = Math.floor(y) * this.width + Math.floor(x); if (!(x >= 0 && y >= 0 && x < this.width && y < this.depth) || h > this.tops[k]) return null;
        for (const { p, s } of this.buckets[k]) if (!p.broken && h >= s.z0 - 1e-6 && h <= s.z1 + 1e-6 && G.insideSolid(s, x, y, h, 1e-6)) return p;
        return null;
    }
    partAt(x, y, z) {
        const probe = this.probe;
        if (probe && probe.x === x && probe.y === y && probe.z === z) return probe.p;
        const door = x >= 0 && y >= 0 && x < this.width && y < this.depth && this.doorish[Math.floor(y) * this.width + Math.floor(x)] ? this.doorAt.get(`${x},${y}`) : null;
        if (door) for (const d of door) if (!d.p.broken && z > d.z + 0.5 && z < d.z + 2.5) return d.p;
        return this.partAtPoint(x + 0.5, y + 0.5, z + 0.5) || this.partAtPoint(x + 0.5, y + 0.5, z + 0.95);
    }
    get(x, y, z) { return z < 0 ? MAT.bedrock : this.partAt(x, y, z)?.material ?? AIR; }
    matAt(i) { const WD = this.width * this.depth, z = Math.floor(i / WD), r = i - z * WD, y = Math.floor(r / this.width); return this.get(r - y * this.width, y, z); }
    index(x, y, z) { return (Math.floor(z) * this.depth + Math.floor(y)) * this.width + Math.floor(x); }
    hpAt(x, y, z) { const p = this.partAt(x, y, z); return !p ? 0 : p.hp >= 0xffff ? Infinity : p.hp; }
    maxHpAt(x, y, z) { return this.partAt(x, y, z)?.maxHp ?? 0; }
    frailAt(x, y, z, m) { return this.partAt(x, y, z)?.exposed ? this.frail[m.family] || 1 : 1; }
    setHp(x, y, z, hp) { const p = this.partAt(x, y, z); if (p) { p.hp = Math.max(0, hp); this.notify(p, 'damaged'); } }

    handle(p) { const b = this.boxOf(p), z0 = Math.min(...p.solids.map(s => s.z0)), z1 = Math.max(...p.solids.map(s => s.z1)); return [r3((b[0] + b[2]) / 2 - 0.5), r3((b[1] + b[3]) / 2 - 0.5), r3((z0 + z1) / 2 - 0.5)]; }
    notify(p, what) { this.version++; for (const l of this.partListeners) l(p, what); }
    refresh(p) {
        this.touched = true;
        const b = this.boxOf(p);
        for (let y = Math.floor(b[1]) - 2; y <= Math.ceil(b[3]) + 1; y++) for (let x = Math.floor(b[0]) - 2; x <= Math.ceil(b[2]) + 1; x++) { this.footing.delete(x + y * this.width); this.linkCache.delete(x + y * this.width); if (x >= 0 && y >= 0 && x < this.width && y < this.depth) this.calm[x + y * this.width] = 0; }
        this.profileSurfaceCache.clear();
    }
    set(x, y, z, id) {
        const p = this.partAt(x, y, z);
        if (id === AIR) { if (p) this.breakPart(p); return !!p; }
        if (p?.kind === 'door' && (id === MAT.door || id === MAT.door_open)) {
            if (p.material === id) return true;
            const before = p.material; p.material = id; p.open = id === MAT.door_open;
            this.refresh(p); this.changed(...this.handle(p), before, id); this.notify(p, 'door');
            return true;
        }
        if (p && !p.whole) return false;
        if (p) this.breakPart(p);
        this.placePart({ kind: 'prop', prop: 'placed', look: 'props', mat: MATERIALS[id].key, solids: [G.solid([[x + 0.06, y + 0.2], [x + 0.94, y + 0.2], [x + 0.94, y + 0.8], [x + 0.06, y + 0.8]], z, z + 0.95)],
            model: { pieces: [['drystone', 0, 0, 0]], at: [x + 0.5, y + 0.5, z], rot: 0, scale: 1 } }, id);
        return true;
    }
    placePart(def, id = MAT[def.mat]) {
        const m = MATERIALS[id], p = { id: this.parts.length, whole: true, building: null, level: 0, broken: false, ...def, material: id, hp: def.hp ?? m.hp, maxHp: def.hp ?? m.hp };
        this.parts.push(p); this.insert(p); this.refresh(p);
        this.changed(...this.handle(p), AIR, id); this.notify(p, 'placed');
        return p;
    }
    placeProp(kind, x, y, h, yaw = 0, scale = 1) {
        const def = PROPS[kind]; if (!def?.mat) return null;
        const [w, d, tall] = def.size.map(v => v * scale), ring = G.place(def.round ? G.shapeRing({ shape: 'round', r: w / 2 }) : [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], { x, y, rot: yaw });
        return this.placePart({ kind: 'prop', prop: kind, mat: def.mat, look: 'props', solids: [G.solid(ring, h, h + (def.solidH || tall))], model: { pieces: def.pieces, at: [x, y, h], rot: yaw, scale, tint: null, wreck: def.wreck || null }, ...(def.hp ? { hp: def.hp } : {}) });
    }
    breakPart(p) {
        if (p.broken || p.kind === 'ground') return;
        const at = this.handle(p);
        p.broken = true; p.hp = 0; this.shaken.add(p.building);
        for (const s of p.solids) this.eachBucket(s.box, list => { const i = list.findIndex(e => e.p === p); if (i >= 0) list.splice(i, 1); });
        this.refresh(p);
        this.changed(...at, p.material, AIR);
        this.notify(p, 'broken');
        if (p.model?.wreck) this.placePart({ kind: 'prop', prop: 'wreck', look: 'props', mat: 'wreck', building: p.building, level: p.level, solids: [G.solid(p.solids[0].ring, p.solids[0].z0, p.solids[0].z0 + 1.15)], model: { pieces: [[p.model.wreck, 0, 0, 0, 1.2]], at: p.model.at, rot: p.model.rot, scale: p.model.scale, tint: '#bfae9f' } });
    }
    markDirty() {}

    castRay(from, to, { blocks, extend = 0, skipStart = true, visit = null }) {
        const o = [from.x, from.y, from.h], v = [to.x - from.x, to.y - from.y, to.h - from.h], length = Math.hypot(...v);
        if (length < 1e-9) return { hit: null, t: 0, point: { ...from }, normal: null, length: 0 };
        const d = v.map(c => c / length), max = length + extend, found = [], stamp = ++rays;
        this.walk(o, d, max, (list, tIn) => {
            for (const e of list) {
                if (e.stamp === stamp || e.s.stamp === stamp) continue;
                e.s.stamp = stamp;
                const r = G.raySolid(e.s, o, d, max);
                if (r && r.exit - r.t > 1e-5) found.push({ e, r });
            }
            void tIn;
        });
        found.sort((a, b) => a.r.t - b.r.t || a.e.p.id - b.e.p.id);
        const at = t => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
        try {
            for (const { e, r } of found) {
                if (skipStart && r.t <= 0) continue;
                const c = at((r.t + Math.min(r.exit, r.t + 0.4)) / 2), cell = { x: c[0] - 0.5, y: c[1] - 0.5, z: c[2] - 0.5, part: e.p.id };
                this.probe = { ...cell, p: e.p };
                visit?.(cell.x, cell.y, cell.z, r.t);
                if (!blocks(this, cell.x, cell.y, cell.z)) continue;
                const p = at(r.t);
                return { hit: cell, t: r.t, exit: r.exit, length, dir: d, point: { x: p[0], y: p[1], h: p[2] }, normal: r.normal ? r.normal.slice() : null, part: e.p };
            }
        } finally { this.probe = null; }
        const p = at(max);
        return { hit: null, t: max, length, dir: d, point: { x: p[0], y: p[1], h: p[2] }, normal: null, end: max };
    }
    walk(o, d, max, fn) {
        let x = Math.floor(o[0]), y = Math.floor(o[1]);
        const sx = Math.sign(d[0]), sy = Math.sign(d[1]), dx = d[0] ? Math.abs(1 / d[0]) : Infinity, dy = d[1] ? Math.abs(1 / d[1]) : Infinity;
        let tx = d[0] > 0 ? (x + 1 - o[0]) / d[0] : d[0] < 0 ? (x - o[0]) / d[0] : Infinity, ty = d[1] > 0 ? (y + 1 - o[1]) / d[1] : d[1] < 0 ? (y - o[1]) / d[1] : Infinity, t = 0;
        for (let guard = 0; guard < 600 && t <= max; guard++) {
            fn(this.bucket(x, y), t);
            if (tx < ty) { t = tx; tx += dx; x += sx; } else { t = ty; ty += dy; y += sy; }
            if (t === Infinity) break;
            if ((x < 0 && sx <= 0) || (y < 0 && sy <= 0) || (x >= this.width && sx >= 0) || (y >= this.depth && sy >= 0)) break;
        }
    }
    stopsShots(p) { return MATERIALS[p.material].projectile === 'block'; }

    stands(p) { return p.kind !== 'ladder' && !(p.kind === 'door' && p.material !== MAT.door_locked); }
    roomAtSpot(cx, cy, h, self = null) {
        for (let y = Math.floor(cy - BODY); y <= Math.floor(cy + BODY); y++) for (let x = Math.floor(cx - BODY); x <= Math.floor(cx + BODY); x++)
            for (const { p, s } of this.bucket(x, y)) {
                if (p.broken || p === self || !this.stands(p) || (p.slope ? Math.min(s.z1, s.topAt(cx, cy) + BODY) : s.z1) <= h + STEP - 0.05 || s.z0 >= h + TALL) continue;
                if (p.kind === 'stair' && p.ref === self?.ref) continue;
                if (G.planGap(s, cx, cy) < BODY) return false;
            }
        return true;
    }
    surfaces(x, y) {
        if (x !== Math.floor(x) || y !== Math.floor(y)) { x = Math.floor(x + 0.5); y = Math.floor(y + 0.5); }
        if (x < 0 || y < 0 || x >= this.width || y >= this.depth) return [];
        const key = x + y * this.width, cached = this.footing.get(key);
        if (cached) return cached;
        const cx = x + 0.5, cy = y + 0.5, tops = [];
        for (const { p, s } of this.bucket(x, y)) {
            if (!p.walk || p.broken || G.planGap(s, cx, cy) > 1e-4) continue;
            const h = r3(s.topAt(cx, cy));
            if (!tops.some(t => Math.abs(t.h - h) < 0.02)) tops.push({ h, p });
        }
        tops.sort((a, b) => a.h - b.h);
        const out = [];
        for (const [i, { h, p }] of tops.entries()) {
            if (tops[i + 1] && tops[i + 1].h - h < STEP - 0.05) continue;
            if (!this.roomAtSpot(cx, cy, h, p)) continue;
            let ceiling = h + 8;
            for (const { p: q, s } of this.bucket(x, y)) if (!q.broken && q !== p && this.stands(q) && s.z0 > h + 0.3 && s.z0 < ceiling && G.planGap(s, cx, cy) < 1e-4) ceiling = s.z0;
            const m = MATERIALS[p.material];
            out.push({ x, y, z: r3(h - 1), headroom: Math.floor(ceiling - h + 0.2), clear: ceiling - h, voxel: { z: r3(h - 1), building: p.kind === 'stair' ? 4 : 0, walkable: true, material: m.key }, info: { moveCost: p.kind === 'stair' ? 1 : m.moveCost, traversal: 'walk', pattern: m.key }, part: p.id });
        }
        this.footing.set(key, out);
        return out;
    }
    roofed(x, y, z) { for (const { p, s } of this.bucket(x + 0.5, y + 0.5)) if (!p.broken && p.kind !== 'ladder' && p.kind !== 'prop' && s.z0 > z + 1.9 && G.planGap(s, x + 0.5, y + 0.5) < 1e-4) return true; return false; }
    topSolid(x, y) { const s = this.surfaces(x, y).at(-1); return s ? s.z : -1; }
    wades(wx, wy, z) { const s = this.surfaces(Math.floor(wx), Math.floor(wy)).find(q => Math.abs(q.z - z) < 0.5); return !!s && !!MATERIALS[this.parts[s.part].material].liquid; }
    get overhead() {
        if (this.build.overhead) return this.build.overhead; const out = [], nodes = this.structure.nodes, high = this.build.base + 2.2, seen = new Set(), frames = new Set(this.build.buildings.filter(b => b.structure).map(b => b.id));
        for (const n of nodes) {
            if (!n?.p.deck || n.p.kind !== 'floor' || n.z0 < high || seen.has(n.id) || !frames.has(n.building)) continue;
            const deck = { id: out.length, building: n.building, parts: new Set(), cells: new Map(), low: Infinity }, queue = [n.id]; seen.add(n.id);
            while (queue.length) {
                const q = nodes[queue.pop()]; deck.parts.add(q.id); deck.low = Math.min(deck.low, q.z0);
                for (let y = Math.floor(q.box[1] - 0.3); y <= q.box[3] + 0.3; y++) for (let x = Math.floor(q.box[0] - 0.3); x <= q.box[2] + 0.3; x++) { const k = `${x},${y}`, c = deck.cells.get(k), core = q.p.solids.some(s => G.planGap(s, x + 0.5, y + 0.5) < 0.05); if (!c) deck.cells.set(k, { low: q.z0, top: q.z1, core }); else { c.low = Math.min(c.low, q.z0); c.top = Math.max(c.top, q.z1); c.core ||= core; } }
                for (const id of q.next) if (!seen.has(id) && nodes[id].p.deck && nodes[id].z0 >= high) { seen.add(id); queue.push(id); }
            }
            out.push(deck);
        }
        return this.build.overhead = out;
    }
    overheadOf(p) {
        if (!this.overhead.length || p.kind === 'ground') return null; const b = this.boxOf(p), z0 = Math.min(...p.solids.map(s => s.z0));
        for (const d of this.overhead) {
            if (d.parts.has(p.id)) return d; if (p.building && p.building !== d.building || p.deck || z0 < d.low - 1.1) continue;
            for (let y = Math.floor(b[1]); y <= b[3]; y++) for (let x = Math.floor(b[0]); x <= b[2]; x++) { const c = d.cells.get(`${x},${y}`); if (c && z0 >= c.low - 1.1) return d; }
        }
        return null;
    }
    overheadAt(x, y, h, building = null) { for (const d of this.overhead) { if (building && building !== d.building) continue; const c = d.cells.get(`${Math.floor(x)},${Math.floor(y)}`); if (c && h >= c.low - 1.1) return d; } return null; }
    decksOver(x, y, z) { return this.overhead.filter(d => { const c = d.cells.get(`${Math.floor(x)},${Math.floor(y)}`); return !!c?.core && c.low > z + 2.2; }); }
    belowFoot(x, y, z, gone) {
        let best = this.datum;
        for (const { p, s } of this.bucket(x, y)) if (p.walk && !p.broken && !gone.has(p.id) && G.planGap(s, x + 0.5, y + 0.5) < 1e-3) { const h = s.topAt(x + 0.5, y + 0.5) - 1; if (h < z - 0.3 && h > best) best = h; }
        return best;
    }
    heightAt(wx, wy, z) {
        let best = z + 1, gap = 1.2;
        for (const { p, s } of this.bucket(wx, wy)) {
            if (!p.walk || p.broken || G.planGap(s, wx, wy) > 1e-3) continue;
            const h = s.topAt(wx, wy), d = Math.abs(h - z - 1);
            if (d < gap) { gap = d; best = h; }
        }
        return best;
    }

    quiet(x, y) {
        const k = y * this.width + x, was = this.calm[k]; if (was) return was === 1;
        const calm = this.buckets[k].every(({ p }) => p.kind === 'ground'); this.calm[k] = calm ? 1 : 2; return calm;
    }
    between(a, b) {
        let calm = true; for (let y = Math.min(a.y, b.y); calm && y <= Math.max(a.y, b.y); y++) for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) if (!this.quiet(x, y)) { calm = false; break; }
        if (calm) return OPEN_GAP;
        const floor = Math.max(a.z, b.z) + 1, ax = a.x + 0.5, ay = a.y + 0.5, bx = b.x + 0.5, by = b.y + 0.5;
        const L = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / L, ny = (bx - ax) / L, near = [], seen = new Set();
        for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) for (const { p, s } of this.bucket(x, y)) {
            if (seen.has(s) || p.broken || !this.stands(p) || p.kind === 'ground' || s.z1 <= floor + 0.3 || s.z0 >= floor + SCALE + 0.9) continue;
            if (p.kind === 'stair' && (p.id === a.part || p.id === b.part || p.step)) continue;
            seen.add(s); near.push({ p, s });
        }
        const read = lines => {
            let low = -Infinity, wall = false, high = -Infinity, shut = false, thing = null, rail = false; const panes = [];
            for (const { p, s } of near) {
                if (!lines.some(k => this.crossesPlan(s, [ax + nx * k, ay + ny * k, 0], [bx + nx * k, by + ny * k]))) continue;
                if (s.z0 >= floor + TALL) { if (s.z0 < floor + SCALE + 0.9) shut = true; continue; }
                if (p.kind === 'window' && s.z1 > floor + CLIMB && s.z0 <= floor + CLIMB && s.z1 - Math.max(s.z0, floor) >= PANE_MIN) { panes.push(p); if (s.z0 > low && s.z0 > floor + 0.3) low = s.z0; continue; }
                if (s.z0 > floor + CLIMB + 0.2) { shut = true; if (s.z0 < floor + CLIMB + 0.9) wall = true; continue; }
                if (s.z1 > floor + CLIMB) { wall = true; if (s.z1 > floor + SCALE || p.kind === 'window') shut = true; else high = Math.max(high, s.z1); }
                else { if (p.kind === 'railing' || p.parapet) rail = true; if (s.z1 > low) { low = s.z1; thing = p; } }
            }
            return { wall, low, glass: panes[0] || null, panes, thing, rail, high: wall && !shut && !panes.length ? high : null, shift: 0 };
        };
        const gap = read([-0.2, 0, 0.2]);
        if (!gap.wall || (a.x !== b.x && a.y !== b.y) || !near.some(n => n.p.kind === 'window')) return gap;
        for (const shift of [0, 0.15, -0.15, 0.3, -0.3, 0.42, -0.42]) { const g = read([shift - 0.15, shift + 0.15]); if (!g.wall && g.glass) return { ...g, shift }; }
        return gap;
    }
    crossesPlan(s, a, b) {
        let t0 = 0, t1 = 1;
        for (const f of s.faces) {
            if (f.kind !== 'side') continue;
            const p = f.pts[0], k = (a[0] - p[0]) * f.n[0] + (a[1] - p[1]) * f.n[1], q = (b[0] - p[0]) * f.n[0] + (b[1] - p[1]) * f.n[1];
            if (k > 0 && q > 0) return false;
            if (k > 0) t0 = Math.max(t0, k / (k - q)); else if (q > 0) t1 = Math.min(t1, k / (k - q));
        }
        return t1 - t0 > 1e-6;
    }
    onFlight(a, b) {
        const f = this.parts[a.part]?.flight; if (!f || a.part === b.part) return true;
        const k = f.yaw * G.DEG, dx = Math.cos(k), dy = Math.sin(k), t = (b.x + 0.5 - f.at[0]) * dx + (b.y + 0.5 - f.at[1]) * dy, v = Math.abs((b.y + 0.5 - f.at[1]) * dx - (b.x + 0.5 - f.at[0]) * dy);
        const own = (a.x + 0.5 - f.at[0]) * dx + (a.y + 0.5 - f.at[1]) * dy; if (!f.cheeks && Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1 && (own < 1 || own > f.run - 1) && Math.abs(a.z - b.z) < 0.6) return true;
        return (t < 0.62 || t > f.run - 0.62) && (Math.abs((b.x - a.x) * dx + (b.y - a.y) * dy) > 0.9 && v < f.width / 2 + 0.6);
    }
    seal(starts) {
        this.sealed = null; const key = s => `${s.x},${s.y},${s.z}`, out = new Map(), back = new Map(), queue = [];
        for (const p of starts) { const s = this.surfaces(p.x, p.y).find(q => Math.abs(q.z - p.z) < 0.3); if (s && !out.has(key(s))) { out.set(key(s), s); queue.push(s); } }
        const roots = [...out.keys()]; while (queue.length) { const c = queue.pop(), k = key(c); for (const n of this.links(c)) { const j = key(n); if (!back.has(j)) back.set(j, []); back.get(j).push(k); if (!out.has(j)) { out.set(j, n); queue.push(n); } } }
        const safe = new Set(roots.slice(0, 1)), todo = roots.slice(0, 1); while (todo.length) for (const k of back.get(todo.pop()) || []) if (!safe.has(k)) { safe.add(k); todo.push(k); }
        const shut = [...out.keys()].filter(k => !safe.has(k) && !roots.includes(k)); if (shut.length) { this.sealed = new Set(shut); this.linkCache.clear(); } return shut;
    }
    links(from) {
        const key = from.x + from.y * this.width;
        let byZ = this.linkCache.get(key); if (!byZ) this.linkCache.set(key, byZ = new Map());
        if (byZ.has(from.z)) return byZ.get(from.z);
        const here = this.surfaces(from.x, from.y).find(s => s.z === from.z), out = [];
        byZ.set(from.z, out);
        if (!here) return out;
        if (here.headroom >= 2 && this.quiet(from.x, from.y) && this.openAround(from, out)) { this.climbs(from, out); return out; }
        const kept = !this.sealed?.has(`${from.x},${from.y},${from.z}`), fits = s => s.headroom >= 2 && (!kept || !this.sealed?.size || !this.sealed.has(`${s.x},${s.y},${s.z}`)), straight = new Set();
        const consider = (dx, dy) => {
            for (const to of this.surfaces(from.x + dx, from.y + dy)) {
                if (!fits(to)) continue;
                const dz = to.z - from.z, up = Math.abs(dz), flat = dx && dy ? 1.414 : 1; if (here.voxel.building === 4 || to.voxel.building === 4) { if (!this.onFlight(here, to) || !this.onFlight(to, here)) continue; }
                const stairs = here.voxel.building === 4 || to.voxel.building === 4, ramp = this.parts[here.part].slope || this.parts[to.part].slope;
                if (dx && dy) {
                    if (up > STEP && !stairs && !ramp) continue;
                    if (!straight.has(`${dx},0`) || !straight.has(`0,${dy}`)) continue;
                }
                if (up > (dz < 0 ? DROP_HARD : DROP_MAX)) continue;
                if (up > STEP && (dz < 0 ? to : here).clear < Math.min(SKY, up + TALL - 0.1)) continue;
                const gap = this.between(here, to), clear = !gap.wall && !gap.glass && gap.low < Math.max(here.z, to.z) + 1 + 0.45;
                const cost = flat * to.info.moveCost;
                if (clear && up <= (stairs || ramp ? 1.1 : STEP)) { out.push({ x: to.x, y: to.y, z: to.z, cost: cost + (dz > 0 ? dz * 0.5 : -dz * 0.15), kind: 'walk' }); if (!dx || !dy) straight.add(`${dx},${dy}`); continue; }
                if (dx && dy) continue;
                const pane = gap.glass ? { glass: gap.glass.id, panes: gap.panes.map(p => p.id), ...(gap.shift ? { shift: [r3(-dy * gap.shift), r3(dx * gap.shift)] } : {}) } : {};
                if (gap.wall) { if (gap.high !== null && up <= STEP) out.push({ x: to.x, y: to.y, z: to.z, cost: 3.6, kind: 'vault', rise: r3(gap.high - from.z - 1) }); continue; }
                const rise = r3(Math.max(0, gap.low - from.z - 1)), over = Math.max(gap.low, to.z + 1) - (from.z + 1), fall = Math.max(gap.low, from.z + 1) - (to.z + 1);
                if (over <= CLIMB && (fall <= CLIMB || dz >= -CLIMB)) out.push({ x: to.x, y: to.y, z: to.z, cost: 2.4 + Math.max(0, dz) * 0.5, kind: 'vault', rise, last: gap.rail && up > STEP ? RAIL_LAST : gap.glass ? 1.5 : 0.6, ...pane });
                else if (dz < -CLIMB && over <= CLIMB) out.push({ x: to.x, y: to.y, z: to.z, cost: (gap.glass ? 3.4 : 3) + hardship(-dz), kind: 'jump', last: gap.rail ? RAIL_LAST : 3, ...hurt(-dz), ...pane });
            }
        };
        for (const [dx, dy] of CARDINAL) consider(dx, dy);
        for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) consider(dx, dy);
        for (const [dx, dy] of CARDINAL) {
            const near = this.surfaces(from.x + dx, from.y + dy);
            if (near.some(s => Math.abs(s.z - from.z) <= CLIMB)) continue;
            const far = this.surfaces(from.x + 2 * dx, from.y + 2 * dy).filter(fits), to = far.find(s => Math.abs(s.z - from.z) <= STEP);
            if (!to) {
                const low = far.filter(s => s.z < from.z - STEP && s.z >= from.z - DROP_HARD && s.clear >= Math.min(SKY, from.z - s.z + TALL - 0.1)).at(-1); if (!low || near.some(s => fits(s) && s.z > low.z + STEP && s.z < from.z + CLIMB)) continue; const gap = this.between(here, low), fall = r3(from.z - low.z);
                if (gap.glass && !gap.wall && gap.low - (from.z + 1) <= CLIMB) out.push({ x: low.x, y: low.y, z: low.z, cost: 3.8 + hardship(fall), kind: fall > CLIMB ? 'jump' : 'vault', rise: r3(Math.max(0, gap.low - from.z - 1)), ...hurt(fall), glass: gap.glass.id, panes: gap.panes.map(p => p.id), ...(gap.shift ? { shift: [r3(-dy * gap.shift), r3(dx * gap.shift)] } : {}) });
                continue;
            }
            const gap = this.between(here, to);
            if (!gap.wall && (gap.low > -Infinity || gap.glass) && gap.low - (from.z + 1) <= CLIMB) out.push({ x: to.x, y: to.y, z: to.z, cost: 2.8, kind: 'vault', rise: r3(Math.max(0, gap.low - from.z - 1)), ...(gap.glass ? { glass: gap.glass.id, panes: gap.panes.map(p => p.id) } : {}) });
            else if (gap.high !== null && gap.wall) out.push({ x: to.x, y: to.y, z: to.z, cost: 4, kind: 'vault', rise: r3(gap.high - from.z - 1) });
        }
        for (const [dx, dy] of CARDINAL) {
            if (out.some(l => Math.sign(l.x - from.x) === dx && Math.sign(l.y - from.y) === dy && (!dx || l.y === from.y) && (!dy || l.x === from.x))) continue;
            const mid = [1, 2].map(k => this.surfaces(from.x + k * dx, from.y + k * dy)); if (mid.some(l => l.some(s => s.headroom >= 2 && Math.abs(s.z - from.z) <= STEP) || !l.some(s => s.z > from.z - STEP && s.z <= from.z + CLIMB) && !this.filled(from.x, from.y, dx, dy, from.z))) continue;
            const to = this.surfaces(from.x + 3 * dx, from.y + 3 * dy).filter(fits).find(s => Math.abs(s.z - from.z) <= STEP); if (!to) continue; const gap = this.between(here, to);
            if (!gap.wall && !gap.glass && gap.low > -Infinity && gap.thing?.kind === 'prop' && gap.low - (from.z + 1) <= CLIMB) out.push({ x: to.x, y: to.y, z: to.z, cost: 3.6, kind: 'vault', last: 0.6, rise: r3(Math.max(0, gap.low - from.z - 1)) });
        }
        if (!kept) for (const [dx, dy] of CARDINAL) for (const k of [1, 2]) for (const s of this.surfaces(from.x + dx * k, from.y + dy * k)) if (s.headroom >= 2 && s.z > from.z && s.z - from.z <= DROP_MAX && !this.sealed.has(`${s.x},${s.y},${s.z}`) && !out.some(l => l.x === s.x && l.y === s.y && l.z === s.z)) out.push({ x: s.x, y: s.y, z: s.z, cost: 4 + s.z - from.z, kind: 'vault', rise: r3(s.z - from.z) });
        this.climbs(from, out); return out;
    }
    filled(x, y, dx, dy, z) { return [1, 2].every(k => this.bucket(x + dx * k, y + dy * k).some(({ p, s }) => !p.broken && p.kind === 'prop' && s.z0 < z + 1.4 && s.z1 > z + 1)); }
    climbs(from, out) { for (const { foot: a, head: b } of this.ladders()) if (a && b) { const cost = 1.5 + Math.abs(b.z - a.z); if (a.x === from.x && a.y === from.y && a.z === from.z) out.push({ x: b.x, y: b.y, z: b.z, cost, kind: 'climb' }); if (b.x === from.x && b.y === from.y && b.z === from.z) out.push({ x: a.x, y: a.y, z: a.z, cost, kind: 'climb' }); } }
    openAround({ x, y, z }, out) {
        for (const [dx, dy] of ROUND) { const s = this.surfaces(x + dx, y + dy); if (s.length !== 1 || s[0].z !== z || s[0].headroom < 2 || !this.quiet(x + dx, y + dy)) return false; }
        for (const [dx, dy] of ROUND) { const s = this.surfaces(x + dx, y + dy)[0]; out.push({ x: s.x, y: s.y, z, cost: (dx && dy ? 1.414 : 1) * s.info.moveCost, kind: 'walk' }); } return true;
    }
    ladders() {
        if (this.ladderStamp === this.version && this.ladderList) return this.ladderList;
        this.ladderStamp = this.version;
        const nearest = (p, h, d) => {
            let best = null;
            for (let y = Math.floor(p[1]) - 1; y <= Math.floor(p[1]) + 1; y++) for (let x = Math.floor(p[0]) - 1; x <= Math.floor(p[0]) + 1; x++) for (const s of this.surfaces(x, y)) {
                if (s.headroom < 2 || Math.abs(s.z + 1 - h) > 0.7) continue;
                const v = [x + 0.5 - p[0], y + 0.5 - p[1]], side = v[0] * d[0] + v[1] * d[1];
                if (side < -0.15) continue;
                const score = Math.hypot(v[0] - d[0] * 0.6, v[1] - d[1] * 0.6);
                if (!best || score < best.score) best = { score, x, y, z: s.z };
            }
            return best;
        };
        this.ladderList = this.parts.filter(p => p.kind === 'ladder' && !p.broken).map(p => {
            const { at, yaw, h0, h1 } = p.ladder, d = G.rotatePt([1, 0], yaw * G.DEG);
            return { part: p.id, foot: nearest(at, h0, [-d[0], -d[1]]), head: nearest(at, h1, d) };
        });
        return this.ladderList;
    }
    link(a, b) { return this.links(a).find(l => l.x === b.x && l.y === b.y && l.z === b.z) || null; }
    stepKind(a, b) { return this.link(a, b)?.kind || (Math.abs(b.z - a.z) >= 1.3 ? 'jump' : 'walk'); }
    breakPanes(a, b) { let n = 0; for (const id of this.link(a, b)?.panes || []) { const p = this.parts[id]; if (!p.broken) { this.breakPart(p); n++; } } return n; }

    shelter(x, y, h, dir, rise = 0) {
        const l = Math.hypot(dir[0], dir[1]) || 1, u = [dir[0] / l, dir[1] / l], side = [-u[1], u[0]], slope = rise / l;
        let hits = 0;
        for (const k of [-0.34, -0.17, 0, 0.17, 0.34]) {
            const o = [x + 0.5 + side[0] * k, y + 0.5 + side[1] * k, h], v = [u[0], u[1], slope], n = Math.hypot(...v), d = v.map(c => c / n), max = 1.15 * n;
            let hit = false;
            const stamp = ++rays;
            this.walk(o, d, max, list => {
                if (hit) return;
                for (const { p, s } of list) {
                    if (s.stamp === stamp) continue; s.stamp = stamp;
                    if (p.kind === 'ground' || p.kind === 'ladder' || coverWeight(MATERIALS[p.material]) < 1) continue;
                    if (G.raySolid(s, o, d, max)) { hit = true; return; }
                }
            });
            if (hit) hits++;
        }
        return hits / 5;
    }
    coverToward(x, y, z, d, travel, elevated) {
        const dir = travel ? [-travel[0], -travel[1]] : [d.dx, d.dy], rise = travel ? -(travel[2] || 0) : 0;
        const low = this.shelter(x, y, z + 1 + LOW_BAND, dir, rise), high = this.shelter(x, y, z + 1 + HIGH_BAND, dir, rise);
        if (low >= 0.8 && high >= 0.8) return 2;
        if (elevated) return high >= 0.4 ? 1 : 0;
        return low >= 0.4 || high >= 0.4 ? 1 : 0;
    }
    softToward(x, y, z, dir, energy) {
        let any = false;
        for (const h of [LOW_BAND, HIGH_BAND]) {
            const o = { x: x + 0.5, y: y + 0.5, h: z + 1 + h }, l = Math.hypot(dir[0], dir[1]) || 1;
            const r = this.castRay(o, { x: o.x + dir[0] / l * 1.15, y: o.y + dir[1] / l * 1.15, h: o.h }, { blocks: (w, a, b, c) => coverWeight(MATERIALS[w.get(a, b, c)]) >= 1, skipStart: false });
            if (!r.hit) continue;
            any = true;
            if (!(MATERIALS[r.part.material].resistance < energy)) return false;
        }
        return any;
    }

    blastCells(b) {
        const out = [], seen = new Set();
        this.eachBucket([b.x - b.radius, b.y - b.radius, b.x + b.radius, b.y + b.radius], list => { for (const { p } of list) seen.add(p); });
        for (const p of seen) {
            if (p.kind === 'ground') continue;
            let best = null;
            for (const s of p.solids) {
                const c = nearestInside(s, b), d = Math.hypot(c[0] - b.x, c[1] - b.y, c[2] - b.h);
                if (!best || d < best[3]) best = [c[0] - 0.5, c[1] - 0.5, c[2] - 0.5, d, p];
            }
            if (best[3] <= b.radius) out.push(best);
        }
        return out;
    }
    get structure() { return this.build.structure ||= new Structure(this.build.parts, p => this.boxOf(p)); }
    unheld(extra = null) { return this.structure.unheld(id => this.parts[id].broken || !!extra?.has(id), new Set([...this.shaken, ...[...extra || []].map(id => this.parts[id].building)])); }
    settle() {
        const down = [], fallen = [];
        for (let round = 0; round < 6; round++) {
            const ids = this.unheld(), late = this.parts.slice(this.structure.nodes.length).filter(p => !p.broken && p.kind !== 'ground' && !this.rests(p)); if (!ids.length && !late.length) break;
            for (const p of late) this.breakPart(p);
            const pieces = ids.map(id => this.parts[id]).map(p => ({ p, box: this.boxOf(p), from: Math.min(...p.solids.map(s => s.z0)) }));
            for (const { p } of pieces) this.breakPart(p);
            const load = new Map();
            for (const f of pieces) {
                const x = Math.floor((f.box[0] + f.box[2]) / 2), y = Math.floor((f.box[1] + f.box[3]) / 2), s = this.surfaces(x, y).filter(q => q.z + 1 < f.from).at(-1);
                down.push(f); fallen.push({ x, y, from: r3(f.from), to: r3((s?.z ?? this.datum) + 1), material: MATERIALS[f.p.material].key, kind: f.p.kind, look: f.p.look, skin: f.p.skin || null, box: f.box.map(r3), part: f.p.id });
                if (s && (f.p.kind === 'floor' || f.p.kind === 'roof' || f.p.kind === 'wall')) load.set(s.part, (load.get(s.part) || 0) + 1);
            }
            for (const [id, n] of load) { const q = this.parts[id]; if (q.kind !== 'floor' || q.broken || !(this.structure.nodes[id]?.limit < Infinity)) continue; q.hp = Math.max(0, q.hp - 2 * n); if (!q.hp) this.breakPart(q); else this.notify(q, 'damaged'); }
        }
        this.shaken.clear();
        return { fallen, removed: down.length };
    }
    rests(p) {
        const z0 = Math.min(...p.solids.map(s => s.z0)), b = this.boxOf(p); let ok = false;
        this.eachBucket(b, list => { for (const { p: q, s } of list) if (q !== p && !q.broken && Math.abs(s.z1 - z0) < 0.45 && s.z0 < z0 - 0.02) ok = true; });
        return ok;
    }
    leaveRubble(fallen, busy = () => false) {
        const out = [], heavy = fallen.filter(f => f.kind === 'floor' || f.kind === 'roof' || f.kind === 'wall').sort((a, b) => a.y - b.y || a.x - b.x || a.from - b.from), most = Math.min(9, Math.ceil(heavy.length / 3));
        for (let i = 0; i < heavy.length && out.length < most; i++) {
            const f = heavy[(i * 7) % heavy.length], x = f.x, y = f.y;
            const s = this.surfaces(x, y).find(q => Math.abs(q.z + 1 - f.to) < 0.05 && q.headroom >= 2);
            if (!s || busy(s) || out.some(o => Math.hypot(o.x - x, o.y - y) < 1.9) || !this.openFloor(x, y, s.z)) continue;
            const p = this.placePart(rubblePart(x + 0.5, y + 0.5, s.z + 1, (x * 57 + y * 113) % 360, this.parts[s.part].building, this.parts[s.part].level));
            out.push({ x, y, z: s.z, part: p.id });
        }
        return out;
    }
    openFloor(x, y, z) {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            if (this.doorAt.get(`${x + dx},${y + dy}`)?.some(d => !d.p.broken && Math.abs(d.z - z) < 0.6)) return false;
            if (this.surfaces(x + dx, y + dy).some(q => q.voxel.building === 4 && Math.abs(q.z - z) < 1.6)) return false;
        }
        return !this.ladders().some(l => [l.foot, l.head].some(e => e && Math.abs(e.z - z) < 0.6 && Math.hypot(e.x - x, e.y - y) < 1.6));
    }

    findRooms() {
        this.roomCells = new Map(); this.roomList = [];
        for (const b of this.build.buildings) for (let l = 0; l < b.levels; l++) {
            const z = b.floors[l] - 1, inside = new Map();
            for (let y = Math.max(0, Math.floor(b.box[1])); y <= Math.min(this.depth - 1, Math.ceil(b.box[3])); y++) for (let x = Math.max(0, Math.floor(b.box[0])); x <= Math.min(this.width - 1, Math.ceil(b.box[2])); x++) {
                const s = this.surfaces(x, y).find(q => Math.abs(q.z - z) < 0.3 && q.headroom < 8 && this.parts[q.part].building === b.id && this.parts[q.part].kind === 'floor' && !this.parts[q.part].deck);
                if (s && !(this.doorish[y * this.width + x] && this.doorAt.get(`${x},${y}`)?.some(d => Math.abs(d.z - s.z) < 0.5))) inside.set(`${x},${y}`, s);
            }
            const left = new Set(inside.keys());
            while (left.size) {
                const first = left.values().next().value, cells = [], queue = [first]; left.delete(first);
                while (queue.length) {
                    const s = inside.get(queue.pop()); cells.push([s.x, s.y]);
                    for (const n of this.links(s)) { const k = `${n.x},${n.y}`; if (n.kind === 'walk' && left.has(k) && Math.abs(n.z - s.z) < 0.2) { left.delete(k); queue.push(k); } }
                }
                if (cells.length < 3) continue;
                const id = this.roomList.length;
                this.roomList.push({ id, buildingId: b.id, floorZ: r3(z), level: l, cells, role: 'room' });
                for (const [x, y] of cells) { const k = `${x},${y}`; this.roomCells.set(k, [...(this.roomCells.get(k) || []), { id, z }]); }
            }
        }
    }
    roomAt(x, y, z) { const r = this.roomCells.get(`${Math.floor(x)},${Math.floor(y)}`)?.find(c => z >= c.z - 0.3 && z < c.z + 3); return r ? r.id : -1; }

    clone() { const c = new BuildWorld(this.build, this.pristine() ? this : null); c.copyMarks?.(this); return c; }
    pristine() { return !this.touched && this.parts.length === this.build.parts.length; }
    healthHash() {
        let h = 0x811c9dc5;
        for (const p of this.parts) { h ^= p.hp + p.material * 131 + (p.broken ? 7919 : 0); h = Math.imul(h, 0x01000193); }
        return h;
    }
    hash() { return (this.healthHash() >>> 0).toString(16).padStart(8, '0'); }
}

const EMPTY = [];
function nearestInside(s, b) {
    const cx = (s.box[0] + s.box[2]) / 2, cy = (s.box[1] + s.box[3]) / 2, h = Math.max(s.z0 + 0.03, Math.min(s.z1 - 0.03, b.h));
    if (G.planGap(s, b.x, b.y) < 0) return [b.x, b.y, h];
    let best = null;
    for (let i = 0; i < s.ring.length; i++) {
        const a = s.ring[i], c = s.ring[(i + 1) % s.ring.length], L2 = (c[0] - a[0]) ** 2 + (c[1] - a[1]) ** 2;
        const t = Math.max(0, Math.min(1, ((b.x - a[0]) * (c[0] - a[0]) + (b.y - a[1]) * (c[1] - a[1])) / (L2 || 1))), p = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t], d = Math.hypot(p[0] - b.x, p[1] - b.y);
        if (!best || d < best.d) best = { d, p };
    }
    const k = Math.min(1, 0.03 / (Math.hypot(cx - best.p[0], cy - best.p[1]) || 1));
    return [best.p[0] + (cx - best.p[0]) * k, best.p[1] + (cy - best.p[1]) * k, h];
}
export { compileMap };
