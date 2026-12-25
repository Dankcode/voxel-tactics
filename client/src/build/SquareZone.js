import * as THREE from 'three';
import { overlayHeightAt } from '../render/Ground.js';
import { squareCover } from '../../../shared/battle/SquareInfo.js';
import { HIGH_GROUND } from '../../../shared/battle/Elevation.js';

const NEAR = 1.15, HOVER = 0.05, EDGE = 0.032, GRID = 0.009;
const TONES = { blue: { level: [0x46c8ff, 0.11], high: [0xb8fff0, 0.24], low: [0x3f74ff, 0.13] }, yellow: { level: [0xffc845, 0.09], high: [0xfff0b0, 0.2], low: [0xe08a2a, 0.11] } };
const tone = Object.fromEntries(Object.entries(TONES).map(([z, t]) => [z, Object.fromEntries(Object.entries(t).map(([k, [c, a]]) => [k, { c: new THREE.Color(c), a }]))]));
const WHITE = new THREE.Color(0xffffff), BARS = [['n', (a, b) => [a, 0.07, b, 0.115]], ['s', (a, b) => [a, 0.885, b, 0.93]], ['w', (a, b) => [0.07, a, 0.115, b]], ['e', (a, b) => [0.885, a, 0.93, b]]];
export const bandOf = (z, from) => (from == null ? 'level' : z - from >= HIGH_GROUND ? 'high' : from - z >= HIGH_GROUND ? 'low' : 'level');

export function squareZone(nodes, zones, { from = null, ghost = false, store = null } = {}) {
    const pos = [], col = [], idx = [], columns = new Map(), cells = [];
    for (const [k, zone] of zones) { const n = zone && nodes.get(k); if (!n) continue; const e = { n, zone }; cells.push(e); const c = `${n.x},${n.y}`; if (!columns.has(c)) columns.set(c, []); columns.get(c).push(e); }
    const beside = (n, dx, dy) => columns.get(`${n.x + dx},${n.y + dy}`)?.find(e => Math.abs(e.n.z - n.z) <= NEAR);
    for (const { n, zone } of cells) {
        const band = bandOf(n.z, from), { c, a } = tone[zone][band], k = ghost ? 0.5 : 1;
        const hs = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => { const h = overlayHeightAt(n.x + 0.01 + u * 0.98, n.y + 0.01 + v * 0.98, n.z); return Math.abs(h - n.z - 1) > 0.75 ? n.z + 1 : h; });
        const at = (u, v) => { return [n.x + u, (hs[0] * (1 - u) + hs[1] * u) * (1 - v) + (hs[3] * (1 - u) + hs[2] * u) * v + HOVER, n.y + v]; };
        const shape = (pts, alpha) => { const b = pos.length / 3; for (const [u, v] of pts) { pos.push(...at(u, v)); col.push(c.r, c.g, c.b, Math.min(1, alpha * k)); } for (let i = 1; i < pts.length - 1; i++) idx.push(b, b + i + 1, b + i); };
        shape([[0, 0], [1, 0], [1, 1], [0, 1]], a);
        const joined = e => !!e && !(zone === 'blue' && e.zone !== 'blue');
        const N = joined(beside(n, 0, -1)), S = joined(beside(n, 0, 1)), W = joined(beside(n, -1, 0)), E = joined(beside(n, 1, 0));
        const strip = (u0, v0, u1, v1, alpha) => shape([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], alpha);
        if (!N) strip(0, 0, 1, EDGE, 0.9);
        if (!S) strip(0, 1 - EDGE, 1, 1, 0.9);
        if (!W) strip(0, N ? 0 : EDGE, EDGE, S ? 1 : 1 - EDGE, 0.9);
        if (!E) strip(1 - EDGE, N ? 0 : EDGE, 1, S ? 1 : 1 - EDGE, 0.9);
        for (const [near, side, dx, dy] of [[N, W, -1, -1], [N, E, 1, -1], [S, W, -1, 1], [S, E, 1, 1]]) if (near && side && !joined(beside(n, dx, dy))) strip(dx < 0 ? 0 : 1 - EDGE, dy < 0 ? 0 : 1 - EDGE, dx < 0 ? EDGE : 1, dy < 0 ? EDGE : 1, 0.9);
        if (!ghost) {
            if (E) strip(1 - GRID, N ? 0 : EDGE, 1, S ? 1 : 1 - EDGE, 0.2);
            if (S) strip(W ? 0 : EDGE, 1 - GRID, E ? 1 - GRID : 1 - EDGE, 1, 0.2);
        }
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
