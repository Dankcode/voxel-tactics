// PLAN-17: faster path search, the shared full-search memo, procedural placement and theme profiles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { planPlacements, valueNoise } from './placement/Placement.js';
import { PLACEMENT_RULES, registerPlacementRule } from './placement/PlacementRules.js';
import { themeProfile, themeLighting, registerThemeProfile } from '../content/ThemeProfiles.js';
import { PLOT_FAMILIES } from './PlotCatalogue.js';
import { VoxelStore } from '../voxel/VoxelStore.js';
import { MAT } from '../voxel/Materials.js';
import { reachable, fullSearch } from '../world/PathSearch.js';
import { canStep, stepCost } from '../world/TraversalRules.js';
import { generateOperation, operationOptions } from './Generator.js';
import { compileV3Map } from './ExteriorCompiler.js';

const grid = (w, h) => { const out = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.push({ x, y, z: 2 }); return out; };

test('placement methods are deterministic, respect spacing, caps and occupancy', () => {
    const cells = grid(30, 30);
    for (const method of ['poisson', 'noise', 'along', 'cluster']) {
        const rule = { id: `t-${method}`, kinds: [['a', 1], ['b', 3]], method, spacing: 4, density: 0.2, max: 20, noise: { scale: 5, threshold: 0.5 }, cluster: { size: [2, 3], radius: 1.5 } };
        const a = planPlacements(rule, cells, { seed: 'x' }), b = planPlacements(rule, cells, { seed: 'x' });
        assert.deepEqual(a, b, `${method} is deterministic`);
        assert.ok(a.length > 0 && a.length <= 20, `${method} places within its cap (${a.length})`);
        assert.ok(a.every(p => ['a', 'b'].includes(p.kind) && p.rule === rule.id));
        if (method === 'poisson' || method === 'noise') for (const p of a) for (const q of a) if (p !== q) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) >= 4, `${method} keeps spacing`);
        assert.notDeepEqual(a, planPlacements(rule, cells, { seed: 'y' }), `${method} varies with the seed`);
    }
    const blocked = planPlacements({ id: 'o', kinds: ['a'], method: 'poisson', spacing: 1 }, cells, { seed: 1, occupied: x => x < 15 });
    assert.ok(blocked.length && blocked.every(p => p.x >= 15), 'occupied cells are skipped');
    const n = valueNoise(7);
    for (let i = 0; i < 50; i++) { const v = n(i * 0.37, i * 0.11); assert.ok(v >= 0 && v <= 1); }
});

test('every shipped rule is decor-only and names known methods', () => {
    for (const [id, r] of Object.entries(PLACEMENT_RULES)) {
        assert.equal(r.id, id);
        assert.equal(r.layer, 'decor', `${id} must not change voxels`);
        assert.ok(['poisson', 'noise', 'along', 'cluster'].includes(r.method), id);
        assert.ok(['sidewalk', 'open_ground', 'wall_outside', 'roof', 'road_edge'].includes(r.where), id);
        assert.ok(r.kinds.length, id);
    }
});

test('theme profiles cover every plot family and resolve theme names; nothing is switched on by default', () => {
    for (const family of Object.keys(PLOT_FAMILIES)) {
        const p = themeProfile(family);
        assert.equal(p.id, family);
        assert.ok(p.ambience, family);
        assert.deepEqual(p.placement, [], `${family}: placement rules are opt-in`);
        assert.deepEqual(themeLighting(p, 'night'), {}, `${family}: no lighting overrides yet`);
    }
    assert.equal(themeProfile(null, 'Suburbs').id, 'suburb');
    assert.equal(themeProfile(null, PLOT_FAMILIES.harbor.theme).id, 'harbor');
    assert.equal(themeProfile('nope').id, null);
    const lit = { lighting: { '*': { exposure: 1.2 }, night: { fogNear: 20 } } };
    assert.deepEqual(themeLighting(lit, 'night'), { exposure: 1.2, fogNear: 20 });
    assert.deepEqual(themeLighting(lit, 'day'), { exposure: 1.2 });
});

test('a theme that switches placement on gets extra decor and the same voxels, spawns and gates', () => {
    const opts = { ...operationOptions({ plot: 'suburb' }), seed: 2 };
    const { site, layout, design, mission: plain } = generateOperation(opts);
    const before = registerThemeProfile('suburb', {});
    try {
        registerPlacementRule('test_litter', { kinds: [['papers', 1]], where: 'open_ground', method: 'poisson', spacing: 3, max: 6 });
        registerThemeProfile('suburb', { placement: ['test_litter', 'sidewalk_furniture', 'roof_clutter'] });
        const dressed = compileV3Map(structuredClone({ site, layout, design }), { seed: 2, gates: false, evaluateOnly: true });
        const placed = dressed.visual.decor.filter(d => d.placement);
        assert.ok(placed.length > 0, 'rules placed decor');
        assert.ok(placed.every(d => d.free && Number.isFinite(d.z)), 'placed decor is free-standing visual decor');
        assert.equal(dressed.store.hash(), plain.store.hash(), 'voxels unchanged');
        assert.deepEqual(dressed.spawns, plain.spawns, 'spawns unchanged');
        assert.equal(dressed.visual.decor.length, plain.visual.decor.length + placed.length);
    } finally {
        registerThemeProfile('suburb', { placement: before.placement });
        delete PLACEMENT_RULES.test_litter;
    }
});

test('step rules: canStep/stepCost agree and reject bad input; fullSearch memo follows store writes', () => {
    const s = new VoxelStore(8, 8, 8);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) s.set(x, y, 0, MAT.concrete);
    const a = { x: 1, y: 1, z: 0 };
    assert.equal(canStep(s, a, { x: 2, y: 2, z: 0 }), true);
    assert.equal(stepCost(s, a, { x: 2, y: 2, z: 0 }), 1.414 * (s.surfaces(2, 2)[0].info.moveCost ?? 1));
    assert.equal(canStep(s, a, { x: 1.5, y: 1, z: 0 }), false);
    assert.equal(canStep(s, a, { x: 3, y: 1, z: 0 }), false);
    assert.equal(stepCost(s, a, { x: 1, y: 1, z: 1 }), Infinity);
    s.set(2, 1, 1, MAT.concrete_wall); s.set(2, 1, 2, MAT.concrete_wall);
    s.set(1, 2, 1, MAT.concrete_wall); s.set(1, 2, 2, MAT.concrete_wall);
    assert.equal(canStep(s, a, { x: 2, y: 2, z: 0 }), false, 'no diagonal squeeze between two walls');
    const first = fullSearch(s, a);
    assert.equal(fullSearch(s, a), first, 'memoised while the store is unchanged');
    assert.equal(first.costs.size, reachable(s, a).costs.size);
    s.set(5, 5, 1, MAT.concrete_wall); s.set(5, 5, 2, MAT.concrete_wall);
    const second = fullSearch(s, a);
    assert.notEqual(second, first, 'a voxel write drops the memo');
    assert.equal(second.costs.size, reachable(s, a).costs.size);
});
