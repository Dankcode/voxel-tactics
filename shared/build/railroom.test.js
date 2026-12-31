import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from './Geometry.js';
import { PROPS } from './Catalogue.js';
import { FOOTPRINTS } from './Footprints.js';
import { clearRails, slicesOf } from './RailRoom.js';
import { pushOut } from './Overlaps.js';
import { compileMap } from './Compile.js';
import { makeWorld } from './Worlds.js';
import { makeSite } from './SiteRecipes.js';

const slab = { id: 0, kind: 'ground', walk: true, ref: 'ground/base', solids: [G.solid([[0, 0], [20, 0], [20, 20], [0, 20]], 0, 1)] };
const rail = y => { const q = [[0, y - 0.03], [20, y - 0.03], [20, y + 0.03], [0, y + 0.03]]; return { id: 1, kind: 'railing', mat: 'railing', ref: 'ground/g1', h0: 1, h1: 2, line: [q], solids: [G.solid(q, 1, 2)] }; };
const decor = (kind, x, y) => ({ ref: `props/${kind}`, kind, model: { pieces: PROPS[kind].pieces, at: [x, y, 1], rot: 0, scale: 1 } });
const clash = (item, y) => slicesOf(item.model).some(s => s.z0 < 1.9 && s.z1 > 1.15 && pushOut(s.ring, rail(y).line[0])?.deep > 0.02);
const run = (parts, list, more = {}) => clearRails({ parts, decor: list, warn() {}, ...more });

test('a lamp in a railing steps aside and takes its light along', () => {
    const lamp = decor('streetlight', 10, 10), list = [lamp], lamps = [{ ref: lamp.ref, x: 9.5, y: 9.5, z: 1 }]; assert.ok(clash(lamp, 10)); run([slab, rail(10)], list, { lamps }); assert.equal(list.length, 1); assert.ok(!clash(lamp, 10)); assert.ok(Math.abs(lamps[0].x + 0.5 - lamp.model.at[0]) < 1e-3 && Math.abs(lamps[0].y + 0.5 - lamp.model.at[1]) < 1e-3);
});
test('the whole shape counts: leaves above the trunk stay out of a railing on a higher floor', () => {
    const tree = decor('tree_birch', 10, 10.9), high = rail(10); high.h0 = 3; high.h1 = 4; const list = [tree]; run([slab, high], list); assert.equal(list.length, 1); assert.ok(!slicesOf(tree.model).some(s => s.z0 < 3.95 && s.z1 > 3.15 && pushOut(s.ring, high.line[0])?.deep > 0.03));
});
test('without room an ordinary object goes, a blockade stays and a large story piece opens the railing', () => {
    const strip = { ...slab, solids: [G.solid([[9, 9.7], [11, 9.7], [11, 10.3], [9, 10.3]], 0, 1)] }, list = [decor('streetlight', 10, 10)]; run([strip, rail(10)], list); assert.equal(list.length, 0);
    const bags = { id: 2, kind: 'prop', prop: 'sandbags', ref: 'props/b', hp: 20, model: { pieces: PROPS.sandbags.pieces, at: [10, 10, 1], rot: 0 }, solids: [G.solid([[9, 9.7], [11, 9.7], [11, 10.3], [9, 10.3]], 1, 1.85)] }; assert.ok(run([strip, rail(10), bags], []).parts.includes(bags));
    const root = [decor('buttress', 10, 10)]; assert.ok(run([slab, rail(10)], root).blocks.length); assert.equal(root.length, 1);
});
test('every object has its shape on file', () => { const none = Object.values(PROPS).flatMap(d => d.pieces || []).map(p => p[0]).filter(id => !FOOTPRINTS[id] && !['forklift', 'rift_core', 'console_big'].includes(id)); assert.deepEqual([...new Set(none)], []); });
test('generated maps keep objects out of rails', () => {
    for (const m of [makeWorld('last-harvest', 1), makeWorld('tidewater', 1), makeSite('bus_depot', 1)]) { const c = compileMap(m), before = JSON.stringify([c.parts.filter(p => p.kind === 'prop').map(p => p.model.at), c.decor.map(d => d.model.at)]); const again = clearRails({ parts: c.parts, decor: c.decor, warn() {} }); assert.equal(JSON.stringify([again.parts.filter(p => p.kind === 'prop').map(p => p.model.at), c.decor.map(d => d.model.at)]), before, m.id); }
});
