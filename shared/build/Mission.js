import { compileMap, levelArea, levelHeights } from './Compile.js';
import { place, pointInArea } from './Geometry.js';
import { BuildWorld } from './BuildWorld.js';
import { reachable, pathTo } from '../world/PathSearch.js';
import { createRng, hashString } from '../util/Rng.js';
import { WEATHERS } from '../content/hazards.js';
import { GARRISONS } from '../content/garrisons.js';

const SQUADS = GARRISONS.patrol.squads;

const searches = new WeakMap();
export const searchOf = (store, start) => { const known = searches.get(store); return known && known.start === `${start.x},${start.y},${start.z}` ? known.search : reachable(store, start, Infinity, undefined, { hard: false }); };
export function missionFromMap(map, { seed = 1, memo = null } = {}) {
    const compiled = compileMap(map, memo), store = new BuildWorld(compiled), problems = [];
    const near = (x, y, h = null) => {
        let best = null;
        for (let r = 0; r <= 4 && !best; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            for (const s of store.surfaces(Math.floor(x) + dx, Math.floor(y) + dy)) {
                if (s.headroom < 2) continue;
                const score = r + (h == null ? s.z * 0.01 : Math.abs(s.z + 1 - compiled.base - h));
                if (!best || score < best.score) best = { score, pos: { x: s.x, y: s.y, z: s.z } };
            }
        }
        return best?.pos || null;
    };
    const starts = (map.spawns?.player || []).map(p => near(...p)).filter(Boolean);
    if (!starts.length) problems.push('The squad has nowhere to start.');
    const start = starts[0] || near(compiled.width / 2, compiled.depth / 2);
    const search = reachable(store, start, Infinity, undefined, { hard: false }); searches.set(store, { start: `${start.x},${start.y},${start.z}`, search }); const eaves = store.parts.some(p => p.kind === 'roof' && p.walk), onEaves = c => eaves && store.parts[store.surfaces(c.x, c.y).find(q => q.z === c.z)?.part]?.kind === 'roof', cells = [...search.nodes.values()].filter(c => !onEaves(c)), taken = new Set();
    const key = p => `${p.x},${p.y},${p.z}`, room = p => store.roomAt(p.x, p.y, p.z + 1);
    const player = map.spawns?.player?.length >= 6 ? [...new Map(starts.map(p => [key(p), p])).values()].filter(p => search.nodes.has(key(p))) : [...cells].filter(c => Math.abs(c.z - start.z) < 1.2 && room(c) === room(start)).sort((a, b) => Math.hypot(a.x - start.x, a.y - start.y) - Math.hypot(b.x - start.x, b.y - start.y) || a.y - b.y || a.x - b.x).slice(0, 6);
    player.forEach(p => taken.add(key(p)));

    const rng = createRng(hashString(`build-spawns:${map.id}:${seed}`)), enemy = [];
    const put = (type, at, group, spread = 3, facing = null) => {
        const spots = cells.filter(c => !taken.has(key(c)) && Math.abs(c.z - at.z) < 0.7 && Math.hypot(c.x - at.x, c.y - at.y) <= spread && room(c) === room(at)).sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y));
        const pos = spots[0]; if (!pos) return;
        taken.add(key(pos)); enemy.push({ type, group, pos: { x: pos.x, y: pos.y, z: pos.z }, ...(facing ? { facing } : {}) });
    };
    (map.spawns?.enemy || []).forEach((e, i) => { const at = near(e.x, e.y, e.h ?? null); if (at && search.nodes.has(key(at))) put(e.type || 'cultist', at, e.group ?? i, 3, e.facing); else problems.push(`Enemy ${i + 1} cannot be reached.`); });
    const guards = enemy.length, sides = map.spawns?.garrisons?.filter(g => GARRISONS[g]) || [], squads = (map.spawns?.squads ?? (guards ? 0 : 5)) + (sides.length > 1 && !guards ? sides.length - 1 : 0);
    if (squads) {
        const far = cells.filter(c => Math.hypot(c.x - start.x, c.y - start.y) + 3 * Math.abs(c.z - start.z) > 18), posts = enemy.map(e => e.pos);
        for (let n = 0; n < squads && far.length; n++) {
            const pick = Array.from({ length: 24 }, () => far[Math.floor(rng.next() * far.length)]).map(c => ({ c, score: Math.min(12, ...posts.map(p => Math.hypot(p.x - c.x, p.y - c.y) + 3 * Math.abs(p.z - c.z))) + (room(c) >= 0 ? 4 : 0) + (c.z > start.z + 2 ? 2 : 0) + rng.next() })).sort((a, b) => b.score - a.score)[0].c;
            posts.push(pick);
        }
        const sets = GARRISONS[map.spawns?.garrison]?.squads || SQUADS, spots = posts.slice(guards);
        if (sides.length > 1) sectors(spots, sides.length, start).forEach(({ p, side }, g) => { const own = GARRISONS[sides[side]].squads; own[(g + seed) % own.length].forEach(t => put(t, p, g + 20)); });
        else spots.forEach((p, g) => sets[(g + seed) % sets.length].forEach(t => put(t, p, g + 20)));
    }
    const buildings = compiled.buildings.filter(b => !b.solid && !b.structure).map(b => {
        const x0 = Math.max(0, Math.floor(b.box[0])), y0 = Math.max(0, Math.floor(b.box[1]));
        return { id: b.id, name: b.name, ...(b.buried ? { buried: true } : {}), ...(b.within ? { within: b.within } : {}), program: 'building', role: 'building', x0, y0, w: Math.ceil(b.box[2]) - x0, d: Math.ceil(b.box[3]) - y0, baseZ: b.floors[0] - 1, top: b.floors.at(-1) - 1, storeys: b.levels, floors: b.floors, rooms: store.roomList.filter(r => r.buildingId === b.id).map(r => ({ ...r, storey: r.level })), doors: [], windows: [] };
    });
    const rooms = store.roomList.map(r => ({ id: r.id, name: 'room', buildingId: r.buildingId, storey: r.level, kind: 'hall', gameplay: r.cells.some(([x, y]) => store.surfaces(x, y).some(q => Math.abs(q.z - r.floorZ) < 0.3 && search.nodes.has(key({ x, y, z: q.z })))), cells: r.cells, floorZ: r.floorZ, lit: true, doors: [] }));
    const cuts = [...new Set(compiled.buildings.filter(b => !b.solid && !b.structure && !b.within).flatMap(b => b.floors.slice(1).map(f => Math.round((f - 0.3) * 100) / 100)))].sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > 1.2);
    const objective = structuredClone(map.objective || { kind: 'eliminate', text: 'Clear the area.' });
    for (const k of ['zone', 'item']) if (objective[k]?.h != null) {
        const o = objective[k], x = k === 'zone' ? (o.x0 + o.x1) / 2 : o.x, y = k === 'zone' ? (o.y0 + o.y1) / 2 : o.y, at = near(x, y, o.h);
        o.z = Math.round((at && (k === 'item' || Math.abs(at.z + 1 - compiled.base - o.h) < 1) ? at.z : compiled.base + o.h - 1) * 1000) / 1000;
        if (k === 'item' && at) Object.assign(o, { x: at.x, y: at.y });
        if (k === 'item' && !cells.some(c => Math.max(Math.abs(c.x - o.x), Math.abs(c.y - o.y)) < 2 && Math.abs(c.z - o.z) < 0.6)) problems.push('The objective item cannot be reached.');
        if (k === 'zone') o.dz = Math.max(0.6, o.dh || 0);
        delete o.h; delete o.dh;
    }
    const goal = enemy.map(e => e.pos).sort((a, b) => Math.hypot(b.x - start.x, b.y - start.y) - Math.hypot(a.x - start.x, a.y - start.y))[0] || start, tactics = map.spawns?.squads ? approaches(store, search, cells.filter(c => Math.abs(c.z + 1 - compiled.base) < 0.25 && room(c) < 0), start, goal) : { flanks: [], pockets: [] };
    return {
        id: map.id, name: map.name, store, rooms, buildings, problems, map,
        spawns: { player, enemy }, objective,
        meta: { kind: 'build', seed, ...(map.sky ? { sky: map.sky } : {}), ...(map.brief ? { brief: map.brief } : {}), ...(!(map.spawns?.garrisons?.length > 1) && GARRISONS[map.spawns?.garrison]?.tint ? { foeTint: GARRISONS[map.spawns.garrison].tint } : {}), ...(map.weather || map.strikes || map.vines ? { hazards: { ...(map.vines ? { vines: map.vines } : {}), weather: WEATHERS[map.weather] ? map.weather : null, strikes: map.strikes || null, lane: map.lane || null, ...(map.toll != null ? { toll: map.toll } : {}) } } : {}), theme: map.theme || 'Built', lighting: map.lighting || 'dusk', timeOfDay: map.lighting || 'dusk', streetDatum: compiled.base - 1, cutLevels: [...cuts, Infinity], defaultCut: map.outside === 'dark' && cuts.find(c => c > start.z + 2.4) || Infinity, build: true, plot: { family: map.plot || 'downtown', seed }, lineOfPlay: { main: [[player[0]?.x || 0, player[0]?.y || 0], [goal.x, goal.y]], flanks: tactics.flanks.map(f => ({ path: f.cells })) }, ...tactics, imageGenerated: false },
        visual: { decor: compiled.lamps, hints: {}, roadPaint: null }
    };
}
function sectors(posts, count, start) {
    const cx = posts.reduce((n, p) => n + p.x, 0) / posts.length, cy = posts.reduce((n, p) => n + p.y, 0) / posts.length, turn = Math.atan2(start.y - cy, start.x - cx);
    const round = posts.map((p, i) => ({ p, i, a: (Math.atan2(p.y - cy, p.x - cx) - turn + Math.PI * 4) % (Math.PI * 2) })).sort((a, b) => a.a - b.a || a.i - b.i);
    return round.map(({ p }, n) => ({ p, side: Math.min(count - 1, Math.floor(n * count / round.length)) }));
}
export function reviewMap(map, opts) {
    const m = missionFromMap(map, opts), s = m.store, notes = s.build.warnings.map(w => ({ ref: w.ref, level: 'warning', text: w.text })), start = m.spawns.player[0];
    for (const p of m.problems) notes.push({ ref: 'spawns', level: 'error', text: p });
    if (start) s.seal(m.spawns.player);
    const seen = start ? searchOf(s, start).nodes : new Map();
    for (const r of m.rooms) if (!r.cells.some(([x, y]) => s.surfaces(x, y).some(q => Math.abs(q.z - r.floorZ) < 0.3 && seen.has(`${x},${y},${q.z}`)))) notes.push({ ref: `buildings/${r.buildingId}/levels/${r.storey}`, level: r.cells.length < 6 ? 'warning' : 'error', text: `A room of ${r.cells.length} m² on level ${r.storey} cannot be reached. Add a door, a stair or a ladder.` });
    for (const l of s.ladders()) if (!l.foot || !l.head) notes.push({ ref: s.parts[l.part].ref, level: 'error', text: `This ladder has no standing room at its ${l.foot ? 'top' : 'bottom'}.` });
    for (const p of s.parts.filter(p => p.flight)) { const f = p.flight, a = Math.cos(f.yaw * Math.PI / 180), b = Math.sin(f.yaw * Math.PI / 180); for (const [end, k, h] of [['bottom', -0.6, f.h0], ['top', f.run + 0.6, f.h1]]) if (![[k, 0], [k < 0 ? 0.5 : f.run - 0.5, f.width / 2 + 0.55], [k < 0 ? 0.5 : f.run - 0.5, -f.width / 2 - 0.55]].some(([u, v]) => s.surfaces(Math.floor(f.at[0] + a * u - b * v), Math.floor(f.at[1] + b * u + a * v)).some(q => Math.abs(q.z + 1 - h) < 0.6))) notes.push({ ref: p.ref, level: 'error', text: `This stair has no landing at its ${end}.` }); }
    for (const b of map.buildings || []) for (const t of b.stairs || []) for (const end of stairEnds(b, t)) if (!leadsSomewhere(s, b, end)) notes.push({ ref: `buildings/${b.id}/stairs/${t.id}`, level: 'error', text: `The ${end.name} of this stair does not lead to a room, a door or the street within ${STAIR_REACH} steps.` });
    return { mission: m, notes, stats: { parts: s.parts.length, rooms: m.rooms.length, reachable: seen.size, enemies: m.spawns.enemy.length } };
}

function approaches(store, search, street, start, goal) {
    const L = Math.hypot(goal.x - start.x, goal.y - start.y); if (street.length < 80 || L < 10) return { flanks: [], pockets: [] };
    const u = [(goal.x - start.x) / L, (goal.y - start.y) / L], along = c => (c.x - start.x) * u[0] + (c.y - start.y) * u[1], off = c => (c.y - start.y) * u[0] - (c.x - start.x) * u[1], near = (x, y) => street.reduce((b, c) => (Math.hypot(c.x - x, c.y - y) < Math.hypot(b.x - x, b.y - y) ? c : b));
    const end = near(goal.x, goal.y), flanks = [], steps = p => (p || []).map(c => [c.x, c.y]);
    for (const [side, k] of [['left', 1], ['right', -1]]) {
        const mid = street.filter(c => Math.abs(along(c) - L / 2) < L / 5 && k * off(c) > 5).sort((a, b) => Math.abs(k * off(a) - 13) - Math.abs(k * off(b) - 13))[0]; if (!mid) continue;
        const rest = reachable(store, mid, Infinity, undefined, { goal: c => c.x === end.x && c.y === end.y && c.z === end.z }), cells = [...steps(pathTo(search, mid)), ...steps(pathTo(rest, end))]; if (cells.length > 8) flanks.push({ side, cells });
    }
    const pockets = []; for (const t of [0.35, 0.55, 0.75, 0.95]) for (const k of [1, -1]) { const c = near(start.x + u[0] * L * t - u[1] * 7 * k, start.y + u[1] * L * t + u[0] * 7 * k); if (pockets.every(p => Math.hypot(p.x - c.x, p.y - c.y) > 5)) pockets.push({ x: c.x, y: c.y }); }
    return { flanks, pockets };
}

const STAIR_REACH = 6;
function stairEnds(b, t) {
    const F = levelHeights(b), l = t.level || 0, h0 = t.h0 ?? F[l], h1 = t.h1 ?? F[Math.min(F.length - 1, l + 1)], at = (u, v) => place(place([[u, v]], { x: t.x, y: t.y, rot: t.yaw || 0 }), b)[0];
    if (t.kind === 'spiral') return [{ name: 'foot', p: at(0, 0), h: h0, r: 2.6 }, { name: 'top', p: at(0, 0), h: h1, r: 2.6 }];
    return [{ name: 'foot', p: at(-0.6, 0), h: h0, r: 1.5 }, { name: 'top', p: at((t.run ?? (h1 - h0) / 0.8) + 0.6, 0), h: h1, r: 1.5 }];
}
function leadsSomewhere(s, b, { p, h, r }) {
    const base = s.build.base, F = levelHeights(b), l0 = F.findLastIndex(f => f <= h + 0.35), indoors = l0 >= 0 && l0 < F.length - 1 && levelArea(b, l0), seen = new Set(), queue = [], key = c => `${c.x},${c.y},${c.z}`, level = c => Math.abs(c.z + 1 - base - h) < 0.35;
    for (let y = Math.floor(p[1] - r); y <= p[1] + r; y++) for (let x = Math.floor(p[0] - r); x <= p[0] + r; x++) if (x >= 0 && y >= 0 && x < s.width && y < s.depth && Math.hypot(x + 0.5 - p[0], y + 0.5 - p[1]) <= r) for (const c of s.surfaces(x, y)) if (level(c) && c.headroom >= 2) { queue.push([c, 0]); seen.add(key(c)); }
    if (!queue.length) return false; if (h < 0.5 && h > -0.5) return true;
    for (let i = 0; i < queue.length; i++) {
        const [c, n] = queue[i]; if (s.roomAt(c.x, c.y, c.z + 1) >= 0 || indoors && pointInArea(indoors, c.x + 0.5, c.y + 0.5)) return true; if ((b.structure || l0 >= F.length - 1 && (b.props || []).filter(q => q.h > F.at(-1) - 0.1).length > 2) && queue.length > 30) return true; if (n >= (b.structure ? 24 : STAIR_REACH)) continue;
        for (const l of s.links(c)) if (level(l) && !seen.has(key(l))) { seen.add(key(l)); queue.push([l, n + 1]); }
    }
    return false;
}
