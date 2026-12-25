import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSite } from '../build/SiteRecipes.js';
import { OPERATION_ID, hasOperation, createBattle, buildMission } from './Scenarios.js';

class FakeWorker {
    static made = 0; static fail = false;
    constructor(url, opts) { FakeWorker.made++; assert.equal(opts.type, 'module'); assert.match(String(url), /MapWorker\.js$/); }
    postMessage({ id, desc }) {
        setImmediate(() => {
            if (FakeWorker.fail) return this.onmessage({ data: { id, error: 'boom' } });

            this.onmessage({ data: { id, op: structuredClone({ map: makeSite('industrial', desc.seed) }), mission: null, ms: 1 } });
        });
    }
    terminate() {}
}

test('ensureOperation primes the caches from the worker and the battle matches a direct build', async () => {
    globalThis.Worker = FakeWorker;
    try {
        const { ensureOperation } = await import('../../client/src/net/MapGeneration.js');
        const desc = { scenario: OPERATION_ID, seed: 11, squad: 'standard', operation: { plot: 'industrial' } };
        assert.equal(hasOperation(desc), false);
        const [a, b] = [ensureOperation(desc), ensureOperation(desc)];
        assert.equal(a, b, 'concurrent requests share one job');
        const op = await a;
        assert.equal(op.map.plot, 'industrial');
        assert.equal(FakeWorker.made, 1);
        assert.equal(hasOperation(desc), true);
        assert.equal(globalThis.__vtMapgen.where, 'worker');
        assert.deepEqual(op.map, makeSite('industrial', 11), 'the site survives the trip');
        assert.equal(createBattle(desc).hash(), createBattle(desc, buildMission(desc)).hash());
        FakeWorker.fail = true;
        const desc2 = { ...desc, seed: 12 };
        const op2 = await ensureOperation(desc2);
        assert.ok(op2.map, 'worker error falls back to the main thread');
        assert.equal(hasOperation(desc2), true);
    } finally { delete globalThis.Worker; delete globalThis.__vtMapgen; }
});
