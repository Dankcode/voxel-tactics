// PLAN-17 lighting hooks: practical-light modes on LanternLights.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { LanternLights, LIGHT_MODES } from '../LanternLights.js';

const lamps = [
    { kind: 'streetlight', x: 2, y: 2, z: 1, yaw: 0 },
    { kind: 'wall_sconce', x: 8, y: 2, z: 1, yaw: 0 },
    { kind: 'park_lamp', x: 14, y: 2, z: 1, yaw: 0 }
];
const make = () => {
    const l = new LanternLights({ scene: new THREE.Scene(), lightingName: 'night' }, 3);
    l.scan({ width: 0, depth: 0, height: 0 }, lamps);
    return l;
};
const levels = l => l.pool.map(p => p.intensity);

test('normal mode is unchanged and unknown modes fall back to normal', () => {
    const l = make();
    l.update(0.016, null);
    const normal = levels(l);
    assert.ok(normal.every(v => v > 0));
    l.setMode('disco'); l.update(0.016, null);
    assert.equal(l.mode, 'normal');
    assert.deepEqual(levels(l), normal);
    assert.deepEqual(LIGHT_MODES, ['normal', 'flicker', 'alarm', 'blackout']);
});

test('blackout kills indoor fixtures and dims street lights; alarm pulses red; flicker stutters one light in three', () => {
    const l = make();
    l.update(0.016, null);
    const normal = levels(l);
    const indoor = l.assigned.findIndex(s => !s.outdoor), outdoor = l.assigned.findIndex(s => s.outdoor);
    l.setMode('blackout'); l.update(0.016, null);
    assert.equal(l.pool[indoor].intensity, 0);
    assert.ok(Math.abs(l.pool[outdoor].intensity - normal[outdoor] * 0.25) < 1e-9);
    l.setMode('alarm');
    const seen = new Set();
    for (let i = 0; i < 60; i++) { l.update(0.05, null); seen.add(l.pool[0].intensity.toFixed(3)); }
    assert.ok(seen.size > 5, 'alarm intensity animates');
    assert.equal(l.pool[0].color.getHex(), 0xff3b2f);
    l.setMode('flicker');
    const dips = [0, 0, 0];
    for (let i = 0; i < 400; i++) { l.update(0.05, null); l.pool.forEach((p, k) => { if (p.intensity < normal[k] * 0.2) dips[k]++; }); }
    assert.ok(dips[1] > 0 && dips[0] === 0 && dips[2] === 0, `only the middle light flickers (${dips})`);
    assert.notEqual(l.pool[0].color.getHex(), 0xff3b2f, 'colours restored after the alarm');
});
