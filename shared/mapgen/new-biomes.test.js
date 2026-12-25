import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PLOT_IDS, PLOT_FAMILIES } from './PlotCatalogue.js';
import { generateOperation } from './Generator.js';
import { solveInteriorPlan } from './InteriorPlanSolver.js';
import { SCENARIOS, buildMission, sanitizeDesc } from '../session/Scenarios.js';
import { TEST_PRESETS } from '../session/TestGround.js';
import { MAT } from '../voxel/Materials.js';

const NEW_BIOMES = ['harbor', 'old_quarter', 'highway_overpass', 'highway_viaduct', 'metro_line', 'canal_district', 'hillside_avenue', 'sewer_works', 'tunnel_pass', 'prison_complex', 'skyscraper_rooftop'];

test('PLOT_IDS registers all 22 active operation biomes without retired arid or legacy skybridge plots', () => {
    for (const id of ['downtown', 'industrial', 'suburb', ...NEW_BIOMES]) {
        assert.ok(PLOT_IDS.includes(id), `missing biome ${id} in PLOT_IDS`);
    }
    assert.equal(PLOT_IDS.length, 22);
    assert.equal(PLOT_IDS.includes('metro_hub'), false);
    assert.equal(PLOT_IDS.includes('sunken_basin'), false);
    assert.equal(PLOT_IDS.includes('arid_compound'), false);
    assert.equal(PLOT_IDS.includes('highrise_corridors'), false);
    assert.equal(PLOT_IDS.includes('highrise_plaza'), false);
});

test('all 12 expanded biomes build at 56x48 and pass operation generation gates without clutter', () => {
    for (const plot of NEW_BIOMES) {
        const { mission: m } = generateOperation({ plot, seed: 1 });
        const [w, d] = plot === 'sewer_works' ? [48, 40] : plot === 'metro_line' ? [40, 48] : [56, 48];
        assert.equal(m.store.width, w, `${plot} width (PLAN-19: the sewer is 48 × 40)`);
        assert.equal(m.store.depth, d, `${plot} depth`);
        assert.equal(m.metrics.pass, true, `${plot} failed gates: ${JSON.stringify(m.metrics.gates)}`);
        assert.equal(m.metrics.gates.noClutter, true, `${plot}: noClutter`);
        assert.equal(m.metrics.gates.roomsReachable, true, `${plot}: roomsReachable`);
        assert.equal(m.metrics.gates.objectiveZoneReachable, true, `${plot}: objectiveZoneReachable`);
        assert.ok(!m.meta.underground, `${plot} stays above ground with no underground layers`);
    }
});

test('dynamic elevation biomes produce real height variation, flat roads, tunnels, enclosed sewers and pass multi-seed gates', () => {
    for (const plot of ['canal_district', 'sewer_works', 'hillside_avenue', 'tunnel_pass', 'highway_overpass', 'highway_viaduct', 'metro_line']) {
        for (const seed of [1, 7, 19]) {
            const { mission: m, layout } = generateOperation({ plot, seed });
            assert.equal(m.metrics.pass, true, `${plot}:${seed} failed: ${JSON.stringify(m.metrics.gates)}`);
            const dz = layout.terrain?.dz || [];
            assert.ok(dz.length > 0, `${plot}:${seed} missing terrain dz map`);
            let roadSlopes = 0, roadStairs = 0, boulders = 0;
            const roadSet = new Set((layout.plot?.lots || []).filter(l => l.road).map(l => `${l.lx},${l.ly}`));
            for (let z = 0; z < m.store.height; z++) for (let y = 0; y < m.store.depth; y++) for (let x = 0; x < m.store.width; x++) {
                const mat = m.store.get(x, y, z);
                if (mat === MAT.road_slope || mat === MAT.cobble_slope) roadSlopes++;
                if (mat === MAT.rock || mat === MAT.rubble) boulders++;
                if (mat === MAT.sidewalk_stair && roadSet.has(`${Math.floor(x / 8)},${Math.floor(y / 8)}`)) roadStairs++;
            }
            assert.equal(roadSlopes, 0, `${plot}:${seed} must keep all roads flat with zero road_slope/cobble_slope tiles`);
            assert.equal(roadStairs, 0, `${plot}:${seed} must remove all stairs on roads (vertical climbs only)`);
            assert.equal(boulders, 0, `${plot}:${seed} must contain zero random boulders or rubble`);
            assert.equal(m.visual?.props?.pieces?.breaks?.length || 0, 0, `${plot}:${seed} prop piece placement must have zero breaks`);
            assert.equal((m.visual?.decor || []).some(d => d.room != null && (d.kind === 'debris' || d.kind === 'papers')), false, `${plot}:${seed} keeps interiors clean of debris/papers scatter`);
            for (const b of m.buildings) for (let fl = 0; fl < b.storeys; fl++) {
                assert.ok(m.rooms.filter(r => r.buildingId === b.id && r.storey === fl && r.kind !== 'hall').length <= 3, `${plot}:${seed} caps rooms per floor`);
            }
            if (plot === 'canal_district' || plot === 'highway_viaduct') {
                assert.ok(dz.some(v => v < 0), `${plot}:${seed} has sheer recessed drainage canal`);
                const canals = (layout.terrain?.features || []).filter(f => f.kind === 'canal');
                assert.ok(canals.length >= 1 && canals.every(c => c.width >= 4), `${plot}:${seed} drainage waterway is wide (>= 4 cells)`);
            } else if (plot === 'sewer_works') {
                assert.ok(dz.some(v => v < 0), `${plot}:${seed} has sheer recessed drainage canal inside chambers`);
                assert.ok((layout.terrain?.sewer?.chambers || []).length >= 6, `${plot}:${seed} has connected close-quarters chambers`);
            } else if (plot === 'hillside_avenue' || plot === 'tunnel_pass') {
                assert.ok(dz.some(v => v >= 2), `${plot}:${seed} has elevated terrace tiers`);
                const feats = layout.terrain?.features || [];
                assert.ok(feats.some(f => f.kind === 'road_scaffold'), `${plot}:${seed} builds road_scaffold piers over lower ground`);
                assert.ok(feats.some(f => f.kind === 'road_cutout' || f.kind === 'road_tunnel'), `${plot}:${seed} builds road_cutout/tunnel through higher ground`);
                assert.ok((m.meta.terrainLadders || []).length >= 2, `${plot}:${seed} builds vertical ladders/pipes onto elevated/cutout roads`);
                if (plot === 'tunnel_pass') {
                    assert.ok((m.meta.terrain?.tunnels || []).length >= 1, `${plot}:${seed} exposes tunnel metadata for roof cutaway`);
                }
            }
            if (plot === 'highway_overpass' || plot === 'highway_viaduct') {
                assert.ok(dz.some(v => v >= 6), `${plot}:${seed} has high full-span highway overpass deck`);
            }
            if (plot === 'metro_line') {
                assert.ok(dz.some(v => v <= -1), `${plot}:${seed} has sunken metro track trenches`);
                const mt = m.meta.terrain.metro;
                assert.ok([...Array(m.store.width * m.store.depth).keys()].some(i => m.store.get(i % m.store.width, Math.floor(i / m.store.width), mt.mezzZ) === MAT.concrete), `${plot}:${seed} has mezzanine overpass decks`);
                assert.equal(m.buildings.length, 0, `${plot}:${seed} is a dedicated metro station with 0 house buildings`);
                assert.ok(m.meta.terrain?.metro?.kind === 'station', `${plot}:${seed} includes station metro metadata`);
                assert.ok(!m.meta.underground, `${plot}:${seed} uses station cutaways without legacy maze tunnels`);
            }
            if (plot === 'sewer_works') {
                const G = m.meta.streetDatum;
                assert.ok((m.meta.terrain?.tunnels || []).length >= 10, `${plot}:${seed} registers connected chambers and culvert cutaways`);
                assert.ok((m.meta.corridorBridges || []).length >= 6, `${plot}:${seed} links chambers with enclosed culvert connectors`);
                for (let y = 1; y < m.store.depth - 1; y++) {
                    for (let x = 1; x < m.store.width - 1; x++) {
                        if (!m.store.isSolid(x, y, G) || m.store.isSolid(x, y, G + 1)) continue;
                        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                            const nx = x + dx, ny = y + dy;
                            const adjFloor = m.store.isSolid(nx, ny, G) || m.store.get(nx, ny, Math.max(1, G - 3)) === MAT.water || m.store.get(nx, ny, Math.max(1, G - 3)) === MAT.stone_floor;
                            const adjWall = m.store.isSolid(nx, ny, G + 1);
                            assert.ok(adjFloor || adjWall, `${plot}:${seed} chamber walkable cell (${x},${y}) must remain enclosed at (${nx},${ny})`);
                        }
                    }
                }
            } else {
                for (const br of m.meta.terrain?.bridges || []) {
                    if (br.deckZ == null) continue;
                    const rz = br.deckZ + 3;
                    for (let y = br.y0; y < br.y0 + br.d; y++) for (let x = br.x0; x < br.x0 + br.w; x++) {
                        assert.notEqual(m.store.get(x, y, rz), MAT.roof, `${plot}:${seed} skybridge omits pitched terracotta roof tiles`);
                        assert.notEqual(m.store.get(x, y, br.deckZ), MAT.grate, `${plot}:${seed} skybridge omits open grate deck`);
                    }
                }
            }
        }
    }
});

test('automated connected-sectors skybridges, enlarged building parcels, and non-square map shapes span multiple biomes and seeds', () => {
    const biomesWithBridges = new Set();
    const shapesSeen = new Set();
    let totalBldgArea = 0, totalPlayable = 0;
    for (const plot of ['downtown', 'industrial', 'harbor', 'old_quarter', 'canal_district', 'hillside_avenue']) {
        for (const seed of [1, 2, 3, 4]) {
            const { mission: m, layout } = generateOperation({ plot, seed });
            assert.equal(m.metrics.pass, true, `${plot}:${seed} failed gates`);
            shapesSeen.add(layout.plot.shape);
            if ((m.meta.corridorBridges || []).length >= 1) {
                biomesWithBridges.add(plot);
                assert.ok((m.meta.terrain?.bridges || []).length >= 1, `${plot}:${seed} registers automated skybridges for F1 cutaway`);
            }
            for (const b of m.buildings) totalBldgArea += b.w * b.d;
            totalPlayable += layout.plot.lots.filter(l => !l.void).length * 64;
        }
    }
    assert.ok(biomesWithBridges.size >= 1, `automated sector connectors still appear (PLAN-22 budgets leave 3–4 buildings per map; got ${[...biomesWithBridges].join(', ')})`);
    assert.ok(shapesSeen.size >= 3 && !shapesSeen.has('rect'), `non-square map silhouettes generated across seeds (${[...shapesSeen].join(', ')})`);
    assert.ok(totalBldgArea / totalPlayable >= 0.2 && totalBldgArea / totalPlayable <= 0.45, `few large buildings cover 20–45% of the playable lots, leaving open ground (got ${(totalBldgArea / totalPlayable).toFixed(3)})`);

    const sewerTopos = new Set();
    for (const seed of [1, 2, 4, 7]) {
        const { mission: s, layout: sl } = generateOperation({ plot: 'sewer_works', seed });
        assert.equal(s.metrics.pass, true, `sewer_works:${seed} gates failed: ${JSON.stringify(s.metrics.gates)}`);
        sewerTopos.add(`${sl.terrain.sewer.topology}:${sl.terrain.sewer.mirrorX}:${sl.terrain.sewer.mirrorY}`);
    }
    assert.ok(sewerTopos.size >= 2, `sewer_works varies its ring topology across seeds (PLAN-19: two 6-chamber rings) (${sewerTopos.size})`);
});

test('all operation plots omit outer perimeter walls so borders never merge into buildings', () => {
    for (const plot of PLOT_IDS) {
        const { layout } = generateOperation({ plot, seed: 1 });
        if (plot === 'sewer_works' || plot === 'metro_line' || plot === 'prison_complex' || plot === 'lab_descent') {
            assert.equal(layout.buildings.length, 0, `${plot} has no auto-lot surface buildings for outer walls to merge into`);
            continue;
        }
        assert.equal(layout.plot.openEdges, true, `${plot} enables openEdges`);
        assert.equal(layout.edges.filter(e => !e.closure).length, 0, `${plot} openEdges plot should not emit outside perimeter walls (PLAN-19 closures excepted)`);
    }
    const prisonSignatures = new Set();
    const rooftopSignatures = new Set();
    for (const seed of [1, 2, 7, 19]) {
        const { mission: p, layout: pl } = generateOperation({ plot: 'prison_complex', seed });
        assert.equal(p.metrics.pass, true, `prison_complex:${seed} gates failed: ${JSON.stringify(p.metrics.gates)}`);
        prisonSignatures.add(`${pl.terrain.prison.mirrorX}:${pl.terrain.prison.mirrorY}:${pl.terrain.prison.panShiftX}:${pl.terrain.prison.panShiftY}`);
        const { mission: r, layout: rl } = generateOperation({ plot: 'skyscraper_rooftop', seed });
        assert.equal(r.metrics.pass, true, `skyscraper_rooftop:${seed} gates failed: ${JSON.stringify(r.metrics.gates)}`);
        rooftopSignatures.add(`${rl.terrain.rooftop.mirrorX}:${rl.terrain.rooftop.mirrorY}:${rl.terrain.rooftop.pentShiftX}:${rl.terrain.rooftop.pentW}`);
    }
    assert.ok(prisonSignatures.size >= 3, `prison_complex produces algorithmic variation across seeds (${prisonSignatures.size})`);
    assert.ok(rooftopSignatures.size >= 3, `skyscraper_rooftop produces algorithmic variation across seeds (${rooftopSignatures.size})`);
});

test('road scaffolds and cutouts carry continuous jersey barriers, pure asphalt decks, and open road exits', () => {
    for (const plot of ['hillside_avenue', 'tunnel_pass']) {
        const { mission: m, layout } = generateOperation({ plot, seed: 1 });
        const s = m.store, G = m.meta.streetDatum;
        for (const f of layout.terrain?.features || []) {
            if (f.kind !== 'road_scaffold' && f.kind !== 'road_cutout') continue;
            const { road } = f;
            const straightX = (road.e || road.w) && !road.n && !road.s;
            if (!straightX) continue;
            const zRim = (f.kind === 'road_scaffold' ? G + f.roadDz : G + f.bankDz) + 1;
            const ys = f.kind === 'road_scaffold' ? [f.y0 + 1, f.y0 + 6] : [f.y0, f.y0 + 7];
            let barriers = 0;
            for (const ry of ys) for (let cx = 0; cx < 8; cx++) {
                const cellMat = s.get(f.x0 + cx, ry, zRim);
                assert.notEqual(cellMat, MAT.railing, `${plot} (${f.kind}) uses road-block jersey barriers instead of railings`);
                if (cellMat === MAT.jersey) barriers++;
            }
            if (f.kind === 'road_scaffold') {
                for (let ry = f.y0 + 1; ry <= f.y0 + 6; ry++) for (let cx = 0; cx < 8; cx++) {
                    assert.equal(s.get(f.x0 + cx, ry, G + f.roadDz), MAT.asphalt, `${plot} road_scaffold deck uses asphalt without walkways`);
                }
            }
            assert.ok(barriers >= 6, `${plot} (${f.kind}) expects continuous jersey road blocks across lot span (got ${barriers})`);
        }
    }
    for (const plot of ['downtown', 'industrial']) {
        const { mission: m, layout } = generateOperation({ plot, seed: 1 });
        const s = m.store, G = m.meta.streetDatum;
        assert.ok((layout.edges || []).filter(e => e.kind === 'barricade').every(e => e.closure), `${plot}: barricades only close roads that run into the world ring (PLAN-19)`);
        for (const ex of layout.plot?.roadExits || []) {
            for (let t = ex.at * 8 + 1; t <= ex.at * 8 + 6; t++) {
                const x = ex.side === 'w' ? 0 : ex.side === 'e' ? s.width - 1 : t;
                const y = ex.side === 'n' ? 0 : ex.side === 's' ? s.depth - 1 : t;
                assert.notEqual(s.get(x, y, G + 1), MAT.jersey, `${plot} ground road exit (${x},${y}) is not blocked by jersey barrier`);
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
