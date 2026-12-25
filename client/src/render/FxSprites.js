import * as THREE from 'three';

const BASE = '/assets/fx/';
export const SHEETS = Object.freeze({
    blast: { file: 'blast.webp', cols: 6, rows: 6, cap: 24 }, blastBig: { file: 'blast-big.webp', cols: 6, rows: 6, cap: 12 },
    fire: { file: 'fire.webp', cols: 6, rows: 6, cap: 560 }, smoke: { file: 'smoke.webp', cols: 4, rows: 4, cap: 760, smoke: true },
    dust: { file: 'dust.webp', cols: 4, rows: 4, cap: 160, smoke: true }, muzzle: { file: 'muzzle.webp', cols: 2, rows: 2, cap: 32 }, spark: { file: null, cols: 1, rows: 1, cap: 420 }
});

const VERT = `
attribute vec4 iPos;
attribute vec4 iVel;
attribute vec4 iSize;
attribute vec4 iAnim;
attribute vec4 iColor;
attribute vec4 iLook;
uniform float uTime; uniform float uCut; uniform vec2 uGrid;
varying vec2 vUvA; varying vec2 vUvB; varying float vBlend; varying vec4 vColor; varying vec2 vLook; varying vec2 vQuad; varying float vAge; varying float vRound;
#include <fog_pars_vertex>
vec2 cell(float f) { f = floor(f); return vec2(mod(f, uGrid.x), uGrid.y - 1.0 - floor(f / uGrid.x)); }
void main() {
    float t = uTime - iPos.w, life = iSize.w, endless = step(life, 0.0);
    float k = endless > 0.5 ? 0.0 : clamp(t / life, 0.0, 1.0);
    if (t < 0.0 || (endless < 0.5 && t >= life)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    float drag = 1.0 - exp(-2.2 * t);
    vec3 centre = iPos.xyz + (endless > 0.5 ? vec3(0.0) : iVel.xyz * (iLook.w == 1.0 ? t : drag / 2.2)) - vec3(0.0, 0.5 * iVel.w * t * t, 0.0);
    if (centre.y > uCut) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    float grow = 1.0 + iSize.z * (1.0 - pow(1.0 - k, 2.4));
    vec2 size = iSize.xy * grow, q = position.xy;
    float a = iAnim.z + iAnim.w * t; mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a));
    vec4 mv = viewMatrix * vec4(centre, 1.0);
    if (iLook.w == 1.0) {
        vec3 vel = (viewMatrix * vec4(iVel.xyz - vec3(0.0, iVel.w * t, 0.0), 0.0)).xyz;
        vec2 d = length(vel.xy) > 1e-4 ? normalize(vel.xy) : vec2(1.0, 0.0);
        mv.xyz += normalize(vel) * q.x * size.x + vec3(-d.y, d.x, 0.0) * q.y * size.y;
    } else if (iLook.w == 2.0) {
        vec3 up = normalize(mix((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, vec3(0.0, 1.0, 0.0), 0.35));
        mv.xyz += vec3(q.x * size.x, 0.0, 0.0) + up * (q.y + 0.5) * size.y;
    } else mv.xy += r * (q * size);
    gl_Position = projectionMatrix * mv;
    vec4 near = projectionMatrix * (mv + vec4(0.0, 0.0, min(abs(size.x), abs(size.y)) * (iLook.w == 2.0 ? 0.35 : 0.95), 0.0));
    if (iLook.w != 1.0) gl_Position.z = near.z / near.w * gl_Position.w;
    float n = uGrid.x * uGrid.y, f = endless > 0.5 ? mod(iAnim.x + t * iAnim.y, n) : iAnim.x + pow(k, 0.72) * iAnim.y;
    float f0 = floor(f), f1 = endless > 0.5 ? mod(f0 + 1.0, n) : min(f0 + 1.0, n - 1.0);
    vec2 uvq = clamp(uv, 0.006, 0.994);
    vUvA = (cell(f0) + uvq) / uGrid; vUvB = (cell(f1) + uvq) / uGrid; vBlend = fract(f);
    float fin = iLook.z > 0.0 ? smoothstep(0.0, iLook.z, k) : 1.0;
    vColor = vec4(iColor.rgb, iColor.a * fin); vLook = iLook.xy; vQuad = q * 2.0; vAge = k; vRound = iLook.w == 1.0 ? 0.0 : 1.0;
    vec4 mvPosition = mv;
    #include <fog_vertex>
}`;
const FRAG = `
uniform sampler2D uMap; uniform float uProcedural; uniform float uSmoke; uniform float uSoot; uniform vec3 uLight;
varying vec2 vUvA; varying vec2 vUvB; varying float vBlend; varying vec4 vColor; varying vec2 vLook; varying vec2 vQuad; varying float vAge; varying float vRound;
#include <common>
#include <fog_pars_fragment>
void main() {
    vec3 c; float cover, out1 = smoothstep(0.55, 1.0, vAge);
    if (uProcedural > 0.5) {
        float x = 1.0 - abs(vQuad.x), y = 1.0 - abs(vQuad.y);
        float g = max(0.0, 1.0 - length(vQuad)); c = vec3(mix(x * x * y * y * 1.6, g * g * g, vRound)); cover = c.r * (1.0 - vAge * vAge);
        c *= 1.0 - vAge * vAge;
    } else if (uSmoke > 0.5) {
        float d = mix(texture2D(uMap, vUvA).r, texture2D(uMap, vUvB).r, vBlend);
        cover = smoothstep(0.004 + out1 * 0.10, 0.17 + out1 * 0.45, d) * (1.0 - out1 * out1);
        c = uLight * (0.34 + 1.25 * d) * cover;
    } else {
        c = mix(texture2D(uMap, vUvA).rgb, texture2D(uMap, vUvB).rgb, vBlend);
        float m = max(c.r, max(c.g, c.b));
        float fire = smoothstep(0.05, 0.4, c.r - c.b * 0.6), thin = 1.0 - smoothstep(0.35, 1.0, vAge) * smoothstep(0.35, 1.0, vAge);
        cover = smoothstep(0.001, 0.035, m) * thin;
        c *= thin * mix(1.0, 0.45, smoothstep(0.25, 0.9, vAge));
        c = c * mix(0.7, 1.0, fire) + uLight * uSoot * cover * (1.0 - fire);
    }
    c *= vColor.rgb * vLook.y * vColor.a; cover *= vLook.x * vColor.a;
    if (cover + c.r + c.g + c.b < 0.004) discard;
    gl_FragColor = vec4(c, cover);
    #ifdef USE_FOG
        float ff = smoothstep(fogNear, fogFar, vFogDepth); gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * cover, ff);
    #endif
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}`;

const quad = () => { const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(1, 1); g.index = p.index; g.attributes.position = p.attributes.position; g.attributes.uv = p.attributes.uv; return g; };
const NAMES = ['iPos', 'iVel', 'iSize', 'iAnim', 'iColor', 'iLook'];
const tint = new THREE.Color();

class Batch {
    constructor(name, spec, time, cut, light, order) {
        this.spec = spec; this.cap = spec.cap; this.cursor = 0; this.until = 0; this.fixed = 0; this.high = 0;
        const g = this.geometry = quad();
        for (const n of NAMES) { const a = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); }
        g.instanceCount = 0;
        this.uniforms = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uMap: { value: null }, uProcedural: { value: spec.file ? 0 : 1 }, uSmoke: { value: spec.smoke ? 1 : 0 }, uLight: light, uSoot: { value: name.startsWith('blast') ? 0.045 : 0 }, uTime: time, uCut: cut, uGrid: { value: new THREE.Vector2(spec.cols, spec.rows) } };
        const m = this.material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
        m.toneMapped = true;
        const mesh = this.mesh = new THREE.Mesh(g, m);
        mesh.frustumCulled = false; mesh.renderOrder = order; mesh.visible = false; mesh.name = `fx-${name}`; mesh.userData.noAO = true; mesh.raycast = () => {};
    }
    write(i, now, o) {
        const A = this.geometry.attributes, set = (n, a, b, c, d) => A[n].setXYZW(i, a, b, c, d);
        const p = o.pos, v = o.vel || [0, 0, 0], h = o.height ?? o.size;
        tint.set(o.color ?? 0xffffff);
        set('iPos', p.x, p.y, p.z, now + (o.delay || 0));
        set('iVel', v[0], v[1], v[2], o.gravity || 0);
        set('iSize', o.size, h, o.grow || 0, o.life ?? 1);
        set('iAnim', o.frame || 0, o.frames || 0, o.rot || 0, o.spin || 0);
        set('iColor', tint.r, tint.g, tint.b, o.opacity ?? 1);
        set('iLook', o.cover ?? 1, o.intensity ?? 1, o.fadeIn || 0, o.mode || 0);
        for (const n of NAMES) { A[n].clearUpdateRanges(); A[n].needsUpdate = true; }
        this.high = Math.max(this.high, i + 1); this.geometry.instanceCount = this.high; this.mesh.visible = !this.spec.file || !!this.uniforms.uMap.value;
    }
    emit(now, o) {
        const room = this.cap - this.fixed; if (room <= 0) return;
        const i = this.fixed + this.cursor; this.cursor = (this.cursor + 1) % room;
        this.write(i, now, o); this.until = Math.max(this.until, now + (o.delay || 0) + (o.life ?? 1));
    }
    setFixed(now, list) {
        const n = Math.min(list.length, this.cap - 60), was = this.fixed;
        this.fixed = n; this.cursor = 0;
        for (let i = 0; i < n; i++) this.write(i, now, list[i]);
        for (let i = n; i < was; i++) this.geometry.attributes.iSize.setW(i, 1e-6);
        this.geometry.attributes.iSize.needsUpdate = true;
    }
    tick(now) { if (this.mesh.visible && !this.fixed && now > this.until) { this.mesh.visible = false; this.high = 0; this.cursor = 0; this.geometry.instanceCount = 0; } }
}

export class FxSprites {
    constructor(scene) {
        this.scene = scene; this.time = { value: 0 }; this.cut = { value: 1e4 }; this.light = { value: new THREE.Color(1, 1, 1) };
        this.group = new THREE.Group(); this.group.name = 'fx-sprites'; this.group.userData.noAO = true;
        this.batches = {};
        let order = 60;
        for (const name of ['smoke', 'dust', 'fire', 'blastBig', 'blast', 'spark', 'muzzle']) { const b = this.batches[name] = new Batch(name, SHEETS[name], this.time, this.cut, this.light, order++); this.group.add(b.mesh); }
        scene?.scene?.add?.(this.group);
        this.ready = this.load();
    }
    load() {
        if (typeof document === 'undefined' || typeof Image === 'undefined') return Promise.resolve(false);
        const loader = new THREE.TextureLoader();
        return Promise.all(Object.entries(SHEETS).filter(([, s]) => s.file).map(async ([name, s]) => {
            const t = await loader.loadAsync(BASE + s.file).catch(() => null); if (!t) return;
            t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
            this.batches[name].uniforms.uMap.value = t; if (this.batches[name].high) this.batches[name].mesh.visible = true;
        })).then(() => true);
    }
    emit(sheet, o) { this.batches[sheet].emit(this.time.value, o); }
    setFixed(sheet, list) { this.batches[sheet].setFixed(this.time.value, list); }
    update(dt) {
        this.time.value += dt;
        const c = this.scene?.cutPlane?.constant; this.cut.value = Number.isFinite(c) ? c + 0.6 : 1e4;
        const { hemi, sun } = this.scene || {};
        if (hemi && sun) {
            const l = this.light.value.copy(sun.color).multiplyScalar(.10 + sun.intensity * .2).add(tint.copy(hemi.color).multiplyScalar(.05 + hemi.intensity * .3));
            const y = l.r * .3 + l.g * .59 + l.b * .11, lift = Math.max(.52, Math.min(1, y));
            l.multiplyScalar(1 / Math.max(y, .01)).lerp(tint.setRGB(1, .97, .92), .7).multiplyScalar(lift);
        }
        for (const b of Object.values(this.batches)) b.tick(this.time.value);
    }
}
