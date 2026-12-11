import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { zoneBorderMesh } from '../Overlays.js';

function quads(mesh) {
    const p = mesh.geometry.attributes.position.array, out = [];
    for (let i = 0; i < p.length; i += 12) {
        const xs = [p[i], p[i + 3], p[i + 6], p[i + 9]], zs = [p[i + 2], p[i + 5], p[i + 8], p[i + 11]];
        out.push([Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]);
    }
    return out;
}

test('movement zone outline is one connected band with no gaps or doubled corners', () => {
    const cells = [[0, 1], [1, 1], [1, 0], [2, 1], [2, 2]];
    const nodes = new Map(), zones = new Map();
    for (const [x, y] of cells) { const k = `${x},${y},1`; nodes.set(k, { x, y, z: 1 }); zones.set(k, 'blue'); }
    const mesh = zoneBorderMesh(nodes, zones, 'blue', new THREE.MeshBasicMaterial());
    const q = quads(mesh), w = 0.07, inside = (x, z) => cells.some(([cx, cy]) => x > cx && x < cx + 1 && z > cy && z < cy + 1);
    const hits = (x, z) => q.filter(([a, b, c, d]) => x > a && x < c && z > b && z < d).length;
    let samples = 0;
    for (let x = -0.5; x <= 3.5; x += 0.013) for (let z = -0.5; z <= 3.5; z += 0.013) {
        if (!inside(x, z)) { assert.equal(hits(x, z), 0, `outline stays inside the zone at ${x.toFixed(2)},${z.toFixed(2)}`); continue; }
        const edge = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]].some(([dx, dy]) => !inside(x + dx * w * 0.5, z + dy * w * 0.5));
        const h = hits(x, z);
        assert.ok(h <= 1, `no doubled patch at ${x.toFixed(2)},${z.toFixed(2)}`);
        if (edge) { assert.equal(h, 1, `outline covers the zone edge at ${x.toFixed(2)},${z.toFixed(2)}`); samples++; }
    }
    assert.ok(samples > 100);
});
