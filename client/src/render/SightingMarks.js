import * as THREE from 'three';
import { castOf, plainCast, traceBody, guessArea } from './Trace.js';
import { describeLocation } from '../../../shared/mission/BuildingTags.js';

const FLASH = 2.4, MAX_AGE = 3, SHARP_AGE = 2;
const UI_FONT = '"Barlow Semi", "Segoe UI", system-ui, sans-serif';
const signTexture = (text, color = '#ff5a4a') => {
    if (typeof document === 'undefined') {
        const t = new THREE.DataTexture(new Uint8Array([255, 90, 74, 220]), 1, 1, THREE.RGBAFormat);
        t.needsUpdate = true; return t;
    }
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = text === '!' ? '#e8503f' : 'rgba(13,17,21,0.92)'; g.fillRect(34, 26, 60, 68);
    g.beginPath(); g.moveTo(52, 93); g.lineTo(76, 93); g.lineTo(64, 108); g.closePath(); g.fill();
    g.font = `bold 54px ${UI_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = text === '!' ? '#fff' : color; g.fillText(text, 64, 63);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
};
export const guessRadius = (age, r = 0) => Math.min(5, Math.max(r, 1.2) + age * 1.4);
const numberOf = id => [...String(id)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

export class SightingMarks {
    constructor(scene) {
        this.scene = scene; this.group = new THREE.Group(); this.group.renderOrder = 30; this.group.userData.noAO = true; scene.scene.add(this.group);
        this.seen = new Map(); this.visible = new Set(); this.flashes = []; this.ghosts = new Map();
        this.key = null; this.textures = { bang: signTexture('!'), ask: signTexture('?') };
    }
    clear() {
        for (const f of this.flashes) this.dispose(f.group);
        for (const g of this.ghosts.values()) this.dispose(g.group);
        this.flashes = []; this.ghosts.clear(); this.seen.clear(); this.visible.clear(); this.key = null; this.clearScan();
    }
    dispose(group) { this.group.remove(group); for (const o of [...group.children]) { if (o.free) o.free(); else if (o.isSprite) o.material.dispose(); } }
    sign(tex, scale = 0.5) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })); s.scale.set(scale, scale, 1); s.renderOrder = 62; return s; }

    body(id, at) {
        const model = this.game?.views?.get?.(id)?.model, o = traceBody(castOf(model) || plainCast(), numberOf(id));
        o.position.set(at.x + 0.5, at.z + 1, at.y + 0.5); return o;
    }
    area(at, r) {
        const o = guessArea(this.game?.battle?.store, at.x + 0.5, at.y + 0.5, at.z, r), sign = this.sign(this.textures.ask, 0.44); sign.position.set(at.x + 0.5, at.z + 1.7, at.y + 0.5);
        const group = new THREE.Group(); group.add(o, sign); return { group, strong: o.strong, sign };
    }

    update(game, time, dt) {
        const b = game.battle; this.game = game;
        if (!b) { this.group.visible = false; return; }
        this.group.visible = true;
        const key = `${b.seq}:${game.visualInterior?.size ?? 0}:${b.round}`;
        if (key !== this.key) { this.key = key; this.refresh(game); }
        if (this.scan && b.round > this.scan.until) this.clearScan();
        if (game.cameraDirector?.active && game.cameraDirector.phase !== 'prepare') { this.group.visible = false; return; }
        for (let i = this.flashes.length - 1; i >= 0; i--) {
            const f = this.flashes[i]; f.t += dt; const k = f.t / FLASH;
            if (k >= 1) { this.dispose(f.group); this.flashes.splice(i, 1); continue; }
            f.strong.value = Math.min(1, k * 8) * (1 - k * k); f.sign.material.opacity = k < 0.75 ? 1 : (1 - k) / 0.25;
        }
        const breath = 0.86 + 0.14 * Math.sin(time * 3.1);
        for (const g of this.ghosts.values()) { g.t = Math.min(1, (g.t || 0) + dt * 3); g.strong.value = g.t * breath * (g.sharp ? 1 - g.age * 0.3 : 0.95 - g.age * 0.15); }
        for (const g of this.scan?.groups || []) { g.t = Math.min(1, g.t + dt * 3); g.strong.value = g.t * breath; }
    }
    refresh(game) {
        this.game = game; const b = game.battle, now = new Set(), lost = [];
        for (const e of b.units) {
            if (e.side === 'player' || e.extracted) continue;
            if (e.dead || e.hp <= 0) { this.drop(e.id); this.seen.delete(e.id); continue; }
            if (!game.isVisible(e)) continue;
            now.add(e.id);
            if (!this.visible.has(e.id)) this.flash(e, game);
            this.seen.set(e.id, { x: e.x, y: e.y, z: e.z, round: b.round, drone: !!e.drone });
            this.drop(e.id);
        }
        for (const id of this.visible) if (!now.has(id) && this.seen.has(id)) lost.push(id);
        if (lost.length) this.sharpen(lost);
        for (const [id, s] of this.seen) {
            if (now.has(id)) continue;
            if (b.round - s.round >= MAX_AGE) { this.drop(id); this.seen.delete(id); continue; }
            this.ghost(id, s, b.round - s.round);
        }
        this.visible = now;
    }
    sharpen(ids) { const set = new Set(ids); for (const [id, s] of this.seen) s.sharp = set.has(id); }

    flash(e, game = null) {
        if (game) this.game = game;
        const group = new THREE.Group(), body = this.body(e.id, e), sign = this.sign(this.textures.bang, 0.54); sign.position.set(e.x + 0.5, e.z + (e.drone ? 2.8 : 3.15), e.y + 0.5);
        group.add(body, sign); this.group.add(group); this.flashes.push({ group, strong: body.strong, sign, t: 0, z: e.z });
        if (game?.hud?.observe && game.battle?.mission) {
            const loc = describeLocation(game.battle.mission, e, { estimated: false });
            const label = e.drone ? 'Drone spotted' : `${e.name || 'Hostile'} spotted`;
            const prefix = `${label} ${loc.locationPreposition} `;
            game.hud.observe({
                kind: 'contact',
                prefix,
                tag: loc.tag,
                suffix: '',
                text: `${prefix}${loc.tag}`,
                location: { ...loc.focus, buildingId: loc.buildingId, tag: loc.tag, tagCode: loc.tagCode, floorName: loc.floorName, phrase: loc.phrase, estimated: false },
                dedupeKey: `spot:${e.id}:${loc.buildingId || loc.tag}:${loc.floorName}`
            });
        }
    }
    ghost(id, s, age) {
        const sharp = !!s.sharp && age < SHARP_AGE, key = `${s.x},${s.y},${s.z}:${sharp ? 'body' : age}`, old = this.ghosts.get(id);
        if (old?.key === key) { old.age = age; return; }
        if (old) this.dispose(old.group);
        let mark; if (sharp) { const body = this.body(id, s), group = new THREE.Group(); group.add(body); mark = { group, strong: body.strong }; } else mark = this.area(s, guessRadius(age, s.r));
        mark.strong.value = 0; this.group.add(mark.group); this.ghosts.set(id, { ...mark, key, age, sharp, z: s.z, t: 0 });
    }
    drop(id) { const g = this.ghosts.get(id); if (g) { this.dispose(g.group); this.ghosts.delete(id); } }

    showSense(contacts, game = this.game) {
        if (game) this.game = game; const b = this.game?.battle, ids = [];
        for (const c of contacts) {
            const id = c.enemyId; if (!id) continue; ids.push(id);
            if (this.visible.has(id)) { this.flash({ id, x: c.x, y: c.y, z: c.z, drone: c.drone }); continue; }
            this.seen.set(id, { x: c.x, y: c.y, z: c.z, round: b?.round ?? 0, drone: !!c.drone });
        }
        if (!ids.length) return;
        this.sharpen(ids); for (const [id, s] of this.seen) if (!this.visible.has(id)) this.ghost(id, s, (b?.round ?? 0) - s.round);
    }
    showGuess(e, game = this.game) {
        if (game) this.game = game; this.clearScan(); this.scan = { until: e.until, groups: [] };
        for (const c of e.contacts) { const m = this.area(c, Math.max(1.2, c.r || 2)); m.strong.value = 0; this.group.add(m.group); this.scan.groups.push({ ...m, z: c.z, t: 0 }); }
    }
    showScan(e, game = this.game) { if (e.sense === 'trace') this.showSense(e.contacts, game); else this.showGuess(e, game); }
    clearScan() { for (const g of this.scan?.groups || []) this.dispose(g.group); this.scan = null; }
}
