// Static non-shadowing point lights placed on map-wide street lamps, fixtures, and lanterns during mission load.
// Assignments stay permanently fixed regardless of mouse hover or camera panning so dark/noir maps never pop lights.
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

/** Deterministically pick up to `limit` well-spaced spots (outdoor lights prioritized, then indoor/accent lights). */
function pickStaticSpots(spots, limit, cx, cz) {
    if (spots.length <= limit) return spots.slice();
    const chosen = [];
    const pickTier = (candidates) => {
        if (!candidates.length || chosen.length >= limit) return;
        const remaining = candidates.slice();
        if (chosen.length === 0) {
            let bestIdx = 0, bestD = Infinity;
            for (let i = 0; i < remaining.length; i++) {
                const s = remaining[i];
                const d = (s.x - cx) * (s.x - cx) + (s.z - cz) * (s.z - cz);
                if (d < bestD) { bestD = d; bestIdx = i; }
            }
            chosen.push(remaining.splice(bestIdx, 1)[0]);
        }
        while (chosen.length < limit && remaining.length > 0) {
            let bestIdx = 0, bestMinDist = -1;
            for (let i = 0; i < remaining.length; i++) {
                const s = remaining[i];
                let minD = Infinity;
                for (const c of chosen) {
                    const d = (s.x - c.x) * (s.x - c.x) + (s.z - c.z) * (s.z - c.z);
                    if (d < minD) minD = d;
                }
                if (minD > bestMinDist) { bestMinDist = minD; bestIdx = i; }
            }
            chosen.push(remaining.splice(bestIdx, 1)[0]);
        }
    };
    pickTier(spots.filter(s => s.outdoor));
    pickTier(spots.filter(s => !s.outdoor));
    return chosen;
}

export const LIGHT_MODES = Object.freeze(['normal', 'flicker', 'alarm', 'blackout']);
/** Deterministic stutter: mostly on, with short dips (no Math.random, so it is the same every run). */
function flicker(t) {
    const a = Math.sin(t) * Math.sin(t * 2.31 + 1.3) * Math.sin(t * 0.47 + 0.4);
    return a < -0.18 ? 0.08 : 0.85 + 0.15 * Math.sin(t * 13.7);
}

export class LanternLights {
    constructor(scene, count = 24) {
        this.scene = scene;
        this.pool = Array.from({ length: count }, () => {
            const l = new THREE.PointLight(0xffb066, 0, 7.5, 1.4);
            l.castShadow = false;
            scene.scene.add(l);
            return l;
        });
        this.spots = [];
        this.assigned = [];
        this.strength = 1;
        this.mode = 'normal';
        this.time = 0;
        this._version = 0;
        this._lastKey = null;
    }

    /** Scan voxel lights and decor lamps once, statically binding each pool light to a fixed world fixture. */
    scan(store, decor = this.decor) {
        this.decor = decor || [];
        this.spots = [];
        for (let z = 0; z < store.height; z++) for (let y = 0; y < store.depth; y++) for (let x = 0; x < store.width; x++) {
            const id = store.get(x, y, z);
            if (id === MAT.lantern || id === MAT.emergency_light) {
                const p = new THREE.Vector3(x + 0.5, z + 0.5, y + 0.5);
                p.color = id === MAT.emergency_light ? 0xff3b2f : 0xffc878;
                p.range = id === MAT.emergency_light ? 10 : 8.5;
                p.outdoor = id === MAT.emergency_light;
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

        const cx = (store?.width || 48) / 2;
        const cz = (store?.depth || 40) / 2;
        this.assigned = pickStaticSpots(this.spots, this.pool.length, cx, cz);
        this.pool.forEach((l, i) => {
            const s = this.assigned[i];
            if (!s) {
                l.intensity = 0;
                return;
            }
            l.position.copy(s);
            l.distance = s.range || 7.5;
            l.color.setHex(s.color || 0xffb066);
        });
        this._version++;
        this._lastKey = null;
    }

    /**
     * PLAN-17 practical-light mode, a hook for map events and theme moods (ThemeProfiles `lightMode`):
     *   normal    steady (default)          flicker   failing fixtures stutter (about one in three)
     *   alarm     red pulse on every light  blackout  indoor fixtures off, street lights at a quarter
     */
    setMode(mode = 'normal') {
        this.mode = LIGHT_MODES.includes(mode) ? mode : 'normal';
        this._lastKey = null;
    }

    /** Static update: never depends on camera or mouse `focus`; only refreshes intensity on lighting/cut changes. */
    update(dt, _focus, cut = Infinity) {
        const name = this.scene.lightingName || 'day';
        this.time += dt || 0;
        const animated = this.mode === 'flicker' || this.mode === 'alarm';
        const key = `${name}|${this.strength}|${cut}|${this._version}|${this.mode}`;
        if (key === this._lastKey && !animated) return;
        this._lastKey = key;

        const night = { day: 0.7, dawn: 1.05, overcast: 1.25, dusk: 1.55, night: 2.25, 'night-ops': 2.35, noir: 2.55 }[name] ?? 1;
        this.pool.forEach((l, i) => {
            const s = this.assigned[i];
            if (!s || (!s.outdoor && s.y >= cut)) {
                l.intensity = 0;
                return;
            }
            let k = 1;
            if (this.mode === 'blackout') k = s.outdoor ? 0.25 : 0;
            else if (this.mode === 'flicker' && i % 3 === 1) k = flicker(this.time * 9 + i * 1.7);
            else if (this.mode === 'alarm') k = 0.35 + 0.65 * Math.max(0, Math.sin(this.time * 4.2));
            if (this.mode === 'alarm') l.color.setHex(0xff3b2f); else l.color.setHex(s.color || 0xffb066);
            l.intensity = (s.outdoor ? 10 * Math.max(0.15, night - 0.55) : 4.5 * night) * this.strength * k;
        });
    }
}
