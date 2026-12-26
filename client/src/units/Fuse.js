import * as THREE from 'three';
import '../render/LightCull.js';
import { SheetArray, DECODE } from '../build/Sheets.js';
import { SOLDIER_KIT } from './SoldierKit.js';

const ink = v => Math.min(255, Math.sqrt(Math.max(0, v) / 2) * 255), ONE = new THREE.Matrix4(), DEAD = new THREE.Matrix4().set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1);
const colors = new SheetArray({ room: 4, step: 4, color: THREE.SRGBColorSpace, blank: [255, 255, 255, 255] }), bumps = new SheetArray({ room: 4, step: 4, blank: [128, 128, 255, 255] });
const FILES = { camo: 'camo', cloth: 'cloth', gear: 'cordura', armor: 'armor' }, HOME = '/assets/characters/soldier/', shapes = new Map();
export const soldierSheets = Object.freeze({ colors, bumps, upload(renderer) { if (colors.queue.length) colors.upload(renderer); if (bumps.queue.length) bumps.upload(renderer); }, ready: () => Promise.all([colors.ready(), bumps.ready()]) });

const pageOf = map => { for (const [k, t] of Object.entries(SOLDIER_KIT.textures)) if (t?.map && t.map === map) { bumps.layer(`${HOME}${FILES[k]}_n.jpg`); return colors.layer(`${HOME}${FILES[k]}.jpg`) + 1; } return -1; };
const fits = m => m.isMeshStandardMaterial && !m.transparent && !m.userData.fused && (!m.map || pageOf(m.map) > 0) && (m.side === THREE.FrontSide);

class Bones extends THREE.Skeleton {
    constructor(nodes, top) { super(nodes, nodes.map(() => ONE)); this.top = top; }
    update() {
        const { bones, boneMatrices, top } = this;
        bones.forEach((b, i) => { let on = true; for (let n = b; n && n !== top; n = n.parent) if (!n.visible) { on = false; break; } (on ? b.matrixWorld : DEAD).toArray(boneMatrices, i * 16); });
        if (this.boneTexture) this.boneTexture.needsUpdate = true;
    }
}

function fusedMaterial(clipping) {
    for (const s of [colors, bumps]) if (!s.uniform.value) s.uniform.value = s.make(s.room);
    const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, clippingPlanes: clipping || null }); m.userData.fused = true;
    m.onBeforeCompile = shader => {
        shader.uniforms.uCloth = colors.uniform; shader.uniforms.uWeave = bumps.uniform;
        shader.vertexShader = `attribute vec4 aInk, aSort; varying vec3 vInk; varying vec2 vWeave; flat varying vec4 vSort; flat varying vec2 vGleam;\n${DECODE}\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvInk = unpackInk(aInk); vWeave = uv; vSort = vec4(floor(aSort.x * 255.0 + 0.5), aSort.yzw); vGleam = vec2(aInk.w, 0.0);')}`;
        shader.fragmentShader = `precision highp sampler2DArray; uniform sampler2DArray uCloth, uWeave; varying vec3 vInk; varying vec2 vWeave; flat varying vec4 vSort; flat varying vec2 vGleam;\n${shader.fragmentShader
            .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 page = vec3(vWeave, max(0.0, vSort.x - 1.0)), cloth = texture(uCloth, page).rgb, weave = texture(uWeave, page).xyz * 2.0 - 1.0; diffuseColor.rgb *= vInk * (vSort.x > 0.5 ? cloth : vec3(1.0));')
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSort.y;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSort.z;')
            .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuse * vInk * vGleam.x;')
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            if (vSort.x > 0.5 && vSort.w > 0.0) { vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 st0 = dFdx(vWeave), st1 = dFdy(vWeave); vec3 q1p = cross(q1, normal), q0p = cross(normal, q0), T = q1p * st0.x + q0p * st1.x, B = q1p * st0.y + q0p * st1.y; float det = max(dot(T, T), dot(B, B)), k = det == 0.0 ? 0.0 : inversesqrt(det); normal = normalize(mat3(T * k, B * k, normal) * vec3(weave.xy * vSort.w, weave.z)); }`)}`;
    };
    m.customProgramCacheKey = () => 'fused-body'; return m;
}

function build(parts) {
    let verts = 0, count = 0; for (const p of parts) { const g = p.mesh.geometry; verts += g.attributes.position.count; count += g.index ? g.index.count : g.attributes.position.count; }
    const P = new Float32Array(verts * 3), N = new Int8Array(verts * 4), U = new Float32Array(verts * 2), I = new Uint8Array(verts * 4), S = new Uint8Array(verts * 4), B = new Uint8Array(verts * 4), W = new Uint8Array(verts * 4), idx = verts > 65535 ? new Uint32Array(count) : new Uint16Array(count);
    const v = new THREE.Vector3(), nm = new THREE.Matrix3(); let at = 0, k = 0;
    for (const { mesh, bone, flip } of parts) {
        const g = mesh.geometry, a = g.attributes, m = mesh.material, page = m.map ? pageOf(m.map) : 0, own = m.vertexColors && a.color, rep = m.map?.repeat?.x || 1; mesh.updateMatrix(); nm.getNormalMatrix(mesh.matrix);
        const glow = m.emissive.getHex() ? m.emissiveIntensity : 0, sort = [page, Math.round(m.roughness * 255), Math.round(m.metalness * 255), m.normalMap ? Math.round(Math.min(1, m.normalScale.x) * 255) : 0];
        for (let i = 0; i < a.position.count; i++) {
            const j = at + i; v.fromBufferAttribute(a.position, i).applyMatrix4(mesh.matrix); P[j * 3] = v.x; P[j * 3 + 1] = v.y; P[j * 3 + 2] = v.z;
            v.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize(); N[j * 4] = v.x * 127; N[j * 4 + 1] = v.y * 127; N[j * 4 + 2] = v.z * 127;
            if (a.uv) { U[j * 2] = a.uv.getX(i) * rep; U[j * 2 + 1] = a.uv.getY(i) * rep; }
            I[j * 4] = ink(m.color.r * (own ? a.color.getX(i) : 1)); I[j * 4 + 1] = ink(m.color.g * (own ? a.color.getY(i) : 1)); I[j * 4 + 2] = ink(m.color.b * (own ? a.color.getZ(i) : 1)); I[j * 4 + 3] = Math.min(255, glow * 255);
            S.set(sort, j * 4); B[j * 4] = bone; W[j * 4] = 255;
        }
        const n = g.index ? g.index.count : a.position.count, id = i => at + (g.index ? g.index.getX(i) : i);
        for (let i = 0; i < n; i += 3) { idx[k++] = id(i); idx[k++] = id(flip ? i + 2 : i + 1); idx[k++] = id(flip ? i + 1 : i + 2); }
        at += a.position.count;
    }
    const g = new THREE.BufferGeometry(), set = (name, a, size, norm = false) => g.setAttribute(name, new THREE.BufferAttribute(a, size, norm));
    set('position', P, 3); set('normal', N, 4, true); set('uv', U, 2); set('aInk', I, 4, true); set('aSort', S, 4, true); set('skinIndex', B, 4); set('skinWeight', W, 4, true); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3); return g;
}

export function skin(geometry, material, skeleton) {
    const m = new THREE.SkinnedMesh(geometry, material); m.bindMode = THREE.DetachedBindMode; m.bind(skeleton, ONE); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3.2); m.boundingBox = new THREE.Box3(); return m;
}

export function fuse(model, { key = null, extra = null } = {}) {
    if (!SOLDIER_KIT.ready || typeof document === 'undefined') return null;
    const root = model.root, found = []; root.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && !o.userData.xray && !Array.isArray(o.material) && fits(o.material) && !extra?.(o)) found.push(o); });
    const list = [...(model.fused?.userData.parts.filter(p => p.node.parent && !p.gone) || []).map(p => ({ mesh: p.mesh, node: p.node })), ...found.map(mesh => ({ mesh, node: mesh.parent }))]; if (list.length < 2) return null;
    root.updateWorldMatrix(true, true); const nodes = [...new Set(list.map(p => p.node))]; if (nodes.length > 250) return null;
    const parts = list.map(({ mesh, node }) => ({ mesh, node, bone: nodes.indexOf(node), flip: node.matrixWorld.determinant() < 0 })), own = key && `${key}|${parts.map(p => `${p.mesh.geometry.uuid}:${p.mesh.material.color.getHexString()}:${p.bone}`).join()}`;
    let shape = own && shapes.get(own); if (!shape) { shape = { geometry: build(parts), users: 0 }; if (own) shapes.set(own, shape); } shape.users++;
    release(model); const skeleton = new Bones(nodes, root), mesh = skin(shape.geometry, model.skinMaterial ||= fusedMaterial(model.clipping), skeleton); mesh.name = 'body';
    for (const p of found) p.removeFromParent();
    Object.assign(mesh.userData, { parts, shape, key: own, unitId: model.unit.id }); mesh.castShadow = mesh.receiveShadow = true;
    mesh.raycast = (ray, hits) => { for (const p of parts) { p.mesh.matrixWorld.multiplyMatrices(p.node.matrixWorld, p.mesh.matrix); p.mesh.userData.unitId = model.unit.id; p.mesh.raycast(ray, hits); } };
    root.add(mesh); model.fused = mesh; return mesh;
}
export function release(model) {
    const m = model.fused; if (!m) return; m.removeFromParent(); m.skeleton.dispose(); const s = m.userData.shape; if (!--s.users) { s.geometry.dispose(); shapes.delete(m.userData.key); } model.fused = null;
}
export function dropParts(model, node) { for (const p of model.fused?.userData.parts || []) if (p.node === node) p.gone = true; }
