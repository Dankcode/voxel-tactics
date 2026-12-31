import test from 'node:test';
import assert from 'node:assert/strict';
import { HOURS, hourOf, nightfall, skyAt, toned } from './Hours.js';
import { makeSite } from './SiteRecipes.js';
import { makeWorld } from './Worlds.js';

const luma = c => (c >> 16 & 255) * 0.3 + (c >> 8 & 255) * 0.59 + (c & 255) * 0.11;
test('most operations are at night, the rest near it, and the same seed gives the same hour', () => {
    const n = { night: 0, dusk: 0, dawn: 0 }; for (let s = 0; s < 2000; s++) n[hourOf({ id: 'site-suburb' }, s)]++; assert.ok(n.night > 1300 && n.night < 1500 && n.dusk > 300 && n.dawn > 120); assert.equal(hourOf({ id: 'a' }, 4), hourOf({ id: 'a' }, 4));
});
test('a bright sky turns dark and keeps a hint of its own colour', () => {
    const red = nightfall({ id: 'r', sky: { sun: 0xff7a5a, sunI: 2.2, sky: 0xff4040, ground: 0x808080, hemiI: 0.9, exposure: 1.3, fog: 0xffb0b0 } }, 1), plain = nightfall({ id: 'r' }, 1); assert.ok(red.sky.sunI < 1.2 && red.sky.hemiI <= 0.5); assert.ok((red.sky.sky >> 16) > (plain.sky.sky >> 16)); assert.ok(Math.abs(luma(toned(0x38508c, 0xff4040, 0.4)) - luma(0x38508c)) < 12);
    assert.deepEqual(skyAt(red.sky, red.lighting), red.sky); assert.deepEqual(skyAt(red.sky, 'day'), {}); assert.deepEqual(skyAt(undefined, 'day'), {});
});
test('generated maps are never in full daylight', () => { for (const m of [makeSite('suburb', 1), makeSite('stadium', 1), makeWorld('last-harvest', 1), makeWorld('splash-kingdom', 1)]) { assert.ok(HOURS[m.lighting], m.id); assert.ok(m.sky.sunI <= 1.1, m.id); assert.equal(m.sky.at, m.lighting); } });
