import test from 'node:test';
import assert from 'node:assert/strict';
import { Pace, PACE } from '../Pace.js';

const run = (p, hz, seconds, from = 0) => { let n = 0; for (let t = from; t < from + seconds * 1000; t += 1000 / hz) if (p.due(t)) n++; return n / seconds; };
test('sixty frames a second at most, thirty when nothing happens', () => {
    for (const [hz, want] of [[60, 60], [75, 75], [120, 60], [144, 72]]) { const p = new Pace(); p.lively = true; assert.ok(Math.abs(run(p, hz, 4) - want) < 2, `${hz}`); }
    const p = new Pace(); p.lively = false; p.touch(0); run(p, 60, 4); assert.ok(Math.abs(run(p, 60, 4, 5000) - 30) < 2); p.touch(9000); assert.ok(run(p, 60, 2, 9000) > 55);
});
test('shadows are drawn again at once when the world changes, else a few times a second', () => {
    const p = new Pace(); p.lively = false; let n = 0; for (let t = 0; t < 2000; t += 16.7) if (p.shadows(t, 1)) n++; assert.ok(n >= 17 && n <= 21, `${n}`); p.shadows(2001, 1); assert.equal(p.shadows(2002, 2), true); assert.equal(p.shadows(2003, 2), false);
});
test('a slow graphics card gets fewer pixels, a slow processor does not', () => {
    const play = (gap, work) => { const p = new Pace(), out = []; p.lively = true; for (let t = 0; t < 20000; t += gap) { p.due(t); const k = p.scale(t, work); if (k) out.push(k); } return out; };
    assert.deepEqual(play(16.7, 4), []); assert.equal(play(40, 5).at(-1), PACE.steps.at(-1)); assert.deepEqual(play(40, 36), []);
});
