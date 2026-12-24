import { compileMap } from './Compile.js';
import { BuildWorld } from './BuildWorld.js';
import { reachable } from '../world/PathSearch.js';
import { createRng, hashString } from '../util/Rng.js';

const SQUADS = [['warden_foe', 'cultist'], ['officer', 'cultist'], ['archer', 'cultist'], ['breacher', 'cultist'], ['heavy_gunner', 'cultist'], ['tech', 'cultist'], ['sniper']];

export function missionFromMap(map, { seed = 1 } = {}) {
    const compiled = compileMap(map), store = new BuildWorld(compiled), problems = [];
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
    const search = reachable(store, start, Infinity), cells = [...search.nodes.values()], taken = new Set();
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
    if (!enemy.length) {
        const far = cells.filter(c => Math.hypot(c.x - start.x, c.y - start.y) > 14), posts = [];
        for (let n = 0; n < 5 && far.length; n++) {
            const pick = Array.from({ length: 24 }, () => far[Math.floor(rng.next() * far.length)]).map(c => ({ c, score: Math.min(12, ...posts.map(p => Math.hypot(p.x - c.x, p.y - c.y) + 3 * Math.abs(p.z - c.z))) + (room(c) >= 0 ? 4 : 0) + (c.z > start.z + 2 ? 2 : 0) + rng.next() })).sort((a, b) => b.score - a.score)[0].c;
            posts.push(pick);
        }
        posts.forEach((p, g) => SQUADS[(g + seed) % SQUADS.length].forEach(t => put(t, p, g)));
    }
    const buildings = compiled.buildings.filter(b => !b.solid && !b.structure).map(b => {
        const x0 = Math.max(0, Math.floor(b.box[0])), y0 = Math.max(0, Math.floor(b.box[1]));
        return { id: b.id, name: b.name, program: 'building', role: 'building', x0, y0, w: Math.ceil(b.box[2]) - x0, d: Math.ceil(b.box[3]) - y0, baseZ: b.floors[0] - 1, top: b.floors.at(-1) - 1, storeys: b.levels, floors: b.floors, rooms: store.roomList.filter(r => r.buildingId === b.id).map(r => ({ ...r, storey: r.level })), doors: [], windows: [] };
    });
    const rooms = store.roomList.map(r => ({ id: r.id, name: 'room', buildingId: r.buildingId, storey: r.level, kind: 'hall', gameplay: r.cells.some(([x, y]) => store.surfaces(x, y).some(q => Math.abs(q.z - r.floorZ) < 0.3 && search.nodes.has(key({ x, y, z: q.z })))), cells: r.cells, floorZ: r.floorZ, lit: true, doors: [] }));
    const cuts = [...new Set(compiled.buildings.filter(b => !b.solid && !b.structure).flatMap(b => b.floors.slice(1).map(f => Math.round((f - 0.3) * 100) / 100)))].sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > 1.2);
    const objective = structuredClone(map.objective || { kind: 'eliminate', text: 'Clear the area.' });
    for (const k of ['zone', 'item']) if (objective[k]?.h != null) {
        const o = objective[k], x = k === 'zone' ? (o.x0 + o.x1) / 2 : o.x, y = k === 'zone' ? (o.y0 + o.y1) / 2 : o.y, at = near(x, y, o.h);
        o.z = Math.round((at && Math.abs(at.z + 1 - compiled.base - o.h) < 1 ? at.z : compiled.base + o.h - 1) * 1000) / 1000;
        if (k === 'item' && at) Object.assign(o, { x: at.x, y: at.y });
        if (k === 'zone') o.dz = Math.max(0.6, o.dh || 0);
        delete o.h; delete o.dh;
    }
    const goal = enemy[0]?.pos || start;
    return {
        id: map.id, name: map.name, store, rooms, buildings, problems, map,
        spawns: { player, enemy }, objective,
        meta: { kind: 'build', seed, theme: map.theme || 'Built', lighting: map.lighting || 'dusk', timeOfDay: map.lighting || 'dusk', streetDatum: compiled.base - 1, cutLevels: [...cuts, Infinity], defaultCut: Infinity, build: true, plot: { family: map.plot || 'downtown', seed }, lineOfPlay: { main: [[player[0]?.x || 0, player[0]?.y || 0], [goal.x, goal.y]] }, flanks: [], imageGenerated: false },
        visual: { decor: compiled.lamps, hints: {}, roadPaint: null }
    };
}
export function reviewMap(map, opts) {
    const m = missionFromMap(map, opts), s = m.store, notes = s.build.warnings.map(w => ({ ref: w.ref, level: 'warning', text: w.text })), start = m.spawns.player[0];
    for (const p of m.problems) notes.push({ ref: 'spawns', level: 'error', text: p });
    const seen = start ? reachable(s, start, Infinity).nodes : new Map();
    for (const r of m.rooms) if (!r.cells.some(([x, y]) => s.surfaces(x, y).some(q => Math.abs(q.z - r.floorZ) < 0.3 && seen.has(`${x},${y},${q.z}`)))) notes.push({ ref: `buildings/${r.buildingId}/levels/${r.storey}`, level: r.cells.length < 6 ? 'warning' : 'error', text: `A room of ${r.cells.length} m² on level ${r.storey} cannot be reached. Add a door, a stair or a ladder.` });
    for (const l of s.ladders()) if (!l.foot || !l.head) notes.push({ ref: s.parts[l.part].ref, level: 'error', text: `This ladder has no standing room at its ${l.foot ? 'top' : 'bottom'}.` });
    for (const p of s.parts.filter(p => p.flight)) { const f = p.flight, a = Math.cos(f.yaw * Math.PI / 180), b = Math.sin(f.yaw * Math.PI / 180); for (const [end, k, h] of [['bottom', -0.6, f.h0], ['top', f.run + 0.6, f.h1]]) if (![[k, 0], [k < 0 ? 0.5 : f.run - 0.5, f.width / 2 + 0.55], [k < 0 ? 0.5 : f.run - 0.5, -f.width / 2 - 0.55]].some(([u, v]) => s.surfaces(Math.floor(f.at[0] + a * u - b * v), Math.floor(f.at[1] + b * u + a * v)).some(q => Math.abs(q.z + 1 - h) < 0.6))) notes.push({ ref: p.ref, level: 'error', text: `This stair has no landing at its ${end}.` }); }
    return { mission: m, notes, stats: { parts: s.parts.length, rooms: m.rooms.length, reachable: seen.size, enemies: m.spawns.enemy.length } };
}
