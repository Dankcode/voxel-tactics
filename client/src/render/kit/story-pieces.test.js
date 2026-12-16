import test from 'node:test';
import assert from 'node:assert/strict';
import { MODERN_PIECES } from './ModernPieces.js';
import { OCCUPANT_DECO, GRIME_BY_GROUND } from '../../../../shared/mapgen/StoryDressing.js';

test('every story and grime decor kind has a kit piece that builds', () => {
    const kinds = new Set([...Object.values(OCCUPANT_DECO).flat(), ...Object.values(GRIME_BY_GROUND).flat()]);
    for (const kind of kinds) {
        assert.ok(MODERN_PIECES[kind], `${kind} piece`);
        const parts = MODERN_PIECES[kind].build();
        assert.ok(parts.length && parts.every(p => p.slot && p.geometry), `${kind} builds`);
    }
});

test('wall-hugging story pieces sit behind the cell centre so they press against the facade', () => {
    for (const kind of ['trash_bags', 'pallet_stack', 'pipe_run', 'graffiti']) {
        for (const p of MODERN_PIECES[kind].build()) {
            p.geometry.computeBoundingBox();
            assert.ok(p.geometry.boundingBox.min.z < -0.3, `${kind} reaches back to the wall`);
        }
    }
});
