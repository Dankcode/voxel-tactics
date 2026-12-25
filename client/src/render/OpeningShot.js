import * as THREE from 'three';
import { MAX_DIST } from './CameraRig.js';

const HOLD = 2.6, TRAVEL = 1.7, SWING = 0.42, LOW = -6 * Math.PI / 180;
const smooth = t => t * t * t * (t * (t * 6 - 15) + 10), unit = v => Math.max(0, Math.min(1, v));

export function sightToShow(mission) {
    const store = mission.store, kind = mission.meta?.brief?.mark, near = p => Math.hypot(p.model.at[0] - store.width / 2, p.model.at[1] - store.depth / 2);
    const marks = kind ? store.parts.filter(p => p.prop === kind && p.model?.at && !p.broken).sort((a, b) => near(a) - near(b)) : [];
    if (marks.length) return { x: marks[0].model.at[0], y: marks[0].model.at[2], z: marks[0].model.at[1] };
    const o = mission.objective, z = o?.zone, at = o?.item || (z && z.x1 > z.x0 ? { x: (z.x0 + z.x1) / 2, y: (z.y0 + z.y1) / 2, z: z.z } : null);
    return at ? { x: at.x + 0.5, y: (at.z ?? 0) + 1, z: at.y + 0.5 } : { x: store.width / 2, y: (mission.meta?.streetDatum ?? 0) + 1, z: store.depth / 2 };
}

export class OpeningShot {
    constructor(rig, at, done) {
        this.rig = rig; this.done = done; this.t = 0;
        this.to = { target: rig.target.clone(), yaw: rig.yawTarget, distance: rig.distanceTarget };
        this.from = { target: new THREE.Vector3(at.x, at.y, at.z), yaw: rig.yawTarget - SWING, distance: MAX_DIST };
        this.pose(0, 0);
    }
    pose(drift, k) {
        const r = this.rig, { from, to } = this, yaw = from.yaw + SWING * 0.4 * drift, distance = from.distance - 3 * drift;
        r.glide = null; r.targetYTarget = null; r.panVel.set(0, 0, 0);
        r.target.lerpVectors(from.target, to.target, k);
        r.yaw = r.yawTarget = yaw + (to.yaw - yaw) * k;
        r.distance = r.distanceTarget = distance + (to.distance - distance) * k;
        r.pitchOffset = r.pitchOffsetTarget = LOW * (1 - k);
        r.clamp();
    }
    update(dt) {
        if (!this.rig) return;
        this.t += dt;
        const k = unit((this.t - HOLD) / TRAVEL);
        if (k >= 1) this.finish(); else this.pose(unit(this.t / HOLD), smooth(k));
    }
    leave() { if (this.t < HOLD) this.t = HOLD; }
    finish() {
        if (!this.rig) return;
        this.pose(1, 1); this.rig = null; this.done?.();
    }
}
