import { operationMap, operationFor, buildMission, OPERATION_ID } from '../../../shared/session/Scenarios.js';
import { packMission } from '../../../shared/session/MissionSnapshot.js';

self.onmessage = ({ data }) => {
    const { id, desc } = data || {};
    try {
        const started = performance.now();
        const op = { ...operationFor(desc), map: operationMap(desc) };
        const mission = buildMission({ ...desc, scenario: OPERATION_ID, legacy: true });
        self.postMessage({ id, op: { site: op.site, layout: op.layout, design: op.design, map: op.map }, mission: packMission(mission), ms: performance.now() - started });
    } catch (error) {
        self.postMessage({ id, error: String(error?.message || error) });
    }
};
