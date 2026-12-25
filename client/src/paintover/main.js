import * as THREE from 'three';
import { MaterialLibrary } from '../render/MaterialLibrary.js';
import { KitLibrary } from '../render/kit/KitLibrary.js';
import { isWonder, wonderParts } from '../build/Wonders.js';
import { PROPS } from '../../../shared/build/Catalogue.js';
import { promptOf, THEMES } from './themes.js';

export const SHEET = { w: 2720, h: 1530, cols: 4, rows: 4, yaws: [30, -60, -150, 120], pitch: 30, fill: 0.86, back: '#6f767b' };
const canvas = document.querySelector('canvas'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }), scene = new THREE.Scene();
renderer.setSize(SHEET.w, SHEET.h, false); renderer.setClearColor(SHEET.back); renderer.autoClear = false;
scene.add(new THREE.HemisphereLight('#ffffff', '#9a9fa2', 2.1)); const key = new THREE.DirectionalLight('#ffffff', 1.5); scene.add(key, key.target);
const kit = new KitLibrary(new MaterialLibrary(renderer, [])), ready = kit.load();
const HINT = [[/glass|screen|water/, '#aebcc6'], [/tyre|self_dark|lid|cap/, '#84898c'], [/iron|chrome|frame|w1|shutter/, '#b4babd'], [/lamp|glow|tail|w2/, '#fbfaf2']];
const DARK = { w_skull: 'w1', w_face: 'w1' }, clay = (slot, kind) => DARK[kind] === slot ? '#5a6166' : HINT.find(([re]) => re.test(slot))?.[1] || '#e3e5e2';

export function blankParts(kind) {
    const def = PROPS[kind], bySlot = new Map(), m4 = new THREE.Matrix4();
    const take = (slot, geometry, x, h, y, k) => {
        const g = (geometry.index ? geometry.toNonIndexed() : geometry.clone()).applyMatrix4(m4.makeScale(k, k, k).setPosition(x, h, y)); if (!g.attributes.normal) g.computeVertexNormals();
        const e = bySlot.get(slot) || { slot, pos: [], nor: [] }; e.pos.push(...g.attributes.position.array); e.nor.push(...g.attributes.normal.array); bySlot.set(slot, e);
    };
    for (const [id, x, y, h, k = 1] of def.pieces) for (const part of isWonder(id) ? wonderParts(id, 0) : kit.piece(id) || []) take(part.slot, part.geometry, x, h, y, k);
    for (const [w, d, h, x, y, z] of def.boxes || []) take('upholstery', new THREE.BoxGeometry(w, h, d), x, z + h / 2, y, 1);
    return [...bySlot.values()];
}
function group(parts, kind) {
    const g = new THREE.Group();
    for (const { slot, pos, nor } of parts) {
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        g.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: clay(slot, kind), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })), new THREE.LineSegments(new THREE.EdgesGeometry(geo, 32), new THREE.LineBasicMaterial({ color: '#4d5357' })));
    }
    return g;
}
export function viewsOf(parts, cell = [SHEET.w / SHEET.cols, SHEET.h / SHEET.rows]) {
    const p = SHEET.pitch * Math.PI / 180, out = [], box = [];
    for (const yaw of SHEET.yaws) {
        const a = yaw * Math.PI / 180, back = [Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)], right = [Math.cos(a), 0, -Math.sin(a)], up = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]], b = [1e9, 1e9, -1e9, -1e9], dot = (v, q, i) => v[0] * q[i] + v[1] * q[i + 1] + v[2] * q[i + 2];
        for (const { pos } of parts) for (let i = 0; i < pos.length; i += 3) { const u = dot(right, pos, i), v = dot(up, pos, i); b[0] = Math.min(b[0], u); b[1] = Math.min(b[1], v); b[2] = Math.max(b[2], u); b[3] = Math.max(b[3], v); }
        out.push({ yaw, right, up, back }); box.push(b);
    }
    const scale = Math.min(cell[0] * SHEET.fill / Math.max(...box.map(b => b[2] - b[0])), cell[1] * SHEET.fill / Math.max(...box.map(b => b[3] - b[1])));
    return out.map((v, i) => ({ ...v, scale, centre: [(box[i][0] + box[i][2]) / 2, (box[i][1] + box[i][3]) / 2] }));
}
export async function drawSheet(theme) {
    await ready; const [cw, ch] = [SHEET.w / SHEET.cols, SHEET.h / SHEET.rows], objects = [];
    renderer.setScissorTest(false); renderer.setViewport(0, 0, SHEET.w, SHEET.h); renderer.clear();
    theme.rows.forEach(([kind], row) => {
        const parts = blankParts(kind), views = viewsOf(parts), g = group(parts, kind); scene.add(g);
        views.forEach((v, col) => {
            const cam = new THREE.OrthographicCamera(-cw / 2 / v.scale, cw / 2 / v.scale, ch / 2 / v.scale, -ch / 2 / v.scale, 0.1, 100), at = [0, 1, 2].map(i => v.right[i] * v.centre[0] + v.up[i] * v.centre[1]);
            cam.position.set(...at.map((c, i) => c + v.back[i] * 40)); cam.up.set(...v.up); cam.lookAt(...at); key.position.set(...at.map((c, i) => c + v.back[i] * 10 + v.up[i] * 9 - v.right[i] * 5)); key.target.position.set(...at);
            renderer.setViewport(col * cw, SHEET.h - (row + 1) * ch, cw, ch); renderer.render(scene, cam);
        });
        scene.remove(g); objects.push({ kind, row, views, parts });
    });
    return { id: theme.id, sheet: SHEET, objects };
}

const save = (name, blob) => Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name }).click();
const pick = document.querySelector('select'), text = document.querySelector('textarea'); let now = null;
for (const t of THEMES) pick.append(new Option(t.name, t.id));
async function show() { const t = THEMES.find(q => q.id === pick.value); now = await drawSheet(t); text.value = promptOf(t); }
pick.onchange = show; document.querySelector('#picture').onclick = () => canvas.toBlob(b => save(`${now.id}.png`, b)); document.querySelector('#meshes').onclick = () => save(`${now.id}.json`, new Blob([JSON.stringify(now)]));
document.querySelector('#copy').onclick = () => navigator.clipboard.writeText(text.value);
window.paintOver = { THEMES, promptOf, drawSheet, picture: () => canvas.toDataURL('image/png') };
show();
