export const OPENINGS = Object.freeze({
    window:     { label: 'Window', w: 1.4, h: 1.3, sill: 0.9, fill: 'glass', panes: 2 },
    tall_window:{ label: 'Tall window', w: 1.2, h: 2.1, sill: 0.35, fill: 'glass', panes: 1 },
    wide_window:{ label: 'Wide window', w: 2.8, h: 1.4, sill: 0.85, fill: 'glass', panes: 3 },
    strip:      { label: 'High strip window', w: 3.2, h: 0.7, sill: 1.9, fill: 'glass', panes: 4 },
    storefront: { label: 'Shop front', w: 3.6, h: 2.5, sill: 0.15, fill: 'glass', panes: 3 },
    curtain:    { label: 'Full glass wall', w: 4.0, h: 2.7, sill: 0.05, fill: 'glass', panes: 4 },
    door:       { label: 'Door', w: 1.15, h: 2.2, sill: 0, fill: 'door' },
    double_door:{ label: 'Double door', w: 2.1, h: 2.3, sill: 0, fill: 'door', leaves: 2 },
    glass_door: { label: 'Glass door', w: 1.2, h: 2.3, sill: 0, fill: 'door', glazed: true },
    roller:     { label: 'Roller door', w: 3.4, h: 2.8, sill: 0, fill: 'open', shutter: true },
    arch:       { label: 'Open archway', w: 1.8, h: 2.5, sill: 0, fill: 'open' },
    breach:     { label: 'Blown-out hole', w: 1.8, h: 2.1, sill: 0, fill: 'open', torn: true }
});

export const WALL_MATERIALS = Object.freeze({
    brick: 'brick', concrete: 'concrete_wall', plaster: 'stucco', metal: 'siding', timber: 'timber', drywall: 'plaster', stone: 'stone', glass: 'glass', chainlink: 'chainlink', boards: 'privacy_fence', rail: 'railing'
});

const box = (w, d, h, mat, pieces, extra = {}) => ({ size: [w, d, h], mat, pieces: typeof pieces === 'string' ? [[pieces, 0, 0, 0]] : pieces, ...extra });
const row = (id, n, h = 0) => Array.from({ length: n }, (_, i) => [id, i - (n - 1) / 2, 0, h]);
export const PROPS = Object.freeze({
    barrier:      box(2, 0.62, 0.85, 'jersey', row('jersey', 2), { group: 'street', label: 'Concrete barrier' }),
    barrier_long: box(3, 0.62, 0.85, 'jersey', row('jersey', 3), { group: 'street', label: 'Long concrete barrier' }),
    planter:      box(2, 0.8, 0.95, 'planter', [...row('planter', 2), ...row('planter_plants', 2)], { group: 'street', label: 'Planter' }),
    sandbags:     box(2, 0.62, 0.85, 'sandbag', row('sandbags', 2), { group: 'street', label: 'Sandbags' }),
    bench:        box(1.6, 0.6, 0.8, 'bench', [['bench', 0, 0, 0]], { group: 'street', label: 'Bench' }),
    bin:          box(0.6, 0.65, 1, 'bin', 'bin', { group: 'street', label: 'Bin' }),
    dumpster:     box(2, 1, 1.2, 'dumpster', 'dumpster', { group: 'street', label: 'Dumpster' }),
    sedan:        box(3.9, 1.8, 1.3, 'car_body', 'car_sedan', { group: 'street', label: 'Car', low: [0.85], wreck: 'abandoned_car', hp: 27 }),
    pickup:       box(3.9, 1.8, 1.35, 'car_body', 'car_pickup', { group: 'street', label: 'Pickup', low: [0.9], wreck: 'abandoned_car', hp: 27 }),
    truck:        box(5.8, 1.95, 2, 'car_body', 'truck', { group: 'street', label: 'Truck', wreck: 'abandoned_car', hp: 34 }),
    bus:          box(7.9, 1.9, 2.1, 'container', 'bus', { group: 'street', label: 'Bus', hp: 48 }),
    container:    box(5, 1.95, 2, 'container', 'container', { group: 'street', label: 'Shipping container', hp: 60, walkTop: true }),
    bus_stop:     box(3, 0.4, 2.2, 'appliance', 'bus_stop', { group: 'street', label: 'Bus stop' }),
    crates:       box(1.9, 0.9, 0.85, 'crate', 'supply_crates', { group: 'street', label: 'Supply crates' }),
    barrel:       box(0.65, 0.65, 0.9, 'barrel_powder', 'barrel', { group: 'street', label: 'Fuel drum' }),
    pump:         box(0.9, 0.7, 1.6, 'pump', 'pump', { group: 'street', label: 'Fuel pump' }),
    hvac:         box(1.9, 1.9, 1.8, 'appliance', 'rooftop_ac', { group: 'roof', label: 'Roof air unit', hp: 14 }),
    vent:         box(0.7, 0.7, 0.65, 'appliance', 'rooftop_vent', { group: 'roof', label: 'Roof vent' }),
    fountain:     box(3.5, 3.5, 0.7, 'drystone', 'fountain', { group: 'street', label: 'Fountain', round: true, hp: 30 }),
    tree:         box(0.5, 0.5, 3, 'trunk', 'tree_round', { group: 'planting', label: 'Tree', round: true }),
    conifer:      box(0.5, 0.5, 4, 'trunk', 'tree_conifer', { group: 'planting', label: 'Conifer', round: true }),
    cypress:      box(0.5, 0.5, 4, 'trunk', 'tree_cypress', { group: 'planting', label: 'Cypress', round: true }),
    hedge:        box(2, 0.85, 0.95, 'hedge', row('hedge', 2), { group: 'planting', label: 'Hedge' }),
    boulder:      box(1.4, 1.4, 1.1, 'rock', 'rock', { group: 'planting', label: 'Boulder', round: true }),
    sofa:         box(2, 0.85, 0.8, 'sofa', [['sofa_end_l', -0.5, 0, 0], ['sofa_end_r', 0.5, 0, 0]], { group: 'interior', label: 'Sofa' }),
    bed:          box(0.9, 1.9, 0.6, 'bed', [['bed_head_single', 0, -0.45, 0], ['bed_foot_single', 0, 0.45, 0]], { group: 'interior', label: 'Bed' }),
    desk:         box(2, 0.7, 0.75, 'desk', [['desk_end_l', -0.5, 0, 0], ['desk_end_r', 0.5, 0, 0], ['monitor', 0.3, -0.1, 0.72]], { group: 'interior', label: 'Desk' }),
    counter:      box(3, 0.75, 0.95, 'cabinet', row('counter', 3), { group: 'interior', label: 'Counter' }),
    checkout:     box(1, 0.7, 0.9, 'cabinet', 'checkout', { group: 'interior', label: 'Checkout' }),
    kitchen:      box(3, 0.7, 1.9, 'cabinet', [['kitchen', -1, 0, 0], ['kitchen_sink', 0, 0, 0], ['kitchen_hob', 1, 0, 0]], { group: 'interior', label: 'Kitchen run', solidH: 0.95 }),
    fridge:       box(0.85, 0.75, 1.9, 'appliance', [['fridge_lower', 0, 0, 0], ['fridge_upper', 0, 0, 1]], { group: 'interior', label: 'Fridge' }),
    shelving:     box(3, 0.75, 1.8, 'shelving', [...row('store_shelf_lower', 3), ...row('store_shelf_upper', 3, 1)], { group: 'interior', label: 'Store shelving' }),
    rack:         box(3, 0.8, 1.9, 'shelving', [...row('warehouse_rack_lower', 3), ...row('warehouse_rack_upper', 3, 1)], { group: 'interior', label: 'Warehouse rack', hp: 12 }),
    bookcase:     box(2, 0.4, 1.9, 'shelving', [...row('bookcase_lower', 2), ...row('bookcase_upper', 2, 1)], { group: 'interior', label: 'Bookcase' }),
    lockers:      box(2, 0.5, 1.9, 'shelving', [...row('locker_lower', 2), ...row('locker_upper', 2, 1)], { group: 'interior', label: 'Lockers' }),
    servers:      box(1.6, 0.7, 2, 'appliance', [...[-0.4, 0.4].flatMap(x => [['server_lower', x, 0, 0], ['server_upper', x, 0, 1]])], { group: 'interior', label: 'Server racks' }),
    pallets:      box(1, 1, 0.95, 'pallet', 'pallet', { group: 'interior', label: 'Pallet stack' }),
    table:        box(1, 0.9, 0.75, 'desk', 'table', { group: 'interior', label: 'Table' }),
    console:      box(2, 0.85, 1, 'appliance', row('lab_console', 2), { group: 'interior', label: 'Control console' }),
    crystal:      box(1.2, 1.2, 1.6, 'crystal', [['crystal', 0, 0, 0], ['crystal', 0.35, 0.2, -0.2], ['crystal', -0.3, -0.25, -0.1]], { group: 'rift', label: 'Rift crystal', hp: 12 }),
    pillar:       box(0.7, 0.7, 3, 'stone', [], { group: 'street', label: 'Pillar', pillar: true }),
    bollard:      box(0.3, 0.3, 0.9, 'steel_post', 'bollard', { group: 'street', label: 'Bollard', round: true }),
    tree_oak:     box(0.6, 0.6, 3, 'trunk', 'tree_oak', { group: 'planting', label: 'Oak', round: true }),
    tree_birch:   box(0.4, 0.4, 3, 'trunk', 'tree_birch', { group: 'planting', label: 'Birch', round: true }),
    tree_ornamental: box(0.4, 0.4, 2.4, 'trunk', 'tree_ornamental', { group: 'planting', label: 'Ornamental tree', round: true }),
    piece:        box(0, 0, 0, null, [], { group: 'hidden', label: 'Any model piece' }),
    streetlight:  box(0, 0, 0, null, 'streetlight', { group: 'dressing', label: 'Street light', light: [0, 0.9, 3.4] }),
    park_lamp:    box(0, 0, 0, null, 'park_lamp', { group: 'dressing', label: 'Park lamp', light: [0, 0, 2.9] }),
    ceiling_lamp: box(0, 0, 0, null, 'ceiling_pendant', { group: 'dressing', label: 'Ceiling lamp', light: [0, 0, 0] }),
    floor_lamp:   box(0, 0, 0, null, 'floor_lamp', { group: 'dressing', label: 'Floor lamp', light: [0, 0, 1.5] }),
    plant:        box(0, 0, 0, null, 'plant_tall', { group: 'dressing', label: 'Pot plant' }),
    rug:          box(0, 0, 0, null, 'rug', { group: 'dressing', label: 'Rug' }),
    chair:        box(0, 0, 0, null, 'office_chair', { group: 'dressing', label: 'Chair' }),
    debris:       box(0, 0, 0, null, 'debris', { group: 'dressing', label: 'Debris' }),
    stop_sign:    box(0, 0, 0, null, 'stop_sign', { group: 'dressing', label: 'Stop sign' }),
    hydrant:      box(0, 0, 0, null, 'hydrant', { group: 'dressing', label: 'Hydrant' }),
    shrub:        box(0, 0, 0, null, 'shrub', { group: 'dressing', label: 'Shrub' })
});

export const SURFACES = Object.freeze({
    asphalt: { mat: 'asphalt', look: 'road' }, paving: { mat: 'paving', look: 'paving' }, concrete: { mat: 'concrete', look: 'slab' },
    cobble: { mat: 'cobble', look: 'cobble' }, tile: { mat: 'tile_dark', look: 'tile' }, carpet: { mat: 'carpet', look: 'floor_upper' }, deck: { mat: 'deck', look: 'boards' }, water: { mat: 'water', look: 'water' },
    lawn: { mat: 'lawn', look: 'lawn' }, gravel: { mat: 'gravel', look: 'gravel' }, soil: { mat: 'soil', look: 'soil' }
});

const BASE = {
    wall: { tex: 'concrete_wall', scale: 3, color: '#e2e2dc', gain: 1.15 },
    wall_inner: { color: '#c9c4b8', rough: 0.95 },
    core: { tex: 'rubble', scale: 1.4, color: '#a79d90' },
    trim: { color: '#8e9291', rough: 0.8 },
    frame: { color: '#2e3437', rough: 0.55 },
    glass: { color: '#a9c8d2', opacity: 0.3, rough: 0.06 },
    door: { tex: 'door', scale: 2, color: '#d2b193', gain: 1.5 },
    floor: { tex: 'oak_floor', scale: 2.5, color: '#d8c3a4' },
    floor_upper: { tex: 'carpet', scale: 2, color: '#a4a7ac' },
    roof: { tex: 'gravel', scale: 2.4, color: '#a5a49d' },
    pitched: { tex: 'roof', scale: 2, color: '#8d8580' },
    metal: { color: '#5f6b73', rough: 0.55 },
    stair: { tex: 'concrete', scale: 2, color: '#bcbdb8' },
    road: { tex: 'asphalt', scale: 4, color: '#ffffff', gain: 1.7 },
    paving: { tex: 'paving', scale: 2.4, color: '#dcdcd6', gain: 1.15 },
    slab: { tex: 'concrete', scale: 3, color: '#bfc1bc' },
    lawn: { tex: 'lawn', scale: 3, color: '#b9c7a4' },
    gravel: { tex: 'gravel', scale: 2, color: '#c5bfb3' },
    soil: { tex: 'soil', scale: 2.5, color: '#b9a48c' },
    bank: { tex: 'stone', scale: 2.4, color: '#cfc8ba', gain: 1.5 },
    coping: { color: '#e6e2d6', rough: 0.8 },
    cobble: { tex: 'cobble', scale: 2.4, color: '#c9c3b8', gain: 1.2 },
    tile: { tex: 'ceramic', scale: 1.6, color: '#c3cacb' },
    boards: { tex: 'deck', scale: 2, color: '#b79c7c' },
    water: { color: '#2f5964', rough: 0.12 },
    kerb: { tex: 'concrete', scale: 2, color: '#d2d3cf' },
    paint: { color: '#dcdcd2', rough: 0.9 },
    blank: { color: '#c9cdcb', rough: 0.95 },
    props: { color: '#ffffff' }
};
export const SKINS = Object.freeze({
    downtown: { label: 'Downtown', looks: {} },
    brick: { label: 'Brick quarter', looks: { wall: { tex: 'brick', scale: 2.2, color: '#f2e4d8', gain: 1.45 }, trim: { color: '#c9bfae' }, frame: { color: '#39413d' } } },
    suburb: { label: 'Suburb', looks: { wall: { tex: 'stucco', scale: 3, color: '#e8e0cf' }, trim: { color: '#f1ede3' }, frame: { color: '#efeee8' }, floor_upper: { tex: 'oak_floor', scale: 2.5, color: '#cbb08c' } } },
    timber: { label: 'Timber house', looks: { wall: { tex: 'deck', scale: 2, color: '#b7c0bd' }, trim: { color: '#ecebe4' }, frame: { color: '#ecebe4' } } },
    industrial: { label: 'Industrial', looks: { wall: { tex: 'siding', scale: 2, color: '#a8b0b0' }, wall_inner: { tex: 'concrete_wall', scale: 3, color: '#d5d6d0' }, trim: { color: '#9c7a43' }, pitched: { tex: 'roof_metal', scale: 2, color: '#cfd6d6', gain: 1.3 }, floor: { tex: 'concrete', scale: 3, color: '#a9aaa5' }, floor_upper: { tex: 'concrete', scale: 3, color: '#a9aaa5' }, roof: { tex: 'roof_metal', scale: 2, color: '#a4acae' } } },
    civic: { label: 'Civic stone', looks: { wall: { tex: 'stone', scale: 2.5, color: '#efe8d8', gain: 1.4 }, trim: { color: '#e0d9c8' }, pitched: { tex: 'roof_metal', scale: 2, color: '#a9cbbb', gain: 1.3 }, floor: { tex: 'ceramic', scale: 1.5, color: '#d8d6cf' } } },
    lab: { label: 'Laboratory', looks: { wall: { tex: 'concrete', scale: 3, color: '#d5dcde' }, wall_inner: { color: '#dbe2e4' }, floor: { tex: 'ceramic', scale: 1.5, color: '#cfd8da' }, floor_upper: { tex: 'tile_dark', scale: 1.5, color: '#b3bcc0' }, trim: { color: '#4b8f9c' } } },
    rift: { label: 'Rift: consumed', tint: '#8f86b8', looks: { wall: { color: '#6d6590' }, wall_inner: { color: '#8b7fae' }, core: { tex: 'crystal', scale: 1.4, color: '#7ff3e0', emissive: '#1d8f83', glow: 0.9 }, trim: { color: '#4b8f95', emissive: '#1fae9c', glow: 0.06 }, frame: { color: '#241f38' }, glass: { color: '#7be8ff', opacity: 0.4, emissive: '#1b5d78', glow: 0.25 }, floor: { color: '#7c739c' }, floor_upper: { color: '#6a6190' }, roof: { color: '#4f4870' }, road: { color: '#5a5478' }, paving: { color: '#7a7399' }, slab: { color: '#716a92' }, lawn: { tex: 'forest_floor', scale: 3, color: '#7d5fae' }, kerb: { color: '#4a4468' }, bank: { color: '#574f7c' }, coping: { color: '#6fd8c8', emissive: '#1fae9c', glow: 0.35 }, paint: { color: '#6fb8b0' }, props: { color: '#a79fce' }, metal: { color: '#3b3654' } } },
    ember: { label: 'Rift: burnt sky', looks: { wall: { color: '#8a5a48' }, wall_inner: { color: '#a5765e' }, core: { tex: 'lava', scale: 2, color: '#ff9a5a', emissive: '#c2410c', glow: 1 }, trim: { color: '#2c2320' }, frame: { color: '#1d1715' }, glass: { color: '#ffb27a', opacity: 0.4, emissive: '#7a2c0a', glow: 0.5 }, floor: { color: '#8f7265' }, floor_upper: { color: '#6f564c' }, roof: { color: '#5a4038' }, road: { color: '#6b5650' }, paving: { color: '#927264' }, slab: { color: '#8a6b5e' }, lawn: { tex: 'ash', scale: 2, color: '#b08d7c' }, kerb: { color: '#5b453d' }, bank: { color: '#6d4a3e' }, coping: { color: '#ffb27a', emissive: '#c2410c', glow: 0.4 }, props: { color: '#d6ab98' } } }
});

const merge = (a, b) => { const out = { ...a }; for (const [k, v] of Object.entries(b || {})) out[k] = { ...(a[k] || {}), ...v }; return out; };
export function resolveLooks(...skins) {
    let looks = BASE;
    const apply = s => {
        if (!s) return;
        if (typeof s === 'string') { const k = SKINS[s]; if (k) { if (k.extends) apply(k.extends); looks = merge(looks, k.looks); } return; }
        if (s.extends) apply(s.extends);
        looks = merge(looks, s.looks);
    };
    skins.forEach(apply);
    return looks;
}
export const LOOK_SLOTS = Object.freeze(Object.keys(BASE));
