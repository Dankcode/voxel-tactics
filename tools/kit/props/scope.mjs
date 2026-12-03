// Street fixtures and the climbable pipe and ladder kits are part of the prop pass.
const propGroups = new Set(['light', 'interior', 'furniture', 'street-cover']);
const decor = new Set(`
    tv office_chair streetlight bollard banner traffic_signal signal_post stop_sign street_sign
    speed_sign no_entry_sign roundabout_sign metro_roundel highway_gantry_sign highway_exit_sign
    utility_pole shopping_cart plaza_sign cable_spool checkpoint_sign rooftop_vent rug coffee_table
    floor_lamp plant plant_tall wall_art stool nightstand monitor toilet shower cafe_table register
    streetlight_double highway_gantry_light park_lamp sodium_mast bollard_light wall_sconce work_light
    pendant_lamp floodlight mailbox hydrant patio_set umbrella bus_stop gate_sign price_sign
    air_pump motel_sign cash_stack rifle_rack papers debris cordon wall_sign wall_vent
`.trim().split(/\s+/));
const otherProps = new Set([
    'sandbags', 'container', 'climb_pipe', 'climb_pipe_bottom', 'climb_pipe_foot', 'climb_pipe_top',
    'ladder', 'ladder_bottom', 'ladder_foot', 'ladder_top', 'ladder_wall_brace'
]);

export function isReplacementProp(id, group) {
    const base = id.split('#')[0];
    return propGroups.has(group) || (group === 'decor' && decor.has(base)) || otherProps.has(base);
}
