import * as THREE from 'three';
import { createRng, hashString } from '../../../shared/util/Rng.js';
import { litByGrid } from './Looks.js';
import { DECODE, sheet } from './Sheets.js';

const KINDS = {
    tree_round: { height: 4.3, trunk: 0.13, fork: 1.75, limbs: 6, reach: 1.15, rise: 0.75, cell: 0, card: 1.25, cards: 9 }, tree_oak: { height: 4.6, trunk: 0.2, fork: 1.5, limbs: 8, reach: 1.75, rise: 0.5, cell: 0, card: 1.45, cards: 9 },
    tree_birch: { height: 5.2, trunk: 0.09, fork: 1.9, limbs: 7, reach: 0.8, rise: 1.2, cell: 1, card: 1.05, cards: 8, leader: true }, tree_ornamental: { height: 3.2, trunk: 0.08, fork: 0.9, limbs: 6, reach: 0.95, rise: 0.8, cell: 1, card: 1, cards: 8 },
    tree_conifer: { height: 5.8, trunk: 0.13, tiers: 15, wide: 1.5, from: 0.7 }, tree_cypress: { height: 5.4, trunk: 0.1, tiers: 16, wide: 0.66, from: 0.3, steep: 1.5 }, shrub: { height: 0.8, bush: true, cell: 1, card: 0.7, cards: 14 }
};
export const isTree = id => Object.hasOwn(KINDS, id);
export const VARIANTS = 3;
const cache = new Map();

export function treeParts(id, variant = 0, bare = false) {
    const key = `${id}|${variant}|${bare}`; if (cache.has(key)) return cache.get(key);
    const K = KINDS[id], rng = createRng(hashString(`tree:${id}:${variant}`)), span = (a, b) => a + (b - a) * rng.next(), V = (x, y, z) => new THREE.Vector3(x, y, z);
    const wood = { pos: [], nor: [], idx: [] }, leaf = { pos: [], nor: [], uv: [], col: [], idx: [] };
    const tube = (path, r0, r1, sides = 6) => {
        const base = wood.pos.length / 3, up = V(0, 1, 0);
        path.forEach((p, i) => {
            const dir = path[Math.min(i + 1, path.length - 1)].clone().sub(path[Math.max(i - 1, 0)]).normalize(), u = (Math.abs(dir.y) > 0.95 ? V(1, 0, 0) : up.clone()).cross(dir).normalize(), v = dir.clone().cross(u), t = i / (path.length - 1), r = (r0 + (r1 - r0) * t) * (i === 0 && r0 > 0.07 ? 1.5 : 1);
            for (let k = 0; k < sides; k++) { const a = k / sides * Math.PI * 2, n = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a)); wood.pos.push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r); wood.nor.push(n.x, n.y, n.z); }
            if (i) for (let k = 0; k < sides; k++) { const a = base + (i - 1) * sides + k, b = base + (i - 1) * sides + (k + 1) % sides, c = a + sides, d = b + sides; wood.idx.push(a, b, c, b, d, c); }
        });
    };
    const limb = (from, to, sag, r0, r1, n = 4) => { const path = []; for (let i = 0; i <= n; i++) { const t = i / n, p = from.clone().lerp(to, t); p.y += Math.sin(t * Math.PI) * sag; if (i && i < n) p.add(V(span(-0.06, 0.06), span(-0.04, 0.04), span(-0.06, 0.06))); path.push(p); } tube(path, r0, r1, r0 > 0.06 ? 7 : 5); return path; };
    const heart = V(0, K.height * 0.68, 0);
    const card = (at, normal, size, cell, spin, tone, along = null, wide = 0.8) => {
        const n = normal.clone().normalize(), a = along ? along.clone().normalize() : V(Math.cos(spin), 0.3 * Math.sin(spin * 2), Math.sin(spin)), u = a.clone().addScaledVector(n, -a.dot(n)).normalize(), v = n.clone().cross(u), base = leaf.pos.length / 3, cx = cell % 2 * 0.5, cy = 0.5 - Math.floor(cell / 2) * 0.5;
        for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            const p = at.clone().addScaledVector(u, (along ? (j + 1) * 0.5 : i * 0.5) * size).addScaledVector(v, (along ? i * 0.5 : j * 0.5) * size * (along ? wide : 1)), out = p.clone().sub(heart).multiplyScalar(0.8).add(V(0, 0.75, 0)).normalize();
            leaf.pos.push(p.x, p.y, p.z); leaf.nor.push(out.x, out.y, out.z); leaf.uv.push(cx + (i + 1) * 0.25 * 0.98 + 0.004, cy + (j + 1) * 0.25 * 0.98 + 0.004); const k = tone * (0.72 + 0.28 * Math.min(1, Math.max(0, (p.y - K.height * 0.35) / (K.height * 0.55)))); leaf.col.push(k, k, k);
        }
        leaf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    const clump = (at, r, n) => { for (let i = 0; i < n; i++) { const a = span(0, 6.283), h = span(-0.35, 1), q = Math.sqrt(1 - Math.min(1, h * h)), d = V(Math.cos(a) * q, h, Math.sin(a) * q); card(at.clone().addScaledVector(d, r * span(0.35, 0.75)), d.clone().add(V(span(-0.4, 0.4), 0.45, span(-0.4, 0.4))), K.card * span(0.8, 1.15), bare ? 3 : K.cell, span(0, 6.283), span(0.82, 1.1)); } };
    if (K.bush) { clump(V(0, 0.32, 0), 0.4, bare ? 5 : K.cards); }
    else if (K.tiers) {
        const top = V(span(-0.1, 0.1), K.height, span(-0.1, 0.1)); limb(V(0, 0, 0), top, 0, K.trunk, 0.02, 6);
        for (let t = 0; t < K.tiers; t++) {
            const f = t / (K.tiers - 1), y = K.from + (K.height - 0.3 - K.from) * f ** 0.94, L = K.wide * (K.steep ? Math.sin(Math.PI * (0.14 + f * 0.8)) + 0.12 : 1 - f * 0.88) * span(0.88, 1.08), n = Math.max(6, Math.round((K.steep ? 9 : 15) * (1 - f * 0.55)));
            for (let k = 0; k < n; k++) {
                const a = (k + (t % 2) * 0.5) / n * 6.283 + span(-0.18, 0.18), dip = K.steep ? K.steep : -0.42 + f * 0.95 + span(-0.1, 0.1), d = V(Math.cos(a), dip, Math.sin(a)), size = Math.max(0.34, L * span(0.72, 1.08));
                card(V(top.x * f, y + span(-0.06, 0.06), top.z * f), V(-Math.cos(a) * dip, 1, -Math.sin(a) * dip).add(V(Math.sin(a) * span(-0.5, 0.5), 0.1, -Math.cos(a) * span(-0.5, 0.5))), size, 2, 0, span(0.7, 1.1), d, K.steep ? 0.5 : 0.44);
            }
        }
    } else {
        const fork = V(span(-0.12, 0.12), K.fork, span(-0.12, 0.12)); limb(V(0, 0, 0), fork, 0, K.trunk, K.trunk * 0.78, 5); const tips = [], turn = span(0, 6.283); if (K.leader) { const top = V(fork.x + span(-0.2, 0.2), K.height - 0.5, fork.z + span(-0.2, 0.2)); limb(fork, top, 0, K.trunk * 0.7, 0.02, 4); tips.push(top); }
        for (let i = 0; i < K.limbs; i++) {
            const low = i % 2, a = turn + i / K.limbs * 6.283 + span(-0.25, 0.25), r = K.reach * (low ? span(0.8, 1.05) : span(0.3, 0.6)), y = K.leader ? K.fork + (K.height - K.fork - 0.6) * (i + 0.4) / K.limbs : K.height - 0.75 - (low ? span(0.7, 1.05) : span(0, 0.35)), start = K.leader ? V(fork.x, Math.max(K.fork, y - K.rise * 0.5), fork.z) : fork, tip = V(fork.x + Math.cos(a) * r, y, fork.z + Math.sin(a) * r);
            const path = limb(start, tip, -0.12, K.trunk * 0.55, 0.02); tips.push(tip); for (let k = 0; k < (bare ? 3 : 1); k++) { const p = path[2 + (k % 2)], b = a + span(0.5, 1.1) * (k % 2 ? 1 : -1); const q = V(p.x + Math.cos(b) * span(0.35, 0.7), p.y + span(0.2, 0.55), p.z + Math.sin(b) * span(0.35, 0.7)); limb(p, q, 0, K.trunk * 0.24, 0.012, 3); if (!k) tips.push(q); }
        }
        if (!K.leader) tips.push(V(fork.x, K.height - 0.65, fork.z)); for (const t of tips) clump(t, K.card * 0.5, bare ? 1 : Math.round(K.cards * 0.75));
    }
    const geo = (b, extra) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3)); if (extra) { g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3)); } g.setIndex(b.idx); g.computeBoundingSphere(); return g; };
    const parts = [...(wood.idx.length ? [{ slot: 'bark', geometry: geo(wood) }] : []), { slot: 'leaves', crown: true, geometry: geo(leaf, true) }]; cache.set(key, parts); return parts;
}

const MERGED = {};
let crown = null, shade = null;
export function crownMaterial() {
    if (crown) return crown; const map = sheet('foliage.webp', false);
    crown = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, side: THREE.DoubleSide, vertexColors: true, alphaTest: 0.42 });
    crown.onBeforeCompile = shader => {
        shader.uniforms.uSheet = map;
        shader.vertexShader = `attribute vec3 aA, aB, aC; attribute float aHurt; varying vec3 vA, vB; varying vec2 vLeaf;\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = aA * aHurt; vB = aB * aHurt; vLeaf = uv;')}`;
        shader.fragmentShader = `uniform sampler2D uSheet; varying vec3 vA, vB; varying vec2 vLeaf;\n${shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
            vec4 lf = texture2D(uSheet, vLeaf); diffuseColor.a = lf.a * 1.25; diffuseColor.rgb *= mix(vA, vB, lf.g) * (0.35 + lf.r * 1.05);`)
            .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')}`;
    };
    crown.customProgramCacheKey = () => 'layered-crown'; crown.userData.shared = true; crown.userData.stub = 0.3; return litByGrid(crown);
}
export function mergedCrown(open) {
    if (MERGED[open]) return MERGED[open]; const map = sheet('foliage.webp', false), m = MERGED[open] = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.42 });
    m.onBeforeCompile = shader => {
        shader.uniforms.uSheet = map;
        shader.vertexShader = `attribute vec4 aA, aB; varying vec3 vA, vB; varying vec2 vLeaf;\n${DECODE}\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = unpackInk(aA); vB = unpackInk(aB); vLeaf = uv;')}`;
        shader.fragmentShader = `uniform sampler2D uSheet; varying vec3 vA, vB; varying vec2 vLeaf;\n${shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
            vec4 lf = texture2D(uSheet, vLeaf); diffuseColor.a = lf.a * 1.25; diffuseColor.rgb *= mix(vA, vB, lf.g) * (0.35 + lf.r * 1.05);`)
            .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')}`;
    };
    m.customProgramCacheKey = () => 'merged-crown'; m.userData.whole = !open; m.userData.stub = 0.3; return litByGrid(m);
}
export function crownShadow() {
    if (shade) return shade; const map = sheet('foliage.webp', false); shade = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.42, side: THREE.DoubleSide });
    shade.onBeforeCompile = shader => { shader.uniforms.uSheet = map; shader.vertexShader = `varying vec2 vLeaf;\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf = uv;')}`; shader.fragmentShader = `uniform sampler2D uSheet; varying vec2 vLeaf;\n${shader.fragmentShader.replace('#include <alphatest_fragment>', 'if (texture2D(uSheet, vLeaf).a < 0.4) discard;')}`; };
    shade.customProgramCacheKey = () => 'crown-shadow'; return shade;
}
