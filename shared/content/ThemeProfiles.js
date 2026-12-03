import { PLOT_FAMILIES } from '../mapgen/PlotCatalogue.js';

const DEFAULT_PROFILE = Object.freeze({ ambience: 'urban', weather: null, lighting: {}, lightMode: 'normal', placement: [] });

const PROFILES = {
    downtown: { ambience: 'urban' },
    industrial: { ambience: 'industrial' },
    suburb: { ambience: 'suburban' },
    harbor: { ambience: 'waterfront' },
    winter_outpost: { ambience: 'alpine', weather: 'snow' },
    old_quarter: { ambience: 'historic' },
    highrise_corridors: { ambience: 'highrise' },
    highrise_plaza: { ambience: 'highrise' },
    highway_overpass: { ambience: 'highway' },
    highway_viaduct: { ambience: 'highway' },
    metro_line: { ambience: 'metro' },
    arid_compound: { ambience: 'desert' },
    canal_district: { ambience: 'canal' },
    hillside_avenue: { ambience: 'suburban' },
    sewer_works: { ambience: 'canal' },
    tunnel_pass: { ambience: 'highway' }
};

const THEME_ALIASES = { Suburbs: 'suburb', 'Strip centre': 'suburb', Roadside: 'suburb', Landmark: 'old_quarter', Waterfront: 'harbor', Desert: 'arid_compound' };

export function themeProfile(family, themeName = null) {
    let id = family && PROFILES[family] ? family : null;
    if (!id && themeName) {
        id = THEME_ALIASES[themeName]
            || Object.keys(PLOT_FAMILIES).find(k => PLOT_FAMILIES[k].theme === themeName || PLOT_FAMILIES[k].name === themeName)
            || null;
    }
    return { ...DEFAULT_PROFILE, ...(id ? PROFILES[id] : {}), id };
}

export function themeLighting(profile, timeOfDay) {
    const l = profile?.lighting || {};
    return { ...(l['*'] || {}), ...(l[timeOfDay] || {}) };
}

export function registerThemeProfile(family, profile) {
    PROFILES[family] = { ...(PROFILES[family] || {}), ...profile };
    return themeProfile(family);
}
