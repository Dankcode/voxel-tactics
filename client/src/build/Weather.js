import * as THREE from 'three';
import { WEATHERS } from '../../../shared/content/hazards.js';

const KINDS = {
    snow: { n: 700, size: 0.1, color: '#f4f8fc', fall: 1, drift: 0.5, top: 11 }, ash: { n: 460, size: 0.09, color: '#8d8783', fall: 0.45, drift: 0.6, top: 11 }, rain: { n: 1100, size: 0.075, color: '#b9d2e2', fall: 13, drift: 0.05, top: 13, streak: 9 }, dust: { n: 420, size: 0.08, color: '#d9ba88', fall: 0.05, drift: 2.4, top: 5 },
    spores: { n: 320, size: 0.11, color: '#bfe08a', fall: -0.18, drift: 0.35, top: 7, glow: true }, embers: { n: 300, size: 0.1, color: '#ff8a3c', fall: -0.7, drift: 0.5, top: 9, glow: true }, fireflies: { n: 130, size: 0.13, color: '#ffe28a', fall: 0, drift: 0.5, top: 3.4, glow: true }, petals: { n: 280, size: 0.14, color: '#efb9c6', fall: 0.5, drift: 0.9, top: 9 }, bubbles: { n: 260, size: 0.12, color: '#a8e6ee', fall: -0.5, drift: 0.25, top: 9 }, paper: { n: 120, size: 0.22, color: '#e6dcc0', fall: 0.35, drift: 0.7, top: 9 }, stars: { n: 240, size: 0.07, color: '#dfe6ff', fall: 0, drift: 0.05, top: 9, glow: true },
    mist: { n: 90, size: 9, color: '#dfe6e6', fall: 0, drift: 3.2, top: 3.4, soft: 0.085 }
};
export const WEATHER_KINDS = Object.keys(KINDS);
export function shelter(store, base, texture = null) {
    const W = store.width, D = store.depth, data = texture?.image.data || new Uint8Array(W * D);
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        let top = 0; for (const { p, s } of store.bucket(x, y)) if (!p.broken && (p.kind === 'roof' || p.kind === 'floor' && (p.roof || p.deck || p.level > 0)) && s.box[0] <= x + 0.5 && s.box[2] >= x + 0.5 && s.box[1] <= y + 0.5 && s.box[3] >= y + 0.5) top = Math.max(top, s.z1 - base);
        data[y * W + x] = Math.min(255, Math.round(top * 8));
    }
    const t = texture || new THREE.DataTexture(data, W, D, THREE.RedFormat, THREE.UnsignedByteType); t.unpackAlignment = 1; t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}
export function buildWeather(id, w, d, base, color = null, roof = null) {
    const layers = WEATHERS[id]?.particles || (KINDS[id] ? [[id, null, 1]] : []), group = new THREE.Group(); if (!layers.length) return null;
    for (const [kind, tint, amount] of layers) group.add(particles(KINDS[kind], w, d, base, tint || color, amount, WEATHERS[id]?.wind || 0, roof));
    group.userData.dispose = () => { for (const p of group.children) { p.geometry.dispose(); p.material.dispose(); } roof?.dispose(); };
    return group;
}
function particles(K, w, d, base, color, amount, wind, roof) {
    const n = Math.min(3200, Math.round(K.n * amount * Math.max(0.6, w * d / 1900))), pos = new Float32Array(n * 3), seed = new Float32Array(n), M = 6; let a = 7;
    const rnd = () => (a = a * 16807 % 2147483647) / 2147483647; for (let i = 0; i < n; i++) { pos[i * 3] = -M + rnd() * (w + 2 * M); pos[i * 3 + 1] = rnd() * K.top; pos[i * 3 + 2] = -M + rnd() * (d + 2 * M); seed[i] = rnd(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const uniforms = { uTime: { value: 0 }, uTop: { value: K.top }, uFall: { value: K.fall }, uDrift: { value: K.drift }, uSize: { value: K.size }, uBase: { value: base }, uColor: { value: new THREE.Color(color || K.color) }, uStreak: { value: K.streak || 1 }, uPixel: { value: 900 }, uWind: { value: wind }, uSpan: { value: w + 2 * M }, uSoft: { value: K.soft || 0 }, uRoof: { value: roof }, uArea: { value: new THREE.Vector3(w, d, roof ? 1 : 0) } };
    const m = new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: K.glow ? THREE.AdditiveBlending : THREE.NormalBlending,
        vertexShader: 'attribute float seed; uniform float uTime, uTop, uFall, uDrift, uSize, uBase, uStreak, uPixel, uWind, uSpan; uniform sampler2D uRoof; uniform vec3 uArea; varying float vA; void main() { vec3 p = position; float y = mod(p.y - uTime * uFall * (0.7 + seed * 0.6), uTop); p.x += sin(uTime * 0.35 * (0.6 + seed) + seed * 40.0) * uDrift; if (uWind > 0.0) p.x = mod(p.x + 6.0 + uTime * uWind * (0.7 + seed * 0.6), uSpan) - 6.0; p.z += cos(uTime * 0.27 * (0.6 + seed) + seed * 71.0) * uDrift; p.y = uBase + y; vA = smoothstep(0.0, 0.6, y) * smoothstep(uTop, uTop - 1.5, y) * (0.45 + 0.55 * abs(sin(uTime * (0.4 + seed) + seed * 9.0))); if (uArea.z > 0.5 && p.x > 0.0 && p.z > 0.0 && p.x < uArea.x && p.z < uArea.y && y < texture2D(uRoof, p.xz / uArea.xy).r * 31.875) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; } vec4 q = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * q; gl_PointSize = max(1.5, uSize * uStreak * uPixel * (projectionMatrix[3][3] > 0.5 ? projectionMatrix[1][1] : projectionMatrix[1][1] / -q.z)) * 0.5; }',
        fragmentShader: 'uniform vec3 uColor; uniform float uStreak, uSoft; varying float vA; void main() { vec2 c = gl_PointCoord - 0.5; if (uStreak > 1.0) c.x *= uStreak * 0.8; float r = length(c), a = uSoft > 0.0 ? smoothstep(0.5, 0.0, r) * uSoft : smoothstep(0.5, 0.15, r) * 0.85; if (a * vA < 0.004) discard; gl_FragColor = vec4(uColor, a * vA); }' });
    const points = new THREE.Points(g, m); points.frustumCulled = false; points.renderOrder = 4;
    points.onBeforeRender = r => { uniforms.uTime.value = performance.now() / 1000; uniforms.uPixel.value = r.domElement.height; };
    return points;
}
