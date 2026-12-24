import * as THREE from 'three';
import { surfaceHeightAt } from '../render/Ground.js';
import { squareCover } from '../../../shared/battle/SquareInfo.js';
import { HIGH_GROUND } from '../../../shared/battle/Elevation.js';

const NEAR = 1.15, INSET = 0.045, HOVER = 0.05;
const TONES = { blue: { level: [0x46c8ff, 0.11], high: [0xb8fff0, 0.24], low: [0x3f74ff, 0.13] }, yellow: { level: [0xffc845, 0.09], high: [0xfff0b0, 0.2], low: [0xe08a2a, 0.11] } };
const tone = Object.fromEntries(Object.entries(TONES).map(([z, t]) => [z, Object.fromEntries(Object.entries(t).map(([k, [c, a]]) => [k, { c: new THREE.Color(c), a }]))]));
const WHITE = new THREE.Color(0xffffff), BARS = [['n', (a, b) => [a, 0.1, b, 0.2]], ['s', (a, b) => [a, 0.8, b, 0.9]], ['w', (a, b) => [0.1, a, 0.2, b]], ['e', (a, b) => [0.8, a, 0.9, b]]];
export const bandOf = (z, from) => (from == null ? 'level' : z - from >= HIGH_GROUND ? 'high' : from - z >= HIGH_GROUND ? 'low' : 'level');

export function squareZone(nodes, zones, { from = null, ghost = false, store = null } = {}) {
    const pos = [], col = [], idx = [], columns = new Map(), cells = [];
    for (const [k, zone] of zones) { const n = zone && nodes.get(k); if (!n) continue; const e = { n, zone }; cells.push(e); const c = `${n.x},${n.y}`; if (!columns.has(c)) columns.set(c, []); columns.get(c).push(e); }
    const beside = (n, dx, dy) => columns.get(`${n.x + dx},${n.y + dy}`)?.find(e => Math.abs(e.n.z - n.z) <= NEAR);
    for (const { n, zone } of cells) {
        const band = bandOf(n.z, from), { c, a } = tone[zone][band], k = ghost ? 0.5 : 1;
        const hs = [[INSET, INSET], [1 - INSET, INSET], [1 - INSET, 1 - INSET], [INSET, 1 - INSET]].map(([u, v]) => { const h = surfaceHeightAt(n.x + u, n.y + v, n.z); return Math.abs(h - n.z - 1) > 0.75 ? n.z + 1 : h; });
        const at = (u, v) => { const s = (u - INSET) / (1 - 2 * INSET), t = (v - INSET) / (1 - 2 * INSET); return [n.x + u, (hs[0] * (1 - s) + hs[1] * s) * (1 - t) + (hs[3] * (1 - s) + hs[2] * s) * t + HOVER, n.y + v]; };
        const shape = (pts, alpha) => { const b = pos.length / 3; for (const [u, v] of pts) { pos.push(...at(u, v)); col.push(c.r, c.g, c.b, Math.min(1, alpha * k)); } for (let i = 1; i < pts.length - 1; i++) idx.push(b, b + i + 1, b + i); };
        const i = INSET, o = 1 - INSET;
        shape([[i, i], [o, i], [o, o], [i, o]], a);
        const side = (dx, dy, make) => { const e = beside(n, dx, dy), edge = !e || (zone === 'blue' && e.zone !== 'blue'); shape(make(edge ? 0.085 : 0.028), edge ? 0.95 : 0.42); };
        side(0, -1, w => [[i, i], [o, i], [o, i + w], [i, i + w]]); side(0, 1, w => [[i, o - w], [o, o - w], [o, o], [i, o]]);
        side(-1, 0, w => [[i, i], [i + w, i], [i + w, o], [i, o]]); side(1, 0, w => [[o - w, i], [o, i], [o, o], [o - w, o]]);
        if (store && !ghost) {
            const cover = squareCover(store, n), white = c.clone().lerp(WHITE, 0.75), bar = (u0, v0, u1, v1) => { const b = pos.length / 3; for (const [u, v] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) { pos.push(...at(u, v)); pos[pos.length - 2] += 0.012; col.push(white.r, white.g, white.b, 0.98); } idx.push(b, b + 2, b + 1, b, b + 3, b + 2); };
            for (const [side, place] of BARS) { if (cover[side] === 2) bar(...place(0.14, 0.86)); else if (cover[side] === 1) { bar(...place(0.14, 0.36)); bar(...place(0.64, 0.86)); } }
        }
        if (band === 'high' && !ghost) shape([[0.5, 0.36], [0.64, 0.6], [0.36, 0.6]], 0.8);
    }
    if (!pos.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
    return g;
}
