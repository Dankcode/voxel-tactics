import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, sanitizeDesc } from './Scenarios.js';
import { sanitizeTest, TEST_LIMITS, TEST_PRESETS } from './TestGround.js';
import { battleReport, reportText } from './BattleReport.js';
import { runAiSide } from '../battle/Ai.js';
import { reachable, nodeKey } from '../world/PathSearch.js';
import { AGENT_PROFILES } from '../world/TraversalRules.js';
import { MAT } from '../voxel/Materials.js';
import { displayName } from '../content/units.js';

test('test ground settings are validated and normalised', () => {
    assert.equal(sanitizeTest(undefined), null);
    const t = sanitizeTest({ enemies: [{ type: 'brute', count: 2 }, { type: 'cultist', count: 1 }, { type: 'brute', count: 1 }], podSize: 9, rounds: 2, timeOfDay: 'noon' });
    assert.deepEqual(t.enemies, [{ type: 'cultist', count: 1 }, { type: 'brute', count: 3 }], 'merged and in content order');
    assert.equal(t.podSize, 4); assert.equal(t.rounds, TEST_LIMITS.rounds[0]); assert.equal(t.timeOfDay, null); assert.equal(t.objective, 'map');
    for (const bad of [{ enemies: [{ type: 'alien', count: 1 }] }, { enemies: [{ type: 'cultist', count: 13 }] }, { enemies: [{ type: 'cultist', count: 0 }] },
        { enemies: Array.from({ length: 3 }, (_, i) => ({ type: ['cultist', 'archer', 'brute'][i], count: 9 })) }, { enemies: 'lots' }, 'x'])
        assert.throws(() => sanitizeTest(bad), /enemy|roster|hostiles|settings/i);
    assert.throws(() => sanitizeDesc({ scenario: 'proving-grounds', test: { enemies: [{ type: 'cultist', count: 30 }] } }), /0–12/);
});

test('custom rosters are placed deterministically, reachable, spread into pods and away from the squad', () => {
    for (const scenario of ['proving-grounds', 'signal-house']) {
        const desc = sanitizeDesc({ scenario, seed: 3, test: { enemies: [{ type: 'cultist', count: 5 }, { type: 'brute', count: 3 }, { type: 'archer', count: 2 }], podSize: 3, alerted: true, objective: 'eliminate', rounds: 15, timeOfDay: 'night' } });
        const b = createBattle(desc), again = createBattle(structuredClone(desc));
        assert.equal(b.hash(), again.hash(), `${scenario}: same setup, same battle`);
        const enemies = b.units.filter(u => u.side === 'enemy'), squad = b.units.filter(u => u.side === 'player');
        assert.equal(enemies.length, 10);
        assert.deepEqual(Object.fromEntries(['cultist', 'brute', 'archer'].map(t => [t, enemies.filter(e => e.type === t).length])), { cultist: 5, brute: 3, archer: 2 });
        assert.equal(new Set(enemies.map(e => e.group)).size, 4, 'ceil(10 / 3) pods');
        assert.equal(new Set(enemies.map(e => `${e.x},${e.y},${e.z}`)).size, 10, 'no shared cells');
        const reach = reachable(b.store, squad[0], Infinity, AGENT_PROFILES.player);
        for (const e of enemies) {
            assert.ok(reach.costs.has(nodeKey(e)), `${scenario}: ${e.id} reachable`);
            assert.ok(Math.min(...squad.map(p => Math.hypot(p.x - e.x, p.y - e.y))) >= TEST_LIMITS.minSpawnDistance);
            assert.ok(![MAT.door, MAT.door_open, MAT.ladder].includes(b.store.get(e.x, e.y, e.z + 1)));
            assert.equal(e.alerted, true);
        }
        assert.equal(b.objective.kind, 'eliminate'); assert.equal(b.objective.turns, 15); assert.equal(b.mission.meta.timeOfDay, 'night');
        assert.notEqual(createBattle(sanitizeDesc({ ...desc, seed: 4 })).hash(), b.hash());
    }
});

test('test settings preserve map hostiles and supply the squad arsenal; normal missions keep their loadouts', () => {
    const plain = createBattle(sanitizeDesc({ scenario: 'cedar-close', seed: 2 }));
    const alerted = createBattle(sanitizeDesc({ scenario: 'cedar-close', seed: 2, test: { alerted: true } }));
    const pos = b => b.units.filter(u => u.side === 'enemy').map(u => `${u.type}@${u.x},${u.y},${u.z}`);
    assert.deepEqual(pos(alerted), pos(plain));
    assert.ok(alerted.units.filter(u => u.side === 'enemy').every(u => u.alerted));
    const testGround = createBattle(sanitizeDesc({ scenario: 'cedar-close', seed: 2, test: {} }));
    assert.deepEqual(pos(testGround), pos(plain));
    assert.equal(testGround.store.hash(), plain.store.hash());
    assert.ok(testGround.unit('p0').weapons.length > plain.unit('p0').weapons.length);
    assert.ok(testGround.unit('p0').items.frost_flask > 0);
});

test('the after-action report adds up and survives a JSON round trip', () => {
    const desc = sanitizeDesc({ scenario: 'proving-grounds', seed: 5, test: { enemies: [{ type: 'cultist', count: 3 }, { type: 'pyromancer', count: 1 }], alerted: true, objective: 'eliminate', rounds: 12 } });
    const b = createBattle(desc);
    while (!b.outcome && b.round <= 14) { runAiSide(b, 'player'); if (!b.outcome) runAiSide(b, 'enemy'); }
    const r = battleReport(b, desc, { at: 'test' });
    assert.ok(b.outcome); assert.equal(r.outcome.winner, b.outcome.winner); assert.equal(r.outcome.rounds, b.outcome.round);
    assert.equal(r.squad.length, 4); assert.equal(r.hostiles.length, 4);
    assert.deepEqual(r.enemyTypes.map(t => [t.type, t.count]), [['cultist', 3], ['pyromancer', 1]]);
    const sum = (list, k) => list.reduce((n, s) => n + s[k], 0);

    assert.equal(sum(r.hostiles, 'damageTaken'), sum(r.squad, 'damageDealt') + sum(r.hostiles, 'friendlyDamage') + sum(r.hostiles, 'environmentDamage'));
    assert.equal(sum(r.squad, 'damageTaken'), sum(r.hostiles, 'damageDealt') + sum(r.squad, 'friendlyDamage') + sum(r.squad, 'environmentDamage'));
    assert.equal(sum(r.squad, 'kills'), r.hostiles.filter(h => r.squad.some(s => s.id === h.killedBy)).length);
    assert.equal(r.totals.player.shots, sum(r.squad, 'shots'));
    for (const s of r.squad) assert.ok(s.shotsHit <= s.shots && s.hp <= s.maxHp);
    assert.equal(r.scenario.test.objective, 'eliminate');
    assert.deepEqual(JSON.parse(JSON.stringify(r)), r);
    const text = reportText(r);
    assert.match(text, /TEST GROUND/); assert.match(text, /Soldiers:/); assert.match(text, /Gunman ×3/);
});

test('classic rules are the default; intel co-op rules are opt-in and labelled in the report', () => {
    assert.equal(displayName('vanguard'), 'Assault'); assert.equal(displayName('archer'), 'Lookout');
    assert.equal(displayName('vanguard', true), 'Faultfinder'); assert.equal(displayName('archer', true), 'Drone Hunter');
    const classic = createBattle(sanitizeDesc({ scenario: 'proving-grounds', seed: 2 }));
    assert.equal(classic.intelMode, false); assert.equal(classic.asyncCoop, false);
    const intel = createBattle(sanitizeDesc({ scenario: 'proving-grounds', seed: 2, intel: true, asyncCoop: true, support: 'orbital_laser', test: { enemies: [{ type: 'archer', count: 2 }] } }));
    assert.equal(intel.intelMode, true);
    const r = battleReport(intel, sanitizeDesc({ scenario: 'proving-grounds', seed: 2, intel: true, asyncCoop: true, support: 'orbital_laser' }));
    assert.equal(r.scenario.rules, 'intel'); assert.equal(r.scenario.intel.support, 'orbital_laser');
    assert.equal(r.hostiles[0].typeName, 'Drone Hunter'); assert.equal(r.squad[0].typeName, 'Faultfinder');
    assert.equal(battleReport(classic, { scenario: 'proving-grounds', seed: 2 }).squad[0].typeName, 'Assault');
});

test('rival factions are placed in groups of their own, and the test rules reach the battle', () => {
    const b = createBattle(sanitizeDesc({ scenario: 'world-motor-lodge', seed: 6, squad: ['vanguard'], kits: [{ jewels: { throw: ['cluster_stone'] } }], test: { enemies: Object.entries(TEST_PRESETS.three_way.enemies).map(([type, count]) => ({ type, count })), podSize: 3, arsenal: false, god: true, weather: 'fog', rubble: 90 } }));
    const pods = new Map(); for (const e of b.unitsOf('enemy')) pods.set(e.group, new Set([...(pods.get(e.group) || []), e.band]));
    assert.equal(b.bands.length, 3); assert.ok([...pods.values()].every(s => s.size === 1));
    const p = b.unit('p0'); assert.equal(b.ruin, 120); assert.equal(b.hazards.weatherId, 'fog'); assert.deepEqual(p.kit.jewels.throw, ['cluster_stone']); assert.ok(p.weapons.length <= 3);
    b.dealDamage(p, 'torso', 50, { pierce: 99 }); assert.equal(p.hp, p.maxHp);
});
