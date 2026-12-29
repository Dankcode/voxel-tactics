import test from 'node:test';
import assert from 'node:assert/strict';
import { FROST_STOP, makeFrostStop, makePaintTest, PAINT_TEST } from './PaintTest.js';
import { reviewMap } from './Mission.js';
import { mapById } from '../mission/Maps.js';

test('the paint test map is playable on every seed and always the same for one seed', () => {
    for (const seed of [1, 2, 3, 4]) { const map = makePaintTest(seed), { notes, mission } = reviewMap(map, { seed }); assert.deepEqual(notes.filter(n => n.level === 'error'), [], `seed ${seed}`); assert.ok(mission.spawns.enemy.length > 4); }
    assert.deepEqual(makePaintTest(1), makePaintTest(1)); assert.ok(mapById(PAINT_TEST.id));
});

test('the splat world is playable, upstairs included', () => {
    const { notes, mission } = reviewMap(makeFrostStop(), { seed: 1 }); assert.deepEqual(notes.filter(n => n.level === 'error'), []); assert.ok(mission.spawns.enemy.length > 8); assert.ok(mapById(FROST_STOP.id));
});
