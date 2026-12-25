import { hollowLook, ROOM_THEMES, SURFACE_SLOTS, surfaceLook } from './Surfaces.js';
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
const BACKED = { kitchen: 0.17, bookcase: 0.3, lockers: 0.24, tv: 0.2, wardrobe: 0.16, washer: 0.08, vanity: 0.24, workbench: 0.13 };
const settled = props => Object.fromEntries(Object.entries(props).map(([k, p]) => [k, BACKED[k] ? { ...p, pieces: p.pieces.map(([id, x, y, h]) => [id, x, y + BACKED[k], h]) } : p]));
export const PROPS = Object.freeze(settled({
    barrier:      box(2, 0.62, 0.85, 'jersey', row('jersey', 2), { group: 'street', label: 'Concrete barrier' }),
    barrier_long: box(3, 0.62, 0.85, 'jersey', row('jersey', 3), { group: 'street', label: 'Long concrete barrier' }),
    planter:      box(2, 0.8, 0.95, 'planter', [...row('planter', 2), ...row('planter_plants', 2)], { group: 'street', label: 'Planter' }),
    sandbags:     box(2, 0.62, 0.85, 'sandbag', row('sandbags', 2), { group: 'street', label: 'Sandbags' }),
    bench:        box(1.6, 0.6, 0.8, 'bench', [['bench', 0, 0, 0]], { group: 'street', label: 'Bench' }),
    bin:          box(0.6, 0.65, 1, 'bin', 'bin', { group: 'street', label: 'Bin' }),
    dumpster:     box(2, 1, 1.2, 'dumpster', 'dumpster', { group: 'street', label: 'Dumpster' }),
    sedan:        box(4.7, 2.15, 1.56, 'car_body', [['car_sedan', 0, 0, 0, 1.2]], { group: 'street', label: 'Car', low: [1], solidH: 1.35, wreck: 'abandoned_car', hp: 27 }),
    pickup:       box(5.1, 2.35, 1.76, 'car_body', [['car_pickup', 0, 0, 0, 1.3]], { group: 'street', label: 'Pickup', low: [1.15], solidH: 1.35, wreck: 'abandoned_car', hp: 27 }),
    truck:        box(8.1, 2.75, 2.8, 'car_body', [['truck', 0, 0, 0, 1.4]], { group: 'street', label: 'Truck', wreck: 'abandoned_car', hp: 34 }),
    bus:          box(11, 2.65, 2.95, 'container', [['bus', 0, 0, 0, 1.4]], { group: 'street', label: 'Bus', hp: 48 }),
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
    rubble:       box(2, 1.3, 0.85, 'drystone', [], { group: 'story', label: 'Rubble', rubble: true }),
    wreck:        box(4.6, 2.05, 1.15, 'wreck', [['abandoned_car', 0, 0, 0, 1.2]], { group: 'story', label: 'Burnt-out car' }),
    stall:        box(1, 1.1, 1, 'crate', 'stall', { group: 'street', label: 'Market stall' }),
    transit:      box(2.9, 0.9, 2, 'appliance', 'transit_shelter', { group: 'street', label: 'Shelter' }),
    spool:        box(0.75, 0.75, 0.8, 'crate', 'cable_spool', { group: 'street', label: 'Cable spool' }),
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
    strip_light:  box(0, 0, 0, null, 'metro_strip', { group: 'dressing', label: 'Fluorescent strip', light: [0, 0, 0], color: '#e6f0dc', ceiling: 0.55 }),
    tv:           box(1, 0.5, 0.95, 'cabinet', [['tv_unit', 0, 0, 0], ['tv', 0, 0, 0.5]], { group: 'interior', label: 'Television' }),
    double_bed:   box(1.9, 1.95, 0.6, 'bed', [['bed_head', -0.47, -0.47, 0], ['bed_head', 0.47, -0.47, 0], ['bed_foot', -0.47, 0.47, 0], ['bed_foot', 0.47, 0.47, 0]], { group: 'interior', label: 'Double bed' }),
    wardrobe:     box(1, 0.6, 1.9, 'cabinet', [['wardrobe_lower', 0, 0, 0], ['wardrobe_upper', 0, 0, 1]], { group: 'interior', label: 'Wardrobe' }),
    washer:       box(0.9, 0.7, 0.9, 'appliance', 'washer', { group: 'interior', label: 'Washing machine' }),
    toilet:       box(0.45, 0.55, 0.7, 'appliance', 'toilet', { group: 'interior', label: 'Toilet' }),
    vanity:       box(0.9, 0.5, 1.8, 'cabinet', 'vanity', { group: 'interior', label: 'Basin and mirror', solidH: 0.9 }),
    cooler:       box(3, 0.8, 1.9, 'appliance', [...row('cooler_lower', 3), ...row('cooler_upper', 3, 1)], { group: 'interior', label: 'Drinks fridge' }),
    freezer:      box(3, 0.9, 0.9, 'appliance', row('chest_freezer', 3), { group: 'interior', label: 'Chest freezers' }),
    produce:      box(2, 0.9, 0.95, 'crate', row('produce_display', 2), { group: 'interior', label: 'Produce stand' }),
    booth:        box(2, 0.8, 0.95, 'sofa', row('booth', 2), { group: 'interior', label: 'Diner booth' }),
    workbench:    box(2, 0.7, 0.95, 'cabinet', row('workbench', 2), { group: 'interior', label: 'Workbench' }),
    tools:        box(0.9, 0.7, 0.9, 'appliance', 'tool_chest', { group: 'interior', label: 'Tool chest' }),
    school_desk:  box(0.8, 0.6, 0.72, 'desk', [['table', 0, 0, 0, 0.8], ['office_chair', 0, 0.55, 0]], { group: 'interior', label: 'School desk', reach: 0.35 }),
    cubicle:      box(1.96, 1.5, 1.35, 'cabinet', [['desk_end_l', -0.48, 0.42, 0], ['desk_end_r', 0.48, 0.42, 0], ['desk_end_l', -0.48, -0.42, 0], ['desk_end_r', 0.48, -0.42, 0], ['monitor', -0.3, 0.2, 0.75], ['monitor', 0.3, -0.2, 0.75], ['office_chair', 0, 1.1, 0], ['office_chair', 0, -1.1, 0]], { group: 'interior', label: 'Cubicle pair', reach: 0.7, boxes: [[1.96, 0.06, 1.35, 0, 0, 0, 'fabric'], [0.06, 1.5, 1.35, -0.95, 0, 0, 'fabric'], [0.06, 1.5, 1.35, 0.95, 0, 0, 'fabric']] }),
    waiting:      box(3, 0.6, 0.85, 'bench', [['metro_seat', -1, 0, 0], ['metro_seat', 0, 0, 0], ['metro_seat', 1, 0, 0]], { group: 'interior', label: 'Waiting-room seats' }),
    coffee_table: box(0.9, 0.5, 0.4, 'desk', 'coffee_table', { group: 'interior', label: 'Coffee table' }),
    armchair:     box(1, 0.85, 0.8, 'sofa', 'sofa', { group: 'interior', label: 'Armchair' }),
    nightstand:   box(0.45, 0.42, 0.6, 'cabinet', [['nightstand', 0, 0.25, 0]], { group: 'interior', label: 'Bedside table' }),
    dining:       box(2, 0.9, 0.75, 'desk', [['table', -0.5, 0, 0], ['table', 0.5, 0, 0], ['stool', -0.5, -0.72, 0], ['stool', 0.55, -0.78, 0], ['stool', -0.4, 0.74, 0], ['stool', 0.9, 0.95, 0]], { group: 'interior', label: 'Dining table' }),
    cafe_table:   box(0.7, 0.7, 0.75, 'desk', [['cafe_table', 0, 0, 0], ['stool', -0.62, 0.1, 0], ['stool', 0.6, -0.2, 0]], { group: 'interior', label: 'Cafe table' }),
    island:       box(2, 0.95, 0.9, 'cabinet', row('island', 2), { group: 'interior', label: 'Kitchen island' }),
    bar:          box(3, 0.75, 0.95, 'cabinet', [...row('counter', 3), ['register', 1, 0, 0.9], ['stool', -1, 0.75, 0], ['stool', 0, 0.8, 0], ['stool', 1, 0.72, 0]], { group: 'interior', label: 'Bar with stools' }),
    bakery:       box(2, 0.8, 0.98, 'cabinet', row('bakery_case', 2), { group: 'interior', label: 'Glass display case' }),
    cart:         box(0.6, 0.75, 0.9, 'appliance', 'shopping_cart', { group: 'interior', label: 'Shopping cart' }),
    parts:        box(2, 0.84, 0.8, 'crate', row('parts_bin', 2), { group: 'interior', label: 'Parts bins' }),
    packing:      box(2, 0.8, 0.95, 'desk', row('packing_table', 2), { group: 'interior', label: 'Packing table' }),
    conveyor:     box(3, 0.76, 0.9, 'appliance', row('conveyor', 3), { group: 'interior', label: 'Conveyor' }),
    pegboard:     box(2, 0.5, 1.9, 'cabinet', [...row('pegboard_lower', 2), ...row('pegboard_upper', 2, 1)].map(([id, x, y, h]) => [id, x, y + 0.23, h]), { group: 'interior', label: 'Tool wall' }),
    shower:       box(0.86, 0.88, 1.75, 'appliance', 'shower', { group: 'interior', label: 'Shower' }),
    aid:          box(0.92, 0.65, 0.9, 'cabinet', 'aid_station', { group: 'interior', label: 'First-aid station' }),
    lab_bench:    box(3, 0.9, 1.1, 'appliance', [['lab_sink', -1, 0, 0], ['lab_reader', 0, 0, 0], ['lab_terminal', 1, 0, 0]], { group: 'interior', label: 'Laboratory bench' }),
    lab_fridge:   box(0.72, 0.72, 2, 'appliance', [['lab_chiller', 0, 0, 0], ['lab_chiller_top', 0, 0, 1]], { group: 'interior', label: 'Sample fridge' }),
    lab_shelf:    box(1.9, 0.58, 1.9, 'shelving', [...row('lab_shelf', 2), ...row('lab_shelf', 2, 1)].map(([id, x, y, h]) => [id, x, y + 0.1, h]), { group: 'interior', label: 'Supply shelves' }),
    machine:      box(0.88, 0.7, 1.68, 'appliance', 'metro_ticket', { group: 'interior', label: 'Vending machine' }),
    generator:    box(1.86, 0.9, 0.95, 'appliance', 'utility_cabinet', { group: 'interior', label: 'Generator' }),
    gurney:       box(2, 0.74, 0.92, 'appliance', 'gurney', { group: 'interior', label: 'Hospital trolley' }),
    forklift:     box(1.2, 2.8, 1, 'car_body', 'forklift', { group: 'street', label: 'Forklift', hp: 24 }),
    rift_core:    box(2.1, 2.1, 2.4, 'appliance', 'rift_core', { group: 'rift', label: 'Containment core', round: true, hp: 30 }),
    screen:       box(2, 0.2, 1.9, 'cabinet', [...row('privacy_fence', 2), ...row('privacy_fence', 2, 0.95)], { group: 'interior', label: 'Folding screen' }),
    picture:      box(0, 0, 0, null, [['wall_art', 0, 0, 1.15]], { group: 'dressing', label: 'Picture', hang: true }),
    sign:         box(0, 0, 0, null, [['wall_sign', 0, 0, 1.6]], { group: 'dressing', label: 'Lit sign', hang: true }),
    vent_grille:  box(0, 0, 0, null, [['wall_vent', 0, 0, 1.7]], { group: 'dressing', label: 'Vent', hang: true }),
    rug_big:      box(0, 0, 0, null, [['rug', -0.6, 0, 0, 2], ['rug', 0.6, 0, 0.002, 2]], { group: 'dressing', label: 'Large rug' }),
    stool:        box(0, 0, 0, null, 'stool', { group: 'dressing', label: 'Stool' }),
    trash:        box(0, 0, 0, null, 'trash_bags', { group: 'dressing', label: 'Bin bags' }),
    boxes:        box(0, 0, 0, null, 'pallet_stack', { group: 'dressing', label: 'Broken-up pallets' }),
    plant_small:  box(0, 0, 0, null, 'plant', { group: 'dressing', label: 'Small pot plant' }),
    w_orb: box(4.6, 4.6, 4.6, 'stone', 'w_orb', { group: 'wonder', label: 'Great orb', round: true, hp: 60 }),
    w_monolith: box(2.6, 0.9, 5.2, 'stone', 'w_monolith', { group: 'wonder', label: 'Monolith', hp: 60 }),
    w_obelisk: box(1.7, 1.7, 5.6, 'stone', 'w_obelisk', { group: 'wonder', label: 'Obelisk', hp: 60 }),
    w_skull: box(3.6, 4.2, 3.4, 'stone', 'w_skull', { group: 'wonder', label: 'Skull', hp: 60 }),
    w_rib: box(0.9, 0.7, 3.4, 'stone', 'w_rib', { group: 'wonder', label: 'Giant rib', hp: 60 }),
    w_face: box(3.6, 3.2, 4, 'stone', 'w_face', { group: 'wonder', label: 'Face', hp: 60 }),
    w_saucer: box(5.4, 5.4, 1.9, 'stone', 'w_saucer', { group: 'wonder', label: 'Saucer', round: true }),
    w_rocket: box(2.6, 2.6, 6.6, 'stone', 'w_rocket', { group: 'wonder', label: 'Rocket', round: true, hp: 60 }),
    w_pod: box(2.2, 2.2, 2.3, 'stone', 'w_pod', { group: 'wonder', label: 'Pod', round: true, hp: 60 }),
    w_mushroom: box(0.9, 0.9, 3.4, 'stone', 'w_mushroom', { group: 'wonder', label: 'Mushroom', round: true, hp: 60 }),
    w_tentacle: box(1, 0.9, 3.4, 'stone', 'w_tentacle', { group: 'wonder', label: 'Tentacle', hp: 60 }),
    w_hand: box(2.6, 1, 3.6, 'stone', 'w_hand', { group: 'wonder', label: 'Hand', hp: 60 }),
    w_statue: box(1.6, 1.6, 4, 'stone', 'w_statue', { group: 'wonder', label: 'Statue', hp: 60 }),
    w_gate: box(4.6, 1.1, 4.4, 'stone', 'w_gate', { group: 'wonder', label: 'Gate', hp: 60 }),
    w_stump: box(3.8, 3.8, 1.9, 'stone', 'w_stump', { group: 'wonder', label: 'Stump', round: true }),
    w_walker: box(4.2, 2.6, 2.4, 'stone', 'w_walker', { group: 'wonder', label: 'Walker', hp: 60 }),
    w_turbine: box(3, 1.9, 2, 'stone', 'w_turbine', { group: 'wonder', label: 'Turbine' }),
    w_tank: box(2.5, 2.5, 3.2, 'stone', 'w_tank', { group: 'wonder', label: 'Tank', round: true, hp: 60 }),
    w_carousel: box(5.2, 5.2, 3.2, 'stone', 'w_carousel', { group: 'wonder', label: 'Carousel', round: true, hp: 60 }),
    w_clock: box(1.7, 1.7, 5, 'stone', 'w_clock', { group: 'wonder', label: 'Clock', hp: 60 }),
    w_books: box(2.1, 1.4, 1.9, 'crate', 'w_books', { group: 'wonder', label: 'Books' }),
    w_pillows: box(2.8, 2, 1.8, 'crate', 'w_pillows', { group: 'wonder', label: 'Pillows' }),
    w_candle: box(1.3, 1.3, 2.5, 'stone', 'w_candle', { group: 'wonder', label: 'Candle', round: true, hp: 60 }),
    w_coral: box(1.8, 1.8, 2.2, 'stone', 'w_coral', { group: 'wonder', label: 'Coral', round: true, hp: 60 }),
    w_eyestalk: box(0.9, 0.9, 3.4, 'stone', 'w_eyestalk', { group: 'wonder', label: 'Eyestalk', round: true, hp: 60 }),
    w_bell: box(3.4, 0.9, 3.5, 'stone', 'w_bell', { group: 'wonder', label: 'Bell', hp: 60 }),
    w_dish: box(2, 2, 2.8, 'stone', 'w_dish', { group: 'wonder', label: 'Dish', hp: 60 }),
    w_meteor: box(3.6, 2.8, 2.4, 'stone', 'w_meteor', { group: 'wonder', label: 'Meteor', hp: 60 }),
    w_tent: box(2.4, 2.4, 1.8, 'crate', 'w_tent', { group: 'wonder', label: 'Tent' }),
    w_fire: box(1.1, 1.1, 0.8, 'stone', 'w_fire', { group: 'wonder', label: 'Campfire', round: true, light: [0, 0, 0.9] }),
    w_column: box(1, 1, 3.7, 'stone', 'w_column', { group: 'wonder', label: 'Column', round: true, hp: 60 }),
    w_broken_column: box(1.4, 1, 0.95, 'stone', 'w_broken_column', { group: 'wonder', label: 'Broken column' }),
    w_crops: box(3, 0.8, 1.15, 'hedge', 'w_crops', { group: 'wonder', label: 'Tall crops' }),
    w_boat: box(4, 1.6, 0.95, 'stone', 'w_boat', { group: 'wonder', label: 'Rowing boat' }),
    w_slide: box(3, 3.2, 3.4, 'stone', 'w_slide', { group: 'wonder', label: 'Slide', hp: 60 }),
    ceiling_lamp: box(0, 0, 0, null, 'ceiling_pendant', { group: 'dressing', label: 'Ceiling lamp', light: [0, 0, 0], ceiling: 0.8 }),
    floor_lamp:   box(0, 0, 0, null, 'floor_lamp', { group: 'dressing', label: 'Floor lamp', light: [0, 0, 1.5] }),
    plant:        box(0, 0, 0, null, 'plant_tall', { group: 'dressing', label: 'Pot plant' }),
    rug:          box(0, 0, 0, null, 'rug', { group: 'dressing', label: 'Rug' }),
    chair:        box(0, 0, 0, null, 'office_chair', { group: 'dressing', label: 'Chair' }),
    debris:       box(0, 0, 0, null, 'debris', { group: 'dressing', label: 'Debris' }),
    cordon:       box(0, 0, 0, null, 'cordon', { group: 'dressing', label: 'Police cordon' }),
    papers:       box(0, 0, 0, null, 'papers', { group: 'dressing', label: 'Loose papers' }),
    cracks:       box(0, 0, 0, null, 'cracks', { group: 'dressing', label: 'Cracked ground' }),
    work_light:   box(0, 0, 0, null, 'work_light', { group: 'dressing', label: 'Work light', light: [0, 0, 1.7] }),
    stop_sign:    box(0, 0, 0, null, 'stop_sign', { group: 'dressing', label: 'Stop sign' }),
    hydrant:      box(0, 0, 0, null, 'hydrant', { group: 'dressing', label: 'Hydrant' }),
    shrub:        box(0, 0, 0, null, 'shrub', { group: 'dressing', label: 'Shrub' })
}));

export const SURFACES = Object.freeze({
    asphalt: { mat: 'asphalt', look: 'road' }, paving: { mat: 'paving', look: 'paving' }, concrete: { mat: 'concrete', look: 'slab' },
    cobble: { mat: 'cobble', look: 'cobble' }, tile: { mat: 'tile_dark', look: 'tile' }, carpet: { mat: 'carpet', look: 'floor_upper' }, deck: { mat: 'deck', look: 'boards' }, water: { mat: 'water', look: 'water' }, ...Object.fromEntries(['red_water', 'toxic_water', 'acid', 'oil', 'molten', 'ice_water', 'spring'].map(k => [k, { mat: k, look: k }])),
    lawn: { mat: 'lawn', look: 'lawn' }, gravel: { mat: 'gravel', look: 'gravel' }, sand: { mat: 'soil', look: 'sand' }, snow: { mat: 'soil', look: 'snow' }, ash: { mat: 'gravel', look: 'ash' }, moss: { mat: 'lawn', look: 'moss' }, planks: { mat: 'deck', look: 'planks' }, plate: { mat: 'concrete', look: 'plate' }, soil: { mat: 'soil', look: 'soil' }
});

const art = (slot, over) => surfaceLook(slot, over);
const BASE = {
    ...SURFACE_SLOTS,
    wall: art('concrete_panel:grey'), wall_inner: art('plaster:cream'), core: art('brick_worn:red', { scale: 1.4 }), trim: { color: '#8e9291', rough: 0.8 }, frame: { color: '#2e3437', rough: 0.55 },
    glass: { color: '#a9c8d2', opacity: 0.3, rough: 0.06 }, door: art('wood:walnut', { scale: 1.4 }), floor: art('planks:oak'), floor_upper: art('carpet:grey'), roof: art('roof_gravel:grey'), pitched: art('shingles:slate'),
    metal: art('painted_metal:black'), stair: art('concrete:grey'), road: art('asphalt:grey'), paving: art('concrete:light'), slab: art('concrete:grey'), lawn: art('lawn:summer'), gravel: art('concrete:#8f8c84/#7f7b73/#86827a', { scale: 8 }), soil: art('dirt:#76614a/#857058/#64523d', { scale: 5 }),
    bank: art('ashlar:grey'), coping: { color: '#cfcabd', rough: 0.8 }, cobble: art('concrete:warm'), tile: art('concrete:sealed'), boards: art('deck:brown'), water: { color: '#2f5964', rough: 0.5, liquid: 'calm' }, red_water: { color: '#6d181c', rough: 0.5, liquid: 'calm' }, toxic_water: { color: '#4f6b1c', rough: 0.4, liquid: 'toxic', glow: 0.16 }, acid: { color: '#8f9a1e', rough: 0.4, liquid: 'toxic', glow: 0.22 }, oil: { color: '#1a181d', rough: 0.32, liquid: 'oil' }, molten: { color: '#ff6a1f', rough: 0.8, liquid: 'molten', glow: 1.5 }, ice_water: { color: '#6f9fb0', rough: 0.5, liquid: 'calm' }, spring: { color: '#2b8f8a', rough: 0.5, liquid: 'calm', glow: 0.12 }, kerb: art('concrete:grey'), paint: { color: '#c9c8ba', rough: 0.9 },
    sand: art('concrete:#b99b6c/#9c7f54/#a88b5e', { scale: 11 }), snow: art('concrete:#c3ccd2/#9fadb8/#b1bcc5', { scale: 11 }), ash: art('dirt:#6a6562/#79736f/#5d5856', { scale: 7 }), moss: art('lawn:#56703f/#6f8548/#4a5c38'), planks: art('deck:brown'), plate: art('concrete:#8a9196'),
    blank: { color: '#c9cdcb', rough: 0.95 }, blank_wall: { color: '#c4c8c7', rough: 0.95 }, blank_floor: { color: '#9fa4a4', rough: 0.95 }, props: { color: '#ffffff' }
};
export const SKINS = Object.freeze({
    downtown: { label: 'Downtown', looks: {} },
    brick: { label: 'Brick quarter', looks: { wall: art('brick:red'), trim: { color: '#b9b0a0' }, frame: { color: '#39413d' } } },
    suburb: { label: 'Suburb', looks: { wall: art('stucco:cream'), trim: { color: '#dcd8cc' }, frame: { color: '#dad9d2' }, floor_upper: art('planks:pale') } },
    timber: { label: 'Timber house', looks: { wall: art('clapboard:white'), trim: { color: '#d9d7cd' }, frame: { color: '#d9d7cd' } } },
    industrial: { label: 'Industrial', looks: { wall: art('corrugated:grey'), wall_inner: art('block:grey'), trim: { color: '#9c7a43' }, pitched: art('seam_roof:grey'), floor: art('concrete:dark'), floor_upper: art('concrete:sealed') } },
    civic: { label: 'Civic stone', looks: { wall: art('ashlar:cream'), trim: { color: '#c9c0aa' }, pitched: art('seam_roof:green'), floor: art('planks:oak') } },
    lab: { label: 'Laboratory', looks: { wall: art('metal_panel:white'), wall_inner: art('plaster:white'), floor: art('vinyl:white'), floor_upper: art('vinyl:teal'), trim: { color: '#4b8f9c' } } },
    hollow: { label: 'The Hollow', dim: 'hollow', looks: { core: art('flesh:raw', { scale: 1.4 }), trim: { color: '#3d2a30' }, frame: { color: '#1a1216' }, glass: { color: '#a83a40', opacity: 0.42, emissive: '#5a0d14', glow: 0.55 }, water: { color: '#4d0f18', rough: 0.2 }, coping: { color: '#4a3a40' }, paint: { color: '#7c3338' } } },
    rift: { label: 'Rift: consumed', tint: '#8f86b8', looks: { wall: { color: '#6d6590' }, wall_inner: { color: '#8b7fae' }, core: { tex: 'crystal', scale: 1.4, color: '#7ff3e0', emissive: '#1d8f83', glow: 0.9 }, trim: { color: '#4b8f95', emissive: '#1fae9c', glow: 0.06 }, frame: { color: '#241f38' }, glass: { color: '#7be8ff', opacity: 0.4, emissive: '#1b5d78', glow: 0.25 }, floor: { color: '#7c739c' }, floor_upper: { color: '#6a6190' }, roof: { color: '#4f4870' }, road: { color: '#5a5478' }, paving: { color: '#7a7399' }, slab: { color: '#716a92' }, lawn: { tex: 'forest_floor', scale: 3, color: '#7d5fae' }, kerb: { color: '#4a4468' }, bank: { color: '#574f7c' }, coping: { color: '#6fd8c8', emissive: '#1fae9c', glow: 0.35 }, paint: { color: '#6fb8b0' }, props: { color: '#a79fce' }, metal: { color: '#3b3654' } } },
    ember: { label: 'Rift: burnt sky', looks: { wall: { color: '#8a5a48' }, wall_inner: { color: '#a5765e' }, core: { tex: 'lava', scale: 2, color: '#ff9a5a', emissive: '#c2410c', glow: 1 }, trim: { color: '#2c2320' }, frame: { color: '#1d1715' }, glass: { color: '#ffb27a', opacity: 0.4, emissive: '#7a2c0a', glow: 0.5 }, floor: { color: '#8f7265' }, floor_upper: { color: '#6f564c' }, roof: { color: '#5a4038' }, road: { color: '#6b5650' }, paving: { color: '#927264' }, slab: { color: '#8a6b5e' }, lawn: { tex: 'ash', scale: 2, color: '#b08d7c' }, kerb: { color: '#5b453d' }, bank: { color: '#6d4a3e' }, coping: { color: '#ffb27a', emissive: '#c2410c', glow: 0.4 }, props: { color: '#d6ab98' } } }
});

export const ROOM_STYLES = ROOM_THEMES;

const PLAIN = { sheet: undefined, colors: undefined, scale: 1 }, over = (a, b) => ({ ...(b.sheet ? {} : b.tex || b.pattern ? { ...a, ...PLAIN } : a), ...b });
const merge = (a, b) => { const out = { ...a }; for (const [k, v] of Object.entries(b || {})) out[k] = over(a[k] || {}, v); return out; };
const ROOM_LOOK = /:/;
export function resolveLooks(...skins) {
    let looks = BASE, dim = null;
    const apply = s => {
        if (!s) return;
        if (typeof s === 'string') { const k = SKINS[s]; if (k) { if (k.dim) { dim = k; return; } if (k.extends) apply(k.extends); looks = merge(looks, k.looks); } return; }
        if (s.extends) apply(s.extends);
        looks = merge(looks, s.looks);
    };
    skins.forEach(apply);
    if (dim) return merge(Object.fromEntries(Object.entries(looks).map(([k, v]) => [k, hollowLook(v)])), dim.looks);
    const tint = skins.map(s => typeof s === 'string' ? SKINS[s]?.tint : s?.tint).find(Boolean);
    if (tint) looks = Object.fromEntries(Object.entries(looks).map(([k, v]) => [k, ROOM_LOOK.test(k) ? { ...v, color: tint } : v]));
    return looks;
}
export const LOOK_SLOTS = Object.freeze(Object.keys(BASE));
