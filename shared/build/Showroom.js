import { emptyMap } from './Edit.js';
import { ROOM_SETS } from './RoomSets.js';
import { ROOM_THEMES } from './Surfaces.js';

export const SHOWROOM = Object.freeze({ id: 'room-showroom', name: 'Room showroom', theme: 'Test rooms', text: 'Every room set side by side. Another seed gives other sizes and scenes.' });
export function makeShowroom(seed = 1) {
    const ids = Object.keys(ROOM_SETS), map = emptyMap({ ...SHOWROOM, width: 54, depth: 40, plot: 'downtown', lighting: 'overcast', surface: 'concrete', spawns: { player: [[2.5, 36.5]], enemy: [], squads: 2 } });
    ids.forEach((set, i) => {
        const themes = Object.keys(ROOM_THEMES[ROOM_SETS[set].style]), scenes = Object.keys(ROOM_SETS[set].scenes), col = i % 5, row = Math.floor(i / 5), n = seed * 7 + i, w = 7 + (n % 3), d = 6 + (n % 2), x = 2 + col * 10.4 | 0, y = 2 + row * 9;
        map.buildings.push({ id: `b${i + 1}`, name: ROOM_SETS[set].label, x, y, h: 0.2, skin: 'downtown', material: 'concrete', levels: [{ height: 3 }], blocks: [{ id: 'a', shape: 'box', x: 0, y: 0, w, d }], openings: [{ id: 'd', kind: 'door', block: 'a', side: 's', at: 0.5 }, { id: 'e', kind: 'arch', block: 'a', side: 'e', at: (d - 1.5) / d }, { id: 'w', kind: 'wide_window', block: 'a', side: 's', at: 0.17, w: 1.8 }],
            rooms: [{ id: 'r', set, scene: scenes[seed % scenes.length], theme: themes[seed % themes.length], x: 0, y: 0, w, d, level: 0 }], walls: [], stairs: [], ladders: [], decks: [], props: [], roof: { kind: 'none' } });
    });
    return map;
}
