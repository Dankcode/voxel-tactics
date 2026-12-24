import test from 'node:test';
import assert from 'node:assert/strict';
import { applyEdits, emptyMap } from './Edit.js';
import { missionFromMap, reviewMap } from './Mission.js';
import { makeMap, MAP_THEMES } from './MapMaker.js';
import { reachable } from '../world/PathSearch.js';
import { createBattle, sanitizeDesc } from '../session/Scenarios.js';
import { packMission, unpackMission } from '../session/MissionSnapshot.js';
import { sightRangeOf, elevationEdge, isSquare } from '../battle/Elevation.js';
import { B } from '../content/balance.js';
import { BUILD_MAPS } from '../../maps/index.js';
import { SKIRMISH_IDS } from '../mapgen/PlotCatalogue.js';
import { buildMission, operationMap } from '../session/Scenarios.js';
import { squareInfo, squareName } from '../battle/SquareInfo.js';

const house = (o = {}) => ({ x: 10, y: 10, levels: [{ height: 3 }], blocks: [{ id: 'a', shape: 'box', x: 0, y: 0, w: 10, d: 8 }], openings: [{ id: 'o1', kind: 'door', block: 'a', side: 's', at: 0.5 }], ...o });
const errors = map => reviewMap(map).notes.filter(n => n.level === 'error').map(n => `${n.ref}: ${n.text}`);
const terrace = () => applyEdits(emptyMap({ spawns: { player: [[4.5, 6.5]], enemy: [] } }), [
    { do: 'add', type: 'ground', item: { id: 't', shape: 'box', x: 0, y: 14, w: 40, d: 18, h: 3, rail: true } },
    { do: 'add', type: 'steps', item: { id: 's', x: 20, y: 14, yaw: 90, h0: 0.12, h1: 3, width: 2 } }]).map;

test('saved maps and generated maps have no room, stair or ladder out of reach', () => {
    for (const m of BUILD_MAPS) assert.deepEqual(errors(m), [], m.id);
    for (const theme of Object.keys(MAP_THEMES)) for (const seed of [1, 7, 12]) assert.deepEqual(errors(makeMap({ theme, seed })), [], `${theme} ${seed}`);
});
test('a generated map repeats for its seed, differs for another, and always holds ground the squad can climb to', () => {
    for (const theme of Object.keys(MAP_THEMES)) {
        const a = makeMap({ theme, seed: 3 });
        assert.deepEqual(a, makeMap({ theme, seed: 3 })); assert.notDeepEqual(a, makeMap({ theme, seed: 4 }));
        const m = missionFromMap(a), start = m.spawns.player[0], up = [...reachable(m.store, start, Infinity).nodes.values()].filter(n => m.store.roomAt(n.x, n.y, n.z + 1) < 0 && Math.abs(n.z + 1 - m.store.build.base - a.ground.find(g => g.id === 'terrace').h) < 0.05);
        assert.ok(up.length > 60, `${theme}: ${up.length} positions on the terrace`);
    }
});
test('units stand on whole squares while floors keep any height', () => {
    const m = missionFromMap(makeMap({ theme: 'downtown', seed: 2 })), nodes = [...reachable(m.store, m.spawns.player[0], Infinity).nodes.values()];
    assert.ok(nodes.every(n => Number.isInteger(n.x) && Number.isInteger(n.y)));
    assert.ok(nodes.some(n => !Number.isInteger(n.z)));
});
test('steps, not the ledge, lead up a 3 m terrace; jumping down is allowed', () => {
    const m = missionFromMap(terrace()), s = m.store, low = s.surfaces(8, 13)[0], high = s.surfaces(8, 14).at(-1);
    assert.ok(high.z - low.z > 2.8);
    assert.equal(s.link(low, high), null); assert.equal(s.link(high, low)?.kind, 'jump');
    assert.ok(reachable(s, m.spawns.player[0], Infinity).nodes.has(`8,20,${s.surfaces(8, 20).at(-1).z}`));
});
test('a ledge hides what stands back from it, and height sees over cover', () => {
    const map = terrace(); map.props.push({ id: 'wall', kind: 'barrier_long', x: 30, y: 8, yaw: 0 });
    const b = createBattle(sanitizeDesc({ scenario: 'builder', map, seed: 1 })), [p] = b.unitsOf('player'), [e] = b.unitsOf('enemy');
    const put = (u, x, y) => Object.assign(u, { x, y, z: b.store.surfaces(x, y).at(-1).z });
    put(p, 10, 12); put(e, 10, 24); assert.equal(b.sees(p, e), false, 'from the foot of the wall');
    put(p, 10, 18); assert.equal(b.sees(p, e), true, 'from the same level');
    put(p, 12, 15); put(e, 12, 5); assert.equal(b.sees(p, e), true, 'down over the ledge');
});
test('sight reaches further from above, never less from below', () => {
    const at = z => ({ x: 0, y: 0, z });
    assert.equal(sightRangeOf(at(0), at(0)), B.sightRange); assert.equal(sightRangeOf(at(0), at(3)), B.sightRange);
    assert.equal(sightRangeOf(at(3), at(0)), B.sightRange + 3 * B.heightSightPerMetre); assert.equal(sightRangeOf(at(30), at(0)), B.sightRange + B.heightSightMax);
    assert.deepEqual([elevationEdge(at(2.4), at(0)), elevationEdge(at(0), at(2.4)), elevationEdge(at(1), at(0))], [1, -1, 0]);
});
test('joined buildings share one room, and a floor added afterwards covers every block', () => {
    let { map } = applyEdits(emptyMap(), [{ do: 'add', type: 'building', item: house({ id: 'a' }) }, { do: 'add', type: 'building', item: house({ id: 'b', x: 18, levels: [{ height: 3 }, { height: 3 }], openings: [] }) }, { do: 'merge', ref: 'buildings/b', into: 'buildings/a' }]);
    assert.equal(map.buildings.length, 1); assert.deepEqual(map.buildings[0].blocks.map(k => k.to), [0, 1]);
    ({ map } = applyEdits(map, [{ do: 'level', ref: 'buildings/a' }]));
    assert.deepEqual(map.buildings[0].blocks.map(k => k.to ?? 2), [0, 2]);
});
test('an opening that would wrap a corner or cover another one is reported and left out', () => {
    const { map } = applyEdits(emptyMap(), [{ do: 'add', type: 'building', item: house({ openings: [{ id: 'd', kind: 'door', block: 'a', side: 's', at: 0.5 }, { id: 'w', kind: 'window', block: 'a', side: 's', at: 0.52 }, { id: 'c', kind: 'window', block: 'a', side: 'n', at: 0.01 }] }) }]);
    const m = missionFromMap(map), refs = m.store.build.warnings.map(w => w.ref);
    assert.deepEqual(refs, ['buildings/b1/openings/w']);
    assert.equal(m.store.parts.filter(p => p.kind === 'window').length, 1, 'the corner window slid along its own side');
});
test('edits apply together or not at all, and leave the old map alone', () => {
    const map = emptyMap(), before = structuredClone(map);
    assert.throws(() => applyEdits(map, [{ do: 'add', type: 'prop', item: { kind: 'bench', x: 3, y: 3 } }, { do: 'add', type: 'prop', item: { kind: 'nope', x: 3, y: 3 } }]), /Unknown prop/);
    assert.deepEqual(map, before);
});
test('another dimension changes looks only', () => {
    const [a, b] = ['downtown', 'rift'].map(theme => missionFromMap({ ...makeMap({ theme: 'downtown', seed: 5 }), skin: theme }).store);
    assert.equal(a.parts.length, b.parts.length); assert.ok(a.parts.every((p, i) => p.hp === b.parts[i].hp && p.kind === b.parts[i].kind));
});
test('two builder maps with the same seed do not share a battlefield', () => {
    const one = createBattle(sanitizeDesc({ scenario: 'builder', map: terrace(), seed: 1 })), two = createBattle(sanitizeDesc({ scenario: 'builder', map: makeMap({ theme: 'suburb', seed: 1 }), seed: 1 }));
    assert.notEqual(one.store.width, two.store.width);
});

const skirmish = (plot, extra = {}) => sanitizeDesc({ scenario: 'operation', seed: 2, operation: { plot }, ...extra });
test('every Skirmish site is remade from its old plan: same buildings, squad and enemies, all of it in reach', () => {
    for (const plot of SKIRMISH_IDS) {
        const map = operationMap(skirmish(plot)), plan = buildMission(skirmish(plot, { legacy: true })), m = buildMission(skirmish(plot));
        assert.deepEqual(errors(map), [], plot);
        assert.ok(m.store.build, `${plot} runs on shapes`); assert.equal(m.buildings.length, plan.buildings.length, plot);
        assert.equal(m.spawns.enemy.length, plan.spawns.enemy.length, plot); assert.ok(m.spawns.player.length >= 4, plot);
        assert.equal(m.objective.kind, plan.objective.kind, plot);
    }
});
test('a battle sent to another player is the same battle', () => {
    for (const plot of ['downtown', 'metro_line']) { const d = skirmish(plot); assert.equal(createBattle(d, unpackMission(JSON.parse(JSON.stringify(packMission(buildMission(d)))))).hash(), createBattle(d).hash(), plot); }
});
test('peeking, throwing and calling strikes accept squares at any height', () => {
    const b = createBattle(skirmish('downtown')), r = b.mission.rooms.find(q => q.storey === 1), at = b.store.surfaces(...r.cells[0]).find(q => Math.abs(q.z - r.floorZ) < 0.3);
    assert.ok(!Number.isInteger(at.z)); assert.ok(isSquare(b.store, at)); assert.ok(!isSquare(b.store, { x: 1.5, y: 1, z: 1 })); assert.ok(!isSquare({}, { x: 1, y: 1, z: 1.5 }));
});
test('streets are flat and raised ground is flat, straight-edged and on whole squares', () => {
    for (const plot of SKIRMISH_IDS) {
        const map = operationMap(skirmish(plot));
        for (const g of map.ground) { assert.ok(!g.ramp && g.shape !== 'round'); if (g.surface === 'asphalt') assert.equal(g.h, 0); if (g.rail) assert.ok([g.x, g.y, g.w, g.d].every(Number.isInteger)); }
    }
});
test('another dimension keeps the site and changes its skin', () => {
    const a = buildMission(skirmish('downtown')), b = buildMission(skirmish('downtown', { dimension: 'rift' }));
    assert.equal(b.map.skin, 'rift'); assert.equal(a.store.parts.length, b.store.parts.length); assert.deepEqual(a.spawns, b.spawns);
});
test('a square has a name and says what it gives', () => {
    assert.deepEqual([squareName(0, 0), squareName(25, 9), squareName(26, 0), squareName(55, 47)], ['A1', 'Z10', 'AA1', 'BD48']);
    const map = terrace(); map.props.push({ id: 'w', kind: 'barrier_long', x: 10.5, y: 8.5, yaw: 0 });
    const b = createBattle(sanitizeDesc({ scenario: 'builder', map, seed: 1 })), [p] = b.unitsOf('player'), [e] = b.unitsOf('enemy'), z = (x, y) => b.store.surfaces(x, y).at(-1).z;
    Object.assign(e, { x: 12, y: 6, z: z(12, 6) });
    const low = squareInfo(b, p, { x: 10, y: 9, z: z(10, 9) }, new Set([e.id])), high = squareInfo(b, p, { x: 12, y: 15, z: z(12, 15) }, new Set([e.id]));
    assert.deepEqual(low.half, ['north']); assert.equal(low.above, 0); assert.equal(high.above, 1); assert.ok(high.range > low.range);
});

test('bookcases and shelves stand against a wall; office desks stand free with seats on both sides', () => {
    let shelves = 0, desks = 0;
    for (const plot of ['downtown', 'industrial', 'medical_district']) for (const b of operationMap(skirmish(plot)).buildings.filter(q => q.blocks.length && !q.solid)) {
        const edges = [...b.blocks.flatMap(k => k.shape === 'rects' ? [] : [[[k.x, k.y], [k.x + k.w, k.y]], [[k.x, k.y + k.d], [k.x + k.w, k.y + k.d]], [[k.x, k.y], [k.x, k.y + k.d]], [[k.x + k.w, k.y], [k.x + k.w, k.y + k.d]]]), ...b.walls.map(w => w.path)];
        const gap = p => Math.min(...edges.map(([a, e]) => { const l = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1, t = Math.max(0, Math.min(1, ((p.x - a[0]) * (e[0] - a[0]) + (p.y - a[1]) * (e[1] - a[1])) / l / l)); return Math.hypot(a[0] + (e[0] - a[0]) * t - p.x, a[1] + (e[1] - a[1]) * t - p.y); }));
        if (b.blocks.some(k => k.shape !== 'box')) continue;
        for (const p of b.props) { const name = p.piece || p.pieces?.[0]?.[0] || ''; if (/^(bookcase|wardrobe)/.test(name)) { shelves++; assert.ok(gap(p) < 0.75, `${plot} ${b.id} ${name} is ${gap(p).toFixed(2)} m from a wall`); } }
        if (b.name === 'Office') desks += b.props.filter(p => p.kind === 'chair').length;
    }
    assert.ok(shelves > 4 && desks > 4, `${shelves} shelves, ${desks} seats`);
});

test('homes have straight walls and square corners; generated buildings come in many shapes, not cylinders', () => {
    const shapes = new Set();
    for (const m of [...SKIRMISH_IDS.map(p => operationMap(skirmish(p))), ...Object.keys(MAP_THEMES).flatMap(theme => [1, 2, 3].map(seed => makeMap({ theme, seed })))]) for (const b of m.buildings) {
        if (/^(House|Duplex|Apartment|Motel)/.test(b.name)) assert.ok(b.blocks.every(k => !k.corner && k.shape !== 'round' && (k.points?.length || 4) <= 8), `${m.id} ${b.name}`);
        assert.ok(b.blocks.every(k => k.shape !== 'round')); if (m.id.startsWith('made')) shapes.add(b.blocks.map(k => k.points?.length || k.shape).join('+'));
    }
    assert.ok(shapes.size >= 6, [...shapes].join(' '));
});
