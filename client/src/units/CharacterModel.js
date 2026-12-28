import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { WEAPONS } from '../../../shared/content/weapons.js';
import { ENEMIES } from '../../../shared/content/units.js';
import { HoundModel } from './HoundModel.js';
import { dropParts, fuse, release } from './Fuse.js';
import { HITBOX } from '../../../shared/battle/Ballistics.js';
import { SOLDIER_KIT, SoldierMaterials, bonePieces, fieldWeapon, loadSoldierKit, outfitFor, solveArm } from './SoldierKit.js';

export const CHARACTER_MODES = Object.freeze(['3d', '2d']);
const MODEL_REGISTRY = new Map();
const GLTF_CACHE = new Map();

export function registerCharacterModel(artId, builderOrUrl) {
    if (!artId) return;
    if (!builderOrUrl) MODEL_REGISTRY.delete(artId);
    else MODEL_REGISTRY.set(artId, builderOrUrl);
}
export function getRegisteredCharacterModel(artId) {
    return MODEL_REGISTRY.get(artId) || null;
}

export function loadCharacterGltf(url) {
    if (GLTF_CACHE.has(url)) return GLTF_CACHE.get(url);
    const loader = new GLTFLoader();
    const promise = new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
    GLTF_CACHE.set(url, promise);
    return promise;
}

const PALETTES = Object.freeze({
    vanguard: { suit: 0x3b4d5e, armor: 0x24313d, trim: 0x4fd3ff, skin: 0xd6ad8d, visor: 0x5ff2d6 },
    grenadier: { suit: 0x45513d, armor: 0x2c3428, trim: 0xffb347, skin: 0xc99c7c, visor: 0xffd15c },
    marksman: { suit: 0x343f48, armor: 0x21292f, trim: 0x6ce5e8, skin: 0xd8b498, visor: 0x89f7ff },
    warden: { suit: 0x2e455c, armor: 0x1b2b3b, trim: 0x7cb8ff, skin: 0xc49576, visor: 0xa2d4ff },
    cultist: { suit: 0x483838, armor: 0x2b2123, trim: 0xff5a4a, skin: 0xb88b72, visor: 0xff6b57 },
    archer: { suit: 0x40443b, armor: 0x282b24, trim: 0xff8a4c, skin: 0xc2987d, visor: 0xffb347 },
    pyromancer: { suit: 0x5a3428, armor: 0x361e17, trim: 0xff6e2e, skin: 0xb78469, visor: 0xff9b3f },
    brute: { suit: 0x3b2c2a, armor: 0x221b1b, trim: 0xe64b3c, skin: 0xa87c66, visor: 0xff5245 },
    warden_foe: { suit: 0x2f333a, armor: 0x1d2026, trim: 0xff705c, skin: 0xb58d75, visor: 0xff856e },
    tech: { suit: 0x313e46, armor: 0x1e262b, trim: 0xffc845, skin: 0xc9a084, visor: 0xffdf6b }
});

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

let halo = null;
function haloTexture() {
    if (halo) return halo;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), f = g.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(.35, 'rgba(255,255,255,.35)'); f.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = f; g.fillRect(0, 0, 64, 64); return halo = new THREE.CanvasTexture(c);
}
const paint = geometry => { if (!geometry.attributes.color) geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count * 3).fill(1), 3)); return geometry; };
const _tip = new THREE.Vector3(), _ahead = new THREE.Vector3(), _turn = new THREE.Quaternion();
export class HumanoidModel {
    constructor(unit, clipping = null) {
        this.unit = unit;
        this.clipping = clipping;
        this.root = new THREE.Group();
        this.clip = 'idle';
        this.clipTime = 0;
        this.animDur = 0;
        this.stridePhase = 0;
        this.lastPos = null;
        this.yaw = 0;
        this.yawInitialized = false;
        this.aimWorld = null;
        this.aimPitch = 0;
        this.coverLevel = 0;
        this.leanSide = null;
        this.gunSide = 1;
        this.gunSwing = 1;
        this.aimingActive = false;
        this.crouchAmt = 0;
        this.leanAmt = 0;
        this.recoilKick = 0;
        this.opacity = 1;
        this._materials = [];
        this._weaponKey = null;

        const pal = PALETTES[unit.type] || (unit.side === 'player' ? PALETTES.vanguard : PALETTES.cultist);
        const mkMat = (color, { roughness = 0.72, metalness = 0.18, emissive = 0, emissiveIntensity = 0 } = {}) => {
            const m = new THREE.MeshStandardMaterial({
                color, roughness, metalness, emissive, emissiveIntensity,
                clippingPlanes: clipping || null
            });
            this._materials.push(m);
            return m;
        };
        this.mats = {
            suit: mkMat(pal.suit, { roughness: 0.78, metalness: 0.12 }),
            armor: mkMat(pal.armor, { roughness: 0.55, metalness: 0.32 }),
            trim: mkMat(pal.trim, { roughness: 0.42, metalness: 0.25, emissive: pal.trim, emissiveIntensity: 0.18 }),
            visor: mkMat(pal.visor, { roughness: 0.2, metalness: 0.5, emissive: pal.visor, emissiveIntensity: 0.45 }),
            skin: mkMat(pal.skin, { roughness: 0.85, metalness: 0.02 }),
            gun: mkMat(0x23282d, { roughness: 0.4, metalness: 0.65 }),
            wood: mkMat(0x6e4a2e, { roughness: 0.75, metalness: 0.08 }),
            blade: mkMat(0xc8d2da, { roughness: 0.28, metalness: 0.82 })
        };

        const bulky = unit.type === 'brute' || unit.type === 'warden_foe' || unit.type === 'grenadier' || unit.type === 'warden';
        const shoulderSpan = bulky ? 0.3 : 0.26;
        this.pelvisBaseY = HITBOX.legs.h1;

        this.body = new THREE.Group();
        this.root.add(this.body);

        this.pelvis = new THREE.Group();
        this.pelvis.position.y = this.pelvisBaseY;
        this.body.add(this.pelvis);

        const belt = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.24), this.mats.armor);
        belt.position.y = 0.02;
        this.pelvis.add(belt);

        const makeLeg = sideSign => {
            const hip = new THREE.Group();
            hip.position.set(sideSign * 0.12, -0.02, 0);
            const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.36, 0.18), this.mats.suit);
            thigh.position.y = -0.18;
            const knee = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.1, 0.2), this.mats.armor);
            knee.position.set(0, -0.36, 0.01);
            const shin = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.28, 0.17), this.mats.armor);
            shin.position.y = -0.51;
            const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.25), this.mats.gun);
            boot.position.set(0, -0.65, 0.04);
            hip.add(thigh, knee, shin, boot);
            this.pelvis.add(hip);
            return hip;
        };
        this.legR = makeLeg(-1);
        this.legL = makeLeg(1);

        this.torsoGroup = new THREE.Group();
        this.torsoGroup.position.y = 0.06;
        this.pelvis.add(this.torsoGroup);

        const chest = new THREE.Mesh(new THREE.BoxGeometry(bulky ? 0.5 : 0.44, 0.56, 0.28), this.mats.suit);
        chest.position.y = 0.28;
        const vest = new THREE.Mesh(new THREE.BoxGeometry(bulky ? 0.54 : 0.47, 0.42, 0.32), this.mats.armor);
        vest.position.y = 0.32;
        const pack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.36, 0.14), this.mats.armor);
        pack.position.set(0, 0.34, -0.2);
        const trimBar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.03), this.mats.trim);
        trimBar.position.set(0, 0.44, -0.28);
        this.torsoGroup.add(chest, vest, pack, trimBar);

        if (unit.type === 'pyromancer') {
            const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.34, 10), this.mats.trim);
            tank.position.set(-0.08, 0.36, -0.24);
            this.torsoGroup.add(tank);
        } else if (unit.type === 'tech') {
            const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.38, 6), this.mats.trim);
            ant.position.set(0.12, 0.62, -0.22);
            this.torsoGroup.add(ant);
        }

        this.headGroup = new THREE.Group();
        this.headGroup.position.y = 0.6;
        this.torsoGroup.add(this.headGroup);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.29, 0.29), this.mats.skin);
        head.position.y = 0.16;
        const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.33), this.mats.armor);
        helmet.position.set(0, 0.24, -0.01);
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.09, 0.06), this.mats.visor);
        visor.position.set(0, 0.18, 0.15);
        this.headGroup.add(head, helmet, visor);

        this.upperRig = new THREE.Group();
        this.upperRig.position.set(0, 0.5, 0);
        this.torsoGroup.add(this.upperRig);

        const mkArm = (xOff, rotZ = 0) => {
            const arm = new THREE.Group();
            arm.position.set(xOff, 0, 0);
            const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.15, 0.19), this.mats.armor);
            pauldron.position.y = -0.02;
            const upper = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.26, 0.14), this.mats.suit);
            upper.position.set(0, -0.15, 0.05);
            upper.rotation.x = -0.45;
            const fore = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.28), this.mats.armor);
            fore.position.set(0, -0.21, 0.21);
            arm.rotation.z = rotZ;
            arm.add(pauldron, upper, fore);
            return arm;
        };
        this.armR = mkArm(-shoulderSpan, 0.06);
        this.armL = mkArm(shoulderSpan, -0.18);
        this.upperRig.add(this.armR, this.armL);

        this.weaponMount = new THREE.Group();
        this.weaponMount.position.set(-0.16, -0.18, 0.34);
        this.upperRig.add(this.weaponMount);
        this.weaponGroup = new THREE.Group();
        this.weaponMount.add(this.weaponGroup);
        this.muzzleNode = new THREE.Object3D();
        this.weaponGroup.add(this.muzzleNode);

        this.rebuildWeapon(unit.weapon);

        if (unit.type === 'warden' || unit.type === 'warden_foe') {
            const shield = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, 0.34), this.mats.armor);
            shield.position.set(0.14, -0.18, 0.24);
            const strip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 0.26), this.mats.visor);
            strip.position.set(0.14, -0.02, 0.24);
            this.armL.add(shield, strip);
        }

        const custom = getRegisteredCharacterModel(unit.art);
        if (typeof custom === 'string') {
            loadCharacterGltf(custom).then(gltf => {
                if (!gltf?.scene) return;
                this.body.visible = false;
                gltf.scene.traverse(o => {
                    o.userData.unitId = unit.id;
                    if (o.isMesh) {
                        o.castShadow = true;
                        o.receiveShadow = true;
                        if (clipping) o.material.clippingPlanes = clipping;
                    }
                });
                this.root.add(gltf.scene);
            }).catch(() => {});
        }

        this.tagMeshes();
        if (!custom) {
            if (SOLDIER_KIT.ready) this.applyKit();
            else loadSoldierKit().then(kit => { if (kit.ready && !this.disposed) this.applyKit(); });
        }
    }

    applyKit() {
        const unit = this.unit, outfit = outfitFor(unit), heavy = !!outfit.heavy, w = heavy ? 'heavy' : 'std';
        const SKIN = [0xd2a384, 0xb98663, 0x8f6246, 0xc4957a, 0x6f4a36, 0xdab094];
        const seed = [...String(unit.id)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
        const own = new Set();
        this.root.traverse(o => { if (o.isMesh && !o.userData.xray) own.add(o); });
        for (const o of own) { o.removeFromParent(); o.geometry.dispose(); }
        for (const m of this._materials) m.dispose();
        this.kitMats = new SoldierMaterials(outfit, this.clipping, outfit.skin ?? SKIN[seed % SKIN.length]);
        const put = (node, bone, variants) => {
            for (const [slot, geometry] of bonePieces(bone, variants)) node.add(new THREE.Mesh(geometry, this.kitMats.get(slot)));
            return node;
        };
        this._put = put;
        this.pelvisBaseY = .86;
        put(this.pelvis, 'pelvis', [w, 'pouches', 'holster']);
        this.legs = [this.legR, this.legL].map((hip, i) => {
            const side = i ? 1 : -1, k = heavy ? 1.12 : 1;
            hip.position.set(side * .092 * k, -.02, 0);
            const flip = new THREE.Group(); flip.scale.x = side; hip.add(flip);
            put(flip, 'thigh', [w]);
            const knee = new THREE.Group(); knee.position.y = -.39; hip.add(knee);
            const shin = new THREE.Group(); shin.scale.x = side; knee.add(shin);
            put(shin, 'shin', outfit.pads ? [w, 'pad'] : [w]);
            const ankle = new THREE.Group(); ankle.position.set(0, -.365, 0); knee.add(ankle);
            const boot = new THREE.Group(); boot.position.y = .365; boot.scale.x = side; ankle.add(boot);
            put(boot, 'shin', ['boot']);
            return { hip, knee, ankle, side };
        });
        this.torsoGroup.position.y = .04;
        put(this.torsoGroup, 'torso', outfit.torso);
        this.headGroup.position.y = .495;
        put(this.headGroup, 'head', ['face', ...outfit.head]);
        this.upperRig.position.y = .44;
        this.arms = [this.armR, this.armL].map((arm, i) => {
            const side = i ? 1 : -1;
            arm.position.set(0, 0, 0); arm.rotation.set(0, 0, 0);
            const upper = new THREE.Group(), fore = new THREE.Group(), u = new THREE.Group(), f = new THREE.Group();
            u.scale.x = f.scale.x = side; upper.add(u); fore.add(f); arm.add(upper, fore);
            put(u, 'upper', [outfit.bare ? 'bare' : w, ...(outfit.pads && !outfit.bare ? ['pad'] : []), ...(outfit.bare ? [] : ['patch'])]);
            put(f, 'fore', [outfit.bare ? 'bare' : w, 'glove', ...(outfit.pads ? ['elbow'] : [])]);
            return { upper, fore, side, shoulder: new THREE.Vector3(side * (heavy ? .228 : .196), -.030, -.012), hand: new THREE.Vector3(), pole: new THREE.Vector3(side * .55, -1, -.15).normalize() };
        });
        this.shield = null;
        if (outfit.shield) {
            this.shield = put(new THREE.Group(), 'gun', ['shield']);
            this.shield.position.set(.17, -.26, .40); this.shield.rotation.set(-.05, .16, 0);
            this.upperRig.add(this.shield);
            this.shield.children.forEach(m => { if (m.material === this.kitMats.get('hard')) { m.material = m.material.clone(); m.material.color.setHex(outfit.shield).multiplyScalar(1.75); this.kitMats.bySlot.set('shield', m.material); } });
        }
        this.shape = outfit.body || null; if (this.shape) this.growShape(this.shape);
        this.aimAmt = 0; this.aimHold = 0; this.fallAmt = unit.dead || this.floored || this.rising ? 1 : 0;
        this.kit = true; this._weaponKey = null;
        this.rebuildWeapon(unit.weapon);
        const a = this.opacity; this.opacity = 1; this.setOpacity(a);
    }

    growShape(s) {
        const skin = this.kitMats.get('skin'), dark = this.kitMats.get('dark'), glow = hex => new THREE.MeshBasicMaterial({ color: hex, toneMapped: false, clippingPlanes: this.clipping || null });
        const add = (node, geometry, material, at, turn = null) => { const m = new THREE.Mesh(paint(geometry), material); m.position.fromArray(at); if (turn) m.rotation.fromArray(turn); node.add(m); return m; };
        this.body.scale.fromArray(s.size);
        if (s.head) this.headGroup.scale.fromArray(s.head);
        if (s.belly) { const flesh = skin.clone(), cloth = SOLDIER_KIT.textures.cloth; flesh.color.setHex(s.belly); if (cloth?.map) { flesh.map = cloth.map; flesh.normalMap = cloth.normal || null; } const m = add(this.torsoGroup, new THREE.SphereGeometry(.22, 20, 16), flesh, [0, .10, .075]); m.scale.set(1.06, 1.06, 1.02); for (const [x, y, z, r] of [[.12, .22, .20, .055], [-.10, .03, .25, .045], [.03, .27, .20, .04], [-.15, .16, .19, .04], [.10, .02, .24, .035]]) add(this.torsoGroup, new THREE.SphereGeometry(r, 10, 8), flesh, [x, y, z]); this.kitMats.bySlot.set('belly', flesh); }
        if (s.glow) for (const x of [-.034, .034]) add(this.headGroup, new THREE.SphereGeometry(.011, 8, 6), glow(s.glow), [x, .125, .118]);
        if (s.mouth) { const m = add(this.headGroup, new THREE.SphereGeometry(.05, 12, 10), dark, [0, .035, .085]); m.scale.set(.75, 1.35, .6); }
        if (s.jaw) { const m = add(this.headGroup, new THREE.SphereGeometry(.12, 16, 10, 0, Math.PI * 2, Math.PI * .45, Math.PI * .55), skin, [0, .06, .1]); m.scale.set(1.1, .9, 1.35); for (let i = 0; i < 9; i++) { const a = (i / 8 - .5) * 2.1; add(this.headGroup, new THREE.ConeGeometry(.011, .07, 5), this.kitMats.get('white'), [Math.sin(a) * .115, .075, .1 + Math.cos(a) * .135]); } }
        if (s.horns) for (const x of [-1, 1]) add(this.headGroup, new THREE.ConeGeometry(.045, .26, 8), this.kitMats.get('white'), [x * .12, .18, .1], [1.1, 0, -x * .5]);
        if (s.lamp) {
            const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, .2, .02), new THREE.Vector3(0, .62, .12), new THREE.Vector3(0, .34, .5));
            add(this.headGroup, new THREE.TubeGeometry(curve, 10, .013, 6), skin, [0, 0, 0]);
            this.lampMat = glow(s.lamp); add(this.headGroup, new THREE.SphereGeometry(.05, 12, 10), this.lampMat, [0, .32, .5]);
            const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), color: s.lamp, transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending, clippingPlanes: this.clipping || null })); halo.scale.setScalar(.9); halo.position.set(0, .32, .5); halo.raycast = () => {}; this.headGroup.add(halo); this.halo = halo;
        }
    }

    rebuildKitWeapon(weaponId) {
        for (const ch of [...this.weaponGroup.children]) if (ch !== this.muzzleNode) this.weaponGroup.remove(ch);
        dropParts(this, this.weaponGroup);
        const field = this.field = fieldWeapon(weaponId);
        if (field.parts) for (const part of field.parts) {
            const geometry = SOLDIER_KIT.guns.get(part);
            if (geometry) this.weaponGroup.add(new THREE.Mesh(geometry, this.kitMats.get(/magazine|grip|stock|scope/.test(part) ? 'dark' : 'gun')));
        }
        else if (!field.bare) this._put(this.weaponGroup, 'gun', [field.kit]);
        this.muzzleNode.position.fromArray(field.muzzle);
        this.tagMeshes(); const body = fuse(this, { key: `${this.unit.type}|${weaponId}` });
        this._materials = [...this.kitMats.bySlot.values(), ...(body ? [body.material] : [])];
    }

    poseKit(dt, { moving, climbing, vaultK, throwing, throwP, kick, dead }) {
        const rate = r => (dt > 0 ? 1 - Math.exp(-r * dt) : 1), L1 = .39, L2 = .365, ankleY = .085;
        if (kick > .05) this.aimHold = .55; else if (dt > 0) this.aimHold = Math.max(0, this.aimHold - dt);
        const raised = this.aimingActive || this.unit.overwatch || this.aimHold > 0;
        this.gunSwing += ((this.aimingActive && !this.shield ? this.gunSide : 1) - this.gunSwing) * rate(9);
        this.aimAmt += ((raised && !dead ? 1 : 0) - this.aimAmt) * rate(13);
        const aim = this.aimAmt, crouch = this.crouchAmt, f = this.field;

        const hipH = this.pelvis.position.y - .02 - ankleY;
        for (const leg of this.legs) {
            const s = leg.side, phase = this.stridePhase + (s > 0 ? 0 : Math.PI);
            let dz = s * (.075 + crouch * .55), lift = 0;
            if (moving) { dz = Math.sin(phase) * .30 - .02; lift = Math.max(0, Math.cos(phase)) * .17; }
            else if (climbing) { dz = .20; lift = .16 + Math.sin(this.clipTime * 9 + (s > 0 ? 0 : Math.PI)) * .15; }
            if (vaultK) { dz += vaultK * (s > 0 ? .28 : -.05); lift += vaultK * (s > 0 ? .34 : .16); }
            if (dead) { dz = s * .05; lift = s > 0 ? .06 : .01; }
            const h = Math.max(.12, hipH - lift), d = Math.min(Math.hypot(dz, h), L1 + L2 - .002);
            const alpha = Math.atan2(dz, h), beta = Math.acos(THREE.MathUtils.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
            const gamma = Math.acos(THREE.MathUtils.clamp((L2 * L2 + d * d - L1 * L1) / (2 * L2 * d), -1, 1));
            leg.hip.rotation.set(-(alpha + beta), 0, s * (.045 + crouch * .22));
            leg.knee.rotation.x = beta + gamma;
            leg.ankle.rotation.x = -(gamma - alpha) * .85 + (moving ? Math.max(0, -Math.sin(phase)) * .35 : 0);
            leg.ankle.rotation.z = -s * (.045 + crouch * .22);
        }

        const m = this.weaponMount, g = this.weaponGroup, mix = (a, b) => a + (b - a) * aim;
        g.position.set(0, 0, 0); g.rotation.set(0, 0, 0);
        if (f.melee) {
            const swing = Math.sin(Math.min(1, 1 - kick) * Math.PI) * (kick > 0 ? 1 : 0);
            if (f.twoHanded) { m.position.set(-.10, mix(-.22, -.08) + kick * .22, mix(.24, .30)); m.rotation.set(mix(-.95, -1.15) - kick * 1.0 + swing * 1.5, .45, 0); }
            else { m.position.set(-.27, mix(-.34, -.22) + kick * .20, mix(.16, .30)); m.rotation.set(mix(-.35, -.75) - kick * .9 + swing * 1.4, .18, 0); }
        } else if (f.pistol) {
            m.position.set(mix(-.10, -.05), mix(-.25, -.02), mix(.27, .43)); m.rotation.set(mix(.55, 0) - kick * .35, mix(.25, 0), 0);
        } else {
            m.position.set(mix(-.135, -.115), mix(-.225, -.105), mix(.185, .225) - kick * .035);
            m.rotation.set(mix(.50, 0) - kick * .09, mix(.62, .02), mix(-.18, 0));
        }
        const swap = 1 + (this.gunSwing - 1) * aim;
        if (!f.melee) { m.position.x *= swap; m.rotation.y *= swap; m.rotation.z *= swap; m.position.z += (1 - swap * swap) * .05; }
        if (throwing) { m.position.set(.06, -.30, .22); m.rotation.set(.6, .7, 0); }
        if (climbing) { m.position.set(-.02, -.16, -.27); m.rotation.set(1.2, .5, 0); }
        if (dead) { m.position.set(-.34, -.42, -.10); m.rotation.set(0, .5, 1.4); }
        if (this.shield) this.shield.visible = !climbing;
        m.updateMatrix();

        const [right, left] = this.arms;
        const cross = f.melee ? 0 : THREE.MathUtils.smoothstep((1 - swap) / 2, .15, .85);
        right.hand.fromArray(f.grip).applyMatrix4(m.matrix);
        if (this.shield && !climbing) left.hand.set(.17, -.24, .33);
        else if (f.support) {
            left.hand.fromArray(f.support).applyMatrix4(m.matrix);
            if (cross) { _tip.copy(right.hand); right.hand.lerp(left.hand, cross); left.hand.lerp(_tip, cross); }
        }
        else left.hand.set(.24, -.34 - crouch * .2, .20 + (moving ? Math.sin(this.stridePhase) * .12 : 0));
        if (throwing) {
            const k = THREE.MathUtils.smoothstep(throwP, .25, .7);
            right.hand.set(-.30 + k * .20, .24 + Math.sin(k * Math.PI) * .12 - k * .10, -.22 + k * .72);
        }
        if (climbing) for (const arm of this.arms) arm.hand.set(arm.side * .17, .22 + arm.side * Math.sin(this.clipTime * 9) * .16, .38);
        if (f.bare && !climbing) {
            const sway = Math.sin(this.clipTime * 1.7), stride = moving ? Math.sin(this.stridePhase) : 0, reach = Math.max(aim * .8, moving ? .55 : 0, kick);
            for (const arm of this.arms) arm.hand.set(arm.side * (.25 - reach * .08), -.46 + reach * .34 + arm.side * (sway * .02 + stride * .05) + kick * .18, .10 + reach * .36 - arm.side * stride * .09 + kick * .1);
        }
        if (dead) { right.hand.set(-.40, -.28, -.08); left.hand.set(.44, -.12, -.06); }
        for (const arm of this.arms) solveArm(arm.upper, arm.fore, arm.shoulder, arm.hand, arm.pole);
    }

    tagMeshes() {
        this.root.traverse(o => {
            o.userData.unitId = this.unit.id;
            if (o.isMesh && !o.userData.xray) {
                o.castShadow = true;
                o.receiveShadow = true;
            }
        });
    }

    rebuildWeapon(weaponId) {
        if (this._weaponKey === weaponId) return;
        this._weaponKey = weaponId;
        if (this.kit) return this.rebuildKitWeapon(weaponId);
        for (const ch of [...this.weaponGroup.children]) {
            if (ch !== this.muzzleNode) {
                this.weaponGroup.remove(ch);
                ch.geometry?.dispose?.();
            }
        }
        const w = WEAPONS[weaponId] || WEAPONS[this.unit.weapon] || {};
        if (w.kind === 'melee') {
            const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.36), this.mats.wood);
            handle.position.set(0, 0.04, 0.12);
            const blade = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.08, w.id === 'maul' ? 0.28 : 0.48), w.id === 'maul' ? this.mats.armor : this.mats.blade);
            blade.position.set(0, 0.06, 0.44);
            this.weaponGroup.add(handle, blade);
            this.muzzleNode.position.set(0, 0.06, 0.66);
        } else if (weaponId === 'handcannon') {
            const frame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.24), this.mats.gun);
            frame.position.set(0, 0.03, 0.08);
            const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.22), this.mats.blade);
            barrel.position.set(0, 0.05, 0.22);
            this.weaponGroup.add(frame, barrel);
            this.muzzleNode.position.set(0, 0.05, 0.34);
        } else if (weaponId === 'longrifle' || weaponId === 'shortbow') {
            const stock = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.09, 0.28), this.mats.wood);
            stock.position.set(0, 0.01, -0.02);
            const body = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.72), this.mats.gun);
            body.position.set(0, 0.03, 0.28);
            const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.22, 8).rotateX(Math.PI / 2), this.mats.trim);
            scope.position.set(0, 0.1, 0.14);
            this.weaponGroup.add(stock, body, scope);
            this.muzzleNode.position.set(0, 0.03, 0.66);
        } else if (weaponId === 'blunderbuss') {
            const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.26), this.mats.wood);
            stock.position.set(0, 0, -0.02);
            const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.46), this.mats.gun);
            barrel.position.set(0, 0.03, 0.22);
            this.weaponGroup.add(stock, barrel);
            this.muzzleNode.position.set(0, 0.03, 0.47);
        } else {

            const body = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.52), this.mats.gun);
            body.position.set(0, 0.02, 0.18);
            const grip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.12), this.mats.wood);
            grip.position.set(0, -0.04, 0.02);
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.22), this.mats.trim);
            rail.position.set(0, 0.08, 0.18);
            this.weaponGroup.add(body, grip, rail);
            this.muzzleNode.position.set(0, 0.03, 0.46);
        }
        this.tagMeshes();
    }

    play(clip, { restart = false } = {}) {
        if (clip && (clip !== this.clip || restart)) {
            this.clip = clip;
            this.clipTime = 0;
            this.animDur = clip === 'fire' ? 0.28 : clip === 'hit' ? 0.26 : clip === 'throw' ? 0.36 : clip === 'vault' ? 0.34 : 0;
            if (clip === 'fire') this.recoilKick = 1;
        }
    }

    setAimTarget(worldPoint) {
        if (!worldPoint) { this.aimWorld = null; return; }
        const y = worldPoint.h != null ? worldPoint.y : worldPoint.z;
        const h = worldPoint.h != null ? worldPoint.h : worldPoint.y;
        this.aimWorld = { x: worldPoint.x, y, h };
    }

    setCoverStance(coverLevel = 0, leanSide = null, aiming = false) {
        if (coverLevel && typeof coverLevel === 'object') {
            const c = coverLevel.cover;
            this.coverLevel = c === 'full' ? 2 : c === 'half' ? 1 : (Number(c) || 0);
            this.leanSide = coverLevel.lean || null;
            this.aimingActive = !!coverLevel.aiming;
            return;
        }
        this.coverLevel = coverLevel === 'full' ? 2 : coverLevel === 'half' ? 1 : (Number(coverLevel) || 0);
        this.leanSide = leanSide || null;
        this.aimingActive = !!aiming;
    }

    setOpacity(alpha = 1) {
        const a = Math.max(0.05, Math.min(1, alpha));
        if (Math.abs(a - this.opacity) < 0.02) return;
        this.opacity = a;
        const trans = a < 0.99;
        for (const m of this._materials) {
            m.transparent = trans;
            m.opacity = a;
            m.depthWrite = !trans;
            m.needsUpdate = true;
        }
    }

    pointGun(at) {
        if (!this.aimingActive || !at || this.unit.dead || this.floored || this.fallAmt > 0 || this.kit && this.aimAmt < 0.8) return;
        for (let i = 0; i < 3; i++) {
            this.root.updateMatrixWorld(true); this.muzzleNode.getWorldPosition(_tip); this.weaponGroup.getWorldQuaternion(_turn); _ahead.set(0, 0, 1).applyQuaternion(_turn);
            const dx = at.x - _tip.x, dy = (at.h ?? at.y) - _tip.y, dz = (at.h != null ? at.y : at.z) - _tip.z, flat = Math.hypot(dx, dz);
            if (dx * _ahead.x + dz * _ahead.z < 0.15) return;
            const yaw = wrap(Math.atan2(dx, dz) - Math.atan2(_ahead.x, _ahead.z)), pitch = Math.atan2(dy, flat) - Math.asin(THREE.MathUtils.clamp(_ahead.y, -1, 1));
            this.root.rotation.y += yaw * (1 - THREE.MathUtils.smoothstep(Math.abs(yaw), 0.35, 0.8));
            if (this.recoilKick < 0.02 || Math.abs(pitch) > 0.12) this.upperRig.rotation.x -= THREE.MathUtils.clamp(pitch, -0.4, 0.4);
        }
        this.root.updateMatrixWorld(true);
    }

    getMuzzleWorldPos() {
        const v = new THREE.Vector3();
        this.root.updateMatrixWorld(true);
        this.muzzleNode.getWorldPosition(v);
        return { x: v.x, y: v.z, h: v.y };
    }

    update(pos, dt = 0, facing = null) {
        this.rebuildWeapon(this.unit.weapon);
        if (dt > 0) this.clipTime += dt;
        const dead = !!this.unit.dead || this.clip === 'down', low = dead || !!this.floored;

        const dist = this.lastPos ? Math.hypot(pos.x - this.lastPos.x, pos.z - this.lastPos.z) : 0;
        if (dist > 1e-4) this.stridePhase += dist * 5.2;
        else if (this.clip === 'run' && dt > 0) this.stridePhase += dt * 11;
        this.lastPos = pos.clone();

        let fx = facing?.[0] ?? 0, fy = facing?.[1] ?? 1;
        if (this.aimingActive && this.aimWorld) {
            fx = this.aimWorld.x - pos.x;
            fy = this.aimWorld.y - pos.z;
        }
        if (Math.hypot(fx, fy) > 1e-4) {
            const targetYaw = Math.atan2(fx, fy);
            if (!this.yawInitialized || dt <= 0) {
                this.yaw = targetYaw;
                this.yawInitialized = true;
            } else {
                const dyaw = wrap(targetYaw - this.yaw);
                const yawRate = this.aimingActive ? 20 : 16;
                this.yaw = wrap(this.yaw + dyaw * (1 - Math.exp(-yawRate * dt)));
            }
        }
        this.root.rotation.y = this.yaw;

        if (this.kit && (low || this.fallAmt > 0 && dt > 0)) {
            this.fallAmt = low ? dt > 0 ? Math.min(1, this.fallAmt + dt / (dead ? .55 : .32)) : 1 : Math.max(0, this.fallAmt - dt / .6);
            const k = this.fallAmt, drop = k * k * (3 - 2 * k), buckle = Math.sin(k * Math.PI);
            this.body.rotation.x = -Math.PI / 2 * drop;
            this.body.position.y = .15 * drop;
            this.pelvis.position.y = this.pelvisBaseY - buckle * .30;
            this.torsoGroup.rotation.set(buckle * .35, 0, drop * .06);
            this.headGroup.rotation.set(-.15 * drop, .5 * drop, 0);
            this.upperRig.rotation.set(0, 0, 0);
            this.poseKit(dt, { vaultK: 0, throwP: 0, kick: 0, dead: true });
            return;
        }
        if (this.kit) this.fallAmt = 0;
        if (low) {
            this.body.rotation.x = -Math.PI / 2;
            this.body.position.y = 0.22;
            this.pelvis.position.y = this.pelvisBaseY;
            this.torsoGroup.rotation.set(0, 0, 0);
            this.upperRig.rotation.set(0, 0, 0);
            this.legL.rotation.set(0, 0, 0);
            this.legR.rotation.set(0, 0, 0);
            return;
        }
        this.body.rotation.x = 0;
        this.body.position.y = 0;

        let targetPitch = 0;
        if (this.aimingActive && this.aimWorld) {
            const shoulderY = pos.y + 1.35;
            const aimY = this.aimWorld.h ?? shoulderY;
            const flatDist = Math.max(0.25, Math.hypot(this.aimWorld.x - pos.x, this.aimWorld.y - pos.z));
            targetPitch = THREE.MathUtils.clamp(Math.atan2(aimY - shoulderY, flatDist), -0.95, 0.95);
        }
        if (dt > 0) this.aimPitch += (targetPitch - this.aimPitch) * (1 - Math.exp(-10 * dt));
        else this.aimPitch = targetPitch;

        const targetCrouch = this.clip === 'hunker' ? 0.26
            : this.clip === 'stacked' ? 0.14
            : (this.aimingActive ? 0.03 : (this.coverLevel >= 2 ? 0.22 : this.coverLevel >= 1 ? 0.16 : 0));
        const targetLean = this.aimingActive
            ? (this.leanSide === 'left' ? 0.16 : this.leanSide === 'right' ? -0.16 : -0.05)
            : 0;
        const lerpRate = dt > 0 ? (1 - Math.exp(-14 * dt)) : 1;
        this.crouchAmt += (targetCrouch - this.crouchAmt) * lerpRate;
        this.leanAmt += (targetLean - this.leanAmt) * lerpRate;

        if (dt > 0) this.recoilKick = Math.max(0, this.recoilKick - dt * 5.2);
        const kick = this.recoilKick;

        const moving = this.clip === 'run' || dist > 0.002;
        const climbing = this.clip === 'climb';
        const vaulting = this.clip === 'vault' && this.animDur > 0;
        const throwing = this.clip === 'throw' && this.animDur > 0;
        const vaultK = vaulting ? Math.sin(Math.min(1, this.clipTime / this.animDur) * Math.PI) : 0;
        const throwP = throwing ? Math.min(1, this.clipTime / this.animDur) : 0;
        const swing = climbing ? Math.sin(this.clipTime * 9) * 0.65 : moving ? Math.sin(this.stridePhase) * 0.58 : 0;
        const crouchBend = this.crouchAmt * 1.4;
        this.pelvis.position.y = this.pelvisBaseY - this.crouchAmt + vaultK * 0.14 + (moving ? Math.abs(Math.cos(this.stridePhase)) * 0.04 : Math.sin(this.clipTime * 2.2) * 0.012);
        if (this.kit) {
            const punch = this.clip === 'hit' && this.clipTime < this.animDur ? Math.sin((this.clipTime / this.animDur) * Math.PI) * .28 : 0;
            if (moving) this.pelvis.position.y -= .045;
            this.torsoGroup.rotation.set(crouchBend * .42 - punch + vaultK * .32 + (moving ? .16 : .03) + (throwing ? Math.sin(throwP * Math.PI) * .2 : 0),
                throwing ? Math.sin((throwP - .35) * Math.PI) * .4 : moving ? Math.sin(this.stridePhase) * .07 : 0, this.leanAmt);
            if (this.shape?.slouch) { this.torsoGroup.rotation.x += this.shape.slouch * (1 - vaultK); this.torsoGroup.rotation.z += Math.sin(this.clipTime * 1.3) * .04; }
            this.headGroup.rotation.set(-this.torsoGroup.rotation.x * .8 - this.aimPitch * .45 + .06 * this.aimAmt, 0, -this.aimAmt * .10 - this.leanAmt * .5);
            this.upperRig.rotation.x = -this.aimPitch * this.aimAmt - this.torsoGroup.rotation.x * this.aimAmt - kick * .04 + Math.sin(this.clipTime * 2.2) * .012;
            this.poseKit(dt, { moving, climbing, vaultK, throwing, throwP, kick, dead: false });
            if (this.animDur > 0 && this.clipTime >= this.animDur) { this.clip = this.unit.overwatch ? 'hunker' : 'idle'; this.animDur = 0; }
            return;
        }
        this.legL.rotation.x = (moving || climbing) ? swing : vaulting ? -vaultK * 0.75 : -crouchBend * 0.35;
        this.legR.rotation.x = (moving || climbing) ? -swing : vaulting ? vaultK * 0.45 : crouchBend * 0.35;

        const hitPunch = this.clip === 'hit' && this.clipTime < this.animDur ? Math.sin((this.clipTime / this.animDur) * Math.PI) * 0.28 : 0;
        this.torsoGroup.rotation.x = crouchBend * 0.55 - hitPunch + vaultK * 0.32 + (throwing ? Math.sin(throwP * Math.PI) * 0.22 : 0);
        this.torsoGroup.rotation.y = throwing ? Math.sin((throwP - 0.35) * Math.PI) * 0.32 : 0;
        this.torsoGroup.rotation.z = this.leanAmt;
        this.headGroup.rotation.x = -this.torsoGroup.rotation.x * 0.6 - this.aimPitch * 0.35;

        const readyRaise = (this.aimingActive || this.unit.overwatch || kick > 0.05) ? -0.18 : 0.12;
        this.upperRig.rotation.x = -this.aimPitch + readyRaise - kick * 0.14;
        this.armR.rotation.x = climbing ? -0.8 - Math.sin(this.clipTime * 9) * 0.5 : throwing ? (-1.1 + throwP * 1.9) : 0;
        this.armL.rotation.x = climbing ? -0.8 + Math.sin(this.clipTime * 9) * 0.5 : 0;
        this.weaponGroup.position.z = -kick * 0.08;
        this.weaponGroup.rotation.x = -kick * 0.18;

        if (this.animDur > 0 && this.clipTime >= this.animDur) {
            this.clip = this.unit.overwatch ? 'hunker' : 'idle';
            this.animDur = 0;
        }
    }

    dispose() {
        this.disposed = true; release(this); this.skinMaterial?.dispose();
        const geos = new Set();
        if (!this.kit) this.root.traverse(o => { if (o.geometry) geos.add(o.geometry); });
        for (const g of geos) g.dispose();
        for (const m of this._materials) m.dispose();
    }
}

export function createCharacterModel(unit, clipping) {
    const reg = getRegisteredCharacterModel(unit.art);
    if (typeof reg === 'function') return reg(unit, clipping);
    if (ENEMIES[unit.type]?.body === 'beast') return new HoundModel(unit, clipping);
    return new HumanoidModel(unit, clipping);
}
