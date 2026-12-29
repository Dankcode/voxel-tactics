import test from 'node:test';
import assert from 'node:assert/strict';
import { isGraphicsFault, plainView, rememberLoss } from './GraphicsStop.js';

test('after a lost graphics card the same build shows walls uncut for a day', () => {
    const kept = new Map(), store = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
    assert.equal(plainView(1000, store), false); rememberLoss(1000, store);
    assert.equal(plainView(2000, store), true); assert.equal(plainView(1000 + 864e5, store), false);
    kept.set('fireteam.graphicsLost', JSON.stringify({ build: 'older', at: 1000 })); assert.equal(plainView(2000, store), false);
    kept.set('fireteam.graphicsLost', '{'); assert.equal(plainView(2000, store), false);
});

test('a browser that refuses 3D is told apart from other faults', () => {
    assert.ok(isGraphicsFault(new Error('Error creating WebGL context.'))); assert.ok(!isGraphicsFault(new Error('Failed to fetch'))); assert.ok(!isGraphicsFault(null));
});
