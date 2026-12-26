import * as THREE from 'three';
import { SOLDIER_KIT, loadSoldierKit } from './SoldierKit.js';
import { fuse, release } from './Fuse.js';

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (rate, dt) => (dt > 0 ? 1 - Math.exp(-rate * dt) : 1);

export class HoundModel {
    constructor(unit, clipping = null) {
        this.unit = unit; this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
        this.clip = 'idle'; this.clipTime = 0; this.phase = 0; this.last = null; this.yaw = 0; this.first = true; this.fallAmt = unit.dead ? 1 : 0; this.speed = 0; this.opacity = 1;
        const mat = (color, roughness = .92) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, clippingPlanes: clipping || null });
        const hide = mat(0x3d383c), skin = mat(0x57494a, .74), bone = mat(0xb9ad98, .5), gum = mat(0x5b1c20, .35);
        this._materials = [hide, skin, bone, gum];
        const skinIt = () => { const t = SOLDIER_KIT.textures?.cloth; if (t?.map) { hide.map = t.map; hide.normalMap = t.normal || null; hide.color.setHex(0x6a6167); hide.needsUpdate = true; skin.map = t.map; skin.normalMap = t.normal || null; skin.color.setHex(0x8a7372); skin.needsUpdate = true; } };
        if (SOLDIER_KIT.ready) skinIt(); else loadSoldierKit().then(k => k.ready && skinIt());
        const add = (node, g, m, at, turn = [0, 0, 0], size = [1, 1, 1]) => { const o = new THREE.Mesh(g, m); o.position.fromArray(at); o.rotation.fromArray(turn); o.scale.fromArray(size); node.add(o); return o; };
        this.spine = new THREE.Group(); this.spine.position.y = .60; this.body.add(this.spine);
        add(this.spine, new THREE.CapsuleGeometry(.135, .46, 6, 16), hide, [0, .02, .0], [Math.PI / 2, 0, 0], [1, 1, 1.12]);
        add(this.spine, new THREE.SphereGeometry(.19, 16, 12), hide, [0, .0, .22], [0, 0, 0], [.86, 1.22, 1.1]); add(this.spine, new THREE.SphereGeometry(.15, 16, 12), hide, [0, .03, -.32], [0, 0, 0], [.95, 1.15, 1.05]);
        for (let i = 0; i < 6; i++) add(this.spine, new THREE.ConeGeometry(.026, .09 - Math.abs(i - 2) * .008, 6), skin, [0, .2 - Math.abs(i - 2) * .012, .3 - i * .12], [-.35, 0, 0]);
        this.neck = new THREE.Group(); this.neck.position.set(0, .06, .34); this.spine.add(this.neck);
        add(this.neck, new THREE.CapsuleGeometry(.10, .18, 5, 12), hide, [0, .07, .09], [.95, 0, 0]);
        this.head = new THREE.Group(); this.head.position.set(0, .16, .22); this.neck.add(this.head);
        add(this.head, new THREE.SphereGeometry(.125, 16, 12), skin, [0, .02, .03], [0, 0, 0], [.95, .82, 1.15]);
        add(this.head, new THREE.CapsuleGeometry(.066, .16, 5, 12), skin, [0, -.005, .19], [Math.PI / 2, 0, 0], [1, 1, .8]);
        this.jaw = new THREE.Group(); this.jaw.position.set(0, -.045, .06); this.head.add(this.jaw);
        add(this.jaw, new THREE.CapsuleGeometry(.05, .17, 5, 10), gum, [0, -.02, .12], [Math.PI / 2, 0, 0], [1, 1, .5]);
        for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { add(this.head, new THREE.ConeGeometry(.0095, .045, 5), bone, [s * .044, -.052, .14 + i * .045], [Math.PI, 0, 0]); add(this.jaw, new THREE.ConeGeometry(.0085, .038, 5), bone, [s * .036, .008, .1 + i * .042]); }
        for (const s of [-1, 1]) add(this.head, new THREE.ConeGeometry(.06, .22, 8), hide, [s * .1, .13, -.04], [-.5, 0, -s * .55], [1, 1, .4]);
        this.legs = [];
        for (const [x, z, front] of [[-.12, .26, 1], [.12, .26, 1], [-.12, -.32, 0], [.12, -.32, 0]]) {
            const hip = new THREE.Group(); hip.position.set(x, -.02, z); this.spine.add(hip);
            add(hip, new THREE.CapsuleGeometry(front ? .055 : .075, .16, 5, 10), hide, [0, -.12, 0]);
            const knee = new THREE.Group(); knee.position.y = -.25; hip.add(knee);
            add(knee, new THREE.CapsuleGeometry(.030, .22, 5, 10), hide, [0, -.13, 0]);
            const paw = add(knee, new THREE.SphereGeometry(.052, 10, 8), skin, [0, -.285, .03], [0, 0, 0], [1, .6, 1.4]);
            for (const c of [-.022, 0, .022]) add(paw, new THREE.ConeGeometry(.01, .05, 5), bone, [c, -.01, .055], [1.7, 0, 0]);
            this.legs.push({ hip, knee, front, side: Math.sign(x) });
        }
        this.tail = new THREE.Group(); this.tail.position.set(0, .06, -.46); this.spine.add(this.tail);
        add(this.tail, new THREE.ConeGeometry(.04, .42, 8), hide, [0, -.04, -.2], [-1.75, 0, 0]);
        this.root.traverse(o => { o.userData.unitId = unit.id; if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); this.clipping = clipping; const body = fuse(this, { key: 'hound' }); if (body) this._materials.push(body.material);
    }

    play(clip, { restart = false } = {}) { if (clip && (clip !== this.clip || restart)) { this.clip = clip; this.clipTime = 0; } }
    setAimTarget() {}
    setCoverStance() {}
    setOpacity(a = 1) {
        a = Math.max(.05, Math.min(1, a)); if (Math.abs(a - this.opacity) < .02) return; this.opacity = a;
        for (const m of this._materials) { m.transparent = a < .99; m.opacity = a; m.depthWrite = a >= .99; m.needsUpdate = true; }
    }
    getMuzzleWorldPos() { const v = new THREE.Vector3(); this.root.updateMatrixWorld(true); this.jaw.getWorldPosition(v); return { x: v.x, y: v.z, h: v.y }; }

    update(pos, dt = 0, facing = null) {
        this.clipTime += dt;
        const gone = this.last ? Math.hypot(pos.x - this.last.x, pos.z - this.last.z) : 0; this.last = pos.clone();
        this.speed += ((dt > 0 ? Math.min(1, gone / dt / 7) : 0) - this.speed) * ease(12, dt); this.phase += gone * 4.4;
        if (facing && Math.hypot(facing[0], facing[1]) > 1e-4) { const want = Math.atan2(facing[0], facing[1]); this.yaw = this.first ? want : wrap(this.yaw + wrap(want - this.yaw) * ease(14, dt)); this.first = false; }
        this.root.rotation.y = this.yaw;
        const low = this.unit.dead || this.clip === 'down' || this.floored;
        this.fallAmt = dt > 0 ? Math.max(0, Math.min(1, this.fallAmt + (low ? dt / .35 : -dt / .5))) : low ? 1 : 0;
        const drop = this.fallAmt * this.fallAmt * (3 - 2 * this.fallAmt), run = this.speed * (1 - drop), breath = Math.sin(this.clipTime * 2.6), swing = this.clip === 'fire' && this.clipTime < .32 ? Math.sin(this.clipTime / .32 * Math.PI) : 0, flinch = this.clip === 'hit' && this.clipTime < .26 ? Math.sin(this.clipTime / .26 * Math.PI) : 0;
        this.body.rotation.z = drop * 1.42; this.body.position.set(drop * .34, drop * .17 * 0 + drop * .02, swing * .28);
        this.spine.position.y = .60 - drop * .42 + breath * .006 + Math.abs(Math.sin(this.phase)) * .06 * run; this.spine.rotation.x = Math.sin(this.phase) * .16 * run - swing * .22 - flinch * .16;
        const listen = Math.sin(this.clipTime * .7) * Math.sin(this.clipTime * .31);
        this.neck.rotation.set(-.12 + run * .3 + swing * .35 + drop * .3, listen * .45 * (1 - run), 0); this.head.rotation.set(.1 - run * .2, listen * .4 * (1 - run), listen * .3 * (1 - run));
        this.jaw.rotation.x = .1 + Math.max(0, breath) * .06 + swing * .75 + run * .18;
        this.tail.rotation.set(.2 + run * .5, Math.sin(this.clipTime * 1.9) * .2, 0);
        for (const l of this.legs) {
            const p = this.phase + (l.front ? 0 : Math.PI * .85) + (l.side > 0 ? .5 : 0), k = Math.sin(p) * .95 * run;
            l.hip.rotation.x = (l.front ? .12 : -.38) + k * (1 - drop) + (l.front ? -swing * .8 : swing * .3) + drop * .5; l.knee.rotation.x = (l.front ? -.12 : .62) + Math.max(0, Math.cos(p)) * (l.front ? .9 : .5) * run + drop * .4;
        }
    }
    dispose() { this.disposed = true; release(this); this.root.traverse(o => o.geometry?.dispose()); for (const m of this._materials) m.dispose(); }
}
