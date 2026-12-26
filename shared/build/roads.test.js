import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyMap } from './Edit.js';
import { stranded, settle } from './Roads.js';
import { makeSite } from './SiteRecipes.js';
import { makeWorld, WORLDS } from './Worlds.js';
import { SKIRMISH_IDS } from '../mapgen/PlotCatalogue.js';

const street = { id: 'r1', path: [[-4, 16], [44, 16]], width: 5 }, map = extra => emptyMap({ surface: 'paving', roads: [street], ...extra });
const car = (x, y, yaw = 0) => ({ id: 'p1', kind: 'sedan', x, y, yaw });

test('a vehicle needs road surface under it all the way to the edge of the map', () => {
    assert.deepEqual(stranded(map({ props: [car(20, 16)] })), []);
    assert.equal(stranded(map({ props: [car(20, 26)] })).length, 1, 'bare paving is no road');
    assert.deepEqual(stranded(map({ props: [car(20, 26, 90)], ground: [{ id: 'd', shape: 'box', x: 18.5, y: 17, w: 3, d: 13, surface: 'asphalt' }] })), []);
    assert.equal(stranded(map({ props: [car(20, 26, 90)], ground: [{ id: 'd', shape: 'box', x: 18.5, y: 22, w: 3, d: 8, surface: 'asphalt' }] })).length, 2, 'the car and its yard have no way in');
    assert.equal(stranded(map({ props: [car(20, 26, 90)], ground: [{ id: 'd', shape: 'box', x: 19, y: 17, w: 2, d: 13, surface: 'asphalt' }] })).length, 1, 'too narrow to drive');
    assert.equal(stranded(map({ roads: [{ id: 'r1', path: [[6, 16], [30, 16]], width: 5 }], props: [car(20, 16)] })).length, 2, 'a road that leaves nowhere');
});

test('settle swaps what cannot drive for cover', () => {
    const m = settle(map({ props: [car(20, 26), { ...car(10, 16), id: 'p2' }] })); assert.deepEqual(stranded(m), []); assert.notEqual(m.props[0].kind, 'sedan'); assert.equal(m.props[1].kind, 'sedan');
});

for (const [name, list, make] of [['skirmish site', SKIRMISH_IDS, makeSite], ['world', WORLDS.map(w => w.id), makeWorld]]) test(`every car, garage, yard and road of every ${name} is joined to a road out`, () => {
    for (const id of list) assert.deepEqual(stranded(make(id, 1)), [], id);
});
