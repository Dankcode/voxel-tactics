import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, sanitizeDesc } from '../session/Scenarios.js';
import { blockedWays, wayParts, stateOf, ways } from './Ways.js';
import { missionFromMap } from './Mission.js';
import { makeSite } from './SiteRecipes.js';
import { makeWorld, WORLDS } from './Worlds.js';
import { SKIRMISH_IDS } from '../mapgen/PlotCatalogue.js';

const some = (list, n) => (process.env.ALL_MAPS ? list : list.filter((_, i) => i % n === 0));
for (const [name, list, make] of [['skirmish site', some(SKIRMISH_IDS, 5), makeSite], ['world', some(WORLDS.map(w => w.id), 7), makeWorld]]) test(`every door and window of every ${name} can be used`, () => {
    for (const id of list) { const store = missionFromMap(make(id, 1), { seed: 1 }).store; assert.deepEqual(blockedWays(store), [], id); if (wayParts(store).length > 12) assert.ok(wayParts(store).filter(p => stateOf(store, p) === 'open').length > wayParts(store).length * 0.7, id); }
});

test('a table in front of a door or window is found', () => {
    const map = makeSite('downtown', 1), b = map.buildings.find(q => q.blocks?.length && ways(q, 0).some(w => w.pane && w.id)), w = ways(b, 0).find(q => q.pane && q.id);
    for (const k of [1, -1]) for (const t of [-1.2, 0, 1.2]) (b.props ??= []).push({ id: `zz${k}${t}`, kind: 'fridge', x: w.p[0] + w.n[0] * 0.9 * k - w.n[1] * t, y: w.p[1] + w.n[1] * 0.9 * k + w.n[0] * t, level: 0, yaw: 0, scale: 2 });
    assert.ok(blockedWays(missionFromMap(map, { seed: 1 }).store).some(t => t.includes(`${b.id}/openings/${w.id}`)));
});

test('a jump from a high window hurts, is announced and never kills', () => {
    const b = createBattle(sanitizeDesc({ scenario: 'operation', operation: { plot: 'downtown' }, seed: 3, squad: ['vanguard'] })), u = b.unitsOf('player')[0], s = b.store; let way = null;
    for (let y = 0; y < s.depth && !way; y++) for (let x = 0; x < s.width && !way; x++) for (const q of s.surfaces(x, y)) for (const l of s.links({ x, y, z: q.z })) if (l.fall && l.glass != null && !b.occupant(x, y, q.z) && !b.occupant(l.x, l.y, l.z)) way = { from: { x, y, z: q.z }, to: l };
    assert.ok(way, 'a third floor window leads down'); Object.assign(u, way.from, { ap: 12, hp: 9 }); b.updateVisibility(); const to = { x: way.to.x, y: way.to.y, z: way.to.z };
    const seen = b.preview({ type: 'move', unitId: u.id, to, by: '*' }); assert.ok(seen.ok && seen.fall > 0 && seen.fall < 9, JSON.stringify(seen.fall));
    const r = b.apply({ type: 'move', unitId: u.id, to, by: '*' }); assert.ok(r.ok, r.reason); assert.ok(u.hp >= 1 && u.hp < 9); assert.ok(r.events.some(e => e.t === 'damage' && e.source === 'fall'));
    Object.assign(u, way.from, { side: 'enemy' }); assert.ok(!(b.reach(u, 9).parents.get(`${to.x},${to.y},${to.z}`) === `${way.from.x},${way.from.y},${way.from.z}`), 'enemies take the stairs');
});
