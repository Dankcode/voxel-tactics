// PLAN-17 placement rules: declarative recipes for scattering decor with intent instead of at random. A rule only
// runs where a theme profile lists it (shared/content/ThemeProfiles.js `placement`), so adding rules here changes no
// map until a theme switches them on.
//
//   kinds      decor kinds with weights: [['hydrant', 1], ['mailbox', 2]] (kit pieces with group 'decor')
//   where      'sidewalk'     paved, non-road cells beside a road
//              'open_ground'  outdoor ground away from roads and building fronts (yards, lots, plazas)
//              'wall_outside' ground cells hugging a building's outside wall; yaw faces away from the wall
//              'roof'         the walkable top of a building (yaw random)
//              'road_edge'    carriageway cells along the kerb (drains, puddles, litter)
//   method     'poisson' | 'noise' | 'along' | 'cluster' (Placement.js)
//   spacing    min distance between two placements of the rule (poisson / cluster seeds), step for 'along'
//   density    cap as a share of the candidate cells; `max` is a hard cap
//   clearance  min distance to any decor already on the map (street lights, signs, other rules)
//   noise      { scale, threshold } for 'noise';  cluster { size: [lo, hi], radius } for 'cluster'
//   yaw        number | 'random' | omitted (use the candidate's facing)
//   layer      'decor' — visual only, never touches voxels or cover, so tactical gates are unaffected. Cover-giving
//              placement belongs in the parcel mixes (district/MixCatalogue.js), which re-run the gates.
export const PLACEMENT_RULES = {
    sidewalk_furniture: { kinds: [['hydrant', 2], ['mailbox', 1], ['bollard', 2]], where: 'sidewalk', method: 'poisson', spacing: 7, density: 0.05, max: 10, clearance: 1.5, layer: 'decor' },
    kerb_drains: { kinds: [['drain', 1]], where: 'road_edge', method: 'along', spacing: 11, minRun: 8, max: 8, clearance: 1, yaw: 0, layer: 'decor' },
    litter: { kinds: [['papers', 3], ['debris', 1]], where: 'open_ground', method: 'cluster', spacing: 8, cluster: { size: [2, 4], radius: 1.5 }, density: 0.03, max: 14, clearance: 1, yaw: 'random', layer: 'decor' },
    yard_greenery: { kinds: [['shrub', 3], ['flowers', 2], ['plant_tall', 1]], where: 'open_ground', method: 'noise', noise: { scale: 7, threshold: 0.68 }, spacing: 2, density: 0.06, max: 16, clearance: 1.2, yaw: 'random', layer: 'decor' },
    wall_vents: { kinds: [['wall_vent', 1]], where: 'wall_outside', method: 'poisson', spacing: 6, density: 0.04, max: 8, clearance: 1.5, layer: 'decor' },
    roof_clutter: { kinds: [['rooftop_vent', 1]], where: 'roof', method: 'poisson', spacing: 4, density: 0.05, max: 10, clearance: 1.2, yaw: 'random', layer: 'decor' },
    cafe_spill: { kinds: [['cafe_table', 2], ['patio_set', 2], ['umbrella', 1]], where: 'wall_outside', method: 'cluster', spacing: 10, cluster: { size: [2, 3], radius: 1.5 }, max: 6, clearance: 1.2, layer: 'decor' }
};
for (const [id, rule] of Object.entries(PLACEMENT_RULES)) rule.id = id;

/** Add or replace a rule (themes, mods, tests). */
export function registerPlacementRule(id, rule) {
    PLACEMENT_RULES[id] = { layer: 'decor', ...rule, id };
    return PLACEMENT_RULES[id];
}
