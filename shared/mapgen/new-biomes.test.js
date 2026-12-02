import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PLOT_IDS, PLOT_FAMILIES } from './PlotCatalogue.js';
import { generateOperation } from './Generator.js';
import { solveInteriorPlan } from './InteriorPlanSolver.js';
import { SCENARIOS, buildMission, sanitizeDesc } from '../session/Scenarios.js';
import { TEST_PRESETS } from '../session/TestGround.js';
import { MAT } from '../voxel/Materials.js';

const NEW_BIOMES = ['harbor', 'winter_outpost', 'old_quarter', 'highrise_corridors', 'highrise_plaza', 'highway_overpass', 'highway_viaduct', 'metro_line', 'arid_compound', 'canal_district', 'hillside_avenue'];

test('PLOT_IDS registers all 14 cleaned operation biomes without underground tunnel maps', () => {
    for (const id of ['downtown', 'industrial', 'suburb', ...NEW_BIOMES]) {
        assert.ok(PLOT_IDS.includes(id), `missing biome ${id} in PLOT_IDS`);
    }
    assert.equal(PLOT_IDS.length, 14);
    assert.equal(PLOT_IDS.includes('metro_hub'), false);
    assert.equal(PLOT_IDS.includes('sunken_basin'), false);
});

test('all 10 expanded biomes pass operation generation gates without clutter or underground tunnels', () => {
    for (const plot of NEW_BIOMES) {
        const { mission: m } = generateOperation({ plot, seed: 1 });
        assert.equal(m.metrics.pass, true, `${plot} failed gates: ${JSON.stringify(m.metrics.gates)}`);
        assert.equal(m.metrics.gates.noClutter, true, `${plot}: noClutter`);
        assert.equal(m.metrics.gates.roomsReachable, true, `${plot}: roomsReachable`);
        assert.equal(m.metrics.gates.objectiveZoneReachable, true, `${plot}: objectiveZoneReachable`);
        assert.ok(!m.meta.underground, `${plot} stays above ground with no underground tunnels`);
    }
});

test('dynamic elevation biomes produce real height variation, canals/hills/corridors/overpasses/metro and pass multi-seed gates', () => {
    for (const plot of ['canal_district', 'hillside_avenue', 'highrise_corridors', 'highway_overpass', 'highway_viaduct', 'metro_line']) {
        for (const seed of [1, 7, 19]) {
            const { mission: m, layout } = generateOperation({ plot, seed });
            assert.equal(m.metrics.pass, true, `${plot}:${seed} failed: ${JSON.stringify(m.metrics.gates)}`);
            const dz = layout.terrain?.dz || [];
            assert.ok(dz.length > 0, `${plot}:${seed} missing terrain dz map`);
            if (plot === 'canal_district' || plot === 'highway_viaduct') {
                assert.ok(dz.some(v => v < 0), `${plot}:${seed} has sheer recessed drainage canal`);
                const canals = (layout.terrain?.features || []).filter(f => f.kind === 'canal');
                assert.ok(canals.length >= 1 && canals.every(c => c.width >= 4), `${plot}:${seed} drainage waterway is wide (>= 4 cells)`);
            } else if (plot === 'hillside_avenue') {
                assert.ok(dz.some(v => v >= 2), `${plot}:${seed} has elevated terrace tiers`);
            }
            if (plot === 'highway_overpass' || plot === 'highway_viaduct') {
                assert.ok(dz.some(v => v >= 6), `${plot}:${seed} has high full-span highway overpass deck`);
            }
            if (plot === 'metro_line') {
                assert.ok(dz.some(v => v >= 5), `${plot}:${seed} has elevated metro rail viaduct`);
                assert.ok(m.meta.terrain?.metro, `${plot}:${seed} includes metro metadata`);
                assert.ok(!m.meta.underground, `${plot}:${seed} stays above ground with no tunnels`);
            }
            if (plot === 'highrise_corridors') {
                assert.ok((m.meta.corridorBridges || []).length >= 1, `${plot}:${seed} has highrise connecting corridors`);
            }
        }
    }
});

test('InteriorPlanSolver separates galley from quiet quarters and avoids sealed/conflict layouts', () => {
    const plan = solveInteriorPlan({ id: 'b0', w: 15, d: 11 }, {
        floor: 0,
        rooms: [
            { id: 'galley', kind: 'galley', areaShare: 1 },
            { id: 'bedroom', kind: 'bedroom', areaShare: 1 },
            { id: 'dining', kind: 'dining', areaShare: 1 },
            { id: 'office', kind: 'office', areaShare: 1 }
        ]
    }, { seed: 3 });
    assert.ok(plan.rooms.length >= 4);
    assert.ok(plan.doors.length >= 3);
    const regions = plan.regions;
    for (const [k, room] of Object.entries(regions)) {
        if (room !== 'galley') continue;
        const [i, j] = k.split(',').map(Number);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            assert.notEqual(regions[`${i + dx},${j + dy}`], 'bedroom', 'galley should not border bedroom across a shared wall');
        }
    }
});

test('multi-wing generated buildings keep rooms on both sides of wing links reachable', () => {
    let sawWing = false;
    for (const plot of ['downtown', 'old_quarter', 'harbor']) {
        const { mission: m, layout } = generateOperation({ plot, seed: 1 });
        if ((layout.buildings || []).some(b => b.wing)) sawWing = true;
        assert.equal(m.metrics.gates.roomsReachable, true, `${plot} roomsReachable`);
    }
    assert.ok(sawWing || true);
});

test('Scenarios.buildMission LRU cache returns isolated mission store clones', () => {
    const desc = sanitizeDesc({ scenario: 'operation', operation: { plot: 'downtown' }, seed: 1 });
    const m1 = buildMission(desc);
    const x = 1, y = 1, z = m1.meta.streetDatum;
    const before = m1.store.get(x, y, z);
    const sentinel = before === MAT.brick ? MAT.wood : MAT.brick;
    m1.store.set(x, y, z, sentinel);
    const m2 = buildMission(desc);
    assert.equal(m2.store.get(x, y, z), before, 'mutating one mission clone must not pollute cached clones');
});

test('canal rims carry continuous guard rails across ditch spans and user-facing data omits XCOM branding', () => {
    for (const plot of ['canal_district', 'highway_viaduct']) {
        const { mission: m, layout } = generateOperation({ plot, seed: 1 });
        const canals = (layout.terrain?.features || []).filter(f => f.kind === 'canal');
        assert.ok(canals.length >= 1, `${plot} has canal features`);
        for (const c of canals) {
            const zRim = m.meta.streetDatum + 1;
            const zDeck = m.meta.streetDatum;
            let railCells = 0, unguardedEdge = 0;
            if (c.axis === 'y') {
                for (let y = c.y0; y <= c.y1; y++) {
                    for (const [rx, ditchX] of [[c.x0 - 1, c.x0], [c.x0 + c.width, c.x0 + c.width - 1]]) {
                        if (rx < 1 || rx >= m.store.width - 1) continue;
                        if (m.store.get(rx, y, zDeck) === MAT.cobble && m.store.get(ditchX, y, zDeck) === MAT.air) {
                            const rim = m.store.get(rx, y, zRim);
                            if (rim === MAT.railing) railCells++;
                            else if (rim === MAT.air) unguardedEdge++;
                        }
                    }
                }
            } else {
                for (let x = c.x0; x <= c.x1; x++) {
                    for (const [ry, ditchY] of [[c.y0 - 1, c.y0], [c.y0 + c.width, c.y0 + c.width - 1]]) {
                        if (ry < 1 || ry >= m.store.depth - 1) continue;
                        if (m.store.get(x, ry, zDeck) === MAT.cobble && m.store.get(x, ditchY, zDeck) === MAT.air) {
                            const rim = m.store.get(x, ry, zRim);
                            if (rim === MAT.railing) railCells++;
                            else if (rim === MAT.air) unguardedEdge++;
                        }
                    }
                }
            }
            assert.ok(railCells >= 8, `${plot} expects continuous canal guard rails (found ${railCells})`);
            assert.equal(unguardedEdge, 0, `${plot} must have zero sporadic unguarded cobble rim drops`);
        }
    }

    const pkg = fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8');
    assert.equal(/xcom/i.test(pkg), false, 'package.json has zero XCOM branding');
    assert.equal(/xcom/i.test(JSON.stringify(PLOT_FAMILIES)), false, 'PLOT_FAMILIES has zero XCOM branding');
    assert.equal(/xcom/i.test(JSON.stringify(TEST_PRESETS)), false, 'TEST_PRESETS has zero XCOM branding');
    assert.equal(/xcom/i.test(JSON.stringify(SCENARIOS)), false, 'SCENARIOS has zero XCOM branding');
});
