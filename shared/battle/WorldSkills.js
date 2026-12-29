import { AIR, MAT } from '../voxel/Materials.js';
import { B } from '../content/balance.js';
import { STATUS_DEFS } from '../elements/Elements.js';
import { isSquare } from './Elevation.js';
import { alive, hasStatus, removeStatus, facingToward } from './Units.js';
import { WALKERS } from './Walker.js';
import { perksOf } from './Perks.js';

const SELF = new Set(['last_kettle', 'undertow_cord', 'barnacle_crown', 'glass_hour', 'judges_mask', 'visitors_ear', 'toll']);
const standing = (b, t) => b.store.surfaces(t.x, t.y).find(s => Math.abs(s.z - t.z) < 0.05 && s.headroom >= 2);
const middle = t => ({ x: t.x + 0.5, y: t.y + 0.5, h: t.z + 1.5 });
const held = ['frozen', 'chilled', 'stunned', 'suppressed', 'staggered'];
const wetFloor = (b, u) => hasStatus(u, 'wet') || b.field.surfaceAt(u.x, u.y, u.z) === 'wet' || [0, 1].some(d => b.store.material(u.x, u.y, u.z + d).liquid);
const near = (b, u, list, r) => list.filter(o => alive(o) && b.distance(u, o) <= r);

export const hedgeSquares = (b, u, to, wide = true) => {
    const side = Math.abs(to.x - u.x) >= Math.abs(to.y - u.y) ? [0, 1] : [1, 0];
    return (wide ? [0, 1, -1] : [0]).map(i => ({ x: to.x + side[0] * i, y: to.y + side[1] * i, z: to.z })).filter(t => b.store.inBounds(t.x, t.y, t.z + 2) && standing(b, t) && !b.occupant(t.x, t.y, t.z) && b.store.get(t.x, t.y, t.z + 1) === AIR && !b.store.material(t.x, t.y, t.z).liquid && !b.protectedCoverTile(t));
};

export function wallAt(b, t, u) {
    const s = b.store;
    if (!s.build) return [1, 2].filter(h => { const m = s.material(t.x, t.y, t.z + h); return m.solid && Number.isFinite(m.hp) && !m.liquid; }).map(h => ({ x: t.x, y: t.y, z: t.z + h }));
    const cx = t.x + 0.5, cy = t.y + 0.5, seen = new Map(), dx = cx - u.x - 0.5, dy = cy - u.y - 0.5, L = Math.hypot(dx, dy) || 1, line = [-1.2, -0.9, -0.6, -0.3, 0, 0.3, 0.6].map(k => [cx + dx / L * k, cy + dy / L * k]);
    s.eachBucket([cx - 0.9, cy - 0.9, cx + 0.9, cy + 0.9], list => {
        for (const { p } of list) {
            if (seen.has(p) || p.broken || p.kind !== 'wall' || !Number.isFinite(p.hp) || p.hp >= 0xffff || !p.solids.some(q => q.z0 < t.z + 2 && q.z1 > t.z + 1.5)) continue;
            const box = s.boxOf(p), gap = ([x, y]) => Math.hypot(Math.max(box[0] - x, 0, x - box[2]), Math.max(box[1] - y, 0, y - box[3]));
            if (gap([cx, cy]) <= 0.9) seen.set(p, dx || dy ? Math.min(...line.map(gap)) + gap([cx, cy]) * 0.01 : gap([cx, cy]));
        }
    });
    const near = [...seen].sort((p, q) => p[1] - q[1] || p[0].id - q[0].id)[0];
    return near ? [near[0]] : [];
}
export function openWall(b, t, u) {
    const pieces = wallAt(b, t, u), changes = b.store.record(() => { for (const p of pieces) { if (b.store.build) b.store.breakPart(p); else b.store.set(p.x, p.y, p.z, AIR); b.stats.voxelsDestroyed++; } b.settle(); });
    b.emit({ t: 'voxels', changes }); b.checkFalls();
}

export function validateWorldSkill(b, u, a, intent) {
    if (a.relic) {
        if (u.kit?.relic !== a.id) return 'bad_intent';
        if (b.round < (u.relicReadyAt ?? 1)) return 'support_cooldown';
    }
    if (a.id === 'glass_hour') {
        const s = u.turnStart;
        if (!s || (s.x === u.x && s.y === u.y && s.z === u.z)) return 'invalid_tile';
        return !standing(b, s) || b.occupant(s.x, s.y, s.z) ? 'occupied' : null;
    }
    if (a.id === 'last_kettle') return near(b, u, b.unitsOf(u.side), a.radius).some(o => held.some(s => hasStatus(o, s))) ? null : 'no_target';
    if (a.id === 'undertow_cord') return near(b, u, b.enemiesOf(u), a.radius).some(o => wetFloor(b, o)) ? null : 'no_target';
    if (a.id === 'judges_mask') return near(b, u, b.enemiesOf(u), a.radius).some(o => b.sees(u, o)) ? null : 'no_target';
    if (SELF.has(a.id)) return null;
    if (a.targeting === 'tile') {
        const t = intent.to;
        if (!isSquare(b.store, t) || !b.store.inBounds(t.x, t.y, t.z)) return 'invalid_tile';
        if (b.distance(u, t) > a.range) return 'out_of_range';
        switch (a.id) {
            case 'grapple':
                if (u.parts.armL.disabled && u.parts.armR.disabled) return 'arms_disabled';
                if (!standing(b, t)) return 'unreachable';
                if (b.occupant(t.x, t.y, t.z)) return 'occupied';
                return b.sightLine(b.eye(u), middle(t)) ? null : 'no_target';
            case 'seed_tin': return !b.sightLine(b.eye(u), middle(t)) ? 'no_target' : hedgeSquares(b, u, t).length ? null : 'occupied';
            case 'giants_knuckle': return Math.abs(t.z - u.z) > 2 ? 'out_of_range' : null;
            case 'plumb_stone': return b.validFloorBreach(t) ? null : 'invalid_tile';
            case 'spare_door': return wallAt(b, t, u).length ? null : 'no_target';
            case 'flood': case 'deep_freeze': return b.sightLine(b.eye(u), middle(t)) ? null : 'no_target';
            default: return null;
        }
    }
    const t = b.unit(intent.targetId);
    if (!t || !alive(t) || t.id === u.id) return 'no_target';
    if (b.distance(u, t) > a.range) return 'out_of_range';
    if (!b.sees(u, t)) return 'no_target';
    if (a.id === 'swap_places') return WALKERS[t.type] || (t.side !== u.side && !a.foes) || perksOf(t).rooted ? 'no_target' : null;
    if (a.targeting === 'enemy') return t.side === u.side || WALKERS[t.type] ? 'no_target' : null;
    if (t.side !== u.side) return 'no_target';
    if (a.id === 'martyrs_cup') return t.hp < t.maxHp && u.hp > 1 ? null : 'no_target';
    return null;
}

function put(b, u, to) {
    const from = { x: u.x, y: u.y, z: u.z };
    b.formations.of(u) && b.formations.onUnitLost(u);
    Object.assign(u, { x: to.x, y: to.y, z: to.z }); u.overwatch = null;
    b.emit({ t: 'blink', unitId: u.id, from, to: { x: to.x, y: to.y, z: to.z } });
    return from;
}

export function executeWorldSkill(b, u, a, intent) {
    if (a.relic) u.relicReadyAt = a.once ? 9999 : b.round + a.cooldown;
    const to = intent.to, t = intent.targetId ? b.unit(intent.targetId) : null;
    switch (a.id) {
        case 'grapple': case 'glass_hour': {
            const goal = a.id === 'grapple' ? to : u.turnStart, from = put(b, u, goal);
            if (a.id === 'grapple') { u.facing = facingToward(goal.x - from.x, goal.y - from.y); b.checkReactions(u, [from, goal]); }
            break;
        }
        case 'toll':
            b.emit({ t: 'pulse', unitId: u.id, x: u.x, y: u.y, z: u.z, radius: a.radius });
            for (const e of near(b, u, b.enemiesOf(u), a.radius)) { e.overwatch = null; b.giveStatus(e, 'staggered', 1); }
            b.noise(u.x, u.y, u.z, a.noise, u);
            if (a.noise) b.breakConcealment(u, 'toll');
            break;
        case 'lend_hand': t.ap += 1; break;
        case 'flood': case 'deep_freeze': b.explode({ ...middle(to), h: to.z + 1.2, radius: a.radius, power: 0, damage: 0, element: a.element, by: u.id }); break;
        case 'swap_places': {
            const mine = { x: u.x, y: u.y, z: u.z };
            put(b, u, t); put(b, t, mine);
            b.checkReactions(u, [mine, { x: u.x, y: u.y, z: u.z }]);
            break;
        }
        case 'shove': b.knockback(t, t.x - u.x, t.y - u.y, a.push); break;
        case 'last_kettle':
            for (const o of near(b, u, b.unitsOf(u.side), a.radius)) if (held.some(s => hasStatus(o, s))) { for (const s of held) removeStatus(o, s); o.moveOnlyAp += 1; b.emit({ t: 'status', unitId: o.id, statusId: 'freed', rounds: 1 }); }
            break;
        case 'seed_tin': {
            const squares = hedgeSquares(b, u, to), changes = b.store.record(() => { for (const s of squares) b.store.set(s.x, s.y, s.z + 1, MAT.hedge); });
            b.emit({ t: 'voxels', changes }); break;
        }
        case 'giants_knuckle':
            for (const [h, damage] of [[to.z + 1.6, 12], [to.z + 3.1, 0]]) b.explode({ x: to.x + 0.5, y: to.y + 0.5, h, radius: 1.7, power: B.smashVoxelDamage, damage, knockback: damage ? 2 : 0, by: u.id, excludeUnits: [u.id], blunt: true, canDamage: (x, y, z) => z > to.z });
            b.noise(to.x, to.y, to.z, 16, u); b.breakConcealment(u, 'smash');
            break;
        case 'plumb_stone': {
            const changes = b.store.record(() => { for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) b.store.set(to.x + dx, to.y + dy, to.z, AIR); b.settle(); });
            b.stats.voxelsDestroyed += 4; b.emit({ t: 'voxels', changes }); b.noise(to.x, to.y, to.z, 12, null); b.checkFalls();
            break;
        }
        case 'spare_door': openWall(b, to, u); break;
        case 'answering_machine': {
            const groups = new Set(near(b, to, b.unitsOf('enemy'), a.radius).map(e => e.group)), ids = [];
            for (const e of b.unitsOf('enemy')) if (alive(e) && groups.has(e.group)) { e.investigate = { x: to.x, y: to.y, z: to.z, round: b.round, reached: false, loud: true }; ids.push(e.id); }
            b.emit({ t: 'heard', unitIds: ids, at: { x: to.x, y: to.y, z: to.z }, loud: true, radius: a.radius });
            break;
        }
        case 'undertow_cord': for (const e of near(b, u, b.enemiesOf(u), a.radius).filter(o => wetFloor(b, o)).sort((p, q) => b.distance(u, p) - b.distance(u, q))) drag(b, u, e, a.pull); break;
        case 'lodestone_heart': drag(b, u, t, a.pull); break;
        case 'barnacle_crown': for (const o of near(b, u, b.unitsOf(u.side), a.radius)) b.giveStatus(o, 'braced', 1); break;
        case 'judges_mask':
            for (const e of near(b, u, b.enemiesOf(u), a.radius)) if (b.sees(u, e)) b.giveStatus(e, 'marked', STATUS_DEFS.marked.rounds);
            b.giveStatus(u, 'marked', 1);
            break;
        case 'martyrs_cup': {
            const amount = Math.min(a.heal, t.maxHp - t.hp, u.hp - 1);
            t.hp += amount; t.parts.torso.hp = Math.min(t.parts.torso.max, t.parts.torso.hp + amount);
            b.emit({ t: 'heal', unitId: t.id, sourceId: u.id, amount });
            u.hp -= amount; u.parts.torso.hp = Math.max(1, Math.min(u.parts.torso.hp, u.hp));
            b.emit({ t: 'damage', unitId: u.id, part: 'torso', amount, element: null, source: 'martyrs_cup', armor: u.parts.torso.armor });
            break;
        }
        case 'vacuum_jar': {
            const inside = (x, y, z) => Math.hypot(x - to.x, y - to.y) <= a.radius && Math.abs(z - to.z) <= 3, gone = [];
            for (const [kind, map] of [['extinguish', b.field.fires], ['smoke-cleared', b.field.smoke]]) for (const k of [...map.keys()]) { const [x, y, z] = k.split(',').map(Number); if (inside(x, y, z)) { map.delete(k); gone.push({ t: kind, x, y, z }); } }
            for (const [k, v] of [...b.field.surfaces]) { const [x, y, z] = k.split(',').map(Number); if (v.effect === 'burning' && inside(x, y, z)) { b.field.surfaces.delete(k); gone.push({ t: 'surface', x, y, z, effect: null }); } }
            for (const o of b.units) if (alive(o) && inside(o.x, o.y, o.z)) removeStatus(o, 'burning');
            b.emit({ t: 'elements', element: 'anemo', changes: gone });
            break;
        }
        case 'visitors_ear':
            b.emit({ t: 'scan', sense: 'trace', unitId: u.id, contacts: near(b, u, b.enemiesOf(u), a.range).map(e => ({ enemyId: e.id, x: e.x, y: e.y, z: e.z, r: 0.8, drone: !!e.drone })), range: a.range, round: b.round, until: b.round + 1 });
            break;
    }
}

export function drag(b, toward, unit, squares) {
    const gap = Math.max(Math.abs(toward.x - unit.x), Math.abs(toward.y - unit.y)) - 1;
    if (gap > 0) b.knockback(unit, toward.x - unit.x, toward.y - unit.y, Math.min(squares, Math.ceil(gap)));
}
