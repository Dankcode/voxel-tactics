import { sightCut } from '../build/Looks.js';
import * as THREE from 'three';
import { QUALITY } from './Quality.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BLEND } from './Fan.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { missionBackdrop, backdropAssetFor } from './MissionBackdrop.js';

export const EDGE_DARK = 0x040506;
import { CameraRig } from './CameraRig.js';
import { lensPass } from './LensPass.js';
import { Sky } from './Sky.js';

export const LIGHTING = {
    dawn: { sun: 0xffd4ad, sunI: 1.9, sky: 0x98b7ce, ground: 0x454b4f, hemiI: 0.4, env: 0.3, exposure: 1.05, bgTop: '#455a70', bgBottom: '#b6afb0', bgIntensity: 0.92, fog: 0x7a8c9a, sunDir: [0.85, 0.35, -0.4] },
    overcast: { sun: 0xd0deea, sunI: 1.25, sky: 0x92a4b4, ground: 0x39434d, hemiI: 0.48, env: 0.24, exposure: 1.02, bgTop: '#364452', bgBottom: '#788894', bgIntensity: 0.86, fog: 0x5c6d7a, sunDir: [-0.45, 0.95, -0.35], fogNear: 40, fogFar: 132 },
    day: { sun: 0xfff5e4, sunI: 2.35, sky: 0xd0e6fb, ground: 0x72787e, hemiI: 0.85, env: 0.5, exposure: 1.04, bgTop: '#4a78a8', bgBottom: '#c9dde8', bgIntensity: 1.0, fog: 0x9eb8cc, sunDir: [-0.55, 1, -0.35] },
    dusk: { sun: 0xffa670, sunI: 2.0, sky: 0x627099, ground: 0x262024, hemiI: 0.3, env: 0.18, exposure: 1.08, bgTop: '#1a2033', bgBottom: '#9a6852', bgIntensity: 0.82, fog: 0x4a495c, sunDir: [-0.9, 0.42, -0.22], backI: 0.52, fogNear: 40, fogFar: 130 },
    night: { sun: 0xa0b6f0, sunI: 0.52, sky: 0x2a385c, ground: 0x101218, hemiI: 0.22, env: 0.09, exposure: 1.18, bgTop: '#050810', bgBottom: '#151d2e', bgIntensity: 0.64, fog: 0x0c111d, sunDir: [-0.55, 0.85, 0.45], backI: 0.5, fogNear: 38, fogFar: 124 },
    'night-ops': { sun: 0x9ab4eb, sunI: 0.42, sky: 0x2a3759, ground: 0x101319, hemiI: 0.21, env: 0.09, exposure: 1.14, bgTop: '#050811', bgBottom: '#161f33', bgIntensity: 0.58, fog: 0x0d1322, sunDir: [-0.55, 0.85, 0.45], backI: 0.46, fogNear: 38, fogFar: 124 },
    noir: { sun: 0xb6c8e0, sunI: 0.48, sky: 0x263246, ground: 0x0b0e14, hemiI: 0.21, env: 0.08, exposure: 1.16, bgTop: '#04060a', bgBottom: '#141c28', bgIntensity: 0.54, fog: 0x0a0f18, sunDir: [-0.72, 0.62, 0.35], backI: 0.58, fogNear: 36, fogFar: 118 }
};

export class Scene {
    constructor(canvas) {
        this.edgeColor = new THREE.Color(EDGE_DARK); this.haze = null;
        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' });
        this.renderer.setPixelRatio(Math.min(QUALITY.pixelRatio, window.devicePixelRatio || 1));
        this.renderer.localClippingEnabled = true;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFShadowMap; this.sunStamp = 0;
        this.scene = new THREE.Scene();
        this.rig = new CameraRig(window.innerWidth / Math.max(1, window.innerHeight));
        this.cutPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1000);
        this.clipping = [this.cutPlane];
        this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
        this.sun = new THREE.DirectionalLight(0xffffff, 2);
        this.sun.castShadow = true;
        this.sun.shadow.mapSize.set(QUALITY.shadowMap, QUALITY.shadowMap);
        this.sun.shadow.bias = -0.0004;
        this.sun.shadow.normalBias = 0.04;
        this.sun.shadow.radius = 3;

        this.back = new THREE.DirectionalLight(0x9fb8ff, 0.55);
        this.scene.add(this.hemi, this.sun, this.sun.target, this.back, this.back.target);
        this.ao = QUALITY.ao;
        this.backdropTexCache = new Map();
        this.backdropTexture = null;
        this.bgGradient = null;
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        this.sky = new Sky(this.scene);
        this.setBounds(60, 46, 16);
        this.setLighting('day');
        this.resize();
        window.addEventListener('resize', () => this.resize());
    }

    get camera() { return this.actionCamera || this.rig.camera; }
    get target() { return this.rig.target; }
    get yaw() { return this.rig.yaw; }
    get yawTarget() { return this.rig.yawTarget; }
    get glide() { return this.rig.glide; }
    set glide(v) { this.rig.glide = v; }
    get shake() { return this.rig.shake; }
    set shake(v) { this.rig.shake = v; }
    get viewHeight() { return this.rig.viewHeight; }
    set viewHeight(h) { this.rig.viewHeight = h; }
    get projection() { return this.rig.mode; }

    setProjection(mode) {
        this.rig.setMode(mode);
        this.syncPassCamera();
        return this.rig.mode;
    }
    toggleProjection() { return this.setProjection(this.rig.isOrtho ? 'perspective' : 'ortho'); }
    syncPassCamera() {
        if (!this.composer) return;
        const cam = this.camera;
        this.renderPass.camera = cam;
        const g = this.gtao;
        if (g && g.camera !== cam) {
            g.camera = cam;
            for (const m of [g.gtaoMaterial, g.depthRenderMaterial]) {
                if (!m?.defines || !('PERSPECTIVE_CAMERA' in m.defines)) continue;
                m.defines.PERSPECTIVE_CAMERA = cam.isPerspectiveCamera ? 1 : 0;
                m.needsUpdate = true;
            }
        }
    }

    setLighting(name, overrides = null) {
        const L = overrides ? { ...(LIGHTING[name] || LIGHTING.day), ...overrides } : (LIGHTING[name] || LIGHTING.day);
        this.lightingName = name;
        this.fogRange = { near: L.fogNear ?? 45, far: L.fogFar ?? 145 };
        if (typeof document !== 'undefined') document.documentElement.dataset.lighting = name;
        this.sun.color.set(L.sun); this.sun.intensity = L.sunI;
        this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
        this.scene.environmentIntensity = L.env;
        this.renderer.toneMappingExposure = L.exposure;
        this.bgCache ||= new Map();
        const key = `${L.bgTop}|${L.bgBottom}`;
        if (!this.bgCache.has(key)) this.bgCache.set(key, gradientTexture(L.bgTop, L.bgBottom));
        this.bgGradient = this.bgCache.get(key);
        this.scene.backgroundIntensity = L.bgIntensity ?? 0.85;
        if (!this.backdropTexture && !this.mission?.meta?.backdrop?.world) this.scene.background = this.bgGradient;
        this.scene.fog = new THREE.Fog(L.fog, this.fogRange.near, this.fogRange.far);
        this.sunDir = new THREE.Vector3(...L.sunDir).normalize();
        this.back.intensity = (L.backI ?? 0.55);
        this.placeSun();
    }
    updateBackgroundAspect() {
        const tex = this.backdropTexture;
        if (!tex || !tex.image || !tex.image.width || !tex.image.height) return;
        const screenAspect = Math.max(0.25, this.aspect || (window.innerWidth / Math.max(1, window.innerHeight)));
        const imgAspect = tex.image.width / tex.image.height;
        if (screenAspect > imgAspect) {
            const sy = imgAspect / screenAspect;
            tex.repeat.set(1, sy);
            tex.offset.set(0, (1 - sy) * 0.5);
        } else {
            const sx = screenAspect / imgAspect;
            tex.repeat.set(sx, 1);
            tex.offset.set((1 - sx) * 0.5, 0);
        }
    }
    applyBackgroundAsset(asset, mission) {
        if (!asset?.url || typeof document === 'undefined') {
            this.backdropTexture = null;
            if (this.bgGradient) this.scene.background = this.bgGradient;
            return;
        }
        const applyTex = (tex) => {
            if (this.mission !== mission) return;
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.wrapS = THREE.ClampToEdgeWrapping;
            tex.wrapT = THREE.ClampToEdgeWrapping;
            this.backdropTexture = tex;
            this.scene.background = tex;
            this.updateBackgroundAspect();
        };
        if (this.backdropTexCache.has(asset.url)) {
            applyTex(this.backdropTexCache.get(asset.url));
            return;
        }
        const loader = this.texLoader || (this.texLoader = new THREE.TextureLoader());
        loader.load(asset.url, (tex) => {
            this.backdropTexCache.set(asset.url, tex);
            applyTex(tex);
        }, undefined, () => {
            if (this.mission === mission) {
                this.backdropTexture = null;
                if (this.bgGradient) this.scene.background = this.bgGradient;
            }
        });
    }
    setMission(mission) {
        this.backdrop?.userData.dispose?.();
        if (this.backdrop) this.scene.remove(this.backdrop);
        this.backdrop = null; this.mission = mission;
        if (mission?.store) {
            const metaBackdrop = {
                ...(mission.meta?.backdrop || {}),
                family: mission.meta?.plot?.family || mission.meta?.backdrop?.family,
                theme: mission.meta?.theme,
                streetDatum: mission.meta?.streetDatum ?? 1,
                world: mission.meta?.backdrop?.world || null,
                store: mission.store,
                library: this.materialLibrary || null,
                clipping: this.clipping
            };
            this.backdrop = missionBackdrop(mission.store.width, mission.store.depth, mission.id || 'mission', metaBackdrop);
            this.scene.add(this.backdrop);
            if (metaBackdrop.world || mission.meta?.build) { this.backdropTexture = null; this.scene.background = new THREE.Color(EDGE_DARK); }
            else this.applyBackgroundAsset(backdropAssetFor(metaBackdrop), mission);
        } else {
            this.backdropTexture = null;
            if (this.bgGradient) this.scene.background = this.bgGradient;
        }
    }

    setBounds(w, d, h) {
        this.bounds = { w, d, h };
        this.rig.setBounds(w, d);
        const r = Math.hypot(w, d) / 2 + 2;
        const cam = this.sun.shadow.camera;
        Object.assign(cam, { left: -r, right: r, top: r, bottom: -r, near: 1, far: r * 4 + h * 2 });
        cam.updateProjectionMatrix();
        this.placeSun();
    }
    setScale(k) {
        this.renderer.setPixelRatio(Math.min(QUALITY.pixelRatio, window.devicePixelRatio || 1) * k);
        for (const c of [this.composer, this.plain]) c?.setPixelRatio(this.renderer.getPixelRatio());
        this.resize();
    }
    placeSun() {
        this.sunStamp++;
        if (!this.bounds || !this.sunDir) return;
        const { w, d } = this.bounds, c = new THREE.Vector3(w / 2, 0, d / 2), r = Math.hypot(w, d);
        this.sun.target.position.copy(c);
        this.sun.position.copy(c).addScaledVector(this.sunDir, r * 1.5);
        this.sun.target.updateMatrixWorld();
        this.back.target.position.copy(c);
        this.back.position.copy(c).add(new THREE.Vector3(-this.sunDir.x, 0.6, -this.sunDir.z).normalize().multiplyScalar(r));
        this.back.target.updateMatrixWorld();
    }

    setAO(on) { this.ao = on; if (on && !this.composer) this.makeComposer(); }
    makeComposer() {
        const w = window.innerWidth, h = window.innerHeight;
        this.composer = new EffectComposer(this.renderer, stencilled(this.renderer));
        this.renderPass = new RenderPass(this.scene, this.camera);
        this.composer.addPass(this.renderPass);
        const gtao = new GTAOPass(this.scene, this.camera, w, h, undefined, { radius: 0.9, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: 12 });
        gtao.blendIntensity = 0.65; sightCut(gtao.normalMaterial);
        const base = gtao._overrideVisibility.bind(gtao);
        gtao._overrideVisibility = () => {
            base();
            this.scene.traverse(o => {
                if (!o.visible) return;
                const m = o.material;
                if (o.userData.noAO || o.isSprite || (m && !Array.isArray(m) && m.transparent)) { o.visible = false; gtao._visibilityCache.push(o); }
            });
        };
        this.gtao = gtao;
        this.composer.addPass(gtao);
        this.composer.addPass(new OutputPass());
        this.lensOver = lensPass(); this.composer.addPass(this.lensOver);
        this.composer.setSize(w, h);
        this.composer.setPixelRatio(this.renderer.getPixelRatio());
        this.syncPassCamera();
    }
    makePlain() {
        this.plain = new EffectComposer(this.renderer, stencilled(this.renderer)); this.plainPass = new RenderPass(this.scene, this.camera); this.plain.addPass(this.plainPass); this.plain.addPass(new OutputPass());
        this.plainLens = lensPass(); this.plain.addPass(this.plainLens); this.plain.setPixelRatio(this.renderer.getPixelRatio()); this.plain.setSize(window.innerWidth, window.innerHeight);
    }
    resize() {
        const w = window.innerWidth, h = window.innerHeight;
        this.plain?.setSize(w, h);
        this.renderer.setSize(w, h, false);
        this.composer?.setSize(w, h);
        this.aspect = w / h;
        this.rig.setAspect(this.aspect);
        this.updateBackgroundAspect();
        this.updateCamera();
    }

    setCut(y) { this.cutPlane.constant = Number.isFinite(y) ? y + 0.04 : 1000; this.cutLevel = y; }
    rotate(steps) { this.rig.rotate(steps); }

    zoom(f, anchor = null) { this.rig.zoom(f, anchor); }
    pan(dx, dz) { this.rig.pan(dx, dz); }
    setHaze(haze = null, tint = null, light = 1) {
        this.haze = haze; const c = haze ? new THREE.Color(haze[2]).multiplyScalar(0.62 * light) : tint != null ? new THREE.Color(tint).multiplyScalar(0.2 * light) : new THREE.Color(EDGE_DARK);
        this.edgeColor = c; if (this.scene.background?.isColor) this.scene.background.copy(c);
    }
    setBelow(on) { if (!!on === !!this.below) return; this.below = !!on; this.sky.mesh.material.visible = !on; if (on) { this.above = [this.scene.background, this.sun.intensity, this.back.intensity, this.hemi.intensity, this.hemi.color.getHex(), this.hemi.groundColor.getHex(), this.renderer.toneMappingExposure]; this.scene.background = new THREE.Color(0x050608); this.sun.intensity = 0.35; this.back.intensity = 0.15; this.hemi.intensity = 1; this.hemi.color.set(0xbdb6a6); this.hemi.groundColor.set(0x514b41); this.renderer.toneMappingExposure = 1.25; } else { const [sky, sun, back, hemi, over, under, exposure] = this.above; this.scene.background = sky; this.sun.intensity = sun; this.back.intensity = back; this.hemi.intensity = hemi; this.hemi.color.set(over); this.hemi.groundColor.set(under); this.renderer.toneMappingExposure = exposure; } }
    setHorizon(ground, light = null, more = {}) { this.sky.show(!!light); if (light) this.sky.set({ edge: ground ? this.edgeColor.clone().multiplyScalar(0.72) : new THREE.Color(EDGE_DARK), light, sunDir: this.sunDir, ...more }); this.below = false; this.scene.background = ground ? this.edgeColor.clone().multiplyScalar(0.72) : this.bgGradient || this.scene.background; }
    focus(x, y, z) { this.rig.target.set(x, y, z); this.rig.clamp(); }

    glideTo(v, speed = 6) { this.rig.glideTo(v, speed); }

    screenAngle(dx, dy) {
        const a = Math.atan2(dx, dy);
        return a - this.yaw;
    }

    updateCamera(dt = 0) {
        this.rig.update(dt);

        const distance = this.camera.position.distanceTo(this.rig.target);
        const nearBase = this.fogRange?.near ?? 45;
        const farBase = this.fogRange?.far ?? 145;
        if (this.scene.fog && (this.mission?.meta?.backdrop?.world || this.mission?.meta?.build)) { const h = this.below ? null : this.haze; if (this.below) this.scene.fog.color.set(0x050608); else this.scene.fog.color.copy(this.edgeColor); this.scene.fog.near = distance + (h ? h[0] - 30 : 10); this.scene.fog.far = distance + (h ? h[1] - 38 : 42); }
        else if (this.scene.fog) { this.scene.fog.near = Math.max(nearBase, distance + 15); this.scene.fog.far = Math.max(farBase, distance + Math.max(76, farBase - nearBase)); }
    }
    render(dt) {
        if (this.sky.mesh.visible) this.sky.tick(performance.now() / 1000);
        this.shake = Math.max(0, this.shake - dt * 3);
        this.updateCamera(dt);
        const lens = this.lens > 0; if (this.ao && !this.composer) this.makeComposer(); if (lens && !this.ao && !this.plain) this.makePlain();
        const over = this.ao ? this.lensOver : this.plainLens; if (over) { over.enabled = lens; over.uniforms.uTime.value = performance.now() / 1000; over.uniforms.uAspect.value = this.aspect || 1.6; }
        BLEND.value = this.ao || lens ? 0.42 : 1;
        if (this.ao) this.composer.render(dt);
        else if (lens) { this.plainPass.camera = this.camera; this.plain.render(dt); }
        else this.renderer.render(this.scene, this.camera);
    }

    rayAt(px, py) {
        const ndc = new THREE.Vector2(px / window.innerWidth * 2 - 1, -(py / window.innerHeight) * 2 + 1);
        const ray = new THREE.Raycaster();
        ray.setFromCamera(ndc, this.camera);
        return ray;
    }
    project(v) {
        const p = v.clone().project(this.camera);
        return { x: (p.x + 1) / 2 * window.innerWidth, y: (1 - p.y) / 2 * window.innerHeight, visible: p.z > -1 && p.z < 1 };
    }
}

function stencilled(renderer) { const s = renderer.getDrawingBufferSize(new THREE.Vector2()); return new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType, stencilBuffer: true }); }
function gradientTexture(top, bottom) {
    const c = document.createElement('canvas'); c.width = 4; c.height = 256;
    const g = c.getContext('2d'), grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, top); grad.addColorStop(1, bottom);
    g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
}
