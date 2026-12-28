import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyMap } from './Edit.js';
import { createBattle, sanitizeDesc } from '../session/Scenarios.js';
import { fitStand, pickStand, coverStands } from '../battle/Stand.js';
import { feet, standX, standY } from '../battle/Units.js';

const hut = { id: 'b1', x: 10, y: 10, h: 0.2, levels: [{ height: 3.2 }], blocks: [{ id: 'a', shape: 'box', x: 0, y: 0, w: 10, d: 8 }], openings: [] };
const yard = () => { const m = emptyMap({ id: 'yard', spawns: { player: [[3.5, 30.5]], enemy: [{ type: 'cultist', x: 36, y: 6 }] } }); m.buildings = [hut]; return m; };
const fight = () => createBattle(sanitizeDesc({ scenario: 'builder', map: yard(), seed: 1, debug: true }));
const place = (b, u, x, y) => Object.assign(u, { x, y, z: b.store.surfaces(x, y)[0].z, at: null });

test('a soldier stops where he was told to inside the square, and shots use that spot', () => {
    const b = fight(), u = b.unitsOf('player')[0]; place(b, u, 24, 26);
    const to = { x: 26, y: 26, z: b.store.surfaces(26, 26)[0].z };
    assert.ok(b.apply({ type: 'move', unitId: u.id, to, at: { ox: 0.3, oy: -0.2 }, by: 'player' }).ok);
    assert.deepEqual([standX(u), standY(u)], [26.8, 26.3]); assert.equal(b.eye(u).x, 26.8); assert.equal(feet(u).x, 26.8);
    place(b, u, 24, 26); u.ap = 4; assert.ok(b.apply({ type: 'move', unitId: u.id, to, by: 'player' }).ok); assert.equal(standX(u), 26.5);
});
test('junk positions sent over the wire end in the middle of the square', () => {
    for (const at of [{ ox: NaN, oy: Infinity }, { ox: 'x' }, {}, 7]) { const b = fight(), u = b.unitsOf('player')[0]; place(b, u, 24, 26); const to = { x: 25, y: 26, z: u.z }; assert.ok(b.apply({ type: 'move', unitId: u.id, to, at, by: 'player' }).ok); assert.equal(standX(u), 25.5); }
    const b = fight(), far = fitStand(b.store, { x: 25, y: 26, z: b.store.surfaces(25, 26)[0].z }, 90, -90); assert.ok(Math.abs(far.ox) <= 0.42 && Math.abs(far.oy) <= 0.42);
});
test('near a wall the pointer snaps the soldier against it, and never into it', () => {
    const b = fight(); let found = 0;
    for (let x = 11; x < 19; x++) for (const s of b.store.surfaces(x, 18)) {
        const cell = { x, y: 18, z: s.z }, wall = coverStands(b.store, cell).find(c => c.side === 'n'); if (!wall) continue; found++;
        const q = pickStand(b.store, cell, { x: x + 0.5, y: 18.4 }); assert.equal(q.cover?.side, 'n'); assert.ok(q.oy < 0 && q.oy >= -0.42);
        assert.equal(pickStand(b.store, cell, { x: x + 0.5, y: 18.4 }, { snap: false }).cover, null);
    }
    assert.ok(found, 'the hut has a south wall to lean on');
});
test('two soldiers never stand in each other', () => {
    const b = fight(), [u, v] = b.unitsOf('player'); if (!v) return; place(b, u, 24, 26); place(b, v, 25, 26); v.at = { x: 25, y: 26, z: v.z, ox: -0.4, oy: 0 };
    const s = fitStand(b.store, u, 0.4, 0, [v]); assert.ok(Math.hypot(24.5 + s.ox - standX(v), s.oy) >= 0.58);
});
