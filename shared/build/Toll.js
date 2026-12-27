import { createRng, hashString } from '../util/Rng.js';
import { WEATHERS } from '../content/hazards.js';
import { MATERIALS } from '../voxel/Materials.js';
import { STRIKE_TOLL, TOLL_SHARE, WEATHER_TOLL, tollLevel } from '../content/toll.js';

const SHELL = new Set(['wall', 'window', 'roof']), r2 = v => Math.round(v * 100) / 100;
const middle = (w, p) => { const b = w.boxOf(p); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; }, topOf = p => Math.max(...p.solids.map(s => s.z1)), lowOf = p => Math.min(...p.solids.map(s => s.z0));
const isRoof = p => p.kind === 'roof' || p.kind === 'floor' && p.roof && !p.deck;

export function openTo(w, p) {
    if (p.kind === 'ground' || p.kind === 'stair' || p.kind === 'ladder' || p.kind === 'door' || p.kind === 'floor' && !p.roof || !Number.isFinite(p.hp) || p.hp >= 0xffff) return false;
    if (p.kind === 'wall' || p.kind === 'window') return p.outer !== false && (p.kind === 'window' || !!p.outer || !p.building);
    if (isRoof(p)) return true;
    const [x, y] = middle(w, p); return w.roomAt(x, y, lowOf(p)) < 0 && !w.roofed(x - 0.5, y - 0.5, lowOf(p) - 1);
}
export const exposed = w => w.parts.filter(p => !p.broken && openTo(w, p));

function held(mission) {
    const o = mission.objective, out = [...(mission.spawns.player || []), ...(mission.spawns.enemy || []).map(e => e.pos || e)].map(p => [p.x + 0.5, p.y + 0.5, p.z + 1]);
    if (o?.item) out.push([o.item.x + 0.5, o.item.y + 0.5, o.item.z + 1]); if (o?.zone) for (const [x, y] of [[o.zone.x0, o.zone.y0], [o.zone.x1, o.zone.y0], [o.zone.x0, o.zone.y1], [o.zone.x1, o.zone.y1], [(o.zone.x0 + o.zone.x1) / 2, (o.zone.y0 + o.zone.y1) / 2]]) out.push([x, y, (o.zone.z ?? 0) + 1]);
    return out;
}
function falls(w, ids, most) {
    const set = new Set(ids), more = w.unheld(set).filter(id => !set.has(id)).map(id => w.parts[id]);
    return more.length <= most && !more.some(p => p.kind === 'stair' || p.kind === 'ladder' || p.kind === 'door' || p.kind === 'floor' && !p.roof) ? more : null;
}
function ways(w) {
    const out = []; for (const p of w.parts) if (p.kind === 'stair' && p.flight) for (const k of [-1, 0, 0.5, 1]) { const f = p.flight, a = (f.yaw || 0) * Math.PI / 180, q = k < 0 ? -1.2 : k * (f.run + 1.2); out.push([f.at[0] + Math.cos(a) * q, f.at[1] + Math.sin(a) * q]); } else if (p.kind === 'stair' || p.kind === 'door' || p.kind === 'floor' && p.deck) { const b = w.boxOf(p); out.push([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]); }
    for (const l of w.ladders()) for (const e of [l.foot, l.head]) if (e) out.push([e.x + 0.5, e.y + 0.5]);
    return out;
}
const clearOf = (list, x, y, gap) => list.every(q => Math.hypot(q[0] - x, q[1] - y) > gap);
function ringed(w, box, h) {
    for (let y = Math.floor(box[1]) - 1; y <= Math.ceil(box[3]); y++) for (let x = Math.floor(box[0]) - 1; x <= Math.ceil(box[2]); x++) { if (x + 0.5 > box[0] && x + 0.5 < box[2] && y + 0.5 > box[1] && y + 0.5 < box[3]) continue; if (!w.surfaces(x, y).some(s => Math.abs(s.z + 1 - h) < 0.35 && s.headroom >= 1.9)) return false; }
    return true;
}

function splits(w, gone) {
    const lost = new Set(gone.map(p => p.id)), roofs = gone.filter(p => p.kind === 'floor'); if (!roofs.length) return false; const id = roofs[0].building, cells = new Map();
    for (const p of w.parts) if (!p.broken && p.kind === 'floor' && p.building === id && (p.roof || p.deck)) { const b = w.boxOf(p); for (let y = Math.floor(b[1]); y < b[3]; y++) for (let x = Math.floor(b[0]); x < b[2]; x++) { const s = w.surfaces(x, y).find(q => q.part === p.id && q.headroom >= 1.9); if (s) cells.set(`${x},${y}`, { x, y, z: s.z, out: lost.has(p.id) }); } }
    const count = skip => { const left = new Map([...cells].filter(([, c]) => !(skip && c.out))); let n = 0; while (left.size) { const [k0, c0] = left.entries().next().value, q = [c0]; left.delete(k0); let size = 0; while (q.length) { const c = q.pop(); size++; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = `${c.x + i},${c.y + j}`, d = left.get(k); if (d && Math.abs(d.z - c.z) < 0.6) { left.delete(k); q.push(d); } } } if (size > 2) n++; } return n; };
    return count(true) > count(false);
}

export function takeToll(mission, seed = 1) {
    const w = mission.store, meta = mission.meta ||= {}; if (!w.build || meta.traces) return meta.traces || null;
    const traces = meta.traces = [], level = tollLevel(meta.hazards?.toll ?? mission.map?.toll), k = TOLL_SHARE[level], sky = WEATHER_TOLL[meta.hazards?.weather] || {}, strike = meta.hazards?.strikes || WEATHERS[meta.hazards?.weather]?.strikes, S = STRIKE_TOLL[strike] || null;
    if (!k || !(sky.film || S)) return traces;
    const rng = createRng(hashString(`toll:${mission.id}:${seed}:${meta.hazards?.weather}:${strike}:${level}`)), open = exposed(w), houses = new Map(w.build.buildings.filter(b => !b.structure && !b.solid && !b.buried).map(b => [b.id, b])), keep = held(mission), way = ways(w), broken = [];
    for (const p of open) p.exposed = true;
    w.frail = sky.frail ? Object.fromEntries(Object.entries(sky.frail).map(([f, v]) => [f, 1 + (v - 1) * k])) : null;
    const snap = (p, record = true) => { if (p.broken) return; const from = lowOf(p), [x, y] = middle(w, p); w.breakPart(p); if (record) broken.push({ x: Math.floor(x), y: Math.floor(y), from, kind: p.kind }); };
    const mind = (id, x, y, h, r, o = {}) => traces.push({ id, x: r2(x), y: r2(y), h: r2(h), r: r2(r), ...o });
    if (sky.wear) for (const p of open) { const share = sky.wear[MATERIALS[p.material].family]; if (share && !p.broken && p.hp > 1 && !MATERIALS[p.material].explosive) p.hp = Math.max(1, Math.round(p.hp * (1 - Math.min(0.75, share * k * (0.6 + rng.next() * 0.8))))); }
    if (sky.panes) for (const p of open) if (p.kind === 'window' && rng.next() < sky.panes * k) { const [x, y] = middle(w, p); snap(p, false); mind('pane', x, y, w.datum + 1, 1.3); }
    let left = Math.round((sky.holes || 0) * k);
    if (left) {
        const tops = open.filter(p => isRoof(p) && !p.broken && houses.has(p.building)).map(p => ({ p, n: rng.next() })).sort((a, b) => a.n - b.n);
        for (const { p } of tops.slice(0, 60)) {
            if (!left) break; const b = w.boxOf(p), [x, y] = middle(w, p), h = topOf(p); if (p.broken || (b[2] - b[0]) * (b[3] - b[1]) > 15 || !clearOf(keep, x, y, 4) || !clearOf(way, x, y, 3) || p.kind === 'floor' && !ringed(w, b, h)) continue;
            const more = falls(w, [p.id], 2); if (!more || splits(w, [p, ...more])) continue; snap(p); for (const q of more) snap(q); mind('hole', x, y, h, Math.max(b[2] - b[0], b[3] - b[1]) * 0.8, { sky: meta.hazards.weather, building: p.building, level: p.level || 0 }); left--;
        }
    }
    if (S) {
        let hits = Math.round(S.past * k), tried = 0;
        const walls = S.wound ? open.filter(p => p.kind === 'wall' && p.outer && !p.parapet && !p.plain && houses.has(p.building) && p.level === houses.get(p.building).levels - 1).map(p => ({ p, n: rng.next() })).sort((a, b) => a.n - b.n) : [], hurt = [];
        for (const { p } of walls.slice(0, 160)) {
            if (hits <= Math.floor(S.past * k / 3)) break; const [x, y] = middle(w, p), h = p.h0 + 1.7, r = S.wound * (0.85 + rng.next() * 0.35) * (tried++ > 70 ? 0.72 : 1); if (p.broken || hurt.some(q => Math.hypot(q[0] - x, q[1] - y) < 9) || !clearOf(keep, x, y, r + 2.5) || !clearOf(way, x, y, r + 1.1)) continue;
            const gone = w.parts.filter(q => { if (q.broken || q.building !== p.building || q.level !== p.level && !(isRoof(q) && (q.level || 0) >= p.level) || !(SHELL.has(q.kind) || isRoof(q) || q.kind === 'railing')) return false; const b = w.boxOf(q), z0 = lowOf(q), z1 = topOf(q); return Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3]), 0.7 * Math.max(z0 - h, 0, h - z1)) < r * (0.72 + 0.4 * rng.next()); });
            const more = gone.length > 2 && falls(w, gone.map(q => q.id), 14); if (!more || splits(w, [...gone, ...more])) continue;
            for (const q of [...gone, ...more]) snap(q); hurt.push([x, y]); hits--; mind(strike, x, y, Math.max(w.datum + 1, w.surfaces(Math.floor(x), Math.floor(y)).filter(s => s.z + 1 < h).at(-1)?.z + 1 || 0), r, { wall: true });
        }
        for (let n = 0; hits > 0 && n < 200; n++) {
            const x = 2 + rng.next() * (w.width - 4), y = 2 + rng.next() * (w.depth - 4), s = w.surfaces(Math.floor(x), Math.floor(y)).at(-1); if (!s || s.clear < 7.9 || w.parts[s.part]?.kind !== 'ground' || traces.some(q => Math.hypot(q.x - x, q.y - y) < 7)) continue;
            mind(strike, x, y, s.z + 1, S.wound || 1.8); hits--;
        }
    }
    if (broken.length) {
        w.shaken.clear(); const heaps = broken.map(f => ({ ...f, to: (w.surfaces(f.x, f.y).filter(s => s.z + 1 < f.from + 0.3).at(-1)?.z ?? w.datum) + 1 }));
        const shut = s => { let n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (w.surfaces(s.x + i, s.y + j).some(q => Math.abs(q.z - s.z) < 0.3 && q.headroom >= 1.9)) n++; return n < 9 || !clearOf(keep, s.x + 0.5, s.y + 0.5, 3) || !clearOf(way, s.x + 0.5, s.y + 0.5, 2.6) || open.some(p => p.kind === 'window' && Math.hypot(middle(w, p)[0] - s.x - 0.5, middle(w, p)[1] - s.y - 0.5) < 2); };
        w.leaveRubble(heaps, shut);
    }
    return traces;
}
