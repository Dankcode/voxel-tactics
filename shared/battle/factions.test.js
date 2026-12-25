import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, sanitizeDesc } from '../session/Scenarios.js';
import { ENEMIES, ABILITIES } from '../content/units.js';
import { WEAPONS } from '../content/weapons.js';
import { BANDS, FACTION_ENEMIES, FACTION_MAPS } from '../content/factions.js';
import { GARRISONS } from '../content/garrisons.js';
import { WORLDS } from '../build/Worlds.js';
import { createUnit, alive, hasStatus, foes, accuracyMult } from './Units.js';
import { decide, runAiSide } from './Ai.js';
import { enemyThreats } from './EnemyAi.js';
import { marksOf } from './Strange.js';

function lot(seed = 3) {
    const b = createBattle(sanitizeDesc({ scenario: 'operation', operation: { plot: 'downtown' }, seed, squad: ['grenadier'], test: null })), w = b.store;
    b.units = b.units.filter(u => u.side === 'player'); b.fresh = null;
    const flat = (x, y) => w.surfaces(x, y).find(s => s.headroom >= 2 && Math.abs(s.z - w.datum) < 0.4 && (s.clear ?? 9) > 7);
    let best = null;
    for (let y = 8; y < w.depth - 8; y++) for (let x = 2; x < w.width - 2; x++) { let n = 0; while (flat(x + n, y) && [-2, -1, 1, 2].every(k => flat(x + n, y + k)) && (!n || !w.between(flat(x + n - 1, y), flat(x + n, y)).wall) && n < 18) n++; if (!best || n > best.n) best = { n, x, y }; }
    assert.ok(best.n >= 12, `open run of ${best.n}`);
    const spot = (k, side = 0) => { const s = flat(best.x + k, best.y + side); return { x: s.x, y: s.y, z: s.z }; };
    const add = (type, k, side = 0, more = {}) => { const u = createUnit(type, 'enemy', spot(k, side), `t${b.units.length}`, { group: b.units.length, extra: { alerted: true, scattered: true, ...more } }); b.units.push(u); return u; };
    const u = b.unit('p0'); Object.assign(u, spot(0)); u.ap = 9; b.squadConcealed = false;
    return { b, u, add, spot };
}
const turn = y => { y.b.apply({ type: 'endTurn', side: 'player' }); };
const back = y => { y.b.apply({ type: 'endTurn', side: 'enemy' }); };

test('every new enemy belongs to a faction, carries real arms and skills and says what it does', () => {
    for (const d of Object.values(FACTION_ENEMIES)) {
        assert.equal(ENEMIES[d.id], d); assert.ok(BANDS[d.band], d.id); assert.ok(d.role.length > 20, d.id);
        for (const w of d.weapons) assert.ok(WEAPONS[w], `${d.id} ${w}`); for (const a of d.abilities) assert.ok(ABILITIES[a], `${d.id} ${a}`);
    }
    for (const g of Object.values(GARRISONS)) for (const t of g.squads.flat()) assert.ok(ENEMIES[t], t);
    for (const [id, list] of Object.entries(FACTION_MAPS)) { assert.ok(WORLDS.some(w => w.id === id), id); assert.ok(list.length >= 2 && list.length <= 3); for (const g of list) assert.ok(GARRISONS[g], g); }
    assert.ok(Object.values(FACTION_MAPS).filter(l => l.length === 3).length >= 6);
});

test('maps with three factions hold all three, each kept to its own side of the map', () => {
    for (const id of ['quiet-spring', 'red-colony']) {
        const b = createBattle(sanitizeDesc({ scenario: `world-${id}`, seed: 4, squad: ['vanguard'] }));
        assert.equal(b.bands.length, 3, `${id} ${b.bands}`); assert.ok(b.mixed);
        const pods = new Map(); for (const e of b.unitsOf('enemy')) { if (pods.has(e.group)) assert.equal(pods.get(e.group), e.band); pods.set(e.group, e.band); }
    }
    const one = createBattle(sanitizeDesc({ scenario: 'world-whalefall', seed: 4, squad: ['vanguard'] })); assert.equal(one.mixed, false);
});

test('rival factions are enemies of each other, and the same faction is not', () => {
    const y = lot(), a = y.add('cordon_rifle', 4), c = y.add('cordon_shield', 5, 1), r = y.add('shambler', 9);
    assert.ok(foes(a, r) && !foes(a, c) && foes(a, y.u) && foes(r, y.u));
    assert.deepEqual(y.b.friendsOf(a).map(o => o.id).sort(), [a.id, c.id].sort()); assert.ok(y.b.enemiesOf(r).includes(y.u));
    const hp = r.hp; turn(y); a.ap = 2; assert.ok(y.b.apply({ type: 'shoot', unitId: a.id, weaponId: a.weapon, aim: { unitId: r.id, part: 'torso' } }).ok); assert.ok(r.hp <= hp);
});

test('a pod that has not found the squad fights a rival it sees and still knows nothing of the squad', () => {
    const y = lot(), a = y.add('cordon_rifle', 6, 0, { alerted: false }), r = y.add('shambler', 9, 0, { alerted: false });
    y.b.squadConcealed = true; turn(y); a.ap = 2; a.alerted = r.alerted = false;
    const seen = enemyThreats(y.b, a); assert.deepEqual(seen.map(t => t.u.id), [r.id]);
    const i = decide(y.b, a); assert.ok(i && (i.type !== 'shoot' || i.aim.unitId === r.id), JSON.stringify(i)); assert.equal(a.alerted, false);
    y.b.noise(r.x, r.y, r.z, 16, r); assert.equal(a.alerted, false); assert.ok(a.investigate);
});

test('a blast close by knocks people over: one action point lost, overwatch gone, never two rounds running', () => {
    const y = lot(), r = y.add('cordon_rifle', 7); r.maxHp = r.hp = r.parts.torso.hp = r.parts.torso.max = 300; r.overwatch = { weaponId: r.weapon, range: 20 };
    const boom = (dx = -1.2) => y.b.explode({ x: r.x + 0.5 + dx, y: r.y + 0.5, h: r.z + 1.5, radius: 2.6, power: 10, damage: 12, knockback: 1, by: 'p0' });
    const from = r.x; boom(); assert.ok(hasStatus(r, 'floored')); assert.equal(r.overwatch, null); assert.ok(r.x > from);
    turn(y); assert.equal(r.ap, r.maxAp - 1); assert.ok(!hasStatus(r, 'floored')); assert.ok(y.b.log.some(e => e.t === 'stand' && e.unitId === r.id));
    boom(); assert.ok(!hasStatus(r, 'floored') && hasStatus(r, 'shaken'), 'not twice in a row');
});

test('the shock ring shakes people who are not hurt and does not cancel their overwatch', () => {
    const y = lot(), r = y.add('cordon_rifle', 8); r.overwatch = { weaponId: r.weapon, range: 20 }; const aim = accuracyMult(r), hp = r.hp;
    y.b.explode({ x: r.x - 3.6, y: r.y + 0.5, h: r.z + 1.5, radius: 2.4, power: 12, damage: 12, knockback: 2, by: 'p0' });
    assert.equal(r.hp, hp); assert.ok(hasStatus(r, 'shaken')); assert.ok(accuracyMult(r) < aim); assert.ok(r.overwatch);
});

test('braced people and drones keep their feet', () => {
    const y = lot(), r = y.add('cordon_shield', 7), d = y.add('gun_drone', 9); y.b.giveStatus(r, 'braced', 2);
    assert.equal(y.b.floor(r), false); assert.equal(y.b.floor(d), false); assert.ok(!hasStatus(r, 'floored'));
});

test('a shambler gets up again two rounds later, unless it was shot in the head or burning', () => {
    const y = lot(), a = y.add('shambler', 6), h = y.add('shambler', 8, 1), f = y.add('shambler', 10); y.add('cordon_shield', 11, 2).hp = 30;
    y.b.dealDamage(a, 'torso', 99, { pierce: 99, source: 'p0' }); y.b.dealDamage(h, 'head', 99, { pierce: 99, source: 'p0' }); y.b.giveStatus(f, 'burning'); y.b.dealDamage(f, 'torso', 99, { pierce: 99, source: 'p0' });
    assert.ok(!alive(a) && !alive(h) && !alive(f)); assert.ok(a.risesAt && !h.risesAt && !f.risesAt);
    for (let i = 0; i < 3; i++) { turn(y); back(y); }
    const up = y.b.units.filter(u => u.risen); assert.equal(up.length, 1); assert.equal(up[0].band, 'risen'); assert.ok(a.gone);
    y.b.dealDamage(up[0], 'torso', 99, { pierce: 99, source: 'p0' }); assert.ok(!up[0].risesAt, 'only once');
});

test('whoever the risen kill joins them, but never one of the squad', () => {
    const y = lot(), z = y.add('runner', 6), m = y.add('cordon_rifle', 7); y.add('cordon_shield', 11, 2);
    y.b.dealDamage(m, 'torso', 99, { pierce: 99, source: z.id }); assert.ok(m.risesAt);
    const p = createUnit('vanguard', 'player', y.spot(3, 1), 'px'); y.b.units.push(p); y.b.dealDamage(p, 'torso', 99, { pierce: 99, source: z.id }); assert.ok(!p.risesAt);
});

test('a bloater bursts, shoves and poisons', () => {
    const y = lot(), z = y.add('bloater', 6), m = y.add('cordon_rifle', 7); y.add('cordon_shield', 12, 2);
    y.u.weapon = y.u.weapons[0]; y.b.dealDamage(z, 'torso', 99, { pierce: 99, source: 'p0' }); y.b.settleLater();
    assert.ok(hasStatus(m, 'poisoned')); assert.ok(m.x > y.spot(7).x || !alive(m)); assert.ok(z.gone);
});

test('a howler takes a turn to draw breath, can be interrupted, and then knocks everyone down', () => {
    for (const hurt of [false, true]) {
        const y = lot(), z = y.add('howler', 4); y.b.visible = new Set([z.id]); turn(y); z.ap = 2;
        const i = decide(y.b, z); assert.equal(i.abilityId, 'howl'); assert.ok(y.b.apply(i).ok); assert.ok(z.winding); assert.equal(marksOf(y.b).length, 1); assert.ok(!hasStatus(y.u, 'floored'));
        back(y); if (hurt) { y.b.dealDamage(z, 'torso', 12, { pierce: 99, source: 'p0' }); assert.equal(z.winding, null); continue; }
        turn(y); z.ap = 2; const from = y.u.x; assert.ok(y.b.apply(decide(y.b, z)).ok); assert.ok(hasStatus(y.u, 'floored')); assert.ok(y.u.x < from || y.b.log.some(e => e.source === 'impact'));
        back(y); assert.equal(y.u.ap, y.u.maxAp - 1);
    }
});

test('a gatebreaker marks its line first and then runs it', () => {
    const y = lot(), z = y.add('gatebreaker', 7); y.b.visible = new Set([z.id]); turn(y); z.ap = 2;
    const i = decide(y.b, z); assert.equal(i?.abilityId, 'batter', JSON.stringify(i)); y.b.apply(i); assert.ok(marksOf(y.b)[0].cells.length >= 5);
    back(y); y.u.hp = 30; turn(y); z.ap = 2; const from = z.x; assert.ok(y.b.apply(decide(y.b, z)).ok); assert.ok(from - z.x >= 3); assert.ok(y.u.hp < 30);
});

test('a lampjaw draws in whoever sees its light; a hush hound only moves on noise', () => {
    const y = lot(), z = y.add('lampjaw', 7), h = y.add('hush_hound', 11, 1); y.u.facing = 'e'; turn(y);
    h.ap = 2; h.investigate = null; assert.equal(decide(y.b, h), null); y.b.noise(y.u.x, y.u.y, y.u.z, 20, y.u); h.ap = 2; assert.equal(decide(y.b, h)?.type, 'move');
    const from = y.u.x; back(y); assert.equal(y.u.x, from + 2); assert.ok(y.b.log.some(e => e.lamp)); assert.ok(alive(z));
});

test('a corner thief steps next to someone alone and not next to someone with company', () => {
    const y = lot(), z = y.add('corner_thief', 8); turn(y); z.ap = 2;
    const i = decide(y.b, z); assert.equal(i?.abilityId, 'shadow_step', JSON.stringify(i)); 
    y.b.units.push(createUnit('vanguard', 'player', y.spot(1, 1), 'px')); assert.notEqual(decide(y.b, z)?.abilityId, 'shadow_step');
});

test('three factions fight it out the same way every time', () => {
    const play = () => { const b = createBattle(sanitizeDesc({ scenario: 'world-quiet-spring', seed: 5, squad: ['vanguard', 'grenadier'] })); for (let i = 0; i < 3 && !b.outcome; i++) { runAiSide(b, 'player'); if (b.activeSide === 'player') b.apply({ type: 'endTurn', side: 'player' }); if (!b.outcome) runAiSide(b, 'enemy'); } return b.hash(); };
    assert.equal(play(), play());
});
