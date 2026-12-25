import { MATERIALS, MAT, AIR, coverWeight } from '../voxel/Materials.js';
import { CoordinateWorld } from './CoordinateWorld.js';
import { compileMap } from './Compile.js';
import { PROPS } from './Catalogue.js';
import * as G from './Geometry.js';
import { Structure } from './Structure.js';
import { rubblePart } from './Ruin.js';

export const STEP = 0.55;
export const CLIMB = 1.25;
export const DROP_MAX = 4.3;
export const BODY = 0.26, TALL = 1.75;
const LOW_BAND = 0.55, HIGH_BAND = 1.4;
const r3 = v => Math.round(v * 1000) / 1000;
const CARDINAL = [[1, 0], [-1, 0], [0, 1], [0, -1]];

let rays = 0;
export class BuildWorld extends CoordinateWorld {
    constructor(compiled) {
        super(compiled.width, compiled.depth, compiled.height);
        this.build = compiled;
        this.datum = compiled.base - 1;
        this.supportGroups = [];
        this.parts = compiled.parts.map(p => ({ ...p, broken: !!p.broken }));
        this.buckets = Array.from({ length: this.width * this.depth }, () => []);
        this.doorAt = new Map();
        this.footing = new Map(); this.linkCache = new Map(); this.shaken = new Set();
        this.partListeners = new Set();
        for (const p of this.parts) if (!p.broken) this.insert(p);
        this.findRooms();
    }

    insert(p) {
        p.seen = 0;
        p.solids.forEach(s => this.eachBucket(s.box, list => list.push({ p, s })));
        if (p.kind === 'door') for (const [x, y, z] of p.tiles) this.doorAt.set(`${x},${y}`, [...(this.doorAt.get(`${x},${y}`) || []), { p, z }]);
    }
    eachBucket([x0, y0, x1, y1], fn) {
        const W = this.width, D = this.depth;
        for (let y = Math.max(0, Math.floor(y0 - 1e-6)); y <= Math.min(D - 1, Math.floor(y1 + 1e-6)); y++)
            for (let x = Math.max(0, Math.floor(x0 - 1e-6)); x <= Math.min(W - 1, Math.floor(x1 + 1e-6)); x++) fn(this.buckets[y * W + x], x, y);
    }
    bucket(x, y) { return x >= 0 && y >= 0 && x < this.width && y < this.depth ? this.buckets[Math.floor(y) * this.width + Math.floor(x)] : EMPTY; }
    boxOf(p) { return p.box ||= p.solids.reduce((b, s) => [Math.min(b[0], s.box[0]), Math.min(b[1], s.box[1]), Math.max(b[2], s.box[2]), Math.max(b[3], s.box[3])], [Infinity, Infinity, -Infinity, -Infinity]); }
    partAtPoint(x, y, h) {
        for (const { p, s } of this.bucket(x, y)) if (!p.broken && h >= s.z0 - 1e-6 && h <= s.z1 + 1e-6 && G.insideSolid(s, x, y, h, 1e-6)) return p;
        return null;
    }
    partAt(x, y, z) {
        const probe = this.probe;
        if (probe && probe.x === x && probe.y === y && probe.z === z) return probe.p;
        const door = this.doorAt.get(`${x},${y}`);
        if (door) for (const d of door) if (!d.p.broken && z > d.z + 0.5 && z < d.z + 2.5) return d.p;
        return this.partAtPoint(x + 0.5, y + 0.5, z + 0.5) || this.partAtPoint(x + 0.5, y + 0.5, z + 0.95);
    }
    get(x, y, z) { return z < 0 ? MAT.bedrock : this.partAt(x, y, z)?.material ?? AIR; }
    matAt(i) { const WD = this.width * this.depth, z = Math.floor(i / WD), r = i - z * WD, y = Math.floor(r / this.width); return this.get(r - y * this.width, y, z); }
    index(x, y, z) { return (Math.floor(z) * this.depth + Math.floor(y)) * this.width + Math.floor(x); }
    hpAt(x, y, z) { const p = this.partAt(x, y, z); return !p ? 0 : p.hp >= 0xffff ? Infinity : p.hp; }
    maxHpAt(x, y, z) { return this.partAt(x, y, z)?.maxHp ?? 0; }
    setHp(x, y, z, hp) { const p = this.partAt(x, y, z); if (p) { p.hp = Math.max(0, hp); this.notify(p, 'damaged'); } }

    handle(p) { const b = this.boxOf(p), z0 = Math.min(...p.solids.map(s => s.z0)), z1 = Math.max(...p.solids.map(s => s.z1)); return [r3((b[0] + b[2]) / 2 - 0.5), r3((b[1] + b[3]) / 2 - 0.5), r3((z0 + z1) / 2 - 0.5)]; }
    notify(p, what) { this.version++; for (const l of this.partListeners) l(p, what); }
    refresh(p) {
        const b = this.boxOf(p);
        for (let y = Math.floor(b[1]) - 2; y <= Math.ceil(b[3]) + 1; y++) for (let x = Math.floor(b[0]) - 2; x <= Math.ceil(b[2]) + 1; x++) { this.footing.delete(x + y * this.width); this.linkCache.delete(x + y * this.width); }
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
    deckOver(x, y, z) {
        const cx = x + 0.5, cy = y + 0.5, over = this.bucket(x, y).filter(({ p, s }) => p.kind === 'floor' && p.deck && !p.broken && s.z0 > z + 2.2 && G.planGap(s, cx, cy) < 1e-4).sort((a, b) => a.s.z0 - b.s.z0)[0]?.p;
        if (!over || !this.build.buildings.find(b => b.id === over.building)?.structure) return null;
        const nodes = this.structure.nodes, seen = new Set([over.id]), queue = [over.id], box = [...this.boxOf(over)]; let h = Infinity;
        while (queue.length) {
            const n = nodes[queue.pop()], b = n.box; h = Math.min(h, n.z0); box[0] = Math.min(box[0], b[0]); box[1] = Math.min(box[1], b[1]); box[2] = Math.max(box[2], b[2]); box[3] = Math.max(box[3], b[3]);
            for (const id of n.next) if (!seen.has(id) && nodes[id].p.deck && nodes[id].z0 > z + 2.2) { seen.add(id); queue.push(id); }
        }
        return { box: [box[0] - 0.4, box[1] - 0.4, box[2] + 0.4, box[3] + 0.4], h: h - 0.02 };
    }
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

    between(a, b) {
        const ha = a.z + 1, hb = b.z + 1, floor = Math.max(ha, hb), ax = a.x + 0.5, ay = a.y + 0.5, bx = b.x + 0.5, by = b.y + 0.5;
        const L = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / L * 0.2, ny = (bx - ax) / L * 0.2;
        let low = -Infinity, wall = false, glass = null, thing = null;
        const seen = new Set();
        for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) for (const { p, s } of this.bucket(x, y)) {
            if (seen.has(s) || p.broken || !this.stands(p) || p.kind === 'ground' || s.z1 <= floor + 0.3 || s.z0 >= floor + TALL) continue;
            if (p.kind === 'stair' && (p.id === a.part || p.id === b.part || p.step)) continue;
            seen.add(s);
            const crosses = [-1, 0, 1].some(k => { const o = [ax + nx * k, ay + ny * k, 0]; return this.crossesPlan(s, o, [bx + nx * k, by + ny * k]); });
            if (!crosses) continue;
            if (p.kind === 'window' && s.z0 > floor + 0.3) { glass = p; continue; }
            if (s.z0 > floor + CLIMB + 0.2) { if (s.z0 < floor + CLIMB + 0.9) wall = true; continue; }
            if (s.z1 > floor + CLIMB) wall = true;
            else if (s.z1 > low) { low = s.z1; thing = p; }
        }
        return { wall, low, glass, thing };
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
    links(from) {
        const key = from.x + from.y * this.width;
        let byZ = this.linkCache.get(key); if (!byZ) this.linkCache.set(key, byZ = new Map());
        if (byZ.has(from.z)) return byZ.get(from.z);
        const here = this.surfaces(from.x, from.y).find(s => s.z === from.z), out = [];
        byZ.set(from.z, out);
        if (!here) return out;
        const fits = s => s.headroom >= 2, straight = new Set();
        const consider = (dx, dy) => {
            for (const to of this.surfaces(from.x + dx, from.y + dy)) {
                if (!fits(to)) continue;
                const dz = to.z - from.z, up = Math.abs(dz), flat = dx && dy ? 1.414 : 1;
                const stairs = here.voxel.building === 4 || to.voxel.building === 4, ramp = this.parts[here.part].slope || this.parts[to.part].slope;
                if (dx && dy) {
                    if (up > STEP && !stairs && !ramp) continue;
                    if (!straight.has(`${dx},0`) || !straight.has(`0,${dy}`)) continue;
                }
                if (up > DROP_MAX) continue;
                if (up > STEP && (dz < 0 ? to : here).clear < up + TALL - 0.1) continue;
                const gap = this.between(here, to), clear = !gap.wall && !gap.glass && gap.low < Math.max(here.z, to.z) + 1 + 0.45;
                const cost = flat * to.info.moveCost;
                if (clear && up <= (stairs || ramp ? 1.1 : STEP)) { out.push({ x: to.x, y: to.y, z: to.z, cost: cost + (dz > 0 ? dz * 0.5 : -dz * 0.15), kind: 'walk' }); if (!dx || !dy) straight.add(`${dx},${dy}`); continue; }
                if (dx && dy || gap.wall) continue;
                const over = Math.max(gap.low, to.z + 1) - (from.z + 1), fall = Math.max(gap.low, from.z + 1) - (to.z + 1);
                if (over <= CLIMB && fall <= CLIMB) out.push({ x: to.x, y: to.y, z: to.z, cost: 2.4 + Math.max(0, dz) * 0.5, kind: 'vault', ...(gap.glass ? { glass: gap.glass.id } : {}) });
                else if (dz < -CLIMB && over <= CLIMB && !gap.glass) out.push({ x: to.x, y: to.y, z: to.z, cost: 3, kind: 'jump' });
            }
        };
        for (const [dx, dy] of CARDINAL) consider(dx, dy);
        for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) consider(dx, dy);
        for (const [dx, dy] of CARDINAL) {
            const near = this.surfaces(from.x + dx, from.y + dy);
            if (near.some(s => Math.abs(s.z - from.z) <= CLIMB)) continue;
            const to = this.surfaces(from.x + 2 * dx, from.y + 2 * dy).find(s => fits(s) && Math.abs(s.z - from.z) <= STEP);
            if (!to) continue;
            const gap = this.between(here, to);
            if (!gap.wall && gap.low > -Infinity && gap.low - (from.z + 1) <= CLIMB) out.push({ x: to.x, y: to.y, z: to.z, cost: 2.8, kind: 'vault', ...(gap.glass ? { glass: gap.glass.id } : {}) });
        }
        for (const l of this.ladders()) for (const [a, b] of [[l.foot, l.head], [l.head, l.foot]]) if (a && b && a.x === from.x && a.y === from.y && a.z === from.z) out.push({ x: b.x, y: b.y, z: b.z, cost: 1.5 + Math.abs(b.z - a.z), kind: 'climb' });
        return out;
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
    breakPanes(a, b) { const l = this.link(a, b), p = l?.glass != null ? this.parts[l.glass] : null; if (p && !p.broken) { this.breakPart(p); return 1; } return 0; }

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
                if (s && !this.doorAt.get(`${x},${y}`)?.some(d => Math.abs(d.z - s.z) < 0.5)) inside.set(`${x},${y}`, s);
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

    clone() { const c = new BuildWorld(this.build); c.copyMarks?.(this); return c; }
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
