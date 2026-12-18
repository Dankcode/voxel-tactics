import { usesNativeProp } from './NativeProps.js';
import { STATION_PIECES } from './StationPieces.js';
import { LAB_PIECES, ringPiece } from './LabPieces.js';
import {MODERN_PIECES} from './ModernPieces.js';
import { CONNECTED_PIECES, RUNTIME_CONNECTED } from './ConnectedPieces.js';
import { RAILING_PIECES } from './RailingPieces.js';

import * as THREE from 'three';
import { materialByKey } from '../../../../shared/voxel/Materials.js';
import { CONTINUOUS_SURFACES, surfaceFinish } from '../SurfaceFinish.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { buildAllPieces,PIECES } from './KitPieces.js';
import { withSharpEdges } from './Geo.js';
import { RENDER, FALLBACK } from '../RenderTable.js';

export const SLOTS = {
    lab_light: { color: 0x82f8ff, emissive: 0x38d6f3, emissiveIntensity: 1.6, rough: 0.26 },
    self: { tex: 'self', uv: 'world' },
    interior_wall: { tex: null, uv: 'world', color: 0xeee8dc, rough: 0.92 },
    interior_trim: { tex: null, color: 0xd2cabd, rough: 0.58 },

    frame_white: { tex: null, color: 0xcbd6d5, rough: 0.5, metal: 0.15 },
    frame: { tex: null, color: 0x2c3134, rough: 0.45, metal: 0.35 },
    plinth: { tex: 'concrete', uv: 'world', scale: 1.5, color: 0x6c7174, rough: 0.9 },
    leaf: { tex: 'oak_floor', uv: 'mesh', color: 0x8a6a4c, rough: 0.6 },
    chrome: { tex: null, color: 0xc9cdd1, rough: 0.22, metal: 0.9 },
    lacquer: { tex: null, color: 0xeeeee9, rough: 0.38 },
    worktop: { tex: 'worktop', uv: 'world', scale: 1, rough: 0.28 },
    porcelain: { tex: null, color: 0xf3f2ec, rough: 0.25 },
    upholstery: { tex: 'upholstery', uv: 'world', scale: 1, rough: 0.95 },
    linen: { tex: 'linen', uv: 'world', scale: 1, rough: 0.95 },
    accent: { tex: null, color: 0xc49a4a, rough: 0.9 },
    self_dark: { tex: null, color: 0x2f3438, rough: 0.7 },
    screen: { tex: null, color: 0x0e1215, rough: 0.12, metal: 0.4, emissive: 0x0a1620, emissiveIntensity: 0.4 },
    carpaint: { tex: null, color: 0xffffff, rough: 0.22, metal: 0.55 },
    glass_dark: { tex: null, color: 0x1d2327, rough: 0.05, metal: 0.5, opacity: 0.9 },
    tyre: { tex: null, color: 0x1b1c1e, rough: 0.92 },
    tail: { tex: null, color: 0x9a1c16, rough: 0.3, emissive: 0x5a0a06, emissiveIntensity: 0.6 },
    lamp: { tex: null, color: 0xfff6e2, rough: 0.3, emissive: 0xfff1d0, emissiveIntensity: 1.4 },
    lamp_cool: { tex: null, color: 0xe6f4ff, rough: 0.25, emissive: 0xcbe8ff, emissiveIntensity: 1.8 },
    lamp_red: { tex: null, color: 0xff5a4f, rough: 0.25, emissive: 0xff2b1e, emissiveIntensity: 2.2 },
    lamp_amber: { tex: null, color: 0xffcf7a, rough: 0.3, emissive: 0xffa438, emissiveIntensity: 1.9 },
    shade: { tex: null, color: 0xf2e6cc, rough: 0.8, emissive: 0xffd9a0, emissiveIntensity: 0.6 },
    soil: { tex: 'soil', uv: 'world', scale: 1, color: 0x8a7a6a, rough: 1 },
    meadow: { color: 0x89a758, rough: 1 },
    flowers: { tex: null, color: 0xd96f86, rough: 0.8 },
    fountain_water: { tex: null, color: 0x3fa4c8, rough: 0.1, metal: 0.1, opacity: 0.86 },
    goods_a: { tex: null, color: 0xc2553f, rough: 0.7 },
    goods_b: { tex: null, color: 0x3f78a8, rough: 0.7 },
    goods_c: { tex: null, color: 0xe1b94c, rough: 0.7 },
    cardboard: { tex: null, color: 0xb88f5e, rough: 0.92 },
    mesh: { tex: null, color: 0x9aa3a8, rough: 0.5, metal: 0.6, opacity: 0.32 },
    post: { tex: 'deck', uv: 'world', scale: 1, color: 0x6e5440, rough: 0.85 },
    lid: { tex: null, color: 0x22282a, rough: 0.7 },
    red: { tex: null, color: 0xb3261e, rough: 0.45, metal: 0.2 },
    sign_green: { tex: null, color: 0x26965d, rough: 0.38, metal: 0.1, emissive: 0x0e3d24, emissiveIntensity: 0.45 },
    sign_blue: { tex: null, color: 0x2876cc, rough: 0.38, metal: 0.1, emissive: 0x0d2c52, emissiveIntensity: 0.45 },
    steel_yellow: { tex: null, color: 0xd9a21b, rough: 0.5, metal: 0.3 },
    canvas: { tex: null, color: 0xc77a52, rough: 0.9 },
    canvas_white: { tex: null, color: 0xe9e5dc, rough: 0.9, side: 'double' },
    rug: { tex: 'carpet', uv: 'world', scale: 1.2, color: 0xd8d2c6, rough: 1 },
    pot: { tex: null, color: 0xd9d4ca, rough: 0.7 },
    needles: { tex: 'leaves', uv: 'world', scale: 1.2, color: 0x7f9f78, rough: 0.9 },
    shutter: { tex: 'siding', uv: 'world', scale: 1, color: 0xc9cdd0, rough: 0.5, metal: 0.5 },
    oxidized_metal: { color: 0x89604b, rough: 0.93, metal: 0.12 },
    wreck: { tex: null, uv: 'world', scale: 1, color: 0x3a3330, rough: 0.9, metal: 0.4 },
    books: { tex: null, color: 0x8a5a44, rough: 0.8 },

    trim: { tex: 'timber', uv: 'world', scale: 1.5, color: 0xa08468, rough: 0.8 },
    quoin: { tex: 'stone_floor', uv: 'world', scale: 1.5, color: 0xe8e0d0, rough: 0.85 },
    wood: { tex: 'oak_floor', uv: 'world', scale: 1.5, rough: 0.6 },
    door: { tex: 'door', uv: 'world', scale: 1.2, rough: 0.75 },
    glass: { tex: null, uv: 'mesh', rough: 0.03, metal: 0.25, opacity: 0.3, color: 0xc4dce4 },
    iron: { tex: null, uv: 'world', scale: 1, rough: 0.45, metal: 0.7, color: 0x8a8f96 },
    glow: { tex: null, uv: 'mesh', color: 0xffd28a, emissive: 0xffb347, emissiveIntensity: 2.4 },
    cloth: { tex: 'cloth', uv: 'mesh', rough: 0.95, side: 'double' },
    crate: { tex: 'crate', uv: 'mesh', rough: 0.85 },
    barrel: { tex: 'self', uv: 'mesh', rough: 0.7 },
    hay: { tex: 'hay', uv: 'mesh', rough: 1 },
    sandbag: { tex: 'sandbag', uv: 'world', scale: 0.8, rough: 1 },
    drystone: { tex: 'stone', uv: 'world', scale: 1.2, color: 0xfff6e4, rough: 0.95 },
    coping: { tex: null, color: 0xd9d2c2, rough: 0.75 },
    rock: { tex: 'stone_floor', uv: 'world', scale: 1.2, color: 0xa8a294, rough: 0.95 },
    leaves: { tex: 'leaves', uv: 'world', scale: 1.2, rough: 0.9, color: 0xd8ecc0 },
    hedge: { tex: 'hedge', uv: 'world', scale: 1, rough: 0.9, color: 0xe0f0c8 },
    bark: { tex: 'trunk', uv: 'mesh', rough: 0.95 },
    cap: { tex: null, uv: 'mesh', color: 0x1e2226, rough: 1 },
    crystal: { tex: 'crystal', uv: 'world', scale: 1, rough: 0.1, emissive: 0x58b8ff, emissiveIntensity: 0.6, opacity: 0.9 },
    roof: { tex: 'roof', uv: 'mesh', rough: 0.8, side: 'double' }
};

const vehicleUrls = import.meta.env ? import.meta.glob('./vehicle-art/*.glb', {eager:true,query:'?url',import:'default'}) : {};

export class KitLibrary {
    constructor(materials) {
        this.mats = materials;
        this.pieces = new Map();
        this.cache = new Map();
        this.source = 'none';
        this.vehicleMaterials = new Map();
        this.lamps = new Set();
        this.lampLevel = 1;
    }

    setLampLevel(level) {
        const k = Math.max(0, Math.min(1, level));
        if (Math.abs(k - this.lampLevel) < 0.01) return;
        this.lampLevel = k;
        for (const m of this.lamps) m.emissiveIntensity = m.userData.lampBase * k;
    }
    async load() {
        const loader = new GLTFLoader();
        const read = async (url,vehicle=false) => {
            const gltf = await loader.loadAsync(url);
            const out = new Map();
            gltf.scene.updateMatrixWorld(true);
            for (const node of gltf.scene.children) {
                const parts = [];
                node.traverse(o => {
                    if (!o.isMesh) return;
                    const slot=o.material?.name || 'self';
                    if(vehicle && o.material?.map) this.vehicleMaterials.set(slot,o.material);
                    const g=o.geometry.clone();
                    for(const name of ['position','normal','uv']){const a=g.getAttribute(name);if(a&&!(a.array instanceof Float32Array)){const f=new Float32Array(a.count*a.itemSize);for(let i=0;i<a.count;i++)for(let c=0;c<a.itemSize;c++)f[i*a.itemSize+c]=a.getComponent(i,c);g.setAttribute(name,new THREE.BufferAttribute(f,a.itemSize));}}
                    parts.push({slot,geometry:g.applyMatrix4(o.matrixWorld)});
                });
                if (parts.length) out.set(node.name, parts);
            }
            return out;
        };
        const hasArt = typeof __HAS_KIT_ART__ === 'undefined' || __HAS_KIT_ART__;
        const [baseRes, artRes, ...vehicles] = await Promise.allSettled([
            read('/assets/kit/tileset.glb'),
            hasArt ? read('/assets/kit/tileset-art.glb') : Promise.resolve(null),
            ...Object.values(vehicleUrls).map(url=>read(url,true))
        ]);
        if (baseRes.status === 'fulfilled') { this.pieces = baseRes.value; this.source = 'tileset.glb'; }
        else { console.warn('[kit] baked tile set missing, building pieces in the browser:', baseRes.reason?.message || 'load failed'); this.pieces = buildAllPieces(); this.source = 'procedural'; }
        for (const id of RUNTIME_CONNECTED) this.pieces.set(id, CONNECTED_PIECES[id].build());
        this.pieces.set('stair_block',PIECES.stair_block.build());
        this.pieces.set('stair_step',PIECES.stair_step.build());
        this.pieces.set('stair_solid_step',PIECES.stair_solid_step.build());
        this.pieces.set('stair_solid_block',PIECES.stair_solid_block.build());
        this.pieces.set('road_ramp',PIECES.road_ramp.build());
        this.pieces.set('sf_stair_step',PIECES.sf_stair_step.build());
        this.pieces.set('bollard',PIECES.bollard.build());
        for (const id of [
            'lantern', 'sconce', 'floodlight', 'emergency_beacon', 'emergency_wall', 'ceiling_pendant',
            'wall_sconce', 'bollard_light', 'park_lamp', 'sodium_mast', 'work_light', 'streetlight_double',
            'highway_gantry_light', 'pendant_lamp',
            'traffic_signal', 'signal_post', 'stop_sign', 'street_sign',
            'speed_sign', 'no_entry_sign', 'roundabout_sign', 'metro_roundel',
            'highway_gantry_sign', 'highway_exit_sign',
            'climb_pipe', 'climb_pipe_bottom', 'climb_pipe_top', 'climb_pipe_foot',
            'ladder', 'ladder_bottom', 'ladder_top', 'ladder_foot', 'ladder_wall_brace',
            'highway_y_strut', 'highway_portal_bent', 'road_scaffold_bent', 'metro_track_tie', 'metro_catenary', 'metro_car', 'metro_carriage',
            'escape_rail', 'stair_rail', ...Object.keys(RAILING_PIECES),
            'column', 'crate', 'jersey', 'dumpster', 'hvac', 'fountain'
        ]) {
            if (PIECES[id]) this.pieces.set(id, PIECES[id].build());
        }
        const art=artRes.value || new Map();
        for (const [base,def] of Object.entries(PIECES)) {
            if (!usesNativeProp(base,def.meta.group)) continue;
            const count=def.meta.variants || 1;
            for (let i=0;i<count;i++) {
                const key=count===1?base:base+'#'+i;
                this.pieces.set(key,def.build(i));
                art.delete(key);
            }
        }
        for (const asset of vehicles) if(asset.status==='fulfilled') {
            for(const [id,parts] of asset.value) art.set(id,parts);
        }
        for (const [id,parts] of art) this.pieces.set(id,parts);
        if (art.size) this.source += ' + tileset-art.glb';
        this.artIds = new Set(art.keys());
        for (const parts of this.pieces.values()) for (const p of parts) { p.geometry.computeBoundingSphere(); }
        return this;
    }

    sharpPiece(id) {
        if (this.artIds?.has(id)) return this.pieces.get(id);
        const key = `${id}@sharp`;
        if (!this.pieces.has(key)) {
            const def = MODERN_PIECES[id] || PIECES[id];
            const built = def ? withSharpEdges(() => def.build()) : null;
            if (built?.softened && built.value) for (const p of built.value) p.geometry?.computeBoundingSphere();
            this.pieces.set(key, built?.softened ? built.value : null);
        }
        return this.pieces.get(key) || this.piece(id);
    }
    piece(id) {
        if (id.endsWith('@sharp')) return this.sharpPiece(id.slice(0, -6));
        if (!this.pieces.has(id)) {
            const def = (id.startsWith('ring_') && ringPiece(id)) || STATION_PIECES[id] || LAB_PIECES[id] || MODERN_PIECES[id] || CONNECTED_PIECES[id] || PIECES[id];
            if (def) {
                const parts = def.build();
                for (const p of parts) p.geometry?.computeBoundingSphere();
                this.pieces.set(id, parts);
            }
        }
        return this.pieces.get(id) || this.pieces.get(`${id}#0`) || null;
    }

    material(slot, selfKey, clipping) {
        if (this.vehicleMaterials.has(slot)) {
            const key=slot+(clipping?'|clip':'|free');
            if (!this.cache.has(key)) {
                const m=this.vehicleMaterials.get(slot).clone();
                m.clippingPlanes=clipping;
                this.cache.set(key,m);
            }
            return this.cache.get(key);
        }
        const def = SLOTS[slot] || SLOTS.self;
        const texName = def.tex === 'self' ? (RENDER[selfKey] || FALLBACK).tex : def.tex;
        const key = `${slot}|${texName}|${def.tex === 'self' ? selfKey : ''}|${clipping ? 'clip' : 'free'}`;
        let m = this.cache.get(key);
        if (m) return m;
        const r = def.tex === 'self' ? (RENDER[selfKey] || FALLBACK) : {};
        const continuous = (def.tex === 'self' && CONTINUOUS_SURFACES.has(selfKey)) || slot === 'interior_wall';
        const finishKey = slot === 'interior_wall' ? 'plaster' : selfKey;
        const map = !continuous && texName ? this.mats.tex(texName, false) : null, normalMap = !continuous && texName ? this.mats.tex(texName, true) : null;
        const opacity = def.opacity ?? 1;
        const liftOverlay = slot === 'cap' || slot === 'soil';
        m = new THREE.MeshStandardMaterial({
            map, normalMap, color: continuous ? materialByKey(finishKey).color : def.color ?? r.tint ?? 0xffffff,
            roughness: opacity < 1 ? def.rough ?? r.rough ?? 0.9 : Math.max(0.78, def.rough ?? r.rough ?? 0.9), metalness: 0,
            emissive: def.emissive ?? 0x000000, emissiveIntensity: (def.emissiveIntensity ?? 0) * this.lampLevel,
            transparent: opacity < 1, opacity, depthWrite: opacity >= 1,
            polygonOffset: liftOverlay, polygonOffsetFactor: liftOverlay ? -1 : 0, polygonOffsetUnits: liftOverlay ? -1 : 0,
            side: def.side === 'double' || opacity < 1 ? THREE.DoubleSide : THREE.FrontSide,
            clippingPlanes: clipping
        });
        if (def.emissiveIntensity) { m.userData.lampBase = def.emissiveIntensity; this.lamps.add(m); }
        if (!continuous && r.brightness) m.color.multiplyScalar(r.brightness);
        if (def.uv === 'world') worldUv(m, def.scale ?? r.scale ?? 2);
        if (continuous) surfaceFinish(m, finishKey, r.brightness);
        this.cache.set(key, m);
        return m;
    }
}

function worldUv(material, scale) {
    material.onBeforeCompile = shader => {
        shader.uniforms.kitUvScale = { value: 1 / scale };
        shader.vertexShader = 'uniform float kitUvScale;\n' + shader.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
            {
                mat4 kitM = modelMatrix;
                #ifdef USE_INSTANCING
                    kitM = modelMatrix * instanceMatrix;
                #endif
                vec3 kitP = (kitM * vec4(position, 1.0)).xyz;
                vec3 kitN = normalize(mat3(kitM) * normal);
                vec3 an = abs(kitN);
                vec2 kitUv = an.y > 0.6 ? kitP.xz : (an.x > an.z ? vec2(kitP.z * sign(kitN.x), kitP.y) : vec2(-kitP.x * sign(kitN.z), kitP.y));
                kitUv *= kitUvScale;
                #ifdef USE_MAP
                    vMapUv = kitUv;
                #endif
                #ifdef USE_NORMALMAP
                    vNormalMapUv = kitUv;
                #endif
            }`);
    };
    material.customProgramCacheKey = () => `kit-world-uv-${scale}`;
}
