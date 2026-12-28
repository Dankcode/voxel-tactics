import * as THREE from 'three';

export const HELMET = { fov: 80, near: 0.035, up: 0.29, back: 0, side: 0.145, tilt: 16, lead: 0.34, hold: 0.7 };
const DEG = Math.PI / 180;

export class HelmetCam {
    constructor(director, scene) { this.director = director; this.scene = scene; this.view = null; this.time = 0; this.set = HELMET; }
    get on() { return !!this.view; }
    static fits(view) { return !!view?.model?.headGroup && !!view.model.kit; }

    enter(view, target) {
        const d = this.director;
        if (!HelmetCam.fits(view) || d.phase !== 'action' || !d.active) return false;
        this.view = view; this.target = target.clone(); this.time = 0; this.kickPitch = 0; this.kickRoll = 0; this.at = null; this.look = null;
        this.saved = { position: d.cam.position.clone(), quaternion: d.cam.quaternion.clone(), fov: d.cam.fov, near: d.cam.near };
        d.xray?.(null); this.scene.lens = 1; this.frame(0);
        return true;
    }
    kick(power = 1) { this.kickPitch = Math.min(5, this.kickPitch + 1.5 * power); this.kickRoll += (Math.sin(this.time * 91.7) > 0 ? 1 : -1) * 1.1 * power; }
    aim(point) { if (point) this.target.set(point.x, point.y, point.z); }

    frame(dt) {
        if (!this.view) return;
        const cam = this.director.cam, head = this.view.model.headGroup; if (!head?.parent) { this.leave(); return; }
        this.time += dt;
        const base = new THREE.Vector3(); head.updateWorldMatrix(true, false); head.getWorldPosition(base);
        const fwd = this.target.clone().sub(base), flat = new THREE.Vector3(fwd.x, 0, fwd.z); if (flat.lengthSq() < 1e-6) flat.set(0, 0, 1); flat.normalize();
        const right = new THREE.Vector3(-flat.z, 0, flat.x), scale = head.getWorldScale(new THREE.Vector3()).y;
        const want = base.clone().addScaledVector(flat, -HELMET.back * scale).addScaledVector(right, HELMET.side * scale * (this.director.gunSide || 1)); want.y += HELMET.up * scale;
        this.at = this.at && dt ? this.at.lerp(want, 1 - Math.exp(-22 * dt)) : want;
        const calm = Math.exp(-9 * dt); this.kickPitch *= calm; this.kickRoll *= Math.exp(-7 * dt);
        const t = this.time, sway = (a, b, c) => Math.sin(t * a) * 0.6 + Math.sin(t * b + c) * 0.4;
        cam.near = HELMET.near; cam.fov = HELMET.fov; cam.aspect = this.scene.aspect || 1;
        cam.position.copy(this.at); cam.up.set(0, 1, 0); cam.lookAt(this.target);
        cam.rotateX(-(HELMET.tilt + sway(2.1, 5.3, 1) * 0.35 - this.kickPitch) * DEG); cam.rotateY(sway(1.7, 4.1, 2) * 0.4 * DEG); cam.rotateZ((sway(1.3, 3.7, 0.5) * 0.7 + this.kickRoll) * DEG);
        cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    }
    leave() {
        if (!this.view) return;
        const cam = this.director.cam, s = this.saved; this.view = null; this.scene.lens = 0;
        cam.position.copy(s.position); cam.quaternion.copy(s.quaternion); cam.fov = s.fov; cam.near = s.near; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        if (this.director.xrayCells) this.director.xray?.(this.director.xrayCells);
    }
}
