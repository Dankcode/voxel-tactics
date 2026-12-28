import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBattle, sanitizeDesc } from '../session/Scenarios.js';
import { trialsWon } from '../session/Trials.js';
import { JEWELS, KEYSTONES, LINES, WRECKING, jewelsFor } from '../content/jewels.js';
import { UNIQUE_ARMS, UNIQUE_GEAR } from '../content/uniques.js';
import { TRIALS } from '../content/workshop.js';
import { CLASSES } from '../content/units.js';
import { MOST_BLASTS, acting } from './Jewels.js';
import { WEAR, sanitizeKit, socketsOf, defaultWear } from './Kit.js';
import { armOf } from './FireControl.js';
import { skillOf } from './Perks.js';
import { hasStatus } from './Units.js';

const YARD = JSON.parse(readFileSync(new URL('./fixtures/yard.json', import.meta.url), 'utf8'));
function face(b) {
    const w = b.store, size = q => (q.box[2] - q.box[0]) * (q.box[3] - q.box[1]), head = b.mission.buildings.find(q => q.name === 'Strip mall')?.id, home = w.build.buildings.find(q => q.id === head) || [...w.build.buildings].sort((p, q) => size(q) - size(p))[0], mid = [(home.box[0] + home.box[2]) / 2, (home.box[1] + home.box[3]) / 2];
    const walls = w.parts.filter(p => p.building === home.id && p.kind === 'wall' && p.outer && p.level === 0 && !p.low && !p.parapet).map(p => { const q = w.boxOf(p); return { c: [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2], flat: q[2] - q[0] > q[3] - q[1] }; }).sort((p, q) => Math.hypot(p.c[0] - mid[0], p.c[1] - mid[1]) - Math.hypot(q.c[0] - mid[0], q.c[1] - mid[1]));
    for (const q of walls) {
        const n = q.flat ? [0, Math.sign(q.c[1] - mid[1]) || 1] : [Math.sign(q.c[0] - mid[0]) || 1, 0];
        const at = k => { const x = Math.floor(q.c[0] + n[0] * k), y = Math.floor(q.c[1] + n[1] * k), s = w.surfaces(x, y).find(s => s.headroom >= 2 && Math.abs(s.z + 1 - home.floors[0]) < 1.5); return s && { x, y, z: s.z }; };
        const [foot, out, inside] = [at(1), at(5), at(-1.6)];
        if (foot && out && inside && b.sightLine({ x: out.x + 0.5, y: out.y + 0.5, h: out.z + 2.5 }, { x: foot.x + 0.5, y: foot.y + 0.5, h: foot.z + 1.5 })) return { foot, out, inside, mark: { x: q.c[0], y: q.c[1], h: foot.z + 2.2 } };
    }
    throw Error('no wall to stand at');
}
function yard(kit, { type = 'grenadier', primary = null, items = { powder_bomb: 3 }, squad = [type], place = null } = {}) {
    const b = createBattle(sanitizeDesc({ ...(place ? { scenario: 'operation', operation: { plot: place[0] }, seed: place[1] } : { scenario: 'builder', map: YARD, seed: 1 }), squad, kits: [kit], ...(primary ? { primaries: [primary] } : {}) })), u = b.unit('p0'), F = face(b);
    let i = 0; for (const e of b.unitsOf('enemy')) { e.scattered = true; e.hp = e.maxHp = e.parts.torso.hp = e.parts.torso.max = 400; e.inventory = []; e.items = {}; if (i++) { const s = b.store.surfaces(1 + i * 2, 1).find(q => q.headroom >= 2); if (s) Object.assign(e, { x: s.x, y: s.y, z: s.z }); } }
    b.updateVisibility(); Object.assign(u, F.out); const foe = b.unitsOf('enemy')[0]; Object.assign(foe, F.inside);
    u.inventory = Object.entries(items).flatMap(([id, n]) => Array.from({ length: n }, (_, k) => ({ id: `${id}${k}`, itemId: id, x: (k % 3) * 2, y: Math.floor(k / 3) * 2, rotated: false })));
    u.items = { ...items }; u.ap = 9; u.will = 20; b.ruinSpent = -400; b.updateVisibility();
    return { b, u, foe, F };
}
function meet(y, gap = 3) {
    for (let r = gap; r <= gap + 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const s = y.b.store.inBounds(y.F.out.x + dx, y.F.out.y + dy, 0) && y.b.store.surfaces(y.F.out.x + dx, y.F.out.y + dy).find(q => q.headroom >= 2 && Math.abs(q.z - y.F.out.z) < 0.3); if (!s || y.b.occupant(s.x, s.y, s.z)) continue;
        Object.assign(y.foe, { x: s.x, y: s.y, z: s.z }); if (!y.b.sees(y.u, y.foe)) continue;
        y.b.updateVisibility(); Object.assign(y.foe, { x: s.x, y: s.y, z: s.z }); y.b.visible.add(y.foe.id); return y;
    }
    throw Error('nowhere to meet');
}
const go = (y, intent) => { const r = y.b.apply({ unitId: 'p0', ...intent }); assert.ok(r.ok, `${intent.type} ${intent.abilityId || ''}: ${r.reason}`); return r.events; };
const lob = (y, to = y.F.foot) => { const v = y.b.stats.voxelsDestroyed, events = go(y, { type: 'throw', itemId: 'powder_bomb', to }); return { events, pieces: y.b.stats.voxelsDestroyed - v, blasts: events.filter(e => e.t === 'explosion').length }; };
const fire = y => { const v = y.b.stats.voxelsDestroyed, events = go(y, { type: 'shoot', weaponId: y.u.weapons[0], aim: { unitId: y.foe.id, part: 'torso' } }); return { events, pieces: y.b.stats.voxelsDestroyed - v, blasts: events.filter(e => e.t === 'explosion').length, hits: events.filter(e => e.t === 'shot').flatMap(e => e.projectiles).filter(p => p.unitId).length }; };
const wreck = (y, abilityId, to = y.F.inside) => { const v = y.b.stats.voxelsDestroyed, events = go(y, { type: 'ability', abilityId, to }); return { events, pieces: y.b.stats.voxelsDestroyed - v }; };
const thrown = (...ids) => lob(yard({ jewels: { throw: ids } }));

test('every jewel, keystone and one-of-a-kind item says what it gives, what it costs and how it is opened', () => {
    for (const j of [...Object.values(JEWELS), ...Object.values(KEYSTONES)]) { assert.ok(j.gain && j.cost, j.id); assert.ok(j.trial === null || TRIALS[j.trial], j.id); }
    for (const w of Object.values(UNIQUE_ARMS)) assert.ok(w.text && TRIALS[w.trial], w.name);
    for (const g of UNIQUE_GEAR) { assert.ok(WEAR[g[2]].includes(g[0]), g[0]); assert.ok(g[6].text && (g[6].trial === null || TRIALS[g[6].trial]), g[0]); }
    for (const id of Object.keys(UNIQUE_ARMS)) assert.ok(Object.values(CLASSES).some(c => [...(c.primaryOptions || []), ...(c.sideOptions || [])].includes(id)), id);
    for (const line of Object.keys(LINES)) assert.ok(jewelsFor(line).filter(j => !j.trial).length >= 4, `${line} has something to start with`);
    for (const id of Object.keys(TRIALS)) assert.ok([...Object.values(JEWELS), ...Object.values(KEYSTONES)].some(j => j.trial === id), `${id} opens a jewel or a keystone`);
    for (const id of Object.keys(WRECKING)) assert.ok(UNIQUE_GEAR.some(g => g[6].perk.grants?.includes(id)), id);
});

test('kits accept only jewels that fit, as many as there are sockets', () => {
    const kit = (jewels, more = {}) => sanitizeKit('vanguard', { jewels, ...more }), bad = (...a) => assert.throws(() => kit(...a), /Invalid kit/);
    assert.deepEqual(kit({ throw: ['cluster_stone'] }).jewels, { throw: ['cluster_stone'] }); assert.equal(kit({ gun: [] }).jewels, undefined);
    bad({ throw: ['powder_seed'] }); bad({ gun: ['cluster_stone', 'cluster_stone'] }); bad({ throw: ['ember_heart', 'frost_heart'] }); bad({ gun: ['nope'] }); bad({ gun: 'cluster_stone' }); bad({ gun: ['toString'] });
    const four = ['cluster_stone', 'echo_stone', 'swollen_core', 'giants_stride'];
    bad({ throw: four }); assert.equal(kit({ throw: four }, { worn: { rig: 'rig_bandolier' } }).jewels.throw.length, 4); bad({ gun: four.slice(0, 3) }, { worn: { rig: 'rig_bandolier' } });
    assert.equal(socketsOf({ ...defaultWear('vanguard'), armor: 'armor_jeweller', helmet: 'helmet_third_eye' }, 'skill'), 6);
    assert.throws(() => sanitizeKit('vanguard', { keystone: 'nope' }), /keystone/);
});

test('blast jewels: more blasts, wider ones, and more of the building gone', () => {
    const plain = thrown(); assert.equal(plain.blasts, 1); assert.ok(plain.pieces > 0);
    assert.equal(thrown('cluster_stone').blasts, 6); assert.ok(thrown('cluster_stone').pieces > plain.pieces);
    assert.equal(thrown('echo_stone').blasts, 3); assert.ok(thrown('echo_stone').pieces > plain.pieces);
    assert.equal(thrown('giants_stride').blasts, 5); assert.ok(thrown('swollen_core').pieces > plain.pieces);
    assert.ok(thrown('root_drill').blasts >= 2); assert.ok(thrown('root_drill').pieces > plain.pieces);
    const all = thrown('cluster_stone', 'echo_stone', 'giants_stride'); assert.equal(all.blasts, MOST_BLASTS); assert.ok(all.pieces > 3 * plain.pieces);
    const line = thrown('giants_stride').events.filter(e => e.t === 'explosion'); for (let i = 1; i < line.length; i++) assert.ok(Math.abs(Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y) - 2) < 0.01);
    assert.equal(thrown('ember_heart').events.find(e => e.t === 'explosion').element, 'pyro'); assert.equal(thrown('frost_heart').events.find(e => e.t === 'explosion').element, 'cryo');
    const dense = thrown('dead_weight').events.find(e => e.t === 'explosion'); assert.ok(dense.radius < 2);
});

test('the preview shows the blasts a throw will make', () => {
    const y = yard({ jewels: { throw: ['giants_stride', 'echo_stone'] } }), pv = y.b.throwPreview(y.u, 'powder_bomb', y.F.foot);
    assert.equal(pv.blasts, 15); assert.equal(pv.spots.length, 4); const bare = yard(null), was = bare.b.throwPreview(bare.u, 'powder_bomb', bare.F.foot); assert.ok(pv.cells.length > was.cells.length); assert.equal(was.blasts, undefined);
});

test('domino bone and house of cards keep a collapse going', () => {
    const plain = thrown('cluster_stone', 'root_drill').pieces, falls = thrown('cluster_stone', 'root_drill', 'domino_bone'); assert.ok(falls.pieces > plain, `${falls.pieces} > ${plain}`); assert.ok(falls.blasts <= MOST_BLASTS);
    const cards = lob(yard({ keystone: 'house_of_cards' })); assert.ok(cards.pieces >= 3 * thrown().pieces);
});

test('rubble pays: action points, hit points, splinters, armour, wider blasts', () => {
    const eat = yard({ jewels: { throw: ['rubble_eater', 'cluster_stone', 'swollen_core'] } }), ap = eat.u.ap, n = lob(eat).pieces; assert.equal(eat.u.ap, ap - 2 + Math.min(3, Math.floor(n / 12))); assert.ok(n >= 12);
    const drink = yard({ jewels: { throw: ['dust_lung', 'cluster_stone'] } }); drink.u.hp = 10; drink.u.parts.torso.hp = 10; const got = lob(drink).events.find(e => e.t === 'spoils'); assert.ok(got.hp >= 1);
    const glass = yard({ jewels: { throw: ['splinter_glass', 'cluster_stone'] } }), hit = lob(glass); assert.ok(hit.events.find(e => e.t === 'splinters').to.length >= 2);
    const stone = yard({ keystone: 'stone_skin' }); assert.equal(stone.u.parts.torso.armor, 0); stone.u.broken = 19; lob(stone); assert.equal(stone.u.parts.torso.armor, 1);
    const seed = yard({ jewels: { throw: ['avalanche_seed'] } }), small = seed.b.throwPreview(seed.u, 'powder_bomb', seed.F.foot).radius; seed.u.broken = 400; assert.ok(Math.abs(seed.b.throwPreview(seed.u, 'powder_bomb', seed.F.foot).radius / small - 2) < 0.01);
    const engine = yard({ keystone: 'ruin_engine', jewels: { throw: ['cluster_stone'] } }); assert.equal(engine.u.maxAp, 2); const was = engine.u.ap, broke = lob(engine).pieces; assert.equal(engine.u.ap, was - 2 + Math.min(12, Math.floor(broke / 6)));
});

test('throw jewels: a second target, a slow fuse, arriving with it, and the pull', () => {
    const two = yard({ jewels: { throw: ['both_hands'] } }); two.b.visible.add(two.foe.id); assert.equal(lob(two, { x: two.F.out.x + 3, y: two.F.out.y, z: two.F.out.z }).blasts, 2);
    const slow = yard({ jewels: { throw: ['slow_fuse'] } }); assert.equal(lob(slow).blasts, 0); assert.equal(slow.b.fuses.length, 1); const held = slow.b.stats.voxelsDestroyed;
    slow.b.apply({ type: 'endTurn', side: 'player' }); assert.equal(slow.b.stats.voxelsDestroyed, held); slow.b.apply({ type: 'endTurn', side: 'enemy' }); assert.equal(slow.b.fuses.length, 0); assert.ok(slow.b.stats.voxelsDestroyed > held + thrown().pieces);
    const ride = yard({ jewels: { throw: ['follow_through'] } }), hp = ride.u.hp, to = { x: ride.F.out.x + 3, y: ride.F.out.y, z: ride.F.out.z }; lob(ride, to); assert.ok(Math.hypot(ride.u.x - to.x, ride.u.y - to.y) <= 2.3); assert.equal(ride.u.hp, hp);
    const pull = yard({ jewels: { throw: ['undertow_pearl'] } }); Object.assign(pull.foe, { x: pull.F.out.x + 6, y: pull.F.out.y, z: pull.F.out.z }); const e = lob(pull, { x: pull.F.out.x + 3, y: pull.F.out.y, z: pull.F.out.z }).events; assert.ok(e.some(q => q.t === 'burst')); assert.ok(pull.foe.x < pull.F.out.x + 6);
});

test('giant’s temper throws people through walls', () => {
    const y = yard({ jewels: { throw: ['giants_temper'] } }), at = { ...y.F.foot }; Object.assign(y.foe, y.F.foot); lob(y, { x: at.x + Math.sign(y.F.out.x - at.x) * 2, y: at.y + Math.sign(y.F.out.y - at.y) * 2, z: at.z });
    const flew = Math.hypot(y.foe.x - at.x, y.foe.y - at.y), plain = yard(null); Object.assign(plain.foe, plain.F.foot); lob(plain, { x: at.x + Math.sign(y.F.out.x - at.x) * 2, y: at.y + Math.sign(y.F.out.y - at.y) * 2, z: at.z });
    assert.ok(flew > Math.hypot(plain.foe.x - at.x, plain.foe.y - at.y) + 1, `flew ${flew}`);
    const wall = yard(null), v = wall.b.stats.voxelsDestroyed, dir = [Math.sign(wall.F.inside.x - wall.F.foot.x), Math.sign(wall.F.inside.y - wall.F.foot.y)]; Object.assign(wall.foe, wall.F.foot); wall.b.act = { u: wall.u, mods: { fling: 5 }, bodies: [], kills: [] }; wall.b.knockback(wall.foe, ...dir, 6); wall.b.act = null;
    assert.ok(wall.b.stats.voxelsDestroyed > v); assert.ok(wall.foe.hp <= 394); assert.ok(Math.hypot(wall.foe.x - wall.F.foot.x, wall.foe.y - wall.F.foot.y) >= 2);
});

test('raw nerve answers the first wound of the round and spares the thrower', () => {
    const y = yard({ jewels: { throw: ['raw_nerve'] } }), n = y.u.items.powder_bomb; y.b.dealDamage(y.u, 'torso', 6, { pierce: 9, source: y.foe.id }); const hp = y.u.hp;
    y.b.dealDamage(y.u, 'torso', 1, { pierce: 9, source: y.foe.id }); assert.equal(y.b.later.length, 1);
    const events = go(y, { type: 'face', facing: 'n' }); assert.equal(events.filter(e => e.t === 'explosion').length, 1); assert.ok(y.u.hp >= hp - 1); assert.equal(y.u.items.powder_bomb, n);
});

test('weapon jewels: exploding rounds, drilling, skipping, burning candles, second hand', () => {
    const close = (kit, o) => meet(yard(kit, o));
    const seed = fire(close({ jewels: { gun: ['powder_seed'] } })); assert.ok(seed.blasts >= 1); assert.equal(fire(close(null)).blasts, 0);
    const one = close({ jewels: { gun: ['cluster_stone'] } }); assert.equal(fire(one).blasts, 6);
    const w = armOf(yard({ jewels: { gun: ['powder_seed'] } }).u, 'repeater'), bare = armOf(yard(null).u, 'repeater'); assert.ok(Math.abs(w.damage / bare.damage - 0.7) < 0.01); assert.ok(w.noise > bare.noise);
    const bore = yard({ jewels: { gun: ['bore_stone'] } }), v = bore.b.stats.voxelsDestroyed; go(bore, { type: 'shoot', weaponId: bore.u.weapons[0], aim: { point: { x: bore.F.foot.x + 0.5, y: bore.F.foot.y + 0.5, h: bore.F.foot.z + 2.2 } } }); assert.ok(bore.b.stats.voxelsDestroyed > v);
    const chain = close({ jewels: { gun: ['skipping_stone'] } }), more = chain.b.unitsOf('enemy')[1]; Object.assign(more, { x: chain.foe.x + 2, y: chain.foe.y, z: chain.foe.z }); assert.ok(fire(chain).events.some(e => e.t === 'arc')); assert.ok(more.hp < 400);
    const candle = close({ jewels: { gun: ['corpse_candle'] } }); candle.foe.hp = 1; candle.foe.parts.torso.hp = 1; assert.ok(fire(candle).blasts >= 1);
    const hand = close({ jewels: { gun: ['second_hand'] } }), next = hand.b.unitsOf('enemy')[1], had = hand.u.items.powder_bomb; Object.assign(next, { x: hand.foe.x + 5, y: hand.foe.y, z: hand.foe.z }); hand.foe.hp = 1; hand.foe.parts.torso.hp = 1; fire(hand); assert.ok(next.hp < 400); assert.equal(hand.u.items.powder_bomb, had);
});

test('skill jewels: aftershock spares the squad, second voice happens twice, skills can explode', () => {
    const quake = yard({ jewels: { skill: ['aftershock'] } }, { type: 'vanguard' }); Object.assign(quake.u, quake.F.foot); const hp = quake.u.hp, v = quake.b.stats.voxelsDestroyed; go(quake, { type: 'ability', abilityId: 'dash' }); assert.ok(quake.b.stats.voxelsDestroyed > v); assert.equal(quake.u.hp, hp); assert.equal(quake.u.will, 20 - 3);
    const twice = yard({ jewels: { skill: ['second_voice'] } }, { type: 'vanguard' }), one = yard(null, { type: 'vanguard' }); for (const y of [twice, one]) go(y, { type: 'ability', abilityId: 'dash' }); assert.equal(twice.u.moveOnlyAp, 2 * one.u.moveOnlyAp);
    const pop = yard({ jewels: { skill: ['cluster_stone'] } }, { type: 'vanguard' }); assert.equal(go(pop, { type: 'ability', abilityId: 'dash' }).filter(e => e.t === 'explosion').length, 6);
});

test('keystones rewrite the rules', () => {
    const both = yard({ keystone: 'both_ends' }); assert.equal(both.u.maxAp, 6); both.b.startSide('player'); assert.equal(both.u.ap, 6); assert.equal(both.u.hp, 26);
    const live = yard({ keystone: 'live_fuse' }), n = live.u.items.powder_bomb; lob(live); assert.equal(live.u.ap, 9); assert.equal(live.u.hp, 25); assert.equal(live.u.items.powder_bomb, n); live.u.hp = 5; assert.equal(live.b.validate({ type: 'throw', unitId: 'p0', itemId: 'powder_bomb', to: live.F.foot }), 'too_hurt');
    const saint = yard({ keystone: 'paper_saint' }); assert.equal(saint.u.maxHp, 15); assert.equal(saint.u.parts.torso.armor, 0); assert.equal(armOf(saint.u, 'repeater').damage, 2 * armOf(yard(null).u, 'repeater').damage);
    const storm = yard({ keystone: 'eye_of_the_storm' }); storm.b.explode({ x: storm.u.x + 0.5, y: storm.u.y + 0.5, h: storm.u.z + 1.5, radius: 2, damage: 20, power: 0 }); assert.equal(storm.u.hp, 30);
    const free = yard({ keystone: 'free_hands' }, { type: 'vanguard' }); for (const id of free.u.abilities) assert.equal(skillOf(free.u, id).ap, 0); assert.equal(skillOf(free.u, 'recon_scan').ap, 1);
    const blood = yard({ keystone: 'blood_chamber' }), ammo = blood.u.ammo.repeater; fire(meet(blood)); assert.equal(blood.u.ammo.repeater, ammo); assert.equal(blood.u.hp, 28);
    const dead = yard({ keystone: 'dead_mans_switch' }); go(dead, { type: 'face', facing: 'n' }); dead.b.dealDamage(dead.u, 'torso', 99, { pierce: 99, source: dead.foe.id }); assert.equal(dead.u.hp, 1); assert.equal(go(dead, { type: 'face', facing: 's' }).filter(e => e.t === 'explosion').length, 1); dead.b.dealDamage(dead.u, 'torso', 99, { pierce: 99, source: dead.foe.id }); assert.ok(dead.u.dead);
    const sky = yard({ keystone: 'falling_sky' }), calm = yard(null); for (const y of [sky, calm]) y.b.bury([{ kind: 'floor', from: y.foe.z + 4, to: y.foe.z + 1, box: [y.foe.x, y.foe.y, y.foe.x + 1, y.foe.y + 1] }]); assert.equal(sky.b.act, null); assert.equal(sky.foe.hp, calm.foe.hp); const drop = { kind: 'floor', from: sky.foe.z + 4, to: sky.foe.z + 1, box: [sky.foe.x, sky.foe.y, sky.foe.x + 1, sky.foe.y + 1] }; for (const p of Object.values(sky.foe.parts)) p.armor = 0; const light = sky.foe.hp; sky.b.bury([drop]); const once = light - sky.foe.hp; acting(sky.b, sky.u, 'throw', () => sky.b.bury([drop])); assert.equal(light - once - sky.foe.hp, 4 * once);
    const wall = yard({ keystone: 'nothing_stands' }), plain = yard(null); assert.equal(armOf(wall.u, 'repeater').breaks, true); assert.ok(!armOf(plain.u, 'repeater').breaks); const gone = y => { const solid = y.b.store.parts.filter(p => p.kind === 'wall' && !p.broken).length; go(y, { type: 'shoot', weaponId: 'repeater', aim: { point: y.F.mark } }); return solid - y.b.store.parts.filter(p => p.kind === 'wall' && !p.broken).length; }; assert.equal(gone(plain), 0); assert.ok(gone(wall) > 0);
    const land = yard({ keystone: 'landslide', worn: { rig: 'rig_quarry' } }); land.b.ruinSpent = land.b.stats.voxelsDestroyed + 30 - 8; assert.equal(land.b.validate({ type: 'ability', unitId: 'p0', abilityId: 'hurl', to: land.F.inside }), null);
});

test('wrecking skills spend ruin and take buildings apart', () => {
    const gear = { wrecking_ball: { armor: 'armor_wrecker' }, fault_line: { armor: 'armor_tectonic' }, skyfall: { legs: 'legs_meteor' }, hollow: { helmet: 'helmet_hollow' }, hurl: { rig: 'rig_quarry' }, bring_down: { backpack: 'pack_blueprints' } };
    for (const [id, worn] of Object.entries(gear)) {
        const y = yard({ worn }); assert.ok(y.u.abilities.includes(id)); y.b.ruinSpent = y.b.stats.voxelsDestroyed + 30; assert.equal(y.b.validate({ type: 'ability', unitId: 'p0', abilityId: id, to: y.F.inside }), 'no_ruin', id);
        y.b.ruinSpent = -400; let to = y.F.inside; if (id === 'skyfall') { const s = y.b.store.surfaces(y.F.inside.x, y.F.inside.y).filter(q => q.headroom >= 2).at(-1); to = { x: s.x, y: s.y, z: s.z }; Object.assign(y.foe, y.F.foot); }
        const done = wreck(y, id, to); assert.ok(done.pieces >= (id === 'bring_down' ? 12 : 3), `${id} broke ${done.pieces}`); assert.ok(y.b.ruin < 200 || y.b.ruinSpent > -400);
        assert.ok(y.b.store.surfaces(y.u.x, y.u.y).some(s => Math.abs(s.z - y.u.z) < 0.06), `${id} leaves the soldier standing on something`);
    }
    const run = yard({ worn: { armor: 'armor_wrecker' } }), from = { ...run.F.out }; wreck(run, 'wrecking_ball'); assert.ok(Math.hypot(run.u.x - run.F.inside.x, run.u.y - run.F.inside.y) < 2.5, 'ran through the wall'); assert.ok(run.foe.hp < 400); assert.ok(Math.hypot(run.u.x - from.x, run.u.y - from.y) > 3);
    const friend = yard({ worn: { armor: 'armor_tectonic' } }, { squad: ['grenadier', 'vanguard'] }), p1 = friend.b.unit('p1'); Object.assign(p1, friend.F.foot); wreck(friend, 'fault_line'); assert.equal(p1.hp + friend.b.log.filter(e => e.t === 'damage' && e.unitId === 'p1' && e.source !== 'p0').reduce((n, e) => n + e.amount, 0), p1.maxHp);
});

test('one-of-a-kind weapons do what they say', () => {
    const at = (type, primary) => { return meet(yard({}, { type, primary, place: ['downtown', 2] })); };
    assert.equal(fire(at('grenadier', 'carpet_roll')).blasts, 5); assert.ok(fire(at('grenadier', 'thunderhead')).blasts >= 2);
    const wall = (type, primary) => { const y = yard({}, { type, primary, place: ['downtown', 2] }), v = y.b.stats.voxelsDestroyed; go(y, { type: 'shoot', weaponId: primary, aim: { point: { x: y.F.inside.x + 0.5, y: y.F.inside.y + 0.5, h: y.F.inside.z + 2 } } }); return { n: y.b.stats.voxelsDestroyed - v, y }; };
    assert.ok(wall('marksman', 'long_goodbye').n >= 1); assert.ok(wall('vanguard', 'doorkicker').n >= 1);
    const y = yard({ side: 'faultline_maul' }, { type: 'vanguard', place: ['downtown', 2] }); Object.assign(y.foe, { x: y.u.x + 1, y: y.u.y, z: y.u.z }); assert.equal(go(y, { type: 'melee', weaponId: 'faultline_maul', targetId: y.foe.id }).filter(e => e.t === 'explosion').length, 5);
});

test('destroying things opens its own mechanics, and the same orders give the same battle', () => {
    const y = yard({ jewels: { throw: ['cluster_stone', 'swollen_core', 'root_drill'] }, keystone: 'house_of_cards' }); lob(y); assert.ok(y.b.stats.bestWreck >= 25); y.b.stats.voxelsDestroyed = 160; y.b.outcome = { winner: 'player' }; const won = trialsWon(y.b, {}); assert.ok(won.includes('crash') && won.includes('level'));
    const play = () => { const z = yard({ jewels: { throw: ['cluster_stone', 'domino_bone', 'raw_nerve'], gun: ['powder_seed', 'echo_stone'], skill: ['aftershock'] }, keystone: 'house_of_cards', worn: { rig: 'rig_quarry' } }); lob(z); wreck(z, 'hurl'); fire(meet(z)); z.b.apply({ type: 'endTurn', side: 'player' }); return z.b.hash(); };
    assert.equal(play(), play());
});
