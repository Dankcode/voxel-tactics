// PLAN-17 procedural placement: a small, deterministic engine that turns a placement rule (PlacementRules.js) and a
// list of candidate cells into decor placements. It knows nothing about maps: the caller (ExteriorCompiler's
// adapter, or a test) supplies the candidates for the rule's `where` and an `occupied(x, y, r)` check, and applies
// the result. Same seed + same candidates → same placements.
//
// Methods
//   poisson   blue-noise dart throwing: random order, keep a cell only if it is `spacing` from every kept one
//   noise     seeded value noise over the map; cells above `noise.threshold` are kept (patchy, organic spread)
//   along     every `spacing` cells along each straight run of candidates (rows of bins, bollards, planters)
//   cluster   pick seed cells (poisson), then add `cluster.size` neighbours within `cluster.radius` (litter, crates)
import { createRng, hashString } from '../../util/Rng.js';

/** Seeded 2D value noise in [0, 1] with smooth interpolation. */
export function valueNoise(seed) {
    const h = (x, y) => {
        let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
        n = Math.imul(n ^ (n >>> 13), 1274126177);
        return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    };
    const s = t => t * t * (3 - 2 * t);
    return (x, y) => {
        const x0 = Math.floor(x), y0 = Math.floor(y), fx = s(x - x0), fy = s(y - y0);
        const a = h(x0, y0), b = h(x0 + 1, y0), c = h(x0, y0 + 1), d = h(x0 + 1, y0 + 1);
        return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
}

const weightedPick = (rng, kinds) => {
    const list = kinds.map(k => Array.isArray(k) ? k : [k, 1]);
    let total = 0; for (const [, w] of list) total += w;
    let r = rng.next() * total;
    for (const [kind, w] of list) { r -= w; if (r <= 0) return kind; }
    return list.at(-1)[0];
};

function yawFor(rule, cell, rng) {
    if (typeof rule.yaw === 'number') return rule.yaw;
    if (rule.yaw === 'random') return rng.next() * Math.PI * 2;
    if (cell.yaw != null) return cell.yaw;   // candidates may carry a facing (wall normal, road direction)
    return 0;
}

/**
 * Plan one rule.
 * @param {object} rule        a PlacementRules entry
 * @param {Array<{x,y,z,yaw?}>} candidates  cells where the rule may place (already filtered for `where`)
 * @param {{ seed: number|string, occupied?: (x, y, r) => boolean }} ctx
 * @returns {Array<{kind,x,y,z,yaw,rule}>}
 */
export function planPlacements(rule, candidates, { seed = 1, occupied = () => false } = {}) {
    const rng = createRng(typeof seed === 'number' ? seed : hashString(seed));
    const max = Math.min(rule.max ?? Infinity, Math.ceil(candidates.length * (rule.density ?? 1)));
    const spacing = rule.spacing ?? 3, clearance = rule.clearance ?? 0;
    const out = [];
    const farFromKept = (c, d) => out.every(o => Math.hypot(o.x - c.x, o.y - c.y) >= d);
    const ok = (c, d = spacing) => !occupied(c.x, c.y, clearance) && farFromKept(c, d);
    const keep = c => out.push({ kind: weightedPick(rng, rule.kinds), x: c.x, y: c.y, z: c.z, yaw: yawFor(rule, c, rng), rule: rule.id });
    const shuffled = () => rng.shuffle(candidates.slice());
    const method = rule.method || 'poisson';
    if (method === 'poisson') {
        for (const c of shuffled()) { if (out.length >= max) break; if (ok(c)) keep(c); }
    } else if (method === 'noise') {
        const noise = valueNoise(rng.int(0, 0x7fffffff)), scale = rule.noise?.scale ?? 8, threshold = rule.noise?.threshold ?? 0.6;
        const scored = candidates.map(c => ({ c, v: noise(c.x / scale, c.y / scale) })).filter(o => o.v >= threshold).sort((a, b) => b.v - a.v || a.c.y - b.c.y || a.c.x - b.c.x);
        for (const { c } of scored) { if (out.length >= max) break; if (ok(c)) keep(c); }
    } else if (method === 'along') {
        // Straight runs: group by row and by column, keep every `spacing`-th cell with a seeded phase.
        const runs = new Map();
        for (const c of candidates) {
            for (const [key, t] of [[`r${c.y}`, c.x], [`c${c.x}`, c.y]]) { if (!runs.has(key)) runs.set(key, []); runs.get(key).push({ c, t }); }
        }
        const keys = [...runs.keys()].sort();
        for (const key of keys) {
            const run = runs.get(key).sort((a, b) => a.t - b.t);
            if (run.length < (rule.minRun ?? 4)) continue;
            const phase = rng.int(0, Math.max(0, spacing - 1));
            for (const { c, t } of run) { if (out.length >= max) break; if ((t - run[0].t - phase) % spacing === 0 && ok(c, spacing - 0.01)) keep(c); }
        }
    } else if (method === 'cluster') {
        const [lo, hi] = rule.cluster?.size ?? [2, 4], radius = rule.cluster?.radius ?? 1.5;
        const byKey = new Map(candidates.map(c => [`${c.x},${c.y}`, c]));
        for (const seedCell of shuffled()) {
            if (out.length >= max) break;
            if (!ok(seedCell)) continue;
            keep(seedCell);
            const extra = rng.int(lo, hi) - 1;
            const near = [];
            for (let dy = -Math.ceil(radius); dy <= Math.ceil(radius); dy++) for (let dx = -Math.ceil(radius); dx <= Math.ceil(radius); dx++) {
                if ((dx || dy) && Math.hypot(dx, dy) <= radius && byKey.has(`${seedCell.x + dx},${seedCell.y + dy}`)) near.push(byKey.get(`${seedCell.x + dx},${seedCell.y + dy}`));
            }
            for (const c of rng.shuffle(near).slice(0, extra)) if (out.length < max && !occupied(c.x, c.y, 0) && farFromKept(c, 0.99)) keep(c);
        }
    } else throw Error(`placement: unknown method ${method}`);
    return out;
}
