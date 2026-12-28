import { castRay } from '../voxel/Raycast.js';
import { squareCover } from './SquareInfo.js';
import { standX, standY } from './Units.js';

export const BODY = 0.27, REACH = 0.42, SNAP = 0.8, APART = 0.62;
const SIDES = [['n', 0, -1], ['e', 1, 0], ['s', 0, 1], ['w', -1, 0]];
const round = v => Math.round(v * 100) / 100 || 0, clamp = v => Math.max(-REACH, Math.min(REACH, Number.isFinite(v) ? v : 0));

function room(store, x, y, z, dx, dy, want) {
    const sign = Math.sign(want); let free = Math.abs(want);
    for (const h of [0.45, 1.25]) {
        const a = { x, y, h: z + 1 + h }, far = free + BODY, hit = castRay(store, a, { x: x + dx * sign * far, y: y + dy * sign * far, h: a.h });
        if (hit.hit) free = Math.min(free, Math.max(0, hit.t - BODY));
    }
    return sign * free;
}
export function fitStand(store, cell, ox, oy, others = []) {
    let x = clamp(ox), y = clamp(oy); const cx = cell.x + 0.5, cy = cell.y + 0.5;
    const edge = (dx, dy) => !store.surfaces || store.surfaces(cell.x + dx, cell.y + dy).some(s => Math.abs(s.z - cell.z) < 0.9);
    if (x && store.inBounds?.(cell.x + Math.sign(x), cell.y, 0) !== false) { x = room(store, cx, cy, cell.z, 1, 0, x); if (Math.abs(x) > 0.2 && !edge(Math.sign(x), 0)) x = Math.sign(x) * 0.2; }
    if (y && store.inBounds?.(cell.x, cell.y + Math.sign(y), 0) !== false) { y = room(store, cx + x, cy, cell.z, 0, 1, y); if (Math.abs(y) > 0.2 && !edge(0, Math.sign(y))) y = Math.sign(y) * 0.2; }
    for (let k = 1; k >= 0; k -= 0.25) {
        const px = cx + x * k, py = cy + y * k;
        if (k === 0 || others.every(o => Math.abs(o.z - cell.z) > 1.5 || Math.hypot(standX(o) - px, standY(o) - py) >= APART)) { x *= k; y *= k; break; }
    }
    return { ox: round(x), oy: round(y) };
}
export function coverStands(store, cell) {
    const cover = squareCover(store, cell);
    return SIDES.filter(([k]) => cover[k] > 0).map(([side, dx, dy]) => ({ side, dx, dy, kind: cover[side], cell }));
}
export function pickStand(store, cell, point, { allowed = () => true, others = [], snap = true } = {}) {
    let best = null;
    if (snap) for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const near = dx || dy ? allowed(cell.x + dx, cell.y + dy, cell.z) : cell; if (!near) continue;
        for (const c of coverStands(store, near)) {
            const along = c.dx ? clamp(point.y - near.y - 0.5) : clamp(point.x - near.x - 0.5), ex = near.x + 0.5 + (c.dx ? c.dx * 0.42 : along), ey = near.y + 0.5 + (c.dy ? c.dy * 0.42 : along);
            const d = Math.hypot(point.x - ex, point.y - ey) - (c.kind === 2 ? 0.06 : 0); if (d > SNAP || best && d >= best.d) continue;
            best = { ...c, d, along };
        }
    }
    if (!best) return { cell, ...fitStand(store, cell, point.x - cell.x - 0.5, point.y - cell.y - 0.5, others), cover: null };
    const sides = coverStands(store, best.cell), px = point.x - best.cell.x - 0.5, py = point.y - best.cell.y - 0.5;
    const corner = sides.find(c => (c.dx === 0) !== (best.dx === 0) && (c.dx ? c.dx * px : c.dy * py) > 0.12);
    const ox = best.dx || (corner?.dx ?? best.along), oy = best.dy || (corner?.dy ?? best.along);
    return { cell: best.cell, ...fitStand(store, best.cell, best.dx || corner?.dx ? ox : best.along, best.dy || corner?.dy ? oy : best.along, others), cover: { side: best.side, kind: best.kind, dx: best.dx, dy: best.dy, corner: corner?.side || null } };
}
