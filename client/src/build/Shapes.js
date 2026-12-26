import * as THREE from 'three';

export const detail = { k: 1 };
const seg = (n, least = 3) => Math.max(least, Math.round(n * detail.k));
export const V = (x, y, z) => new THREE.Vector3(x, y, z), plain = g => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; };
export const at = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz))); g.translate(x, y, z); return g; };
export const box = (w, h, d, ...p) => at(new THREE.BoxGeometry(w, h, d), ...p), ball = (r, ...p) => at(new THREE.SphereGeometry(r, seg(18, 6), seg(12, 4)), ...p), cone = (r, h, ...p) => at(new THREE.ConeGeometry(r, h, seg(14, 5)), ...p), tube = (r0, r1, h, ...p) => at(new THREE.CylinderGeometry(r1, r0, h, seg(14, 5)), ...p), ring = (r, t, ...p) => at(new THREE.TorusGeometry(r, t, seg(8, 4), seg(26, 8)), ...p);
export const stretch = (g, x, y, z) => { g.scale(x, y, z); return g; };
export const lumpy = (g, rng, k, f = 2.1) => { const p = g.attributes.position, a = rng.next() * 9, b = rng.next() * 9; for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)), n = Math.sin(v.x * f + a) * Math.cos(v.y * f * 1.1 + b) + Math.sin(v.z * f * 1.3 + a * b) * 0.6; v.multiplyScalar(1 + n * k); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; };
export const bend = (pts, r0, r1, sides = 8, n = 18) => { sides = seg(sides); n = seg(n, 5); const c = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(c, n, 1, sides, false), p = g.attributes.position; for (let i = 0; i <= n; i++) { const m = c.getPointAt(i / n), r = r0 + (r1 - r0) * i / n; for (let j = 0; j <= sides; j++) { const q = i * (sides + 1) + j; p.setXYZ(q, m.x + (p.getX(q) - m.x) * r, m.y + (p.getY(q) - m.y) * r, m.z + (p.getZ(q) - m.z) * r); } } g.computeVertexNormals(); return g; };
export const spin = (n, f, off = 0) => Array.from({ length: n }, (_, i) => f(off + i / n * Math.PI * 2, i));
export const pair = f => [-1, 1].map(f);
export const beam = (a, b, w, h = w) => { const d = V(...b).sub(V(...a)), g = new THREE.BoxGeometry(d.length(), h, w), m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0), d.clone().normalize())); g.applyMatrix4(m); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return g; };
export const slab = (pts, z0, z1) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), g = new THREE.ExtrudeGeometry(s, { depth: z1 - z0, bevelEnabled: false }); g.translate(0, 0, z0); return g; };
