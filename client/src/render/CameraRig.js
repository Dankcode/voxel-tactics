// XCOM 2-style tactical camera rig. Owns a perspective camera (default) and an orthographic one (the old
// isometric look, toggled with V) that share one state: a ground target, a yaw (45° + 90° steps, eased; free
// while orbiting with the middle mouse), an eased zoom distance with a stable tactical pitch, smooth
// key / edge panning with momentum, grab-the-ground drag panning, the follow glide and the hit shake.
//
// World coords: three x = grid x, three y = height, three z = grid y.
import * as THREE from 'three';

const DEG = Math.PI / 180;
export const FOV = 38;                                       // vertical, degrees
const TACTICAL_PITCH = 45 * DEG;
const ORTHO_PITCH = TACTICAL_PITCH;
const MIN_DIST = 8, MAX_DIST = 110, DEFAULT_DIST = 27;
const PITCH_MIN = 30 * DEG, PITCH_MAX = 85 * DEG;             // clamp for the orbit tilt
const VH_PER_DIST = 22 / 36;                        // ortho frustum height per unit of distance (default = old 22)
const STEP = Math.PI / 2, BASE = Math.PI / 4;
const MARGIN = 2;                                             // how far the target may leave the map
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
export const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));

export class CameraRig {
    constructor(aspect = 1) {
        this.aspect = aspect;
        this.persp = new THREE.PerspectiveCamera(FOV, aspect, 0.5, 900);
        this.ortho = new THREE.OrthographicCamera(-10, 10, 10, -10, -200, 400);
        this.mode = 'perspective';
        this.target = new THREE.Vector3();
        this.yaw = BASE; this.yawTarget = BASE;
        this.distance = DEFAULT_DIST; this.distanceTarget = DEFAULT_DIST;
        this.pitchOffset = 0;                                  // user tilt from middle-mouse orbit
        this.pitchOffsetTarget = 0;
        this.targetYTarget = null;
        this.panIntent = new THREE.Vector2();                  // x = right, y = forward, each -1..1 (keys + edges)
        this.panVel = new THREE.Vector3();
        this.glide = null;
        this.shake = 0;
        this.bounds = null;
        this.topDownActive = false;
        this._tmp = new THREE.Vector3();
    }
    get camera() { return this.mode === 'ortho' ? this.ortho : this.persp; }
    get isOrtho() { return this.mode === 'ortho'; }
    setMode(mode) { this.mode = mode === 'ortho' ? 'ortho' : 'perspective'; this.apply(); }
    toggleMode() { this.setMode(this.isOrtho ? 'perspective' : 'ortho'); return this.mode; }
    setAspect(a) { this.aspect = a; this.apply(); }
    setBounds(w, d) { this.bounds = { w, d }; this.clamp(); }

    /** Ortho-equivalent "world units visible vertically" (kept for older callers: scene.viewHeight = 34). */
    get viewHeight() { return this.distance * VH_PER_DIST; }
    set viewHeight(h) { this.distance = this.distanceTarget = clampN(h / VH_PER_DIST, MIN_DIST, MAX_DIST); }

    pitch() {
        return clampN((this.isOrtho ? ORTHO_PITCH : TACTICAL_PITCH) + this.pitchOffset, PITCH_MIN, PITCH_MAX);
    }
    setPreset(name) {
        this.pitchOffsetTarget=this.pitchOffset=(name==='plan'?85:45)*DEG-TACTICAL_PITCH;
        this.targetYTarget=null;
        const yaw={N:0,E:90,S:180,W:270,iso:45}[name];if(yaw!==undefined)this.yawTarget=yaw*DEG;this.apply();
    }
    resetTactical() {
        this.mode='perspective';this.yaw=this.yawTarget=BASE;
        this.distance=this.distanceTarget=DEFAULT_DIST;this.pitchOffset=this.pitchOffsetTarget=0;
        this.targetYTarget=null;this.topDownActive=false;
        this.panIntent.set(0,0);this.panVel.set(0,0,0);this.glide=null;this.shake=0;this.apply();
    }
    /** Capture current target/zoom/pitch/yaw so enemy top-down focus can smoothly restore later. */
    saveView() {
        return {
            yawTarget: this.yawTarget,
            pitchOffsetTarget: this.pitchOffsetTarget,
            distanceTarget: this.distanceTarget,
            target: this.target.clone()
        };
    }
    /** Smoothly zoom & tilt to a top-down tactical location with optional turntable yaw motion. */
    focusTopDown(pos, { distance = 18, pitchDeg = 68, yawDelta = 0, speed = 6.5 } = {}) {
        if (pos) this.glideTo(pos, speed);
        this.distanceTarget = clampN(distance, MIN_DIST, MAX_DIST);
        const base = this.isOrtho ? ORTHO_PITCH : TACTICAL_PITCH;
        this.pitchOffsetTarget = clampN(pitchDeg * DEG - base, PITCH_MIN - base, PITCH_MAX - base);
        if (yawDelta) this.yawTarget += yawDelta;
        this.topDownActive = true;
    }
    /** Smoothly glide back to a previously saved tactical framing. */
    restoreView(saved, { speed = 5.5, target = null } = {}) {
        if (saved) {
            this.yawTarget = saved.yawTarget;
            this.pitchOffsetTarget = saved.pitchOffsetTarget;
            this.distanceTarget = clampN(saved.distanceTarget, MIN_DIST, MAX_DIST);
        }
        const dest = target || saved?.target;
        if (dest) this.glideTo(dest, speed);
        this.topDownActive = false;
    }
    /** Q/E: 90° steps on the 45° grid. After a free orbit the next press eases to the next step that way. */
    rotate(steps) {
        const k = (this.yawTarget - BASE) / STEP, r = Math.round(k);
        if (Math.abs(k - r) > 0.02) this.yawTarget = BASE + (steps > 0 ? Math.ceil(k) : Math.floor(k)) * STEP;
        else this.yawTarget = BASE + (r + steps) * STEP;
    }
    /** Align tactical yaw target along the shortest arc from a world look direction (e.g. exiting TPS aim). */
    syncYawFromDirection(dx, dz) {
        if (Math.hypot(dx, dz) < 1e-4) return;
        const desired = Math.atan2(-dx, -dz);
        this.yawTarget = this.yaw + wrapAngle(desired - this.yaw);
    }
    /** Middle-mouse orbit: smoothed yaw and clamped tilt (pixels in). */
    orbit(dxPx, dyPx) {
        this.yawTarget -= dxPx * 0.006;
        const base = this.isOrtho ? ORTHO_PITCH : TACTICAL_PITCH;
        this.pitchOffsetTarget = clampN(this.pitchOffsetTarget + dyPx * 0.004, PITCH_MIN - base, PITCH_MAX - base);
    }
    /** Smooth zoom: multiply the target distance (eased in update), gliding smoothly toward `anchor` on zoom-in. */
    zoom(f, anchor = null) {
        const prev = this.distanceTarget;
        this.distanceTarget = clampN(prev * f, MIN_DIST, MAX_DIST);
        if (anchor && this.distanceTarget < prev) {
            const k = 1 - this.distanceTarget / prev;
            const dest = this.glide ? this.glide.to.clone() : this.target.clone();
            dest.x += (anchor.x - dest.x) * k;
            dest.z += (anchor.z - dest.z) * k;
            if (this.bounds) {
                dest.x = clampN(dest.x, -MARGIN, this.bounds.w + MARGIN);
                dest.z = clampN(dest.z, -MARGIN, this.bounds.d + MARGIN);
            }
            this.glideTo(dest, 12);
        }
    }
    glideYTo(y) {
        this.targetYTarget = Math.max(this.minLayerHeight ?? 0, y);
        if (this.glide) this.glide.to.y = this.targetYTarget;
    }
    /** Held-input panning (keys / screen edges), screen-relative; any input cancels the follow glide. */
    setPanIntent(right, forward) {
        this.panIntent.set(right, forward);
        if (right || forward) this.glide = null;
    }
    /** Immediate screen-relative pan in "old" units (fraction of the view per call) — kept for compatibility. */
    pan(dx, dz) {
        const s = this.viewHeight * 0.02;
        this.moveBy(dx * s, dz * s);
    }
    moveBy(right, forward) {
        const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
        this.target.x += cy * right - sy * forward;
        this.target.z += -sy * right - cy * forward;
        this.clamp();
    }
    glideTo(v, speed = 6) { this.glide = { to: v.clone(), speed }; }
    clamp() {
        if (!this.bounds) return;
        const { w, d } = this.bounds;
        this.target.x = clampN(this.target.x, -MARGIN, w + MARGIN);
        this.target.z = clampN(this.target.z, -MARGIN, d + MARGIN);
        this.target.y=Math.max(this.minLayerHeight??0,this.target.y);
    }
    /** Where a screen ray meets the horizontal plane through the target (grab-the-ground panning). */
    groundPoint(raycaster, y = this.target.y) {
        const r = raycaster.ray;
        if (Math.abs(r.direction.y) < 1e-4) return null;
        const t = (y - r.origin.y) / r.direction.y;
        if (t < 0 && !this.isOrtho) return null;
        return r.origin.clone().addScaledVector(r.direction, t);
    }
    update(dt = 0) {
        if (!dt) {                                           // dt 0 = snap (resize, mission start)
            this.yaw = this.yawTarget; this.distance = this.distanceTarget; this.pitchOffset = this.pitchOffsetTarget;
            if (this.targetYTarget != null) { this.target.y = this.targetYTarget; this.targetYTarget = null; this.clamp(); }
            return this.apply();
        }
        const dyaw = wrapAngle(this.yawTarget - this.yaw);
        this.yaw += Math.abs(dyaw) > 1e-4 ? dyaw * ease(8.5 * (this.rotationSpeed || 1), dt) : dyaw;
        const dpitch = this.pitchOffsetTarget - this.pitchOffset;
        this.pitchOffset += Math.abs(dpitch) > 1e-4 ? dpitch * ease(this.topDownActive ? 7.5 : 11, dt) : dpitch;
        this.distance += Math.abs(this.distanceTarget - this.distance) > 1e-3 ? (this.distanceTarget - this.distance) * ease(this.topDownActive ? 7 : 9.5, dt) : this.distanceTarget - this.distance;
        // Key / edge pan with a little momentum; speed scales with the zoom distance.
        const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), speed = this.distance * 0.65;
        const ix = this.panIntent.x, iz = this.panIntent.y, n = Math.hypot(ix, iz) > 1 ? Math.hypot(ix, iz) : 1;
        const want = this._tmp.set((cy * ix - sy * iz) / n, 0, (-sy * ix - cy * iz) / n).multiplyScalar(speed);
        this.panVel.lerp(want, ease(ix || iz ? 10 : 14, dt));
        if (this.panVel.lengthSq() > 1e-6) { this.target.addScaledVector(this.panVel, dt); this.clamp(); }
        else this.panVel.set(0, 0, 0);
        if (this.glide) {
            this.target.lerp(this.glide.to, ease(this.glide.speed, dt));
            this.clamp();
            if (this.target.distanceTo(this.glide.to) < 0.02) this.glide = null;
        }
        if (this.targetYTarget != null) {
            const dy = this.targetYTarget - this.target.y;
            this.target.y += Math.abs(dy) > 1e-3 ? dy * ease(10, dt) : dy;
            this.clamp();
            if (Math.abs(this.targetYTarget - this.target.y) < 1e-3) this.targetYTarget = null;
        }
        this.apply();
    }
    /** Place both cameras from the current state (the inactive one too, so a V toggle is seamless). */
    apply() {
        const p = this.pitch(), yaw = this.yaw;
        const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(p), Math.sin(p), Math.cos(yaw) * Math.cos(p));
        let jitter = null;
        if (this.shake > 0) {
            const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), up = new THREE.Vector3(0, 1, 0);
            jitter = right.multiplyScalar((Math.random() - 0.5) * this.shake).addScaledVector(up, (Math.random() - 0.5) * this.shake);
        }
        const look = this.target.clone(); if (jitter) look.add(jitter);
        // Perspective.
        const pc = this.persp;
        pc.aspect = this.aspect;
        pc.position.copy(look).addScaledVector(dir, this.distance);
        pc.lookAt(look);
        pc.updateProjectionMatrix(); pc.updateMatrixWorld();
        // Orthographic (old look: fixed far placement, frustum sized from the zoom).
        const oc = this.ortho, h = this.viewHeight, w = h * this.aspect;
        Object.assign(oc, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 });
        oc.position.copy(look).addScaledVector(dir, 120);
        oc.lookAt(look);
        oc.updateProjectionMatrix(); oc.updateMatrixWorld();
    }
}

function clampN(v, a, b) { return Math.max(a, Math.min(b, v)); }
