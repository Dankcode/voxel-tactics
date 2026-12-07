import { generateOperation } from '../mapgen/Generator.js';

export const SKYSCRAPER_ROOFTOP_ID = 'skyscraper-rooftop';

export function buildSkyscraperRooftop({ seed = 1 } = {}) {
    const { mission } = generateOperation({
        plot: 'skyscraper_rooftop',
        seed,
        objective: 'hold',
        timeOfDay: 'dusk'
    });
    mission.id = SKYSCRAPER_ROOFTOP_ID;
    mission.name = 'Skyscraper Rooftop';
    mission.meta = { ...mission.meta, kind: SKYSCRAPER_ROOFTOP_ID, theme: 'Highrise' };
    return mission;
}
