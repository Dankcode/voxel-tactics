import test from 'node:test';
import assert from 'node:assert/strict';
import { applyEdits, emptyMap } from './Edit.js';
import { reviewMap, missionFromMap } from './Mission.js';
import { changesFor, makeWorld, SHELVES, swatchOf, WORLDS } from './Worlds.js';
import { ALTERATIONS } from './Alterations.js';
import { climateFor, CLIMATES } from './Climate.js';
import { boundsOf, place, shapeRing } from './Geometry.js';
import { PROPS } from './Catalogue.js';
import { surfaceLook } from './Surfaces.js';
import { LIQUIDS, STRIKES, WEATHERS } from '../content/hazards.js';
import { GARRISONS } from '../content/garrisons.js';
import { MATERIALS, MAT } from '../voxel/Materials.js';
import { createBattle, sanitizeDesc, buildMission } from '../session/Scenarios.js';
import { packMission, unpackMission } from '../session/MissionSnapshot.js';
import { runAiSide } from '../battle/Ai.js';
import { hasStatus } from '../battle/Units.js';
import { WALKERS, walkerFits } from '../battle/Walker.js';
import { reachable } from '../world/PathSearch.js';
import { makeSite } from './SiteRecipes.js';
import { SKIRMISH_IDS } from '../mapgen/PlotCatalogue.js';

const hut = (o = {}) => ({ id: 'b1', x: 10, y: 10, h: 0.2, levels: [{ height: 3.2 }, { height: 3.2 }], blocks: [{ id: 'a', shape: 'box', x: 0, y: 0, w: 14, d: 10 }], openings: [{ id: 'o1', kind: 'door', block: 'a', side: 's', at: 0.2 }], stairs: [{ id: 's1', x: 1.4, y: 1.5, yaw: 0, level: 0, width: 1.4 }], ...o });
const field = (o = {}) => emptyMap({ id: 'yard', spawns: { player: [[3.5, 30.5]], enemy: [{ type: 'cultist', x: 36, y: 6 }] }, ...o });
const yard = (o = {}) => { const m = field(o); m.buildings = o.buildings || [hut()]; m.ground = o.ground || []; return m; };
const fight = map => createBattle(sanitizeDesc({ scenario: 'builder', map, seed: 1, debug: true }));
const stand = (b, u, x, y, level = 0) => { const s = b.store.surfaces(x, y); return Object.assign(u, { x, y, z: s[Math.min(level, s.length - 1)].z, hp: 30, maxHp: 30, statuses: [] }); };
const south = (w, n, from = 4) => w.parts.filter(p => p.kind === 'wall' && p.building === 'b1' && p.outer && p.level === 0 && !p.parapet && w.boxOf(p)[3] > 19.9).sort((a, b) => w.boxOf(a)[0] - w.boxOf(b)[0]).slice(from, from + n);
const live = u => !u.dead && !u.down && !u.extracted;

test('there are more than fifty worlds, each with a place in the real world, its own weather and its own colours', () => {
    assert.ok(WORLDS.length >= 50, String(WORLDS.length)); assert.equal(new Set(WORLDS.map(w => w.id)).size, WORLDS.length); assert.equal(new Set(WORLDS.map(w => w.name)).size, WORLDS.length); assert.ok(SHELVES.length >= 6);
    for (const w of WORLDS) {
        assert.ok(w.ref.length > 5 && w.text.length > 20, w.id); assert.ok(CLIMATES[w.id], `${w.id} has no weather`); assert.ok(swatchOf(w).every(c => /^#[0-9a-f]{6}$/.test(c)), `${w.id} ${swatchOf(w)}`);
        for (const v of [...(w.walls || []).flat(), ...(w.mark?.art || []), ...(w.stone || [])].filter(Boolean)) assert.ok(surfaceLook(v.replace(/^!/, ''))?.colors?.length === 3, `${w.id}: ${v}`);
        assert.ok(PROPS[`w_${w.mark.kind}`], `${w.id}: ${w.mark.kind}`);
    }
    for (const c of Object.values(CLIMATES)) { for (const k of c.weather) assert.ok(WEATHERS[k], k); for (const k of c.strikes) assert.ok(STRIKES[k], k); for (const k of c.liquids) assert.ok(LIQUIDS[k] && MAT[k] != null && MATERIALS[MAT[k]].liquid, k); }
});
test('every world can be walked end to end, has no missing item, stands still at the start and gives the squad a fight', () => {
    for (const w of WORLDS) {
        const map = makeWorld(w.id, 9), { mission, notes } = reviewMap(map, { seed: 9 });
        assert.deepEqual(notes.filter(n => n.level === 'error' || /Unknown/.test(n.text)).map(n => `${n.ref}: ${n.text}`), [], w.id);
        assert.ok(mission.spawns.player.length >= 4, `${w.id}: squad ${mission.spawns.player.length}`); assert.ok(mission.spawns.enemy.length >= 5, `${w.id}: ${mission.spawns.enemy.length} hostiles`);
        assert.equal(mission.store.structure.unheld(id => mission.store.parts[id].broken).length, 0, `${w.id} falls down by itself`); assert.ok(map.brief.conditions.length >= 2, w.id);
    }
});
test('the same seed is the same visit; other seeds change the weather, the danger, the enemy and the place', () => {
    for (const id of ['neon-monsoon', 'grand-aquarium', 'red-tide']) { assert.deepEqual(makeWorld(id, 5), makeWorld(id, 5)); assert.notDeepEqual(makeWorld(id, 5), makeWorld(id, 6)); }
    for (const w of WORLDS) { const seen = new Set(); for (let s = 1; s <= 30; s++) { const c = climateFor(w, s); seen.add([c.weather, c.strikes, c.liquid && c.pools ? c.liquid : '', c.garrison, ...changesFor(w, s)].join('|')); } assert.ok(seen.size >= 15, `${w.id}: only ${seen.size} kinds of visit in 30`); }
    for (const a of Object.values(ALTERATIONS)) assert.ok(WORLDS.some(w => a.fits(w)), a.name);
});
test('no alleys in the worlds: buildings stand at least 4 m apart', () => {
    const bounds = b => Object.values(boundsOf(b.blocks.filter(k => !(k.from > 0)).flatMap(k => place(place(shapeRing(k), { x: k.x, y: k.y, rot: k.rot || 0 }), b))));
    for (const w of WORLDS) for (const seed of [1, 2]) {
        const list = makeWorld(w.id, seed).buildings.filter(b => !b.structure && !b.solid && b.blocks.length).map(b => [b.name, bounds(b), b.coupled]);
        list.forEach(([a, p, train], i) => list.slice(i + 1).forEach(([b, q, too]) => { if (train && too) return; const gx = Math.max(q[0] - p[2], p[0] - q[2]), gy = Math.max(q[1] - p[3], p[1] - q[3]), side = Math.min(p[3], q[3]) - Math.max(p[1], q[1]) > 1.5, line = Math.min(p[2], q[2]) - Math.max(p[0], q[0]) > 1.5; if (side && gx > 0) assert.ok(gx >= 3.9, `${w.id} ${seed}: ${a} and ${b} ${gx.toFixed(1)} m`); if (line && gy > 0) assert.ok(gy >= 3.9, `${w.id} ${seed}: ${a} and ${b} ${gy.toFixed(1)} m`); }));
    }
});

test('every door has floor on both sides, every stair and ladder can be walked from end to end', () => {
    const maps = [...WORLDS.map((w, i) => [w.id, makeWorld(w.id, 1 + i % 3)]), ...SKIRMISH_IDS.map(p => [p, makeSite(p, 2)])];
    for (const [id, map] of maps) {
        const m = missionFromMap(map), w = m.store, seen = reachable(w, m.spawns.player[0], Infinity).nodes, walk = (x, y, z, reach = 0.7) => w.surfaces(Math.floor(x), Math.floor(y)).some(s => Math.abs(s.z - z) < reach && seen.has(`${Math.floor(x)},${Math.floor(y)},${s.z}`));
        for (const p of w.parts) if (p.kind === 'door' && !p.broken) {
            const a = p.line[0][0], b = p.line.at(-1)[1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L];
            for (const side of [1, -1]) assert.ok([0.3, 0.5, 0.7].some(t => [0.6, 1].some(d => walk(a[0] + (b[0] - a[0]) * t + n[0] * d * side, a[1] + (b[1] - a[1]) * t + n[1] * d * side, p.h0 - 1, m.buildings.find(q => q.id === p.building)?.within ? 1.2 : 0.7))), `${id}: ${p.ref} leads nowhere`);
        } else if (p.flight && !p.broken) {
            const f = p.flight, c = Math.cos(f.yaw * Math.PI / 180), q = Math.sin(f.yaw * Math.PI / 180), end = (k, h) => [0, -0.6, 0.6].some(v => walk(f.at[0] + c * k - q * v, f.at[1] + q * k + c * v, h - 1));
            assert.ok([-0.6, -1.2, 0.3].some(k => end(k, f.h0)) && [f.run + 0.6, f.run + 1.2, f.run - 0.3].some(k => end(k, f.h1)), `${id}: ${p.ref}`);
        }
        for (const l of w.ladders()) for (const e of [l.foot, l.head]) assert.ok(e && seen.has(`${e.x},${e.y},${e.z}`), `${id}: ladder`);
    }
});
test('a small hole in a wall holds; without five sections the floor above comes down, and the rest stays', () => {
    const w = missionFromMap(yard()).store, tiles = () => w.parts.filter(p => p.kind === 'floor' && p.level > 0 && !p.broken).length, all = tiles();
    for (const p of south(w, 1)) w.breakPart(p); assert.equal(w.settle().removed, 0, 'one section');
    for (const p of south(w, 4, 5)) w.breakPart(p); const { fallen, removed } = w.settle();
    assert.ok(removed >= 5, `${removed} pieces fell`); assert.ok(fallen.some(f => f.kind === 'floor') && fallen.every(f => f.to < f.from)); assert.ok(tiles() > all * 0.6, `${tiles()} of ${all} still up`); assert.equal(w.settle().removed, 0, 'comes to rest');
});
test('whoever stands on the floor falls and is hurt, whoever stands below is buried, and both keep a square of their own', () => {
    const b = fight(yard()), [u] = b.unitsOf('player'), [e] = b.unitsOf('enemy'); stand(b, u, 17, 18, 1); stand(b, e, 17, 18, 0); assert.ok(u.z - e.z > 3);
    b.store.record(() => { for (const p of south(b.store, 6, 2)) b.store.breakPart(p); b.settle(); }); b.checkFalls();
    assert.ok(u.hp < 30 - 5, `fell with ${u.hp} HP left`); assert.ok(e.hp < 30, `buried with ${e.hp} HP left`); assert.ok(u.z < 1 && e.z < 1); assert.ok(u.x !== e.x || u.y !== e.y);
    assert.ok(b.log.some(q => q.t === 'fall' && q.unitId === u.id)); assert.ok(b.log.some(q => q.t === 'damage' && q.source === 'crushed'));
    for (const q of [u, e]) assert.ok(b.store.surfaces(q.x, q.y).some(s => Math.abs(s.z - q.z) < 0.01), `${q.id} stands on something`);
    assert.ok(b.store.parts.some(p => p.ref === 'rubble' && !p.broken), 'rubble is left as cover');
});
test('the grenade preview names the pieces that then fall, and nobody is promised a fall that does not come', () => {
    const b = fight(yard()), w = b.store, blast = { x: 17, y: 20, h: 2.6, radius: 4, power: 60 }, said = b.forecast({ ...blast }).map(q => q.part), before = w.parts.map(p => p.broken);
    assert.ok(said.length >= 2, `${said.length} pieces announced`); assert.deepEqual(w.parts.map(p => p.broken), before, 'a preview changes nothing');
    b.explode({ ...blast, damage: 0 }); for (const id of said) assert.ok(w.parts[id].broken, `piece ${id}`);
    assert.deepEqual(fight(yard()).forecast({ ...blast, power: 1 }), []);
});
test('a building can start ruined: a corner is gone, the way up still works and nothing else moves', () => {
    const whole = missionFromMap(yard()).store, map = yard({ buildings: [hut({ scars: [{ id: 'x', x: 14, y: 10, level: 1, r: 3.4 }] })] }), { mission, notes } = reviewMap(map), w = mission.store;
    assert.deepEqual(notes.filter(n => n.level === 'error'), []); assert.ok(w.parts.filter(p => p.broken).length > 8); assert.equal(whole.parts.filter(p => p.broken).length, 0); assert.equal(w.settle().removed, 0); assert.ok(w.parts.some(p => p.ref === 'rubble'));
    const copy = unpackMission(JSON.parse(JSON.stringify(packMission(mission)))).store; assert.equal(copy.hash(), w.hash());
});

test('liquids do what they say: wet, poison, acid, fire, healing', () => {
    const pool = surface => { const b = fight(yard({ ground: [{ id: 'p', shape: 'box', x: 28, y: 20, w: 8, d: 8, surface, h: -0.22 }] })), [u] = b.unitsOf('player'); stand(b, u, 31, 23); u.parts.legs.armor = 1; b.hazards.step(u); return [b, u]; };
    for (const id of Object.keys(LIQUIDS)) { const [b, u] = pool(id); assert.equal(b.hazards.liquidAt(u.x, u.y, u.z), id); }
    assert.ok(hasStatus(pool('water')[1], 'wet')); assert.ok(hasStatus(pool('toxic_water')[1], 'poisoned')); assert.ok(hasStatus(pool('ice_water')[1], 'chilled')); assert.ok(hasStatus(pool('molten')[1], 'burning')); assert.ok(pool('molten')[1].hp <= 21);
    const [, acid] = pool('acid'); assert.equal(acid.hp, 27); assert.equal(acid.parts.legs.armor, 0); assert.ok(pool('red_water')[1].stress > 0);
    const [b, u] = pool('spring'); u.hp = 20; b.hazards.turnStart(u); assert.equal(u.hp, 23);
    const [c, o] = pool('oil'); assert.equal(o.hp, 30); c.explode({ x: 29.5, y: 21.5, h: 1.2, radius: 1.2, power: 4, damage: 0 }); assert.ok(hasStatus(o, 'burning'), 'the whole pool catches fire'); assert.equal(c.field.surfaceAt(34, 26, c.store.surfaces(34, 26)[0].z), 'burning');
});
test('weather reaches those in the open and spares those under a roof', () => {
    const wet = weather => { const b = fight(yard({ weather })), us = b.unitsOf('player'); stand(b, us[0], 30, 24); stand(b, us[1] || us[0], 17, 14, 0); return [b, us[0], us[1]]; };
    const [b, out, dry] = wet('acidrain'), a0 = out.parts.torso.armor, d0 = dry.parts.torso.armor; b.hazards.exposure(); assert.ok(out.parts.torso.armor === Math.max(0, a0 - 1) && dry.parts.torso.armor === d0);
    const [r, nervous, calm] = wet('redrain'); r.hazards.exposure(); assert.ok(nervous.stress > 0); assert.equal(calm.stress, 0);
    const clear = fight(yard()), fog = fight(yard({ weather: 'fog' })); assert.equal(clear.sightRange({ z: 0 }, { z: 0 }) - fog.sightRange({ z: 0 }, { z: 0 }), 7);
    const storm = fight(yard({ weather: 'sandstorm' })); storm.round = 2; const gust = storm.sightRange({ z: 0 }, { z: 0 }); storm.round = 3; assert.ok(gust < storm.sightRange({ z: 0 }, { z: 0 }));
    const rain = fight(yard({ weather: 'rain' })), s = rain.store.surfaces(30, 24)[0]; rain.field.setSurface(30, 24, s.z, 'burning', 3); rain.roundEnd(); assert.equal(rain.field.surfaceAt(30, 24, s.z), null, 'rain puts the fire out');
});
test('a strike is marked one round ahead and only hits who is still there', () => {
    const b = fight(yard({ strikes: 'lightning' })), us = b.unitsOf('player'); b.round = 1; b.hazards.plan(); assert.ok(b.hazards.pending.length); assert.ok(b.hazards.pending.every(p => p.lands === 2)); assert.ok(b.log.some(e => e.t === 'hazard' && e.phase === 'warn'));
    const p = b.hazards.pending[0], c = p.cells[0]; assert.equal(b.hazards.land(), undefined); assert.ok(us.every(u => u.hp === u.maxHp), 'nothing lands early');
    Object.assign(us[0], { x: c.x, y: c.y, z: c.z, hp: 30 }); assert.ok(b.hazards.danger(us[0]) >= 45); assert.ok(b.hazards.about(c.x, c.y, c.z)[0].text.includes('round 2')); const far = us.find(u => u !== us[0] && !b.hazards.markAt(u.x, u.y, u.z)); b.round = 2; b.hazards.land(); assert.ok(us[0].hp < 30); if (far) assert.equal(far.hp, far.maxHp);
    const t = fight(yard({ strikes: 'tremor' })), w = t.store; stand(t, t.unitsOf('player')[0], 17, 24); t.round = 1; t.hazards.plan(); const [q] = t.hazards.pending; assert.equal(q.parts.length, STRIKES.tremor.wall); t.round = 2; t.hazards.land(); assert.ok(q.parts.every(id => w.parts[id].broken));
});
test('smoke blocks sight and fire burns on raised floors of built maps', () => {
    const b = fight(yard()), [u] = b.unitsOf('player'), [e] = b.unitsOf('enemy'); stand(b, u, 28, 26); stand(b, e, 36, 26); assert.equal(b.sees(u, e), true); b.field.addSmoke(32, 26, 0, 2.5, 3); assert.equal(b.sees(u, e), false);
    const z = b.store.surfaces(20, 14).find(s => s.z > 2).z; b.field.applyArea('pyro', 20.5, 14.5, z + 1.2, 1.5); assert.equal(b.field.surfaceAt(20, 14, z), 'burning');
});
test('a unit never has two heights to stand on in one square', () => {
    for (const id of ['motor-lodge', 'last-carriage', 'castle-gardens']) { const w = missionFromMap(makeWorld(id, 2)).store; for (let y = 0; y < w.depth; y++) for (let x = 0; x < w.width; x++) { const s = w.surfaces(x, y); for (let i = 1; i < s.length; i++) assert.ok(s[i].z - s[i - 1].z > 0.45, `${id} ${x},${y}`); } }
});
test('two copies of a battle with storms, collapse and strikes stay the same', () => {
    for (const [id, seed] of [['red-tide', 1], ['long-winter', 2], ['dragon-roost', 1]]) {
        const desc = sanitizeDesc({ scenario: `world-${id}`, seed }), run = b => { while (!b.outcome && b.round <= 6) for (const s of ['player', 'enemy']) if (!b.outcome) runAiSide(b, s, {}); return b; };
        const a = run(createBattle(desc)), c = run(createBattle(desc, unpackMission(JSON.parse(JSON.stringify(packMission(buildMission(desc))))))); assert.equal(a.hash(), c.hash(), id);
        for (const u of a.units.filter(u => live(u) && !WALKERS[u.type])) assert.ok(a.store.surfaces(u.x, u.y).some(s => Math.abs(s.z - u.z) < 0.05), `${id}: ${u.id} floats`);
    }
});
test('nobody shares a square, stands on nothing or gets stuck while a squad scatters or walking machines climb', () => {
    for (const [id, seed, rounds] of [['sky-anchors', 3, 7], ['giants-rest', 3, 6], ['chrome-suburb', 4, 8], ['sleeping-faces', 2, 6]]) {
        const b = createBattle(sanitizeDesc({ scenario: `world-${id}`, seed })), apply = b.apply.bind(b);
        b.apply = intent => {
            const out = apply(intent), taken = new Map();
            for (const u of b.units.filter(live)) {
                const key = `${u.x},${u.y},${Math.round(u.z)}`; assert.ok(!taken.has(key), `${id}: ${u.id} and ${taken.get(key)} on ${key}`); taken.set(key, u.id);
                if (WALKERS[u.type]) assert.ok(walkerFits(b.store, u), `${id}: ${u.id} is stuck at ${key}`);
                else assert.ok(b.store.surfaces(u.x, u.y).some(s => Math.abs(s.z - u.z) < 0.05), `${id}: ${u.id} floats at ${key}`);
            }
            return out;
        };
        while (!b.outcome && b.round <= rounds) for (const s of ['player', 'enemy']) if (!b.outcome) runAiSide(b, s, {});
    }
});
test('every group of enemies is made of soldiers the game knows', () => { for (const g of Object.values(GARRISONS)) { assert.ok(g.squads.length >= 5 && g.text); const b = fight(yard()); void b; for (const t of g.squads.flat()) assert.ok(createBattle(sanitizeDesc({ scenario: 'builder', map: yard({ spawns: { player: [[3.5, 30.5]], enemy: [{ type: t, x: 32, y: 26 }] } }), seed: 1 })).units.some(u => u.type === t), t); } });
void applyEdits;
