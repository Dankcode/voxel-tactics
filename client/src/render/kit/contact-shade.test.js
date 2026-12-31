import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffers, PartPainter } from '../../build/PartMesh.js';
import { CONTACT, contact, contactAt, modelCode, pad, shellCode, strip } from '../../build/Contact.js';

const recorder = () => { const calls = []; return { calls, soft: (pos, soft, idx) => calls.push({ pos, soft, idx }) }; };
const upward = ({ pos, idx }) => { for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => idx[i + k] * 3), u = [0, 2].map(k => pos[b + k] - pos[a + k]), v = [0, 2].map(k => pos[c + k] - pos[a + k]); if (u[1] * v[0] - u[0] * v[1] <= 0) return false; } return true; };

test('ground shadows face up on every side of a wall and stay small', () => {
    for (const [a, b, n] of [[[0, 0], [3, 0], [0, -1]], [[3, 0], [0, 0], [0, 1]], [[0, 0], [0, 3], [1, 0]], [[0, 3], [0, 0], [-1, 0]]]) { const r = recorder(); strip(r, a, b, n, 0, 0, 1, 0.5, [true, true]); assert.ok(upward(r.calls[0])); assert.equal(r.calls[0].idx.length, 18); }
    const r = recorder(); pad(r, 5, 5, 0, 1, 0.5, 0.7, [0.4, 0.4, 0, 0.4], 0.5); assert.ok(upward(r.calls[0])); assert.equal(r.calls[0].idx.length, 36);
});
test('a wall is shaded from the ground on each side, an upper wall has no shade outside', () => {
    const line = [[[0, 0], [2, 0], [2, 0.2], [0, 0.2]]], wall = { kind: 'wall', id: 1, building: 'b', outer: true, h0: 3.2, h1: 6, line }, r = recorder(), view = { storeys: new Map([['b', 2]]), meets: () => [], support: (x, y) => (y > 0.2 ? 3.2 : null) };
    const foot = contact(view, wall, r); assert.equal(r.calls.length, 1); assert.equal(foot([1, 0, 4], [0, -1, 0]), null); assert.equal(foot([1, 0.2, 4], [0, 1, 0]), 3.2); assert.equal(foot([1, 0.1, 6], [0, 0, 1]), null);
    const door = recorder(); contact(view, { ...wall, opening: { sill: 0 } }, door); assert.equal(door.calls.length, 0); assert.equal(contact(view, { ...wall, broken: true }, door), null);
});
test('the shade ends about a metre up and its codes keep the kinds of surface apart', () => {
    assert.ok(contactAt(0) < 0.4 && contactAt(0) > 0.2); assert.equal(contactAt(1.3), 1); assert.equal(shellCode(null), 127); assert.equal(shellCode(0), 0); for (const h of [0, 0.5, 1.2, 9, null]) { const k = modelCode(h) / 127; assert.ok(k > 0.25 && k < 0.75); } assert.doesNotMatch(CONTACT, /for\s*\(|while|texel|texture/);
});
test('edge stones meet in a mitre at every corner of a pool and end square where the edge ends', () => {
    const ring = [[2, 2], [2, 4], [4, 4], [4, 2]], look = low => ({ size: [10, 10], map: {}, groundTop: () => low(), footing: (x, y) => low(x, y) }), top = (low) => { const bufs = new Buffers(); new PartPainter(() => new Proxy({}, { get: () => ({}) }), look(low)).paint(bufs, { kind: 'ground', look: 'paving', top: 2, solids: [], outline: [[ring]] }); const { pos, nor } = bufs.get('coping'), out = []; for (let i = 0; i < pos.length; i += 3) if (nor[i + 1] === 1) out.push([pos[i], pos[i + 2]].map(v => Math.round(v * 100) / 100)); return out; };
    const all = top(() => 0), has = (l, x, y) => l.filter(p => p[0] === x && p[1] === y).length; assert.equal(all.length, 16); for (const [x, y] of [[1.7, 1.7], [1.7, 4.3], [4.3, 4.3], [4.3, 1.7]]) assert.equal(has(all, x, y), 2);
    const part = top((x) => (x > 3.9 ? 2 : 0)); assert.ok(has(part, 4, 1.7) && has(part, 4, 4.3) && !has(part, 4.3, 1.7));
});
test('an underground wall ends below the ground and floor over it, and a covered pit has no edge stones', () => {
    const looks = () => new Proxy({}, { get: () => ({}) }), line = [[[0, 0], [2, 0], [2, 0.2], [0, 0.2]]], tops = ground => { const bufs = new Buffers(); new PartPainter(looks, { size: [10, 10], map: {}, groundTop: () => ground, footing: () => 0, wallEnd: () => 'joined', roomStyle: () => null }).paint(bufs, { kind: 'wall', look: 'wall', outer: true, hp: 1, maxHp: 1, level: 0, h0: 1, h1: 5.2, line }); return Math.max(...[...bufs.map.values()].flatMap(b => b.pos.filter((_, i) => i % 3 === 1))); };
    assert.ok(tops(5.12) < 5.1); assert.ok(tops(1) > 5.1 && tops(1) < 5.2);
    const ring = [[2, 2], [2, 4], [4, 4], [4, 2]], edge = lid => { const bufs = new Buffers(); new PartPainter(looks, { size: [10, 10], map: {}, groundTop: () => 0, footing: () => 0, lidded: () => lid }).paint(bufs, { kind: 'ground', look: 'paving', top: 2, solids: [], outline: [[ring]] }); return bufs.map.has('coping'); }; assert.ok(edge(false)); assert.ok(!edge(true));
});
test('shadow strips on a curved wall meet without a gap', () => {
    const at = a => [Math.cos(a) * 5, Math.sin(a) * 5], inn = a => [Math.cos(a) * 4.8, Math.sin(a) * 4.8], line = [0, 1, 2].map(i => [at(i * 0.1), at((i + 1) * 0.1), inn((i + 1) * 0.1), inn(i * 0.1)]), r = recorder(), view = { storeys: new Map(), meets: () => [], support: () => 0 }; contact(view, { kind: 'wall', id: 1, building: 'b', outer: true, h0: 0, h1: 3, line }, r);
    const outer = r.calls.filter((_, i) => i % 2 === 0).map(c => c.pos), ends = p => { const n = p.length / 3, l = []; for (let i = 1; i < n; i += 2) l.push([p[i * 3], p[i * 3 + 2]]); return l; }, all = outer.map(ends), near = (a, b) => Math.min(...a.flatMap(p => b.map(q => Math.hypot(p[0] - q[0], p[1] - q[1])))); assert.ok(near(all[0], all[1]) < 0.01 && near(all[1], all[2]) < 0.01);
});
