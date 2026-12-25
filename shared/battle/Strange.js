import { ENEMIES, ABILITIES } from '../content/units.js';
import { WEAPONS } from '../content/weapons.js';
import { alive, hasStatus, createUnit, facingToward } from './Units.js';
import { WALKERS } from './Walker.js';
import { acting } from './Jewels.js';
import { charge } from './Wreckers.js';

const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), far = (a, b) => gap(a, b) + Math.abs(a.z - b.z) * 0.7;
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const mindOf = u => ENEMIES[u.type]?.mind || null;
export const isStrange = u => !!mindOf(u);
const HUMAN = new Set(['syndicate', 'cordon']);

function open(b, u, near, reach = 1) {
    let best = null;
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
        if (!dx && !dy) continue;
        const s = b.store.inBounds(near.x + dx, near.y + dy, 0) && b.store.surfaces(near.x + dx, near.y + dy).find(q => q.headroom >= 2 && Math.abs(q.z - near.z) < 0.9);
        if (!s || b.occupant(s.x, s.y, s.z) || (b.store.between && Math.abs(dx) + Math.abs(dy) === 1 && b.store.between(near, s).wall)) continue;
        if (!best || gap(s, u) < gap(best, u)) best = { x: s.x, y: s.y, z: s.z };
    }
    return best;
}
export function validateStrange(b, u, a, intent) {
    if (!u.abilities.includes(a.id)) return 'bad_intent';
    if (b.round < (u.strangeReadyAt || 0)) return 'support_cooldown';
    if (a.id === 'howl') return null;
    if (a.id === 'batter') return !intent.to || gap(u, intent.to) < 1 ? 'invalid_tile' : null;
    if (a.id === 'shadow_step') { const t = b.unit(intent.targetId); return !t || !alive(t) || !b.foes(u, t) ? 'no_target' : gap(u, t) > a.range ? 'out_of_range' : b.friendsOf(t).some(o => o.id !== t.id && gap(o, t) <= 3) ? 'no_target' : open(b, u, t) ? null : 'occupied'; }
    if (a.id === 'raise_dead') return corpse(b, u, a.range) ? null : 'no_target';
    return 'bad_intent';
}
function corpse(b, u, range) {
    return b.units.filter(o => o.dead && !o.drone && !o.gone && !WALKERS[o.type] && o.side === 'enemy' && gap(o, u) <= range && !b.occupant(o.x, o.y, o.z) && b.store.surfaces(o.x, o.y).some(s => Math.abs(s.z - o.z) < 0.06 && s.headroom >= 2)).sort((p, q) => gap(p, u) - gap(q, u) || (p.id < q.id ? -1 : 1))[0] || null;
}
export function lane(b, u, to, reach) {
    const d = gap(u, to) || 1, out = [];
    for (let i = 1; i <= reach; i++) { const x = Math.round(u.x + (to.x - u.x) / d * i), y = Math.round(u.y + (to.y - u.y) / d * i); if (!b.store.inBounds(x, y, 0)) break; const s = b.store.surfaceNear(x, y, u.z); if (s && Math.abs(s.z - u.z) < 1.3) out.push({ x, y, z: s.z }); }
    return out;
}
export function useStrange(b, u, a, intent) {
    if (a.slow && !u.winding) {
        u.winding = { id: a.id, to: intent.to ? { x: intent.to.x, y: intent.to.y, z: u.z } : null }; u.ap = 0;
        if (intent.to) u.facing = facingToward(intent.to.x - u.x, intent.to.y - u.y);
        b.emit({ t: 'windup', unitId: u.id, abilityId: a.id, radius: a.radius || 0 });
        return;
    }
    const wound = u.winding; u.winding = null; u.strangeReadyAt = b.round + a.cooldown;
    if (a.id === 'howl') {
        b.emit({ t: 'pulse', unitId: u.id, x: u.x, y: u.y, z: u.z, radius: a.radius, howl: true });
        for (const t of b.units.filter(o => alive(o) && o.id !== u.id && b.foes(u, o) && b.distance(u, o) <= a.radius).sort((p, q) => gap(q, u) - gap(p, u))) { b.knockback(t, t.x - u.x, t.y - u.y, 2); if (alive(t)) { b.floor(t); b.addStress(t, 10, 'howl'); } }
        b.noise(u.x, u.y, u.z, 16, u);
    } else if (a.id === 'batter') {
        const run = lane(b, u, wound?.to || intent.to, a.range), to = run.at(-1); if (!to) return;
        const v = [to.x - u.x, to.y - u.y], l = Math.hypot(...v) || 1;
        acting(b, u, 'skill', act => charge(b, u, to, [v[0] / l, v[1] / l], act, b.friendsOf(u).map(o => o.id)), { force: true });
        b.noise(u.x, u.y, u.z, 18, u);
    } else if (a.id === 'shadow_step') {
        const t = b.unit(intent.targetId), to = open(b, u, t), from = { x: u.x, y: u.y, z: u.z };
        Object.assign(u, to); u.facing = facingToward(t.x - u.x, t.y - u.y);
        b.emit({ t: 'blink', unitId: u.id, from, to }); b.checkReactions(u, [from, to]);
    } else if (a.id === 'raise_dead') raise(b, corpse(b, u, a.range), u.group);
}
export function raise(b, body, group = null) {
    if (!body) return null;
    body.gone = true; body.risesAt = null;
    const n = createUnit('shambler', 'enemy', body, `r${b.units.length}`, { group: group ?? body.group ?? 0, facing: body.facing, extra: { alerted: true, scattered: true, risen: true } });
    n.hp = Math.min(n.maxHp, 14); n.parts.torso.hp = n.hp; n.ap = 0;
    b.units.push(n); b.emit({ t: 'spawn', unitId: n.id, side: 'enemy', unitType: 'shambler', from: body.id, risen: true });
    return n;
}
export function onDeath(b, t, killer) {
    const def = ENEMIES[t.type];
    if (def?.bursts) { const at = { x: t.x + 0.5, y: t.y + 0.5, h: t.z + 1.4 }; b.later.push(() => { b.emit({ t: 'burst', item: 'spore_puff', ...at, radius: 2.4 }); b.afterBlast({ inflicts: ['poisoned'], radius: 2.4 }, at, [t.id]); b.explode({ ...at, radius: 2.4, damage: 5, power: 5, knockback: 2, by: null, excludeUnits: [t.id] }); }); t.gone = true; return; }
    if (def?.rises && !hasStatus(t, 'burning') && t.lastPart !== 'head' && !t.risen) t.risesAt = b.round + 2;
    else if (killer && ENEMIES[killer.type]?.band === 'risen' && t.side === 'enemy' && HUMAN.has(t.band) && !t.drone && !WALKERS[t.type]) t.risesAt = b.round + 1;
}
export function strangeRoundEnd(b) {
    for (const t of b.units.filter(o => o.dead && !o.gone && o.risesAt && o.risesAt <= b.round)) if (!b.occupant(t.x, t.y, t.z) && b.store.surfaces(t.x, t.y).some(s => Math.abs(s.z - t.z) < 0.06 && s.headroom >= 2)) raise(b, t);
    for (const u of b.units.filter(o => alive(o) && ENEMIES[o.type]?.lure && !hasStatus(o, 'stunned'))) {
        const { range, pull } = ENEMIES[u.type].lure, caught = b.units.filter(o => alive(o) && b.foes(u, o) && !o.drone && !WALKERS[o.type] && gap(o, u) > 1.5 && gap(o, u) <= range && Math.abs(o.z - u.z) < 2 && b.sees(o, u)).sort((p, q) => gap(p, u) - gap(q, u));
        if (!caught.length) continue;
        b.emit({ t: 'pulse', unitId: u.id, x: u.x, y: u.y, z: u.z, radius: range, lamp: true });
        for (const o of caught) b.knockback(o, u.x - o.x, u.y - o.y, Math.min(pull, Math.floor(gap(o, u)) - 1));
    }
}
export function marksOf(b) {
    const out = [];
    for (const u of b.units) if (alive(u) && u.winding && b.visible?.has(u.id)) {
        const a = ABILITIES[u.winding.id], cells = u.winding.to ? lane(b, u, u.winding.to, a.range) : b.hazards.disc(u.x, u.y, u.z, a.radius);
        out.push({ kind: 'windup', lands: b.round, x: u.x, y: u.y, z: u.z, cells, name: a.name });
    }
    return out;
}

function step(b, u, target, keep = 0) {
    const budget = Math.max(1, u.ap + u.moveOnlyAp - keep) * b.mobility(u); let best = null, bd = far(u, target) - 0.4;
    for (const n of b.reach(u, budget).nodes.values()) { const o = b.occupant(n.x, n.y, n.z); if (o && o.id !== u.id) continue; const d = far(n, target); if (d < bd - 1e-9) { bd = d; best = n; } }
    return best ? { type: 'move', unitId: u.id, to: { x: best.x, y: best.y, z: best.z } } : null;
}
export function decideStrange(b, u, threats) {
    if (u.ap <= 0) return null;
    const mind = mindOf(u), arm = WEAPONS[u.weapons[0]], seen = threats.filter(t => !t.ghost).sort((p, q) => far(p, u) - far(q, u) || (p.u.id < q.u.id ? -1 : 1)), can = i => (b.validate(i) ? null : i), use = (id, more = {}) => can({ type: 'ability', unitId: u.id, abilityId: id, ...more });
    if (u.winding) return use(u.winding.id, { to: u.winding.to || undefined });
    for (const t of seen) if (cheb(t, u) <= 1 && Math.abs(t.z - u.z) <= 1 && u.ap >= arm.ap) { const hit = can({ type: 'melee', unitId: u.id, weaponId: arm.id, targetId: t.u.id, part: 'torso' }); if (hit) return hit; }
    const prey = seen[0] || threats[0] || null, heard = u.investigate && !u.investigate.reached ? u.investigate : null;
    if (mind === 'hound') return heard ? step(b, u, heard, arm.ap) : prey && gap(prey, u) <= 3 ? step(b, u, prey, arm.ap) : null;
    if (mind === 'howler' && seen.filter(t => b.distance(u, t.u) <= ABILITIES.howl.radius + 1).length) { const i = use('howl'); if (i) return i; }
    if (mind === 'rammer' && prey && !prey.ghost && gap(prey, u) >= 3 && gap(prey, u) <= 10 && Math.abs(prey.z - u.z) < 1.3) { const i = use('batter', { to: { x: prey.x, y: prey.y, z: u.z } }); if (i) return i; }
    if (mind === 'thief') { for (const t of seen) { const i = gap(t, u) > 2 && use('shadow_step', { targetId: t.u.id }); if (i) return i; } }
    if (mind === 'caller') {
        const i = use('raise_dead', { to: { x: u.x, y: u.y, z: u.z } }); if (i) return i;
        if (prey && gap(prey, u) < 7 && !u.movedThisTurn) { const away = step(b, u, { x: Math.max(1, Math.min(b.store.width - 2, 2 * u.x - prey.x)), y: Math.max(1, Math.min(b.store.depth - 2, 2 * u.y - prey.y)), z: u.z }); if (away) return away; }
        return prey && gap(prey, u) > 12 ? step(b, u, prey, 0) : null;
    }
    if (prey) return step(b, u, prey, arm.ap);
    if (heard) return step(b, u, heard);
    if (mind === 'dead' || mind === 'rammer') { const near = b.enemiesOf(u).filter(o => gap(o, u) <= (b.round > 3 ? 30 : 14)).sort((p, q) => far(p, u) - far(q, u))[0]; if (near && !u.movedThisTurn) return step(b, u, near, 2); }
    return null;
}
