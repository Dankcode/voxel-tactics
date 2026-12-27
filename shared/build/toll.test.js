import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, sanitizeDesc } from '../session/Scenarios.js';
import { STRIKES, WEATHERS, LIQUIDS } from '../content/hazards.js';
import { LIQUID_TOLL, STRIKE_TOLL, WEATHER_TOLL } from '../content/toll.js';
import { MATERIALS } from '../voxel/Materials.js';
import { damageVoxel } from '../voxel/Destruction.js';
import { DECALS } from './Surfaces.js';

const PLACES = [{ scenario: 'world-the-narrows' }, { scenario: 'operation', operation: { plot: 'downtown' } }, { scenario: 'operation', operation: { plot: 'suburb' } }, { scenario: 'world-chrome-suburb' }];
const fight = (place, test = {}, seed = 1) => createBattle(sanitizeDesc({ ...place, seed, test: { arsenal: false, ...test } }));
const lost = b => b.store.parts.filter(p => p.broken).length;
const reach = b => { const u = b.unitsOf('player')[0], seen = new Set(), q = [b.store.surfaces(u.x, u.y).find(s => Math.abs(s.z - u.z) < 0.3)]; seen.add(`${u.x},${u.y},${u.z}`); while (q.length) for (const n of b.store.links(q.pop())) { const k = `${n.x},${n.y},${n.z}`; if (seen.has(k)) continue; seen.add(k); const s = b.store.surfaces(n.x, n.y).find(v => Math.abs(v.z - n.z) < 0.05); if (s) q.push(s); } return seen; };

test('every weather, strike and liquid says what it does to a place, with decals that exist', () => {
    for (const id of Object.keys(WEATHERS)) assert.ok(WEATHER_TOLL[id], id); for (const id of Object.keys(STRIKES)) assert.ok(STRIKE_TOLL[id], id); for (const id of Object.keys(LIQUIDS)) assert.ok(LIQUID_TOLL[id], id);
    const lists = [...Object.values(WEATHER_TOLL).flatMap(t => [t.foot, t.eave, t.ground, t.roof]), ...Object.values(STRIKE_TOLL).flatMap(t => [t.core, t.rays, t.ground]), ...Object.values(LIQUID_TOLL)].filter(Boolean);
    for (const m of lists) for (const id of m.ids) assert.ok(DECALS.includes(id), id);
    const families = new Set(Object.values(MATERIALS).map(m => m.family)); for (const t of Object.values(WEATHER_TOLL)) for (const f of [...Object.keys(t.wear || {}), ...Object.keys(t.frail || {}), ...(t.eats?.families || [])]) assert.ok(families.has(f), f);
});

test('a hazard has already damaged the place, more on heavy, not at all on none', () => {
    for (const place of PLACES) {
        const [none, light, heavy] = [0, 1, 3].map(toll => fight(place, { weather: 'acidrain', strikes: 'meteor', toll }));
        assert.ok(lost(light) > lost(none), place.scenario); assert.ok(lost(heavy) > lost(light), place.scenario); assert.equal(none.mission.meta.traces.length, 0); assert.ok(heavy.mission.meta.traces.length > light.mission.meta.traces.length);
    }
});

test('both sides of a co-op match get the same damage', () => {
    for (const place of PLACES.slice(0, 2)) { const a = fight(place, { weather: 'embers', strikes: 'shell' }), b = fight(place, { weather: 'embers', strikes: 'shell' }); assert.equal(a.hash(), b.hash()); assert.deepEqual(a.mission.meta.traces, b.mission.meta.traces); }
});

test('the damage takes no way, stair, door or ladder', () => {
    const all = Object.keys(STRIKE_TOLL).filter(id => STRIKE_TOLL[id].past), skies = ['acidrain', 'embers', 'sandstorm', 'storm', 'ash', 'blizzard'];
    PLACES.forEach((place, i) => all.forEach((strikes, j) => {
        const seed = 1 + i, weather = skies[(i + j) % skies.length], a = fight(place, { weather, strikes, toll: 0 }, seed), b = fight(place, { weather, strikes, toll: 3 }, seed), name = `${place.operation?.plot || place.scenario} ${weather} ${strikes}`;
        for (const p of b.store.parts) if (['stair', 'ladder', 'door'].includes(p.kind)) assert.equal(p.broken, a.store.parts[p.id].broken, `${name}: ${p.kind} ${p.id}`);
        const was = reach(a), now = reach(b), gone = [...was].filter(k => !now.has(k)).map(k => k.split(',').map(Number)).filter(([x, y, z]) => b.store.surfaces(x, y).some(s => Math.abs(s.z - z) < 0.05 && s.headroom >= 1.9));
        assert.ok(gone.length <= 3, `${name}: ${gone.length} squares cut off, first ${gone[0]}`);
        for (const u of b.units) assert.ok(b.store.surfaces(u.x, u.y).some(s => Math.abs(s.z - u.z) < 0.3), `${name}: ${u.id} has lost the floor`);
    }));
});

test('acid makes metal outdoors weaker and eats it round by round', () => {
    const wet = fight(PLACES[0], { weather: 'acidrain' }), dry = fight(PLACES[0], { weather: 'fog' }), find = b => b.store.parts.find(p => p.exposed && !p.broken && MATERIALS[p.material].family === 'metal' && p.maxHp >= 7);
    const hit = b => { const p = find(b), [x, y, z] = b.store.handle(p); p.hp = 100; b.store.probe = { x, y, z, p }; damageVoxel(b.store, x, y, z, 10); b.store.probe = null; return 100 - p.hp; };
    assert.equal(hit(dry), 10); assert.equal(hit(wet), 14);
    const sum = b => b.store.parts.reduce((n, p) => n + (p.exposed && Number.isFinite(p.hp) ? p.hp : 0), 0), before = sum(wet), from = wet.log.length; wet.hazards.erode(); assert.ok(sum(wet) < before); assert.ok(wet.log.slice(from).some(e => e.t === 'toll'));
});

test('a strike breaks what stands on the marked ground', () => {
    const b = fight(PLACES[1], { strikes: 'tendril' }), p = b.store.parts.find(q => q.kind === 'prop' && !q.broken && q.exposed && q.hp <= 6 && !MATERIALS[q.material].explosive), [x, y] = b.store.handle(p).map(Math.round), z = Math.min(...p.solids.map(s => s.z0)) - 1;
    b.hazards.pending = [{ kind: 'tendril', lands: b.round, x, y, z, cells: b.hazards.disc(x, y, z, 1.6) }]; b.hazards.land(); assert.ok(p.broken);
});
