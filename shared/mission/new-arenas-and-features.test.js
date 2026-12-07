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
import { coverAt, COVER } from '../voxel/Cover.js';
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

    hud.toast("Can't: out of AP", 'warn');
    hud.toast('Camera: isometric');
    hud.log('Follow the highlighted step (or click Skip)', 'warn');
    hud.log("Can't: target out of range", 'warn');
    hud.log('Speed: 2×');
    assert.equal(chatlog.entries.length, 0, 'invalid/UI toasts must not clutter chatlog');

    hud.log('Recon Scan: 2 contacts within 12 tiles.', '', { tactical: true, kind: 'intel' });
    assert.equal(chatlog.entries.length, 1);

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

    assert.equal(zoomCutLevel(mission, 15), 7);
});

test('Pillar 3: KitView omits stair_block directly beneath cutaway-hidden stair treads (no strange block on top of stairs)', () => {
    const pieces = buildAllPieces();
    const kit = { piece: id => pieces.get(id.replace(/@sharp$/, '')), material: () => new THREE.MeshBasicMaterial() };
    const store = new VoxelStore(12, 12, 10);
    store.fill(0, 0, 0, 11, 11, 1, 'concrete');

    store.set(4, 5, 2, MAT.stairs_stone);
    store.set(5, 5, 2, MAT.stairs_stone);
    store.set(5, 5, 3, MAT.stairs_stone);
    store.set(6, 5, 2, MAT.stairs_stone);
    store.set(6, 5, 3, MAT.stairs_stone);
    store.set(6, 5, 4, MAT.stairs_stone);
    store.set(7, 5, 4, MAT.oak_floor);

    const view = new KitView(kit, []);

    const cutMeshes = view.buildChunk(store, 0, 0, 0, { cutZ: 4 });
    const stairBlockGeo = pieces.get('stair_block')[0].geometry;
    const stairBlockCountCut = cutMeshes.filter(m => m.geometry === stairBlockGeo).reduce((n, m) => n + m.count, 0);

    assert.equal(stairBlockCountCut, 1, 'dangling stair_block under cutaway-hidden step is omitted');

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

    const { mission: ridge, layout: ridgeLayout } = generateOperation({ plot: 'hillside_avenue', seed: 1 });
    assert.equal(ridge.metrics.pass, true);
    const ridgeSpan = Math.max(...ridgeLayout.terrain.dz) - Math.min(...ridgeLayout.terrain.dz);
    assert.ok(ridgeSpan >= 2, `hillside_avenue elevation span ${ridgeSpan} >= 2`);

    const { mission: canal, layout: canalLayout } = generateOperation({ plot: 'canal_district', seed: 1 });
    assert.equal(canal.metrics.pass, true);
    assert.ok(validateLadders(canal.store));
    const minDitchDz = Math.min(...canalLayout.terrain.dz);
    assert.ok(minDitchDz <= -3, `canal_district drainage ditch depth ${-minDitchDz} >= 3`);
    assert.ok((canal.meta.terrainLadders || []).length >= 2, 'drainage ditch provides vertical wall ladders');
    let canalRailings = 0;
    for (let i = 0; i < canal.store.mat.length; i++) if (canal.store.mat[i] === MAT.railing) canalRailings++;
    assert.ok(canalRailings >= 8, `canal_district steep drops have cover railings (${canalRailings})`);

    for (const plot of ['downtown', 'industrial']) {
        const { mission: m } = generateOperation({ plot, seed: 1 });
        assert.equal(m.metrics.pass, true, `${plot}#1 gates: ${JSON.stringify(m.metrics.gates)}`);
        for (const br of m.meta.terrain?.bridges || []) {
            if (br.deckZ == null) continue;
            for (let y = br.y0; y < br.y0 + br.d; y++) for (let x = br.x0; x < br.x0 + br.w; x++) {
                assert.notEqual(m.store.get(x, y, br.deckZ + 3), MAT.roof, `${plot} bridge omits terracotta roof`);
            }
        }
        assert.ok(m.buildings.some(b => b.w >= 15 || b.d >= 15), `${plot} generates larger building footprints (${m.buildings.map(b => `${b.w}x${b.d}`).join(',')})`);
    }
    for (const plot of ['highway_overpass', 'highway_viaduct']) {
        const { mission: m } = generateOperation({ plot, seed: 1 });
        assert.equal(m.metrics.pass, true, `${plot}#1 gates: ${JSON.stringify(m.metrics.gates)}`);
        const ov = m.meta.terrain?.overpass;
        assert.ok(ov, `${plot} builds elevated highway overpass`);
        assert.ok(ov.deckZ >= m.meta.streetDatum + 6, `${plot} deck is at least datum + 6`);
        assert.equal(ov.x0, 0, `${plot} spans from x=0`);
        assert.equal(ov.x1, m.store.width - 1, `${plot} spans to x=W-1`);
        assert.equal(ov.ramps, 0, `${plot} has zero downward stairways`);
        assert.ok(ov.ladders >= 3, `${plot} provides vertical pier pipes/ladders (${ov.ladders})`);
        assert.ok(validateLadders(m.store), `${plot} overpass ladders valid`);
        assert.ok(Object.values(m.visual?.hints || {}).some(h => h.piece === 'climb_pipe'), `${plot} configures climb_pipe hints on piers`);
        assert.ok((m.visual?.decor || []).some(d => d.kind === 'highway_gantry_sign'), `${plot} places simplified highway gantry signs`);
        assert.ok((m.visual?.decor || []).some(d => d.kind === 'speed_sign'), `${plot} places circular speed signs`);
        if (plot === 'highway_overpass') {
            assert.equal(ov.y1 - ov.y0 + 1, 8, 'highway_overpass uses wider 8-tile divided deck');
        }
    }
    const { mission: metro } = generateOperation({ plot: 'metro_line', seed: 1 });
    assert.equal(metro.metrics.pass, true, `metro_line#1 gates: ${JSON.stringify(metro.metrics.gates)}`);
    const mt = metro.meta.terrain?.metro;
    assert.ok(mt && mt.kind === 'station', 'metro_line builds dedicated station metadata');
    assert.equal(mt.trackZ, metro.meta.streetDatum - 1, 'metro_line sunken tracks sit 1 voxel below concourse datum');
    assert.equal(mt.platZ, metro.meta.streetDatum, 'metro_line platforms sit flush at concourse datum');
    assert.equal(mt.mezzZ, metro.meta.streetDatum + 3, 'metro_line mezzanine spans 1 storey above concourse');
    assert.equal(metro.buildings.length, 0, 'metro_line contains zero surface filler houses');
    assert.equal(mt.x0, 0);
    assert.equal(mt.x1, metro.store.width - 1);
    assert.ok(validateLadders(metro.store), 'metro_line maintenance pipes/ladders valid');
    assert.ok(Object.values(metro.visual?.hints || {}).some(h => h.piece === 'metro_car'), 'metro_line parks metro_car trains');
    assert.ok((metro.visual?.decor || []).some(d => d.kind === 'metro_roundel'), 'metro_line places circular metro_roundel signs');
});

test('Pillar 5: Skyscraper Rooftop and Black-Site Prison build deterministically with zero crystal/glass artifacts', () => {
    for (const id of ['skyscraper-rooftop', 'prison-block']) {
        const def = mapById(id);
        assert.ok(def, `registered map ${id}`);
        const m = def.build({ seed: 1 });
        assert.ok(validateLadders(m.store), `${id} ladders valid`);
        assert.equal(m.metrics.gates.spawnSafe, true, `${id} spawnSafe`);
        assert.equal(m.metrics.gates.coverGap, true, `${id} coverGap`);
        assert.ok(m.metrics.pass, `${id} passes all DEFAULT_GATES: ${JSON.stringify(m.metrics.gates)}`);

        if (id === 'prison-block') {
            assert.equal(m.store.mat.includes(MAT.crystal), false, 'prison-block contains zero crystal glass artifacts');

            const g = m.meta.streetDatum;
            let checkedRail = false;
            const f2Wall = g + 3 + 1;
            for (let y = 1; y < m.store.depth - 1 && !checkedRail; y++) {
                for (let x = 1; x < m.store.width - 1 && !checkedRail; x++) {
                    if (m.store.get(x, y, f2Wall) === MAT.railing && m.store.isSolid(x, y - 1, f2Wall - 1)) {
                        assert.equal(coverAt(m.store, x, y - 1, f2Wall - 1).s, COVER.HALF, 'railing provides half cover');
                        checkedRail = true;
                    }
                }
            }
            assert.ok(checkedRail, 'verified railing half-cover in prison-block');
        }

        let ladderCount = 0;
        for (let i = 0; i < m.store.mat.length; i++) if (m.store.mat[i] === MAT.ladder) ladderCount++;
        assert.ok(ladderCount >= 4, `${id} has climbable ladder shafts`);
    }
});

test('Overhaul regressions: canal sky light & samplePoint, dual-track metro station, interior sewer, wide overpass, and Floor 2 prison/rooftop/bridge', async () => {
    const { LightField } = await import('../lighting/LightField.js');
    const ls = new VoxelStore(20, 20, 12);
    ls.datum = 5;
    ls.fill(0, 0, 0, 19, 19, 5, 'concrete');
    for (let y = 8; y <= 11; y++) for (let x = 2; x <= 17; x++) for (let z = 3; z <= 5; z++) ls.set(x, y, z, MAT.air);
    ls.set(10, 10, 3, MAT.lantern);
    const lf = new LightField(ls, { timeOfDay: 'night' });
    assert.ok(lf.ambient(5, 9, 2) >= 2, 'open-air canal floor below datum retains sky ambient');
    const near = lf.samplePoint(10.5, 10.5, 4.1);
    const mid = lf.samplePoint(11.8, 10.5, 4.1);
    const far = lf.samplePoint(14.5, 10.5, 4.1);
    assert.ok(near[0] > mid[0] && mid[0] > far[0], 'samplePoint produces continuous monotonic Euclidean light falloff');

    const { mission: metro } = generateOperation({ plot: 'metro_line', seed: 1 });
    const mt = metro.meta.terrain?.metro;
    assert.ok(mt.trackZ === mt.platZ - 1, 'metro tracks sit exactly 1 voxel below boarding platforms');
    assert.ok(mt.trackSouthY0 > mt.trackNorthY0 && Number.isInteger(mt.carNorthX) && Number.isInteger(mt.carSouthX), 'metro builds dual tracks bracketing central platform');
    let mezzStairCount = 0;
    for (let y = 0; y < metro.store.depth; y++) for (let x = 0; x < metro.store.width; x++) {
        if (metro.store.get(x, y, mt.mezzZ) === MAT.steel_stair) mezzStairCount++;
    }
    assert.ok(mezzStairCount >= 4, 'metro station provides short 3-step stairs onto mezzanine overpasses');
    assert.ok(!metro.visual.decor.some(d => (d.kind === 'no_entry_sign' || d.kind === 'cordon') && d.y >= mt.y0 && d.y <= mt.y1), 'no invalid signs block tracks');
    const metroCars = Object.values(metro.visual?.hints || {}).filter(h => h.piece === 'metro_car');
    assert.ok(metroCars.length >= 2, 'dual-track metro stations place cars on both directions');

    const { mission: sewer, layout: sewerLayout } = generateOperation({ plot: 'sewer_works', seed: 1 });
    assert.equal(sewer.buildings.length, 0, 'sewer_works is purely subterranean with 0 surface buildings');
    assert.equal(sewer.metrics.pass, true, `sewer_works#1 passes gates: ${JSON.stringify(sewer.metrics.gates)}`);
    assert.ok((sewer.meta.terrain?.tunnels || []).length >= 5, 'sewer_works registers vaulted ceiling cutaway');
    const c0 = sewerLayout.terrain.sewer.chambers[0];
    assert.ok(sewer.store.isSolid(c0.x0, c0.y0, sewer.meta.streetDatum + 2) && sewer.store.isSolid(c0.x0 + c0.w - 1, c0.y0 + c0.d - 1, sewer.meta.streetDatum + 2), 'sewer_works has solid chamber perimeter walls');

    const { mission: ov } = generateOperation({ plot: 'highway_overpass', seed: 1 });
    const deck = ov.meta.terrain?.overpass;
    let midDeckJersey = 0;
    for (let x = deck.x0; x <= deck.x1; x++) {
        for (let y = deck.y0 + 1; y <= deck.y1 - 1; y++) {
            if (ov.store.get(x, y, deck.deckZ + 1) === MAT.jersey) midDeckJersey++;
        }
    }
    assert.equal(midDeckJersey, 0, 'widened 8-tile highway overpass keeps zero mid-deck jersey walls');

    const { wallMask, openingAxis } = await import('../voxel/ConnectedShapes.js');
    const tj = new VoxelStore(5, 5, 4);
    tj.set(2, 1, 1, MAT.concrete_wall);
    tj.set(2, 3, 1, MAT.concrete_wall);
    tj.set(3, 2, 1, MAT.concrete_wall);
    tj.set(2, 2, 1, MAT.door);
    assert.equal(openingAxis(tj, 2, 2, 1), 'y', 'T-junction door aligns along continuous Y wall instead of X spur');
    const tjx = new VoxelStore(5, 5, 4);
    tjx.set(1, 2, 1, MAT.concrete_wall);
    tjx.set(3, 2, 1, MAT.concrete_wall);
    tjx.set(2, 3, 1, MAT.concrete_wall);
    tjx.set(2, 2, 1, MAT.door);
    assert.equal(openingAxis(tjx, 2, 2, 1), 'x', 'T-junction door aligns along continuous X wall instead of Y spur');

    const { mission: prison } = generateOperation({ plot: 'prison_complex', seed: 1, timeOfDay: 'noir', objective: 'eliminate' });
    const pg = prison.meta.streetDatum;
    const f2Slab = pg + 3;
    const f2Wall = f2Slab + 1;
    assert.equal(prison.store.mat.includes(MAT.roof), false, 'prison_complex uses flat concrete/metal decks with zero pitched terracotta roof');
    assert.equal(prison.store.mat.includes(MAT.grate), false, 'prison_complex removes metal fire-escape grates from bridges and galleries');
    assert.deepEqual(prison.meta.cutLevels, [pg + 3, pg + 6, pg + 9, Infinity], 'prison_complex exposes Floor 1, Floor 2, Floor 3, and Roof cleanly');
    assert.ok(prison.buildings.length >= 6, `prison_complex has multi-wing buildings (${prison.buildings.length})`);
    assert.ok(prison.rooms.filter(r => r.floorZ === pg).length >= 6, 'prison_complex has furnished Floor 1 rooms');
    assert.ok(prison.rooms.filter(r => r.floorZ === f2Slab).length >= 6, 'prison_complex has full furnished Floor 2 rooms');
    assert.ok(prison.rooms.filter(r => r.floorZ === pg + 6).length >= 1, 'prison_complex has Floor 3 Panopticon overwatch deck');
    let floor2Solid = 0;
    for (let y = 2; y < prison.store.depth - 2; y++) for (let x = 2; x < prison.store.width - 2; x++) {
        if (prison.store.isSolid(x, y, f2Slab)) floor2Solid++;
    }
    assert.ok(floor2Solid >= 400, `prison_complex has full 2nd floor slab (${floor2Solid})`);

    for (const s of [1, 2, 3, 4]) {
        const { mission: ms } = generateOperation({ plot: 'prison_complex', seed: s });
        assert.ok(validateLadders(ms.store), `prison_complex seed ${s} ladders valid`);
        assert.equal(ms.metrics.pass, true, `prison_complex seed ${s} passes all gates: ${JSON.stringify(ms.metrics.gates)}`);
        const bridges = ms.meta.terrain?.bridges || [];
        assert.equal(bridges.length, 7, `prison_complex seed ${s} builds all 7 skybridges`);
        const f2 = ms.meta.streetDatum + 3;
        for (const br of bridges) {
            const xAxis = br.d === 4 && (br.w < br.d || ms.store.get(br.x0, br.y0, f2 + 1) === MAT.concrete_wall && ms.store.get(br.x0, br.y0 + 1, f2 + 1) !== MAT.concrete_wall);
            if (xAxis) {
                assert.equal(wallMask(ms.store, br.x0, br.y0, f2 + 1) & 5, 5, `seed ${s} X-bridge north wall fuses cleanly`);
                assert.equal(wallMask(ms.store, br.x0, br.y0 + br.d - 1, f2 + 1) & 5, 5, `seed ${s} X-bridge south wall fuses cleanly`);
                for (let x = br.x0; x <= br.x0 + br.w - 1; x++) {
                    for (const y of [br.y0, br.y0 + br.d - 1]) {
                        if (ms.store.get(x, y, f2 + 2) === MAT.glass) {
                            assert.equal(ms.visual?.hints?.[`${x},${y},${f2 + 2}`]?.windowStyle, 'ribbon', 'bridge side glass uses uniform ribbon style');
                        }
                    }
                }
                for (const [wx, ix] of [[br.x0 - 1, br.x0 - 2], [br.x0 + br.w, br.x0 + br.w + 1]]) {
                    for (const y of [br.y0 + 1, br.y0 + 2]) {
                        if (ms.store.get(wx, y, f2 + 1) === MAT.door) {
                            assert.equal(openingAxis(ms.store, wx, y, f2 + 1), 'y', `X-bridge door at (${wx},${y}) stays perpendicular to bridge span`);
                            assert.ok(ms.visual?.hints?.[`${wx},${y},${f2 + 1}`]?.doubleDoor, `X-bridge door at (${wx},${y}) has explicit doubleDoor hint`);
                            assert.equal(ms.store.get(ix, y, f2 + 1), MAT.air, `cell behind X-bridge door (${ix},${y}) is clear AIR`);
                        }
                    }
                }
            } else {
                assert.equal(wallMask(ms.store, br.x0, br.y0, f2 + 1) & 10, 10, `seed ${s} Y-bridge west wall fuses cleanly`);
                assert.equal(wallMask(ms.store, br.x0 + br.w - 1, br.y0, f2 + 1) & 10, 10, `seed ${s} Y-bridge east wall fuses cleanly`);
                for (const [wy, iy] of [[br.y0 - 1, br.y0 - 2], [br.y0 + br.d, br.y0 + br.d + 1]]) {
                    for (const x of [br.x0 + 1, br.x0 + 2]) {
                        if (ms.store.get(x, wy, f2 + 1) === MAT.door) {
                            assert.equal(openingAxis(ms.store, x, wy, f2 + 1), 'x', `Y-bridge door at (${x},${wy}) stays perpendicular to bridge span`);
                            assert.ok(ms.visual?.hints?.[`${x},${wy},${f2 + 1}`]?.doubleDoor, `Y-bridge door at (${x},${wy}) has explicit doubleDoor hint`);
                            assert.equal(ms.store.get(x, iy, f2 + 1), MAT.air, `cell behind Y-bridge door (${x},${iy}) is clear AIR`);
                        }
                    }
                }
            }
        }
    }

    const { mission: roof } = generateOperation({ plot: 'skyscraper_rooftop', seed: 1, objective: 'hold', timeOfDay: 'dusk' });
    assert.ok(roof.store.mat.includes(MAT.steel_stair), 'skyscraper_rooftop provides clear access');
    assert.equal(roof.metrics.pass, true, `skyscraper_rooftop passes gates: ${JSON.stringify(roof.metrics.gates)}`);
});
