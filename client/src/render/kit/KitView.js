import { curveCell, curvePiece } from '../../../../shared/voxel/DoubleTileCurves.js';
import { ladderAttachment } from '../../../../shared/world/LadderAttachment.js';
import { STREET_PROP_TALL } from './StreetPropPieces.js';
import { straightCells } from '../../../../shared/mission/BuildingEra.js';
// Autotiles structure and cover voxels into tile-set pieces, chunk by chunk, as instanced meshes.
//
// The voxel grid stays the gameplay truth. This only decides what each voxel looks like, from its material, its
// neighbours and — for present-day maps — the mission's render hints:
//   * walls become thin panels joined at posts; modern walls (stucco, brick, concrete, siding) get a dark metal cap on
//     exposed tops, a plinth at the floor and dark section caps under the cutaway;
//   * glass in a modern wall becomes slim-framed glazing (floor-to-ceiling where glass is stacked), doors become flush
//     timber doors, glazed storefront doors or roller shutters;
//   * furniture voxels are drawn with the piece and orientation the building generator chose (hints), falling back to
//     autotiling when a voxel has no hint (e.g. placed in debug mode);
//   * cars, containers, dumpsters and trees are drawn as ONE object while every voxel of them is intact; once one is
//     destroyed the rest are drawn as wreck fragments (trees: trunk + canopy blobs);
//   * decor (rugs, plants, lamps, street lights …) is visual only and is drawn while its cell is empty and its floor
//     still stands.
// Destroying a voxel rebuilds its chunk (and, through VoxelView's dependency map, the chunk holding the object anchor).
import * as THREE from 'three';
import { MATERIALS, MAT, AIR } from '../../../../shared/voxel/Materials.js';
import { CHUNK } from '../../../../shared/voxel/VoxelStore.js';
import { wallMask, openingAxis, bandMask, BANDS, WALL_KEYS, CONNECTION_DIRS, railingMask, railingEdgeOffset } from '../../../../shared/voxel/ConnectedShapes.js';
import { renderFor } from '../RenderTable.js';
import { buildRoofGeometry } from './RoofBuilder.js';

export const MODERN_WALLS = new Set(['stucco', 'brick', 'concrete_wall', 'siding']);
const WALLS = new Set(['stone', 'plaster', 'timber', 'city_wall', ...MODERN_WALLS]);
const WALL_LIKE = new Set([...WALLS, 'glass', 'door', 'door_locked', 'door_open', 'lantern']);
export const SLAB_KEYS = new Set(['concrete', 'oak_floor', 'ceramic', 'carpet', 'tile_dark', 'plank', 'stone_floor', 'deck', 'roof_metal']);
const UNDER_SLAB_INTERIOR = new Set(['furniture', 'desk', 'sofa', 'bed', 'cabinet', 'appliance', 'shelving', 'door', 'door_open', 'door_locked', 'glass', 'stairs_stone', 'stairs_wood', 'steel_stair', 'grate']);
const FURNITURE = new Set(['sofa', 'cabinet', 'bed', 'desk', 'appliance', 'shelving', 'pallet']);
const PROPS = new Set(['planter', 'privacy_fence', 'chainlink', 'railing', 'jersey', 'bench', 'bin', 'pump']);
const OBJECTS = new Set(['car_body', 'car_cabin', 'container', 'dumpster']);
const FREE_CANTILEVER_DECOR = new Set(['wall_sconce', 'wall_sign', 'wall_vent', 'wall_art', 'storefront_awning', 'highway_y_strut', 'canopy', 'cordon', 'highway_gantry_light', 'highway_gantry_sign', 'highway_exit_sign', 'speed_sign', 'no_entry_sign', 'metro_catenary', 'metro_roundel', 'emergency_wall', 'ceiling_pendant', 'roof_sign', 'antenna', 'ac']);
// Outdoor objects taller than a storey are not sliced by the storey cutaway (trees, street lights, signs).
const NO_CLIP = new Set([...STREET_PROP_TALL, 'canopy', 'tree_round', 'tree_conifer', 'tree_oak', 'tree_birch', 'tree_ornamental', 'tree_cypress', 'streetlight', 'streetlight_double', 'highway_gantry_light', 'park_lamp', 'sodium_mast', 'work_light', 'floodlight', 'price_sign', 'motel_sign', 'crane_leg', 'bus_stop', 'umbrella', 'gate_sign']);
const DIRS = [[1, 0, 0], [0, 1, -Math.PI / 2], [-1, 0, Math.PI], [0, -1, Math.PI / 2]];   // dx, dy, yaw (+X arm → dir)
const keyOf = id => MATERIALS[id]?.key;
const yawToward = (dx, dy) => Math.atan2(-dx, -dy);          // rotation that points a piece's −Z (its back) at (dx, dy)
function hash(x, y, z) { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export const chunkKeyOf = (x, y, z) => `${Math.floor(x / CHUNK)},${Math.floor(y / CHUNK)},${Math.floor(z / CHUNK)}`;

/** True for upper-storey floor decks and roof slabs (never street/terrain ground). */
export function isBuildingSlab(store, x, y, z, id = store.get(x, y, z)) {
    const k = keyOf(id);
    if (!SLAB_KEYS.has(k)) return false;
    if (k === 'roof_metal') return true;
    if (z < 2) return false;
    const belowId = store.get(x, y, z - 1);
    if (belowId === AIR) return true;
    const bk = keyOf(belowId);
    return WALL_LIKE.has(bk) || UNDER_SLAB_INTERIOR.has(bk);
}

/**
 * When a floor/roof slab sits directly along a wall column (between storeys or parapet cap), return
 * the wall material & connected mask so the slim architectural wall continues seamlessly across the slab band.
 */
export function slabWallInfo(store, x, y, z) {
    const pickWall = zz => {
        const k = keyOf(store.get(x, y, zz));
        if (WALLS.has(k)) return k;
        if (WALL_LIKE.has(k)) return neighbourWall(store, x, y, zz) || 'concrete_wall';
        return null;
    };
    const belowKey = pickWall(z - 1), aboveKey = pickWall(z + 1);
    const wallKey = aboveKey || belowKey;
    if (!wallKey) return null;
    const mask = (belowKey ? wallMask(store, x, y, z - 1) : 0) | (aboveKey ? wallMask(store, x, y, z + 1) : 0);
    return { wallKey, mask, square: !!store.squareCorners?.has(`${x},${y}`) };
}

/** Which kit handler draws this voxel (null → the cube mesher draws it). Shared with ChunkMesher. */
export function kitHandler(store, x, y, z, id = store.get(x, y, z)) {
    if(curveCell(store,x,y,z))return 'curve';
    const k = keyOf(id);
    if (!k) return null;
    if (WALLS.has(k)) return 'wall';
    if (FURNITURE.has(k)) return 'furniture';
    if (PROPS.has(k)) return 'prop';
    if (OBJECTS.has(k)) return 'object';
    switch (k) {
        case 'glass': return 'window';
        case 'door': case 'door_locked': case 'door_open': return 'door';
        case 'steel_stair': case 'stairs_wood': case 'stairs_stone': case 'sidewalk_stair': return 'stairs';
        case 'road_slope': case 'cobble_slope': return 'road_slope';
        case 'roof': return 'roof';
        case 'crate': return 'crate';
        case 'barrel_powder': case 'barrel_water': return 'barrel';
        case 'sandbag': case 'drystone': case 'fence': case 'hay': case 'cart': case 'stall': return k;
        case 'rock': return 'rock';
        case 'hedge': return 'hedge';
        case 'leaves': return 'foliage';
        case 'trunk': return 'trunk';
        case 'emergency_light': case 'lantern': return 'lantern';
        case 'ladder': return 'ladder';
        case 'grate': case 'steel_post':return 'circulation';
        case 'furniture': return 'table';
        case 'shelf': return 'shelf';
        case 'cloth': return 'banner';
        case 'crystal': return 'crystal';
        case 'metal': {
            // A lone iron column is a lamp post (or a canopy column); iron blocks next to other solids stay cubes.
            for (const [dx, dy] of DIRS) if (store.isSolid(x + dx, y + dy, z)) return null;
            return 'post';
        }
        default: return null;
    }
}

export class KitView {
    constructor(kit, clipping) {
        this.kit = kit; this.clipping = clipping;
        this.hints = {};
        this.decorByChunk = new Map();
    }
    /** Stable per-car model choice shared by every peer. */
    vehicle(piece, cx, cy) {
        if (piece !== 'car' || !this.kit.pieces?.has('car_sedan')) return piece;
        return hash(Math.floor(cx), Math.floor(cy), 11) < 0.62 || !this.kit.pieces.has('car_pickup') ? 'car_sedan' : 'car_pickup';
    }
    /** Mission render hints and decor (mission.visual). */
    setVisual(visual) {
        this.hints = visual?.hints || {};
        this.decorByChunk = new Map();
        for (const d of visual?.decor || []) {
            const k = chunkKeyOf(Math.floor(d.x + 0.5), Math.floor(d.y + 0.5), d.z);
            if (!this.decorByChunk.has(k)) this.decorByChunk.set(k, []);
            this.decorByChunk.get(k).push(d);
        }
    }
    /** Chunks another chunk's objects depend on: member chunk → anchor chunks (VoxelView rebuilds them together). */
    dependencies() {
        const deps = new Map();
        for (const [ak, h] of Object.entries(this.hints)) {
            if (!h.cells) continue;
            const [ax, ay, az] = ak.split(',').map(Number), a = chunkKeyOf(ax, ay, az);
            for (const c of h.cells) {
                const [x, y, z] = c.split(',').map(Number), m = chunkKeyOf(x, y, z);
                if (m === a) continue;
                if (!deps.has(m)) deps.set(m, new Set());
                deps.get(m).add(a);
            }
        }
        return deps;
    }
    /** Build the instanced meshes for one chunk. opts: { cutZ, tint(x,y,z) } → THREE.Object3D[] */
    buildChunk(store, cx, cy, cz, opts = {}) {
        const cut = opts.cutZ ?? Infinity;
        const inst = new Map();          // `${piece}|${part}|${selfKey}` → { part, selfKey, mats: [], cols: [] }
        const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
        const straight = straightCells(store);
        const add = (piece, x, y, z, yaw = 0, selfKey = 'stone', { scale = 1, sx = 1, sz = 1, dx = 0, dy = 0, dz = 0, tint = null, tintSlots = null } = {}) => {
            if (opts.hidden?.(x,y,z)) return false;
            // Old buildings: furniture and fittings come with straight edges too (same piece, bevels removed).
            if (straight(Math.round(x + dx), Math.round(y + dy)) && !piece.startsWith('square_') && !piece.startsWith('double_curve_')) piece = `${piece}@sharp`;
            const parts = this.kit.piece(piece); if (!parts) return false;
            q.setFromAxisAngle(up, yaw); s.set(scale * sx, scale, scale * sz); p.set(x + 0.5 + dx, z + dz, y + 0.5 + dy);
            m4.compose(p, q, s);
            const fog = opts.tint?.(Math.round(x), Math.round(y), z) || null;
            const shade = WALLS.has(selfKey) || ['glass', 'door', 'door_locked', 'door_open'].includes(selfKey) ? 1 : 0.97 + hash(x, y, z) * 0.04;
            parts.forEach((part, i) => {
                const k = `${piece}|${i}|${part.slot === 'self' || part.slot === 'barrel' ? selfKey : ''}`;
                let e = inst.get(k);
                if (!e) inst.set(k, e = { part, selfKey, mats: [], cols: [], noClip: NO_CLIP.has(piece) });
                e.mats.push(m4.clone());
                const t = tint && (!tintSlots || tintSlots.includes(part.slot)) ? tint : null;
                e.cols.push([0, 1, 2].map(c => shade * (fog ? fog[c] : 1) * (t ? t[c] : 1)));
            });
            return true;
        };
        const get = (x, y, z) => (z >= cut || opts.hidden?.(x,y,z) ? AIR : store.get(x, y, z));
        const wallLike = (x, y, z) => WALL_LIKE.has(keyOf(get(x, y, z)));
        const intactCache = new Map();
        const intact = (ak) => {
            if (intactCache.has(ak)) return intactCache.get(ak);
            const h = this.hints[ak];
            const ok = !!h && h.cells.every((c,i) => { const [x, y, z] = c.split(',').map(Number); const kk = keyOf(store.get(x, y, z)); return h.tree ? true : h.materials?store.get(x,y,z)===h.materials[i]:OBJECTS.has(kk); })
                && (!h.tree || (keyOf(store.get(...ak.split(',').map(Number))) === 'trunk' && !h.cells.some(c => store.scars?.has(c))));
            intactCache.set(ak, ok);
            return ok;
        };
        const x0 = cx * CHUNK, y0 = cy * CHUNK, z0 = cz * CHUNK;
        const hiddenObjects=new Map();
        const objectHidden=anchor=>{
            if(!hiddenObjects.has(anchor)){
                const hint=this.hints[anchor];
                hiddenObjects.set(anchor,(hint?.cells||[anchor]).some(c=>opts.hidden?.(...c.split(',').map(Number))));
            }
            return hiddenObjects.get(anchor);
        };
        const ctx = { store, get, wallLike, add, cut, hidden: opts.hidden, intact, objectHidden };
        for (let z = z0; z < Math.min(z0 + CHUNK, store.height, cut); z++)
            for (let y = y0; y < Math.min(y0 + CHUNK, store.depth); y++)
                for (let x = x0; x < Math.min(x0 + CHUNK, store.width); x++) {
                    if(opts.hidden?.(x,y,z))continue;
                    const id = store.get(x, y, z);
                    if (id === AIR) continue;
                    const h = kitHandler(store, x, y, z, id);
                    if (h) { this.emit(h, keyOf(id), x, y, z, ctx); continue; }
                    if (isBuildingSlab(store, x, y, z, id)) {
                        const sw = slabWallInfo(store, x, y, z);
                        if (sw) {
                            const family = sw.square ? 'square_wall' : ({ concrete_wall: 'facade_concrete', siding: 'facade_metal', stucco: 'facade_stucco' }[sw.wallKey] || 'joined_wall');
                            add(`${family}_${sw.mask}`, x, y, z, 0, sw.wallKey);
                            const above = get(x, y, z + 1);
                            if (above === AIR || z + 1 >= cut || opts.hidden?.(x, y, z + 1)) {
                                add(`${sw.square ? 'square_cap' : 'joined_cap'}_${sw.mask}`, x, y, z, 0, sw.wallKey);
                            }
                        }
                    }
                }
        // Decor: drawn while its cell is empty and what it stands on (or hangs on) still exists.
        for (const d of this.decorByChunk.get(`${cx},${cy},${cz}`) || []) {
            const x = Math.floor(d.x + 0.5), y = Math.floor(d.y + 0.5);
            const accent = d.tint ? { tint: d.tint, tintSlots: ['canvas_white', 'red'] } : {};
            if (opts.hidden?.(x, y, d.z)) continue;
            const underKey = store.inBounds(x, y, d.z - 1) ? keyOf(store.get(x, y, d.z - 1)) : null;
            const flushDz = underKey && !FREE_CANTILEVER_DECOR.has(d.kind) ? -(renderFor(underKey).drop || 0) : 0;
            if (d.free) {
                // Ground-standing free decor (signs, lights, poles) still requires solid non-water ground underneath so nothing floats.
                if (!FREE_CANTILEVER_DECOR.has(d.kind) && (!store.inBounds(x, y, d.z - 1) || !store.isSolid(x, y, d.z - 1) || underKey === 'water' || underKey === 'deep_water')) continue;
                add(d.kind, d.x, d.y, d.z, d.yaw || 0, 'stone', { sx: d.w || 1, sz: d.d || 1, dz: flushDz, ...accent });
                continue;
            }
            if (d.z >= cut) continue;
            if (store.get(x, y, d.z) !== AIR) continue;
            if (d.kind === 'wall_art') {
                const [wx, wy] = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[d.side] || [0, 0];
                if (!store.isSolid(x + wx, y + wy, d.z)) continue;
                add('wall_art', x, y, d.z, yawToward(wx, wy), 'stone', { dx: wx * 0.3, dy: wy * 0.3 });
                continue;
            }
            if (!store.isSolid(x, y, d.z - 1)) continue;
            add(d.kind, d.x, d.y, d.z, d.yaw || 0, 'stone', { sx: d.w || 1, sz: d.d || 1, dz: flushDz, ...accent });
        }
        const out = [];
        for (const e of inst.values()) {
            const mesh = new THREE.InstancedMesh(e.part.geometry, this.kit.material(e.part.slot, e.selfKey, e.noClip ? null : this.clipping), e.mats.length);
            e.mats.forEach((m, i) => mesh.setMatrixAt(i, m));
            mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(e.cols.flat()), 3);
            mesh.castShadow = !['glass', 'glow', 'cap', 'mesh', 'lamp', 'lamp_cool', 'lamp_red', 'lamp_amber', 'rug'].includes(e.part.slot);
            mesh.receiveShadow = true;
            mesh.frustumCulled = false;
            mesh.computeBoundingSphere();
            mesh.userData.kit = true;
            out.push(mesh);
        }
        // Roofs: one continuous surface per chunk.
        const roof = buildRoofGeometry(store, cx, cy, cz, cut,opts.hidden);
        if (roof) {
            const mesh = new THREE.Mesh(roof, this.kit.material('roof', 'roof', this.clipping));
            mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.kit = true;
            out.push(mesh);
        }
        return out;
    }

    emit(h, k, x, y, z, { store, get, wallLike, add, cut, hidden, intact, objectHidden }) {
        const mask = DIRS.map(([dx, dy]) => wallLike(x + dx, y + dy, z));
        const lineYaw = (same) => {
            const ex = same(x + 1, y) || same(x - 1, y), ey = same(x, y + 1) || same(x, y - 1);
            if (ex) return 0;
            if (ey) return -Math.PI / 2;
            return hash(x, y, 7) < 0.5 ? 0 : -Math.PI / 2;
        };
        const sameKey = (ax, ay) => keyOf(get(ax, ay, z)) === k;
        const wallAxis = () => openingAxis(store, x, y, z) === 'x' ? 0 : -Math.PI / 2;
        const hint = this.hints[`${x},${y},${z}`];
        if(objectHidden?.(hint?.member||`${x},${y},${z}`))return;
        if(hint?.member&&intact(hint.member))return;
        if(hint?.cells&&hint?.centre&&intact(`${x},${y},${z}`)){
            const [ccx,ccy]=hint.centre;
            add(this.vehicle(hint.piece,ccx,ccy),x,y,z,hint.yaw||0,k,{dx:ccx-x-.5,dy:ccy-y-.5,tint:hint.tint,tintSlots:['carpaint','self']});return;
        }
        // Grounded multi-type railings anchored to surface drop, edge rim, and adjacent walls/abutments.
        const emitRailing = (rx, ry, rz) => {
            const underKey = store.inBounds(rx, ry, rz - 1) ? keyOf(store.get(rx, ry, rz - 1)) : null;
            const style = hint?.railType || (
                ['grate', 'steel_stair', 'metal', 'roof_metal', 'siding', 'plank', 'deck', 'gravel'].includes(underKey)
                    ? 'industrial'
                    : ['tile_dark', 'ceramic'].includes(underKey)
                        ? 'transit'
                        : ((underKey === 'concrete' || underKey === 'asphalt') && rz >= 9)
                            ? 'highway'
                            : 'canal'
            );
            const dz = underKey ? -(renderFor(underKey).drop || 0) : 0;
            const mask = railingMask(store, rx, ry, rz);
            const [ox, oy] = railingEdgeOffset(store, rx, ry, rz);
            const postId = `rail_${style}_post`;
            const spanId = `rail_${style}_span`;
            if (mask === 0) {
                const alongY = ox !== 0 && oy === 0;
                const [hx, hy] = alongY ? [0, 0.42] : [0.42, 0];
                const postYaw = alongY ? Math.PI / 2 : 0;
                add(postId, rx, ry, rz, postYaw, k, { dx: ox - hx, dy: oy - hy, dz });
                add(postId, rx, ry, rz, postYaw, k, { dx: ox + hx, dy: oy + hy, dz });
                add(spanId, rx, ry, rz, alongY ? -Math.PI / 2 : 0, k, { dx: ox - hx, dy: oy - hy, dz, sx: 0.84 });
                return;
            }
            const postYaw = (mask & 5) && !(mask & 10) ? 0 : Math.PI / 2;
            add(postId, rx, ry, rz, postYaw, k, { dx: ox, dy: oy, dz });
            for (let i = 0; i < 4; i++) {
                if (!(mask & (1 << i))) continue;
                const [dx, dy] = CONNECTION_DIRS[i];
                const nx = rx + dx, ny = ry + dy;
                const nk = keyOf(get(nx, ny, rz));
                if (nk === 'railing') {
                    const [nox, noy] = railingEdgeOffset(store, nx, ny, rz);
                    const vx = (dx + nox - ox) * 0.5, vy = (dy + noy - oy) * 0.5;
                    const len = Math.hypot(vx, vy);
                    if (len > 0.01) add(spanId, rx, ry, rz, Math.atan2(-vy, vx), k, { dx: ox, dy: oy, dz, sx: len });
                } else {
                    let reach = 0.58;
                    if (WALL_KEYS.has(nk) || ['glass', 'door', 'door_locked'].includes(nk)) {
                        const opp = 1 << ((i + 2) & 3);
                        reach = (wallMask(store, nx, ny, rz) & opp) ? 0.56 : 0.84;
                    } else if (nk === 'jersey' || nk === 'drystone') {
                        reach = 0.72;
                    } else if (['steel_post', 'chainlink', 'privacy_fence', 'fence'].includes(nk)) {
                        reach = 0.96;
                    }
                    const tx = dx ? dx * reach : ox, ty = dy ? dy * reach : oy;
                    const vx = tx - ox, vy = ty - oy;
                    const len = Math.hypot(vx, vy);
                    if (len > 0.01) add(spanId, rx, ry, rz, Math.atan2(-vy, vx), k, { dx: ox, dy: oy, dz, sx: len });
                }
            }
        };
        // Grouped cover: one connected module per cell, chosen from the family's face neighbours (same rule as collision).
        const grouped = () => {
            const m2 = bandMask(store, x, y, z, BANDS[k].family);
            const full = keyOf(get(x, y, z + 1)) === k;
            add(`joined_${k}_${m2}_${full ? 'full' : 'top'}`, x, y, z, 0, k);
        };
        if(h==='curve'){
            const spec=curveCell(store,x,y,z),piece=curvePiece(spec);
            if(spec.underlay!=null){
                const base=keyOf(spec.underlay)||'concrete',drop=key=>['asphalt','road_mark'].includes(key)?.13:0;
                add('double_curve_ground_base',x,y,z,0,base);
                add(piece,x,y,z,0,k,{dz:-drop(k)});
                add(piece.replace('curve_floor','curve_apron'),x,y,z,0,base,{dz:-drop(base)});
            }else add(piece.replace('curve_wall',k==='glass'?'curve_glass':'curve_wall'),x,y,z,0,k);
            return;
        }
        switch (h) {
            case 'wall': {
                const connections = wallMask(store, x, y, z);
                const square=store.squareCorners?.has(`${x},${y}`);
                const family=square?'square_wall':{concrete_wall:'facade_concrete',siding:'facade_metal',stucco:'facade_stucco'}[k]||'joined_wall';
                add(`${family}_${connections}`, x, y, z, 0, k);
                const above = get(x, y, z + 1);
                if (above === AIR || z + 1 >= cut || hidden?.(x, y, z + 1)) add(`${square?'square_cap':'joined_cap'}_${connections}`, x, y, z, 0, k);
                break;
            }
            case 'window': {
                const wall = neighbourWall(store, x, y, z) || 'plaster';
                const yaw = wallAxis();
                const vertical=[-1,1].some(dz=>keyOf(store.get(x,y,z+dz))==='glass');
                const style=hint?.windowStyle||(vertical?'curtain':wall==='siding'?'factory':wall==='brick'?'sash':'ribbon');
                const connections=wallMask(store,x,y,z);
                if(!store.squareCorners?.has(`${x},${y}`)&&[3,6,9,12].includes(connections)) {
                    add(`glaze_curve_${connections}`,x,y,z,0,'glass');
                    if(keyOf(store.get(x,y,z-1))!=='glass')add(`glaze_curve_sill_${connections}`,x,y,z,0,'glass');
                    if(keyOf(store.get(x,y,z+1))!=='glass')add(`glaze_curve_head_${connections}`,x,y,z,0,'glass');
                } else {
                    add(style==='curtain'?'glaze':`window_${style}`,x,y,z,yaw,'glass');
                    if(style==='curtain') {
                        if(keyOf(store.get(x,y,z-1))!=='glass')add('glaze_sill',x,y,z,yaw,'glass');
                        if(keyOf(store.get(x,y,z+1))!=='glass')add('glaze_head',x,y,z,yaw,'glass');
                    }
                }
                if ((z + 1 >= cut || hidden?.(x, y, z + 1)) && store.get(x, y, z + 1) !== AIR) { add('cap_core', x, y, z, 0, wall); add('cap_arm', x, y, z, yaw, wall); add('cap_arm', x, y, z, yaw + Math.PI, wall); }
                break;
            }
            case 'door': {
                const isDoor = kk => kk === 'door' || kk === 'door_locked' || kk === 'door_open';
                const lower = !isDoor(keyOf(store.get(x, y, z - 1)));
                const open = k === 'door_open';
                const wall = neighbourWall(store, x, y, z) || 'plaster';
                const yaw = wallAxis();
                if (MODERN_WALLS.has(wall)) {
                    const baseZ = lower ? z : z - 1;
                    const roller = this.hints[`${x},${y},${baseZ}`]?.roller;
                    const glazed = DIRS.some(([dx, dy]) => [baseZ, baseZ + 1].some(zz => keyOf(store.get(x + dx, y + dy, zz)) === 'glass'));
                    const style = roller ? 'roller' : glazed ? 'gdoor' : 'mdoor';
                    add(`${style}${open ? '_open' : ''}_${lower ? 'lower' : 'upper'}`, x, y, z, yaw, wall);
                } else add(`${open ? 'door_open' : 'door'}_${lower ? 'lower' : 'upper'}`, x, y, z, yaw, wall);
                break;
            }
            case 'lantern': {
                const inWall = (mask[0] && mask[2]) || (mask[1] && mask[3]);
                if (inWall) {
                    const wall = neighbourWall(store, x, y, z) || 'plaster';
                    add('wall_core', x, y, z, 0, wall);
                    mask.forEach((on, i) => { if (on) add('wall_arm', x, y, z, DIRS[i][2], wall); });
                    add('sconce', x, y, z, wallAxis(), wall);
                } else {
                    const wallIdx = DIRS.findIndex(([dx, dy]) => wallLike(x + dx, y + dy, z));
                    if (wallIdx >= 0) {
                        const [dx, dy] = DIRS[wallIdx];
                        add(k === 'emergency_light' ? 'emergency_wall' : 'wall_sconce', x, y, z, yawToward(dx, dy), k);
                    } else if (k === 'emergency_light') {
                        add('emergency_beacon', x, y, z, 0, k);
                    } else if (!store.isSolid(x, y, z - 1) && store.isSolid(x, y, z + 1)) {
                        add('ceiling_pendant', x, y, z, 0, k);
                    } else {
                        add('lantern', x, y, z, 0, k);
                    }
                }
                break;
            }
            case 'circulation': {
                if (hint?.piece && add(hint.piece, x, y, z, hint.yaw || 0, k)) break;
                add(k,x,y,z,0,k);
                if(k==='grate')for(const [dx,dy] of DIRS) {
                    const neighbor=store.get(x+dx,y+dy,z);
                    // Rails sit inside the tile edge. Leave the wall-side entry into the well open.
                    if(neighbor!==AIR&&neighbor!==MAT.ladder)continue;
                    if(neighbor===MAT.ladder) {
                        const mount=(store.supportGroups||[]).find(g=>g.ladder?.x===x+dx&&g.ladder.y===y+dy&&g.ladder.hi===z)?.ladder;
                        if(!mount||dx===-mount.backing[0]&&dy===-mount.backing[1])continue;
                    }
                    add('escape_rail',x,y,z+1,Math.atan2(dx,dy),'railing');
                }
                break;
            }
            case 'ladder': {
                // Back against the neighbour it leans on: the side with a solid voxel at this height (or the ledge above).
                let yaw = 0;
                const attachment=ladderAttachment(store,x,y,z);
                if(attachment)yaw=yawToward(...attachment);
                const top = keyOf(get(x, y, z + 1)) !== 'ladder';
                const bottom = keyOf(get(x, y, z - 1)) !== 'ladder';
                const isPipe = hint?.piece === 'climb_pipe';
                const id = isPipe
                    ? (top ? 'climb_pipe_top' : bottom ? 'climb_pipe_bottom' : 'climb_pipe')
                    : (top ? 'ladder_top' : bottom ? 'ladder_bottom' : 'ladder');
                add(id, x, y, z, yaw, k);
                if (bottom) {
                    const underKey = store.inBounds(x, y, z - 1) ? keyOf(store.get(x, y, z - 1)) : null;
                    const bottomDrop = underKey ? (renderFor(underKey).drop || 0) : 0;
                    add(isPipe ? 'climb_pipe_foot' : 'ladder_foot', x, y, z, yaw, k, { dz: -bottomDrop });
                }
                if (!isPipe && attachment) {
                    const backKey = keyOf(store.get(x + attachment[0], y + attachment[1], z));
                    if (WALL_KEYS.has(backKey)) add('ladder_wall_brace', x, y, z, yaw, k);
                }
                const mount=(store.supportGroups||[]).find(g=>g.ladder?.x===x&&g.ladder.y===y&&g.ladder.hi===z)?.ladder;
                if(mount&&attachment)add('escape_rail',x,y,z+1,Math.atan2(-mount.backing[0],-mount.backing[1]),'railing');
                break;
            }
            case 'stairs': {
                // PLAN-11: decide the tread from the real column, not the cut view, and omit under-stair support posts
                // whenever the column's top tread is hidden by a floor cutaway so no dangling block sticks out on top.
                const isStairMat = id => ['stairs_wood', 'stairs_stone', 'steel_stair', 'sidewalk_stair', 'road_slope', 'cobble_slope'].includes(keyOf(id));
                let topZ = z;
                while (isStairMat(store.get(x, y, topZ + 1))) topZ++;
                const yaw = stairYaw(store, x, y, z, hint);
                if (topZ > z) {
                    const topVisible = (topZ < cut) && !hidden?.(x, y, topZ);
                    if (topVisible) add('stair_block', x, y, z, yaw, k);
                    break;
                }
                add(k === 'sidewalk_stair' ? 'sf_stair_step' : 'stair_step', x, y, z, yaw, k === 'sidewalk_stair' ? 'paving' : k);
                break;
            }
            case 'road_slope': {
                const top = !['stairs_wood', 'stairs_stone', 'steel_stair', 'sidewalk_stair', 'road_slope', 'cobble_slope'].includes(keyOf(store.get(x, y, z + 1)));
                if (!top) { add('stair_block', x, y, z, 0, k === 'cobble_slope' ? 'cobble' : 'asphalt'); break; }
                add('road_ramp', x, y, z, stairYaw(store, x, y, z, hint), k === 'cobble_slope' ? 'cobble' : 'asphalt');
                break;
            }
            case 'furniture': {
                if (hint?.piece && add(hint.piece, x, y, z, hint.yaw || 0, k)) break;
                const below = keyOf(store.get(x, y, z - 1)), above = keyOf(store.get(x, y, z + 1));
                const piece = {
                    sofa: 'sofa', bed: 'bed_foot', desk: 'desk_mid',
                    cabinet: above === 'cabinet' ? 'wardrobe_lower' : below === 'cabinet' ? 'wardrobe_upper' : 'kitchen',
                    appliance: above === 'appliance' ? 'fridge_lower' : below === 'appliance' ? 'fridge_upper' : 'washer',
                    shelving: below === 'shelving' ? 'store_shelf_upper' : 'store_shelf_lower',
                    pallet: below === 'pallet' ? 'pallet_top' : 'pallet'
                }[k];
                add(piece, x, y, z, furnitureYaw(store, x, y, z, k), k);
                break;
            }
            case 'prop': {
                const below = keyOf(store.get(x, y, z - 1)) === k;
                switch (k) {
                    case 'privacy_fence': add(below ? 'privacy_fence_top' : 'privacy_fence', x, y, z, lineYaw(sameKey), k); break;
                    case 'railing': emitRailing(x, y, z); break;
                    case 'chainlink': add(below ? 'chainlink_top' : 'chainlink', x, y, z, lineYaw(sameKey), k); break;
                    case 'bench': add('bench', x, y, z, lineYaw(sameKey) + (hash(x >> 1, y >> 1, 5) < 0.5 ? 0 : Math.PI), k); break;
                    case 'bin': add('bin', x, y, z, (hash(x, y, z) - 0.5) * 0.6 + (hash(x, y, 9) < 0.5 ? 0 : Math.PI), k); break;
                    case 'pump': add('pump', x, y, z, lineYaw(sameKey), k); break;
                    case 'planter': grouped(); if (keyOf(get(x, y, z + 1)) !== 'planter') add('planter_plants', x, y, z, hash(x, y, z) < 0.5 ? 0 : Math.PI, k); break;
                    default: add(k, x, y, z, lineYaw(sameKey), k);
                }
                break;
            }
            case 'object': {
                if (hint?.member) { if (intact(hint.member)) break; }
                else if (hint?.piece && intact(`${x},${y},${z}`)) {
                    const [ccx, ccy] = hint.centre;
                    add(this.vehicle(hint.piece, ccx, ccy), x, y, z, hint.yaw || 0, k, { dx: ccx - x - 0.5, dy: ccy - y - 0.5, tint: hint.tint, tintSlots: ['carpaint', 'self'] });
                    break;
                }
                add('wreck', x, y, z, hash(x, y, z) * 6.28, k, { tint: k === 'container' ? hint?.tint || null : null });
                break;
            }
            case 'crate': add('crate', x, y, z, (hash(x, y, z) - 0.5) * (keyOf(get(x, y, z - 1)) === 'crate' ? 0.5 : 0.18), k); break;
            case 'barrel': add('barrel', x, y, z, hash(x, y, z) * 6.28, k); break;
            case 'sandbag': grouped(); break;
            case 'drystone': grouped(); break;
            case 'fence': add('fence', x, y, z, lineYaw(sameKey), k); break;
            case 'hay': add('hay', x, y, z, lineYaw(sameKey) + (hash(x, y, z) - 0.5) * 0.2, k); break;
            case 'stall': add('stall', x, y, z, lineYaw(sameKey) + (hash(x >> 1, y >> 1, 3) < 0.5 ? 0 : Math.PI), k); break;
            case 'cart': {
                const yaw = lineYaw(sameKey);
                const fx = Math.round(Math.cos(yaw)), fy = Math.round(-Math.sin(yaw));   // +X of the piece in grid terms
                add('cart_body', x, y, z, yaw, k); add('cart_wheels', x, y, z, yaw, k);
                if (!sameKey(x + fx, y + fy)) { add('cart_end', x, y, z, yaw, k); if (!store.isSolid(x + fx, y + fy, z)) add('cart_shaft', x, y, z, yaw, k); }
                if (!sameKey(x - fx, y - fy)) add('cart_end', x, y, z, yaw + Math.PI, k);
                break;
            }
            case 'rock': {
                const onRock = keyOf(get(x, y, z - 1)) === 'rock';
                add(onRock ? 'rock_top' : `rock#${Math.floor(hash(x, y, z) * 3)}`, x, y, z, hash(x, y, z + 1) * 6.28, k, { scale: onRock ? 1 : 0.95 + hash(x, y, 2) * 0.12 });
                break;
            }
            case 'hedge': grouped(); break;
            case 'foliage': {
                if (hint?.member && intact(hint.member)) break;
                add('foliage', x, y, z, hash(x, y, z) * 6.28, k, { scale: 0.92 + hash(z, x, y) * 0.2 });
                break;
            }
            case 'trunk': {
                if (hint?.piece && intact(`${x},${y},${z}`)) { add(hint.piece, x, y, z, hint.yaw || 0, k, { scale: hint.scale || 1 }); break; }
                if (hint?.member && intact(hint.member)) break;
                add(keyOf(get(x, y, z - 1)) === 'trunk' ? 'trunk' : 'trunk_base', x, y, z, hash(x, y, z) * 6.28, k);
                break;
            }
            case 'post': {
                if (hint?.piece) { add(hint.piece, x, y, z, 0, k); break; }
                // A column that holds something up (a forecourt canopy) is a steel column; otherwise a lamp post.
                let t = z; while (keyOf(store.get(x, y, t + 1)) === 'metal') t++;
                if (store.isSolid(x, y, t + 1) && keyOf(store.get(x, y, t + 1)) !== 'lantern') { add('column', x, y, z, 0, k); break; }
                add(keyOf(get(x, y, z - 1)) === 'metal' ? 'lamp_post' : 'lamp_base', x, y, z, 0, k);
                break;
            }
            case 'table': add('table', x, y, z, lineYaw(sameKey), k); break;
            case 'shelf': add('shelf', x, y, z, shelfYaw(store, x, y, z), k); break;
            case 'banner': add('banner', x, y, z, lineYaw((ax, ay) => keyOf(get(ax, ay, z)) === 'cloth' || keyOf(get(ax, ay, z)) === 'trunk'), k); break;
            case 'crystal': add('crystal', x, y, z, hash(x, y, z) * 6.28, k); break;
            case 'roof': {
                // The surface is RoofBuilder's. The bottom roof voxel on the roof outline also gets a knee wall in the
                // building's wall material, closing the attic under the eaves.
                const isRoof = (ax, ay, az) => store.get(ax, ay, az) === MAT.roof;
                if (isRoof(x, y, z - 1)) break;
                const edge = (ax, ay) => DIRS.some(([dx, dy]) => !isRoof(ax + dx, ay + dy, z));
                if (!edge(x, y)) break;
                const wall = neighbourWall(store, x, y, z - 1) || 'plaster';
                add('wall_core', x, y, z, 0, wall);
                DIRS.forEach(([dx, dy, yaw]) => { if (isRoof(x + dx, y + dy, z) && edge(x + dx, y + dy)) add('wall_arm', x, y, z, yaw, wall); });
                break;
            }
        }
    }
}

function neighbourWall(store, x, y, z) {
    for(const dz of [-1,1]){const k=keyOf(store.get(x,y,z+dz));if(WALLS.has(k))return k;}
    for (const dz of [0, -1, 1]) for (const [dx, dy] of DIRS) { const k = keyOf(store.get(x + dx, y + dy, z + dz)); if (WALLS.has(k)) return k; }
    return null;
}
/** The direction the stair run rises: explicit hint wins, else neighbouring higher/lower walkable step. */
function stairYaw(store, x, y, z, hint = null) {
    if (hint && Number.isFinite(hint.stairYaw)) return hint.stairYaw;
    const isStair = id => ['stairs_wood', 'stairs_stone', 'steel_stair', 'sidewalk_stair', 'road_slope', 'cobble_slope'].includes(keyOf(id));
    for (const [dx, dy, yaw] of DIRS) {
        if (isStair(store.get(x + dx, y + dy, z + 1)) && !isStair(store.get(x + dx, y + dy, z + 2))) return yaw;
    }
    for (const [dx, dy, yaw] of DIRS) {   // Top-of-flight cell reaching a flush upper landing at z from a lower stair step at z - 1.
        const nb = store.material(x + dx, y + dy, z);
        if (nb.solid && nb.walkable && !store.isSolid(x + dx, y + dy, z + 1) && !isStair(nb.id) && isStair(store.get(x - dx, y - dy, z - 1))) return yaw;
    }
    for (const [dx, dy, yaw] of DIRS) {   // the walkable landing at the top of the run (ignore non-walkable walls/railings)
        const nb = store.material(x + dx, y + dy, z + 1);
        if (nb.solid && nb.walkable && !store.isSolid(x + dx, y + dy, z + 2) && !isStair(nb.id)) return yaw;
    }
    for (const [dx, dy, yaw] of DIRS) if (isStair(store.get(x + dx, y + dy, z - 1)) && !isStair(store.get(x + dx, y + dy, z))) return yaw + Math.PI;
    for (const [dx, dy, yaw] of DIRS) {
        // Single-step descent toward (dx, dy) where (dx, dy) is open at z and walkable at z - 1, while (-dx, -dy) is walkable at z.
        const lo = store.material(x + dx, y + dy, z - 1);
        const hi = store.material(x - dx, y - dy, z);
        if (!store.isSolid(x + dx, y + dy, z) && lo.solid && lo.walkable && hi.solid && hi.walkable && !store.isSolid(x - dx, y - dy, z + 1)) {
            return yaw + Math.PI;
        }
    }
    return 0;
}
/** Shelves stand with their back to a wall. */
function shelfYaw(store, x, y, z) {
    for (const [dx, dy, yaw] of DIRS) if (WALL_LIKE.has(keyOf(store.get(x + dx, y + dy, z)))) return yaw + Math.PI / 2;
    return 0;
}
/** Unhinted furniture: back to the nearest wall-like neighbour, else along its run. */
function furnitureYaw(store, x, y, z, key) {
    for (const [dx, dy] of DIRS) if (WALL_LIKE.has(keyOf(store.get(x + dx, y + dy, z)))) return yawToward(dx, dy);
    if (keyOf(store.get(x + 1, y, z)) === key || keyOf(store.get(x - 1, y, z)) === key) return 0;
    return -Math.PI / 2;
}
export { MAT };
