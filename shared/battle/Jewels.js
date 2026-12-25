import { JEWELS, KEYSTONES, PLAIN_MODS, mergeMods } from '../content/jewels.js';
import { THROWABLES, WEAPONS } from '../content/weapons.js';
import { alive } from './Units.js';
import { WALKERS } from './Walker.js';
import { perksOf } from './Perks.js';

export const MOST_BLASTS = 40;
const built = new WeakMap(), innate = new Map();
export function modsOf(u, line, weaponId = null, force = false) {
    const own = line === 'gun' ? WEAPONS[weaponId]?.innate : null, kit = u?.kit, list = kit?.jewels?.[line], stone = KEYSTONES[kit?.keystone]?.mods;
    if (!own && !list?.length && !stone) return force ? PLAIN_MODS : null;
    if (!kit) { if (!innate.has(weaponId)) innate.set(weaponId, Object.freeze(mergeMods([own]))); return innate.get(weaponId); }
    if (!built.has(kit)) built.set(kit, new Map());
    const made = built.get(kit), key = `${line}:${own ? weaponId : ''}`;
    if (!made.has(key)) made.set(key, Object.freeze(mergeMods([own, stone, ...(list || []).map(id => JEWELS[id]?.mods)])));
    return made.get(key);
}

const EATS = ['feed', 'drink', 'engine', 'skin', 'splinter'];
export function acting(b, u, line, fn, { weaponId = null, force = false } = {}) {
    const mods = u?.side === 'player' || force ? modsOf(u, line, weaponId, force) : null;
    if (!mods) return fn(null);
    const outer = b.act, a = b.act = { u, line, mods, outer, budget: outer?.budget || { left: MOST_BLASTS, near: 60 }, eats: outer?.eats || {}, from: b.stats.voxelsDestroyed, bodies: [], kills: [], at: null };
    for (const k of EATS) if (mods[k]) a.eats[k] = mods[k];
    const watch = mods.cards && b.store.partListeners ? (p, what) => { if (what === 'broken' && !b.held) (a.loose ||= []).push(p.id); } : null;
    if (watch) b.store.partListeners.add(watch);
    try {
        const out = fn(a);
        if (watch) b.store.partListeners.delete(watch);
        aftermath(b, a);
        if (!outer) tally(b, a);
        return out;
    } finally { b.act = outer; if (watch) b.store.partListeners.delete(watch); }
}

const grounded = (b, x, y, h) => {
    const cx = Math.floor(x), cy = Math.floor(y);
    if (!b.store.inBounds(cx, cy, 0)) return null;
    const s = b.store.surfaceNear(cx, cy, h - 1.6);
    return { x, y, h: s && Math.abs(s.z + 1.6 - h) < 3 ? s.z + 1.6 : h };
};
const swollen = (u, m) => (m.snow ? 1 + Math.min(1, Math.floor((u.broken || 0) / 4) / 100) : 1);
export function shaped(u, m, t) {
    const k = swollen(u, m), turned = m.element && t.element !== m.element;
    return { ...t, radius: Math.min(5.5, (t.radius || 0) * m.size * k), damage: (t.damage || 0) * m.hurt * k, power: (t.power || 0) * m.wall * k * (turned && t.element === 'geo' ? 2 : 1), element: m.element || t.element, knockback: m.pull ? 0 : (t.knockback || 0) + (m.fling || 0), ...(m.deep ? { deep: true } : {}) };
}
export function plan(b, m, radius, starts, dir = null) {
    let main = starts.map(s => ({ ...s, k: 1, d: 1, p: 1 }));
    if (m.walk && dir) main = main.flatMap(s => [s, ...Array.from({ length: m.walk }, (_, i) => { const g = grounded(b, s.x + dir[0] * 2 * (i + 1), s.y + dir[1] * 2 * (i + 1), s.h), k = 0.8 ** (i + 1); return g && { ...g, k: 0.92 ** (i + 1), d: k, p: k }; }).filter(Boolean)]);
    if (m.deep) main = main.flatMap(s => [s, { ...s, h: s.h + 3, d: s.d * 0.8, p: s.p }, ...(s.h - 3 > (b.store.datum ?? 0) + 1 ? [{ ...s, h: s.h - 3, d: s.d * 0.8, p: s.p }] : [])]);
    const pass = main.flatMap((s, n) => [s, ...Array.from({ length: m.cluster }, (_, i) => { const a = (i / m.cluster + n * 0.13) * Math.PI * 2, r = radius * 0.9 + 1.2, g = grounded(b, s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, s.h); return g && { ...g, k: s.k * 0.6, d: s.d * 0.6, p: s.p * 0.8 }; }).filter(Boolean)]);
    return Array.from({ length: 1 + m.again }, () => pass).flat().slice(0, MOST_BLASTS);
}
export const heading = (from, to) => { const x = to.x - from.x, y = to.y - from.y, l = Math.hypot(x, y); return l > 0.3 ? [x / l, y / l] : null; };

export function release(b, a, base, starts, { dir = null, skip = [], fire = null } = {}) {
    const u = a.u, m = a.mods, s = shaped(u, m, base), spots = plan(b, m, s.radius, starts, dir);
    a.at = starts[0];
    if (m.pull) for (const at of starts) inhale(b, at, s.radius * 2 + 1, m.pull, skip);
    const list = spots.map((q, i) => () => {
        const t = { ...s, radius: s.radius * q.k, damage: s.damage * q.d, power: s.power * q.p };
        if (fire) fire(t, q, i); else b.explode({ x: q.x, y: q.y, h: q.h, radius: t.radius, damage: t.damage, power: t.power * b.demolishPower(u), element: t.element, knockback: t.knockback, shred: t.shred, by: u.id, excludeUnits: skip, deep: t.deep, quick: spots.length > 2 });
    });
    wave(b, a, list, skip);
}
export function wave(b, a, list, skip = []) {
    let fires = list;
    for (let depth = 0; depth < 5 && fires.length; depth++) {
        const now = fires.splice(0, Math.max(0, a.budget.left)); a.budget.left -= now.length;
        if (!now.length) break;
        const fallen = b.hold(() => { for (const f of now) f(); if (a.mods.cards) spread(b, a); });
        fires = [...candles(b, a, skip), ...dominoes(b, a, fallen, skip)];
    }
}
function candles(b, a, skip) {
    const bodies = a.bodies.splice(0);
    if (!a.mods.corpse) return [];
    return bodies.map(p => () => b.explode({ ...p, radius: 2.3, damage: 10 * a.mods.hurt, power: 15, knockback: 2, element: a.mods.element || null, by: a.u.id, excludeUnits: skip, quick: true }));
}
function dominoes(b, a, fallen, skip) {
    if (!a.mods.domino || !fallen.length) return [];
    const heavy = fallen.filter(f => f.kind === 'floor' || f.kind === 'roof' || f.kind === 'wall').sort((p, q) => q.from - p.from || p.y - q.y || p.x - q.x), out = [];
    for (const f of heavy) if (out.length < a.mods.domino && !out.some(q => Math.hypot(q.x - f.x, q.y - f.y) < 2.4)) out.push(f);
    return out.map(f => () => b.explode({ x: f.x + 0.5, y: f.y + 0.5, h: f.to + 0.6, radius: 1.7, damage: 7 * a.mods.hurt, power: 14 * a.mods.wall, knockback: 1, element: a.mods.element || null, by: a.u.id, excludeUnits: skip, quick: true }));
}
function spread(b, a) {
    const w = b.store; if (!w.build) return;
    const base = w.datum + 1.3, near = new Set();
    for (const id of b.fresh || []) {
        const p = w.parts[id], q = w.boxOf(p), z0 = Math.min(...p.solids.map(s => s.z0)), z1 = Math.max(...p.solids.map(s => s.z1));
        w.eachBucket([q[0] - 0.1, q[1] - 0.1, q[2] + 0.1, q[3] + 0.1], list => { for (const { p: o, s } of list) if (o !== p && loose(o, base) && s.z0 < z1 + 0.15 && s.z1 > z0 - 0.15 && s.box[0] < q[2] + 0.1 && s.box[2] > q[0] - 0.1 && s.box[1] < q[3] + 0.1 && s.box[3] > q[1] - 0.1) near.add(o); });
    }
    const list = [...near].sort((p, q) => p.id - q.id).slice(0, a.budget.near); a.budget.near -= list.length;
    crumble(b, list);
}
export const loose = (p, base = -Infinity) => !p.broken && p.kind !== 'ground' && p.kind !== 'stair' && p.kind !== 'ladder' && Number.isFinite(p.hp) && p.hp < 0xffff && (p.kind !== 'floor' || Math.max(...p.solids.map(s => s.z1)) > base);
export function crumble(b, parts) {
    parts = parts.filter(p => !p.broken); if (!parts.length) return 0;
    const changes = b.store.record(() => { for (const p of parts) if (!p.broken) { b.store.breakPart(p); b.stats.voxelsDestroyed++; } });
    if (changes.length) b.emit({ t: 'voxels', changes });
    return parts.length;
}
export function inhale(b, at, radius, tiles, skip = []) {
    const reach = b.units.filter(o => alive(o) && !skip.includes(o.id) && !WALKERS[o.type] && Math.hypot(o.x + 0.5 - at.x, o.y + 0.5 - at.y) <= radius && Math.abs(o.z + 1.6 - at.h) < 3.5).sort((p, q) => Math.hypot(p.x + 0.5 - at.x, p.y + 0.5 - at.y) - Math.hypot(q.x + 0.5 - at.x, q.y + 0.5 - at.y));
    if (reach.length) b.emit({ t: 'burst', item: 'vortex_jar', x: at.x, y: at.y, h: at.h, radius });
    for (const o of reach) { const dx = at.x - o.x - 0.5, dy = at.y - o.y - 0.5, gap = Math.floor(Math.hypot(dx, dy)); if (gap >= 1) b.knockback(o, dx, dy, Math.min(tiles, gap)); }
}

const foes = (b, at, r, not = []) => b.unitsOf('enemy').filter(e => !not.includes(e.id) && Math.hypot(e.x + 0.5 - at.x, e.y + 0.5 - at.y) <= r).sort((p, q) => Math.hypot(p.x + 0.5 - at.x, p.y + 0.5 - at.y) - Math.hypot(q.x + 0.5 - at.x, q.y + 0.5 - at.y) || (p.id < q.id ? -1 : 1));
const grenade = u => Object.keys(u.items || {}).find(id => u.items[id] > 0 && THROWABLES[id]?.damage && !THROWABLES[id].placed) || null;

export function afterShot(b, a, w, muzzle, projectiles) {
    const { u, mods: m } = a, landed = projectiles.filter(p => p.kind === 'unit' || p.kind === 'voxel');
    if (m.chain) for (const p of landed.filter(p => p.kind === 'unit' && p.damage > 0 && b.unit(p.unitId)?.side !== u.side).slice(0, 4)) skip(b, a, w, b.unit(p.unitId));
    if (m.bore) for (const p of landed.filter((p, i, all) => all.findIndex(q => Math.hypot(q.to.x - p.to.x, q.to.y - p.to.y) < 0.6) === i).slice(0, 3)) drill(b, a, w, muzzle, p);
    if (!m.boom || !landed.length) return;
    const direct = landed.filter(p => p.unitId).map(p => p.unitId), base = w.blast ? { ...w.blast } : { radius: 1.35, damage: 5, power: 13, knockback: 1, element: w.element || null };
    const starts = landed.slice(0, m.cap ? 10 : 1).map(p => ({ x: p.to.x, y: p.to.y, h: p.to.h }));
    release(b, a, base, starts, { dir: heading(muzzle, landed[0].to), skip: w.blast ? direct.slice(0, 1) : [] });
}
function skip(b, a, w, from) {
    const hit = [from.id]; let at = from;
    for (let i = 0; i < a.mods.chain; i++) {
        const next = foes(b, { x: at.x + 0.5, y: at.y + 0.5 }, 6, hit).find(e => Math.abs(e.z - at.z) < 4); if (!next) return;
        hit.push(next.id);
        b.emit({ t: 'arc', from: b.chest(at), to: b.chest(next) });
        b.dealDamage(next, 'torso', Math.max(1, Math.round((w.damage || 0) * (w.pellets || 1) * 0.6)), { pierce: w.pierce || 0, element: w.element || null, source: a.u.id });
        at = next;
    }
}
function drill(b, a, w, muzzle, p) {
    const s = b.store; if (!s.build) return;
    const v = [p.to.x - muzzle.x, p.to.y - muzzle.y, p.to.h - muzzle.h], l = Math.hypot(...v) || 1, d = v.map(c => c / l), parts = new Set(), base = s.datum + 1.3, end = { x: p.to.x + d[0] * a.mods.bore, y: p.to.y + d[1] * a.mods.bore, h: p.to.h + d[2] * a.mods.bore };
    for (let t = -0.1; t <= a.mods.bore; t += 0.2) { const q = s.partAtPoint(p.to.x + d[0] * t, p.to.y + d[1] * t, p.to.h + d[2] * t); if (q && loose(q, base) && (a.mods.deep || q.kind !== 'floor')) parts.add(q); }
    b.emit({ t: 'bore', from: p.to, to: end });
    b.hold(() => crumble(b, [...parts]));
    for (const e of b.units.filter(e => alive(e) && e.id !== a.u.id && e.id !== p.unitId)) {
        const c = b.chest(e), k = (c.x - p.to.x) * d[0] + (c.y - p.to.y) * d[1] + (c.h - p.to.h) * d[2];
        if (k > 0.3 && k <= a.mods.bore && Math.hypot(c.x - p.to.x - d[0] * k, c.y - p.to.y - d[1] * k, c.h - p.to.h - d[2] * k) < 0.75) b.dealDamage(e, 'torso', Math.max(1, Math.round((w.damage || 0) * (w.pellets || 1) * 0.6)), { pierce: w.pierce || 0, source: a.u.id });
    }
}
export function afterSwing(b, a, w, t) {
    if (a.mods.chain) skip(b, a, w, t);
    if (a.mods.boom) release(b, a, { radius: 1.5, damage: 5, power: 16, knockback: 1 }, [{ x: t.x + 0.5, y: t.y + 0.5, h: t.z + 1.6 }], { dir: heading(a.u, t), skip: b.unitsOf(a.u.side).map(o => o.id) });
}

export function throwBlast(b, a, t, centre, { armed = false } = {}) {
    const u = a.u, m = a.mods;
    if (m.fuse && !armed && !t.lure && !t.detects) {
        b.fuses.push({ by: u.id, item: t.id, x: centre.x, y: centre.y, h: centre.h, from: { x: u.x, y: u.y } });
        b.emit({ t: 'fuse', unitId: u.id, item: t.id, x: centre.x, y: centre.y, h: centre.h, radius: shaped(u, m, t).radius * 1.7 });
        return;
    }
    if (armed) t = { ...t, radius: t.radius * 1.7, damage: t.damage * 2, power: (t.power || 0) * 3 };
    const starts = [centre], other = m.twin ? foes(b, centre, b.throwRange(u, t) + 4).find(e => Math.hypot(e.x + 0.5 - centre.x, e.y + 0.5 - centre.y) >= 2 && b.distance(u, e) <= b.throwRange(u, t) + 1 && b.visible?.has(e.id)) : null;
    if (other) { starts.push({ x: other.x + 0.5, y: other.y + 0.5, h: other.z + 1.15 }); b.emit({ t: 'throw', unitId: u.id, itemId: t.id, points: [b.chest(u), { x: (u.x + other.x) / 2 + 0.5, y: (u.y + other.y) / 2 + 0.5, h: Math.max(u.z, other.z) + 4 }, starts[1]] }); }
    const own = armed ? [] : m.follow ? [u.id] : [], from = a.from2 || u, dir = heading({ x: from.x + 0.5, y: from.y + 0.5 }, centre);
    if (t.lure || t.detects) { b.detonate(t, centre, u); return; }
    release(b, a, t, starts, { dir, skip: own, fire: (q, at, i) => b.detonate({ ...q, noise: i ? 0 : t.noise, quick: true }, { x: at.x, y: at.y, h: at.h }, u, { excludeUnits: own }) });
    if (!armed) b.spendDemolish(u);
    if (m.follow && !armed && alive(u)) b.arrive(u, centre);
}

function aftermath(b, a) {
    if (a.mods.cards && b.store.build && a.loose?.length) { b.fresh = a.loose; b.hold(() => { b.fresh = a.loose; spread(b, a); }); }
    wave(b, a, candles(b, a, []));
    if (a.mods.encore && a.kills.length && alive(a.u)) {
        const id = grenade(a.u);
        for (const dead of a.kills.splice(0)) {
            if (!id || (a.u.buffs.encores || 0) >= a.mods.encore) break;
            const next = foes(b, { x: dead.x + 0.5, y: dead.y + 0.5 }, 12)[0]; if (!next) break;
            a.u.buffs.encores = (a.u.buffs.encores || 0) + 1;
            const to = { x: next.x + 0.5, y: next.y + 0.5, h: next.z + 1.15 };
            b.emit({ t: 'throw', unitId: a.u.id, itemId: id, points: [b.chest(a.u), { x: (a.u.x + next.x) / 2 + 0.5, y: (a.u.y + next.y) / 2 + 0.5, h: Math.max(a.u.z, next.z) + 5 }, to] });
            copy(b, a.u, id, to);
        }
    }
}
export function copy(b, u, id, at, spare = []) {
    acting(b, u, 'throw', a => { const t = THROWABLES[id]; if (a) release(b, a, t, [at], { dir: heading({ x: u.x + 0.5, y: u.y + 0.5 }, at), skip: spare, fire: (q, p, i) => b.detonate({ ...q, noise: i ? 0 : t.noise, quick: true }, { x: p.x, y: p.y, h: p.h }, u, { excludeUnits: spare }) }); else b.detonate(t, at, u, { excludeUnits: spare }); });
}
export const nerve = u => (modsOf(u, 'throw')?.reflex ? grenade(u) : null);

function tally(b, a) {
    const u = a.u, n = b.stats.voxelsDestroyed - a.from; if (n <= 0) return;
    u.broken = (u.broken || 0) + n;
    if (!alive(u)) return;
    const e = a.eats, gain = {};
    if (e.splinter && a.at) {
        const near = foes(b, a.at, 10), hits = [];
        for (let i = 0; near.length && i < Math.min(12, Math.floor(n / e.splinter)); i++) { const t = near[i % near.length]; if (alive(t)) hits.push(t); }
        if (hits.length) { b.emit({ t: 'splinters', from: a.at, to: hits.map(t => b.chest(t)) }); for (const t of hits) if (alive(t)) b.dealDamage(t, 'torso', 3, { pierce: 1, source: u.id }); }
    }
    const fill = (key, each, most) => { const had = Math.min(most, Math.floor((u.buffs[key] || 0) / each)); u.buffs[key] = (u.buffs[key] || 0) + n; return Math.min(most, Math.floor(u.buffs[key] / each)) - had; };
    const ap = (e.feed ? fill('fed', e.feed, 3) : 0) + (e.engine ? fill('stoked', e.engine, 12) : 0);
    if (ap > 0) { u.ap += ap; gain.ap = ap; }
    if (e.drink) { const heal = Math.min(Math.floor(n / e.drink), u.maxHp - u.hp); if (heal > 0) { u.hp += heal; u.parts.torso.hp = Math.min(u.parts.torso.max, u.parts.torso.hp + heal); gain.hp = heal; } }
    if (e.skin) { const add = Math.min(4, Math.floor(u.broken / e.skin)) - (u.skin || 0); if (add > 0) { u.skin = (u.skin || 0) + add; for (const p of Object.values(u.parts)) p.armor += add; gain.armor = add; } }
    if (Object.keys(gain).length) b.emit({ t: 'spoils', unitId: u.id, pieces: n, ...gain });
}
export const ruinCost = (u, a) => Math.ceil((a.ruin || 0) * perksOf(u).ruin);
