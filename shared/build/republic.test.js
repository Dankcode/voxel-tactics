import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle } from '../session/Scenarios.js';

const fight = (seed = 2) => createBattle({ scenario: 'world-vine-republic', seed });
const next = b => { b.round++; b.roundEnd(); b.objectiveRoundEnd(); };

test('the vines gain two squares a round, four after fire, and hold whoever ends the round on them', () => {
    const b = fight(), v = b.hazards.vines, u = b.unitsOf('player')[0], n = v.size; assert.ok(n > 200); Object.assign(u, [...v.values()][30]); const hp = u.hp;
    next(b); assert.equal(v.size, n + 2); assert.ok(u.hp < hp); b.hazards.blast({ element: 'pyro', x: 1, y: 1, h: 1, radius: 1 }); next(b); assert.equal(v.size, n + 6); next(b); assert.equal(v.size, n + 8);
});
test('the book read at the heart for two rounds puts the vines to sleep; they leave its reader alone, and fire hurts the reader twice as much', () => {
    const b = fight(), o = b.objective, [u, w] = b.unitsOf('player'), z = o.zone; for (const e of b.unitsOf('enemy')) b.kill(e, 'test');
    Object.assign(u, { x: o.item.x, y: o.item.y, z: o.item.z }); assert.ok(b.apply({ type: 'recover', unitId: u.id }).ok); assert.equal(b.outcome, null);
    Object.assign(u, [...b.hazards.vines.values()][30]); const hp = u.hp; b.hazards.creep(); assert.equal(u.hp, hp);
    const fire = t => { const was = t.hp; b.dealDamage(t, 'legs', 2, { pierce: 99, element: 'pyro' }); return was - t.hp; }; assert.equal(fire(u), 2 * fire(w));
    const spot = Array.from({ length: 25 }, (_, i) => [z.x0 + i % 5, z.y0 + Math.floor(i / 5)]).map(([x, y]) => ({ x, y, z: b.store.surfaces(x, y).find(q => q.headroom >= 2 && Math.abs(q.z - z.z) < 1)?.z })).find(q => q.z != null); Object.assign(u, spot); next(b); assert.equal(o.held, 1); assert.equal(b.outcome, null); next(b); assert.equal(b.outcome?.winner, 'player');
});
test('two copies of the same battle stay the same while the vines grow', () => { const a = fight(4), b = fight(4); for (let i = 0; i < 3; i++) { next(a); next(b); } assert.equal(a.hash(), b.hash()); });
