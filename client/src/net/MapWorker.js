// PLAN-17: generated operations are built here, off the main thread, so the menu preview and the loading screen stay
// responsive while a map takes 1–3 s to generate. The result is the same deterministic data the main thread would
// build: { site, layout, design } plus the finished mission in the co-op snapshot format (MissionSnapshot).
import { operationFor, buildMission, OPERATION_ID } from '../../../shared/session/Scenarios.js';
import { packMission } from '../../../shared/session/MissionSnapshot.js';

self.onmessage = ({ data }) => {
    const { id, desc } = data || {};
    try {
        const started = performance.now();
        const op = operationFor(desc);
        const mission = buildMission({ ...desc, scenario: OPERATION_ID });
        self.postMessage({ id, op: { site: op.site, layout: op.layout, design: op.design }, mission: packMission(mission), ms: performance.now() - started });
    } catch (error) {
        self.postMessage({ id, error: String(error?.message || error) });
    }
};
