import * as THREE from 'three';
import { CLOCK } from './Holo.js';
import { TINT } from '../ui/Palette.js';
import { polar } from './Fan.js';

const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _n = new THREE.Matrix3();

export function castOf(model) {
    const root = model?.root; if (!root) return null; root.updateWorldMatrix(true, true);
    const parts = [], shown = o => { for (let n = o; n && n !== root; n = n.parent) if (!n.visible) return false; return true; };
    root.traverse(o => {
        if (!o.isMesh || o.userData.xray || (Array.isArray(o.material) ? o.material[0] : o.material)?.transparent) return;
        if (o === model.fused) { for (const p of o.userData.parts) if (!p.gone && shown(p.node)) parts.push([p.mesh.geometry, _m.multiplyMatrices(p.node.matrixWorld, p.mesh.matrix).clone()]); }
        else if (!o.isSkinnedMesh && shown(o)) parts.push([o.geometry, o.matrixWorld.clone()]);
    });
    if (!parts.length) return null;
    let verts = 0, count = 0; for (const [g] of parts) { verts += g.attributes.position.count; count += g.index?.count ?? g.attributes.position.count; }
    const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), idx = new Uint32Array(count), home = _v.setFromMatrixPosition(root.matrixWorld).clone(); let at = 0, to = 0;
    for (const [g, m] of parts) {
        const p = g.attributes.position, q = g.attributes.normal; _n.getNormalMatrix(m); const flip = m.determinant() < 0;
        for (let i = 0; i < p.count; i++) { _v.fromBufferAttribute(p, i).applyMatrix4(m).sub(home).toArray(pos, (at + i) * 3); if (q) _v.fromBufferAttribute(q, i).applyMatrix3(_n).normalize().toArray(nor, (at + i) * 3); else nor[(at + i) * 3 + 1] = 1; }
        const n = g.index?.count ?? p.count; for (let i = 0; i < n; i++) { const k = flip ? i - i % 3 + (3 - i % 3) % 3 : i; idx[to++] = at + (g.index ? g.index.getX(k) : k); }
        at += p.count;
    }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setIndex(new THREE.BufferAttribute(idx, 1)); return out;
}
export function plainCast() {
    const g = new THREE.CapsuleGeometry(0.27, 1.15, 6, 14); g.translate(0, 0.86, 0); return g;
}

const SHAKE = `uniform float uTime; uniform float uSeed; varying vec3 vN; varying vec3 vE; varying vec3 vP;
    float roll(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
    void main(){ float tick = floor(uTime * 9.0) + uSeed, band = floor(position.y * 11.0), slip = step(0.9, roll(vec2(band, tick))) * (roll(vec2(tick, band)) - 0.5) * 0.26;
    vP = position; vec4 v = modelViewMatrix * vec4(position, 1.0); v.x += slip; vN = normalMatrix * normal; vE = -v.xyz; gl_Position = projectionMatrix * v;
    gl_Position.z = -gl_Position.w + (gl_Position.z + gl_Position.w) * 0.05; }`;
export function traceBody(geometry, seed = 0) {
    const uniforms = { uTime: CLOCK, uSeed: { value: seed % 97 }, uColor: TINT.danger, uStrong: { value: 1 } };
    const base = { uniforms, vertexShader: SHAKE, transparent: true, toneMapped: false };
    const solid = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ ...base, fragmentShader: 'void main(){ gl_FragColor = vec4(0.0); }', colorWrite: false, depthWrite: true }));
    const skin = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
        ...base, depthWrite: false, depthFunc: THREE.LessEqualDepth,
        fragmentShader: `uniform float uTime; uniform float uSeed; uniform vec3 uColor; uniform float uStrong; varying vec3 vN; varying vec3 vE; varying vec3 vP;
            float roll(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
            void main(){ vec3 n = normalize(vN), e = normalize(vE); float face = abs(dot(n, e)), rim = pow(1.0 - face, 2.2), tick = floor(uTime * 12.0);
            float grain = roll(floor(gl_FragCoord.xy / 2.0) + tick * 7.31), wave = smoothstep(0.86, 1.0, fract(vP.y * 0.42 - uTime * 0.38 + uSeed * 0.13)), row = 0.82 + 0.18 * sin(vP.y * 95.0);
            float a = clamp((0.3 + 0.24 * face) * row * mix(0.4, 1.3, grain) + rim * 0.9 + wave * 0.35, 0.0, 1.0); if (grain < 0.12 + 0.1 * (1.0 - uStrong)) a *= 0.35;
            float back = 0.42 * (1.0 - a), whole = a + back; gl_FragColor = vec4((mix(uColor, vec3(1.0), rim * 0.12 + wave * 0.22) * a + vec3(0.05, 0.0, 0.015) * back) / whole, whole * uStrong);
            #include <colorspace_fragment>
            }`
    }));
    solid.renderOrder = 58; skin.renderOrder = 59;
    const group = new THREE.Group(); for (const o of [solid, skin]) { o.raycast = () => {}; o.frustumCulled = false; o.userData.noAO = true; group.add(o); }
    group.userData.traceBody = true; group.userData.noAO = true; group.strong = uniforms.uStrong; group.free = () => { geometry.dispose(); solid.material.dispose(); skin.material.dispose(); }; return group;
}

function flatDisc(x, y, z, radius) {
    const g = new THREE.CircleGeometry(radius, 48).rotateX(-Math.PI / 2), p = g.attributes.position, at = []; for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)); at.push(radius - r, 1, r / radius); }
    g.translate(x, z + 1.07, y); g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 3)); return g;
}
export function guessArea(store, x, y, z, radius) {
    const g = store?.surfaces ? polar(store, { x, y, z, radius, a0: 0, a1: Math.PI * 2 }) : flatDisc(x, y, z, radius), strong = { value: 1 };
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: { uTime: CLOCK, uColor: TINT.danger, uStrong: strong }, vertexShader: 'attribute vec3 aAt; varying vec3 vAt; varying vec2 vW; void main(){ vAt = aAt; vW = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uTime; uniform vec3 uColor; uniform float uStrong; varying vec3 vAt; varying vec2 vW;
            float roll(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
            float mist(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(roll(i), roll(i + vec2(1.0, 0.0)), f.x), mix(roll(i + vec2(0.0, 1.0)), roll(i + 1.0), f.x), f.y); }
            void main(){ float r = vAt.z, fog = mist(vW * 1.1 + uTime * 0.22) * 0.6 + mist(vW * 2.7 - uTime * 0.35) * 0.4, grain = roll(floor(vW * 14.0) + floor(uTime * 7.0));
            float soft = 1.0 - smoothstep(0.3, 1.0, r + (fog - 0.5) * 0.35), ping = smoothstep(0.1, 0.0, abs(r - fract(uTime * 0.4))) * (1.0 - r) * 0.3;
            float a = soft * (0.1 + fog * 0.22 + grain * 0.1) + ping; if (a < 0.004) discard; gl_FragColor = vec4(uColor, min(0.75, a) * uStrong);
            #include <colorspace_fragment>
            }`,
        transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false
    }));
    mesh.renderOrder = 21; mesh.raycast = () => {}; mesh.userData.noAO = true; mesh.userData.guess = radius; mesh.strong = strong; mesh.free = () => { g.dispose(); mesh.material.dispose(); }; return mesh;
}
