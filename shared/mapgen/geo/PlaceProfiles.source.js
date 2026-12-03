import { derivePlaceProfile, themeProfile } from './PlaceProfile.js';

export const THEME_FAMILY = Object.freeze({ Downtown: 'downtown', Landmark: 'downtown', 'Strip centre': 'suburb', Suburbs: 'suburb', Industrial: 'industrial' });

export function bakedProfiles(maps) {
    const byFamily = {};
    for (const g of maps) {
        const fam = THEME_FAMILY[g.theme]; if (!fam) continue;
        (byFamily[fam] ||= []).push(derivePlaceProfile(g.layers, { id: g.id }));
    }
    return Object.fromEntries(Object.entries(byFamily).sort(([a], [b]) => (a < b ? -1 : 1)).map(([f, list]) => [f, themeProfile(list)]));
}
