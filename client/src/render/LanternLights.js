// Warm point lights on the lanterns nearest the camera's focus (a small fixed pool, no shadows), so lit rooms and
// lamp-lit streets read as lit — most visible at dusk and night and inside cut-away rooms.
import * as THREE from 'three';
import { MAT } from '../../../shared/voxel/Materials.js';

/** Height, arm offset, range, color temperature and outdoor flag for each decor light fixture kind. */
export const DECOR_LIGHT_SPEC = {
    streetlight: { h: 3.4, arm: 0.8, range: 15, color: 0xffd296, outdoor: true },
    streetlight_double: { h: 4.4, arm: 0, range: 18, color: 0xdceeff, outdoor: true },
    highway_gantry_light: { h: 4.5, arm: 0.9, range: 18, color: 0xd6ecff, outdoor: true },
    sodium_mast: { h: 3.8, arm: 0.6, range: 16, color: 0xffa84a, outdoor: true },
    park_lamp: { h: 2.8, arm: 0, range: 12, color: 0xffcb78, outdoor: true },
    bollard_light: { h: 0.85, arm: 0, range: 7.5, color: 0xffe2ad, outdoor: false },
    work_light: { h: 1.65, arm: 0.1, range: 13, color: 0xfff5e0, outdoor: true },
    wall_sconce: { h: 0.45, arm: 0.25, range: 8.5, color: 0xffcf88, outdoor: false },
    pendant_lamp: { h: 0.5, arm: 0, range: 9, color: 0xffe6bd, outdoor: false },
    floodlight: { h: 4.1, arm: 0, range: 17, color: 0xeaf4ff, outdoor: true },
    floor_lamp: { h: 1.4, arm: 0, range: 8, color: 0xffc680, outdoor: false },
    nightstand: { h: 0.65, arm: 0, range: 7.5, color: 0xffbe75, outdoor: false },
    price_sign: { h: 2.7, arm: 0, range: 14, color: 0xfff2d8, outdoor: true },
    motel_sign: { h: 3.9, arm: 0, range: 15, color: 0xff7b63, outdoor: true },
    wall_sign: { h: 0.6, arm: 0.1, range: 8, color: 0xffe8c2, outdoor: false },
    canopy: { h: -0.1, arm: 0, range: 12, color: 0xfff3de, outdoor: true }
};

export class LanternLights {
    constructor(scene, count = 10) {
        this.scene = scene;
        this.pool = Array.from({ length: count }, () => {
            const l = new THREE.PointLight(0xffb066, 0, 7.5, 1.4);
            l.castShadow = false;
            scene.scene.add(l);
            return l;
        });
        this.spots = [];
        this.strength = 1;
        this.t = 0;
    }
    /** Light spots: lantern/emergency voxels, plus practical lamps among the mission's decor. */
    scan(store, decor = this.decor) {
        this.decor = decor || [];
        this.spots = [];
        for (let z = 0; z < store.height; z++) for (let y = 0; y < store.depth; y++) for (let x = 0; x < store.width; x++) {
            const id = store.get(x, y, z);
            if (id === MAT.lantern || id === MAT.emergency_light) {
                const p = new THREE.Vector3(x + 0.5, z + 0.5, y + 0.5);
                p.color = id === MAT.emergency_light ? 0xff3b2f : 0xffc878;
                p.range = 8.5;
                this.spots.push(p);
            }
        }
        for (const d of this.decor) {
            const spec = DECOR_LIGHT_SPEC[d.kind];
            if (!spec) continue;
            const p = new THREE.Vector3(
                d.x + 0.5 + Math.sin(d.yaw || 0) * spec.arm,
                d.z + spec.h,
                d.y + 0.5 + Math.cos(d.yaw || 0) * spec.arm
            );
            p.range = spec.range;
            p.outdoor = spec.outdoor;
            p.color = spec.color;
            this.spots.push(p);
        }
        this.t = 99;
    }
    update(dt, focus, cut = Infinity) {
        this.t += dt;
        if (this.t < 0.4) return;
        this.t = 0;
        const night = { day: 0.8, dusk: 1.3, night: 2.2, 'night-ops':2.2 }[this.scene.lightingName] ?? 1;
        const near = this.spots.filter(p => p.y < cut).map(p => [p, p.distanceToSquared(focus)]).filter(([, d]) => d < 26 * 26).sort((a, b) => a[1] - b[1]);
        this.pool.forEach((l, i) => {
            const s = near[i];
            if (!s) { l.intensity = 0; return; }
            l.position.copy(s[0]);
            l.distance = s[0].range || 7.5;
            l.color.setHex(s[0].color || 0xffb066);
            l.intensity = (s[0].outdoor ? 10 * Math.max(0.15, night - 0.55) : 4.5 * night) * this.strength;
        });
    }
}
