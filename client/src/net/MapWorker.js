import { operationFor, buildMission, isSite, isWorld, OPERATION_ID } from '../../../shared/session/Scenarios.js';
import { packMission } from '../../../shared/session/MissionSnapshot.js';

self.onmessage = ({ data }) => {
    const { id, desc } = data || {};
    try {
        if (isWorld(desc)) { self.postMessage({ id, map: buildMission(desc).map }); return; }
        const started = performance.now(), op = operationFor(desc), mission = isSite(desc) ? null : packMission(buildMission({ ...desc, scenario: OPERATION_ID }));
        self.postMessage({ id, op: { site: op.site, layout: op.layout, design: op.design, map: op.map }, mission, ms: performance.now() - started });
    } catch (error) {
        self.postMessage({ id, error: String(error?.message || error) });
    }
};
