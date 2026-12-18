// Builds shared/mapgen/placement/DecorFootprints.js from the kit pieces, so map generation
// can test decor against walls, cover and other decor with the sizes the renderer draws.
// Run: node tools/kit/decor-footprints.mjs   (or --check to fail when the table is stale)
import * as THREE from 'three';
import { readFileSync, writeFileSync } from 'node:fs';
import { PIECES } from '../../client/src/render/kit/KitPieces.js';

const out = {};
for (const [id, def] of Object.entries(PIECES).sort(([a], [b]) => a.localeCompare(b))) {
    let parts;
    try { parts = def.build(); } catch { continue; }
    if (!parts?.length) continue;
    const box = new THREE.Box3();
    for (const p of parts) { p.geometry.computeBoundingBox(); box.union(p.geometry.boundingBox); }
    const r = v => Math.round(v * 100) / 100;
    out[id] = [r(box.min.x), r(box.max.x), r(box.min.z), r(box.max.z), r(box.max.y)];
}
const body = Object.entries(out).map(([k, v]) => `    ${k}: [${v.join(', ')}]`).join(',\n');
const text = `export const DECOR_FOOTPRINTS = Object.freeze({\n${body}\n});\n`;
const file = new URL('../../shared/mapgen/placement/DecorFootprints.js', import.meta.url);
if (process.argv.includes('--check')) {
    const now = readFileSync(file, 'utf8');
    if (now !== text) { console.error('DecorFootprints.js is stale: run node tools/kit/decor-footprints.mjs'); process.exit(1); }
    console.log('decor footprints up to date');
} else {
    writeFileSync(file, text);
    console.log(`wrote ${Object.keys(out).length} footprints`);
}
