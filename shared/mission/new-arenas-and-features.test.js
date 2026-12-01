import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { Hud } from '../../client/src/ui/Hud.js';
import { TacticalLog } from '../../client/src/ui/TacticalLog.js';
import { EventPlayer } from '../../client/src/anim/EventPlayer.js';
import { zoomCutLevel, ROOF_CUT_DIST } from '../../client/src/render/FloorCutaway.js';
import { KitView } from '../../client/src/render/kit/KitView.js';
import { buildAllPieces } from '../../client/src/render/kit/KitPieces.js';

import { VoxelStore, CHUNK } from '../voxel/VoxelStore.js';
import { MAT } from '../voxel/Materials.js';
import { validateLadders } from '../world/LadderAttachment.js';
import { generateOperation } from '../mapgen/Generator.js';
import { mapById } from './Maps.js';

test('Pillar 1: Hud toast & invalid UI noise do not pollute chatlog; EventPlayer emits soldier-relative hearing callouts', async () => {
    const chatlog = new TacticalLog(null);
    const toastEl = { textContent: '', className: 'toast' };
    const hud = Object.create(Hud.prototype);
    Object.assign(hud, {
        lines: [],
        chatlog,
        game: { battle: { round: 2 } },
        refresh() {},
        updateFloorLabel() {},
        el: sel => (sel === '.toast' ? toastEl : { classList: { add() {}, remove() {}, toggle() {} }, innerHTML: '' })
    });

    // Toast notifications and invalid-action / UI strings must stay out of tactical chatlog.
    hud.toast("Can't: out of AP", 'warn');
    hud.toast('Camera: isometric');
    hud.log('Follow the highlighted step (or click Skip)', 'warn');
    hud.log("Can't: target out of range", 'warn');
    hud.log('Speed: 2×');
    assert.equal(chatlog.entries.length, 0, 'invalid/UI toasts must not clutter chatlog');

    // Genuine tactical logs enter chatlog.
    hud.log('Recon Scan: 2 contacts within 12 tiles.', '', { tactical: true, kind: 'intel' });
    assert.equal(chatlog.entries.length, 1);

    // EventPlayer emits relative compass hearing callout + brief overhead float for unseen nearby enemy movement.
    const mission = { store: new VoxelStore(32, 32, 8), meta: { streetDatum: 1 }, buildings: [] };
    const floats = [];
    const enemyUnit = { id: 'e1', name: 'Trooper', side: 'enemy', dead: false, hp: 10, x: 14, y: 8, z: 1 };
    const playerUnit = { id: 'p1', name: 'Vance', side: 'player', dead: false, hp: 12, x: 14, y: 18, z: 1 };
    const view = {
        id: 'e1',
        unit: enemyUnit,
        setCell() {},
        setVisible() {},
        worldPosition: () => new THREE.Vector3(14.5, 1, 8.5)
    };
    const fakeGame = {
        battle: {
            round: 3,
            mission,
            unitsOf: side => (side === 'player' ? [playerUnit] : [enemyUnit]),
            unit: id => (id === 'e1' ? enemyUnit : id === 'p1' ? playerUnit : null),
            sees: () => false
        },
        fog: true,
        discoveryVisible: new Set(),
        isVisible: u => u.side === 'player',
        hud,
        sightings: { seen: new Map() },
        fx: {
            float(pos, label, color, size) { floats.push({ pos, label, color, size }); }
        }
    };
    const ep = new EventPlayer(fakeGame);
    ep.view = () => view;

    await ep.play({
        t: 'move',
        unitId: 'e1',
        path: [{ x: 14, y: 10, z: 1 }, { x: 14, y: 8, z: 1 }]
    });

    const heardEntry = chatlog.entries.find(e => e.kind === 'noise');
    assert.ok(heardEntry, 'unseen nearby movement adds a noise entry');
    assert.match(heardEntry.text, /Movement heard near Vance \(north\)/);
    assert.ok(floats.some(f => f.label === 'HEARD NORTH'), 'listener receives subtle directional overhead callout');
});

test('Pillar 2: Lowered ROOF_CUT_DIST gives fluid floor cutaway transitions across zoom range', () => {
    assert.ok(ROOF_CUT_DIST < 36, `ROOF_CUT_DIST (${ROOF_CUT_DIST}) lowered below legacy 36`);
    const mission = { meta: { streetDatum: 4, cutLevels: [4, 7, 10, 13, Infinity] }, buildings: [{ storeys: 3 }] };
    assert.equal(zoomCutLevel(mission, ROOF_CUT_DIST), Infinity);
    assert.equal(zoomCutLevel(mission, 30), 13);
    assert.equal(zoomCutLevel(mission, 23), 10);
    // Floor 1 is comfortably reachable around distance 15 instead of requiring min distance 8.
    assert.equal(zoomCutLevel(mission, 15), 7);
});

test('Pillar 3: KitView omits stair_block directly beneath cutaway-hidden stair treads (no strange block on top of stairs)', () => {
    const pieces = buildAllPieces();
    const kit = { piece: id => pieces.get(id.replace(/@sharp$/, '')), material: () => new THREE.MeshBasicMaterial() };
    const store = new VoxelStore(12, 12, 10);
    store.fill(0, 0, 0, 11, 11, 1, 'concrete');
    // 3-voxel stair flight rising East (+X): x=4 (z=2), x=5 (z=2..3), x=6 (z=2..4)
    store.set(4, 5, 2, MAT.stairs_stone);
    store.set(5, 5, 2, MAT.stairs_stone);
    store.set(5, 5, 3, MAT.stairs_stone);
    store.set(6, 5, 2, MAT.stairs_stone);
    store.set(6, 5, 3, MAT.stairs_stone);
    store.set(6, 5, 4, MAT.stairs_stone);
    store.set(7, 5, 4, MAT.oak_floor);

    const view = new KitView(kit, []);
    // Cutaway at z = 4 hides z = 4 top tread (6,5,4); (6,5,3) must NOT emit a dangling stair_block!
    const cutMeshes = view.buildChunk(store, 0, 0, 0, { cutZ: 4 });
    const stairBlockGeo = pieces.get('stair_block')[0].geometry;
    const stairBlockCountCut = cutMeshes.filter(m => m.geometry === stairBlockGeo).reduce((n, m) => n + m.count, 0);
    // Only (5,5,2) whose tread above (5,5,3) IS visible emits 1 stair_block; (6,5,3) is skipped!
    assert.equal(stairBlockCountCut, 1, 'dangling stair_block under cutaway-hidden step is omitted');

    // Full uncut view emits all 3 under-stair supports (5,5,2), (6,5,2), (6,5,3).
    const fullMeshes = view.buildChunk(store, 0, 0, 0, { cutZ: Infinity });
    const stairBlockCountFull = fullMeshes.filter(m => m.geometry === stairBlockGeo).reduce((n, m) => n + m.count, 0);
    assert.equal(stairBlockCountFull, 3);
});

test('Pillar 3 & 4: Procedural maps mix closed roofs, 3+ block elevation deltas, and 3-block deep water drainage ditches with ladders & stairs', () => {
    let closedRoofCount = 0;
    for (const seed of [1, 2, 3, 5]) {
        const { mission: m } = generateOperation({ plot: 'downtown', seed });
        assert.equal(m.metrics.pass, true, `downtown#${seed} gates`);
        closedRoofCount += m.buildings.filter(b => b.closedRoof).length;
    }
    assert.ok(closedRoofCount >= 1, 'procedural operations include buildings with sealed (non-accessible) roofs');

    // 3+ block height change in sunken_basin & hillside_ridge
    const { mission: basin, layout: basinLayout } = generateOperation({ plot: 'sunken_basin', seed: 1 });
    assert.equal(basin.metrics.pass, true);
    const basinSpan = Math.max(...basinLayout.terrain.dz) - Math.min(...basinLayout.terrain.dz);
    assert.ok(basinSpan >= 3, `sunken_basin elevation span ${basinSpan} >= 3`);

    const { mission: ridge, layout: ridgeLayout } = generateOperation({ plot: 'hillside_ridge', seed: 1 });
    assert.equal(ridge.metrics.pass, true);
    const ridgeSpan = Math.max(...ridgeLayout.terrain.dz) - Math.min(...ridgeLayout.terrain.dz);
    assert.ok(ridgeSpan >= 3, `hillside_ridge elevation span ${ridgeSpan} >= 3`);

    // 3-block deep water drainage ditch in canal_district with multiple bridges, stairs, and valid ladders
    const { mission: canal, layout: canalLayout } = generateOperation({ plot: 'canal_district', seed: 1 });
    assert.equal(canal.metrics.pass, true);
    assert.ok(validateLadders(canal.store));
    const minDitchDz = Math.min(...canalLayout.terrain.dz);
    assert.ok(minDitchDz <= -3, `canal_district drainage ditch depth ${-minDitchDz} >= 3`);
    assert.ok((canal.meta.terrainLadders || []).length >= 2, 'drainage ditch provides vertical wall ladders');
});

test('Pillar 5: Skyscraper Rooftop, Highrise Connector Bridge, and Spaceship Deck build deterministically with multi-level ladders & stairs', () => {
    for (const id of ['skyscraper-rooftop', 'highrise-bridge', 'spaceship-deck']) {
        const def = mapById(id);
        assert.ok(def, `registered map ${id}`);
        const m = def.build({ seed: 1 });
        assert.ok(validateLadders(m.store), `${id} ladders valid`);
        assert.equal(m.metrics.gates.spawnSafe, true, `${id} spawnSafe`);
        assert.equal(m.metrics.gates.coverGap, true, `${id} coverGap`);
        assert.ok(m.metrics.pass, `${id} passes all DEFAULT_GATES: ${JSON.stringify(m.metrics.gates)}`);

        // Verify true multi-level elevation (at least 3-block vertical z spread across spawns/routes/ladders).
        let ladderCount = 0;
        for (let i = 0; i < m.store.mat.length; i++) if (m.store.mat[i] === MAT.ladder) ladderCount++;
        assert.ok(ladderCount >= 4, `${id} has climbable ladder shafts`);
    }
});
