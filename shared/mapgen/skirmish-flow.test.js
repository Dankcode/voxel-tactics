import test from 'node:test';
import assert from 'node:assert/strict';
import { generateOperation } from './Generator.js';
import { objectiveZoneReachable } from './Gates.js';
import { roomsFor } from './OperationDesigner.js';
import { buildMission, operationFor, sanitizeDesc } from '../session/Scenarios.js';
import { CURVED_WALL_MASKS, wallMask, collisionFootprint, openingAxis } from '../voxel/ConnectedShapes.js';
import { MAT } from '../voxel/Materials.js';
import { VoxelStore } from '../voxel/VoxelStore.js';
import { roundRoadCorners } from '../voxel/DoubleTileCurves.js';

test('automatic skirmishes use spacious rooms and leave upper floors optional', () => {
    assert.equal(roomsFor({w: 13, d: 11, storeys: 2, program: 'clinic'}), 1);
    assert.equal(roomsFor({w: 15, d: 13, storeys: 3, program: 'office'}), 2);
    for (const objective of ['extract', 'recover', 'hold']) {
        const {mission, design} = generateOperation({plot: 'downtown', seed: 1, objective});
        assert.ok(design.mission.target.floor <= 1);
        assert.equal(mission.metrics.gates.objectiveWalkable, true);
        assert.equal(mission.metrics.gates.objectiveZoneReachable, true);
    }
});

test('objective capacity counts reachable places on the designated floor', () => {
    const search = {nodes: new Map([[1, {x: 2, y: 2, z: 4}], [2, {x: 2, y: 3, z: 7}]])};
    const objective = {kind: 'hold', needed: 2, zone: {x0: 2, y0: 2, x1: 3, y1: 3, z: 4, dz: 0}};
    assert.equal(objectiveZoneReachable(objective, search), false);
    search.nodes.set(3, {x: 3, y: 2, z: 4});
    assert.equal(objectiveZoneReachable(objective, search), true);
});

test('curved panes meet two wall runs and straight openings keep the facade axis', () => {
    for (const plot of ['downtown', 'skyscraper_rooftop']) {
        const {mission: m} = generateOperation({plot, seed: 1});
        const s = m.store, corners = m.buildings.flatMap(b => b.windows).filter(w => w.curved);
        assert.ok(corners.length, plot);
        for (const {x, y, z} of corners) {
            assert.equal(s.get(x, y, z), MAT.glass);
            assert.ok(CURVED_WALL_MASKS.has(wallMask(s, x, y, z)));
            assert.ok(collisionFootprint(s, x, y, z).length > 4);
        }
        for (const [key, normal] of s.windowOpenings) {
            const [x, y, z] = key.split(',').map(Number);
            if (s.get(x, y, z + 2) === MAT.glass) assert.notEqual(openingAxis(s, x, y, z + 2), normal);
        }
    }
});

test('raised road corners preserve mixed sidewalk surfaces and the paved underlay', () => {
    const s = new VoxelStore(8, 8, 10);
    for (const z of [1, 4]) {
        for (let i = 0; i < 2; i++) {
            s.set(2, 3 + i, z, MAT.asphalt);
            s.set(3 + i, 2, z, MAT.asphalt);
            s.set(3, 3 + i, z, MAT.paving);
            s.set(4, 3 + i, z, MAT.concrete);
        }
    }
    assert.equal(roundRoadCorners(s, {allLevels: true}), 2);
    for (const z of [1, 4]) {
        assert.equal(s.get(4, 3, z), MAT.concrete);
        assert.equal(s.curveCells.get(`3,3,${z}`).underlay, MAT.asphalt);
        assert.equal(collisionFootprint(s, 3, 3, z), null);
    }
});

test('seed zero survives skirmish preview, launch and replay even after a cache eviction', () => {
    const desc = sanitizeDesc({scenario: 'operation', seed: 0, operation: {plot: 'downtown'}});
    assert.equal(desc.seed, 0);
    const first = operationFor(desc), m = buildMission(desc);
    assert.deepEqual(m.meta.plot.seed, first.layout.plot.seed);
    for (const seed of [1, 2, 3, 4]) buildMission({scenario: 'signal-house', seed});
    const replay = buildMission(desc);
    assert.equal(replay.store.hash(), m.store.hash());
    assert.deepEqual(replay.spawns, m.spawns);
});

test('downhill extraction checks lanes to the field where the squad actually exits', () => {
    const {mission} = generateOperation({plot: 'hillside_avenue', seed: 3628510884, objective: 'extract',
        verticalFlow: 'high_to_low', forceLevel: 4, timeOfDay: 'overcast'});
    assert.equal(mission.meta.lanesGoal, 'objective');
    assert.equal(mission.objective.zone.z, mission.meta.terrain.lowerPad.z);
    assert.ok(mission.metrics.lanes >= 2);
    assert.equal(mission.metrics.gates.objectiveZoneReachable, true);
});
