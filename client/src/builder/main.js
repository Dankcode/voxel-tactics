import { shutWays } from '../../../shared/build/Ways.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MaterialLibrary } from '../render/MaterialLibrary.js';
import { KitLibrary } from '../render/kit/KitLibrary.js';
import { LIGHTING } from '../render/Scene.js';
import { BuildView } from '../build/BuildView.js';
import { applyEdits, emptyMap, find, typeOf, FORMAT } from '../../../shared/build/Edit.js';
import { OPENINGS, PROPS, SKINS, SURFACES, WALL_MATERIALS, LOOK_SLOTS, resolveLooks } from '../../../shared/build/Catalogue.js';
import { blockRing, buildingLevels, levelHeights, openingAnchor } from '../../../shared/build/Compile.js';
import { makeMap, MAP_THEMES } from '../../../shared/build/MapMaker.js';
import { reviewMap } from '../../../shared/build/Mission.js';
import { DEG, area, boundsOf, dist, intersect, place, rotatePt } from '../../../shared/build/Geometry.js';

const $ = s => document.querySelector(s), DRAFT = 'fireteam.builder.draft', PLAY = 'fireteam.builder.play';
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } } };
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const r2 = v => Math.round(v * 100) / 100;

const renderer = new THREE.WebGLRenderer({ canvas: $('#stage'), antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 1, 0.5, 400), controls = new OrbitControls(camera, renderer.domElement);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const sun = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight(); scene.add(sun, sun.target, hemi);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
Object.assign(controls, { maxPolarAngle: 1.45, screenSpacePanning: false, minDistance: 5, maxDistance: 110, enableDamping: false });
controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE }; controls.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE };
const marks = new THREE.Group(); scene.add(marks);
let queued = false; const draw = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; renderer.render(scene, camera); }); } };
controls.addEventListener('change', draw);
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); draw(); }
addEventListener('resize', resize);

const materials = new MaterialLibrary(renderer, []), kit = new KitLibrary(materials);

let map = null, view = null, mission = null, selected = null, floor = null, tab = 'Blocks', drag = null, past = [], future = [], canSave = false, saved = '';
const world = () => mission.store, base = () => world().build.base;
const toast = text => { const t = $('#toast'); t.textContent = text; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 3200); };

function edit(edits, { select = null } = {}) {
    try {
        const { map: next, touched } = applyEdits(map, edits);
        if (!show(next)) return null;
        past.push(map); if (past.length > 80) past.shift(); future = [];
        map = next; if (select !== null) selected = select === true ? touched.at(-1) : select;
        after(); return touched;
    } catch (e) { toast(e.message.replace(/^Edit \d+ \(\w+\): /, '')); return null; }
}
function show(next) {
    let review; try { review = reviewMap(next); } catch (e) { toast(`That does not work: ${e.message}`); return false; }
    review.notes.push(...shutWays(review.mission.store).map(p => ({ ref: p.ref, level: 'warning', text: `Nobody can get through this ${p.kind}.` })));
    view?.dispose(); mission = review.mission;
    view = new BuildView(scene, mission.store, materials, kit, { map: next, preview: true });
    view.flush(); applyFloor(); view.looks.ready().then(draw);
    notes(review); return true;
}
function open(next, { fresh = true } = {}) { if (!show(next)) return; if (fresh) { past = []; future = []; selected = null; frame(next); } map = next; after(); }
function after() { store.set(DRAFT, JSON.stringify(map)); if (selected) try { find(map, selected); } catch { selected = null; } light(); inspector(); floors(); outlineSelected(); bar(); draw(); }
const step = (from, to) => { if (!from.length) return; const m = from.pop(); to.push(map); show(m); map = m; after(); };
function frame(m) { controls.target.set(m.width / 2, 1, m.depth / 2); const d = Math.max(m.width, m.depth); camera.position.set(m.width / 2 + d * 0.42, d * 0.72, m.depth / 2 + d * 0.62); controls.update(); }
function light() {
    const L = LIGHTING[map.lighting] || LIGHTING.dusk, c = new THREE.Vector3(map.width / 2, 0, map.depth / 2), r = Math.hypot(map.width, map.depth) / 2 + 3;
    sun.color.set(L.sun); sun.intensity = L.sunI; hemi.color.set(L.sky); hemi.groundColor.set(L.ground); hemi.intensity = L.hemiI + 0.25; scene.environmentIntensity = L.env + 0.1; renderer.toneMappingExposure = L.exposure; scene.background = new THREE.Color(0x14191c);
    sun.target.position.copy(c); sun.position.copy(c).addScaledVector(new THREE.Vector3(...L.sunDir).normalize(), r * 2); Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: r * 5 }); sun.shadow.camera.updateProjectionMatrix();
}

const selectedBuilding = () => { const m = /^buildings\/([^/]+)/.exec(selected || ''); return m ? map.buildings.find(b => b.id === m[1]) : null; };
function applyFloor() {
    const id = floor?.building, l = floor?.level;
    view.buildingView = { ceilingOf: b => { if (b !== id) return Infinity; const m = mission.buildings.find(x => x.id === b); return m && l < m.storeys ? m.floors[l + 1] - 0.3 : Infinity; } };
    view.applyVisibility();
}
function floors() {
    const box = $('#floors'), b = selectedBuilding(); box.replaceChildren();
    if (!b) { box.hidden = true; floor = null; applyFloor(); return; }
    box.hidden = false; const n = buildingLevels(b).length; if (floor && (floor.building !== b.id || floor.level >= n)) { floor = null; applyFloor(); }
    const add = (text, l) => { const e = el('button', { textContent: text, onclick: () => { floor = l === null ? null : { building: b.id, level: l }; applyFloor(); floors(); outlineSelected(); draw(); } }); e.setAttribute('aria-pressed', String(l === null ? !floor : floor?.level === l)); box.append(e); };
    add('Whole building', null); for (let l = n - 1; l >= 0; l--) add(l ? `Floor ${l + 1}` : 'Ground floor', l);
}
const activeLevel = () => floor?.level ?? 0;

const icon = d => `<svg viewBox="0 0 40 36" aria-hidden="true"><path d="${d}"/></svg>`;
const I = { box: 'M6 12l14-7 14 7v13l-14 7-14-7zM6 12l14 7 14-7M20 19v13', soft: 'M10 9q10-6 20 0 6 3 5 8v5q0 4-6 7-9 4-18 0-6-3-6-7v-5q-1-5 5-8zM5 16q7 6 15 6t15-6', round: 'M6 10a14 5 0 1 0 28 0a14 5 0 1 0-28 0v16a14 5 0 0 0 28 0V10', door: 'M12 32V6h16v26M8 32h24M24 20v1', window: 'M8 8h24v20H8zM20 8v20M8 18h24M5 28h30', wall: 'M4 26l22-11v-9L4 17zM26 6l8 4v9l-8-4M4 26l8 4 22-11', stair: 'M5 30h7v-6h7v-6h7v-6h8V6', spiral: 'M20 4v28M20 10l12 4M20 14l8 8M20 18l-4 9M20 22l-11 2M20 26l-10-6', ladder: 'M13 3v30M27 3v30M13 9h14M13 16h14M13 23h14M13 30h14', deck: 'M4 22l16 7 16-7-16-7zM4 22v-8M36 22v-8M20 29v-8M4 14l16 7 16-7', prop: 'M10 14h20v14H10zM10 14l5-6h20l-5 6M30 28l5-6V8', road: 'M4 30Q14 28 18 18T34 6M12 32Q22 30 26 20T38 12', ground: 'M4 20q8-10 18-8t14 6-6 10-18 2-8-10z' };
const TILES = {
    Blocks: [
        { label: 'Building', icon: I.box, make: p => ({ type: 'building', item: { x: p[0], y: p[1], levels: [{ height: 3.2 }], blocks: [{ id: 'a', shape: 'box', x: -5, y: -4, w: 10, d: 8 }], openings: [{ id: 'o1', kind: 'door', block: 'a', side: 's', at: 0.5 }] } }) },
        { label: 'Rounded building', icon: I.soft, make: p => ({ type: 'building', item: { x: p[0], y: p[1], levels: [{ height: 3.2 }], blocks: [{ id: 'a', shape: 'box', x: -5, y: -4, w: 10, d: 8, corner: 2 }], openings: [{ id: 'o1', kind: 'door', block: 'a', side: 's', at: 0.5 }] } }) },
        { label: 'Round building', icon: I.round, make: p => ({ type: 'building', item: { x: p[0], y: p[1], levels: [{ height: 3.2 }], blocks: [{ id: 'a', shape: 'round', x: 0, y: 0, r: 4.5 }], openings: [{ id: 'o1', kind: 'door', block: 'a', angle: 90 }] } }) },
        { label: 'Add box to building', icon: I.box, inside: true, make: (p, b) => ({ type: 'block', item: { shape: 'box', x: p[0] - 3, y: p[1] - 2.5, w: 6, d: 5, from: activeLevel() } }) },
        { label: 'Add round part', icon: I.round, inside: true, make: p => ({ type: 'block', item: { shape: 'round', x: p[0], y: p[1], r: 3, from: activeLevel() } }) },
        { label: 'Curved road', icon: I.road, make: p => ({ type: 'road', item: { path: [[p[0] - 12, p[1] + 3], [p[0], p[1]], [p[0] + 12, p[1] + 3]], width: 7 } }) },
        { label: 'Ground area', icon: I.ground, make: p => ({ type: 'ground', item: { shape: 'box', x: p[0] - 4, y: p[1] - 3, w: 8, d: 6, corner: 1.5, surface: 'lawn', h: 0.16 } }) },
        { label: 'Raised ground', icon: I.deck, make: p => ({ type: 'ground', item: { shape: 'box', x: p[0] - 6, y: p[1] - 5, w: 12, d: 10, corner: 2, surface: 'concrete', h: 2.4, rail: true } }) },
        { label: 'Outside steps', icon: I.stair, make: p => ({ type: 'steps', item: { x: p[0], y: p[1], yaw: -90, h0: 0.12, h1: 2.4, width: 2 } }) },
        { label: 'Ramp', icon: I.ground, make: p => ({ type: 'ground', item: { shape: 'box', x: p[0] - 2, y: p[1] - 3.5, w: 4, d: 7, surface: 'concrete', h: 0.12, ramp: { dir: -90, to: 2.4 } } }) }
    ],
    Openings: Object.entries(OPENINGS).map(([kind, o]) => ({ label: o.label, icon: o.fill === 'glass' ? I.window : I.door, opening: kind })),
    Structure: [
        { label: 'Stair', icon: I.stair, inside: true, make: p => ({ type: 'stair', item: { x: p[0], y: p[1], yaw: 0, level: activeLevel(), width: 1.5 } }) },
        { label: 'Spiral stair', icon: I.spiral, inside: true, make: p => ({ type: 'stair', item: { kind: 'spiral', x: p[0], y: p[1], yaw: 0, level: activeLevel() } }) },
        { label: 'Ladder', icon: I.ladder, inside: true, make: p => ({ type: 'ladder', item: { x: p[0], y: p[1], yaw: 0 } }) },
        { label: 'Inner wall', icon: I.wall, inside: true, make: p => ({ type: 'wall', item: { path: [[p[0] - 2.5, p[1]], [p[0] + 2.5, p[1]]], level: activeLevel(), openings: [{ kind: 'door', at: 0.5 }] } }) },
        { label: 'Curved wall', icon: I.soft, inside: true, make: p => ({ type: 'wall', item: { path: [[p[0] - 3, p[1]], [p[0] + 3, p[1]]], bulge: 1.4, level: activeLevel(), openings: [{ kind: 'arch', at: 0.5 }] } }) },
        { label: 'Balcony or deck', icon: I.deck, inside: true, make: (p, b) => ({ type: 'deck', item: { shape: 'box', x: p[0] - 2, y: p[1] - 1, w: 4, d: 2, h: r2(levelHeights(b)[Math.max(1, activeLevel())]) } }) },
        { label: 'Floor opening', icon: I.round, inside: true, make: p => ({ type: 'hatch', item: { shape: 'round', x: p[0], y: p[1], r: 1.6, level: Math.max(1, activeLevel()) } }) }
    ]
};
for (const [g, name] of [['street', 'Street'], ['planting', 'Planting'], ['interior', 'Interior'], ['roof', 'Roof'], ['dressing', 'Dressing'], ['rift', 'Rift']]) TILES[name] = Object.entries(PROPS).filter(([, p]) => p.group === g).map(([kind, p]) => ({ label: p.label, icon: I.prop, prop: kind }));

function palette() {
    $('#tabs').replaceChildren(...Object.keys(TILES).map(t => { const b = el('button', { textContent: t, onclick: () => { tab = t; palette(); } }); b.setAttribute('aria-pressed', String(t === tab)); return b; }));
    $('#tiles').replaceChildren(...TILES[tab].map(t => {
        const b = el('button', { className: 'tile', innerHTML: `${icon(t.icon)}<span>${t.label}</span>` });
        b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('on'); drag = { kind: 'new', tile: t, button: b, moved: false }; addEventListener('pointermove', onMove); addEventListener('pointerup', onUp, { once: true }); });
        b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); drop(t, { ground: [r2(controls.target.x), r2(controls.target.z)] }); } });
        return b;
    }));
    $('#hint').textContent = tab === 'Openings' ? 'Drag onto a wall. Drag it along afterwards to slide it.' : tab === 'Structure' ? 'Drop these on a building. Pick a floor on the right to work on it.' : 'Drag onto the map. Right-drag turns the view, middle-drag moves it, wheel zooms. Hold Alt for fine steps.';
}

const ray = new THREE.Raycaster();
function cast(e) { ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera); return ray.ray; }
function pick(e) {
    const { origin: o, direction: d } = cast(e), w = world(), from = { x: o.x, y: o.z, h: o.y }, to = { x: o.x + d.x * 300, y: o.z + d.z * 300, h: o.y + d.y * 300 };
    const cut = p => { const top = view.buildingView.ceilingOf(p.building); return Number.isFinite(top) && Math.min(...p.solids.map(s => s.z0)) >= top - 0.05; };
    const r = w.castRay(from, to, { skipStart: false, blocks: () => !cut(w.probe.p) });
    return r.hit ? { part: r.part, at: r.point } : null;
}
function onPlane(e, h) { const { origin: o, direction: d } = cast(e), t = (h - o.y) / d.y; return t > 0 && t < 400 ? [o.x + d.x * t, o.z + d.z * t] : null; }
const snap = (v, e) => (e?.altKey ? Math.round(v * 20) / 20 : Math.round(v * 2) / 2);
const toLocal = (b, p) => rotatePt([p[0] - (b.x || 0), p[1] - (b.y || 0)], -(b.rot || 0) * DEG);

function drop(t, { e = null, ground = null }) {
    const hit = e && pick(e), p = ground || (hit ? [hit.at.x, hit.at.y] : e && onPlane(e, base())); if (!p) return;
    const at = p.map(v => snap(v, e));
    if (t.opening) {
        const ref = hit?.part.ref?.split('/').slice(0, 2).join('/');
        if (!hit?.part.building || !['wall', 'window', 'door'].includes(hit.part.kind)) { toast('Drop windows and doors on a wall.'); return; }
        const own = /\/walls\/([^/]+)/.exec(hit.part.ref), b = find(map, ref).item;
        if (own) { const w = b.walls.find(x => x.id === own[1]), q = toLocal(b, p), L = dist(w.path[0], w.path.at(-1)), u = ((q[0] - w.path[0][0]) * (w.path.at(-1)[0] - w.path[0][0]) + (q[1] - w.path[0][1]) * (w.path.at(-1)[1] - w.path[0][1])) / (L * L); edit([{ do: 'set', ref: `${ref}/walls/${w.id}`, changes: { openings: [...(w.openings || []), { kind: t.opening, at: r2(Math.max(0.05, Math.min(0.95, u))) }] } }], { select: `${ref}/walls/${w.id}` }); return; }
        const spot = onBlock(b, p, hit.part.level); if (!spot) return;
        edit([{ do: 'add', type: 'opening', into: ref, item: { kind: t.opening, level: hit.part.level, ...spot } }], { select: true });
        return;
    }
    let b = null, ref = null;
    if (t.inside || t.prop) { const id = hit?.part.building || (t.inside ? selectedBuilding()?.id : null); if (id) { b = map.buildings.find(x => x.id === id); ref = `buildings/${id}`; } }
    if (t.inside && !b) { toast('Drop this on a building.'); return; }
    if (t.prop) {
        if (!b) { edit([{ do: 'add', type: 'prop', item: { kind: t.prop, x: at[0], y: at[1], yaw: 0 } }], { select: true }); return; }
        const q = toLocal(b, p).map(v => snap(v, e)), h = hit.at.h - base(), F = levelHeights(b), l = F.findIndex((f, i) => i < F.length - 1 && Math.abs(f - h) < 0.4);
        edit([{ do: 'add', type: 'prop', into: ref, item: { kind: t.prop, x: q[0], y: q[1], yaw: 0, ...(l >= 0 ? { level: l } : { h: r2(h) }) } }], { select: true }); return;
    }
    if (t.inside) { const q = toLocal(b, p).map(v => snap(v, e)), m = t.make(q, b); edit([{ do: 'add', into: ref, ...m }], { select: true }); return; }
    edit([{ do: 'add', ...t.make(at) }], { select: true });
}
function onBlock(b, p, level) {
    let best = null; const n = buildingLevels(b).length;
    for (const k of b.blocks) {
        if (level < (k.from ?? 0) || level > (k.to ?? n - 1)) continue;
        const q = rotatePt((v => [v[0] - (k.x || 0), v[1] - (k.y || 0)])(toLocal(b, p)), -(k.rot || 0) * DEG);
        const tries = k.shape === 'round' ? [{ angle: Math.round(Math.atan2(q[1], q[0]) / DEG) }] : k.shape === 'poly' ? k.points.map((_, edge) => ({ edge, at: 0.5 })) : [{ side: 'n', at: q[0] / k.w }, { side: 's', at: q[0] / k.w }, { side: 'w', at: q[1] / k.d }, { side: 'e', at: q[1] / k.d }];
        for (const t of tries) { if (t.at != null) t.at = Math.round(Math.max(0.02, Math.min(0.98, t.at)) * 1000) / 1000; const off = dist(openingAnchor(b, k, t), p); if (!best || off < best.off) best = { off, spot: { block: k.id, ...t } }; }
    }
    return best?.spot;
}

renderer.domElement.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    renderer.domElement.focus();
    ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
    const handle = ray.intersectObjects(marks.children.filter(m => m.userData.handle))[0]?.object;
    if (handle) drag = { kind: 'resize', ...handle.userData.handle, moved: false };
    else {
        const hit = pick(e), ref = hit && refOf(hit.part);
        if (!ref) { selected = null; after(); return; }
        const whole = ref.split('/').slice(0, 2).join('/'), deep = selected && selected.startsWith(whole) && ref !== whole ? ref : whole;
        if (selected !== deep) { selected = deep; after(); }
        const start = onPlane(e, hit.at.h); drag = { kind: 'move', ref: selected, h: hit.at.h, start, by: [0, 0], moved: false };
    }
    renderer.domElement.setPointerCapture(e.pointerId); addEventListener('pointermove', onMove); addEventListener('pointerup', onUp, { once: true });
});
function refOf(p) {
    if (!p.ref || /^ground\/base|\/walk$/.test(p.ref)) return null;
    if (/^ground\//.test(p.ref)) { const id = p.ref.slice(7); return map.roads.some(r => r.id === id) ? `roads/${id}` : map.ground.some(g => g.id === id) ? p.ref : null; }
    if (/\/(levels|roof)/.test(p.ref)) return p.ref.split('/').slice(0, 2).join('/');
    if (p.ref.endsWith('/blocks')) { const id = p.building, b = map.buildings.find(x => x.id === id), c = world().handle(p), k = onBlock(b, [c[0] + 0.5, c[1] + 0.5], p.level); return k ? `buildings/${id}/blocks/${k.block}` : `buildings/${id}`; }
    return p.ref;
}
function onMove(e) {
    if (!drag) return;
    if (drag.kind === 'new') { drag.moved = true; const h = pick(e), p = h ? [h.at.x, h.at.y] : onPlane(e, base()); cursor(p && [...p.map(v => snap(v, e)), h?.at.h ?? base()]); return; }
    if (drag.kind === 'move') {
        const p = onPlane(e, drag.h); if (!p || !drag.start) return;
        drag.by = [snap(p[0] - drag.start[0], e), snap(p[1] - drag.start[1], e)]; drag.to = p; if (drag.by[0] || drag.by[1]) drag.moved = true;
        marks.position.set(drag.by[0], 0, drag.by[1]);
        if (/^buildings\/[^/]+$/.test(drag.ref)) for (const g of view.groups.values()) if (`buildings/${g.building}` === drag.ref) for (const m of g.meshes) m.position.set(drag.by[0], 0, drag.by[1]);
        draw(); return;
    }
    const p = onPlane(e, drag.h); if (p) { drag.moved = true; drag.to = p; cursor([...p.map(v => snap(v, e)), drag.h]); }
}
function onUp(e) {
    removeEventListener('pointermove', onMove); const d = drag; drag = null; cursor(null); marks.position.set(0, 0, 0); if (!d) return;
    if (d.kind === 'new') { d.button.classList.remove('on'); if (d.moved && document.elementFromPoint(e.clientX, e.clientY) === renderer.domElement) drop(d.tile, { e }); else if (!d.moved) drop(d.tile, { ground: [r2(snap(controls.target.x)), r2(snap(controls.target.z))] }); return; }
    if (!d.moved) { draw(); return; }
    if (d.kind === 'move') {
        const type = typeOf(d.ref);
        if (type === 'opening') { const b = selectedBuilding(), o = find(map, d.ref).item, spot = onBlock(b, d.to, o.level || 0); if (spot) edit([{ do: 'set', ref: d.ref, changes: { side: null, angle: null, edge: null, at: null, ...spot } }]); return; }
        const b = type === 'building' ? null : selectedBuilding(), by = b ? rotatePt(d.by, -(b.rot || 0) * DEG) : d.by;
        edit([{ do: 'move', ref: d.ref, dx: by[0], dy: by[1] }]); return;
    }
    resizeTo(d, e);
}
function resizeTo(d, e) {
    const it = find(map, d.ref).item, b = selectedBuilding(), q = b ? toLocal(b, d.to) : d.to;
    if (d.point != null) { const path = (it.path || it.points).map(p => [...p]); path[d.point] = q.map(v => snap(v, e)); edit([{ do: 'set', ref: d.ref, changes: it.path ? { path } : { points: path } }]); return; }
    const p = rotatePt([q[0] - (it.x || 0), q[1] - (it.y || 0)], -(it.rot || 0) * DEG);
    if (it.shape === 'round') { edit([{ do: 'set', ref: d.ref, changes: { r: Math.max(1, snap(Math.hypot(...p), e)) } }]); return; }
    let { x = 0, y = 0, w, d: dd } = it; const shift = (dx, dy) => { const s = rotatePt([dx, dy], (it.rot || 0) * DEG); x += s[0]; y += s[1]; };
    if (d.side === 'e') w = Math.max(1, snap(p[0], e)); if (d.side === 's') dd = Math.max(1, snap(p[1], e));
    if (d.side === 'w') { const k = Math.min(w - 1, snap(p[0], e)); w -= k; shift(k, 0); } if (d.side === 'n') { const k = Math.min(dd - 1, snap(p[1], e)); dd -= k; shift(0, k); }
    edit([{ do: 'set', ref: d.ref, changes: { x: r2(x), y: r2(y), w: r2(w), d: r2(dd) } }]);
}

const lineMat = new THREE.LineBasicMaterial({ color: 0x8fd0c0, depthTest: false, transparent: true }), dotMat = new THREE.MeshBasicMaterial({ color: 0x8fd0c0, depthTest: false, transparent: true }), dotGeo = new THREE.SphereGeometry(0.22, 14, 10);
const pointer = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.36, 24).rotateX(-Math.PI / 2), dotMat); pointer.visible = false; pointer.renderOrder = 50; scene.add(pointer);
function cursor(p) { pointer.visible = !!p; if (p) pointer.position.set(p[0], p[2] + 0.05, p[1]); draw(); }
function outlineSelected() {
    for (const m of [...marks.children]) { marks.remove(m); if (m.geometry !== dotGeo) m.geometry.dispose(); }
    if (!selected) return;
    let it; try { it = find(map, selected).item; } catch { return; }
    const type = typeOf(selected), b = selectedBuilding(), F = b ? levelHeights(b) : [0], at = b || {};
    const loop = (pts, h, closed = true) => { const g = new THREE.BufferGeometry().setFromPoints(pts.map(p => new THREE.Vector3(p[0], h + base() + 0.04, p[1]))), l = closed ? new THREE.LineLoop(g, lineMat) : new THREE.Line(g, lineMat); l.renderOrder = 49; marks.add(l); };
    const dot = (p, h, handle) => { const m = new THREE.Mesh(dotGeo, dotMat); m.position.set(p[0], h + base() + 0.1, p[1]); m.renderOrder = 51; m.userData.handle = { ref: selected, h: h + base(), ...handle }; marks.add(m); };
    const shape = (s, h, own) => {
        const ring = own ? blockRing(at, s) : place([[0, 0]], s); loop(own ? ring : blockRing({}, s), h);
        const tr = p => { const q = place([p], { x: s.x || 0, y: s.y || 0, rot: s.rot || 0 }); return own ? place(q, { x: at.x || 0, y: at.y || 0, rot: at.rot || 0 })[0] : q[0]; };
        if (s.shape === 'round') dot(tr([s.r, 0]), h, {}); else if (s.shape === 'poly') s.points.forEach((p, i) => dot(tr(p), h, { point: i })); else for (const [side, p] of Object.entries({ n: [s.w / 2, 0], s: [s.w / 2, s.d], w: [0, s.d / 2], e: [s.w, s.d / 2] })) dot(tr(p), h, { side });
    };
    if (type === 'building') for (const k of it.blocks) { loop(blockRing(it, k), F[k.from ?? 0]); loop(blockRing(it, k), F[(k.to ?? F.length - 2) + 1]); }
    else if (type === 'block') { shape(it, F[it.from ?? 0], true); loop(blockRing(b, it), F[(it.to ?? F.length - 2) + 1]); }
    else if (type === 'ground') shape(it, it.h ?? 0.12, false);
    else if (type === 'deck' || type === 'hatch') shape(it, it.h ?? F[it.level ?? 1], true);
    else if (type === 'road') { loop(it.path, 0, false); it.path.forEach((p, i) => dot(p, 0, { point: i })); }
    else if (type === 'wall') { const pts = place(it.path, at), h = F[it.level || 0]; loop(pts, h, false); pts.forEach((p, i) => dot(p, h, { point: i })); }
    else for (const p of world().parts) if (p.ref === selected || p.ref?.startsWith(`${selected}/`)) for (const s of p.solids.slice(0, 1)) { loop(s.ring, s.z0 - base()); loop(s.ring, s.z1 - base()); }
}

const NAMES = { x: 'East (m)', y: 'South (m)', h: 'Height (m)', w: 'Width (m)', d: 'Depth (m)', r: 'Radius (m)', corner: 'Corner radius', rot: 'Turned (°)', yaw: 'Turned (°)', from: 'From level', to: 'To level', sill: 'Sill height', at: 'Along the side', angle: 'Angle (°)', level: 'Level', bulge: 'Curve (m)', width: 'Width (m)', walk: 'Pavement (m)', h0: 'Starts at (m)', h1: 'Ends at (m)', panes: 'Panes', scale: 'Size', height: 'Height (m)', lift: 'Raised by (m)', thickness: 'Thickness (m)' };
const SHOWN = { building: ['x', 'y', 'rot', 'h'], block: ['x', 'y', 'w', 'd', 'r', 'corner', 'rot', 'from', 'to'], opening: ['w', 'h', 'sill', 'panes', 'at', 'angle', 'level'], wall: ['bulge', 'level', 'height', 'lift', 'thickness'], stair: ['x', 'y', 'yaw', 'width', 'level', 'h0', 'h1'], ladder: ['x', 'y', 'yaw', 'h0', 'h1'], deck: ['x', 'y', 'w', 'd', 'r', 'corner', 'h'], hatch: ['x', 'y', 'w', 'd', 'r', 'level'], prop: ['x', 'y', 'h', 'yaw', 'scale'], road: ['width', 'walk'], ground: ['x', 'y', 'w', 'd', 'r', 'corner', 'h', 'rot'], light: ['x', 'y', 'h'], steps: ['x', 'y', 'yaw', 'width', 'h0', 'h1'] };
const row = (label, input) => el('label', { className: 'row' }, el('span', { textContent: label }), input);
const number = (v, set, step = 0.1, hint = '') => el('input', { type: 'number', step, value: v ?? '', placeholder: hint, onchange: e => set(e.target.value === '' ? null : Number(e.target.value)) });
const choice = (list, v, set, none = null) => { const s = el('select', { onchange: () => set(s.value || null) }); if (none) s.append(el('option', { value: '', textContent: none })); for (const [k, t] of list) s.append(el('option', { value: k, textContent: t, selected: k === v })); return s; };
const words = k => k.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
let slot = 'wall';
function lookPanel(ref, skin) {
    const looks = resolveLooks(map.skin, ref ? skin : null)[slot], set = look => edit([{ do: 'look', ...(ref ? { ref } : {}), slot, look }]);
    const texs = ['', 'brick', 'concrete', 'concrete_wall', 'stucco', 'stone', 'city_wall', 'siding', 'deck', 'plank', 'timber', 'plaster', 'oak_floor', 'carpet', 'ceramic', 'tile_dark', 'paving', 'asphalt', 'gravel', 'lawn', 'soil', 'roof', 'roof_metal', 'rubble', 'crystal', 'lava', 'ash', 'forest_floor'];
    return [el('h3', { textContent: 'Textures and colours' }), row('Surface', choice(LOOK_SLOTS.map(s => [s, words(s)]), slot, v => { slot = v; inspector(); })), row('Texture', choice(texs.slice(1).map(t => [t, words(t)]), looks.tex, v => set({ tex: v }), 'Plain colour')), row('Colour', el('input', { type: 'color', value: looks.color || '#ffffff', onchange: e => set({ color: e.target.value }) })), row('Texture size', number(looks.scale, v => v && set({ scale: v }), 0.1))];
}
function inspector() {
    const box = $('#inspector'); box.replaceChildren();
    const setMap = changes => edit([{ do: 'map', changes }]);
    if (!selected) {
        box.append(el('h2', { textContent: map.name }), el('p', { className: 'ref', textContent: `maps/${map.id}.map.js` }), row('Name', el('input', { value: map.name, onchange: e => setMap({ name: e.target.value }) })), row('Wide (m)', number(map.width, v => setMap({ width: v }), 1)), row('Deep (m)', number(map.depth, v => setMap({ depth: v }), 1)), row('Ground', choice(Object.keys(SURFACES).map(s => [s, words(s)]), map.surface, v => setMap({ surface: v }))), ...lookPanel(null),
            el('h3', { textContent: 'Buildings' }), el('div', { className: 'list' }, ...map.buildings.map(b => el('button', { textContent: b.name || b.id, onclick: () => { selected = `buildings/${b.id}`; after(); } }))), el('h3', { textContent: 'Roads and ground' }), el('div', { className: 'list' }, ...[...map.roads.map(r => [`roads/${r.id}`, `Road ${r.id}`]), ...map.ground.map(g => [`ground/${g.id}`, `${words(g.surface || 'paving')} ${g.id}`])].map(([ref, t]) => el('button', { textContent: t, onclick: () => { selected = ref; after(); } }))),
            el('div', { className: 'acts' }, el('button', { textContent: 'Set squad start here', title: 'Uses the middle of the view', onclick: () => setMap({ spawns: { ...map.spawns, player: [[r2(controls.target.x), r2(controls.target.z)]] } }) })));
        return;
    }
    const it = find(map, selected).item, type = typeOf(selected), set = changes => edit([{ do: 'set', ref: selected, changes }]), defaults = type === 'opening' ? OPENINGS[it.kind] : {};
    box.append(el('h2', { textContent: it.name || (it.kind ? OPENINGS[it.kind]?.label || PROPS[it.kind]?.label || words(it.kind) : words(type)) }), el('p', { className: 'ref', textContent: selected }));
    if (type === 'building') box.append(row('Name', el('input', { value: it.name || '', onchange: e => set({ name: e.target.value }) })), row('Built of', choice(Object.keys(WALL_MATERIALS).map(m => [m, words(m)]), it.material || 'concrete', v => set({ material: v }))), row('Skin', choice(Object.entries(SKINS).map(([k, s]) => [k, s.label]), typeof it.skin === 'string' ? it.skin : it.skin?.extends, v => set({ skin: v }), 'Same as the map')));
    if (type === 'opening') box.append(row('Kind', choice(Object.entries(OPENINGS).map(([k, o]) => [k, o.label]), it.kind, v => set({ kind: v, w: null, h: null, sill: null, panes: null }))));
    if (type === 'ground' || type === 'road') box.append(row('Surface', choice(Object.keys(SURFACES).map(s => [s, words(s)]), it.surface || (type === 'road' ? 'asphalt' : 'paving'), v => set({ surface: v }))));
    if (type === 'prop') box.append(row('Tint', el('input', { type: 'color', value: it.tint || '#ffffff', onchange: e => set({ tint: e.target.value }) })));
    for (const k of SHOWN[type]) { if (it.shape === 'round' && ['w', 'd', 'corner', 'rot'].includes(k) || it.shape !== 'round' && k === 'r' && it.kind !== 'spiral' || it.shape === 'poly' && ['w', 'd', 'corner'].includes(k)) continue; if (k === 'at' && it.angle != null || k === 'angle' && it.angle == null) continue; box.append(row(NAMES[k] || k, number(it[k], v => set({ [k]: v }), ['level', 'from', 'to', 'panes'].includes(k) ? 1 : ['rot', 'yaw', 'angle'].includes(k) ? 15 : k === 'at' ? 0.05 : 0.1, defaults[k] ?? ''))); }
    if (type === 'building') {
        const levels = buildingLevels(it), roof = it.roof || {};
        box.append(el('h3', { textContent: 'Levels' }), ...levels.map((l, i) => row(i ? `Floor ${i + 1}` : 'Ground floor', number(l.height, v => v && edit([{ do: 'level', ref: selected, index: i, height: v }]), 0.1))), el('div', { className: 'acts' }, el('button', { textContent: 'Add a floor', onclick: () => edit([{ do: 'level', ref: selected }]) }), el('button', { textContent: 'Remove top floor', disabled: levels.length < 2, onclick: () => edit([{ do: 'level', ref: selected, remove: true }]) })),
            el('h3', { textContent: 'Roof' }), row('Shape', choice([['flat', 'Flat'], ['gable', 'Pitched'], ['dome', 'Dome (round parts)'], ['none', 'Open']], roof.kind || 'flat', v => set({ roof: { ...roof, kind: v } }))), row('Parapet (m)', number(roof.parapet ?? 0.9, v => set({ roof: { ...roof, parapet: v ?? 0 } }))), row('Rise (m)', number(roof.rise, v => set({ roof: { ...roof, rise: v ?? undefined } }))), ...lookPanel(selected, it.skin));
        const near = map.buildings.filter(o => o !== it && touches(o, it));
        if (near.length) box.append(el('h3', { textContent: 'Join' }), el('div', { className: 'acts' }, ...near.map(o => el('button', { textContent: `Join with ${o.name || o.id}`, onclick: () => edit([{ do: 'merge', ref: `buildings/${o.id}`, into: selected }]) }))));
        const parts = ['blocks', 'openings', 'walls', 'stairs', 'ladders', 'decks', 'hatches', 'props'].flatMap(k => (it[k] || []).map(e => [`${selected}/${k}/${e.id}`, `${words(e.kind || k.replace(/s$/, ''))} ${e.id}`]));
        box.append(el('h3', { textContent: 'Parts' }), el('div', { className: 'list' }, ...parts.map(([ref, t]) => el('button', { textContent: t, onclick: () => { selected = ref; after(); } }))));
    }
    box.append(el('div', { className: 'acts' }, ...(type === 'building' ? [] : selectedBuilding() ? [el('button', { textContent: 'Back to building', onclick: () => { selected = selected.split('/').slice(0, 2).join('/'); after(); } })] : []), el('button', { textContent: 'Turn 90°', hidden: !['building', 'prop', 'stair', 'ladder', 'block'].includes(type), onclick: () => edit([{ do: 'move', ref: selected, rot: 90 }]) }), el('button', { textContent: 'Copy', onclick: () => edit([{ do: 'copy', ref: selected }], { select: true }) }), el('button', { className: 'danger', textContent: 'Remove', onclick: remove })));
}
const touches = (a, b) => a.blocks.some(k => b.blocks.some(q => { const x = blockRing(a, k), y = blockRing(b, q), p = boundsOf(x), r = boundsOf(y); return p[0] < r[2] + 0.1 && r[0] < p[2] + 0.1 && p[1] < r[3] + 0.1 && r[1] < p[3] + 0.1 && intersect(area(x), area(y)).length > 0; }));
function remove() { if (selected) { const ref = selected; edit([{ do: 'remove', ref }], { select: selected.split('/').length > 2 ? selected.split('/').slice(0, 2).join('/') : '' }); if (!selected) after(); } }

function notes({ notes: list, stats }) {
    $('#review').replaceChildren(...(list.length ? list.map(n => el('button', { className: n.level, textContent: n.text, onclick: () => { const ref = n.ref.replace(/\/(levels|roof|blocks)(\/.*)?$/, ''); if (/^(buildings|props)\//.test(ref)) { selected = ref; const l = /levels\/(\d+)/.exec(n.ref); if (l) floor = { building: ref.split('/')[1], level: +l[1] }; after(); applyFloor(); floors(); draw(); } } })) : [el('p', { textContent: `Ready to play: ${stats.rooms} rooms, ${stats.reachable} positions the squad can reach, ${stats.enemies} enemies.` })]));
}

function bar() {
    $('#maps').value = [...$('#maps').options].some(o => o.value === map.id) ? map.id : '';
    $('#undo').disabled = !past.length; $('#redo').disabled = !future.length; $('#save').disabled = !canSave || saved === JSON.stringify(map); $('#save').title = canSave ? 'Writes the map file' : 'Saving to disk needs npm run dev. Use Export instead.';
    $('#skin').value = typeof map.skin === 'string' ? map.skin : map.skin?.extends || 'downtown'; $('#light').value = map.lighting;
}
$('#skin').append(...Object.entries(SKINS).map(([k, s]) => el('option', { value: k, textContent: s.label }))); $('#skin').onchange = e => edit([{ do: 'skin', skin: e.target.value }]);
$('#light').append(...Object.keys(LIGHTING).map(k => el('option', { value: k, textContent: words(k.replace('-', ' ')) }))); $('#light').onchange = e => edit([{ do: 'map', changes: { lighting: e.target.value } }]);
$('#undo').onclick = () => step(past, future); $('#redo').onclick = () => step(future, past);
$('#new').onclick = () => { const name = prompt('Name of the new map'); if (!name) return; const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'new-map'; saved = ''; open(emptyMap({ id, name })); };
$('#make').append(el('option', { value: '', textContent: 'Generate…' }), ...Object.entries(MAP_THEMES).map(([k, t]) => el('option', { value: k, textContent: t.name })));
$('#make').onchange = e => { const theme = e.target.value; e.target.value = ''; if (!theme) return; const seed = Math.floor(Math.random() * 9999) + 1; saved = ''; open({ ...makeMap({ theme, seed }), id: `${theme}-${seed}`, name: `${MAP_THEMES[theme].name} ${seed}` }); toast('Generated. Change anything, then save it.'); };
$('#export').onclick = () => { const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(map, null, 1)], { type: 'application/json' })), download: `${map.id}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
$('#import').onclick = () => $('#file').click();
$('#file').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const t = await f.text(), m = JSON.parse(t.slice(t.indexOf('{')).replace(/;\s*$/, '')); if (m.format !== FORMAT) throw Error('This is not a map file.'); saved = ''; open(m); } catch (err) { toast(err.message); } };
$('#save').onclick = async () => { const text = JSON.stringify(map); saving = Date.now(); const r = await fetch(`/api/builder/maps/${map.id}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: text }).then(x => x.json()).catch(err => ({ error: err.message })); if (r.error) toast(r.error); else { saved = text; toast(`Saved to maps/${map.id}.map.js`); list(); } bar(); };
$('#play').onclick = () => { if (!store.set(PLAY, JSON.stringify(map))) { toast('This browser blocks storage, so the map cannot be handed to the game.'); return; } window.open('/?play=builder&seed=1', '_blank'); };
let saving = 0;
async function load(id) { const m = await fetch(`/api/builder/maps/${id}`).then(r => r.json()); if (m.error) { toast(m.error); return null; } return m; }
async function list() { const all = await fetch('/api/builder/maps').then(r => (r.ok ? r.json() : [])).catch(() => []); canSave = Array.isArray(all) && all.length > 0; $('#maps').replaceChildren(el('option', { value: '', textContent: canSave ? 'Open a map' : 'Maps open from files here' }), ...(canSave ? all.map(m => el('option', { value: m.id, textContent: m.name, selected: m.id === map?.id })) : [])); return canSave ? all : []; }
$('#maps').onchange = async e => { if (!e.target.value) return; const m = await load(e.target.value); if (m) { saved = JSON.stringify(m); open(m); } };
addEventListener('keydown', e => {
    if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) step(future, past); else step(past, future); }
    else if (mod && k === 's') { e.preventDefault(); if (!$('#save').disabled) $('#save').click(); }
    else if (mod && k === 'd' && selected) { e.preventDefault(); edit([{ do: 'copy', ref: selected }], { select: true }); }
    else if (k === 'delete' || k === 'backspace') remove();
    else if (k === 'escape') { selected = null; after(); }
    else if (k === 'r' && !mod && selected) edit([{ do: 'move', ref: selected, rot: e.shiftKey ? -15 : 15 }]);
    else if (k.startsWith('arrow') && selected) { e.preventDefault(); const s = e.altKey ? 0.1 : 0.5; edit([{ do: 'move', ref: selected, dx: k === 'arrowleft' ? -s : k === 'arrowright' ? s : 0, dy: k === 'arrowup' ? -s : k === 'arrowdown' ? s : 0 }]); }
});

async function start() {
await Promise.all([materials.load(), kit.load()]);
palette(); resize();
const maps = await list(), wanted = new URLSearchParams(location.search).get('map');
let first = wanted && canSave ? await load(wanted) : null;
if (first) saved = JSON.stringify(first);
if (!first) try { first = JSON.parse(store.get(DRAFT)); if (first?.format !== FORMAT) first = null; } catch { first = null; }
if (!first && maps[0]) { first = await load(maps[0].id); saved = JSON.stringify(first); }
open(first || emptyMap());
if (canSave) new EventSource('/api/builder/watch').onmessage = async e => {
    const { id } = JSON.parse(e.data); list(); if (id !== map.id || Date.now() - saving < 1500) return;
    if (saved !== JSON.stringify(map)) { toast(`${map.name} changed on disk. Open it again to see it; your unsaved work is still here.`); return; }
    const m = await load(id); if (!m || JSON.stringify(m) === JSON.stringify(map)) return; past.push(map); future = []; saved = JSON.stringify(m); open(m, { fresh: false }); toast('Updated from the map file.');
};
window.__builder = { get map() { return map; }, edit, get view() { return view; }, get mission() { return mission; }, select(ref) { selected = ref; after(); }, setFloor(f) { floor = f; applyFloor(); floors(); draw(); }, camera, controls, render: () => renderer.render(scene, camera) };
}
start();
