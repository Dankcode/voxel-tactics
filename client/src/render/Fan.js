import * as THREE from 'three';
import { CLOCK } from './Holo.js';
import { TINT } from '../ui/Palette.js';
import { overlayHeightAt } from './Ground.js';
import { castRay, blocksSight } from '../../../shared/voxel/Raycast.js';

export const BLEND = { value: 1 };
const STEP = 0.32, LIFT = 0.07, CHEST_UP = 2.05, HEAD_UP = 2.5, REST = 0.6;

function floorAt(store, x, y, last, cut, listAt = null) {
    const cx = Math.floor(x), cy = Math.floor(y);
    if (cx < 0 || cy < 0 || cx >= store.width || cy >= store.depth) return null;
    const list = listAt ? listAt(cx, cy) : store.surfaces ? store.surfaces(cx, cy) : [store.surfaceNear(cx, cy, last)];
    let best = null; for (const s of list) if (s && s.z + 1 < cut && (s.headroom ?? 2) >= 1 && (!best || Math.abs(s.z - last) < Math.abs(best.z - last))) best = s;
    return best;
}

export function lookout(battle, eyes, ground) {
    const store = battle.store, BINS = 900, maps = eyes.map(() => [new Map(), new Map()]), exact = new Map();
    const deep = (e, i, bin, far, up) => {
        const m = maps[i][up === HEAD_UP ? 1 : 0]; let t = m.get(bin); if (t != null) return t;
        const a = (bin + 0.5) / BINS * Math.PI * 2, to = { x: e.x + Math.cos(a) * far, y: e.y + Math.sin(a) * far, h: ground + up };
        const r = castRay(store, e, to, { blocks: (s, x, y, z) => blocksSight(s, x, y, z) || battle.field.isSmoke(x, y, z) });
        t = r.hit ? Math.hypot(r.point.x - e.x, r.point.y - e.y) : Infinity; m.set(bin, t); return t;
    };
    const look = (x, y, z, far = 40) => eyes.some((e, i) => {
        const dx = x - e.x, dy = y - e.y, d = Math.hypot(dx, dy);
        if (Math.abs(z - ground) < 0.35) { const bin = Math.floor(((Math.atan2(dy, dx) / (Math.PI * 2)) % 1 + 1) % 1 * BINS); return d <= deep(e, i, bin, far, CHEST_UP) + 0.05 || d <= deep(e, i, bin, far, HEAD_UP) + 0.05; }
        const k = `${i}:${Math.round(x * 3)},${Math.round(y * 3)},${Math.round(z * 4)}`; let s = exact.get(k);
        if (s == null) { s = battle.sightLine(e, { x, y, h: z + CHEST_UP }) || battle.sightLine(e, { x, y, h: z + HEAD_UP }); exact.set(k, s); } return s;
    });
    look.air = (x, y, h) => eyes.some(e => battle.sightLine(e, { x, y, h }));
    return look;
}

export function polar(store, { x, y, z, radius, a0, a1, cut = Infinity, seen = null }) {
    const span = a1 - a0, n = Math.max(24, Math.min(220, Math.ceil(span * radius / 0.3))), m = Math.max(4, Math.ceil(radius / STEP)), W = m + 1;
    const h = new Float32Array((n + 1) * W), f = new Float32Array((n + 1) * W), end = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) {
        const a = a0 + span * i / n, c = Math.cos(a), s = Math.sin(a); let last = z, top = overlayHeightAt(x, y, z);
        end[i] = Math.min(radius, c > 1e-6 ? (store.width - 0.02 - x) / c : c < -1e-6 ? (0.02 - x) / c : radius, s > 1e-6 ? (store.depth - 0.02 - y) / s : s < -1e-6 ? (0.02 - y) / s : radius);
        for (let j = 0; j <= m; j++) {
            const r = Math.min(end[i], radius * j / m), px = x + c * r, py = y + s * r, q = floorAt(store, px, py, last, cut);
            if (q) { last = q.z; top = overlayHeightAt(px, py, q.z); }
            h[i * W + j] = top; f[i * W + j] = q && (!seen || seen(px, py, q.z)) ? 1 : 0;
        }
    }
    if (seen) for (let pass = 0; pass < 2; pass++) {
        const g = f.slice();
        for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
            let t = 0, w = 0; for (const [di, dj, k] of [[0, 0, 2], [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1]]) { const p = Math.max(0, Math.min(n, i + di)), q = Math.max(0, Math.min(m, j + dj)); t += g[p * W + q] * k; w += k; }
            f[i * W + j] = t / w;
        }
    }
    const pos = [], at = [], idx = [], round = span > Math.PI * 1.99;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
        const a = a0 + span * i / n, r = Math.min(end[i], radius * j / m), side = round ? radius : r * Math.sin(Math.min(Math.PI / 2, span * Math.min(i, n - i) / n));
        pos.push(x + Math.cos(a) * r, h[i * W + j] + LIFT, y + Math.sin(a) * r); at.push(Math.min(side, end[i] - r), f[i * W + j], r / radius);
        if (i < n && j < m) { const k = i * W + j, hs = [h[k], h[k + 1], h[k + W], h[k + W + 1]]; if (Math.max(...hs) - Math.min(...hs) < 1.25 && f[k] + f[k + 1] + f[k + W] + f[k + W + 1] > 0) idx.push(k, k + 1, k + W, k + 1, k + W + 1, k + W); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(idx);
    return g;
}

export function fanMaterial(color, { fill = 0.16, line = 0.9, wide = 0.09, clipping = null, through = false } = {}) {
    const m = new THREE.ShaderMaterial({
        uniforms: { uTime: CLOCK, uColor: color.isColor ? { value: color } : color, uFill: { value: fill }, uLine: { value: line }, uWide: { value: wide } },
        vertexShader: `attribute vec3 aAt; varying vec3 vAt;
            #include <clipping_planes_pars_vertex>
            void main(){ vAt = aAt; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
            #include <clipping_planes_vertex>
            }`,
        fragmentShader: `uniform vec3 uColor; uniform float uFill; uniform float uLine; uniform float uWide; varying vec3 vAt;
            #include <clipping_planes_pars_fragment>
            void main(){
            #include <clipping_planes_fragment>
            float d = vAt.x, k = vAt.y - 0.5, fd = fwidth(d) + 1e-4, fk = fwidth(k) + 1e-4;
            float in_ = smoothstep(-fk, fk, k), edge = 1.0 - smoothstep(uWide - fd, uWide + fd, d), cut = (1.0 - smoothstep(1.2, 2.4, abs(k) / fk)) * step(vAt.y, 0.98);
            float glow = pow(clamp(1.0 - d / 0.9, 0.0, 1.0), 2.0) * 0.25;
            float a = in_ * (uFill * (0.75 + 0.5 * vAt.z) + glow * uLine + max(edge, cut * 0.75) * uLine);
            if (a < 0.004) discard;
            gl_FragColor = vec4(mix(uColor, vec3(1.0), edge * 0.15), min(1.0, a));
            #include <colorspace_fragment>
            }`,
        transparent: true, depthWrite: false, depthTest: !through, side: THREE.DoubleSide, toneMapped: false, clipping: !!clipping, clippingPlanes: clipping || null, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
    });
    return m;
}
const made = (g, m, order) => { const mesh = new THREE.Mesh(g, m); mesh.renderOrder = order; mesh.userData.ownedMaterial = true; mesh.userData.noAO = true; return mesh; };

function sweep(battle, unit, sector, look, cut) {
    const store = battle.store, eye = battle.eye(unit), x = eye.x, y = eye.y, radius = sector.range, mid = Math.atan2(sector.dy, sector.dx), a0 = mid - sector.halfAngle, span = sector.halfAngle * 2;
    const n = Math.max(24, Math.min(150, Math.ceil(span * radius / 0.34))), m = Math.max(4, Math.ceil(radius / STEP)), W = m + 1, N = (n + 1) * W;
    const px = new Float32Array(N), py = new Float32Array(N), h = new Float32Array(N), f = new Float32Array(N), r = new Float32Array(N), full = new Uint8Array(N), end = new Float32Array(n + 1), foot = new Float32Array(N), known = new Map();
    const listAt = store.surfaces ? (cx, cy) => { const k = cy * store.width + cx; let l = known.get(k); if (!l) known.set(k, l = store.surfaces(cx, cy)); return l; } : null;
    const terrace = (qx, qy, c, s, z, left) => { let at = z; for (let d = STEP * 2; d <= 2.6; d += STEP * 2) { if (d > left) return d > 1; const q = floorAt(store, qx + c * d, qy + s * d, at, cut, listAt); if (!q || Math.abs(q.z - at) > REST) return false; at = q.z; } return true; };
    for (let i = 0; i <= n; i++) {
        const a = a0 + span * i / n, c = Math.cos(a), s = Math.sin(a); let ground = unit.z, top = overlayHeightAt(x, y, unit.z), up = 0;
        end[i] = Math.min(radius, c > 1e-6 ? (store.width - 0.02 - x) / c : c < -1e-6 ? (0.02 - x) / c : radius, s > 1e-6 ? (store.depth - 0.02 - y) / s : s < -1e-6 ? (0.02 - y) / s : radius);
        for (let j = 0; j <= m; j++) {
            const k = i * W + j, d = Math.min(end[i], radius * j / m), qx = x + c * d, qy = y + s * d, q = floorAt(store, qx, qy, ground, cut, listAt); let z = ground;
            if (q && Math.abs(q.z - ground) <= REST) { ground = z = q.z; top = overlayHeightAt(qx, qy, q.z); up = 0; }
            else if (q) { z = q.z; if (q.z < ground || !up && terrace(qx, qy, c, s, q.z, end[i] - d) || ++up * STEP > 2.6) { ground = q.z; top = overlayHeightAt(qx, qy, q.z); up = 0; } }
            full[k] = !q || up ? 1 : 0; px[k] = qx; py[k] = qy; h[k] = top; r[k] = d; foot[k] = z; f[k] = look(qx, qy, z) || z !== ground && look(qx, qy, ground) ? 1 : 0;
        }
    }
    const close = (count, step, start) => { let last = -99; for (let q = 0; q < count; q++) if (f[start + q * step]) { if (q - last > 1 && q - last <= 3) for (let k = last + 1; k < q; k++) f[start + k * step] = 1; last = q; } };
    for (let i = 0; i <= n; i++) close(W, 1, i * W); for (let j = 0; j <= m; j++) close(n + 1, W, j);
    return { n, m, W, px, py, h, f, r, end, full, span, radius, foot, listAt, width: store.width, z: unit.z, eye };
}
function smooth(src, n, m, W, passes) {
    let f = src; for (let pass = 0; pass < passes; pass++) {
        const g = f; f = new Float32Array(g.length);
        for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const k = i * W + j; f[k] = (g[k] * 2 + g[i < n ? k + W : k] + g[i ? k - W : k] + g[j < m ? k + 1 : k] + g[j ? k - 1 : k]) / 6; }
    }
    return f;
}
const APART = 1.9, LEVELS = 12;
export function watchLevels(field, look) {
    const { n, m, W, px, py, r, foot, listAt, width } = field, N = px.length; if (!listAt) return [];
    const cells = new Map(), spots = new Map();
    for (let k = 0; k < N; k++) {
        if (r[k] < 0.6) continue; const cx = Math.floor(px[k]), cy = Math.floor(py[k]), id = cy * width + cx; if (spots.has(id)) continue; const own = [];
        for (const s of listAt(cx, cy)) if (s && (s.headroom ?? 2) >= 1 && Math.abs(s.z - foot[k]) >= APART) own.push({ id, cx, cy, z: s.z, seen: look(cx + 0.5, cy + 0.5, s.z) ? 1 : 0, group: null });
        spots.set(id, own); if (own.some(o => o.seen)) cells.set(id, own);
    }
    const levels = [];
    for (const own of cells.values()) for (const first of own) {
        if (first.group || !first.seen) continue; const at = new Map([[first.id, first]]), queue = [first]; let count = 0; first.group = at;
        for (let q = 0; q < queue.length; q++) { const c = queue[q]; count += c.seen; for (const id of [c.id + 1, c.id - 1, c.id + width, c.id - width]) { if (at.has(id)) continue; const near = spots.get(id)?.find(o => !o.group && Math.abs(o.z - c.z) <= 0.7); if (near) { near.group = at; at.set(id, near); queue.push(near); } } }
        if (count >= 3) levels.push({ at, count, z: queue.filter(c => c.seen).reduce((t, c) => t + c.z, 0) / count });
    }
    return levels.sort((a, b) => b.count - a.count).slice(0, LEVELS);
}
function levelField(field, level) {
    const { n, m, W, px, py, r, width } = field, N = px.length, h = new Float32Array(N).fill(NaN), f = new Float32Array(N), full = new Uint8Array(N), cell = (x, y) => level.at.get(y * width + x);
    for (let k = 0; k < N; k++) {
        const own = r[k] >= 0.6 && cell(Math.floor(px[k]), Math.floor(py[k])); if (!own) continue;
        const gx = px[k] - 0.5, gy = py[k] - 0.5, x = Math.floor(gx), y = Math.floor(gy), u = gx - x, v = gy - y, at = (a, b) => (cell(a, b) || own).seen;
        h[k] = overlayHeightAt(px[k], py[k], own.z); f[k] = (at(x, y) * (1 - u) + at(x + 1, y) * u) * (1 - v) + (at(x, y + 1) * (1 - u) + at(x + 1, y + 1) * u) * v;
    }
    for (let pass = 0; pass < 2; pass++) { const g = h.slice(); for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const k = i * W + j; if (!Number.isNaN(g[k])) continue; for (const q of [i && k - W, i < n && k + W, j && k - 1, j < m && k + 1]) if (q !== false && !Number.isNaN(g[q])) { h[k] = g[q]; break; } } }
    for (let k = 0; k < N; k++) if (Number.isNaN(h[k])) h[k] = level.z + 1;
    return { ...field, h, f, full, extra: true };
}
const RISE = 5, STOREY = 3, ROWS = 7;
export function watchCurtain(field, look, top) {
    const { n, m, W, px, py, h, f, r, end, eye, z } = field, air = look.air || ((x, y, up) => look(x, y, up - 1 - CHEST_UP)), pos = [], at = [], rim = [], idx = [], base = z + 1;
    const strip = (list, corner) => {
        const first = pos.length / 3;
        list.forEach((k, c) => {
            const low = h[k], high = Math.max(low + 1.6, Math.min(top, eye.h + 0.25 + r[k] * 0.5)), side = Math.min(corner[0] ? Math.hypot(px[k] - px[list[0]], py[k] - py[list[0]]) : 99, corner[1] ? Math.hypot(px[k] - px[list.at(-1)], py[k] - py[list.at(-1)]) : 99), inward = 0.12 / Math.max(0.12, r[k]);
            const qx = px[k] + (eye.x - px[k]) * inward, qy = py[k] + (eye.y - py[k]) * inward;
            for (let row = 0; row < ROWS; row++) { const t = row / (ROWS - 1), up = low + (high - low) * t; pos.push(px[k], up, py[k]); at.push(t, row === 0 ? Math.max(f[k], air(qx, qy, up + 0.6) ? 1 : 0) : air(qx, qy, up) ? 1 : 0, up - base); rim.push(side, corner[0] ? 1 : Math.min(1, Math.max(0, r[k] - 0.7) / 3)); }
            if (c) for (let row = 0; row < ROWS - 1; row++) { const b = first + c * ROWS + row, a = b - ROWS; idx.push(a, b, a + 1, b, b + 1, a + 1); }
        });
    };
    const along = i => { const list = []; for (let j = 0; j <= m; j += 2) if (r[i * W + j] >= 0.7) list.push(i * W + j); if (m % 2) list.push(i * W + m); return list; }, arc = []; for (let i = 0; i <= n; i += 2) arc.push(i * W + m); if (n % 2) arc.push(n * W + m);
    strip(along(0), [false, true]); strip(along(n), [false, true]); strip(arc, [true, true]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aRim', new THREE.Float32BufferAttribute(rim, 2)); g.setIndex(idx); return g;
}
function join(list) {
    if (list.length === 1) return list[0]; const g = new THREE.BufferGeometry(), idx = []; let base = 0;
    for (const o of list) { for (const i of o.index.array) idx.push(i + base); base += o.getAttribute('position').count; }
    for (const name of Object.keys(list[0].attributes)) { const size = list[0].getAttribute(name).itemSize, all = new Float32Array(base * size); let at = 0; for (const o of list) { all.set(o.getAttribute(name).array, at); at += o.getAttribute(name).array.length; } g.setAttribute(name, new THREE.BufferAttribute(all, size)); }
    g.setIndex(idx); for (const o of list) o.dispose(); return g;
}
export function watchSheet({ n, m, W, px, py, h, f, r, end, span, extra = false }) {
    const soft = smooth(f, n, m, W, 2), pos = new Float32Array(px.length * 3), at = new Float32Array(px.length * 3), idx = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
        const k = i * W + j, side = r[k] * Math.sin(Math.min(Math.PI / 2, span * Math.min(i, n - i) / n)); pos.set([px[k], h[k] + LIFT, py[k]], k * 3); at.set([Math.min(side, end[i] - r[k]), soft[k], extra ? 0 : 1], k * 3);
        if (i < n && j < m && (!extra || soft[k] + soft[k + 1] + soft[k + W] + soft[k + W + 1] > 0.05) && Math.max(h[k], h[k + 1], h[k + W], h[k + W + 1]) - Math.min(h[k], h[k + 1], h[k + W], h[k + W + 1]) < 1.25) idx.push(k, k + 1, k + W, k + 1, k + W + 1, k + W);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aAt', new THREE.BufferAttribute(at, 3)); g.setIndex(idx); return g;
}
export function watchBlock({ n, m, W, px, py, h, f, r, full }, { reach = 9, under = 0.45, over = 2.15 } = {}) {
    const lit = new Uint8Array(f.length); for (let i = 0; i <= n; i++) { let far = -99, solid = false; for (let j = 0; j <= m; j++) { const k = i * W + j; if (f[k] > 0.5) { far = j; solid = true; } else if (j - far > 1) solid &&= !!full[k] && j - far <= reach; lit[k] = f[k] > 0.5 || solid ? 1 : 0; } }
    const low = h.slice(), high = h.slice();
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const k = i * W + j; for (let d = -4; d <= 4; d++) { const q = i * W + Math.max(0, Math.min(m, j + d)); low[k] = Math.min(low[k], h[q]); high[k] = Math.max(high[k], h[q]); } }
    const N = h.length, pos = new Float32Array(N * 6), idx = [], on = (i, j) => i >= 0 && j >= 0 && i < n && j < m && (!r || r[i * W + j] >= 0.6) && lit[i * W + j] + lit[i * W + j + 1] + lit[(i + 1) * W + j] + lit[(i + 1) * W + j + 1] >= 3;
    for (let k = 0; k < N; k++) pos.set([px[k], low[k] - under, py[k], px[k], high[k] + over, py[k]], k * 6);
    const wall = (a, b) => idx.push(b * 2, a * 2, a * 2 + 1, b * 2, a * 2 + 1, b * 2 + 1);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
        if (!on(i, j)) continue; const a = i * W + j, b = a + 1, d = a + W, c = d + 1;
        idx.push(a * 2, b * 2, d * 2, b * 2, c * 2, d * 2, a * 2 + 1, d * 2 + 1, b * 2 + 1, b * 2 + 1, d * 2 + 1, c * 2 + 1);
        if (!on(i - 1, j)) wall(a, b); if (!on(i, j + 1)) wall(b, c); if (!on(i + 1, j)) wall(c, d); if (!on(i, j - 1)) wall(d, a);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}

const WEDGE_VERT = `attribute vec3 aAt; varying vec3 vAt; varying vec2 vW;
    #include <clipping_planes_pars_vertex>
    void main(){ vAt = aAt; vW = position.xz; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
    #include <clipping_planes_vertex>
    }`;
const WEDGE_FRAG = `uniform vec3 uColor; uniform float uStrong; uniform float uBack; uniform float uBlend; varying vec3 vAt; varying vec2 vW;
    #include <clipping_planes_pars_fragment>
    void main(){
    #include <clipping_planes_fragment>
    float d = vAt.x, k = vAt.y - 0.5, fd = fwidth(d) + 1e-4, fk = fwidth(k) + 1e-4, seen = smoothstep(-fk, fk, k);
    float edge = 1.0 - smoothstep(0.1 - fd, 0.1 + fd, d), cut = (1.0 - smoothstep(1.0, 2.2, abs(k) / fk)) * step(0.02, vAt.y) * step(vAt.y, 0.98), glow = pow(clamp(1.0 - d / 1.1, 0.0, 1.0), 2.0) * 0.22;
    float row = (vW.x + vW.y) * 1.6, fr = fwidth(row) + 1e-4, hatch = 1.0 - smoothstep(0.07, 0.07 + fr, abs(fract(row) - 0.5)); hatch *= 1.0 - smoothstep(0.3, 0.7, fr);
    float open = mix(glow, 0.13 + glow, uBack) * uBlend + max(edge, cut * 0.6), shut = (0.02 + hatch * 0.1) * uBlend + edge * 0.5, a = mix(shut * vAt.z, open, seen) * mix(1.0, 0.5, uBack) * uStrong;
    if (a < 0.004) discard;
    gl_FragColor = vec4(mix(uColor, vec3(1.0), edge * 0.15 * seen), min(1.0, a));
    #include <colorspace_fragment>
    }`;
function wedgeSkin(color, strong, back, clipping) {
    return new THREE.ShaderMaterial({ uniforms: { uColor: color, uStrong: { value: strong }, uBack: { value: back ? 1 : 0 }, uBlend: BLEND }, vertexShader: WEDGE_VERT, fragmentShader: WEDGE_FRAG, transparent: true, depthWrite: false, depthFunc: back ? THREE.GreaterDepth : THREE.LessEqualDepth, side: THREE.DoubleSide, toneMapped: false, clipping: !!clipping, clippingPlanes: clipping || null, polygonOffset: !back, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
}
function curtainSkin(color, strong) {
    return new THREE.ShaderMaterial({
        uniforms: { uColor: color, uStrong: { value: strong }, uBlend: BLEND, uTime: CLOCK },
        vertexShader: 'attribute vec3 aAt; attribute vec2 aRim; varying vec3 vAt; varying vec2 vRim; void main(){ vAt = aAt; vRim = aRim; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform vec3 uColor; uniform float uStrong; uniform float uBlend; uniform float uTime; varying vec3 vAt; varying vec2 vRim;
            void main(){
            float up = clamp(1.0 - vAt.x, 0.0, 1.0), seen = smoothstep(0.25, 0.75, vAt.y), h = vAt.z / ${STOREY.toFixed(1)}, fh = fwidth(h) + 1e-4;
            float ring = (1.0 - smoothstep(0.012, 0.012 + fh * 1.5, abs(fract(h + 0.5) - 0.5))) * step(0.3, h), post = 1.0 - smoothstep(0.04, 0.04 + fwidth(vRim.x) * 1.5 + 1e-4, vRim.x);
            float drift = 0.85 + 0.15 * sin(vAt.z * 2.4 - uTime * 1.3), a = seen * vRim.y * vRim.y * uStrong * ((0.2 * pow(up, 1.25) * drift + 0.02 * smoothstep(0.0, 0.2, up)) * uBlend + ring * 0.16 * step(0.8, uStrong) * smoothstep(0.0, 0.45, up) + post * 0.42 * up);
            if (a < 0.004) discard;
            gl_FragColor = vec4(mix(uColor, vec3(1.0), post * 0.12), min(1.0, a));
            #include <colorspace_fragment>
            }`,
        transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false
    });
}
function hintSkin(color, clipping) {
    return new THREE.ShaderMaterial({ uniforms: { uColor: color, uBlend: BLEND }, vertexShader: WEDGE_VERT, fragmentShader: `uniform vec3 uColor; uniform float uBlend; varying vec3 vAt; varying vec2 vW;
        #include <clipping_planes_pars_fragment>
        void main(){
        #include <clipping_planes_fragment>
        float fd = fwidth(vAt.x) + 1e-4, edge = 1.0 - smoothstep(0.045 - fd, 0.045 + fd, vAt.x), soft = pow(clamp(1.0 - vAt.x / 0.8, 0.0, 1.0), 2.0), seen = smoothstep(0.3, 0.7, vAt.y);
        float a = edge * mix(0.1, 0.26, seen) * (0.35 + 0.65 * uBlend) + (0.03 + soft * 0.05) * seen * uBlend;
        if (a < 0.004) discard;
        gl_FragColor = vec4(uColor, a);
        #include <colorspace_fragment>
        }`, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, clipping: !!clipping, clippingPlanes: clipping || null, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
}
let eye = null;
function eyeTexture() {
    if (eye) return eye; const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'); g.translate(48, 48); g.lineJoin = 'round';
    const lid = () => { g.beginPath(); g.moveTo(-38, 0); g.quadraticCurveTo(0, -42, 38, 0); g.quadraticCurveTo(0, 42, -38, 0); g.closePath(); };
    lid(); g.lineWidth = 15; g.strokeStyle = 'rgba(0,0,0,.55)'; g.stroke(); g.fillStyle = 'rgba(8,10,14,.5)'; g.fill(); lid(); g.lineWidth = 6.5; g.strokeStyle = '#fff'; g.stroke(); g.beginPath(); g.arc(0, 0, 10.5, 0, 7); g.fillStyle = '#fff'; g.fill();
    eye = new THREE.CanvasTexture(c); eye.colorSpace = THREE.SRGBColorSpace; return eye;
}
export function watchEye(unit, size = 0.03) {
    const m = new THREE.SpriteMaterial({ map: typeof document === 'undefined' ? null : eyeTexture(), transparent: true, depthTest: false, depthWrite: false, toneMapped: false, sizeAttenuation: false, opacity: 0.9 }); m.color = (unit.side === 'enemy' ? TINT.danger : TINT.watch).value;
    const s = new THREE.Sprite(m); s.name = 'eye'; s.scale.set(size, size, 1); s.center.set(0.5, 0); s.position.set((unit.at?.x ?? unit.x + 0.5), unit.z + 1 + 2.25, (unit.at?.y ?? unit.y + 0.5)); s.renderOrder = 46; s.userData.noAO = true; s.raycast = () => {}; return s;
}
export function watchHint(battle, unit, sector, { eyes = null, seen = null, cut = Infinity, clipping = null } = {}) {
    const field = sweep(battle, unit, sector, seen || lookout(battle, eyes || [battle.eye(unit)], unit.z), cut), sheet = watchSheet(field), group = new THREE.Group(), line = made(sheet, hintSkin(unit.side === 'enemy' ? TINT.danger : TINT.watch, clipping), 41), icon = watchEye(unit);
    line.name = 'hint'; line.raycast = () => {}; line.frustumCulled = false; group.add(line, icon); group.userData.watchHint = sector.range; group.userData.noAO = true;
    group.free = () => { sheet.dispose(); line.material.dispose(); icon.material.dispose(); }; return group;
}
let turn = 0;
export function watchWedge(battle, unit, sector, { eyes = null, seen = null, cut = Infinity, clipping = null, strong = 1 } = {}) {
    const look = seen || lookout(battle, eyes || [battle.eye(unit)], unit.z), field = sweep(battle, unit, sector, look, cut), color = unit.side === 'enemy' ? TINT.danger : TINT.watch;
    const levels = watchLevels(field, look), shown = levels.filter(l => l.z + 1 < cut).map(l => levelField(field, l)), top = Math.min(unit.z + 13, Math.max(unit.z + 1 + RISE, ...levels.map(l => l.z + 1 + 2.4)));
    const group = new THREE.Group(), sheet = join([field, ...shown].map(watchSheet)), block = join([field, ...shown].map(q => watchBlock(q, q.extra ? { reach: 0 } : {}))), curtain = watchCurtain(field, look, top), order = 40 + (turn = (turn + 1) % 90) * 0.01;
    const count = (side, op) => new THREE.MeshBasicMaterial({ side, colorWrite: false, depthWrite: false, transparent: true, stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilZFail: op });
    const paint = new THREE.ShaderMaterial({
        uniforms: { uColor: color, uFill: { value: 0.15 * strong }, uBlend: BLEND }, vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `uniform vec3 uColor; uniform float uFill; uniform float uBlend; void main(){ gl_FragColor = vec4(uColor, uFill * uBlend);
            #include <colorspace_fragment>
            }`,
        side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.ZeroStencilOp, stencilZFail: THREE.ZeroStencilOp, stencilZPass: THREE.ZeroStencilOp
    });
    group.add(made(block, count(THREE.BackSide, THREE.IncrementWrapStencilOp), order), made(block, count(THREE.FrontSide, THREE.DecrementWrapStencilOp), order + 0.002), made(block, paint, order + 0.004), made(sheet, wedgeSkin(color, 0.95 * strong, true, clipping), 42), made(sheet, wedgeSkin(color, 0.95 * strong, false, clipping), 43), made(curtain, curtainSkin(color, strong), 44));
    ['back', 'front', 'paint', 'through', 'sheet', 'curtain'].forEach((name, i) => { group.children[i].name = name; });
    for (const o of group.children) { o.raycast = () => {}; o.frustumCulled = false; }
    group.userData.watchWedge = sector.range; group.userData.levels = levels.map(l => l.z); group.userData.noAO = true; group.free = () => { sheet.dispose(); block.dispose(); curtain.dispose(); for (const o of group.children) o.material.dispose(); }; return group;
}

export function blastDisc(store, centre, radius, color, { fill = 0.26 } = {}) {
    const g = polar(store, { x: centre.x, y: centre.y, z: centre.h - 1.1, radius, a0: 0, a1: Math.PI * 2 });
    const mesh = made(g, fanMaterial(color, { fill, line: 0.9, wide: 0.07, through: true }), 19); mesh.userData.blastDisc = radius; return mesh;
}
