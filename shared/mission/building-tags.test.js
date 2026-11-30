import test from 'node:test';
import assert from 'node:assert/strict';
import { tagMissionBuildings, describeLocation, buildingDirectory, compassDirection, describeIncomingDirection } from './BuildingTags.js';
import { mapById } from './Maps.js';

test('tagMissionBuildings assigns deterministic unique generation-based tags and describeLocation resolves floors & estimated centers', () => {
    const mockMission = {
        store: { width: 40, depth: 40 },
        meta: { streetDatum: 1 },
        buildings: [
            { id: 'b0', program: 'warehouse', x0: 4, y0: 4, w: 8, d: 8, baseZ: 1, storeys: 2, top: 7, rooms: [{ storey: 0, kind: 'cold_storage' }] },
            { id: 'b1', program: 'office', objective: true, x0: 18, y0: 10, w: 10, d: 10, baseZ: 1, storeys: 3, top: 10, rooms: [{ storey: 0, kind: 'lobby' }] },
            { id: 'b2', program: 'diner', wingOf: 'b0', x0: 12, y0: 4, w: 4, d: 6, baseZ: 1, storeys: 1, top: 4, rooms: [] }
        ]
    };
    tagMissionBuildings(mockMission);
    const byId = new Map(mockMission.buildings.map(b => [b.id, b]));
    assert.equal(byId.get('b1').tag, 'Office [OBJ]');
    assert.equal(byId.get('b1').tagCode, 'OBJ');
    assert.equal(byId.get('b0').tag, 'Cold Storage B');
    assert.equal(byId.get('b0').tagCode, 'B');
    assert.equal(byId.get('b2').tag, 'Cold Storage B Wing');
    assert.equal(byId.get('b2').tagCode, 'B-W');
    assert.equal(buildingDirectory(mockMission).length, 3);

    // Exact 2nd floor observation inside Office [OBJ]
    const f2 = describeLocation(mockMission, { x: 19, y: 11, z: 4 }, { estimated: false });
    assert.equal(f2.tag, 'Office [OBJ]');
    assert.equal(f2.floorName, '2nd floor');
    assert.equal(f2.phrase, '2nd floor of Office [OBJ]');
    assert.deepEqual({ x: f2.focus.x, y: f2.focus.y, z: f2.focus.z }, { x: 19, y: 11, z: 4 });

    // Estimated 2nd floor focuses the building center rather than leaking exact corner coordinate
    const est = describeLocation(mockMission, { x: 19, y: 11, z: 4 }, { estimated: true });
    assert.equal(est.estimated, true);
    assert.equal(est.phrase, '2nd floor of Office [OBJ]');
    assert.deepEqual({ x: est.focus.x, y: est.focus.y, z: est.focus.z }, { x: 23, y: 15, z: 4 });

    // Roof check
    const roof = describeLocation(mockMission, { x: 20, y: 12, z: 10 });
    assert.equal(roof.floorName, 'roof');
    assert.equal(roof.phrase, 'roof of Office [OBJ]');

    // Compass direction & incoming unknown attack estimation
    assert.equal(compassDirection({ x: 10, y: 10 }, { x: 10, y: 4 }), 'north');
    assert.equal(compassDirection({ x: 10, y: 10 }, { x: 16, y: 10 }), 'east');
    assert.equal(compassDirection({ x: 10, y: 10 }, { x: 10, y: 18 }), 'south');
    assert.equal(compassDirection({ x: 10, y: 10 }, { x: 4, y: 16 }), 'southwest');
    const incIndoors = describeIncomingDirection(mockMission, { x: 10, y: 20, z: 1 }, { x: 19, y: 11, z: 4 });
    assert.equal(incIndoors.direction, 'northeast');
    assert.equal(incIndoors.tag, 'Office [OBJ]');
    assert.equal(incIndoors.estimated, true);
    assert.deepEqual({ x: incIndoors.focus.x, y: incIndoors.focus.y, z: incIndoors.focus.z }, { x: 23, y: 15, z: 4 });
    const incOutdoor = describeIncomingDirection(mockMission, { x: 10, y: 25, z: 1 }, { x: 10, y: 5, z: 1 });
    assert.equal(incOutdoor.direction, 'north');
    assert.equal(incOutdoor.estimated, true);
    assert.ok(incOutdoor.focus.y < 25 && incOutdoor.focus.y > 5, 'outdoor incoming estimate points partway north without leaking exact stealth tile');

    // Generated / finalized mission buildings get unique non-empty building tags automatically
    const gen = mapById('main-street').build({ seed: 7 });
    assert.ok(gen.buildings.length >= 2);
    const tags = gen.buildings.map(b => b.tag);
    assert.ok(tags.every(Boolean));
    assert.equal(new Set(tags).size, tags.length, 'every generated building has a unique tag');
});
