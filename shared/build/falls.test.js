import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyMap } from './Edit.js';
import { compileMap } from './Compile.js';
import { BuildWorld } from './BuildWorld.js';
import { makeWorld, WORLDS } from './Worlds.js';
import { missionFromMap } from './Mission.js';
import { LIQUIDS, STRIKES } from '../content/hazards.js';
import { MATERIALS } from '../voxel/Materials.js';
import { createBattle, sanitizeDesc } from '../session/Scenarios.js';
import { watchSector } from '../battle/WatchSector.js';
import { executeStrike } from '../battle/Strikes.js';
import { battleReport } from '../session/BattleReport.js';

const hut = (o = {}) => ({ id: 'b1', x: 10, y: 10, h: 0.2, levels: [{ height: 3.2 }, { height: 3.2 }], blocks: [{ id: 'a', shape: 'box', x: 0, y: 0, w: 14, d: 10 }], openings: [{ id: 'o1', kind: 'door', block: 'a', side: 's', at: 0.2 }], stairs: [{ id: 's1', x: 1.4, y: 1.5, yaw: 0, level: 0, width: 1.4 }], ...o });
const yard = (o = {}) => { const m = emptyMap({ id: 'yard', spawns: { player: [[3.5, 30.5]], enemy: [{ type: 'cultist', x: 36, y: 6 }] }, ...o }); m.buildings = o.buildings || [hut()]; m.ground = o.ground || []; return m; };
const fight = map => createBattle(sanitizeDesc({ scenario: 'builder', map, seed: 1, debug: true }));
const stand = (b, u, x, y, level = 0) => { const s = b.store.surfaces(x, y); return Object.assign(u, { x, y, z: s[Math.min(level, s.length - 1)].z, hp: 30, maxHp: 30, statuses: [] }); };
const grounded = (b, u) => b.store.surfaces(u.x, u.y).some(s => Math.abs(s.z - u.z) < 0.02);

test('two battles on one compiled map do not disturb each other\'s rays', () => {
    const c = compileMap(yard()), worlds = [new BuildWorld(c), new BuildWorld(c)], blocks = (s, x, y, z) => s.material(x, y, z).opaque;
    for (const w of worlds) assert.ok(w.castRay({ x: 17, y: 25, h: 3 }, { x: 17, y: 15, h: 3 }, { blocks }).hit);
});
test('a floor charge leaves nobody and nothing hanging in the air', () => {
    for (let x = 12; x <= 22; x += 2) for (let y = 12; y <= 18; y += 3) {
        const b = fight(yard()), u = b.unitsOf('player').find(q => q.type === 'warden'); if (b.store.surfaces(x, y).length < 2) continue; stand(b, u, x, y, 1);
        const door = b.breachPoints(u).find(p => p.entry === 'floor'); if (!door) continue;
        assert.ok(b.apply({ type: 'breach', entry: 'floor', door, unitId: u.id, unitIds: [u.id] }).ok); assert.ok(u.dead || grounded(b, u), `${x},${y}`);
    }
});
test('an airstrike breaks the walls beside its bombs and drops whoever stood above', () => {
    const b = fight(yard()), [u, v] = b.unitsOf('player'); stand(b, v, 15, 15, 1); v.hp = v.maxHp = 200;
    const walls = () => b.store.parts.filter(p => p.kind === 'wall' && !p.broken).length, before = walls(); executeStrike(b, u, 'killstreak_strike', { x: 16, y: 15 }, 0);
    assert.ok(walls() < before - 4); assert.ok(v.dead || grounded(b, v));
});
test('the wall above a door is carried by the walls beside it, not by the door', () => {
    const b = fight(yard()), w = b.store, door = w.parts.find(p => p.kind === 'door'), above = w.parts.find(p => p.kind === 'wall' && p.opening && p.ref === door.ref), [x, y] = door.tiles[0], u = stand(b, b.unitsOf('player')[0], x, y);
    w.breakPart(door); b.settle(); assert.ok(!above.broken); assert.equal(u.hp, 30);
    for (const p of w.parts) if (p.kind === 'wall' && p !== above && p.level === 0 && p.building === 'b1' && Math.abs(w.boxOf(p)[3] - w.boxOf(above)[3]) < 0.1 && Math.abs((w.boxOf(p)[0] + w.boxOf(p)[2]) / 2 - x) < 3.4) w.breakPart(p);
    b.settle(); assert.ok(above.broken);
});
test('nobody is pushed through a standing wall', () => {
    for (let x = 11; x <= 22; x++) for (const [y, dy] of [[20, -1], [19, 1], [9, 1], [10, -1]]) {
        const b = fight(yard()), [u] = b.unitsOf('player'); if (!b.store.surfaces(x, y).length) continue; stand(b, u, x, y); const room = b.store.roomAt(x, y, u.z + 1);
        b.knockback(u, 0, dy, 2); const door = Math.abs(x - b.store.parts.find(p => p.kind === 'door').tiles[0][0]) < 2; if (!door) assert.equal(b.store.roomAt(u.x, u.y, u.z + 1), room, `${x},${y}`);
    }
});
test('who is knocked off a roof while walking stays down', () => {
    let falls = 0;
    for (let k = 0; k < 12; k++) {
        const b = fight(yard({ buildings: [hut({ roof: { parapet: 0 } })], spawns: { player: [[3.5, 30.5]], enemy: [{ type: 'sniper', x: 17, y: 3 }] } })); for (let q = 0; q < k * 3; q++) b.rng.next();
        const [u] = b.unitsOf('player'), [e] = b.unitsOf('enemy'); b.units = [u, e]; stand(b, u, 13, 19, 2); stand(b, e, 17, 12, 2); u.hp = u.maxHp = 300; for (const p of Object.values(u.parts)) p.hp = p.max = 300;
        Object.assign(u, { ap: 8, facing: 'e' }); Object.assign(e, { alerted: true, scattered: true, accuracy: 9, reactionsLeft: 1, overwatch: watchSector(e, { x: 17, y: 19 }, 'anti_materiel') }); b.squadConcealed = false; b.updateVisibility();
        const n = b.log.length, s = b.store.surfaces(21, 19).at(-1); assert.ok(b.apply({ type: 'move', unitId: u.id, to: { x: 21, y: 19, z: s.z } }).ok);
        const f = b.log.slice(n).find(q => q.t === 'fall' && q.unitId === u.id); if (f) { falls++; assert.ok(Math.abs(u.z - f.to) < 0.5); assert.ok(grounded(b, u)); }
    }
    assert.ok(falls > 0);
});
test('every announced danger can happen in its own world', () => {
    for (const w of WORLDS) for (const seed of [1, 2]) {
        const b = createBattle(sanitizeDesc({ scenario: `world-${w.id}`, seed })), h = b.hazards; if (!h.kinds.length) continue;
        for (const kind of h.kinds) { h.kinds = [kind]; h.pending = []; let marks = 0; for (let r = 1; r <= 12; r++) { b.round = r; h.pending = []; h.plan(); marks += h.pending.length; } assert.ok(marks > 0, `${w.id} ${seed} ${kind} ${STRIKES[kind].name}`); }
    }
});
test('the squad never starts in something harmful and can always reach what it came for', () => {
    for (const [id, seeds] of [['red-tide', [2, 5, 9, 14]], ['splash-kingdom', [36, 7]], ['last-harvest', [9]], ['the-reaching', [3]], ['ember-coast', [4]], ['lantern-canal', [7]]]) for (const seed of seeds) {
        const m = missionFromMap(makeWorld(id, seed)); assert.deepEqual(m.problems, [], `${id} ${seed}`);
        for (const p of m.spawns.player) { const s = m.store.surfaces(p.x, p.y).find(q => Math.abs(q.z - p.z) < 0.1), k = MATERIALS[m.store.parts[s.part].material].key; assert.ok((LIQUIDS[k]?.risk || 0) <= 12, `${id} ${seed}: starts in ${k}`); }
        if (m.objective.item) assert.ok(m.store.surfaces(m.objective.item.x, m.objective.item.y).some(s => Math.abs(s.z - m.objective.item.z) < 0.05), `${id} ${seed}: item in the air`);
    }
});
test('the report after a match copes with people killed by weather, water and falls', () => {
    for (const source of ['lightning', 'acid', 'fall', 'crushed', 'train', 'burning', undefined]) {
        const b = fight(yard()); for (const u of b.unitsOf('enemy')) b.kill(u, source); b.checkOutcome(); const r = battleReport(b, {});
        assert.equal(r.outcome.winner, 'player'); assert.ok(r.timeline.some(e => /down/.test(e.text) && !/undefined/.test(e.text)), String(source));
    }
});
test('fire outdoors can catch, water puts out all of it, black rain keeps it alive longer', () => {
    const b = createBattle(sanitizeDesc({ scenario: 'world-last-harvest', seed: 1 })), s = b.store, props = s.parts.filter(p => p.kind === 'prop' && !p.broken && MATERIALS[p.material].flammable); let lit = 0;
    for (const p of props) if (b.field.ignite(...s.handle(p))) lit++; assert.ok(lit > props.length * 0.9);
    b.field.fires.clear(); const [x, y, z] = s.handle(props[0]); b.field.ignite(x, y, z); b.field.fires.set(`${x + 1},${y},${z}`, 3); b.field.applyArea('hydro', x + 0.5, y + 0.5, z + 0.8, 2.6); assert.equal(b.field.fires.size, 0);
    const last = linger => { b.field.surfaces.clear(); b.field.setSurface(10, 10, 0, 'burning', 3); let n = 0; for (let r = 0; r < 12 && b.field.surfaceAt(10, 10, 0); r++) { b.field.tick(b.rng, { linger: linger && r % 2 === 0 }); n++; } return n; };
    assert.ok(last(true) > last(false));
});
