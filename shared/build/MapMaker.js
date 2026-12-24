import { createRng, hashString } from '../util/Rng.js';
import { OPENINGS } from './Catalogue.js';
import { emptyMap } from './Edit.js';
import { levelHeights, smoothPath } from './Compile.js';
import { againstWalls } from './Furnish.js';
import { reviewMap } from './Mission.js';
import { dist, project } from './Geometry.js';

const R = v => Math.round(v * 100) / 100, half = v => Math.round(v * 2) / 2;
const front = { shop: 'storefront', office: 'curtain', home: 'wide_window', depot: 'roller', lab: 'curtain' };
export const MAP_THEMES = Object.freeze({
    downtown: { name: 'Downtown blocks', theme: 'Downtown', text: 'Brick shops and offices with cut corners, setbacks and forecourts on a main street, one side raised.', skin: 'downtown', skins: ['brick', 'downtown', 'civic', 'brick'], uses: ['shop', 'office', 'shop', 'office'], levels: [2, 3], light: ['dusk', 'overcast', 'night'], surface: 'paving', high: 'concrete', rise: [2.4, 3.2], width: 8, plot: 'downtown', cars: ['sedan', 'pickup', 'bus'], cover: ['barrier', 'planter', 'barrier_long', 'dumpster'], green: 'tree' },
    suburb: { name: 'Quiet close', theme: 'Suburbs', text: 'Houses with extensions, porches and hedged gardens along a curved road.', skin: 'suburb', skins: ['suburb', 'timber', 'brick'], uses: ['home'], levels: [1, 2], light: ['dawn', 'dusk', 'day'], surface: 'lawn', high: 'lawn', rise: [2.1, 2.6], width: 6.5, plot: 'suburb', roof: 'gable', shapes: ['wing', 'overhang', 'court', 'setback', 'wing', 'plain'], cars: ['sedan', 'pickup'], cover: ['hedge', 'planter', 'bench', 'hedge'], green: 'tree' },
    industrial: { name: 'Freight works', theme: 'Industrial', text: 'Tall sheds with mezzanines, stacked containers and rounded tanks.', skin: 'industrial', skins: ['industrial', 'industrial', 'downtown'], uses: ['depot', 'depot', 'office'], levels: [1, 2], light: ['overcast', 'dusk', 'night'], surface: 'concrete', high: 'gravel', rise: [2.4, 3], width: 8, plot: 'industrial', cars: ['truck', 'pickup', 'container'], cover: ['crates', 'barrier', 'container', 'sandbags', 'barrel'], green: 'conifer' },
    laboratory: { name: 'Research park', theme: 'Facility', text: 'White laboratories with glass fronts, long rounded ends and stepped floors, on two levels of ground.', skin: 'lab', skins: ['lab', 'civic', 'lab'], uses: ['lab', 'office', 'lab'], levels: [2, 2], light: ['night', 'overcast', 'dusk'], surface: 'paving', high: 'concrete', rise: [2.6, 3.4], width: 6.5, plot: 'medical_district', shapes: ['nose', 'overhang', 'court', 'chamfer', 'setback', 'slant'], cars: ['sedan', 'truck'], cover: ['planter', 'barrier', 'planter', 'sandbags'], green: 'cypress' },
    rift: { name: 'Consumed streets', theme: 'Rift', text: 'A downtown the rift has taken: familiar buildings, another dimension, crystals in the road.', base: 'downtown', skin: 'rift', light: ['night', 'dusk'], crystals: 7 },
    ember: { name: 'Burnt sky works', theme: 'Rift', text: 'The freight works on the far side of a rift, under a burnt sky.', base: 'industrial', skin: 'ember', light: ['dusk'], crystals: 4 }
});

export function makeMap({ theme = 'downtown', seed = 1 } = {}) {
    const own = MAP_THEMES[theme]; if (!own) throw Error(`Unknown theme "${theme}". Use one of: ${Object.keys(MAP_THEMES).join(', ')}.`);
    const T = own.base ? { ...MAP_THEMES[own.base], ...own } : own;
    let best = null;
    for (let turn = 0; turn < 10; turn++) {
        const map = attempt(T, theme, seed, turn), { map: tidy, errors } = settle(map);
        if (!best || errors < best.errors) best = { map: tidy, errors };
        if (!errors) break;
    }
    return best.map;
}
function settle(map) {
    let errors = 0;
    for (let pass = 0; pass < 3; pass++) {
        const { notes } = reviewMap(map), bad = notes.filter(n => n.level === 'warning' && /\/openings\//.test(n.ref));
        errors = notes.filter(n => n.level === 'error').length;
        if (!bad.length) break;
        for (const n of bad) { const [, b, , o] = n.ref.split('/'), h = map.buildings.find(x => x.id === b); h.openings = h.openings.filter(x => x.id !== o); }
    }
    return { map, errors };
}

function attempt(T, theme, seed, turn) {
    const rng = createRng(hashString(`map:${T.base || theme}:${seed}:${turn}`)), pick = l => l[Math.floor(rng.next() * l.length)], span = (a, b) => a + (b - a) * rng.next(), chance = p => rng.next() < p;
    const W = 64, D = 48, map = emptyMap({ id: `made-${theme}`, name: T.name, theme: T.theme, text: T.text, plot: T.plot, skin: T.skin, width: W, depth: D, surface: T.surface, lighting: T.light[Math.abs(seed) % T.light.length] });
    const y0 = span(22, 26), y1 = span(22, 26), bend = span(-2.5, 2.5), path = [[-4, y0], [12, y0 + bend * 0.4], [W / 2, (y0 + y1) / 2 + bend], [W - 12, y1 + bend * 0.4], [W + 4, y1]].map(p => p.map(R));
    map.roads.push({ id: 'main', path, width: T.width, walk: T.surface === 'lawn' ? 1.6 : 2.4 });
    const line = smoothPath(path), roadAt = x => { let b = line[0]; for (const p of line) if (Math.abs(p[0] - x) < Math.abs(b[0] - x)) b = p; return b[1]; };
    const yAt = x => { let i = line.findIndex(p => p[0] >= x); i = i < 1 ? 1 : i; const a = line[i - 1], b = line[i], t = Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0] || 1))); return a[1] + (b[1] - a[1]) * t; };
    const walk = map.roads[0].walk, street = T.width / 2 + walk + 0.25;

    const highTop = chance(0.5), sgn = highTop ? -1 : 1, H = R(span(...T.rise)), whole = chance(0.55), x0 = whole ? 0 : Math.round(span(13, 19)), border = highTop ? 0 : D, reach = Array.from({ length: W - x0 + 1 }, (_, i) => yAt(x0 + i) + sgn * street), ledge = highTop ? Math.floor(Math.min(...reach)) : Math.ceil(Math.max(...reach)), edgeY = () => ledge;
    const ring = highTop ? [[x0, 0], [W, 0], [W, ledge], [x0, ledge]] : [[x0, ledge], [W, ledge], [W, D], [x0, D]]; void border;
    map.ground.push({ id: 'terrace', shape: 'poly', points: ring, surface: T.high || T.surface, h: H, rail: true });
    map.steps.push({ id: 's0', x: W - 4, y: ledge, yaw: highTop ? -90 : 90, h0: 0.12, h1: H, width: 4 });
    const raised = (x, w, top) => top === highTop && x + w > x0 - 1;

    const sx = R(span(24, 42)), low = !highTop;
    if (chance(0.75)) map.roads.push({ id: 'side', path: low ? [[sx, roadAt(sx)], [sx + span(-1, 1), 9], [sx + span(-3, 3), -4]].map(p => p.map(R)) : [[sx, roadAt(sx)], [sx + span(-1, 1), D - 9], [sx + span(-3, 3), D + 4]].map(p => p.map(R)), width: 6, walk: 1.6 });
    const side = map.roads[1], clearOfSide = (x, w, top) => !side || top !== low || x + w < sx - 5.6 || x > sx + 5.6;

    let n = 0; const landmark = Math.floor(span(0, 3)), gaps = [];
    for (const top of [true, false]) {
        let x = 7 + span(0, 3), last = null;
        while (x < W - 9) {
            const w = half(span(9.5, 13.5)), shape = pick(T.shapes || ['chamfer', 'setback', 'wing', 'overhang', 'slant', 'court', 'nose', 'plain']), east = chance(0.5), add = shape === 'wing' ? half(span(3, 4.5)) : shape === 'corner' || shape === 'drum' ? 2.8 : 0, left = east ? 0 : add, all = w + add;
            const up = raised(x, all, top); if (x + all > W - (up ? 7.5 : 2)) break;
            if (!clearOfSide(x, all, top)) { x += 1.5; continue; }
            if (top === highTop && !whole && x < x0 + 2 && x + all > x0 - 1.5) { x = x0 + 2; continue; }
            const rows = [0, 0.25, 0.5, 0.75, 1].map(t => roadAt(x + all * t)), edge = top ? Math.min(...rows) : Math.max(...rows), gap = up ? Math.abs(edge - ledge) + 2.9 : T.width / 2 + (T.surface === 'lawn' ? 4 : 3.6), room = top ? edge - gap - 1.5 : D - (edge + gap) - 1.5, d = half(Math.min(span(7.5, 10.5), room) - 0.25);
            if (d >= 6.5) {
                map.buildings.push(building({ T, rng, pick, span, chance, id: `b${++n}`, x: half(x + left), y: half(top ? edge - gap - d : edge + gap), w, d, h: up ? R(H + 0.08) : 0.2, street: top ? 's' : 'n', tall: n === landmark + 1, shape, east, extra: add }));
                if (up) { gaps.push([last ?? x0 + (whole ? 2 : 3.5), x]); last = x + all; }
            }
            x += all + span(3.4, 5);
        }
        if (top === highTop && last != null) gaps.push([last, W - 6.5]);
    }
    const ways = gaps.filter(g => g[1] - g[0] > 2.8).sort((a, b) => (b[1] - b[0]) - (a[1] - a[0])).slice(0, 2);
    ways.forEach(([a, b], i) => { const x = Math.floor((a + b) / 2) + (b - a > 4 ? 0 : 0.5), wide = b - a > 4 ? 2 : 1.6; map.steps.push({ id: `s${i + 1}`, x, y: R((highTop ? Math.max : Math.min)(edgeY(x - 1), edgeY(x + 1))), yaw: highTop ? -90 : 90, h0: 0.12, h1: H, width: wide }); });
    map.buildings.forEach(againstWalls);
    dress({ T, map, rng, pick, span, chance, line, roadAt, W, D });
    return map;
}

function building({ T, rng, pick, span, chance, id, x, y, w, d, h, street, tall, shape, east, extra }) {
    const back = street === 's' ? 'n' : 's', use = pick(T.uses), floors = use === 'depot' ? 1 : Math.min(w >= 12.5 ? 3 : 2, tall ? T.levels[1] : pick(T.levels));
    const height = use === 'depot' ? R(span(4.8, 5.8)) : 3.4, levels = Array.from({ length: floors }, (_, i) => ({ height: i ? 3.1 : height })), sy = street === 's' ? d : 0;
    const b = { id, h, name: { shop: 'Shop', office: 'Offices', home: 'House', depot: 'Depot', lab: 'Laboratory' }[use], x, y, material: { shop: 'brick', office: 'concrete', home: pick(['plaster', 'timber', 'brick']), depot: 'metal', lab: 'concrete' }[use], skin: pick(T.skins), levels, blocks: [{ id: 'a', shape: 'box', x: 0, y: 0, w, d, ...(use === 'depot' && w * d >= 100 && !['wing', 'corner', 'drum'].includes(shape) ? { corner: 1.8 } : {}) }], openings: [], walls: [], stairs: [], ladders: [], decks: [], props: [] };
    let o = 0; const open = (kind, block, spot, level = 0) => b.openings.push({ id: `o${++o}`, kind, block, level, ...spot });
    if (shape === 'corner' || shape === 'drum') {
        const r = R(shape === 'drum' ? span(3, 3.4) : span(2.6, 3));
        b.blocks.push({ id: 'r', shape: 'round', x: east ? w - 0.6 : 0.6, y: R(street === 's' ? d - r + 0.6 : r - 0.6), r });
        const face = street === 's' ? 90 : -90, turn = east ? -1 : 1;
        for (let l = 0; l < floors; l++) for (const a of [face + 10 * turn, face + 55 * turn]) open(l ? 'window' : 'tall_window', 'r', { angle: a }, l);
    }
    if (shape === 'wing') { const ww = extra + 0.5, wd = half(d * span(0.5, 0.65)); b.blocks.push({ id: 'w', shape: 'box', x: east ? w - 0.5 : 0.5 - ww, y: street === 's' ? 0 : d - wd, w: ww, d: wd, from: 0, to: 0 }); open('window', 'w', { side: east ? 'e' : 'w', at: 0.5 }); }
    const door = R(span(0.4, 0.6)), wide = front[use];
    open(use === 'home' ? 'door' : use === 'depot' ? 'door' : 'double_door', 'a', { side: street, at: door });
    for (const at of [door - 0.29, door + 0.29]) if (at > 0.12 && at < 0.88) open(at === door - 0.29 ? wide : pick([wide, 'wide_window']), 'a', { side: street, at: R(at) });
    open(use === 'depot' ? 'roller' : 'door', 'a', { side: back, at: R(span(0.55, 0.75)) }); open('window', 'a', { side: back, at: 0.25 });
    for (const s of ['e', 'w']) { open(use === 'depot' ? 'strip' : 'window', 'a', { side: s, at: 0.3 }); if (chance(0.45)) open('door', 'a', { side: s, at: 0.7 }); else open('window', 'a', { side: s, at: 0.72 }); }
    for (let l = 1; l < floors; l++) for (const [s, len] of [[street, w], [back, w], ['e', d], ['w', d]]) { const k = Math.max(1, Math.round(len / 4)); for (let i = 0; i < k; i++) open(chance(0.25) ? 'wide_window' : 'window', 'a', { side: s, at: R((i + 0.5) / k) }, l); }

    const F = levelHeights(b), by = R(street === 's' ? (y % 1 ? 1 : 1.5) : d - ((y + d) % 1 ? 1 : 1.5));
    for (let l = 0; l < floors - 1; l++) { const run = (F[l + 1] - F[l]) / 0.8, start = l % 2 ? w - 1.6 : 1.6; if (run + 3.2 < w) b.stairs.push({ id: `s${l + 1}`, x: R(start), y: by, yaw: l % 2 ? 180 : 0, level: l, width: 1.4 }); else b.stairs.push({ id: `s${l + 1}`, kind: 'spiral', x: half(l % 2 ? w - 2.5 : 2.5), y: half(street === 's' ? 2.5 : d - 2.5), yaw: l % 2 ? 0 : 180, level: l }); }
    if (floors > 1) b.openings = b.openings.filter(q => !(q.level === 0 && q.side === back && q.kind === 'door' && q.block === 'a')).concat(use === 'home' || chance(0.6) ? [{ id: `o${++o}`, kind: 'door', block: 'a', side: east ? 'w' : 'e', at: street === 's' ? 0.78 : 0.22, level: 0 }] : []);
    const mid = street === 's' ? R(d * 0.42 + 0.6) : R(d * 0.58 - 0.6);
    for (let l = 0; l < floors; l++) {
        if (use === 'depot' || (l === 0 && floors === 1 && d < 7.5)) continue;
        
        if (l === 0 || chance(0.6)) b.walls.push({ id: `m${l}`, path: [[0.15, mid], [w - 0.15, mid]], level: l, openings: [{ kind: 'arch', at: l % 2 ? 0.25 : 0.72 }, { kind: 'door', at: l % 2 ? 0.7 : 0.3 }] });
        if (w > 10.5 && chance(0.7)) { const xx = R(w * span(0.42, 0.6)); b.walls.push({ id: `c${l}`, path: street === 's' ? [[xx, mid + 0.1], [xx, d - 0.15]] : [[xx, 0.15], [xx, mid - 0.1]], level: l, openings: [{ kind: 'door', at: 0.5 }] }); }
    }
    if (use === 'depot') { const mw = R(Math.min(4.6, w * 0.36)), h = R(F[0] + 2.7), run = 2.7 / 0.8; b.decks.push({ id: 'mezzanine', shape: 'box', x: 0.3, y: 0.3, w: mw, d: R(d - 0.6), h }); b.stairs.push({ id: 'm', x: R(0.3 + mw + run), y: half(d / 2), yaw: 180, h0: F[0], h1: h, width: 1.4, open: true }); }
    const pitch = T.roof === 'gable' && ['wing', 'plain'].includes(shape);
    if (pitch || (use === 'depot' && chance(0.5))) b.roof = { kind: 'gable' };
    else {
        b.roof = { kind: 'flat', parapet: 0.95 };
        const s = chance(0.5) ? 'e' : 'w', wingThere = ['wing', 'corner', 'drum', 'nose'].includes(shape) && (s === 'e') === east, use2 = wingThere ? (s === 'e' ? 'w' : 'e') : s;
        b.ladders.push({ id: 'l', x: use2 === 'e' ? w + 0.14 : -0.14, y: half(d / 2) + 0.5, yaw: use2 === 'e' ? 180 : 0, h0: R(F[0] - 0.08), h1: R(F.at(-1)) });
        b.openings = b.openings.filter(q => !(q.block === 'a' && q.side === use2 && q.at > 0.33 && q.at < 0.75));
        b.props.push({ id: 'ac', kind: 'hvac', x: R(w * 0.35), y: R(d * 0.45), h: R(F.at(-1)) }, { id: 'v', kind: 'vent', x: R(w * 0.7), y: R(d * 0.3), h: R(F.at(-1)) });
    }
    if (floors > 1 && !['setback', 'overhang', 'court', 'slant'].includes(shape) && chance(0.6)) { b.decks.push({ id: 'balcony', shape: 'box', x: R(w * 0.3), y: street === 's' ? d : -1.8, w: R(Math.max(3.4, w * 0.36)), d: 1.8, level: 1 }); const at = R((w * 0.3 + Math.max(3.4, w * 0.36) / 2) / w); b.openings = b.openings.filter(q => !(q.level === 1 && q.block === 'a' && q.side === street && Math.abs(q.at - at) * w < 1.9)); open('glass_door', 'a', { side: street, at }, 1); }
    const kit = { shop: ['shelving', 'counter', 'shelving'], office: ['desk', 'sofa', 'bookcase'], home: ['sofa', 'table', 'kitchen'], depot: ['rack', 'pallets', 'crates'], lab: ['console', 'servers', 'desk'] }[use];
    const fy = street === 's' ? d - 2.6 : 2.6; let p = 0;
    kit.forEach((kind, i) => b.props.push({ id: `p${++p}`, kind, x: R(w * (0.2 + i * 0.3)), y: R(i % 2 ? d / 2 + (street === 's' ? 1.2 : -1.2) : fy), yaw: use === 'depot' ? 90 : 0, level: 0 }));
    for (let l = 1; l < floors; l++) [['desk', 0.28], [use === 'home' ? 'bed' : 'bookcase', 0.72]].forEach(([kind, u]) => b.props.push({ id: `p${++p}`, kind, x: R(w * u), y: R(street === 's' ? d - 2.4 : 2.4), level: l }));
    for (let l = 0; l < floors; l++) b.props.push({ id: `lamp${l}`, kind: 'ceiling_lamp', x: R(w / 2), y: R(d * 0.55), h: R(F[l] + 2.5) });
    void rng; void OPENINGS;
    if (use !== 'depot') massing(b, { shape, east, w, d, street, floors });
    return b;
}

const MASSING = {
    chamfer: (w, d) => [[0, 0], [w, 0], [w, d - 2], [w - 2, d], [2, d], [0, d - 2]],
    setback: (w, d, l) => [[0, 0], [w, 0], [w, d - (l ? 2.5 : 0)], [0, d - (l ? 2.5 : 0)]],
    overhang: (w, d, l) => [[0, 0], [w, 0], [w, d + (l ? 1.3 : 0)], [0, d + (l ? 1.3 : 0)]],
    slant: (w, d, l, east) => (east ? [[0, 0], [w, 0], [w, d - 2.2], [0, d]] : [[0, 0], [w, 0], [w, d], [0, d - 2.2]]),
    court: (w, d) => [[0, 0], [w, 0], [w, d], [w - 3.6, d], [w - 3.6, d - 2], [3.6, d - 2], [3.6, d], [0, d]],
    nose: (w, d, l, east) => { const c = w - d * 0.34, arc = Array.from({ length: 15 }, (_, i) => { const a = -Math.PI / 2 + i / 14 * Math.PI; return [c + Math.cos(a) * d * 0.34, d / 2 + Math.sin(a) * d / 2]; }), ring = [[0, 0], ...arc, [0, d]]; return east ? ring : ring.map(([x, y]) => [w - x, y]).reverse(); }
};
function massing(b, { shape, east, w, d, street, floors }) {
    const make = MASSING[shape]; if (!make) return;
    const flip = y => (street === 's' ? y : d - y), rings = Array.from({ length: floors }, (_, l) => { const r = make(w, d, l, east).map(([x, y]) => [R(x), R(flip(y))]); return street === 's' ? r : r.reverse(); }), same = floors < 2 || JSON.stringify(rings[0]) === JSON.stringify(rings[1]);
    const cross = (l, axis, v) => rings[l].flatMap((p, i) => { const q = rings[l][(i + 1) % rings[l].length], o = 1 - axis; return (p[axis] - v) * (q[axis] - v) <= 0 && Math.abs(q[axis] - p[axis]) > 1e-6 ? [p[o] + (q[o] - p[o]) * (v - p[axis]) / (q[axis] - p[axis])] : []; });
    b.blocks = [{ id: 'a', shape: 'poly', x: 0, y: 0, points: rings[0], ...(same ? {} : { from: 0, to: 0 }) }, ...(same ? [] : [{ id: 'u', shape: 'poly', x: 0, y: 0, points: rings[1], from: 1, to: floors - 1 }]), ...b.blocks.slice(1)];
    for (const o of b.openings) if (o.block === 'a' && o.side) {
        const l = o.level || 0, along = o.side === 'n' || o.side === 's', v = Math.max(0.6, (along ? w : d) * o.at), hit = cross(l, along ? 0 : 1, v), at = o.side === 's' || o.side === 'e' ? Math.max(...hit) : Math.min(...hit);
        if (!same && l) o.block = 'u'; o.point = (along ? [v, at] : [at, v]).map(R); delete o.side; delete o.at;
    }
    for (const q of b.walls) { const l = q.level || 0, down = Math.abs(q.path[0][0] - q.path[1][0]) < 0.01, v = down ? q.path[0][0] : q.path[0][1], hit = cross(l, down ? 0 : 1, v), lo = Math.min(...hit) + 0.15, hi = Math.max(...hit) - 0.15; if (!down) q.path = [[R(lo), v], [R(hi), v]]; else if (street === 's') q.path[1][1] = R(hi); else q.path[0][1] = R(lo); }
    for (const l of b.ladders) { const hit = cross(0, 1, l.y); l.x = R(l.yaw === 180 ? Math.max(...hit) + 0.14 : Math.min(...hit) - 0.14); }
}

function dress({ T, map, rng, pick, span, chance, line, roadAt, W, D }) {
    let n = 0; const placed = [], half2 = T.width / 2;
    const clear = (x, y, r) => x > 1.5 && y > 1.5 && x < W - 1.5 && y < D - 1.5 && placed.every(p => Math.hypot(p[0] - x, p[1] - y) > r + p[2]) && map.buildings.every(b => { const g = 1.3, ex = b.blocks.reduce((m, k) => { const r = k.points ? [Math.min(...k.points.map(p => p[0])), Math.min(...k.points.map(p => p[1])), Math.max(...k.points.map(p => p[0])), Math.max(...k.points.map(p => p[1]))] : [k.x - (k.r || 0), k.y - (k.r || 0), k.x + (k.r || k.w), k.y + (k.r || k.d)]; return [Math.min(m[0], r[0]), Math.min(m[1], r[1]), Math.max(m[2], r[2]), Math.max(m[3], r[3])]; }, [0, 0, 0, 0]); return x < b.x + ex[0] - g || x > b.x + ex[2] + g || y < b.y + ex[1] - g - (b.decks.length ? 1 : 0) || y > b.y + ex[3] + g + (b.decks.length ? 1 : 0); });
    const put = (kind, x, y, yaw = 0, r = 1.6, extra = {}) => { if (!clear(x, y, r)) return false; placed.push([x, y, r]); map.props.push({ id: `p${++n}`, kind, x: R(x), y: R(y), yaw: Math.round(yaw), ...extra }); return true; };
    const heading = x => { const i = line.findIndex(p => p[0] > x), a = line[Math.max(0, i - 1)], b = line[Math.max(1, i)]; return Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; };
    map.spawns.player = [[3.5, R(roadAt(3.5) - half2 - 1.2)]]; placed.push([3.5, map.spawns.player[0][1], 3]);
    for (const q of map.steps) { const u = q.yaw > 0 ? 1 : -1; placed.push([q.x, q.y - u, 1.6], [q.x, q.y + u * 2, 1.6], [q.x, q.y + u * 5, 1.4]); }
    for (let x = 9; x < W - 4; x += span(6.5, 9)) { const s = chance(0.5) ? 1 : -1; put(pick(T.cars), x, roadAt(x) + s * (half2 - 1.5), heading(x) + (s > 0 ? 180 : 0), 3.4); }
    for (const s of [1, -1]) for (let x = 7 + span(0, 2); x < W - 3; x += span(4.2, 6)) put(pick(T.cover), x, roadAt(x) + s * (half2 + 1.1), heading(x) + (chance(0.25) ? 90 : 0), 1.5);
    for (let x = 6; x < W; x += 11) { const s = Math.round(x / 11) % 2 ? 1 : -1; put('streetlight', x, roadAt(x) + s * (half2 + 0.5), heading(x) + (s > 0 ? 180 : 0), 0.4); }
    for (let i = 0; i < 26; i++) { const x = span(2, W - 2), y = span(2, D - 2); if (project(line, false, [x, y]).off > half2 + 2.6) put(chance(0.55) ? T.green : pick(T.cover), x, y, chance(0.5) ? 90 : 0, 1.7); }
    for (let i = 0; i < (T.crystals || 0) * 3 && map.props.filter(p => p.kind === 'crystal').length < T.crystals; i++) put('crystal', span(8, W - 4), span(4, D - 4), span(0, 360), 1.2, { scale: R(span(0.8, 1.5)) });
    void dist; void rng;
}
