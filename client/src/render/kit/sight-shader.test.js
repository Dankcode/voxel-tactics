import test from 'node:test';
import assert from 'node:assert/strict';
import { CUT_VERTEX, SIGHT_HEAD } from '../../build/Looks.js';
import { Buffers, cutOf, NEVER, PartPainter } from '../../build/PartMesh.js';

test('the cutaway shader has no loop and no direct texel read, which reset Apple graphics cards', () => {
    assert.doesNotMatch(SIGHT_HEAD + CUT_VERTEX, /\bfor\s*\(|\bwhile\s*\(|texelFetch/);
});

test('only walls are cut, by the way they face and from their own floor; doors, frames, floors and roofs stay', () => {
    const painter = new PartPainter(() => new Proxy({}, { get: () => ({}) }), { inward: () => 1, wallEnd: () => 'joined' }), line = [[[0, 0], [2, 0], [2, 0.2], [0, 0.2]]];
    const draw = part => { const bufs = new Buffers(); painter.paint(bufs, { line, h0: 5.2, h1: 7.3, level: 0, ...part }); return Object.fromEntries([...bufs.map].map(([slot, b]) => [slot, new Set(b.cut.filter((_, i) => !(i & 1)))])); };
    const door = draw({ kind: 'door', opening: { leaves: 1 } }), gate = draw({ kind: 'door', opening: { sectional: true, sill: 0, h0: 5.2 } }), window = draw({ kind: 'window', opening: { panes: 2, sill: 0.9, h0: 6.1, h1: 7.3 } });
    assert.ok(Object.values(door).every(s => s.size === 1 && s.has(NEVER[0]))); assert.ok(Object.values(gate).every(s => !s.has(NEVER[0])));
    assert.deepEqual([...window.frame], [NEVER[0]]); assert.ok(!window.glass.has(NEVER[0]));
    assert.deepEqual(cutOf({ kind: 'wall', line, h0: 5.2 }), [90, 520]); assert.deepEqual(cutOf({ kind: 'wall', line: [[[0, 0], [0, 3], [0.2, 3], [0.2, 0]]], h0: 0 }), [180, 0]);
    for (const kind of ['floor', 'roof', 'ground', 'stair', 'post']) assert.equal(cutOf({ kind, line }), NEVER);
    assert.equal(painter.cut, NEVER);
});
