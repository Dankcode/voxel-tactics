import test from 'node:test';
import assert from 'node:assert/strict';
import { LightGrid } from '../../build/Looks.js';

test('narrow places are darker than open ground, lamps stay bright, and a broken wall updates only its surroundings', () => {
    const w = 24, d = 24, h = 8, walls = new Set(); for (let y = 0; y < 14; y++) for (let z = 0; z < 5; z++) { walls.add(`${6},${y},${z}`); walls.add(`${9},${y},${z}`); }
    const solid = (x, y, z) => walls.has(`${x},${y},${z}`), g = new LightGrid(w, h, d), at = (x, y, z, k = 0) => g.data[((y * h + z) * w + x) * 4 + k]; g.cover(solid); g.enclose(solid); g.fill((x, y) => (x === 7 && y === 2 ? [1.2, 1.1, 0.9] : [0.6, 0.6, 0.6]));
    assert.ok(at(7, 6, 0) < at(18, 18, 0) * 0.8); assert.equal(at(18, 18, 0), Math.floor(0.6 * 127.5)); assert.equal(at(7, 2, 0), Math.floor(1.2 * 127.5)); assert.ok(at(7, 6, 6) > at(7, 6, 0));
    const far = g.shut[(18 * h) * w + 18], before = g.shut[(6 * h) * w + 7]; for (let y = 4; y < 9; y++) for (let z = 0; z < 5; z++) walls.delete(`9,${y},${z}`); g.enclose(solid); assert.ok(g.shut[(6 * h) * w + 7] < before); assert.equal(g.shut[(18 * h) * w + 18], far); const fresh = new LightGrid(w, h, d); fresh.enclose(solid); assert.deepEqual(fresh.shut, g.shut); g.dispose(); fresh.dispose();
});
