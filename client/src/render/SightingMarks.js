// PLAN-11: where enemies were seen. XCOM-style contact feedback, presentation only (never changes battle state).
//
//  - Spotted: when a hostile comes into the squad's view, a red "!" and an expanding ring flash on its tile for a moment.
//  - Last seen: when a hostile drops out of view, a red "?" ghost marker stays where it was last seen, labelled with how
//    many rounds ago, until it is seen again, dies, or the lead is three rounds old.
// Markers above the current storey cut are hidden, like units.
import * as THREE from 'three';
import { describeLocation } from '../../../shared/mission/BuildingTags.js';

const RED = 0xff5a4a, FLASH = 2.4, MAX_AGE = 3;
const UI_FONT = '"Inter", "Segoe UI", system-ui, sans-serif';
const hash2 = (x, y, seed = 0) => {
    let n = (Math.imul(x + 37, 374761393) + Math.imul(y + 91, 668265263) + Math.imul(seed + 13, 1442695041)) | 0;
    n = (n ^ (n >>> 13)) | 0;
    n = Math.imul(n, 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
const characterOutlineTexture = (kind = 'humanoid', seed = 0) => {
    if (typeof document === 'undefined') {
        const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 230, 255, 90, 82, 160]), 2, 1, THREE.RGBAFormat);
        t.needsUpdate = true;
        return t;
    }
    const isDrone = kind === 'drone';
    const W = 128, H = isDrone ? 128 : 192;
    const GW = 28, GH = isDrone ? 28 : 42;
    const STEP_X = W / GW, STEP_Y = H / GH;

    // 1. Draw an iconic low-res silhouette caricature into an alpha grid.
    const maskCanvas = document.createElement('canvas'); maskCanvas.width = GW; maskCanvas.height = GH;
    const mctx = maskCanvas.getContext('2d');
    mctx.fillStyle = '#ffffff';
    if (isDrone) {
        mctx.beginPath(); mctx.ellipse(GW * 0.5, GH * 0.5, GW * 0.24, GH * 0.16, 0, 0, Math.PI * 2); mctx.fill();
        mctx.fillRect(Math.round(GW * 0.16), Math.round(GH * 0.44), Math.round(GW * 0.68), Math.max(2, Math.round(GH * 0.1)));
        for (const [rx, ry] of [[0.2, 0.36], [0.8, 0.36], [0.22, 0.64], [0.78, 0.64]]) {
            mctx.beginPath(); mctx.ellipse(GW * rx, GH * ry, GW * 0.14, GH * 0.06, 0, 0, Math.PI * 2); mctx.fill();
        }
    } else {
        // Standing tactical caricature: helmet/head, shoulders, torso, arms, stance legs.
        mctx.beginPath(); mctx.ellipse(GW * 0.5, GH * 0.145, GW * 0.135, GH * 0.095, 0, 0, Math.PI * 2); mctx.fill();
        // Shoulders & torso
        mctx.beginPath();
        mctx.moveTo(GW * 0.24, GH * 0.28);
        mctx.quadraticCurveTo(GW * 0.5, GH * 0.21, GW * 0.76, GH * 0.28);
        mctx.lineTo(GW * 0.68, GH * 0.56);
        mctx.lineTo(GW * 0.32, GH * 0.56);
        mctx.closePath();
        mctx.fill();
        // Left & right arms (tactical ready posture)
        mctx.fillRect(Math.round(GW * 0.17), Math.round(GH * 0.29), Math.max(3, Math.round(GW * 0.11)), Math.round(GH * 0.23));
        mctx.fillRect(Math.round(GW * 0.72), Math.round(GH * 0.29), Math.max(3, Math.round(GW * 0.11)), Math.round(GH * 0.23));
        // Weapon / forearm accent bar
        mctx.fillRect(Math.round(GW * 0.44), Math.round(GH * 0.38), Math.round(GW * 0.38), Math.max(2, Math.round(GH * 0.06)));
        // Legs
        mctx.fillRect(Math.round(GW * 0.31), Math.round(GH * 0.54), Math.max(3, Math.round(GW * 0.14)), Math.round(GH * 0.38));
        mctx.fillRect(Math.round(GW * 0.55), Math.round(GH * 0.54), Math.max(3, Math.round(GW * 0.14)), Math.round(GH * 0.38));
    }

    const img = mctx.getImageData(0, 0, GW, GH).data;
    const filled = (gx, gy) => gx >= 0 && gy >= 0 && gx < GW && gy < GH && img[(gy * GW + gx) * 4 + 3] > 110;

    // 2. Render only hollow perimeter boundary pixels with white noise + sparse static flecks.
    const raw = document.createElement('canvas'); raw.width = W; raw.height = H;
    const rctx = raw.getContext('2d');
    for (let gy = 0; gy < GH; gy++) {
        for (let gx = 0; gx < GW; gx++) {
            const on = filled(gx, gy);
            const cardEdge = !on && (filled(gx - 1, gy) || filled(gx + 1, gy) || filled(gx, gy - 1) || filled(gx, gy + 1));
            const innerEdge = on && (!filled(gx - 1, gy) || !filled(gx + 1, gy) || !filled(gx, gy - 1) || !filled(gx, gy + 1));
            const h = hash2(gx, gy, seed + (isDrone ? 53 : 7));
            const diagStray = !on && !cardEdge && (filled(gx - 1, gy - 1) || filled(gx + 1, gy - 1) || filled(gx - 1, gy + 1) || filled(gx + 1, gy + 1)) && h > 0.72;
            if (!cardEdge && !innerEdge && !diagStray) continue;
            if (innerEdge && h < 0.32) continue;
            if (cardEdge && h < 0.14) continue;
            const redGlitch = hash2(gx * 3 + 1, gy * 5 + 2, seed + 19) > 0.88;
            const alpha = cardEdge ? (0.72 + 0.26 * hash2(gx, gy, seed + 29)) : (0.36 + 0.36 * hash2(gx, gy, seed + 41));
            rctx.fillStyle = redGlitch ? `rgba(255,96,88,${alpha.toFixed(2)})` : `rgba(255,255,255,${alpha.toFixed(2)})`;
            const jx = (hash2(gx + 3, gy, seed + 61) - 0.5) * STEP_X * 0.35;
            const jy = (hash2(gx, gy + 5, seed + 71) - 0.5) * STEP_Y * 0.35;
            rctx.fillRect(Math.floor(gx * STEP_X + jx), Math.floor(gy * STEP_Y + jy), Math.ceil(STEP_X * 0.95), Math.ceil(STEP_Y * 0.95));
        }
    }

    const out = document.createElement('canvas'); out.width = W; out.height = H;
    const ctx = out.getContext('2d');
    ctx.save();
    ctx.filter = 'blur(2px)';
    ctx.drawImage(raw, 0, 0);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.78;
    ctx.filter = 'blur(0.75px)';
    ctx.drawImage(raw, 0, 0);
    ctx.restore();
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
    g.fillStyle = 'rgba(10,12,16,0.78)'; g.fillRect(22, 22, 84, 84);
    for (let i = 0; i < 16; i++) {
        const x = 16 + ((i * 23) % 92), y = i < 8 ? 16 : 104;
        g.fillStyle = i % 2 ? '#ffffffcc' : '#ff4640cc'; g.fillRect(x, y, 6, 6);
    }
    g.font = `bold 72px ${UI_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(text, 64, 67);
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
        this.seen = new Map();       // enemy id → { x, y, z, round, drone }
        this.visible = new Set();    // enemy ids visible at the last check
        this.flashes = [];           // { group, outline, sign, kind, t, z }
        this.ghosts = new Map();     // enemy id → { group, outline, sign, kind, key, z }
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
    sign(tex, scale = 0.62) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })); s.scale.set(scale, scale, 1); s.renderOrder = 31; return s; }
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
    /** @param game the running Game (battle, isVisible, cutLevel); @param time seconds; @param dt frame time */
    update(game, time, dt) {
        const b = game.battle;
        if (!b) { this.group.visible = false; return; }
        this.group.visible = true;
        const key = `${b.seq}:${game.visualInterior?.size ?? 0}:${b.round}`;
        if (key !== this.key) { this.key = key; this.refresh(game); }
        this.stepScan(game, time);
        // Hide sighting markers during full action cut-ins, but keep them visible during live prepare aiming.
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
            if (!this.visible.has(e.id)) this.flash(e, game);         // just spotted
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
    /**
     * PLAN-14 Recon Scan: compact upright white character-caricature pixel outline per scanned contact
     * with a "CONTACT?" or "DRONE?" tag; stays until the scan round expires.
     */
    showScan(e) {
        this.clearScan();
        this.scan = { until: e.until, groups: [] };
        for (let idx = 0; idx < e.contacts.length; idx++) {
            const c = e.contacts[idx];
            const kind = c.drone ? 'drone' : 'humanoid';
            const group = new THREE.Group();
            const edge = this.silhouette(kind, 0.88, idx % 2);
            const label = this.sign(labelTexture(c.drone ? 'DRONE?' : 'CONTACT?'), 1);
            label.scale.set(1.15, 0.29, 1);
            label.position.y = c.drone ? 1.72 : 2.12;
            group.add(edge, label); group.position.set(c.x + 0.5, c.z + 1, c.y + 0.5);
            this.group.add(group); this.scan.groups.push({ group, edge, kind, z: c.z, t: 0, idx });
            group.userData.floorLabel = c.z;
        }
    }
    clearScan() { for (const g of this.scan?.groups || []) this.dispose(g.group); this.scan = null; }
    /** Called from update(): shimmer the noisy pixel character outline, keep synced to floor cut. */
    stepScan(game, time) {
        if (!this.scan) return;
        if (game.battle.round > this.scan.until) { this.clearScan(); return; }
        const cut = game.cutLevel ?? Infinity;
        const phase = Math.floor(time * 4) % 2;
        // A contact above the storey cut is still shown, on the cut plane, so the player knows to look up there.
        for (const g of this.scan.groups) {
            g.group.position.y = g.z < cut ? g.z + 1 : cut + 0.05;
            g.edge.material.opacity = 0.68 + 0.24 * Math.sin(time * 4.5 + g.idx);
            const nextTex = this.silhouetteTextures[g.kind][(phase + g.idx) % 2];
            if (g.edge.material.map !== nextTex) { g.edge.material.map = nextTex; g.edge.material.needsUpdate = true; }
        }
    }
}
