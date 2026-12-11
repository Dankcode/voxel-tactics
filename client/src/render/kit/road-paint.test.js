import test from 'node:test';
import assert from 'node:assert/strict';
import { planRoadPaint } from '../RoadMarkings.js';
import { generateOperation } from '../../../../shared/mapgen/Generator.js';
import { MAT } from '../../../../shared/voxel/Materials.js';
import { VoxelStore } from '../../../../shared/voxel/VoxelStore.js';

test('a 4-cell carriageway gets a dashed centre line exactly on its centre and zebras at the junction mouth', () => {
    const s = new VoxelStore(26, 16, 4);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 24; x++) s.set(x, y, 1, MAT.concrete);
    for (let x = 0; x < 16; x++) for (let y = 6; y < 10; y++) s.set(x, y, 1, MAT.asphalt);
    for (let x = 16; x < 24; x++) for (let y = 2; y < 14; y++) s.set(x, y, 1, MAT.asphalt);
    const { dashes, bars, stops } = planRoadPaint(s);
    assert.ok(dashes.length >= 4);
    for (const d of dashes) assert.equal((d.y0 + d.y1) / 2, 8, 'centred between rows 7 and 8');
    assert.ok(dashes.every(d => d.y1 - d.y0 < 0.2), 'a thin line, not a painted cell');
    const side = bars.filter(b => b.x0 >= 15 && b.x1 <= 16);
    assert.ok(side.length >= 4 && side.every(b => b.y0 >= 6 && b.y1 <= 10), 'zebra across the side road on its last cell before the junction');
    const main = bars.filter(b => b.x0 >= 16);
    assert.ok(main.length >= 8 && main.every(b => (b.y0 >= 5 && b.y1 <= 6) || (b.y0 >= 10 && b.y1 <= 11)), 'zebras across the main road on both sides of the junction box');
    assert.ok(!bars.some(b => b.x0 >= 16 && b.y0 >= 6 && b.y1 <= 10), 'the junction box itself stays clean');
    assert.ok(!dashes.some(d => d.x1 > 15), 'no centre line on the crossing or through the junction box');
    const sideStop = stops.find(r => r.x1 <= 15);
    assert.ok(sideStop && sideStop.y0 >= 8, 'stop line only on the inbound (right-hand) half of the side road');
});

test('generated maps have no painted road_mark voxels and do get road paint', () => {
    const { mission: m } = generateOperation({ plot: 'downtown', seed: 1 });
    let marks = 0; for (let i = 0; i < m.store.mat.length; i++) if (m.store.mat[i] === MAT.road_mark) marks++;
    assert.equal(marks, 0);
    const { dashes } = planRoadPaint(m.store);
    assert.ok(dashes.length > 10, `${dashes.length} dashes`);
});

test('parking lots omit crosswalk bars and street dashes across aprons and paint stall lines instead', () => {
    const s = new VoxelStore(16, 16, 4);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) s.set(x, y, 1, MAT.concrete);
    for (let x = 0; x < 16; x++) for (let y = 10; y < 14; y++) s.set(x, y, 1, MAT.asphalt);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) s.set(x, y, 1, MAT.asphalt);
    for (let y = 6; y < 10; y++) for (let x = 2; x < 6; x++) s.set(x, y, 1, MAT.asphalt);
    const parkingLots = [{ x0: 0, y0: 0, w: 8, d: 8, side: 's', kind: 'parking_lot', apron: { x0: 2, y0: 6, x1: 5, y1: 9 } }];
    const { dashes, bars, stalls } = planRoadPaint(s, undefined, { parkingLots });
    assert.ok(stalls.length >= 6, `expected stall lines, got ${stalls.length}`);
    for (const d of dashes) {
        assert.ok(d.y0 >= 10, `no street dash inside parking lot/apron: y0=${d.y0}`);
    }
    for (const b of bars) {
        const inLotOrApron = b.x0 < 8 && b.y0 < 10;
        assert.equal(inLotOrApron, false, `no crosswalk bar inside parking lot/apron at (${b.x0},${b.y0})`);
    }
});
