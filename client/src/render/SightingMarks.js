import * as THREE from 'three';
import { describeLocation } from '../../../shared/mission/BuildingTags.js';

const RED = 0xff5a4a, FLASH = 2.4, MAX_AGE = 3;
const UI_FONT = '"Barlow Semi", "Segoe UI", system-ui, sans-serif';
const characterOutlineTexture = (kind = 'humanoid', seed = 0) => {
    if (typeof document === 'undefined') {
        const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 230, 255, 90, 82, 160]), 2, 1, THREE.RGBAFormat);
        t.needsUpdate = true;
        return t;
    }
    const isDrone = kind === 'drone';
    const W = 128, H = isDrone ? 128 : 192;
    const body = document.createElement('canvas'); body.width = W; body.height = H;
    const m = body.getContext('2d');
    m.fillStyle = m.strokeStyle = '#fff'; m.lineCap = m.lineJoin = 'round';
    const limb = (w, ...p) => { m.lineWidth = w; m.beginPath(); m.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) m.lineTo(p[i], p[i + 1]); m.stroke(); };
    if (isDrone) {
        m.beginPath(); m.ellipse(64, 66, 25, 14, 0, 0, Math.PI * 2); m.fill();
        limb(7, 64, 62, 26, 46); limb(7, 64, 62, 102, 46);
        limb(6, 8, 42, 44, 42); limb(6, 84, 42, 120, 42);
    } else {
        m.beginPath(); m.ellipse(64, 30, 14, 17, 0, 0, Math.PI * 2); m.fill();
        limb(12, 64, 44, 64, 56);
        m.beginPath(); m.moveTo(40, 62); m.quadraticCurveTo(64, 50, 88, 62); m.lineTo(82, 112); m.quadraticCurveTo(64, 118, 46, 112); m.closePath(); m.fill();
        limb(14, 42, 66, 34, 88, 54, 96); limb(14, 86, 66, 94, 86, 76, 90);
        limb(7, 48, 94, 108, 80);
        limb(19, 55, 110, 51, 144); limb(15, 51, 144, 48, 178); limb(19, 73, 110, 78, 144); limb(15, 78, 144, 81, 178);
    }
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    const ctx = out.getContext('2d'), grow = 2.4;
    for (let i = 0; i < 16; i++) ctx.drawImage(body, Math.cos(i * Math.PI / 8) * grow, Math.sin(i * Math.PI / 8) * grow);
    ctx.globalCompositeOperation = 'source-in'; ctx.fillStyle = '#ff8a7c'; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'destination-out'; ctx.drawImage(body, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = seed % 2 ? 0.3 : 0.26;
    const tint = document.createElement('canvas'); tint.width = W; tint.height = H;
    const tc = tint.getContext('2d'); tc.drawImage(body, 0, 0); tc.globalCompositeOperation = 'source-in'; tc.fillStyle = '#e8503f'; tc.fillRect(0, 0, W, H);
    ctx.drawImage(tint, 0, 0);
    const t = new THREE.CanvasTexture(out);
    t.colorSpace = THREE.SRGBColorSpace;
    t.minFilter = THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    return t;
};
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
const labelTexture = text => {
    if (typeof document === 'undefined') {
        const t = new THREE.DataTexture(new Uint8Array([255, 180, 174, 220]), 1, 1, THREE.RGBAFormat);
        t.needsUpdate = true; return t;
    }
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const g = c.getContext('2d'); g.font = `700 28px ${UI_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(10,12,16,0.78)'; g.fillRect(24, 10, 208, 44); g.fillStyle = '#ffd0ca'; g.fillText(text, 128, 33);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
};

export class SightingMarks {
    constructor(scene) {
        this.scene = scene; this.group = new THREE.Group(); this.group.renderOrder = 30; scene.scene.add(this.group);
        this.seen = new Map();
        this.visible = new Set();
        this.flashes = [];
        this.ghosts = new Map();
        this.key = null; this.textures = { bang: signTexture('!'), ask: signTexture('?') };
        this.silhouetteTextures = {
            humanoid: [characterOutlineTexture('humanoid', 0), characterOutlineTexture('humanoid', 1)],
            drone: [characterOutlineTexture('drone', 0), characterOutlineTexture('drone', 1)]
        };
    }
    clear() {
        for (const f of this.flashes) this.dispose(f.group);
        for (const g of this.ghosts.values()) this.dispose(g.group);
        this.flashes = []; this.ghosts.clear(); this.seen.clear(); this.visible.clear(); this.key = null; this.clearScan?.();
    }
    dispose(group) {
        const shared = new Set([
            ...Object.values(this.textures),
            ...this.silhouetteTextures.humanoid,
            ...this.silhouetteTextures.drone
        ]);
        this.group.remove(group);
        group.traverse(o => {
            if (o.material) {
                if (o.material.map && !shared.has(o.material.map)) o.material.map.dispose();
                o.material.dispose();
            }
        });
    }
    sign(tex, scale = 0.52) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })); s.scale.set(scale, scale, 1); s.renderOrder = 31; return s; }
    silhouette(kind = 'humanoid', opacity = 0.92, seed = 0) {
        const k = kind === 'drone' ? 'drone' : 'humanoid';
        const textures = this.silhouetteTextures[k];
        const s = new THREE.Sprite(new THREE.SpriteMaterial({
            map: textures[seed % textures.length],
            transparent: true,
            opacity,
            depthTest: false,
            depthWrite: false,
            toneMapped: false
        }));
        if (k === 'drone') {
            s.scale.set(0.95, 0.95, 1);
            s.position.y = 1.05;
        } else {
            s.scale.set(1.05, 1.75, 1);
            s.position.y = 0.92;
        }
        s.renderOrder = 30;
        s.userData.characterOutline = true;
        s.userData.noisyOutline = true;
        s.userData.kind = k;
        s.userData.baseScale = [s.scale.x, s.scale.y];
        return s;
    }

    update(game, time, dt) {
        const b = game.battle;
        if (!b) { this.group.visible = false; return; }
        this.group.visible = true;
        const key = `${b.seq}:${game.visualInterior?.size ?? 0}:${b.round}`;
        if (key !== this.key) { this.key = key; this.refresh(game); }
        this.stepScan(game, time);

        if (game.cameraDirector?.active && game.cameraDirector.phase !== 'prepare') { this.group.visible = false; return; }
        const cut = game.cutLevel ?? Infinity;
        const phase = Math.floor(time * 5) % 2;
        for (let i = this.flashes.length - 1; i >= 0; i--) {
            const f = this.flashes[i]; f.t += dt;
            const k = f.t / FLASH;
            if (k >= 1) { this.dispose(f.group); this.flashes.splice(i, 1); continue; }
            const [bw, bh] = f.outline.userData.baseScale || [1.05, 1.75];
            const mul = 1 + Math.sin(Math.min(1, k * 2) * Math.PI) * 0.14;
            f.outline.scale.set(bw * mul, bh * mul, 1);
            f.outline.material.opacity = 0.92 * (1 - k);
            const tex = this.silhouetteTextures[f.kind][phase];
            if (f.outline.material.map !== tex) { f.outline.material.map = tex; f.outline.material.needsUpdate = true; }
            f.sign.material.opacity = k < 0.75 ? 1 : (1 - k) / 0.25;
            f.sign.position.y = (f.kind === 'drone' ? 1.78 : 2.1) + Math.min(1, k * 4) * 0.18;
            f.group.visible = f.z < cut;
        }
        for (const g of this.ghosts.values()) {
            g.group.visible = g.z < cut;
            g.sign.position.y = (g.kind === 'drone' ? 1.65 : 1.98) + Math.sin(time * 2.4) * 0.04;
            g.outline.material.opacity = 0.56 + Math.sin(time * 3.2) * 0.14;
            const tex = this.silhouetteTextures[g.kind][phase];
            if (g.outline.material.map !== tex) { g.outline.material.map = tex; g.outline.material.needsUpdate = true; }
        }
    }
    refresh(game) {
        const b = game.battle, now = new Set();
        for (const e of b.units) {
            if (e.side === 'player' || e.extracted) continue;
            if (e.dead || e.hp <= 0) { this.drop(e.id); this.seen.delete(e.id); continue; }
            if (!game.isVisible(e)) continue;
            now.add(e.id);
            if (!this.visible.has(e.id)) this.flash(e, game);
            this.seen.set(e.id, { x: e.x, y: e.y, z: e.z, round: b.round, drone: !!e.drone });
            this.drop(e.id);
        }
        for (const [id, s] of this.seen) {
            if (now.has(id)) continue;
            if (b.round - s.round >= MAX_AGE) { this.drop(id); this.seen.delete(id); continue; }
            this.ghost(id, s, b.round - s.round);
        }
        this.visible = now;
    }
    flash(e, game = null) {
        const kind = e.drone ? 'drone' : 'humanoid';
        const group = new THREE.Group(), outline = this.silhouette(kind, 0.95, 0), sign = this.sign(this.textures.bang, 0.56);
        sign.position.y = kind === 'drone' ? 1.78 : 2.1;
        group.add(outline, sign); group.position.set(e.x + 0.5, e.z + 1, e.y + 0.5);
        this.group.add(group); this.flashes.push({ group, outline, sign, kind, t: 0, z: e.z });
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
        const key = `${s.x},${s.y},${s.z}:${age}:${s.drone ? 1 : 0}`, old = this.ghosts.get(id);
        if (old?.key === key) return;
        if (old) this.dispose(old.group);
        const kind = s.drone ? 'drone' : 'humanoid';
        const group = new THREE.Group(), outline = this.silhouette(kind, 0.72, 0), sign = this.sign(this.textures.ask, 0.46);
        sign.position.y = kind === 'drone' ? 1.65 : 1.98;
        const label = this.sign(labelTexture(age ? `last seen ${age} rd ago` : 'last seen'), 1); label.scale.set(1.05, 0.26, 1); label.position.y = kind === 'drone' ? 2.02 : 2.38;
        group.add(outline, sign, label); group.position.set(s.x + 0.5, s.z + 1, s.y + 0.5);
        this.group.add(group); this.ghosts.set(id, { group, outline, sign, kind, key, z: s.z });
    }
    drop(id) { const g = this.ghosts.get(id); if (g) { this.dispose(g.group); this.ghosts.delete(id); } }

    showScan(e) {
        this.clearScan();
        this.scan = { until: e.until, groups: [] };
        for (let idx = 0; idx < e.contacts.length; idx++) {
            const c = e.contacts[idx];
            const kind = c.drone ? 'drone' : 'humanoid';
            const group = new THREE.Group();
            const edge = this.silhouette(kind, 0.88, idx % 2);
            const label = this.sign(labelTexture(c.drone ? 'Drone?' : 'Contact?'), 1);
            label.scale.set(1.15, 0.29, 1);
            label.position.y = c.drone ? 1.72 : 2.12;
            group.add(edge, label); group.position.set(c.x + 0.5, c.z + 1, c.y + 0.5);
            this.group.add(group); this.scan.groups.push({ group, edge, kind, z: c.z, t: 0, idx });
            group.userData.floorLabel = c.z;
        }
    }
    clearScan() { for (const g of this.scan?.groups || []) this.dispose(g.group); this.scan = null; }

    stepScan(game, time) {
        if (!this.scan) return;
        if (game.battle.round > this.scan.until) { this.clearScan(); return; }
        const cut = game.cutLevel ?? Infinity;
        const phase = Math.floor(time * 4) % 2;

        for (const g of this.scan.groups) {
            g.group.position.y = g.z < cut ? g.z + 1 : cut + 0.05;
            g.edge.material.opacity = 0.68 + 0.24 * Math.sin(time * 4.5 + g.idx);
            const nextTex = this.silhouetteTextures[g.kind][(phase + g.idx) % 2];
            if (g.edge.material.map !== nextTex) { g.edge.material.map = nextTex; g.edge.material.needsUpdate = true; }
        }
    }
}
