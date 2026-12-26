import * as THREE from 'three';
import { MAX_DIST } from './CameraRig.js';

const HOLD = 2.6, TRAVEL = 1.7, SWING = 0.42, LOW = -6 * Math.PI / 180;
const smooth = t => t * t * t * (t * (t * 6 - 15) + 10), unit = v => Math.max(0, Math.min(1, v));

export function bossToShow(mission) {
    const all = mission.map?.colossi || [], q = all.find(c => !c.inside) || all[0], store = mission.store, base = store?.build?.base ?? 0; if (!q) return null;
    if (q.flat) return { x: q.x, y: base + q.h, z: q.y, yaw: Math.PI / 4, pitch: 58 * Math.PI / 180, distance: 30 };
    const cx = store.width / 2, cz = store.depth / 2, ribs = all.filter(c => c.part === 'rib'), tall = { orb: q.size / 2, globe: q.size / 2 + 4, wheel: q.size / 2, saucer: 7, eyes: q.size, dish: q.size * 0.4, ship: q.size * 0.3, airship: 10, excavator: 15, trunk: 13, ribs: 7 }[q.kind] ?? q.size * 0.42;
    if (ribs.length) { const m = ribs[Math.floor(ribs.length / 2)], side = (all.find(c => c.part === 'skull')?.x ?? 0) > cx ? -1 : 1; return { x: m.x, y: base + m.h + 5.5, z: m.y, yaw: Math.atan2(side, 0.35), pitch: 0.2, distance: 34 }; }
    const to = [q.x - cx, q.y - cz], l = Math.hypot(...to) || 1, y = base + Math.max(0, q.h) + tall, eye = base + 11, distance = Math.min(74, l + Math.min(store.width, store.depth) / 2 + 2); return { x: q.x, y, z: q.y, yaw: Math.atan2(-to[0] / l, -to[1] / l) + 0.12, pitch: Math.asin(Math.max(-0.42, Math.min(0.5, (eye - y) / distance))), distance };
}
export function sightToShow(mission) {
    const boss = bossToShow(mission); if (boss) return { x: boss.x, y: boss.y, z: boss.z, boss };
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
        this.boss = at.boss || null; this.hold = this.boss ? 3.6 : HOLD; this.travel = this.boss ? 2.6 : TRAVEL; const near = (a, b) => b + Math.atan2(Math.sin(a - b), Math.cos(a - b));
        this.from = this.boss ? { target: new THREE.Vector3(at.x, at.y, at.z), yaw: near(this.boss.yaw, rig.yawTarget), distance: this.boss.distance, low: this.boss.pitch - 45 * Math.PI / 180 } : { target: new THREE.Vector3(at.x, at.y, at.z), yaw: rig.yawTarget - SWING, distance: MAX_DIST, low: LOW }; rig.loose = !!this.boss;
        this.pose(0, 0);
    }
    pose(drift, k) {
        const r = this.rig, { from, to } = this, yaw = from.yaw + SWING * 0.4 * drift, distance = from.distance - 3 * drift;
        r.glide = null; r.targetYTarget = null; r.panVel.set(0, 0, 0);
        r.target.lerpVectors(from.target, to.target, k);
        r.yaw = r.yawTarget = yaw + (to.yaw - yaw) * k;
        r.distance = r.distanceTarget = distance + (to.distance - distance) * k;
        r.pitchOffset = r.pitchOffsetTarget = from.low * (1 - k);
        if (!this.boss || k >= 1) r.clamp();
    }
    update(dt) {
        if (!this.rig) return;
        this.t += dt;
        const k = unit((this.t - this.hold) / this.travel);
        if (k >= 1) this.finish(); else this.pose(unit(this.t / this.hold), smooth(k));
    }
    leave() { if (this.t < this.hold) this.t = this.hold; }
    finish() {
        if (!this.rig) return;
        this.pose(1, 1); this.rig.loose = false; this.rig = null; this.done?.();
    }
}
