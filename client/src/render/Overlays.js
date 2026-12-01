import { buildWatchPreview, WATCH_COLORS } from '../../../shared/battle/WatchPreview.js';
// Tactical overlays in the XCOM idiom: blue (move and still act) and yellow (dash) zones drawn as glowing
// outlines with a faint fill, a path ribbon to the hovered tile with a destination marker, cover shields on the
// destination's faces, aim cone, blast radius, throw arc, overwatch cones, plus debug layers.
import * as THREE from 'three';
import { overlayDropAt as dropAt } from './Ground.js';
import { coverAt, softAt } from '../../../shared/voxel/Cover.js';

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
function tileFillTexture() {
    if (typeof document === 'undefined') {
        const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 220]), 1, 1, THREE.RGBAFormat);
        t.needsUpdate = true; return t;
    }
    const S = 64, c = document.createElement('canvas'); c.width = S; c.height = S;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(255,255,255,0.62)';
    g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(255,255,255,0.38)';
    g.lineWidth = 2;
    g.strokeRect(1, 1, S - 2, S - 2);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.minFilter = THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    return t;
}
function hoverTileTexture() {
    if (typeof document === 'undefined') {
        const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 240, 255, 255, 255, 120]), 2, 1, THREE.RGBAFormat);
        t.needsUpdate = true; return t;
    }
    const S = 128, c = document.createElement('canvas'); c.width = S; c.height = S;
    const g = c.getContext('2d');
    // Soft translucent center wash
    g.fillStyle = 'rgba(255,255,255,0.08)';
    g.fillRect(6, 6, S - 12, S - 12);
    // Clean continuous outer rounded rectangle frame (complete square with soft glow)
    const r = 10, p = 5, w = S - p * 2;
    const rrect = (x, y, sz, rad) => {
        g.beginPath();
        g.moveTo(x + rad, y); g.lineTo(x + sz - rad, y); g.quadraticCurveTo(x + sz, y, x + sz, y + rad);
        g.lineTo(x + sz, y + sz - rad); g.quadraticCurveTo(x + sz, y + sz, x + sz - rad, y + sz);
        g.lineTo(x + rad, y + sz); g.quadraticCurveTo(x, y + sz, x, y + sz - rad);
        g.lineTo(x, y + rad); g.quadraticCurveTo(x, y, x + rad, y);
        g.closePath();
    };
    g.strokeStyle = 'rgba(255,255,255,0.34)';
    g.lineWidth = 7;
    rrect(p, p, w, r);
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.95)';
    g.lineWidth = 4;
    rrect(p, p, w, r);
    g.stroke();
    // Crisp bright corner brackets for XCOM-style tactical readability
    const b = 22, cp = 4;
    g.strokeStyle = '#ffffff';
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const [cx, cy, sx, sy] of [[cp, cp, 1, 1], [S - cp, cp, -1, 1], [S - cp, S - cp, -1, -1], [cp, S - cp, 1, -1]]) {
        g.beginPath();
        g.moveTo(cx + sx * b, cy); g.lineTo(cx, cy); g.lineTo(cx, cy + sy * b);
        g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.minFilter = THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    return t;
}

/** Canvas-drawn XCOM-style shield icon: full (solid) or half (lower half filled). */
/** XCOM 2-style alert diamond with a "!" (PLAN-07): red for overwatch fire, white for objectives. */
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
    // PLAN-07 soft cover: a crack through the shield (a standard rifle round goes through this cover).
    if (soft) { g.lineWidth = 4; g.strokeStyle = '#0b1622'; g.beginPath(); g.moveTo(36, 2); g.lineTo(26, 24); g.lineTo(38, 36); g.lineTo(24, 54); g.lineTo(30, 72); g.stroke(); g.lineWidth = 2; g.strokeStyle = '#ffd36b'; g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

export class Overlays {
    constructor(scene) {
        this.scene = scene;
        const clip = scene.clipping;
        this.group = new THREE.Group(); this.group.userData.noAO = true; scene.scene.add(this.group);
        this.rangeGroup = new THREE.Group(); this.group.add(this.rangeGroup);
        this.pathGroup = new THREE.Group(); this.group.add(this.pathGroup);
        this.shields = new THREE.Group(); this.group.add(this.shields);
        this.alerts = new THREE.Group(); this.group.add(this.alerts);
        this.aim = new THREE.Group(); this.group.add(this.aim);
        this.debug = new THREE.Group(); this.group.add(this.debug);
        this.debugLayer = new THREE.Group(); this.group.add(this.debugLayer);
        this.intelGroup=new THREE.Group();this.group.add(this.intelGroup);
        this.objectiveGroup = new THREE.Group(); this.group.add(this.objectiveGroup);
        const fillTex = tileFillTexture();
        const hoverTex = hoverTileTexture();
        this.mats = {
            blueLine: borderMaterial(ZONE.blue, 0.92, clip), yellowLine: borderMaterial(ZONE.yellow, 0.9, clip),
            blueFill: new THREE.MeshBasicMaterial({ map: fillTex, color: ZONE.blue, transparent: true, opacity: 0.22, depthWrite: false, clippingPlanes: clip, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
            yellowFill: new THREE.MeshBasicMaterial({ map: fillTex, color: ZONE.yellow, transparent: true, opacity: 0.18, depthWrite: false, clippingPlanes: clip, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
            path: glowMaterial(ZONE.blue, 0.9, clip), pathDash: glowMaterial(ZONE.yellow, 0.9, clip),
            hover: new THREE.MeshBasicMaterial({ map: hoverTex, color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide, clippingPlanes: clip, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }),
            objLine: borderMaterial(ZONE.teal, 0.88, clip),
            objFill: new THREE.MeshBasicMaterial({ map: fillTex, color: ZONE.teal, transparent: true, opacity: 0.16, depthWrite: false, clippingPlanes: clip, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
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
    /** Show a pulsing 3D beacon + downward arrow over a specific tutorial target tile. */
    showTutorialSpot(cell) {
        if (!this.tutSpot) return;
        if (!cell || !Number.isFinite(cell.x) || !Number.isFinite(cell.y)) {
            this.tutSpot.visible = false;
            return;
        }
        const z = Number.isFinite(cell.z) ? cell.z : 1;
        this.tutSpot.position.set(cell.x + 0.5, z + 1.04 - dropAt(cell.x, cell.y, z), cell.y + 0.5);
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
    /** Red "!" diamonds over path steps an enemy overwatch would fire on (PLAN-07). cells = [{x, y, z}]. */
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
    clearRange() {
        for (const c of [...this.rangeGroup.children]) {
            this.rangeGroup.remove(c);
            c.geometry?.dispose?.();
            if (c.userData?.ownedMaterial) c.material?.dispose?.();
        }
    }
    /** Mark every overlay mesh so the AO pass skips it (they are added and removed all the time). */
    static flag(o) { o.traverse?.(c => { c.userData.noAO = true; }); return o; }
    /**
     * zones: Map nodeKey → 'blue' | 'yellow'; nodes: Map nodeKey → {x,y,z}.
     * Draws seamless grid-textured movement fills and fluid, non-overlapping perimeter contours.
     */
    showZones(nodes, zones) {
        this.clearRange();
        const fills = { blue: [], yellow: [] };
        for (const [k, zone] of zones) {
            const n = nodes.get(k); if (!n) continue;
            fills[zone]?.push(n);
        }
        if (fills.yellow.length) {
            const yf = tileMesh(fills.yellow, this.mats.yellowFill, 1.024);
            yf.renderOrder = 3;
            this.rangeGroup.add(yf);
        }
        if (fills.blue.length) {
            const bf = tileMesh(fills.blue, this.mats.blueFill, 1.028);
            bf.renderOrder = 4;
            this.rangeGroup.add(bf);
        }
        // Yellow perimeter wraps the full reachable union (blue ∪ yellow) seamlessly; blue wraps blue AP tiles.
        if (fills.yellow.length) {
            const yb = zoneBorderMesh(nodes, zones, 'yellow', this.mats.yellowLine);
            if (yb) { yb.renderOrder = 5; this.rangeGroup.add(yb); }
        }
        if (fills.blue.length) {
            const bb = zoneBorderMesh(nodes, zones, 'blue', this.mats.blueLine);
            if (bb) { bb.renderOrder = 6; this.rangeGroup.add(bb); }
        }
        Overlays.flag(this.rangeGroup);
    }
    clearPath() { this.showAlerts([]); for (const c of [...this.pathGroup.children]) { this.pathGroup.remove(c); c.geometry?.dispose(); } this.marker.visible = false; }
    /** Path ribbon + destination marker; dash = destination is in the yellow zone. */
    showPath(path, dash = false) {
        this.clearPath();
        if (!path || path.length < 2) return;
        const pts = path.map(p => new THREE.Vector3(p.x + 0.5, p.z + 1.06 - dropAt(p.x, p.y, p.z), p.y + 0.5));
        this.pathGroup.add(new THREE.Mesh(ribbonGeometry(pts, 0.09), dash ? this.mats.pathDash : this.mats.path));
        const end = path[path.length - 1];
        this.marker.visible = true;
        this.marker.position.set(end.x + 0.5, end.z + 1.03 - dropAt(end.x, end.y, end.z), end.y + 0.5);
        const col = dash ? ZONE.yellow : ZONE.blue;
        for (const m of Object.values(this.marker.userData)) m.material.color.setHex(col);
    }
    setHover(cell, color = 0xffffff) {
        if (!cell) { this.hover.visible = false; this._hoverTarget = null; return; }
        const target = new THREE.Vector3(cell.x + 0.5, cell.z + 1.055 - dropAt(cell.x, cell.y, cell.z), cell.y + 0.5);
        const wasHidden = !this.hover.visible;
        this.hover.visible = true;
        this.hover.material.color.setHex(color);
        if (wasHidden || !this._hoverTarget || this.hover.position.distanceTo(target) > 3.5) {
            this.hover.position.copy(target);
        }
        this._hoverTarget = target;
    }
    /** XCOM shield icons on the four faces of a standing position; flankedBy: list of {dx, dy} threats. */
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
    /** Accuracy cone: lines from the muzzle to a ring of radius r at the aim point. */
    /** PLAN-12: the aim is one line from the muzzle to the aim point (no spray cone, rings or spokes). */
    showCone(muzzle, aimPoint, spreadDeg) {
        this.clearAim();
        if (!muzzle || !aimPoint) return;
        const a = new THREE.Vector3(muzzle.x, muzzle.h, muzzle.y), b = new THREE.Vector3(aimPoint.x, aimPoint.h, aimPoint.y);
        const shot = new THREE.Mesh(ribbonGeometry([a, b], 0.03, true), glowMaterial(0xff6b5a, 0.7));
        shot.material.depthTest = false; shot.renderOrder = 19;
        this.aim.add(shot);
    }
    /** Live center bullet trajectory preview (with gravity drop) from muzzle to first impact. */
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
    /**
     * PLAN-15 grenade preview (pv from Battle.throwPreview): a bold arc, a pulsing detonation ring where it really goes
     * off (the wall it hits when blocked, with a red ✕), the floor tiles the blast reaches, a dashed scatter ring, and a
     * marker with the expected damage over every unit in the blast (red: hostile, amber: friendly).
     */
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
        const ring = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.1, pv.radius - 0.14), pv.radius, 56).rotateX(-Math.PI / 2), glowMaterial(ringCol, 0.95));
        ring.material.depthTest = false; ring.renderOrder = 20; ring.position.copy(at).setY(c.h - 0.1); ring.userData.pulse = true; this.aim.add(own(ring));
        if (pv.scatter > 0.2) {
            const sc = new THREE.Mesh(new THREE.RingGeometry(pv.radius + pv.scatter - 0.05, pv.radius + pv.scatter, 56, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
            sc.position.copy(ring.position); sc.renderOrder = 19; this.aim.add(own(sc));
        }
        // A short pillar marks the burst point so its height reads against walls and floors.
        const pillar = new THREE.Line(new THREE.BufferGeometry().setFromPoints([at.clone().setY(c.h - 0.1), at.clone().setY(c.h + 1.8)]), new THREE.LineBasicMaterial({ color: ringCol, transparent: true, opacity: 0.8, depthTest: false, toneMapped: false }));
        pillar.renderOrder = 20; this.aim.add(own(pillar));
        if (pv.blocked) {
            for (const a of [Math.PI / 4, -Math.PI / 4]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.08), new THREE.MeshBasicMaterial({ color: ZONE.red, depthTest: false, toneMapped: false })); bar.position.copy(at); bar.rotation.set(0, 0, a); bar.renderOrder = 22; this.aim.add(own(bar)); }
        }
        for (const hit of pv.units || []) {
            const p = unitPos(hit.id); if (!p) continue;
            const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: damageTag(hit.kill ? 'KILL' : `~${hit.dmg}`, hit.side === 'player' ? '#ffcf5a' : '#ff5a4a'), depthTest: false, transparent: true, toneMapped: false }));
            spr.scale.set(0.9, 0.45, 1); spr.position.copy(p).add(new THREE.Vector3(0, 2.75, 0)); spr.renderOrder = 23; spr.userData.ownedMaterial = true; this.aim.add(spr);
        }
    }
    /** Pulse grenade previews, breathe range border intensity, and glide the hover square smoothly. */
    pulse(time, dt = 0.016) {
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
    /**
     * PLAN-12 strike area: one flat rectangle at the height being viewed (`y`, the visible floor or the surface under the
     * cursor), with corner posts, instead of a tile-by-tile drape over roofs and floors.
     */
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
        for (const band of ['high', 'low']) {
            const material = new THREE.MeshBasicMaterial({ color: palette[band], transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, clippingPlanes: this.scene.clipping, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
            const cells = data.tiles.filter(c => c.band === band), faces = data.faces.filter(f => f.band === band);
            if (cells.length) meshes.push(tileMesh(cells, material));
            if (faces.length) meshes.push(watchFaceMesh(faces, material));
            if (!cells.length && !faces.length) material.dispose();
        }
        // Perimeter boundary outline around watched tiles for clear tactical zone legibility across elevations.
        if (data.tiles.length) {
            const byKey = new Set(data.tiles.map(c => `${c.x},${c.y},${c.z}`));
            const edges = [];
            for (const c of data.tiles) {
                for (const [dx, dy] of DIRS) {
                    if (!byKey.has(`${c.x + dx},${c.y + dy},${c.z}`)) edges.push([c, dx, dy]);
                }
            }
            if (edges.length) {
                const lineMat = glowMaterial(palette.line, Math.min(0.95, opacity * 2.1), this.scene.clipping);
                meshes.push(edgeMesh(edges, lineMat));
            }
        }
        // Subtle cone boundary rays anchoring the zone back to the watcher's position.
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
    /** Committed watches keep the same filled accuracy field as selection with faction color coding. */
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
    // ------------------------------------------------------------------ debug layers
    /** The mission objective: its zone (teal tiles, outlined) and the item to recover (a case with a beacon). */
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
        // PLAN-07: a white "!" over a hold or extract zone (where the squad must go to act).
        if (o.zone && ['hold', 'extract', 'recover'].includes(o.kind) && !o.item) {
            const cx = Math.floor((o.zone.x0 + o.zone.x1) / 2), cy = Math.floor((o.zone.y0 + o.zone.y1) / 2), s = battle.store.surfaceNear(cx, cy, o.zone.z ?? Infinity);
            if (s && (!this.visibleCell || this.visibleCell(s))) this.objectiveGroup.add(this.objectiveAlert(cx, cy, s.z + 3));
        }
        Overlays.flag(this.objectiveGroup);
    }
    clearDebugLayer() { for (const c of [...this.debugLayer.children]) { this.debugLayer.remove(c); c.geometry?.dispose(); c.material?.dispose?.(); } }
    /** Coloured tiles: cells = [{x, y, z, color}]. */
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

/** PLAN-15: a small canvas tag ("~10", "KILL") for the grenade preview. */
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
function tileMesh(cells, material, yOffset = 1.024) {
    const pos = [], uv = [], idx = [];
    for (const n of cells) {
        const b = pos.length / 3, y = n.z + yOffset - dropAt(n.x, n.y, n.z);
        pos.push(n.x, y, n.y, n.x + 1, y, n.y, n.x + 1, y, n.y + 1, n.x, y, n.y + 1);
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

/**
 * Seamless, non-overlapping perimeter contour around a zone ('blue' or union of 'blue'|'yellow').
 * Emits trimmed edge strips plus single outer convex, straight continuation, and inner reflex corner caps
 * so adjacent movement tiles connect into a single clean silhouette without broken squares or hot corners.
 */
export function zoneBorderMesh(nodes, zones, zone, material) {
    const pos = [], idx = [], w = 0.075, yOff = zone === 'blue' ? 1.044 : 1.04;
    const key = (x, y, z) => `${x},${y},${z}`;
    const inSetAt = (x, y, z) => [0, 1, -1].some(dz => {
        const zv = zones.get(key(x, y, z + dz));
        return zone === 'blue' ? zv === 'blue' : !!zv;
    });
    const rect = (x0, z0, x1, z1, y) => {
        const b = pos.length / 3;
        pos.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1);
        idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
    };
    for (const [k, zVal] of zones) {
        if (zone === 'blue' && zVal !== 'blue') continue;
        const n = nodes.get(k); if (!n) continue;
        const x0 = n.x, z0 = n.y, x1 = x0 + 1, z1 = z0 + 1;
        const y = n.z + yOff - dropAt(n.x, n.y, n.z);
        const hasN = inSetAt(n.x, n.y - 1, n.z);
        const hasS = inSetAt(n.x, n.y + 1, n.z);
        const hasW = inSetAt(n.x - 1, n.y, n.z);
        const hasE = inSetAt(n.x + 1, n.y, n.z);
        if (!hasN) rect(x0 + w, z0, x1 - w, z0 + w, y);
        if (!hasS) rect(x0 + w, z1 - w, x1 - w, z1, y);
        if (!hasW) rect(x0, z0 + w, x0 + w, z1 - w, y);
        if (!hasE) rect(x1 - w, z0 + w, x1, z1 - w, y);
        // Corners: NW, NE, SW, SE (emit once for outer convex, straight edge extension, or inner reflex corner).
        if (!hasN || !hasW || !inSetAt(n.x - 1, n.y - 1, n.z)) rect(x0, z0, x0 + w, z0 + w, y);
        if (!hasN || !hasE || !inSetAt(n.x + 1, n.y - 1, n.z)) rect(x1 - w, z0, x1, z0 + w, y);
        if (!hasS || !hasW || !inSetAt(n.x - 1, n.y + 1, n.z)) rect(x0, z1 - w, x0 + w, z1, y);
        if (!hasS || !hasE || !inSetAt(n.x + 1, n.y + 1, n.z)) rect(x1 - w, z1 - w, x1, z1, y);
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

/** Connected edge strips just inside cell borders, with square joins at shared grid vertices. */
export function edgeMesh(edges, material) {
    const pos = [], idx = [], joins = new Map(), w = 0.09, y0 = 0.035;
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

/** Flat ribbon along points (horizontal unless `vertical` — then it is billboarded around the travel axis). */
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
