import { COMPLEXES } from './Complexes.js';

const m = (kind, a, b, c, o = {}) => ({ kind, art: [a, b || a, c || b || a], ...o }), [W, D] = COMPLEXES.complex.size;
const TREES = ['tree_oak', 'tree_round', 'tree_birch'], YARDS = ['unload', 'camp', 'dig', 'oak', 'crashed'];
const site = (size, w, each = () => ({})) => ({ size: { width: W, depth: D, outside: 'streets', ...size }, make(s) { const o = { trees: TREES, yards: YARDS, ...w, ...each(s) }; s.leafy = o.leaves || s.leafy; COMPLEXES.complex.make(s, o); } });

export const LARGE_SITES = {
    power_station: site({ skin: 'brick', surface: 'gravel', outsideTrees: ['tree_oak', 'tree_birch'] }, {
        facility: 'powerhouse', build: [['garage', { w: 14 }], ['depot', { w: 14 }], ['office', { skin: 'brick' }]], west: ['channel', 'tanks'], north: ['rail', 'bank'], south: ['rise', 'park'], high: 'lawn', stream: 'water', bridge: 'metal', prize: 'the switching codes',
        words: { hold: 'Take the turbine hall and hold it.', recover: 'Bring the switching codes out of the control room.', extract: 'Get three soldiers out through the far side.' }
    }),
    harbor: site({ skin: 'industrial', surface: 'concrete', outside: 'sea' }, {
        facility: 'works', site: { name: 'Dock works' }, build: [['depot', { w: 14, name: 'Warehouse' }], ['garage', { w: 14 }]], west: ['channel', 'tanks'], north: ['rail', 'alley'], south: ['sea'], bridge: 'metal', trees: [], yards: ['unload', 'camp', 'dig'], prize: 'the cargo manifest',
        words: { hold: 'Take the assembly hall and hold it.', recover: 'Bring the cargo manifest out of the upstairs office.', extract: 'Get three soldiers onto the barge.' }
    }),
    airfield: site({ skin: 'downtown', surface: 'concrete', outside: 'hills' }, {
        facility: 'concourse', site: { name: 'Airport terminal' }, build: [['hangar', { w: 16, d: 12 }], ['depot', { w: 14, d: 11 }]], west: ['tanks', 'terrace'], north: ['alley', 'bank'], south: ['runway'], trees: [], yards: ['unload', 'fuel', 'camp', 'dig'], prize: 'the flight log',
        words: { hold: 'Take the check-in hall and hold it.', recover: 'Bring the flight log out of the tower office upstairs.', extract: 'Cross the runway and reach the far end with three soldiers.' }
    }),
    medical_district: site({ skin: 'suburb', surface: 'lawn' }, {
        facility: 'infirmary', site: { skin: 'downtown' }, build: [['clinic', {}], ['office', { skin: 'civic' }]], small: [['shop', { w: 11, kind: 'market' }]], west: ['terrace', 'channel'], north: ['alley', 'bank'], south: ['park', 'parking'], yards: ['camp', 'oak', 'picnic', 'crashed'], prize: 'the patient files',
        words: { hold: 'Take the main lobby and hold it.', recover: 'Bring the patient files out of the operating wing upstairs.', extract: 'Get three soldiers out past the ambulances.' }
    }),
    school_campus: site({ skin: 'brick', surface: 'lawn', outsideTrees: ['tree_oak', 'tree_round'] }, {
        facility: 'academy', build: ['hall', ['market', { name: 'Corner market' }], ['shop', { w: 11, kind: 'diner' }]], west: ['terrace', 'tanks'], north: ['bank', 'alley'], south: ['park', 'parking'], yards: ['oak', 'picnic', 'camp', 'crashed'], prize: 'the staff register',
        words: { hold: 'Take the gym and hold it.', recover: 'Bring the staff register out of the upstairs office.', extract: 'Get three soldiers off the campus.' }
    }),
    data_centre: site({ skin: 'industrial', surface: 'gravel', outside: 'hills', outsideTrees: ['tree_conifer', 'boulder'] }, {
        facility: 'archive', build: [['garage', { w: 14, skin: 'industrial' }], ['office', { skin: 'downtown' }], ['depot', { w: 14 }]], west: ['tanks', 'terrace'], north: ['bank', 'rail'], south: ['rise', 'park'], high: 'lawn', trees: ['tree_conifer', 'tree_birch'], leaves: ['conifer', 'tree_birch'], prize: 'the server keys',
        words: { hold: 'Take the server hall and hold it.', recover: 'Bring the server keys out of the upstairs office.', extract: 'Get three soldiers out on the far side.' }
    }),
    abbey: site({ skin: 'civic', surface: 'lawn', outside: 'hills', outsideTrees: ['tree_oak', 'tree_conifer'] }, {
        facility: 'abbey', build: ['hall', 'townhouse', ['office', { skin: 'civic' }]], west: ['terrace', 'channel'], north: ['bank'], south: ['rise', 'park'], edge: 'stone', bridge: 'boards', yards: ['camp', 'oak', 'dig'], mark: m('statue', 'ashlar:grey', 'ashlar:grey', 'brushed:brass'), more: [m('bell', 'brushed:brass', 'wood:walnut')], prize: 'the old ledger',
        words: { hold: 'Take the nave and hold it.', recover: 'Bring the ledger down from the organ loft.', extract: 'Get three soldiers out over the far bank.' }
    }),
    stadium: site({ skin: 'downtown', surface: 'paving' }, {
        facility: 'arena', build: [['mall', { skin: 'downtown' }], ['market', {}], ['office', { skin: 'downtown' }]], west: ['terrace', 'channel'], north: ['alley', 'bank'], south: ['parking', 'park'], high: 'lawn', yards: ['market', 'crashed', 'unload', 'camp'], prize: 'the camera tapes',
        words: { hold: 'Take the floor of the arena and hold it.', recover: 'Bring the camera tapes out of the control desk upstairs.', extract: 'Get three soldiers out through the car park.' }
    }),
    bus_depot: site({ skin: 'brick', surface: 'concrete' }, {
        facility: 'garages', build: [['garage', { w: 14 }], ['motel', {}], ['depot', { w: 14 }]], west: ['channel', 'tanks'], north: ['alley', 'rail'], south: ['rise', 'parking'], bridge: 'metal', trees: ['tree_birch', 'tree_round'], yards: ['fuel', 'unload', 'crashed', 'camp'], prize: 'the route maps',
        words: { hold: 'Take the bus hall and hold it.', recover: 'Bring the route maps out of the upstairs office.', extract: 'Get three soldiers out on the far side.' }
    }),
    research_campus: site({ skin: 'lab', surface: 'lawn', outside: 'plain', outsideTrees: ['tree_birch', 'tree_conifer'] }, {
        facility: 'institute', build: [['podlab', {}], ['clinic', {}], ['office', { skin: 'downtown' }]], west: ['terrace', 'tanks'], north: ['bank', 'alley'], south: ['park', 'rise'], yards: ['camp', 'dig', 'oak', 'unload'], prize: 'the core data',
        words: { hold: 'Take the core hall and hold it.', recover: 'Bring the core data out of the upstairs laboratory.', extract: 'Get three soldiers off the campus.' }
    })
};
