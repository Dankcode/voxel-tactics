import { materialById } from '../../voxel/Materials.js';
import { DECOR_FOOTPRINTS } from './DecorFootprints.js';
import { PROP_RULES } from './PropRules.js';

export const SOLID_OVERLAP_MAX = 0.12;
export const DECOR_OVERLAP_MAX = 0.03;
export const FLAT_DECOR_H = 0.06;
const NUDGES = Object.freeze([[0, 0], [0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25], [0.25, 0.25], [-0.25, 0.25], [0.25, -0.25], [-0.25, -0.25], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]]);
const TURNS = Object.freeze([0, Math.PI / 2, -Math.PI / 2, Math.PI]);
export const HUNG_DECOR = new Set(['pendant_lamp', 'wall_sconce', 'wall_sign', 'wall_vent', 'storefront_awning', 'highway_gantry_sign', 'motel_sign']);
export const FIXED_DECOR = new Set(['metro_track_tie']);
export const FREE_STANDING = new Set(['bus_stop']);
export const STRUCTURAL_DECOR = new Set(['highway_portal_bent', 'highway_gantry_light', 'road_scaffold_bent', 'hospital_entry', 'rug']);
export const AWNINGS = new Set(['storefront_awning']);
export const HUNG_CLASH = new Set(['stairs_stone', 'stairs_wood', 'steel_stair', 'sidewalk_stair', 'railing']);

export function decorFootprint(d, at = d) {
    const b = DECOR_FOOTPRINTS[d.kind];
    if (!b) return null;
    const [x0, x1, z0, z1, h] = b, sx = d.w || 1, sz = d.d || 1, yaw = at.yaw ?? d.yaw ?? 0, c = Math.cos(yaw), s = Math.sin(yaw);
    const cx = at.x + 0.5, cy = at.y + 0.5;
    const poly = [[x0 * sx, z0 * sz], [x1 * sx, z0 * sz], [x1 * sx, z1 * sz], [x0 * sx, z1 * sz]].map(([lx, lz]) => [cx + c * lx + s * lz, cy - s * lx + c * lz]);
    return { poly, h };
}

const signedArea = P => { let a = 0; for (let i = 0; i < P.length; i++) { const [x1, y1] = P[i], [x2, y2] = P[(i + 1) % P.length]; a += x1 * y2 - x2 * y1; } return a / 2; };

export function overlapArea(A, B) {
    let out = A.slice();
    const sgn = signedArea(B) > 0 ? 1 : -1;
    for (let i = 0; i < B.length && out.length; i++) {
        const [ax, ay] = B[i], [bx, by] = B[(i + 1) % B.length];
        const inside = ([x, y]) => sgn * ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) >= -1e-9;
        const cross = ([px, py], [qx, qy]) => {
            const a1 = by - ay, b1 = ax - bx, c1 = a1 * ax + b1 * ay, a2 = qy - py, b2 = px - qx, c2 = a2 * px + b2 * py, det = a1 * b2 - a2 * b1;
            return [(b2 * c1 - b1 * c2) / det, (a1 * c2 - a2 * c1) / det];
        };
        const prev = out; out = [];
        for (let j = 0; j < prev.length; j++) {
            const p = prev[j], q = prev[(j + 1) % prev.length];
            if (inside(q)) { if (!inside(p)) out.push(cross(p, q)); out.push(q); } else if (inside(p)) out.push(cross(p, q));
        }
    }
    return out.length > 2 ? Math.abs(signedArea(out)) : 0;
}

function solidHit(store, fp, z, over = null, only = null) {
    const xs = fp.poly.map(p => p[0]), ys = fp.poly.map(p => p[1]), top = z + Math.max(1, Math.ceil(fp.h - 0.05));
    for (let x = Math.floor(Math.min(...xs)); x <= Math.floor(Math.max(...xs) - 1e-6); x++) for (let y = Math.floor(Math.min(...ys)); y <= Math.floor(Math.max(...ys) - 1e-6); y++) for (let cz = z; cz < top; cz++) {
        if (!store.inBounds(x, y, cz) || !store.isSolid(x, y, cz) || over?.has(`${x},${y}`)) continue;
        const mat = materialById(store.get(x, y, cz));
        if (mat.render === 'none' || (only && !only.has(mat.key))) continue;
        if (overlapArea(fp.poly, [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]]) > SOLID_OVERLAP_MAX) return true;
    }
    return false;
}

export function decorChecked(d) {
    const anchor = PROP_RULES[d.kind]?.anchor;
    return !d.mounted && !d.side && !HUNG_DECOR.has(d.kind) && !STRUCTURAL_DECOR.has(d.kind) && anchor !== 'wall' && (anchor !== 'attached' || FREE_STANDING.has(d.kind)) && !!DECOR_FOOTPRINTS[d.kind];
}

export function isFlatDecor(d) {
    return (DECOR_FOOTPRINTS[d.kind]?.[4] ?? 0) <= FLAT_DECOR_H;
}

export function resolveDecorCollisions(m, { apply = true } = {}) {
    const store = m.store, decor = m.ctx?.decor || [];
    const report = { checked: 0, moved: 0, turned: 0, dropped: 0, byKind: {} };
    const kept = [];
    const fits = (d, at) => {
        const fp = decorFootprint(d, at);
        if (!fp) return null;
        const cx = Math.floor(at.x + 0.5), cy = Math.floor(at.y + 0.5), z = Math.round(d.z);
        if (!store.inBounds(cx, cy, z) || (store.isSolid(cx, cy, z) && !d.over?.includes(`${cx},${cy}`)) || !(d.free ? store.isSolid(cx, cy, z - 1) || !store.inBounds(cx, cy, z - 1) : store.isSolid(cx, cy, z - 1))) return null;
        if (!isFlatDecor(d) && solidHit(store, fp, z, d.over ? new Set(d.over) : null)) return null;
        for (const o of kept) if (Math.abs(o.z - d.z) < 1 && overlapArea(fp.poly, o.fp.poly) > DECOR_OVERLAP_MAX) return null;
        return fp;
    };
    const order = decor.map((d, i) => ({ d, i })).filter(e => decorChecked(e.d))
        .sort((a, b) => (isFlatDecor(a.d) ? 1 : 0) - (isFlatDecor(b.d) ? 1 : 0) || (FIXED_DECOR.has(b.d.kind) ? 1 : 0) - (FIXED_DECOR.has(a.d.kind) ? 1 : 0) || (b.d.planned ? 1 : 0) - (a.d.planned ? 1 : 0) || areaOf(b.d) - areaOf(a.d) || a.i - b.i);
    const drop = new Set();
    const bump = (kind, what) => { const r = report.byKind[kind] ||= { moved: 0, turned: 0, dropped: 0 }; r[what]++; report[what]++; };
    for (const { d } of order) {
        report.checked++;
        let placed = null;
        const pinned = FIXED_DECOR.has(d.kind) || !!d.over;
        const turns = pinned ? [0] : TURNS, nudges = pinned ? [[0, 0]] : NUDGES;
        search: for (const turn of turns) for (const [ox, oy] of nudges) {
            const at = { x: d.x + ox, y: d.y + oy, yaw: (d.yaw || 0) + turn };
            const fp = fits(d, at);
            if (fp) { placed = { at, fp, turn, moved: ox || oy }; break search; }
        }
        if (!placed) { drop.add(d); bump(d.kind, 'dropped'); continue; }
        if (apply) { d.x = placed.at.x; d.y = placed.at.y; d.yaw = placed.at.yaw; }
        if (placed.moved) bump(d.kind, 'moved'); else if (placed.turn) bump(d.kind, 'turned');
        kept.push({ z: d.z, fp: placed.fp });
    }
    for (const d of decor) {
        if (drop.has(d) || !DECOR_FOOTPRINTS[d.kind] || !AWNINGS.has(d.kind)) continue;
        const fp = decorFootprint(d);
        if (fp && solidHit(store, fp, Math.round(d.z), null, HUNG_CLASH)) { drop.add(d); bump(d.kind, 'dropped'); }
    }
    if (apply && drop.size) for (let i = decor.length - 1; i >= 0; i--) if (drop.has(decor[i])) decor.splice(i, 1);
    return report;
}

function areaOf(d) {
    const b = DECOR_FOOTPRINTS[d.kind];
    return b ? (b[1] - b[0]) * (b[3] - b[2]) * (d.w || 1) * (d.d || 1) : 0;
}

export function decorClashes(store, decor) {
    const out = [], placed = [];
    for (const d of decor) {
        if (!decorChecked(d) || isFlatDecor(d)) continue;
        const fp = decorFootprint(d);
        if (!fp) continue;
        if (solidHit(store, fp, Math.round(d.z), d.over ? new Set(d.over) : null)) out.push({ kind: d.kind, with: 'solid', at: [d.x, d.y, d.z] });
        for (const o of placed) if (Math.abs(o.d.z - d.z) < 1 && overlapArea(fp.poly, o.fp.poly) > DECOR_OVERLAP_MAX) out.push({ kind: d.kind, with: o.d.kind, at: [d.x, d.y, d.z] });
        placed.push({ d, fp });
    }
    return out;
}
