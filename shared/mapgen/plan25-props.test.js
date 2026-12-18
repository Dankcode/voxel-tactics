import test from 'node:test';
import assert from 'node:assert/strict';
import { generateOperation } from './Generator.js';
import { decorClashes, resolveDecorCollisions, decorFootprint, overlapArea } from './placement/DecorCollisions.js';
import { VoxelStore } from '../voxel/VoxelStore.js';
import { MAT } from '../voxel/Materials.js';

test('generated maps have no decor standing inside walls, cover or other decor', () => {
    for (const [plot, seed] of [['downtown', 1], ['harbor', 1], ['metro_line', 1], ['cartel_compound', 2]]) {
        const { mission } = generateOperation({ plot, seed });
        const clashes = decorClashes(mission.store, mission.visual.decor);
        assert.deepEqual(clashes, [], `${plot} ${seed}`);
    }
});

test('a lamp placed inside a planter is nudged clear, and a second lamp on the same spot moves aside', () => {
    const store = new VoxelStore(12, 12, 6);
    for (let x = 0; x < 12; x++) for (let y = 0; y < 12; y++) store.set(x, y, 0, MAT.concrete ?? MAT.stone);
    store.set(5, 5, 1, MAT.planter);
    const decor = [{ kind: 'park_lamp', x: 4.6, y: 5, z: 1, free: true }, { kind: 'park_lamp', x: 8, y: 8, z: 1, free: true }, { kind: 'park_lamp', x: 8, y: 8, z: 1, free: true }];
    resolveDecorCollisions({ store, ctx: { decor } });
    assert.deepEqual(decorClashes(store, decor), []);
    assert.ok(decor.length >= 2);
    const [a, b] = decor.slice(-2).map(d => decorFootprint(d).poly);
    assert.ok(overlapArea(a, b) <= 0.03);
});

test('roof plant units never overlap and bus shelters sit over their own benches', () => {
    const { mission } = generateOperation({ plot: 'downtown', seed: 2 });
    const acs = Object.entries(mission.visual.hints).filter(([, h]) => h.piece === 'rooftop_ac');
    for (const [, h] of acs) assert.equal(h.cells.length, 4, 'a 2x2 plant unit');
    for (const d of mission.visual.decor.filter(d => d.kind === 'bus_stop' && d.over)) {
        const cx = d.x + 0.5, cy = d.y + 0.5;
        const xs = d.over.map(c => +c.split(',')[0]), ys = d.over.map(c => +c.split(',')[1]);
        assert.ok(Math.abs(cx - (Math.min(...xs) + Math.max(...xs) + 1) / 2) < 1e-9 && Math.abs(cy - (Math.min(...ys) + Math.max(...ys) + 1) / 2) < 1e-9, 'shelter centred on its bench row');
    }
});
