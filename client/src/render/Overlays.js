import { buildWatchPreview, WATCH_COLORS } from '../../../shared/battle/WatchPreview.js';

import * as THREE from 'three';
import { overlayDropAt as dropAt, overlayHeightAt, onShapes } from './Ground.js';
import { squareZone } from '../build/SquareZone.js';
import { coverAt, softAt } from '../../../shared/voxel/Cover.js';
import { STRIKES } from '../../../shared/content/hazards.js';

const strikeOf = p => STRIKES[p.kind] || { color: '#ffb347' };
export const ZONE = { blue: 0x46c8ff, yellow: 0xffc845, red: 0xff5a4a, white: 0xffffff, teal: 0x5ff2d6 };
const DIRS = [[0, -1, 'n'], [1, 0, 'e'], [0, 1, 's'], [-1, 0, 'w']];

function glowMaterial(color, opacity = 0.95, clipping = null) {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
    if (clipping) m.clippingPlanes = clipping;
    return m;
}
function borderMaterial(color, opacity = 0.9, clipping = null) {
    const m = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
        polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
    });
    if (clipping) m.clippingPlanes = clipping;
    return m;
}
function ghostMaterial(color, opacity) {
    return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false });
}
let _glowRamp = null;
export function glowRampTexture() {
    if (_glowRamp) return _glowRamp;
    const n = 64, d = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { const t = i / (n - 1), a = Math.pow(1 - t, 1.8); d[i * 4] = 255; d[i * 4 + 1] = 255; d[i * 4 + 2] = 255; d[i * 4 + 3] = Math.round(255 * a); }
    const t = new THREE.DataTexture(d, 1, n, THREE.RGBAFormat);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    return (_glowRamp = t);
}
function innerGlowMaterial(color, opacity = 0.85, clipping = null) {
    const m = new THREE.MeshBasicMaterial({ color, map: glowRampTexture(), transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    if (clipping) m.clippingPlanes = clipping;
    return m;
}
function hoverTileTexture() {
    if (typeof document === 'undefined') {
        const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 240, 255, 255, 255, 120]), 2, 1, THREE.RGBAFormat);
        t.needsUpdate = true; return t;
    }
    const S = 128, c = document.createElement('canvas'); c.width = S; c.height = S;
    const g = c.getContext('2d');
    const glow = g.createRadialGradient(S / 2, S / 2, S * 0.18, S / 2, S / 2, S * 0.5);
    glow.addColorStop(0, 'rgba(255,255,255,0.16)');
    glow.addColorStop(0.72, 'rgba(255,255,255,0.1)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, S, S);
    g.shadowColor = 'rgba(255,255,255,0.9)';
    g.shadowBlur = 10;
    g.strokeStyle = 'rgba(255,255,255,0.95)';
    g.lineWidth = 6;
    g.beginPath();
    g.arc(S / 2, S / 2, S * 0.36, 0, Math.PI * 2);
    g.stroke();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.minFilter = THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    return t;
}

function squareTileTexture() {
    const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'); g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(3, 3, S - 6, S - 6); g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(4, 4, S - 8, S - 8);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function viewTexture(edge) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d'), col = edge > 0 ? '#8dffe0' : edge < 0 ? '#ffb347' : '#dfeaf0';
    g.fillStyle = 'rgba(11,22,34,0.86)'; g.beginPath(); g.roundRect(edge ? 4 : 30, 8, edge ? 120 : 68, 48, 12); g.fill();
    const x = edge ? 40 : 64; g.strokeStyle = col; g.lineWidth = 5; g.beginPath(); g.moveTo(x - 24, 32); g.quadraticCurveTo(x, 8, x + 24, 32); g.quadraticCurveTo(x, 56, x - 24, 32); g.stroke();
    g.fillStyle = col; g.beginPath(); g.arc(x, 32, 7, 0, 7); g.fill();
    if (edge) { g.beginPath(); const s = edge > 0 ? 1 : -1; g.moveTo(94, 32 - 15 * s); g.lineTo(112, 32 + 13 * s); g.lineTo(76, 32 + 13 * s); g.closePath(); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function alertTexture(color = '#ff4a3d') {
    if (typeof document === 'undefined') {
        const t = new THREE.DataTexture(new Uint8Array([255, 74, 61, 220]), 1, 1, THREE.RGBAFormat);
        t.needsUpdate = true; return t;
    }
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    g.beginPath(); g.moveTo(32, 3); g.lineTo(61, 32); g.lineTo(32, 61); g.lineTo(3, 32); g.closePath();
    g.lineWidth = 6; g.strokeStyle = '#0b1622'; g.stroke(); g.fillStyle = color; g.fill();
    g.fillStyle = '#0b1622'; g.font = 'bold 38px sans-serif'; g.textAlign = 'center'; g.fillText('!', 32, 46);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function shieldTexture(kind, soft = false) {
    if (typeof document === 'undefined') {
        const t = new THREE.DataTexture(new Uint8Array([70, 200, 255, 220]), 1, 1, THREE.RGBAFormat);
        t.needsUpdate = true; return t;
    }
    const c = document.createElement('canvas'); c.width = 64; c.height = 72;
    const g = c.getContext('2d');
    if(kind==='dark'){g.fillStyle='#b9ceff';g.font='56px sans-serif';g.fillText('☾',5,57);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
    const path = () => { g.beginPath(); g.moveTo(32, 4); g.lineTo(58, 14); g.lineTo(56, 40); g.quadraticCurveTo(50, 60, 32, 68); g.quadraticCurveTo(14, 60, 8, 40); g.lineTo(6, 14); g.closePath(); };
    const col = kind === 'flank' ? '#ff5a4a' : '#46c8ff';
    g.lineWidth = 5; g.strokeStyle = '#0b1622'; path(); g.stroke();
    g.lineWidth = 3; g.strokeStyle = col; path(); g.stroke();
    g.save(); path(); g.clip();
    g.fillStyle = col;
    if (kind === 'full' || kind === 'flank') g.fillRect(0, 0, 64, 72);
    else g.fillRect(0, 38, 64, 40);
    g.restore();
    if (kind === 'flank') { g.fillStyle = '#0b1622'; g.font = 'bold 38px sans-serif'; g.textAlign = 'center'; g.fillText('!', 32, 52); }

    if (soft) { g.lineWidth = 4; g.strokeStyle = '#0b1622'; g.beginPath(); g.moveTo(36, 2); g.lineTo(26, 24); g.lineTo(38, 36); g.lineTo(24, 54); g.lineTo(30, 72); g.stroke(); g.lineWidth = 2; g.strokeStyle = '#ffd36b'; g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

export class Overlays {
    constructor(scene) {
        this.scene = scene;
        const clip = scene.clipping;
        this.group = new THREE.Group(); this.group.userData.noAO = true; scene.scene.add(this.group);
        this.rangeGroup = new THREE.Group(); this.group.add(this.rangeGroup); this.signs = [];
        this.pathGroup = new THREE.Group(); this.group.add(this.pathGroup);
        this.shields = new THREE.Group(); this.group.add(this.shields);
        this.alerts = new THREE.Group(); this.group.add(this.alerts);
        this.aim = new THREE.Group(); this.group.add(this.aim);
        this.debug = new THREE.Group(); this.group.add(this.debug);
        this.debugLayer = new THREE.Group(); this.group.add(this.debugLayer);
        this.intelGroup=new THREE.Group();this.group.add(this.intelGroup);
        this.objectiveGroup = new THREE.Group(); this.group.add(this.objectiveGroup);
        this.hazardGroup = new THREE.Group(); this.group.add(this.hazardGroup);
        const hoverTex = hoverTileTexture();
        this.mats = {
            blueLine: borderMaterial(0x5fd2ff, 0.85, clip), yellowLine: borderMaterial(0xf0c050, 0.8, clip),
            blueGlow: innerGlowMaterial(ZONE.blue, 0.9, clip), yellowGlow: innerGlowMaterial(ZONE.yellow, 0.8, clip),
            blueFill: new THREE.MeshBasicMaterial({ color: ZONE.blue, transparent: true, opacity: ZONE_FILL_OPACITY, depthWrite: false, clippingPlanes: clip, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
            yellowFill: new THREE.MeshBasicMaterial({ color: ZONE.yellow, transparent: true, opacity: ZONE_FILL_OPACITY * 0.8, depthWrite: false, clippingPlanes: clip, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
            path: glowMaterial(ZONE.blue, 0.9, clip), pathDash: glowMaterial(ZONE.yellow, 0.9, clip),
            hover: new THREE.MeshBasicMaterial({ map: hoverTex, color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide, clippingPlanes: clip, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }),
            objLine: borderMaterial(ZONE.teal, 0.88, clip),
            blueRamp: new THREE.MeshBasicMaterial({ color: ZONE.blue, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, clippingPlanes: clip, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
            yellowRamp: new THREE.MeshBasicMaterial({ color: ZONE.yellow, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide, clippingPlanes: clip, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
            chevron: borderMaterial(0xffffff, 0.85, clip),
            squares: Object.assign(borderMaterial(0xffffff, 1, clip), { vertexColors: true }), squaresGhost: Object.assign(ghostMaterial(0xffffff, 1), { vertexColors: true }),
            blueGhost: ghostMaterial(0x5fd2ff, 0.5), yellowGhost: ghostMaterial(0xf0c050, 0.42),
            objFill: new THREE.MeshBasicMaterial({ color: ZONE.teal, transparent: true, opacity: 0.1, depthWrite: false, clippingPlanes: clip, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
            objBeam: glowMaterial(ZONE.teal, 0.5, clip),
            objCase: new THREE.MeshStandardMaterial({ color: 0xd08a2c, roughness: 0.5, metalness: 0.2 })
        };
        this.hover = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 1.02).rotateX(-Math.PI / 2), this.mats.hover);
        this.hover.renderOrder = 8;
        this.hover.userData.hoverTile = true;
        this.hover.visible = false;
        this._hoverTarget = null;
        this.group.add(this.hover);
        this.shieldTex = { half: shieldTexture('half'), full: shieldTexture('full'), flank: shieldTexture('flank'),dark:shieldTexture('dark'), softHalf: shieldTexture('half', true), softFull: shieldTexture('full', true) };
        this.marker = this.makeMarker(); this.marker.visible = false; this.group.add(this.marker);
        this.tutSpot = this.makeTutorialSpot(); this.tutSpot.visible = false; this.group.add(this.tutSpot);
    }
    makeTutorialSpot() {
        const g = new THREE.Group();
        const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.36, 0.56, 32).rotateX(-Math.PI / 2),
            new THREE.MeshBasicMaterial({ color: 0xffd859, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
        );
        const pad = new THREE.Mesh(
            new THREE.PlaneGeometry(0.92, 0.92).rotateX(-Math.PI / 2),
            new THREE.MeshBasicMaterial({ color: 0xffd859, transparent: true, opacity: 0.24, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
        );
        const beam = new THREE.Mesh(
            new THREE.CylinderGeometry(0.03, 0.03, 1.4, 8).translate(0, 0.7, 0),
            new THREE.MeshBasicMaterial({ color: 0xffd859, transparent: true, opacity: 0.45, depthTest: false, depthWrite: false, toneMapped: false })
        );
        const cone = new THREE.Mesh(
            new THREE.ConeGeometry(0.28, 0.58, 4),
            new THREE.MeshBasicMaterial({ color: 0xffd859, transparent: true, opacity: 0.96, depthTest: false, depthWrite: false, toneMapped: false })
        );
        cone.rotation.x = Math.PI;
        cone.position.y = 1.65;
        ring.renderOrder = 34; pad.renderOrder = 33; beam.renderOrder = 33; cone.renderOrder = 35;
        g.add(ring, pad, beam, cone);
        g.userData = { ring, pad, beam, cone };
        return g;
    }

    showTutorialSpot(cell) {
        if (!this.tutSpot) return;
        if (!cell || !Number.isFinite(cell.x) || !Number.isFinite(cell.y)) {
            this.tutSpot.visible = false;
            return;
        }
        const z = Number.isFinite(cell.z) ? cell.z : 1;
        this.tutSpot.position.set(cell.x + 0.5, overlayHeightAt(cell.x + 0.5, cell.y + 0.5, z) + 0.04, cell.y + 0.5);
        this.tutSpot.visible = true;
    }
    clearTutorialSpot() {
        if (this.tutSpot) this.tutSpot.visible = false;
    }
    updateTutorialSpot(time = 0) {
        if (!this.tutSpot?.visible) return;
        const { ring, cone, pad } = this.tutSpot.userData || {};
        if (cone) {
            cone.position.y = 1.55 + Math.sin(time * 4.8) * 0.2;
            cone.rotation.y = time * 1.4;
        }
        if (ring) {
            const s = 1 + Math.sin(time * 4.8) * 0.14;
            ring.scale.set(s, s, 1);
        }
        if (pad?.material) pad.material.opacity = 0.18 + Math.sin(time * 4.8) * 0.08;
    }
    makeMarker() {
        const g = new THREE.Group();
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.4, 32).rotateX(-Math.PI / 2), glowMaterial(ZONE.blue, 0.95, this.scene.clipping));
        const inner = new THREE.Mesh(new THREE.CircleGeometry(0.3, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: ZONE.blue, transparent: true, opacity: 0.18, depthWrite: false, toneMapped: false }));
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.8, 6).translate(0, 0.9, 0), glowMaterial(ZONE.blue, 0.45, this.scene.clipping));
        g.add(ring, inner, beam);
        g.userData = { ring, inner, beam };
        return g;
    }

    showAlerts(cells = []) {
        for (const c of [...this.alerts.children]) { this.alerts.remove(c); c.material.dispose(); }
        if (!cells.length) return;
        this.alertTex ||= alertTexture('#ff4a3d');
        for (const c of cells) {
            const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.alertTex, depthTest: false, transparent: true, toneMapped: false }));
            s.scale.set(0.42, 0.42, 1); s.position.set(c.x + 0.5, c.z + 2.45, c.y + 0.5); s.renderOrder = 32;
            this.alerts.add(s);
        }
    }
    showViews(views = []) {
        const key = views.map(v => `${v.x},${v.y},${v.z},${v.edge}`).join('|'); if (key === this._viewKey) return; this._viewKey = key;
        this.views ||= this.group.add(new THREE.Group()).children.at(-1);
        for (const c of [...this.views.children]) { this.views.remove(c); c.material.dispose(); }
        this.viewTex ||= {};
        for (const v of views) {
            const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.viewTex[v.edge] ||= viewTexture(v.edge), depthTest: false, transparent: true, toneMapped: false }));
            s.scale.set(0.9, 0.45, 1); s.position.set(v.x + 0.5, v.z + 3.35, v.y + 0.5); s.renderOrder = 33; this.views.add(s);
        }
        Overlays.flag(this.views);
    }
    floorSigns(portals) {
        this.signMaps ||= { 1: damageTag('▲ Z', '#8fe3ff'), '-1': damageTag('▼ X', '#ffd27a') };
        for (const p of portals || []) {
            if (this.signs.some(s => s.dir === p.dir && Math.hypot(s.x - p.x, s.y - p.y) < 3.5)) continue;
            const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.signMaps[p.dir], depthTest: false, transparent: true, toneMapped: false }));
            sprite.position.set(p.x + 0.5, overlayHeightAt(p.x + 0.5, p.y + 0.5, p.z) + 1.5, p.y + 0.5); sprite.scale.set(1.15, 0.575, 1); sprite.renderOrder = 62; sprite.userData.ownedMaterial = true;
            this.rangeGroup.add(sprite); this.signs.push({ ...p, sprite });
        }
    }
    signAt(px, py) {
        const scale = this.scene.renderer?.domElement?.clientHeight || 800;
        return this.signs.find(s => { const at = this.scene.project(s.sprite.position), r = Math.max(16, scale * 0.55 / (this.scene.rig?.distance || 27)); return at.visible && Math.abs(at.x - px) < r * 1.35 && Math.abs(at.y - py) < r * 0.8; }) || null;
    }
    clearRange() {
        this.signs = [];
        for (const c of [...this.rangeGroup.children]) {
            this.rangeGroup.remove(c);
            c.geometry?.dispose?.();
            if (c.userData?.ownedMaterial) c.material?.dispose?.();
        }
    }

    static flag(o) { o.traverse?.(c => { c.userData.noAO = true; }); return o; }

    showZones(nodes, zones, portals = null, { inclines = null, ghost = null, from = null, store = null } = {}) {
        this.clearRange();
        if (onShapes()) {
            for (const [set, mat, order] of [[zones, this.mats.squares, 44], [ghost, this.mats.squaresGhost, 46]]) {
                const g = set?.size && squareZone(nodes, set, { from, store, ghost: set === ghost });
                if (g) { const m = new THREE.Mesh(g, mat); m.renderOrder = order; m.userData.ghostFloor = set === ghost; this.rangeGroup.add(m); }
            }
            this.floorSigns(portals);
            Overlays.flag(this.rangeGroup);
            return;
        }
        const fills = { blue: [], yellow: [] };
        const surf = deckSurface(nodes, inclines);
        for (const [k, zone] of zones) {
            const n = nodes.get(k); if (!n) continue;
            fills[zone]?.push(n);
        }
        if (fills.yellow.length) {
            const yf = tileMesh(fills.yellow, this.mats.yellowFill, 1 + ZONE_HOVER, surf);
            yf.renderOrder = 40;
            this.rangeGroup.add(yf);
        }
        if (fills.blue.length) {
            const bf = tileMesh(fills.blue, this.mats.blueFill, 1 + ZONE_HOVER + 0.004, surf);
            bf.renderOrder = 41;
            this.rangeGroup.add(bf);
        }
        for (const zone of ['yellow', 'blue']) {
            if (!fills[zone].length) continue;
            const line = zoneBorderMesh(nodes, zones, zone, zone === 'blue' ? this.mats.blueLine : this.mats.yellowLine, null, inclines);
            if (line) { line.renderOrder = zone === 'blue' ? 45 : 44; this.rangeGroup.add(line); }
        }
        if (inclines?.size) {
            const ramps = inclineMeshes(nodes, zones, inclines, this.mats);
            for (const m of ramps) this.rangeGroup.add(m);
        }
        if (ghost?.size) {
            for (const zone of ['yellow', 'blue']) {
                const line = zoneBorderMesh(nodes, ghost, zone, zone === 'blue' ? this.mats.blueGhost : this.mats.yellowGhost);
                if (line) { line.renderOrder = zone === 'blue' ? 47 : 46; line.userData.ghostFloor = true; this.rangeGroup.add(line); }
            }
        }
        if (portals?.length) {
            for (const p of portals) {
                const ring = new THREE.Mesh(
                    new THREE.RingGeometry(0.24, 0.36, 20).rotateX(-Math.PI / 2),
                    glowMaterial(p.dir > 0 ? ZONE.teal : ZONE.yellow, 0.92, this.scene.clipping)
                );
                ring.position.set(p.x + 0.5, overlayHeightAt(p.x + 0.5, p.y + 0.5, p.z) + ZONE_HOVER + 0.02, p.y + 0.5);
                ring.renderOrder = 7;
                ring.userData.ownedMaterial = true;
                this.rangeGroup.add(ring);
            }
        }
        Overlays.flag(this.rangeGroup);
    }
    clearPath() { this.showAlerts([]); this.showViews([]); for (const c of [...this.pathGroup.children]) { this.pathGroup.remove(c); c.geometry?.dispose(); } this.marker.visible = false; }

    showPath(path, dash = false) {
        this.clearPath();
        if (!path || path.length < 2) return;
        const pts = path.map(p => new THREE.Vector3(p.x + 0.5, overlayHeightAt(p.x + 0.5, p.y + 0.5, p.z) + ZONE_HOVER + 0.04, p.y + 0.5));
        this.pathGroup.add(new THREE.Mesh(ribbonGeometry(pts, 0.09), dash ? this.mats.pathDash : this.mats.path));
        const end = path[path.length - 1];
        this.marker.visible = true;
        this.marker.position.set(end.x + 0.5, overlayHeightAt(end.x + 0.5, end.y + 0.5, end.z) + ZONE_HOVER + 0.02, end.y + 0.5);
        const col = dash ? ZONE.yellow : ZONE.blue;
        for (const m of Object.values(this.marker.userData)) m.material.color.setHex(col);
    }
    setHover(cell, color = 0xffffff) {
        if (!cell) { this.hover.visible = false; this._hoverTarget = null; return; }
        const target = new THREE.Vector3(cell.x + 0.5, overlayHeightAt(cell.x + 0.5, cell.y + 0.5, cell.z) + ZONE_HOVER + 0.03, cell.y + 0.5);
        const wasHidden = !this.hover.visible;
        this.hover.visible = true;
        const square = onShapes(); if (this._square !== square) { this._square = square; this.hover.material.map = square ? squareTileTexture() : this.mats.hoverRound ||= hoverTileTexture(); this.hover.material.needsUpdate = true; }
        this.hover.material.color.setHex(color);
        if (wasHidden || !this._hoverTarget || this.hover.position.distanceTo(target) > 3.5) {
            this.hover.position.copy(target);
        }
        this._hoverTarget = target;
    }

    showCover(store, cell, { flanked = false, dark=false } = {}) {
        for (const c of [...this.shields.children]) { this.shields.remove(c); c.material.dispose(); }
        if (!cell) return;
        const cov = coverAt(store, cell.x, cell.y, cell.z), soft = softAt(store, cell.x, cell.y, cell.z);
        for (const [dx, dy, dir] of DIRS) {
            if (!cov[dir]) continue;
            const map = soft[dir] ? (cov[dir] === 2 ? this.shieldTex.softFull : this.shieldTex.softHalf) : (cov[dir] === 2 ? this.shieldTex.full : this.shieldTex.half);
            const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, toneMapped: false }));
            s.scale.set(0.42, 0.47, 1);
            s.position.set(cell.x + 0.5 + dx * 0.5, cell.z + 1.55, cell.y + 0.5 + dy * 0.5);
            s.renderOrder = 30;
            this.shields.add(s);
        }
        if(dark){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:this.shieldTex.dark,depthTest:false,transparent:true,toneMapped:false}));s.scale.set(.55,.6,1);s.position.set(cell.x+.5,cell.z+2.2,cell.y+.5);s.renderOrder=31;this.shields.add(s);}
        if (flanked) {
            const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.shieldTex.flank, depthTest: false, transparent: true, toneMapped: false }));
            s.scale.set(0.5, 0.56, 1); s.position.set(cell.x + 0.5, cell.z + 2.75, cell.y + 0.5); s.renderOrder = 31;
            this.shields.add(s);
        }
    }
    clearAim() { const owned=new Set();for (const c of [...this.aim.children]) { this.aim.remove(c); c.geometry?.dispose?.();if(c.userData.watch || c.userData.ownedMaterial)owned.add(c.material); }for(const m of owned){m.map?.dispose?.();m.dispose();}this.watchPreview=null; }

    showCone(muzzle, aimPoint, spreadDeg) {
        this.clearAim();
        if (!muzzle || !aimPoint) return;
        const a = new THREE.Vector3(muzzle.x, muzzle.h, muzzle.y), b = new THREE.Vector3(aimPoint.x, aimPoint.h, aimPoint.y);
        const shot = new THREE.Mesh(ribbonGeometry([a, b], 0.03, true), glowMaterial(0xff6b5a, 0.7));
        shot.material.depthTest = false; shot.renderOrder = 19;
        this.aim.add(shot);
    }

    showTrajectory(muzzle, trace, { shooterSide = 'player', visible = () => true } = {}) {
        this.clearAim();
        if (!muzzle || !trace?.point) return;
        const pts = (trace.arc?.length >= 2 ? trace.arc : [muzzle, trace.point])
            .map(q => new THREE.Vector3(q.x, q.h, q.y));
        const hitHostile = trace.kind === 'unit' && trace.unit && trace.unit.side !== shooterSide && visible(trace.unit);
        const hitFriend = trace.kind === 'unit' && trace.unit && trace.unit.side === shooterSide;
        const color = hitHostile ? 0xffd15c : hitFriend ? 0x4fd3ff : trace.kind === 'voxel' ? 0xff6a5c : 0xdce8f0;
        const line = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(pts),
            new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.6, depthTest: true, toneMapped: false })
        );
        line.renderOrder = 19;
        line.userData.ownedMaterial = true;
        const marker = new THREE.Mesh(
            new THREE.SphereGeometry(0.08, 10, 8),
            new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthTest: true, toneMapped: false })
        );
        marker.position.set(trace.point.x, trace.point.h, trace.point.y);
        marker.renderOrder = 20;
        marker.userData.ownedMaterial = true;
        this.aim.add(line, marker);
        if (muzzle.step) {
            const stepRing = new THREE.Mesh(
                new THREE.RingGeometry(0.28, 0.36, 24).rotateX(-Math.PI / 2),
                new THREE.MeshBasicMaterial({ color: 0x5ff2d6, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
            );
            stepRing.position.set(muzzle.step.x + 0.5, (muzzle.step.z ?? Math.floor(muzzle.h - 2)) + 1.04, muzzle.step.y + 0.5);
            stepRing.renderOrder = 19;
            stepRing.userData.ownedMaterial = true;
            this.aim.add(stepRing);
        }
        Overlays.flag(this.aim);
    }
    showArc(points, radius, land) {
        this.clearAim();
        if (points?.length) {
            const pts = points.map(p => new THREE.Vector3(p.x, p.h, p.y));
            const m = new THREE.Mesh(ribbonGeometry(pts, 0.05, true), glowMaterial(0xffb347, 0.9));
            m.material.depthTest = false; m.renderOrder = 20; this.aim.add(m);
        }
        if (land) {
            const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.1, radius, 48).rotateX(-Math.PI / 2), glowMaterial(0xff8a3d, 0.9));
            ring.material.depthTest = false; ring.renderOrder = 20;
            ring.position.set(land.x, land.h + 0.05, land.y);
            const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.14, depthWrite: false, toneMapped: false }));
            disc.position.copy(ring.position);
            this.aim.add(ring, disc);
        }
    }

    showThrowPreview(pv, { unitPos = () => null, inRange = true } = {}) {
        this.clearAim();
        if (!pv) return;
        const own = m => { m.userData.ownedMaterial = true; return m; };
        const col = !inRange ? ZONE.red : pv.smoke ? 0xb9c4cc : 0xff8a3d;
        if (pv.arc?.points?.length && inRange) {
            const pts = pv.arc.points.map(p => new THREE.Vector3(p.x, p.h, p.y));
            const m = new THREE.Mesh(ribbonGeometry(pts, 0.09, true), glowMaterial(0xffb347, 0.95));
            m.material.depthTest = false; m.renderOrder = 20; this.aim.add(own(m));
            for (let i = 4; i < pts.length - 2; i += 6) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), glowMaterial(0xffe0b0, 0.9)); d.material.depthTest = false; d.renderOrder = 21; d.position.copy(pts[i]); this.aim.add(own(d)); }
        }
        if (!inRange) return;
        const c = pv.centre, at = new THREE.Vector3(c.x, c.h, c.y);
        if (pv.cells?.length) {
            const tiles = tileMesh(pv.cells, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.3, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
            tiles.renderOrder = 18; this.aim.add(own(tiles));
        }
        const ringCol = pv.blocked ? ZONE.red : col;
        if (pv.radius > 0) { const sphere = blastSphere(pv.radius, ringCol, !!pv.smoke); sphere.position.copy(at); this.aim.add(sphere); }
        const ring = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.1, pv.radius - 0.14), pv.radius, 56).rotateX(-Math.PI / 2), glowMaterial(ringCol, 0.95));
        ring.material.depthTest = false; ring.renderOrder = 20; ring.position.copy(at).setY(c.h - 0.1); ring.userData.pulse = true; this.aim.add(own(ring));
        for (const q of pv.spots || []) { const r = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.1, q.r - 0.07), q.r, 40).rotateX(-Math.PI / 2), glowMaterial(ringCol, 0.55)); r.material.depthTest = false; r.renderOrder = 19; r.position.set(q.x, q.h - 0.1, q.y); this.aim.add(own(r)); }
        if (pv.scatter > 0.2) {
            const sc = new THREE.Mesh(new THREE.RingGeometry(pv.radius + pv.scatter - 0.05, pv.radius + pv.scatter, 56, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
            sc.position.copy(ring.position); sc.renderOrder = 19; this.aim.add(own(sc));
        }

        const pillar = new THREE.Line(new THREE.BufferGeometry().setFromPoints([at.clone().setY(c.h - 0.1), at.clone().setY(c.h + 1.8)]), new THREE.LineBasicMaterial({ color: ringCol, transparent: true, opacity: 0.8, depthTest: false, toneMapped: false }));
        pillar.renderOrder = 20; this.aim.add(own(pillar));
        if (pv.blocked) {
            for (const a of [Math.PI / 4, -Math.PI / 4]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.08), new THREE.MeshBasicMaterial({ color: ZONE.red, depthTest: false, toneMapped: false })); bar.position.copy(at); bar.rotation.set(0, 0, a); bar.renderOrder = 22; this.aim.add(own(bar)); }
        }
        if (pv.falling?.length) {
            const pos = [], uv = [], idx = []; for (const { box: [x0, y0, x1, y1], h } of pv.falling) { const n = pos.length / 3; pos.push(x0, h + 0.05, y0, x1, h + 0.05, y0, x1, h + 0.05, y1, x0, h + 0.05, y1); uv.push(0, 0, 1, 0, 1, 1, 0, 1); idx.push(n, n + 2, n + 1, n, n + 3, n + 2); }
            const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
            const slab = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: stripeTexture(), color: 0xffcf6a, transparent: true, opacity: 0.55, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })); slab.renderOrder = 19; this.aim.add(own(slab));
            const q = pv.falling[0], spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: damageTag('Falls', '#ffcf6a'), depthTest: false, transparent: true, toneMapped: false })); spr.scale.set(1.25, 0.45, 1); spr.position.set((q.box[0] + q.box[2]) / 2, q.h + 0.9, (q.box[1] + q.box[3]) / 2); spr.renderOrder = 23; spr.userData.ownedMaterial = true; this.aim.add(spr);
        }
        for (const hit of pv.units || []) {
            const p = unitPos(hit.id); if (!p) continue;
            const label = hit.hp != null ? `${hit.hp} HP (-${hit.dmg})` : `-${hit.dmg}`;
            const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: damageTag(label, hit.side === 'player' ? '#ffcf5a' : '#ff5a4a'), depthTest: false, transparent: true, toneMapped: false }));
            spr.scale.set(1.25, 0.45, 1); spr.position.copy(p).add(new THREE.Vector3(0, 2.75, 0)); spr.renderOrder = 23; spr.userData.ownedMaterial = true; this.aim.add(spr);
        }
    }

    pulse(time, dt = 0.016) {
        for (const c of this.hazardGroup.children) if (c.userData.base) c.material.opacity = c.userData.base * (1 + 0.45 * Math.sin(time * 5));
        for (const c of this.aim.children) if (c.userData.pulse) { const k = 1 + Math.sin(time * 6) * 0.05; c.scale.set(k, 1, k); }
        if (this.hover.visible) {
            if (this._hoverTarget) {
                const alpha = 1 - Math.exp(-26 * Math.max(0.001, dt));
                this.hover.position.lerp(this._hoverTarget, alpha);
            }
            this.mats.hover.opacity = 0.86 + 0.14 * Math.sin(time * 5.2);
        }
        this.mats.blueLine.opacity = 0.84 + 0.12 * Math.sin(time * 2.6);
        this.mats.yellowLine.opacity = 0.82 + 0.12 * Math.sin(time * 2.6);
        this.rangeGroup.position.y = 0.025 * Math.sin(time * 1.8);
    }
    showHazards(pending = [], round = 1) {
        for (const c of [...this.hazardGroup.children]) { this.hazardGroup.remove(c); c.geometry?.dispose(); c.material?.map?.dispose?.(); c.material?.dispose(); }
        for (const p of pending) {
            const color = strikeOf(p).color, near = p.lands <= round, at = new Set(p.cells.map(c => `${c.x},${c.y}`)), edges = [];
            const fill = tileMesh(p.cells, new THREE.MeshBasicMaterial({ map: stripeTexture(), color, transparent: true, opacity: near ? 0.5 : 0.3, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, clippingPlanes: this.scene.clipping, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }), 1.03);
            fill.renderOrder = 7; fill.userData.base = near ? 0.5 : 0.3; this.hazardGroup.add(fill);
            for (const c of p.cells) for (const [dx, dy, a, b] of [[0, -1, [0, 0], [1, 0]], [1, 0, [1, 0], [1, 1]], [0, 1, [1, 1], [0, 1]], [-1, 0, [0, 1], [0, 0]]]) if (!at.has(`${c.x + dx},${c.y + dy}`)) for (const q of [a, b]) edges.push(c.x + q[0], overlayHeightAt(c.x + 0.5, c.y + 0.5, c.z) + 0.05, c.y + q[1]);
            const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(edges, 3));
            const line = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, clippingPlanes: this.scene.clipping })); line.renderOrder = 8; this.hazardGroup.add(line);
            if (strikeOf(p).lane || strikeOf(p).wall) continue;
            const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.5, 7, 12, 1, true), glowMaterial(color, 0.16, this.scene.clipping)); beam.position.set(p.x + 0.5, p.z + 4.5, p.y + 0.5); beam.renderOrder = 9; beam.userData.base = 0.16; this.hazardGroup.add(beam);
        }
    }
    showIntel(battle) {
        for(const child of [...this.intelGroup.children]){this.intelGroup.remove(child);child.geometry?.dispose();child.material?.dispose();}
        const add=(c,drone)=>{
            const m=new THREE.Mesh(drone?new THREE.OctahedronGeometry(.35):new THREE.RingGeometry(.35,.48,24).rotateX(-Math.PI/2),glowMaterial(drone?ZONE.teal:ZONE.yellow,.8));
            m.material.depthTest=false;m.renderOrder=100;
            m.position.set(c.x+.5,c.z+(drone?2.5:1.08),c.y+.5);this.intelGroup.add(m);
        };
        for(const c of Object.values(battle.contacts))if(!battle.visibleTo('player').has(c.enemyId))add(c,false);
        for(const d of Object.values(battle.drones))if(d.active)add(d,true);
    }

    showStrikeArea(cells, valid, y, meta = null) {
        this.clearAim();
        if (!cells.length) return;
        const col = valid ? ZONE.teal : ZONE.red;
        if (meta?.to && meta?.axis && meta?.strike) {
            const cx = meta.to.x + 0.5, cz = meta.to.y + 0.5;
            const { ax, ay } = meta.axis, px = -ay, py = ax;
            const hl = meta.strike.halfLength + 0.5, hw = meta.strike.halfWidth + 0.5;
            const corners = [
                [cx - ax * hl - px * hw, cz - ay * hl - py * hw],
                [cx + ax * hl - px * hw, cz + ay * hl - py * hw],
                [cx + ax * hl + px * hw, cz + ay * hl + py * hw],
                [cx - ax * hl + px * hw, cz - ay * hl + py * hw]
            ];
            const fillGeo = new THREE.BufferGeometry();
            fillGeo.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap(([a, b]) => [a, y + 0.04, b]), 3));
            fillGeo.setIndex([0, 2, 1, 0, 3, 2]);
            const fill = new THREE.Mesh(fillGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.18, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
            fill.renderOrder = 18; fill.userData.ownedMaterial = true;
            const pts = [...corners, corners[0]].map(([a, b]) => new THREE.Vector3(a, y + 0.06, b));
            const edge = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.95, depthTest: false, toneMapped: false }));
            edge.renderOrder = 19; edge.userData.ownedMaterial = true;
            const posts = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(corners.flatMap(([a, b]) => [new THREE.Vector3(a, y, b), new THREE.Vector3(a, y + 2.5, b)])),
                new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.5, depthTest: false, toneMapped: false }));
            posts.renderOrder = 19; posts.userData.ownedMaterial = true;
            const arrowPts = [
                new THREE.Vector3(cx - ax * (hl * 0.6), y + 0.08, cz - ay * (hl * 0.6)),
                new THREE.Vector3(cx + ax * (hl * 0.6), y + 0.08, cz + ay * (hl * 0.6)),
                new THREE.Vector3(cx + ax * (hl * 0.42) - px * 0.9, y + 0.08, cz + ay * (hl * 0.42) - py * 0.9),
                new THREE.Vector3(cx + ax * (hl * 0.6), y + 0.08, cz + ay * (hl * 0.6)),
                new THREE.Vector3(cx + ax * (hl * 0.42) + px * 0.9, y + 0.08, cz + ay * (hl * 0.42) + py * 0.9)
            ];
            const dirLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(arrowPts), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.75, depthTest: false, toneMapped: false }));
            dirLine.renderOrder = 19; dirLine.userData.ownedMaterial = true;
            this.aim.add(fill, edge, posts, dirLine);
            return;
        }
        const x0 = Math.min(...cells.map(c => c.x)), x1 = Math.max(...cells.map(c => c.x)) + 1, z0 = Math.min(...cells.map(c => c.y)), z1 = Math.max(...cells.map(c => c.y)) + 1;
        const fill = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.18, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
        fill.position.set((x0 + x1) / 2, y + 0.04, (z0 + z1) / 2); fill.renderOrder = 18; fill.userData.ownedMaterial = true;
        const pts = [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]].map(([a, b]) => new THREE.Vector3(a, y + 0.06, b));
        const edge = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.95, depthTest: false, toneMapped: false }));
        edge.renderOrder = 19; edge.userData.ownedMaterial = true;
        const posts = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([[x0, z0], [x1, z0], [x1, z1], [x0, z1]].flatMap(([a, b]) => [new THREE.Vector3(a, y, b), new THREE.Vector3(a, y + 2.5, b)])),
            new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.5, depthTest: false, toneMapped: false }));
        posts.renderOrder = 19; posts.userData.ownedMaterial = true;
        this.aim.add(fill, edge, posts);
    }
    showSupportArea(cells,valid) {
        this.clearAim();
        const mesh=tileMesh(cells,glowMaterial(valid?ZONE.teal:ZONE.red,.4));mesh.userData.ownedMaterial=true;this.aim.add(mesh);
    }
    showAbilityTile(cell, valid) {
        this.clearAim();
        if (!cell) return;
        const m = tileMesh([cell], glowMaterial(valid ? ZONE.teal : ZONE.red, 0.3));
        this.aim.add(m);
    }
    showWatchPreview(battle, unit, sector, {hidden,cutZ=Infinity} = {}) {
        this.clearAim();
        if(!sector)return;
        const key=`${battle.seq}:${JSON.stringify(unit)}:${sector.weaponId}`;
        if(this.watchBattle!==battle || this.watchCacheKey!==key) {
            this.watchBattle=battle;this.watchCacheKey=key;this.watchCache=new Map();
        }
        const data=buildWatchPreview(battle,unit,sector,{hidden,cutZ,cache:this.watchCache});
        this.watchPreview=data;
        for(const mesh of this.watchMeshes(data, 0.36, { side: unit.side, unit, sector }))this.aim.add(mesh);
        Overlays.flag(this.aim);
        return data;
    }
    watchMeshes(data, opacity = .38, { side = 'player', unit = null, sector = null } = {}) {
        const meshes = [];
        const palette = side === 'enemy'
            ? { high: 0xff4a3d, low: 0xff8c38, line: 0xff5a4a }
            : { high: WATCH_COLORS.high, low: WATCH_COLORS.low, line: 0x5ff2d6 };
        if (data.tiles.length) {
            const byKey = new Set(data.tiles.map(c => `${c.x},${c.y},${c.z}`));
            const levels = [...new Set(data.tiles.map(c => c.z))].sort((a, b) => a - b);
            const datum = this.scene?.mission?.store?.datum ?? this.datum ?? null;
            for (const z of levels) {
                const edges = [];
                for (const c of data.tiles) {
                    if (c.z !== z) continue;
                    for (const [dx, dy] of DIRS) if (!byKey.has(`${c.x + dx},${c.y + dy},${c.z}`)) edges.push([c, dx, dy]);
                }
                if (!edges.length) continue;
                const lineMat = glowMaterial(palette.line, Math.min(0.95, opacity * 2.4), this.scene.clipping);
                const contour = edgeMesh(edges, lineMat, 0.12);
                contour.userData.ownedMaterial = true; contour.userData.watchFloor = z;
                meshes.push(contour);
                const floor = datum != null ? Math.max(1, Math.round((z - datum) / 3) + 1) : levels.indexOf(z) + 1;
                if (levels.length > 1 && typeof document !== 'undefined') {
                    const at = data.tiles.filter(c => c.z === z).reduce((a, c) => (c.y < a.y || (c.y === a.y && c.x < a.x) ? c : a));
                    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: damageTag(`F${floor}`, side === 'enemy' ? '#ff6a5a' : '#5ff2d6'), depthTest: false, transparent: true, toneMapped: false }));
                    tag.scale.set(0.7, 0.32, 1); tag.position.set(at.x + 0.5, z + 1.6, at.y + 0.5); tag.renderOrder = 22; tag.userData.ownedMaterial = true; tag.userData.watchFloorTag = `F${floor}`;
                    meshes.push(tag);
                }
            }
        }

        if (unit && sector) {
            const ox = unit.x + 0.5, oz = unit.y + 0.5, oy = unit.z + 1.06;
            const ang = Math.atan2(sector.dy, sector.dx);
            const r = Math.max(2, Math.min(sector.range || 16, 26));
            const pts = [];
            for (const sign of [-1, 1]) {
                const a = ang + sign * sector.halfAngle;
                pts.push(new THREE.Vector3(ox, oy, oz), new THREE.Vector3(ox + Math.cos(a) * r, oy, oz + Math.sin(a) * r));
            }
            const rayMat = new THREE.LineBasicMaterial({ color: palette.line, transparent: true, opacity: Math.min(0.75, opacity * 1.8), depthWrite: false, toneMapped: false, clippingPlanes: this.scene.clipping });
            meshes.push(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), rayMat));
        }
        for (const mesh of meshes) mesh.userData.watch = true;
        return meshes;
    }

    showOverwatch(battle, units, options = {}) {
        const materials = new Set();
        for (const c of [...this.debug.children].filter(c => c.userData.ow)) {
            this.debug.remove(c); c.geometry.dispose(); materials.add(c.material);
        }
        for (const material of materials) material.dispose();
        for (const u of units) {
            if (!u.overwatch) continue;
            const data = buildWatchPreview(battle, u, u.overwatch, options);
            for (const mesh of this.watchMeshes(data, 0.24, { side: u.side, unit: u, sector: u.overwatch })) {
                mesh.userData.ow = true;
                this.debug.add(mesh);
            }
        }
        Overlays.flag(this.debug);
    }

    objectiveAlert(x, y, h) {
        this.objAlertTex ||= alertTexture('#f2f6f8');
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.objAlertTex, depthTest: false, transparent: true, toneMapped: false }));
        s.scale.set(0.5, 0.5, 1); s.position.set(x + 0.5, h, y + 0.5); s.renderOrder = 31; s.userData.objectiveAlert = true;
        return s;
    }
    showObjective(battle) {
        for (const c of [...this.objectiveGroup.children]) { this.objectiveGroup.remove(c); c.geometry?.dispose(); }
        const o = battle?.objective; if (!o) return;
        if (o.zone) {
            const cells = [], inside = new Set();
            for (let y = o.zone.y0; y <= o.zone.y1; y++) for (let x = o.zone.x0; x <= o.zone.x1; x++) {
                const s = battle.store.surfaceNear(x, y, o.zone.z ?? Infinity);
                if (s && (!this.visibleCell || this.visibleCell(s)) && (o.zone.z == null || Math.abs(s.z - o.zone.z) <= (o.zone.dz ?? 1))) { cells.push(s); inside.add(`${x},${y}`); }
            }
            const edges = [];
            for (const n of cells) for (const [dx, dy] of DIRS) if (!inside.has(`${n.x + dx},${n.y + dy}`)) edges.push([n, dx, dy]);
            if (cells.length) this.objectiveGroup.add(tileMesh(cells, this.mats.objFill), edgeMesh(edges, this.mats.objLine));
        }
        const it = o.item;
        if (it && !it.carrier && !it.secured && (!this.visibleCell || this.visibleCell(it))) {
            const y = it.z + 1 - dropAt(it.x, it.y, it.z);
            const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.16), this.mats.objCase);
            box.position.set(it.x + 0.5, y + 0.15, it.y + 0.5); box.castShadow = true;
            const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 6).translate(0, 1.2, 0), this.mats.objBeam);
            beam.position.set(it.x + 0.5, y, it.y + 0.5);
            const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.44, 32).rotateX(-Math.PI / 2), this.mats.objLine);
            ring.position.set(it.x + 0.5, y + 0.03, it.y + 0.5);
            this.objectiveGroup.add(box, beam, ring, this.objectiveAlert(it.x, it.y, y + 2.65));
        }

        if (o.zone && ['hold', 'extract', 'recover'].includes(o.kind) && !o.item) {
            const cx = Math.floor((o.zone.x0 + o.zone.x1) / 2), cy = Math.floor((o.zone.y0 + o.zone.y1) / 2), s = battle.store.surfaceNear(cx, cy, o.zone.z ?? Infinity);
            if (s && (!this.visibleCell || this.visibleCell(s))) this.objectiveGroup.add(this.objectiveAlert(cx, cy, s.z + 3));
        }
        Overlays.flag(this.objectiveGroup);
    }
    clearDebugLayer() { for (const c of [...this.debugLayer.children]) { this.debugLayer.remove(c); c.geometry?.dispose(); c.material?.dispose?.(); } }

    showDebugTiles(cells, opacity = 0.35) {
        const byColor = new Map();
        for (const c of cells) (byColor.get(c.color) || byColor.set(c.color, []).get(c.color)).push(c);
        for (const [color, list] of byColor) this.debugLayer.add(tileMesh(list, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false, clippingPlanes: this.scene.clipping })));
    }
    showDebugLines(segments, color = 0xff00ff) {
        const pts = [];
        for (const [a, b] of segments) pts.push(new THREE.Vector3(a.x, a.h, a.y), new THREE.Vector3(b.x, b.h, b.y));
        const line = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.8, depthTest: false, toneMapped: false }));
        line.renderOrder = 25; this.debugLayer.add(line);
    }
}

function damageTag(text, color) {
    if (typeof document === 'undefined') {
        const t = new THREE.DataTexture(new Uint8Array([255, 90, 74, 220]), 1, 1, THREE.RGBAFormat);
        t.needsUpdate = true; return t;
    }
    const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
    g.fillStyle = 'rgba(8,10,14,0.82)'; g.fillRect(8, 10, 112, 44); g.strokeStyle = color; g.lineWidth = 4; g.strokeRect(8, 10, 112, 44);
    g.fillStyle = color; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 64, 33);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export const ZONE_HOVER = 0.14;
export const ZONE_FILL_OPACITY = 0.035;
export function zoneDeckY(n) { return overlayHeightAt(n.x + 0.5, n.y + 0.5, n.z); }
export const BLEND_STEP = 0.6;
const surfaceCache = new WeakMap();
export function inclineCorner(n, dir, low, high, vx, vy) {
    const t = dir.dx * (vx - n.x - 0.5) * 2 + dir.dy * (vy - n.y - 0.5) * 2;
    return t > 0 ? high : low;
}
export function deckSurface(nodes, inclines = null) {
    let byInc = surfaceCache.get(nodes);
    if (!byInc) surfaceCache.set(nodes, byInc = new Map());
    if (byInc.has(inclines)) return byInc.get(inclines);
    const byXY = new Map(), deck = new Map(), slope = new Map();
    for (const n of nodes.values()) { const k = `${n.x},${n.y}`; if (!byXY.has(k)) byXY.set(k, []); byXY.get(k).push(n); }
    const keyOf = n => `${n.x},${n.y},${n.z}`;
    const deckOf = n => { const k = keyOf(n); if (!deck.has(k)) deck.set(k, zoneDeckY(n)); return deck.get(k); };
    const slopeOf = n => {
        const k = keyOf(n), dir = inclines?.get(k);
        if (!dir) return null;
        if (!slope.has(k)) slope.set(k, { dir, ...inclineEnds(nodes, inclines, n, dir) });
        return slope.get(k);
    };
    const heightAt = (m, vx, vy) => { const sl = slopeOf(m); return sl ? inclineCorner(m, sl.dir, sl.low, sl.high, vx, vy) : deckOf(m); };
    const vertex = (n, vx, vy) => {
        const own = heightAt(n, vx, vy);
        if (slopeOf(n)) return own;
        let sum = 0, count = 0;
        for (const [cx, cy] of [[vx - 1, vy - 1], [vx, vy - 1], [vx - 1, vy], [vx, vy]]) {
            let best = null;
            for (const m of byXY.get(`${cx},${cy}`) || []) {
                if (Math.abs(m.z - n.z) > 1) continue;
                const d = heightAt(m, vx, vy);
                if (Math.abs(d - own) <= BLEND_STEP && (best === null || Math.abs(d - own) < Math.abs(best - own))) best = d;
            }
            if (best !== null) { sum += best; count++; }
        }
        return count ? sum / count : own;
    };
    const corners = new Map();
    const cornersOf = n => {
        const k = keyOf(n);
        if (!corners.has(k)) corners.set(k, [vertex(n, n.x, n.y), vertex(n, n.x + 1, n.y), vertex(n, n.x, n.y + 1), vertex(n, n.x + 1, n.y + 1)]);
        return corners.get(k);
    };
    const at = (n, x, z) => {
        const [h00, h10, h01, h11] = cornersOf(n), u = Math.max(0, Math.min(1, x - n.x)), v = Math.max(0, Math.min(1, z - n.y));
        return (h00 * (1 - u) + h10 * u) * (1 - v) + (h01 * (1 - u) + h11 * u) * v;
    };
    const out = { at, corners: cornersOf };
    byInc.set(inclines, out);
    return out;
}
let stripes = null;
function stripeTexture() {
    if (stripes) return stripes.clone();
    const n = 32, d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4, on = (x + y) % 16 < 8; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = on ? 255 : 70; }
    stripes = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); stripes.wrapS = stripes.wrapT = THREE.RepeatWrapping; stripes.magFilter = stripes.minFilter = THREE.LinearFilter; stripes.needsUpdate = true;
    return stripes.clone();
}
function tileMesh(cells, material, yOffset = 1.024, flat = false) {
    const pos = [], uv = [], idx = [], lift = yOffset - 1;
    for (const n of cells) {
        const b = pos.length / 3, c = flat?.corners ? flat.corners(n) : null, deck = flat && !c ? zoneDeckY(n) + lift : null;
        const y00 = c ? c[0] + lift : deck ?? overlayHeightAt(n.x, n.y, n.z) + lift;
        const y10 = c ? c[1] + lift : deck ?? overlayHeightAt(n.x + 1, n.y, n.z) + lift;
        const y11 = c ? c[3] + lift : deck ?? overlayHeightAt(n.x + 1, n.y + 1, n.z) + lift;
        const y01 = c ? c[2] + lift : deck ?? overlayHeightAt(n.x, n.y + 1, n.z) + lift;
        pos.push(n.x, y00, n.y, n.x + 1, y10, n.y, n.x + 1, y11, n.y + 1, n.x, y01, n.y + 1);
        uv.push(0, 0, 1, 0, 1, 1, 0, 1);
        idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, material); m.renderOrder = 5;
    return m;
}

export function blastSphere(radius, color = 0xff8a3d, smoke = false) {
    const c = new THREE.Color(color);
    const mat = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: c }, uFill: { value: smoke ? 0.1 : 0.07 }, uRim: { value: smoke ? 0.45 : 0.75 } },
        vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform vec3 uColor; uniform float uFill; uniform float uRim; varying vec3 vN; varying vec3 vV; void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); float a = uFill + uRim * pow(f, 2.6); gl_FragColor = vec4(uColor, a); }',
        transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false
    });
    const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 40, 24), mat);
    m.renderOrder = 17; m.userData.ownedMaterial = true; m.userData.blastSphere = radius;
    return m;
}

export const ZONE_HOLE_MAX = 8;
export function zoneHoles(nodes, zones, zone, maxHole = ZONE_HOLE_MAX) {
    const inside = new Set();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [k, zv] of zones) {
        if (zone === 'blue' ? zv !== 'blue' : !zv) continue;
        const n = nodes.get(k); if (!n) continue;
        inside.add(`${n.x},${n.y}`);
        x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x); y1 = Math.max(y1, n.y);
    }
    const holes = new Set();
    if (!inside.size) return holes;
    const seen = new Set();
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const k0 = `${x},${y}`;
        if (inside.has(k0) || seen.has(k0)) continue;
        const region = [], q = [[x, y]]; seen.add(k0);
        let open = false;
        while (q.length) {
            const [cx, cy] = q.pop(); region.push(`${cx},${cy}`);
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const nx = cx + dx, ny = cy + dy, nk = `${nx},${ny}`;
                if (nx < x0 || ny < y0 || nx > x1 || ny > y1) { open = true; continue; }
                if (inside.has(nk) || seen.has(nk)) continue;
                seen.add(nk); q.push([nx, ny]);
            }
        }
        if (!open && region.length <= maxHole) for (const k of region) holes.add(k);
    }
    return holes;
}

export function zoneGlowMesh(nodes, zones, zone, material, depth = 0.42, skip = null) {
    const pos = [], uv = [], idx = [], lift = ZONE_HOVER + (zone === 'blue' ? 0.008 : 0.006);
    const key = (x, y, z) => `${x},${y},${z}`;
    const holes = zoneHoles(nodes, zones, zone);
    const inSetAt = (x, y, z) => holes.has(`${x},${y}`) || [0, 1, -1].some(dz => { const zv = zones.get(key(x, y, z + dz)); return zone === 'blue' ? zv === 'blue' : !!zv; });
    const surf = deckSurface(nodes);
    let cur = null;
    const band = (ax, az, bx, bz, ix, iz) => {
        const b = pos.length / 3;
        const pts = [[ax, az, 0], [bx, bz, 0], [bx + ix * depth, bz + iz * depth, 1], [ax + ix * depth, az + iz * depth, 1]];
        for (const [x, z, v] of pts) { pos.push(x, surf.at(cur, x, z) + lift, z); uv.push(0.5, v); }
        idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
    };
    for (const [k, zVal] of zones) {
        if (zone === 'blue' && zVal !== 'blue') continue;
        if (skip?.has(k)) continue;
        const n = nodes.get(k); if (!n) continue;
        const x0 = n.x, z0 = n.y, x1 = x0 + 1, z1 = z0 + 1;
        cur = n;
        if (!inSetAt(n.x, n.y - 1, n.z)) band(x0, z0, x1, z0, 0, 1, n.z);
        if (!inSetAt(n.x, n.y + 1, n.z)) band(x0, z1, x1, z1, 0, -1, n.z);
        if (!inSetAt(n.x - 1, n.y, n.z)) band(x0, z0, x0, z1, 1, 0, n.z);
        if (!inSetAt(n.x + 1, n.y, n.z)) band(x1, z0, x1, z1, -1, 0, n.z);
    }
    if (!pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, material);
    m.userData.zoneGlow = zone;
    return m;
}

export const RAMP_EDGE = 0.07;

export function inclineEnds(nodes, inclines, n, dir) {
    return { low: n.z, high: n.z + 1 };
}

export function inclineMeshes(nodes, zones, inclines, mats) {
    const out = [];
    for (const zone of ['yellow', 'blue']) {
        const fill = [], fillIdx = [], rail = [], railIdx = [], chev = [], chevIdx = [];
        const quad = (arr, ix, a, b, c, d) => { const base = arr.length / 3; arr.push(...a, ...b, ...c, ...d); ix.push(base, base + 2, base + 1, base, base + 3, base + 2); };
        const inSet = (x, y, z) => [0, 1, -1].some(dz => { const v = zones.get(`${x},${y},${z + dz}`); return zone === 'blue' ? v === 'blue' : !!v; });
        for (const [k, dir] of inclines) {
            const zv = zones.get(k);
            if (!zv || (zone === 'blue' ? zv !== 'blue' : zv !== 'yellow')) continue;
            const n = nodes.get(k); if (!n) continue;
            const { low, high } = inclineEnds(nodes, inclines, n, dir);
            const lift = ZONE_HOVER + (zone === 'blue' ? 0.014 : 0.01);
            const cx = n.x + 0.5, cz = n.y + 0.5, ux = dir.dx * 0.5, uz = dir.dy * 0.5, px = -dir.dy * 0.5, pz = dir.dx * 0.5;
            const at = (s, t) => { const y = low + (high - low) * (s + 1) / 2 + lift; return [cx + ux * s + px * t, y, cz + uz * s + pz * t]; };
            const lift2 = 0.01, t = 0.09;
            for (const side of [-1, 1]) {
                const a = at(-0.15, side * 0.5), b = at(0.35, 0);
                const a2 = at(-0.15 + t * 2, side * 0.5), b2 = at(0.35 + t * 2, 0);
                for (const v of [a, b, a2, b2]) v[1] += lift2;
                quad(chev, chevIdx, a, b, b2, a2);
            }
        }
        const mesh = (pos, idx, mat, order) => {
            if (!pos.length) return null;
            const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
            const m = new THREE.Mesh(g, mat); m.renderOrder = order; m.userData.incline = zone; return m;
        };
        for (const m of [
            mesh(fill, fillIdx, zone === 'blue' ? mats.blueRamp : mats.yellowRamp, zone === 'blue' ? 43 : 42),
            mesh(rail, railIdx, zone === 'blue' ? mats.blueLine : mats.yellowLine, zone === 'blue' ? 45 : 44),
            mesh(chev, chevIdx, mats.chevron, 48)
        ]) if (m) out.push(m);
    }
    return out;
}

export const ZONE_LINE_W = 0.055;
export const ZONE_JOIN_MAX = 1.05;
export function zoneBorderMesh(nodes, zones, zone, material, skip = null, inclines = null) {
    const pos = [], idx = [], w = ZONE_LINE_W, lift = ZONE_HOVER + (zone === 'blue' ? 0.012 : 0.008);
    const key = (x, y, z) => `${x},${y},${z}`;
    const rawAt = (x, y, z) => [0, 1, -1].some(dz => {
        const zv = zones.get(key(x, y, z + dz));
        return zone === 'blue' ? zv === 'blue' : !!zv;
    });
    const holes = zoneHoles(nodes, zones, zone);
    const inSetAt = (x, y, z) => rawAt(x, y, z) || holes.has(`${x},${y}`) || (rawAt(x + 1, y, z) && rawAt(x - 1, y, z) && rawAt(x, y + 1, z) && rawAt(x, y - 1, z));
    const zoneOk = zv => zone === 'blue' ? zv === 'blue' : !!zv;
    const linked = (n, dx, dy) => {
        const own = inclines?.get(key(n.x, n.y, n.z));
        for (const dz of [0, 1, -1]) {
            const k = key(n.x + dx, n.y + dy, n.z + dz);
            if (!zoneOk(zones.get(k))) continue;
            const other = inclines?.get(k);
            const along = d => d && (d.dx === dx || d.dx === -dx) && (d.dy === dy || d.dy === -dy) && (dx || dy);
            if (own && !along(own)) { if (dz === 0 && other && other.dx === own.dx && other.dy === own.dy) return true; continue; }
            if (!own && other && !along(other)) continue;
            return true;
        }
        if (own || [0, 1, -1].some(dz => inclines?.has(key(n.x + dx, n.y + dy, n.z + dz)))) return false;
        return inSetAt(n.x + dx, n.y + dy, n.z);
    };
    const surf = deckSurface(nodes, inclines);
    const quad = (a, b, c, d) => { const base = pos.length / 3; pos.push(...a, ...b, ...c, ...d); idx.push(base, base + 2, base + 1, base, base + 3, base + 2); };
    const ends = new Map();
    const endAt = (x, z, y) => { const k = `${x},${z}`; if (!ends.has(k)) ends.set(k, []); ends.get(k).push(y); };
    for (const [k, zVal] of zones) {
        if (zone === 'blue' && zVal !== 'blue') continue;
        if (skip?.has(k)) continue;
        const n = nodes.get(k); if (!n) continue;
        const y = (x, z) => surf.at(n, x, z) + lift;
        const x0 = n.x, z0 = n.y, x1 = x0 + 1, z1 = z0 + 1;
        const rect = (ax, az, bx, bz) => quad([ax, y(ax, az), az], [bx, y(bx, az), az], [bx, y(bx, bz), bz], [ax, y(ax, bz), bz]);
        const at = (dx, dy) => (dx && dy) ? inSetAt(n.x + dx, n.y + dy, n.z) : linked(n, dx, dy);
        const hasN = at(0, -1), hasS = at(0, 1), hasW = at(-1, 0), hasE = at(1, 0);
        const mark = (...pts) => { for (const [px, pz] of pts) endAt(px, pz, y(px, pz)); };
        if (!hasN) { rect(x0 - (hasW && at(-1, -1) ? w : 0), z0, x1 + (hasE && at(1, -1) ? w : 0), z0 + w); mark([x0, z0], [x1, z0]); }
        if (!hasS) { rect(x0 - (hasW && at(-1, 1) ? w : 0), z1 - w, x1 + (hasE && at(1, 1) ? w : 0), z1); mark([x0, z1], [x1, z1]); }
        if (!hasW) { rect(x0, z0 + (hasN ? 0 : w), x0 + w, z1 - (hasS ? 0 : w)); mark([x0, z0], [x0, z1]); }
        if (!hasE) { rect(x1 - w, z0 + (hasN ? 0 : w), x1, z1 - (hasS ? 0 : w)); mark([x1, z0], [x1, z1]); }
    }
    for (const [k, ys] of ends) {
        const [x, z] = k.split(',').map(Number);
        const levels = [...new Set(ys.map(v => Math.round(v * 1000) / 1000))].sort((p, q) => p - q);
        for (let i = 1; i < levels.length; i++) {
            const lo = levels[i - 1], hi = levels[i];
            if (hi - lo < 0.01 || hi - lo > ZONE_JOIN_MAX) continue;
            quad([x - w, lo, z], [x + w, lo, z], [x + w, hi, z], [x - w, hi, z]);
            quad([x, lo, z - w], [x, lo, z + w], [x, hi, z + w], [x, hi, z - w]);
        }
    }
    if (!pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, material);
    m.renderOrder = zone === 'blue' ? 6 : 5;
    m.userData.connectedZoneBorder = zone;
    return m;
}

export function edgeMesh(edges, material, w = 0.09) {
    const pos = [], idx = [], joins = new Map(), y0 = 0.035;
    const quad = (a,b,c,d,y) => {
        const base=pos.length/3;
        for(const p of [a,b,c,d])pos.push(p[0],y,p[1]);
        idx.push(base,base+2,base+1,base,base+3,base+2);
    };
    for (const [n, dx, dy] of edges) {
        const y = n.z + 1 + y0 - dropAt(n.x, n.y, n.z), x0 = n.x, z0 = n.y;
        let a, b, c, d;
        if (dy === -1) { a = [x0, z0]; b = [x0 + 1, z0]; c = [x0 + 1, z0 + w]; d = [x0, z0 + w]; }
        else if (dy === 1) { a = [x0, z0 + 1 - w]; b = [x0 + 1, z0 + 1 - w]; c = [x0 + 1, z0 + 1]; d = [x0, z0 + 1]; }
        else if (dx === -1) { a = [x0, z0]; b = [x0 + w, z0]; c = [x0 + w, z0 + 1]; d = [x0, z0 + 1]; }
        else { a = [x0 + 1 - w, z0]; b = [x0 + 1, z0]; c = [x0 + 1, z0 + 1]; d = [x0 + 1 - w, z0 + 1]; }
        quad(a,b,c,d,y);
        for(const [x,z] of dy?[a,b]:dx<0?[a,d]:[b,c])joins.set(`${x},${z},${y}`,[x,z,y]);
    }
    for(const [x,z,y] of joins.values())quad([x-w/2,z-w/2],[x+w/2,z-w/2],[x+w/2,z+w/2],[x-w/2,z+w/2],y);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, material); m.renderOrder = 6;
    return m;
}

function ribbonGeometry(pts, width, vertical = false) {
    const pos = [], idx = [];
    for (let i = 0; i < pts.length; i++) {
        const p = pts[i], prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
        const dir = next.clone().sub(prev); if (dir.lengthSq() < 1e-9) dir.set(1, 0, 0);
        dir.normalize();
        const side = vertical ? new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize().add(new THREE.Vector3(0, 0.6, 0)).normalize() : new THREE.Vector3(-dir.z, 0, dir.x).normalize();
        if (side.lengthSq() < 1e-9) side.set(1, 0, 0);
        pos.push(p.x + side.x * width, p.y + side.y * width, p.z + side.z * width, p.x - side.x * width, p.y - side.y * width, p.z - side.z * width);
        if (i > 0) { const b = (i - 1) * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    return g;
}

function watchFaceMesh(faces,material) {
    const positions=[],indices=[];
    for(const face of faces) {
        const base=positions.length/3;
        for(const [x,y,z] of face.points)positions.push(x,z,y);
        if(face.points.every(p=>Math.abs(p[2]-face.points[0][2])<.0001)) {
            const triangles=THREE.ShapeUtils.triangulateShape(face.points.map(p=>new THREE.Vector2(p[0],p[1])),[]);
            for(const triangle of triangles)indices.push(...triangle.map(i=>base+i));
        } else for(let i=1;i<face.points.length-1;i++)indices.push(base,base+i,base+i+1);
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setIndex(indices);
    const mesh=new THREE.Mesh(geometry,material);mesh.renderOrder=6;return mesh;
}
