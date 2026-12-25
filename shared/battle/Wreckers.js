import { alive, facingToward, foes } from './Units.js';
import { WALKERS } from './Walker.js';
import { release, wave, crumble, loose, inhale, heading } from './Jewels.js';

const middle = t => ({ x: t.x + 0.5, y: t.y + 0.5, h: t.z + 1.6 });
const standing = (b, t) => b.store.surfaces(t.x, t.y).find(s => Math.abs(s.z - t.z) < 0.05 && s.headroom >= 2);
const low = p => Math.min(...p.solids.map(s => s.z0)), high = p => Math.max(...p.solids.map(s => s.z1));
const UPRIGHT = new Set(['wall', 'window', 'railing', 'door', 'prop', 'post']);
const mine = (b, u) => b.friendsOf(u).map(o => o.id);

export function smashThrough(b, from, to) {
    const parts = around(b, [Math.min(from.x, to.x) + 0.05, Math.min(from.y, to.y) + 0.05, Math.max(from.x, to.x) + 0.95, Math.max(from.y, to.y) + 0.95], p => UPRIGHT.has(p.kind) && low(p) < from.z + 2.9 && high(p) > from.z + 1.35);
    return parts.some(p => !loose(p)) ? 0 : crumble(b, parts);
}
function around(b, box, test) {
    const out = new Set();
    b.store.eachBucket(box, list => { for (const { p, s } of list) if (!out.has(p) && s.box[0] < box[2] && s.box[2] > box[0] && s.box[1] < box[3] && s.box[3] > box[1] && test(p)) out.add(p); });
    return [...out].sort((p, q) => p.id - q.id);
}
export function ammunition(b, u) {
    const size = p => { const q = b.store.boxOf(p); return Math.max(0.2, q[2] - q[0]) * Math.max(0.2, q[3] - q[1]) * (high(p) - low(p)); };
    return around(b, [u.x - 3.5, u.y - 3.5, u.x + 4.5, u.y + 4.5], p => (p.kind === 'prop' || p.kind === 'wall') && p.prop !== 'wreck' && loose(p) && low(p) < u.z + 3 && high(p) > u.z + 1.2).map(p => ({ p, size: size(p) * (p.kind === 'prop' ? 3 : 1) })).sort((p, q) => q.size - p.size || p.p.id - q.p.id)[0] || null;
}
function supports(b, to, radius) {
    const w = b.store, home = w.build.buildings.filter(q => !q.solid).map(q => ({ q, d: Math.hypot(Math.max(q.box[0] - to.x - 0.5, 0, to.x + 0.5 - q.box[2]), Math.max(q.box[1] - to.y - 0.5, 0, to.y + 0.5 - q.box[3])) })).sort((p, q) => p.d - q.d || p.q.id - q.q.id)[0];
    if (!home || home.d > 1.5) return [];
    const mid = to.z + 2;
    return w.parts.filter(p => p.building === home.q.id && (p.kind === 'wall' || p.kind === 'post' || p.kind === 'window' || p.kind === 'door') && loose(p) && low(p) <= mid && high(p) >= mid && (() => { const k = w.boxOf(p); return Math.hypot((k[0] + k[2]) / 2 - to.x - 0.5, (k[1] + k[3]) / 2 - to.y - 0.5) <= radius; })());
}

export function validateWreck(b, u, a, { to }) {
    if (!b.store.build) return 'bad_intent';
    if (!to || !b.store.inBounds(to.x, to.y, 0)) return 'invalid_tile';
    if (to.x === u.x && to.y === u.y) return 'invalid_tile';
    if (Math.hypot(to.x - u.x, to.y - u.y) > a.range + 0.01) return 'out_of_range';
    if (a.id === 'wrecking_ball' && u.parts.legs.disabled) return 'legs_disabled';
    if (a.id === 'skyfall') return !standing(b, to) ? 'unreachable' : b.occupant(to.x, to.y, to.z) ? 'occupied' : null;
    if (a.id === 'hurl') return ammunition(b, u) ? null : 'no_rubble';
    if (a.id === 'bring_down') return supports(b, to, a.radius).length ? null : 'no_building';
    return null;
}

export function executeWreck(b, u, a, { to }, act) {
    const spare = mine(b, u), dir = heading(u, to) || [0, 1];
    u.facing = facingToward(to.x - u.x, to.y - u.y);
    switch (a.id) {
        case 'wrecking_ball': charge(b, u, to, dir, act, spare); break;
        case 'skyfall': {
            const from = { x: u.x, y: u.y, z: u.z };
            Object.assign(u, { x: to.x, y: to.y, z: to.z }); u.overwatch = null;
            b.emit({ t: 'leap', unitId: u.id, from, to: { x: to.x, y: to.y, z: to.z } });
            release(b, act, { radius: a.radius, damage: 12, power: 34, knockback: 2, deep: true }, [{ ...middle(to), h: to.z + 1.3 }], { dir, skip: [u.id] });
            break;
        }
        case 'hurl': {
            const { p, size } = ammunition(b, u), k = Math.min(1, size / 14), q = b.store.boxOf(p), from = { x: (q[0] + q[2]) / 2, y: (q[1] + q[3]) / 2, h: high(p) + 0.6 }, at = middle(to), far = Math.hypot(at.x - from.x, at.y - from.y);
            b.hold(() => crumble(b, [p]));
            b.emit({ t: 'throw', unitId: u.id, itemId: 'rubble', size: 0.5 + k, points: Array.from({ length: 13 }, (_, i) => { const t = i / 12; return { x: from.x + (at.x - from.x) * t, y: from.y + (at.y - from.y) * t, h: from.h + (at.h - from.h) * t + Math.sin(Math.PI * t) * (1.5 + far * 0.18) }; }) });
            release(b, act, { radius: 1.5 + k, damage: 8 + Math.round(12 * k), power: 20 + 20 * k, knockback: 2 }, [at], { dir, skip: spare });
            break;
        }
        case 'bring_down': {
            const parts = supports(b, to, a.radius); act.at = middle(to);
            b.emit({ t: 'pulse', unitId: u.id, x: to.x, y: to.y, z: to.z, radius: a.radius });
            wave(b, act, [() => crumble(b, parts)]);
            break;
        }
        case 'hollow': {
            const at = middle(to);
            inhale(b, at, a.radius, 5, []);
            wave(b, act, [() => crumble(b, around(b, [at.x - 3.2, at.y - 3.2, at.x + 3.2, at.y + 3.2], p => ['prop', 'window', 'railing', 'door'].includes(p.kind) && loose(p) && low(p) < to.z + 3.5 && high(p) > to.z + 0.8))]);
            release(b, act, { radius: 3, damage: 12, power: 30, knockback: 3 }, [at], { dir });
            break;
        }
        case 'fault_line': {
            const starts = Array.from({ length: 8 }, (_, i) => { const x = u.x + 0.5 + dir[0] * (1.8 + i * 1.6), y = u.y + 0.5 + dir[1] * (1.8 + i * 1.6), s = b.store.inBounds(Math.floor(x), Math.floor(y), 0) ? b.store.surfaceNear(Math.floor(x), Math.floor(y), u.z) : null; return s && Math.abs(s.z - u.z) < 3 ? { x, y, h: s.z + 1.7 } : null; }).filter(Boolean);
            if (starts.length) release(b, act, { radius: 1.9, damage: 8, power: 34, knockback: 2 }, starts, { dir: null, skip: spare });
            break;
        }
    }
    b.noise(to.x, to.y, to.z, 20, u); b.breakConcealment(u, 'wrecking');
}

export function charge(b, u, to, dir, act, spare) {
    const steps = Math.max(Math.abs(to.x - u.x), Math.abs(to.y - u.y)), start = { x: u.x, y: u.y, z: u.z }; let path = [{ ...start }], here = { ...start }, last = { ...start }; const walked = [{ ...start }];
    const flush = () => { if (path.length > 1) b.emit({ t: 'charge', unitId: u.id, path }); path = [{ ...here }]; };
    act.at = middle(to);
    b.hold(() => {
        for (let i = 1; i <= steps; i++) {
            const x = Math.round(start.x + (to.x - start.x) * i / steps), y = Math.round(start.y + (to.y - start.y) * i / steps);
            if (!b.store.inBounds(x, y, 0) || b.units.some(o => alive(o) && WALKERS[o.type] && Math.hypot(o.x - x, o.y - y) < 2.5)) break;
            const near = around(b, [Math.min(here.x, x) + 0.05, Math.min(here.y, y) + 0.05, Math.max(here.x, x) + 0.95, Math.max(here.y, y) + 0.95], p => UPRIGHT.has(p.kind) && low(p) < here.z + 2.9 && high(p) > here.z + 1.35);
            if (near.some(p => !loose(p))) break;
            if (near.length) { flush(); crumble(b, near); }
            const s = b.store.surfaces(x, y).filter(q => q.headroom >= 2 && q.z <= here.z + 1.05).at(-1); if (!s) break;
            for (const e of b.units.filter(o => o !== u && alive(o) && o.x === x && o.y === y && Math.abs(o.z - s.z) < 1.5)) {
                if (!foes(e, u)) continue;
                b.dealDamage(e, 'torso', 10, { pierce: 3, source: u.id });
                if (alive(e)) { const side = (e.x + e.y + i) % 2 ? 1 : -1; b.knockback(e, dir[0] * 0.6 - dir[1] * side, dir[1] * 0.6 + dir[0] * side, 2); }
            }
            here = { x, y, z: s.z }; path.push({ ...here, ...(last.z - s.z > 1.2 ? { fell: true } : {}) }); walked.push({ ...here });
            if (!b.units.some(o => o !== u && alive(o) && o.x === x && o.y === y && Math.abs(o.z - s.z) < 0.9)) last = { ...here };
            if (path.length > 1 && walked.at(-2).z - s.z > 1.2) break;
        }
        if (last.x !== here.x || last.y !== here.y) path.push({ ...last });
        here = { ...last }; flush();
        Object.assign(u, last); u.overwatch = null; u.movedThisTurn = (u.movedThisTurn || 0) + walked.length - 1;
    });
    if (alive(u)) b.checkReactions(u, walked);
    if (alive(u)) release(b, act, { radius: 1.8, damage: 6, power: 20, knockback: 2 }, [{ x: last.x + 0.5 + dir[0], y: last.y + 0.5 + dir[1], h: last.z + 1.6 }], { dir, skip: spare });
}
