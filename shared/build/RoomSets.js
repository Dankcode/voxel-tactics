import * as G from './Geometry.js';
import { zones } from './Ways.js';
import { OPENINGS, PROPS } from './Catalogue.js';

const wall = (id, kind, sides = 'nwes', at = 0.5, o = {}) => ({ id, kind, sides, at, ...o });
const spot = (id, kind, u, v, yaw = 0, dx = 0, dy = 0, o = {}) => ({ id, kind, spot: [u, v], yaw, shift: [dx, dy], ...o });
const big = { minArea: 80 };
export const ROOM_SETS = Object.freeze({
    living: { label: 'Living room', style: 'living', lamp: 'ceiling_lamp', min: [4, 4], scenes: {
        evening: [wall('tv', 'tv', 'wen'), spot('sofa', 'sofa', 0.55, 0.52, 90, 0, 0, { faces: 'tv' }), spot('rug', 'rug_big', 0.35, 0.5, 90), spot('coffee', 'coffee_table', 0.33, 0.5, 90), spot('chair', 'armchair', 0.4, 0.78, 180), wall('books', 'bookcase', 'nsew', 0.2), wall('lamp', 'floor_lamp', 'wesn', 0.9), wall('plant', 'plant', 'nesw', 0.92), wall('art', 'picture', 'nesw', 0.6), wall('art2', 'picture', 'ewn', 0.4)],
        packing: [wall('sofa', 'sofa', 'wen', 0.6), spot('boxes', 'crates', 0.55, 0.38), spot('pile', 'pallets', 0.55, 0.38, 0, 2, 1), spot('rug', 'rug', 0.35, 0.6), wall('books', 'bookcase', 'nsew', 0.2), spot('chair', 'armchair', 0.35, 0.72, 160), spot('papers', 'papers', 0.4, 0.7), spot('trash', 'trash', 0.75, 0.78), wall('lamp', 'floor_lamp', 'esnw', 0.9), wall('art', 'picture', 'nesw', 0.7)],
        last_stand: [spot('sofa', 'sofa', 0.4, 0.6), spot('bags', 'sandbags', 0.74, 0.5, 90), wall('books', 'bookcase', 'wen', 0.3), spot('light', 'work_light', 0.3, 0.3, 150), spot('coffee', 'coffee_table', 0.45, 0.35), wall('radio', 'generator', 'new', 0.7), spot('debris', 'debris', 0.55, 0.75), spot('rug', 'rug_big', 0.45, 0.42), spot('chair', 'armchair', 0.2, 0.42, 90), wall('art', 'picture', 'ewn', 0.6)] } },
    kitchen: { label: 'Kitchen', style: 'kitchen', lamp: 'ceiling_lamp', min: [3, 4], scenes: {
        dinner: [wall('run', 'kitchen', 'nwes'), wall('fridge', 'fridge', 'nwes', 0.8), spot('table', 'dining', 0.45, 0.62), wall('shelf', 'bookcase', 'ewns', 0.5), wall('plant', 'plant_small', 'wesn', 0.9), wall('art', 'picture', 'ewn', 0.25), wall('washer', 'washer', 'ewns', 0.15), spot('rug', 'rug', 0.45, 0.3)],
        left_in_a_hurry: [wall('run', 'kitchen', 'nwes'), wall('fridge', 'fridge', 'nwes', 0.1), spot('island', 'island', 0.5, 0.52), spot('stool1', 'stool', 0.5, 0.52, 0, -0.6, 0.85), spot('stool2', 'stool', 0.5, 0.52, 0, 1.6, 0.7), spot('papers', 'papers', 0.4, 0.75), spot('trash', 'trash', 0.82, 0.75), wall('shelf', 'bookcase', 'ewns', 0.4), wall('washer', 'washer', 'wens', 0.6), wall('art', 'picture', 'ewn', 0.75)] } },
    bedroom: { label: 'Bedroom', style: 'bedroom', lamp: 'ceiling_lamp', min: [4, 4], scenes: {
        slept_in: [wall('bed', 'double_bed', 'nsew'), wall('table1', 'nightstand', 'nsew', 0.3), wall('table2', 'nightstand', 'nsew', 0.7), wall('wardrobe', 'wardrobe', 'ewns', 0.25), wall('desk', 'desk', 'wens', 0.75), spot('chair', 'armchair', 0.72, 0.68, 210), spot('rug', 'rug_big', 0.5, 0.55), wall('art', 'picture', 'ewns', 0.55), wall('plant', 'plant', 'esnw', 0.92)],
        searched: [wall('bed', 'double_bed', 'ewns', 0.35), wall('table1', 'nightstand', 'ewns', 0.6), spot('wardrobe', 'wardrobe', 0.42, 0.5, 90), spot('papers', 'papers', 0.5, 0.65), spot('debris', 'debris', 0.35, 0.6), wall('desk', 'desk', 'nwes', 0.6), spot('chair', 'chair', 0.55, 0.32, 70), wall('books', 'bookcase', 'wens', 0.4), spot('rug', 'rug_big', 0.55, 0.6, 20), wall('art', 'picture', 'nwe', 0.3)],
        sniper_nest: [spot('table', 'desk', 0.5, 0.3), spot('stool', 'stool', 0.5, 0.42), wall('bed', 'bed', 'wens', 0.25), wall('table1', 'nightstand', 'wens', 0.45), wall('wardrobe', 'wardrobe', 'ewns', 0.2), spot('bags', 'sandbags', 0.5, 0.3, 0, 3, 0), spot('papers', 'papers', 0.4, 0.55), spot('rug', 'rug', 0.35, 0.65), wall('radio', 'generator', 'esnw', 0.75), wall('art', 'picture', 'ewn', 0.55)] } },
    motel: { label: 'Motel room', style: 'motel', lamp: 'ceiling_lamp', min: [4, 5], scenes: {
        stakeout: [wall('bed', 'double_bed', 'nwe', 0.35), wall('stand', 'nightstand', 'nwe', 0.55), wall('desk', 'desk', 'ewns', 0.65), spot('chair', 'chair', 0.72, 0.62, 250), wall('tv', 'tv', 'wens', 0.7), spot('papers', 'papers', 0.6, 0.6), spot('light', 'work_light', 0.75, 0.35, 200), wall('art', 'picture', 'nwe', 0.35), spot('armchair', 'armchair', 0.32, 0.75, 200), wall('shower', 'shower', 'enw', 0.12)],
        checked_out: [wall('bed1', 'double_bed', 'nwe', 0.28), wall('bed2', 'bed', 'nwe', 0.72), wall('stand', 'nightstand', 'nwe', 0.5), wall('basin', 'vanity', 'ewn', 0.35), wall('shower', 'shower', 'ewn', 0.12), wall('tv', 'tv', 'ews', 0.75), spot('armchair', 'armchair', 0.3, 0.7, 150), spot('trash', 'trash', 0.65, 0.65), wall('art', 'picture', 'nwe', 0.72), wall('lamp', 'floor_lamp', 'wesn', 0.92)] } },
    grocery: { label: 'Grocery', style: 'shop', min: [6, 5], scenes: {
        looted: [spot('shelf1', 'shelving', 0.3, 0.4, 90), spot('shelf2', 'shelving', 0.62, 0.35), spot('debris', 'debris', 0.45, 0.5), spot('till', 'checkout', 0.78, 0.72, 90), wall('cooler', 'cooler', 'nwe', 0.6), spot('cart', 'cart', 0.5, 0.62, 65), spot('papers', 'papers', 0.6, 0.72), wall('freezer', 'freezer', 'wen', 0.5), spot('trash', 'trash', 0.2, 0.8), wall('sign', 'sign', 'ewn', 0.5), spot('bread', 'bakery', 0.55, 0.62, 0, 0, 0, big)],
        open_late: [spot('shelf', 'shelving', 0.4, 0.4), spot('fruit', 'produce', 0.3, 0.68), spot('till', 'checkout', 0.8, 0.7, 90), wall('cooler', 'cooler', 'nwe', 0.4), wall('freezer', 'freezer', 'ewn', 0.35), spot('bread', 'bakery', 0.55, 0.68), spot('cart', 'cart', 0.7, 0.42, 30), wall('machine', 'machine', 'wen', 0.85), wall('sign', 'sign', 'nwe', 0.8)] } },
    market: { label: 'Hardware and thrift', style: 'shop', min: [6, 5], scenes: {
        thrift: [spot('table', 'packing', 0.32, 0.42), spot('sofa', 'sofa', 0.68, 0.42, 90), spot('coffee', 'coffee_table', 0.55, 0.42, 90), wall('books', 'bookcase', 'nwe', 0.3), wall('wardrobe', 'wardrobe', 'ewn', 0.2), spot('chair', 'armchair', 0.35, 0.72, 200), wall('till', 'counter', 'wes', 0.75), spot('lamp', 'floor_lamp', 0.75, 0.25), wall('art1', 'picture', 'nwe', 0.6), wall('art2', 'picture', 'nwe', 0.7), spot('rug', 'rug_big', 0.6, 0.45)],
        hideout: [spot('rack', 'rack', 0.55, 0.45), wall('bed', 'bed', 'nwe', 0.2), wall('bed2', 'bed', 'enw', 0.2), spot('table', 'cafe_table', 0.3, 0.45), spot('light', 'work_light', 0.42, 0.28, 160), wall('till', 'counter', 'wes', 0.75), spot('papers', 'papers', 0.35, 0.6), wall('power', 'generator', 'new', 0.7), spot('rug', 'rug', 0.3, 0.3), spot('trash', 'trash', 0.75, 0.7)] } },
    diner: { label: 'Diner', style: 'kitchen', min: [6, 5], scenes: {
        lunch: [spot('bar', 'bar', 0.42, 0.38), wall('kitchen', 'kitchen', 'nwe', 0.35), wall('fridge', 'fridge', 'nwe', 0.7), spot('booth1', 'booth', 0.82, 0.42), spot('booth2', 'booth', 0.82, 0.42, 180, 0, 2), spot('mid', 'coffee_table', 0.82, 0.42, 0, 0, 1), spot('table', 'cafe_table', 0.22, 0.72), spot('table2', 'cafe_table', 0.45, 0.75, 30), wall('sign', 'sign', 'nwe', 0.8), wall('art', 'picture', 'ewn', 0.5), wall('plant', 'plant', 'wes', 0.92)],
        lockdown: [spot('bar', 'bar', 0.45, 0.4), wall('kitchen', 'kitchen', 'nwe', 0.6), spot('booth', 'booth', 0.25, 0.7, 90), spot('bags', 'sandbags', 0.75, 0.68), spot('light', 'work_light', 0.78, 0.45, 220), wall('cooler', 'cooler', 'wen', 0.3), spot('debris', 'debris', 0.4, 0.62), spot('table', 'cafe_table', 0.42, 0.74, 60), wall('sign', 'sign', 'enw', 0.5), spot('trash', 'trash', 0.85, 0.25)] } },
    laundry: { label: 'Laundromat', style: 'bath', min: [5, 5], scenes: {
        night_shift: [wall('w1', 'washer', 'n', 0.35), wall('w2', 'washer', 'n', 0.35), wall('w3', 'washer', 'n', 0.35), spot('fold', 'island', 0.5, 0.55), wall('seats', 'waiting', 'wes', 0.65), wall('drinks', 'machine', 'ewn', 0.25), spot('cart', 'cart', 0.72, 0.4, 20), wall('sign', 'sign', 'nwe', 0.75), wall('basin', 'vanity', 'new', 0.85), wall('plant', 'plant_small', 'esw', 0.92), spot('papers', 'papers', 0.3, 0.5)],
        stash: [wall('w1', 'washer', 'new', 0.7), wall('w2', 'washer', 'new', 0.7), spot('pile', 'pallets', 0.4, 0.42), spot('table', 'packing', 0.65, 0.55, 90), wall('till', 'counter', 'wes', 0.6), spot('papers', 'papers', 0.5, 0.65), wall('shelf', 'lab_shelf', 'nwe', 0.2), spot('light', 'work_light', 0.5, 0.3, 160), spot('trash', 'trash', 0.25, 0.7), wall('machine', 'machine', 'ewn', 0.75)] } },
    stock: { label: 'Stock room', style: 'stock', min: [3, 2.4], scenes: { half_empty: [wall('rack', 'rack', 'nwes', 0.3), wall('pallets', 'pallets', 'wens', 0.85), wall('shelf', 'lab_shelf', 'ewsn', 0.5), spot('table', 'packing', 0.5, 0.55, 0, 0, 0, { minArea: 30 }), spot('boxes', 'boxes', 0.7, 0.7), spot('trash', 'trash', 0.3, 0.7), wall('vent', 'vent_grille', 'nwe', 0.7)] } },
    lobby: { label: 'Lobby', style: 'lobby', min: [6, 5], scenes: {
        reception: [spot('desk', 'counter', 0.5, 0.36), spot('seat', 'chair', 0.5, 0.22), wall('sofa', 'sofa', 'wens', 0.62), spot('coffee', 'coffee_table', 0.24, 0.62, 90), spot('chair', 'armchair', 0.76, 0.66, 250), wall('plant', 'plant', 'ews', 0.9), wall('plant2', 'plant', 'wes', 0.9), wall('files', 'bookcase', 'nwe', 0.78), wall('art', 'picture', 'nwe', 0.3), wall('machine', 'machine', 'ewn', 0.3), spot('rug', 'rug_big', 0.3, 0.64, 90)],
        checkpoint: [spot('desk', 'counter', 0.35, 0.42, 90), spot('bags1', 'sandbags', 0.68, 0.45), spot('bags2', 'sandbags', 0.68, 0.45, 90, 2, 1), spot('cordon', 'cordon', 0.5, 0.66), spot('light', 'work_light', 0.78, 0.25, 200), wall('radio', 'generator', 'wen', 0.35), wall('sofa', 'sofa', 'ewn', 0.75), spot('papers', 'papers', 0.45, 0.55), wall('plant', 'plant', 'wes', 0.9), wall('sign', 'sign', 'nwe', 0.5)] } },
    cubicles: { label: 'Open office', style: 'office', min: [5, 4], scenes: {
        overtime: [spot('pod', 'cubicle', 0.32, 0.42), spot('pod2', 'cubicle', 0.32, 0.42, 0, 2, 0), wall('sofa', 'sofa', 'ewn', 0.6), spot('coffee', 'coffee_table', 0.72, 0.6, 90), wall('files', 'bookcase', 'wens', 0.25), wall('cooler', 'machine', 'enw', 0.15), spot('papers', 'papers', 0.55, 0.66), wall('plant', 'plant', 'nwes', 0.92), wall('art', 'picture', 'ewn', 0.6), spot('desk', 'desk', 0.3, 0.8, 0, 0, 0, big)],
        war_room: [spot('map1', 'desk', 0.45, 0.45), spot('map2', 'desk', 0.45, 0.45, 180, 0, 1), spot('seat1', 'chair', 0.45, 0.45, 0, -0.5, -0.8), spot('seat2', 'chair', 0.45, 0.45, 180, 0.6, 1.9), wall('radio', 'console', 'ewn', 0.5), spot('light', 'work_light', 0.7, 0.35, 210), wall('files', 'bookcase', 'wens', 0.3), wall('servers', 'servers', 'nwe', 0.8), spot('papers', 'papers', 0.35, 0.68), wall('art', 'picture', 'nwe', 0.35), wall('cooler', 'machine', 'wen', 0.75)] } },
    meeting: { label: 'Meeting room', style: 'office', min: [4, 4], scenes: {
        board: [spot('desk1', 'desk', 0.5, 0.42), spot('desk2', 'desk', 0.5, 0.42, 180, 0, 1), spot('seat1', 'chair', 0.5, 0.42, 0, -0.6, -0.8), spot('seat2', 'chair', 0.5, 0.42, 0, 0.6, -0.75), spot('seat3', 'chair', 0.5, 0.42, 180, 0.4, 1.85), wall('files', 'bookcase', 'wens'), wall('sofa', 'sofa', 'senw', 0.2), wall('plant', 'plant', 'ewns', 0.9), wall('screen', 'tv', 'ewn', 0.45), wall('art', 'picture', 'nwe', 0.4), spot('rug', 'rug_big', 0.5, 0.48)],
        shredded: [spot('desk1', 'desk', 0.4, 0.42, 90), spot('seat1', 'chair', 0.55, 0.5, 40), wall('files', 'bookcase', 'nwes', 0.7), spot('papers', 'papers', 0.5, 0.65), spot('papers2', 'papers', 0.6, 0.35, 90), wall('servers', 'servers', 'ewn', 0.3), spot('trash', 'trash', 0.72, 0.6), wall('sofa', 'sofa', 'wens', 0.75), spot('coffee', 'coffee_table', 0.3, 0.78), wall('art', 'picture', 'nwe', 0.3), wall('plant', 'plant', 'nesw', 0.92)] } },
    classroom: { label: 'Classroom', style: 'classroom', min: [5, 4], scenes: {
        story_time: [wall('teacher', 'desk', 'n', 0.4, { off: 0.9 }), spot('rug', 'rug_big', 0.5, 0.62), spot('desk1', 'school_desk', 0.22, 0.52, 90), spot('desk2', 'school_desk', 0.78, 0.52, 270), spot('desk3', 'school_desk', 0.35, 0.82), wall('books', 'bookcase', 'ewn', 0.2), wall('lockers', 'lockers', 'wen', 0.75), wall('plant', 'plant', 'nwe', 0.92), wall('art1', 'picture', 'nwe', 0.55), wall('art2', 'picture', 'nwe', 0.68), wall('art3', 'picture', 'ewn', 0.55), spot('papers', 'papers', 0.6, 0.72)],
        shelter: [spot('desk1', 'school_desk', 0.6, 0.6), spot('desk2', 'school_desk', 0.6, 0.6, 0, 1, 0), spot('bags', 'sandbags', 0.6, 0.6, 0, -2, 0), wall('bed', 'bed', 'nwe', 0.2), wall('aid', 'aid', 'nwe', 0.35), wall('lockers', 'lockers', 'nwe', 0.6), spot('light', 'work_light', 0.4, 0.38, 170), wall('books', 'bookcase', 'ewn', 0.6), spot('rug', 'rug', 0.35, 0.45), wall('art', 'picture', 'ewn', 0.3), spot('trash', 'trash', 0.8, 0.3)] } },
    ward: { label: 'Hospital ward', style: 'ward', min: [5, 4], scenes: {
        emergency: [wall('bed', 'bed', 'nwe', 0.3), wall('monitor', 'lab_fridge', 'nwe', 0.45), spot('station', 'counter', 0.5, 0.58), spot('seat', 'chair', 0.5, 0.72, 180), wall('basin', 'vanity', 'wens', 0.35), wall('bed2', 'bed', 'nwe', 0.72), spot('screen', 'screen', 0.5, 0.25, 90, 0, 0), wall('aid', 'aid', 'ewn', 0.6), spot('trolley', 'gurney', 0.24, 0.72), spot('papers', 'papers', 0.62, 0.72), wall('shelf', 'lab_shelf', 'wen', 0.75), wall('sign', 'sign', 'nwe', 0.5)],
        quarantine: [spot('bed', 'gurney', 0.5, 0.42, 90), spot('screen', 'screen', 0.5, 0.42, 90, -2, 0), spot('cordon', 'cordon', 0.5, 0.7), spot('light', 'work_light', 0.72, 0.35, 210), wall('servers', 'lab_fridge', 'nwe', 0.3), wall('bench', 'lab_bench', 'nwe', 0.62), wall('basin', 'vanity', 'wens', 0.7), wall('aid', 'aid', 'ewn', 0.4), wall('vent', 'vent_grille', 'nwe', 0.2), spot('trash', 'trash', 0.25, 0.72)] } },
    waiting: { label: 'Clinic waiting room', style: 'ward', min: [5, 4], scenes: {
        quiet: [spot('desk', 'counter', 0.5, 0.32), spot('seat', 'chair', 0.5, 0.18), spot('seats', 'waiting', 0.28, 0.66), wall('tv', 'tv', 'ewn', 0.6), wall('plant', 'plant', 'wes', 0.9), wall('machine', 'machine', 'wen', 0.35), spot('coffee', 'coffee_table', 0.28, 0.82), wall('shelf', 'lab_shelf', 'nwe', 0.82), wall('art', 'picture', 'nwe', 0.3), spot('papers', 'papers', 0.55, 0.62), wall('sign', 'sign', 'nwe', 0.5)],
        overflow: [spot('desk', 'counter', 0.62, 0.32), spot('bed', 'gurney', 0.28, 0.48), spot('screen', 'screen', 0.28, 0.48, 0, 0, 1.2), spot('seats', 'waiting', 0.78, 0.64, 90), wall('aid', 'aid', 'wen', 0.25), spot('debris', 'debris', 0.45, 0.65), wall('machine', 'machine', 'ewn', 0.3), wall('plant', 'plant', 'wes', 0.9), wall('basin', 'vanity', 'nwe', 0.25), wall('sign', 'sign', 'nwe', 0.6)] } },
    lab: { label: 'Laboratory', style: 'ward', min: [5, 4], scenes: {
        experiment: [spot('crystal', 'crystal', 0.5, 0.45), spot('bench1', 'console', 0.5, 0.45, 90, -3, 0), spot('bench2', 'console', 0.5, 0.45, 270, 3, 0), wall('servers', 'servers', 'nwes', 0.25), wall('bench', 'lab_bench', 'nwe', 0.62), spot('cracks', 'cracks', 0.55, 0.6), wall('fridge', 'lab_fridge', 'ewn', 0.8), spot('light', 'work_light', 0.68, 0.72, 320), wall('sign', 'sign', 'nwe', 0.45), wall('desk', 'desk', 'ewn', 0.75, big)],
        containment: [spot('core', 'rift_core', 0.5, 0.46), spot('post1', 'console', 0.5, 0.46, 90, -3, 0), wall('servers', 'servers', 'nwes', 0.7), wall('bench', 'lab_bench', 'nwe', 0.3), spot('trolley', 'gurney', 0.78, 0.72), wall('fridge', 'lab_fridge', 'ewn', 0.8), wall('power', 'generator', 'wen', 0.75), spot('cracks', 'cracks', 0.5, 0.7), spot('light', 'work_light', 0.3, 0.76, 30), spot('papers', 'papers', 0.66, 0.6), wall('sign', 'sign', 'nwe', 0.5)],
        evacuated: [spot('bench', 'lab_bench', 0.42, 0.48), wall('servers', 'servers', 'nwes', 0.65), wall('shelf', 'lab_shelf', 'nwe', 0.25), wall('desk', 'desk', 'wens', 0.35), spot('papers', 'papers', 0.5, 0.68), spot('chair', 'chair', 0.66, 0.4, 60), wall('fridge', 'lab_fridge', 'ewn', 0.3), spot('table', 'packing', 0.75, 0.68, 90), spot('trash', 'trash', 0.25, 0.75), wall('vent', 'vent_grille', 'nwe', 0.45)] } },
    workshop: { label: 'Garage workshop', style: 'garage', min: [6, 6], scenes: {
        repair: [spot('car', 'sedan', 0.3, 0.5, 90, 0, 0, { minArea: 56 }), wall('wall', 'pegboard', 'nwe', 0.7), wall('bench', 'workbench', 'nwe', 0.45), wall('tools', 'tools', 'ewn', 0.3), wall('drum', 'barrel', 'enw', 0.6), wall('drum2', 'barrel', 'enw', 0.6), spot('spool', 'spool', 0.62, 0.5), spot('parts', 'parts', 0.7, 0.68), spot('trash', 'trash', 0.85, 0.8), wall('sign', 'sign', 'nwe', 0.25), wall('pump', 'machine', 'wen', 0.8)],
        chop_shop: [spot('car', 'pickup', 0.7, 0.45, 90, 0, 0, { minArea: 56 }), spot('parts', 'parts', 0.32, 0.52), wall('wall', 'pegboard', 'wne', 0.4), wall('drum1', 'barrel', 'nwe', 0.12), wall('tools', 'tools', 'nwe', 0.35), spot('light', 'work_light', 0.45, 0.32, 160), wall('power', 'generator', 'nwe', 0.55), spot('boxes', 'boxes', 0.25, 0.75), spot('stool', 'stool', 0.4, 0.68), wall('vent', 'vent_grille', 'nwe', 0.6)] } },
    carport: { label: 'Home garage', style: 'garage', lamp: 'ceiling_lamp', min: [5, 5], scenes: {
        weekday: [spot('car', 'sedan', 0.24, 0.52, 90), wall('wall', 'pegboard', 'nwe', 0.3), wall('bench', 'workbench', 'enw', 0.4), wall('wash', 'washer', 'wen', 0.2), wall('spare', 'boxes', 'ewn', 0.85), wall('drum', 'barrel', 'wen', 0.75), spot('trash', 'trash', 0.86, 0.3)],
        band_practice: [wall('power', 'generator', 'nwe', 0.35), spot('rug', 'rug_big', 0.5, 0.5, 90), spot('stool', 'stool', 0.5, 0.4), wall('sofa', 'sofa', 'wen', 0.6), spot('amps', 'crates', 0.52, 0.3), wall('shelf', 'lab_shelf', 'enw', 0.35), spot('light', 'floor_lamp', 0.2, 0.2), wall('art', 'picture', 'nwe', 0.6), spot('papers', 'papers', 0.62, 0.62)],
        moving_out: [spot('crates', 'crates', 0.42, 0.42), spot('pallets', 'pallets', 0.7, 0.6), wall('freezer', 'freezer', 'nwe', 0.5), wall('wardrobe', 'wardrobe', 'ewn', 0.3), spot('chair', 'armchair', 0.3, 0.7, 200), wall('bench', 'workbench', 'wen', 0.35), spot('boxes', 'boxes', 0.55, 0.72), spot('trash', 'trash', 0.82, 0.8)] } },
    store: { label: 'Warehouse', style: 'stock', min: [6, 6], scenes: {
        delivery: [spot('rack1', 'rack', 0.35, 0.3), spot('rack2', 'rack', 0.72, 0.55, 90), spot('belt', 'conveyor', 0.35, 0.6), spot('load', 'pallets', 0.35, 0.6, 0, 3, 0), spot('lift', 'forklift', 0.62, 0.8, 90, 0, 0, { minArea: 56 }), wall('desk', 'packing', 'ewn', 0.2), wall('pallets', 'pallets', 'ews', 0.8, big), spot('boxes', 'boxes', 0.55, 0.75), wall('sign', 'sign', 'nwe', 0.5), spot('crates', 'crates', 0.8, 0.8, 0, 0, 0, big), wall('vent', 'vent_grille', 'wen', 0.6)],
        smugglers: [spot('rack', 'rack', 0.5, 0.4), spot('table', 'packing', 0.28, 0.62), spot('goods', 'crates', 0.72, 0.62, 90), spot('light', 'work_light', 0.22, 0.45, 160), wall('bed', 'bed', 'new', 0.85), wall('drum', 'barrel', 'wen', 0.2), spot('papers', 'papers', 0.4, 0.74), wall('power', 'generator', 'nwe', 0.25), spot('stool', 'stool', 0.3, 0.76), spot('chair', 'armchair', 0.72, 0.28, 200, 0, 0, big), wall('shelf', 'lab_shelf', 'ewn', 0.55)] } },
    canteen: { label: 'Canteen', style: 'classroom', min: [6, 5], scenes: {
        lunch_break: [wall('bar', 'kitchen', 'nwe', 0.35), wall('fridge', 'fridge', 'nwe', 0.65), spot('serve', 'bakery', 0.35, 0.36), spot('table1', 'dining', 0.35, 0.68), spot('table2', 'dining', 0.74, 0.55, 90), wall('lockers', 'lockers', 'ewn', 0.3), wall('machine', 'machine', 'wen', 0.75), wall('plant', 'plant', 'esw', 0.92), wall('art', 'picture', 'ewn', 0.6), spot('papers', 'papers', 0.55, 0.6)],
        field_hospital: [spot('bed1', 'bed', 0.32, 0.45), spot('bed2', 'gurney', 0.32, 0.45, 90, 2, 0), spot('screen', 'screen', 0.32, 0.45, 90, 1, 0), wall('bar', 'kitchen', 'nwe', 0.6), wall('aid', 'aid', 'ewn', 0.4), spot('light', 'work_light', 0.62, 0.35, 200), spot('table', 'dining', 0.72, 0.68), wall('lockers', 'lockers', 'wen', 0.75), spot('papers', 'papers', 0.5, 0.72), wall('shelf', 'lab_shelf', 'ewn', 0.65), spot('trash', 'trash', 0.2, 0.75)] } }
});
export const sceneOf = room => { const { scenes } = ROOM_SETS[room.set]; return scenes[room.scene] ? room.scene : Object.keys(scenes)[0]; };

const r2 = v => Math.round(v * 100) / 100;
const hit = (a, b, g = 0) => a[0] < b[2] + g && b[0] < a[2] + g && a[1] < b[3] + g && b[1] < a[3] + g;
const snap = (v, size) => (Math.max(1, Math.round(size)) % 2 ? Math.floor(v) + 0.5 : Math.round(v));
const turn = { n: 0, e: 90, s: 180, w: -90 };
const sizeOf = kind => PROPS[kind].size;
const box = (x, y, kind, yaw) => { const [w, d] = sizeOf(kind), t = yaw * Math.PI / 180, c = Math.abs(Math.cos(t)), n = Math.abs(Math.sin(t)), a = (w * c + d * n) / 2, b = (w * n + d * c) / 2; return [x - a, y - b, x + a, y + b]; };

export const GRID = [-0.42, 0, 0.42].flatMap(u => [-0.42, 0, 0.42].map(v => [u, v]));
export function overGap({ kind, x, y, yaw = 0 }, gap, wide = 1) {
    const [w, d] = PROPS[kind]?.size || [0.6, 0.6], a = yaw * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return GRID.map(([u, v]) => [u * wide, v * wide]).filter(([u, v]) => gap(x + u * w * c - v * d * s, y + u * w * s + v * d * c)).length;
}
function blockers(b, level, floors, areaAt, anchorOf) {
    const f = floors[level], doors = [], panes = [], solid = [], walls = [];
    for (const o of b.openings || []) if ((o.level || 0) === level) {
        const def = { ...OPENINGS[o.kind], ...(o.w ? { w: o.w } : {}), ...(o.sill != null ? { sill: o.sill } : {}) }, block = (b.blocks || []).find(k => k.id === o.block); if (!block) continue;
        const p = anchorOf(block, o); (def.sill < 0.1 && def.fill !== 'glass' ? doors : panes).push({ p, w: def.w });
    }
    for (const w of b.walls || []) if ((w.level || 0) === level && w.path.length === 2) {
        const [a, e] = w.path, L = G.dist(a, e); if (!w.height || w.height >= 2) walls.push([a, e]);
        solid.push([Math.min(a[0], e[0]) - 0.1, Math.min(a[1], e[1]) - 0.1, Math.max(a[0], e[0]) + 0.1, Math.max(a[1], e[1]) + 0.1]);
        for (const o of w.openings || []) doors.push({ p: G.lerp(a, e, o.at ?? 0.5), w: o.w || OPENINGS[o.kind].w }); void L;
    }
    for (const s of b.stairs || []) {
        const from = s.h0 != null ? s.h0 : floors[s.level || 0], to = s.h1 != null ? s.h1 : floors[(s.level || 0) + 1]; if (to < f - 0.3 || from > f + 0.3) continue;
        if (s.kind === 'spiral') { solid.push([s.x - 2.3, s.y - 2.3, s.x + 2.3, s.y + 2.3]); continue; }
        const run = s.run ?? (to - from) / 0.8, w = (s.width || 1.4) / 2 + 0.25, ring = G.place([[-1.3, -w], [run + 1.3, -w], [run + 1.3, w], [-1.3, w]], { x: s.x, y: s.y, rot: s.yaw || 0 });
        solid.push([Math.min(...ring.map(p => p[0])), Math.min(...ring.map(p => p[1])), Math.max(...ring.map(p => p[0])), Math.max(...ring.map(p => p[1]))]);
    }
    for (const h of b.hatches || []) if ((h.level ?? 1) === level) { const pts = h.points || (h.r ? [[h.x - h.r, h.y - h.r], [h.x + h.r, h.y + h.r]] : h.rects ? h.rects.flatMap(([x, y, w, d]) => [[x, y], [x + w, y + d]]) : [[h.x, h.y], [h.x + h.w, h.y + h.d]]); solid.push([Math.min(...pts.map(p => p[0])) - 1.1, Math.min(...pts.map(p => p[1])) - 1.1, Math.max(...pts.map(p => p[0])) + 1.1, Math.max(...pts.map(p => p[1])) + 1.1]); }
    for (const p of b.props || []) { const def = PROPS[p.kind], h = p.h ?? floors[p.level || 0]; if (def && p.kind !== 'piece' && def.mat && Math.abs(h - f) < 0.5) solid.push(box(p.x, p.y, p.kind, p.yaw || 0)); }
    return { ways: zones(b, level), doors, panes, solid, walls, area: areaAt(level) };
}

export function layoutRoom(b, room, floors, areaAt, anchorOf, taken = [], gap = () => false) {
    const set = ROOM_SETS[room.set]; if (!set) return [];
    const level = room.level || 0, k = blockers(b, level, floors, areaAt, anchorOf), out = [], { x, y, w, d } = room, own = [...taken];
    const inside = (px, py) => G.pointInArea(k.area, px, py), backed = (px, py, n) => !inside(px + n[0] * 0.45, py + n[1] * 0.45) || k.walls.some(([a, e]) => { const L = G.dist(a, e), t = ((px - a[0]) * (e[0] - a[0]) + (py - a[1]) * (e[1] - a[1])) / L / L; return t > -0.02 && t < 1.02 && G.dist(G.lerp(a, e, t), [px, py]) < 0.4; });
    const free = (q, tall, near = 0.05) => [[q[0], q[1]], [q[2], q[1]], [q[2], q[3]], [q[0], q[3]], [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2]].every(p => inside(...p)) && GRID.every(([u, v]) => !gap((q[0] + q[2]) / 2 + u * (q[2] - q[0]), (q[1] + q[3]) / 2 + v * (q[3] - q[1]))) && !k.solid.some(s => hit(q, s)) && !own.some(s => hit(q, s, near)) && !k.ways.some(o => hit(q, o)) && !(tall && k.panes.some(o => hit(q, [o.p[0] - o.w / 2, o.p[1] - o.w / 2, o.p[0] + o.w / 2, o.p[1] + o.w / 2]) && Math.min(Math.abs(q[0] - o.p[0]), Math.abs(q[2] - o.p[0]), Math.abs(q[1] - o.p[1]), Math.abs(q[3] - o.p[1])) < 0.5));
    const sides = { n: { from: [x, y], u: [1, 0], n: [0, -1], L: w }, s: { from: [x, y + d], u: [1, 0], n: [0, 1], L: w }, w: { from: [x, y], u: [0, 1], n: [-1, 0], L: d }, e: { from: [x + w, y], u: [0, 1], n: [1, 0], L: d } };
    const cells = []; for (let cy = Math.floor(y); cy < y + d; cy++) for (let cx = Math.floor(x); cx < x + w; cx++) if (inside(cx + 0.5, cy + 0.5)) cells.push([cx, cy]);
    const cut = extra => {
        const all = extra ? [...own, extra] : own, left = new Set(cells.filter(([cx, cy]) => !all.some(q => cx + 0.5 > q[0] - 0.3 && cx + 0.5 < q[2] + 0.3 && cy + 0.5 > q[1] - 0.3 && cy + 0.5 < q[3] + 0.3)).map(c => c.join())), total = left.size; let best = 0;
        while (left.size) { const first = left.values().next().value, queue = [first]; left.delete(first); for (let i = 0; i < queue.length; i++) { const [cx, cy] = queue[i].split(',').map(Number); for (const n of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) if (left.delete(n.join())) queue.push(n.join()); } best = Math.max(best, queue.length); }
        return total - best;
    };
    const roomy = q => cut(q) <= Math.max(1, cut());
    const hung = [], placed = new Map(), moved = room.move || {}, hidden = new Set(room.hide || []);
    const drop = (item, id, px, py, yaw) => {
        if (hidden.has(id) || hidden.has(item.id)) return; const m = moved[id], q = { id, kind: item.kind, x: r2(px + (m?.[0] || 0)), y: r2(py + (m?.[1] || 0)), yaw: ((yaw + (m?.[2] || 0)) % 360 + 360) % 360, level };
        out.push(q); if (PROPS[item.kind].mat) own.push(box(q.x, q.y, q.kind, q.yaw)); placed.set(id, q); if (!placed.has(item.id)) placed.set(item.id, q);
    };
    const onWall = (item, id, side, t, gap) => {
        const s = sides[side], [pw, pd, tall] = sizeOf(item.kind), wide = Math.max(pw, 0.4), deep = Math.max(pd, 0.4), off = 0.28 + deep / 2 + (item.off || 0);
        const cx = s.from[0] + s.u[0] * t - s.n[0] * off, cy = s.from[1] + s.u[1] * t - s.n[1] * off, edge = v => [s.from[0] + s.u[0] * v, s.from[1] + s.u[1] * v];
        if (t < wide / 2 + 0.25 || t > s.L - wide / 2 - 0.25) return false;
        const flat = side === 'n' || side === 's', q = flat ? [cx - wide / 2, cy - deep / 2, cx + wide / 2, cy + deep / 2] : [cx - deep / 2, cy - wide / 2, cx + deep / 2, cy + wide / 2];
        if (![t - wide / 2 + 0.1, t, t + wide / 2 - 0.1].every(v => backed(...edge(v), s.n)) || (PROPS[item.kind].hang ? k.doors.concat(k.panes).some(o => hit(q, [o.p[0] - o.w / 2, o.p[1] - o.w / 2, o.p[0] + o.w / 2, o.p[1] + o.w / 2])) || hung.some(h => Math.hypot(h[0] - cx, h[1] - cy) < 0.95) : !free(q, tall > 1.2, gap) || (PROPS[item.kind].mat && !roomy(q)))) return false;
        if (PROPS[item.kind].hang) { hung.push([cx, cy]); drop(item, id, cx + s.n[0] * 0.15, cy + s.n[1] * 0.15, turn[side]); return true; }
        drop(item, id, cx, cy, turn[side]); return true;
    };
    const now = sceneOf(room), others = Object.keys(set.scenes).filter(k => k !== now), more = w * d >= 85 && others.length ? set.scenes[others[0]].filter(q => PROPS[q.kind].mat && !set.scenes[now].some(o => o.kind === q.kind)).slice(0, 7).map(q => ({ ...q, id: `more_${q.id}`, faces: null, ...(q.spot ? { spot: [q.spot[0] < 0.5 ? 0.14 : 0.86, q.spot[1] < 0.5 ? 0.3 : 0.74] } : { at: 1 - q.at }) })) : [];
    for (const item of [...set.scenes[now], ...more]) {
        if (item.minArea && w * d < item.minArea) continue;
        if (item.sides) {
            const n = item.repeat || 1, size = sizeOf(item.kind)[0], wide = item.spread || Math.max(1, Math.round(size)); let done = 0;
            for (const side of item.sides) {
                if (done >= n) break; const L = sides[side].L, want = item.at * L; let near = null;
                for (let j = 0; j <= Math.ceil(L * 2) && done < (item.alternate ? Math.ceil((n * (item.sides.indexOf(side) + 1)) / 2) : n); j++) {
                    const from = sides[side].from[side === 'n' || side === 's' ? 0 : 1], t = snap(from + want + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 0.5, size) - from; if (near && Math.min(...near.map(v => Math.abs(v - t))) < wide - 0.01) continue;
                    if (onWall(item, n > 1 ? `${item.id}${done + 1}` : item.id, side, t, n > 1 ? -0.02 : undefined)) { done++; (near ||= []).push(t); }
                }
            }
        } else {
            const face = item.faces && placed.get(item.faces); let yaw = item.yaw, px = x + w * item.spot[0] + (item.shift?.[0] || 0), py = y + d * item.spot[1] + (item.shift?.[1] || 0);
            if (face) { const a = (face.yaw - 180) * Math.PI / 180, back = 2.5; px = face.x + Math.sin(a) * back * 1; py = face.y - Math.cos(a) * back; yaw = face.yaw + 180; }
            const [iw, id] = sizeOf(item.kind), flat = Math.round(yaw / 90) % 2 === 0; if (PROPS[item.kind].mat) { px = snap(px, flat ? iw : id); py = snap(py, flat ? id : iw); }
            if (!PROPS[item.kind].mat) { const to = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]].find(([dx, dy]) => inside(px + dx, py + dy) && !overGap({ kind: item.kind, x: px + dx, y: py + dy, yaw }, gap, 1.35)); if (!to) continue; px += to[0]; py += to[1]; if (inside(px, py) && (/rug|papers|debris|cracks|cordon/.test(item.kind) || !own.some(q => px > q[0] - 0.2 && px < q[2] + 0.2 && py > q[1] - 0.2 && py < q[3] + 0.2))) drop(item, item.id, px, py, yaw); continue; }
            for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0]]) if (free(box(px + dx, py + dy, item.kind, yaw), sizeOf(item.kind)[2] > 1.2) && roomy(box(px + dx, py + dy, item.kind, yaw))) { drop(item, item.id, px + dx, py + dy, yaw); break; }
        }
    }
    return out;
}
