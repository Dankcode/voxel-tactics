import * as THREE from 'three';
import { overlayHeightAt } from '../render/Ground.js';
import { squareCover } from '../../../shared/battle/SquareInfo.js';
import { HIGH_GROUND } from '../../../shared/battle/Elevation.js';

const NEAR = 1.15, HOVER = 0.05, EDGE = 0.026, FADE = 1.35, SPLIT = 5;
const TONES = { blue: { level: [0x46c8ff, 0.045], high: [0xa8fff0, 0.13], low: [0x3f74ff, 0.06] }, yellow: { level: [0xffc845, 0.03], high: [0xfff0b0, 0.1], low: [0xe08a2a, 0.045] } };
const tone = Object.fromEntries(Object.entries(TONES).map(([z, t]) => [z, Object.fromEntries(Object.entries(t).map(([k, [c, a]]) => [k, { c: new THREE.Color(c), a }]))]));
const WHITE = new THREE.Color(0xffffff), BARS = [['n', (a, b) => [a, 0.07, b, 0.115]], ['s', (a, b) => [a, 0.885, b, 0.93]], ['w', (a, b) => [0.07, a, 0.115, b]], ['e', (a, b) => [0.885, a, 0.93, b]]];
export const bandOf = (z, from) => (from == null ? 'level' : z - from >= HIGH_GROUND ? 'high' : from - z >= HIGH_GROUND ? 'low' : 'level');

const GLOW = { blue: 0.36, yellow: 0.28 };

export function squareZone(nodes, zones, { from = null, ghost = false, store = null, taken = [] } = {}) {
    const pos = [], col = [], idx = [], columns = new Map(), cells = [];
    for (const [k, zone] of zones) { const n = zone && nodes.get(k); if (!n) continue; const e = { n, zone }; cells.push(e); const c = `${n.x},${n.y}`; if (!columns.has(c)) columns.set(c, []); columns.get(c).push(e); }
    const beside = (n, dx, dy) => columns.get(`${n.x + dx},${n.y + dy}`)?.find(e => Math.abs(e.n.z - n.z) <= NEAR);
    const joinedTo = (zone, e) => !!e && !(zone === 'blue' && e.zone !== 'blue');
    const held = new Map(taken.map(t => [`${t.x},${t.y}`, t.z])), stood = (n, dx, dy) => { const z = held.get(`${n.x + dx},${n.y + dy}`); return z !== undefined && Math.abs(z - n.z) <= NEAR; };
    const rims = new Map(); let clear = true;
    for (const { n, zone } of cells) {
        const open = [[0, -1, [0, 0, 1, 0]], [0, 1, [0, 1, 1, 1]], [-1, 0, [0, 0, 0, 1]], [1, 0, [1, 0, 1, 1]]].filter(([dx, dy]) => !joinedTo(zone, beside(n, dx, dy)) && !stood(n, dx, dy)).map(q => q[2].map((v, i) => v + (i % 2 ? n.y : n.x)));
        if (open.length) { rims.set(n, open); clear = false; }
    }
    const rimNear = (n, zone) => {
        const out = []; if (clear) return out;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const e = dx || dy ? columns.get(`${n.x + dx},${n.y + dy}`)?.find(e => e.zone === zone && Math.abs(e.n.z - n.z) <= NEAR * 2) : { n }; const r = e && rims.get(e.n); if (r) out.push(...r); }
        return out;
    };
    const gapTo = ([x0, y0, x1, y1], x, y) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));
    for (const { n, zone } of cells) {
        const band = bandOf(n.z, from), { c, a } = tone[zone][band], k = ghost ? 0.5 : 1;
        const hs = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => { const h = overlayHeightAt(n.x + 0.01 + u * 0.98, n.y + 0.01 + v * 0.98, n.z); return Math.abs(h - n.z - 1) > 0.75 ? n.z + 1 : h; });
        const at = (u, v) => { return [n.x + u, (hs[0] * (1 - u) + hs[1] * u) * (1 - v) + (hs[3] * (1 - u) + hs[2] * u) * v + HOVER, n.y + v]; };
        const shape = (pts, alpha) => { const b = pos.length / 3; for (const [u, v] of pts) { pos.push(...at(u, v)); col.push(c.r, c.g, c.b, Math.min(1, alpha * k)); } for (let i = 1; i < pts.length - 1; i++) idx.push(b, b + i + 1, b + i); };
        const near = rimNear(n, zone), glow = near.length ? (u, v) => { const x = n.x + u, y = n.y + v; let d = FADE; for (const r of near) d = Math.min(d, gapTo(r, x, y)); return a + GLOW[zone] * Math.pow(1 - d / FADE, 2.2); } : null;
        if (!glow) shape([[0, 0], [1, 0], [1, 1], [0, 1]], a);
        else {
            const b = pos.length / 3, w = SPLIT + 1;
            for (let j = 0; j <= SPLIT; j++) for (let i = 0; i <= SPLIT; i++) { const u = i / SPLIT, v = j / SPLIT; pos.push(...at(u, v)); col.push(c.r, c.g, c.b, Math.min(1, glow(u, v) * k)); }
            for (let j = 0; j < SPLIT; j++) for (let i = 0; i < SPLIT; i++) { const q = b + j * w + i; idx.push(q, q + w, q + 1, q + 1, q + w, q + w + 1); }
        }
        const joined = e => joinedTo(zone, e);
        const N = joined(beside(n, 0, -1)) || stood(n, 0, -1), S = joined(beside(n, 0, 1)) || stood(n, 0, 1), W = joined(beside(n, -1, 0)) || stood(n, -1, 0), E = joined(beside(n, 1, 0)) || stood(n, 1, 0);
        const strip = (u0, v0, u1, v1, alpha) => shape([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], alpha);
        if (!N) strip(0, 0, 1, EDGE, 0.9);
        if (!S) strip(0, 1 - EDGE, 1, 1, 0.9);
        if (!W) strip(0, N ? 0 : EDGE, EDGE, S ? 1 : 1 - EDGE, 0.9);
        if (!E) strip(1 - EDGE, N ? 0 : EDGE, 1, S ? 1 : 1 - EDGE, 0.9);
        for (const [near, side, dx, dy] of [[N, W, -1, -1], [N, E, 1, -1], [S, W, -1, 1], [S, E, 1, 1]]) if (near && side && !joined(beside(n, dx, dy)) && !stood(n, dx, dy)) strip(dx < 0 ? 0 : 1 - EDGE, dy < 0 ? 0 : 1 - EDGE, dx < 0 ? EDGE : 1, dy < 0 ? EDGE : 1, 0.9);
        if (store && !ghost) {
            const cover = squareCover(store, n), white = c.clone().lerp(WHITE, 0.75), bar = (u0, v0, u1, v1) => { const b = pos.length / 3; for (const [u, v] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) { pos.push(...at(u, v)); pos[pos.length - 2] += 0.012; col.push(white.r, white.g, white.b, 0.8); } idx.push(b, b + 2, b + 1, b, b + 3, b + 2); };
            for (const [side, place] of BARS) { if (cover[side] === 2) bar(...place(0.14, 0.86)); else if (cover[side] === 1) { bar(...place(0.14, 0.36)); bar(...place(0.64, 0.86)); } }
        }
        if (band === 'high' && !ghost) shape([[0.5, 0.42], [0.59, 0.57], [0.41, 0.57]], 0.6);
    }
    if (!pos.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
    return g;
}
