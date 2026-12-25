import * as K from './BuildingKit.js';
import { R } from './Sites.js';

const RIFT = '#a9ecf4', LAMP = '#ffd2a0';
const zone = (x, y, r, h) => ({ x0: x - r, y0: y - r, x1: x + r, y1: y + r, dz: 1, h });
const glow = (s, x, y, h = 1.6, color = RIFT, range = 9, power = 1.2) => { s.map.lights ||= []; s.map.lights.push({ id: `story${s.map.lights.length + 1}`, x: R(x), y: R(y), h, color, range, power }); return s; };
const run = (s, material, height, paths, name) => { const b = s.structure({ name }); paths.forEach((p, i) => b.walls.push({ id: `w${i + 1}`, path: p, level: 0, height, material, openings: [] })); return b; };

export const bloom = (s, x, y, scale = 1.5) => glow(s.prop('crystal', x, y, 20, { scale, main: true, tint: RIFT }).pair([['crystal', x - 2.3, y + 1.3, 80, { scale: 0.6, tint: RIFT }], ['crystal', x + 2.3, y - 1.2, 200, { scale: 0.6, tint: RIFT }]]).prop('cracks', x + 1.3, y + 1.5).prop('cracks', x - 1.5, y - 1.3, 90).prop('cracks', x + 0.2, y - 2.3, 40), x, y);

export function registry(c) {
    const w = 18, d = 13, b = K.shell('Registry office', w, d, 3, { skin: 'brick', material: 'brick' }).block('a', { shape: 'box', w, d });
    b.open('double_door', 'a', { side: 's', at: 0.5 }).side('storefront', 'a', 's', [0.14, 0.32, 0.68, 0.86], 0, { w: 2.8 }).side('storefront', 'a', 'w', [0.62, 0.84], 0, { w: 2.4 }).open('double_door', 'a', { side: 'e', at: 0.7 }).open('door', 'a', { side: 'n', at: 0.72 });
    for (const l of [1, 2]) b.side('window', 'a', 's', [0.1, 0.26, 0.42, 0.58, 0.74, 0.9], l).side('window', 'a', 'w', [0.35, 0.65], l).side('window', 'a', 'e', [0.35, 0.65], l).side('window', 'a', 'n', [0.14, 0.86], l);
    const F1 = K.floorAt(1); b.open('door', 'a', { side: 'n', at: 0.5 }, 1).stair(3.4, -0.6, 0, 0, { h0: 0.12, h1: F1, run: 4, open: true, width: 1 }).deck({ shape: 'box', x: 7.4, y: -1.15, w: 2.8, d: 1.3, h: F1, look: 'metal' }).gap(9, 0.05, 1).gap(7.4, -0.6, 1);
    b.stair(2.2, 1.5, 0, 0).stair(15.8, 1.5, 180, 1);
    b.set('lobby', 0, 6, w, d - 6, 0, { scene: 'checkpoint' }).set('cubicles', 0, 2.6, w, d - 2.6, 1, { scene: c.pick(['overtime', 'war_room']) }).set('meeting', 0, 2.6, 10, d - 2.6, 2, { scene: 'board' }).set('cubicles', 10, 2.6, 8, d - 2.6, 2, { scene: 'overtime' }).wall([[10, d - 0.15], [10, 7.4]], [], 2);
    b.prop('checkout', 7, 5, 90).prop('checkout', 9, 5, 90).prop('checkout', 11, 5, 90);
    b.ladder(w + 0.14, 2.5, 180, 0.12, b.top()).roofProp('hvac', 5, 6).roofProp('hvac', 13, 6).roofProp('vent', 9, 9.5);
    return Object.assign(b, { use: 'registry', objective: true });
}

export function freightHall(c) {
    const w = 26, d = 14, G = 3, b = K.shell('Freight hall', w, d, 1, { skin: 'industrial', material: 'metal', height: 6 }).block('a', { shape: 'box', w, d });
    b.side('roller', 'a', 's', [0.2, 0.5, 0.8], 0, { w: 3.4 }).side('roller', 'a', 'n', [0.72]).open('door', 'a', { side: 'e', at: 0.8 }).open('door', 'a', { side: 'w', at: 0.8 }).side('strip', 'a', 's', [0.35, 0.65]).side('strip', 'a', 'w', [0.35]).side('strip', 'a', 'e', [0.35]);
    b.deck({ shape: 'box', x: 0.3, y: 0.3, w: w - 0.6, d: 2.5, h: G, look: 'metal' });
    b.stair(7, 3.6, -90, 0, { h0: K.STREET, h1: G, run: 3.5, open: true }).stair(19, 3.6, -90, 0, { h0: K.STREET, h1: G, run: 3.5, open: true });
    b.stairs.at(-1).y = b.stairs.at(-2).y = 6.35;
    for (const x of [3.4, 10, 16, 22.6]) b.prop('rack', x, 1, 0); for (const x of [2, 13, 24]) b.prop('crates', x, 0.95, 0, 0, { h: G });
    for (const y of [6.6, 9.6]) for (const x of [11, 15]) b.prop('pallets', x - 0.6, y).prop('pallets', x + 0.6, y); b.prop('rack', 3, 7.4, 90).prop('rack', 23, 7.4, 90).prop('conveyor', 13, 4.6).prop('packing', 9.6, 4.6);
    b.prop('barrel', 1, 12.6).prop('barrel', 25, 12.6).prop('generator', 24.4, 4.2, 90).lamps([[5, 8], [13, 8], [21, 8]]);
    b.roof = { kind: 'gable' };
    return Object.assign(b, { use: 'freight' });
}

export const STORY_SITES = {
    suburb: { size: { width: 48, depth: 38, skin: 'suburb', surface: 'lawn', outside: 'hills' }, make(s, { pharmacy, recover }) {
        const y = 18, east = s.chance(0.5), at = (x, w = 0) => (east ? x : 48 - x - w); s.road([[-4, y], [52, y]], { walk: 1.6 });
        const shop = s.put(pharmacy(), at(31, 13), 6, 's'); s.rename(shop, 'b2');
        const lot = at(15, 14.4); s.ground({ x: lot, y: 2, w: 14.4, d: 11.4, surface: 'asphalt', h: 0.05 }); bloom(s, lot + 7.2, 7.6);
        s.prop('sedan', lot + 2, 4.5, 90, { tint: '#8d9196' }).prop('pickup', lot + 12.4, 4.5, 90, { tint: '#7a6d5c' }).prop('sedan', lot + 2.2, 11, 78, { tint: '#6f7a72' });
        run(s, 'rail', 1.02, [[[lot, 1.7], [lot + 14.4, 1.7]]], 'Car park rail');
        const home = s.put(K.home(s.c, { floors: 1 }), at(2, 10), 3.4, 's'); void home;
        const house = s.put(K.residence(s.c), at(8, 17) + (east ? 0 : 3), 25, 'n'), small = s.put(K.home(s.c, { floors: 2 }), at(34, 11), 25, 'n'); for (const q of [house, small]) s.ground({ x: Math.floor(q.x + q.w / 2) - 1, y: 22.4, w: 2, d: q.y - 22.4, surface: 'paving' });
        s.prop('bus_stop', lot + 3.4, 14.6).pair([['sandbags', shop.x + 2.4, 13.9], ['sandbags', shop.x + 9.6, 13.9]]);
        const gap = at(29, 4); s.prop('crates', gap + 1, 27.4, 90).prop('crates', gap + 1, 30, 90).prop('work_light', gap + 2.6, 26).prop('cordon', gap + 2.4, 25);
        s.garden(at(0.4, 7), 26, 7, 8, { tree: 'tree_oak' }).street(y, { at: [east ? 0.76 : 0.6], stories: ['roadblock'], green: 'tree' }).start(3.5, 14.8);
        s.objective(...recover(s, house, [11, 5], 1, 'Shelter list'));
    } },
    downtown: { size: { width: 52, depth: 40 }, make(s, { recover }) {
        const y = 21, left = s.chance(0.5), at = (x, w = 0) => (left ? x : 52 - x - w); s.road([[-4, y], [56, y]]);
        const reg = s.put(registry(s.c), at(7, 18), 3, 's', { id: 'objective' }), shop = s.put(s.pick([K.office, K.shop])(s.c), at(35, 15), 6, 's');
        const south = s.line(s.shuffle([c => K.market(c, { skin: 'brick' }), c => K.shop(c, { w: 11 })]), 1, 51, 27, 'n');
        const q = reg.x + 9; for (const i of [0, 1, 2]) s.prop('cordon', q - 3.4 - i * 1.5, 17.1, 0).prop('cordon', q + 3.4 + i * 1.5, 17.1, 0);
        s.story('roadblock', at(33, 0), y).prop('sedan', at(27.6, 0), y + 1.3, left ? 16 : 164, { tint: '#23272c' }).prop('bus', at(12, 0), y - 1.5, 0).pair([['sandbags', q - 2.8, 18.3], ['sandbags', q + 2.8, 18.3]]);
        s.yards(south, ['unload', 'camp', 'market']).frontage([shop, ...south]).street(y, { at: [], cars: false }).start(3.5, 17.2);
        s.objective(...recover(s, reg, [6, 8], 2, 'Evacuation register')); s.map.spawns.squads = 3; s.guard(reg.x + 9, reg.y + 9, K.floorAt(1), 'breacher', 'cultist');
    } },
    industrial: { size: { width: 52, depth: 40, skin: 'industrial', surface: 'concrete' }, make(s) {
        const y = 35, left = s.chance(0.5), at = (x, w = 0) => (left ? x : 52 - x - w); s.road([[-4, y], [56, y]], { walk: 1.4 });
        const hall = s.put(freightHall(s.c), at(3, 26), 3, 's'), office = s.put(K.office(s.c, { skin: 'downtown' }), at(36, 14), 4, 's'); void hall;
        s.lanes(at(1.5, 18), 22, 18, 7.4, 2); s.prop('container', at(24.4, 5) + 2.5, 28.4, 90, { tint: '#5d6b70' }); bloom(s, at(31, 0), 25.6, 1.3);
        s.pair([['barrier_long', at(28, 0), 22.6, 0], ['barrier_long', at(34, 0), 22.6, 0]]).pair([['sandbags', at(27, 0), 25.6, 90], ['sandbags', at(35, 0), 25.6, 90]]);
        s.prop('truck', at(42, 0), 20.4, 90).pair([['crates', at(39, 0), 19, 90], ['crates', at(39, 0), 21.6, 90]]).row('pallets', at(10, 12), at(10, 12) + 12, 19.2, 4).pair([['bollard', at(6, 0), 18.2], ['bollard', at(26, 0), 18.2]]).prop('work_light', at(45, 0), 24).prop('generator', at(47, 0), 27).prop('forklift', at(9, 0), 20.4, 80);
        s.yard('camp', at(44.6, 0), 28, 9).frontage([office]).row('streetlight', 6, 46, 32.4, 5).street(y, { at: [0.55], stories: ['supply', 'roadblock'], green: 'barrier' });
        s.map.spawns.squads = 3; s.start(3.5, 31.6).guard(at(31, 0), 20.4, 0.12, 'heavy_gunner', 'cultist').objective('extract', 'Get three soldiers to the far gate before the convoy leaves.', { zone: zone(47, 31, 3, 0.12), needed: 3 });
    } },
    lab_descent: { make(s, { base }) {
        base(s); const cx = 21, cy = 15, b = s.map.buildings.find(q => q.name === 'Descent laboratory'), on = (r, a, kind, yaw = 0, o = {}) => b.props.push({ id: `core${b.props.length + 1}`, kind, x: R(cx + Math.cos(a * Math.PI / 180) * r), y: R(cy + Math.sin(a * Math.PI / 180) * r), yaw, level: 0, ...o });
        b.props = b.props.filter(q => !(q.level === 0 && /crystal|sandbags/.test(q.kind)));
        for (const a of [45, 135, 225, 315]) on(5.5, a, 'lab_bench', a + 90); for (const a of [78, 90, 102]) on(10.9, a, 'lab_fridge', a + 90); for (const a of [150, 158]) on(10.9, a, 'barrel'); on(9.6, 325, 'crystal', 30, { scale: 0.7, tint: RIFT });
        s.map.lights ||= []; s.map.lights.push({ id: 'core', x: cx, y: cy, h: -7.6, color: RIFT, range: 13, power: 1.6 });
    } },
    metro_line: { make(s, { base }) {
        base(s); const b = s.map.buildings.find(q => q.name === 'Central station'), on = (kind, x, y, yaw = 0, o = {}) => b.props.push({ id: `camp${b.props.length + 1}`, kind, x, y, yaw, level: 0, ...o });
        for (const [y, row] of [[5.6, 1], [28.4, -1]]) { for (const x of [20.4, 21.8, 23.2]) on('bed', x, y); on('crates', 25.6, y - row * 1.2); on('lockers', 18.2, y - row * 1.6); on('boxes', 24.4, y + row * 0.8); }
        on('crystal', 41, 17, 0, { scale: 0.9, tint: RIFT }); on('cracks', 40, 18); on('sandbags', 34.4, 17, 90); s.map.lights ||= []; s.map.lights.push({ id: 'rift', x: 41, y: 17, h: 1.6, color: RIFT, range: 8, power: 1.2 });
    } }
};
export const STORY_TEXT = {
    suburb: 'The alert came at dinner time. The tables are still laid, and something has opened in the pharmacy car park.',
    downtown: 'The registry took names for the last buses. One bus is still outside, and the list never left the third floor.',
    industrial: 'Rift crystal leaves the zone here, packed between tinned food and blankets. The convoy goes at dawn.',
    lab_descent: 'The company drew power out of the rift for eleven years. In the twelfth the meter ran backwards.',
    metro_line: 'Four hundred people sheltered on these platforms. The cots are made, the lights are on, and the train is about to leave.'
};

export const mallHall = { size: [52, 38], dark: true, make(s, w, { goal }) {
    s.map.voids.push({ shape: 'box', x: 0, y: 0, w: s.W, d: s.D }); const W = 50, D = 36, b = K.shell(w.hall || w.name, W, D, 2, { skin: w.skin || 'downtown' }); b.under = 'gravel'; b.roof = { kind: 'none' }; b.levels[0].height = 4.2; b.levels[1].height = 3.8; b.inner = w.inner;
    b.block('a', { shape: 'box', w: W, d: D }).hatch({ shape: 'box', x: 10, y: 11, w: 30, d: 14 }, 1).stair(2, 13.5, 0, 0).stair(48, 22.5, 180, 0);
    const art = m => ({ scale: m.scale || 1, ...(m.art ? { art: m.art } : {}) }), sets = s.shuffle(w.sets), front = n => (n % 2 ? [{ kind: 'storefront', at: 0.22, w: 3 }, { kind: 'arch', at: 0.5, w: 2.4 }, { kind: 'storefront', at: 0.78, w: 3 }] : [{ kind: 'storefront', at: 0.24, w: 3.4 }, { kind: 'roller', at: 0.68, w: 3 }]);
    [[0, 16.6], [16.7, 33.3], [33.4, 50]].forEach(([x0, x1], i) => { for (const [k, y, a, e] of [[0, 6.6, 0.15, 6.6], [1, 29.4, 29.4, D - 0.15]]) { b.wall([[Math.max(0.15, x0), y], [Math.min(W - 0.15, x1), y]], front(i + k), 0, { material: 'plaster' }); if (i) b.wall([[x0, a], [x0, e]], [], 0, { material: 'plaster' }); b.set(sets[(i + k * 2) % sets.length], x0, k ? 29.5 : 0, x1 - x0, 6.4, 0); } });
    for (const [k, y] of [[0, 5.4], [1, 30.6]]) [[0.15, 25], [25, W - 0.15]].forEach(([x0, x1], i) => { b.wall([[x0, y], [x1, y]], [{ kind: 'storefront', at: 0.2, w: 3.4 }, { kind: 'arch', at: 0.5, w: 2.6 }, { kind: 'storefront', at: 0.8, w: 3.4 }], 1, { material: 'plaster' }); if (i) b.wall([[25, k ? y : 0.15], [25, k ? D - 0.15 : y]], [], 1, { material: 'plaster' }); b.set(sets[(i + k + 1) % sets.length], i ? 25 : 0, k ? 30.7 : 0, 25, 5.3, 1); });
    b.prop(`w_${w.mark.kind}`, 25, 18, 0, 0, art(w.mark));
    for (const x of [13, 18.4, 31.6, 37]) b.prop('planter', x, 17.4).prop('planter', x, 18.6).prop('bench', x, 16.2, 180).prop('bench', x, 19.8);
    for (const x of [8.2, 17, 33, 41.8]) for (const y of [10.4, 25.6]) b.prop('pillar', x, y, 0, 0, { tall: 4 });
    for (const [x, y] of [[21, 7.4], [22, 7.4], [22.6, 28.6], [23.6, 28.6]]) b.prop('machine', x, y, y > 18 ? 180 : 0); b.prop('sandbags', 10.4, 13).prop('sandbags', 10.4, 23).prop('sandbags', 40, 13).prop('crates', 40, 23).prop('counter', 25, 11.4).prop('counter', 25, 24.6, 180);
    const doll = { scale: 0.45, art: ['plaster:#d8d0c2', 'laminate:grey', 'plaster:#d8d0c2'] }; for (const [x, y] of [[22, 13.6], [28, 13.6], [22, 22.4], [28, 22.4]]) b.prop('w_statue', x, y, Math.round(Math.atan2(18 - y, 4 - x) * 180 / Math.PI), 0, doll);
    for (const x of [12, 25, 38]) b.prop('bench', x, 9.2, 0, 1).prop('planter', x + 3, 9.2, 0, 1).prop('bench', x, 26.8, 180, 1).prop('planter', x - 3, 26.8, 0, 1);
    b.lamps(Array.from({ length: 8 }, (_, i) => [7 + i * 5.2, 18]), 1).lamps([[8, 3.4], [25, 3.4], [42, 3.4], [8, 32.6], [25, 32.6], [42, 32.6], [5, 18], [45, 18]]); for (const x of [9, 17, 25, 33, 41]) glow(s, x + 1, 19, 6.6, LAMP, 11, 1);
    const q = s.put(b, 1, 1); s.start(4.5, 28); s.map.spawns.player = [[4.5, 27.5, 0.2]]; goal(s, w, { eliminate: 1, recover: [q, 36, 2.6, 1], extract: [47, 11, 2.6, 0.2], hold: [26, 22.4, 3, 0.2] });
} };
