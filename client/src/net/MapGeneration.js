import { operationFor, hasOperation, primeOperation, isWorld, hasWorld, primeWorld, OPERATION_ID } from '../../../shared/session/Scenarios.js';
import { unpackMission } from '../../../shared/session/MissionSnapshot.js';

let worker = null, nextId = 1, broken = false;
const pending = new Map();
const inflight = new Map();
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

export function ensureMap(desc) {
    if (!isWorld(desc)) return ensureOperation(desc);
    if (hasWorld(desc)) return Promise.resolve();
    const key = JSON.stringify([desc.scenario, desc.district || {}, desc.seed ?? 1]); if (inflight.has(key)) return inflight.get(key);
    const job = viaWorker(desc).then(({ map }) => { primeWorld(desc, map); }).catch(() => {}).finally(() => inflight.delete(key));
    inflight.set(key, job); return job;
}
export function ensureOperation(desc) {
    desc = { ...desc, scenario: OPERATION_ID };
    if (hasOperation(desc)) return Promise.resolve(operationFor(desc));
    const key = keyOf(desc);
    if (inflight.has(key)) return inflight.get(key);
    const job = viaWorker(desc)
        .then(({ op, mission, ms }) => {
            primeOperation(desc, op, mission && unpackMission(mission));
            globalThis.__vtMapgen = { ms: Math.round(ms), where: 'worker' };
            return operationFor(desc);
        })
        .catch(() => operationFor(desc))
        .finally(() => inflight.delete(key));
    inflight.set(key, job);
    return job;
}

export function prefetchOperation(desc) { ensureMap(desc).catch(() => {}); }
