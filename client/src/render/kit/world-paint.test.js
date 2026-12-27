import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makePaintTest } from '../../../../shared/build/PaintTest.js';
import { reviewMap } from '../../../../shared/build/Mission.js';
import { BuildView } from '../../build/BuildView.js';
import { onSide, paintKey, pickPaint, sideOf } from '../../build/Paint.js';

test('every breakable part of the painted map has its own piece of the picture', () => {
    const map = makePaintTest(1), data = JSON.parse(readFileSync(new URL(`../../../public/assets/worlds/${map.paint}/paint.json`, import.meta.url))), parts = reviewMap(map, { seed: 1 }).mission.store.parts;
    assert.deepEqual(parts.filter(p => !data.parts[paintKey(p)]).map(paintKey), []);
    for (const e of Object.values(data.parts)) for (const s of e.sides) if (s) assert.ok(s[0] >= 0 && s[1] >= 0 && s[0] + s[4] <= data.size[0] && s[1] + s[5] <= data.size[1]);
    assert.equal(makePaintTest(2).paint, undefined); assert.deepEqual([sideOf(1, 0, 0), sideOf(0, 1, 0), sideOf(0, 0, -1)], [0, 2, 5]); assert.deepEqual(onSide(2, 1, 2, 3), [1, 3]);
});

test('the address can swap or switch off the painted look', () => {
    const map = { paint: 'warm-house' };
    assert.deepEqual(['', '?paint=zimage', '?paint=off', '?paint=other'].map(q => pickPaint(map, q).paint), ['warm-house', 'warm-house-zimage', undefined, 'warm-house']);
    assert.equal(pickPaint(null, '?paint=off'), null); assert.deepEqual(pickPaint({ id: 'x' }, '?paint=zimage'), { id: 'x' });
});

test('a ceiling lamp goes when the ceiling above it breaks', () => {
    const map = makePaintTest(1), store = reviewMap(map, { seed: 1 }).mission.store, held = BuildView.prototype.held, lamps = store.build.decor.filter(d => d.ceiling);
    assert.ok(lamps.length); assert.ok(lamps.every(d => held.call({ store }, d)));
    for (const p of store.parts) if (p.kind === 'floor' || p.kind === 'roof') store.breakPart(p);
    assert.ok(lamps.every(d => !held.call({ store }, d)));
});
