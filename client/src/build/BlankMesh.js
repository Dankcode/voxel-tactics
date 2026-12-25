import * as THREE from 'three';
import { litByGrid } from './Looks.js';

export class BlankMesh {
    constructor(kit) { this.kit = kit; this.shapes = new Map(); this.material = litByGrid(new THREE.MeshStandardMaterial({ color: '#dde0de', roughness: 0.95, metalness: 0 })); }
    shape(model, size) {
        const key = JSON.stringify([model.pieces, model.boxes || 0]); if (this.shapes.has(key)) return this.shapes.get(key);
        const pos = [], nor = [], take = (geometry, dx, dh, dy, k = 1) => {
            const g = geometry.index ? geometry.toNonIndexed() : geometry, p = g.attributes.position, n = g.attributes.normal;
            for (let i = 0; i < p.count; i++) { pos.push(p.getX(i) * k + dx, p.getY(i) + dh, p.getZ(i) * k + dy); nor.push(n.getX(i), n.getY(i), n.getZ(i)); }
        };
        for (const [id, dx, dy, dh, k] of model.pieces) for (const part of this.kit?.piece(id) || []) take(part.geometry, dx, dh, dy, k);
        for (const [w, d, h, x, y, z] of model.boxes || []) take(new THREE.BoxGeometry(w, h, d), x, z + h / 2, y);
        if (!pos.length && size) take(new THREE.BoxGeometry(...size), 0, size[1] / 2, 0);
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); this.shapes.set(key, g); return g;
    }
    meshes(list) {
        const groups = new Map(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), m4 = new THREE.Matrix4(), tone = new THREE.Color();
        for (const e of list) { const g = this.shape(e.model); if (!g.attributes.position.count) continue; groups.has(g) ? groups.get(g).push(e) : groups.set(g, [e]); }
        return [...groups].map(([g, items]) => {
            const mesh = new THREE.InstancedMesh(g, this.material, items.length); mesh.userData.blank = true;
            items.forEach(({ model, hurt = 1 }, i) => { q.setFromAxisAngle(up, -model.rot * Math.PI / 180); mesh.setMatrixAt(i, m4.compose(v.set(model.at[0], model.at[2], model.at[1]), q, s.setScalar(model.scale || 1))); mesh.setColorAt(i, tone.setScalar(0.65 + 0.35 * hurt)); });
            Object.assign(mesh, { castShadow: true, receiveShadow: true, frustumCulled: false }); return mesh;
        });
    }
    dispose() { for (const g of this.shapes.values()) g.dispose(); this.shapes.clear(); this.material.dispose(); }
}
