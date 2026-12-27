import { LIQUIDS, STRIKES, WEATHERS } from '../content/hazards.js';
import { createRng, hashString } from '../util/Rng.js';
import { MATERIALS } from '../voxel/Materials.js';
import { STRIKE_TOLL, TOLL_SHARE, WEATHER_TOLL, tollLevel } from '../content/toll.js';
import { explodeVoxels, isProtectedFloor } from '../voxel/Destruction.js';
import { alive, hasStatus } from './Units.js';

const OPEN = 7.9;
export class Hazards {
    constructor(battle, plan = null) {
        this.b = battle; this.on = !!battle.store.build;
        this.weatherId = this.on && plan?.weather && WEATHERS[plan.weather] ? plan.weather : null; this.weather = WEATHERS[this.weatherId] || null;
        const own = this.on && plan?.strikes && STRIKES[plan.strikes] ? plan.strikes : null;
        this.kinds = [...new Set([own, this.weather?.strikes].filter(Boolean))]; this.lane = plan?.lane || null;
        this.toll = TOLL_SHARE[tollLevel(plan?.toll)]; this.pending = []; this.exposed = {}; this.vines = null; if (this.on && plan?.vines?.length) this.sow(plan.vines);
    }
    ground(x, y, z) { return this.b.store.surfaces(x, y).filter(s => s.headroom >= 1.4 && Math.abs(s.z - z) < 1.3).sort((p, q) => Math.abs(p.z - z) - Math.abs(q.z - z))[0] || null; }
    sow(seeds) { this.vines = new Map(); this.sprouts = []; this.angry = false; for (const [x, y, h, r] of seeds) { const z = this.b.store.build.base + h - 1; for (let v = -Math.ceil(r); v <= r; v++) for (let u = -Math.ceil(r); u <= r; u++) { if (Math.hypot(u, v) > r - ((x + u) * 7 + (y + v) * 13) % 5 * 0.24) continue; const s = this.ground(x + u, y + v, z); if (s && !this.liquidAt(x + u, y + v, s.z)) this.vines.set(`${x + u},${y + v}`, { x: x + u, y: y + v, z: s.z }); } } }
    get reader() { return this.vines ? this.b.objective?.item?.carrier || null : null; }
    vineAt(x, y, z) { const v = this.vines?.get(`${x},${y}`); return !!v && Math.abs(v.z - z) < 0.6; }
    creep() {
        const b = this.b, burnt = []; for (const [k, v] of this.vines) if (b.field.surfaceAt(v.x, v.y, v.z) === 'burning' || b.field.isBurning(v.x, v.y, v.z)) { burnt.push(v); this.vines.delete(k); }
        if (b.objective?.item?.secured) return; for (const u of b.units) if (alive(u) && !u.drone && u.side === 'player' && u.id !== this.reader && this.vineAt(u.x, u.y, u.z)) { b.dealDamage(u, 'legs', 2, { pierce: 99, source: 'vines' }); if (alive(u)) b.giveStatus(u, 'staggered', 1); }
        const squad = b.units.filter(u => alive(u) && u.side === 'player' && !u.drone), edge = new Map(), rng = this.rng('vines'), n = this.angry || burnt.length ? 4 : 2; if (!squad.length) return;
        for (const v of this.vines.values()) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = v.x + i, y = v.y + j, k = `${x},${y}`; if (this.vines.has(k) || edge.has(k)) continue; const s = this.ground(x, y, v.z); if (s && !this.liquidAt(x, y, s.z)) edge.set(k, { x, y, z: s.z, d: Math.min(...squad.map(u => Math.hypot(u.x - x, u.y - y))) + rng.next() * 6 }); }
        const grown = [...edge.values()].sort((p, q) => p.d - q.d || p.x - q.x || p.y - q.y).slice(0, n).map(({ x, y, z }) => ({ x, y, z })); for (const q of grown) this.vines.set(`${q.x},${q.y}`, q); this.angry = false;
        b.emit({ t: 'vines', grown, burnt });
    }
    get sight() { const w = this.weather; return !w ? 0 : w.gust && this.b.round % 2 === 0 ? w.gust : w.sight || 0; }
    get noise() { return this.weather?.noise ?? 1; }
    get spread() { return this.weather?.spread || 0; }
    get lingers() { return !!this.weather?.lingers && this.b.round % 2 === 0; }
    get douses() { return !!this.weather?.douse; }
    under(x, y, z) { return this.b.store.surfaces(x, y).find(s => Math.abs(s.z - z) < 0.3) || null; }
    open(x, y, z) { const s = this.under(x, y, z); return !!s && (s.clear ?? 0) >= OPEN; }
    liquidAt(x, y, z) { if (!this.on) return null; const s = this.under(x, y, z), id = s && MATERIALS[this.b.store.parts[s.part]?.material]?.key; return LIQUIDS[id] ? id : null; }
    markAt(x, y, z) { return this.pending.find(p => p.cells.some(c => c.x === x && c.y === y && Math.abs(c.z - z) < 1.4)) || null; }
    danger(n) {
        if (!this.on) return 0;
        const q = this.liquidAt(n.x, n.y, n.z), w = this.weather; let r = q ? LIQUIDS[q].risk : 0;
        if (this.pending.length && this.markAt(n.x, n.y, n.z)) r += 45;
        if (this.vines?.size && this.vineAt(n.x, n.y, n.z)) r += 14;
        if (w && (w.shred || w.stress || w.status) && this.open(n.x, n.y, n.z)) r += 4;
        return r;
    }
    about(x, y, z) {
        const out = [], q = this.liquidAt(x, y, z), m = this.markAt(x, y, z);
        if (m) out.push({ kind: 'strike', name: STRIKES[m.kind].name, text: `${STRIKES[m.kind].warn} at the end of round ${m.lands}.` });
        if (this.vineAt(x, y, z)) out.push({ kind: 'liquid', name: 'Vines', text: 'Whoever ends the round here is hurt and held. They do not touch the person who carries the book. They burn.' });
        if (q) out.push({ kind: 'liquid', name: LIQUIDS[q].name, text: LIQUIDS[q].text });
        return out;
    }

    soak(u, why) {
        const id = this.liquidAt(u.x, u.y, u.z); if (!id || u.drone) return;
        const L = LIQUIDS[id], b = this.b;
        if (why === 'stay' && L.heal && u.hp < u.maxHp) { const n = Math.min(L.heal, u.maxHp - u.hp); u.hp += n; u.parts.torso.hp = Math.min(u.parts.torso.max, u.parts.torso.hp + n); b.emit({ t: 'heal', unitId: u.id, amount: n, source: id }); }
        if (L.damage) b.dealDamage(u, 'legs', L.damage, { pierce: 99, shred: L.shred || 0, source: id });
        if (alive(u) && L.status) b.giveStatus(u, ...L.status);
        if (alive(u) && L.stress) b.addStress(u, L.stress, 'red water');
        if (alive(u) && L.fuel && hasStatus(u, 'burning')) this.sparkOil([{ x: u.x, y: u.y, z: u.z }]);
    }
    step(u) { if (this.on) this.soak(u, 'enter'); }
    turnStart(u) { if (this.on && alive(u)) this.soak(u, 'stay'); }

    roundEnd() {
        if (!this.on) return;
        this.land(); this.exposure(); this.erode(); if (this.vines) this.creep(); this.plan();
    }
    exposure() {
        const w = this.weather, b = this.b; if (!w) return;
        for (const u of b.units.filter(alive)) {
            const out = !u.drone && this.open(u.x, u.y, u.z); this.exposed[u.id] = out ? (this.exposed[u.id] || 0) + 1 : 0;
            if (!out || w.slow && this.exposed[u.id] < 2) continue;
            if (w.shred) { let hit = false; for (const p of Object.values(u.parts)) if (p.armor > 0) { p.armor = Math.max(0, p.armor - w.shred); hit = true; } if (hit) b.emit({ t: 'corrode', unitId: u.id, amount: w.shred }); }
            if (w.stress) b.addStress(u, w.stress, 'red rain');
            if (w.status) b.giveStatus(u, ...w.status);
        }
        if (w.ignite) {
            const rng = this.rng('embers'), dry = b.store.parts.filter(p => !p.broken && p.kind === 'prop' && MATERIALS[p.material].flammable && (() => { const [x, y, z] = b.store.handle(p); return !b.store.partAtPoint(x + 0.5, y + 0.5, z + 2.6) && b.store.roomAt(x + 0.5, y + 0.5, z + 0.5) < 0; })());
            if (dry.length && rng.next() < 0.75) { const p = dry[Math.floor(rng.next() * dry.length)], [x, y, z] = b.store.handle(p); if (b.field.ignite(x, y, z)) b.emit({ t: 'elements', element: 'pyro', changes: [{ t: 'ignite', x, y, z }] }); }
        }
    }
    erode() {
        const E = WEATHER_TOLL[this.weatherId]?.eats, b = this.b, w = b.store; if (!E || !this.toll || E.gust && b.round % 2) return;
        const rng = this.rng('erode'), near = b.units.filter(alive), list = w.parts.filter(p => p.exposed && !p.broken && p.kind !== 'door' && E.families.includes(MATERIALS[p.material].family) && !MATERIALS[p.material].explosive).map(p => { const q = w.boxOf(p), x = (q[0] + q[2]) / 2, y = (q[1] + q[3]) / 2; return { p, x, y, h: Math.max(...p.solids.map(s => s.z1)), d: Math.min(99, ...near.map(u => Math.hypot(u.x + 0.5 - x, u.y + 0.5 - y))) }; });
        const free = list.filter(q => !near.some(u => Math.hypot(u.x + 0.5 - q.x, u.y + 0.5 - q.y) < 2.2 && u.z + 1 > q.h - 0.4)).sort((p, q) => p.d - q.d || p.p.id - q.p.id).slice(0, 24), spots = [], count = Math.max(1, Math.round(E.count * this.toll));
        const changes = w.record(() => { for (let n = 0; n < count && free.length; n++) { const { p, x, y, h } = free.splice(Math.floor(rng.next() * free.length), 1)[0]; p.hp = Math.max(0, p.hp - E.harm); if (!p.hp) w.breakPart(p); else w.notify(p, 'damaged'); spots.push({ x, y, h, part: p.id, broke: p.broken }); } if (spots.some(s => s.broke)) b.settle(); });
        if (spots.length) b.emit({ t: 'toll', weather: this.weatherId, spots }); if (changes.length) { b.emit({ t: 'voxels', changes }); b.checkFalls(); }
    }
    batter(p) {
        const T = STRIKE_TOLL[p.kind]?.hits, b = this.b, w = b.store; if (!T || !this.toll) return; const blasts = [];
        const changes = w.record(() => {
            let broke = 0;
            if (p.lane) { const at = new Set(p.cells.map(c => `${c.x},${c.y}`)); for (const q of [...w.parts]) if (!q.broken && q.kind === 'prop' && Number.isFinite(q.hp)) { const k = w.boxOf(q), x = Math.floor((k[0] + k[2]) / 2), y = Math.floor((k[1] + k[3]) / 2); if (!at.has(`${x},${y}`) || Math.min(...q.solids.map(s => s.z0)) > p.z + 2) continue; q.hp = Math.max(0, q.hp - T.power); if (q.hp) w.notify(q, 'damaged'); else { w.breakPart(q); broke++; } } }
            else { const { destroyed, explosions } = explodeVoxels(w, { x: p.x + 0.5, y: p.y + 0.5, h: p.z + 1.5, radius: T.radius, power: T.power * this.toll }, { canDamage: (x, y, z) => !isProtectedFloor(w, x, y, z, b.grenadeGroundLevels) }); broke = destroyed.length; b.stats.voxelsDestroyed += broke; blasts.push(...explosions.slice(1)); }
            if (broke) b.settle();
        });
        if (changes.length) { b.emit({ t: 'voxels', changes }); b.checkFalls(); } for (const e of blasts) b.explode({ ...e, power: 0 });
    }
    rng(what) { return createRng(hashString(`hazard:${this.b.seed}:${what}:${this.b.round}`)); }

    plan() {
        const b = this.b, next = b.round + 1;
        for (const kind of this.kinds) {
            const S = STRIKES[kind]; if (next < 2 || (next - 2) % S.every) continue;
            const rng = this.rng(kind), spots = [], units = b.units.filter(alive).filter(u => !u.drone);
            if (S.lane) { if (this.lane) spots.push(this.laneSpot(kind)); }
            else if (S.wall) { const q = this.wallSpot(rng, units, S.wall); if (q) spots.push(q); }
            else for (let i = 0; i < S.count && units.length; i++) {
                for (let n = 0; n < 30; n++) {
                    const u = units[Math.floor(rng.next() * units.length)], a = rng.next() * Math.PI * 2, r = 1 + rng.next() * 6, x = Math.round(u.x + Math.cos(a) * r), y = Math.round(u.y + Math.sin(a) * r);
                    const list = b.store.surfaces(x, y).filter(s => s.headroom >= 2), s = S.sky ? list.at(-1) : list.find(q => { const p = b.store.parts[q.part]; return p.kind === 'ground' || Math.abs(q.z + 1 - b.store.build.base) < 1.2 && (p.kind === 'floor' && !(p.level > 0) && !p.roof && !p.deck); });
                    if (!s || S.sky && s.clear < OPEN || S.sky && !S.roofs && b.store.parts[s.part].roof && !units.some(q => Math.abs(q.z - s.z) < 1 && Math.hypot(q.x - x, q.y - y) < 7) || spots.some(q => Math.hypot(q.x - x, q.y - y) < 4)) continue;
                    spots.push({ x, y, z: s.z, cells: this.disc(x, y, s.z, S.radius) }); break;
                }
            }
            for (const q of spots) if (q?.cells?.length) this.pending.push({ kind, lands: next, ...q });
            if (spots.length) b.emit({ t: 'hazard', phase: 'warn', kind, lands: next, spots: this.pending.filter(p => p.kind === kind).map(({ x, y, z, cells }) => ({ x, y, z, cells: cells.length })) });
        }
    }
    disc(x, y, z, r) {
        const out = [], R = Math.ceil(r);
        for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (Math.hypot(dx, dy) <= r) { const s = this.b.store.surfaces(x + dx, y + dy).filter(q => q.headroom >= 2 && Math.abs(q.z - z) < 1.4).at(-1); if (s) out.push({ x: x + dx, y: y + dy, z: s.z }); }
        return out;
    }
    laneSpot() {
        const { x0, y0, x1, y1 } = this.lane, cells = [];
        for (let y = Math.max(0, Math.floor(y0)); y < Math.min(this.b.store.depth, y1); y++) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(this.b.store.width, x1); x++) { if (y + 0.5 < y0 || y + 0.5 > y1 || x + 0.5 < x0 || x + 0.5 > x1) continue; const s = this.b.store.surfaces(x, y).filter(q => q.z + 1 - this.b.store.build.base < 0.9)[0]; if (s) cells.push({ x, y, z: s.z }); }
        return { x: Math.floor((x0 + x1) / 2), y: Math.floor((y0 + y1) / 2), z: cells[0]?.z ?? 0, lane: this.lane, cells };
    }
    wallSpot(rng, units, count) {
        const w = this.b.store, near = p => { const q = w.boxOf(p); return Math.min(...units.map(u => Math.hypot(u.x - (q[0] + q[2]) / 2, u.y - (q[1] + q[3]) / 2))); };
        const homes = w.build.buildings.filter(b => !b.solid && !b.structure).map(b => ({ b, walls: w.parts.filter(p => p.building === b.id && p.kind === 'wall' && p.outer && !p.parapet && !p.broken && p.level === 0 && !p.plain) })).filter(q => q.walls.length >= 8);
        if (!homes.length || !units.length) return null;
        const { walls } = homes.map(q => ({ ...q, d: Math.min(...q.walls.map(near)) + rng.next() * 5 })).sort((a, b) => a.d - b.d)[0], first = walls[Math.floor(rng.next() * walls.length)], c = p => { const q = w.boxOf(p); return [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2]; }, o = c(first);
        const set = walls.map(p => ({ p, d: Math.hypot(c(p)[0] - o[0], c(p)[1] - o[1]) })).sort((a, b) => a.d - b.d || a.p.id - b.p.id).slice(0, count).map(q => q.p), cells = new Map();
        for (const p of set) { const q = w.boxOf(p); for (let y = Math.floor(q[1] - 0.8); y <= Math.floor(q[3] + 0.8); y++) for (let x = Math.floor(q[0] - 0.8); x <= Math.floor(q[2] + 0.8); x++) { const s = w.surfaces(x, y).find(k => Math.abs(k.z + 1 - p.h0) < 0.6); if (s) cells.set(`${x},${y}`, { x, y, z: s.z }); } }
        return { x: Math.floor(o[0]), y: Math.floor(o[1]), z: first.h0 - 1, parts: set.map(p => p.id), cells: [...cells.values()] };
    }

    land() {
        const b = this.b, due = this.pending.filter(p => p.lands <= b.round); if (!due.length) return;
        this.pending = this.pending.filter(p => p.lands > b.round);
        for (const p of due) {
            const S = STRIKES[p.kind], at = { x: p.x + 0.5, y: p.y + 0.5, h: p.z + 1 };
            b.emit({ t: 'hazard', phase: 'hit', kind: p.kind, x: p.x, y: p.y, z: p.z, radius: S.radius || 0, lane: p.lane || null, parts: p.parts || null });
            if (S.wall) { const changes = b.store.record(() => { for (const id of p.parts) if (!b.store.parts[id].broken) b.store.breakPart(b.store.parts[id]); b.settle(); }); if (changes.length) b.emit({ t: 'voxels', changes }); b.checkFalls(); continue; }
            if (S.power) { const spared = b.units.filter(u => alive(u) && !p.cells.some(c => c.x === u.x && c.y === u.y && Math.abs(c.z - u.z) < 1.2)).map(u => u.id); b.explode({ ...at, h: at.h + 0.4, radius: S.radius, power: S.power, damage: S.damage, allowFloorBreach: S.roofs, source: p.kind, excludeUnits: spared }); continue; }
            const hit = b.units.filter(u => alive(u) && !(u.drone && !S.sky) && p.cells.some(c => c.x === u.x && c.y === u.y && Math.abs(c.z - u.z) < 1.2)), live = new Set(hit.map(u => u.id));
            if (S.conducts) for (const u of this.wired(p)) if (!live.has(u.id)) { b.dealDamage(u, 'legs', Math.ceil(S.damage / 2), { pierce: 99, source: p.kind }); if (alive(u)) b.giveStatus(u, 'stunned', 1); }
            for (const u of hit) {
                b.dealDamage(u, 'torso', S.damage, { pierce: 4, source: p.kind });
                if (alive(u) && S.status) b.giveStatus(u, ...S.status);
                if (alive(u) && S.push) { const v = p.lane ? this.aside(p.lane, u) : [u.x - p.x, u.y - p.y]; b.knockback(u, v[0], v[1], S.push); }
            }
            if (S.conducts) this.sparkOil(p.cells);
            this.batter(p);
            if (S.leaves) this.leave(p, S.leaves);
        }
    }
    aside(l, u) { const wide = l.x1 - l.x0 > l.y1 - l.y0; if (l.push) return l.push; return wide ? [0, u.y + 0.5 < (l.y0 + l.y1) / 2 ? -1 : 1] : [u.x + 0.5 < (l.x0 + l.x1) / 2 ? -1 : 1, 0]; }
    pool(from, ok) {
        const seen = new Map(), queue = [];
        for (const c of from) if (ok(this.liquidAt(c.x, c.y, c.z))) { seen.set(`${c.x},${c.y}`, c); queue.push(c); }
        for (let i = 0; i < queue.length && seen.size < 1200; i++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = queue[i].x + dx, y = queue[i].y + dy, k = `${x},${y}`; if (seen.has(k)) continue; const s = this.b.store.surfaces(x, y).find(q => Math.abs(q.z - queue[i].z) < 0.3); if (s && ok(this.liquidAt(x, y, s.z))) { const c = { x, y, z: s.z }; seen.set(k, c); queue.push(c); } }
        return [...seen.values()];
    }
    wired(p) { const cells = this.pool(p.cells, id => id === 'water' || id === 'red_water' || id === 'toxic_water' || id === 'ice_water'), at = new Set(cells.map(c => `${c.x},${c.y}`)); return at.size ? this.b.units.filter(u => alive(u) && at.has(`${u.x},${u.y}`) && this.liquidAt(u.x, u.y, u.z)) : []; }
    sparkOil(cells) {
        const lit = this.pool(cells, id => id === 'oil'); if (!lit.length) return false;
        for (const c of lit) this.b.field.setSurface(c.x, c.y, c.z, 'burning', 3);
        this.b.emit({ t: 'elements', element: 'pyro', changes: lit.slice(0, 40).map(c => ({ t: 'surface', ...c, effect: 'burning' })) });
        const at = new Set(lit.map(c => `${c.x},${c.y}`)); for (const u of this.b.units.filter(alive)) if (at.has(`${u.x},${u.y}`) && this.liquidAt(u.x, u.y, u.z) === 'oil' && !hasStatus(u, 'burning')) this.b.giveStatus(u, 'burning');
        return true;
    }
    blast(e) { if (this.on && this.vines && e.element === 'pyro') this.angry = true; if (this.on && (e.power > 0 || e.element === 'pyro')) this.sparkOil(this.disc(Math.floor(e.x), Math.floor(e.y), e.h - 1, Math.max(1, e.radius))); }
    leave(p, kind) {
        const w = this.b.store, s = w.surfaces(p.x, p.y).find(q => Math.abs(q.z - p.z) < 0.3 && q.headroom >= 2);
        if (!s || this.b.units.some(u => alive(u) && Math.abs(u.x - p.x) < 2 && Math.abs(u.y - p.y) < 2) || !w.openFloor(p.x, p.y, p.z)) return;
        const changes = w.record(() => w.placeProp(kind, p.x + 0.5, p.y + 0.5, p.z + 1, (p.x * 37 + p.y * 71) % 360, 0.9)); if (changes.length) this.b.emit({ t: 'voxels', changes });
    }
    snapshot() { return { weather: this.weatherId, pending: this.pending.map(p => [p.kind, p.lands, p.x, p.y, p.z, p.cells.length]), exposed: this.exposed, ...(this.vines ? { vines: [...this.vines.keys()], angry: this.angry } : {}) }; }
}
