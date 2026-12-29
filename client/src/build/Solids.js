import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PROPS } from '../../../shared/build/Catalogue.js';
import { QUALITY } from '../render/Quality.js';
import { litByGrid, sightCut } from './Looks.js';
import { PAINTED } from './Painted.js';

const object = (file, scale, o = {}) => ({ file: `/assets/objects/${file}`, scale, lite: true, ...o });
export const OBJECTS = Object.freeze({
    dumpster: object('dumpster', 0.92), console: object('console', 0.98, { glow: 0.7 }), machine: object('vending', 0.86), generator: object('generator', 0.92),
    crystal: object('crystal', 0.68, { glow: 0.5 }), forklift: object('forklift', 0.97), gurney: object('gurney', 0.97), rift_core: object('rift_core', 1, { glow: 0.9 }),
    vending: object('vending', 0.98), command: object('console', 1, { glow: 0.7 }), genset: object('generator', 1), skip: object('dumpster', 0.98)
});
const SHAPES = new Map(Object.entries(PROPS).filter(([, p]) => p.pieces.length && !p.boxes).map(([kind, p]) => [JSON.stringify(p.pieces), kind]));
for (const [kind, p] of Object.entries(PROPS)) if (p.boxes) SHAPES.set(JSON.stringify(p.pieces), kind);
export const kindOf = model => (model.kind ??= SHAPES.get(JSON.stringify(model.pieces)) || '');
export function solidFor(model, { map = '', style = '' } = {}) {
    const kind = kindOf(model); if (!kind) return null; const art = model.art?.[0] || '';
    for (const [scope, a] of [[map, art], [style, ''], ['*', '']]) { const key = `${scope}|${kind}|${a}`; if (scope && Object.hasOwn(PAINTED, key)) return { key, scale: 1, ...PAINTED[key] }; }
    return Object.hasOwn(OBJECTS, kind) ? { key: `*|${kind}|`, ...OBJECTS[kind] } : null;
}

const cache = new Map();
function glowing(m, power) {
    m.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `{ vec3 c = diffuseColor.rgb; float lit = smoothstep(0.05, 0.3, min(c.b, max(c.g, c.r * 0.9)) - c.r * 0.45) * smoothstep(0.12, 0.4, c.b); totalEmissiveRadiance += c * lit * ${power.toFixed(2)}; }`); };
    m.customProgramCacheKey = () => `solid-glow-${power}`; return m;
}
export function loadSolid(solid) {
    const file = `${solid.file}${solid.lite && QUALITY.name === 'mobile' ? '-lite' : ''}.glb`; if (cache.has(file)) return cache.get(file).ready;
    const entry = { parts: null, ready: null }; cache.set(file, entry);
    entry.ready = typeof document === 'undefined' ? Promise.resolve(null) : new GLTFLoader().loadAsync(file).then(({ scene }) => {
        const parts = []; scene.updateMatrixWorld(true);
        scene.traverse(o => { if (!o.isMesh) return; const material = o.material.clone(); material.metalness = 0; litByGrid(solid.glow ? glowing(material, solid.glow) : material); let lamp = null; if (o.userData.slot) { lamp = o.material.clone(); Object.assign(lamp, { metalness: 0, emissive: new THREE.Color(0xffffff), emissiveMap: lamp.map, emissiveIntensity: 0.9 }); sightCut(lamp); } const geometry = o.geometry.clone().applyMatrix4(o.matrixWorld); geometry.computeBoundingSphere(); parts.push({ slot: o.userData.slot || 'solid', mean: o.userData.mean || null, geometry, material, lamp }); });
        entry.parts = parts; return parts;
    }).catch(() => null);
    return entry.ready;
}
export function repaint(mean, hex) { const want = new THREE.Color(hex); return ['r', 'g', 'b'].map((k, i) => Math.min(3, Math.max(0.12, want[k] / Math.max(0.02, mean[i])))); }
export const solidParts = solid => cache.get(`${solid.file}${solid.lite && QUALITY.name === 'mobile' ? '-lite' : ''}.glb`)?.parts || null;
