import test from 'node:test';
import assert from 'node:assert/strict';
import { VoxelStore, impactFace, IMPACT_MAX } from '../../../../shared/voxel/VoxelStore.js';
import { MAT } from '../../../../shared/voxel/Materials.js';
import { DamageDecals } from '../DamageDecals.js';

function yard() {
    const s = new VoxelStore(16, 16, 8);
    for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) s.set(x, y, 0, MAT.concrete ?? MAT.stone);
    return s;
}

test('bullet impacts mark the face the shot came from', () => {
    assert.deepEqual(impactFace({ x: 5, y: 5, z: 1 }, { x: 5.02, y: 5.5, h: 1.4 }), [-1, 0, 0]);
    assert.deepEqual(impactFace({ x: 5, y: 5, z: 1 }, { x: 5.5, y: 5.5, h: 1.98 }), [0, 0, 1]);
});

test('every hit on solid cover or walls leaves a lasting mark that grows', () => {
    const s = yard();
    s.set(5, 5, 1, MAT.brick); s.set(9, 9, 1, MAT.jersey ?? MAT.planter);
    s.addImpact(5, 5, 1, [-1, 0, 0]);
    s.addImpact(9, 9, 1, [0, -1, 0]);
    for (let i = 0; i < 9; i++) s.addImpact(9, 9, 1, [0, -1, 0]);
    assert.equal(s.impacts.get('9,9,1')['0,-1,0'], IMPACT_MAX);
    const marks = new DamageDecals().collect(s, 0, 0, 0).filter(d => d.kind === 'impact');
    assert.equal(marks.length, 2);
    s.addImpact(3, 3, 3, [1, 0, 0]);
    assert.equal(s.impacts.has('3,3,3'), false);
});

test('shot playback records impacts on the battle store', async () => {
    const src = await import('node:fs').then(fs => fs.readFileSync(new URL('../../anim/EventPlayer.js', import.meta.url), 'utf8'));
    assert.match(src, /addImpact\?\.\(p\.voxel\.x/);
});


test('stair stringers and cheeks follow one 45 degree line, so one piece repeats into a flight', async () => {
    const { STRINGER, CHEEK } = await import('./KitPieces.js');
    for (const prof of [STRINGER, CHEEK]) {
        const top = prof.filter(([x, y]) => y > 0 && !(x === 0.5 && y === prof.reduce((m, p) => Math.min(m, p[1]), 9)));
        const lo = top.find(([x]) => x === -0.5)[1], hi = Math.max(...top.filter(([x]) => x === 0.5).map(p => p[1]));
        assert.ok(Math.abs(hi - lo - 1) < 1e-9, 'rises exactly one level per cell');
    }
});

test('the move outline joins across a height step with a vertical link and no glow band', async () => {
    const { zoneBorderMesh, ZONE_FILL_OPACITY } = await import('../Overlays.js');
    const THREE = await import('three');
    const nodes = new Map(), zones = new Map();
    for (const [x, z] of [[0, 1], [1, 1], [2, 2], [3, 2]]) { const k = `${x},0,${z}`; nodes.set(k, { x, y: 0, z }); zones.set(k, 'blue'); }
    const mesh = zoneBorderMesh(nodes, zones, 'blue', new THREE.MeshBasicMaterial());
    const p = mesh.geometry.attributes.position.array;
    let vertical = 0;
    for (let i = 0; i < p.length; i += 12) {
        const ys = [p[i + 1], p[i + 4], p[i + 7], p[i + 10]];
        if (Math.max(...ys) - Math.min(...ys) > 0.5 && Math.abs(p[i] - 2) < 0.1) vertical++;
    }
    assert.ok(vertical >= 2, 'a vertical link at the step on each side');
    assert.ok(ZONE_FILL_OPACITY <= 0.05, 'fill is only a faint tint');
});

test('the shared decor footprint table matches the kit pieces the renderer draws', async () => {
    const { execFileSync } = await import('node:child_process');
    const out = execFileSync(process.execPath, [new URL('../../../../tools/kit/decor-footprints.mjs', import.meta.url).pathname, '--check'], { encoding: 'utf8' });
    assert.match(out, /up to date/);
});

test('the move highlight sits exactly on every flat walkable floor', async () => {
    const { generateOperation } = await import('../../../../shared/mapgen/Generator.js');
    const Ground = await import('../Ground.js');
    for (const [plot, seed] of [['downtown', 1], ['hillside_avenue', 1]]) {
        const { mission } = generateOperation({ plot, seed });
        const s = mission.store; Ground.setGroundStore(s);
        for (let y = 0; y < s.depth; y++) for (let x = 0; x < s.width; x++) for (const q of s.surfaces(x, y)) {
            if (q.headroom < 2 || /stair|slope/.test(s.material(x, y, q.z).key)) continue;
            const d = Ground.overlayHeightAt(x + 0.5, y + 0.5, q.z) - Ground.surfaceHeightAt(x + 0.5, y + 0.5, q.z);
            assert.ok(Math.abs(d) <= 0.02, `${plot} ${x},${y},${q.z} off by ${d}`);
        }
    }
});

test('every stair material used by skirmish maps is drawn solid', async () => {
    const { generateOperation, operationOptions } = await import('../../../../shared/mapgen/Generator.js');
    const { PLOT_FAMILIES, SKIRMISH_IDS } = await import('../../../../shared/mapgen/PlotCatalogue.js');
    const { STAIR_MATS } = await import('../../../../shared/mapgen/placement/Structures.js');
    const { SOLID_STAIRS } = await import('./KitView.js');
    for (const k of STAIR_MATS) assert.ok(SOLID_STAIRS.has(k), k);
    for (const plot of SKIRMISH_IDS.filter(p => PLOT_FAMILIES[p].districts)) {
        const { mission } = generateOperation({ ...operationOptions({ plot }), seed: 2 });
        for (const s of mission.visual.structures.filter(s => s.kind === 'stair')) assert.ok(SOLID_STAIRS.has(s.material), `${plot} ${s.material}`);
    }
});
