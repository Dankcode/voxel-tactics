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

export function registerPlacementRule(id, rule) {
    PLACEMENT_RULES[id] = { layer: 'decor', ...rule, id };
    return PLACEMENT_RULES[id];
}
