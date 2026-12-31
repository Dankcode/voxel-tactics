import * as THREE from 'three';
import '../render/LightCull.js';
import { layered, sheetsReady, surfaces } from './Sheets.js';
import { liquid } from './Liquids.js';

export const STUB = 1.02, SLOPE = 2;
const uniforms = { uLight: { value: null }, uLightSize: { value: new THREE.Vector3(1, 1, 1) }, uLightOn: { value: 0 }, uStreet: { value: 1 }, uFilm: { value: new THREE.Vector4(0, 0, 0, 0) }, uRoofs: { value: null }, uSight: { value: new THREE.Vector4() }, uSightTo: { value: new THREE.Vector4() }, uSights: { value: 0 } };
export const lightUniforms = uniforms;

const TONES = [[/asphalt|road|roof|shingle|tar|pitched/, '#a9acad'], [/lawn|soil|moss|sand|gravel|ash/, '#c3c6c4']];
export class Looks {
    constructor(library, { bare = false } = {}) { this.bare = bare; this.library = library; this.cache = new Map(); this.waiting = new Set(); }
    key(look, extra = '') { return `${JSON.stringify(look)}|${extra}`; }
    get(look, { glass = false, instanced = false, wet = 0, ghost = null, open = true } = {}) {
        if (this.bare && !glass && !look.liquid) return this.clay(look, open);
        const key = this.key(look, `${glass}${instanced}${wet}${ghost || ''}${open}`);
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
        m.userData.whole = !open; litByGrid(m); if (ghost) ghosted(m);
        this.cache.set(key, m);
        return m;
    }
    clayColor(look, slot = '') {
        const name = `${slot} ${look?.slot || ''} ${look?.sheet || ''} ${look?.tex || ''}`;
        return TONES.find(([test]) => test.test(name))?.[1] || '#e2e4e2';
    }
    clay(look, open = true, slot = '') {
        const color = this.clayColor(look, slot), key = `clay${color}${open}`; let m = this.cache.get(key);
        if (!m) this.cache.set(key, m = litByGrid(Object.assign(new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0 }), { userData: { whole: !open } }))); return m;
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
const MERGED = new WeakMap();
export function merged(m, open) {
    let made = MERGED.get(m); if (!made) MERGED.set(m, made = {}); if (made[open]) return made[open];
    const c = made[open] = m.clone(); c.vertexColors = true; c.userData.whole = !open; if (!open && m.userData.filled) { c.side = THREE.FrontSide; c.shadowSide = null; }
    c.onBeforeCompile = m.onBeforeCompile; const key = m.customProgramCacheKey; c.customProgramCacheKey = function () { return `merged-${key.call(this)}`; }; m.addEventListener('dispose', () => c.dispose()); return c;
}

const INDOORS = `${THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= skyOpen;')}
#if defined( RE_IndirectDiffuse )
    irradiance = mix( vec3( 1.1, 1.0, 0.86 ) * dot( irradiance, vec3( 0.3, 0.5, 0.2 ) ) * 1.55, irradiance, skyOpen );
#endif
`;

export const SIGHT_HEAD = `uniform vec4 uSight;\nuniform vec4 uSightTo;\nuniform int uSights;
bool offSight(vec3 p, vec2 cut) {
    if (uSights == 0 || cut.y <= 0.0) return false; vec2 c = p.xz - uSight.xz; float run = dot(c, uSightTo.xy), side = abs(c.y * uSightTo.x - c.x * uSightTo.y);
    return run > 0.3 && uSight.w > 0.0 && run - (p.y - uSight.y) * uSightTo.z < uSightTo.w && p.y > cut.x + max(0.0, side - uSight.w) * ${SLOPE.toFixed(1)} + (1.0 - cut.y) * 4.0;
}
bool besideCut(vec3 p, vec2 cut) { vec2 c = p.xz - uSight.xz; return uSights > 0 && cut.y > 0.0 && dot(c, uSightTo.xy) > 0.0 && abs(c.y * uSightTo.x - c.x * uSightTo.y) < uSight.w + 1.4; }
`;
export const CUT_VERTEX = `attribute vec2 aCut;\nuniform vec4 uSight;\nuniform vec4 uSightTo;
vec2 cutOf(float stub) {
    float k = aCut.x, a = radians(k); if (k > 299.0) return vec2(0.0);
    return vec2((k < 0.5 ? uSight.y : aCut.y * 0.01) + stub, k > 0.5 && k < 181.0 ? smoothstep(0.15, 0.45, abs(dot(vec2(cos(a), sin(a)), uSightTo.xy))) : 1.0);
}
`;
export function sightCut(m) {
    const before = m.onBeforeCompile, own = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey() : ''; m.onBeforeCompile = function (shader, renderer) {
        before?.call(m, shader, renderer); if (this.userData.whole) return; for (const k of ['uSight', 'uSightTo', 'uSights']) shader.uniforms[k] = uniforms[k];
        shader.vertexShader = `${CUT_VERTEX}varying vec3 vSeen;\nvarying vec2 vCut;\n${shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
            { vec4 seenP = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
                seenP = instanceMatrix * seenP;
            #endif
            vSeen = (modelMatrix * seenP).xyz; vCut = cutOf(${STUB.toFixed(2)}); }`)}`;
        shader.fragmentShader = `varying vec3 vSeen;\nvarying vec2 vCut;\n${SIGHT_HEAD}\n${shader.fragmentShader.replace('void main() {', 'void main() {\n    if (offSight(vSeen, vCut)) discard;')}`;
    };
    m.customProgramCacheKey = function () { return `sight-2${this.userData.whole ? 'w' : ''}${own}`; }; return m;
}
export function litByGrid(m) {
    const before = m.onBeforeCompile, filled = m.userData.filled = m.side === THREE.FrontSide && !m.transparent && !m.userData.whole; if (filled) { m.side = THREE.DoubleSide; m.shadowSide = THREE.BackSide; }
    m.onBeforeCompile = function (shader, renderer) {
        const whole = !!this.userData.whole; before?.call(m, shader, renderer);
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = `${whole ? '' : `${CUT_VERTEX}varying vec2 vCut;\n`}` + 'varying vec3 vGridPos;\nvarying vec4 vRise;\nuniform vec3 uLightSize;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
            vec4 gridP = vec4(transformed, 1.0); vec3 gridN = objectNormal;
            #ifdef USE_INSTANCING
                gridP = instanceMatrix * gridP; gridN = mat3(instanceMatrix) * gridN;
            #endif
            vec3 riseN = normalize(mat3(modelMatrix) * gridN); vec4 riseP = modelMatrix * gridP; vRise = vec4(riseP.y, riseN.y, riseP.xz); ${whole ? '' : `vCut = cutOf(${(m.userData.stub ?? STUB).toFixed(2)});`}
            vGridPos = ((modelMatrix * gridP).xyz + normalize(mat3(modelMatrix) * gridN) * 0.35) / uLightSize;`);
        shader.fragmentShader = 'precision highp sampler3D;\nvarying vec3 vGridPos;\nvarying vec4 vRise;\nuniform float uStreet;\nuniform sampler3D uLight;\nuniform float uLightOn;\nuniform vec4 uFilm;\nuniform sampler2D uRoofs;\n' + (whole ? '' : `varying vec2 vCut;\n${SIGHT_HEAD}`) + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
            float skyOpen = 1.0; vec3 gridTone = vec3(1.0); if (uLightOn > 0.5) { vec4 gridL = texture(uLight, vGridPos); gridTone = gridL.rgb * 2.0; skyOpen = gridL.a; }
            diffuseColor.rgb *= gridTone;
            float rise = clamp((vRise.x - uStreet) / 3.4, -1.0, 2.0) * smoothstep(0.7, 0.95, vRise.y);
            diffuseColor.rgb *= mix(vec3(1.0), vec3(1.17, 1.13, 1.04), rise);`).replace('#include <alphatest_fragment>', `#include <alphatest_fragment>${whole ? '' : `\n    if (offSight(vec3(vRise.z, vRise.x, vRise.w), vCut)) discard;${filled ? '\n    if (!gl_FrontFacing) { if (!besideCut(vec3(vRise.z, vRise.x, vRise.w), vCut)) discard; float lit = uLightOn > 0.5 ? dot(texture(uLight, vGridPos).rgb, vec3(0.67)) : 1.0; gl_FragColor = vec4(vec3(0.15, 0.155, 0.165) * clamp(lit, 0.25, 1.1), 1.0); return; }' : ''}`}${m.userData.unfilmed ? '' : `\n    if (uFilm.a > 0.0${m.userData.filmIf ? ` && ${m.userData.filmIf}` : ''}) diffuseColor.rgb = mix(diffuseColor.rgb, uFilm.rgb * gridTone, uFilm.a * smoothstep(0.35, 0.9, vRise.y) * step(texture2D(uRoofs, vGridPos.xz).r * 31.875 + uStreet, vRise.x + 0.45));`}`).replace('#include <lights_fragment_begin>', INDOORS).replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectDiffuse )\n    iblIrradiance *= mix( 0.35, 1.0, skyOpen );\n#endif');
    };
    const own = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey() : '';
    m.customProgramCacheKey = function () { return `grid-lit-8${this.userData.whole ? 'w' : filled ? 'f' : ''}${m.userData.unfilmed ? 'u' : ''}${m.userData.stub ?? ''}${own}`; };
    return m;
}

const AROUND = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.41], [1, -1, 1.41], [-1, 1, 1.41], [-1, -1, 1.41]], REACH = 5, CLOSED = 0.62;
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
    enclose(solid) {
        const [w, h, d] = this.size, first = !this.tops, was = this.tops, tops = new Uint8Array(w * d); this.shut ||= new Uint8Array(w * h * d); const full = new Uint8Array(w * d * h); let x0 = w, y0 = d, x1 = -1, y1 = -1;
        for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) { let z = 0; for (let k = h - 1; k >= 0; k--) if (solid(x, y, k)) { full[(k * d + y) * w + x] = 1; if (!z) z = k + 1; } tops[y * w + x] = z; if (first || was[y * w + x] !== z) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
        this.tops = tops; for (let y = Math.max(0, y0 - REACH); y <= Math.min(d - 1, y1 + REACH); y++) for (let x = Math.max(0, x0 - REACH); x <= Math.min(w - 1, x1 + REACH); x++) {
            let peak = tops[y * w + x]; for (const [dx, dy] of AROUND) for (let s = 1; s <= REACH; s++) { const px = x + dx * s, py = y + dy * s; if (px >= 0 && py >= 0 && px < w && py < d && tops[py * w + px] > peak) peak = tops[py * w + px]; }
            for (let z = 0; z < h; z++) { if (z >= peak) { this.shut[(y * h + z) * w + x] = 0; continue; } const i = (y * h + z) * w + x, under = z < tops[y * w + x]; let sum = 0; for (const [dx, dy, len] of AROUND) { let most = 0; for (let s = 1; s <= (under ? 2 : REACH); s++) { const px = x + dx * s, py = y + dy * s; if (px < 0 || py < 0 || px >= w || py >= d) break; const up = under ? (full[(z * d + py) * w + px] ? 1.6 : 0) : tops[py * w + px] - z; if (up > 0) { const t = up / (s * len); most = Math.max(most, t / Math.sqrt(1 + t * t)); if (under) break; } } sum += most; } this.shut[i] = Math.min(255, sum / AROUND.length * (under ? 170 : 320)); }
        }
    }
    fill(at) {
        const [w, h, d] = this.size, a = this.data, open = this.open, shut = this.shut; let i = 0;
        for (let y = 0; y < d; y++) for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) { const v = at(x, y, z), n = shut?.[i >> 2] || 0, k = n ? 1 - n / 255 * CLOSED * (1 - Math.max(0, Math.min(1, (Math.max(v[0], v[1], v[2]) - 0.66) * 2.5))) : 1, c = n ? [v[0] * k, v[1] * k, v[2] * k] : v; a[i++] = Math.min(255, c[0] * 127.5); a[i++] = Math.min(255, c[1] * 127.5); a[i++] = Math.min(255, c[2] * 127.5); a[i] = open ? open[i >> 2] : 255; i++; }
        this.texture.needsUpdate = true;
    }
    use() { uniforms.uLight.value = this.texture; uniforms.uLightSize.value.set(...this.size); uniforms.uLightOn.value = 1; }
    dispose() { this.texture.dispose(); if (uniforms.uLight.value === this.texture) { uniforms.uLightOn.value = 0; } }
}
