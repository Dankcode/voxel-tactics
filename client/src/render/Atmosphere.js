import * as THREE from 'three';
import { QUALITY } from './Quality.js';

const PUSHES = 12, LANES = { blast: [0, 5], shot: [5, 4], step: [9, 3] };
const AIRS = {
    fog: [2.3, 0xcfd8dc], rain: [1.1, 0xaebcc4], storm: [1.3, 0x9fb0bc], snow: [1.1, 0xeaf2f6], blizzard: [2.0, 0xe6eef3], dust: [1.7, 0xcdb58c], sandstorm: [2.4, 0xc9a874], acidrain: [1.4, 0xb4c08c], redrain: [1.4, 0xb98a86],
    blackrain: [1.3, 0x7c7f84], ash: [1.7, 0xa7a29c], embers: [1.2, 0xb59d8c], spores: [1.6, 0xb7c79a], petals: [.7, 0xe6d3d8], fireflies: [.9, 0xb8c6b2], stars: [.7, 0xaeb4d2]
};
const DUST = { pyro: 0x8b7d70, cryo: 0xdcebf2, hydro: 0xc4d6de, toxin: 0xa9b884, electro: 0xb9b4cf };

const VERT = `
attribute vec4 iSeed;
attribute vec4 iLook;
uniform float uTime; uniform float uCut; uniform vec3 uCentre; uniform vec3 uBox; uniform vec3 uWind; uniform float uShow; uniform float uFine; uniform float uThick; uniform float uFloor; uniform vec3 uTint;
uniform vec4 uFrom[${PUSHES}]; uniform vec4 uTo[${PUSHES}]; uniform vec4 uHow[${PUSHES}]; uniform vec3 uDust[${PUSHES}];
varying vec2 vUv; varying vec4 vColor; varying float vHigh; varying float vFine;
#include <fog_pars_vertex>
void main() {
    float fine = step(0.5, iLook.w); vFine = fine;
    vec3 box = mix(uBox, vec3(9.0, 3.4, 9.0), fine);
    vec3 drift = uWind * uTime * iLook.y + vec3(sin(uTime * 0.21 + iSeed.w * 40.0), 0.35 * sin(uTime * 0.33 + iSeed.w * 71.0), cos(uTime * 0.17 + iSeed.w * 53.0)) * 0.55;
    vec3 off = mod(iSeed.xyz * box + drift - uCentre, box) - 0.5 * box;
    if (fine < 0.5) off.y = (iSeed.y - 0.5) * box.y + 0.3 * sin(uTime * 0.33 + iSeed.w * 71.0);
    vec3 p = uCentre + off;
    vec3 edge = 1.0 - smoothstep(vec3(0.36), vec3(0.5), abs(off) / box); float alpha = edge.x * edge.z * mix(1.0, edge.y, fine);
    float spin = iSeed.w * 6.283 + uTime * (iSeed.w - 0.5) * 0.16, swell = 1.0, thick = 1.0; vec3 tint = uTint;
    for (int i = 0; i < ${PUSHES}; i++) {
        vec4 how = uHow[i]; float t = uTime - uFrom[i].w; if (how.x == 0.0 || t < 0.0 || t > how.z) continue;
        vec3 a = uFrom[i].xyz, d = uTo[i].xyz - a; float len = dot(d, d), k = len > 0.01 ? clamp(dot(p - a, d) / len, 0.0, 1.0) : 0.0;
        if (len > 0.01 && t < k * 0.09) continue;
        vec3 away = p - (a + d * k); away.y *= 0.55; float dist = length(away) + 0.001, reach = how.y, ease = 1.0 - t / how.z;
        float grow = len > 0.01 ? 1.0 : 1.0 - exp(-t * 6.0), near = 1.0 - smoothstep(0.0, reach * (0.35 + 0.65 * grow), dist); if (near <= 0.0) continue;
        float punch = near * ease * ease * grow;
        vec3 side = away / dist; p += side * how.x * punch; p.y += abs(how.x) * punch * 0.22;
        spin += how.x * punch * 1.4 * (fract(iSeed.w * 17.0) - 0.4); swell += abs(how.x) * punch * 0.25;
        if (how.x > 0.0) { alpha *= 1.0 - 0.85 * near * exp(-t * 1.7) * step(0.5, how.x); }
        float smut = how.w * near * smoothstep(0.05, 0.7, t) * ease; thick += smut; tint = mix(tint, uDust[i], clamp(smut * 0.8, 0.0, 0.85));
    }
    if (p.y > uCut || uShow <= 0.001) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    vec4 mv = viewMatrix * vec4(p, 1.0); vec2 q = position.xy; float c = cos(spin), s = sin(spin);
    float size = iLook.x * swell; vec2 r = mat2(c, s, -s, c) * q * vec2(size, size * mix(0.62, 1.0, fine));
    mv.xy += r; vec3 up = vec3(viewMatrix[1][0], viewMatrix[1][1], viewMatrix[1][2]); vHigh = p.y + dot(vec3(r, 0.0), up) - uFloor;
    gl_Position = projectionMatrix * mv; vUv = uv;
    float depth = -mv.z; alpha *= mix(smoothstep(1.4, 5.0, depth), smoothstep(0.35, 1.2, depth) * uFine, fine);
    vColor = vec4(tint * mix(1.0, 1.5, fine), alpha * iLook.z * uShow * mix(uThick * thick, 1.0, fine));
    vec4 mvPosition = mv;
    #include <fog_vertex>
}`;
const FRAG = `
uniform sampler2D uMap; uniform vec3 uLight;
varying vec2 vUv; varying vec4 vColor; varying float vHigh; varying float vFine;
#include <common>
#include <fog_pars_fragment>
void main() {
    float d = vFine > 0.5 ? pow(max(0.0, 1.0 - length(vUv - 0.5) * 2.0), 2.0) : texture2D(uMap, vUv).a * smoothstep(0.0, 0.8, vHigh);
    float a = min(0.72, d * vColor.a); if (a < 0.003) discard;
    gl_FragColor = vec4(vColor.rgb * uLight, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
}`;

function puffTexture() {
    const n = 96, c = document.createElement('canvas'); c.width = c.height = n;
    const g = c.getContext('2d'), img = g.createImageData(n, n), grid = Array.from({ length: 3 }, (_, o) => Array.from({ length: (5 << o) ** 2 }, (_, i) => { const s = Math.sin(i * 91.7 + o * 37.3) * 43758.5453; return s - Math.floor(s); }));
    const noise = (x, y, o) => { const m = 5 << o, u = x * (m - 1), v = y * (m - 1), i = Math.min(m - 2, Math.floor(u)), j = Math.min(m - 2, Math.floor(v)), a = u - i, b = v - j, sa = a * a * (3 - 2 * a), sb = b * b * (3 - 2 * b), q = (p, r) => grid[o][r * m + p]; return (q(i, j) * (1 - sa) + q(i + 1, j) * sa) * (1 - sb) + (q(i, j + 1) * (1 - sa) + q(i + 1, j + 1) * sa) * sb; };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const u = x / (n - 1), v = y / (n - 1), r = Math.hypot(u - .5, v - .5) * 2, f = noise(u, v, 0) * .5 + noise(u, v, 1) * .32 + noise(u, v, 2) * .18, k = Math.max(0, 1 - r), a = Math.max(0, Math.min(1, k * k * (3 - 2 * k) * (.25 + 1.5 * f))), i = (y * n + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = a * 255;
    }
    g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t;
}

export class Atmosphere {
    constructor(scene, light) {
        this.scene = scene; this.time = 0; this.on = true; this.cine = false; this.show = 0; this.at = { blast: 0, shot: 0, step: 0 }; this.walked = new Map(); this.lastStep = 0;
        const low = QUALITY.name === 'mobile', banks = low ? 110 : 190, motes = low ? 60 : 110, n = banks + motes, seed = new Float32Array(n * 4), look = new Float32Array(n * 4);
        let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
        for (let i = 0; i < n; i++) {
            const fine = i >= banks; seed.set([rnd(), fine ? rnd() : rnd() * rnd(), rnd(), rnd()], i * 4);
            look.set(fine ? [.012 + rnd() * .022, .6 + rnd() * .8, .35 + rnd() * .5, 1] : (i % 3 ? [1.3 + rnd() * 1.7, .6 + rnd() * .8, .12 + rnd() * rnd() * .26, 0] : [3.2 + rnd() * 3, .5 + rnd() * .5, .08 + rnd() * .09, 0]), i * 4);
        }
        const p = new THREE.PlaneGeometry(1, 1), g = this.geometry = new THREE.InstancedBufferGeometry(); g.index = p.index; g.setAttribute('position', p.attributes.position); g.setAttribute('uv', p.attributes.uv);
        g.setAttribute('iSeed', new THREE.InstancedBufferAttribute(seed, 4)); g.setAttribute('iLook', new THREE.InstancedBufferAttribute(look, 4)); g.instanceCount = n;
        const list = make => Array.from({ length: PUSHES }, make);
        this.uniforms = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uMap: { value: puffTexture() }, uTime: { value: 0 }, uCut: { value: 1e4 }, uCentre: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(46, 3.2, 46) }, uWind: { value: new THREE.Vector3(.42, 0, .19) }, uShow: { value: 0 }, uFine: { value: 0 }, uThick: { value: 1 }, uFloor: { value: 1 }, uTint: { value: new THREE.Color(0xc4ccd0) },
            uLight: light || { value: new THREE.Color(1, 1, 1) }, uFrom: { value: list(() => new THREE.Vector4(0, 0, 0, -99)) }, uTo: { value: list(() => new THREE.Vector4()) }, uHow: { value: list(() => new THREE.Vector4()) }, uDust: { value: list(() => new THREE.Color()) } };
        const m = this.material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, fog: true });
        this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 58; this.mesh.name = 'atmosphere'; this.mesh.userData.noAO = true; this.mesh.raycast = () => {};
        scene.scene.add(this.mesh);
    }
    setPlace(weather, haze, floor = 1) {
        const [thick, tint] = AIRS[weather] || [1, haze?.[2] ?? 0xc4ccd0]; this.uniforms.uThick.value = thick; this.uniforms.uTint.value.set(tint); this.uniforms.uFloor.value = floor; this.floor = floor;
        const gale = { storm: 3, blizzard: 4, sandstorm: 4.5, dust: 2 }[weather] || 1; this.uniforms.uWind.value.set(.42 * gale, 0, .19 * gale);
        for (const h of this.uniforms.uHow.value) h.x = 0; this.walked.clear();
    }
    push(lane, from, to, strength, reach, life, dust = 0, color = 0xb7ab98) {
        const [first, count] = LANES[lane], i = first + this.at[lane]; this.at[lane] = (this.at[lane] + 1) % count;
        const U = this.uniforms; U.uFrom.value[i].set(from.x, from.y, from.z, this.time); const b = to || from; U.uTo.value[i].set(b.x, b.y, b.z, 0); U.uHow.value[i].set(strength, reach, life, dust); U.uDust.value[i].set(color);
    }
    blast(e, radius, element) {
        const now = this.time, close = this.lastBlast && now - this.lastBlast.at < .25 && Math.hypot(this.lastBlast.x - e.x, this.lastBlast.y - e.y) < 3; if (close) return;
        this.lastBlast = { x: e.x, y: e.y, at: now }; this.push('blast', { x: e.x, y: e.h ?? 1.5, z: e.y }, null, 1.6 + radius * .9, 3 + radius * 2.6, 6.5, 1.1, DUST[element] ?? 0xb0a392);
    }
    collapse(at, pieces) { this.push('blast', { x: at.x, y: at.h, z: at.y }, null, 1.8, 6 + Math.min(12, pieces * .14), 11, 1.6 + Math.min(1.6, pieces * .02), 0xbdb09c); }
    ring(at, r) { this.push('blast', { x: at.x, y: at.h, z: at.y }, null, 4.5, r * 1.8, 3.2, .5); }
    pull(at, r) { this.push('blast', { x: at.x, y: at.h, z: at.y }, null, -3.2, r, 2.6, .2, 0xffe3ad); }
    shot(from, to) { const d = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z), k = Math.min(1, 40 / Math.max(1, d)); this.push('shot', from, { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, z: from.z + (to.z - from.z) * k }, .85, 1.7, 1.9, .25, 0xd2cdc2); }
    follow(views) {
        if (this.time - this.lastStep < .16) return;
        for (const v of views) {
            const was = this.walked.get(v.id); if (!was) { this.walked.set(v.id, v.pos.clone()); continue; }
            const far = was.distanceTo(v.pos); if (far < .7) continue;
            if (v.group.visible && far < 6) { this.push('step', { x: was.x, y: was.y + .6, z: was.z }, { x: v.pos.x, y: v.pos.y + .6, z: v.pos.z }, .7, 1.8, 2.2, .3, 0xc4b9a6); this.lastStep = this.time; }
            was.copy(v.pos);
        }
    }
    update(dt, { cine = false, camera, target, ground = null, cut = Infinity, views = [] }) {
        this.time += dt; const U = this.uniforms; U.uTime.value = this.time;
        if (cine !== this.cine) { this.show = Math.max(0, this.show - dt * 5); if (this.show <= 0) this.cine = cine; } else this.show = Math.min(1, this.show + dt * 1.8);
        U.uShow.value = this.on ? this.show * (this.cine ? 1.25 : .8) : 0; U.uFine.value = this.cine ? 1 : 0; U.uCut.value = cut + 1.4; this.mesh.visible = this.on; if (!this.on) return;
        if (this.cine) { const f = this._f ||= new THREE.Vector3(); camera.getWorldDirection(f); U.uCentre.value.set(camera.position.x + f.x * 8, camera.position.y + .1, camera.position.z + f.z * 8); U.uBox.value.set(24, 3.6, 24); U.uFloor.value = ground ?? camera.position.y - 1.6; }
        else { const y = Math.max(this.floor, target.y); U.uCentre.value.set(target.x, y + 1.35, target.z); U.uBox.value.set(46, 3.2, 46); U.uFloor.value = y - .05; }
        this.follow(views);
    }
    dispose() { this.scene.scene.remove(this.mesh); this.geometry.dispose(); this.material.dispose(); this.uniforms.uMap.value.dispose(); }
}
