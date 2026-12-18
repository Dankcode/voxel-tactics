import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const TUNNEL_LENGTH = 34;
export const TUNNEL_GAUGE = 0.72;
const ROCK = [0.2, 0.2, 0.21], BED = [0.16, 0.15, 0.14], RAIL = [0.55, 0.53, 0.5], TIE = [0.22, 0.17, 0.13], LAMP = [1, 0.66, 0.3], SIGNAL = [0.9, 0.12, 0.08];

function block(w, h, d, x, y, z, color) {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z).toNonIndexed();
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, i) => color[i % 3]), 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
    return g;
}

export function tunnelFade(distance, length = TUNNEL_LENGTH) {
    const t = Math.max(0, Math.min(1, distance / length));
    return Math.max(0.03, Math.pow(1 - t, 1.6));
}

function fade(geometry, edgeX, dir) {
    const p = geometry.attributes.position, c = geometry.attributes.color;
    for (let i = 0; i < p.count; i++) {
        const f = tunnelFade(Math.max(0, (p.getX(i) - edgeX) * dir));
        c.setXYZ(i, c.getX(i) * f, c.getY(i) * f, c.getZ(i) * f);
    }
    return geometry;
}

export function tunnelBore({ edgeX, dir, y0, y1, floorZ, roofZ, length = TUNNEL_LENGTH }) {
    const solid = [], glow = [];
    const mid = (y0 + y1) / 2, width = y1 - y0, cx = edgeX + dir * length / 2, h = roofZ - floorZ;
    solid.push(block(length, 0.25, width, cx, floorZ - 0.25, mid, BED));
    for (const z of [y0 - 0.4, y1 + 0.4]) solid.push(block(length, h, 0.8, cx, floorZ, z, ROCK));
    solid.push(block(length, 0.6, width + 1.6, cx, roofZ, mid, ROCK));
    solid.push(block(0.4, h + 0.6, width + 1.6, edgeX + dir * (length + 0.2), floorZ, mid, [0.02, 0.02, 0.02]));
    for (const s of [-1, 1]) solid.push(block(length, 0.14, 0.08, cx, floorZ + 0.08, mid + s * TUNNEL_GAUGE, RAIL));
    for (let d = 0.5; d < length; d += 1) solid.push(block(0.24, 0.08, 2.4, edgeX + dir * d, floorZ, mid, TIE));
    for (const s of [-1, 1]) solid.push(block(length, 0.1, 0.1, cx, roofZ - 0.9, (s < 0 ? y0 : y1) - s * 0.08, [0.3, 0.3, 0.3]));
    for (let d = 4; d < length; d += 7) glow.push(block(0.3, 0.18, 0.06, edgeX + dir * d, roofZ - 1.2, y0 + 0.05, LAMP));
    glow.push(block(0.12, 0.3, 0.12, edgeX + dir * 9, floorZ + 1.6, y1 - 0.15, SIGNAL));
    const merged = geoms => fade(mergeGeometries(geoms, false), edgeX, dir);
    return { solid: merged(solid), glow: merged(glow) };
}

export function buildMetroTunnels(metro, clipping = null) {
    if (!metro?.tunnels?.length || !Number.isFinite(metro.width)) return null;
    const solid = [], glow = [];
    for (const t of metro.tunnels) {
        for (const [edgeX, dir] of [[0, -1], [metro.width, 1]]) {
            const bore = tunnelBore({ edgeX, dir, y0: t.y0, y1: t.y1, floorZ: t.floorZ, roofZ: t.roofZ });
            solid.push(bore.solid); glow.push(bore.glow);
        }
    }
    const group = new THREE.Group();
    group.name = 'metro-tunnels';
    const rock = new THREE.Mesh(mergeGeometries(solid, false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, clippingPlanes: clipping }));
    rock.name = 'metro-tunnel-bore';
    const lamps = new THREE.Mesh(mergeGeometries(glow, false), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, clippingPlanes: clipping }));
    lamps.name = 'metro-tunnel-lamps';
    group.add(rock, lamps);
    group.userData.stats = { bores: metro.tunnels.length * 2 };
    return group;
}
