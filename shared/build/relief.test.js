import test from 'node:test';
import assert from 'node:assert/strict';
import { searchOf } from './Mission.js';
import { missionFromMap } from './Mission.js';
import { SKIRMISH_IDS } from '../mapgen/PlotCatalogue.js';
import { makeSite } from './SiteRecipes.js';
import { makeWorld, WORLDS } from './Worlds.js';

const all = [...SKIRMISH_IDS.map(p => [p, makeSite]), ...WORLDS.map(w => [w.id, makeWorld])], few = all.filter((_, i) => process.env.ALL_MAPS || i % 7 === 2), tiersOf = m => m.ground.filter(g => /^tier\d+$/.test(g.id));

test('ground that was raised or sunk can be walked onto, holds its buildings and keeps the enemy and the goal in reach', () => {
    let seen = 0; for (const [id, make] of few) {
        const map = make(id, 1), tiers = tiersOf(map); if (!tiers.length) continue; const m = missionFromMap(map, { seed: 1 }), s = m.store, walk = searchOf(s, m.spawns.player[0]).nodes, base = s.build.base; assert.deepEqual(m.problems, [], id);
        for (const t of tiers) { let on = 0; for (const n of walk.values()) if (n.x > t.x && n.y > t.y && n.x < t.x + t.w - 1 && n.y < t.y + t.d - 1 && Math.abs(n.z + 1 - base - t.h) < 0.4) on++; assert.ok(on > 8, `${id}: ${t.id} at ${t.h} is out of reach`); seen++; }
    }
    assert.ok(seen > 12, `${seen}`);
});

test('most outdoor maps that were flat now have ground on several heights, and never higher than two floors', () => {
    const maps = few.map(([id, make]) => make(id, 2)).filter(m => !['dark', 'roofs'].includes(m.outside)), tall = maps.filter(m => new Set(m.ground.map(g => Math.round((g.h ?? 0.12) / 1.6))).size > 1); assert.ok(tall.length >= maps.length * 0.8, `${tall.length} of ${maps.length}`);
    for (const m of maps) for (const t of tiersOf(m)) { assert.ok(t.h <= 6.7 && t.h >= -3.4, `${m.id} ${t.h}`); assert.ok(t.w >= 7 && t.d >= 7); }
});
