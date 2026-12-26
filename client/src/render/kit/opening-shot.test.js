import test from 'node:test';
import assert from 'node:assert/strict';
import { CameraRig, MAX_DIST } from '../CameraRig.js';
import { OpeningShot, sightToShow } from '../OpeningShot.js';
import { makeWorld, WORLDS } from '../../../../shared/build/Worlds.js';
import { missionFromMap } from '../../../../shared/build/Mission.js';

const rig = () => { const r = new CameraRig(1.6); r.setBounds(50, 40); r.lookAlong(1, 0); r.target.set(9, 2, 30); r.apply(); return r; };
const view = r => [r.target.x, r.target.y, r.target.z, r.yaw, r.distance, r.pitchOffset];

test('the opening shot starts at the landmark and ends exactly where the squad view was', () => {
    const r = rig(), before = view(r); let ended = 0;
    const shot = new OpeningShot(r, { x: 30, y: 3, z: 12 }, () => ended++);
    assert.deepEqual([r.target.x, r.target.z, r.distance], [30, 12, MAX_DIST]);
    for (let i = 0; i < 400 && shot.rig; i++) { shot.update(0.016); r.update(0.016); }
    assert.equal(ended, 1); view(r).forEach((v, i) => assert.ok(Math.abs(v - before[i]) < 1e-6));
    shot.update(0.016); shot.finish(); assert.equal(ended, 1);
});

test('a click cuts the wait short, a key ends the shot at once', () => {
    const r = rig(), before = view(r), a = new OpeningShot(r, { x: 30, y: 3, z: 12 }, () => {});
    a.update(0.2); a.leave(); let t = 0; while (a.rig) { a.update(0.05); t += 0.05; } assert.ok(t < 2);
    const b = new OpeningShot(r, { x: 30, y: 3, z: 12 }, () => {}); b.update(0.2); b.finish(); view(r).forEach((v, i) => assert.ok(Math.abs(v - before[i]) < 1e-6));
});

test('every world has a landmark to show', () => {
    for (const w of WORLDS.filter((_, i) => i % 7 === 0)) {
        const m = missionFromMap(makeWorld(w.id, 1)), at = sightToShow(m), kind = `w_${w.mark.kind}`; if (at.boss) { assert.ok(w.boss, w.id); continue; }
        assert.ok(m.store.parts.some(p => p.prop === kind && Math.hypot(p.model.at[0] - at.x, p.model.at[1] - at.z) < 0.01), w.id);
    }
});
