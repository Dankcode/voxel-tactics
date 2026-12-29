import { TINT, scheme } from '../ui/Palette.js';
import { grenadeModel } from '../units/SoldierKit.js';
import { impactFace } from '../../../shared/voxel/VoxelStore.js';
import * as THREE from 'three';
import { HELMET } from './HelmetCam.js';
import { barrelPoint, stanceSpot } from './Barrel.js';
import { easePath } from './Stride.js';
import { EVENT_TO_CLIP, CLIP_HOLD } from './AnimationClips.js';
import { WEAPONS, THROWABLES } from '../../../shared/content/weapons.js';
import { ELEMENT_COLORS, STATUS_DEFS } from '../../../shared/elements/Elements.js';
import { ABILITIES } from '../../../shared/content/units.js';
import { FORMATIONS } from '../../../shared/content/formations.js';
import { materialById, MAT } from '../../../shared/voxel/Materials.js';
import { CHUNK } from '../../../shared/voxel/VoxelStore.js';
import { aimedUnit } from '../../../shared/battle/Ballistics.js';
import { TRACER_SPEED, BURST_GAP } from '../render/Fx.js';
import { cueReady } from '../audio/SoundCues.js';
import { explosionSound, impactSound, weaponHandlingSound, weaponSound } from '../audio/SoundPlayer.js';
import { describeLocation, describeIncomingDirection, compassDirection } from '../../../shared/mission/BuildingTags.js';
import { MARK_COLORS, formatMarkerChat } from '../../../shared/battle/Markers.js';
import { STRIKES } from '../../../shared/content/hazards.js';
import { WEATHER_TOLL } from '../../../shared/content/toll.js';

const wait = s => new Promise(r => setTimeout(r, s * 1000));
const animateFrame = () => typeof requestAnimationFrame === 'function' ? new Promise(r => requestAnimationFrame(r)) : new Promise(r => setTimeout(r, 8));
const PART_LABEL = { head: 'HEAD', torso: 'TORSO', armL: 'L ARM', armR: 'R ARM', legs: 'LEGS' };

const CREST = [[-2.6, 0], [-1.7, 0.3], [-0.9, 0.8], [-0.2, 1.35], [0.4, 1.68], [0.95, 1.66], [1.32, 1.36], [1.38, 1.02], [1.12, 1.18], [0.78, 1.12], [0.52, 0.72], [0.6, 0.28], [0.95, 0]];
function breaker(length, color) {
    const n = Math.max(6, Math.round(length / 1.2)), pos = [], col = [], idx = [], water = new THREE.Color(color), foam = new THREE.Color('#e8f1ee').lerp(water, 0.12), c = new THREE.Color();
    for (let i = 0; i <= n; i++) { const wob = Math.sin(i * 1.7) * 0.22 + Math.sin(i * 0.6) * 0.3, tall = 0.9 + Math.sin(i * 1.1) * 0.12; CREST.forEach(([x, y], k) => { pos.push(x + wob * (y > 0.2 ? 1 : 0.3), y * tall, (i / n - 0.5) * length); c.copy(water).multiplyScalar(0.8 + y * 0.35).lerp(foam, k >= 4 && k <= 8 ? 0.9 : k === 3 || k === 12 ? 0.5 : 0); col.push(c.r, c.g, c.b); }); }
    for (let i = 0; i < n; i++) for (let k = 0; k < CREST.length - 1; k++) { const a = i * CREST.length + k, b = a + CREST.length; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, side: THREE.DoubleSide, transparent: true, opacity: 0.93 }));
}
const PARTS_TEXT = { head: 'HEAD', torso: 'CHEST', armL: 'LEFT ARM', armR: 'RIGHT ARM', legs: 'LEGS' };
export class EventPlayer {
    constructor(game) { this.game = game; this.queue = []; this.busy = false; this.speed = 1; this.deferSettle = false; this.idleWaiters = []; this.activeEnemyId = null; }
    enqueue(events) { this.game.matchLog?.ingest?.(events, this.game.battle); this.queue.push(...events); if (!this.busy) this.pump(); }

    cue(name, opts) { return cueReady(name) ? this.game.audio?.play?.(name, opts) : null; }

    stepCue(cell) {
        const st = this.game.battle?.store, m = st && cell ? materialById(st.get(cell.x, cell.y, cell.z)) : null;
        const name = !m ? null : m.liquid ? 'stepWater' : { wood: 'stepWood', metal: 'stepMetal', earth: 'stepGrass', plant: 'stepGrass', stone: 'stepConcrete' }[m.family];
        return name && cueReady(name) ? name : 'footsteps';
    }
    idle() { return !this.busy && !this.queue.length; }
    whenIdle() { return this.idle() ? Promise.resolve() : new Promise(r => this.idleWaiters.push(r)); }
    async pump() {
        this.busy = true;
        try {
            while (this.queue.length) {
                const e = this.queue.shift();
                try { await this.play(e); } catch (err) { console.error('event playback', e, err); }
            }
            await this.leaveHelmet();
            const camera=this.game.cameraDirector;
            if (camera.phase === 'action') {
                const resume = !this.game.battle?.outcome && this.game.mode.kind === 'shoot' && this.game.selected === camera.aimUnitId;
                if (!resume || !camera.resumeAim()) camera.end();
            }
            this.game.discoveryVisible.clear();
        } finally {
            this.busy = false;
            try {
                this.setActiveEnemy(null);
                if (!this.deferSettle) this.game.settleViews();
            } finally {
                const waiters = this.idleWaiters;
                this.idleWaiters = [];
                waiters.forEach(resolve => resolve());
            }
        }
    }
    d(s) { return wait(s / this.speed); }
    async leaveHelmet() { const h = this.game.helmet; if (!h?.on) return; if (!h.skipped) await this.d(HELMET.hold); h.leave(); this.game.firing = false; }

    async animate(durationSec, step) {
        if (durationSec <= 0.004) { step(1); return; }
        const start = performance.now(), ms = durationSec * 1000;
        while (true) {
            const k = Math.min(1, Math.max(0, (performance.now() - start) / ms));
            step(k);
            if (k >= 1) break;
            await animateFrame();
        }
    }

    sayMiss(e, shooter) {
        const g = this.game, shots = e.projectiles || []; if (shooter?.side !== 'player' || !e.aim || !shots.length || shots.some(p => p.unitId)) return;
        const near = p => Math.hypot(p.x + 0.5 - e.aim.x, p.y + 0.5 - e.aim.y), t = g.battle?.units?.filter(o => o.side !== 'player' && !o.gone && g.isVisible(o) && near(o) < 1.1).sort((a, b) => near(a) - near(b))[0]; if (!t) return;
        const reach = Math.hypot(e.aim.x - e.muzzle.x, e.aim.y - e.muzzle.y), stopped = shots.filter(p => p.kind === 'voxel' && Math.hypot(p.to.x - e.muzzle.x, p.to.y - e.muzzle.y) < reach - 0.4).length;
        this.game.fx.float(new THREE.Vector3(t.x + 0.5, t.z + 1, t.y + 0.5), stopped * 2 >= shots.length ? 'Cover stopped it' : 'Missed', '#dfe7ec', 17);
    }

    focusOverview(pos, speed = 6.5) {
        const g = this.game;
        if (!pos || !g?.options?.followCamera) return;
        if (g.scene?.glideTo) g.scene.glideTo(pos, speed);
        else g.focusUnit?.({ x: pos.x - 0.5, y: pos.z - 0.5, z: pos.y - 1 }, true);
    }

    focusEnemyOverview(u, pos, opts = {}) {
        const g = this.game;
        if (!pos || g?.options?.followCamera === false) return;
        if (typeof g?.focusEnemyAction === 'function') {
            g.focusEnemyAction(u, pos, opts);
            return;
        }
        const rig = g?.scene?.rig;
        if (rig?.focusTopDown) {
            let yawDelta = opts.yawDelta ?? 0;
            if (!yawDelta && u?.id && u.id !== this._lastEnemyFocusId) {
                this._enemyTurnSwing = -(this._enemyTurnSwing || -1);
                yawDelta = this._enemyTurnSwing * 0.2;
                this._lastEnemyFocusId = u.id;
            }
            rig.focusTopDown(pos, {
                distance: opts.distance ?? 18,
                pitchDeg: opts.pitchDeg ?? 68,
                yawDelta,
                speed: opts.speed ?? 6.5
            });
            return;
        }
        this.focusOverview(pos, opts.speed ?? 6.5);
    }
    lastSeenFor(unitId) {
        return unitId ? (this.game?.sightings?.seen?.get?.(unitId) || null) : null;
    }

    nearestListener(pos, maxDist = 14) {
        const units = this.game?.battle?.unitsOf?.('player');
        if (!pos || !Array.isArray(units) || !units.length) return null;
        let best = null;
        for (const u of units) {
            if (!u || u.dead || u.hp <= 0) continue;
            const dist = Math.hypot((u.x ?? 0) - (pos.x ?? 0), (u.y ?? 0) - (pos.y ?? 0));
            if (dist <= maxDist && (!best || dist < best.dist)) best = { unit: u, dist };
        }
        return best;
    }

    observeAt(kind, actionPrefix, pos, { suffix = '', estimated = false, cls = '', dedupeKey = null, unitId = null } = {}) {
        const g = this.game;
        if (!pos || !g?.hud?.observe) return null;
        const lastSeen = estimated && unitId ? this.lastSeenFor(unitId) : null;
        const loc = describeLocation(g.battle?.mission, pos, { estimated, lastSeen });
        const finalPrefix = loc.lastSeen && actionPrefix.endsWith(' heard')
            ? actionPrefix.replace(/ heard$/, ' near last seen')
            : actionPrefix;
        const prefix = `${finalPrefix} ${loc.locationPreposition} `;
        const finalSuffix = loc.lastSeen && suffix === ' (~est)' ? ' (last seen)' : suffix;
        return g.hud.observe({
            kind,
            cls,
            prefix,
            tag: loc.tag,
            suffix: finalSuffix,
            text: `${prefix}${loc.tag}${finalSuffix}`,
            location: {
                ...loc.focus,
                buildingId: loc.buildingId,
                tag: loc.tag,
                tagCode: loc.tagCode,
                floorName: loc.floorName,
                phrase: loc.phrase,
                estimated: loc.estimated,
                lastSeen: !!loc.lastSeen,
                radius: loc.focus?.radius
            },
            dedupeKey
        });
    }

    observeUnknownHit(victim, attacker) {
        const g = this.game;
        if (!victim || !attacker) return null;
        const lastSeen = this.lastSeenFor(attacker.id);
        const inc = describeIncomingDirection(g.battle?.mission, victim, attacker, { lastSeen });
        const vv = this.view(victim.id);
        if (vv?.worldPosition) {
            g.fx?.float?.(vv.worldPosition().add(new THREE.Vector3(0, 0.35, 0)), `HIT FROM ${inc.direction.toUpperCase()}`, '#ff9a6b', 13);
        }
        if (!g.hud?.observe) return null;
        const modeLabel = inc.lastSeen ? 'last seen' : 'est.';
        const suffix = inc.lastSeen ? ' (last seen)' : ' (~est)';
        const prefix = `${victim.name || 'Soldier'} hit from the ${inc.direction} — ${modeLabel} ${inc.locationPreposition} `;
        return g.hud.observe({
            kind: 'contact',
            cls: 'warn',
            prefix,
            tag: inc.tag,
            suffix,
            text: `${prefix}${inc.tag}${suffix}`,
            location: {
                ...inc.focus,
                buildingId: inc.buildingId,
                tag: inc.tag,
                tagCode: inc.tagCode,
                floorName: inc.floorName,
                direction: inc.direction,
                phrase: inc.phrase,
                estimated: true,
                lastSeen: !!inc.lastSeen,
                radius: inc.focus?.radius
            },
            dedupeKey: `unk-hit:${victim.id}:${attacker.id}`
        });
    }

    setActiveEnemy(unitId, label = null, kind = null) {
        const g = this.game;
        if (this.activeEnemyId && this.activeEnemyId !== unitId) {
            this.view(this.activeEnemyId)?.setActiveActor?.(null);
            this.activeEnemyId = null;
        }
        if (unitId) {
            const v = this.view(unitId);
            if (v?.unit?.side === 'enemy' && !v.unit.dead && (g.isVisible?.(v.unit) ?? true)) {
                v.setActiveActor?.(kind || 'move', label);
                this.activeEnemyId = unitId;
            }
        }
        g.activeEnemyLabel = label || null;
        g.hud?.setEnemyActivity?.(label || null);
    }

    async slide(v, a, b, seconds) {
        await this.animate(seconds / this.speed, k => {
            const e = k * k * (3 - 2 * k);
            v.setCell(a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e, a.z + (b.z - a.z) * e);
        });
    }
    async shift(v, to, seconds) {
        if (this.game.peekGlide?.view === v) this.game.peekGlide = null;
        const from = { x: v.pos.x - 0.5, y: v.pos.z - 0.5, z: v.visualZ ?? to.z };
        if (Math.hypot(from.x - to.x, from.y - to.y) < 0.05) return false;
        await this.slide(v, from, to, seconds); return true;
    }
    async stepTo(v, to, seconds) {
        if (to.via && Math.hypot(v.pos.x - 0.5 - to.x, v.pos.z - 0.5 - to.y) > 0.15) { const a = await this.shift(v, to.via, seconds / 2); return await this.shift(v, to, seconds / 2) || a; }
        return this.shift(v, to, seconds);
    }
    async lookAlong(v, aim) {
        const dx = aim.x - v.pos.x, dy = aim.y - v.pos.z, [fx, fy] = v.facingVec || [dx, dy];
        const turn = (dx * fx + dy * fy) / (Math.hypot(dx, dy) * Math.hypot(fx, fy) || 1);
        v.aimHold = new THREE.Vector3(aim.x, aim.h, aim.y); v.face(dx, dy);
        if (turn < 0.94 && v.is3D && this.speed < 50) await this.d(0.14);
    }
    shock(at, reach, force, not = null) {
        for (const v of this.game.views?.values() || []) {
            if (v.id === not || v.unit.extracted) continue;
            const dx = v.pos.x - at.x, dz = v.pos.z - at.y, d = Math.hypot(dx, dz, at.h != null ? (v.pos.y + .8 - at.h) * .8 : 0); if (d < reach) v.jolt?.(dx, dz, force * (1 - d / reach));
        }
    }
    async hazard(e, g, fx) {
        const S = STRIKES[e.kind]; if (!S) return;
        if (e.phase === 'warn') {
            g.refreshHazards?.(); g.hud.log(`${S.warn} at the end of round ${e.lands}.`, '', { tactical: true, kind: 'alert' });
            const p = e.spots?.[0]; if (p) this.observeAt?.('alert', S.name, p, { dedupeKey: `hazard:${e.kind}:${e.lands}` }); g.hud.banner?.(S.name, S.warn); await this.d(0.35); return;
        }
        const at = { x: e.x + 0.5, y: e.y + 0.5, h: e.z + 1 }, place = new THREE.Vector3(at.x, at.h, at.y);
        if (g.options.followCamera) { g.scene.glideTo(place, 5); await this.d(0.25); }
        const model = (kind, art = null, scale = 1) => { const o = new THREE.Group(); for (const m of g.voxelView?.instances?.([{ model: { pieces: [[kind, 0, 0, 0]], at: [0, 0, 0], rot: 0, scale, art } }]) || []) o.add(m); return o; };
        if (e.kind === 'lightning') { g.audio?.play?.('explosion', { volume: 0.6, at: e }); fx.bolt(at); await this.d(0.3); }
        else if (e.kind === 'meteor' || e.kind === 'shell') { await fx.bomb({ x: at.x, y: at.y, h: at.h }, { fall: 0.7 / this.speed }); }
        else if (e.kind === 'vent') { g.audio?.play?.('hydroBurst', { volume: 0.6 }); for (let i = 0; i < 4; i++) { fx.cloud({ ...at, h: at.h + i * 0.9 }, 1.5 + i * 0.3, 0xf2f2e8); await this.d(0.07); } g.scene.shake = Math.max(g.scene.shake || 0, 0.25); }
        else if (e.kind === 'tendril') { const o = model('w_tentacle', ['flesh:raw', 'flesh:raw', '!laminate:#ff8a5a'], 1.1); g.audio?.play?.('impactUnit', { volume: 0.7 }); fx.cloud(at, 1.2, 0x5a4a44); g.scene.shake = Math.max(g.scene.shake || 0, 0.3); await fx.move(o, (m, k) => { const up = k < 0.25 ? k * 4 : k > 0.7 ? (1 - k) / 0.3 : 1; m.position.set(at.x, at.h - 3.4 * (1 - up), at.y); m.rotation.set(Math.sin(k * 9) * 0.25, k * 2.2, Math.cos(k * 7) * 0.2); }, 0.95 / this.speed); }
        else if (e.kind === 'shard') { const o = model('crystal', null, 1.1); await fx.move(o, (m, k) => { m.position.set(at.x, at.h + 14 * (1 - k * k), at.y); m.rotation.y = k * 3; }, 0.6 / this.speed); g.audio?.play?.('impactGlass', { volume: 0.7 }); fx.debris(at, materialById(MAT.ice)); fx.flash({ ...at, h: at.h + 0.4 }, 0x9fe8ff, 1, 0.2); g.scene.shake = Math.max(g.scene.shake || 0, 0.25); }
        else if (e.kind === 'tremor') { g.audio?.play?.('collapse', { volume: 0.5 }); g.scene.shake = 0.7; for (const id of e.parts || []) { const b = g.battle.store.boxOf(g.battle.store.parts[id]); fx.cloud({ x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, h: at.h + 0.6 }, 1.3); } await this.d(0.3); }
        else if (e.lane && e.kind === 'train') await this.train(e.lane, at.h, model, fx, g);
        else if (e.lane) {
            const L = e.lane, w = L.x1 - L.x0, d = L.y1 - L.y0, along = w > d, v = L.push || (along ? [0, -1] : [-1, 0]), band = breaker(Math.max(w, d) + 4, g.voxelView?.seaColor?.() || '#3d7480'), o = new THREE.Group(); band.rotation.y = Math.atan2(-v[1], v[0]); o.add(band);
            g.audio?.play?.('hydroBurst', { volume: 0.8 });
            await fx.move(o, (m, k) => { const s = (k - 0.5) * (along ? d : w) * 1.3; m.position.set((L.x0 + L.x1) / 2 + v[0] * s, at.h - 1.7 + Math.sin(Math.min(1, k * 1.25) * Math.PI) * 1.75, (L.y0 + L.y1) / 2 + v[1] * s); }, 1.25 / this.speed); band.geometry.dispose(); band.material.dispose();
        }
        if (e.lane) for (let n = 0; n < 3; n++) g.voxelView?.addTrace?.(e.kind, e.lane.x0 + (e.lane.x1 - e.lane.x0) * (0.2 + 0.3 * n), e.lane.y0 + (e.lane.y1 - e.lane.y0) * (0.2 + 0.3 * n), at.h, 1.8); else g.voxelView?.addTrace?.(e.kind, at.x, at.y, at.h, e.radius || 2);
        g.refreshHazards?.();
    }
    async train(L, h, model, fx, g) {
        const along = L.x1 - L.x0 > L.y1 - L.y0, len = along ? L.x1 - L.x0 : L.y1 - L.y0, o = new THREE.Group();
        for (let i = 0; i < 4; i++) { const c = model('container', null, 1.05); c.position.x = -i * 6.6; c.rotation.y = 0; o.add(c); }
        const lamp = new THREE.PointLight(0xffe2a8, 40, 16); lamp.position.set(4.4, 1.4, 0); o.add(lamp); if (!along) o.rotation.y = -Math.PI / 2;
        g.audio?.play?.('explosion', { volume: 0.5 }); g.scene.shake = 0.5;
        await fx.move(o, (m, k) => { const s = -14 + (len + 42) * k; m.position.set(along ? L.x0 + s : (L.x0 + L.x1) / 2, h, along ? (L.y0 + L.y1) / 2 : L.y0 + s); g.scene.shake = Math.max(g.scene.shake || 0, 0.18); }, 1.5 / this.speed);
    }
    view(id) { return this.game.views.get(id); }
    async play(e) {
        const g = this.game, fx = g.fx;
        const clip = EVENT_TO_CLIP[e.t];
        const hiddenEnemy = v => !!(g.fog && v?.unit?.side === 'enemy' && g.isVisible && !g.isVisible(v.unit));
        const anyVisible = ids => (ids || []).some(id => { const un = g.battle?.unit?.(id); return un && (un.side === 'player' || g.isVisible?.(un)); });
        switch (e.t) {
            case 'intel': g.sightings?.showSense?.(e.contacts.map(c => ({ ...c, drone: !!g.battle?.unit(c.enemyId)?.drone })), g); g.audio?.play?.('scanPing'); g.hud.log(`${e.source}: ${e.contacts.length} shared contact(s)`, '', { tactical: true, kind: 'intel' }); break;
            case 'drone': { const stop = this.cue('droneLoop', { at: e }); if (stop) setTimeout(stop, 2500 / Math.max(1, this.speed)); }
                g.hud.log(e.detected?'Scout drone detected and lost':`Drone scouting ${e.x}, ${e.y}`, '', { tactical: true, kind: 'intel' }); break;
            case 'cutin': {
                const u = g.battle.unit(e.unitId);
                const group = (e.group || [e.unitId]).map(id => g.battle.unit(id)).filter(Boolean);
                const target = e.targetIds?.[0] ? g.battle.unit(e.targetIds[0]) : null;
                if (u?.side === 'enemy') {

                    if (g.cameraDirector?.active) g.cameraDirector.end();
                    if (!g.isVisible?.(u)) {
                        if (target?.side === 'player' && g.options?.followCamera) { g.focusUnit?.(target); g.focusFloor?.(target); }
                        break;
                    }
                    const sv = this.view(e.unitId), tv = target ? this.view(target.id) : null;
                    const actName = e.kind === 'breach' ? 'BREACH' : (WEAPONS[e.weaponId]?.name || THROWABLES[e.itemId]?.name || ABILITIES[e.abilityId]?.name || e.kind || 'ACTION');
                    const kind = ['shot', 'burst', 'heavy'].includes(e.kind) ? 'shoot' : 'attack';
                    this.setActiveEnemy(u.id, `${u.name || 'Hostile'} · ${actName}`, kind);
                    const aimPt = e.aim || e.aimPoint;
                    if (aimPt) sv?.face?.(aimPt.x - (u.x + 0.5), aimPt.y - (u.y + 0.5));
                    else if (target) sv?.face?.(target.x - u.x, target.y - u.y);
                    if (kind === 'shoot') sv?.animator?.play('aim');
                    const sp = sv?.worldPosition?.() || new THREE.Vector3(u.x + 0.5, u.z + 1, u.y + 0.5);
                    let focusPos = sp;
                    if (target) {
                        const tp = tv?.worldPosition?.() || new THREE.Vector3(target.x + 0.5, target.z + 1, target.y + 0.5);
                        if (Math.hypot(target.x - u.x, target.y - u.y) <= 15) focusPos = sp.clone().lerp(tp, 0.35);
                    }
                    const panDist = g.options?.followCamera && g.scene?.target ? g.scene.target.distanceTo(focusPos) : 0;
                    this.focusEnemyOverview(u, focusPos, { distance: 18, pitchDeg: 68, speed: 6.5 });
                    if (g.options?.followCamera) g.focusFloor?.(target?.side === 'player' ? target : u);
                    if (panDist > 2.5 && this.speed < 50) await this.d(Math.min(0.24, 0.06 + panDist * 0.012));
                    break;
                }
                if (!group.length) break;

                if (['shot', 'burst', 'heavy'].includes(e.kind)) {
                    if (u.side === 'player' && g.cameraDirector?.phase === 'prepare') {
                        g.cameraDirector.commitAim(u.id);
                        const p = e.aimPoint; g.firing = !!p; if (g.helmet) g.helmet.skipped = false;
                        if (p && u.id === g.selected && g.options.helmetCam !== false && this.speed < 50 && g.helmet?.enter(this.view(u.id), new THREE.Vector3(p.x, p.h, p.y))) await this.d(HELMET.lead);
                    }
                    break;
                }
                const sv = this.view(e.unitId), tv = target ? this.view(target.id) : null;
                if (e.aimPoint && sv) sv.face?.(e.aimPoint.x - (u.x + 0.5), e.aimPoint.y - (u.y + 0.5));
                else if (target && sv) sv.face?.(target.x - u.x, target.y - u.y);
                const actionClip = e.kind === 'melee' ? 'fire' : e.kind === 'breach' ? 'stacked' : 'throw';
                sv?.animator?.play?.(actionClip, { restart: true });
                const focusPos = tv?.worldPosition?.() && sv?.worldPosition?.()
                    ? sv.worldPosition().clone().lerp(tv.worldPosition(), 0.35)
                    : sv?.worldPosition?.();
                if (focusPos && g.options?.followCamera && !g.cameraDirector?.active) this.focusOverview(focusPos, 6.5);
                break;
            }
            case 'peek': {
                const v = this.view(e.unitId); if (!v?.pos || !e.to) break;
                v.out = true; v.animator?.play?.('aim');
                if (e.aim) await this.lookAlong(v, e.aim);
                if (!g.holdsStance?.(v) && await this.stepTo(v, e.muzzle && e.aim ? stanceSpot(e.muzzle, e.to, e.aim) : e.to, 0.2)) this.cue('peekOut');
                break;
            }
            case 'peekBack': {
                await this.leaveHelmet();
                const v = this.view(e.unitId); if (!v?.pos || !e.to) break;
                if (!g.keepsAim?.(v.unit)) { await this.stepTo(v, e.to, 0.22); v.animator?.play?.(v.unit?.overwatch ? 'hunker' : 'idle'); }
                v.out = false; v.aimHold = null;
                break;
            }
            case 'move': case 'knockback': case 'charge': {
                const v = this.view(e.unitId); if (!v) break;
                const path = e.path || []; v.aimHold = null; v.out = false; if (g.peekGlide?.view === v) g.peekGlide = null;
                if (e.t === 'move' && v.unit.side === 'enemy' && path.length >= 2) {
                    const last = path[path.length - 1];
                    const visibleCells = g.fog
                        ? path.filter(cell =>
                            (g.discoveryVisible?.has(v.id) || g.battle?.unitsOf('player').some(u => g.battle.sees(u, { ...v.unit, ...cell })))
                            && !g.voxelView?.interiorVisibility?.hiddenAt(cell.x, cell.y, cell.z + 1))
                        : path;
                    if (g.fog && !visibleCells.length) {
                        const heard = this.nearestListener(last, 14);
                        if (heard) {
                            const dir = compassDirection(heard.unit, last);
                            const listenerName = heard.unit.name || 'squad';
                            this.observeAt('noise', `Movement heard near ${listenerName} (${dir})`, last, {
                                estimated: true,
                                unitId: v.id,
                                suffix: ' (~est)',
                                dedupeKey: `noise-move:${v.id}`
                            });
                            if (fx?.float && dir !== 'nearby') {
                                fx.float(new THREE.Vector3(heard.unit.x + 0.5, heard.unit.z + 2.2, heard.unit.y + 0.5), `HEARD ${dir.toUpperCase()}`, '#ffd28c', 12);
                            }
                        }
                        v.setCell(last.x, last.y, last.z);
                        v.setVisible(false);
                        break;
                    }
                    const spottedCell = visibleCells.at(-1) || last;
                    this.observeAt('intel', 'Movement spotted', spottedCell, {
                        dedupeKey: `spot-move:${v.id}`
                    });
                }
                if (path.length < 2) break;
                const segs = [], glide = e.t === 'move' && v.is3D && v.pos ? easePath(g.battle?.store, path, e.kinds, { stand: e.stand, keep: e.via, start: Math.hypot(v.pos.x - path[0].x - 0.5, v.pos.z - path[0].y - 0.5) < 0.6 ? { x: v.pos.x, y: v.pos.z } : null }) : null;
                let totalLen = 0;
                for (let i = 1; i < path.length; i++) {
                    const a = glide ? { x: glide[i - 1].x - 0.5, y: glide[i - 1].y - 0.5, z: path[i - 1].z } : path[i - 1], b = glide ? { x: glide[i].x - 0.5, y: glide[i].y - 0.5, z: path[i].z } : path[i];
                    const dx = b.x - a.x, dy = b.y - a.y;
                    const kind = e.kinds?.[i - 1] || (Math.hypot(dx, dy) > 1.5 ? 'vault' : 'walk');
                    const windowVault = !!e.windowVaults?.[i - 1];
                    const len = Math.max(0.05, Math.hypot(dx, dy, b.z - a.z) * (kind === 'climb' ? 1.55 : 1));
                    segs.push({ a, b, cell: path[i], dx, dy, kind, windowVault, leap: e.leaps?.[i - 1] || null, start: totalLen, end: totalLen + len, len });
                    totalLen += len;
                }
                v.animator?.play(e.t === 'move' ? 'run' : 'hit');
                const baseSpeed = e.t === 'move' ? (v.unit.side === 'enemy' ? 9.8 : 9.5) : 14;
                const totalDur = totalLen / (baseSpeed * this.speed);
                let stopFootsteps = null, stepName = null, stopClimb = null, segIdx = -1, lastFloorZ = null;
                const blend = totalLen > 2.5 ? 0.16 : 0.35;
                const smoothU = u => {
                    if (u <= 0) return 0;
                    if (u >= 1) return 1;
                    if (u < blend) return 0.5 * u * u / (blend * (1 - blend));
                    if (u > 1 - blend) { const r = 1 - u; return 1 - 0.5 * r * r / (blend * (1 - blend)); }
                    return (u - 0.5 * blend) / (1 - blend);
                };
                try {
                    await this.animate(totalDur, rawU => {
                        const dist = smoothU(rawU) * totalLen;
                        let curIdx = segs.length - 1;
                        for (let i = 0; i < segs.length; i++) if (dist <= segs[i].end + 1e-6) { curIdx = i; break; }
                        for (let idx = segIdx + 1; idx <= curIdx; idx++) {
                            const enter = segs[idx];
                            v.face(enter.dx, enter.dy);
                            if (e.t === 'move') v.animator?.play(enter.kind === 'vault' ? 'vault' : enter.kind === 'climb' ? 'climb' : 'run');
                            const audibleMover = e.t === 'move' && (v.unit.side === 'player' || g.isVisible(v.unit)) && !['wall_strider', 'siege_weaver'].includes(v.unit.type) && !v.unit.drone;
                            const walking = audibleMover && enter.kind === 'walk';

                            const step = walking ? this.stepCue(enter.cell) : null;
                            if (stopFootsteps && (!walking || step !== stepName)) { stopFootsteps(); stopFootsteps = null; }
                            if (audibleMover) {
                                if (enter.kind === 'vault' || enter.windowVault) this.cue('vault', { at: enter.cell });
                                if (enter.kind === 'climb' && !stopClimb) stopClimb = this.cue('ladderClimb', { at: enter.cell });
                                else if (enter.kind !== 'climb' && stopClimb) { stopClimb(); stopClimb = null; }
                                if (enter.a.z - enter.cell.z >= 2) this.cue('jumpLand', { at: enter.cell });
                            }
                            if (walking && !stopFootsteps) { stepName = step; stopFootsteps = g.audio.play(step, { loop: true, volume: 0.22, rate: this.speed * 1.25 }); }
                            if (v.unit.side === 'enemy' && g.fog && idx < curIdx) {
                                const visible = (g.discoveryVisible?.has(v.id) ?? false) || (g.battle?.unitsOf?.('player')?.some(u => g.battle.sees?.(u, { ...v.unit, ...enter.cell })) ?? false);
                                v.setVisible?.(visible && !(g.voxelView?.interiorVisibility?.hiddenAt?.(enter.cell.x, enter.cell.y, enter.cell.z + 1) ?? false));
                            }
                            const climbs = v.id === g.selected && g.battle?.store?.build && Math.abs(enter.cell.z - (lastFloorZ ?? enter.a.z)) > 0.05;
                            if ((climbs || v.unit.side === 'enemy' && enter.cell.z !== lastFloorZ) && g.options?.followCamera && (g.isVisible ? g.isVisible(v.unit) : !hiddenEnemy(v))) {
                                lastFloorZ = enter.cell.z;
                                g.focusFloor?.({ ...v.unit, x: enter.cell.x, y: enter.cell.y, z: enter.cell.z });
                            }
                        }
                        segIdx = curIdx;
                        const seg = segs[curIdx];
                        const k = Math.max(0, Math.min(1, (dist - seg.start) / seg.len));
                        let px = seg.a.x + (seg.b.x - seg.a.x) * k, py = seg.a.y + (seg.b.y - seg.a.y) * k, pz = seg.a.z + (seg.b.z - seg.a.z) * k;
                        if (e.t === 'knockback' && seg.b.z < seg.a.z - 0.5) {
                            pz = seg.a.z + (seg.b.z - seg.a.z) * (k * k) + Math.sin(k * Math.PI) * 0.45;
                        } else if (seg.kind === 'vault') {
                            const arc = Math.sin(k * Math.PI), rise = seg.leap?.rise ?? (seg.windowVault ? 0.9 : 1);
                            pz += arc * (seg.leap ? rise + 0.12 : seg.windowVault ? 1 : 1.1);
                            if (seg.windowVault) v.group.scale.y = 1 - (rise > 0.5 ? 0.5 : 0.12) * arc;
                            if (seg.leap?.shift) { px += seg.leap.shift[0] * arc; py += seg.leap.shift[1] * arc; }
                        } else if (seg.kind === 'jump') {
                            const h = Math.min(1, k / 0.35);
                            px = seg.a.x + (seg.b.x - seg.a.x) * h; py = seg.a.y + (seg.b.y - seg.a.y) * h;
                            if (seg.leap && k < 0.35) {
                                const arc = Math.min(1, 1.4 * Math.sin(h * Math.PI)); pz = seg.a.z + 0.25 * h + arc * (seg.leap.rise + 0.05); v.group.scale.y = 1 - (seg.leap.rise > 0.5 ? 0.45 : 0.12) * arc;
                                if (seg.leap.shift) { px += seg.leap.shift[0] * arc; py += seg.leap.shift[1] * arc; }
                            } else { if (seg.leap) v.group.scale.y = 1; pz = k < 0.35 ? seg.a.z + Math.sin(h * Math.PI / 2) * 0.25 : seg.a.z + 0.25 - (seg.a.z + 0.25 - seg.b.z) * ((k - 0.35) / 0.65) ** 2; }
                        } else if (seg.kind === 'climb') {
                            const up = seg.b.z > seg.a.z, split = 0.8;
                            const vk = up ? Math.min(1, k / split) : Math.max(0, (k - (1 - split)) / split);
                            const hk = up ? Math.max(0, (k - split) / (1 - split)) : Math.min(1, k / (1 - split));
                            px = seg.a.x + (seg.b.x - seg.a.x) * hk; py = seg.a.y + (seg.b.y - seg.a.y) * hk; pz = seg.a.z + (seg.b.z - seg.a.z) * vk;
                        }
                        if (seg.leap?.glass && k > (seg.kind === 'jump' ? 0.14 : 0.32) && !seg.shattered) {
                            seg.shattered = true;
                            if (!hiddenEnemy(v)) { fx.impact({ x: px + 0.5, y: py + 0.5, h: pz + 2 }, 'glass'); g.audio.play(impactSound('glass'), { volume: 0.5 }); }
                            g.voxelView?.flush();
                        }
                        if (k > 0.72 && curIdx + 1 < segs.length) {
                            const nxt = segs[curIdx + 1], t = (k - 0.72) / 0.28;
                            v.face(seg.dx * (1 - t) + nxt.dx * t, seg.dy * (1 - t) + nxt.dy * t);
                        }
                        v.setCell(px, py, pz);
                        let curVisible = v.unit.side === 'enemy' ? (g.isVisible ? g.isVisible(v.unit) : !hiddenEnemy(v)) : true;
                        if (v.unit.side === 'enemy' && g.fog) {
                            const cell = k < 0.5 ? seg.a : seg.b;
                            curVisible = ((g.discoveryVisible?.has(v.id) ?? false) || (g.battle?.unitsOf?.('player')?.some(u => g.battle.sees?.(u, { ...v.unit, ...cell })) ?? false)) && !(g.voxelView?.interiorVisibility?.hiddenAt?.(cell.x, cell.y, cell.z + 1) ?? false);
                            v.setVisible?.(curVisible);
                        }
                        if (e.t === 'move' && v.unit.side === 'enemy' && curVisible) {
                            if (this.activeEnemyId !== v.id) this.setActiveEnemy(v.id, `${v.unit.name || 'Hostile'} · moving`, 'move');
                            this.focusEnemyOverview(v.unit, new THREE.Vector3(px + 0.5, pz + 1, py + 0.5), { distance: 19, pitchDeg: 66, speed: 7.5 });
                        }
                    });
                } finally { stopFootsteps?.(); stopClimb?.(); v.group.scale.y = 1; }
                if (!v.unit.dead) v.animator?.play('idle');
                if (e.t === 'charge') { g.scene.shake = Math.max(g.scene.shake || 0, .5); this.shock({ x: path.at(-1).x + .5, y: path.at(-1).y + .5 }, 4, .3, v.id); }
                if (e.unitId && g.selected === e.unitId) g.focusUnit(g.battle.unit(e.unitId));
                break;
            }
            case 'shot': {
                const v = this.view(e.unitId);
                const w = WEAPONS[e.weaponId], audible = v && (v.unit.side === 'player' || g.isVisible?.(v.unit));
                if (hiddenEnemy(v) && !e.projectiles?.some(p => p.unitId && anyVisible([p.unitId]))) { g.voxelView?.flush(); break; }
                const shooter = v?.unit;
                const isEnemyShooter = shooter?.side === 'enemy';
                const enemyVisible = isEnemyShooter && !hiddenEnemy(v) && (g.isVisible ? g.isVisible(shooter) : true);
                if (enemyVisible) {
                    const label = `${shooter.name || 'Hostile'} · ${w?.name || 'Firing'}`;
                    this.setActiveEnemy(e.unitId, label, 'shoot');
                    this.observeAt('contact', 'Gunfire spotted', shooter, {
                        suffix: ` · ${shooter.name || 'Hostile'}`,
                        dedupeKey: `shot:${shooter.id}`
                    });
                    v?.animator?.play('aim'); if (e.aim && v?.pos) await this.lookAlong(v, e.aim);
                    const ringPos = v.worldPosition?.() || new THREE.Vector3(shooter.x + 0.5, shooter.z + 1, shooter.y + 0.5);
                    this.focusEnemyOverview(shooter, ringPos, { distance: 18, pitchDeg: 68, speed: 6.8 });
                    fx.calloutRing?.(ringPos, e.reaction ? TINT.watch.value.getHex() : 0xff5a4a);
                    if (this.speed < 50) await this.d(0.13);
                } else if (isEnemyShooter && hiddenEnemy(v)) {
                    const hitUnits = new Set();
                    for (const p of e.projectiles || []) {
                        if (!p.unitId || hitUnits.has(p.unitId)) continue;
                        const victim = g.battle?.unit?.(p.unitId);
                        if (victim && victim.side === 'player') {
                            hitUnits.add(p.unitId);
                            this.observeUnknownHit(victim, shooter);
                        }
                    }
                    const heardShot = !hitUnits.size && shooter ? this.nearestListener(shooter, 24) : null;
                    if (heardShot) {
                        const dir = compassDirection(heardShot.unit, shooter);
                        this.observeAt('noise', `Gunfire heard near ${heardShot.unit.name || 'squad'} (${dir})`, shooter, {
                            estimated: true,
                            unitId: shooter.id,
                            suffix: ' (~est)',
                            dedupeKey: `noise-shot:${shooter.id}`
                        });
                    }
                    const hitId = e.projectiles?.find(p => p.unitId && anyVisible([p.unitId]))?.unitId;
                    const tv = hitId && this.view(hitId);
                    if (tv?.worldPosition) this.focusOverview(tv.worldPosition(), 7);
                }

                const step = v?.pos && e.aim && !g.holdsStance?.(v) && Number.isFinite(e.muzzle?.x) && (e.muzzle.step || e.muzzle.lean) ? stanceSpot(e.muzzle, v.out ? { x: Math.floor(v.pos.x), y: Math.floor(v.pos.z), z: v.visualZ ?? v.unit.z } : v.unit, e.aim) : null, home = v?.pos && { x: v.pos.x - 0.5, y: v.pos.z - 0.5, z: v.visualZ ?? v.unit.z };
                if (e.aim && v?.pos) await this.lookAlong(v, e.aim);
                const stepped = step && await this.stepTo(v, step, 0.18);
                if (e.aim && v?.pos) v.face(e.aim.x - v.pos.x, e.aim.y - v.pos.z);
                v?.animator?.play('fire', { weaponId: e.weaponId, restart: true });
                if (isEnemyShooter) v?.pulseAction?.('fire');
                if (audible) g.audio.play(weaponSound(e.weaponId), { volume: e.weaponId === 'longrifle' ? 0.72 : 0.58 });
                const tracerFrom = barrelPoint(v, e.muzzle, e.aim || e.projectiles?.[0]?.to || e.muzzle);

                const color = w?.element ? new THREE.Color(ELEMENT_COLORS[w.element]).getHex() : e.reaction ? TINT.watch.value.getHex() : isEnemyShooter ? 0xff6a4a : 0xfff0c8;
                fx.flash(tracerFrom, color, isEnemyShooter ? 0.44 : 0.25, isEnemyShooter ? 0.18 : 0.12, e.aim || e.projectiles?.[0]?.to);
                const tracerSpeed = (isEnemyShooter ? TRACER_SPEED * 0.65 : TRACER_SPEED) * this.speed;
                if (enemyVisible && e.projectiles?.length) {
                    if (e.aim && Math.hypot(e.aim.x - (shooter.x + 0.5), e.aim.y - (shooter.y + 0.5)) > 15) {
                        this.focusOverview(new THREE.Vector3(e.aim.x, e.aim.h, e.aim.y), 5.5);
                    }
                }
                if (g.helmet?.on) for (let r = 0; r < Math.max(1, e.rounds || 1); r++) setTimeout(() => g.helmet.kick(w?.pellets > 1 || w?.ap >= 3 ? 1.7 : 0.8), r * BURST_GAP * 1000 / this.speed);
                const perRound = Math.max(1, Math.round(e.projectiles.length / Math.max(1, e.rounds || 1)));
                let last = 0, flankFloatShown = false;
                e.projectiles.forEach((p, i) => {
                    const delay = Math.floor(i / perRound) * BURST_GAP / this.speed;
                    const d = Math.hypot(p.to.x - e.muzzle.x, p.to.y - e.muzzle.y, p.to.h - e.muzzle.h);
                    const travel = Math.hypot(p.to.x - tracerFrom.x, p.to.y - tracerFrom.y, p.to.h - tracerFrom.h);
                    last = Math.max(last, delay + travel / tracerSpeed);
                    fx.tracer(tracerFrom, p.to, color, { delay, speed: tracerSpeed, light: i === 0, onArrive: () => {
                        const family=p.kind==='voxel'?materialById(p.material ?? g.battle?.store.get(p.voxel?.x, p.voxel?.y, p.voxel?.z) ?? 0).family||'stone':p.kind==='unit'?'unit':null;
                        if(p.kind==='voxel'&&p.voxel?.part!=null)g.voxelView?.addImpact?.(p.to,p.voxel.part);
                        else if(p.kind==='voxel'&&p.voxel){g.battle?.store.addImpact?.(p.voxel.x,p.voxel.y,p.voxel.z,impactFace(p.voxel,p.to));g.voxelView?.flush({maxMs:4});}
                        if(family){fx.impact(p.to,family);if(audible&&i%perRound===0)g.audio.play(impactSound(family),{volume:.28});}
                        if (isEnemyShooter && p.kind !== 'unit' && i % perRound === 0) this.cue('miss', { at: { x: p.to.x, y: p.to.y } });
                        if (p.kind === 'unit') {
                            if (p.headshot) fx.float(new THREE.Vector3(p.to.x, p.to.h - 1.6, p.to.y), 'HEADSHOT', '#ffd34d', 20);
                            else if (p.flanked && !flankFloatShown) { flankFloatShown = true; fx.float(new THREE.Vector3(p.to.x, p.to.h - 1.6, p.to.y), 'FLANK!', scheme.near, 18); }
                            if (g.scene && typeof g.scene.shake === 'number') g.scene.shake = Math.max(g.scene.shake, p.headshot ? 0.14 : (w?.pellets > 1 || e.weaponId === 'longrifle') ? 0.11 : 0.05);
                        }
                        for (const q of p.pierced || []) { const k = q.t / Math.max(d, 1e-6); fx.impact({ x: e.muzzle.x + (p.to.x - e.muzzle.x) * k, y: e.muzzle.y + (p.to.y - e.muzzle.y) * k, h: e.muzzle.h + (p.to.h - e.muzzle.h) * k }, 'stone', { exit: true }); }
                    } });
                });
                await this.d(Math.max(CLIP_HOLD.fire, last * this.speed));
                g.firing = false; this.sayMiss(e, shooter);
                if (e.weaponId === 'blunderbuss' && v && (v.unit.side === 'player' || g.isVisible(v.unit))) g.audio.play('shotgunPump', { volume: 0.6 });
                g.voxelView?.flush();
                if (v && !v.out) { if (stepped) await this.stepTo(v, { ...home, ...(step.via ? { via: step.via } : {}) }, 0.22); v.aimHold = null; }
                break;
            }
            case 'melee': {
                const v = this.view(e.unitId), t = this.view(e.targetId);
                if (hiddenEnemy(v) && (!t || hiddenEnemy(t))) break;
                if (v?.unit?.side === 'enemy' && !hiddenEnemy(v) && (g.isVisible ? g.isVisible(v.unit) : true)) {
                    this.setActiveEnemy(e.unitId, `${v.unit.name || 'Hostile'} · melee`, 'attack');
                    const pos = v.worldPosition?.() || new THREE.Vector3(v.unit.x + 0.5, v.unit.z + 1, v.unit.y + 0.5);
                    this.focusEnemyOverview(v.unit, pos, { distance: 18, pitchDeg: 68, speed: 6.8 });
                    fx.calloutRing?.(pos, 0xff5a4a, 0.36);
                    v.pulseAction?.('fire');
                }
                let start, contact;
                if (v && t) {
                    const dx = t.pos.x - v.pos.x, dy = t.pos.z - v.pos.z, distance = Math.hypot(dx,dy) || 1;
                    v.face(dx, dy);
                    v.animator?.play('fire', { restart:true });
                    start = {x:v.pos.x-.5, y:v.pos.z-.5, z:v.visualZ};
                    contact = {...start, x:start.x+.32*dx/distance, y:start.y+.32*dy/distance};
                    await this.slide(v, start, contact, .12);
                }
                if(v&&(v.unit.side==='player'||g.isVisible(v.unit)))g.audio.play('meleeHit',{volume:.5});
                if (t && (t.unit.side === 'player' || g.isVisible(t.unit))) {
                    const p = t.worldPosition();
                    fx.impact({x:p.x, y:p.z, h:p.y+1}, 'unit');
                }
                if (contact) await this.slide(v, contact, start, .18);
                break;
            }
            case 'throw': {
                const v = this.view(e.unitId);
                const pts = e.points || [];
                if (hiddenEnemy(v) && !(pts.length && g.battle?.unitsOf?.('player')?.some?.(p => Math.hypot(p.x - pts.at(-1).x, p.y - pts.at(-1).y) <= 8))) break;
                if (v?.unit?.side === 'enemy' && !hiddenEnemy(v) && (g.isVisible ? g.isVisible(v.unit) : true)) {
                    const name = THROWABLES[e.itemId]?.name || 'THROWING';
                    this.setActiveEnemy(e.unitId, `${v.unit.name || 'Hostile'} · ${name}`, 'attack');
                    if (pts.length) v.face?.(pts.at(-1).x - (v.unit.x + 0.5), pts.at(-1).y - (v.unit.y + 0.5));
                    const pos = v.worldPosition?.() || new THREE.Vector3(v.unit.x + 0.5, v.unit.z + 1, v.unit.y + 0.5);
                    this.focusEnemyOverview(v.unit, pos, { distance: 18, pitchDeg: 68, speed: 6.8 });
                    fx.calloutRing?.(pos, TINT.watch.value.getHex(), 0.36);
                    v.pulseAction?.('throw');
                }
                v?.animator?.play('throw', { restart: true });
                if (v && (v.unit.side === 'player' || g.isVisible(v.unit))) g.audio.play('throwWhoosh', { volume: 0.4 });
                if (pts.length) {
                    const ball = grenadeModel(e.itemId, e.size);
                    g.scene.scene.add(ball);
                    try {
                        let pane = e.glass ? pts.reduce((best, p, i) => Math.hypot(p.x - e.glass[0] - 0.5, p.y - e.glass[1] - 0.5) < Math.hypot(pts[best].x - e.glass[0] - 0.5, pts[best].y - e.glass[1] - 0.5) ? i : best, 0) : -1;
                        await this.animate(0.34 / this.speed, k => {
                            const f = k * (pts.length - 1);
                            if (pane >= 0 && f >= pane) { fx.impact(pts[pane], 'glass'); g.audio.play(impactSound('glass'), { volume: 0.55 }); g.voxelView?.flush(); pane = -1; }
                            const i0 = Math.min(pts.length - 1, Math.floor(f));
                            const i1 = Math.min(pts.length - 1, i0 + 1);
                            const frac = f - i0;
                            const p0 = pts[i0], p1 = pts[i1];
                            ball.position.set(p0.x + (p1.x - p0.x) * frac, p0.h + (p1.h - p0.h) * frac, p0.y + (p1.y - p0.y) * frac);
                            ball.rotation.set(k * 15, k * 4, k * 6);
                            if (v?.unit?.side === 'enemy' && k > 0.35) this.focusOverview(ball.position.clone(), 5.5);
                        });
                    } finally {
                        g.scene.scene.remove(ball); ball.traverse(o => o.material?.dispose());
                    }
                }
                break;
            }
            case 'strike': {

                const cx = e.bombs.reduce((s, b) => s + b.x, 0) / e.bombs.length, cy = e.bombs.reduce((s, b) => s + b.y, 0) / e.bombs.length;
                const h = e.bombs.reduce((s, b) => s + b.h, 0) / e.bombs.length;
                if (g.options.followCamera) g.scene.glideTo(new THREE.Vector3(cx, h, cy), 5);
                g.overlays?.clearAim?.();
                await Promise.all(e.bombs.map((b, i) => fx.bomb(b, { fall: 0.65 / this.speed, delay: i * 0.08 / this.speed })));
                break;
            }
            case 'explosion': {
                g.audio?.play(explosionSound(e, g.scene.target), { volume: e.of > 1 ? 0.7 / Math.sqrt(e.of) : 0.7 });
                fx.explosion(e, e.radius, e.element); this.shock(e, 2 + e.radius * 3, e.quick ? .28 : .45); g.atmosphere?.blast(e, e.radius, e.element);
                if (e.radius > 0.5 && g.battle?.store.heightAt) g.voxelView?.addScorch?.(e.x, e.y, g.battle.store.heightAt(e.x, e.y, (e.h ?? 1) - 1), e.radius * 0.9);
                this._lastBlast = { x: e.x, y: e.y, h: e.h ?? e.z ?? 1.5, at: performance.now() };
                if (e.quick ? !(this.run > 0) : e.salvo === 0 || !(e.of > 1)) {
                    this.observeAt('alert', e.element && e.element !== 'geo' ? `${e.element} blast` : 'Explosion', e, {
                        dedupeKey: `exp:${Math.floor(e.x)},${Math.floor(e.y)},${Math.floor(e.z)}`
                    });
                }
                const nextT = this.queue[0]?.t;
                const deferFlush = (e.of > 1 && e.salvo < e.of - 1) || nextT === 'explosion' || nextT === 'voxels' || nextT === 'collapse';
                if (!deferFlush) g.voxelView?.flush?.({ maxMs: 16 });
                if (e.quick) { g.scene.shake = Math.max(g.scene.shake || 0, 0.35); this.run = nextT === 'turn' ? 0 : (this.run || 0) + 1; await this.d(Math.max(0.025, 0.11 - this.run * 0.004)); }
                else if (!(e.of > 1) || e.salvo === e.of - 1) await this.d(0.15);
                break;
            }
            case 'smoke': fx.syncField(g.battle.field); g.audio?.play?.('smokePop', { at: e }); break;
            case 'voxels': {
                const destroyed = [], priority = new Set();
                let roadTouched = false;
                const roadZMax = (g.battle?.mission?.meta?.streetDatum ?? 1) + 1;
                for (const raw of e.changes || []) {
                    const x = raw[0] ?? raw.x, y = raw[1] ?? raw.y, z = raw[2] ?? raw.z;
                    const before = raw[3] ?? raw.before, after = raw[4] ?? raw.after;
                    priority.add(`${Math.floor(x / CHUNK)},${Math.floor(y / CHUNK)},${Math.floor(z / CHUNK)}`);
                    if (before !== 0 && after === 0 && materialById(before).render !== 'none') destroyed.push({ x, y, z, before });
                    if (z <= roadZMax && (before === MAT.asphalt || before === MAT.road_mark || after === MAT.asphalt || after === MAT.road_mark)) roadTouched = true;
                }
                const blastOrigin = this._lastBlast && (performance.now() - this._lastBlast.at) < 1500 ? this._lastBlast : null;
                const glass = destroyed.find(c => materialById(c.before).family === 'glass');
                if (glass) this.cue('glassShatter', { at: glass });
                const stride = Math.max(1, Math.ceil(destroyed.length / 16));
                for (let i = 0; i < destroyed.length; i += stride) {
                    const c = destroyed[i];
                    fx.debris({ x: c.x + 0.5, y: c.y + 0.5, h: c.z + 0.5 }, materialById(c.before), blastOrigin);
                }
                g.voxelView?.flush?.({ maxMs: 16, priority });
                if (roadTouched && g.roadMarks && g.battle) g.roadMarks.build(g.battle.store, g.battle.mission?.visual?.roadPaint, { streetDatum: g.battle.mission?.meta?.streetDatum ?? 1, overpass: g.battle.mission?.meta?.terrain?.overpassBuilt || g.battle.mission?.meta?.terrain?.overpass || g.battle.mission?.meta?.backdrop?.overpass || null, parkingLots: g.battle.mission?.meta?.backdrop?.parkingLots || null });
                break;
            }
            case 'collapse':
                g.audio.play('collapse',{volume:.65});
                if (this.queue[0]?.t !== 'voxels') g.voxelView?.flush?.({ maxMs: 16 });
                if (e.fallen?.[0]) {
                    const f0 = e.fallen[0];
                    fx.float(new THREE.Vector3(f0.x ?? 0, f0.to ?? 1, f0.y ?? 0), e.removed > 9 ? `COLLAPSE ×${e.removed}` : 'COLLAPSE', scheme.near, e.removed > 30 ? 30 : 22);
                    this.observeAt('alert', 'Structural collapse', { x: f0.x, y: f0.y, z: f0.to ?? 1 }, { dedupeKey: 'collapse' });
                } else {
                    fx.float(new THREE.Vector3(0, 1, 0), 'COLLAPSE', scheme.near, 22);
                }
                g.scene.shake = Math.min(1.4, 0.6 + e.removed * 0.01); this.run = 0;
                if (e.fallen?.[0]) { const f = e.fallen[Math.floor(e.fallen.length / 2)], at = { x: f.x, y: f.y, h: (f.to ?? 1) + 1 }; this.shock(at, 6 + Math.min(12, e.removed * .2), .3); g.atmosphere?.collapse(at, e.removed); }
                if (e.fallen?.[0]?.box && g.voxelView?.drop) {
                    let n = 0; g.voxelView.flush?.({ maxMs: 40 });
                    const down = g.voxelView.drop(e.fallen, { speed: this.speed, land: at => { if (n++ % 2 === 0) fx.cloud(at); if (n % 5 === 0) g.scene.shake = Math.max(g.scene.shake || 0, 0.3); } });
                    await Promise.race([down, this.d(this.queue.some(q => q.t === 'explosion') ? 0.45 : 1.7)]);
                } else await this.d(0.25);
                break;
            case 'vines': g.refreshHazards?.(); if (e.grown.length) g.hud.log(`The vines gain ${e.grown.length} squares.`, '', { tactical: true, kind: 'alert' }); if (e.burnt.length) g.hud.log(`Fire takes ${e.burnt.length} squares of vine. They will grow back faster.`, '', { tactical: true, kind: 'alert' }); break;
            case 'hazard': await this.hazard(e, g, fx); break;
            case 'toll': { g.voxelView?.addBite?.(e.spots); const lost = e.spots.filter(s => s.broke).length; if (lost) g.hud.log(`${WEATHER_TOLL[e.weather]?.bite || 'The weather brought down'} ${lost === 1 ? 'something' : `${lost} things`} nearby.`, '', { tactical: true, kind: 'alert' }); break; }
            case 'corrode': { const v = this.view(e.unitId); if (v && !hiddenEnemy(v)) { fx.float(v.worldPosition(), `-${e.amount} ARMOUR`, '#d6e26a', 14); v.drawBar(); } break; }
            case 'elements': g.voxelView.flush(); fx.syncField(g.battle.field); if(e.element)g.audio.play(explosionSound({...e,x:e.changes?.[0]?.x||0,y:e.changes?.[0]?.y||0},g.scene.target),{volume:.35}); break;
            case 'door': {
                const v=this.view(e.unitId);
                if(v&&(v.unit.side==='player'||g.isVisible(v.unit)))g.audio.play(e.kicked?'doorKick':'doorOpen',{volume:.5});
                if(v?.unit?.side==='enemy') {
                    if (!hiddenEnemy(v)) this.observeAt('intel', e.kicked ? 'Door breached' : 'Door opened', v.unit, { dedupeKey: `door:${e.unitId}` });
                    else {
                        const heardDoor = this.nearestListener(v.unit, 16);
                        if (heardDoor) {
                            const dir = compassDirection(heardDoor.unit, v.unit);
                            this.observeAt('noise', `${e.kicked ? 'Breach' : 'Door'} heard near ${heardDoor.unit.name || 'squad'} (${dir})`, v.unit, { estimated: true, unitId: e.unitId, suffix: ' (~est)', dedupeKey: `door:${e.unitId}` });
                        }
                    }
                }
                if(e.kicked){v?.animator?.play('vault',{restart:true});fx.float(v?.worldPosition()||new THREE.Vector3(),'KICK!',scheme.near,22);g.scene.shake=.18;await this.d(.3);}
                g.voxelView.flush();
                break;
            }
            case 'damage': {
                const v = this.view(e.unitId); if (!v) break;
                if (!g.isVisible(v.unit) && v.unit.side === 'enemy') break;
                if (v.unit.side === 'player' && e.source && g.isVisible) {
                    const src = g.battle?.unit?.(e.source);
                    if (src && src.side === 'enemy' && !g.isVisible(src)) this.observeUnknownHit(v.unit, src);
                }
                let sum = e.amount || 0, spot = e.part; while (e.amount && this.queue[0]?.t === 'damage' && this.queue[0].unitId === e.unitId && this.queue[0].source === e.source && this.queue[0].amount && !this.queue[0].element && !e.element) { const n = this.queue.shift(); sum += n.amount; if (n.part !== spot) spot = null; }
                const dmgLabel = sum ? (PART_LABEL[spot] ? `-${sum} ${PART_LABEL[spot]}` : `-${sum}`) : 'ARMOR';
                fx.float(v.worldPosition(), dmgLabel, e.element ? ELEMENT_COLORS[e.element] : (e.amount ? '#ff8a8a' : '#cfd8dc'), e.amount ? 18 : 14);
                v.drawBar();
                if (e.amount) { v.animator?.play('hit', { restart: true }); v.pulseAction?.('hit'); const by = g.battle?.unit?.(e.source); if (by) v.jolt?.(v.pos.x - by.x - .5, v.pos.z - by.y - .5, .1 + e.amount * .018); }
                g.audio?.play?.(e.amount ? 'damage' : 'armourHit', { at: v.unit });
                break;
            }
            case 'disabled': { const v = this.view(e.unitId); if (v) fx.float(v.worldPosition().add(new THREE.Vector3(0, 0.4, 0)), `${PART_LABEL[e.part] || e.part} DISABLED`, '#ffb74d', 14); break; }
            case 'heal': { const v=this.view(e.unitId); if(hiddenEnemy(v)){v.drawBar();break;} if(v) {v.drawBar(); fx.float(v.worldPosition(),`+${e.amount} HP`,scheme.accent,20);if(v.unit.side==='player'||g.isVisible?.(v.unit))g.audio.play('heal',{volume:.4});} await this.d(0.2); break; }
            case 'death': { const v = this.view(e.unitId); if(hiddenEnemy(v)){v.animator?.play('down');v.drawBar();break;} if (v) { const p=v.worldPosition();v.animator?.play('down'); v.drawBar(); fx.defeat(p,v.unit.drone);g.audio?.play?.('death',{at:v.unit});fx.float(p, v.unit.side === 'player' ? 'KIA' : v.unit.drone ? 'DRONE DOWN' : 'KILLED', '#ff5252', 20); } await this.d(CLIP_HOLD.down); break; }
            case 'extract': { const v = this.view(e.unitId); if (v) { fx.float(v.worldPosition(), e.item ? 'PACKAGE EXTRACTED' : 'EXTRACTED', scheme.accent, 18);g.audio.play('extract',{volume:.45}); await this.d(0.35); v.setVisible(false); } g.overlays.showObjective(g.battle); break; }
            case 'recover': { const v = this.view(e.unitId); if (v) {fx.float(v.worldPosition(), `${(e.label || 'ITEM').toUpperCase()} RECOVERED`, scheme.accent, 18);g.audio.play('recover',{volume:.45});} g.overlays.showObjective(g.battle); await this.d(0.3); break; }
            case 'drop': {
                const v = this.view(e.unitId);
                if (v) fx.float(v.worldPosition(), `${(e.label || 'ITEM').toUpperCase()} DROPPED`, '#ffc845', 16);
                if (e.collapse) {
                    if (v?.unit) this.observeAt('alert', `${e.label || 'Package'} fell`, v.unit, { dedupeKey: `drop:${e.unitId}` });
                    else g.hud.log(`${e.label || 'The package'} fell with the floor.`, '', { tactical: true, kind: 'alert' });
                }
                g.overlays.showObjective(g.battle);
                break;
            }
            case 'zone': g.overlays.showObjective(g.battle); g.hud.log('The objective zone collapsed to the floor below.', '', { tactical: true, kind: 'alert' }); break;
            case 'objective': if (e.kind !== 'hold' || (!e.contested && e.held >= e.rounds)) this.cue('uiObjective'); if (e.kind === 'hold') g.hud.log(e.contested ? `Zone contested — held ${e.held}/${e.rounds}` : `Zone held ${e.held}/${e.rounds}`, '', { tactical: true, kind: 'intel' }); break;
            case 'status': { const v = this.view(e.unitId); if (v?.model && e.statusId === 'floored') { v.model.floored = true; if (!hiddenEnemy(v)) g.audio?.play?.('fall', { at: v.unit, volume: .5 }); } if (v && e.statusId !== 'shaken' && (v.unit.side === 'player' || g.isVisible(v.unit))) fx.float(v.worldPosition().add(new THREE.Vector3(0, 0.3, 0)), (STATUS_DEFS[e.statusId]?.name || String(e.statusId || '').replace(/_/g, ' ')).toUpperCase(), '#ffe08a', 14); break; }
            case 'stress': { const v = this.view(e.unitId); if (v) { v.drawBar(); if (e.breakdown) { g.audio?.play?.('stressHit'); fx.float(v.worldPosition(), 'BREAKDOWN', '#c38bff', 22); await this.d(0.4); } } break; }
            case 'stand': { const v = this.view(e.unitId); if (v?.model) v.model.floored = false; break; }
            case 'windup': case 'windbreak': {
                const v = this.view(e.unitId); g.refreshHazards?.(); if (!v || hiddenEnemy(v)) break;
                fx.float(v.worldPosition().add(new THREE.Vector3(0, 0.4, 0)), e.t === 'windbreak' ? 'INTERRUPTED' : e.abilityId === 'batter' ? 'LOWERS ITS HEAD' : 'DRAWS BREATH', e.t === 'windbreak' ? scheme.accent : '#ffb347', 20);
                if (e.t === 'windup') g.hud.log(`${v.unit.name}: ${ABILITIES[e.abilityId].name} next turn.`, '', { tactical: true, kind: 'alert' });
                await this.d(0.45); break;
            }
            case 'reaction': {
                const v = this.view(e.watcherId); if (hiddenEnemy(v)) break;
                if (v) {
                    if (v.unit.side === 'enemy' && (g.isVisible ? g.isVisible(v.unit) : true)) {
                        this.setActiveEnemy(e.watcherId, `${v.unit.name || 'Hostile'} · overwatch!`, 'shoot');
                        const pos = v.worldPosition?.() || new THREE.Vector3(v.unit.x + 0.5, v.unit.z + 1, v.unit.y + 0.5);
                        this.focusEnemyOverview(v.unit, pos, { distance: 18, pitchDeg: 68, speed: 7.2 });
                        fx.calloutRing?.(pos, TINT.watch.value.getHex(), 0.38);
                    }
                    fx.float(v.worldPosition(), 'OVERWATCH!', scheme.near, 18);
                    if (v.unit.side === 'player' || g.isVisible?.(v.unit)) g.audio.play('overwatch', { volume: 0.35 });
                }
                g.refreshOverwatch?.();
                await this.d(0.12);
                break;
            }
            case 'discovery': {
                e.unitIds.forEach(id => g.discoveryVisible.add(id));
                g.updateEnemyVisibility();
                g.hud.banner('ENEMY CONTACT', 'SCATTERING TO COVER', 'enemy');
                g.ambience?.setCombat?.(true);
                const firstU = e.unitIds.map(id => g.battle?.unit?.(id)).find(Boolean);
                if (firstU && g.hud?.observe) {
                    this.observeAt('contact', e.unitIds.length > 1 ? `${e.unitIds.length} hostiles spotted` : 'Enemy group spotted', firstU, {
                        suffix: ' — scattering',
                        dedupeKey: `disc:${e.unitIds[0]}`
                    });
                } else {
                    g.hud.log('Enemy group spotted — scattering to cover.', '', { tactical: true, kind: 'contact' });
                }
                g.audio.play('contactAlert', { volume: .4 });
                await this.d(.32);
                break;
            }
            case 'wait': this.view(e.unitId)?.animator?.play('idle');break;
            case 'alert': for (const id of e.unitIds) { const v = this.view(id); if (v && g.isVisible(v.unit)) fx.float(v.worldPosition(), '!', '#ff5252', 30); } break;

            case 'heard': { let shown = 0; for (const id of e.unitIds) { const v = this.view(id); if (v && g.isVisible(v.unit) && !v.unit.alerted) { fx.float(v.worldPosition(), '?', scheme.near, 28); shown++; } } if (shown) g.hud.log(`${shown} hostile${shown > 1 ? 's' : ''} heard that and ${shown > 1 ? 'are' : 'is'} coming to look.`, '', { tactical: true, kind: 'intel' }); break; }
            case 'scan': {
                g.sightings.showScan(e, g);
                g.audio?.play?.('scanPing');
                if (e.contacts.length && g.hud?.observe) {
                    for (const c of e.contacts) {
                        this.observeAt('intel', c.drone ? 'Recon scan: drone' : 'Recon scan: contact', c, {
                            estimated: e.sense !== 'trace',
                            suffix: e.sense === 'trace' ? '' : ' (~est)',
                            dedupeKey: `scan:${c.x},${c.y},${c.z}`
                        });
                    }
                } else {
                    g.hud.log(e.contacts.length ? `${THROWABLES[e.itemId]?.name || 'Recon Scan'}: ${e.contacts.length} contact${e.contacts.length > 1 ? 's' : ''} within ${e.range} tiles ${e.sense === 'trace' ? '' : '(approximate positions)'}.` : `${THROWABLES[e.itemId]?.name || 'Recon Scan'}: no contacts within ${e.range} tiles.`, '', { tactical: true, kind: 'intel' });
                }
                await this.d(0.3);
                break;
            }
            case 'vision': g.onVision(e.cells);break;
            case 'reveal': g.onReveal(e.roomId); break;
            case 'fall': {
                const v = this.view(e.unitId);
                if (hiddenEnemy(v)) { if (e.to >= 0) v.setCell(v.unit.x, v.unit.y, e.to); break; }
                if (v) {
                    v.animator?.play('hit', { restart: true });
                    g.audio?.play?.('fall', { at: v.unit });
                    if (e.to >= 0 && Math.abs((v.pos?.y ?? e.from + 1) - (e.to + 1)) > 0.25) {
                        const startZ = (v.pos?.y ?? e.from + 1) - 1;
                        await this.animate(0.24 / this.speed, k => {
                            v.setCell(v.unit.x, v.unit.y, startZ + (e.to - startZ) * (k * k));
                        });
                    } else if (e.to >= 0) {
                        v.setCell(v.unit.x, v.unit.y, e.to);
                    }
                    if (e.to >= 0 && fx) {
                        fx.debris({ x: v.unit.x + 0.5, y: v.unit.y + 0.5, h: e.to + 1.05 }, materialById(g.battle.store.get(v.unit.x, v.unit.y, e.to)));
                        if (e.damage > 0) fx.float(v.worldPosition(), `FALL -${e.damage}`, '#ffb74d', 17);
                    }
                    g.scene.shake = Math.max(g.scene.shake || 0, 0.16);
                }
                await this.d(0.16);
                break;
            }
            case 'breach': g.audio?.play?.('breachCharge'); fx.float(this.view(e.unitIds[0])?.worldPosition() || new THREE.Vector3(), 'BREACH!', scheme.near, 24); break;
            case 'overwatch': {
                const v = this.view(e.unitId);
                if (v?.unit?.side === 'enemy' && !hiddenEnemy(v) && (g.isVisible ? g.isVisible(v.unit) : true)) {
                    this.setActiveEnemy(e.unitId, `${v.unit.name || 'Hostile'} · overwatch`, 'move');
                    this.observeAt('intel', 'Overwatch set', v.unit, { dedupeKey: `ow:${v.id}` });
                    this.focusEnemyOverview(v.unit, v.worldPosition?.() || new THREE.Vector3(v.unit.x + 0.5, v.unit.z + 1, v.unit.y + 0.5), { distance: 18, pitchDeg: 68, speed: 6.5 });
                }
                v?.animator?.play('hunker');
                if (v && (v.unit.side === 'player' || g.isVisible(v.unit))) g.audio.play('overwatch', { volume: 0.35 });
                g.refreshOverwatch?.();
                break;
            }
            case 'overwatchCancel': { const v = this.view(e.unitId); if (v) fx.float(v.worldPosition().add(new THREE.Vector3(0, 0.3, 0)), 'WATCH BROKEN', '#9fd8ff', 14); g.refreshOverwatch?.(); break; }
            case 'ability': {
                const v = this.view(e.unitId);
                if (v) {
                    if (v.unit.side === 'enemy' && !hiddenEnemy(v) && (g.isVisible ? g.isVisible(v.unit) : true)) {
                        this.setActiveEnemy(e.unitId, `${v.unit.name || 'Hostile'} · ${(ABILITIES[e.abilityId]?.name || e.abilityId || 'Ability')}`, 'attack');
                        this.focusEnemyOverview(v.unit, v.worldPosition?.() || new THREE.Vector3(v.unit.x + 0.5, v.unit.z + 1, v.unit.y + 0.5), { distance: 18, pitchDeg: 68, speed: 6.5 });
                        v.pulseAction?.('throw');
                    }
                    fx.float(v.worldPosition(), String(ABILITIES[e.abilityId]?.name || e.abilityId || '').toUpperCase(), '#7fdbff', 16);
                }
                break;
            }
            case 'formation': {
                const f = e.formation; const tpl = FORMATIONS[f?.template || e.template];
                if (e.action === 'declare' && f) for (const id of f.members) { const v = this.view(id); if (v) fx.float(v.worldPosition(), tpl.name.toUpperCase(), '#80cbc4', 14); }
                if (e.action === 'dissolve') g.log(`${tpl?.name || 'Formation'} dissolved (${e.why})`);
                if (e.action === 'broken') g.log('Formation cohesion broken');
                break;
            }
            case 'marker': {
                if (e.action === 'put' && e.marker?.source === 'manual') {
                    const chat = formatMarkerChat(g.battle?.mission, e.marker, g.battle);
                    g.hud?.observe?.({ ...chat, dedupeKey: `mark:${e.marker.id}` });
                    fx?.calloutRing?.(
                        new THREE.Vector3(e.marker.x + 0.5, e.marker.z + 1.05, e.marker.y + 0.5),
                        MARK_COLORS[e.marker.color] || 0x5fe0ff,
                        0.9,
                        1.1
                    );
                    g.audio?.play?.('uiSelect', { volume: 0.25 });
                }
                break;
            }
            case 'owners': {
                if (!g.selected || !g.controllable?.(g.selectedUnit?.())) {
                    const mine = g.battle?.unitsOf?.('player')?.find(u => g.controllable(u));
                    if (mine) g.select(mine.id);
                }
                break;
            }
            case 'turn': this.setActiveEnemy(null); g.audio?.play?.(e.side === 'enemy' ? 'uiTurnEnemy' : 'uiTurnPlayer'); g.onTurn(e); await this.d(0.18); break;
            case 'aiAdapt': {
                const top = e.shifts?.[0] ? `${e.shifts[0].key.replace(/([A-Z])/g, ' $1').trim()} ×${e.shifts[0].to}` : '';
                const tags = e.detected?.length ? e.detected.slice(0, 2).join(', ') : '';
                const msg = `Hostile AI adapted${tags ? ` (${tags})` : ''}${top ? ` → ${top}` : ''}`;
                g.hud?.log?.(msg);
                g.hud?.toast?.(msg);
                break;
            }
            case 'outcome': g.ambience?.stopMusic?.(); g.audio?.play?.(e.winner === 'player' ? 'uiVictory' : 'uiDefeat'); g.onOutcome(e); break;
            case 'spawn': {
                await g.onSpawn(e); const v = this.view(e.unitId); if (!v) break;
                if (e.from) { const old = this.view(e.from); if (old) { old.setVisible(false); old.gone = true; } if (v.model) v.model.fallAmt = 1; }
                if (v.unit.side === 'player' || g.isVisible(v.unit)) { fx.float(v.worldPosition(), e.risen ? 'GETS UP' : 'SPAWNED', e.risen ? '#a9cf7a' : '#b388ff', 16); if (e.risen) await this.d(0.5); }
                break;
            }
            case 'burst': g.audio?.play?.(e.item === 'vortex_jar' ? 'anemoBurst' : 'smokePop', { at: e }); fx.burst(e, e.radius, e.item); await this.d(0.15); break;
            case 'leap': {
                const v = this.view(e.unitId); if (!v) break;
                g.audio.play('throwWhoosh', { volume: 0.5 });
                await this.animate(0.5 / this.speed, k => { v.setCell(e.from.x + (e.to.x - e.from.x) * k, e.from.y + (e.to.y - e.from.y) * k, e.from.z + (e.to.z - e.from.z) * k + Math.sin(Math.PI * k) * (4 + Math.abs(e.to.z - e.from.z) * 0.4)); });
                v.setCell(e.to.x, e.to.y, e.to.z); g.scene.shake = 0.8;
                break;
            }
            case 'arc': case 'bore': {
                const at = p => new THREE.Vector3(p.x, p.h, p.y);
                fx.shotLine(at(e.from), at(e.to), e.t === 'arc' ? 0xa9d8ff : 0xffb46a, 0.3);
                await this.d(0.05);
                break;
            }
            case 'splinters': for (const p of e.to) fx.tracer(new THREE.Vector3(e.from.x, e.from.h + 1, e.from.y), new THREE.Vector3(p.x, p.h, p.y), 0xd9d2c4); g.audio.play('glassShatter', { at: e.from, volume: 0.4 }); await this.d(0.18); break;
            case 'fuse': fx.calloutRing({ x: e.x, y: e.y, h: e.h }, TINT.watch.value.getHex(), 0.8, e.radius); g.refreshHazards?.(); await this.d(0.2); break;
            case 'spoils': { const v = this.view(e.unitId); if (v) { v.drawBar(); fx.float(v.worldPosition(), [e.ap ? `+${e.ap} AP` : '', e.hp ? `+${e.hp} HP` : '', e.armor ? `+${e.armor} ARMOUR` : ''].filter(Boolean).join('  '), scheme.accent, 18); } g.hud?.refresh?.(); await this.d(0.2); break; }
            case 'pulse': if (hiddenEnemy(this.view(e.unitId))) break; if (e.howl) { g.scene.shake = .9; this.shock({ x: e.x + .5, y: e.y + .5 }, e.radius + 3, .5, e.unitId); g.atmosphere?.ring({ x: e.x + .5, y: e.y + .5, h: e.z + 1.6 }, e.radius); } if (e.lamp) g.atmosphere?.pull({ x: e.x + .5, y: e.y + .5, h: e.z + 1.8 }, e.radius); fx.calloutRing({ x: e.x + 0.5, y: e.y + 0.5, h: e.z + 1.1 }, e.lamp ? 0xffdf9a : 0xe8d9a8, 0.7, e.radius); await this.d(0.15); break;
            case 'fixed': { const v = this.view(e.unitId); if (v) { v.drawBar(); fx.float(v.worldPosition(), ({ stim: '+1 AP', plate_patch: 'ARMOUR PATCHED', salts: 'STEADIED' })[e.itemId] || '', scheme.accent, 15); } g.hud?.refresh?.(); break; }
            case 'mended': { const v = this.view(e.unitId); if (v) { v.drawBar(); fx.float(v.worldPosition(), `${PARTS_TEXT[e.part] || e.part} MENDED`, scheme.accent, 15); } break; }
            case 'blink': {
                const v = this.view(e.unitId);
                if (v && !hiddenEnemy(v)) {
                    fx.calloutRing({ x: e.from.x + 0.5, y: e.from.y + 0.5, h: e.from.z + 1.1 }, 0xcfd6d8, 0.4);
                    v.setCell(e.to.x, e.to.y, e.to.z); v.drawBar();
                    fx.calloutRing({ x: e.to.x + 0.5, y: e.to.y + 0.5, h: e.to.z + 1.1 }, 0xffffff, 0.5);
                } else v?.setCell(e.to.x, e.to.y, e.to.z);
                await this.d(0.2);
                break;
            }
            case 'debug': { const v = this.view(e.unitId); if (v) { v.snap(); v.drawBar(); if (e.op === 'heal' && !v.unit.dead) v.animator?.play('idle'); } break; }
            case 'reload': {
                const v = this.view(e.unitId);
                if (v) {
                    if (v.unit.side === 'enemy' && !hiddenEnemy(v) && (g.isVisible ? g.isVisible(v.unit) : true)) {
                        this.setActiveEnemy(e.unitId, `${v.unit.name || 'Hostile'} · reloading`, 'move');
                        this.focusEnemyOverview(v.unit, v.worldPosition?.() || new THREE.Vector3(v.unit.x + 0.5, v.unit.z + 1, v.unit.y + 0.5), { distance: 18, pitchDeg: 68, speed: 6.5 });
                    }
                    fx.float(v.worldPosition(), 'RELOAD', '#b0bec5', 14);
                    if (v.unit.side === 'player' || g.isVisible(v.unit)) g.audio.play(weaponHandlingSound(e.weaponId), { volume: 0.6 });
                }
                break;
            }
        }
        if (clip && e.t !== 'move' && e.t !== 'shot' && e.t !== 'damage' && e.t !== 'death') void clip;
        if (!this.deferSettle || ['turn', 'outcome', 'damage', 'aiAdapt'].includes(e.t)) g.hud.refresh();
    }
}

function faceVec(u) { const m = { n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0], nw: [-1, -1] }[u.facing] || [0, 1]; return [m[0], 0, m[1]]; }
