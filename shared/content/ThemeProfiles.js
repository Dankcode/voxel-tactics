// PLAN-17 theme profiles: the one place where a map design (plot family, PlotCatalogue.js) picks its presentation
// and dressing hooks. Shared so the generator (placement) and the client (sound, light) read the same table.
//
//   ambience    soundscape id in client/src/audio/Ambience.js (AMBIENCES)
//   weather     null | 'rain' | 'snow' | 'storm' — ambience layer now; a hook for weather visuals later
//   lighting    per time of day, fields merged over the Scene LIGHTING preset of that name, e.g.
//               { night: { fog: 0x0b1420, fogNear: 30 }, '*': { exposure: 1.1 } }  ('*' applies to every time)
//   lightMode   default practical-light mode for the map: 'normal' | 'flicker' | 'alarm' | 'blackout' (LanternLights)
//   placement   ids of rules in shared/mapgen/placement/PlacementRules.js run for this theme on generated maps.
//               Empty by default, so existing maps stay byte-identical; add an id to switch a rule on.
//
// Every field is optional. Real places and fixed arenas have no plot family: the theme name (meta.theme) is matched.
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
    hillside_avenue: { ambience: 'suburban' }
};
/** meta.theme names (places, arenas, districts) → a family whose profile fits. */
const THEME_ALIASES = { Suburbs: 'suburb', 'Strip centre': 'suburb', Roadside: 'suburb', Landmark: 'old_quarter', Waterfront: 'harbor', Desert: 'arid_compound' };

/** The profile for a plot family id (or, failing that, a meta.theme name). Always returns a complete profile. */
export function themeProfile(family, themeName = null) {
    let id = family && PROFILES[family] ? family : null;
    if (!id && themeName) {
        id = THEME_ALIASES[themeName]
            || Object.keys(PLOT_FAMILIES).find(k => PLOT_FAMILIES[k].theme === themeName || PLOT_FAMILIES[k].name === themeName)
            || null;
    }
    return { ...DEFAULT_PROFILE, ...(id ? PROFILES[id] : {}), id };
}

/** Lighting overrides for a profile at a time of day ('*' first, then the named time). */
export function themeLighting(profile, timeOfDay) {
    const l = profile?.lighting || {};
    return { ...(l['*'] || {}), ...(l[timeOfDay] || {}) };
}

/** Add or extend a profile (a new map design, a mod, a test). Fields merge over the existing entry. */
export function registerThemeProfile(family, profile) {
    PROFILES[family] = { ...(PROFILES[family] || {}), ...profile };
    return themeProfile(family);
}
