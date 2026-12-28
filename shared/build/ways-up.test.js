import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle } from '../session/Scenarios.js';
import { BuildWorld, compileMap } from './BuildWorld.js';
import { landingCheck } from './Landings.js';
import { SKIRMISH_IDS } from '../mapgen/PlotCatalogue.js';
import { makeSite } from './SiteRecipes.js';
import { makeWorld, WORLDS } from './Worlds.js';
import { unitCutLevel, floorStops, sameStop } from '../../client/src/render/FloorCutaway.js';
import { BuildBuildingView } from '../../client/src/build/BuildBuildingView.js';

const all = [...SKIRMISH_IDS.map(p => [p, makeSite]), ...WORLDS.map(w => [w.id, makeWorld])], few = all.filter((_, i) => process.env.ALL_MAPS || i % 6 === 1);
const site = plot => createBattle({ scenario: 'operation', operation: { plot }, seed: 1 });

test('every outdoor stair ends on flat, free ground and never runs into another stair', () => {
    let stairs = 0; const bad = []; for (const [id, make] of few) for (const seed of [1, 2]) { const m = make(id, seed), c = landingCheck(m); for (const q of m.steps) { stairs++; const why = c.fault(q, m.steps, 1.7); if (why) bad.push(`${id}@${seed} ${q.id}: ${why}`); } }
    assert.ok(stairs > 80, `${stairs}`); assert.ok(bad.length <= stairs * 0.01, bad.join('\n'));
});

test('a stair with side walls is entered and left at its ends only', () => {
    const { store } = site('harbor'), flights = store.parts.filter(p => p.flight?.cheeks); assert.ok(flights.length > 3);
    for (const p of flights) { const f = p.flight, k = f.yaw * Math.PI / 180, d = [Math.round(Math.cos(k)), Math.round(Math.sin(k))]; for (let y = 0; y < store.depth; y++) for (let x = Math.floor(f.at[0] - 6); x < f.at[0] + 6; x++) for (const s of store.surfaces(x, y)) if (s.part === p.id) for (const l of store.links(s)) { const to = store.surfaces(l.x, l.y).find(q => Math.abs(q.z - l.z) < 0.05); if (to?.part !== p.id && l.kind === 'walk') assert.ok((l.x - x) * d[0] + (l.y - y) * d[1] !== 0, `${p.ref} is left sideways at ${x},${y}`); } }
});

test('a soldier can always leave a place he can enter', () => {
    for (const plot of ['metro_line', 'harbor', 'downtown', 'dead_mall']) {
        const { store, mission } = site(plot), key = s => `${s.x},${s.y},${s.z}`, start = store.surfaces(mission.spawns.player[0].x, mission.spawns.player[0].y).find(s => Math.abs(s.z - mission.spawns.player[0].z) < 0.3), out = new Map([[key(start), start]]), back = new Map(), queue = [start];
        while (queue.length) { const c = queue.pop(); for (const n of store.links(c)) { (back.get(key(n)) || back.set(key(n), []).get(key(n))).push(key(c)); if (!out.has(key(n))) { out.set(key(n), n); queue.push(n); } } }
        const safe = new Set([key(start)]), todo = [key(start)]; while (todo.length) for (const k of back.get(todo.pop()) || []) if (!safe.has(k)) { safe.add(k); todo.push(k); } assert.deepEqual([...out.keys()].filter(k => !safe.has(k)), [], plot);
    }
});

test('from the metro track the view shows the platform hall, not the drain below it', () => {
    const { mission, store } = site('metro_line'), hall = mission.buildings.find(b => b.buried && b.floors.length > 2), track = store.surfaces(40, 33).find(s => s.z > hall.floors[0] && s.z < hall.floors[1]); assert.ok(track);
    const cut = unitCutLevel(mission, { x: 40, y: 33, z: track.z }), stops = floorStops(mission); assert.equal(cut, stops.find(s => s.floor === hall.floors[1]).cut); const view = new BuildBuildingView(mission), under = view.below({ x: 40, y: 33, z: track.z }, cut, (b, u) => (u.x >= b.x0 && u.x < b.x0 + b.w && u.y >= b.y0 && u.y < b.y0 + b.d ? 0 : 99)); assert.equal(under.level, 1); assert.equal(view.below({ x: 40, y: 33, z: track.z }, Infinity, () => 0, true), null); assert.equal(view.below({ x: 40, y: 33, z: track.z }, stops[0].cut, () => 0, true).level, 0);
    for (let y = hall.y0; y < hall.y0 + hall.d; y++) for (let x = hall.x0; x < hall.x0 + hall.w; x++) for (const s of store.surfaces(x, y)) assert.ok(store.parts[s.part].ref !== 'ground/under' || s.headroom < 2, `there is a hidden hollow under the hall at ${x},${y}`);
});

test('low things are vaulted, also when they lie across two tiles', () => {
    const doc = { id: 'v', width: 20, depth: 12, surface: 'paving', roads: [], ground: [], steps: [], voids: [], buildings: [], props: [{ id: 'a', kind: 'sandbags', x: 6, y: 5.5, yaw: 90 }, { id: 'b', kind: 'crates', x: 14, y: 5.5, yaw: 90 }], spawns: { player: [[2, 2]], enemy: [] } }, store = new BuildWorld(compileMap(doc));
    const over = x => { for (let u = x - 2; u <= x; u++) for (const s of store.surfaces(u, 5)) if (store.links(s).some(l => l.y === 5 && l.x > x && l.kind === 'vault')) return true; return false; }; assert.ok(over(5), 'sandbags across two tiles are vaulted');
});

test('the overpass is a road of its own: no building touches it and it runs from edge to edge', () => {
    for (const seed of [1, 2, 3]) { const m = makeSite('highway_overpass', seed), road = m.buildings.find(b => b.name === 'Overpass'), k = road.decks[0], y = (road.y || 0) + k.y; assert.ok(k.w >= m.width - 0.1); for (const b of m.buildings) if (b.blocks?.length && !b.structure) { const flat = !(b.rot % 180), box = b.blocks[0]; void box; for (const q of b.blocks) { const d = flat ? q.d ?? q.r * 2 : q.w ?? q.r * 2, y0 = b.rot === 180 ? b.y - (q.y || 0) - d : b.rot === 0 ? b.y + (q.y || 0) : null; if (y0 == null) continue; assert.ok(y0 + d <= y - 3 || y0 >= y + k.d + 3, `${b.name} stands at the highway`); } } for (const p of m.props.filter(p => p.kind === 'pillar')) assert.ok(!p.round); }
});

test('a move can go over points the player set, and costs what that way costs', () => {
    const battle = site('downtown'), u = battle.unitsOf('player')[0], reach = battle.reach(u), near = [...reach.nodes.entries()].filter(([k, n]) => { const c = reach.costs.get(k); return c > 2 && c < 5 && !battle.occupant(n.x, n.y, n.z); }).map(([, n]) => ({ x: n.x, y: n.y, z: n.z })), via = [near[0]], to = near.find(n => Math.hypot(n.x - via[0].x, n.y - via[0].y) > 2 && battle.preview({ type: 'move', unitId: u.id, to: n, via, by: '*' }).ok); assert.ok(to);
    const straight = battle.preview({ type: 'move', unitId: u.id, to, by: '*' }), around = battle.preview({ type: 'move', unitId: u.id, to, via, by: '*' }); assert.ok(around.path.some(p => p.x === via[0].x && p.y === via[0].y)); assert.ok(around.cost >= straight.cost - 1e-9);
    assert.equal(battle.validate({ type: 'move', unitId: u.id, to, via: [{ x: 'a' }], by: '*' }), 'bad_intent'); assert.equal(battle.validate({ type: 'move', unitId: u.id, to, via: Array(9).fill(via[0]), by: '*' }), 'bad_intent');
});

test('a path says where it climbs, drops and goes over something', async () => {
    const { climbsOf } = await import('../../client/src/render/Overlays.js'), flat = { x: 0, y: 0, z: 0 }, path = [flat, { x: 1, y: 0, z: 0 }, { x: 2, y: 0, z: 0.8 }, { x: 3, y: 0, z: 1.6 }, { x: 4, y: 0, z: 1.6 }, { x: 5, y: 0, z: 0 }];
    assert.deepEqual(climbsOf(path).map(c => [c.kind, c.from, c.to, +c.up.toFixed(1)]), [['up', 1, 3, 1.6], ['down', 4, 5, -1.6]]);
});

test('the street never turns into the basement view, whatever buildings are near', () => {
    const { mission } = site('metro_line'), stops = floorStops(mission), up = stops.filter(s => !s.deep && Number.isFinite(s.cut)), houses = mission.buildings.filter(b => !b.buried && !b.within && b.floors);
    for (const s of up) for (const near of [[], houses.slice(0, 1), houses.slice(0, 4)]) assert.ok(!stops.find(q => q.cut === sameStop(mission, s.cut, near)).deep);
});
