// PLAN-17: generate operations in a Web Worker (MapWorker.js) and prime the shared caches with the result, so
// operationFor / createBattle on the main thread return at once. Falls back to generating on the main thread when
// workers are unavailable (Node tests, old browsers) or the worker fails, so behaviour never depends on it.
import { operationFor, hasOperation, primeOperation, OPERATION_ID } from '../../../shared/session/Scenarios.js';
import { unpackMission } from '../../../shared/session/MissionSnapshot.js';

let worker = null, nextId = 1, broken = false;
const pending = new Map();     // request id → { resolve, reject }
const inflight = new Map();    // operation key → promise
const keyOf = desc => JSON.stringify({ op: desc.operation || {}, seed: desc.seed ?? 1 });

function spawn() {
    if (worker || broken || typeof Worker === 'undefined') return worker;
    try {
        worker = new Worker(new URL('./MapWorker.js', import.meta.url), { type: 'module' });
        worker.onmessage = ({ data }) => {
            const p = pending.get(data.id); if (!p) return;
            pending.delete(data.id);
            data.error ? p.reject(Error(data.error)) : p.resolve(data);
        };
        worker.onerror = event => {
            // A worker that cannot even load (bundling, CSP) is retired; the requests fall back to the main thread.
            event.preventDefault?.();
            broken = true; worker?.terminate(); worker = null;
            for (const p of pending.values()) p.reject(Error(event.message || 'map worker failed'));
            pending.clear();
        };
    } catch { broken = true; worker = null; }
    return worker;
}

const viaWorker = desc => new Promise((resolve, reject) => {
    const w = spawn();
    if (!w) return reject(Error('no worker'));
    const id = nextId++;
    pending.set(id, { resolve, reject });
    w.postMessage({ id, desc });
});

/** Make sure the operation for `desc` is generated and cached; resolves with { site, layout, design }. */
export function ensureOperation(desc) {
    desc = { ...desc, scenario: OPERATION_ID };
    if (hasOperation(desc)) return Promise.resolve(operationFor(desc));
    const key = keyOf(desc);
    if (inflight.has(key)) return inflight.get(key);
    const job = viaWorker(desc)
        .then(({ op, mission, ms }) => {
            primeOperation(desc, op, unpackMission(mission));
            globalThis.__vtMapgen = { ms: Math.round(ms), where: 'worker' };
            return operationFor(desc);
        })
        .catch(() => operationFor(desc))   // same deterministic result, just on the main thread
        .finally(() => inflight.delete(key));
    inflight.set(key, job);
    return job;
}

/** Warm the cache for a likely next map without waiting (menu hover, campaign next op). */
export function prefetchOperation(desc) { ensureOperation(desc).catch(() => {}); }
