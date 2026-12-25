import { lookAt } from '../../../shared/build/Surfaces.js';
import * as THREE from 'three';
import * as G from '../../../shared/build/Geometry.js';
import { SURFACES } from '../../../shared/build/Catalogue.js';
import { ribbon, smoothPath } from '../../../shared/build/Compile.js';
import { Buffers } from './PartMesh.js';

const REACH = 24, FADE = 16;
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export function buildSurround(map, compiled, looks, materials, painter) {
    const { width: W, depth: D, base } = compiled, group = new THREE.Group(), bufs = new Buffers(), style = map.outside || 'streets', trees = [];
    group.userData.trees = trees;
    if (style === 'dark' || style === 'void') return group;
    const voids = G.union((map.voids || []).map(v => G.shapeArea(v))), inVoid = (x, y) => x < 0 || y < 0 || x > W || y > D || G.pointInArea(voids, x, y);
    const away = p => Math.hypot(Math.max(-p[0], 0, p[0] - W), Math.max(-p[1], 0, p[1] - D)), dark = p => Math.max(0, 1 - away(p) / FADE) ** 1.6;
    if (style === 'roofs') towers(); else land();
    for (const [slot, b] of bufs.map) {
        if (!b.idx.length) continue;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3)); g.setIndex(b.idx);
        const m = new THREE.Mesh(g, materials.get(lookAt(looks, slot))); m.receiveShadow = true; if (lookAt(looks, slot).liquid) m.renderOrder = 4; group.add(m);
    }
    return group;

    function towers() {
        const deep = -26;
        for (const poly of G.subtract(G.area([[0, 0], [W, 0], [W, D], [0, D]]), voids)) painter.prism(bufs, 'wall', looks, poly[0], deep, base - 3.4, { top: false, shade: q => 0.05 + 0.5 * smooth(deep, base, q[2]) });
        for (let i = -3; i < W / 14 + 3; i++) for (let j = -3; j < D / 14 + 3; j++) {
            const x = i * 14 + 1.5, y = j * 14 + 1.5; if (x + 11 > -3 && x < W + 3 && y + 11 > -3 && y < D + 3) continue;
            const top = base - 5 - ((i * 7 + j * 13 + 90) % 6) * 1.7;
            painter.prism(bufs, 'wall', looks, G.rectRing([x, y, 11, 11]), deep, top, { shade: q => 0.04 + 0.3 * dark([Math.max(-9, Math.min(W + 9, q[0])), Math.max(-9, Math.min(D + 9, q[1]))]) * smooth(deep, top, q[2]) });
        }
    }
    function land() {
        const outer = G.area([[-REACH, -REACH], [W + REACH, -REACH], [W + REACH, D + REACH], [-REACH, D + REACH]]), inner = G.subtract(G.area([[0, 0], [W, 0], [W, D], [0, D]]), voids);
        const extended = (map.roads || []).map(r => {
            const p = smoothPath(r.path, r.curve !== false), far = (a, b) => { const l = G.dist(a, b) || 1; return [b[0] + (b[0] - a[0]) / l * 40, b[1] + (b[1] - a[1]) / l * 40]; };
            const out = q => q[0] <= 0.5 || q[1] <= 0.5 || q[0] >= W - 0.5 || q[1] >= D - 0.5, path = [...(out(p[0]) ? [far(p[1], p[0])] : []), ...p, ...(out(p.at(-1)) ? [far(p.at(-2), p.at(-1))] : [])];
            return { road: ribbon(path, r.width || 7), walk: ribbon(path, (r.width || 7) + 2 * Math.max(2, r.walk ?? 2)) };
        });
        const roads = G.intersect(G.subtract(G.union(extended.map(e => e.road)), inner), outer), keep = G.union(extended.map(e => e.walk));
        const lay = (a, slot, h) => { for (const t of G.tiles(a, 3)) for (const poly of t) for (const ring of G.convexPieces(poly)) painter.out(bufs, slot, looks, [0, 0, 1], ring.map(p => [...p, h]), p => [p[0], p[1]], dark); };
        lay(roads, 'road', base);
        const slot = (SURFACES[map.surface] || SURFACES.paving).look;
        if (style === 'hills') { hills(slot, keep); return; }
        if (style === 'sea') { lay(G.subtract(outer, inner, roads), map.sea || 'water', base - 0.9 + 0.14); skirt(); return; }
        lay(G.subtract(outer, inner, roads), slot, base + 0.12);
        if (style === 'plain') { scatter(); return; }
        const blocks = [];
        for (let i = -1; i < Math.ceil(W / 13) + 1; i++) blocks.push([i * 13 + 1, -15, 10, 8, i], [i * 13 + 3, D + 7, 10, 8, i + 40]);
        for (let j = 0; j < Math.ceil(D / 13); j++) blocks.push([-15, j * 13 + 1, 8, 10, j + 80], [W + 7, j * 13 + 3, 8, 10, j + 120]);
        for (const [x, y, w, d, seed] of blocks) {
            const ring = G.rectRing([x, y, w, d]);
            if (keep.length && G.intersect(G.area(ring), keep).length) continue;
            const h = 3.4 + ((seed * 7 + 3) % 5) * 0.5, k = q => Math.min(0.55, dark(q) + 0.04) * (0.5 + 0.5 * Math.min(1, (q[2] - base) / 2));
            painter.prism(bufs, 'wall', looks, ring, base, base + h, { shade: k });
        }
    }
    function skirt() { for (const poly of inner0()) for (const ringPts of poly) ringPts.forEach((a, i) => { const b = ringPts[(i + 1) % ringPts.length], l = G.dist(a, b); if (l < 0.01 || !((a[0] < 0.1 && b[0] < 0.1) || (a[1] < 0.1 && b[1] < 0.1) || (a[0] > W - 0.1 && b[0] > W - 0.1) || (a[1] > D - 0.1 && b[1] > D - 0.1))) return; const n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, 0]; painter.out(bufs, 'bank', looks, n, [[...a, base - 1.2], [...b, base - 1.2], [...b, base + 0.12], [...a, base + 0.12]], null, q => 0.5 + 0.5 * (q[2] - base + 1.2) / 1.3); }); }
    function inner0() { return G.subtract(G.area([[0, 0], [W, 0], [W, D], [0, D]]), voids); }
    function scatter() {
        const kinds = map.outsideTrees || ['tree_round', 'tree_oak', 'tree_conifer', 'tree_birch'], every = map.outsideGap || 5; if (!kinds.length) return;
        for (let y = -14; y < D + 14; y += every) for (let x = -14; x < W + 14; x += every) { const q = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1, px = x + (q * 7 % 1 - 0.5) * every * 0.8, py = y + (q * 13 % 1 - 0.5) * every * 0.8; if (away([px, py]) < 1.6 || q < 0.3 || (map.roads || []).some(r => { const a = r.path[0], b = r.path.at(-1), l = G.dist(a, b), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return Math.abs((px - a[0]) * u[1] - (py - a[1]) * u[0]) < (r.width || 7) / 2 + 2; })) continue; trees.push({ pieces: [[kinds[Math.floor(q * 997) % kinds.length], 0, 0, 0]], at: [px, py, base + 0.1], rot: q * 9999 % 360, scale: 0.85 + (q * 31 % 1) * 0.5, art: map.outsideArt, shade: 0.25 + 0.75 * dark([px, py]) }); }
    }
    function hills(slot, keep) {
        const X0 = -REACH, Y0 = -REACH, NX = W + 2 * REACH + 1, NY = D + 2 * REACH + 1, far = new Float32Array(NX * NY).fill(1e9), at = (x, y) => (y - Y0) * NX + x - X0;
        for (let y = Y0; y < Y0 + NY; y++) for (let x = X0; x < X0 + NX; x++) if (x >= 0 && y >= 0 && x <= W && y <= D && [[0.1, 0.1], [-0.1, 0.1], [0.1, -0.1], [-0.1, -0.1]].some(([i, j]) => !inVoid(x + i, y + j)) || G.pointInArea(keep, x, y)) far[at(x, y)] = 0;
        const pass = (ys, xs, near) => { for (const y of ys) for (const x of xs) for (const [i, j, c] of near) if (x + i >= X0 && y + j >= Y0 && x + i < X0 + NX && y + j < Y0 + NY) far[at(x, y)] = Math.min(far[at(x, y)], far[at(x + i, y + j)] + c); };
        const xs = Array.from({ length: NX }, (_, i) => X0 + i), ys = Array.from({ length: NY }, (_, i) => Y0 + i);
        pass(ys, xs, [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.414], [1, -1, 1.414]]); pass([...ys].reverse(), [...xs].reverse(), [[1, 0, 1], [0, 1, 1], [1, 1, 1.414], [-1, 1, 1.414]]);
        const height = (x, y) => { const f = far[at(x, y)]; return base + 0.12 + smooth(0.5, 11, f) * (1.9 + 1.3 * Math.sin(x * 0.21 + 1.3) * Math.cos(y * 0.19) + 0.9 * Math.sin(x * 0.11 - y * 0.13)); };
        const normal = (x, y) => { const c = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), n = [height(c(x - 1, X0, X0 + NX - 1), y) - height(c(x + 1, X0, X0 + NX - 1), y), height(x, c(y - 1, Y0, Y0 + NY - 1)) - height(x, c(y + 1, Y0, Y0 + NY - 1)), 2], l = Math.hypot(...n); return n.map(v => v / l); };
        for (let y = Y0; y < Y0 + NY - 1; y++) for (let x = X0; x < X0 + NX - 1; x++) {
            if (!inVoid(x + 0.5, y + 0.5)) continue;
            const road = G.pointInArea(keep, x + 0.5, y + 0.5) && extendedRoad(x + 0.5, y + 0.5); if (road) continue;
            const q = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]];
            painter.out(bufs, slot, looks, [0, 0, 1], q.map(p => [...p, height(...p)]), p => [p[0], p[1]], dark, q.map(p => normal(...p)));
            const r = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
            if (r > 0.972 && far[at(x, y)] > 2.5 && away([x, y]) < FADE * 0.8) (!map.outsideTrees || map.outsideTrees.length) && trees.push({ art: map.outsideArt, pieces: [[(map.outsideTrees || ['tree_round', 'tree_conifer', 'tree_birch', 'tree_oak'])[Math.floor(r * 1000) % (map.outsideTrees || [1, 1, 1, 1]).length], 0, 0, 0]], at: [x + 0.5, y + 0.5, height(x, y) - 0.1], rot: r * 9999 % 360, scale: 0.9 + (r * 77 % 0.4), shade: Math.max(0.2, dark([x, y])) });
        }
        function extendedRoad(x, y) { return (map.roads || []).some(r => { const a = r.path[0], b = r.path.at(-1), l = G.dist(a, b), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return Math.abs((x - a[0]) * u[1] - (y - a[1]) * u[0]) < (r.width || 7) / 2; }); }
    }
}
