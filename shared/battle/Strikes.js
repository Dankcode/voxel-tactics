import { AIR, MATERIALS } from '../voxel/Materials.js';
import { scorchBlast, isProtectedFloor } from '../voxel/Destruction.js';
import { occupiedCells } from './Walker.js';
import { alive } from './Units.js';

export const STRIKES = Object.freeze({
    carpet_bomb: { halfLength: 7, halfWidth: 4, bombs: 3, bombRadius: 3.5, minSeparation: 4, inset: true, damage: 40, edgeDamage: 0 },
    orbital_laser: { halfLength: 16, halfWidth: 2, coreWidth: 1, damage: 40 },
    killstreak_strike: { halfLength: 7, halfWidth: 4, bombs: 3, bombRadius: 3, minSeparation: 4, inset: true, damage: 25, edgeDamage: 0 }
});
const STOREY = 3;
const STRUCTURE_DEPTH = 2 * STOREY;

export const STRIKE_DIRS = Object.freeze([
    { ax: 1, ay: 0 },
    { ax: Math.SQRT1_2, ay: Math.SQRT1_2 },
    { ax: 0, ay: 1 },
    { ax: -Math.SQRT1_2, ay: Math.SQRT1_2 }
]);

export function strikeDirFromAxis(axis) {
    if (!axis) return 0;
    return Math.abs(axis.ax) >= Math.abs(axis.ay) ? 0 : 2;
}

export function strikeAxis(to, from = null, dir = null) {
    if (dir != null && Number.isInteger(dir)) return STRIKE_DIRS[((dir % 4) + 4) % 4];
    if (!from) return { ax: 1, ay: 0 };
    const dx = to.x - from.x, dy = to.y - from.y;
    return Math.abs(dx) >= Math.abs(dy) ? { ax: 1, ay: 0 } : { ax: 0, ay: 1 };
}

const topOf = (store, x, y, fallback) => { const t = store.topSolid(x, y); return t >= 0 ? t : fallback; };

export function footprint(b, id, to, from = null, dir = null) {
    const s = STRIKES[id], cells = [], st = b.store;
    if (!s || !to) return cells;
    const { ax, ay } = strikeAxis(to, from, dir);
    if (ax === 0 || ay === 0) {
        for (let along = -s.halfLength; along <= s.halfLength; along++) for (let side = -s.halfWidth; side <= s.halfWidth; side++) {
            const x = to.x + ax * along + ay * side, y = to.y + ay * along + ax * side;
            if (st.inBounds(x, y, 0)) cells.push({ x, y, z: topOf(st, x, y, to.z ?? 0) });
        }
        return cells;
    }
    const px = -ay, py = ax, R = Math.ceil(Math.hypot(s.halfLength, s.halfWidth)) + 1;
    for (let y = to.y - R; y <= to.y + R; y++) for (let x = to.x - R; x <= to.x + R; x++) {
        if (!st.inBounds(x, y, 0)) continue;
        const dx = x - to.x, dy = y - to.y;
        if (Math.abs(dx * ax + dy * ay) <= s.halfLength + 0.01 && Math.abs(dx * px + dy * py) <= s.halfWidth + 0.01) {
            cells.push({ x, y, z: topOf(st, x, y, to.z ?? 0) });
        }
    }
    return cells;
}

export function airstrikeBombs(b, to, from = null, id = 'carpet_bomb', dir = null) {
    const s = STRIKES[id], { ax, ay } = strikeAxis(to, from, dir), px = -ay, py = ax, out = [];
    const inset = s.inset ? Math.floor(s.bombRadius) : 0, rl = Math.max(0, s.halfLength - inset), rw = Math.max(0, s.halfWidth - inset);
    const at = (along, side) => (ax === 0 || ay === 0)
        ? { x: to.x + ax * along + ay * side, y: to.y + ay * along + ax * side }
        : { x: Math.round(to.x + ax * along + px * side), y: Math.round(to.y + ay * along + py * side) };
    const pick = () => at(Math.round((b.rng.next() * 2 - 1) * rl), Math.round((b.rng.next() * 2 - 1) * rw));

    const fallback = [[-1, -1], [0, 1], [1, -1]].map(([fa, fs]) => at(Math.round(fa * rl), Math.round(fs * rw)));
    for (let i = 0; i < s.bombs; i++) {
        let p = null;
        for (let k = 0; k < 40 && !p; k++) { const q = pick(); if (out.every(o => Math.hypot(o.x - q.x, o.y - q.y) >= s.minSeparation)) p = q; }
        if (!p) return fallback.slice(0, s.bombs);
        out.push(p);
    }
    return out;
}

export function drapeFootprint(store, cells, cutZ = Infinity) {
    if (!Number.isFinite(cutZ)) return cells;
    const out = [];
    for (const c of cells) {
        const s = store.surfaces(c.x, c.y).filter(q => q.z < cutZ - 1).at(-1);
        if (s) out.push({ x: c.x, y: c.y, z: s.z });
    }
    return out;
}

function carveColumn(b, x, y, { structure = STRUCTURE_DEPTH } = {}) {
    const st = b.store, W = st.width;
    if (!st.inBounds(x, y, 0)) return;
    const ground = b.grenadeGroundLevels?.[x + y * W] ?? 0;
    const top = st.topSolid(x, y);
    if (top <= ground) return;
    const kill = z => {
        if (isProtectedFloor(st, x, y, z, b.grenadeGroundLevels)) return;
        const m = st.material(x, y, z);
        if (m.id !== AIR && Number.isFinite(m.hp) && !m.liquid) { st.set(x, y, z, AIR); b.stats.voxelsDestroyed++; }
    };
    const low = Math.max(ground + 1, top - structure + 1);
    for (let z = top; z >= low; z--) kill(z);
}

function carveWalls(b, p, r) {
    const st = b.store, cx = p.x + 0.5, cy = p.y + 0.5, top = topOf(st, p.x, p.y, 0) + 1, seen = new Set();
    st.eachBucket([cx - r, cy - r, cx + r, cy + r], list => { for (const e of list) seen.add(e.p); });
    for (const q of seen) {
        if (q.broken || q.kind === 'ground' || q.kind === 'floor' && !(q.level > 0) || !Number.isFinite(MATERIALS[q.material].hp)) continue;
        const [x0, y0, x1, y1] = st.boxOf(q), z1 = Math.max(...q.solids.map(s => s.z1));
        if (z1 < top - STRUCTURE_DEPTH || Math.hypot(Math.max(x0 - cx, 0, cx - x1), Math.max(y0 - cy, 0, cy - y1)) > r - 0.4) continue;
        st.breakPart(q); b.stats.voxelsDestroyed++;
    }
}

export function executeStrike(b, u, id, to, dir = null) {
    const s = STRIKES[id], cells = footprint(b, id, to, u, dir), hit = new Map();
    const hurt = (e, dmg) => hit.set(e.id, Math.max(hit.get(e.id) || 0, dmg));
    const inside = (e, test) => occupiedCells(e).some(p => test(p.x, p.y)); let hitCenters = [to];
    const changes = b.store.record(() => {
        if (s.bombs) {
            const bombs = airstrikeBombs(b, to, u, id, dir), r2 = s.bombRadius ** 2; hitCenters = bombs;

            b.emit({ t: 'strike', unitId: u.id, abilityId: id, to, dir, bombs: bombs.map(p => ({ x: p.x + 0.5, y: p.y + 0.5, h: topOf(b.store, p.x, p.y, to.z ?? 0) + 1.2 })), radius: s.bombRadius, cells: cells.length });
            for (const c of cells) {
                const d2 = Math.min(...bombs.map(p => (c.x - p.x) ** 2 + (c.y - p.y) ** 2));
                if (d2 <= r2) carveColumn(b, c.x, c.y, { crater: d2 <= (s.bombRadius - 1.2) ** 2 ? 1 : 0 });
            }

            if (b.store.build) for (const p of bombs) carveWalls(b, p, s.bombRadius);
            bombs.forEach((p, i) => {
                const h = topOf(b.store, p.x, p.y, to.z ?? 0) + 1.2;
                scorchBlast(b.store, { x: p.x + 0.5, y: p.y + 0.5, h, radius: s.bombRadius });
                b.emit({ t: 'explosion', x: p.x + 0.5, y: p.y + 0.5, h, radius: s.bombRadius, element: 'geo', source: id, salvo: i, of: bombs.length });
            });
            const inRect = (x, y) => cells.some(c => c.x === x && c.y === y);
            for (const e of b.units.filter(alive)) {
                if (inside(e, (x, y) => bombs.some(p => (x - p.x) ** 2 + (y - p.y) ** 2 <= r2))) hurt(e, s.damage);
                else if (s.edgeDamage && inside(e, inRect)) hurt(e, s.edgeDamage);
            }
        } else {
            const { ax, ay } = strikeAxis(to, u, dir);
            for (const c of cells) {
                const side = Math.abs((c.x - to.x) * (-ay) + (c.y - to.y) * ax);
                carveColumn(b, c.x, c.y, { structure: Infinity, crater: side <= s.coreWidth ? 1 : 0 });
            }
            for (let along = -s.halfLength; along <= s.halfLength; along += 4) {
                const x = Math.round(to.x + ax * along), y = Math.round(to.y + ay * along);
                if (!b.store.inBounds(x, y, 0)) continue;
                const h = topOf(b.store, x, y, to.z ?? 0) + 1;
                b.emit({ t: 'explosion', x: x + 0.5, y: y + 0.5, h, radius: s.halfWidth + 0.5, element: 'pyro', source: id });
            }
            for (const e of b.units.filter(alive)) if (inside(e, (x, y) => cells.some(c => c.x === x && c.y === y))) hurt(e, s.damage);
        }
        b.settle({ preserveFloors: true });
    });
    b.emit({ t: 'voxels', changes }); b.checkFalls();
    for (const [uid, dmg] of hit) {
        const e = b.unit(uid);
        if (!e || !alive(e)) continue;
        b.dealDamage(e, 'torso', dmg, { pierce: 99, source: id, applyStatuses: false });
        if (alive(e)) {
            const origin = hitCenters.slice().sort((a, c) => Math.hypot(e.x - a.x, e.y - a.y) - Math.hypot(e.x - c.x, e.y - c.y))[0] || to;
            b.knockback(e, e.x - origin.x, e.y - origin.y, 2);
        }
    }
    return cells;
}

export function commanderStrike(b, u, to, dir = null) { return executeStrike(b, u, 'killstreak_strike', to, dir); }
