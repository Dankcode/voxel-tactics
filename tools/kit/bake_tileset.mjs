#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAllPieces, PIECES, WALL_T } from '../../client/src/render/kit/KitPieces.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'client', 'public', 'assets', 'kit');
const TRI_BUDGET = 1200;

import { writeGlb } from './write_glb.mjs';

const pieces = buildAllPieces();
const manifest = { version: 'tileset-v1', generated: new Date().toISOString().slice(0, 10), cell: { size: 1, height: 1, wallThickness: WALL_T }, source: 'tools/kit/bake_tileset.mjs (procedural placeholders)', pieces: {} };
let total = 0;
for (const [id, parts] of pieces) {
    let tris = 0; const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const { geometry } of parts) {
        tris += (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
        geometry.computeBoundingBox();
        const b = geometry.boundingBox;
        min[0] = Math.min(min[0], b.min.x); min[1] = Math.min(min[1], b.min.y); min[2] = Math.min(min[2], b.min.z);
        max[0] = Math.max(max[0], b.max.x); max[1] = Math.max(max[1], b.max.y); max[2] = Math.max(max[2], b.max.z);
    }
    if (tris > TRI_BUDGET) throw new Error(`${id}: ${tris} triangles > budget ${TRI_BUDGET}`);
    total += tris;
    const base = id.split('#')[0];
    manifest.pieces[id] = { slots: parts.map(p => p.slot), tris, bounds: [min.map(v => +v.toFixed(3)), max.map(v => +v.toFixed(3))], ...PIECES[base].meta };
}
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'tileset.glb'), writeGlb(pieces));
fs.writeFileSync(path.join(OUT, 'tileset.json'), JSON.stringify(manifest, null, 1));
console.log(`tile set: ${pieces.size} pieces, ${total} triangles → ${path.relative(ROOT, OUT)}/tileset.glb`);
