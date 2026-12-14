import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { VoxelStore, CHUNK } from '../../../../shared/voxel/VoxelStore.js';
import { MAT } from '../../../../shared/voxel/Materials.js';
import { destroyVoxel } from '../../../../shared/voxel/Destruction.js';
import { ensureMapSurface } from '../../../../shared/world/MapSurface.js';
import { roundRoadCorners } from '../../../../shared/voxel/DoubleTileCurves.js';
import { roadLotCells } from '../../../../shared/mapgen/ExteriorSolver.js';
import { generateOperation } from '../../../../shared/mapgen/Generator.js';
import { meshChunk } from '../ChunkMesher.js';
import { DamageDecals } from '../DamageDecals.js';
import { setGroundStore, surfaceHeightAt, overlayHeightAt } from '../Ground.js';
import { buildAllPieces } from './KitPieces.js';
import { SLOTS } from './KitLibrary.js';
import { KitView } from './KitView.js';

function hasAnyJsComment(src) {
    let i = 0, canRegex = true;
    const n = src.length, tpl = [];
    const REGEX_KW = new Set(['return', 'throw', 'case', 'typeof', 'void', 'delete', 'in', 'instanceof', 'of', 'new', 'await', 'yield', 'else', 'do']);
    const REGEX_P = new Set(['(', '[', '{', ',', ';', ':', '?', '~', '!', '&', '|', '^', '=', '<', '>', '+', '-', '*', '%']);
    while (i < n) {
        if (tpl.length && tpl[tpl.length - 1].inText) {
            const c = src[i];
            if (c === '\\') { i += 2; continue; }
            if (c === '`') { i++; tpl.pop(); canRegex = false; continue; }
            if (c === '$' && src[i + 1] === '{') { i += 2; tpl[tpl.length - 1].inText = false; tpl[tpl.length - 1].depth = 1; canRegex = true; continue; }
            i++; continue;
        }
        const c = src[i];
        if (c === ' ' || c === '\t' || c === '\n' || c === '\r') { i++; continue; }
        if (c === '/' && (src[i + 1] === '/' || src[i + 1] === '*')) return true;
        if (c === '/' && canRegex) {
            let j = i + 1, cls = false;
            while (j < n) {
                if (src[j] === '\\') { j += 2; continue; }
                if (src[j] === '[') cls = true;
                else if (src[j] === ']' && cls) cls = false;
                else if (src[j] === '/' && !cls) { j++; break; }
                else if (src[j] === '\n' || src[j] === '\r') break;
                j++;
            }
            while (j < n && /[a-z]/i.test(src[j])) j++;
            i = j; canRegex = false; continue;
        }
        if (c === '\'' || c === '"') {
            let j = i + 1;
            while (j < n) { if (src[j] === '\\') { j += 2; continue; } if (src[j] === c) { j++; break; } j++; }
            i = j; canRegex = false; continue;
        }
        if (c === '`') { i++; tpl.push({ inText: true, depth: 0 }); continue; }
        if (/[A-Za-z_$]/.test(c)) {
            let j = i + 1; while (j < n && /[A-Za-z0-9_$]/.test(src[j])) j++;
            canRegex = REGEX_KW.has(src.slice(i, j)); i = j; continue;
        }
        if (/[0-9]/.test(c)) {
            let j = i + 1; while (j < n && /[0-9A-Za-z_.]/.test(src[j])) j++;
            i = j; canRegex = false; continue;
        }
        if (c === '{') { if (tpl.length && !tpl[tpl.length - 1].inText) tpl[tpl.length - 1].depth++; i++; canRegex = true; continue; }
        if (c === '}') { if (tpl.length && !tpl[tpl.length - 1].inText && --tpl[tpl.length - 1].depth === 0) tpl[tpl.length - 1].inText = true; i++; canRegex = false; continue; }
        if ((c === '+' && src[i + 1] === '+') || (c === '-' && src[i + 1] === '-')) { i += 2; canRegex = false; continue; }
        if (c === '=' && src[i + 1] === '>') { i += 2; canRegex = true; continue; }
        i++;
        if (c === ')' || c === ']') canRegex = false;
        else if (REGEX_P.has(c) || c === '/') canRegex = true;
    }
    return false;
}

function hasCssComment(src) {
    for (let i = 0; i < src.length; i++) {
        const c = src[i];
        if (c === '\'' || c === '"') {
            const q = c; i++;
            while (i < src.length) { if (src[i] === '\\') { i += 2; continue; } if (src[i] === q) break; i++; }
            continue;
        }
        if (c === '/' && src[i + 1] === '*') return true;
    }
    return false;
}

test('MapSurface keeps ground crisp and flat on voxel planes while driving Ground heights', () => {
    const { mission: m } = generateOperation({ plot: 'hillside_avenue', seed: 1 });
    const surface = ensureMapSurface(m.store);
    assert.ok(surface, 'MapSurface built');
    for (let y = 1; y < m.store.depth - 1; y++) {
        for (let x = 1; x < m.store.width - 1; x++) {
            const gz = surface.groundZ[x + y * m.store.width];
            if (gz < 1) continue;
            assert.equal(surface.isTerrainCell(x, y, gz), false, 'flat block ground disables wavy terrain contouring');
            assert.deepEqual(surface.cornerNormal(x, y, gz), [0, 0, 1]);
            assert.equal(surface.cornerHeight(x, y, gz, 0), gz + 1);
        }
    }
    setGroundStore(m.store);
    const gz10 = surface.groundZ[10 + 10 * m.store.width];
    const hCenter = surfaceHeightAt(10.5, 10.5, gz10);
    const oCenter = overlayHeightAt(10.5, 10.5, gz10);
    assert.ok(Number.isFinite(hCenter) && Number.isFinite(oCenter));
    setGroundStore(null);
});

test('destroying a ground tile or building floor slab creates 3D rounded hole spandrels and drop-aligned decals', () => {
    const s = new VoxelStore(16, 16, 10);
    s.fill(0, 0, 0, 15, 15, 0, 'bedrock');
    s.fill(0, 0, 1, 15, 15, 1, 'asphalt');
    destroyVoxel(s, 7, 7, 1);
    const parts = meshChunk(s, 0, 0, 0);
    const asphalt = parts.find(p => p.key === 'asphalt');
    const soil = parts.find(p => p.key === 'soil');
    assert.ok(asphalt && soil, 'craters emit surface spandrels and crater funnel walls');
    let holeVerts = 0;
    for (const buf of [asphalt, soil]) {
        for (let i = 0; i < buf.positions.length; i += 3) {
            const vx = buf.positions[i], vz = buf.positions[i + 2];
            if (vx > 7.02 && vx < 7.98 && vz > 7.02 && vz < 7.98) holeVerts++;
        }
    }
    assert.ok(holeVerts >= 16, `expected rounded 3D hole vertices inside breached cell (got ${holeVerts})`);

    const decals = new DamageDecals().collect(s, 0, 0, 0).filter(d => d.kind === 'breach');
    assert.equal(decals.length, 4);
    assert.ok(decals.every(d => Math.abs(d.matrix.elements[13] - (2 - 0.13 + 0.012)) < 1e-4), 'asphalt breach decals align to recessed surface');

    const bStore = new VoxelStore(16, 16, 10);
    bStore.fill(0, 0, 0, 15, 15, 0, 'concrete');
    bStore.fill(4, 4, 4, 10, 10, 4, 'oak_floor');
    bStore.fill(4, 4, 1, 10, 4, 3, 'brick');
    destroyVoxel(bStore, 7, 7, 4);
    const slabParts = meshChunk(bStore, 0, 0, 0);
    const oak = slabParts.find(p => p.key === 'oak_floor');
    assert.ok(oak, 'upper slab breached cell produces oak_floor spandrel geometry');
    let slabHoleVerts = 0;
    for (let i = 0; i < oak.positions.length; i += 3) {
        const vx = oak.positions[i], vz = oak.positions[i + 2];
        if (vx > 7.02 && vx < 7.98 && vz > 7.02 && vz < 7.98) slabHoleVerts++;
    }
    assert.ok(slabHoleVerts >= 16, `expected rounded upper-slab hole vertices (got ${slabHoleVerts})`);
});

test('dead-end road lots stay straight rectangular carriageways while roundRoadCorners remains available for authored fixtures', () => {
    const dead = roadLotCells({ n: false, e: false, s: false, w: true });
    const at = (cx, cy) => dead.find(c => c.cx === cx && c.cy === cy)?.mat;
    assert.equal(at(1, 1), 'concrete');
    assert.equal(at(6, 1), 'concrete');
    assert.equal(at(3, 1), 'concrete', 'straight sidewalk flank stays concrete');
    assert.equal(at(1, 3), 'asphalt', 'straight west carriageway stays asphalt');
    assert.equal(at(5, 3), 'asphalt', 'terminus stays crisp carriageway block');
    assert.equal(at(6, 3), 'concrete', 'terminus end sidewalk stays concrete');

    const s = new VoxelStore(24, 24, 10);
    s.datum = 2;
    s.fill(0, 0, 0, 23, 23, 2, 'concrete');
    for (let x = 0; x < 12; x++) for (let y = 4; y < 8; y++) s.set(x, y, 2, MAT.asphalt);
    for (let y = 0; y < 12; y++) for (let x = 4; x < 8; x++) s.set(x, y, 2, MAT.asphalt);
    s.fill(12, 12, 0, 23, 23, 5, 'concrete');
    for (let x = 12; x < 24; x++) for (let y = 16; y < 20; y++) s.set(x, y, 5, MAT.asphalt);
    for (let y = 12; y < 24; y++) for (let x = 16; x < 20; x++) s.set(x, y, 5, MAT.asphalt);
    const rounded = roundRoadCorners(s, { allLevels: true });
    assert.ok(rounded >= 5, `expected multi-elevation road corner rounding (${rounded})`);
});

test('entire runtime codebase contains zero code comments', () => {
    const root = path.resolve(new URL('../../../../', import.meta.url).pathname);
    const walk = (dir, exts) => {
        const out = [];
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
            const p = path.join(dir, e.name);
            if (e.isDirectory()) out.push(...walk(p, exts));
            else if (exts.some(ext => e.name.endsWith(ext))) out.push(p);
        }
        return out;
    };
    const offenders = [];
    for (const file of [
        ...walk(path.join(root, 'client/src'), ['.js', '.css']),
        ...walk(path.join(root, 'shared'), ['.js']),
        ...walk(path.join(root, 'server/src'), ['.js'])
    ]) {
        const src = fs.readFileSync(file, 'utf8');
        const bad = file.endsWith('.css') ? hasCssComment(src) : hasAnyJsComment(src);
        if (bad) offenders.push(path.relative(root, file));
    }
    assert.deepEqual(offenders, [], `files still containing comments: ${offenders.join(', ')}`);
});

test('actionbar slotname tooltip is decoupled from bar width so hover cannot shift skill slots', () => {
    const root = path.resolve(new URL('../../../../', import.meta.url).pathname);
    const css = fs.readFileSync(path.join(root, 'client/src/styles/game.css'), 'utf8');
    const match = [...css.matchAll(/\.actionbar\s+\.slotname\s*\{([^}]*)\}/g)].at(-1);
    assert.ok(match, 'final .actionbar .slotname CSS rule present');
    const rule = match[1];
    assert.match(rule, /position:\s*absolute/, 'slotname must be absolutely positioned above the bar');
    assert.match(rule, /pointer-events:\s*none/, 'slotname must ignore pointer events');
    assert.match(rule, /white-space:\s*normal/, 'slotname wraps cleanly across lines');
});

test('roof and upper floor slabs stop under-wall geometry cleanly without seeping through roof floors', () => {
    const pieces = buildAllPieces();
    const geomId = new Map();
    for (const [id, parts] of pieces) for (const part of parts) geomId.set(part.geometry, id);
    const mat = new THREE.MeshBasicMaterial();

    const s = new VoxelStore(16, 16, 10);
    for (let y = 4; y <= 10; y++) for (let x = 4; x <= 10; x++) {
        s.set(x, y, 1, MAT.oak_floor);
        const perim = x === 4 || x === 10 || y === 4 || y === 10;
        if (perim) { s.set(x, y, 2, MAT.brick); s.set(x, y, 3, MAT.brick); s.set(x, y, 5, MAT.brick); }
        else if (x === 7) { s.set(x, y, 2, MAT.plaster); s.set(x, y, 3, MAT.plaster); }
        s.set(x, y, 4, MAT.concrete);
    }
    const kitMock = { piece: id => pieces.get(id.replace(/@sharp$/, '')) || [], material: () => mat };
    const kv = new KitView(kitMock, []);
    const meshes = kv.buildChunk(s, 0, 0, 0, {});
    const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), pScale = new THREE.Vector3(), pPos = new THREE.Vector3(), pQuat = new THREE.Quaternion();
    let partitionSlabCount = 0;
    for (const mesh of meshes) {
        if (!mesh.isInstancedMesh) continue;
        const pid = geomId.get(mesh.geometry) || '';
        mesh.geometry.computeBoundingBox();
        const bb = mesh.geometry.boundingBox;
        for (let i = 0; i < mesh.count; i++) {
            mesh.getMatrixAt(i, m4);
            m4.decompose(pPos, pQuat, pScale);
            if (Math.abs(pPos.y - 4) < 0.15) {
                assert.equal(pid.includes('_cap_'), false, `roof slab at z=4 must not emit cap piece (${pid})`);
                if (Math.floor(pPos.x) === 7 && Math.floor(pPos.z) >= 5 && Math.floor(pPos.z) <= 9) {
                    partitionSlabCount++;
                    const worldMaxY = v.set(0, bb.max.y, 0).applyMatrix4(m4).y;
                    assert.ok(worldMaxY <= 4.801, `interior partition wall under roof slab must stop below 4.80, got ${worldMaxY}`);
                }
            }
        }
    }
    assert.ok(partitionSlabCount >= 5, 'verified all interior partition cells beneath roof slab');

    const { mission: oldQ } = generateOperation({ plot: 'old_quarter', seed: 1 });
    const pitched = oldQ.buildings.filter(b => b.roof === 'pitched');
    assert.ok(pitched.length >= 1, 'old_quarter includes pitched-roof buildings');
    for (const b of pitched) {
        for (let y = b.y0; y < b.y0 + b.d; y++) for (let x = b.x0; x < b.x0 + b.w; x++) {
            if (x === b.x0 || y === b.y0 || x === b.x0 + b.w - 1 || y === b.y0 + b.d - 1) {
                assert.notEqual(oldQ.store.get(x, y, b.top + 1), MAT[b.wall], `pitched building ${b.id} must not emit parapet wall at top+1`);
            }
        }
    }
    const pb = pitched[0];
    const kvPitched = new KitView(kitMock, []);
    for (let cy = Math.floor(pb.y0 / CHUNK); cy <= Math.floor((pb.y0 + pb.d - 1) / CHUNK); cy++) {
        for (let cx = Math.floor(pb.x0 / CHUNK); cx <= Math.floor((pb.x0 + pb.w - 1) / CHUNK); cx++) {
            for (const mesh of kvPitched.buildChunk(oldQ.store, cx, cy, Math.floor(pb.top / CHUNK), {})) {
                if (!mesh.isInstancedMesh) continue;
                const pid = geomId.get(mesh.geometry) || '';
                if (pid !== 'wall_core' && pid !== 'wall_arm') continue;
                for (let i = 0; i < mesh.count; i++) {
                    mesh.getMatrixAt(i, m4);
                    m4.decompose(pPos, pQuat, pScale);
                    if (Math.abs(pPos.y - pb.top) < 0.15) {
                        assert.ok(pScale.y <= 0.35, `pitched eave wall at z=${pb.top} must clamp sy <= 0.35, got ${pScale.y}`);
                    }
                }
            }
        }
    }
});

test('exterior cladding differs from room interior drywall liners and room floor materials vary cleanly', () => {
    assert.ok(SLOTS.interior_wall && SLOTS.interior_trim, 'KitLibrary registers interior drywall and trim slots');
    const pieces = buildAllPieces();
    const geomId = new Map();
    for (const [id, parts] of pieces) for (const part of parts) geomId.set(part.geometry, id);
    const mat = new THREE.MeshBasicMaterial();

    const s = new VoxelStore(16, 16, 8);
    for (let y = 4; y <= 8; y++) for (let x = 4; x <= 8; x++) {
        s.set(x, y, 1, MAT.oak_floor);
        if (x === 4 || x === 8 || y === 4 || y === 8) {
            s.set(x, y, 2, MAT.brick); s.set(x, y, 3, MAT.brick);
        } else {
            s.rooms[s.index(x, y, 2)] = 1; s.rooms[s.index(x, y, 3)] = 1;
        }
    }
    const kitMock = { piece: id => pieces.get(id.replace(/@sharp$/, '')) || [], material: () => mat };
    const kv = new KitView(kitMock, []);
    const meshes = kv.buildChunk(s, 0, 0, 0, {});
    const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), center = new THREE.Vector3();
    let linerCount = 0;
    for (const mesh of meshes) {
        if (!mesh.isInstancedMesh) continue;
        const pid = geomId.get(mesh.geometry) || '';
        if (!pid.startsWith('interior_liner_core')) continue;
        for (let i = 0; i < mesh.count; i++) {
            mesh.getMatrixAt(i, m4);
            center.set(0, 0, 0).applyMatrix4(m4);
            v.set(0, 0, 0.212).applyMatrix4(m4);
            const distCenter = Math.hypot(center.x - 6.5, center.z - 6.5);
            const distLiner = Math.hypot(v.x - 6.5, v.z - 6.5);
            assert.ok(distLiner < distCenter, `interior liner at (${center.x.toFixed(2)},${center.z.toFixed(2)}) must face inward toward room`);
            linerCount++;
        }
    }
    assert.ok(linerCount >= 12, `expected interior liners on all room-facing perimeter walls (got ${linerCount})`);

    const { mission: m, layout } = generateOperation({ plot: 'downtown', seed: 1 });
    for (const b of layout.buildings) {
        for (const [wx, wy] of b.floors[0].walls) {
            const id = m.store.get(b.x0 + wx, b.y0 + wy, b.baseZ + 1);
            if (id !== MAT.air && id !== MAT.door && id !== MAT.door_locked && id !== MAT.door_open) {
                assert.equal(id, MAT.plaster, `interior partition in ${b.id} uses plaster rather than exterior ${b.wall}`);
            }
        }
    }
    const floorKeys = new Set();
    for (const r of m.rooms) for (const [rx, ry] of r.cells) {
        const k = m.store.material(rx, ry, r.floorZ).key;
        if (['oak_floor', 'carpet', 'ceramic', 'tile_dark', 'stone_floor'].includes(k)) floorKeys.add(k);
    }
    assert.ok(floorKeys.size >= 2, `expected varied interior floor materials across downtown rooms (got ${[...floorKeys].join(', ')})`);
});

test('InteriorPlanSolver produces pure rectangular room layouts without 1-tile corners across biomes', () => {
    for (const plot of ['downtown', 'industrial', 'suburb']) {
        const { layout } = generateOperation({ plot, seed: 1 });
        for (const b of layout.buildings) {
            for (const f of b.floors) {
                for (const r of f.rooms) {
                    const xs = r.cells.map(c => c[0]), ys = r.cells.map(c => c[1]);
                    const expected = (Math.max(...xs) - Math.min(...xs) + 1) * (Math.max(...ys) - Math.min(...ys) + 1);
                    assert.equal(r.cells.length, expected, `${plot} ${b.id} floor ${f.floor} room ${r.id} must be rectangular`);
                }
            }
        }
    }
});

test('floor edges meet curved walls without a square lip in any orientation', () => {
    for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
        const s = new VoxelStore(8, 8, 8);
        for (const [x, y] of [[3, 3], [3 + dx, 3], [3, 3 + dy]]) {
            s.set(x, y, 3, MAT.brick);
            s.set(x, y, 5, MAT.brick);
        }
        s.set(3, 3, 4, MAT.concrete);
        const slab = meshChunk(s, 0, 0, 0).find(p => p.key === 'concrete');
        const cx = dx > 0 ? 4 : 3, cy = dy > 0 ? 4 : 3;
        assert.ok(slab.positions.length > 72);
        assert.ok(slab.normals.every(Number.isFinite));
        for (let i = 0; i < slab.positions.length; i += 3) {
            assert.ok(Math.hypot(slab.positions[i] - cx, slab.positions[i + 2] - cy) <= 0.7);
        }
    }
});
