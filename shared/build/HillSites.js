import { HEIGHTS } from './Heights.js';
import { maker } from './LayoutKit.js';

const m = (kind, a, b, c, o = {}) => ({ kind, art: [a, b || a, c || b || a], ...o });
const climb = (layout, size, w, each = () => ({})) => ({ grow: { keep: HEIGHTS[layout].grow || {}, build: [...w.build, ...(w.small || [])].map(maker), yards: w.yards }, size: { width: HEIGHTS[layout].size[0], depth: HEIGHTS[layout].size[1], ...size }, make(s) { const o = { ...w, ...each(s) }; s.leafy = o.leaves || s.leafy; if (o.ground) s.map.surface = o.ground; HEIGHTS[layout].make(s, o); } });

export const HILL_SITES = {
    hillside: climb('hillside', { skin: 'suburb', surface: 'paving', outside: 'hills', outsideTrees: ['tree_oak', 'tree_round', 'tree_birch'] }, {
        build: ['home', 'townhouse', ['shop', { w: 10 }]], slope: { skin: 'suburb', kind: 'home', second: 'shop', third: 'home' }, pit: 'soil', high: 'lawn', bridge: 'boards', yards: ['oak', 'picnic', 'crashed', 'unload', 'camp'], trees: ['tree_oak', 'tree_round', 'tree_birch'], stories: ['roadblock', 'supply', 'crash'],
        prize: 'the field radio', words: { hold: 'Hold the top of the hill for three rounds.', extract: 'Bring three soldiers down to the lower lane.', recover: 'Recover the field radio from the house on the top terrace.' }
    }, s => ({ slope: { skin: s.pick(['suburb', 'timber', 'civic']), kind: 'home', second: s.pick(['shop', 'inn']), third: s.pick(['old', 'home']) } })),
    mountain: climb('ravine', { skin: 'timber', surface: 'lawn', outside: 'hills', outsideTrees: ['tree_conifer', 'tree_conifer', 'boulder'], outsideGap: 4 }, {
        build: [['home', { skin: 'timber' }], ['shop', { w: 10, skin: 'timber', kind: 'market' }], 'cabin'], slope: { skin: 'timber', kind: 'inn', second: 'home' }, pit: 'gravel', stream: 'water', ledge: 'gravel', bridge: 'boards', edge: true, yards: ['camp', 'unload', 'oak', 'dig'], trees: ['tree_conifer', 'tree_conifer', 'tree_birch'], leaves: ['conifer', 'conifer', 'tree_birch'], more: [m('stump', 'bark:brown', 'wood:oak')],
        prize: 'the survey maps', words: { hold: 'Cross the gorge and hold the upper meadow.', extract: 'Cross the gorge and bring three soldiers to the upper meadow.', recover: 'Recover the survey maps from the far side of the gorge.' }
    }, s => (s.chance(0.35) ? { ground: 'snow', high: 'snow', ledge: 'snow', pit: 'snow' } : {})),
    open_mine: climb('quarry', { skin: 'industrial', surface: 'gravel', outside: 'hills', outsideTrees: ['boulder', 'tree_conifer'], outsideGap: 6 }, {
        build: [['depot', { w: 13 }], ['garage', { w: 12, d: 9, skin: 'industrial', name: 'Workshop' }], ['office', { skin: 'industrial', w: 12 }]], slope: { skin: 'industrial', kind: 'works', roof: 'flat', name: 'Winding house' }, pit: 'soil', bridge: 'metal', yards: ['unload', 'dig', 'fuel', 'camp'], trees: ['tree_conifer'], leaves: ['conifer'], mark: m('turbine', 'painted_metal:#c79a34', 'brushed:dark'), more: [m('tank', 'corrugated:grey', 'brushed:steel', 'painted_metal:#a8402f')],
        prize: 'the core samples', words: { hold: 'Go down to the pit floor and hold it.', extract: 'Reach the far end of the haul road with three soldiers.', recover: 'Recover the core samples from the works on the pit floor.' }
    }),
    hill_fort: climb('citadel', { skin: 'civic', surface: 'lawn', outside: 'hills', outsideTrees: ['tree_oak', 'tree_conifer', 'boulder'] }, {
        build: [['townhouse', {}], ['home', { skin: 'civic' }], 'hall'], small: [['home', { skin: 'civic' }]], slope: { skin: 'civic', kind: 'old', second: 'inn' }, plaza: 'cobble', edge: 'stone', stone: ['ashlar:grey', 'ashlar:grey', 'ashlar:grey'], yards: ['camp', 'oak', 'crashed', 'dig'], trees: ['tree_oak', 'tree_conifer', 'tree_birch'], mark: m('statue', 'ashlar:grey', 'ashlar:grey', 'brushed:brass'), more: [m('bell', 'brushed:brass', 'wood:walnut')],
        prize: 'the keep ledger', words: { hold: 'Storm the keep and hold the upper court.', extract: 'Bring three soldiers up to the upper court.', recover: 'Recover the ledger from the keep.' }
    })
};
