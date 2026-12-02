// PLAN-18 prop placement rules. One table says where every outdoor prop kind may stand, which way it faces and how much
// room it needs; one pass (enforcePropRules) checks every outdoor decor prop a map placed against that table, nudges a
// prop that is nearly right onto the closest spot that satisfies its rule, turns it to face what it serves, and drops
// what cannot be placed sensibly. The rules are written out for people in docs/PROP-PLACEMENT-RULES.md.
//
// Anchors (what a prop is placed against):
//   kerb      on the sidewalk row touching the carriageway (poles, lamps, signs, bus stops)
//   corner    on the kerb at a junction corner, road on two sides (traffic signals, street-name blades)
//   wall      flush on an opaque facade, never on a door or window (sconces, signs, vents, awnings)
//   open      on clear walkable ground off the road (park lamps, bollard lights, work lights, yard kit)
//   attached  belongs to another object (flowers in a planter, cordon tape on a barrier): left alone
//
// Facing (yaw follows the kit convention: yaw = atan2(dx, dy), the piece's +Z):
//   road      toward the carriageway (lamp arms and signal masts reach over the road)
//   traffic   along the road, toward approaching traffic (stop and speed signs face away from the junction ahead)
//   junction  diagonally into the junction (street-name blades, signals)
//   out       away from the wall it hangs on
//   centre    toward the open area it lights (work lights, floodlights)
//   any       keep the yaw it was given
//
// Shared constraints for standing props: solid, dry, level ground that is not road; headroom for the prop's height;
// never in a door apron (the two cells in front of a door and one either side); never on a reserved path (m.keep);
// at least `spacing` cells from another prop of the same kind and 1.5 from any other standing prop.
// Decor only: no voxels change, so cover, paths and the tactical gates cannot.
import { materialById } from '../../voxel/Materials.js';

const R = (anchor, spacing, height, faces, extra = {}) => Object.freeze({ anchor, spacing, height, faces, ...extra });

/** kind → { anchor, spacing (cells, same kind), height (cells of headroom), faces, search (cells to look for a better spot) } */
export const PROP_RULES = Object.freeze({
    traffic_signal: R('corner', 6, 4, 'junction', { search: 3 }),
    street_sign: R('corner', 6, 3, 'junction', { search: 3, fallback: 'kerb' }),
    stop_sign: R('kerb', 6, 3, 'traffic', { search: 3, junctionWithin: 6 }),
    speed_sign: R('kerb', 10, 3, 'traffic', { search: 4, junctionClear: 5 }),
    no_entry_sign: R('kerb', 8, 3, 'traffic', { search: 3 }),
    utility_pole: R('kerb', 9, 5, 'road', { search: 3, junctionClear: 3 }),
    streetlight: R('kerb', 8, 5, 'road', { search: 2, junctionClear: 2 }),
    streetlight_double: R('kerb', 8, 5, 'road', { search: 2, junctionClear: 2 }),
    sodium_mast: R('kerb', 8, 5, 'road', { search: 2, junctionClear: 2 }),
    park_lamp: R('open', 6, 3, 'any', { search: 2 }),
    bollard_light: R('open', 3, 1, 'any', { search: 1 }),
    work_light: R('open', 8, 3, 'centre', { search: 2, preferBack: true }),
    floodlight: R('open', 8, 4, 'centre', { search: 2, preferBack: true }),
    checkpoint_sign: R('open', 3, 2, 'road', { search: 2 }),
    cable_spool: R('open', 4, 1, 'any', { search: 2, preferBack: true }),
    wall_sconce: R('wall', 2, 1, 'out'),
    wall_sign: R('wall', 3, 1, 'out'),
    wall_vent: R('wall', 2, 1, 'out'),
    storefront_awning: R('wall', 0, 1, 'out'),
    bus_stop: R('attached', 0, 0, 'any'),           // the decor of a voxel bus shelter: moves only with it
    flowers: R('attached', 0, 0, 'any'),
    cordon: R('attached', 0, 0, 'any'),
    rooftop_vent: R('attached', 0, 0, 'any')
});

const ROAD_KEYS = new Set(['asphalt', 'road_mark', 'road']);
const WET_KEYS = new Set(['water', 'deep_water', 'ice', 'deep_ice']);
const DOOR_KEYS = new Set(['door', 'door_locked', 'door_open']);
const SEE_THROUGH = new Set(['glass', ...DOOR_KEYS]);
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const k2 = (x, y) => `${x},${y}`;
const yawOf = (dx, dy) => Math.atan2(dx, dy);

/** Surface helpers over a voxel store (z is the cell a standing prop occupies; its ground is z - 1). */
export function propSurface(store) {
    const key = (x, y, z) => store.inBounds(x, y, z) ? materialById(store.get(x, y, z)).key : null;
    const isRoad = (x, y, z) => ROAD_KEYS.has(key(x, y, z - 1)) && !store.isSolid(x, y, z);
    const ground = (x, y, z) => {
        if (!store.inBounds(x, y, z) || !store.isSolid(x, y, z - 1)) return false;
        const g = key(x, y, z - 1);
        return !ROAD_KEYS.has(g) && !WET_KEYS.has(g) && !DOOR_KEYS.has(g);
    };
    const headroom = (x, y, z, h) => { for (let k = 0; k < Math.max(1, h); k++) if (!store.inBounds(x, y, z + k) || store.isSolid(x, y, z + k) || store.get(x, y, z + k) !== 0) return false; return true; };
    const level = (x, y, z) => DIRS.filter(([dx, dy]) => store.inBounds(x + dx, y + dy, z) && store.isSolid(x + dx, y + dy, z - 1) && !store.isSolid(x + dx, y + dy, z)).length >= 2;
    const roadDirs = (x, y, z) => DIRS.filter(([dx, dy]) => isRoad(x + dx, y + dy, z));
    const opaqueWall = (x, y, z) => store.inBounds(x, y, z) && store.isSolid(x, y, z) && !SEE_THROUGH.has(key(x, y, z));
    return { key, isRoad, ground, headroom, level, roadDirs, opaqueWall };
}

/** Cells in front of exterior doors (two deep, one either side): props never stand there. */
export function doorAprons(store, zLo, zHi) {
    const out = new Set();
    for (let z = Math.max(0, zLo); z <= Math.min(store.height - 1, zHi); z++) for (let y = 0; y < store.depth; y++) for (let x = 0; x < store.width; x++) {
        if (!DOOR_KEYS.has(materialById(store.get(x, y, z)).key)) continue;
        for (const [dx, dy] of DIRS) {
            if (store.isSolid(x + dx, y + dy, z)) continue;
            for (let depth = 1; depth <= 2; depth++) for (let side = -1; side <= 1; side++) out.add(k2(x + dx * depth + dy * side, y + dy * depth + dx * side));
        }
    }
    return out;
}

/**
 * Check, nudge and orient every outdoor decor prop of map `m` (ctx.decor items with no room). Returns a report:
 * { checked, kept, moved, turned, dropped, byKind: { kind: { kept, moved, dropped } }, violations: [...] }.
 * `apply: false` only reports (the audit tool uses it to measure a map as generated).
 */
export function enforcePropRules(m, { apply = true, rules = PROP_RULES } = {}) {
    const store = m.store, decor = m.ctx?.decor || [], S = propSurface(store);
    // `mounted` props are fixed to a structure on purpose (deck-parapet signs, gantries): treated like attached ones.
    const outdoor = decor.filter(d => d.room == null && !d.mounted && rules[d.kind]);
    const report = { checked: outdoor.length, kept: 0, moved: 0, turned: 0, dropped: 0, byKind: {}, violations: [] };
    if (!outdoor.length) return report;
    const zs = outdoor.map(d => Math.round(d.z));
    const aprons = doorAprons(store, Math.min(...zs) - 1, Math.max(...zs) + 1);
    const keep = m.keep || new Set();
    const standing = [];
    const bump = (kind, what) => { const b = report.byKind[kind] ||= { kept: 0, moved: 0, dropped: 0 }; b[what]++; report[what]++; };

    // Junction finder along a kerb: walking the sidewalk row parallel to the road, a junction is where road appears on it.
    const junctionDir = (x, y, z, [rx, ry], reach = 20) => {
        const t = [Math.abs(ry), Math.abs(rx)];
        let best = null;
        for (const s of [1, -1]) for (let k = 1; k <= reach; k++) {
            const cx = x + t[0] * s * k, cy = y + t[1] * s * k;
            if (!store.inBounds(cx, cy, z)) break;
            if (S.isRoad(cx, cy, z)) { if (!best || k < best.k) best = { k, s: [t[0] * s, t[1] * s] }; break; }
        }
        return best;
    };
    const corner = (x, y, z) => {
        let sx = 0, sy = 0;
        for (let k = 1; k <= 2 && !sx; k++) for (const dx of [1, -1]) if (S.isRoad(x + dx * k, y, z)) { sx = dx; break; }
        for (let k = 1; k <= 2 && !sy; k++) for (const dy of [1, -1]) if (S.isRoad(x, y + dy * k, z)) { sy = dy; break; }
        return sx && sy ? [sx, sy] : null;
    };
    const spacedOk = (d, x, y, rule) => standing.every(o => {
        const dist = Math.hypot(o.x - x, o.y - y);
        return dist >= 1.2 && (o.kind !== d.kind || dist >= rule.spacing);
    });

    /** A spot's verdict for prop d: null when it breaks the rule, else { yaw } (yaw null = keep the current one). */
    const judge = (d, rule, x, y, z, anchor = rule.anchor) => {
        if (!S.ground(x, y, z) || !S.headroom(x, y, z, rule.height) || !S.level(x, y, z)) return null;
        if (aprons.has(k2(x, y)) || keep.has(k2(x, y)) || !spacedOk(d, x, y, rule)) return null;
        const roads = S.roadDirs(x, y, z);
        if (anchor === 'kerb') {
            if (roads.length !== 1) return null;                               // straight kerb only, not a corner apex
            const [rx, ry] = roads[0], j = junctionDir(x + 0, y + 0, z, roads[0]);
            if (rule.junctionClear && j && j.k <= rule.junctionClear) return null;
            if (rule.junctionWithin && (!j || j.k > rule.junctionWithin)) return null;
            if (rule.faces === 'road') return { yaw: yawOf(rx, ry) };
            if (rule.faces === 'traffic') { const s = j ? [-j.s[0], -j.s[1]] : [Math.abs(ry), Math.abs(rx)]; return { yaw: yawOf(s[0], s[1]) }; }
            return { yaw: null };
        }
        if (anchor === 'corner') {
            const c = corner(x, y, z);
            if (!c) return null;
            return { yaw: rule.faces === 'junction' ? yawOf(c[0], c[1]) : null };
        }
        if (anchor === 'open') {
            if (roads.length) return null;                                     // off the kerb: the kerb row is for poles
            if (rule.preferBack) {
                const back = DIRS.find(([dx, dy]) => S.opaqueWall(x + dx, y + dy, z) || store.isSolid(x + dx, y + dy, z));
                if (rule.faces === 'centre') return { yaw: back ? yawOf(-back[0], -back[1]) : null };
            }
            if (rule.faces === 'road') {
                for (let k = 1; k <= 4; k++) for (const [dx, dy] of DIRS) if (S.isRoad(x + dx * k, y + dy * k, z)) return { yaw: yawOf(dx, dy) };
            }
            return { yaw: null };
        }
        return { yaw: null };
    };

    const drop = new Set();
    // Kerb and corner furniture first (they define the street), then open-ground kit, then wall-hung pieces.
    const order = { corner: 0, kerb: 1, open: 2, wall: 3, attached: 4 };
    // Within a group, planned street lights (StreetLighting.js spaces them as a network) keep their place first.
    const queue = outdoor.slice().sort((a, b) => order[rules[a.kind].anchor] - order[rules[b.kind].anchor] || (b.planned ? 1 : 0) - (a.planned ? 1 : 0) || a.x - b.x || a.y - b.y);
    for (const d of queue) {
        const rule = rules[d.kind];
        if (rule.anchor === 'attached') { bump(d.kind, 'kept'); continue; }
        if (rule.anchor === 'wall') {
            const back = [-Math.sin(d.yaw || 0), -Math.cos(d.yaw || 0)];
            // Decor x/y are cell indices with an offset from the cell centre; a wall piece sits up to ~0.75 out from its wall cell.
            const wx = Math.round(d.x + back[0] * 0.5), wy = Math.round(d.y + back[1] * 0.5), z = Math.round(d.z);
            const onWall = S.opaqueWall(wx, wy, z) || S.opaqueWall(wx, wy, z - 1);
            const crowded = rule.spacing && decor.some(o => o !== d && o.kind === d.kind && !drop.has(o) && o.room == null && Math.abs(o.z - d.z) < 0.5 && Math.hypot(o.x - d.x, o.y - d.y) < rule.spacing && (o.x < d.x || (o.x === d.x && o.y < d.y)));
            if (!onWall || crowded) { report.violations.push({ kind: d.kind, x: d.x, y: d.y, why: !onWall ? 'not on an opaque wall' : 'too close to another' }); drop.add(d); bump(d.kind, 'dropped'); }
            else bump(d.kind, 'kept');
            continue;
        }
        const x0 = Math.floor(d.x), y0 = Math.floor(d.y), z = Math.round(d.z);
        const anchors = [rule.anchor, rule.fallback].filter(Boolean);
        let verdict = null, at = [x0, y0];
        for (const anchor of anchors) if ((verdict = judge(d, rule, x0, y0, z, anchor))) break;
        if (!verdict) {
            report.violations.push({ kind: d.kind, x: x0, y: y0, why: 'breaks its placement rule' });
            const cands = [];
            const r = rule.search ?? 2;
            for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx || dy) cands.push([x0 + dx, y0 + dy, Math.hypot(dx, dy)]);
            cands.sort((a, b) => a[2] - b[2] || a[0] - b[0] || a[1] - b[1]);
            for (const anchor of anchors) {
                for (const [cx, cy] of cands) { const v = judge(d, rule, cx, cy, z, anchor); if (v) { verdict = v; at = [cx, cy]; break; } }
                if (verdict) break;
            }
        }
        if (!verdict) { drop.add(d); bump(d.kind, 'dropped'); continue; }
        const moved = at[0] !== x0 || at[1] !== y0;
        if (apply) {
            if (moved) { d.x = at[0] + (d.x - x0); d.y = at[1] + (d.y - y0); }
            if (verdict.yaw != null && Math.abs(Math.atan2(Math.sin(verdict.yaw - (d.yaw || 0)), Math.cos(verdict.yaw - (d.yaw || 0)))) > 1e-3) { d.yaw = verdict.yaw; report.turned++; }
        }
        standing.push({ kind: d.kind, x: at[0], y: at[1] });
        bump(d.kind, moved ? 'moved' : 'kept');
    }
    if (apply && drop.size) for (let i = decor.length - 1; i >= 0; i--) if (drop.has(decor[i])) decor.splice(i, 1);
    return report;
}

/**
 * Rules for voxel street furniture (parcel pieces that are also cover). These are AUDITED, not enforced: moving cover
 * changes balance, which is tuned by hand, so the audit reports breaks for a designer to fix in the parcel templates
 * (or for a later, approved enforcement pass).
 *   against  what one long side must touch: 'kerb' (road next to it), 'wall', 'edge' (kerb, wall, hedge or fence)
 *   facing   for benches: the seat faces the walkway, never a wall and never straight onto the carriageway
 */
export const PIECE_RULES = Object.freeze({
    bench: { against: 'edge', seatClear: true },
    planter: { against: 'edge' },
    tall_planter: { against: 'edge' },
    bollard: { against: 'kerb' },
    tree: { against: 'any', wallGap: 1 },
    fountain: { against: 'any', open: 2 },
    cafe_patio: { against: 'wall' },
    fuel_pump: { against: 'any' }
});

/** Audit parcel street furniture against PIECE_RULES. Returns { checked, ok, breaks: [{ base, x, y, why }] }. */
export function auditPieceRules(m, pieces = []) {
    const store = m.store, S = propSurface(store);
    const list = pieces.filter(p => PIECE_RULES[p.base] && p.cells?.length);
    const out = { checked: list.length, ok: 0, breaks: [] };
    if (!list.length) return out;
    // The level a piece stands on = its first voxel: the column top minus the rest of its stack.
    const zOf = ([x, y, stack]) => (store.topSolid?.(x, y) ?? 0) - (stack?.length || 1) + 1;
    const zs = list.map(p => zOf(p.cells[0]));
    const aprons = doorAprons(store, Math.min(...zs) - 1, Math.max(...zs) + 2);
    const FACE = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
    const edgeKeys = new Set(['hedge', 'privacy_fence', 'fence', 'chainlink', 'drystone']);
    for (const p of list) {
        const rule = PIECE_RULES[p.base], cells = p.cells.map(([x, y]) => [x, y]), own = new Set(cells.map(([x, y]) => k2(x, y)));
        const z = zOf(p.cells[0]);
        const why = [];
        if (cells.some(([x, y]) => aprons.has(k2(x, y)))) why.push('in front of a door');
        if (cells.some(([x, y]) => S.isRoad(x, y, z) && p.base !== 'fuel_pump')) why.push('on the carriageway');
        const around = cells.flatMap(([x, y]) => DIRS.map(([dx, dy]) => [x + dx, y + dy])).filter(([x, y]) => !own.has(k2(x, y)));
        const touches = what => around.some(([x, y]) => what === 'kerb' ? S.isRoad(x, y, z)
            : what === 'wall' ? S.opaqueWall(x, y, z)
            : S.isRoad(x, y, z) || S.opaqueWall(x, y, z) || edgeKeys.has(S.key(x, y, z)));
        if (rule.against !== 'any' && !touches(rule.against)) why.push(`floats mid-pavement (needs a ${rule.against === 'edge' ? 'kerb, wall or hedge' : rule.against} behind it)`);
        if (rule.wallGap && around.some(([x, y]) => S.opaqueWall(x, y, z))) why.push('crowds a facade');
        if (rule.seatClear && p.facing && FACE[p.facing]) {
            const [fx, fy] = FACE[p.facing];
            if (cells.some(([x, y]) => S.opaqueWall(x + fx, y + fy, z) || store.isSolid(x + fx, y + fy, z))) why.push('seat faces a wall');
            else if (cells.some(([x, y]) => S.isRoad(x + fx, y + fy, z))) why.push('seat faces straight onto the road');
        }
        if (why.length) out.breaks.push({ base: p.base, x: p.x, y: p.y, why: why.join('; ') }); else out.ok++;
    }
    return out;
}
