import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { share, segment, rings, HUBS, groupOf, PLACES, dockAt, shrunk, inFocus, RoundMenu } from './RoundMenu.js';
import { slotPrice } from './Hud.js';
import { CameraDirector } from '../anim/CameraDirector.js';
import { flowZone } from '../build/FlowZone.js';
import { SCHEMES, TINT, applyScheme } from './Palette.js';

test('segments never overlap, stay wide enough to hit and keep to their own side', () => {
    for (const tall of [20, 45, 90, 240]) {
        const q = rings(tall), r = (q.r2 + q.r3) / 2; assert.ok(q.r0 < q.r1 && q.r1 < q.r2 && q.r2 < q.r3 && q.r0 >= 150);
        for (const [k, h] of Object.entries(HUBS)) for (let n = 1; n <= 8; n++) {
            const cut = share(h.at, n, r).sort((a, b) => a[0] - b[0]); assert.ok(cut.every(([a, b]) => (b - a) * Math.PI / 180 * r >= 40), `${k} ${n}`);
            for (let i = 1; i < n; i++) assert.ok(cut[i][0] >= cut[i - 1][1] - 1e-6); assert.ok(Math.abs((cut[0][0] + cut.at(-1)[1]) / 2 - h.at) < 1e-6);
        }
    }
    assert.ok(share(0, 3, 150)[0][0] < share(0, 3, 150)[2][0], 'top to bottom beside the gun'); assert.ok(share(90, 3, 150)[0][0] > share(90, 3, 150)[2][0], 'left to right below');
    assert.match(segment(100, 70, 116, -34, 34), /^M[\d. ]+L[\d. ]+A116 116 0 0 1 [\d. ]+L[\d. ]+A70 70 0 0 0 [\d. ]+Z$/);
});
test('shooting has no fold-out: watch and reload lie beside it, other weapons are in the bag', () => {
    assert.deepEqual([{ key: 'weapon:carbine', group: 'weapon' }, { key: 'overwatch:', group: 'weapon' }, { key: 'reload:', group: 'weapon' }, { key: 'other:knife', group: 'weapon' }, { key: 'ability:rally', group: 'commander' }, { key: 'door:', group: 'tactical' }, { key: 'grenades:', group: 'equipment' }].map(groupOf), ['hub', 'side', 'side', 'bag', 'waist', 'near', 'none']);
});
test('every action still shows what it costs', () => {
    assert.equal(slotPrice({ cost: '2' }), '2 AP'); assert.equal(slotPrice({ cost: 'all' }), 'all AP'); assert.equal(slotPrice({ cost: '1', sub: '2 WP' }), '1 AP · 2 WP'); assert.equal(slotPrice({ cost: '0', sub: '2 WP' }), '2 WP'); assert.equal(slotPrice({ cost: '0' }), 'free'); assert.equal(slotPrice({ cost: 'in 2' }), 'in 2');
});
test('turning the view left puts the gun on the left shoulder, turning right brings it back', () => {
    const d = new CameraDirector({ aspect: 16 / 9 }), at = new THREE.Vector3(10.5, 1, 10.5), look = a => new THREE.Vector3(10.5 + Math.sin(a) * 12, 2.4, 10.5 - Math.cos(a) * 12);
    d.prepareAim(at, look(0), { side: 'right', tps3d: true }); d.track(look(0), 0.03); assert.equal(d.gunSide, 1);
    for (let i = 1; i <= 10; i++) d.track(look(-i * 0.04), 0.05); assert.equal(d.gunSide, -1); for (let i = 0; i < 40; i++) d.track(look(-0.4), 0.05); assert.ok(d._sideSign < -0.95);
    d.track(look(-0.36), 0.05); assert.equal(d.gunSide, -1, 'a small correction does not swap it');
    for (let i = 1; i <= 12; i++) d.track(look(-0.4 + i * 0.05), 0.05); assert.equal(d.gunSide, 1);
});
test('the movement area is one closed shape over a step and round a teammate', () => {
    const nodes = new Map(), zones = new Map(); for (let y = 0; y < 5; y++) for (let x = 0; x < 6; x++) { if (x === 2 && y === 2) continue; const k = `${x},${y}`; nodes.set(k, { x, y, z: x < 3 ? 1 : 1.5 }); zones.set(k, x < 4 ? 'blue' : 'yellow'); }
    const g = flowZone(nodes, zones, { taken: [{ x: 2, y: 2, z: 1 }] }); assert.equal(g.userData.sheets, 1);
    const p = g.getAttribute('position'), used = g.index.array; let covered = false; for (let i = 0; i < used.length; i += 3) { const cx = (p.getX(used[i]) + p.getX(used[i + 1]) + p.getX(used[i + 2])) / 3, cz = (p.getZ(used[i]) + p.getZ(used[i + 1]) + p.getZ(used[i + 2])) / 3; if (cx > 2.2 && cx < 2.8 && cz > 2.2 && cz < 2.8) covered = true; } assert.ok(covered, 'no hole under the teammate');
});
test('a colour choice changes every highlight', () => { for (const id of Object.keys(SCHEMES)) { applyScheme(id); assert.equal(`#${TINT.far.value.getHexString()}`, SCHEMES[id].far); } applyScheme('violet'); });
test('away from the soldier the ring shrinks into the chosen corner and always fits the screen', () => {
    for (const [W, H] of [[1280, 720], [1440, 860], [1920, 1080]]) for (const id of Object.keys(PLACES)) {
        const c = dockAt(id, W, H), q = shrunk(rings(50), 1); assert.ok(c.x - q.r3 >= 0 && c.x + q.r1 <= W && c.y - q.r1 >= 0 && c.y + q.r3 <= H, `${id} ${W}x${H}`);
    }
    assert.deepEqual(dockAt('nowhere', 1280, 720), dockAt('bl', 1280, 720)); assert.deepEqual(shrunk(rings(50), 0), rings(50)); assert.ok(shrunk(rings(50), 1).r0 < 60);
});
test('the ring stays in its corner until the soldier is clicked', () => {
    const q = rings(50); assert.ok(inFocus({ x: 720, y: 430 }, q, 1440, 860)); for (const p of [{ x: 60, y: 430 }, { x: 1400, y: 430 }, { x: 720, y: 20 }, { x: 720, y: 850 }]) assert.ok(!inFocus(p, q, 1440, 860));
    const clock = performance.now; let now = 1000; performance.now = () => now;
    try {
        const m = Object.assign(Object.create(RoundMenu.prototype), { pointer: { x: 720, y: 430 } }), at = { x: 720, y: 430, tall: 50 }, go = (clear = true, id = 'p0') => m.wants({ id }, at, q, clear);
        assert.equal(go(), false, 'choosing a soldier does not cover the ground around him'); now += 3000; assert.equal(go(), false, 'neither does pointing at him');
        m.call(); assert.equal(go(), true, 'a click on him opens it'); m.call(); assert.equal(go(), false, 'a second click closes it');
        m.call(); go(); m.pointer = { x: 1200, y: 200 }; go(); now += 400; assert.equal(go(), false, 'gone once the pointer has left'); m.pointer = { x: 715, y: 425 }; now += 900; assert.equal(go(), false, 'and it does not come back by itself');
        m.call(); assert.equal(go(), true); assert.equal(go(false), false, 'moving the camera away docks it at once'); m.call(); assert.equal(go(true, 'p1'), false, 'the next soldier starts with a free view');
    } finally { performance.now = clock; }
});
