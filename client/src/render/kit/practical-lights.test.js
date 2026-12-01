import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { LanternLights } from '../LanternLights.js';
import { LIGHTING } from '../Scene.js';
import { PIECES } from './KitPieces.js';
import { MODERN_PIECES, DECOR_LIGHTS } from './ModernPieces.js';
import { SLOTS } from './KitLibrary.js';
import { LightField } from '../../../../shared/lighting/LightField.js';
import { VoxelStore } from '../../../../shared/voxel/VoxelStore.js';

const scene = time => ({ scene: new THREE.Scene(), lightingName: time });
const street = [{ kind: 'streetlight', x: 4, y: 5, z: 1, yaw: 0 }];

test('street lamps cast useful non-shadowing light across dark streets', () => {
    const lights = new LanternLights(scene('night'), 2);
    lights.scan({ width: 0, depth: 0, height: 0 }, street);
    lights.update(1, new THREE.Vector3(4, 1, 5));
    assert.ok(lights.pool[0].intensity >= 15);
    assert.ok(lights.pool[0].distance >= 14);
    assert.equal(lights.pool[0].castShadow, false);
    lights.scene.lightingName = 'day';
    lights.update(1, new THREE.Vector3(4, 1, 5));
    assert.ok(lights.pool[0].intensity < 4);
});

test('night keeps readable sky fill without daylight-strength moonlight', () => {
    assert.ok(LIGHTING.night.sunI < LIGHTING.day.sunI * 0.3);
    assert.ok(LIGHTING.night.hemiI >= 0.2);
    assert.ok(LIGHTING.night.backI >= 0.4);
    assert.ok(LIGHTING['night-ops'].sunI < LIGHTING.night.sunI);
});

test('expanded architectural light pieces build cleanly and cast distinct colors in LanternLights & LightField', () => {
    assert.ok(SLOTS.lamp_cool && SLOTS.lamp_red && SLOTS.lamp_amber, 'emissive lamp slots defined');
    const modernKinds = ['streetlight_double', 'highway_gantry_light', 'park_lamp', 'sodium_mast', 'bollard_light', 'work_light', 'wall_sconce', 'pendant_lamp'];
    for (const id of modernKinds) {
        assert.ok(MODERN_PIECES[id], `missing modern light piece ${id}`);
        assert.ok(DECOR_LIGHTS.has(id), `${id} marked light: true`);
        const built = MODERN_PIECES[id].build();
        assert.ok(Array.isArray(built) && built.length >= 2, `${id} builds multi-part geometry`);
    }
    for (const id of ['lantern', 'sconce', 'emergency_beacon', 'emergency_wall', 'ceiling_pendant']) {
        assert.ok(PIECES[id], `missing kit light piece ${id}`);
        assert.ok(PIECES[id].build().length >= 2, `${id} builds multi-part non-cube geometry`);
    }

    const decor = [
        { kind: 'highway_gantry_light', x: 6, y: 6, z: 2, yaw: 0 },
        { kind: 'sodium_mast', x: 10, y: 6, z: 2, yaw: 0 },
        { kind: 'bollard_light', x: 14, y: 6, z: 2, yaw: 0 }
    ];
    const lights = new LanternLights(scene('night'), 4);
    lights.scan({ width: 0, depth: 0, height: 0 }, decor);
    lights.update(1, new THREE.Vector3(10, 4, 6));
    const colors = new Set(lights.pool.slice(0, 3).map(l => l.color.getHex()));
    assert.equal(colors.size, 3, 'different light types emit distinct color temperatures');

    const store = new VoxelStore(20, 14, 10);
    store.fill(0, 0, 0, 19, 13, 1, 'concrete');
    const lf = new LightField(store, { timeOfDay: 'night', decor });
    assert.ok(lf.at(6, 6, 6) > 4 && lf.at(10, 6, 6) > 4 && lf.at(14, 6, 3) > 4, 'LightField illuminates around all new fixture heights');
});
