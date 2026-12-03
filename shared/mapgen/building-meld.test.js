import test from 'node:test';
import assert from 'node:assert/strict';
import { createMap } from '../mission/modern/MapKit.js';
import { MAT, AIR } from '../voxel/Materials.js';
import { generateOperation } from './Generator.js';
import { buildParkDistrict, buildMallDistrict, buildDowntownDistrict } from '../mission/LargeDistricts.js';
import { meldBuildings, meldAdjacentBuildings, seamBetween } from './BuildingMeld.js';
import { reachable, nodeKey } from '../world/PathSearch.js';
import { AGENT_PROFILES } from '../world/TraversalRules.js';
import { BuildingView } from '../../client/src/render/BuildingView.js';

const WALLS = new Set([MAT.brick, MAT.stucco, MAT.concrete_wall, MAT.siding, MAT.plaster, MAT.stone, MAT.timber, MAT.city_wall]);

function countDoubleWalls(store, A, B) {
    const seam = seamBetween(A, B);
    if (!seam) return 0;
    const baseA = A.baseZ ?? 1, baseB = B.baseZ ?? 1;
    let doubles = 0;
    for (let sA = 0; sA < (A.storeys ?? 1); sA++) {
        const fz = baseA + sA * 3;
        const sB = (fz - baseB) / 3;
        if (sB < 0 || sB >= (B.storeys ?? 1) || !Number.isInteger(sB)) continue;
        for (let t = seam.lo + 1; t <= seam.hi - 2; t++) {
            const [ax, ay] = seam.cellA(t), [bx, by] = seam.cellB(t);
            const va = store.get(ax, ay, fz + 1), vb = store.get(bx, by, fz + 1);
            if ((WALLS.has(va) || va === MAT.glass) && (WALLS.has(vb) || vb === MAT.glass)) doubles++;
        }
    }
    return doubles;
}

test('open building meld removes double walls, assigns rooms to seam floor cells, and clears double parapets', () => {
    const m = createMap({ id: 'meld-open', width: 28, depth: 18, height: 14, seed: 2 });
    const a = m.building({ id: 'west', program: 'shop', x0: 2, y0: 3, w: 12, d: 10, storeys: 2, front: 's', rounded: false });
    const b = m.building({ id: 'east', program: 'shop', x0: 14, y0: 3, w: 12, d: 10, storeys: 2, front: 's', rounded: false });
    const seam = seamBetween(a, b);
    assert.ok(seam);
    meldBuildings(m, a, b, { mode: 'open' });

    assert.equal(countDoubleWalls(m.store, a, b), 0, 'no parallel walls along melded interior seam');
    let openCount = 0;
    for (let t = seam.lo + 1; t <= seam.hi - 2; t++) {
        const [ax, ay] = seam.cellA(t), [bx, by] = seam.cellB(t);
        if (m.store.get(ax, ay, 2) === AIR && m.store.get(bx, by, 2) === AIR) {
            openCount++;
            assert.ok(m.store.isSolid(ax, ay, 1), 'seam A has walkable floor');
            assert.ok(m.store.isSolid(bx, by, 1), 'seam B has walkable floor');
            assert.ok(m.store.roomAt(ax, ay, 2) >= 0, 'cleared seam A belongs to an assigned room');
            assert.ok(m.store.roomAt(bx, by, 2) >= 0, 'cleared seam B belongs to an assigned room');
            assert.equal(m.store.get(ax, ay, a.top + 1), AIR, 'no parapet blocking open roof');
            assert.equal(m.store.get(bx, by, b.top + 1), AIR, 'no parapet blocking open roof');
        }
    }
    assert.ok(openCount >= 2, 'open interior passage across seam');
});

test('single-wall meld keeps exactly 1 wall on non-merged touching buildings and preserves closed rooms', () => {
    const m = createMap({ id: 'meld-single', width: 28, depth: 18, height: 14, seed: 5 });
    const a = m.building({ id: 'tall', program: 'office', x0: 2, y0: 3, w: 12, d: 10, storeys: 2, front: 's', rounded: false });
    const b = m.building({ id: 'low', program: 'shop', x0: 14, y0: 3, w: 12, d: 10, storeys: 1, front: 's', rounded: false });
    const closed = m.ctx.rooms.find(r => r.buildingId === b.id && r.gameplay === false);
    const seam = seamBetween(a, b);
    meldAdjacentBuildings(m);

    assert.equal(countDoubleWalls(m.store, a, b), 0, 'single shared wall instead of twin parallel walls');
    let wallCount = 0;
    for (let t = seam.lo + 1; t <= seam.hi - 2; t++) {
        const [ax, ay] = seam.cellA(t), [bx, by] = seam.cellB(t);
        const sa = m.store.isSolid(ax, ay, 2), sb = m.store.isSolid(bx, by, 2);
        assert.ok(sa !== sb, `exactly one wall at t=${t}`);
        if (sa || sb) wallCount++;
        assert.notEqual(m.store.get(bx, by, b.top + 1), MAT.brick, 'lower building drops redundant parapet against taller wall');
        assert.notEqual(m.store.get(bx, by, b.top + 1), MAT.concrete_wall);
    }
    assert.equal(wallCount, seam.hi - seam.lo - 2);
    if (closed) {
        const reach = reachable(m.store, { x: a.x0 + 3, y: a.y0 + 3, z: 1 }, Infinity, AGENT_PROFILES.player);
        for (const [cx, cy] of closed.cells) assert.equal(reach.costs.has(nodeKey({ x: cx, y: cy, z: 1 })), false);
    }
});

test('generated operations and merged districts have zero double walls and sync BuildingView cutaways', () => {
    for (const plot of ['downtown', 'industrial', 'suburb']) {
        for (const seed of [1, 2]) {
            const { mission: m } = generateOperation({ plot, seed });
            for (let i = 0; i < m.buildings.length; i++) {
                for (let j = i + 1; j < m.buildings.length; j++) {
                    assert.equal(countDoubleWalls(m.store, m.buildings[i], m.buildings[j]), 0, `${plot}#${seed} ${m.buildings[i].id}<->${m.buildings[j].id}`);
                }
            }
            const winged = m.buildings.find(b => typeof b.wing === 'string');
            if (winged) {
                const parent = m.buildings.find(b => b.id === winged.wing);
                const bv = new BuildingView(m);
                bv.update({ unit: { x: parent.x0 - 1, y: parent.y0 + 1, z: parent.baseZ }, mode: 'auto' });
                assert.ok(bv.active.has(parent), 'parent building cuts away');
                assert.ok(bv.active.has(winged), 'melded wing cuts away with parent');
            }
        }
    }

    for (const build of [buildMallDistrict, buildDowntownDistrict, buildParkDistrict]) {
        const dm = build({ seed: 1 });
        for (let i = 0; i < dm.buildings.length; i++) {
            for (let j = i + 1; j < dm.buildings.length; j++) {
                assert.equal(countDoubleWalls(dm.store, dm.buildings[i], dm.buildings[j]), 0, `${dm.id} ${dm.buildings[i].id}<->${dm.buildings[j].id}`);
            }
        }
    }
});
