// PLAN-18 prop placement rules: outdoor props are nudged onto a spot their rule allows, turned to what they serve, or
// dropped; voxel street furniture is audited (cover is never moved automatically).
import test from 'node:test';
import assert from 'node:assert/strict';
import { VoxelStore } from '../voxel/VoxelStore.js';
import { MAT } from '../voxel/Materials.js';
import { PROP_RULES, enforcePropRules, auditPieceRules, doorAprons } from './placement/PropRules.js';
import { buildMission, OPERATION_ID } from '../session/Scenarios.js';

// 24 × 20 street block: road rows y 8..11 (asphalt), sidewalks y 6..7 and 12..13, a crossing road x 16..19,
// a building wall along y = 4 (x 2..12) with a door at x 7.
function street() {
    const s = new VoxelStore(24, 20, 8);
    s.fill(0, 0, 0, 23, 19, 0, 'concrete');
    s.fill(0, 8, 0, 23, 11, 0, 'asphalt');
    s.fill(16, 0, 0, 19, 19, 0, 'asphalt');
    for (let x = 2; x <= 12; x++) for (let z = 1; z <= 3; z++) s.set(x, 4, z, MAT.brick);
    s.set(7, 4, 1, MAT.door); s.set(7, 4, 2, MAT.door);
    return { store: s, ctx: { decor: [] }, keep: new Set() };
}
const yawOf = (dx, dy) => Math.atan2(dx, dy);
const near = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 1e-6;

test('every rule names a known anchor and facing', () => {
    for (const [kind, r] of Object.entries(PROP_RULES)) {
        assert.ok(['kerb', 'corner', 'wall', 'open', 'attached'].includes(r.anchor), kind);
        assert.ok(['road', 'traffic', 'junction', 'out', 'centre', 'any'].includes(r.faces), kind);
    }
});

test('a pole dropped on the carriageway moves to the kerb and its arm reaches over the road', () => {
    const m = street();
    m.ctx.decor.push({ kind: 'utility_pole', x: 6, y: 8, z: 1, yaw: 0, free: true });
    const r = enforcePropRules(m);
    const d = m.ctx.decor[0];
    assert.equal(r.moved, 1);
    assert.equal(d.y, 7, 'onto the sidewalk row touching the road');
    assert.ok(near(d.yaw, yawOf(0, 1)), 'faces the road');
});

test('a stop sign near a junction faces traffic approaching it, a speed sign keeps clear of the junction', () => {
    const m = street();
    m.ctx.decor.push({ kind: 'stop_sign', x: 13, y: 7, z: 1, yaw: 0, free: true });
    m.ctx.decor.push({ kind: 'speed_sign', x: 14, y: 12, z: 1, yaw: 0, free: true });
    enforcePropRules(m);
    const stop = m.ctx.decor.find(d => d.kind === 'stop_sign'), speed = m.ctx.decor.find(d => d.kind === 'speed_sign');
    assert.ok(near(stop.yaw, yawOf(-1, 0)), 'plate faces away from the junction, toward oncoming traffic');
    assert.ok(16 - speed.x > PROP_RULES.speed_sign.junctionClear, 'speed sign moved back from the junction mouth');
});

test('nothing stands in a door apron; a sconce needs a solid wall behind it', () => {
    const m = street();
    m.ctx.decor.push({ kind: 'park_lamp', x: 7, y: 5, z: 1, free: true });
    m.ctx.decor.push({ kind: 'wall_sconce', x: 9 + 0, y: 4 + 0.42, z: 2, yaw: 0, free: true });   // on the brick, facing +y
    m.ctx.decor.push({ kind: 'wall_sign', x: 20.5, y: 2, z: 2, yaw: 0, free: true });              // nothing behind it
    enforcePropRules(m);
    const aprons = doorAprons(m.store, 0, 3);
    const lamp = m.ctx.decor.find(d => d.kind === 'park_lamp');
    assert.ok(!lamp || !aprons.has(`${Math.floor(lamp.x)},${Math.floor(lamp.y)}`), 'the lamp is out of the doorway');
    assert.ok(m.ctx.decor.some(d => d.kind === 'wall_sconce'), 'the sconce on the wall stays');
    assert.ok(!m.ctx.decor.some(d => d.kind === 'wall_sign'), 'a sign hanging on air is dropped');
});

test('same-kind spacing thins a cluster; attached props and indoor props are left alone', () => {
    const m = street();
    for (let x = 1; x <= 5; x++) m.ctx.decor.push({ kind: 'streetlight', x, y: 7, z: 1, free: true });
    m.ctx.decor.push({ kind: 'flowers', x: 3, y: 9, z: 3, free: true });
    m.ctx.decor.push({ kind: 'wall_sconce', x: 1, y: 1, z: 2, room: 4 });
    enforcePropRules(m);
    const lamps = m.ctx.decor.filter(d => d.kind === 'streetlight').map(d => d.x).sort((a, b) => a - b);
    for (let i = 1; i < lamps.length; i++) assert.ok(lamps[i] - lamps[i - 1] >= PROP_RULES.streetlight.spacing);
    assert.ok(m.ctx.decor.some(d => d.kind === 'flowers' && d.x === 3 && d.y === 9));
    assert.ok(m.ctx.decor.some(d => d.room === 4));
});

test('apply: false only reports', () => {
    const m = street();
    m.ctx.decor.push({ kind: 'utility_pole', x: 6, y: 9, z: 1, yaw: 0, free: true });
    const r = enforcePropRules(m, { apply: false });
    assert.equal(r.violations.length, 1);
    assert.deepEqual([m.ctx.decor[0].x, m.ctx.decor[0].y], [6, 9]);
});

test('the furniture audit flags a bench floating mid-pavement and passes one against the kerb', () => {
    const m = street();
    m.store.set(3, 13, 1, MAT.bench); m.store.set(4, 13, 1, MAT.bench);     // kerb side
    m.store.set(20, 2, 1, MAT.bench); m.store.set(21, 2, 1, MAT.bench);     // open pavement
    const r = auditPieceRules(m, [
        { base: 'bench', x: 3, y: 13, facing: 's', cells: [[3, 13, ['bench']], [4, 13, ['bench']]] },
        { base: 'bench', x: 20, y: 2, facing: 's', cells: [[20, 2, ['bench']], [21, 2, ['bench']]] }
    ]);
    assert.equal(r.checked, 2);
    assert.equal(r.ok, 1);
    assert.match(r.breaks[0].why, /mid-pavement/);
});

test('generated maps carry a prop report, and outdoor decor ends up rule-clean', () => {
    const mission = buildMission({ scenario: OPERATION_ID, seed: 1, operation: { plot: 'downtown' } });
    const r = mission.visual.props;
    assert.ok(r && r.checked > 0 && r.pieces?.checked > 0);
    // Running the rules again on the result changes nothing.
    const again = enforcePropRules({ store: mission.store, ctx: { decor: mission.visual.decor }, keep: new Set() }, { apply: false });
    assert.equal(again.violations.filter(v => v.why === 'breaks its placement rule').length, 0);
});
