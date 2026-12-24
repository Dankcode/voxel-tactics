import test from 'node:test';
import assert from 'node:assert/strict';
import { generateOperation, operationOptions } from '../mapgen/Generator.js';
import { packMission } from './MissionSnapshot.js';
import { OPERATION_ID, hasOperation, createBattle, cloneMission } from './Scenarios.js';

class FakeWorker {
    static made = 0; static fail = false;
    constructor(url, opts) { FakeWorker.made++; assert.equal(opts.type, 'module'); assert.match(String(url), /MapWorker\.js$/); }
    postMessage({ id, desc }) {
        setImmediate(() => {
            if (FakeWorker.fail) return this.onmessage({ data: { id, error: 'boom' } });

            const { site, layout, design, mission } = generateOperation({ ...operationOptions(desc.operation), seed: desc.seed ?? 1 });
            this.onmessage({ data: { id, op: structuredClone({ site, layout, design }), mission: structuredClone(packMission(mission)), ms: 1 } });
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
        assert.ok(op.layout && op.design && op.site);
        assert.equal(FakeWorker.made, 1);
        assert.equal(hasOperation(desc), true);
        assert.equal(globalThis.__vtMapgen.where, 'worker');
        const direct = generateOperation({ ...operationOptions(desc.operation), seed: 11 }).mission;
        assert.equal(createBattle({ ...desc, legacy: true }).hash(), createBattle(desc, cloneMission(direct)).hash(), 'same battle as a main-thread build');
        const { planToMap } = await import('../build/FromPlan.js'), { operationMap } = await import('./Scenarios.js');
        assert.deepEqual(operationMap(desc), planToMap(cloneMission(direct), { family: 'industrial', id: 'site-industrial', name: operationMap(desc).name }), 'the plan survives the trip and gives the same site');
        FakeWorker.fail = true;
        const desc2 = { ...desc, seed: 12 };
        const op2 = await ensureOperation(desc2);
        assert.ok(op2.layout, 'worker error falls back to the main thread');
        assert.equal(hasOperation(desc2), true);
    } finally { delete globalThis.Worker; delete globalThis.__vtMapgen; }
});
