import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { VoxelStore } from '../../../../shared/voxel/VoxelStore.js';
import { MAT } from '../../../../shared/voxel/Materials.js';
import { destroyVoxel } from '../../../../shared/voxel/Destruction.js';
import { ensureMapSurface } from '../../../../shared/world/MapSurface.js';
import { roundRoadCorners } from '../../../../shared/voxel/DoubleTileCurves.js';
import { roadLotCells } from '../../../../shared/mapgen/ExteriorSolver.js';
import { generateOperation } from '../../../../shared/mapgen/Generator.js';
import { meshChunk } from '../ChunkMesher.js';
import { DamageDecals } from '../DamageDecals.js';
import { setGroundStore, surfaceHeightAt, overlayHeightAt } from '../Ground.js';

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
