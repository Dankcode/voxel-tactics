import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { PROPS } from '../../../../shared/build/Catalogue.js';
import { promptOf, THEMES } from '../../paintover/themes.js';
import { OBJECTS, solidFor } from '../../build/Solids.js';
import { PAINTED } from '../../build/Painted.js';

const file = path => new URL(`../../../public${path}`, import.meta.url);

test('every paint-over sheet has four known objects, each on one sheet only', () => {
    const seen = new Set();
    for (const t of THEMES) {
        assert.equal(t.rows.length, 4, t.id); assert.ok(promptOf(t).length < 2400, t.id);
        for (const [kind] of t.rows) { assert.ok(PROPS[kind]?.pieces.length, kind); assert.ok(!seen.has(kind), kind); seen.add(kind); }
    }
});
test('every ready-made and painted object has its file', () => {
    for (const o of Object.values(OBJECTS)) for (const end of ['.glb', '-lite.glb']) assert.ok(existsSync(file(`${o.file}${end}`)), o.file);
    for (const [key, o] of Object.entries(PAINTED)) { assert.ok(PROPS[key.split('|')[1]], key); assert.ok(existsSync(file(`${o.file}.glb`)), key); }
});
test('a prop finds its ready-made object by its pieces', () => {
    assert.equal(solidFor({ pieces: PROPS.dumpster.pieces, at: [0, 0, 0] }).key, '*|dumpster|');
    assert.equal(solidFor({ pieces: PROPS.sofa.pieces, at: [0, 0, 0] }), Object.hasOwn(PAINTED, '*|sofa|') ? solidFor({ pieces: PROPS.sofa.pieces }) : null);
});
