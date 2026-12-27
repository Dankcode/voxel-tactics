import * as K from './BuildingKit.js';
import { R } from './Sites.js';
import { FACILITIES } from './Facilities.js';
import { junction, stalls } from './ConceptSites.js';
import { at, begin, climb, lane, PIT, plate, rung, span, STREET, T1 } from './Heights.js';
import { flipper, goal, lesser, piece, prop, quiet, roomy, trees } from './LayoutKit.js';
import { zone, zoneKinds } from './Zones.js';

const W = 90, D = 66, FRONT = 38, Y = 49, SIDE = 83.5, F1 = K.floorAt(1), BED = -0.9;
const cars = (s, list) => { for (const [k, x, y, yaw = 0, tint] of list) s.prop(k, x, y, yaw, { tint: tint || s.pick(['#4c5157', '#8a8478', '#6a3f38', '#4b6880', '#4c5a48', '#77797a']) }); return s; };
const barrier = (s, f, runs, material = 'chainlink', height = 2.1) => { const b = s.structure({ name: 'Compound fence' }); runs.forEach(([x0, y0, x1, y1, gates = []], i) => { const L = Math.hypot(x1 - x0, y1 - y0); b.walls.push({ id: `w${i + 1}`, path: [[f.x(x0), y0], [f.x(x1), y1]], level: 0, height, material, openings: gates.map(([d, w, kind = 'arch']) => ({ kind, at: R(d / L), w })) }); }); return b; };
const kit = (s, w, most, deep) => roomy(s, { build: w.build, small: w.small?.length ? w.small : [['office', {}], ['garage', {}], 'hall'] }, most, deep);

const WEST = {
    channel(s, w, f) {
        const { x: X, b: B, e: E, w: O } = f, h = 38; plate(s, B(4, 10), 0, 10, h, PIT, w.edge ?? true, w.pit || 'concrete'); s.ground({ x: B(7.6, 3), y: 0, w: 3, d: h, surface: w.stream || 'water', h: PIT - 0.35 });
        for (const y of [9.4, 27.6]) climb(s, X(14), y, E, PIT, STREET, { cut: true, width: 2.2 }); climb(s, X(5.6), h, 's', PIT, STREET, { cut: true, width: 2 }); rung(s, X(4), 20, O, PIT, STREET); for (const y of [14.6, 32.4]) span(s, B(3.8, 10.4), y, 10.4, 2.4, STREET, w.bridge);
        at(s, PIT, [['crates', X(12.6), 4, 90], ['rubble', X(5.4), 12, 30], ['barrel', X(12.8), 18.4], ['sandbags', X(12), 22.6, 90], ['crates', X(5.2), 26, 90], ['boulder', X(12.4), 34.6], ['barrel', X(5.4), 34]]); at(s, null, [['bench', X(1.6), 8, 90], ['planter', X(1.4), 25, 90], ['crates', X(16.4), 19.6, 90], ['sandbags', X(17), 36, 10]]); trees(s, w, [[X(1.4), 3], [X(1.6), 15.6], [X(1.4), 31.6], [X(17.4), 3.4]]); return { extract: [X(12.4), 3.4, 2, PIT] };
    },
    terrace(s, w, f, q, b) {
        const { x: X, b: B, e: E, w: O } = f; plate(s, B(0, 16), 0, 16, 40, T1, w.edge ?? true, w.high); climb(s, X(16), 36.4, O, STREET, T1); climb(s, X(4), 40, 'n', STREET, T1, { width: 2.2 }); rung(s, X(16), 8, O, STREET, T1);
        if (b.west != null) { const y = q.y + b.west; span(s, B(15.9, q.x - 2 - 15.9 + 0.1), y - 1, R(q.x - 2 - 15.8), 2, R(T1 + 0.04), w.bridge || 'metal'); } s.put(kit(s, w, 12, 12), B(1, 12), 16, E, { h: R(T1 + 0.08) }); s.yard(s.pick(quiet(w)), X(6), 6.4, 9).yard(s.pick(quiet(w)), X(9), 35, 7); at(s, T1, [['crates', X(14.4), 12.4, 90], ['sandbags', X(14.2), 31, 90], ['boulder', X(2), 13], ['bench', X(12.6), 3.4]]); trees(s, w, [[X(2), 2.4], [X(13.6), 1.8], [X(1.8), 32.6], [X(13.4), 38]]); return { hold: [X(7), 8, 3, T1] };
    },
    tanks(s, w, f) {
        const { x: X, b: B, e: E } = f, art = { art: ['corrugated:grey', 'brushed:steel', 'painted_metal:#a8402f'] }; s.ground({ x: B(1, 17), y: 1, w: 17, d: 21, surface: 'gravel' }); for (const [x, y, k] of [[4, 5, 1.15], [9.6, 4.4, 1.15], [4.4, 11.4, 0.9]]) s.prop('w_tank', X(x), y, s.pick([0, 90]), { scale: k, ...art });
        barrier(s, f, [[1, 0.8, 18, 0.8], [18, 0.8, 18, 22, [[8, 4.4], [18, 2, 'breach']]], [1, 22, 18, 22, [[4, 2.2]]]]); s.put(kit(s, w, 14, 12), B(1, 14), 28, 's'); at(s, null, [['genset', X(14.6), 4, 90], ['container', X(10.4), 17.6, 0, { tint: '#5a6f7a' }], ['spool', X(4.4), 18], ['barrel', X(14.4), 12], ['barrel', X(15), 12.8], ['pallets', X(10), 11.6], ['crates', X(15.6), 19.4, 90], ['cylinders', X(7.4), 14.8]]); void E; trees(s, w, [[X(1.6), 25], [X(18.6), 25], [X(1.4), 41]]); return { extract: [X(3.4), 24.4, 2.4] };
    }
};
const NORTH = {
    alley(s, w, f, q) {
        const { x: X, b: B } = f, top = q.y; lane(s, w, B(20, 61), 1.6, 61, 3.8, STREET); if (top > 11) s.yard(s.pick(w.yards), X(30), 8.6, 7).yard(s.pick(quiet(w)), X(56), 8.4, 7); barrier(s, f, [[20, 0.6, 76, 0.6, [[12, 2.4, 'breach'], [40, 2.2]]]]);
        at(s, null, [['dumpster', X(25.6), 6.6], ['crates', X(41), 6.4], ['genset', X(47.4), 6.6], ['pallets', X(38.4), 6.8], ['barrel', X(62), 6.6], ['barrier_long', X(35), 2.6, 80], ['crates', X(66.4), 6.4, 90]]); cars(s, [['truck', X(50), 3.4, 0], ['van', X(28.4), 3.4, 180]]);
    },
    bank(s, w, f, q, b, west) {
        const { x: X, b: B, e: E, w: O } = f, x0 = west === 'terrace' ? 16 : 24, wide = 70 - x0; plate(s, B(x0, wide), 0, wide, 6, T1, w.edge ?? true, w.high); if (west !== 'terrace') climb(s, X(24), 3, E, STREET, T1); climb(s, X(70), 3, O, STREET, T1); if (q.y > 7.4) for (const x of [36, 58]) rung(s, X(x), 6, 'n', STREET, T1);
        at(s, T1, [['boulder', X(31), 2.2], ['sandbags', X(41), 4.6], ['crates', X(50), 2, 90], ['boulder', X(62), 3.6], ['barrel', X(54.6), 4.6], ['bench', X(45.6), 1.4, 180]]); at(s, null, [['dumpster', X(40), 7.6], ['crates', X(63), 7.6]]); trees(s, w, [[X(27.6), 1.6], [X(37), 1.6], [X(57.6), 1.8], [X(67), 1.8]]);
    },
    rail(s, w, f, q) {
        const { x: X, b: B } = f, y = 1.2; s.ground({ x: B(0, 77), y, w: 77, d: 4.4, surface: 'gravel', h: BED }); for (const x of [24, 47, 69]) climb(s, X(x), y + 4.4, 's', BED, STREET, { width: 2, cut: true }); for (let x = 2; x < 76; x += 3) s.prop('track', X(x), y + 2.2, 0, { h: BED });
        const car = x => { const c = K.shell('Freight carriage', 14, 3, 1, { skin: 'industrial', material: 'metal', height: 2.7 }).block('a', { shape: 'box', w: 14, d: 3 }); c.h = -0.7; c.roof.parapet = 0; c.side('arch', 'a', 'n', [0.5], 0, { w: 2.4 }).side('arch', 'a', 's', [0.5], 0, { w: 2.4 }).lamps([[4, 1.5], [10, 1.5]]).prop('load', 2, 1.4).prop('crates', 11.6, 1.2); s.put(c, B(x, 14), y + 0.7, 's'); }; car(29); car(52); void q;
        at(s, null, [['crates', X(33.6), 7], ['pallets', X(41), 7], ['spool', X(57), 7], ['load', X(62), 7], ['barrel', X(27.6), 7]]); at(s, BED, [['barrel', X(8.4), 2.6], ['crates', X(18), 4.4, 90], ['rubble', X(72.4), 3]]);
    }
};
const SOUTH = {
    rise(s, w, f, q, b) {
        const { x: X, b: B, e: E, w: O } = f, link = b.south != null && !b.reach ? q.x + b.south : null, x0 = link == null ? B(10, 42) : Math.max(5, Math.min(W - 47, Math.round(link) - 28)); plate(s, x0, 55, 42, D - 55, T1, w.edge ?? true, w.high); climb(s, x0, 58, 'e', STREET, T1); climb(s, x0 + 42, 62.4, 'w', STREET, T1);
        if (link != null) { span(s, R(link - 1.2), FRONT - 0.1, 2.4, 17.2, F1, 'metal'); for (const y of [43.4, 54.4]) s.prop('pillar', link, y, 0, { tall: 3.2, square: true, scale: 0.7 }); } void X; void E; void O;
        s.put(kit(s, w, 15, 9), x0 + 3, 56, 'n', { h: R(T1 + 0.08) }); s.yard(s.pick(quiet(w)), x0 + 35, 60.6, 8); at(s, T1, [['sandbags', x0 + 23, 56.4], ['crates', x0 + 20.4, 63, 90], ['boulder', x0 + 27, 64], ['barrel', x0 + 30, 57]]); trees(s, w, [[x0 + 1.4, 64], [x0 + 22, 65], [x0 + 40.4, 64.4]]); const far = x0 > W / 2 - 20; s.yard(s.pick(w.yards), far ? x0 / 2 : (x0 + 42 + W) / 2 + 1, 60.4, 8); return { hold: [x0 + 27, 60.4, 3, T1] };
    },
    park(s, w, f) {
        const { x: X, b: B } = f; s.put(kit(s, w, 17, 10), B(10, 17), 55, 'n'); s.yard(s.pick(quiet(w)), X(5), 60.6, 8).yard(s.pick(quiet(w)), X(33.6), 60, 9); const kinds = zoneKinds(s, w); zone(s, kinds[0], [B(40, 14), 54.6, B(40, 14) + 14, 65], {}); zone(s, kinds.find(k => k !== kinds[0]), [B(58, 13), 54.6, B(58, 13) + 13, 65], {}); piece(s, w, X(74.6), 60, X(76), 61); lesser(s, w, X(80), 58.4); trees(s, w, [[X(1.8), 56.4], [X(29.4), 64.6], [X(73), 56.4], [X(87.6), 57], [X(80), 64.4]]); return { extract: [X(86), 62.6, 2.4] };
    },
    parking(s, w, f) {
        const { x: X, b: B } = f; s.ground({ x: B(38, 34), y: 54.4, w: 34, d: 10.6, surface: 'asphalt', h: 0.05 }).lane(B(52, 5), 53, 5, 1.6); stalls(s, B(39.2, 30.8), 60, 30.8, 4.8, { n: 11, face: -1, cars: [[0, 'sedan'], [2, 'suv'], [5, 'pickup'], [8, 'sedan'], [10, 'van']] }); s.put(kit(s, w, 20, 11), B(12, 20), 54.6, 'n'); s.yard(s.pick(quiet(w)), X(6), 60.4, 8); at(s, null, [['barrier_long', X(46), 57, 6], ['cart', X(60.4), 56.4, 40], ['bin', X(38.4), 55.4], ['sandbags', X(66), 57.4, 80], ['planter', X(75), 56.4], ['bench', X(77), 61, 90]]); trees(s, w, [[X(1.8), 56.4], [X(35), 64.4], [X(74), 64], [X(87.6), 58]]); return { extract: [X(80), 61.4, 2.4] };
    },
    sea(s, w, f) {
        const { x: X, b: B } = f; s.ground({ x: 0, y: 58, w: W, d: 8, surface: w.sea || 'water', h: -1.4 }); const rail = s.structure({ name: 'Quay rail' }); [[0.2, 12], [15, 34], [37, 57], [60, W - 0.2]].forEach(([a, e], i) => rail.walls.push({ id: `w${i + 1}`, path: [[X(a), 57.8], [X(e), 57.8]], level: 0, height: 1.02, material: 'rail', openings: [] }));
        const barge = s.structure({ name: 'Barge' }); barge.decks.push({ id: 'k1', shape: 'box', x: B(9, 34), y: 59, w: 34, d: 5.4, corner: 2, h: STREET, look: 'boards' }, { id: 'k2', shape: 'box', x: B(12.2, 2.6), y: 57.6, w: 2.6, d: 1.6, h: STREET, rail: false, look: 'metal' }, { id: 'k3', shape: 'box', x: B(34.2, 2.6), y: 57.6, w: 2.6, d: 1.6, h: STREET, rail: false, look: 'metal' }, { id: 'k4', shape: 'box', x: B(57.2, 2.6), y: 57.6, w: 2.6, d: 7.4, h: STREET, look: 'boards' });
        for (const [i, x] of [19, 26].entries()) barge.props.push({ id: `p${i + 1}`, kind: 'container', x: X(x), y: 61.7, h: STREET, tint: ['#7c4339', '#4a6070'][i] }); barge.props.push({ id: 'p3', kind: 'crates', x: X(33), y: 62.4, h: STREET, yaw: 90 }, { id: 'p4', kind: 'barrel', x: X(12.4), y: 62.6, h: STREET }); at(s, null, [['crates', X(22), 56, 90], ['spool', X(41), 56.4], ['pallets', X(49), 56], ['load', X(53), 56.2], ['barrel', X(64), 56.4], ['crates', X(71), 56], ['bench', X(30), 56.6, 180], ['bollard', X(17), 57.2], ['bollard', X(46), 57.2], ['bollard', X(66), 57.2]]); return { extract: [X(38), 61.6, 2, STREET] };
    },
    runway(s, w, f) {
        const { x: X } = f; s.ground({ x: 0, y: 55, w: W, d: 9, surface: 'asphalt', h: 0 }); for (let x = 3; x < W; x += 7) (s.map.marks ||= []).push({ path: [[x, 59.5], [x + 3.4, 59.5]], width: 0.3 }); cars(s, [['truck', X(18), 57.4, 0, '#8a8f8c'], ['bus', X(44), 61.4, 176, '#4b6880'], ['pickup', X(66), 57, 8]]); at(s, null, [['barrier_long', X(30), 59.4, 88], ['crates', X(34), 57, 20], ['sandbags', X(54), 60.4, 90], ['barrel', X(26), 62.4], ['load', X(37), 62], ['cone', X(62), 60], ['genset', X(75), 61.6, 90], ['barrier_long', X(79), 58, 84], ['cylinders', X(10), 62.6], ['work_light', X(50), 62.6, 180]]); return { extract: [X(4), 60, 3, 0] };
    }
};

const HIGH = new Set(['terrace', 'channel', 'bank', 'rail', 'rise', 'sea']);
export const COMPLEXES = {
    complex: { size: [W, D], grow: null, make(s, w) {
        const pickOf = (list, all) => { const l = list?.length ? list : all, high = l.filter(k => HIGH.has(k)); return s.pick(high.length && s.chance(0.8) ? high : l); }, west = pickOf(w.west, ['channel', 'terrace', 'tanks']), north = pickOf(w.north, ['alley', 'bank', 'rail']), south = pickOf(w.south, ['rise', 'park', 'parking']), f = flipper(s, west === 'terrace' ? false : null), { x: X, b: B } = f; w.yards ||= ['unload', 'camp', 'dig', 'oak'];
        const b = FACILITIES[w.facility || 'works'](s.c, w.site || {}), [fw, fd] = b.size; let fx = B(22, fw); if (fx + fw > W - 22 && f.on) fx = W - 22 - fw; const q = s.put(b, fx, FRONT - fd, 's', { id: 'objective' }), end = f.on ? W - q.x : q.x + q.w;
        s.road([[-4, Y], [W + 4, Y]]).road([[X(SIDE), -4], [X(SIDE), Y]]); junction(s, X(SIDE), Y, 'new'); s.ground({ x: B(end + 0.6, 78.4 - end), y: 24, w: R(78.4 - end), d: 16.4, surface: 'asphalt', h: 0.05 }); for (const y of [31]) s.lane(B(78.2, 2.8), y, 2.8, 5);
        const back = NORTH[north](s, w, f, q, b, west), side = WEST[west](s, w, f, q, b), low = SOUTH[south](s, w, f, q, b); void back;
        const mid = q.x + q.w / 2, bays = Math.min(9, Math.floor((q.w - 14) / 2.8)), px = f.on ? q.x + q.w - bays * 2.8 - 0.6 : q.x + 0.6, bridge = south === 'rise' && b.south != null && !b.reach ? q.x + b.south : null, u = bridge != null && bridge > px - 1.6 && bridge < px + bays * 2.8 + 1.6 ? Math.floor((bridge - 1.4 - px) / 2.8) : bays;
        s.ground({ x: q.x - 1, y: FRONT, w: q.w + 2, d: 6.3, surface: 'paving' }); if (u > 2) { s.ground({ x: px, y: FRONT + 1, w: R(u * 2.8), d: 5.4, surface: 'asphalt', h: 0.05 }); stalls(s, px, FRONT + 1, u * 2.8, 5, { n: u, face: -1, cars: [[0, s.pick(['sedan', 'suv'])], [2, 'pickup'], [u - 1, s.pick(['van', 'sedan', 'wreck'])]].filter(([i], k, l) => i < u && l.findIndex(v => v[0] === i) === k) }); }
        if (b.court) { const [a, c] = q.at(b.court[0], b.court[1]), [cw, cd] = [b.court[2], b.court[3]]; s.ground({ x: R(a), y: R(c), w: cw, d: cd, surface: 'paving' }); at(s, null, [['van', R(a + cw * 0.3), R(c + cd * 0.72), 90, { tint: '#c9ccc6' }], ['planter', R(a + cw * 0.72), R(c + cd * 0.42), 0], ['bench', R(a + cw * 0.74), R(c + cd * 0.62), 180], ['barrier', R(a + cw * 0.52), R(c + cd * 0.86), 10], ['crates', R(a + cw * 0.16), R(c + cd * 0.36), 90]]); trees(s, w, [[a + cw * 0.86, c + cd * 0.8]]); }
        at(s, null, [['planter', R(mid + 4), FRONT + 4.6], ['bench', R(mid + 8), FRONT + 4.8, 180], ['sandbags', R(mid + 1.4), FRONT + 5, 8], ['bin', R(mid + 11), FRONT + 4.8]]); barrier(s, f, [[78.2, 7, 78.2, 42, [[7.4, 5.6], [26.6, 5.6], [18, 2.2, 'breach']]]]);
        const yard = (end + 78.4) / 2; at(s, null, [['container', X(76), 27.4, 90, { tint: s.pick(['#7c4339', '#4a6070', '#626c50']) }], ['load', X(R(yard - 1)), 26], ['pallets', X(R(yard + 1.6)), 38.6], ['crates', X(R(yard - 1.8)), 33.8, 90], ['barrel', X(76.6), 9.4], ['spool', X(75.4), 38], ['barrier_long', X(R(yard)), 39, 6]]); cars(s, [['truck', X(R(yard + 0.6)), 31, 0], ['sedan', X(82.3), 26, 90], ['pickup', X(84.7), 13, 90]]);
        s.street(Y, { from: 3, to: W - 14, at: [s.pick([0.3, 0.7])], stories: w.stories || ['crash', 'supply', 'roadblock'], green: prop(w.trees?.[0] || 'planter') }); trees(s, w, [[X(88.4), 8], [X(88.4), 24], [X(88.4), 40]]); if (!w.mark || w.boss) void 0; else if (south !== 'park') piece(s, w, X(19), 43, X(86.6), 33);
        for (const [u0, v0, h, color, range] of b.glow || []) { const [gx, gy] = q.at(u0, v0); (s.map.lights ||= []).push({ id: `glow${s.map.lights.length + 1}`, x: gx, y: gy, h: R(0.2 + h), color, range, power: 1.1 }); }
        s.map.spawns.squads += 1; s.boss = { x: X(44), y: -27, look: -90 }; const [hx, hy] = q.at(b.hold[0], b.hold[1]), starts = [[X(3.5), 47.6], [X(SIDE + 1.2), 3.5], [X(86.4), 58.6]].slice(0, south === 'sea' ? 2 : 3); begin(s, ...s.pick(starts)); w.place ||= 'the main hall';
        goal(s, w, { hold: [hx, hy, 3, 0.2], recover: [q, b.prize[0], b.prize[1], b.prize[2]], ...(low.extract && !(s.map.spawns.player[0][1] > 55) ? { extract: low.extract } : side.extract ? { extract: side.extract } : {}) });
    } }
};
