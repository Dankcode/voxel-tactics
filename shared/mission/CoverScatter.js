import { MAT, AIR, materialById } from '../voxel/Materials.js';
import { coverAt, COVER } from '../voxel/Cover.js';
import { PROP_CATALOG, pickProp } from './PropCatalog.js';

export { PROP_CATALOG };

export function scatterCover(store, opts = {}) {
    const { rng, blocked = () => false, maxGap = 4, targetShare = 0.3, margin = 1, props = PROP_CATALOG } = opts;
    const W = store.width, D = store.depth;
    const budget = opts.budget ?? Math.round(W * D / 32);
    const top = (x, y) => store.surfaces(x, y).at(-1) || null;
    const isOutdoor = (x, y) => {
        if (x < margin || y < margin || x >= W - margin || y >= D - margin || blocked(x, y)) return null;
        const s = top(x, y);
        if (!s || s.headroom < 3) return null;
        const m = materialById(store.get(x, y, s.z));
        if (m.liquid || store.roomAt(x, y, s.z + 1) >= 0) return null;
        return s;
    };
    const placed = [];
    const isCovered = (s) => { const c = coverAt(store, s.x, s.y, s.z); return Math.max(c.n, c.e, c.s, c.w) >= COVER.HALF; };

    const measure = () => {
        const outdoor = [];
        const dist = new Map();
        const queue = [];
        for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
            const s = isOutdoor(x, y); if (!s) continue;
            outdoor.push(s);
            if (isCovered(s)) { dist.set(x + y * W, 0); queue.push(s); }
        }
        const byKey = new Map(outdoor.map(s => [s.x + s.y * W, s]));
        for (let i = 0; i < queue.length; i++) {
            const s = queue[i], d = dist.get(s.x + s.y * W);
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const k = (s.x + dx) + (s.y + dy) * W, n = byKey.get(k);
                if (!n || dist.has(k) || Math.abs(n.z - s.z) > 1) continue;
                dist.set(k, d + 1); queue.push(n);
            }
        }

        let covered = 0, worst = queue.length ? 0 : 99;
        for (const s of outdoor) { const d = dist.get(s.x + s.y * W); if (d === 0) covered++; if (d != null) worst = Math.max(worst, d); }
        return { outdoor, dist, covered, share: outdoor.length ? covered / outdoor.length : 1, maxGap: worst };
    };

    const clear = (x, y, z, own) => {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const k = `${x + dx},${y + dy}`;
            if (own.has(k)) continue;
            for (let h = 1; h <= 2; h++) if (store.isSolid(x + dx, y + dy, z + h)) return false;

            const g = materialById(store.get(x + dx, y + dy, z + 1));
            if (g.part === 2 || materialById(store.get(x + dx, y + dy, z)).part === 4) return false;
        }
        return true;
    };

    const tryPlace = (target, type) => {
        const p = props[type];
        const sides = rng.shuffle([[0, -1], [1, 0], [0, 1], [-1, 0]]);
        for (const [sx, sy] of sides) {
            const len = p.layout === 'single' ? 1 : p.len[0] + Math.floor(rng.next() * (p.len[1] - p.len[0] + 1));
            const px = -sy, py = sx;
            const start = -Math.floor((len - 1) / 2);
            const cells = [];
            for (let i = 0; i < len; i++) cells.push([target.x + sx + px * (start + i), target.y + sy + py * (start + i)]);
            const own = new Set(cells.map(([x, y]) => `${x},${y}`));
            let ok = true;
            for (const [x, y] of cells) {
                const s = isOutdoor(x, y);
                if (!s || s.z !== target.z || !clear(x, y, s.z, own)) { ok = false; break; }
            }
            if (!ok) continue;
            const out = [];
            cells.forEach(([x, y], i) => {
                const stack = p.stack(i, cells.length, rng);
                stack.forEach((m, k) => store.set(x, y, target.z + 1 + k, MAT[m]));
                out.push([x, y, stack.length, stack[0]]);
            });
            return { type, x: target.x, y: target.y, z: target.z, cells: out };
        }
        return null;
    };

    const pick = (target) => pickProp(rng, materialById(store.get(target.x, target.y, target.z)).key, props);

    let m = measure();
    for (let n = 0; n < budget; n++) {
        if (m.maxGap <= maxGap && m.share >= targetShare) break;

        const far = m.outdoor.filter(s => (m.dist.get(s.x + s.y * W) ?? 99) >= 2);
        if (!far.length) break;
        far.sort((a, b) => (m.dist.get(b.x + b.y * W) ?? 99) - (m.dist.get(a.x + a.y * W) ?? 99));
        const pool = far.slice(0, Math.max(6, Math.floor(far.length * 0.08)));
        let done = null;
        for (let tries = 0; tries < 12 && !done; tries++) { const t = pool[Math.floor(rng.next() * pool.length)]; done = tryPlace(t, pick(t)); }
        if (!done) {
            const s = pool[0]; m.dist.set(s.x + s.y * W, 0); continue;
        }
        placed.push(done);
        m = measure();
    }
    return { placed, metrics: { outdoor: m.outdoor.length, covered: m.covered, share: m.share, maxGap: m.maxGap } };
}

export { AIR };
