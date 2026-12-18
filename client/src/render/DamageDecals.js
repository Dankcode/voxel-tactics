import * as THREE from 'three';
import { materialById } from '../../../shared/voxel/Materials.js';
import { collisionFootprint, WALL_KEYS, wallMask } from '../../../shared/voxel/ConnectedShapes.js';
import { CHUNK } from '../../../shared/voxel/VoxelStore.js';
import { renderFor } from './RenderTable.js';

const DECAL_WALL_KEYS = WALL_KEYS;
const FAMILY_TINT = { stone: 0x8d857a, metal: 0x55595f, wood: 0xa07e55, earth: 0x6e5c47, glass: 0x9aa5ad, ice: 0xbcd6e4, plant: 0x5d6b3c };
const isDecalWall = m => m.solid && !m.liquid && !m.shatters && DECAL_WALL_KEYS.has(m.key);
const isDecalFloor = m => m.solid && !m.liquid && !m.shatters && m.walkable !== false && m.structural !== false && !m.part;
const isDecalSurface = m => isDecalWall(m) || isDecalFloor(m);
const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const BIT = { '1,0': 1, '0,1': 2, '-1,0': 4, '0,-1': 8 };
export function wallFaceAllowed(mask, dx, dy, dz) {
    const alongX = (mask & 5) !== 0, alongY = (mask & 10) !== 0;
    if (alongX && alongY) return false;
    if (!alongX && !alongY) return true;
    if (dz) return true;
    const bit = BIT[`${dx},${dy}`];
    if (alongX) return dy !== 0 || !(mask & bit);
    return dx !== 0 || !(mask & bit);
}
const EPS = 0.012;

function rng(seed) { let s = seed >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9 >>> 0) / 4294967296); }
function canvas(n = 256) { return { n, d: new Uint8Array(n * n * 4) }; }
function plot(c, x, y, rgb, a) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= c.n || y >= c.n) return;
    const i = (y * c.n + x) * 4;
    if (a <= c.d[i + 3]) return;
    c.d[i] = rgb[0]; c.d[i + 1] = rgb[1]; c.d[i + 2] = rgb[2]; c.d[i + 3] = a;
}
function plotForce(c, x, y, rgb, a) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= c.n || y >= c.n) return;
    const i = (y * c.n + x) * 4;
    c.d[i] = rgb[0]; c.d[i + 1] = rgb[1]; c.d[i + 2] = rgb[2]; c.d[i + 3] = a;
}
function crackLine(c, r, x, y, len, ang, w, rgb, a, bump = null) {
    for (let k = 0; k < len; k++) {
        ang += (r() - 0.5) * 0.58;
        x += Math.cos(ang) * 1.15; y += Math.sin(ang) * 1.15;
        const nx = -Math.sin(ang), ny = Math.cos(ang);
        for (let dx = -w; dx <= w; dx++) for (let dy = -w; dy <= w; dy++) {
            plotForce(c, x + dx, y + dy, rgb, a);
            if (bump) plotForce(bump, x + dx, y + dy, [18, 18, 18], 255);
        }
        plot(c, x + nx * (w + 1.2), y + ny * (w + 1.2), [212, 208, 200], Math.round(a * 0.78));
        if (bump) plot(bump, x + nx * (w + 1.2), y + ny * (w + 1.2), [235, 235, 235], 255);
        if (r() < 0.045 && len > 18) {
            crackLine(c, r, x, y, len * 0.48, ang + (r() < 0.5 ? 0.85 : -0.85), Math.max(0, w - 1), rgb, Math.round(a * 0.88), bump);
        }
    }
}
function texture(c) {
    const t = new THREE.DataTexture(c.d, c.n, c.n, THREE.RGBAFormat);
    t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
    t.needsUpdate = true;
    return t;
}
function bumpTexture(c) {
    const t = new THREE.DataTexture(c.d, c.n, c.n, THREE.RGBAFormat);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
    t.needsUpdate = true;
    return t;
}

export function rubbleTexture(bumpOut = null) {
    const c = canvas(256), b = bumpOut || canvas(256), r = rng(9), n = c.n, mask = n - 1;
    const seeds = Array.from({ length: 28 }, () => [r() * n, r() * n, 118 + r() * 74]);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        let d1 = 1e9, d2 = 1e9, shade = 150;
        for (const [sx, sy, sv] of seeds) {
            const dx = x - sx, dy = y - sy, d = dx * dx + dy * dy;
            if (d < d1) { d2 = d1; d1 = d; shade = sv; }
            else if (d < d2) { d2 = d; }
        }
        const edgeGap = Math.sqrt(d2) - Math.sqrt(d1);
        const grit = (r() - 0.5) * 34;
        const seam = edgeGap < 2.2 ? 32 : edgeGap < 4.5 ? Math.min(228, shade + 44) : shade;
        const v = Math.max(20, Math.min(242, seam + grit)), i = (y * n + x) * 4;
        c.d[i] = v; c.d[i + 1] = v * 0.97; c.d[i + 2] = v * 0.93; c.d[i + 3] = 242;
        const bv = edgeGap < 2.2 ? 22 : edgeGap < 4.5 ? 236 : 128 + grit * 1.4;
        b.d[i] = bv; b.d[i + 1] = bv; b.d[i + 2] = bv; b.d[i + 3] = 255;
    }
    for (let k = 0; k < 520; k++) {
        const x = r() * n, y = r() * n, rad = 1.2 + r() * 4.2, v = r() < 0.45 ? 58 : 216, bv = v > 150 ? 220 : 60;
        for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) if (dx * dx + dy * dy <= rad * rad) {
            const px = Math.round(x + dx) & mask, py = Math.round(y + dy) & mask, i = (py * n + px) * 4;
            c.d[i] = v; c.d[i + 1] = v * 0.96; c.d[i + 2] = v * 0.92;
            b.d[i] = bv; b.d[i + 1] = bv; b.d[i + 2] = bv;
        }
    }
    for (let k = 0; k < 3; k++) {
        const rx = 28 + r() * (n - 56), ry = 20 + r() * (n - 40), len = 24 + r() * 34, ang = (r() - 0.5) * 0.6;
        for (let t = 0; t < len; t++) {
            const px = rx + Math.cos(ang) * t, py = ry + Math.sin(ang) * t;
            plotForce(c, px, py, [82, 54, 42], 240);
            plotForce(c, px, py + 1, [48, 34, 28], 240);
            plotForce(b, px, py, [215, 215, 215], 255);
        }
    }
    for (let k = 0; k < 6; k++) crackLine(c, r, r() * n, 0, 210, Math.PI / 2 + (r() - 0.5) * 0.45, 1, [24, 21, 19], 255, b);
    roundPileMask(c, r);
    const tex = texture(c);
    tex.bump = bumpTexture(b);
    return tex;
}

export function roundPileMask(c, r = rng(19)) {
    const n = c.n, lobes = Array.from({ length: 5 }, () => [1 + Math.floor(r() * 5), r() * Math.PI * 2, 0.025 + r() * 0.04]);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const u = (x + 0.5) / n - 0.5, v = (y + 0.5) / n - 0.5, d = Math.hypot(u, v), a = Math.atan2(v, u);
        let rad = 0.4;
        for (const [k, ph, amp] of lobes) rad += Math.sin(a * k + ph) * amp;
        const grit = (r() - 0.5) * 0.03, edge = rad + grit;
        const alpha = d < edge - 0.06 ? 1 : d > edge ? 0 : (edge - d) / 0.06;
        const i = (y * n + x) * 4;
        c.d[i + 3] = Math.round(c.d[i + 3] * alpha);
    }
    return c;
}

export function frayTexture(bumpOut = null) {
    const c = canvas(256), b = bumpOut || canvas(256), r = rng(23), n = c.n;
    const bites = [];
    for (let cy = -0.1; cy < 1.1;) { const rad = 0.08 + r() * 0.14; bites.push([cy + rad * 0.6, rad, 1.015 + r() * 0.045]); cy += rad * (0.85 + r() * 0.5); }
    const edgeAt = v => {
        let d = 0.06;
        for (const [cy, rad, cu] of bites) { const dy = v - cy; if (Math.abs(dy) < rad) d = Math.max(d, rad - (cu - 1) - (rad - Math.sqrt(rad * rad - dy * dy))); }
        return 1 - Math.min(0.38, d);
    };
    for (let y = 0; y < n; y++) {
        const j = edgeAt(y / n);
        for (let x = 0; x < n; x++) {
            const u = x / n;
            if (u < j - 0.085) continue;
            const dFromLip = u - j;
            if (dFromLip < -0.025) {
                const a = Math.round(((dFromLip + 0.085) / 0.06) * 140);
                plot(c, x, y, [38, 35, 32], a);
                plot(b, x, y, [88, 88, 88], a);
            } else if (dFromLip < 0) {
                const v = 186 + r() * 38;
                plot(c, x, y, [v, v * 0.97, v * 0.93], 228);
                plot(b, x, y, [226, 226, 226], 255);
            } else if (dFromLip < 0.03) {
                const v = 112 + r() * 48;
                plot(c, x, y, [v, v * 0.95, v * 0.9], 240);
                plot(b, x, y, [140, 140, 140], 255);
            } else {
                const v = 54 + r() * 48;
                plot(c, x, y, [v, v * 0.94, v * 0.89], 242);
                plot(b, x, y, [42, 42, 42], 255);
            }
        }
    }
    for (let k = 0; k < 12; k++) crackLine(c, r, n * 0.72, (k + 0.5) * (n / 12), 55 + r() * 65, Math.PI + (r() - 0.5) * 0.9, k % 3 === 0 ? 1 : 0, [24, 21, 18], 225, b);
    const tex = texture(c);
    tex.bump = bumpTexture(b);
    return tex;
}

export function breachTexture(bumpOut = null) {
    const c = canvas(256), b = bumpOut || canvas(256), r = rng(41), n = c.n;
    const wob = Array.from({ length: 7 }, () => [r() * 6.28, 0.018 + r() * 0.032, 2 + Math.floor(r() * 6)]);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const u = (x + 0.5) / n, v = (y + 0.5) / n, du = 1 - u, dv = 1 - v, d = Math.hypot(du, dv), a = Math.atan2(dv, du);
        let rad = 0.96; for (const [ph, amp, f] of wob) rad += amp * Math.sin(a * f * 4 + ph);
        const k = d - rad;
        if (k < -0.065) continue;
        if (k < -0.02) {
            const al = Math.round(180 * (1 + (k + 0.02) / 0.045));
            plot(c, x, y, [22, 19, 17], al);
            plot(b, x, y, [70, 70, 70], al);
            continue;
        }
        if (k < 0.025) {
            const vCol = 178 + r() * 44;
            plot(c, x, y, [vCol, vCol * 0.96, vCol * 0.91], 242);
            plot(b, x, y, [238, 238, 238], 255);
            continue;
        }
        const g = 108 + r() * 66 - Math.min(38, k * 115);
        plot(c, x, y, [g, g * 0.95, g * 0.89], 242);
        plot(b, x, y, [130 + r() * 35, 130 + r() * 35, 130 + r() * 35], 255);
    }
    for (let k = 0; k < 10; k++) {
        const ang = (k / 10) * Math.PI * 0.5 + Math.PI * 1.0 + (r() - 0.5) * 0.2;
        const dist = 0.25 + r() * 0.25;
        crackLine(c, r, n * (0.25 + k * 0.05), n * (0.15 + r() * 0.4), 34 + r() * 52 * dist * 2, ang, k % 2 === 0 ? 1 : 0, [24, 21, 18], 225, b);
    }
    const tex = texture(c);
    tex.bump = bumpTexture(b);
    return tex;
}

export function scorchTexture() {
    const c = canvas(256), r = rng(5), n = c.n;
    const lobes = Array.from({ length: 11 }, () => [r() * Math.PI * 2, 0.22 + r() * 0.24]);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const dx = x / n - 0.5, dy = y / n - 0.5, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
        let edge = 0.34; for (const [la, lr] of lobes) edge = Math.max(edge, lr * Math.max(0, Math.cos(a - la)) ** 6 + 0.29);
        if (d > edge) continue;
        const k = 1 - d / edge, ring = d < 0.14 ? 0.92 : 1, noise = 0.72 + r() * 0.28;
        plot(c, x, y, [16 * ring, 13 * ring, 11 * ring], Math.round(Math.min(1, k * 1.65) * 234 * noise));
    }
    for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2 + (r() - 0.5) * 0.35;
        crackLine(c, r, n * 0.5, n * 0.5, 22 + r() * 26, ang, 0, [22, 18, 16], 190);
    }
    return texture(c);
}

export function impactTexture() {
    const c = canvas(256), r = rng(29), n = c.n;
    const holes = Array.from({ length: 7 }, (_, i) => [n * (0.5 + (r() - 0.5) * (i ? 0.62 : 0.1)), n * (0.5 + (r() - 0.5) * (i ? 0.62 : 0.1)), 7 + r() * 6]);
    for (const [hx, hy, hr] of holes) {
        for (let y = Math.floor(hy - hr * 3); y < hy + hr * 3; y++) for (let x = Math.floor(hx - hr * 3); x < hx + hr * 3; x++) {
            if (x < 0 || y < 0 || x >= n || y >= n) continue;
            const d = Math.hypot(x - hx, y - hy), jag = 1 + 0.25 * Math.sin(Math.atan2(y - hy, x - hx) * 7 + hr);
            if (d < hr * 0.55) plot(c, x, y, [10, 9, 8], 250);
            else if (d < hr * 1.15 * jag) plot(c, x, y, [196, 188, 176], Math.round(200 * (1 - (d - hr * 0.55) / (hr * 0.7 * jag))));
            else if (d < hr * 2.6 * jag) plot(c, x, y, [40, 36, 32], Math.round(70 * (1 - (d - hr * 1.15) / (hr * 1.5 * jag)) * (0.6 + r() * 0.4)));
        }
        for (let k = 0; k < 3; k++) crackLine(c, r, hx, hy, hr * (1.6 + r() * 1.4), r() * Math.PI * 2, 0, [26, 22, 20], 170);
    }
    return texture(c);
}

export function sootTexture() {
    const c = canvas(256), r = rng(13), n = c.n;
    const streak = Array.from({ length: n }, () => 0.65 + r() * 0.35);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const up = y / n;
        const k = Math.max(0, 1 - up * 1.12) * streak[x];
        if (k <= 0.02) continue;
        plot(c, x, y, [16, 14, 12], Math.round(k * 212 * (0.82 + r() * 0.18)));
    }
    return texture(c);
}

export function edgeTexture(bumpOut = null) {
    const c = canvas(256), b = bumpOut || canvas(256), r = rng(31), n = c.n;

    const walk = () => { const a = []; let d = 10; for (let i = 0; i < n; i++) { d = Math.max(4, Math.min(26, d + (r() - 0.5) * 5.2 + (r() < 0.03 ? 11 : 0) - (d > 18 ? 1.4 : 0))); a.push(d); } return a; };
    const sides = [walk(), walk(), walk(), walk()];

    const R = 58, corner = (x, y) => {
        const cx = x < R ? R : x > n - 1 - R ? n - 1 - R : null, cy = y < R ? R : y > n - 1 - R ? n - 1 - R : null;
        return cx === null || cy === null ? -Infinity : Math.hypot(x - cx, y - cy) - (R - 12);
    };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const depths = [[y, sides[0][x]], [n - 1 - y, sides[1][x]], [x, sides[2][y]], [n - 1 - x, sides[3][y]]];
        let k = -Infinity;
        for (const [dist, depth] of depths) k = Math.max(k, depth - dist);
        k = Math.max(k, corner(x, y));
        if (k <= -3.5) continue;
        if (k < -0.5) {
            const al = Math.round(160 * (1 + (k + 0.5) / 3.0));
            plot(c, x, y, [22, 19, 17], al);
            plot(b, x, y, [65, 65, 65], al);
            continue;
        }
        if (k < 2.2) {
            const v = 186 + r() * 38;
            plot(c, x, y, [v, v * 0.96, v * 0.92], 235);
            plot(b, x, y, [238, 238, 238], 255);
            continue;
        }
        const v = 114 + r() * 68 - Math.min(44, k * 2.1);
        plot(c, x, y, [v, v * 0.95, v * 0.89], 232);
        plot(b, x, y, [145, 145, 145], 255);
    }
    for (let k = 0; k < 20; k++) {
        const side = Math.floor(r() * 4), t = 14 + r() * (n - 28);
        const [x, y, a] = side === 0 ? [t, 6, Math.PI / 2] : side === 1 ? [t, n - 7, -Math.PI / 2] : side === 2 ? [6, t, 0] : [n - 7, t, Math.PI];
        crackLine(c, r, x, y, 20 + r() * 46, a + (r() - 0.5) * 0.85, k % 3 === 0 ? 1 : 0, [24, 21, 18], 218, b);
    }
    const tex = texture(c);
    tex.bump = bumpTexture(b);
    return tex;
}

function footBox(store, x, y, z) {
    const poly = collisionFootprint(store, x, y, z);
    if (!poly || !poly.length) return { x0: x, x1: x + 1, y0: y, y1: y + 1 };
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    for (const [px, py] of poly) { a = Math.min(a, px); b = Math.max(b, px); c = Math.min(c, py); d = Math.max(d, py); }
    return { x0: x + a, x1: x + b, y0: y + c, y1: y + d };
}
const open = (store, x, y, z) => { const m = materialById(store.get(x, y, z)); return !m.solid || m.shatters; };

export const IMPACT_SCALE = Object.freeze([0, 0.6, 0.78, 0.92, 1]);

export class DamageDecals {
    constructor({ clipping = [] } = {}) {
        this.clipping = clipping;
        this.tex = { rubble: rubbleTexture(), fray: frayTexture(), scorch: scorchTexture(), soot: sootTexture(), edge: edgeTexture(), breach: breachTexture(), impact: impactTexture() };
        this.materials = new Map();
        this.geometry = new THREE.PlaneGeometry(1, 1);
        this.stats = { decals: 0 };
    }
    material(kind, tint = 0xffffff, opacity = 1) {
        const k = `${kind}:${tint}:${opacity}`;
        let m = this.materials.get(k);
        if (!m) {
            const tex = this.tex[kind];
            m = new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex?.bump || null, bumpScale: tex?.bump ? 0.22 : 0, color: tint, transparent: true, opacity, depthWrite: false, roughness: 0.9, metalness: 0,
                polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, clippingPlanes: this.clipping, side: kind === 'breach' ? THREE.DoubleSide : THREE.FrontSide });
            this.materials.set(k, m);
        }
        return m;
    }

    collect(store, cx, cy, cz, { cutZ = Infinity, hidden = () => false } = {}) {
        const out = [];
        const x0 = cx * CHUNK, y0 = cy * CHUNK, z0 = cz * CHUNK;
        const x1 = Math.min(store.width, x0 + CHUNK), y1 = Math.min(store.depth, y0 + CHUNK), z1 = Math.min(store.height, z0 + CHUNK, cutZ);
        const scars = store.scars || new Set(), scorch = store.scorch || new Map();
        for (let z = z0; z < z1; z++) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
            const m = materialById(store.get(x, y, z));
            if (hidden(x, y, z)) continue;
            if (m.solid && !m.liquid && !m.shatters && m.render !== 'none') {
                const isWall = isDecalWall(m), hits = store.impacts?.get(`${x},${y},${z}`);
                if (hits) {
                    const box = footBox(store, x, y, z), mask = isWall ? wallMask(store, x, y, z) : 0;
                    for (const [face, n] of Object.entries(hits)) {
                        const d = face.split(',').map(Number), [dx, dy, dz] = d;
                        if (dz < 0 || (dz > 0 && z + 1 >= cutZ)) continue;
                        if (isWall && !wallFaceAllowed(mask, dx, dy, dz)) continue;
                        if (dz === 0 ? !open(store, x + dx, y + dy, z) : !open(store, x, y, z + dz)) continue;
                        out.push({ kind: 'impact', tint: 0xffffff, opacity: 1, matrix: faceMatrix(box, z, d, { scale: IMPACT_SCALE[Math.min(n, IMPACT_SCALE.length - 1)], spin: hashSpin(x + n, y, z), inset: 0.01 }) });
                    }
                }
            }
            if (!isDecalSurface(m)) continue;
            const isWall = isDecalWall(m);
            const soot = scorch.get(`${x},${y},${z}`) || 0;
            const seenScar = (sx, sy, sz) => sz < cutZ && scars.has(`${sx},${sy},${sz}`) && !store.isSolid(sx, sy, sz);
            let nearScar = false;
            if (scars.size) for (const [dx, dy, dz] of DIRS) if (seenScar(x + dx, y + dy, z + dz)) { nearScar = true; break; }
            if (!soot && !nearScar) continue;
            const box = footBox(store, x, y, z), tint = FAMILY_TINT[m.family] ?? 0x8d857a;
            const mask = isWall ? wallMask(store, x, y, z) : 0;
            for (const d of DIRS) {
                const [dx, dy, dz] = d;
                if (isWall && !wallFaceAllowed(mask, dx, dy, dz)) continue;
                if (dz === 0 ? !open(store, x + dx, y + dy, z) : !open(store, x, y, z + dz)) continue;
                if (dz < 0) continue;
                if (dz > 0 && z + 1 >= cutZ) continue;
                if (dz === 0 && !isWall) continue;
                if (soot) out.push(dz > 0
                    ? (!isWall ? { kind: 'scorch', tint: 0xffffff, opacity: [0, 0.55, 0.8, 1][soot], matrix: faceMatrix(box, z, d, { scale: 1.08, spin: hashSpin(x, y, z), drop: renderFor(m.key).drop || 0 }) } : null)
                    : { kind: 'soot', tint: 0xffffff, opacity: [0, 0.25, 0.42, 0.58][soot], matrix: faceMatrix(box, z, d) });
                if (out[out.length - 1] === null) out.pop();

                if (soot >= 3 && dz === 0) out.push({ kind: 'edge', tint, opacity: 0.6, matrix: faceMatrix(box, z, d, { inset: 0.02 }) });
                if (nearScar) {
                    const toward = DIRS.find(([ax, ay, az]) => seenScar(x + ax, y + ay, z + az) && (ax !== dx || ay !== dy || az !== dz) && (ax !== -dx || ay !== -dy || az !== -dz));
                    if (seenScar(x + dx, y + dy, z + dz)) {
                        if (dz === 0 || !isWall) out.push({ kind: 'rubble', tint, opacity: 1, matrix: faceMatrix(box, z, d, dz > 0 ? { inset: 0.04, scale: 1.12, spin: hashSpin(x, y, z) } : { inset: 0.02 }) });
                    } else if (toward && isWall && dz === 0) {
                        out.push({ kind: 'fray', tint, opacity: 1, matrix: faceMatrix(box, z, d, { toward, inset: 0.02 }) });
                    }
                }
            }
        }
        this.collectBreaches(store, x0, y0, z0, x1, y1, z1, out, { cutZ, hidden });
        return out;
    }

    collectBreaches(store, x0, y0, z0, x1, y1, z1, out, { cutZ = Infinity, hidden = () => false } = {}) {
        const scars = store.scars;
        if (!scars?.size) return;
        const wallAt = (x, y, z) => {
            if (z >= cutZ || hidden(x, y, z)) return null;
            const m = materialById(store.get(x, y, z));
            return isDecalSurface(m) ? m : null;
        };
        const AX = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
        for (const key of scars) {
            const p1 = key.indexOf(','), p2 = key.indexOf(',', p1 + 1);
            const x = +key.slice(0, p1), y = +key.slice(p1 + 1, p2), z = +key.slice(p2 + 1);
            if (x < x0 || x >= x1 || y < y0 || y >= y1 || z < z0 || z >= z1 || store.isSolid(x, y, z)) continue;
            for (let a = 0; a < 3; a++) {
                const N = AX[a], U = AX[(a + 1) % 3], V = AX[(a + 2) % 3];
                const along = s2 => wallAt(x + N[0] * s2, y + N[1] * s2, z + N[2] * s2);
                if (a < 2 ? (along(1) || along(-1)) : along(1)) continue;
                for (const su of [1, -1]) for (const sv of [1, -1]) {
                    const mu = wallAt(x + U[0] * su, y + U[1] * su, z + U[2] * su), mv = wallAt(x + V[0] * sv, y + V[1] * sv, z + V[2] * sv);
                    if (!mu || !mv) continue;

                    if (!wallAt(x + U[0] * su + V[0] * sv, y + U[1] * su + V[1] * sv, z + U[2] * su + V[2] * sv)) continue;
                    if (a === 2) {
                        if (z + 1 >= cutZ) continue;

                        if (wallAt(x + U[0] * su, y + U[1] * su, z + 1) || wallAt(x + V[0] * sv, y + V[1] * sv, z + 1)) continue;
                    }
                    const tint = FAMILY_TINT[mu.family] ?? 0x8d857a;
                    if (a === 2) {
                        const drop = renderFor(mu.key).drop || 0;
                        out.push({ kind: 'breach', tint, opacity: 1, matrix: breachMatrix(x, y, z, N, U, V, su, sv, 1, z + 1 - drop + EPS) });
                        continue;
                    }

                    const fx = x + U[0] * su, fy = y + U[1] * su, box = footBox(store, fx, fy, z + U[2] * su);
                    const lo = a === 0 ? box.x0 : box.y0, hi = a === 0 ? box.x1 : box.y1;
                    out.push({ kind: 'breach', tint, opacity: 1, matrix: breachMatrix(x, y, z, N, U, V, su, sv, -1, lo - EPS) });
                    out.push({ kind: 'breach', tint, opacity: 1, matrix: breachMatrix(x, y, z, N, U, V, su, sv, 1, hi + EPS) });
                }
            }
        }
    }

    buildChunk(store, cx, cy, cz, opts = {}) {
        const decals = this.collect(store, cx, cy, cz, opts);
        if (!decals.length) return [];
        const groups = new Map();
        for (const d of decals) { const k = `${d.kind}:${d.tint}:${d.opacity}`; (groups.get(k) || groups.set(k, { d, list: [] }).get(k)).list.push(d.matrix); }
        const meshes = [];
        for (const { d, list } of groups.values()) {
            const mesh = new THREE.InstancedMesh(this.geometry, this.material(d.kind, d.tint, d.opacity), list.length);
            list.forEach((mx, i) => mesh.setMatrixAt(i, mx));
            mesh.instanceMatrix.needsUpdate = true;
            mesh.renderOrder = 3; mesh.userData.decals = true; mesh.userData.noAO = true; mesh.castShadow = false; mesh.receiveShadow = true;
            mesh.dispose = () => {};
            meshes.push(mesh);
        }
        this.stats.decals = decals.length;
        return meshes;
    }
    dispose() { this.geometry.dispose(); for (const m of this.materials.values()) m.dispose(); for (const t of Object.values(this.tex)) { t.bump?.dispose(); t.dispose(); } }
}

export function breachMatrix(x, y, z, N, U, V, su, sv, side, plane) {
    const t = v => new THREE.Vector3(v[0], v[2], v[1]);
    const c = [x + 0.5 + (U[0] * su + V[0] * sv) * 0.25, y + 0.5 + (U[1] * su + V[1] * sv) * 0.25, z + 0.5 + (U[2] * su + V[2] * sv) * 0.25];
    for (let i = 0; i < 3; i++) if (N[i]) c[i] = plane;
    const X = t(U).multiplyScalar(-su * 0.5), Y = t(V).multiplyScalar(-sv * 0.5), Zn = t(N).multiplyScalar(side);
    const m = new THREE.Matrix4().makeBasis(X, Y, Zn);
    m.setPosition(c[0], c[2], c[1]);
    return m;
}
const hashSpin = (x, y, z) => (((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) >>> 0) % 628 / 100;
const Q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);

export function faceMatrix(box, z, [dx, dy, dz], { scale = 1, spin = 0, inset = 0, toward = null, drop = 0 } = {}) {
    const n = new THREE.Vector3(dx, dz, dy);
    const cxw = (box.x0 + box.x1) / 2, cyw = (box.y0 + box.y1) / 2;
    const hx = (box.x1 - box.x0) / 2, hy = (box.y1 - box.y0) / 2;
    let pos, w, h;
    if (dz > 0) { pos = new THREE.Vector3(cxw, z + 1 - drop + EPS, cyw); w = box.x1 - box.x0; h = box.y1 - box.y0; }
    else if (dx) { pos = new THREE.Vector3(cxw + dx * (hx + EPS), z + 0.5, cyw); w = box.y1 - box.y0; h = 1; }
    else { pos = new THREE.Vector3(cxw, z + 0.5, cyw + dy * (hy + EPS)); w = box.x1 - box.x0; h = 1; }
    Q.setFromUnitVectors(Z, n);
    if (spin && dz > 0) Q.multiply(new THREE.Quaternion().setFromAxisAngle(Z, spin));
    let sx = w * scale - inset * 2, sy = h * scale - inset * 2;
    if (toward) {

        const t = new THREE.Vector3(toward[0], toward[2], toward[1]);
        const ux = new THREE.Vector3(1, 0, 0).applyQuaternion(Q), uy = new THREE.Vector3(0, 1, 0).applyQuaternion(Q);
        if (Math.abs(ux.dot(t)) > 0.5) { pos.addScaledVector(ux, Math.sign(ux.dot(t)) * Math.abs(sx) / 4); sx = Math.abs(sx) / 2 * Math.sign(ux.dot(t)); }
        else if (Math.abs(uy.dot(t)) > 0.5) {

            Q.multiply(new THREE.Quaternion().setFromAxisAngle(Z, Math.sign(uy.dot(t)) * Math.PI / 2));
            pos.addScaledVector(uy, Math.sign(uy.dot(t)) * Math.abs(sy) / 4);
            [sx, sy] = [Math.abs(sy) / 2, Math.abs(sx)];
        }
    }
    return new THREE.Matrix4().compose(pos, Q.clone(), new THREE.Vector3(sx, sy, 1));
}
