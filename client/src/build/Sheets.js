import * as THREE from 'three';
import { litByGrid } from './Looks.js';
import { CONTACT, contactUniform } from './Contact.js';

const HOME = '/assets/surfaces/', cache = new Map(), waiting = new Set();
const grey = () => { const t = new THREE.DataTexture(new Uint8Array([200, 0, 0, 255]), 1, 1, THREE.RGBAFormat); t.needsUpdate = true; return t; };
export function sheet(file, repeat = true) {
    if (cache.has(file)) return cache.get(file);
    const box = { value: grey() }; cache.set(file, box);
    if (typeof document === 'undefined') return box;
    const p = new THREE.TextureLoader().loadAsync(HOME + file).then(t => {
        Object.assign(t, { colorSpace: THREE.NoColorSpace, wrapS: repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping, wrapT: repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping, anisotropy: 8, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, premultiplyAlpha: false });
        t.needsUpdate = true; box.value = t;
    }).catch(() => {}).finally(() => waiting.delete(p));
    waiting.add(p); return box;
}
export const sheetsReady = () => Promise.all([...waiting, surfaces.ready()]);
export const linear = hex => { const c = new THREE.Color(hex); return new THREE.Vector3(c.r, c.g, c.b); };

const SIZE = 512;
export class SheetArray {
    constructor({ room = 24, step = 12, color = THREE.NoColorSpace, blank = [200, 0, 0, 255] } = {}) {
        Object.assign(this, { step, color, blank, index: new Map(), images: [], queue: [], waiting: new Set(), room }); this.uniform = { value: null };
    }
    make(room) {
        const data = new Uint8Array(typeof document === 'undefined' ? 4 : SIZE * SIZE * 4 * room), size = typeof document === 'undefined' ? 1 : SIZE; new Uint32Array(data.buffer).fill(new Uint32Array(new Uint8Array(this.blank).buffer)[0]);
        const t = new THREE.DataArrayTexture(data, size, size, size === 1 ? 1 : room);
        Object.assign(t, { format: THREE.RGBAFormat, colorSpace: this.color, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4 });
        t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; t.needsUpdate = true; return t;
    }
    layer(url) {
        if (this.index.has(url)) return this.index.get(url);
        const i = this.images.length; this.index.set(url, i); this.images.push(null); if (typeof document === 'undefined') return i;
        const p = new THREE.ImageLoader().loadAsync(url).then(image => { this.images[i] = image; this.queue.push(i); }).catch(() => {}).finally(() => this.waiting.delete(p));
        this.waiting.add(p); return i;
    }
    upload(renderer) {
        if (!this.uniform.value) this.uniform.value = this.make(this.room);
        if (!this.queue.length || !renderer) return false;
        if (this.images.length > this.room) { while (this.room < this.images.length) this.room += this.step; this.uniform.value.dispose(); this.uniform.value = this.make(this.room); this.queue = this.images.map((image, i) => (image ? i : -1)).filter(i => i >= 0); }
        const canvas = this.canvas ||= document.createElement('canvas'); canvas.width = canvas.height = SIZE; const pen = canvas.getContext('2d', { willReadFrequently: true }), to = this.uniform.value, list = this.queue; this.queue = [];
        pen.setTransform(1, 0, 0, -1, 0, SIZE); renderer.initTexture(to);
        list.forEach((i, n) => {
            pen.drawImage(this.images[i], 0, 0, SIZE, SIZE); const from = new THREE.DataTexture(new Uint8Array(pen.getImageData(0, 0, SIZE, SIZE).data.buffer), SIZE, SIZE);
            to.generateMipmaps = n === list.length - 1; renderer.copyTextureToTexture(from, to, null, new THREE.Vector3(0, 0, i));
        });
        to.generateMipmaps = true; return true;
    }
    ready() { return Promise.all([...this.waiting]); }
}
export const surfaces = new SheetArray();
export const surfaceLayer = id => surfaces.layer(`${HOME}${id}.jpg`);

const MIX = 'vec3 layered(vec3 s, vec3 a, vec3 b, vec3 c) { float k = s.r * 1.275; return mix(mix(a, b, s.g), c, s.b) * k * k * mix(1.06, 1.0, k); }';
export function layered(m, look) {
    const map = sheet(`${look.sheet}.jpg`), [a, b, c] = look.colors.map(linear);
    m.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, { uSheet: map, uA: { value: a }, uB: { value: b }, uC: { value: c } });
        shader.vertexShader = `varying vec2 vSheet;\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSheet = uv;')}`;
        shader.fragmentShader = `uniform sampler2D uSheet; uniform vec3 uA, uB, uC; varying vec2 vSheet;\n${MIX}\n${shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
            vec3 sh = texture2D(uSheet, vSheet).rgb; float broad = texture2D(uSheet, vSheet * 0.137 + 0.31).b + texture2D(uSheet, vSheet * 0.071).r;
            diffuseColor.rgb *= layered(sh, uA, uB, uC) * (0.94 + 0.16 * (broad - 0.72));`)
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            { vec2 dx = dFdx(vSheet), dy = dFdy(vSheet); float near = 1.0 - smoothstep(0.004, 0.02, max(length(dx), length(dy)));
              if (near > 0.0) { float h0 = sh.r, hx = texture2D(uSheet, vSheet + dx).r - h0, hy = texture2D(uSheet, vSheet + dy).r - h0; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); vec3 g = sign(det) * (hx * r1 + hy * r2); normal = normalize(abs(det) * normal - g * 0.035 * near); } }`)}`;
    };
    m.customProgramCacheKey = () => 'layered'; return m;
}
export function modelMaterial(look, { twoSided = false, glow = false } = {}) {
    const map = sheet(`${look.sheet}.jpg`), m = new THREE.MeshStandardMaterial({ roughness: look.rough, metalness: 0, side: twoSided ? THREE.DoubleSide : THREE.FrontSide });
    m.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, { uSheet: map, uScale: { value: 1 / look.scale } });
        shader.vertexShader = `attribute vec3 aA, aB, aC; attribute float aHurt; varying vec3 vA, vB, vC, vAt, vN0;\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = aA * aHurt; vB = aB * aHurt; vC = aC * aHurt; vAt = position + vec3(instanceMatrix[3].x * 0.37, 0.0, instanceMatrix[3].z * 0.61); vN0 = normal;')}`;
        shader.fragmentShader = `uniform sampler2D uSheet; uniform float uScale; varying vec3 vA, vB, vC, vAt, vN0;\n${MIX}\n${shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
            vec3 w = pow(abs(normalize(vN0)), vec3(6.0)); w /= w.x + w.y + w.z; vec3 q = vAt * uScale;
            vec3 sh = texture2D(uSheet, q.zy).rgb * w.x + texture2D(uSheet, q.xz).rgb * w.y + texture2D(uSheet, q.xy).rgb * w.z;
            diffuseColor.rgb *= layered(sh, vA, vB, vC);`)}`;
        if (glow) shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', glow === true ? 'totalEmissiveRadiance += vA * 1.35;' : `totalEmissiveRadiance += layered(sh, vA, vB, vC) * ${glow.toFixed(2)};`);
    };
    m.customProgramCacheKey = () => `layered-model${glow ? `-glow${glow}` : ''}`; return litByGrid(m);
}
export const DECODE = 'vec3 unpackInk(vec4 v) { return v.rgb * v.rgb * 2.0; }';
export function surfaceMaterial({ twoSided = false, open = true } = {}) {
    if (!surfaces.uniform.value) surfaces.uniform.value = surfaces.make(surfaces.room);
    const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: twoSided ? THREE.DoubleSide : THREE.FrontSide });
    m.onBeforeCompile = shader => {
        shader.uniforms.uSheets = surfaces.uniform; shader.uniforms.uContact = contactUniform;
        shader.vertexShader = `attribute vec3 aAt; attribute vec4 aN0, aA, aB, aC; varying vec3 vA, vB, vC, vAt, vN0; flat varying vec4 vKind; varying float vFoot;\n${DECODE}\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = unpackInk(aA); vB = unpackInk(aB); vC = unpackInk(aC); vAt = aAt; vN0 = aN0.xyz; vKind = vec4(floor(aA.w * 255.0 + 0.5), aN0.w, aB.w, aC.w * 2.0); vFoot = aN0.w > 0.25 && aN0.w < 0.75 ? (aN0.w * 127.0 - 34.0) * 0.02 : aN0.x * 4.0;')}`;
        shader.fragmentShader = `precision highp sampler2DArray; uniform sampler2DArray uSheets; varying vec3 vA, vB, vC, vAt, vN0; flat varying vec4 vKind; varying float vFoot; uniform float uContact;\n${CONTACT}\n${MIX}\n${shader.fragmentShader
            .replace('#include <color_fragment>', `#include <color_fragment>
            vec3 ink = vA, atX = dFdx(vAt), atY = dFdy(vAt); float page = vKind.x; vec3 sh = texture(uSheets, vec3(vAt.xy, page)).rgb;
            if (vKind.y > 0.75) { ink = layered(sh, vA, vB, vC) * (0.94 + 0.16 * (textureGrad(uSheets, vec3(vAt.xy * 0.137 + 0.31, page), atX.xy * 0.137, atY.xy * 0.137).b + textureGrad(uSheets, vec3(vAt.xy * 0.071, page), atX.xy * 0.071, atY.xy * 0.071).r - 0.72)); }
            else if (vKind.y > 0.25) {
                vec3 w = pow(abs(normalize(vN0)), vec3(6.0)); w /= w.x + w.y + w.z; sh *= w.z;
                if (w.x > 0.01) sh += textureGrad(uSheets, vec3(vAt.zy, page), atX.zy, atY.zy).rgb * w.x;
                if (w.y > 0.01) sh += textureGrad(uSheets, vec3(vAt.xz, page), atX.xz, atY.xz).rgb * w.y;
                ink = layered(sh, vA, vB, vC);
            }
            diffuseColor.rgb *= ink * contactShade(vFoot);`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vKind.z;')
            .replace('#include <emissivemap_fragment>', 'if (vKind.w > 0.0) totalEmissiveRadiance += vKind.w > 1.9 ? vA * 1.35 : ink * vKind.w;')
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            if (vKind.y > 0.75) { float close = 1.0 - smoothstep(0.004, 0.02, max(length(atX.xy), length(atY.xy)));
              if (close > 0.0) { float h0 = sh.r, hx = textureGrad(uSheets, vec3(vAt.xy + atX.xy, page), atX.xy, atY.xy).r - h0, hy = textureGrad(uSheets, vec3(vAt.xy + atY.xy, page), atX.xy, atY.xy).r - h0; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); vec3 g = sign(det) * (hx * r1 + hy * r2); normal = normalize(abs(det) * normal - g * 0.035 * close); } }`)}`;
    };
    m.userData.whole = !open; m.userData.filmIf = 'vKind.y < 0.75'; m.customProgramCacheKey = () => 'surface-sheets'; return litByGrid(m);
}
export function decalMaterial() {
    const map = sheet('decals.webp', false), m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    m.onBeforeCompile = shader => {
        shader.uniforms.uSheet = map;
        shader.vertexShader = `attribute vec3 aA, aB; attribute vec2 aCell; varying vec3 vA, vB; varying vec2 vSheet; varying float vStrength;\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = aA; vB = aB; vStrength = aCell.y; vSheet = (vec2(mod(aCell.x, 8.0), 7.0 - floor(aCell.x / 8.0)) + 0.012 + uv * 0.976) / 8.0;')}`;
        shader.fragmentShader = `uniform sampler2D uSheet; varying vec3 vA, vB; varying vec2 vSheet; varying float vStrength;\n${shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
            vec4 sh = texture2D(uSheet, vSheet); diffuseColor.a *= sh.a * vStrength; if (diffuseColor.a < 0.01) discard; diffuseColor.rgb *= mix(vA, vB, sh.g) * sh.r * 1.28;`)}`;
    };
    m.userData.unfilmed = true; m.customProgramCacheKey = () => 'layered-decal'; return litByGrid(m);
}
