import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, sanitizeDesc } from '../session/Scenarios.js';
import { panesAlong } from '../voxel/Raycast.js';
import { shotPush } from './FireControl.js';
import { WEAPONS } from '../content/weapons.js';
import { floorStops, nextStop } from '../../client/src/render/FloorCutaway.js';

const fresh = (type = 'vanguard') => createBattle(sanitizeDesc({ scenario: 'operation', operation: { plot: 'downtown' }, seed: 3, squad: [type] }));
const jumps = b => { const out = [], s = b.store; for (let y = 0; y < s.depth; y++) for (let x = 0; x < s.width; x++) for (const q of s.surfaces(x, y)) for (const l of s.links({ x, y, z: q.z })) if (l.kind === 'vault' && l.glass != null && !s.roofed(x, y, q.z) && s.roofed(l.x, l.y, l.z)) out.push({ from: { x, y, z: q.z }, to: l }); return out; };

test('soldiers jump through closed windows and break the pane on the way', () => {
    const b = fresh(), u = b.unitsOf('player')[0], ways = jumps(b);
    const panes = b.store.parts.filter(p => p.kind === 'window' && !p.broken && p.level === 0).length; assert.ok(new Set(ways.map(w => w.to.glass)).size > panes * 0.6, 'most ground floor windows are a way in');
    const way = ways.find(w => !b.occupant(w.from.x, w.from.y, w.from.z) && !b.occupant(w.to.x, w.to.y, w.to.z) && b.store.links(w.from).every(l => l.kind !== 'walk' || l.x !== w.to.x || l.y !== w.to.y));
    Object.assign(u, way.from, { ap: 6 }); b.updateVisibility();
    const r = b.apply({ type: 'move', unitId: u.id, to: { x: way.to.x, y: way.to.y, z: way.to.z }, by: '*' });
    assert.ok(r.ok, r.reason);
    assert.deepEqual([u.x, u.y], [way.to.x, way.to.y]);
    assert.equal(b.store.parts[way.to.glass].broken, true);
    assert.ok(r.events.find(e => e.t === 'move').leaps.some(l => l?.glass));
});

test('a grenade flies through a closed window and breaks it', () => {
    const b = fresh('grenadier'), u = b.unitsOf('player')[0]; let done = 0;
    for (const { from, to } of jumps(b)) {
        const dx = Math.sign(to.x - from.x), dy = Math.sign(to.y - from.y), stand = b.store.surfaces(from.x - dx * 2, from.y - dy * 2).find(q => Math.abs(q.z - from.z) < 0.4 && q.headroom >= 2); if (!stand) continue;
        Object.assign(u, { x: stand.x, y: stand.y, z: stand.z }); const arc = b.throwArc(u, { x: to.x, y: to.y, z: to.z }); if (!arc.ok || arc.step || !panesAlong(b.store, arc.points).length) continue;
        u.ap = 6; b.rng.next = () => 0;
        const r = b.apply({ type: 'throw', unitId: u.id, itemId: 'powder_bomb', to: { x: to.x, y: to.y, z: to.z }, by: '*' });
        assert.ok(r.ok, r.reason); assert.ok(r.events.find(e => e.t === 'throw').glass); done++; break;
    }
    assert.equal(done, 1);
});

test('shotguns shove at close range only', () => {
    const w = WEAPONS.blunderbuss;
    assert.deepEqual([3, 6, 9].map(d => shotPush(w, d)), [w.knockback + 1, w.knockback, 0]);
    assert.equal(shotPush(WEAPONS.repeater, 2), 0);
});

test('floor steps are whole storeys and skip what the buildings in view do not have', () => {
    const m = fresh().mission, stops = floorStops(m);
    for (let i = 1; i < stops.length; i++) assert.ok(stops[i].floor == null || stops[i].floor - stops[i - 1].floor > 1.5);
    const low = m.buildings.find(b => !b.buried && b.storeys === 1), first = nextStop(m, Infinity, -1, [low]);
    assert.equal(nextStop(m, first.cut, -1, [low]), null, 'one floor, one step');
});
