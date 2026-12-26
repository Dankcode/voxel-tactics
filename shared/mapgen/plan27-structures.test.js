import test from 'node:test';
import assert from 'node:assert/strict';
import { generateOperation } from './Generator.js';
import { findPillars, settleStructures } from './placement/Structures.js';
import { VoxelStore } from '../voxel/VoxelStore.js';
import { MAT } from '../voxel/Materials.js';

function yard() {
    const s = new VoxelStore(12, 12, 10);
    for (let x = 0; x < 12; x++) for (let y = 0; y < 12; y++) s.set(x, y, 0, MAT.concrete ?? MAT.stone);
    return s;
}

test('every pillar on every plot is tied to a slab, beam or wall and carries a tag', () => {
    for (const [plot, seed] of [['metro_line', 1], ['metro_line', 2], ['old_quarter', 1], ['prison_complex', 1]]) {
        const { mission } = generateOperation({ plot, seed });
        const pillars = mission.visual.structures.filter(p => p.kind === 'pillar');
        for (const p of pillars) {
            assert.ok(['above', 'side', 'extended'].includes(p.support), `${plot} ${seed} pillar at ${p.x},${p.y} is tied to something`);
            assert.ok(typeof p.tag === 'string' && p.tag.length, 'tagged');
        }
        for (const p of findPillars(mission.store)) {
            const h = p.z1 - p.z0 + 1, roof = mission.store.isSolid(p.x, p.y, p.z1 + 1);
            assert.ok(h <= 2 || roof || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => mission.store.isSolid(p.x + dx, p.y + dy, p.z1)), `${plot} no free-standing tower at ${p.x},${p.y}`);
        }
    }
});

test('metro island columns stand under the mezzanine beam and are tagged for tuning', () => {
    const { mission } = generateOperation({ plot: 'metro_line', seed: 2 });
    const cols = mission.visual.structures.filter(p => p.tag === 'metro-column');
    assert.ok(cols.length >= 2);
    for (const c of cols) assert.equal(c.support, 'above');
    const tags = new Set(mission.visual.structures.map(p => p.tag));
    for (const t of ['metro-span-support', 'metro-gallery-column', 'metro-column']) assert.ok(tags.has(t), t);
});

test('a free-standing pillar is extended to the slab above it, and one with nothing above is removed', () => {
    const s = yard();
    for (let z = 1; z <= 3; z++) s.set(3, 3, z, MAT.stone);
    for (let x = 2; x <= 5; x++) for (let y = 2; y <= 5; y++) s.set(x, y, 6, MAT.concrete);
    for (let z = 1; z <= 4; z++) s.set(9, 9, z, MAT.stone);
    const { list, report } = settleStructures({ store: s }, { tags: new Map([['3,3', 'test-column']]) });
    assert.equal(report.extended, 1);
    assert.equal(report.removed, 1);
    assert.ok(s.isSolid(3, 3, 5) && !s.isSolid(9, 9, 2));
    assert.equal(list.find(p => p.x === 3).tag, 'test-column');
});

test('low gate posts and bollard stubs stay as posts', () => {
    const s = yard();
    s.set(4, 4, 1, MAT.brick); s.set(4, 4, 2, MAT.brick);
    const { report } = settleStructures({ store: s });
    assert.equal(report.removed, 0);
    assert.equal(report.posts, 1);
});

test('every skirmish map follows the structure, stair and prop rules', async () => {
    const { operationOptions } = await import('./Generator.js');
    const { PLOT_FAMILIES, SKIRMISH_IDS } = await import('./PlotCatalogue.js');
    const { decorClashes } = await import('./placement/DecorCollisions.js');
    for (const plot of SKIRMISH_IDS.filter(p => PLOT_FAMILIES[p].districts)) {
        const { mission } = generateOperation({ ...operationOptions({ plot }), seed: 1, grade: true });
        const r = mission.visual.structureReport, list = mission.visual.structures;
        assert.ok(r, `${plot} ran the structure pass`);
        assert.equal(r.stairsOpen, 0, `${plot} every flight lands on a floor at both ends`);
        for (const s of list) assert.ok(s.tag && s.support !== 'open', `${plot} ${s.kind} at ${s.x},${s.y} is tagged and tied`);
        for (const p of findPillars(mission.store)) {
            const h = p.z1 - p.z0 + 1, st = mission.store;
            assert.ok(h <= 2 || st.isSolid(p.x, p.y, p.z1 + 1) || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => st.isSolid(p.x + dx, p.y + dy, p.z1)), `${plot} no loose pillar at ${p.x},${p.y}`);
        }
        assert.deepEqual(decorClashes(mission.store, mission.visual.decor), [], `${plot} no prop clashes`);
        assert.ok(mission.visual.props?.collisions, `${plot} ran the prop collision pass`);
    }
});
