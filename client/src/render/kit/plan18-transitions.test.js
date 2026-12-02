// PLAN-18: calmer transitions (no flashing banners) and rounded destruction (breach fillets, softer walls and terrain).
import test from 'node:test';
import assert from 'node:assert/strict';
import { VoxelStore } from '../../../../shared/voxel/VoxelStore.js';
import { MAT } from '../../../../shared/voxel/Materials.js';
import { destroyVoxel } from '../../../../shared/voxel/Destruction.js';
import { wallFootprint } from '../../../../shared/voxel/ConnectedShapes.js';
import { DamageDecals, breachTexture, frayTexture } from '../DamageDecals.js';
import { squareWallRenderFootprint, SQUARE_WALL_SOFTEN } from './ConnectedPieces.js';
import { DEFAULT_BEVEL, MAX_BEVEL } from '../ChunkMesher.js';
import { Hud, BANNER_HOLD_MS } from '../../ui/Hud.js';

const room = () => { const s = new VoxelStore(16, 16, 8); s.fill(0, 0, 0, 15, 15, 0, 'concrete'); return s; };

test('a hole punched through a wall gets breach fillets in its corners on both faces', () => {
    const s = room(), d = new DamageDecals();
    for (let x = 3; x <= 9; x++) for (let z = 1; z <= 4; z++) s.set(x, 5, z, MAT.concrete_wall);
    destroyVoxel(s, 6, 5, 2);
    const breaches = d.collect(s, 0, 0, 0).filter(x => x.kind === 'breach');
    assert.equal(breaches.length, 8, 'four corners × two faces');
    const ys = new Set(breaches.map(b => Math.round(b.matrix.elements[14] * 100) / 100));
    assert.equal(ys.size, 2, 'one plane on each side of the wall');
    for (const b of breaches) {
        const px = b.matrix.elements[12], py = b.matrix.elements[13];
        assert.ok(px > 6 && px < 7 && py > 2 && py < 3, 'fillets sit inside the opening');
    }
});

test('a taller opening rounds only its outer corners, never the middle of the gap', () => {
    const s = room(), d = new DamageDecals();
    for (let x = 3; x <= 9; x++) for (let z = 1; z <= 5; z++) s.set(x, 5, z, MAT.brick);
    destroyVoxel(s, 6, 5, 2); destroyVoxel(s, 6, 5, 3);
    const breaches = d.collect(s, 0, 0, 0).filter(x => x.kind === 'breach');
    assert.equal(breaches.length, 8, 'two corners at the top, two at the bottom, both faces');
    assert.ok(breaches.every(b => Math.abs(b.matrix.elements[13] - 3) > 0.2), 'nothing floats across the seam between the two cells');
    // An interior floor running up to the wall must not put floor fillets across the opening.
    s.fill(3, 6, 2, 9, 9, 2, 'oak_floor'); s.fill(3, 1, 2, 9, 4, 2, 'oak_floor');
    const again = d.collect(s, 0, 0, 0).filter(x => x.kind === 'breach');
    assert.ok(again.every(b => Math.abs(b.matrix.elements[9]) < 0.5), 'only wall-plane fillets');
});

test('a crater in the ground rounds its rim from above, and the cut hides it', () => {
    const s = room(), d = new DamageDecals();
    s.fill(0, 0, 1, 15, 15, 1, 'soil');
    destroyVoxel(s, 7, 7, 1);
    const top = d.collect(s, 0, 0, 0).filter(x => x.kind === 'breach');
    assert.equal(top.length, 4);
    assert.ok(top.every(b => Math.abs(b.matrix.elements[13] - 2.012) < 1e-6), 'on the ground surface');
    assert.equal(d.collect(s, 0, 0, 0, { cutZ: 1 }).filter(x => x.kind === 'breach').length, 0);
});

test('breach and fray textures are round, not square', () => {
    const t = breachTexture(), n = t.image.width, a = (x, y) => t.image.data[(y * n + x) * 4 + 3];
    assert.ok(a(2, 2) > 150, 'the corner is filled');
    assert.equal(a(n - 3, n - 3), 0, 'the middle of the opening is clear');
    assert.equal(a(Math.round(n * 0.8), Math.round(n * 0.3)), 0, 'the arc curves away from the corner (round, not a square notch)');
    assert.equal(a(Math.round(n * 0.3), Math.round(n * 0.8)), 0);
    assert.ok(a(Math.round(n * 0.25), Math.round(n * 0.25)) > 150, 'the corner fill reaches well in along the diagonal');
    const f = frayTexture(), fa = (x, y) => f.image.data[(y * n + x) * 4 + 3];
    const edge = Array.from({ length: n }, (_, y) => { let x = 0; while (x < n && fa(x, y) < 200) x++; return x; });
    assert.ok(Math.max(...edge) - Math.min(...edge) > n * 0.1, 'the broken edge bites in by different depths');
});

test('square walls render with rounded ends and corners but straight runs; cover keeps the straight footprint', () => {
    const offGrid = poly => poly.some(([x, y]) => ![0, 0.3, 0.7, 1].some(v => Math.abs(x - v) < 1e-6) || ![0, 0.3, 0.7, 1].some(v => Math.abs(y - v) < 1e-6));
    assert.equal(offGrid(squareWallRenderFootprint(5)), false, 'a straight run is unchanged');
    assert.ok(offGrid(squareWallRenderFootprint(3)), 'an L corner is rounded');
    assert.ok(offGrid(squareWallRenderFootprint(1)), 'a free end (door jamb, blast hole) is rounded');
    assert.equal(offGrid(wallFootprint(3, false)), false, 'collision stays square');
    assert.ok(SQUARE_WALL_SOFTEN > 0 && SQUARE_WALL_SOFTEN <= 0.12);
    assert.ok(DEFAULT_BEVEL >= 0.06 && MAX_BEVEL >= DEFAULT_BEVEL);
});

function fakeBanner() {
    let cls = 'banner';
    const b1 = { textContent: '' }, b2 = { textContent: '' }, shows = [];
    const el = {
        get className() { return cls; },
        set className(v) { if (/\bshow\b/.test(v) && !/\bshow\b/.test(cls)) shows.push(b1.textContent); cls = v; },
        classList: { contains: c => cls.split(/\s+/).includes(c) },
        querySelector: q => (q === '.b1' ? b1 : b2)
    };
    return { el, shows, b1 };
}

test('repeated contact banners extend the one on screen instead of blinking', async () => {
    const { el, shows } = fakeBanner(), hud = { el: () => el };
    for (let i = 0; i < 4; i++) Hud.prototype.banner.call(hud, 'ENEMY CONTACT', 'SCATTERING TO COVER', 'enemy');
    assert.equal(shows.length, 1, 'shown once while it is up');
    await new Promise(r => setTimeout(r, BANNER_HOLD_MS + 40));
    assert.ok(!el.classList.contains('show'));
    Hud.prototype.banner.call(hud, 'ENEMY CONTACT', 'SCATTERING TO COVER', 'enemy');
    assert.equal(shows.length, 1, 'an identical banner right after it faded is not replayed');
    Hud.prototype.banner.call(hud, 'ROUND 2', 'SQUAD PHASE', 'player');
    assert.equal(shows.length, 2, 'a different banner still shows');
    clearTimeout(hud.bannerTimer);
});
