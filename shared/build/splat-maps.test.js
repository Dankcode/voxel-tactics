import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { SPLAT_MAPS } from './splats/index.js';
import { reviewMap } from './Mission.js';
import { mapById } from '../mission/Maps.js';

test('every map made from a splat is playable, listed and painted', () => {
    for (const map of SPLAT_MAPS) {
        const { notes, mission } = reviewMap(map, { seed: 1 }), at = new URL(`../../client/public/assets/worlds/${map.paint}/`, import.meta.url), ids = map.buildings.map(b => b.id);
        assert.deepEqual(notes.filter(n => n.level === 'error'), [], map.id); assert.ok(mission.spawns.enemy.length >= 6, map.id); assert.ok(mapById(map.id), map.id); assert.equal(new Set(ids).size, ids.length, `${map.id} has two buildings with one name`);
        assert.ok(existsSync(new URL('paint.webp', at)), map.id); const { parts } = JSON.parse(readFileSync(new URL('paint.json', at), 'utf8')); for (const b of map.buildings.filter(b => !b.structure)) assert.ok(Object.keys(parts).some(key => key.split('|')[2] === b.id), `${map.id}: ${b.id} has no paint`);
    }
});
