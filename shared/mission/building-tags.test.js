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
    assert.equal(incOutdoor.lastSeen, false);
    assert.ok(incOutdoor.focus.y < 25 && Math.hypot(incOutdoor.focus.x - 10, incOutdoor.focus.y - 5) >= 3, 'outdoor incoming estimate points partway north without leaking exact stealth tile');

    // Outdoor street near building, open sector, and underground never leak exact hidden tile on estimated: true
    const nearStreetPos = { x: 16, y: 12, z: 1 };
    const estNear = describeLocation(mockMission, nearStreetPos, { estimated: true });
    assert.equal(estNear.insideBuilding, false);
    assert.ok(Math.hypot(estNear.focus.x - nearStreetPos.x, estNear.focus.y - nearStreetPos.y) >= 3, 'street estimate stays >= 3 tiles from hidden tile');
    assert.ok((estNear.focus.radius || 0) >= 3, 'rough estimate supplies wide search radius');

    const sectorPos = { x: 35, y: 34, z: 1 };
    const estSector = describeLocation(mockMission, sectorPos, { estimated: true });
    assert.ok(Math.hypot(estSector.focus.x - sectorPos.x, estSector.focus.y - sectorPos.y) >= 3, 'sector estimate stays >= 3 tiles from hidden tile');

    const ugPos = { x: 30, y: 30, z: 0 };
    const estUg = describeLocation(mockMission, ugPos, { estimated: true });
    assert.ok(Math.hypot(estUg.focus.x - ugPos.x, estUg.focus.y - ugPos.y) >= 3, 'underground estimate stays >= 3 tiles from hidden tile');

    // Incoming fire from hidden attacker on street near a building or close outdoors never lands on exact tile
    const incNear = describeIncomingDirection(mockMission, { x: 16, y: 20, z: 1 }, nearStreetPos);
    assert.equal(incNear.direction, 'north');
    assert.ok(Math.hypot(incNear.focus.x - nearStreetPos.x, incNear.focus.y - nearStreetPos.y) >= 3, 'street-near-building incoming estimate does not pinpoint attacker');

    const closeAttacker = { x: 10, y: 20, z: 1 };
    const incClose = describeIncomingDirection(mockMission, { x: 10, y: 25, z: 1 }, closeAttacker);
    assert.equal(incClose.direction, 'north');
    assert.ok(Math.hypot(incClose.focus.x - closeAttacker.x, incClose.focus.y - closeAttacker.y) >= 3, 'close outdoor incoming estimate stays >= 3 tiles away');

    // Plausible previously spotted position overrides rough guess without revealing current hidden tile
    const prevSpot = { x: 33, y: 30, z: 1 };
    const withLastSeen = describeLocation(mockMission, sectorPos, { estimated: true, lastSeen: prevSpot });
    assert.equal(withLastSeen.lastSeen, true);
    assert.deepEqual({ x: withLastSeen.focus.x, y: withLastSeen.focus.y, z: withLastSeen.focus.z }, prevSpot);

    const prevNorthSpot = { x: 11, y: 8, z: 1 };
    const incSeen = describeIncomingDirection(mockMission, { x: 10, y: 25, z: 1 }, { x: 10, y: 5, z: 1 }, { lastSeen: prevNorthSpot });
    assert.equal(incSeen.lastSeen, true);
    assert.deepEqual({ x: incSeen.focus.x, y: incSeen.focus.y, z: incSeen.focus.z }, prevNorthSpot);

    // Contradictory/stale lastSeen (south when hit comes from north) falls back to rough north estimate
    const staleSouthSpot = { x: 10, y: 33, z: 1 };
    const incStale = describeIncomingDirection(mockMission, { x: 10, y: 25, z: 1 }, { x: 10, y: 5, z: 1 }, { lastSeen: staleSouthSpot });
    assert.equal(incStale.lastSeen, false);
    assert.ok(incStale.focus.y < 25 && Math.hypot(incStale.focus.x - 10, incStale.focus.y - 5) >= 3);

    // Generated / finalized mission buildings get unique non-empty building tags automatically
    const gen = mapById('main-street').build({ seed: 7 });
    assert.ok(gen.buildings.length >= 2);
    const tags = gen.buildings.map(b => b.tag);
    assert.ok(tags.every(Boolean));
    assert.equal(new Set(tags).size, tags.length, 'every generated building has a unique tag');
});
