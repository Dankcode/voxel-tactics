import * as THREE from 'three';
import { overlayHeightAt } from '../render/Ground.js';

const GREENS = ['#55702f', '#6d8a39', '#3f5626', '#8a9a4a', '#4a6430'];
function clump() {
    const pos = [], col = [], c = new THREE.Color(), rnd = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
    for (let i = 0; i < 58; i++) {
        const x = rnd(i + 1) - 0.5, z = rnd(i + 40) - 0.5, y = 0.03 + rnd(i + 80) * 0.13, a = rnd(i + 120) * 6.28, s = 0.16 + rnd(i + 160) * 0.16, u = [Math.cos(a), Math.sin(a)], v = [-u[1] * 0.42, u[0] * 0.42], p = (k, q, h) => [x + u[0] * s * k + v[0] * s * q, y + h, z + u[1] * s * k + v[1] * s * q];
        const A = p(0, 0, 0), B = p(0.5, 1, 0.03), C = p(1, 0, -0.01), D = p(0.5, -1, 0.03); pos.push(...A, ...B, ...C, ...A, ...C, ...D); c.set(GREENS[i % GREENS.length]); for (let k = 0; k < 6; k++) { const m = 0.42 + rnd(i * 7 + k) * 0.24; col.push(c.r * m, c.g * m, c.b * m); }
    }
    for (let i = 0; i < 3; i++) { const a = rnd(i + 200) * 3.14, u = [Math.cos(a) * 0.62, Math.sin(a) * 0.62], w = [-u[1] * 0.05, u[0] * 0.05]; c.set('#6b5a3c'); const q = [[-u[0] - w[0], 0.02, -u[1] - w[1]], [u[0] - w[0], 0.02, u[1] - w[1]], [0, 0.09, 0], [-u[0] + w[0], 0.02, -u[1] + w[1]], [0, 0.09, 0], [u[0] + w[0], 0.02, u[1] + w[1]]]; pos.push(...q.flat()); for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); return g;
}
export class VineView {
    constructor(scene) { this.scene = scene; this.group = new THREE.Group(); this.key = ''; this.mesh = null; }
    sync(vines, hidden = () => false) {
        const list = vines ? [...vines.values()].filter(v => !hidden(v.x, v.y, v.z)) : [], key = `${list.length}:${list.reduce((n, v) => (n * 31 + v.x * 97 + v.y) % 1000003, 7)}`; if (key === this.key) return; this.key = key;
        if (!this.group.parent) (this.scene.world || this.scene.scene || this.scene).add(this.group);
        if (!this.mesh || this.mesh.instanceMatrix.count < list.length) { if (this.mesh) { this.group.remove(this.mesh); this.mesh.dispose(); } this.mesh = new THREE.InstancedMesh(this.mesh?.geometry || clump(), this.mesh?.material || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, clippingPlanes: this.scene.clipping || null }), Math.max(64, Math.ceil(list.length * 1.5))); this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.group.add(this.mesh); }
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
        list.forEach((v, i) => { const k = (v.x * 73 + v.y * 151) % 97 / 97; m.compose(p.set(v.x + 0.5, overlayHeightAt(v.x + 0.5, v.y + 0.5, v.z), v.y + 0.5), q.setFromAxisAngle(up, k * 6.28), s.setScalar(1 + k * 0.35)); this.mesh.setMatrixAt(i, m); });
        this.mesh.count = list.length; this.mesh.instanceMatrix.needsUpdate = true;
    }
    dispose() { this.group.parent?.remove(this.group); this.mesh?.geometry.dispose(); this.mesh?.material.dispose(); this.mesh?.dispose(); this.mesh = null; }
}
