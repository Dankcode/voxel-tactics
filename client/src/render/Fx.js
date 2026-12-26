import { plain } from '../ui/Words.js';
import * as THREE from 'three';
import { ELEMENT_COLORS } from '../../../shared/elements/Elements.js';
import { FxSprites } from './FxSprites.js';
import { SOLDIER_KIT } from '../units/SoldierKit.js';

const w2t = p => new THREE.Vector3(p.x, p.h, p.y);
export const TRACER_SPEED = 310, TRACER_LENGTH = 5.2, BURST_GAP = 0.055;
const R = (a = 1, b = 0) => b + Math.random() * (a - b), sign = () => (Math.random() < .5 ? -1 : 1);

function tracerMaterial(color, opacity, hot) {
    return new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity }, uHot: { value: hot } },
        vertexShader: `varying float vL; varying float vF;
            void main() { vL = position.y + 0.5; vec3 p = position; p.xz *= mix(0.12, 1.0, pow(vL, 1.6));
            vec4 mv = modelViewMatrix * vec4(p, 1.0); vec3 n = normalize(mat3(modelViewMatrix) * vec3(normal.x, 0.0, normal.z));
            vF = abs(dot(n, normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform vec3 uColor; uniform float uOpacity; uniform float uHot; varying float vL; varying float vF;
            void main() { float body = pow(vL, 2.2) * pow(vF, 1.7); float nose = smoothstep(0.80, 1.0, vL);
            vec3 c = mix(uColor, vec3(1.0, 0.95, 0.86), clamp(uHot + nose * 0.6, 0.0, 1.0));
            gl_FragColor = vec4(c * body * uOpacity * (1.0 + nose), 1.0);
            #include <colorspace_fragment>
            }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, toneMapped: false
    });
}

function shockMaterial() {
    return new THREE.ShaderMaterial({
        uniforms: { uK: { value: 0 }, uColor: { value: new THREE.Color(0xf2efe6) } },
        vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vY = position.y; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float uK; uniform vec3 uColor; varying vec3 vN; varying vec3 vV; varying float vY;
            void main() { float f = 1.0 - abs(dot(vN, vV)); float limb = pow(f, 5.0) * (1.0 - smoothstep(0.93, 1.0, f) * 0.6); float a = limb * (1.0 - uK) * (1.0 - uK) * 0.2 * smoothstep(-0.05, 0.12, vY);
            gl_FragColor = vec4(uColor, a);
            #include <colorspace_fragment>
            }`,
        transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false
    });
}
function groundRingMaterial(light) {
    return new THREE.ShaderMaterial({
        uniforms: { uK: { value: 0 }, uSeed: { value: Math.random() * 40 }, uColor: { value: new THREE.Color(0xa89c88) }, uLight: light },
        vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uK; uniform float uSeed; uniform vec3 uColor; uniform vec3 uLight; varying vec2 vP;
            float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
            float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
            void main() { float r = length(vP); vec2 d = vP / max(r, 1e-3);
            float puff = n(d * 5.0 + uSeed + r * 1.5) * 0.55 + n(d * 11.0 - uSeed + r * 3.0) * 0.3 + n(vP * 14.0 + uSeed) * 0.15;
            float front = 0.80 + puff * 0.2, band = smoothstep(front - 0.42 - uK * 0.3, front - 0.05, r) * (1.0 - smoothstep(front - 0.05, front, r));
            float a = band * smoothstep(0.18 + uK * 0.45, 0.75, puff) * (1.0 - uK) * (1.0 - uK) * 0.9;
            gl_FragColor = vec4(uColor * uLight * (0.55 + puff * 0.7), a);
            #include <colorspace_fragment>
            }`,
        transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false
    });
}

export class Fx {
    constructor(scene, floatRoot) {
        this.scene = scene; this.floatRoot = floatRoot;
        this.items = [];
        this.group = new THREE.Group(); scene.scene.add(this.group);
        this.fireGroup = new THREE.Group(); this.group.add(this.fireGroup);
        this.fireMat = new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.75, depthWrite: false, clippingPlanes: scene.clipping });
        this.smokeMat = new THREE.MeshBasicMaterial({ color: 0x9aa0a6, transparent: true, opacity: 0.35, depthWrite: false, clippingPlanes: scene.clipping });
        this.fireGeo = new THREE.ConeGeometry(0.3, 0.8, 6);
        this.tracerGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 10, true);
        this.sparkGeo = new THREE.BoxGeometry(0.03, 0.03, 0.12);

        const makeShard = pts => {
            const sh = new THREE.Shape(), n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
            const m0 = mid(pts[n - 1], pts[0]);
            sh.moveTo(m0[0], m0[1]);
            for (let i = 0; i < n; i++) { const m = mid(pts[i], pts[(i + 1) % n]); sh.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]); }
            const g = new THREE.ShapeGeometry(sh, 4);
            g.center();
            return g;
        };

        const pebble = (rx, ry, k, seed) => Array.from({ length: k }, (_, i) => {
            const a = (i / k) * Math.PI * 2, w = 1 + 0.22 * Math.sin(a * 2 + seed) + 0.12 * Math.cos(a * 3 + seed * 1.7);
            return [Math.cos(a) * rx * w, Math.sin(a) * ry * w];
        });
        this.shardGeos = [
            makeShard(pebble(0.14, 0.09, 7, 0.3)),
            makeShard(pebble(0.12, 0.11, 6, 1.9)),
            makeShard(pebble(0.15, 0.07, 7, 3.1)),
            makeShard(pebble(0.11, 0.1, 6, 4.4))
        ];
        this.debrisGeo = this.shardGeos[0];
        this.dustGeo = new THREE.CircleGeometry(0.34, 8);
        this.smokeGeo = new THREE.SphereGeometry(0.55, 8, 6);
        this.explosionCoreGeo = new THREE.SphereGeometry(1, 10, 8);
        this.explosionRingGeo = new THREE.RingGeometry(0.02, 1, 40, 1);
        this.shockGeo = new THREE.SphereGeometry(1, 32, 16);
        this.flashGeo = new THREE.SphereGeometry(1, 8, 6);
        this.calloutRingGeo = new THREE.RingGeometry(0.42, 0.56, 24);
        this.defeatRingGeo = new THREE.RingGeometry(0.32, 0.43, 24);
        this.bombBodyGeo = new THREE.CylinderGeometry(0.16, 0.12, 0.9, 8);
        this.bombNoseGeo = new THREE.ConeGeometry(0.16, 0.3, 8);
        this.bombFinGeo = new THREE.BoxGeometry(0.5, 0.18, 0.04);
        this.sharedGeos = new Set([
            this.fireGeo, this.tracerGeo, this.sparkGeo, ...this.shardGeos, this.dustGeo, this.smokeGeo,
            this.explosionCoreGeo, this.explosionRingGeo, this.shockGeo, this.flashGeo, this.calloutRingGeo, this.defeatRingGeo,
            this.bombBodyGeo, this.bombNoseGeo, this.bombFinGeo
        ]);

        const lightParent = scene?.scene || this.group;
        this.lightPool = Array.from({ length: 3 }, () => {
            const l = new THREE.PointLight(0xffffff, 0, 1, 2);
            l.castShadow = false;
            lightParent.add(l);
            return { light: l, busy: false, seq: 0 };
        });
        this._lightSeq = 0;
        this.sprites = new FxSprites(scene);
        this.fireCells = []; this.fireClock = 0;
        this.floats = [];
    }
    acquireLight(color, intensity, distance, pos) {
        let slot = this.lightPool.find(s => !s.busy);
        if (!slot) slot = this.lightPool.reduce((a, b) => (a.seq < b.seq ? a : b));
        slot.busy = true;
        slot.owner = null;
        slot.seq = ++this._lightSeq;
        slot.light.color.set(color);
        slot.light.intensity = intensity;
        slot.light.distance = distance;
        if (pos) slot.light.position.copy(pos);
        return slot;
    }
    releaseLight(slot) {
        if (!slot) return;
        slot.busy = false;
        slot.light.intensity = 0;
    }

    tracer(from, to, color = 0xfff0b0, { speed = TRACER_SPEED, length = TRACER_LENGTH, delay = 0, light = false, onArrive = null, arc = null } = {}) {
        const a = w2t(from), b = w2t(to); if (delay) setTimeout(() => this.onTracer?.(a, b), delay * 1000); else this.onTracer?.(a, b);
        const pts = Array.isArray(arc) && arc.length >= 2 ? arc.map(w2t) : [a, b];
        const cum = [0];
        for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i - 1].distanceTo(pts[i]));
        const dist = cum[cum.length - 1] || a.distanceTo(b);
        const obj = new THREE.Group();
        const core = new THREE.Mesh(this.tracerGeo, tracerMaterial(color, 1.7, 0.75));
        const halo = new THREE.Mesh(this.tracerGeo, tracerMaterial(color, 0.6, 0));
        core.scale.set(0.016, 1, 0.016); halo.scale.set(0.062, 1, 0.062);
        obj.add(halo, core);
        const lightSlot = light ? this.acquireLight(color, 3.2, 4.5, a) : null;
        obj.visible = false;
        obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pts[1].clone().sub(pts[0]).normalize());
        this.group.add(obj);
        const it = { obj, kind: 'tracer', a, b, pts, cum, dist, speed, length, wait: delay, head: 0, onArrive, arrived: false, life: 1, max: 1, lightSlot };
        this.items.push(it);
        if (dist > 2.5) {
            const n = Math.min(7, Math.ceil(dist / 3));
            for (let i = 0; i < n; i++) this.sprites.emit('smoke', { pos: a.clone().lerp(b, (i + R()) / n), size: .16, grow: 1.6, life: .5, frame: R(8) | 0, opacity: .10, rot: R(6.3), delay: delay + dist * i / n / speed, vel: [0, .25, 0], fadeIn: .1 });
        }
        return it;
    }

    impact(at, family = 'stone') {
        this.impactBurst(w2t(at), family);
        const col = family === 'metal' ? 0xffd27a : family === 'unit' ? 0xdb6254 : family === 'wood' ? 0xc49b6c : 0xc4beb4;
        const p = w2t(at);
        const n = family === 'metal' ? 4 : 3;
        for (let i = 0; i < n; i++) {
            const v = new THREE.Vector3(Math.cos(i * 2.4) * 2.2, 1.4 + (i % 2), Math.sin(i * 2.4) * 2.2);
            const s = new THREE.Mesh(this.sparkGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
            s.scale.setScalar(family === 'unit' ? 1.8 : 1.4);
            s.position.copy(p); this.group.add(s);
            this.items.push({ obj: s, life: 0.22, max: 0.22, kind: 'spark', v });
        }
    }

    impactBurst(p, family) {
        const S = this.sprites, metal = family === 'metal', unit = family === 'unit', wood = family === 'wood' || family === 'plant', glass = family === 'glass' || family === 'ice';
        if (unit) {
            S.emit('smoke', { pos: p, size: .22, grow: 1.5, life: .34, color: 0x7d1712, opacity: .75, frame: R(6) | 0, frames: 6, rot: R(6.3), intensity: .8 });
            for (let i = 0; i < 5; i++) S.emit('spark', { pos: p, size: .07, height: .022, life: R(.4, .2), color: 0x8f1a14, opacity: .9, cover: 1, intensity: .7, vel: [R(1.6, -1.6), R(1.8, .4), R(1.6, -1.6)], gravity: 9, mode: 1 });
            return;
        }
        if (!metal) S.emit('dust', { pos: p.clone().add(new THREE.Vector3(0, .24, 0)), size: .75, height: .75, life: .7, frames: 15, color: wood ? 0xb58d62 : glass ? 0xdfeef2 : 0xd2c8b8, opacity: .8, rot: R(.7, -.7), grow: .25 });
        else {
            S.emit('muzzle', { pos: p, size: .34, life: .07, frame: 2 + (R(2) | 0), rot: R(6.3), color: 0xffd9a0, intensity: 2.2, cover: .1 });
            S.emit('smoke', { pos: p, size: .16, grow: 1.6, life: .5, color: 0x9a9a98, opacity: .35, frame: 4, frames: 6, rot: R(6.3), vel: [0, .4, 0] });
        }
        for (let i = 0, n = metal ? 9 : 5; i < n; i++) {
            const a = R(6.283), v = R(metal ? 5.5 : 3, 1.2);
            S.emit('spark', { pos: p, size: metal ? R(.22, .1) : .055, height: metal ? .011 : .026, life: R(metal ? .45 : .5, .18), color: metal ? 0xffb760 : wood ? 0x8d6338 : glass ? 0xe6f6fb : 0x8f877b, intensity: metal ? 2.4 : .8, cover: metal ? .1 : 1, vel: [Math.cos(a) * v, R(3.4, .6), Math.sin(a) * v], gravity: 9.5, mode: 1 });
        }
    }

    debris(at, material, blastOrigin = null) {
        let activeDebris = 0, activeDust = 0;
        for (const it of this.items) {
            if (it.kind === 'debris') activeDebris++;
            else if (it.kind === 'dust') activeDust++;
        }
        const p = at?.isVector3 ? at.clone() : w2t(at);
        const color = new THREE.Color(material?.color ?? 0xb8b0a4);
        const o = blastOrigin ? (blastOrigin.isVector3 ? blastOrigin : w2t(blastOrigin)) : null;
        const radial = o ? p.clone().sub(o) : null;
        const dist = radial ? radial.length() : 0;
        const hasDir = radial && Math.hypot(radial.x, radial.z) > 0.05;
        const baseAng = hasDir ? Math.atan2(radial.z, radial.x) : ((p.x * 0.73 + p.z * 1.19) % (Math.PI * 2));
        const floorY = Math.max(1.03, Math.floor(o ? Math.min(p.y, o.y) : p.y) + 0.035);
        if (activeDebris < 72) {
            const count = o ? 4 : 3;
            for (let i = 0; i < count; i++) {
                const spread = o ? (i - (count - 1) / 2) * 0.32 + (((Math.floor(p.x * 7 + p.z * 13 + i * 5) % 9) - 4) * 0.04) : i * 2.1;
                const ang = baseAng + spread;
                const spd = o ? (3.8 + 5.0 / (1 + dist * 0.45) + (i % 2) * 1.15) : (1.5 + i * 0.35);
                const vy = o ? (1.25 + (i % 3) * 0.55 + Math.max(0, radial.y) * 0.5) : (1.6 + (i % 2) * 0.45);
                const v = new THREE.Vector3(Math.cos(ang) * spd, vy, Math.sin(ang) * spd);
                const shardColor = color.clone().offsetHSL(0, 0, ((i % 3) - 1) * 0.06);
                const geo = this.shardGeos[(Math.abs(Math.floor(p.x + p.z + i)) + i) % this.shardGeos.length];
                const chip = new THREE.Mesh(
                    geo,
                    new THREE.MeshLambertMaterial({ color: shardColor, transparent: true, opacity: 0.98, side: THREE.DoubleSide, clippingPlanes: this.scene.clipping })
                );
                chip.scale.set(0.85 + (i % 3) * 0.28, 0.8 + ((i + 1) % 2) * 0.35, 1);
                chip.position.copy(p);
                chip.rotation.set((i % 2) * 0.8 - 0.4, ang + Math.PI / 2, i * 0.9);
                chip.userData.is2DShard = true;
                this.group.add(chip);
                this.items.push({
                    obj: chip,
                    life: 1.05 + i * 0.08,
                    max: 1.05 + i * 0.08,
                    kind: 'debris',
                    v,
                    yaw: ang,
                    floorY,
                    settled: false,
                    rotVel: new THREE.Vector3((i % 2 ? 1 : -1) * 9, (i === 1 ? -7 : 8), (i % 3 - 1) * 10)
                });
            }
        }
        if (activeDust < 14) {
            const dustColor = color.clone().lerp(new THREE.Color(0xd8d2c4), 0.45);
            const dust = new THREE.Mesh(this.dustGeo, new THREE.MeshBasicMaterial({ color: dustColor, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false, clippingPlanes: this.scene.clipping }));
            dust.position.copy(p); dust.scale.setScalar(0.35);
            dust.visible = typeof document === 'undefined';
            for (let i = 0; i < 2; i++) this.sprites.emit(i ? 'smoke' : 'dust', { pos: p.clone().add(new THREE.Vector3(R(.3, -.3), R(.3), R(.3, -.3))), size: R(1.5, 1), grow: .9, life: R(1.7, 1.1), frames: i ? 9 : 15, frame: i ? 4 : 0, color: dustColor.getHex(), opacity: .55, rot: R(.6, -.6), vel: [R(.5, -.5), R(.7, .2), R(.5, -.5)] });
            if (this.scene?.camera) dust.quaternion.copy(this.scene.camera.quaternion);
            this.group.add(dust);
            this.items.push({ obj: dust, life: 0.75, max: 0.75, kind: 'dust', grow: 1.7 });
        }
    }
    bolt(at, color = 0xbfe3ff) {
        const p = w2t(at), group = new THREE.Group(), pts = []; let x = p.x + 2.5, z = p.z - 1.5;
        for (let i = 0; i <= 12; i++) { const k = i / 12; pts.push(new THREE.Vector3(x + (p.x - x) * k + Math.sin(i * 12.9 + p.x) * 0.55 * (1 - k), p.y + 18 * (1 - k), z + (p.z - z) * k + Math.cos(i * 7.3 + p.z) * 0.55 * (1 - k))); }
        const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
        for (let i = 0; i < 12; i++) { const a = pts[i], b = pts[i + 1], L = a.distanceTo(b), seg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, L, 5), mat); seg.position.copy(a).lerp(b, 0.5); seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); group.add(seg); }
        this.group.add(group); this.items.push({ obj: group, life: 0.32, max: 0.32, kind: 'bolt', mat });
        const slot = this.acquireLight(color, 60, 22, p.clone().add(new THREE.Vector3(0, 2, 0))); this.items.push({ obj: new THREE.Group(), life: 0.4, max: 0.4, kind: 'glare', slot, power: 60 });
        this.flash({ ...at, h: at.h + 0.3 }, color, 1.3, 0.22); this.impact(at, 'metal'); this.scene.shake = Math.max(this.scene.shake || 0, 0.4);
    }
    move(obj, step, life) { this.group.add(obj); return new Promise(resolve => this.items.push({ obj, kind: 'path', step, life, max: life, resolve })); }
    cloud(at, size = 1.6, color = 0xb9b0a2) {
        for (let i = 0; i < 4; i++) {
            const a = i * 1.6 + at.x;
            this.sprites.emit(i % 2 ? 'smoke' : 'dust', { pos: new THREE.Vector3(at.x + Math.cos(a) * size * 0.35, at.h + 0.2 + i * 0.12, at.y + Math.sin(a) * size * 0.35), vel: [Math.cos(a) * 0.5, 0.35 + i * 0.12, Math.sin(a) * 0.5], size: size * R(1.1, 0.8), grow: 0.9, life: R(1.9, 1.4), frames: i % 2 ? 9 : 15, frame: i % 2 ? 4 : 0, color, opacity: 0.8, rot: R(6.28), spin: R(0.3, -0.3) });
        }
    }
    defeat(at, drone = false) {
        const color = drone ? 0x80d8ff : 0xff6b5f;
        const ring = new THREE.Mesh(this.defeatRingGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
        ring.rotation.x = -Math.PI / 2; ring.position.copy(at).add(new THREE.Vector3(0, 0.08, 0)); this.group.add(ring);
        this.items.push({ obj: ring, life: 0.5, max: 0.5, kind: 'fade', grow: 2.2 });
        const p = at.clone().add(new THREE.Vector3(0, 0.9, 0));
        if (drone) { this.sprites.emit('blast', { pos: p, size: 1.1, life: .8, frames: 32, rot: R(6.3), intensity: 1.5 }); this.sprites.emit('smoke', { pos: p, size: .7, grow: 1.4, life: 1.6, frame: 4, frames: 10, color: 0x4a4a4a, opacity: .7, vel: [0, .9, 0] }); }
        else this.sprites.emit('dust', { pos: at.clone().add(new THREE.Vector3(0, .3, 0)), size: 1.5, height: .8, life: .9, delay: .42, frames: 15, color: 0xb5ab9b, opacity: .5 });
        for (let i = 0; i < 6; i++) {
            const a = i * Math.PI / 3, v = new THREE.Vector3(Math.cos(a) * 2.2, 1.2 + (i % 2) * 0.8, Math.sin(a) * 2.2);
            const spark = new THREE.Mesh(this.sparkGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
            spark.position.copy(p); this.group.add(spark);
            this.items.push({ obj: spark, life: 0.5, max: 0.5, kind: 'spark', v });
        }
    }
    calloutRing(at, color = 0xff5a4a, life = 0.42, radius = 1) {
        const r = Math.max(1, Number(radius) || 1);
        const wide = r > 1.5;
        const baseOpacity = wide ? 0.55 : 0.9;
        const baseScale = wide ? r * 0.78 : 0;
        const grow = wide ? r * 0.55 : 1.9;
        const ring = new THREE.Mesh(
            this.calloutRingGeo,
            new THREE.MeshBasicMaterial({ color, transparent: true, opacity: baseOpacity, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.renderOrder = 25;
        ring.position.copy(at?.isVector3 ? at : w2t(at)).add(new THREE.Vector3(0, 0.08, 0));
        if (baseScale) ring.scale.setScalar(baseScale);
        this.group.add(ring);
        this.items.push({ obj: ring, life, max: life, kind: 'fade', grow, baseScale, baseOpacity });
        return ring;
    }
    shotLine(from, to, color = 0xff6a4a, life = 0.28) {
        const line = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([w2t(from), w2t(to)]),
            new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false })
        );
        line.renderOrder = 22;
        this.group.add(line);
        this.items.push({ obj: line, life, max: life, kind: 'fade', grow: 0, baseOpacity: 0.55 });
        return line;
    }
    flash(at, color = 0xffe08a, size = 0.35, life = 0.12, toward = null) {
        const p = w2t(at), S = this.sprites;
        const m = new THREE.Mesh(this.flashGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
        m.scale.setScalar(size * .12);
        m.position.copy(p); this.group.add(m);
        this.items.push({ obj: m, life, max: life, kind: 'fade', grow: 0 });
        const hot = new THREE.Color(color).lerp(new THREE.Color(0xffd7a0), .6).getHex();
        if (toward) {
            const d = w2t(toward).sub(p).normalize(), L = size * 2.6;
            S.emit('muzzle', { pos: p.clone().addScaledVector(d, L * .46), size: L, height: L * .62, life: Math.max(.06, life * .7), frame: R(2) | 0, vel: [d.x * .01, d.y * .01, d.z * .01], mode: 1, color: hot, intensity: 2.6, cover: .15 });
            for (let i = 0; i < 4; i++) S.emit('spark', { pos: p, size: .14, height: .012, life: R(.22, .1), color: 0xffb35c, intensity: 4, cover: .1, vel: [d.x * R(9, 4) + R(1.4, -1.4), d.y * 6 + R(1.6, -.6), d.z * R(9, 4) + R(1.4, -1.4)], gravity: 6, mode: 1 });
            for (let i = 0; i < 2; i++) S.emit('smoke', { pos: p.clone().addScaledVector(d, .2 + i * .25), size: .22, grow: 2.2, life: R(.95, .6), color: 0xb9b6b0, opacity: .28, frame: R(6) | 0, frames: 7, rot: R(6.3), vel: [d.x * 1.3, .35, d.z * 1.3], delay: .02, fadeIn: .12 });
        }
        S.emit('muzzle', { pos: p, size: size * 1.7, life: Math.max(.05, life * .55), frame: 2 + (R(2) | 0), rot: R(6.3), color: hot, intensity: 1.9, cover: .1 });
    }

    explosion(at, radius, element) {
        const color = new THREE.Color(ELEMENT_COLORS[element] || '#ffb347'), obj = new THREE.Group(), S = this.sprites;
        const wet = element === 'hydro', cold = element === 'cryo', stun = element === 'anemo', fuel = element === 'pyro', heavy = radius >= 3.4 && !wet && !cold && !stun;
        const fiery = !wet && !cold && !stun, r = Math.max(.6, radius), c = w2t(at);
        const core = new THREE.Mesh(this.explosionCoreGeo, new THREE.MeshBasicMaterial({ color: fiery || stun ? 0xfff4dd : color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
        const shockwave = new THREE.Mesh(this.explosionRingGeo, groundRingMaterial(S.light));
        if (wet || cold) shockwave.material.uniforms.uColor.value.set(wet ? 0x9fc4d4 : 0xe2f3fa);
        shockwave.rotation.set(-Math.PI / 2, 0, R(6.3));
        const front = new THREE.Mesh(this.shockGeo, shockMaterial());
        obj.add(core, shockwave, front); obj.position.copy(c); this.group.add(obj);
        shockwave.position.y = Math.min(0, Math.floor(c.y + .02) + .07 - c.y);
        core.visible = shockwave.visible = front.visible = false;
        const intensity = (wet || cold ? 9 : 26) + r * 5;
        const lightSlot = this.acquireLight(fiery ? 0xffa458 : stun ? 0xffffff : color, intensity, r * 4.5, obj.position);
        this.items.push({ obj, core, shockwave, front, light: lightSlot.light, lightSlot, life: 0.85, max: 0.85, kind: 'explosion', radius: r, intensity, fiery });
        this.scene.shake = Math.max(this.scene.shake, 0.25 + r * 0.08);

        const up = (x, y, z) => c.clone().add(new THREE.Vector3(x, y, z));
        if (fiery || stun) {
            S.emit('spark', { pos: up(0, .3, 0), size: r * (stun ? 5 : 3.6), life: .12, color: stun ? 0xffffff : 0xffd2a0, intensity: stun ? 3 : 1.5, cover: .05 });
            S.emit('muzzle', { pos: up(0, .25, 0), size: r * (stun ? 1.5 : 1.15), life: .1, frame: 2, rot: R(6.3), color: 0xfff0d8, intensity: 3, cover: .15 });
        }
        if (heavy) {
            S.emit('blastBig', { pos: up(0, -.3, 0), size: r * 2.0 * sign(), height: r * 2.2, life: 2.1, frames: 35, intensity: 1.7, grow: .12, mode: 2 });
            for (let i = 0; i < 3; i++) S.emit('blast', { pos: up(Math.cos(i * 2.1) * r * .42, r * .22, Math.sin(i * 2.1) * r * .42), size: r * R(1.5, 1.1), life: R(1.6, 1.2), frames: 35, rot: R(6.3), intensity: 1.7, delay: .05 });
        } else if (fiery) {
            const big = fuel ? 2.05 : 1.7;
            S.emit('blast', { pos: up(0, r * .32, 0), size: r * big * sign(), height: r * big, life: fuel ? 1.45 : 1.15, frames: 35, rot: R(.8, -.8), intensity: fuel ? 2.1 : 1.6, grow: .1 });
            if (fuel) for (let i = 0; i < 4; i++) { const a = i * 1.57 + R(); S.emit('blast', { pos: up(Math.cos(a) * r * .42, .15, Math.sin(a) * r * .42), size: r * .95, life: R(1.3, .9), frames: 33, rot: R(6.3), intensity: 1.9, delay: R(.12, .03) }); }
        } else if (wet) {
            for (let i = 0; i < 5; i++) { const a = i * 1.256 + R(); S.emit('dust', { pos: up(Math.cos(a) * r * .25, r * .3, Math.sin(a) * r * .25), size: r * R(1.5, 1), height: r * R(1.5, 1.1), life: R(1.1, .8), frames: 15, color: 0xb4cfdb, opacity: .85, intensity: .85, rot: R(.5, -.5) }); }
        } else if (cold || stun) {
            for (let i = 0; i < (cold ? 7 : 4); i++) { const a = i * .9 + R(); S.emit('smoke', { pos: up(Math.cos(a) * r * .3, .3 + R(.4), Math.sin(a) * r * .3), size: r * .9, grow: .8, life: R(1.9, 1.1), frame: 2, frames: 12, color: cold ? 0xc3dce8 : 0xd8d8d2, opacity: cold ? .62 : .5, intensity: .85, rot: R(6.3), vel: [Math.cos(a) * r * .8, .4, Math.sin(a) * r * .8] }); }
        }
        for (let i = 0, n = Math.round((fiery ? 14 : 12) + r * 5); i < n; i++) {
            const a = R(6.283), v = R(4.5, 1.4) * (1.4 + r * .75), hot = fiery || stun;
            S.emit('spark', { pos: up(0, .15, 0), size: hot ? R(.42, .16) : .12, height: hot ? R(.030, .014) : .035, life: R(hot ? .9 : .75, .3), color: hot ? (i % 3 ? 0xffa04a : 0xffe0a8) : wet ? 0xd8edf5 : 0xf2fbff, intensity: hot ? 4.5 : 1.2, cover: hot ? .08 : .8, vel: [Math.cos(a) * v, R(1.1, .12) * v, Math.sin(a) * v], gravity: 10, mode: 1 });
        }
        if (fiery) {
            const n = Math.round(6 + r * 2);
            for (let i = 0; i < n; i++) { const a = i / n * 6.283 + R(.4); S.emit('smoke', { pos: up(Math.cos(a) * r * .35, .12, Math.sin(a) * r * .35), size: r * R(.6, .4), grow: 1.1, life: R(1.7, 1), frame: 3, frames: 11, color: fuel ? 0x8f8374 : 0xb5a893, opacity: .5, rot: R(6.3), vel: [Math.cos(a) * r * 1.9, .25, Math.sin(a) * r * 1.9], delay: .04, fadeIn: .06 }); }
            for (let i = 0; i < 5; i++) S.emit('smoke', { pos: up(R(r * .4, -r * .4), r * .35 + R(r * .4), R(r * .4, -r * .4)), size: r * R(1.1, .75), grow: .9, life: R(3.6, 2.4), frame: 4, frames: 11, color: fuel || heavy ? 0x5c5751 : 0x8e877c, opacity: .5, rot: R(6.3), spin: R(.25, -.25), vel: [R(.4, -.4), R(1.5, .7), R(.4, -.4)], delay: .28 + i * .07, fadeIn: .22 });
        }
    }
    burst(at, radius, item) {
        const look = { tar_jug: [0x2b2622, .85, .12], spore_puff: [0x9db35a, .62, .5], vortex_jar: [0xb9a6e6, .5, .35], flashbang: [0xffffff, .8, .5], noise_maker: [0xd9c27a, .25, .2] }[item] || [0xcfd6d8, .5, .4], c = w2t(at), S = this.sprites, r = Math.max(.6, radius);
        for (let i = 0; i < 12; i++) {
            const a = i * .5236 + R(.4), d = r * (i % 3 ? .7 : .3), inward = item === 'vortex_jar' ? -1.4 : .5;
            S.emit('smoke', { pos: c.clone().add(new THREE.Vector3(Math.cos(a) * d, .15 + R(look[2]), Math.sin(a) * d)), size: r * R(.75, .5), grow: item === 'vortex_jar' ? -.5 : .5, life: R(1.7, 1), frame: 3, frames: 12, color: look[0], opacity: look[1], rot: R(6.3), vel: [Math.cos(a) * inward, .2, Math.sin(a) * inward] });
        }
        this.calloutRing(at, look[0], .6, r);
    }
    float(pos, text, color = '#fff', size = 14) {
        const label = plain(text).trim();
        if (!label || !this.floatRoot) return;
        const pxSize = Math.max(10, Math.min(16, Math.round((Number(size) || 14) * 0.78)));
        const spawnPos = pos.clone().add(new THREE.Vector3(0, 2.2, 0));
        const nearby = this.floats.filter(f => f.t < 0.55 && f.pos.distanceTo(spawnPos) < 1.5).length;
        spawnPos.y += nearby * 0.46;
        const el = document.createElement('div');
        el.className = 'float'; el.textContent = label; el.style.color = color; el.style.fontSize = `${pxSize}px`; el.style.visibility = 'hidden';
        this.floatRoot.appendChild(el);
        this.floats.push({ el, pos: spawnPos, t: 0 });
    }

    clearFloats() {
        for (const f of this.floats) f.el.remove();
        this.floats = [];
    }

    syncField(field) {
        const fire = [], smoke = [], cells = [];
        const hash = (x, y, z, i) => { const v = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + i * 4.581) * 43758.5453; return v - Math.floor(v); };
        const burn = (k, scale) => {
            const [x, y, z] = k.split(',').map(Number);
            for (let i = 0; i < (scale > .8 ? 4 : 2); i++) {
                const h = n => hash(x, y, z, i * 7 + n), s = scale * (.72 + h(1) * .6);
                fire.push({ pos: new THREE.Vector3(x + .5 + (h(2) - .5) * .62, z + .97, y + .5 + (h(3) - .5) * .62), size: s * (1.25 + h(8) * .9) * (h(4) < .5 ? -1 : 1), height: s * (1.05 + h(9) * .9), life: 0, frame: h(5) * 36, frames: 17 + h(6) * 8, mode: 2, intensity: 1.45, cover: .3 });
            }
            cells.push([x, y, z, scale]);
        };
        let n = 0;
        for (const k of field.fires.keys()) { if (n++ > 150) break; burn(k, 1); }
        for (const [k, s] of field.surfaces) { if (s.effect === 'burning' && n++ <= 190) burn(k, .6); }
        let m = 0;
        for (const k of field.smoke.keys()) {
            if (m++ > 260) break;
            const [x, y, z] = k.split(',').map(Number);
            for (let i = 0; i < 2; i++) { const h = q => hash(x, y, z, i * 11 + q); smoke.push({ pos: new THREE.Vector3(x + .5 + (h(1) - .5) * .7, z + .5 + (h(2) - .5) * .5, y + .5 + (h(3) - .5) * .7), size: 1.5 + h(4) * .6, life: 0, frame: 3 + h(5) * 9, frames: 0, rot: h(6) * 6.28, spin: (h(7) - .5) * .16, color: 0xc4c6c6, opacity: .42 }); }
        }
        this.sprites.setFixed('fire', fire); this.sprites.setFixed('smoke', smoke);
        this.fireCells = cells;
        if (!cells.length && this.fireLight) { this.releaseLight(this.fireLight); this.fireLight = null; }
    }
    stepFires(dt) {
        const cells = this.fireCells; if (!cells?.length) return;
        this.fireClock += dt * Math.min(14, cells.length);
        while (this.fireClock > .16) {
            this.fireClock -= .16;
            const [x, y, z, s] = cells[(Math.random() * cells.length) | 0], p = new THREE.Vector3(x + R(.8, .2), z + 1.1, y + R(.8, .2));
            if (Math.random() < .55) this.sprites.emit('spark', { pos: p, size: .05, height: .02, life: R(1.4, .6), color: 0xff9a40, intensity: 4, cover: .05, vel: [R(.6, -.6), R(2.4, 1.1), R(.6, -.6)], gravity: -.4, mode: 1 });
            else this.sprites.emit('smoke', { pos: p.setY(z + 1.7 + s * .3), size: .55 * s, grow: 1.9, life: R(2.6, 1.7), frame: 4, frames: 10, color: 0x5a5550, opacity: .26, rot: R(6.3), spin: R(.3, -.3), vel: [R(.3, -.3), R(1.5, .9), R(.3, -.3)], fadeIn: .25 });
        }
        if (!this.fireLight || !this.fireLight.busy || this.fireLight.owner !== 'fire') {
            if (this.lightPool.every(l => l.busy)) return;
            this.fireLight = this.acquireLight(0xff8a3c, 6, 7, null); this.fireLight.owner = 'fire'; this.fireLight.seq = 0;
        }
        const t = this.sprites.time.value, mid = cells.reduce((a, q) => { a[0] += q[0]; a[1] += q[1]; a[2] += q[2]; return a; }, [0, 0, 0]).map(v => v / cells.length);
        const l = this.fireLight.light; l.position.set(mid[0] + .5, mid[2] + 1.9, mid[1] + .5);
        l.distance = 6 + Math.sqrt(cells.length) * 1.5; l.intensity = (7 + Math.sqrt(cells.length) * 3) * (.82 + Math.sin(t * 11) * .09 + Math.sin(t * 23.7) * .07);
    }

    bomb(at, { fall = 0.6, delay = 0, height = 26 } = {}) {
        const obj = new THREE.Group();
        const real = SOLDIER_KIT.ready && ['shell', 'trim'].map(slot => [slot, SOLDIER_KIT.meshes.get(`prop__bomb__${slot}`)]);
        if (real?.every(([, g]) => g)) {
            for (const [slot, g] of real) { this.sharedGeos.add(g); obj.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: slot === 'trim' ? 0xc9a227 : 0x4c5342, roughness: .6, metalness: .25, vertexColors: true }))); }
            obj.visible = false; this.group.add(obj);
            return new Promise(resolve => this.items.push({ obj, kind: 'bomb', at: w2t(at), height, fall, wait: delay, t: 0, resolve }));
        }
        const bodyMat = new THREE.MeshBasicMaterial({ color: 0x22262a });
        const body = new THREE.Mesh(this.bombBodyGeo, bodyMat);
        const nose = new THREE.Mesh(this.bombNoseGeo, bodyMat); nose.position.y = -0.6; nose.rotation.x = Math.PI;
        const fins = new THREE.Mesh(this.bombFinGeo, bodyMat); fins.position.y = 0.42;
        const fins2 = fins.clone(); fins2.rotation.y = Math.PI / 2;
        const trail = new THREE.Mesh(this.tracerGeo, new THREE.MeshBasicMaterial({ color: 0xffb35a, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
        trail.scale.set(0.1, 5, 0.1); trail.position.y = 3;
        obj.add(body, nose, fins, fins2, trail); obj.visible = false;
        this.group.add(obj);
        return new Promise(resolve => this.items.push({ obj, kind: 'bomb', at: w2t(at), height, fall, wait: delay, t: 0, resolve }));
    }
    stepBomb(it, dt) {
        if (it.wait > 0) { it.wait -= dt; if (it.wait > 0) return true; dt = -it.wait; it.wait = 0; }
        it.obj.visible = true; it.t += dt;
        const k = Math.min(1, it.t / it.fall);
        it.obj.position.copy(it.at).add(new THREE.Vector3(0, it.height * (1 - k * k), 0));
        if (k >= 1) {
            this.group.remove(it.obj);
            const mats = new Set();
            it.obj.traverse(o => {
                if (o.geometry && !this.sharedGeos.has(o.geometry)) o.geometry.dispose();
                if (o.material) mats.add(o.material);
            });
            for (const m of mats) m.dispose();
            it.resolve(); return false;
        }
        return true;
    }
    stepTracer(it, dt) {
        if (it.wait > 0) { it.wait -= dt; if (it.wait > 0) return true; dt = -it.wait; }
        it.obj.visible = true;
        it.head += it.speed * dt;
        if (!it.arrived && it.head >= it.dist) { it.arrived = true; it.head = it.dist; it.onArrive?.(); }
        const tail = Math.max(0, it.head - it.length), head = Math.min(it.head, it.dist);
        if (tail >= it.dist) { this.group.remove(it.obj); this.releaseLight(it.lightSlot); for (const c of it.obj.children) c.material?.dispose(); return false; }
        const len = Math.max(0.01, head - tail), mid = (head + tail) / 2;
        if (it.pts && it.cum && it.pts.length > 2) {
            let si = 1;
            while (si < it.cum.length - 1 && it.cum[si] < mid) si++;
            const d0 = it.cum[si - 1], d1 = it.cum[si], k = d1 > d0 ? (mid - d0) / (d1 - d0) : 0;
            it.obj.position.copy(it.pts[si - 1]).lerp(it.pts[si], k);
            const segDir = it.pts[si].clone().sub(it.pts[si - 1]);
            if (segDir.lengthSq() > 1e-8) it.obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), segDir.normalize());
        } else {
            it.obj.position.copy(it.a).lerp(it.b, mid / Math.max(it.dist, 1e-6));
        }
        if (it.lightSlot) it.lightSlot.light.position.copy(it.obj.position);
        for (const c of it.obj.children) if (c.isMesh) c.scale.y = len;
        return true;
    }
    update(dt) {
        this.sprites.update(dt);
        this.stepFires(dt);
        const active = this.items;
        this.items = [];
        const survivors = active.filter(it => {
            if (it.kind === 'tracer') return this.stepTracer(it, dt);
            if (it.kind === 'path') { it.life -= dt; it.step(it.obj, Math.min(1, 1 - it.life / it.max)); if (it.life > 0) return true; this.group.remove(it.obj); it.obj.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); it.resolve(); return false; }
            if (it.kind === 'glare') { it.life -= dt; if (it.slot) it.slot.light.intensity = it.power * Math.max(0, it.life / it.max) ** 2; if (it.life > 0) return true; this.releaseLight(it.slot); return false; }
            if (it.kind === 'bolt') { it.life -= dt; it.mat.opacity = Math.random() * 0.4 + 0.6 * Math.max(0, it.life / it.max); if (it.life > 0) return true; this.group.remove(it.obj); it.obj.traverse(o => o.geometry?.dispose()); it.mat.dispose(); return false; }
            if (it.kind === 'bomb') return this.stepBomb(it, dt);
            if (it.kind === 'explosion') {
                it.life -= dt;
                const k = Math.max(0, it.life / it.max), age = 1 - k;
                const ease = 1 - Math.pow(1 - Math.min(1, age * 1.6), 3), hot = Math.max(0, 1 - age * 7);
                it.core.visible = hot > 0; it.shockwave.visible = it.front.visible = true;
                it.core.scale.setScalar(it.radius * (.16 + .34 * Math.min(1, age * 9)));
                it.core.material.opacity = hot * .9;
                it.front.scale.setScalar(it.radius * (.35 + 2.1 * ease));
                it.front.material.uniforms.uK.value = Math.min(1, age * 1.75);
                it.shockwave.scale.setScalar(it.radius * (.45 + 1.75 * (1 - Math.pow(1 - age, 2.6))));
                it.shockwave.material.uniforms.uK.value = age;
                if (it.lightSlot) it.lightSlot.light.intensity = it.intensity * (it.fiery ? k * k * (.88 + Math.sin(age * 70) * .12) : k * k * k);
                if (it.life <= 0) { this.group.remove(it.obj); this.releaseLight(it.lightSlot); it.obj.traverse(o => { if (o.geometry && !this.sharedGeos.has(o.geometry)) o.geometry.dispose(); o.material?.dispose(); }); return false; }
                return true;
            }
            if (it.kind === 'spark') {
                it.v.y -= 9 * dt; it.obj.position.addScaledVector(it.v, dt);
                it.obj.lookAt(it.obj.position.clone().add(it.v));
            }
            if (it.kind === 'debris') {
                if (!it.settled) {
                    it.v.y -= 13.5 * dt;
                    it.obj.position.addScaledVector(it.v, dt);
                    it.obj.rotation.x += (it.rotVel?.x ?? 8) * dt;
                    it.obj.rotation.y += (it.rotVel?.y ?? 6) * dt;
                    it.obj.rotation.z += (it.rotVel?.z ?? 9) * dt;
                    if (it.floorY != null && it.obj.position.y <= it.floorY) {
                        it.obj.position.y = it.floorY;
                        it.obj.rotation.set(-Math.PI / 2, 0, it.yaw ?? 0);
                        it.v.set(it.v.x * 0.24, 0, it.v.z * 0.24);
                        it.settled = true;
                    }
                } else {
                    it.obj.position.x += it.v.x * dt;
                    it.obj.position.z += it.v.z * dt;
                    const damp = Math.exp(-9 * dt);
                    it.v.x *= damp;
                    it.v.z *= damp;
                }
            }
            if (it.kind === 'dust') {
                it.obj.position.y += dt * 0.3;
                if (this.scene?.camera) it.obj.quaternion.copy(this.scene.camera.quaternion);
            }
            it.life -= dt;
            const k = Math.max(0, it.life / it.max);
            if (it.grow) it.obj.scale.setScalar(Math.max(0.2, (it.baseScale ?? 0) + it.grow * (1 - k)));
            if (it.obj.material) {
                it.obj.material.transparent = true;
                const baseOp = it.baseOpacity ?? (it.kind === 'dust' ? 0.38 : 1);
                it.obj.material.opacity = baseOp * Math.min(1, k * 1.4);
            }
            if (it.life <= 0) { this.group.remove(it.obj); if (it.obj.geometry && !this.sharedGeos.has(it.obj.geometry)) it.obj.geometry.dispose(); it.obj.material?.dispose(); return false; }
            return true;
        });
        this.items.push(...survivors);
        this.floats = this.floats.filter(f => {
            f.t += dt;
            if (f.t > 1.2) { f.el.remove(); return false; }
            const v = f.pos.clone(); v.y += f.t * 0.9;
            const p = this.scene.project(v);
            f.el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
            f.el.style.visibility = p.visible === false ? 'hidden' : 'visible';
            f.el.style.opacity = String(Math.min(1, 2.4 - f.t * 2));
            return true;
        });
    }
}
