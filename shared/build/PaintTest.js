import * as K from './BuildingKit.js';
import { composeSite, R } from './Sites.js';
import { FROST_STOP_MAP } from './FrostStopMap.js';
import { WARM_HOUSE } from './WarmHouseMap.js';

export const PAINT_TEST = Object.freeze({ id: 'warm-house', name: 'The Warm House', theme: 'Paint test', text: 'One perfect home in a dead street. The test map for painted worlds: seed 1 has the paintings.' });
export const FROST_STOP = Object.freeze({ id: 'frost-stop', name: 'Frost Stop', theme: 'Splat world', text: FROST_STOP_MAP.text });
export const makeFrostStop = () => ({ ...structuredClone(FROST_STOP_MAP), paint: FROST_STOP.id, weather: 'snow', palette: { lawn: ['#dfe5ee', '#ccd6e2', '#b9c6d6'] } });

function warmHouse() {
    const b = K.shell('The Warm House', 12, 10, 2, { skin: 'timber', material: 'timber' }); b.roof = { kind: 'gable', along: 'x', edge: 'rail', look: 'boards' };
    b.block('a', { shape: 'box', x: 0, y: 0, w: 12, d: 8, along: 'x', rise: 2.4 });
    b.open('door', 'a', { side: 's', at: 5.5 / 12 }).side('wide_window', 'a', 's', [2.4 / 12, 9.2 / 12]).open('glass_door', 'a', { side: 'e', at: 6.5 / 8 }).side('window', 'a', 'n', [2.5 / 12]).side('window', 'a', 'w', [0.5]).side('window', 'a', 'e', [0.4]);
    b.side('window', 'a', 's', [2 / 12, 6 / 12, 10 / 12], 1).side('window', 'a', 'n', [2.5 / 12, 9.5 / 12], 1).side('window', 'a', 'w', [0.5], 1).side('window', 'a', 'e', [0.5], 1);
    b.porch(1, 8, 10, 2, { steps: [[5.5, 10]], posts: [0, 3.2, 6.6, 10] }).chimney(-0.7, 3.2);
    b.wall([[7, 0.15], [7, 7.85]], [{ kind: 'arch', at: 0.66, w: 1.8 }]).wall([[7, 0.15], [7, 7.85]], [{ kind: 'door', at: 0.7 }], 1).stair(1.4, 1.5, 0, 0);
    b.prop('sofa', 2.6, 6.6, 180).prop('armchair', 0.9, 4.6, 90).prop('coffee_table', 2.6, 5.3).prop('tv', 2.6, 3.4).prop('bookcase', 6.6, 2.6, 90);
    b.prop('kitchen', 9, 0.55).prop('fridge', 11.4, 0.6).prop('dining', 9.6, 5.4);
    b.prop('double_bed', 9.7, 1.4, 0, 1).prop('nightstand', 8.3, 0.55, 0, 1).prop('wardrobe', 11.5, 5.4, 90, 1).prop('armchair', 8.2, 6.8, 180, 1);
    b.prop('bed', 1.0, 6.4, 0, 1).prop('bookcase', 4.4, 7.55, 180, 1).prop('table', 3.4, 3.4, 0, 1);
    return b.lamps([[3, 4], [9.5, 3.6]], 0, 'ceiling_lamp').lamps([[3, 5], [9.5, 4]], 1, 'ceiling_lamp');
}
function ruin(name, w, d, scars) {
    const b = K.shell(name, w, d, 1, { skin: 'brick', material: 'brick' }).block('a', { shape: 'box', x: 0, y: 0, w, d }); b.roof = { kind: 'flat', parapet: 0.3 };
    b.open('door', 'a', { side: 's', at: 0.5 }).side('window', 'a', 's', [0.18, 0.82]).open('door', 'a', { side: 'n', at: 0.5 }).side('window', 'a', 'w', [0.5]).side('window', 'a', 'e', [0.5]);
    b.scars = scars.map(([x, y, r], i) => ({ id: `scar${i + 1}`, x, y, level: 0, r })); return b;
}
export function makePaintTest(seed = 1) {
    if (seed === 1) return { ...structuredClone(WARM_HOUSE), paint: PAINT_TEST.id, palette: { lawn: ['#6c6350', '#837865', '#564c3a'] } };
    return composeSite(PAINT_TEST.id, seed, {
        infill: false,
        size: { info: { name: PAINT_TEST.name, theme: PAINT_TEST.theme, text: PAINT_TEST.text, times: ['overcast'], fixed: true }, width: 36, depth: 27, skin: 'suburb', surface: 'lawn', outside: 'plain', outsideTrees: ['tree_birch'], foliage: 'bare' },
        make(s) {
            s.road([[-4, 21.6], [40, 21.6]]);
            const west = ruin('Burnt house', 8, 8, [[8, 0, 3.4]]), east = ruin('Fallen house', 8, 8, [[0, 0, 2.6], [8, 8, 2.4]]);
            west.prop('sofa', 1.6, 6.9, 180).prop('table', 1.2, 3.2); east.prop('kitchen', 5.6, 0.6).prop('bed', 1.1, 5.6);
            s.put(west, 1, 6, 's'); s.put(warmHouse(), 12, 4, 's'); s.put(east, 27, 6, 's');
            const fence = s.structure({ name: 'Garden fence', skin: 'timber' });
            fence.walls.push({ id: 'w1', path: [[10.6, 2], [10.6, 17], [25.4, 17], [25.4, 2]], level: 0, height: 1.1, material: 'boards', openings: [{ kind: 'arch', at: R((15 + 6.9) / 44.8), w: 2 }] });
            s.ground({ x: 16.6, y: 14, w: 1.9, d: 4.2, surface: 'paving' });
            s.pair([['hedge', 13.6, 15.4], ['hedge', 21.8, 15.4]]).prop('mailbox', 15.4, 17.8).prop('tree_birch', 23.6, 3.2).prop('tree_birch', 4.4, 16.4).prop('tree_birch', 31.8, 16.2);
            s.prop('sedan', 7.2, 20.1).prop('wreck', 29.4, 23.1, 180).prop('sandbags', 13.8, 24.8).prop('sandbags', 23.6, 24.8).prop('bin', 26.6, 17.6).prop('bench', 12.6, 3, 90);
            s.start(5.5, 25.6).guard(20.5, 7.5, 0.2, 'cultist', 'archer').guard(30, 11, 0.2, 'breacher', 'cultist').guard(16.5, 8.5, 3.4, 'sniper').objective('eliminate', 'Clear the house and the ruins on both sides of it.');
        }
    });
}
