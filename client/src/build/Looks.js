import * as THREE from 'three';
import '../render/LightCull.js';
import { layered, sheetsReady, surfaces } from './Sheets.js';
import { liquid } from './Liquids.js';

const uniforms = { uLight: { value: null }, uLightSize: { value: new THREE.Vector3(1, 1, 1) }, uLightOn: { value: 0 }, uStreet: { value: 1 }, uFilm: { value: new THREE.Vector4(0, 0, 0, 0) }, uRoofs: { value: null } };
export const lightUniforms = uniforms;

const TONES = [[/asphalt|road|roof|shingle|tar|pitched/, '#a9acad'], [/lawn|soil|moss|sand|gravel|ash/, '#c3c6c4']];
export class Looks {
    constructor(library, { bare = false } = {}) { this.bare = bare; this.library = library; this.cache = new Map(); this.waiting = new Set(); }
    key(look, extra = '') { return `${JSON.stringify(look)}|${extra}`; }
    get(look, { glass = false, instanced = false, wet = 0, ghost = null, near = true } = {}) {
        if (this.bare && !glass && !look.liquid) return this.clay(look, near);
        const key = this.key(look, `${glass}${instanced}${wet}${ghost || ''}${near}`);
        let m = this.cache.get(key);
        if (m) return m;
        const opacity = look.opacity ?? 1;
        m = new THREE.MeshStandardMaterial({
            color: look.color || '#ffffff', roughness: look.rough ?? 0.88, metalness: 0, vertexColors: true,
            emissive: look.emissive || '#000000', emissiveIntensity: look.glow ?? 0,
            transparent: opacity < 1, opacity, depthWrite: opacity >= 1, side: glass ? THREE.DoubleSide : THREE.FrontSide
        });
        if (look.liquid) { liquid(m, look); m.userData.unfilmed = true; } else if (look.sheet) layered(m, look);
        if (wet && !look.liquid) { m.roughness = Math.max(0.22, m.roughness - 0.55 * wet); m.color.multiplyScalar(1 - 0.2 * wet); }
        if (look.gain) m.color.multiplyScalar(look.gain);
        if (look.tex) {
            for (const [slot, normal] of [['map', false], ['normalMap', true]]) {
                const p = this.library.texture(look.tex, normal).then(t => { if (t) { m[slot] = t; m.needsUpdate = true; } this.waiting.delete(p); });
                this.waiting.add(p);
            }
            m.normalScale.set(0.55, 0.55);
        }
        litByGrid(m, near); if (ghost) ghosted(m);
        this.cache.set(key, m);
        return m;
    }
    clayColor(look, slot = '') {
        const name = `${slot} ${look?.slot || ''} ${look?.sheet || ''} ${look?.tex || ''}`;
        return TONES.find(([test]) => test.test(name))?.[1] || '#e2e4e2';
    }
    clay(look, near = true, slot = '') {
        const color = this.clayColor(look, slot), key = `clay${color}|${near}`; let m = this.cache.get(key);
        if (!m) this.cache.set(key, m = litByGrid(new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0 }), near)); return m;
    }
    ready() { return Promise.all([...this.waiting, sheetsReady()]).then(() => { surfaces.upload(this.library?.renderer); }); }
    dispose() { for (const m of this.cache.values()) m.dispose(); this.cache.clear(); }
}

export function ghosted(m) {
    const before = m.onBeforeCompile, own = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey() : '', ghost = m.userData.ghost = { value: 1 };
    m.onBeforeCompile = (shader, renderer) => {
        before?.call(m, shader, renderer); shader.uniforms.uGhost = ghost;
        shader.fragmentShader = `uniform float uGhost;\n${shader.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n    gl_FragColor.a *= uGhost;')}`;
    };
    m.customProgramCacheKey = () => `ghost${own}`; return m;
}
const NEAR = {
    head: 'attribute vec4 aNear;\nvarying float vNear;\n',
    vertex: cap => `#include <project_vertex>
            vNear = -1.0; float nearK = 0.0; vec4 nearP = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
                nearP = instanceMatrix * nearP;
            #endif
            float nearY = (modelMatrix * nearP).y;
            if (aNear.w > 6.5) {
                vec2 back = vec2(viewMatrix[0][2], viewMatrix[2][2]); float lean = length(back);
                nearK = smoothstep(0.1, 0.42, dot(aNear.xy, back / max(lean, 0.001)) * smoothstep(0.16, 0.4, lean));
                vNear = nearY - aNear.z - mix(6.5, 1.02, nearK);
            }
            ${cap ? 'if (nearK <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);' : ''}`,
    fragment: 'void main() {\n    if (vNear > 0.0) discard;'
};
const UNCUT = new WeakMap(), VARIANTS = new WeakMap();
export function merged(m, near) {
    let made = VARIANTS.get(m); if (!made) VARIANTS.set(m, made = {}); if (made[near]) return made[near];
    const c = made[near] = m.clone(), own = UNCUT.get(m), compile = near || !own ? m.onBeforeCompile : own.compile, key = near || !own ? m.customProgramCacheKey() : own.key;
    c.vertexColors = true; c.onBeforeCompile = compile; c.customProgramCacheKey = () => `merged-${key}`; m.addEventListener('dispose', () => c.dispose()); return c;
}
export function nearCut(m, { cap = false } = {}) {
    const before = m.onBeforeCompile, own = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey() : ''; UNCUT.set(m, { compile: before, key: own });
    m.onBeforeCompile = (shader, renderer) => {
        before?.call(m, shader, renderer);
        shader.vertexShader = NEAR.head + shader.vertexShader.replace('#include <project_vertex>', NEAR.vertex(cap));
        shader.fragmentShader = `varying float vNear;\n${shader.fragmentShader.replace('void main() {', NEAR.fragment)}`;
    };
    m.customProgramCacheKey = () => `near-${cap}${own}`;
    return m;
}
export const capMaterial = () => nearCut(new THREE.MeshBasicMaterial({ color: '#2b2f33', side: THREE.BackSide }), { cap: true });

const INDOORS = `${THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= skyOpen;')}
#if defined( RE_IndirectDiffuse )
    irradiance = mix( vec3( 1.1, 1.0, 0.86 ) * dot( irradiance, vec3( 0.3, 0.5, 0.2 ) ) * 1.55, irradiance, skyOpen );
#endif
`;

export function litByGrid(m, near = true) {
    const before = m.onBeforeCompile;
    m.onBeforeCompile = (shader, renderer) => {
        before?.call(m, shader, renderer);
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = 'varying vec3 vGridPos;\nvarying vec2 vRise;\nuniform vec3 uLightSize;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
            vec4 gridP = vec4(transformed, 1.0); vec3 gridN = objectNormal;
            #ifdef USE_INSTANCING
                gridP = instanceMatrix * gridP; gridN = mat3(instanceMatrix) * gridN;
            #endif
            vec3 riseN = normalize(mat3(modelMatrix) * gridN); vRise = vec2((modelMatrix * gridP).y, riseN.y);
            vGridPos = ((modelMatrix * gridP).xyz + normalize(mat3(modelMatrix) * gridN) * 0.35) / uLightSize;`);
        shader.fragmentShader = 'precision highp sampler3D;\nvarying vec3 vGridPos;\nvarying vec2 vRise;\nuniform float uStreet;\nuniform sampler3D uLight;\nuniform float uLightOn;\nuniform vec4 uFilm;\nuniform sampler2D uRoofs;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
            float skyOpen = 1.0; vec3 gridTone = vec3(1.0); if (uLightOn > 0.5) { vec4 gridL = texture(uLight, vGridPos); gridTone = gridL.rgb * 2.0; skyOpen = gridL.a; }
            diffuseColor.rgb *= gridTone;
            float rise = clamp((vRise.x - uStreet) / 3.4, -1.0, 2.0) * smoothstep(0.7, 0.95, vRise.y);
            diffuseColor.rgb *= mix(vec3(1.0), vec3(1.17, 1.13, 1.04), rise);`).replace('#include <alphatest_fragment>', `#include <alphatest_fragment>${m.userData.unfilmed ? '' : `\n    if (uFilm.a > 0.0${m.userData.filmIf ? ` && ${m.userData.filmIf}` : ''}) diffuseColor.rgb = mix(diffuseColor.rgb, uFilm.rgb * gridTone, uFilm.a * smoothstep(0.35, 0.9, vRise.y) * step(texture2D(uRoofs, vGridPos.xz).r * 31.875 + uStreet, vRise.x + 0.45));`}`).replace('#include <lights_fragment_begin>', INDOORS).replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectDiffuse )\n    iblIrradiance *= mix( 0.35, 1.0, skyOpen );\n#endif');
    };
    const own = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey() : '';
    m.customProgramCacheKey = () => `grid-lit-4${m.userData.unfilmed ? 'u' : ''}${own}`;
    return near ? nearCut(m) : m;
}

export class LightGrid {
    constructor(w, h, d) {
        this.size = [w, h, d]; this.data = new Uint8Array(w * h * d * 4);
        this.texture = new THREE.Data3DTexture(this.data, w, h, d);
        Object.assign(this.texture, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1 });
        this.texture.needsUpdate = true;
    }
    cover(solid) {
        const [w, h, d] = this.size, raw = new Uint8Array(w * h * d), open = this.open = new Uint8Array(w * h * d), at = (x, y, z) => (y * h + z) * w + x;
        for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) { let sky = 1; for (let z = h - 1; z >= 0; z--) { raw[at(x, y, z)] = sky; if (sky && solid(x, y, z)) sky = 0; } }
        for (let y = 0; y < d; y++) for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) { if (raw[at(x, y, z)]) { open[at(x, y, z)] = 255; continue; } let n = 0; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (x + i >= 0 && y + j >= 0 && x + i < w && y + j < d && raw[at(x + i, y + j, z)] && !solid(x, y, z)) n++; open[at(x, y, z)] = Math.min(150, n * 75); }
    }
    fill(at) {
        const [w, h, d] = this.size, a = this.data, open = this.open; let i = 0;
        for (let y = 0; y < d; y++) for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) { const c = at(x, y, z); a[i++] = Math.min(255, c[0] * 127.5); a[i++] = Math.min(255, c[1] * 127.5); a[i++] = Math.min(255, c[2] * 127.5); a[i] = open ? open[i >> 2] : 255; i++; }
        this.texture.needsUpdate = true;
    }
    use() { uniforms.uLight.value = this.texture; uniforms.uLightSize.value.set(...this.size); uniforms.uLightOn.value = 1; }
    dispose() { this.texture.dispose(); if (uniforms.uLight.value === this.texture) { uniforms.uLightOn.value = 0; } }
}
