import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from './Geometry.js';
import { pushOut, untangle } from './Overlaps.js';

const box = (x, y, w, d, z0, z1) => G.solid([[x, y], [x + w, y], [x + w, y + d], [x, y + d]], z0, z1), warn = () => {};
const rail = (id, x0, x1, y = 0, ref = 'ground/g1', h = 1) => { const q = [[x0, y - 0.03], [x1, y - 0.03], [x1, y + 0.03], [x0, y + 0.03]]; return { id, kind: 'railing', mat: 'railing', ref, h0: h, h1: h + 1, line: [q], solids: [G.solid(q, h, h + 1)] }; };
const wall = (id, x, y, w, d) => ({ id, kind: 'wall', ref: 'buildings/b/blocks', building: 'b', solids: [box(x, y, w, d, 0, 4)] });
const prop = (id, x, y, more = {}) => ({ id, kind: 'prop', prop: 'crate', ref: `props/${id}`, hp: 20, model: { at: [x, y, 1], rot: 0, pieces: [] }, solids: [box(x - 0.5, y - 0.5, 1, 1, 1, 2)], ...more });
const run = (parts, decor = []) => untangle({ parts, decor, warn });

test('a rail stops at a wall and goes on behind it; inside the wall it is gone', () => {
    const cut = run([rail(0, 0, 4), wall(1, 1.5, -1, 0.5, 2)]).filter(p => p.kind === 'railing'); assert.equal(cut.length, 2); assert.ok(cut[0].line[0][1][0] <= 1.55 && cut[1].line[0][0][0] >= 1.95);
    assert.equal(run([rail(0, 0, 4), wall(1, -1, -0.2, 6, 0.4)]).length, 1); assert.deepEqual(run([wall(0, -1, -0.2, 6, 0.4), rail(1, 0, 4), rail(2, 0, 4, 5)]).map(p => p.id), [0, 1]);
});
test('two rails on the same line become one, rails that meet at a corner both stay', () => {
    assert.equal(run([rail(0, 0, 4), rail(1, 0, 4)]).length, 1); const side = rail(1, 0, 4); side.line = [side.line[0].map(([x, y]) => [-y, x])]; side.solids = [G.solid(side.line[0], 1, 2)]; assert.equal(run([rail(0, 0, 4), side]).length, 2);
});
test('furniture slightly inside a wall moves out with what stands on it, deep inside it goes', () => {
    const decor = [{ model: { at: [0.7, 0.2, 2] } }], [, p] = run([wall(0, -0.2, -2, 0.4, 4), prop(1, 0.5, 0)], decor); assert.ok(p.model.at[0] > 0.69 && p.model.at[0] < 0.75); assert.ok(decor[0].model.at[0] > 0.88); assert.equal(pushOut(p.solids[0].ring, wall(0, -0.2, -2, 0.4, 4).solids[0].ring), null);
    assert.equal(run([wall(0, -3, -3, 6, 6), prop(1, 0, 0)]).length, 1); assert.equal(run([prop(0, 0, 0), prop(1, 0.1, 0)]).length, 1); assert.equal(run([prop(0, 0, 0), prop(1, 3, 0)]).length, 2);
    const giant = prop(1, 0, 0, { prop: 'w_stump', solids: [box(-2, -2, 4, 4, 1, 5)] }); assert.deepEqual(run([prop(0, 0.4, 0), giant]).map(p => p.prop), ['w_stump']);
});
