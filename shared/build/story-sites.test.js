import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSite } from './SiteRecipes.js';
import { makeWorld } from './Worlds.js';
import { reviewMap } from './Mission.js';
import { STORY_SITES, STORY_TEXT } from './StorySites.js';
import { STORY_IDS } from './StoryBase.js';
import { runAiSide } from '../battle/Ai.js';
import { createBattle, sanitizeDesc } from '../session/Scenarios.js';

const ids = Object.keys(STORY_SITES), make = (id, seed) => (id === 'mall' ? makeWorld('departed-store', seed) : makeSite(STORY_IDS[id], seed));
test('every rebuilt map can be walked end to end on many seeds and tells its story', () => {
    for (const id of [...ids, 'mall']) for (let seed = 1; seed <= 8; seed++) {
        const map = make(id, seed), { notes, stats } = reviewMap(map, { seed });
        assert.deepEqual(notes.filter(n => n.level === 'error').map(n => n.text), [], `${id} ${seed}`); assert.ok(stats.enemies >= 5, id);
        if (id !== 'mall') assert.equal(map.text, STORY_TEXT[id]);
    }
});
test('the thing the story is about is always there', () => {
    const inside = (map, name) => map.buildings.find(b => b.name === name);
    for (let seed = 1; seed <= 8; seed++) {
        for (const id of ['suburb', 'industrial']) assert.ok(make(id, seed).props.some(p => p.kind === 'crystal' && p.scale >= 1), `${id} ${seed} has its rift`);
        assert.equal(inside(make('downtown', seed), 'Registry office').levels.length, 3); assert.ok(inside(make('industrial', seed), 'Freight hall').decks.length);
        assert.ok(inside(make('lab_descent', seed), 'Descent laboratory').props.some(p => p.kind === 'rift_core')); assert.ok(inside(make('metro_line', seed), 'Central station').props.filter(p => p.kind === 'bed').length === 6);
    }
});
test('a battle between two computer sides ends on every rebuilt map', () => {
    const fight = (id, seed) => { const b = createBattle(sanitizeDesc(id === 'mall' ? { scenario: 'world-departed-store', seed } : { scenario: 'operation', seed, operation: { plot: STORY_IDS[id] } })); while (!b.outcome && b.round <= 30) for (const s of ['player', 'enemy']) if (!b.outcome) runAiSide(b, s, {}); return !!b.outcome; };
    for (const id of [...ids, 'mall']) assert.ok([2, 3, 4].some(seed => fight(id, seed)), id);
});
