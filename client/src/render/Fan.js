import * as THREE from 'three';
import { CLOCK } from './Holo.js';
import { TINT } from '../ui/Palette.js';
import { overlayHeightAt } from './Ground.js';
import { castRay, blocksSight } from '../../../shared/voxel/Raycast.js';

const STEP = 0.32, LIFT = 0.07, CHEST_UP = 2.05;

function floorAt(store, x, y, last, cut) {
    const cx = Math.floor(x), cy = Math.floor(y);
    if (cx < 0 || cy < 0 || cx >= store.width || cy >= store.depth) return null;
    const list = store.surfaces ? store.surfaces(cx, cy) : [store.surfaceNear(cx, cy, last)];
    let best = null; for (const s of list) if (s && s.z + 1 < cut && (s.headroom ?? 2) >= 1 && (!best || Math.abs(s.z - last) < Math.abs(best.z - last))) best = s;
    return best;
}

export function lookout(battle, eyes, ground) {
    const store = battle.store, BINS = 900, maps = eyes.map(() => new Map()), exact = new Map();
    const deep = (e, i, bin, far) => {
        const m = maps[i]; let t = m.get(bin); if (t != null) return t;
        const a = (bin + 0.5) / BINS * Math.PI * 2, to = { x: e.x + Math.cos(a) * far, y: e.y + Math.sin(a) * far, h: ground + CHEST_UP };
        const r = castRay(store, e, to, { blocks: (s, x, y, z) => blocksSight(s, x, y, z) || battle.field.isSmoke(x, y, z) });
        t = r.hit ? Math.hypot(r.point.x - e.x, r.point.y - e.y) : Infinity; m.set(bin, t); return t;
    };
    return (x, y, z, far = 40) => eyes.some((e, i) => {
        const dx = x - e.x, dy = y - e.y, d = Math.hypot(dx, dy);
        if (Math.abs(z - ground) < 0.35) return d <= deep(e, i, Math.floor(((Math.atan2(dy, dx) / (Math.PI * 2)) % 1 + 1) % 1 * BINS), far) + 0.05;
        const k = `${i}:${Math.round(x * 3)},${Math.round(y * 3)},${Math.round(z * 4)}`; let s = exact.get(k);
        if (s == null) { s = battle.sightLine(e, { x, y, h: z + CHEST_UP }); exact.set(k, s); } return s;
    });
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

export function watchWedge(battle, unit, sector, { eyes = null, seen = null, cut = Infinity, clipping = null, strong = 1 } = {}) {
    const eye = battle.eye(unit), a = Math.atan2(sector.dy, sector.dx), look = seen || lookout(battle, eyes || [eye], unit.z);
    const g = polar(battle.store, { x: eye.x, y: eye.y, z: unit.z, radius: sector.range, a0: a - sector.halfAngle, a1: a + sector.halfAngle, cut, seen: look });
    const mesh = made(g, fanMaterial(unit.side === 'enemy' ? TINT.danger : TINT.watch, { fill: 0.2 * strong, line: 0.95 * strong, clipping }), 43);
    mesh.userData.watchWedge = sector.range; return mesh;
}

export function blastDisc(store, centre, radius, color, { fill = 0.26 } = {}) {
    const g = polar(store, { x: centre.x, y: centre.y, z: centre.h - 1.1, radius, a0: 0, a1: Math.PI * 2 });
    const mesh = made(g, fanMaterial(color, { fill, line: 0.9, wide: 0.07, through: true }), 19); mesh.userData.blastDisc = radius; return mesh;
}
