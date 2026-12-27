import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MaterialLibrary } from './render/MaterialLibrary.js';
import { KitLibrary } from './render/kit/KitLibrary.js';
import { LIGHTING } from './render/Scene.js';
import { BuildView } from './build/BuildView.js';
import { operationMap, sanitizeDesc } from '../../shared/session/Scenarios.js';
import { makeWorld } from '../../shared/build/Worlds.js';
import { makePaintTest } from '../../shared/build/PaintTest.js';
import { reviewMap } from '../../shared/build/Mission.js';
import { trianglesOf, paintKey, boxOf } from './build/Paint.js';
import { lightUniforms } from './build/Looks.js';
lightUniforms.uGuide = { value: 0 }; THREE.ShaderChunk.color_pars_fragment += '\nuniform float uGuide;\n';
THREE.ShaderChunk.dithering_fragment += '\n#ifdef STANDARD\nif (uGuide > 1.5) gl_FragColor = vec4(normalize(vNormal) * 0.5 + 0.5, 1.0); else if (uGuide > 0.5) { float d = gl_FragCoord.z; vec3 e = fract(d * vec3(1.0, 255.0, 65025.0)); e -= e.yzz * vec3(1.0 / 255.0, 1.0 / 255.0, 0.0); gl_FragColor = vec4(e, 1.0); }\n#endif\n';
const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('#c'), antialias: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(); scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const sun = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight(); scene.add(sun, sun.target, hemi); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
const materials = new MaterialLibrary(renderer, []), kit = new KitLibrary(materials); let map, view, mission; const lamps = new THREE.Group(); scene.add(lamps);
window.load = async ({ plot, seed = 1, world, light, dimension, interiors }) => {
    map = plot === 'warm-house' ? { ...makePaintTest(seed), ...(window.unpaint ? { paint: undefined } : {}) } : world ? makeWorld(world, seed, []) : operationMap(sanitizeDesc({ scenario: 'operation', seed, operation: { plot } })); if (dimension) map = { ...map, skin: dimension };
    const review = reviewMap(map, { seed }); view?.dispose(); mission = review.mission; view = new BuildView(scene, mission.store, materials, kit, { map, preview: true, interiors: interiors || 'textured' }); view.flush(); await view.looks.ready();
    const L = LIGHTING[light || 'overcast'], c = new THREE.Vector3(map.width / 2, 0, map.depth / 2), r = Math.hypot(map.width, map.depth) / 2 + 3;
    sun.color.set(L.sun); sun.intensity = L.sunI; hemi.color.set(L.sky); hemi.groundColor.set(L.ground); hemi.intensity = L.hemiI + 0.25; scene.environmentIntensity = L.env + 0.1; renderer.toneMappingExposure = L.exposure; scene.background = new THREE.Color(light === 'night' || map.outside === 'dark' ? 0x050607 : 0x14191c);
    sun.target.position.copy(c); sun.position.copy(c).addScaledVector(new THREE.Vector3(...L.sunDir).normalize(), r * 2); Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: r * 5 }); sun.shadow.camera.updateProjectionMatrix();
    lamps.clear(); if (light === 'night') for (const d of mission.store.build.lamps || []) { if (lamps.children.length > 40) break; }
    return { name: map.name, w: map.width, d: map.depth, base: mission.store.build.base, objective: map.objective, start: mission.spawns.player[0], obj: mission.objective, errors: review.notes.filter(n => n.level === 'error').map(n => n.ref + ' ' + n.text), warnings: review.notes.filter(n => n.level !== 'error').length, enemies: mission.spawns.enemy.length, buildings: mission.buildings.map(b => [b.id, b.name, b.floors]), rooms: mission.rooms.length };
};
// level: absolute height (metres above street) whose floor stays open; Infinity shows all
window.shot = ({ w = 1344, h = 756, yaw = 45, pitch = 45, fov = 30, zoom = 1, open = null, top = false, eye = null, look = null, hide = false, guide = 0, at = null, span = null, only = null, near = 1, far = 500 }) => {
    renderer.setPixelRatio(1); renderer.setSize(w, h, false); const b0 = mission.store.build.base, levels = new Map();
    if (open != null) for (const b of mission.buildings) { let l = -1; b.floors.slice(0, -1).forEach((f, i) => { if (f - b0 <= open + 0.6) l = i; }); if (!only || only.includes(b.id)) levels.set(b.id, Math.max(0, l)); }
    view.buildingView = { levels, ceilingOf: id => { const b = mission.buildings.find(x => x.id === id); return b && levels.has(id) ? b.floors[levels.get(id) + 1] - 0.3 : Infinity; } };
    view.setCut(open != null && open < -1 ? b0 + open + 2.9 : Infinity);
    view.applyVisibility(); const c = new THREE.Vector3(map.width / 2, b0 + (open != null && open < -1 ? open : 0), map.depth / 2); if (at) c.set(at[0], b0 + at[2], at[1]); let cam;
    if (top) { const k = Math.max(map.width / w, map.depth / h) * 1.06 / zoom; cam = new THREE.OrthographicCamera(-w * k / 2, w * k / 2, h * k / 2, -h * k / 2, 1, 300); cam.up.set(0, 0, -1); cam.position.set(c.x, 120, c.z); cam.lookAt(c.x, 0, c.z); }
    else if (eye) { cam = new THREE.PerspectiveCamera(62, w / h, 0.1, 400); cam.position.set(eye[0], eye[2], eye[1]); cam.lookAt(look[0], look[2], look[1]); }
    else { cam = new THREE.PerspectiveCamera(fov, w / h, near, far); const y = yaw * Math.PI / 180, p = pitch * Math.PI / 180, half = span || Math.hypot(map.width, map.depth) / 2, D = half / Math.tan(fov * w / h * Math.PI / 360 * 0.93) * 1.12 / zoom; cam.position.set(c.x + Math.sin(y) * Math.cos(p) * D, c.y + Math.sin(p) * D, c.z + Math.cos(y) * Math.cos(p) * D); cam.lookAt(c); }
    cam.updateMatrixWorld(); lightUniforms.uGuide.value = guide; const tm = renderer.toneMappingExposure; renderer.toneMappingExposure = tm * 0.74; renderer.render(scene, cam); renderer.toneMappingExposure = tm; window.cam = { projection: cam.projectionMatrix.toArray(), world: cam.matrixWorld.toArray(), w, h, near: cam.near, far: cam.far }; return document.querySelector('#c').toDataURL('image/png');
};
window.exportParts = () => { const out = []; for (const p of mission.store.parts) { const t = trianglesOf(view, p); out.push({ key: paintKey(p), kind: p.kind, model: p.model?.pieces?.[0]?.[0] || '', mat: p.material || p.mat || '', building: p.building || '', level: p.level || 0, broken: !!p.broken, box: boxOf(p), pos: t.pos.map(v => Math.round(v * 1e4) / 1e4), side: t.side, torn: t.torn }); } return JSON.stringify(out); };
window.mapJson = () => JSON.stringify(map); window.ready = true;
import { explodeVoxels, isProtectedFloor } from '../../shared/voxel/Destruction.js';
import { bakePaint } from './build/Paint.js';
const look = p => { let uv = [], pos = [], n = 0; bakePaint(view, view.paint, p, { painted(o) { uv = o.uv; pos = o.pos; }, shell() { n++; }, model() { n++; } }); let a = 0, b = 0; for (let i = 0; i < uv.length; i += 2) { a += uv[i]; b += uv[i + 1]; } return { a, b, t: pos.length / 9, n, own: view.paint.parts.has(paintKey(p)), nan: pos.some(v => !Number.isFinite(v)) }; };
let first; window.blast = (x, y, h, radius = 2.6, power = 8) => { const s = mission.store, t0 = performance.now(), b0 = s.parts.filter(p => p.broken).length; first ||= new Map(s.parts.map(p => [p.id, look(p)])); s.record(() => { explodeVoxels(s, { x, y, h, radius, power, damage: 14 }, { canDamage: window.deep ? null : (x, y, z) => !isProtectedFloor(s, x, y, z, window.gl ||= (() => { const a = new Int16Array(s.width * s.depth); for (let j = 0; j < s.depth; j++) for (let i = 0; i < s.width; i++) a[i + j * s.width] = 1; return a; })()) }); s.settle(); }); const t1 = performance.now(); view.flush(); const t2 = performance.now(); return { broke: s.parts.filter(p => p.broken).length - b0, sim: t1 - t0, draw: t2 - t1 }; };
window.verify = () => { const r = { live: 0, broken: 0, lost: [], shifted: [], nan: [], strange: [], decor: [] }; for (const p of mission.store.parts) { if (p.broken) { r.broken++; continue; } r.live++; const q = look(p), f = first?.get(p.id), id = `${p.kind}${p.id}`; if (q.nan) r.nan.push(id); if (!q.own) r.strange.push(id); if (f && !q.t && !q.n && (f.t || f.n)) r.lost.push(id); if (f && f.t === q.t && Math.hypot(f.a - q.a, f.b - q.b) > 1e-6 * f.t) r.shifted.push(id); }
    for (const d of view.compiled.decor) { const [x, y, z] = d.model.at, held = mission.store.bucket(x, y).some(({ p }) => !p.broken && (Math.abs(boxOf(p)[1] - z) < 0.6 || Math.abs(boxOf(p)[4] - z) < 0.6 || p.kind === 'wall')); if (!held) r.decor.push(`${d.model.pieces[0][0]}@${[x, y, z].map(v => v.toFixed(1))}`); } r.geo = renderer.info.memory.geometries; r.tris = renderer.info.render.triangles; r.calls = renderer.info.render.calls; return r; };
window.timing = () => { const r = []; for (let i = 0; i < 5; i++) { const t = performance.now(); view.rebuildAll(); r.push(Math.round(performance.now() - t)); } return r; };
window.lamps0 = () => ({ total: view.compiled.decor.filter(d => d.ceiling).length, held: view.compiled.decor.filter(d => d.ceiling && view.held(d)).length, drawn: view.decorUp });
