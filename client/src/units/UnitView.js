import { TINT, scheme } from '../ui/Palette.js';
import { standX, standY } from '../../../shared/battle/Units.js';
import {installBillboardDepth,billboardDepthSlope} from './BillboardDepth.js';
import { WalkerModel } from './WalkerModel.js';
import { DroneModel, DRONE_HOVER } from './DroneModel.js';
import { createCharacterModel } from './CharacterModel.js';
import { WALKERS } from '../../../shared/battle/Walker.js';
import { skin } from './Fuse.js';

import * as THREE from 'three';
import { surfaceHeightAt } from '../render/Ground.js';
import { SpriteAnimator } from '../anim/SpriteAnimator.js';
import { FACING_VEC } from '../../../shared/battle/Units.js';
import { characterArtId } from './CharacterArt.js';

const loader = new THREE.TextureLoader();
const atlasCache = new Map();
const cutinCache = new Map();

export const unitBelowCut = (z, cut = Infinity) => z < cut;
export function unitSpriteMaterial(texture, normal) {
    return new THREE.MeshStandardMaterial({ map:texture, normalMap:normal, normalScale:new THREE.Vector2(.65,.65),
        roughness:.95, metalness:0, transparent:true, alphaTest:.35, side:THREE.DoubleSide, toneMapped:false });
}
export function loadCharacterCutin(art) {
    art = characterArtId(art);
    if (cutinCache.has(art)) return cutinCache.get(art);
    const base = `/assets/characters/${art}/`;
    const p = fetch(base + 'cutin.json').then(r => r.json()).then(cutin => ({ cutin, base }));
    cutinCache.set(art, p);
    return p;
}
export async function loadCharacterArt(art) {
    art = characterArtId(art);
    if (atlasCache.has(art)) return atlasCache.get(art);
    const p = (async () => {
        const base = `/assets/characters/${art}/`;
        const field = await fetch(base + 'field.json').then(r => r.json());
        const [image, normal, lighting] = await Promise.all([
            new Promise((res, rej) => loader.load(base + field.image, res, undefined, rej)),
            loader.loadAsync(base + field.normal),
            loader.loadAsync(base + field.lightingMask)
        ]);
        image.colorSpace = THREE.SRGBColorSpace;
        image.magFilter = THREE.LinearFilter; image.minFilter = THREE.LinearMipmapLinearFilter; image.generateMipmaps = true; image.anisotropy = 4;
        image.needsUpdate = true;
        return { field, image, normal, lighting, base };
    })();
    atlasCache.set(art, p);
    return p;
}

const TRACED = 1;
function silhouetteMaterial(color, clippingPlanes) {
    const m = new THREE.MeshBasicMaterial({ color, depthWrite: false, depthFunc: THREE.GreaterDepth, toneMapped: false, clippingPlanes, fog: false });
    m.userData.fill = { value: 0.34 };
    m.onBeforeCompile = shader => {
        shader.uniforms.uFill = m.userData.fill;
        shader.fragmentShader = 'uniform float uFill;\n' + shader.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
            vec2 px = mod(floor(gl_FragCoord.xy), 4.0);
            float grain = mod(px.x * 2.0 + px.y * 5.0 + floor(px.x * 0.5) * 3.0, 8.0) / 8.0;
            if (grain > uFill) discard;`);
    };
    m.customProgramCacheKey = () => 'unit-silhouette-v1';
    return m;
}

const BEACON = new THREE.ConeGeometry(0.16, 0.32, 4).rotateX(Math.PI);
export class UnitView {
    constructor(scene, unit, art, store, { characterMode = '3d', customModel = null } = {}) {
        this.scene = scene; this.unit = unit; this.id = unit.id; this.art = unit.art;
        this.characterMode = '3d';
        this.group = new THREE.Group();
        const isVehicle = unit.drone || WALKERS[unit.type];
        let h;
        if (isVehicle) {
            this.model = unit.drone ? new DroneModel(unit, scene.clipping) : new WalkerModel(unit, store, scene.clipping);
            this.sprite = this.model.root;
            this.is3D = true;
            h = unit.drone ? DRONE_HOVER + 0.15 : WALKERS[unit.type].height + 0.5;
            this.spriteHeight = h;
            this.group.add(this.sprite);
            this.animator = null;
        } else {
            this.model = customModel || createCharacterModel(unit, scene.clipping);
            this.sprite = this.model.root;
            this.is3D = true;
            h = 1.9;
            this.spriteHeight = h;
            this.group.add(this.sprite);
            this.animator = this.model;
        }
        this.xray = new THREE.Group(); this.xray.userData.xray = true; this.xray.userData.noAO = true;
        this.xray.material = silhouetteMaterial(unit.side === 'player' ? TINT.accent.value.getHex() : TINT.danger.value.getHex(), scene.clipping);
        this.group.add(this.xray);
        this.traced = 0; this.traceBody();
        this.beacon = new THREE.Mesh(BEACON, new THREE.MeshBasicMaterial({ color: TINT.accent.value.getHex(), transparent: true, opacity: 0.95, depthTest: false, toneMapped: false }));
        this.beacon.renderOrder = 11; this.beacon.visible = false; this.group.add(this.beacon);
        this.barCanvas = document.createElement('canvas'); this.barCanvas.width = 256; this.barCanvas.height = 128;
        this.barTex = new THREE.CanvasTexture(this.barCanvas);
        this.barTex.colorSpace = THREE.SRGBColorSpace;
        this.bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.barTex, depthTest: false, transparent: true, toneMapped: false }));
        this.bar.scale.set(1.3, 0.65, 1); this.bar.position.y = h + 0.25; this.bar.renderOrder = 10;
        this.group.add(this.bar);

        this.jolts = []; if (this.model && unit.statuses?.some(s => s.id === 'floored')) this.model.floored = true;
        this.activeActor = null; this.activeActionLabel = null; this.stridePhase = 0; this.actionPulse = null;
        this.pos = new THREE.Vector3();
        this.facingVec = [...(FACING_VEC[unit.facing] || [0, 1])];
        this.snap();
        this.drawBar();
        scene.scene.add(this.group);
    }

    wash(hex) {
        const tone = new THREE.Color(hex), made = new Map(), dyed = m => { if (!m?.color) return m; if (m.userData.fused) { if (!made.has(m)) { made.set(m, m); m.color.multiply(tone); } return m; } if (!made.has(m)) { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; if (Object.hasOwn(m, 'customProgramCacheKey')) c.customProgramCacheKey = m.customProgramCacheKey; c.color.multiply(tone); made.set(m, c); } return made.get(m); };
        this.sprite?.traverse?.(o => { if (o.isMesh && o.material && !o.userData.xray) o.material = Array.isArray(o.material) ? o.material.map(dyed) : dyed(o.material); });
    }
    traceBody() {
        const body = this.model?.fused; if (body && body === this.tracedBody) return; this.tracedBody = body || null;
        const meshes = [];
        this.sprite.traverse(o => { if (o.isMesh && !o.userData.xray && !o.material.transparent) meshes.push(o); });
        const key = `${meshes.length}:${meshes[0]?.id}:${meshes.at(-1)?.id}`;
        if (key === this.traced) return;
        this.traced = key;
        this.traces = this.traces?.filter(t => { t.removeFromParent(); return false; }) || [];
        for (const m of meshes) {
            m.renderOrder = TRACED + 1;
            if ((m.geometry.index?.count ?? m.geometry.attributes.position.count) < 240) continue;
            const t = m.isSkinnedMesh ? skin(m.geometry, this.xray.material, m.skeleton) : new THREE.Mesh(m.geometry, this.xray.material);
            t.renderOrder = TRACED; t.raycast = () => {}; t.userData.xray = true; t.userData.noAO = true; t.userData.unitId = this.id;
            (m.isSkinnedMesh ? m.parent : m).add(t); this.traces.push(t);
        }
    }
    snap() {
        this.setCell(standX(this.unit) - 0.5, standY(this.unit) - 0.5, this.unit.z);
        const f = FACING_VEC[this.unit.facing] || [0, 1], v = this.facingVec || f;
        if ((f[0] * v[0] + f[1] * v[1]) / (Math.hypot(...f) * Math.hypot(...v) || 1) < 0.9) this.facingVec = [...f];
    }
    setCell(x, y, z) {
        const distance = Math.hypot(x + .5 - this.pos.x, y + .5 - this.pos.z);
        if (distance > 1e-4) this.stridePhase = (this.stridePhase || 0) + distance * Math.PI * 1.35;

        if (this.striding() && this.animator) {
            const clip = this.animator.m.clips.run;
            this.animator.update(distance * clip.frames / clip.fps);
        }
        this.visualZ = z;
        this.pos.set(x + 0.5, surfaceHeightAt(x + 0.5, y + 0.5, z), y + 0.5); this.group.position.copy(this.pos);
    }
    striding() { return !this.model && !!this.animator && this.unit.side === 'enemy' && this.animator.clip === 'run'; }
    setWorld(x, y, h) { this.pos.set(x, h, y); this.group.position.copy(this.pos); }
    face(dx, dy) { if (dx || dy) this.facingVec = [dx, dy]; }
    worldPosition() { return this.pos.clone(); }

    drawBar() {
        const u=this.unit,c=this.barCanvas.getContext('2d'),W=this.barCanvas.width,H=this.barCanvas.height;c.clearRect(0,0,W,H);
        const frac=Math.max(0,Math.min(1,u.hp/Math.max(1,u.maxHp))),hpColor=u.side!=='player'?scheme.danger:frac>0.3?scheme.near:scheme.danger;
        const segs=Math.max(1,Math.round(u.maxHp/5)),bw=150,bx=(W-bw)/2,by=H-16,sw=bw/segs;
        c.fillStyle='rgba(8,10,14,0.72)';c.fillRect(bx-3,by-3,bw+6,12);
        for(let i=0;i<segs;i++){const filled=(i+1)/segs<=frac+1e-6||(i/segs<frac);c.fillStyle=filled?hpColor:'rgba(255,255,255,0.12)';c.fillRect(bx+i*sw+1,by,sw-2,6);}

        const mode=this.tagMode||'selected',player=u.side==='player'&&!u.dead;
        const tag=player&&(this.hovered||mode==='always'||(mode==='selected'&&this.selected));
        const card=player&&this.detailUntil&&performance.now()<this.detailUntil;
        const enemyTag=u.side==='enemy'&&!u.dead&&!!this.activeActor;
        if(enemyTag){
            const label=(this.activeActionLabel||u.name||'Hostile').slice(0,22);
            const accent=(this.activeActor==='shoot'||this.activeActor==='attack')?scheme.danger:scheme.accent;
            c.fillStyle='rgba(22,10,12,0.86)';c.fillRect(bx-6,by-32,bw+12,26);
            c.strokeStyle=accent;c.lineWidth=2;c.strokeRect(bx-5,by-31,bw+10,24);
            c.shadowColor='#000';c.shadowBlur=3;c.textAlign='center';c.font='700 13px "Barlow Semi", "Segoe UI", system-ui, sans-serif';c.fillStyle=accent;
            c.fillText(label,W/2,by-14);
            c.shadowBlur=0;
        }
        if(tag||card){
            c.shadowColor='#000';c.shadowBlur=3;
            c.fillStyle='rgba(8,10,14,0.66)';c.fillRect(bx-3,by-30,bw+6,26);
            c.textAlign='left';c.font='700 15px "Barlow Semi", "Segoe UI", system-ui, sans-serif';c.fillStyle=this.selected?'#ffffff':'#e5e5e9';c.fillText((u.name||'').slice(0,14),bx+3,by-11);
            const max=Math.max(u.maxAp??4,u.ap+(u.moveOnlyAp||0),1);
            for(let i=0;i<max;i++){const x=bx+bw-10-(max-1-i)*15,y=by-17;c.beginPath();c.arc(x,y,5.5,0,Math.PI*2);
                const on=i<u.ap,move=!on&&i<u.ap+(u.moveOnlyAp||0);c.fillStyle=on?scheme.accent:move?scheme.near:'rgba(255,255,255,0.12)';c.fill();}
            c.shadowBlur=0;
        }
        if(card){
            const info=this.statusLines?.(u)||[];
            c.fillStyle='rgba(8,10,14,0.78)';c.fillRect(bx-3,by-88,bw+6,56);
            c.shadowColor='#000';c.shadowBlur=3;c.textAlign='left';c.font='700 16px "Barlow Semi", "Segoe UI", system-ui, sans-serif';c.fillStyle=hpColor;c.fillText(`${u.hp}/${u.maxHp} HP`,bx+4,by-70);
            c.font='600 13px "Barlow Semi", "Segoe UI", system-ui, sans-serif';c.fillStyle='#cfd6dc';
            info.slice(0,2).forEach((line,i)=>c.fillText(line,bx+4,by-53+i*16));
            c.shadowBlur=0;
        }
        this.barTex.needsUpdate = true;
    }

    flashStatus(ms=1800){this.detailUntil=performance.now()+ms;this.drawBar();clearTimeout(this.detailTimer);this.detailTimer=setTimeout(()=>this.drawBar(),ms+30);}
    inVisibleFloor() {
        return unitBelowCut(this.visualZ, this.scene.cutLevel)
            && !this.scene.buildingView?.hiddenAt(Math.floor(this.pos.x), Math.floor(this.pos.z), this.scene.buildingView.exact ? this.visualZ : Math.floor(this.visualZ));
    }
    update(dt, yaw, camera = this.scene.camera, playbackSpeed = 1) {
        this.traceBody();
        const trace = this.xray.visible = !this.unit.dead && !this.unit.down && !this.unit.extracted;
        for (const t of this.traces) t.visible = trace;
        this.group.visible = this.visibilityRequested !== false && this.inVisibleFloor();
        this.breathTime=(this.breathTime||0)+dt;

        if (this.model) {
            this.restDt = (this.restDt || 0) + dt; if (this.group.visible || (this.restCount = (this.restCount || 0) + 1) % 12 === 0) { this.model.update(this.pos, this.group.visible ? dt : this.restDt, this.facingVec); if (this.aimHold && !this.aimed) this.pointGun(this.aimHold); if (this.animator) this.swayBody(dt); this.restDt = 0; }
            for (const m of [this.model.fused, ...this.traces]) if (m?.isSkinnedMesh) m.boundingSphere.center.set(this.pos.x, this.pos.y + 1, this.pos.z);
            this.bar.position.set(0, this.spriteHeight + 0.47, 0);
        } else if (camera) {
            this.sprite.quaternion.copy(camera.quaternion);
            this.sprite.position.x = 0;
            this.depthSlope.value = billboardDepthSlope(camera);
            this.billboardUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
            this.bar.position.copy(this.billboardUp).multiplyScalar(this.spriteHeight + 0.4);
        } else this.sprite.rotation.y = yaw;
        if (this.animator) {
            if (!this.model) this.animator.setScreenAngle(Math.atan2(this.facingVec[0], this.facingVec[1]) - yaw);
            if (!this.model && !this.striding()) this.animator.update(dt * playbackSpeed);

            if (!this.model && this.unit.side === 'enemy') {
                const side = Math.sin(Math.atan2(this.facingVec[0], this.facingVec[1]) - yaw);
                if (this.actionPulse) {
                    this.actionPulse.t += dt * playbackSpeed;
                    const progress = Math.min(1, this.actionPulse.t / this.actionPulse.dur);
                    const pulse = Math.sin(Math.PI * progress);
                    const kind = this.actionPulse.kind;
                    this.sprite.rotateZ(side * pulse * (kind === 'hit' ? 0.16 : 0.09));
                    this.sprite.position.y = pulse * (kind === 'throw' ? 0.14 : kind === 'fire' ? -0.05 : -0.07);
                    if (progress >= 1) this.actionPulse = null;
                } else {
                    const { clip, t } = this.animator;
                    const progress = Math.min(1, t * (this.animator.m.clips[clip]?.fps || 1));
                    const pulse = Math.sin(Math.PI * progress);
                    if (clip === 'fire' || clip === 'hit' || clip === 'throw') {
                        this.sprite.rotateZ(side * pulse * (clip === 'hit' ? .16 : .08));
                        this.sprite.position.y = pulse * (clip === 'throw' ? .14 : -.07);
                    } else if (clip === 'run') {
                        this.sprite.position.y = Math.abs(Math.sin(this.stridePhase || 0)) * 0.085;
                        this.sprite.rotateZ(-side * 0.045);
                    } else {
                        this.sprite.position.y *= Math.exp(-16 * dt);
                    }
                }
            }
            for (const map of [this.normal, this.lighting]) { if (map) { map.repeat.copy(this.texture.repeat); map.offset.copy(this.texture.offset); } }
        }
        this.bar.visible = !this.unit.dead;

        this.pulseT=(this.pulseT||0)+dt;
        if(this.beacon.visible){this.beacon.position.set(0,this.spriteHeight+1.0+Math.sin(this.pulseT*4)*0.07,0);}
    }

    setActiveActor(mode = null, label = null) {
        this.activeActor = mode || null;
        this.activeActionLabel = mode ? (label || null) : null;
        if (this.unit.side === 'enemy') {
            const active = !!this.activeActor && !this.unit.dead;
            const col = this.activeActor === 'shoot' || this.activeActor === 'attack' ? TINT.danger.value.getHex() : TINT.accent.value.getHex();
            this.beacon.material.color.setHex(active ? col : TINT.accent.value.getHex());
            this.beacon.visible = active || (!!this.selected && !this.unit.dead);
        }
        this.drawBar();
    }

    jolt(dx, dz, force = .3) {
        if (!this.animator || this.group.visible === false) return;
        const l = Math.hypot(dx, dz) || 1; this.jolts.push({ x: dx / l, z: dz / l, force: Math.min(.55, force), t: 0 });
        if (this.jolts.length > 4) this.jolts.shift();
    }
    swayBody(dt) {
        const s = this.sprite; if (!this.jolts.length) { if (this.swayed) { s.position.x = s.position.z = 0; s.rotation.x = s.rotation.z = 0; this.swayed = false; } return; }
        let x = 0, z = 0; for (const j of this.jolts) { j.t += dt; const k = Math.exp(-j.t * 5.2) * Math.cos(j.t * 21) * j.force; x += j.x * k; z += j.z * k; }
        this.jolts = this.jolts.filter(j => j.t < .85); this.swayed = true;
        s.position.x = x * .22; s.position.z = z * .22; s.rotation.order = 'YXZ';
        const c = Math.cos(s.rotation.y), n = Math.sin(s.rotation.y); s.rotation.x = (x * n + z * c) * .55; s.rotation.z = -(x * c - z * n) * .55;
    }
    pulseAction(kind) {
        if (this.model?.play) this.model.play(kind, { restart: true });
        this.actionPulse = { kind, t: 0, dur: kind === 'fire' ? 0.24 : kind === 'hit' ? 0.22 : 0.26 };
    }
    setAimTarget(pt) { this.model?.setAimTarget?.(pt); }
    setGunSide(side) { if (this.model) this.model.gunSide = side; }
    setCoverStance(level, leanSide, aiming) { this.model?.setCoverStance?.(level, leanSide, aiming); }
    setOpacity(alpha) { this.model?.setOpacity?.(alpha); }
    pointGun(at) { this.model?.pointGun?.(at); }
    getMuzzleWorldPos() { return this.model?.getMuzzleWorldPos?.() || null; }
    setSelected(on) { this.selected = !!on; this.beacon.visible = !!on && !this.unit.dead; this.xray.material.userData.fill.value = on ? 0.5 : 0.34; this.xray.visible = !this.unit.dead && !this.unit.down; this.drawBar(); }

    setHovered(on) {
        if (this.hovered === on) return;
        this.hovered = on;
        this.drawBar();
    }
    setVisible(on) { this.visibilityRequested = on; this.group.visible = on && this.inVisibleFloor(); }
    dispose() {
        this.xray.material.dispose(); this.beacon?.material.dispose();
        this.model?.dispose();
        this.sprite?.geometry?.dispose?.();
        this.sprite?.customDepthMaterial?.dispose?.();
        this.scene.scene.remove(this.group);
        this.texture?.dispose(); this.normal?.dispose(); this.lighting?.dispose(); this.material?.dispose(); this.barTex.dispose();
    }
}
