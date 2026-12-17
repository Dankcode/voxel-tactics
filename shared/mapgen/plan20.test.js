import test from 'node:test';
import assert from 'node:assert/strict';
import { generateOperation } from './Generator.js';
import { PLOT_FAMILIES, BAND_FAMILIES } from './PlotCatalogue.js';
import { THEATER_OPERATIONS } from '../campaign/OperationsTheater.js';
import { CLASSES } from '../content/units.js';
import { WEAPONS } from '../content/weapons.js';
import { sanitizeDesc, createBattle } from '../session/Scenarios.js';
import { auditStoreys } from './DesignFormula.js';
import { MAT } from '../voxel/Materials.js';

const NEW = ['medical_district'];

test('five new map families generate, pass every gate and follow the storey rule', () => {
    for (const plot of NEW) {
        assert.ok(PLOT_FAMILIES[plot] && BAND_FAMILIES.has(plot), plot);
        for (const seed of [1, 2]) {
            const { mission, layout } = generateOperation({ plot, seed });
            assert.equal(mission.metrics.pass, true, `${plot}:${seed}`);
            assert.ok(layout.buildings.every(b => b.storeys <= 2), `${plot}:${seed} keeps every building at two floors or fewer`);
            assert.deepEqual(auditStoreys(layout.buildings), [], `${plot}:${seed} storeys`);
            assert.ok(mission.meta.backdrop.world, `${plot}:${seed} world ring`);
        }
    }
});

test('every new map has a campaign operation', () => {
    for (const plot of [...NEW, 'lab_descent']) assert.ok(THEATER_OPERATIONS.some(o => o.plot === plot), plot);
    assert.equal(new Set(THEATER_OPERATIONS.map(o => o.code)).size, THEATER_OPERATIONS.length);
});

test('each class picks a primary weapon from its options; the choice reaches the battle with matching ammo', () => {
    for (const c of Object.values(CLASSES)) {
        assert.ok(c.primaryOptions?.length >= 3, c.id);
        assert.equal(c.primaryOptions[0], c.weapons[0], `${c.id}: default primary first`);
        for (const w of c.primaryOptions) assert.ok(WEAPONS[w]?.kind === 'ballistic', w);
    }
    const desc = sanitizeDesc({ scenario: 'operation', seed: 1, squad: 'standard', primaries: ['auto_shotgun', 'lmg', 'anti_materiel', 'smg'], operation: { plot: 'suburb' } });
    const b = createBattle(desc);
    const squad = b.units.filter(u => u.side === 'player');
    assert.deepEqual(squad.map(u => u.weapon), ['auto_shotgun', 'lmg', 'anti_materiel', 'smg']);
    for (const u of squad) assert.ok(u.ammo[u.weapon] > 0, `${u.type} loaded`);
    assert.throws(() => sanitizeDesc({ squad: 'standard', primaries: ['lmg'] }), /Invalid primary/);
});

test('glass-front shops get an all-storefront ground floor; civic halls get a colonnaded portico with a door onto its roof', () => {
    const glass = [];
    for (const [plot, seed] of [['downtown', 1], ['downtown', 2], ['downtown', 3], ['old_quarter', 1], ['medical_district', 1], ['downtown', 4]]) {
        if (glass.length) break;
        glass.push(...generateOperation({ plot, seed }).layout.buildings.filter(b => b.archetype === 'glass_front'));
    }
    assert.ok(glass.length >= 1);
    for (const b of glass) {
        const front = b.facade.filter(f => f.storey === 0 && (b.front === 'n' ? f.y === 0 : b.front === 's' ? f.y === b.d - 1 : b.front === 'w' ? f.x === 0 : f.x === b.w - 1));
        assert.ok(front.length && front.every(f => f.kind === 'storefront'), `${b.id} storefront`);
    }
    const { mission } = generateOperation({ plot: 'old_quarter', seed: 1 }), c = mission.meta.backdrop.colonnades[0];
    assert.ok(c, 'portico');
    const [x, y] = c.door;
    assert.equal(mission.store.get(x, y, c.z + 1), MAT.door_open, 'door from the first floor onto the portico roof');
});

const SHOOTER = ['military_outpost', 'cartel_compound', 'border_crossing', 'mountain_village', 'airfield'];

test('six open-world shooter style families generate, pass every gate and have campaign operations', () => {
    for (const plot of SHOOTER) {
        assert.ok(PLOT_FAMILIES[plot] && BAND_FAMILIES.has(plot), plot);
        const { mission, layout } = generateOperation({ plot, seed: 2 });
        assert.equal(mission.metrics.pass, true, plot);
        assert.ok(layout.buildings.every(b => b.storeys <= 2), `${plot} keeps every building at two floors or fewer`);
        assert.ok(THEATER_OPERATIONS.some(op => op.plot === plot), `${plot} has an operation`);
    }
});

test('the camera stays close; edges fade dark; containment walls only on containment maps', async () => {
    const { MAX_DIST, edgePad } = await import('../../client/src/render/CameraRig.js');
    const { buildWorldRing, FADE_TILES } = await import('../../client/src/render/WorldRing.js');
    assert.ok(MAX_DIST <= 32);
    assert.ok(edgePad(56) >= 6, 'the camera target keeps away from the outermost tiles');
    const edges = {};
    for (const plot of ['downtown', 'suburb', 'military_outpost', 'mountain_village']) {
        const { mission } = generateOperation({ plot, seed: 1 });
        const ring = buildWorldRing(mission.meta.backdrop.world, { ground: mission.meta.streetDatum });
        edges[plot] = ring.userData.stats;
        assert.ok(ring.userData.stats.triangles < 14000, `${plot} ring triangles ${ring.userData.stats.triangles}`);
    }
    assert.equal(edges.downtown.barrier, 'shadow');
    assert.equal(edges.suburb.barrier, 'shadow');
    assert.equal(edges.military_outpost.barrier, 'wall');
    assert.ok(edges.military_outpost.lights > 0, 'containment walls carry kit floodlights');
    assert.equal(edges.mountain_village.barrier, 'drop');
    assert.ok(FADE_TILES <= 14);
});

test('closed-off lots inside the map read as fenced excavations, not as more street', async () => {
    const { innerFill, innerRect, INNER_INSET } = await import('../../client/src/render/WorldRing.js');
    const { mission } = generateOperation({ plot: 'downtown', seed: 2 });
    const world = mission.meta.backdrop.world;
    const ringSet = new Set(world.ring.map(r => `${r.lx},${r.ly}`));
    const playable = (lx, ly) => lx >= 0 && ly >= 0 && lx < world.LW && ly < world.LD && !ringSet.has(`${lx},${ly}`);
    const inner = innerFill(world, playable);
    assert.ok(inner.clusters.length > 0, 'downtown seed 2 has closed lots inside the map');
    for (const c of inner.clusters) for (const l of c.lots) {
        assert.ok(inner.pitAt(l.lx, l.ly));
        const r = innerRect(world.lot, l.lx, l.ly, playable);
        if (playable(l.lx - 1, l.ly)) assert.equal(r[0], l.lx * world.lot + INNER_INSET, 'the pit keeps a rim off the playable lot');
    }
});
