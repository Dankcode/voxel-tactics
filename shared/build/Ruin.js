import * as G from './Geometry.js';
import { BuildWorld } from './BuildWorld.js';

const CHUNKS = [[-0.3, -0.05, 0.32, 0.4, 0.66, 12], [0.08, 0.06, 0.4, 0.4, 0.92, -24], [0.36, -0.16, 0.24, 0.28, 0.5, 38], [-0.16, 0.32, 0.24, 0.16, 0.3, 60], [0.22, -0.36, 0.24, 0.14, 0.3, 20]];
export function rubblePart(x, y, h, yaw, building = null, level = 0) {
    const solids = CHUNKS.map(([u, v, a, b, top, turn], i) => {
        const ring = G.place(G.place([[-a, -b * 0.8], [a * 0.7, -b], [a, b * 0.6], [-a * 0.5, b]], { x: u, y: v, rot: turn }), { x, y, rot: yaw }).map(G.roundPt), c = G.place([[u, v]], { x, y, rot: yaw })[0], d = G.rotatePt([1, 0], (turn * 3 + i * 70 + yaw) * G.DEG);
        return G.solid(ring, h - 0.1, q => h + top * (0.86 + 0.32 * ((q[0] - c[0]) * d[0] + (q[1] - c[1]) * d[1])));
    });
    return { kind: 'post', prop: 'rubble', mat: 'drystone', look: 'slab', skin: null, ref: 'rubble', building, level, solids };
}
const noise = (id, k) => { const v = Math.sin(id * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

function missing(w, p) {
    const b = w.boxOf(p), z0 = Math.min(...p.solids.map(s => s.z0)); let n = 0;
    for (const u of [0.1, 0.5, 0.9]) for (const v of [0.1, 0.5, 0.9]) { const x = b[0] + (b[2] - b[0]) * u, y = b[1] + (b[3] - b[1]) * v; if (!w.bucket(x, y).some(({ p: q, s }) => q !== p && !q.broken && Math.abs(s.z1 - z0) < 0.45 && G.pointInRing(s.ring, x, y))) n++; }
    return n;
}
export function ruin(compiled, scars) {
    const w = new BuildWorld(compiled), first = w.parts.length;
    scars.forEach(({ x, y, h, r, building }, i) => {
        for (const p of w.parts) {
            if (p.broken || p.kind === 'ground' || p.kind === 'stair' || p.building !== building || p.kind === 'floor' && !p.roof && p.level === 0) continue;
            const b = w.boxOf(p), z0 = Math.min(...p.solids.map(s => s.z0)), z1 = Math.max(...p.solids.map(s => s.z1));
            const d = Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3]), 0.75 * Math.max(z0 - h, 0, h - z1));
            if (d < r * (0.72 + 0.42 * noise(p.id, i))) w.breakPart(p);
        }
    });
    const near = w.parts.filter(p => p.kind === 'prop' && p.model && scars.some(q => q.building === p.building));
    for (let round = 0, more = true; more && round < 3; round++) { w.settle(); more = false; for (const p of near) if (!p.broken && missing(w, p) > 1) { w.breakPart(p); more = true; } }
    const hit = w.parts.filter(p => p.broken && p.id < first && ['wall', 'floor', 'roof'].includes(p.kind)).map(p => {
        const b = w.boxOf(p), x = Math.floor((b[0] + b[2]) / 2), y = Math.floor((b[1] + b[3]) / 2), from = Math.min(...p.solids.map(s => s.z0)), s = w.surfaces(x, y).filter(q => q.z + 1 < from + 0.3).at(-1);
        return { x, y, from, to: (s?.z ?? w.datum) + 1, kind: p.kind };
    });
    w.leaveRubble(hit);
    w.parts.forEach((p, i) => { if (i < first) compiled.parts[i].broken = p.broken; else compiled.parts.push({ ...p, solids: p.solids.map(s => ({ ...s })) }); });
    compiled.structure = null; compiled.scars = scars;
    return compiled;
}
