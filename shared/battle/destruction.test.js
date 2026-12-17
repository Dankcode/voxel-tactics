import test from 'node:test';
import assert from 'node:assert/strict';
import { Battle } from './Battle.js';
import { VoxelStore } from '../voxel/VoxelStore.js';
import { MAT, AIR } from '../voxel/Materials.js';
import { damageVoxel } from '../voxel/Destruction.js';
import { THROWABLES } from '../content/weapons.js';
import { packMission, unpackMission } from '../session/MissionSnapshot.js';

function arena({ datum = 1, floor = 'concrete', build = () => {}, buildings = [] } = {}) {
    const store = new VoxelStore(24, 24, 14);
    store.fill(0, 0, 0, 23, 23, 0, 'bedrock');
    if (datum > 1) store.fill(0, 0, 1, 23, 23, datum - 1, 'soil');
    store.fill(0, 0, datum, 23, 23, datum, floor);
    store.datum = datum;
    build(store);
    const mission = { id: 'clean-destruction', store, rooms: [], buildings, meta: { streetDatum: datum },
        objective: { kind: 'eliminate' }, spawns: { player: [{ x: 4, y: 14, z: datum }],
            enemy: [{ type: 'cultist', pos: { x: 20, y: 2, z: datum }, group: 0 }] } };
    return new Battle({ mission, squad: [{ type: 'grenadier' }], seed: 2 });
}
const layer = (store, z) => Array.from({ length: store.width * store.depth }, (_, i) =>
    [store.get(i % store.width, Math.floor(i / store.width), z), store.hpAt(i % store.width, Math.floor(i / store.width), z)]);

test('destroyed walls and unsupported upper slabs leave no rubble or replacement material', () => {
    const b = arena({ build(s) {
        s.set(10, 10, 2, MAT.concrete_wall); s.set(10, 10, 3, MAT.concrete_wall);
        for (let x = 10; x <= 12; x++) s.set(x, 10, 4, MAT.plank);
    } });
    assert.ok(damageVoxel(b.store, 10, 10, 2, 99).destroyed);
    assert.equal(b.store.get(10, 10, 2), AIR);
    b.settle();
    for (let z = 2; z <= 4; z++) for (let x = 10; x <= 12; x++) assert.equal(b.store.get(x, 10, z), AIR);
    assert.ok(b.log.some(e => e.t === 'collapse' && e.removed >= 4));
    assert.ok(!b.store.mat.includes(MAT.rubble));
});

test('a thrown frag and its fuel-drum chain preserve ground material and HP on every blast', () => {
    const b = arena({ build(s) { s.set(10, 10, 2, MAT.barrel_powder); s.set(12, 10, 2, MAT.barrel_powder); } });
    const ground = layer(b.store, 1), u = b.unit('p0');
    assert.ok(b.apply({ type: 'throw', unitId: u.id, itemId: 'powder_bomb', to: { x: 10, y: 10, z: 1 } }).ok);
    assert.ok(b.log.filter(e => e.t === 'explosion').length >= 3, 'grenade and both drums detonate');
    assert.deepEqual(layer(b.store, 1), ground);
    b.detonate(THROWABLES.powder_bomb, { x: 10.5, y: 10.5, h: 2.1 }, u);
    assert.deepEqual(layer(b.store, 1), ground, 'repeated grenades never chip the protected floor');
    assert.ok(!b.store.mat.includes(MAT.rubble));
});

test('grenades preserve raised ground AND upper floors while destroying walls above them', () => {
    const b = arena({ datum: 4, build(s) {
        for (let z = 5; z <= 6; z++) s.set(10, 10, z, MAT.concrete_wall);
        for (let x = 9; x <= 11; x++) for (let y = 9; y <= 11; y++) s.set(x, y, 7, MAT.plank);
    }, buildings: [{ x0: 9, y0: 9, w: 3, d: 3, baseZ: 4 }] });
    const ground = [1, 2, 3, 4].map(z => layer(b.store, z));
    b.detonate(THROWABLES.powder_bomb, { x: 10.5, y: 10.5, h: 6.1 }, b.unit('p0'));
    assert.deepEqual([1, 2, 3, 4].map(z => layer(b.store, z)), ground);
    assert.equal(b.store.get(10, 10, 5), AIR);
    assert.equal(b.store.get(10, 10, 7), MAT.plank);
});

test('local terraces keep their ground floor without making nearby crates indestructible', () => {
    const b = arena({ build(s) {
        s.fill(13, 8, 2, 18, 12, 4, 'soil'); s.fill(13, 8, 5, 18, 12, 5, 'oak_floor');
        s.set(15, 10, 6, MAT.crate);
    } });
    const before = b.store.hpAt(15, 10, 5);
    b.detonate(THROWABLES.powder_bomb, { x: 15.5, y: 10.5, h: 6.1 }, b.unit('p0'));
    assert.equal(b.store.get(15, 10, 5), MAT.oak_floor); assert.equal(b.store.hpAt(15, 10, 5), before);
    assert.equal(b.store.get(15, 10, 6), AIR);
});

test('stacked buildings protect both ground and upper floor slabs from explosives regardless of order', () => {
    const bases = [1, 4].map(baseZ => ({ x0: 9, y0: 9, w: 3, d: 3, baseZ }));
    for (const buildings of [bases, [...bases].reverse()]) {
        const b = arena({ buildings, build(s) {
            s.set(10, 10, 2, MAT.concrete_wall); s.set(10, 10, 3, MAT.concrete_wall);
            for (let x = 9; x <= 11; x++) for (let y = 9; y <= 11; y++) s.set(x, y, 4, MAT.plank);
        } });
        b.detonate(THROWABLES.powder_bomb, { x: 10.5, y: 10.5, h: 3.5 }, b.unit('p0'));
        assert.equal(b.store.get(10, 10, 1), MAT.concrete);
        assert.equal(b.store.get(10, 10, 4), MAT.plank);
        assert.equal(b.store.get(10, 10, 3), AIR);
    }
});

test('incendiaries keep wooden ground intact across fire ticks while surface hazards still burn', () => {
    const b = arena({ floor: 'plank', build(s) { s.set(10, 10, 2, MAT.timber, 1); } });
    const floor = layer(b.store, 1);
    for (let i = 0; i < 2; i++) {
        b.detonate(THROWABLES.fire_flask, { x: 10.5, y: 10.5, h: 2.1 }, b.unit('p0'));
        assert.equal(b.field.surfaceAt(11, 10, 1), 'burning');
        for (let r = 0; r < 4; r++) b.roundEnd();
    }
    assert.deepEqual(layer(b.store, 1), floor);
    assert.ok(!b.store.mat.includes(MAT.ash));
});

test('explosives do not destroy floor slabs while explicit floor breach charges open a 2x2 hole', () => {
    const b = arena({ build(s) { s.set(10, 10, 2, MAT.crate); } });
    b.detonate(THROWABLES.breach_charge, { x: 10.5, y: 10.5, h: 2.1 }, b.unit('p0'));
    assert.equal(b.store.get(10, 10, 1), MAT.concrete);
    assert.equal(b.store.get(10, 10, 2), AIR);
});

test('snapshot hydration and grenade replay agree on protected floors and final battle state', () => {
    const a = arena({ datum: 4, build(s) { s.set(10, 10, 5, MAT.barrel_powder); } });
    const b = new Battle({ mission: unpackMission(packMission(a.mission)), squad: [{ type: 'grenadier' }], seed: 2 });
    const intent = { type: 'throw', unitId: 'p0', itemId: 'powder_bomb', to: { x: 10, y: 10, z: 4 } };
    assert.ok(a.apply(intent).ok); assert.ok(b.apply(intent).ok);
    assert.equal(a.hash(), b.hash());
});

test('falling physics: knocking a 2nd-floor enemy over a balcony railing or glass window drops them to 1F with fall damage while upper floor survives', () => {
    const b = arena({
        datum: 1,
        build(s) {
            for (let y = 1; y <= 6; y++) for (let x = 15; x <= 20; x++) s.set(x, y, 4, MAT.concrete);
            s.set(20, 4, 5, MAT.railing);
            s.set(19, 5, 5, MAT.glass);
            s.set(19, 5, 6, MAT.glass);
        },
        buildings: [{ x0: 15, y0: 1, w: 6, d: 6, baseZ: 1 }]
    });
    const enemy = b.units.find(u => u.side === 'enemy');
    enemy.x = 19; enemy.y = 4; enemy.z = 4;
    const hp0 = enemy.hp;
    const evStart = b.log.length;
    b.detonate(THROWABLES.powder_bomb, { x: 18.2, y: 4.5, h: 5.0 }, b.unit('p0'));
    assert.equal(b.store.get(19, 4, 4), MAT.concrete, '2nd floor slab survives blast');
    assert.equal(b.store.get(20, 4, 4), MAT.concrete, 'balcony edge slab survives blast');
    assert.equal(enemy.z, 1, 'enemy falls down to 1st floor');
    assert.ok(enemy.x >= 21, `enemy vaulted over railing off 2F ledge to x=${enemy.x}`);
    const evs = b.log.slice(evStart);
    assert.ok(evs.some(e => e.t === 'knockback' && e.unitId === enemy.id), 'knockback event emitted');
    assert.ok(evs.some(e => e.t === 'fall' && e.unitId === enemy.id && e.from === 4 && e.to === 1 && e.damage === 10), 'fall event records 2F->1F drop and 10 dmg');
    assert.ok(hp0 - enemy.hp >= 10, 'enemy took explosion + fall damage');

    const e2 = b.units.find(u => u.side === 'enemy');
    e2.dead = false; e2.hp = 30; e2.x = 19; e2.y = 4; e2.z = 4;
    b.knockback(e2, 0, 1, 3);
    assert.equal(b.store.get(19, 5, 5), AIR, 'glass window shatters when unit is knocked through it');
    assert.equal(e2.x, 19);
    assert.equal(e2.y, 7);
    assert.equal(e2.z, 1);
});

test('a grenade can be lobbed underhand across a room with a low ceiling', async () => {
    const { VoxelStore } = await import('../voxel/VoxelStore.js');
    const { MAT } = await import('../voxel/Materials.js');
    const { chooseThrowOrigin } = await import('./Ballistics.js');
    const s = new VoxelStore(16, 10, 8);
    for (let y = 0; y < 10; y++) for (let x = 0; x < 16; x++) { s.set(x, y, 1, MAT.oak_floor); s.set(x, y, 4, MAT.concrete); }
    const r = chooseThrowOrigin(s, { x: 2, y: 5, z: 1 }, { x: 10.5, y: 5.5, h: 2.15 });
    assert.ok(r.ok, 'the lob clears the ceiling');
    assert.ok(r.points.every(p => p.h < 4), 'the arc stays under the slab');
});
