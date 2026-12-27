import * as THREE from 'three';
import { overlayHeightAt } from '../render/Ground.js';
import { squareCover } from '../../../shared/battle/SquareInfo.js';
import { HIGH_GROUND } from '../../../shared/battle/Elevation.js';

const NEAR = 1.15, HOVER = 0.05, B0 = 0.15, B1 = 0.205;
const TONES = { blue: { level: [0x46c8ff, 0.07], high: [0xa8fff0, 0.16], low: [0x3f74ff, 0.09] }, yellow: { level: [0xffc845, 0.05], high: [0xfff0b0, 0.13], low: [0xe08a2a, 0.07] } };
const tone = Object.fromEntries(Object.entries(TONES).map(([z, t]) => [z, Object.fromEntries(Object.entries(t).map(([k, [c, a]]) => [k, { c: new THREE.Color(c), a }]))]));
const WHITE = new THREE.Color(0xffffff), BARS = [['n', (a, b) => [a, B0, b, B1]], ['s', (a, b) => [a, 1 - B1, b, 1 - B0]], ['w', (a, b) => [B0, a, B1, b]], ['e', (a, b) => [1 - B1, a, 1 - B0, b]]];
const SQUARE = [[0, 0], [1, 0], [1, 1], [0, 1]], NONE = [0, 0, 0, 0];
export const bandOf = (z, from) => (from == null ? 'level' : z - from >= HIGH_GROUND ? 'high' : from - z >= HIGH_GROUND ? 'low' : 'level');

export function squareZone(nodes, zones, { from = null, ghost = false, store = null, taken = [] } = {}) {
    const pos = [], tint = [], cell = [], open = [], corner = [], plain = [], idx = [], columns = new Map(), cells = [];
    for (const [k, zone] of zones) { const n = zone && nodes.get(k); if (!n) continue; const e = { n, zone }; cells.push(e); const c = `${n.x},${n.y}`; if (!columns.has(c)) columns.set(c, []); columns.get(c).push(e); }
    const beside = (n, dx, dy) => columns.get(`${n.x + dx},${n.y + dy}`)?.find(e => Math.abs(e.n.z - n.z) <= NEAR);
    const held = new Map(taken.map(t => [`${t.x},${t.y}`, t.z])), stood = (n, dx, dy) => { const z = held.get(`${n.x + dx},${n.y + dy}`); return z !== undefined && Math.abs(z - n.z) <= NEAR; };
    for (const { n, zone } of cells) {
        const { c, a } = tone[zone][bandOf(n.z, from)], high = bandOf(n.z, from) === 'high';
        const hs = SQUARE.map(([u, v]) => { const h = overlayHeightAt(n.x + 0.01 + u * 0.98, n.y + 0.01 + v * 0.98, n.z); return Math.abs(h - n.z - 1) > 0.75 ? n.z + 1 : h; });
        const at = (u, v, lift) => [n.x + u, (hs[0] * (1 - u) + hs[1] * u) * (1 - v) + (hs[3] * (1 - u) + hs[2] * u) * v + HOVER + lift, n.y + v];
        const shape = (pts, color, alpha, { edges = NONE, corners = NONE, flat = 1, lift = 0 } = {}) => {
            const b = pos.length / 3;
            for (const [u, v] of pts) { pos.push(...at(u, v, lift)); tint.push(color.r, color.g, color.b, alpha); cell.push(u, v); open.push(...edges); corner.push(...corners); plain.push(flat); }
            for (let i = 1; i < pts.length - 1; i++) idx.push(b, b + i + 1, b + i);
        };
        const joined = (dx, dy) => { const e = beside(n, dx, dy); return !!e && !(zone === 'blue' && e.zone !== 'blue') || stood(n, dx, dy); };
        const N = joined(0, -1), S = joined(0, 1), W = joined(-1, 0), E = joined(1, 0), nook = (a, b, dx, dy) => +(a && b && !joined(dx, dy));
        shape(SQUARE, c, a, { edges: [+!N, +!S, +!W, +!E], corners: [nook(N, W, -1, -1), nook(N, E, 1, -1), nook(S, W, -1, 1), nook(S, E, 1, 1)], flat: 0 });
        if (ghost) continue;
        if (store) {
            const cover = squareCover(store, n), white = c.clone().lerp(WHITE, 0.75), bar = ([u0, v0, u1, v1]) => shape([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], white, 0.8, { lift: 0.012 });
            for (const [side, place] of BARS) { if (cover[side] === 2) bar(place(0.24, 0.76)); else if (cover[side] === 1) { bar(place(0.24, 0.4)); bar(place(0.6, 0.76)); } }
        }
        if (high) shape([[0.5, 0.42], [0.59, 0.57], [0.41, 0.57]], c, 0.6);
    }
    if (!pos.length) return null;
    const g = new THREE.BufferGeometry(), put = (name, list, size) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    put('position', pos, 3); put('aTint', tint, 4); put('aCell', cell, 2); put('aOpen', open, 4); put('aCorner', corner, 4); put('aPlain', plain, 1); g.setIndex(idx);
    return g;
}
