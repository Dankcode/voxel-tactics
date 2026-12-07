import { generateOperation } from '../mapgen/Generator.js';

export const PRISON_BLOCK_ID = 'prison-block';

export function buildPrisonBlock({ seed = 1 } = {}) {
    const { mission } = generateOperation({
        plot: 'prison_complex',
        seed,
        objective: 'eliminate',
        timeOfDay: 'noir'
    });
    mission.id = PRISON_BLOCK_ID;
    mission.name = 'Black-Site Prison';
    mission.meta = { ...mission.meta, kind: PRISON_BLOCK_ID, theme: 'Prison' };
    return mission;
}
