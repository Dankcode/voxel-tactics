import test from 'node:test';
import assert from 'node:assert/strict';
import { applyEdits, emptyMap } from './Edit.js';
import { compileMap } from './Compile.js';
import { missionFromMap, reviewMap } from './Mission.js';
import { makeMap, MAP_THEMES } from './MapMaker.js';
import { existsSync } from 'node:fs';
import { ROOM_SETS } from './RoomSets.js';
import { PROPS, resolveLooks } from './Catalogue.js';
import { boundsOf, place, shapeRing } from './Geometry.js';
import { makeSite } from './SiteRecipes.js';
import { DECALS, EXTERIORS, MODEL_SLOTS, modelLook, ROOM_THEMES, SURFACES_ART } from './Surfaces.js';
import { reachable } from '../world/PathSearch.js';
import { createBattle, sanitizeDesc } from '../session/Scenarios.js';
import { packMission, unpackMission } from '../session/MissionSnapshot.js';
import { sightRangeOf, elevationEdge, isSquare } from '../battle/Elevation.js';
import { B } from '../content/balance.js';
import { BUILD_MAPS } from '../../maps/index.js';
import { SKIRMISH_IDS } from '../mapgen/PlotCatalogue.js';
import { buildMission, operationMap } from '../session/Scenarios.js';
import { stranded } from './Roads.js';
import { FACILITIES } from './Facilities.js';
import { plain } from './BuildingKit.js';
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
test('every Skirmish site is built from shapes, all of it in reach, small enough for a turn-based battle', () => {
    for (const plot of SKIRMISH_IDS) for (const seed of [2, 7]) {
        const d = skirmish(plot, { seed }), map = operationMap(d), m = buildMission(d);
        assert.deepEqual(errors(map), [], `${plot} ${seed}`);
        assert.ok(m.store.build, `${plot} runs on shapes`); assert.ok(map.width * map.depth <= 88 * 84, `${plot}: ${map.width} x ${map.depth}`);
        assert.ok(m.spawns.enemy.length >= 6 && m.spawns.enemy.length <= 16, `${plot}: ${m.spawns.enemy.length}`); assert.equal(m.spawns.player.length, 6, plot);
        for (const r of map.roads) assert.ok(r.width <= (r.surface === 'cobble' ? 9 : 5.6), plot);
        const o = m.objective, at = o.item || (o.zone && { x: Math.round((o.zone.x0 + o.zone.x1) / 2), y: Math.round((o.zone.y0 + o.zone.y1) / 2), z: o.zone.z });
        if (at) { const seen = [...reachable(m.store, m.spawns.player[0], Infinity).nodes.values()]; assert.ok(seen.some(n => Math.hypot(n.x - at.x, n.y - at.y) < 3 && Math.abs(n.z - at.z) < 1), `${plot}: objective in reach`); }
    }
});
test('the big sites reach several floors, above and below the street', () => {
    const span = plot => { const m = buildMission(skirmish(plot)), z = [...reachable(m.store, m.spawns.player[0], Infinity).nodes.values()].map(n => n.z + 1 - m.store.build.base); return [Math.min(...z), Math.max(...z)]; };
    const [low, high] = span('undercity'); assert.ok(low < -3.9 && high > 6.5, `undercity ${low} to ${high}`);
    assert.ok(span('lab_descent')[0] < -9.9); assert.ok(span('prison_complex')[1] > 9.7); assert.ok(span('canal_district')[0] < -3);
});
test('props on a site never stand in a doorway, on stairs, in each other or half in a wall', () => {
    for (const plot of SKIRMISH_IDS) {
        const map = operationMap(skirmish(plot)), s = buildMission(skirmish(plot)).store, solid = s.parts.filter(p => p.prop && !p.building);
        const box = p => { const q = p.solids.flatMap(v => v.ring); return [Math.min(...q.map(v => v[0])), Math.min(...q.map(v => v[1])), Math.max(...q.map(v => v[0])), Math.max(...q.map(v => v[1]))]; };
        const doors = s.parts.filter(p => p.kind === 'door' && Math.abs(p.h0 - s.build.base) < 0.5).map(box), over = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
        for (const p of solid) for (const d of doors) assert.ok(!over(box(p), [d[0] - 0.4, d[1] - 0.4, d[2] + 0.4, d[3] + 0.4]), `${plot}: ${p.ref} blocks a door`);
        assert.equal(new Set(map.props.map(p => p.id)).size, map.props.length);
    }
});
test('a battle sent to another player is the same battle', () => {
    for (const plot of ['downtown', 'metro_line']) { const d = skirmish(plot); assert.equal(createBattle(d, unpackMission(JSON.parse(JSON.stringify(packMission(buildMission(d)))))).hash(), createBattle(d).hash(), plot); }
});
test('peeking, throwing and calling strikes accept squares at any height', () => {
    const b = createBattle(skirmish('downtown')), r = b.mission.rooms.find(q => q.storey === 1), at = b.store.surfaces(...r.cells[0]).find(q => Math.abs(q.z - r.floorZ) < 0.3);
    assert.ok(!Number.isInteger(at.z)); assert.ok(isSquare(b.store, at)); assert.ok(!isSquare(b.store, { x: 1.5, y: 1, z: 1 })); assert.ok(!isSquare({}, { x: 1, y: 1, z: 1.5 }));
});
test('streets are flat or gentle ramps, raised ground is straight-edged and on whole squares, and every vehicle has a road out', () => {
    for (const plot of SKIRMISH_IDS) {
        const map = operationMap(skirmish(plot));
        for (const g of map.ground) { assert.ok(g.shape !== 'round' || g.h === undefined || g.h <= 0.12); if (g.ramp) assert.ok(g.lane && Math.abs(g.ramp.to - g.h) / (g.ramp.dir % 180 ? g.d : g.w) <= 0.25, `${plot}: ${g.id} is too steep to drive`); if (g.rail && !/^wing|^tier\d+g/.test(g.id)) assert.ok([g.x, g.y].every(Number.isInteger) || Math.min(g.w, g.d) <= 4.2, `${plot}: ${g.id}`); }
        for (const g of map.ground) if (/^tier\d+$/.test(g.id)) assert.ok([g.x, g.y, g.w, g.d].every(Number.isInteger), `${plot}: ${g.id} is off the squares`);
        assert.deepEqual(stranded(map), [], plot);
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

const shellOf = (w, d, room, extra = {}) => emptyMap({ buildings: [{ id: 'b', x: 6, y: 6, levels: [{ height: 3 }], blocks: [{ id: 'a', shape: 'box', x: 0, y: 0, w, d }], openings: [{ id: 'd', kind: 'door', block: 'a', side: 's', at: 0.5 }, { id: 'w', kind: 'window', block: 'a', side: 'n', at: 0.5 }], rooms: [{ id: 'r', x: 0, y: 0, w, d, level: 0, ...room }], ...extra }] });
const itemsOf = map => missionFromMap(map).store.parts.filter(p => p.ref?.includes('/items/'));
const footprint = p => { const q = p.solids.flatMap(v => v.ring); return [Math.min(...q.map(v => v[0])), Math.min(...q.map(v => v[1])), Math.max(...q.map(v => v[0])), Math.max(...q.map(v => v[1]))]; };
test('a room set fits any size: nothing overlapping or in the doorway, all of it reachable', () => {
    for (const set of Object.keys(ROOM_SETS)) for (const [w, d] of [[7, 6], [9, 7], [13, 9], [20, 11]]) {
        const map = shellOf(w, d, { set }), parts = itemsOf(map), boxes = parts.map(footprint); assert.ok(parts.length, `${set} ${w} x ${d} is empty`); assert.deepEqual(errors(map), [], `${set} ${w} x ${d}`);
        boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b, k) => assert.ok(!(a[0] < b[2] - 0.02 && b[0] < a[2] - 0.02 && a[1] < b[3] - 0.02 && b[1] < a[3] - 0.02), `${set}: ${parts[i].ref} and ${parts[i + 1 + k].ref}`)));
        const door = [6 + w / 2 - 0.6, 6 + d - 1, 6 + w / 2 + 0.6, 6 + d]; assert.ok(boxes.every(a => !(a[0] < door[2] && door[0] < a[2] && a[1] < door[3] && door[1] < a[3])), `${set} blocks the door`);
    }
});
test('items of a room can be moved or hidden one by one, and a room can be resized or given another set', () => {
    const at = (room, id) => itemsOf(shellOf(9, 7, { set: 'kitchen', ...room })).find(p => p.ref.endsWith(`/${id}`)), a = at({}, 'table'), b = at({ move: { table: [1, 0] } }, 'table');
    assert.ok(Math.abs(b.model.at[0] - a.model.at[0] - 1) < 1e-6); assert.equal(at({ hide: ['table'] }, 'table'), undefined);
    const map = shellOf(9, 7, { set: 'kitchen' }), next = applyEdits(map, [{ do: 'set', ref: 'buildings/b/rooms/r', changes: { set: 'bedroom', w: 8 } }]).map; assert.ok(itemsOf(next).some(p => /bed/.test(p.ref)));
    assert.throws(() => applyEdits(map, [{ do: 'set', ref: 'buildings/b/rooms/r', changes: { set: 'ballroom' } }]), /Unknown room set/);
});
test('rooms tell a story: no item more than three times in a room, no corridor buildings', () => {
    for (const [id, set] of Object.entries(ROOM_SETS)) for (const [name, items] of Object.entries(set.scenes)) { const n = {}; for (const q of items) if (PROPS[q.kind].mat) n[q.kind] = (n[q.kind] || 0) + 1; assert.ok(items.length >= 7, `${id}/${name} is bare`); assert.ok(Math.max(...Object.values(n)) <= 3, `${id}/${name} repeats an item`); assert.equal(new Set(items.map(q => q.id)).size, items.length, `${id}/${name} ids`); }
    assert.equal(ROOM_SETS.corridor, undefined);
});
test('no alleys: buildings on a site stand at least 4 m apart', () => {
    const bounds = b => boundsOf(b.blocks.filter(k => !(k.from > 0)).flatMap(k => place(place(shapeRing(k), { x: k.x, y: k.y, rot: k.rot || 0 }), b)));
    for (const plot of SKIRMISH_IDS) for (const seed of [1, 2, 3]) { const list = makeSite(plot, seed).buildings.filter(b => !b.structure && !b.solid && b.blocks.length && b.h > -1).map(b => [b.name, Object.values(bounds(b))]); list.forEach(([a, p], i) => list.slice(i + 1).forEach(([b, q]) => { const gx = Math.max(q[0] - p[2], p[0] - q[2]), gy = Math.max(q[1] - p[3], p[1] - q[3]), ox = Math.min(p[2], q[2]) - Math.max(p[0], q[0]), oy = Math.min(p[3], q[3]) - Math.max(p[1], q[1]); assert.ok(!(oy > 3 && gx >= 0 && gx < 3.9) && !(ox > 3 && gy >= 0 && gy < 3.9), `${plot} ${seed}: ${a} and ${b}`); })); }
});
test('every surface has a picture, three colours per scheme and a version for the Hollow; every slot in use exists', () => {
    const ok = slot => { const [id, k] = slot.split(':'); assert.ok(SURFACES_ART[id]?.schemes[k], slot); };
    for (const [id, a] of Object.entries(SURFACES_ART)) { assert.ok(existsSync(new URL(`../../client/public/assets/surfaces/${id}.jpg`, import.meta.url)), id); assert.ok(a.schemes.hollow, id); assert.equal(a.layers.length, 3); for (const c of Object.values(a.schemes)) assert.ok(c.length === 3 && c.every(v => /^#[0-9a-f]{6}$/.test(v)), id); }
    for (const themes of Object.values(ROOM_THEMES)) for (const t of Object.values(themes)) { for (const k of [t.floor, t.wall, t.dado]) if (k) ok(k); for (const v of Object.values(t.set)) if (v.includes(':')) ok(v); }
    for (const m of Object.values(MODEL_SLOTS)) ok(m.surface); for (const l of Object.values(EXTERIORS)) l.flat().forEach(ok); assert.equal(DECALS.length, 64);
    for (const id of ['floor', 'floor_upper', 'paving', 'cobble', 'tile', 'slab']) assert.ok(/^(concrete|planks|carpet|vinyl):/.test(resolveLooks('downtown')[id].slot), `${id} must be a plain floor`); for (const themes of Object.values(ROOM_THEMES)) for (const t of Object.values(themes)) assert.ok(/^(concrete|planks|carpet|carpet_tile|vinyl):/.test(t.floor), t.floor);
    assert.notEqual(modelLook('leaves', 'trunk', {}, { foliage: 'red' }).colors[0], modelLook('leaves', 'trunk', {}, { foliage: 'summer' }).colors[0]);
});
const LARGE = new Set(['Prison workshops', 'Pumping station', 'Exchange hall', 'Bus terminal', 'Tram depot', 'Lorry depot', 'Institute', 'Cathedral', 'Dock works', 'Airport terminal', ...Object.values(FACILITIES).map(f => f({ pick: l => l[0], chance: () => false, span: a => a, rng: { next: () => 0 } }).name)]);
test('few rooms: no more than two walled rooms on a floor of an ordinary building, three in a school or ward, five in a large facility', () => {
    for (const plot of SKIRMISH_IDS) for (const seed of [1, 2]) { const m = buildMission(skirmish(plot, { seed })), names = new Map(m.buildings.map(b => [b.id, b.name])); for (const b of m.buildings) for (let l = 0; l < b.storeys; l++) {
        if (/laboratory|Sewer|Central|towers|Pharmacy|Storm|Train/.test(names.get(b.id))) continue; const n = m.rooms.filter(r => r.buildingId === b.id && r.storey === l && r.cells.length >= 9).length; assert.ok(n <= (LARGE.has(b.name) ? 5 : /school|ward|offices|mall/i.test(b.name) ? 3 : 2), `${plot} ${b.name} floor ${l}: ${n} rooms`);
    } }
});
test('a stair must lead to a room, a door or the street; one that ends on an empty roof is an error', () => {
    const stair = { stairs: [{ id: 's', x: -4, y: 3.5, yaw: 0, h0: 0.12, h1: 3.2, width: 1.4, open: true }], roof: { kind: 'flat', parapet: 0.9 } }; assert.ok(errors(shellOf(10, 8, { set: 'stock' }, stair)).some(t => /does not lead/.test(t)));
    for (const plot of SKIRMISH_IDS) for (const seed of [1, 5, 9]) assert.deepEqual(errors(operationMap(skirmish(plot, { seed }))).filter(t => /stair/.test(t)), [], plot);
});
test('round shapes stay with their themes: laboratories, metro, sewers, tanks, towers and one historic block', () => {
    const themed = /^(Syndicate headquarters|Field laboratory|Descent laboratory|Central station|Train|Sewer works|Storm drain|Exchange towers|Storage tank|Control tower|West watch tower|East watch tower|Watch tower|Crescent|Pharmacy|Office|Clinic|Entrance pavilion|Isolation pods|Institute|Research institute|Abbey|Cathedral)$/, homes = /^(House|Guest house|Residence|Motel)$/;
    let turrets = 0, crescents = 0;
    for (const plot of SKIRMISH_IDS) for (const seed of [1, 2, 3]) for (const b of operationMap(skirmish(plot, { seed })).buildings) {
        const round = (b.blocks || []).some(k => k.corner || k.shape === 'round' || k.points?.length > 4); if (!round) continue;
        assert.ok(!homes.test(b.name), `${plot} ${b.name} is a home`); if (b.name === 'Townhouse') { assert.equal(plot, 'old_quarter'); turrets++; continue; }
        if (b.name === 'Crescent') crescents++; assert.ok(themed.test(b.name), `${plot}: ${b.name} should be square`);
    }
    assert.ok(turrets <= 3 && crescents <= 3);
    for (const theme of ['downtown', 'suburb', 'industrial']) for (const seed of [1, 2, 3]) for (const b of makeMap({ theme, seed }).buildings) assert.ok(b.blocks.every(k => !k.corner && k.shape !== 'round'), `${theme} ${b.name}`);
});
test('large facilities: big halls, several ways in, stairs, roof access and nothing out of reach', () => {
    const c = seed => { let n = seed; const next = () => (n = (n * 16807 + 11) % 2147483647) / 2147483647; return { rng: { next }, pick: l => l[Math.floor(next() * l.length)], chance: p => next() < p, span: (a, b) => a + (b - a) * next() }; };
    for (const [id, make] of Object.entries(FACILITIES)) for (const seed of [7, 91]) {
        const b = make(c(seed)), [w, d] = b.size, doc = Object.assign(plain(b), { id: 'f', x: 6, y: 8, rot: 0 }), map = emptyMap({ id: 'f', name: id, width: 64, depth: 48, surface: 'concrete', buildings: [doc] }); map.spawns = { player: [[3, 45]], enemy: [], squads: 0 };
        assert.ok(w >= 40 && w * d >= 800, `${id} ${w} x ${d}`); assert.deepEqual(errors(map), [], id); const doors = b.openings.filter(o => !(o.level > 0) && /door|roller/.test(o.kind)).length; assert.ok(doors >= 5, `${id} has ${doors} doors`); assert.ok(b.stairs.length >= 3, id); assert.ok(b.ladders.length >= 1, id);
    }
});

test('nothing stands over a hatch, a stairwell or a roof edge', () => {
    const building = { id: 'b', x: 2, y: 2, rot: 0, h: 0.2, levels: [{ height: 3.2 }, { height: 3.2 }], blocks: [{ id: 'a', shape: 'box', x: 0, y: 0, w: 16, d: 11 }], hatches: [{ id: 'hole', shape: 'box', x: 6, y: 3.5, w: 5, d: 3.5, level: 1 }], stairs: [], openings: [], walls: [], props: [{ id: 'over', kind: 'sandbags', x: 8.5, y: 5.2, yaw: 0, level: 1 }, { id: 'edge', kind: 'sandbags', x: 8.5, y: 6.8, yaw: 0, level: 1 }], roof: { kind: 'flat' } };
    for (const set of ['meeting', 'canteen', 'store']) {
        const map = { ...emptyMap({ id: 'hole', name: 'Hole' }), width: 22, depth: 18, buildings: [{ ...building, rooms: [{ id: 'r', set, x: 0, y: 0, w: 16, d: 11, level: 1 }] }] }, done = compileMap(map), low = done.buildings[0].floors[1];
        const over = [...done.decor.filter(d => !d.ceiling && !d.hang), ...done.parts.filter(p => p.kind === 'prop')].filter(d => Math.abs(d.model.at[2] - low) < 0.2 && d.model.at[0] > 8 && d.model.at[0] < 13 && d.model.at[1] > 5.5 && d.model.at[1] < 9);
        assert.deepEqual(over.map(d => d.ref), []); assert.ok(done.warnings.some(w => /props\/over/.test(w.ref) && /left out/.test(w.text)));
        assert.ok(done.parts.some(p => /props\/edge/.test(p.ref)), 'what stands at the edge steps back instead');
    }
});
