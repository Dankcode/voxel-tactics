import { PLOT_FAMILIES } from '../mapgen/PlotCatalogue.js';

const DEFAULT_PROFILE = Object.freeze({ ambience: 'urban', weather: null, lighting: {}, lightMode: 'normal', placement: [] });

const PROFILES = {
    downtown: { ambience: 'urban' },
    industrial: { ambience: 'industrial' },
    suburb: { ambience: 'suburban' },
    harbor: { ambience: 'waterfront' },
    old_quarter: { ambience: 'historic' },
    highway_overpass: { ambience: 'highway' },
    highway_viaduct: { ambience: 'highway' },
    metro_line: { ambience: 'metro' },
    canal_district: { ambience: 'canal' },
    hillside_avenue: { ambience: 'suburban' },
    sewer_works: { ambience: 'canal' },
    lab_descent: { ambience: 'metro' },
    retail_strip: { ambience: 'suburban' },
    construction_zone: { ambience: 'industrial' },
    campus: { ambience: 'historic' },
    rail_yard: { ambience: 'industrial' },
    medical_district: { ambience: 'urban' },
    military_outpost: { ambience: 'industrial' },
    cartel_compound: { ambience: 'suburban' },
    border_crossing: { ambience: 'highway' },
    mountain_village: { ambience: 'suburban' },
    airfield: { ambience: 'industrial' },
    embassy: { ambience: 'urban' },
    tunnel_pass: { ambience: 'highway' },
    prison_complex: { ambience: 'industrial' },
    skyscraper_rooftop: { ambience: 'urban' }
};

const THEME_ALIASES = { Suburbs: 'suburb', 'Strip centre': 'suburb', Roadside: 'suburb', Landmark: 'old_quarter', Waterfront: 'harbor', Desert: 'industrial', Highrise: 'downtown' };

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
