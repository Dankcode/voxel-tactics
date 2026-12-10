import * as THREE from 'three';

const PALETTE = {
    commercial: [[0.56, 0.55, 0.53], [0.45, 0.47, 0.5], [0.62, 0.58, 0.52]],
    residential: [[0.6, 0.48, 0.4], [0.66, 0.62, 0.55], [0.5, 0.42, 0.36]],
    industrial: [[0.5, 0.5, 0.48], [0.42, 0.44, 0.45], [0.55, 0.5, 0.42]],
    historic: [[0.62, 0.56, 0.47], [0.55, 0.47, 0.4], [0.66, 0.62, 0.56]],
    default: [[0.55, 0.54, 0.52], [0.48, 0.48, 0.5], [0.6, 0.57, 0.52]]
};
const ASPHALT = [0.16, 0.17, 0.18], PAVEMENT = [0.36, 0.36, 0.35], LINE = [0.78, 0.75, 0.6], WINDOW = [0.12, 0.14, 0.17];
const LIT = [0.85, 0.72, 0.45], RUBBLE = [0.46, 0.43, 0.4], WRECK = [0.22, 0.2, 0.18], TAPE = [0.85, 0.7, 0.1];

function hash(...n) { let h = 2166136261; for (const v of n) { h ^= (v * 2654435761) >>> 0; h = Math.imul(h, 16777619) >>> 0; } return (h >>> 0) / 4294967296; }

class Builder {
    constructor() { this.pos = []; this.nrm = []; this.col = []; this.boxes = 0; }
    box(x0, z0, x1, z1, y0, y1, c, { top = true, bottom = false } = {}) {
        const faces = [
            [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]],
            [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]],
            [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]],
            [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]]
        ];
        if (top) faces.push([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]]);
        if (bottom) faces.push([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]]);
        for (const [a, b, cc, d, n] of faces) for (const p of [a, b, cc, a, cc, d]) { this.pos.push(...p); this.nrm.push(...n); this.col.push(...c); }
        this.boxes++;
    }
    slab(x0, z0, x1, z1, y, c) {
        for (const p of [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z1], [x1, y, z0], [x0, y, z0]]) { this.pos.push(...p); this.nrm.push(0, 1, 0); this.col.push(...c); }
    }
    heap(cx, cz, r, y, seed, c = RUBBLE) {
        for (let k = 0; k < 7; k++) {
            const a = hash(seed, k) * Math.PI * 2, d = hash(seed, k, 1) * r * 0.6, s = r * (0.35 + 0.35 * hash(seed, k, 2)), h = 0.25 + hash(seed, k, 3) * 0.6 * (1 - d / r);
            const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, sh = 0.85 + 0.25 * hash(seed, k, 4);
            this.box(x - s / 2, z - s / 2, x + s / 2, z + s / 2, y, y + h, c.map(v => v * sh));
        }
    }
    mesh() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
        const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
        m.receiveShadow = true; m.castShadow = false;
        m.userData.worldRing = true; m.userData.noPick = true;
        return m;
    }
}

const CONNECTS = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };

export function ringRoadAt(world, lx, ly) {
    const inside = lx >= 0 && ly >= 0 && lx < world.LW && ly < world.LD;
    const roadOf = (x, y) => world.roads.find(r => r.lx === x && r.ly === y)?.road || null;
    if (inside) return roadOf(lx, ly);
    const cx = Math.max(0, Math.min(world.LW - 1, lx)), cy = Math.max(0, Math.min(world.LD - 1, ly));
    if (cx !== lx && cy !== ly) return null;
    const side = lx < 0 ? 'w' : lx >= world.LW ? 'e' : ly < 0 ? 'n' : 's';
    const edge = roadOf(cx, cy);
    if (!edge?.[side]) return null;
    return side === 'w' || side === 'e' ? { w: true, e: true, n: false, s: false } : { n: true, s: true, w: false, e: false };
}

export function buildWorldRing(world, { margin = 3, ground = null } = {}) {
    if (!world) return null;
    const L = world.lot, top = (ground ?? world.datum) + 1 - 0.02, b = new Builder();
    const ringSet = new Set(world.ring.map(r => `${r.lx},${r.ly}`));
    const district = (lx, ly) => world.ring.find(r => r.lx === lx && r.ly === ly)?.district || null;
    const isDrawn = (lx, ly) => lx < 0 || ly < 0 || lx >= world.LW || ly >= world.LD || ringSet.has(`${lx},${ly}`);
    for (let ly = -margin; ly < world.LD + margin; ly++) for (let lx = -margin; lx < world.LW + margin; lx++) {
        if (!isDrawn(lx, ly)) continue;
        const x0 = lx * L, z0 = ly * L, x1 = x0 + L, z1 = z0 + L, road = ringRoadAt(world, lx, ly);
        if (road) {
            b.slab(x0, z0, x1, z1, top, ASPHALT);
            const ew = road.e || road.w, ns = road.n || road.s;
            if (!road.n) b.box(x0, z0, x1, z0 + 1.5, top - 0.2, top + 0.15, PAVEMENT);
            if (!road.s) b.box(x0, z1 - 1.5, x1, z1, top - 0.2, top + 0.15, PAVEMENT);
            if (!road.w) b.box(x0, z0, x0 + 1.5, z1, top - 0.2, top + 0.15, PAVEMENT);
            if (!road.e) b.box(x1 - 1.5, z0, x1, z1, top - 0.2, top + 0.15, PAVEMENT);
            if (ew && !ns) for (let t = 0.5; t < L; t += 2) b.slab(x0 + t, z0 + L / 2 - 0.06, x0 + t + 1, z0 + L / 2 + 0.06, top + 0.01, LINE);
            if (ns && !ew) for (let t = 0.5; t < L; t += 2) b.slab(x0 + L / 2 - 0.06, z0 + t, x0 + L / 2 + 0.06, z0 + t + 1, top + 0.01, LINE);
            continue;
        }
        b.slab(x0, z0, x1, z1, top, PAVEMENT);
        const pal = PALETTE[district(lx, ly)] || PALETTE.default, h0 = hash(lx, ly, 7);
        const c = pal[Math.floor(h0 * pal.length) % pal.length].map(v => v * 0.62);
        const away = Math.max(lx < 0 ? -lx : lx >= world.LW ? lx - world.LW + 1 : 0, ly < 0 ? -ly : ly >= world.LD ? ly - world.LD + 1 : 0);
        const maxStoreys = away === 0 ? 2 : away === 1 ? 3 : 4;
        const split = hash(lx, ly, 3) < 0.4, parts = split ? [[x0 + 1, x0 + L / 2 - 0.25], [x0 + L / 2 + 0.25, x1 - 1]] : [[x0 + 1, x1 - 1]];
        parts.forEach(([a, bx], i) => {
            const storeys = 1 + Math.floor(hash(lx, ly, i, 11) * maxStoreys);
            const h = storeys * 3;
            b.box(a, z0 + 1, bx, z1 - 1, top, top + h, c);
            b.box(a - 0.05, z0 + 0.95, bx + 0.05, z1 - 0.95, top + h, top + h + 0.35, c.map(v => v * 0.8));
            for (let s = 0; s < storeys; s++) {
                const wy = top + s * 3 + 1.1, lit = hash(lx, ly, i, s) < 0.25 ? LIT : WINDOW;
                b.box(a - 0.04, z0 + 0.96, bx + 0.04, z0 + 1, wy, wy + 0.9, lit, { top: false });
                b.box(a - 0.04, z1 - 1, bx + 0.04, z1 - 0.96, wy, wy + 0.9, lit, { top: false });
            }
        });
    }
    for (const c of world.closures || []) {
        const [dx, dy] = CONNECTS[c.side], lx = c.lx + dx, ly = c.ly + dy;
        const cx = lx * L + L / 2, cz = ly * L + L / 2, seed = (lx * 73 + ly * 19) >>> 0;
        if (c.into === 'ring' && hash(seed, 1) < 0.5) {
            const along = c.side === 'n' || c.side === 's';
            const [hx, hz] = along ? [4.2, 1.3] : [1.3, 4.2];
            b.box(cx - hx, cz - hz, cx + hx, cz + hz, top + 0.3, top + 2.6, WRECK);
            b.heap(cx + dx * 2.5, cz + dy * 2.5, 2.2, top, seed);
        } else {
            b.heap(cx, cz, 3.4, top, seed);
            b.heap(cx - dy * 2.4, cz - dx * 2.4, 2.4, top, seed + 1);
            b.box(cx - 1.6, cz - 1.6, cx + 1.6, cz + 1.6, top + 0.4, top + 0.75, RUBBLE.map(v => v * 0.8));
        }
        const ex = c.lx * L + (c.side === 'e' ? L + 0.6 : c.side === 'w' ? -0.6 : 0), ez = c.ly * L + (c.side === 's' ? L + 0.6 : c.side === 'n' ? -0.6 : 0);
        for (let t = 1; t < L; t += 3) {
            const px = c.side === 'n' || c.side === 's' ? c.lx * L + t : ex, pz = c.side === 'n' || c.side === 's' ? ez : c.ly * L + t;
            b.box(px - 0.05, pz - 0.05, px + 0.05, pz + 0.05, top, top + 1.1, TAPE);
        }
    }
    const mesh = b.mesh();
    mesh.userData.stats = { boxes: b.boxes, triangles: b.pos.length / 9 };
    return mesh;
}
