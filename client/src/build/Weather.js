import * as THREE from 'three';
import { WEATHERS } from '../../../shared/content/hazards.js';

const SHEET = 1, LEAF = 2, RING = 3;
const KINDS = {
    rain: { n: 1100, size: 0.075, color: '#b9d2e2', fall: 13, drift: 0.05, top: 13, streak: 9 },
    splash: { n: 480, size: 0.42, color: '#cfe0ea', top: 1, shape: RING },
    snow: { n: 700, size: 0.1, color: '#f4f8fc', fall: 1, drift: 0.5, top: 11 },
    sleet: { n: 900, size: 0.05, color: '#ffffff', fall: 3, drift: 0.2, top: 10, streak: 15 },
    sand: { n: 1300, size: 0.07, color: '#fff0cf', fall: 0.5, drift: 0.3, top: 5, streak: 17 },
    ash: { n: 460, size: 0.09, color: '#8d8783', fall: 0.45, drift: 0.6, top: 11 },
    dust: { n: 420, size: 0.08, color: '#d9ba88', fall: 0.05, drift: 2.4, top: 5 },
    spores: { n: 320, size: 0.11, color: '#bfe08a', fall: -0.18, drift: 0.35, top: 7, glow: true },
    embers: { n: 300, size: 0.1, color: '#ff8a3c', fall: -0.7, drift: 0.5, top: 9, glow: true },
    fireflies: { n: 130, size: 0.13, color: '#ffe28a', fall: 0, drift: 0.5, top: 3.4, glow: true },
    petals: { n: 300, size: 0.24, color: '#efb9c6', fall: 0.5, drift: 0.9, top: 9, shape: LEAF },
    bubbles: { n: 260, size: 0.12, color: '#a8e6ee', fall: -0.5, drift: 0.25, top: 9 },
    paper: { n: 170, size: 0.5, color: '#efe6cc', fall: 0.4, drift: 0.7, top: 9, shape: SHEET },
    stars: { n: 240, size: 0.07, color: '#dfe6ff', fall: 0, drift: 0.05, top: 9, glow: true },
    mist: { n: 90, size: 9, color: '#dfe6e6', fall: 0, drift: 3.2, top: 3.4, soft: 0.125 }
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
const VERTEX = `
attribute float seed;
uniform float uTime, uTop, uFall, uDrift, uSize, uBase, uStreak, uPixel, uWind, uSpan, uShape;
uniform sampler2D uRoof; uniform vec3 uArea;
varying float vA, vSeed; varying vec2 vDir;
float cover(vec2 at) { return uArea.z > 0.5 && at.x > 0.0 && at.y > 0.0 && at.x < uArea.x && at.y < uArea.y ? texture2D(uRoof, at / uArea.xy).r * 31.875 : 0.0; }
void main() {
    vec3 p = position; float size = uSize; vSeed = seed; vDir = vec2(0.0, 1.0);
    if (uShape > 2.5) {
        float c = uTime * 1.4 + seed * 17.0, i = mod(floor(c), 61.0), age = fract(c);
        p.x = fract(sin((seed * 91.7 + i) * 12.71) * 4375.5453) * uArea.x; p.z = fract(sin((seed * 57.3 + i) * 31.17) * 4375.5453) * uArea.y;
        if (cover(p.xz) > 0.1) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
        p.y = uBase + 0.05; size *= 0.2 + age * 0.8; vA = (1.0 - age) * 0.8;
    } else {
        float speed = 0.7 + seed * 0.6, y = mod(p.y - uTime * uFall * speed, uTop);
        p.x += sin(uTime * 0.35 * (0.6 + seed) + seed * 40.0) * uDrift;
        if (uWind > 0.0) p.x = mod(p.x + 6.0 + uTime * uWind * speed, uSpan) - 6.0;
        p.z += cos(uTime * 0.27 * (0.6 + seed) + seed * 71.0) * uDrift; p.y = uBase + y;
        vA = smoothstep(0.0, 0.6, y) * smoothstep(uTop, uTop - 1.5, y) * (0.45 + 0.55 * abs(sin(uTime * (0.4 + seed) + seed * 9.0)));
        if (y < cover(p.xz)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
    }
    vec4 q = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * q;
    if (uStreak > 1.0) { vec4 e = modelViewMatrix * vec4(p + normalize(vec3(uWind, -uFall, 0.0)) * 0.2, 1.0); vec2 s = e.xy / -e.z - q.xy / -q.z; vDir = s / max(length(s), 1e-6); }
    gl_PointSize = max(1.5, size * uStreak * uPixel * (projectionMatrix[3][3] > 0.5 ? projectionMatrix[1][1] : projectionMatrix[1][1] / -q.z)) * 0.5;
}`;
const FRAGMENT = `
uniform vec3 uColor; uniform float uStreak, uSoft, uShape, uTime;
varying float vA, vSeed; varying vec2 vDir;
void main() {
    vec2 c = vec2(gl_PointCoord.x - 0.5, 0.5 - gl_PointCoord.y); vec3 color = uColor; float a;
    if (uShape > 2.5) { float r = length(vec2(c.x, c.y * 1.4)); a = smoothstep(0.5, 0.43, r) * smoothstep(0.27, 0.41, r); }
    else if (uShape > 0.5) {
        float t = uTime * (0.5 + vSeed * 0.7) + vSeed * 40.0, k = cos(t), s = sin(t), wide = max(0.25, abs(cos(t * 1.9 + vSeed * 9.0)));
        vec2 q = vec2((c.x * k + c.y * s) / wide, c.y * k - c.x * s); color *= 0.66 + 0.4 * wide;
        a = uShape > 1.5 ? smoothstep(0.42, 0.32, length(vec2(q.x * 1.6, q.y))) : smoothstep(0.3, 0.26, abs(q.x)) * smoothstep(0.41, 0.37, abs(q.y));
    } else {
        if (uStreak > 1.0) c = vec2(dot(c, vec2(-vDir.y, vDir.x)) * uStreak * 0.8, dot(c, vDir));
        float r = length(c); a = uSoft > 0.0 ? smoothstep(0.5, 0.0, r) * uSoft : smoothstep(0.5, 0.15, r) * 0.85;
    }
    if (a * vA < 0.004) discard; gl_FragColor = vec4(color, a * vA);
}`;
function particles(K, w, d, base, color, amount, wind, roof) {
    const n = Math.min(3200, Math.round(K.n * amount * Math.max(0.6, w * d / 1900))), pos = new Float32Array(n * 3), seed = new Float32Array(n), M = 6; let a = 7;
    const rnd = () => (a = a * 16807 % 2147483647) / 2147483647; for (let i = 0; i < n; i++) { pos[i * 3] = -M + rnd() * (w + 2 * M); pos[i * 3 + 1] = rnd() * K.top; pos[i * 3 + 2] = -M + rnd() * (d + 2 * M); seed[i] = rnd(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const set = { uTime: 0, uTop: K.top, uFall: K.fall || 0, uDrift: K.drift || 0, uSize: K.size, uBase: base, uColor: new THREE.Color(color || K.color), uStreak: K.streak || 1, uPixel: 900, uWind: wind, uSpan: w + 2 * M, uSoft: K.soft || 0, uShape: K.shape || 0, uRoof: roof, uArea: new THREE.Vector3(w, d, roof ? 1 : 0) };
    const uniforms = Object.fromEntries(Object.entries(set).map(([k, value]) => [k, { value }]));
    const points = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: K.glow ? THREE.AdditiveBlending : THREE.NormalBlending, vertexShader: VERTEX, fragmentShader: FRAGMENT }));
    points.frustumCulled = false; points.renderOrder = 4;
    points.onBeforeRender = r => { uniforms.uTime.value = performance.now() / 1000; uniforms.uPixel.value = r.domElement.height; };
    return points;
}
