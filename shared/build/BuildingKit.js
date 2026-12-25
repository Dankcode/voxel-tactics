import * as G from './Geometry.js';
import { shapeRing } from './Geometry.js';

const R = v => Math.round(v * 100) / 100;
export const STOREY = 3.2, STREET = 0.2;
export const floorAt = l => R(STREET + STOREY * l);

function shell(name, w, d, floors, o = {}) {
    const b = { id: 'b', name, x: 0, y: 0, rot: 0, h: o.h ?? STREET, skin: o.skin || 'downtown', material: o.material || 'concrete', levels: Array.from({ length: floors }, () => ({ height: o.height || STOREY })), blocks: [], openings: [], walls: [], stairs: [], ladders: [], decks: [], hatches: [], gaps: [], rooms: [], props: [], roof: { kind: 'flat', parapet: 0.95 } };
    let n = 0; const next = s => `${s}${++n}`;
    return Object.assign(Object.create({
        block(id, spec) { this.blocks.push({ id, x: 0, y: 0, ...spec }); return this; },
        open(kind, block, spot, level = 0, extra = {}) { this.openings.push({ id: next('o'), kind, block, level, ...spot, ...extra }); return this; },
        side(kind, block, side, ats, level = 0, extra) { for (const at of ats) this.open(kind, block, { side, at }, level, extra); return this; },
        around(kind, block, level, spacing, extra = {}, skip = () => false) {
            const k = this.blocks.find(q => q.id === block), ring = G.place(shapeRing(k), { x: k.x, y: k.y, rot: k.rot || 0 }), total = G.lineLength(ring, true), count = Math.max(1, Math.floor(total / spacing));
            for (let i = 0; i < count; i++) { let s = (i + 0.5) / count * total, j = 0; for (; s > G.dist(ring[j], ring[(j + 1) % ring.length]); j = (j + 1) % ring.length) s -= G.dist(ring[j], ring[(j + 1) % ring.length]); const a = ring[j], e = ring[(j + 1) % ring.length], p = G.lerp(a, e, s / G.dist(a, e)).map(R); if (!skip(p)) this.open(kind, block, { point: p }, level, extra); }
            return this;
        },
        wall(path, openings = [], level = 0, extra = {}) { this.walls.push({ id: next('m'), path, level, openings: openings.map(q => (typeof q === 'number' ? { kind: 'arch', at: q } : q)), ...extra }); return this; },
        stair(x, y, yaw, level, extra = {}) { this.stairs.push({ id: next('s'), x, y, yaw, level, width: 1.4, ...extra }); return this; },
        spiral(x, y, yaw, level) { this.stairs.push({ id: next('s'), kind: 'spiral', x, y, yaw, level }); return this; },
        ladder(x, y, yaw, h0, h1) { this.ladders.push({ id: next('l'), x, y, yaw, h0, h1 }); return this; },
        deck(spec) { this.decks.push({ id: next('k'), ...spec }); return this; },
        hatch(spec, level, rail) { this.hatches.push({ id: next('h'), ...spec, level, ...(rail === false ? { rail } : {}) }); return this; },
        gap(x, y, level) { this.gaps.push({ x, y, level }); return this; },
        prop(kind, x, y, yaw = 0, level = 0, extra = {}) { this.props.push({ id: next('p'), kind, x: R(x), y: R(y), yaw, ...(extra.h == null ? { level } : {}), ...extra }); return this; },
        roofProp(kind, x, y, yaw = 0, extra = {}) { return this.prop(kind, x, y, yaw, 0, { h: R(this.top()), ...extra }); },
lamps(points, level = 0, kind = 'strip_light', yaw = 0) { const f = this.floor(level) + this.levels[level].height - 0.29; for (const [x, y] of points) this.prop(kind, x, y, yaw, level, { h: R(f) }); return this; },
        room(style, x, y, w, d, level = 0) { this.rooms.push({ id: next('z'), style, x, y, w, d, level }); return this; },
        set(set, x, y, w, d, level = 0, extra = {}) { this.rooms.push({ id: next('r'), set, x: R(x), y: R(y), w: R(w), d: R(d), level, ...extra }); return this; },
        floor(l) { let h = this.h; for (let i = 0; i < l; i++) h += this.levels[i].height; return R(h); },
        top() { return this.floor(this.levels.length); }
    }), b, { size: [w, d] });
}
const mark = (b, extra) => Object.assign(b, extra);

export function home(c, { floors = c.pick([1, 1, 2]), skin = c.pick(['suburb', 'timber', 'brick']) } = {}) {
    const w = c.pick([10, 11, 12]), d = 9, b = shell('House', w, d, floors, { skin, material: { suburb: 'plaster', timber: 'timber', brick: 'brick' }[skin] }).block('a', { shape: 'box', w, d }), m = Math.round(w * 0.56);
    b.open('door', 'a', { side: 's', at: (m - 1.5) / w }).open('wide_window', 'a', { side: 's', at: 0.17 }).open('wide_window', 'a', { side: 's', at: 0.8 }).open('glass_door', 'a', { side: 'n', at: (m + 0.5) / w }).side('window', 'a', 'n', [0.88]).side('window', 'a', 'w', [0.3, 0.7]).side('window', 'a', 'e', [0.25, 0.75]);
    if (floors > 1) {
        b.wall([[m, d - 0.15], [m, d - 3]]).set('living', 0, 2.6, m, d - 2.6).set('kitchen', m, 0, w - m, d).stair(1.4, 1.5, 0, 0);
        b.side('window', 'a', 's', [0.2, 0.5, 0.8], 1).side('window', 'a', 'n', [0.88], 1).side('window', 'a', 'w', [0.7], 1).side('window', 'a', 'e', [0.3, 0.7], 1).set('bedroom', 0, 0, w, d, 1);
    } else b.wall([[m, d - 0.15], [m, d - 3]]).set('living', 0, 0, m, d).set(c.pick(['kitchen', 'kitchen', 'bedroom']), m, 0, w - m, d);
    b.roof = { kind: 'gable', along: 'x' };
    return mark(b, { use: 'home' });
}

export function residence(c, { skin = 'suburb' } = {}) {
    const w = 17, d = 10, b = shell('Residence', w, d, 2, { skin }).block('a', { shape: 'box', w: 15, d: 10, from: 0, to: 0 }).block('u', { shape: 'box', x: 3, y: 0, w: 14, d: 10, from: 1, to: 1 });
    b.open('glass_door', 'a', { side: 's', at: 0.43 }).open('double_door', 'a', { side: 'n', at: 0.6 }).side('curtain', 'a', 's', [0.2, 0.75], 0, { w: 3.6 }).side('wide_window', 'a', 'w', [0.25]).side('wide_window', 'a', 'e', [0.3, 0.7]).side('window', 'a', 'n', [0.25]);
    b.open('glass_door', 'u', { point: [3, 5.5] }, 1).side('curtain', 'u', 's', [0.25, 0.72], 1, { w: 3.4, h: 2.3 }).side('wide_window', 'u', 'n', [0.55, 0.85], 1).side('wide_window', 'u', 'e', [0.5], 1);
    b.stair(7.4, 1.5, 0, 0).stair(-3.7, 5.5, 0, 0, { h0: 0.12, h1: floorAt(1), open: true }).wall([[9, 9.85], [9, 6.8]]).wall([[10, 9.85], [10, 6.2]], [], 1);
    b.set('living', 0, 2.4, 9, 7.6).set('kitchen', 9, 2.4, 6, 7.6).set('bedroom', 10, 2.4, 7, 7.6, 1).set('living', 3, 2.4, 7, 7.6, 1);
    b.prop('planter', 1.2, 2, 90, 1).prop('planter', 1.2, 8.4, 90, 1).ladder(17.14, 7.5, 180, 0.12, b.top()).roofProp('hvac', 6, 5).roofProp('hvac', 12, 5);
    return mark(b, { use: 'residence' });
}

export function shop(c, { w = c.pick([10, 11, 13]), d = 9, skin = c.pick(['brick', 'downtown', 'brick']), kind = c.pick(['grocery', 'diner', 'laundry', 'market']) } = {}) {
    const b = shell({ grocery: 'Corner shop', diner: 'Diner', laundry: 'Laundromat', market: 'Thrift store' }[kind], w, d, 1, { skin, material: skin === 'brick' ? 'brick' : 'concrete' }).block('a', { shape: 'box', w, d }), east = c.chance(0.5);
    b.open('double_door', 'a', { side: 's', at: 0.5 }).side('storefront', 'a', 's', [0.17, 0.83], 0, { w: 2.6 }).open('door', 'a', { side: 'n', at: 0.5 }).open('door', 'a', { side: east ? 'w' : 'e', at: 0.2 }).side('window', 'a', 'w', [0.75]).side('window', 'a', 'e', [0.75]).set(kind, 0, 0, w, d);
    b.ladder(east ? -0.14 : w + 0.14, d / 2, east ? 0 : 180, 0.12, b.top()).roofProp('hvac', w * 0.32, d * 0.35).roofProp('hvac', w * 0.68, d * 0.35).deck({ shape: 'box', x: w / 2 - 2, y: d, w: 4, d: 1.4, h: 2.9, rail: false, look: 'trim' });
    return mark(b, { use: 'shop' });
}

export function market(c, { name = 'Supermarket', skin = 'suburb' } = {}) {
    const w = 20, d = 11, b = shell(name, w, d, 1, { skin, height: 3.8 }).block('a', { shape: 'box', w, d });
    b.open('double_door', 'a', { side: 's', at: 0.5 }).side('storefront', 'a', 's', [0.14, 0.32, 0.68, 0.86], 0, { w: 3 }).open('roller', 'a', { side: 'n', at: 0.2 }).open('door', 'a', { side: 'n', at: 0.775 }).open('door', 'a', { side: 'e', at: 0.32 }).open('door', 'a', { side: 'w', at: 0.32 }).set('grocery', 0, 0, 12, d).set(c.pick(['diner', 'market']), 12, 0, 8, d);
    b.ladder(-0.14, 7.5, 0, 0.12, b.top()); for (const x of [4, 10, 16]) b.roofProp('hvac', x, 5);
    b.deck({ shape: 'box', x: 7, y: d, w: 6, d: 1.6, h: 3, rail: false, look: 'trim' });
    return mark(b, { use: 'market' });
}

export function mall(c, { name = 'Strip mall', skin = 'downtown' } = {}) {
    const w = 22, d = 10, b = shell(name, w, d, 1, { skin, height: 3.8 }).block('a', { shape: 'box', w, d }), kinds = c.pick([['grocery', 'diner'], ['laundry', 'market'], ['diner', 'market'], ['grocery', 'laundry']]);
    b.side('double_door', 'a', 's', [0.273, 0.727]).side('curtain', 'a', 's', [0.11, 0.5, 0.89], 0, { w: 3.6 }).side('door', 'a', 'n', [0.16, 0.84]).side('double_door', 'a', 'e', [0.75]).side('double_door', 'a', 'w', [0.75]).wall([[11, 0.15], [11, 5.4]]);
    b.set(kinds[0], 0, 0, 11, d).set(kinds[1], 11, 0, 11, d).ladder(22.14, 2.5, 180, 0.12, b.top()); for (const x of [5, 11, 17]) b.roofProp('hvac', x, 5);
    return mark(b, { use: 'mall' });
}

export function motel(c, { name = 'Motel', skin = 'suburb' } = {}) {
    const w = 16, d = 9, b = shell(name, w, d, 2, { skin, material: 'plaster' }).block('a', { shape: 'box', w, d, from: 0, to: 0 }).block('u', { shape: 'box', x: 7, y: 0, w: 9, d, from: 1, to: 1 });
    b.open('double_door', 'a', { side: 's', at: 0.25 }).open('wide_window', 'a', { side: 's', at: 0.08 }, 0, { w: 1.6 }).open('door', 'a', { side: 's', at: 0.9 }).open('wide_window', 'a', { side: 's', at: 0.68 }).side('window', 'a', 'n', [0.2, 0.75]).open('door', 'a', { side: 'n', at: 0.44 }).side('wide_window', 'a', 'w', [0.35]).side('window', 'a', 'e', [0.5]);
    b.open('glass_door', 'u', { point: [7, 5.5] }, 1).side('curtain', 'u', 's', [0.5], 1, { w: 3.6 }).side('window', 'u', 'n', [0.3, 0.7], 1).side('wide_window', 'u', 'e', [0.5], 1).wall([[8, 0.15], [8, 4.5]]);
    b.set('lobby', 0, 0, 8, d).set('motel', 8, 0, 8, d).set('motel', 7, 0, 9, d, 1).stair(-3.7, 5.5, 0, 0, { h0: 0.12, h1: floorAt(1), open: true }).prop('planter', 2, 1.4, 0, 1).prop('sofa', 4, 8, 180, 1).ladder(16.14, 2.5, 180, 0.12, b.top()).roofProp('hvac', 12, 4);
    return mark(b, { use: 'motel' });
}

export function school(c, { name = 'Elementary school', skin = 'brick' } = {}) {
    const w = 20, d = 12, b = shell(name, w, d, 1, { skin, material: 'brick', height: 3.6 }).block('a', { shape: 'box', w: 12, d }).block('c', { shape: 'box', x: 11.7, y: 0, w: 8.3, d: 8 });
    b.open('double_door', 'a', { side: 's', at: 0.5 }).side('wide_window', 'a', 's', [0.17, 0.83], 0, { w: 2.4 }).open('double_door', 'a', { side: 'w', at: 0.4 }).open('door', 'a', { side: 'n', at: 0.3 }).open('wide_window', 'a', { side: 'n', at: 0.7 }).open('glass_door', 'c', { point: [14.5, 8] }).open('wide_window', 'c', { point: [17.6, 8] }).side('wide_window', 'c', 'n', [0.5]).open('door', 'c', { side: 'e', at: 0.4 });
    b.wall([[11.85, 0.15], [11.85, 3]]).set('canteen', 0, 0, 11.7, d).set('classroom', 12, 0, 8, 8).ladder(-0.14, 9.5, 0, 0.12, b.top()).roofProp('hvac', 5, 5).roofProp('vent', 15, 4);
    return mark(b, { use: 'school' });
}

export function clinic(c, { name = 'Clinic', skin = 'lab' } = {}) {
    const w = 18, d = 12, b = shell(name, w, d, 2, { skin }).block('a', { shape: 'box', w, d, from: 0, to: 0 }).block('u', { shape: 'box', x: 0, y: 0, w, d: 9.5, from: 1, to: 1 });
    b.open('double_door', 'a', { side: 's', at: 0.5 }).side('storefront', 'a', 's', [0.17, 0.83]).open('double_door', 'a', { side: 'n', at: 0.72 }).open('door', 'a', { side: 'e', at: 0.625 }).side('wide_window', 'a', 'w', [0.65]).side('window', 'a', 'n', [0.5]);
    b.open('glass_door', 'u', { side: 's', at: 0.5 }, 1).side('wide_window', 'u', 's', [0.2, 0.8], 1).side('wide_window', 'u', 'n', [0.55, 0.85], 1).side('wide_window', 'u', 'w', [0.65], 1).side('wide_window', 'u', 'e', [0.5], 1);
    b.stair(1.8, 1.5, 0, 0).set('waiting', 0, 2.6, 9, 9.4).set('ward', 9, 0, 9, d).wall([[9, d - 0.15], [9, d - 4]]).set('ward', 0, 0, w, 9.5, 1).prop('planter', 3, 10.8, 0, 1).prop('planter', 15, 10.8, 0, 1).ladder(-0.14, 6.5, 0, 0.12, b.top()).roofProp('hvac', 5, 5).roofProp('hvac', 13, 5);
    return mark(b, { use: 'clinic', objective: true });
}

export function garage(c, { w = 14, d = 9, name = 'Auto shop', skin = 'brick' } = {}) {
    const b = shell(name, w, d, 1, { skin, material: skin === 'brick' ? 'brick' : 'metal', height: 3.8 }).block('a', { shape: 'box', w, d }), o = w - 4;
    b.open('roller', 'a', { side: 's', at: 2.5 / w }).open('roller', 'a', { side: 's', at: (o - 2) / w }).open('door', 'a', { side: 's', at: (w - 1.5) / w }).open('door', 'a', { side: 'n', at: 0.35 }).side('window', 'a', 'e', [0.3, 0.7]).side('strip', 'a', 'w', [0.5]).open('door', 'a', { side: 'n', at: (w - 1.5) / w }).set('workshop', 0, 0, w, d).ladder(-0.14, 2.5, 0, 0.12, b.top()).roofProp('hvac', w / 2, 4);
    return mark(b, { use: 'garage' });
}

export function office(c, { skin = c.pick(['downtown', 'brick', 'civic']) } = {}) {
    const w = c.pick([13, 14, 15]), d = 10, b = shell('Offices', w, d, 2, { skin, material: skin === 'brick' ? 'brick' : 'concrete' }).block('a', { shape: 'box', w, d, from: 0, to: 0 }).block('u', { shape: 'box', x: 0, y: 0, w, d: d - 2.5, from: 1, to: 1 });
    b.open('double_door', 'a', { side: 's', at: 0.5 }).side('storefront', 'a', 's', [0.2, 0.8], 0, { w: 3 }).open('double_door', 'a', { side: 'n', at: 0.79 }).side('window', 'a', 'w', [0.65]).side('window', 'a', 'e', [0.35, 0.65]).side('window', 'a', 'n', [0.52]);
    b.open('glass_door', 'u', { side: 's', at: 0.5 }, 1).side('wide_window', 'u', 's', [0.2, 0.8], 1).side('window', 'u', 'n', [0.55, 0.7, 0.85], 1).side('window', 'u', 'w', [0.6], 1).side('window', 'u', 'e', [0.5], 1);
    b.stair(1.8, 1.5, 0, 0).set('lobby', 0, 2.4, w, d - 2.4).set('cubicles', 0, 0, w, 7.5, 1).prop('planter', 2.6, d - 1.2, 0, 1).prop('planter', w - 2.6, d - 1.2, 0, 1).ladder(w + 0.14, 3.5, 180, 0.12, b.top()).roofProp('hvac', 4, 3.5).roofProp('hvac', 9, 3.5);
    return mark(b, { use: 'office' });
}

export function facility(c, { skin = 'lab', name = 'Syndicate headquarters' } = {}) {
    const w = 20, d = 12, b = shell(name, w, d, 2, { skin }).block('a', { shape: 'box', w, d, corner: 6, from: 0, to: 0 }).block('u', { shape: 'box', x: 3, y: 2, w: 14, d: 8, corner: 3, from: 1, to: 1 });
    b.open('double_door', 'a', { side: 's', at: 0.5 }).open('double_door', 'a', { side: 'n', at: 0.35 }).around('curtain', 'a', 0, 5.2, { w: 3.8 }, p => p[1] < 0.5);
    b.open('glass_door', 'u', { point: [13.5, 2] }, 1).open('glass_door', 'u', { point: [8.5, 10] }, 1).open('glass_door', 'u', { point: [11.5, 10] }, 1).around('wide_window', 'u', 1, 4.2, { w: 2.6 }, p => p[1] < 2.2 && p[0] > 10);
    b.stair(7.4, 3.5, 0, 0).hatch({ shape: 'box', x: 8, y: 5.4, w: 4, d: 2.4 }, 1).stair(9.2, -0.5, 0, 0, { h0: 0.12, h1: floorAt(1), run: 4, open: true, width: 0.96 }).deck({ shape: 'box', x: 13.1, y: -1, w: 1.8, d: 1.15, h: floorAt(1), rail: false }).gap(14, 0.1, 1);
    b.set('lab', 0, 0, w, d).set('cubicles', 3, 2, 14, 8, 1); for (const x of [7.5, 12.5]) b.prop('pillar', x, 8.4, 0, 0, { tall: 2.9 });
    for (const x of [4.6, 15.4]) b.prop('planter', x, 10.6, 0, 1); b.prop('planter', 10, 11, 0, 1).ladder(17.14, 5.5, 180, floorAt(1), b.top()).roofProp('hvac', 6.5, 4.5).roofProp('hvac', 13, 4.5);
    return mark(b, { use: 'facility' });
}

export function crescent(c, { skin = 'civic', name = 'Crescent' } = {}) {
    const w = 22, cx = 11, cy = 15, R0 = 14.6, R1 = 7.6, a0 = -140, a1 = -40, arc = (r, f, t) => Array.from({ length: 15 }, (_, i) => { const a = (f + (t - f) * i / 14) * G.DEG; return [R(cx + Math.cos(a) * r), R(cy + Math.sin(a) * r)]; });
    const b = shell(name, w, 11, 2, { skin, material: 'stone' }).block('a', { shape: 'poly', points: [...arc(R0, a0, a1), ...arc(R1, a1, a0)], from: 0, to: 0 }).block('u', { shape: 'poly', points: [...arc(R0, a0, a1), ...arc(R1 + 1.6, a1, a0)], from: 1, to: 1 });
    const on = (r, a) => ({ point: [R(cx + Math.cos(a * G.DEG) * r), R(cy + Math.sin(a * G.DEG) * r)] });
    b.open('double_door', 'a', on(R1, -90)).open('double_door', 'a', on(R0, -90)); for (const a of [-125, -108, -72, -55]) b.open('wide_window', 'a', on(R1, a), 0, { w: 1.9 }); for (const a of [-131, -118, -104, -76, -62, -49]) b.open('window', 'a', on(R0, a)).open('window', 'u', on(R0, a), 1);
    b.open('glass_door', 'u', on(R1 + 1.6, -90), 1); for (const a of [-126, -108, -72, -54]) b.open('wide_window', 'u', on(R1 + 1.6, a), 1, { w: 2 });
    b.stair(8.4, 2.5, 0, 0).prop('pillar', cx - 3.2, 5.8).prop('pillar', cx + 3.2, 5.8).set('lobby', 0, 0, w, 11);
    b.set('meeting', 0, 0, w, 11, 1);
    b.ladder(cx + 3.5, R(cy - Math.sqrt(R0 ** 2 - 3.5 ** 2) - 0.14), 90, 0.12, b.top());
    return mark(b, { use: 'crescent' });
}

export function podlab(c, { skin = 'lab', name = 'Field laboratory' } = {}) {
    const w = 21, d = 10, b = shell(name, w, d, 2, { skin }).block('w', { shape: 'round', x: 5, y: 5, r: 5, from: 0, to: 0 }).block('m', { shape: 'box', x: 7, y: 2, w: 8, d: 6, from: 0, to: 0 }).block('e', { shape: 'round', x: 16, y: 5, r: 5, from: 0, to: 1 });
    b.open('glass_door', 'm', { side: 's', at: 0.4375 }).open('glass_door', 'm', { side: 'n', at: 0.4375 }); for (const a of [70, 120, 170, 220, 270]) b.open('curtain', 'w', { angle: a }, 0, { w: 2.6, h: 2.2, sill: 0.5 }); for (const a of [-90, -40, 10, 60, 110]) b.open('curtain', 'e', { angle: a }, 0, { w: 2.6, h: 2.2, sill: 0.5 }).open('curtain', 'e', { angle: a }, 1, { w: 2.6, h: 2, sill: 0.6 });
    b.open('glass_door', 'e', { angle: 180 }, 1).spiral(17, 4, 180, 0).set('lab', 0, 0, 10, 10).set('waiting', 10, 0, 11, 10).set('lab', 11, 0, 10, 10, 1);
    b.roofProp('hvac', 3.4, 5, 0, { h: floorAt(1) }).roofProp('planter', 9.5, 3.4, 0, { h: floorAt(1) }).roofProp('planter', 9.5, 6.6, 0, { h: floorAt(1) }).ladder(-0.14, 5.5, 0, 0.12, floorAt(1));
    return mark(b, { use: 'lab' });
}

export function depot(c, { w = 17, d = 11, name = 'Depot', skin = 'industrial' } = {}) {
    const b = shell(name, w, d, 1, { skin, material: 'metal', height: 5.6 }).block('a', { shape: 'box', w, d });
    b.side('roller', 'a', 's', [0.3, 0.7]).side('roller', 'a', 'n', [0.7]).open('door', 'a', { side: 'n', at: 0.35 }).open('door', 'a', { side: 'e', at: 0.5 }).side('strip', 'a', 'w', [0.5]).side('strip', 'a', 's', [0.5]);
    b.deck({ shape: 'box', x: 0.3, y: 2.4, w: 3.7, d: R(d - 4.8), h: 3 }).stair(7.5, 5.5, 180, 0, { h0: STREET, h1: 3, run: 3.5, open: true });
    b.set('store', 4, 0, w - 4, d).prop('crates', 2, 3.4, 0, 0, { h: 3 }).prop('crates', 2, 7.6, 0, 0, { h: 3 });
    b.roof = c.chance(0.5) ? { kind: 'gable' } : b.roof; if (b.roof.kind !== 'gable') b.ladder(-0.14, d / 2, 0, 0.12, b.top()).roofProp('hvac', 5, 5.5).roofProp('hvac', 12, 5.5);
    return mark(b, { use: 'depot' });
}

export function hangar(c, { w = 16, d = 14 } = {}) {
    const b = shell('Hangar', w, d, 1, { skin: 'industrial', material: 'metal', height: 5 }).block('a', { shape: 'box', w, d }); b.roof = { kind: 'gable', along: 'y', rise: 2.4 };
    b.side('roller', 'a', 's', [0.2, 0.5, 0.8], 0, { w: 3.6, h: 3.8 }).open('door', 'a', { side: 'n', at: 0.5 }).open('door', 'a', { side: 'e', at: 0.4 }).open('door', 'a', { side: 'w', at: 0.4 }).side('strip', 'a', 'e', [0.7]).side('strip', 'a', 'w', [0.7]);
    b.prop('truck', w / 2, 6, 90).set('store', 0, 0, w, d);
    return mark(b, { use: 'hangar' });
}

export function tower(c, { skin = 'downtown', name = 'Headquarters' } = {}) {
    const w = 15, d = 12, b = shell(name, w, d, 3, { skin }); [[0, 12], [1, 10], [2, 8]].forEach(([l, dd]) => b.block(`f${l}`, { shape: 'box', w, d: dd, from: l, to: l }));
    b.open('double_door', 'f0', { side: 's', at: 0.5 }).side('storefront', 'f0', 's', [0.2, 0.8]).open('double_door', 'f0', { side: 'n', at: 0.66 }).side('wide_window', 'f0', 'w', [0.5]).side('wide_window', 'f0', 'e', [0.5]);
    for (const [l, dd] of [[1, 10], [2, 8]]) b.open('glass_door', `f${l}`, { point: [7.5, dd] }, l).side('curtain', `f${l}`, 's', [0.22, 0.78], l, { w: 3.6 }).side('wide_window', `f${l}`, 'w', [0.5], l).side('wide_window', `f${l}`, 'e', [0.5], l).side('window', `f${l}`, 'n', [0.35, 0.65], l);
    b.stair(3.2, 1.5, 0, 0).stair(11.8, 1.5, 180, 1).hatch({ shape: 'box', x: 5, y: 4, w: 5, d: 3 }, 1).set('lobby', 0, 2.4, w, d - 2.4).set('meeting', 0, 0, w, 10, 1).set('cubicles', 0, 0, w, 8, 2);
    for (const x of [4, 11]) for (const y of [4.5, 8]) b.prop('pillar', x, y, 0, 0, { tall: 2.9 });
    for (const [l, y] of [[1, 11], [2, 9]]) b.prop('planter', 4, y, 0, l).prop('planter', 11, y, 0, l);
    b.ladder(15.14, 4.5, 180, 0.12, b.top()).roofProp('hvac', 4, 4).roofProp('hvac', 11, 4);
    return mark(b, { use: 'tower', objective: true });
}

export function hall(c, { name = 'Market hall', skin = 'civic' } = {}) {
    const w = 16, d = 11, b = shell(name, w, d, 2, { skin, material: 'stone' }).block('a', { shape: 'box', w, d: 8.5, from: 0, to: 0 }).block('u', { shape: 'box', w, d, from: 1, to: 1 });
    b.open('double_door', 'a', { side: 's', at: 0.5 }).side('wide_window', 'a', 's', [0.2, 0.8]).open('double_door', 'a', { side: 'n', at: 0.75 }).side('window', 'a', 'w', [0.35, 0.7]).side('window', 'a', 'e', [0.35, 0.7]).side('tall_window', 'u', 's', [0.1, 0.3, 0.5, 0.7, 0.9], 1).side('window', 'u', 'n', [0.3, 0.7], 1).side('window', 'u', 'w', [0.5], 1).side('window', 'u', 'e', [0.5], 1);
    for (let i = 0; i < 5; i++) b.prop('pillar', 1 + i * 3.5, 10.4, 0, 0, { tall: 2.95 });
    b.stair(1.4, 1.5, 0, 0).hatch({ shape: 'box', x: 6, y: 3.5, w: 5, d: 3.5 }, 1).set('market', 0, 0, w, 8.5).set('meeting', 0, 0, w, d, 1);
    b.ladder(16.14, 5.5, 180, 0.12, b.top()).roofProp('vent', 4, 5).roofProp('vent', 12, 5).roofProp('hvac', 8, 5.5);
    return mark(b, { use: 'hall' });
}

export function townhouse(c, { w = 9, d = 8, turret = false } = {}) {
    const b = shell('Townhouse', w, d, 2, { skin: 'civic', material: 'stone' }).block('a', { shape: 'box', w, d }), east = c.chance(0.5);
    if (turret) { b.block('t', { shape: 'round', x: east ? w - 0.6 : 0.6, y: d - 0.8, r: 2.2 }); for (const l of [0, 1]) for (const a of east ? [95, 35, -20] : [85, 145, 200]) b.open('window', 't', { angle: a }, l, { w: 0.9, h: 1.6 }); }
    b.open('door', 'a', { side: 's', at: 0.5 }).open('wide_window', 'a', { side: 's', at: east ? 0.2 : 0.8 }).open('door', 'a', { side: 'n', at: 0.83 }).side('window', 'a', 'w', [0.4]).side('window', 'a', 'e', [0.4]).side('window', 'a', 's', [0.3, 0.7], 1).side('window', 'a', 'n', [0.3, 0.7], 1);
    b.stair(1.4, 1.5, 0, 0).set(c.pick(['living', 'kitchen']), 0, 2.4, w, d - 2.4).set('bedroom', 0, 0, w, d, 1);
    b.ladder(east ? -0.14 : w + 0.14, 4.5, east ? 0 : 180, 0.12, b.top()).roofProp('vent', w / 2 - 1.5, 3).roofProp('vent', w / 2 + 1.5, 3);
    return mark(b, { use: 'town' });
}

export function cellblock() {
    const w = 28, d = 13, b = shell('Cell block', w, d, 3, { skin: 'downtown' }).block('a', { shape: 'box', w, d }); b.finish = 'corridor';
    b.side('roller', 'a', 'w', [0.5]).side('roller', 'a', 'e', [0.5]).open('double_door', 'a', { side: 's', at: 0.5 }).open('breach', 'a', { side: 'n', at: 0.5 }, 0, { w: 2 });
    for (let l = 0; l < 3; l++) b.side('window', 'a', 'n', l ? [0.36, 0.5, 0.64, 0.8] : [0.36, 0.64, 0.8], l, { w: 0.8, h: 0.8, sill: 1.6 }).side('window', 'a', 's', [0.22, 0.36, 0.64, 0.78], l, { w: 0.8, h: 0.8, sill: 1.6 }).lamps([[6, 6.5], [14, 6.5], [22, 6.5]], l);
    for (const [l, xs] of [[0, [11.9, 15.9]], [1, [7.9, 13.9]]]) for (const x of xs) b.wall([[x, 0.15], [x, 3]], [], l);
    for (const l of [1, 2]) b.hatch({ shape: 'box', x: 9, y: 4.5, w: 5, d: 4 }, l).hatch({ shape: 'box', x: 16, y: 4.5, w: 5, d: 4 }, l);
    b.stair(2.6, 5.5, 0, 0).stair(25.4, 7.5, 180, 0).stair(6.6, 7.5, 180, 1).stair(21.4, 5.5, 0, 1);
    b.prop('bed', 12.7, 1.3).prop('debris', 14.2, 1.8).prop('papers', 13.6, 2.8, 40).prop('bed', 17, 1.3).prop('crates', 19, 1, 0).prop('table', 11, 6).prop('table', 11, 7).prop('table', 17, 7.4).prop('chair', 18.2, 7, 60).prop('counter', 9.5, 12.3, 180).prop('fridge', 7, 12.3, 180).prop('sandbags', 18, 11, 0).prop('sandbags', 20, 10, 90).prop('work_light', 21.4, 12, 200);
    b.prop('bed', 9, 1.3, 0, 1).prop('desk', 12, 0.8, 0, 1).prop('chair', 12, 1.6, 180, 1).prop('papers', 10.6, 2.4, 0, 1).prop('console', 14, 11.9, 180, 1).prop('lockers', 17, 12.4, 180, 1).prop('crates', 10, 11.9, 0, 1).prop('work_light', 15.6, 11.4, 0, 1);
    b.prop('desk', 13, 11, 180, 2).prop('chair', 13, 11.8, 0, 2).prop('bookcase', 17, 12.4, 180, 2).prop('sofa', 9, 12, 180, 2).prop('servers', 18, 1, 0, 2).prop('crates', 11, 1, 0, 2).prop('papers', 14.6, 10, 0, 2);
    for (const x of [8.4, 14.5, 21.6]) b.prop('pillar', x, 4, 0, 0, { tall: 2.9 }).prop('pillar', x, 9, 0, 0, { tall: 2.9 });
    b.ladder(-0.14, 3.5, 0, 0.12, b.top()).roofProp('hvac', 7, 6.5).roofProp('hvac', 21, 6.5);
    return mark(b, { use: 'cells', objective: true });
}

export function drum(c, { r = 3, floors = 3, name = 'Watch tower', skin = 'downtown' } = {}) {
    const w = 2 * r, b = shell(name, w, w, floors, { skin }).block('a', { shape: 'round', x: r, y: r, r });
    b.open('door', 'a', { angle: 90 }); for (let l = 0; l < floors; l++) for (const a of [0, 60, 120, 180, 240, 300]) if (l || a !== 60 && a !== 120) b.open('window', 'a', { angle: a }, l, l === floors - 1 ? { w: 2.2, h: 1.6, sill: 0.8 } : { w: 0.8 });
    for (let l = 0; l < floors; l++) { if (l < floors - 1) b.spiral(r, r, 90, l); b.lamps([[r, r + 1.9]], l); }
    return mark(b, { use: 'drum' });
}
export const plain = b => { const { use, size, objective, ...rest } = b; void use; void size; void objective; return JSON.parse(JSON.stringify(rest)); };
export { shell };
