import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { LanternLights } from '../LanternLights.js';
import { LIGHTING } from '../Scene.js';
import { missionBackdrop } from '../MissionBackdrop.js';
import { BuildingView } from '../BuildingView.js';
import { planRoadPaint } from '../RoadMarkings.js';
import { PIECES } from './KitPieces.js';
import { MODERN_PIECES, MODERN_OVERHANG, DECOR_LIGHTS } from './ModernPieces.js';
import { RAILING_STYLES } from './RailingPieces.js';
import { SLOTS } from './KitLibrary.js';
import { LightField } from '../../../../shared/lighting/LightField.js';
import { OPERATION_TIMES, generateOperation } from '../../../../shared/mapgen/Generator.js';
import { MAT } from '../../../../shared/voxel/Materials.js';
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

test('simplified circular road signs, highway signs, climb pipes, and metro pieces build cleanly', () => {
    assert.ok(SLOTS.sign_green && SLOTS.sign_blue, 'sign green & blue slots defined');
    for (const id of [
        'traffic_signal', 'stop_sign', 'street_sign',
        'speed_sign', 'no_entry_sign', 'roundabout_sign', 'metro_roundel',
        'highway_gantry_sign', 'highway_exit_sign',
        'climb_pipe', 'climb_pipe_top', 'metro_track_tie', 'metro_catenary', 'metro_car'
    ]) {
        assert.ok(MODERN_PIECES[id], `missing MODERN_PIECES.${id}`);
        assert.ok(PIECES[id], `missing PIECES.${id}`);
        const built = PIECES[id].build();
        assert.ok(Array.isArray(built) && built.length >= 1, `${id} builds valid geometry`);
    }
});

test('highway_gantry_sign faces oncoming ±X traffic, traffic_signal heads face perpendicular (-X), and fountain renders as 2x2 object', () => {
    const boxOf = part => {
        part.geometry.computeBoundingBox();
        return part.geometry.boundingBox;
    };
    const gantryGreen = boxOf(PIECES.highway_gantry_sign.build().find(p => p.slot === 'sign_green'));
    assert.ok((gantryGreen.max.z - gantryGreen.min.z) > (gantryGreen.max.x - gantryGreen.min.x) * 4,
        'highway_gantry_sign signboard should span along Z to face oncoming ±X traffic');

    const signalRed = boxOf(PIECES.traffic_signal.build().find(p => p.slot === 'red'));
    assert.ok(signalRed.max.x < -0.05 && signalRed.max.z < 2.4,
        'traffic_signal lamps should face perpendicular (-X) rather than along the +Z mast arm');

    assert.ok(SLOTS.fountain_water, 'fountain_water slot should be defined');
    assert.ok(MODERN_OVERHANG.has('fountain'), 'fountain should be registered in MODERN_OVERHANG');
    const fountainParts = PIECES.fountain.build();
    assert.ok(fountainParts.some(p => p.slot === 'fountain_water'), 'fountain should include recessed water geometry');
});

test('LanternLights remain strictly static across camera and mouse focus moves in dark maps', () => {
    const lights = new LanternLights(scene('noir'), 6);
    const decor = [];
    for (let i = 0; i < 16; i++) {
        decor.push({ kind: i % 2 === 0 ? 'streetlight' : 'sodium_mast', x: 3 + (i % 4) * 12, y: 4 + Math.floor(i / 4) * 9, z: 1, yaw: 0 });
    }
    lights.scan({ width: 48, depth: 40, height: 10, get: () => 0 }, decor);
    lights.update(1, new THREE.Vector3(2, 1, 2));
    const snap = lights.pool.map(l => ({ x: l.position.x, y: l.position.y, z: l.position.z, i: l.intensity, d: l.distance, c: l.color.getHex() }));
    assert.ok(snap.every(s => s.i > 0), 'all static pool slots lit across map');

    for (const focus of [new THREE.Vector3(46, 1, 38), new THREE.Vector3(24, 1, 20), new THREE.Vector3(0, 1, 40)]) {
        lights.update(1, focus);
        const cur = lights.pool.map(l => ({ x: l.position.x, y: l.position.y, z: l.position.z, i: l.intensity, d: l.distance, c: l.color.getHex() }));
        assert.deepEqual(cur, snap, 'lights never pop or move when mouse/camera focus shifts');
    }
});

test('missionBackdrop uses lightweight 2D plane geometry with no 3D house clutter', () => {
    const bg = missionBackdrop(48, 40, 'test-noir', {
        family: 'downtown',
        roadExits: [{ side: 'w', from: [0, 10], to: [0, 15] }, { side: 'e', from: [47, 10], to: [47, 15] }]
    });
    assert.ok(bg.children.length <= 12, `expected <= 12 lightweight 2D backdrop meshes, got ${bg.children.length}`);
    const skylineCards = bg.children.filter(c => c.userData.isSkylineCard);
    assert.equal(skylineCards.length, 4, 'four 2D horizon skyline cards frame N/S/E/W');
    for (const card of skylineCards) {
        assert.equal(card.geometry.type, 'PlaneGeometry', 'skyline card uses 2D PlaneGeometry');
        assert.equal(card.material.side, THREE.FrontSide, 'skyline card faces inward with FrontSide culling');
    }
    assert.ok(bg.children.every(c => c.geometry?.type === 'PlaneGeometry'), 'flat backdrop uses only PlaneGeometry without 3D house boxes');
    const horizonStrips = bg.children.filter(c => c.userData.isHorizonGround);
    assert.equal(horizonStrips.length, 4, 'four exterior horizon ground strips leave map interior open for lower floors');
    for (const h of horizonStrips) {
        h.geometry.computeBoundingBox();
        const bb = h.geometry.boundingBox;
        const minX = h.position.x + bb.min.x, maxX = h.position.x + bb.max.x;
        const minZ = h.position.z + bb.min.z, maxZ = h.position.z + bb.max.z;
        const overlapsPlayfield = maxX > 0.01 && minX < 47.99 && maxZ > 0.01 && minZ < 39.99;
        assert.equal(overlapsPlayfield, false, 'exterior horizon strips never cover [0..W, 0..D] lower terrain');
    }
    bg.userData.dispose();
});

test('noir lighting preset and LightField wire cleanly across operations', () => {
    assert.ok(OPERATION_TIMES.includes('noir'), 'noir included in OPERATION_TIMES');
    assert.ok(LIGHTING.noir, 'LIGHTING.noir defined');
    assert.ok(LIGHTING.noir.sunI < LIGHTING.day.sunI * 0.25, 'noir keeps low atmospheric moonlight/key light');
    assert.ok(LIGHTING.noir.backI >= 0.5, 'noir uses strong rim silhouette backlight');
    const store = new VoxelStore(12, 12, 6);
    store.fill(0, 0, 0, 11, 11, 0, 'asphalt');
    const lf = new LightField(store, { timeOfDay: 'noir', decor: [{ kind: 'sodium_mast', x: 5, y: 5, z: 1, yaw: 0 }] });
    assert.equal(lf._skyAmbient, 2, 'noir uses low dark-sky ambient level 2');
});

test('highway overpass builds one-piece sidewalk portal bents, jersey edge barriers, pure asphalt deck, hides on zoom, and draws straight lines with zero crosswalks', () => {
    for (const id of ['highway_y_strut', 'highway_portal_bent', 'road_scaffold_bent']) {
        assert.ok(MODERN_PIECES[id] && PIECES[id], `${id} registered`);
        assert.ok(PIECES[id].build().length >= 1, `${id} geometry builds cleanly`);
        assert.equal(PIECES[id].build().length, 1, `${id} renders as one unified concrete mesh`);
    }

    for (const plot of ['highway_overpass', 'highway_viaduct']) {
        const { mission: m, layout } = generateOperation({ plot, seed: 1, timeOfDay: 'noir' });
        const ov = m.meta.terrain.overpass;
        assert.ok(ov && ov.piers >= 2 && ov.piers <= 3, `${plot}: expected 2-3 sidewalk portal piers, got ${ov?.piers}`);
        const G = m.meta.streetDatum;
        const mainRoad = (layout.plot?.lots || []).find(l => l.road && (l.road.e || l.road.w) && !l.road.n && !l.road.s);
        if (mainRoad) {
            const laneY0 = mainRoad.ly * 8 + 1, laneY1 = mainRoad.ly * 8 + 6;
            for (let x = ov.x0; x <= ov.x1; x++) {
                for (let y = laneY0; y <= laneY1; y++) {
                    for (let z = G + 3; z <= ov.deckZ - 2; z++) {
                        assert.equal(m.store.isSolid(x, y, z), false, `${plot}: ground lane (${x},${y},${z}) blocked under overpass`);
                    }
                    for (let z = G + 1; z <= ov.deckZ - 2; z++) {
                        const cell = m.store.get(x, y, z);
                        assert.ok(cell !== MAT.concrete && cell !== MAT.concrete_wall, `${plot}: overpass pier descends into ground lane (${x},${y},${z})`);
                    }
                }
            }
        }
        for (let x = ov.x0; x <= ov.x1; x++) {
            for (let y = ov.y0; y <= ov.y1; y++) {
                const cellMat = m.store.get(x, y, ov.deckZ);
                assert.ok(cellMat === MAT.asphalt || cellMat === MAT.ladder, `${plot}: overhead deck (${x},${y}) uses asphalt without walkways (got ${cellMat})`);
            }
            for (const ey of [ov.y0, ov.y1]) {
                const top = m.store.get(x, ey, ov.deckZ + 1);
                assert.notEqual(top, MAT.railing, `${plot}: overhead edge (${x},${ey}) uses jersey barrier instead of pedestrian railing`);
            }
        }
        for (const ex of [ov.x0, ov.x1]) {
            for (let y = ov.y0 + 1; y <= ov.y1 - 1; y++) {
                assert.notEqual(m.store.get(ex, y, ov.deckZ + 1), MAT.jersey, `${plot}: highway end (${ex},${y}) must not be blocked by transverse jersey barrier`);
            }
        }
        const bents = (m.visual?.decor || []).filter(d => d.kind === 'highway_portal_bent');
        assert.equal(bents.length, ov.piers, `${plot}: emits one monolithic highway_portal_bent per pier`);
        assert.equal((m.visual?.decor || []).filter(d => d.kind === 'highway_y_strut').length, 0, `${plot}: no legacy split y-struts`);
    }

    const { mission: m } = generateOperation({ plot: 'highway_overpass', seed: 1, timeOfDay: 'noir' });
    const ov = m.meta.terrain.overpass;
    assert.ok(m.store.mat.every(id => id !== MAT.road_mark), 'highway deck uses pure asphalt with no voxel road_mark squares');

    const { bars, overpassQuads } = planRoadPaint(m.store, id => id === MAT.asphalt || id === MAT.road_mark, {
        streetDatum: m.meta.streetDatum,
        overpass: ov
    });
    assert.ok(overpassQuads.length >= 2, 'straight continuous highway lines emitted for divided overpass');
    assert.ok(overpassQuads.every(q => Math.abs(q.c[0][0] - q.c[1][0]) > 4 && Math.abs(q.c[0][1] - q.c[2][1]) < 0.25), 'overpass lines are straight longitudinal strips');
    const overpassBars = bars.filter(b => b.z >= ov.deckZ - 1 && b.y0 >= ov.y0 && b.y1 <= ov.y1);
    assert.equal(overpassBars.length, 0, 'zero zebra crosswalk bars drawn on elevated overpass deck');

    const bv = new BuildingView(m);
    bv.update({ cutZ: Infinity, mode: 'auto', zoomFloor: 0 });
    assert.equal(bv.isOverpassHidden(), false, 'overpass visible at roof/overview zoom');
    bv.update({ cutZ: m.meta.streetDatum + 3, mode: 'auto', zoomFloor: 1 });
    assert.equal(bv.isOverpassHidden(), true, 'overpass hides cleanly when zooming into floor level');
    assert.equal(bv.hiddenAt(10, ov.y0 + 1, ov.deckZ), true, 'overpass deck cells hidden when zoomed in');
    const bent = (m.visual?.decor || []).find(d => d.kind === 'highway_portal_bent');
    assert.ok(bent, 'highway_overpass emits highway_portal_bent');
    assert.equal(bv.hiddenAt(bent.x, ov.legNorth, ov.deckZ - 1), true, 'portal bent cap beam hides with overpass');
    assert.equal(bv.hiddenAt(Math.floor(bent.x + 0.5), Math.floor(bent.y + 0.5), bent.z), true, 'highway_portal_bent decor hides with overpass');
});

test('ladder and climb pipe segments ground into floors, brace into slim walls, and stay noticeable yet low-profile', () => {
    const bounds = parts => {
        const box = new THREE.Box3();
        for (const p of parts) {
            p.geometry.computeBoundingBox();
            box.union(p.geometry.boundingBox);
        }
        return box;
    };
    for (const id of [
        'ladder', 'ladder_bottom', 'ladder_top', 'ladder_foot', 'ladder_wall_brace',
        'climb_pipe', 'climb_pipe_bottom', 'climb_pipe_top', 'climb_pipe_foot'
    ]) {
        assert.ok(MODERN_PIECES[id], `missing MODERN_PIECES.${id}`);
        assert.ok(PIECES[id], `missing PIECES.${id}`);
        assert.equal(MODERN_OVERHANG.has(id), true, `${id} registered in MODERN_OVERHANG`);
    }
    for (const id of ['ladder_foot', 'climb_pipe_foot']) {
        const box = bounds(PIECES[id].build());
        assert.ok(box.min.y < 0, `${id} footplate/collar extends down into floor top (${box.min.y})`);
        assert.ok(box.max.y >= 0.45, `${id} extension reaches cleanly through ground drops (${box.max.y})`);
    }
    for (const id of ['ladder_top', 'climb_pipe_top']) {
        const parts = PIECES[id].build();
        const box = bounds(parts);
        assert.ok(box.min.z <= -0.70, `${id} top plate/flange anchors into deck (${box.min.z})`);
        assert.ok(box.max.y >= 1.15 && box.max.y <= 1.40, `${id} low-profile grab return stays anchored to floor (${box.max.y})`);
        assert.ok(parts.some(p => p.slot === 'steel_yellow'), `${id} includes high-visibility safety-yellow accent`);
    }
    const braceBox = bounds(PIECES.ladder_wall_brace.build());
    assert.ok(braceBox.min.z <= -0.82, `ladder_wall_brace embeds into slim walls (${braceBox.min.z})`);
});

test('all four modular railing styles and escape_rail anchor cleanly below y = 0 and stay within bounds', () => {
    const bounds = parts => {
        const box = new THREE.Box3();
        for (const p of parts) {
            p.geometry.computeBoundingBox();
            box.union(p.geometry.boundingBox);
        }
        return box;
    };
    for (const style of RAILING_STYLES) {
        for (const kind of ['post', 'span']) {
            const id = `rail_${style}_${kind}`;
            assert.ok(MODERN_PIECES[id], `missing MODERN_PIECES.${id}`);
            assert.ok(PIECES[id], `missing PIECES.${id}`);
            assert.equal(MODERN_OVERHANG.has(id), true, `${id} registered in MODERN_OVERHANG`);
            const box = bounds(PIECES[id].build());
            assert.ok(box.min.y < 0, `${id} anchors cleanly into ground/slab (min.y=${box.min.y})`);
            assert.ok(box.max.y <= 0.98 && box.max.y >= 0.85, `${id} railing height within ergonomic band (${box.max.y})`);
        }
    }
    assert.equal(MODERN_OVERHANG.has('escape_rail'), true, 'escape_rail registered in MODERN_OVERHANG');
    const escBox = bounds(PIECES.escape_rail.build());
    assert.ok(escBox.min.y < 0, `escape_rail base shoes anchor into grate rim (${escBox.min.y})`);
    assert.ok(escBox.max.z <= 0.5, `escape_rail stays within outer cell edge (${escBox.max.z})`);
});
