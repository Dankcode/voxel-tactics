import * as THREE from 'three';
import { dist, lerp } from '../../../shared/build/Geometry.js';

export const NONE = 9, RISE = 4, MODEL_RISE = 1.2, LIFT = 0.016;
export const contactUniform = { value: 1 };
export const CONTACT = 'float contactShade(float h) { float a = clamp(1.0 - h * 0.85, 0.0, 1.0), b = clamp(1.0 - h * 4.5, 0.0, 1.0); return 1.0 - uContact * (0.46 * a * a + 0.2 * b * b); }';
export const contactAt = h => { const a = Math.max(0, 1 - h * 0.85), b = Math.max(0, 1 - h * 4.5); return 1 - 0.46 * a * a - 0.2 * b * b; };
export const shellCode = h => Math.min(127, Math.max(0, Math.round((h ?? NONE) / RISE * 127)));
export const modelCode = h => 34 + Math.min(60, Math.max(0, Math.round((h ?? NONE) / MODEL_RISE * 60)));

let material = null;
export function softMaterial() {
    if (material) return material;
    material = new THREE.MeshBasicMaterial({ color: 0x050609, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    material.onBeforeCompile = shader => {
        shader.uniforms.uContact = contactUniform;
        shader.vertexShader = `attribute vec4 aSoft; varying vec3 vSoft;\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSoft = aSoft.xyz;')}`;
        shader.fragmentShader = `uniform float uContact; varying vec3 vSoft;\n${shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n float near = clamp(1.0 - length(vSoft.xy), 0.0, 1.0); diffuseColor.a *= uContact * vSoft.z * near * sqrt(near);')}`;
    };
    material.customProgramCacheKey = () => 'contact-soft'; return material;
}

export function strip(bake, a, b, n, ha, hb, reach, strength, caps = [false, false], na = n, nb = n) {
    const L = dist(a, b); if (L < 0.05) return; const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], slope = (hb - ha) / L, at = (s, o, v = n) => [a[0] + u[0] * s + v[0] * o, ha + slope * s + LIFT, a[1] + u[1] * s + v[1] * o];
    const cols = [...(caps[0] ? [[-reach, 1]] : []), [0, 0, na], [L, 0, nb], ...(caps[1] ? [[L + reach, 1]] : [])], pos = [], soft = [], idx = [], up = u[0] * n[1] - u[1] * n[0] > 0;
    for (const [s, k, v] of cols) { pos.push(...at(s, 0), ...at(s, reach, v)); soft.push(k, 0, strength, k, 1, strength); }
    for (let i = 0; i + 1 < cols.length; i++) { const p = i * 2, q = p + 2; if (up) idx.push(p, q + 1, q, p, p + 1, q + 1); else idx.push(p, q, q + 1, p, q + 1, p + 1); }
    bake.soft(pos, soft, idx);
}
export function pad(bake, x, y, h, w, d, turn, reach, strength) {
    const c = Math.cos(turn), s = Math.sin(turn), [e, n, l, f] = reach, U = [[-w - l, 1], [-w, 0], [w, 0], [w + e, 1]], V = [[-d - f, 1], [-d, 0], [d, 0], [d + n, 1]], pos = [], soft = [], idx = [];
    for (const [v, kv] of V) for (const [u, ku] of U) { pos.push(x + u * c - v * s, h + LIFT, y + u * s + v * c); soft.push(ku, kv, strength); }
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { if ([l, 1, e][i] < 0.01 || [f, 1, n][j] < 0.01) continue; const p = j * 4 + i; idx.push(p, p + 5, p + 1, p, p + 4, p + 5); }
    bake.soft(pos, soft, idx);
}

const LOW = 0.35, prints = new WeakMap();
function printOf(geometry) {
    let q = prints.get(geometry); if (q) return q; const P = geometry.attributes.position; q = [Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (y > q[4]) q[4] = y; if (y > LOW) continue; if (x < q[0]) q[0] = x; if (z < q[1]) q[1] = z; if (x > q[2]) q[2] = x; if (z > q[3]) q[3] = z; }
    prints.set(geometry, q); return q;
}
export function softUnder(view, bake, parts, at, turn, scale) {
    const k = [Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (const p of parts) { if (p.crown || /glass|glow/.test(p.slot)) continue; const q = printOf(p.geometry); k[0] = Math.min(k[0], q[0]); k[1] = Math.min(k[1], q[1]); k[2] = Math.max(k[2], q[2]); k[3] = Math.max(k[3], q[3]); k[4] = Math.max(k[4], q[4]); }
    const w = (k[2] - k[0]) / 2 * scale, d = (k[3] - k[1]) / 2 * scale, tall = k[4] * scale; if (!(w > 0.03 && d > 0.03) || tall < 0.12) return;
    const c = Math.cos(turn), s = Math.sin(turn), mx = (k[0] + k[2]) / 2 * scale, my = (k[1] + k[3]) / 2 * scale, x = at.x + mx * c - my * s, y = at.z + mx * s + my * c, h = view.support(x, y, at.y + 0.1); if (h == null || Math.abs(h - at.y) > 0.12) return;
    const reach = Math.min(0.75, 0.12 + Math.min(w, d) * 0.6 + Math.min(tall, 2) * 0.12), level = (u, v) => { const t = view.support(x + u * c - v * s, y + u * s + v * c, h + 0.1); return t != null && Math.abs(t - h) < 0.05; };
    const tuck = 0.06 + Math.min(0.3, Math.max(0, Math.min(w, d) - 1.1) * 0.25);
    pad(bake, x, y, h, w * (1 - tuck), d * (1 - tuck), turn, [level(w + reach * 0.6, 0), level(0, d + reach * 0.6), level(-w - reach * 0.6, 0), level(0, -d - reach * 0.6)].map(ok => (ok ? reach + tuck * Math.min(w, d) : 0)), Math.min(0.82, 0.5 + Math.min(w, d) * 0.45));
}

const sideOf = (a, b) => { const L = dist(a, b) || 1; return [(b[1] - a[1]) / L, -(b[0] - a[0]) / L]; };
const lean = (o, c, n) => { const v = [o[0] - c[0], o[1] - c[1]], k = v[0] * n[0] + v[1] * n[1]; return k > 1e-4 && Math.hypot(...v) / k < 1.07 ? [v[0] / k, v[1] / k] : n; };
const still = p => ({ dir: sideOf(p.line[0][0], p.line.at(-1)[1]), mid: lerp(p.line[0][0], p.line.at(-1)[2], 0.5) });
function capped(view, p, end, n, room) {
    const q = end ? p.line.at(-1) : p.line[0], m = end ? lerp(q[1], q[2], 0.5) : lerp(q[0], q[3], 0.5), own = sideOf(q[0], q[1]), others = view.meets(p, m).filter(o => !o.broken);
    if (!others.length) return !room; for (const o of others) { const { dir, mid } = still(o); if (Math.abs(dir[0] * own[1] - dir[1] * own[0]) < 0.25) return !!o.opening && (o.opening.sill || 0) < 0.25; if ((mid[0] - m[0]) * n[0] + (mid[1] - m[1]) * n[1] > 0) return false; } return others.every(o => p.id < o.id);
}
export function contact(view, p, bake) {
    if (p.broken) return null; if (p.kind === 'door' || p.kind === 'railing') return () => p.h0;
    if (p.kind === 'post' && p.solids[0]) {
        const { ring, z0 } = p.solids[0], xs = ring.map(q => q[0]), ys = ring.map(q => q[1]), four = ring.length === 4, x = xs.reduce((s, v) => s + v, 0) / ring.length, y = ys.reduce((s, v) => s + v, 0) / ring.length, turn = four ? Math.atan2(ring[1][1] - ring[0][1], ring[1][0] - ring[0][0]) : 0, w = (four ? dist(ring[0], ring[1]) : Math.max(...xs) - Math.min(...xs)) / 2, d = (four ? dist(ring[1], ring[2]) : Math.max(...ys) - Math.min(...ys)) / 2, h = view.support(x, y, z0 + 0.1);
        if (h != null && Math.abs(h - z0) < 0.12 && w > 0.04 && d > 0.04 && w < 6 && d < 6) pad(bake, x, y, h, w * 0.96, d * 0.96, turn, Array(4).fill(Math.min(0.5, 0.16 + Math.min(w, d) * 0.7)), 0.66); return () => z0;
    }
    if (p.kind !== 'wall' || !p.line?.length) return null;
    const open = p.opening && (p.opening.sill || 0) < 0.25, fence = p.mat === 'privacy_fence', foot = [null, null], first = p.line[Math.floor(p.line.length / 2)], front = sideOf(first[0], first[1]), last = p.line.length - 1;
    p.line.forEach((q, i) => { for (const [k, e] of [[0, 0], [1, 2]]) {
        const a = q[e], b = q[e + 1], L = dist(a, b); if (L < 0.05) continue; const n = sideOf(a, b), room = !!p.building && (p.outer ? k === 1 : !fence && view.storeys?.get(p.building) > 0), t = L > 0.6 ? 0.2 / L : 0.5, far = v => { const m = lerp(a, b, v); return view.support(m[0] + n[0] * 0.3, m[1] + n[1] * 0.3, p.h0 + 0.12); }, h0 = far(t), h1 = L > 0.6 ? far(1 - t) : h0; if (h0 == null || h1 == null) continue;
        foot[k] = foot[k] == null ? Math.min(h0, h1) : Math.min(foot[k], h0, h1); if (open || p.shut || Math.abs(h1 - h0) > 0.5) continue; const slope = L > 0.6 ? (h1 - h0) / (1 - 2 * t) : 0, ends = k ? [i === last && 1, i === 0 && 0] : [i === 0 && 0, i === last && 1];
        strip(bake, a, b, n, h0 - slope * t, h1 + slope * t, fence ? 0.55 : room ? 0.6 : 1.05, fence ? 0.5 : room ? 0.58 : 0.7, ends.map(v => v !== false && capped(view, p, v, n, room)), ...(k ? [[q[2], q[1]], [q[3], q[0]]] : [[q[0], q[3]], [q[1], q[2]]]).map(([o, c]) => lean(o, c, n)));
    } });
    return (pt, n) => { if (Math.abs(n[2]) > 0.5) return null; const s = n[0] * front[0] + n[1] * front[1], known = foot.filter(v => v != null); return s > 0.4 ? foot[0] : s < -0.4 ? foot[1] : known.length ? Math.max(...known) : null; };
}
