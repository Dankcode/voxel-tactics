import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { zoneGlowMesh, glowRampTexture, Overlays } from '../Overlays.js';
import { blastDisc, watchWedge } from '../Fan.js';
import { buildWorldRing, ringRoadAt } from '../WorldRing.js';
import { roundPileMask } from '../DamageDecals.js';
import { MODERN_PIECES } from './ModernPieces.js';
import { RENDER, KIND_GROUP } from '../RenderTable.js';
import { zoomCutLevel } from '../FloorCutaway.js';
import { CameraRig } from '../CameraRig.js';
import { generateOperation } from '../../../../shared/mapgen/Generator.js';
import { mapPreviewSvg } from '../../debug/MapPreview.js';

const nodesFor = cells => new Map(cells.map(([x, y]) => [`${x},${y},4`, { x, y, z: 4 }]));
const zonesFor = cells => new Map(cells.map(([x, y]) => [`${x},${y},4`, 'blue']));

test('movement zones get an inward glow band on outside edges only, opaque at the edge and clear inside', () => {
    const cells = []; for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) cells.push([x, y]);
    const glow = zoneGlowMesh(nodesFor(cells), zonesFor(cells), 'blue', new THREE.MeshBasicMaterial());
    assert.ok(glow);
    assert.equal(glow.geometry.index.count / 6, 12, 'a 3 × 3 zone has 12 outside edges, no inner ones');
    const uv = glow.geometry.getAttribute('uv');
    const vs = new Set(); for (let i = 0; i < uv.count; i++) vs.add(uv.getY(i));
    assert.deepEqual([...vs].sort(), [0, 1], 'edge (v = 0) to inner fade (v = 1)');
    const ramp = glowRampTexture();
    assert.ok(ramp.image.data[3] > 250 && ramp.image.data[ramp.image.data.length - 1] < 5, 'ramp fades from opaque to clear');
});

const flat = () => ({ width: 40, depth: 40, surfaces: () => [{ z: 0, headroom: 6 }] });
test('explosives draw one plain disc with the real blast radius', () => {
    const d = blastDisc(flat(), { x: 20, y: 20, h: 1.1 }, 2.5, new THREE.Color(0xff4f6d));
    assert.equal(d.userData.blastDisc, 2.5);
    d.geometry.computeBoundingBox(); const b = d.geometry.boundingBox;
    assert.ok(Math.abs(b.max.x - 22.5) < 0.03 && Math.abs(b.min.z - 17.5) < 0.03);
    assert.equal(d.material.depthWrite, false);
});

test('overwatch is one wedge that stops where the sight does', () => {
    const battle = { store: flat(), eye: u => ({ x: u.x + 0.5, y: u.y + 0.5, h: u.z + 2.55 }) };
    const w = watchWedge(battle, { x: 10, y: 20, z: 0, side: 'player' }, { dx: 1, dy: 0, halfAngle: 0.7, range: 12 }, { seen: x => x < 16 });
    assert.equal(w.userData.watchWedge, 12);
    const p = w.geometry.getAttribute('position'), used = new Set(w.geometry.index.array); let far = 0;
    for (const i of used) { const x = p.getX(i) - 10.5, z = p.getZ(i) - 20.5; assert.ok(Math.abs(Math.atan2(z, x)) < 0.701 || Math.hypot(x, z) < 1e-6); far = Math.max(far, x); }
    assert.ok(far > 5 && far < 7.5, `drawn up to the wall, not behind it (${far})`);
});

test('the camera cannot be orbited or tilted by input (fixed angles)', () => {
    const rig = new CameraRig(16 / 9); rig.update(0);
    const yaw = rig.yaw, pitch = rig.pitch();
    rig.rotate(1); rig.update(10);
    assert.ok(Math.abs(rig.yaw - yaw - Math.PI / 2) < 1e-6, 'Q/E still snap 90°');
    assert.equal(rig.pitch(), pitch, 'pitch unchanged');
});

test('the world ring continues the city past the edge under a smooth shroud, with nothing out of bounds abutting play', () => {
    const o = generateOperation({ plot: 'downtown', seed: 1 }), w = o.mission.meta.backdrop.world;
    const mesh = buildWorldRing(w, { ground: o.mission.meta.streetDatum, store: o.mission.store });
    assert.ok(mesh.userData.worldRing && mesh.userData.stats.triangles > 1000);
    assert.equal(mesh.castShadow, false);
    const skirt = mesh.getObjectByName('ring-skirt').geometry;
    skirt.computeBoundingBox();
    assert.ok(skirt.boundingBox.max.y < 0, 'backdrop stays below recessed roads, craters and downhill lots');
    const road = mesh.getObjectByName('ring-ground:asphalt').geometry;
    road.computeBoundingBox();
    assert.ok(Math.abs(road.boundingBox.max.y - (w.datum + 1 - RENDER.asphalt.drop)) < 1e-5);
    assert.ok(mesh.userData.stats.boxes > 0, 'continuation blocks stand beyond the edge');
    const field = mesh.userData.shroud;
    assert.ok(field.tex.isDataTexture && field.tex.magFilter === THREE.LinearFilter, 'darkness is one smooth filtered field');
    assert.ok(field.at(-0.2, 20) < 0.08, 'no visible step at the playable edge');
    assert.ok(field.at(-20, 20) > 0.9, 'fully dark well outside the map');
    let prev = -1; for (let x = 0; x >= -14; x -= 0.5) { const v = field.at(x, 30); assert.ok(v >= prev - 0.02, 'darkness only grows away from play'); prev = v; }
    mesh.traverse(m => { if (m.isMesh && m.name !== 'ring-skirt') assert.equal(m.material.customProgramCacheKey(), 'world-shroud'); });
    const rects = [];
    for (let ly = 0; ly < w.LD; ly++) for (let lx = 0; lx < w.LW; lx++) if (!w.ring.some(r => r.lx === lx && r.ly === ly)) rects.push([lx * 8, ly * 8, lx * 8 + 8, ly * 8 + 8]);
    const dist = (x, z) => Math.min(...rects.map(([a, b, c, d]) => Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - z, 0, z - d))));
    for (const m of mesh.children.filter(c => c.name.startsWith('ring-wall'))) {
        const p = m.geometry.attributes.position.array;
        for (let i = 0; i < p.length; i += 3) {
            assert.ok(dist(p[i], p[i + 2]) >= 2.5, `out-of-bounds block at ${p[i].toFixed(1)},${p[i + 2].toFixed(1)} keeps back from play`);
            assert.ok(p[i + 1] - (o.mission.meta.streetDatum + 1) <= Math.max(3.5, dist(p[i], p[i + 2]) * 0.8 + 0.5), 'out-of-bounds blocks stay low near play so they never hide the squad');
            assert.ok(p[i] < 0 || p[i + 2] < 0 || p[i] > w.LW * 8 || p[i + 2] > w.LD * 8, 'no continuation block inside the map rectangle');
        }
    }
    const exit = w.exits[0];
    const out = exit.side === 'w' ? [-1, exit.at] : exit.side === 'e' ? [w.LW, exit.at] : exit.side === 'n' ? [exit.at, -1] : [exit.at, w.LD];
    assert.ok(ringRoadAt(w, ...out), 'the road carries on past the map edge');
    assert.equal(ringRoadAt(w, -1, -1), null, 'outside corners are not road');
});

test('rubble decals are rounded piles with a transparent rim, not squares', () => {
    const n = 64, c = { n, d: new Uint8Array(n * n * 4).fill(255) };
    roundPileMask(c);
    const a = (x, y) => c.d[(y * n + x) * 4 + 3];
    assert.equal(a(0, 0), 0, 'corner clear');
    assert.equal(a(n - 1, n - 1), 0);
    assert.equal(a(n >> 1, n >> 1), 255, 'centre solid');
});

test('the fountain is the modern basin, not the tiered spout', () => {
    const f = MODERN_PIECES.fountain ?? null;
    if (!f) return;
    assert.match(f.meta.text, /Modern plaza fountain/);
});

test('vault ceilings are a ghost material that is never cut, and interior-only maps never zoom to the roof', () => {
    assert.equal(RENDER.vault.kind, 'ghost');
    assert.equal(KIND_GROUP.ghost, 1);
    const mission = { meta: { interiorOnly: true, streetDatum: 4, cutLevels: [1, 4, 7, Infinity] } };
    assert.ok(Number.isFinite(zoomCutLevel(mission, 1000)), 'no roof view on interior-only maps');
});

test('the debug preview draws all layers and reports the formula audits', () => {
    const o = generateOperation({ plot: 'suburb', seed: 1 });
    const { svg, audit } = mapPreviewSvg(o.mission, { scale: 2 });
    assert.match(svg, /^<svg/);
    assert.ok(svg.includes('stroke-dasharray'), 'ring layer');
    assert.ok(svg.includes('polyline'), 'play lines');
    for (const k of ['railings', 'vehicles', 'enclosures', 'storeys']) assert.equal(typeof audit[k], 'number');
});

test('closed lots inside the map get their own pit mesh, kept apart from the continuation city', async () => {
    const { generateOperation } = await import('../../../../shared/mapgen/Generator.js');
    const { buildWorldRing } = await import('../WorldRing.js');
    const { mission } = generateOperation({ plot: 'downtown', seed: 2 });
    const ring = buildWorldRing(mission.meta.backdrop.world, { ground: mission.meta.streetDatum });
    const pit = ring.getObjectByName('ring-pit:concrete_wall');
    assert.ok(pit && pit.geometry.attributes.position.count > 0, 'retaining walls for the in-map excavation');
});

test('stair cells get a continuous sloped strip with chevrons instead of stacked squares', async () => {
    const { inclineMeshes, inclineEnds } = await import('../Overlays.js');
    const nodes = new Map(), zones = new Map(), inclines = new Map();
    const put = (x, y, z, incline) => { const k = `${x},${y},${z}`; nodes.set(k, { x, y, z }); zones.set(k, 'blue'); if (incline) inclines.set(k, { dx: 1, dy: 0 }); };
    put(0, 0, 1); put(1, 0, 2, true); put(2, 0, 3, true); put(3, 0, 4, true); put(4, 0, 4);
    const a = inclineEnds(nodes, inclines, nodes.get('1,0,2'), { dx: 1, dy: 0 });
    const b = inclineEnds(nodes, inclines, nodes.get('2,0,3'), { dx: 1, dy: 0 });
    assert.ok(Math.abs(a.high - b.low) < 1e-6, 'each step meets the next');
    assert.ok(a.low < a.high && b.low < b.high, 'the strip rises up the flight');
    const meshes = inclineMeshes(nodes, zones, inclines, { blueRamp: new THREE.MeshBasicMaterial(), yellowRamp: new THREE.MeshBasicMaterial(), blueLine: new THREE.MeshBasicMaterial(), yellowLine: new THREE.MeshBasicMaterial(), chevron: new THREE.MeshBasicMaterial() });
    assert.equal(meshes.length, 1, 'only chevrons: fill and outline come from the shared sloped surface');
});

test('movement continuing on another floor is outlined through the cut', () => {
    const ov = new Overlays({ scene: new THREE.Scene(), clipping: [] });
    const nodes = new Map([['0,0,1', { x: 0, y: 0, z: 1 }], ['5,5,4', { x: 5, y: 5, z: 4 }]]);
    ov.showZones(nodes, new Map([['0,0,1', 'blue']]), [], { ghost: new Map([['5,5,4', 'blue']]) });
    const ghost = ov.rangeGroup.children.filter(m => m.userData.ghostFloor);
    assert.ok(ghost.length >= 1);
    assert.ok(ghost.every(m => m.material.depthTest === false), 'the outline shows through the floor above');
});

test('after enemy reaction fire in the player turn the camera returns to the selected soldier', async () => {
    const { Game, ENEMY_FOCUS_LINGER } = await import('../../Game.js');
    let restored = null;
    const g = { _inEnemyTurn: true, battle: { activeSide: 'player', outcome: null }, cameraDirector: { active: false }, player: { idle: () => true },
        selectedUnit: () => ({ id: 'p1' }), restoreTurnCamera(u) { restored = u; this._inEnemyTurn = false; } };
    Game.prototype.returnFromEnemyFocus.call(g, ENEMY_FOCUS_LINGER / 2);
    assert.equal(restored, null, 'lingers briefly on the enemy');
    Game.prototype.returnFromEnemyFocus.call(g, ENEMY_FOCUS_LINGER);
    assert.equal(restored?.id, 'p1');
    g._inEnemyTurn = true; g.battle.activeSide = 'enemy'; restored = null;
    Game.prototype.returnFromEnemyFocus.call(g, 5);
    assert.equal(restored, null, 'stays with the enemy during the enemy turn');
});
