import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyMap } from './Edit.js';
import { FORMS } from './Forms.js';
import { DEFAULTS, FRAMES } from './FrameKinds.js';
import { missionFromMap } from './Mission.js';
import { SKIRMISH_IDS } from '../mapgen/PlotCatalogue.js';
import { makeSite } from './SiteRecipes.js';
import { makeWorld, WORLDS } from './Worlds.js';

const ids = [...SKIRMISH_IDS.map(p => `site-${p}`), ...WORLDS.map(w => w.id)], make = (id, seed = 1) => (id.startsWith('site-') ? makeSite(id.slice(5), seed) : makeWorld(id, seed)), few = ids.filter((_, i) => process.env.ALL_MAPS || i % 6 === 0);

test('every size, side and filling in the table is one the game can draw', () => {
    for (const [id, f] of Object.entries(FORMS)) { assert.ok(ids.includes(id), id); assert.equal(f.sides.length, 4, id); for (const k of [...f.sides, ...(f.kinds || [])]) assert.ok(FRAMES[k], `${id}: ${k}`); for (const k of f.kinds || []) assert.ok(FRAMES[k].bite, `${id}: ${k}`); assert.ok(f.share > 0.6 && f.share <= 1, id); }
    for (const list of Object.values(DEFAULTS)) for (const k of list) assert.ok(FRAMES[k]);
});

test('maps come in many sizes and hardly any two look out on the same four sides', () => {
    const forms = Object.values(FORMS).filter(f => f.size[0]), sizes = new Set(forms.map(f => f.size.join('x'))), views = new Set(Object.values(FORMS).map(f => f.sides.join()));
    assert.ok(sizes.size > forms.length * 0.8, `${sizes.size} of ${forms.length}`); assert.ok(views.size > Object.keys(FORMS).length * 0.85, `${views.size}`);
});

test('what is cut out of a map cannot be walked on, and everything else stays joined', () => {
    for (const id of few) {
        const map = make(id), bites = map.frame?.bites || []; if (!bites.length) continue; const m = missionFromMap(map, { seed: 1 }), s = m.store;
        for (const b of bites) for (let y = Math.ceil(b.y) + 1; y < b.y + b.d - 1; y += 2) for (let x = Math.ceil(b.x) + 1; x < b.x + b.w - 1; x += 2) assert.ok(!s.surfaces(x, y).some(q => s.parts[q.part].kind === 'ground' && s.parts[q.part].ref !== 'ground/under' && !s.parts[q.part].building), `${id}: ground at ${x},${y} inside a ${b.kind}`);
        assert.deepEqual(m.problems, [], id); assert.ok(m.spawns.enemy.length >= 5, id);
    }
});

test('a thicket or a stack of containers hides whoever is behind it; a pond does not', () => {
    const seen = kind => { const m = missionFromMap(emptyMap({ width: 40, depth: 24, voids: [{ id: 'v', shape: 'box', x: 14, y: 6, w: 12, d: 12 }], frame: { bites: [{ x: 14, y: 6, w: 12, d: 12, kind }] }, spawns: { player: [[4, 12]], enemy: [] } })); return m.store.parts.some(p => p.colossal && p.solids.some(s => s.z1 - m.store.build.base > 1.5)); };
    for (const k of ['grove', 'stock', 'bluff']) assert.ok(seen(k), k); for (const k of ['pond', 'pit', 'bed']) assert.ok(!seen(k), k);
});
