import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlot, SKIRMISH_IDS } from './PlotCatalogue.js';
import { planMetroTrack } from './MetroTrack.js';
import { MATERIALS, MAT } from '../voxel/Materials.js';
import { VoxelStore } from '../voxel/VoxelStore.js';
import { surfacesAt, AGENT_PROFILES } from '../world/TraversalRules.js';

test('streetless skirmishes have no hidden road parcels and campus is outside the rotation', () => {
    assert.ok(!SKIRMISH_IDS.includes('campus'));
    for (const family of ['metro_line','lab_descent','skyscraper_rooftop']) {
        const plot = createPlot(family, 1);
        assert.deepEqual(plot.roadExits, []);
        assert.ok(!plot.lots.some(l=>l.road));
    }
});

test('station halls respect adjacency and seed choices vary structural layouts', () => {
    const layouts = new Set();
    for (let seed=1; seed<=32; seed++) {
        const plot = createPlot('metro_line',seed);
        const metro = planMetroTrack(plot);
        assert.deepEqual(metro, planMetroTrack(plot));
        layouts.add([metro.spanWestX0,metro.spanEastX0,metro.islandY0].join(','));
        const halls = metro.halls;
        for (let i=0; i<halls.length; i++) {
            if (i%5 !== 0) assert.notEqual(halls[i-1].kind,halls[i].kind);
            if (i < 5) assert.notEqual(halls[i].kind,halls[i+5].kind);
        }
        assert.deepEqual(new Set([halls[2].kind,halls[7].kind]),new Set(['tickets','information']));
    }
    assert.ok(layouts.size >= 8);
});

test('the hospital reserves nine lots beside one through drive across orientations', () => {
    for (let seed=1; seed<=32; seed++) {
        const plot = createPlot('medical_district', seed);
        const {lx,ly,size} = plot.objective;
        assert.deepEqual(size,[3,3]);
        assert.equal(plot.lots.filter(l=>l.road).length, plot.LW);
        for (let i=0; i<3; i++) for (let j=0; j<3; j++) {
            const lot = plot.lots[lx+i+(ly+j)*plot.LW];
            assert.ok(!lot.void && !lot.road);
        }
    }
});

test('surfaces carry physical traversal data without inherent effects', () => {
    assert.ok(MATERIALS.every(m=>!('element' in m)));
    const store = new VoxelStore(5,5,6);
    store.set(2,2,1,MAT.water);
    const [cell] = surfacesAt(store,2,2);
    assert.ok(!('element' in cell.voxel));
    assert.equal(cell.info.traversal,'wade');
    assert.equal(surfacesAt(store,2,2,AGENT_PROFILES.npc).length,0);
});

test('warehouse catwalk stairs carry stairTop hints matching the catwalk height', async () => {
    const { createMap } = await import('../mission/modern/MapKit.js');
    const { initDistrict } = await import('./district/Core.js');
    const { layoutWarehouse, addCatwalk } = await import('./district/Warehouse.js');
    const m = createMap({ id: 'wh-stairtop', width: 48, depth: 40, height: 14, seed: 3 });
    initDistrict(m, {});
    const b = m.building({ id: 'wh', program: 'warehouse', x0: 6, y0: 6, w: 32, d: 24, storeys: 2, front: 's', furnish: false });
    layoutWarehouse(m, b, { variant: 'distribution', seed: 3 });
    const cw = addCatwalk(m, b);
    assert.ok(cw && cw.stairs.length >= 2);
    for (let z = 1; z < cw.z; z++) {
        for (let y = b.y0; y < b.y0 + b.d; y++) for (let x = b.x0; x < b.x0 + b.w; x++) {
            if (m.store.get(x, y, z) === MAT.steel_stair) {
                assert.equal(m.hints[`${x},${y},${z}`]?.stairTop, cw.z);
            }
        }
    }
});

test('skirmish layouts produce zero short enclosure stubs (F9)', async () => {
    const { generateOperation } = await import('./Generator.js');
    const { auditEnclosures } = await import('./DesignFormula.js');
    for (const plot of ['medical_district', 'suburb', 'industrial', 'downtown', 'retail_strip']) {
        const res = generateOperation({ plot, seed: 1 });
        assert.deepEqual(auditEnclosures(res.mission.store).short, [], plot);
    }
});
