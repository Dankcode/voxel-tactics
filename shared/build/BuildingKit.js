import * as G from './Geometry.js';
import { surfaceLook } from './Surfaces.js';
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
        porch(x, y, w, d, { side = 's', steps = [], level = 0, look = 'boards', roof = true, rail = true, ...o } = {}) {
            const h = this.floor(level), wide = side === 's' || side === 'n'; this.decks.push({ id: next('k'), shape: 'box', x, y, w, d, h, look, material: 'timber', ...(rail ? {} : { rail: false }) });
            for (const [u, v] of steps) this.gaps.push({ x: u, y: v, h });
            if (roof) (this.canopies ||= []).push({ id: next('c'), x, y, w, d, side, level, ...o }); void wide; return this;
        },
        chimney(x, y, w = 0.7, d = 1.3, h1 = R(this.top() + 2.9)) { (this.chimneys ||= []).push({ id: next('c'), x, y, w, d, h1 }); return this; },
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

const HOUSE = { suburb: 'plaster', timber: 'timber', brick: 'brick', civic: 'stone', lab: 'metal' };
const house = (name, w, d, floors, skin) => { const b = shell(name, w, d, floors, { skin, material: HOUSE[skin] || 'timber' }); b.roof = { kind: 'gable', along: 'x', edge: 'rail', look: 'boards' }; return b; };

export function bungalow(c, { skin = 'timber' } = {}) {
    const b = house('Bungalow', 12, 10, 1, skin).block('a', { shape: 'box', w: 12, d: 7, along: 'x', rise: 2.3 }).block('w', { shape: 'box', x: 7, y: 3, w: 5, d: 7, along: 'y', rise: 1.6 });
    b.open('door', 'a', { side: 's', at: 4.5 / 12 }).open('wide_window', 'a', { side: 's', at: 1.9 / 12 }, 0, { w: 2.2 }).open('glass_door', 'a', { side: 'n', at: 8.5 / 12 }).side('window', 'a', 'n', [0.18, 0.43, 0.9]).open('window', 'a', { side: 'w', at: 0.76 }).open('door', 'w', { side: 'e', at: 0.5 }).open('wide_window', 'w', { side: 's', at: 0.5 }).open('window', 'a', { side: 'e', at: 0.2 });
    b.porch(0, 7, 7, 2, { steps: [[4.5, 9]], posts: [0, 3, 6.9] }).chimney(-0.7, 1.7);
    b.wall([[7, 0.15], [7, 2.6]]).set('living', 0, 0, 7, 7).set(c.pick(['kitchen', 'kitchen', 'bedroom']), 7, 0, 5, 10);
    return mark(b, { use: 'home' });
}

export function ranch(c, { skin = 'timber', garage = c.chance(0.5) } = {}) {
    const b = house('Ranch house', 18, 11, 1, skin).block('a', { shape: 'box', w: 12, d: 8, along: 'x', rise: 2.5 }).block('w', { shape: 'box', x: 0, y: 4, w: 6, d: 7, along: 'y', rise: 1.9 }).block('g', { shape: 'box', x: 12, y: 2, w: 6, d: 8, along: 'y', rise: 1.9 });
    b.open('door', 'a', { side: 's', at: 8.5 / 12 }).open('window', 'a', { side: 's', at: 10.9 / 12 }).open('wide_window', 'w', { side: 's', at: 0.5 }).open('glass_door', 'w', { side: 'w', at: 3.5 / 7 }).open('window', 'w', { side: 'w', at: 0.86 }).open('glass_door', 'a', { side: 'n', at: 8.5 / 12 }).side('window', 'a', 'n', [0.24, 0.88]).open('window', 'a', { side: 'w', at: 0.2 });
    b.open('garage_door', 'g', { side: 's', at: 0.5 }, 0, garage ? { open: true } : {}).open('door', 'g', { side: 'n', at: 4.5 / 6 }).open('window', 'g', { side: 'e', at: 0.45 });
    b.porch(6, 8, 6, 2, { steps: [[8.5, 10]], posts: [0, 3.6, 6] }).chimney(-0.7, 1.2);
    b.wall([[12, 2.1], [12, 7.9]], [{ kind: 'door', at: 0.6 }]).wall([[6, 0.15], [6, 3.4]]).wall([[0.15, 4], [2.6, 4]]);
    b.set('bedroom', 0, 0, 6, 4).set('living', 0, 4, 6, 7).set('kitchen', 6, 0, 6, 8).set('carport', 12, 2, 6, 8);
    return mark(b, { use: 'ranch' });
}

export function colonial(c, { skin = 'timber' } = {}) {
    const b = house('House', 11, 11, 2, skin).block('a', { shape: 'box', x: 0, y: 3, w: 11, d: 6, along: 'x', rise: 2.1 }).block('k', { shape: 'box', x: 4, y: 0, w: 7, d: 6, from: 0, to: 0 });
    b.open('door', 'a', { side: 's', at: 5.5 / 11 }).side('window', 'a', 's', [0.14, 0.3, 0.7, 0.86]).open('glass_door', 'k', { side: 'n', at: 4.5 / 7 }).open('window', 'k', { side: 'n', at: 0.22 }).open('door', 'k', { side: 'e', at: 1.5 / 6 }).open('window', 'a', { side: 'w', at: 0.78 }).open('window', 'a', { side: 'e', at: 0.8 });
    b.side('window', 'a', 's', [0.12, 0.31, 0.5, 0.69, 0.88], 1, { w: 1.1 }).open('glass_door', 'a', { side: 'n', at: 7.5 / 11 }, 1).open('window', 'a', { side: 'n', at: 0.9 }, 1).side('window', 'a', 'w', [0.78], 1).side('window', 'a', 'e', [0.25], 1);
    b.porch(0, 9, 11, 2, { steps: [[5.5, 11]], posts: [0, 3.7, 7.3, 11] }).chimney(11, 5.2);
    b.stair(1.3, 4.5, 0, 0).stair(-0.1, 1.5, 0, 0, { h0: 0.12, h1: floorAt(1), open: true });
    b.set('living', 0, 5.4, 7, 3.6).set('kitchen', 7, 0, 4, 9).set('bedroom', 0, 5.4, 11, 3.6, 1).wall([[7, 8.85], [7, 7.2]], [], 1);
    b.prop('bench', 9.6, 0.7, 0, 0, { h: floorAt(1) }).prop('planter', 10.4, 2, 90, 0, { h: floorAt(1) });
    return mark(b, { use: 'home' });
}

export function split(c, { skin = 'timber' } = {}) {
    const b = house('Hillside house', 13, 10, 2, skin).block('a', { shape: 'box', x: 0, y: 0, w: 13, d: 8, along: 'x', rise: 2.4 });
    b.open('garage_door', 'a', { side: 's', at: 3 / 13 }, 0, { open: c.chance(0.6) }).open('door', 'a', { side: 's', at: 7.5 / 13 }).open('wide_window', 'a', { side: 's', at: 10.6 / 13 });
    b.open('glass_door', 'a', { side: 's', at: 6.5 / 13 }, 1).side('wide_window', 'a', 's', [0.2, 0.8], 1).open('door', 'a', { side: 'n', at: 8.5 / 13 }, 1).side('window', 'a', 'n', [0.88], 1).open('glass_door', 'a', { side: 'w', at: 5.5 / 8 }, 1).side('window', 'a', 'e', [0.6], 1);
    b.deck({ shape: 'box', x: 0, y: 8, w: 13, d: 2, h: floorAt(1), look: 'boards', material: 'timber', posts: true }).stair(6.4, 1.5, 180, 0).wall([[6.6, 2.7], [6.6, 7.85]], [{ kind: 'door', at: 0.7 }]);
    b.set('carport', 0, 2.4, 6.6, 5.6).set('living', 6.6, 0, 6.4, 8).set('living', 0, 2.4, 7, 5.6, 1).set('kitchen', 7, 0, 6, 8, 1);
    return mark(b, { use: 'split' });
}

const SLOPES = { home: ['living', 'kitchen', 'bedroom', 'living'], old: ['store', 'living', 'bedroom', 'living'], inn: ['diner', 'kitchen', 'motel', 'bedroom'], works: ['workshop', 'stock', 'cubicles', 'lab'], lab: ['lab', 'stock', 'cubicles', 'ward'], shop: ['grocery', 'stock', 'living', 'bedroom'], hall: ['market', 'store', 'meeting', 'living'] };
export function slope(c, { skin = 'civic', kind = 'old', name = 'House on the slope', roof = 'gable' } = {}) {
    const sets = SLOPES[kind], wide = kind === 'works' || kind === 'lab', b = shell(name, 13, 10, 2, { skin, material: HOUSE[skin] || 'metal' }).block('a', { shape: 'box', x: 0, y: 0, w: 13, d: 8, along: 'x', rise: 2.2 }); b.roof = roof === 'gable' ? { kind: 'gable', along: 'x', edge: 'rail', look: 'boards' } : { kind: 'flat', parapet: 0.9 };
    b.open(wide ? 'roller' : 'window', 'a', { side: 's', at: 3 / 13 }).open('door', 'a', { side: 's', at: 7.5 / 13 }).open(kind === 'shop' || kind === 'inn' ? 'storefront' : 'wide_window', 'a', { side: 's', at: 10.7 / 13 }, 0, { w: 2.8 });
    b.open('glass_door', 'a', { side: 's', at: 6.5 / 13 }, 1).side('wide_window', 'a', 's', [0.2, 0.8], 1).open('door', 'a', { side: 'n', at: 8.5 / 13 }, 1).side('window', 'a', 'n', [0.88], 1).open('door', 'a', { side: 'w', at: 5.5 / 8 }, 1).side('window', 'a', 'e', [0.6], 1);
    b.deck({ shape: 'box', x: 0, y: 8, w: 13, d: 2, h: floorAt(1), look: skin === 'lab' || skin === 'industrial' ? 'metal' : 'boards', material: 'timber', posts: true }).stair(6.4, 1.5, 180, 0).wall([[6.8, 7.85], [6.8, 5]], [], 0).wall([[7, 7.85], [7, 5.4]], [], 1);
    b.set(sets[0], 0, 2.4, 6.8, 5.6).set(sets[1], 6.8, 0, 6.2, 8).set(sets[2], 0, 2.4, 7, 5.6, 1).set(sets[3], 7, 0, 6, 8, 1); if (roof !== 'gable') b.ladder(13.14, 6.5, 180, floorAt(1) - 0.08, b.top()).roofProp('hvac', 3.4, 4).roofProp('vent', 9, 4).roofProp('crates', 6.4, 6.4);
    return mark(b, { use: 'slope' });
}

export function home(c, { floors = c.pick([1, 1, 2]), skin = c.pick(['timber', 'timber', 'brick']) } = {}) { return floors > 1 ? colonial(c, { skin }) : bungalow(c, { skin }); }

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
const STORE_LOOK = { floor: 'vinyl:beige', wall: 'plaster:cream', band: 'plaster:#8fa58c/#6f8069/#7c8f78', set: { goods: 'bright', paint: 'white', wood: 'pine', top: 'laminate:white' } };
export function cornerstore(c, { name = 'Corner store' } = {}) {
    const b = shell(name, 18, 12, 1, { skin: 'brick', material: 'brick', height: 3.6 }).block('a', { shape: 'box', w: 18, d: 12 }); b.inner = STORE_LOOK;
    b.open('double_door', 'a', { side: 's', at: 7 / 18 }).side('storefront', 'a', 's', [2.9 / 18, 11 / 18, 14.9 / 18], 0, { w: 3.6, sill: 0.45, h: 2.2 }).side('storefront', 'a', 'e', [9.4 / 12, 5.4 / 12], 0, { w: 3.4, sill: 0.45, h: 2.2 }).open('door', 'a', { side: 'w', at: 8.5 / 12 }).open('door', 'a', { side: 'n', at: 15.5 / 18 }).open('door', 'a', { side: 'w', at: 2.5 / 12 }).open('window', 'a', { side: 'n', at: 9 / 18 }, 0, { sill: 1.6, h: 0.8 });
    b.wall([[0.15, 5], [6, 5]], [{ kind: 'arch', at: 0.72, w: 1.8 }]).wall([[6, 0.15], [6, 5]], [{ kind: 'door', at: 0.3 }]).wall([[12.4, 0.15], [12.4, 3.6]]);
    b.room('shop', 0, 5, 18, 7).room('shop', 6, 0, 12, 5).room('stock', 0, 0, 6, 5);
    for (const [x, y] of [[8.4, 7.4], [8.4, 9.6], [13.4, 7.4], [13.4, 9.6]]) b.prop('shelving', x, y, 0);
    b.prop('cooler', 8.2, 0.65).prop('freezer', 10.4, 3.4, 90).prop('counter', 2.6, 7.2, 90).prop('checkout', 2.6, 9.4, 90).prop('bookcase', 0.45, 6.6, 90).prop('bookcase', 0.45, 10.4, 90).prop('bakery', 4.4, 10.9, 180).prop('machine', 11.6, 0.6).prop('sign', 9, 0.3).prop('trash', 5.2, 6.2).prop('papers', 6.4, 8.6);
    b.stair(17.1, 1.5, 180, 0).prop('desk', 15.4, 3.6, 180).prop('chair', 15.4, 4.6).prop('files', 13.3, 3, 0).prop('rack', 2, 0.7).prop('load', 4.4, 1.2).prop('boxes', 1.3, 3.2).prop('crates', 3.6, 3.6);
    b.lamps([[3, 8.5], [8.5, 8.5], [14, 8.5], [9, 2.4], [15.4, 3.8], [3, 2.6]], 0, 'tube_light').roofProp('hvac', 4.4, 3.4).roofProp('vent', 9, 8.6).roofProp('vent', 2.4, 9.4).roofProp('crates', 14.4, 8.8);
    return mark(b, { use: 'store' });
}

const DESKS = { floor: 'vinyl:beige', wall: 'plaster:white', set: { wood: 'oak', top: 'laminate:grey', cloth: 'fabric:blue', books: 'office', paint: 'white' } };
export function headquarters(c, { name = 'City offices' } = {}) {
    const b = shell(name, 24, 15, 3, { skin: 'brick', material: 'brick' }).block('m', { shape: 'box', w: 16, d: 15 }).block('e', { shape: 'box', x: 16, y: 0, w: 8, d: 7, from: 0, to: 1 }), L1 = floorAt(1), L2 = floorAt(2); b.inner = DESKS;
    b.open('double_door', 'm', { side: 's', at: 8 / 16 }, 0, {}).side('storefront', 'm', 's', [3.4 / 16, 12.6 / 16], 0, { w: 4.6, sill: 0.3, h: 2.4 }).side('storefront', 'm', 'w', [12.2 / 15, 7.6 / 15], 0, { w: 3.8, sill: 0.3, h: 2.4 }).open('door', 'm', { side: 'w', at: 2.5 / 15 }).open('door', 'm', { side: 'n', at: 11.5 / 16 }).open('roller', 'e', { side: 's', at: 5 / 8 }).open('door', 'e', { side: 'n', at: 0.5 }).open('storefront', 'm', { side: 'e', at: 12.4 / 15 }, 0, { w: 3.4, sill: 0.3, h: 2.4 });
    for (const l of [1, 2]) b.side('tall_window', 'm', 's', [0.1, 0.28, 0.46, 0.64, 0.82], l, { w: 1.1, sill: 0.7, h: 1.8 }).side('tall_window', 'm', 'w', [0.16, 0.38, 0.6, 0.84], l, { w: 1.1, sill: 0.7, h: 1.8 }).side('tall_window', 'm', 'n', [0.55, 0.85], l, { w: 1.1, sill: 0.7, h: 1.8 });
    b.side('tall_window', 'e', 's', [0.25, 0.75], 1, { w: 1.1, sill: 0.7, h: 1.8 }).side('tall_window', 'e', 'e', [0.5], 1, { w: 1.1, sill: 0.7, h: 1.8 }).open('door', 'm', { side: 'e', at: 13.5 / 15 }, 1).open('door', 'm', { side: 'e', at: 8.5 / 15 }, 2).open('glass_door', 'm', { side: 'e', at: 3.5 / 15 }, 2);
    b.wall([[16, 0.15], [16, 6.85]], [{ kind: 'arch', at: 0.55, w: 1.8 }]).wall([[16, 0.15], [16, 6.85]], [{ kind: 'arch', at: 0.55, w: 1.8 }], 1).wall([[8.4, 14.85], [8.4, 6.4]], [{ kind: 'arch', at: 0.72, w: 2.6 }], 2);
    b.stair(1.4, 1.5, 0, 0).stair(13.6, 1.5, 180, 1);
    const glass = { height: 1.05, material: 'glass' }; b.wall([[1.6, 8.4], [6.6, 8.4]], [], 0, glass).wall([[9.8, 8.4], [12.4, 8.4]], [], 0, glass).prop('turnstiles', 8.2, 8.4).prop('counter', 12, 10.6, 180).prop('counter', 13.9, 9.4, 90).prop('chair', 12.4, 9.7, 200).wall([[10.4, 7.2], [13.6, 7.2]], [], 0, { height: 2.4, material: 'timber' });
    b.prop('waiting', 3, 13.6, 180).prop('waiting', 2.2, 10.6, 90).prop('coffee_table', 4, 12).prop('planter', 6, 13.9).prop('plant', 15.3, 14.3).prop('vending', 9.4, 0.6).prop('sofa', 6.6, 4.4).prop('files', 12.8, 0.55).prop('machine', 0.6, 5.6, 90).prop('papers', 9, 5.6).prop('plant', 0.8, 14.2);
    b.prop('van', 20, 3.4, 90).prop('load', 17.4, 5.2).prop('tools', 23.4, 1).prop('barrel', 23.3, 5.8).prop('pallets', 22.8, 3.2);
    for (const [x, y] of [[3.2, 6.6], [6.8, 6.6], [3.2, 11.4], [6.8, 11.4], [12.6, 11.6]]) b.prop('cubicle', x, y, 0, 1); b.prop('whiteboard', 9.6, 12.8, 90, 1).prop('copier', 12.6, 5.2, 0, 1).prop('files', 14.9, 7.6, -90, 1).prop('desk', 12.4, 8.4, 0, 1).prop('chair', 12.4, 9.3, 180, 1).prop('plant', 0.8, 14.2, 0, 1).prop('plant', 15.2, 11, 0, 1).prop('bookcase', 8.4, 0.45, 0, 1).prop('papers', 5, 9, 30, 1);
    b.prop('dining', 20, 3.2, 90, 1).prop('kitchen', 21.6, 0.6, 0, 1).prop('fridge', 18.6, 0.6, 0, 1).prop('sofa', 18, 5.9, 180, 1).prop('plant', 23.3, 6.2, 0, 1);
    b.prop('conference', 4.2, 10.2, 90, 2).prop('counter', 0.6, 9.8, 90, 2).prop('tv', 4.2, 14.5, 180, 2).prop('picture', 0.24, 6.6, 90, 2).prop('plant', 0.8, 14.1, 0, 2).prop('plant', 7.6, 14.1, 0, 2).prop('desk', 11.4, 9.4, 0, 2).prop('chair', 11.4, 10.3, 180, 2).prop('desk', 13.8, 11.8, 90, 2).prop('chair', 12.9, 11.8, -90, 2).prop('files', 11.2, 14.4, 180, 2).prop('copier', 13.4, 14.3, 180, 2).prop('copier', 14.6, 14.3, 180, 2).prop('load', 14.9, 6.2, 0, 2).prop('sofa', 6, 4.4, 0, 2).prop('bookcase', 3, 0.45, 0, 2).prop('papers', 10, 12.6, 0, 2);
    for (const l of [0, 1, 2]) b.lamps([[4, 4.6], [12, 4.6], [4, 11], [12, 11]], l, 'tube_light', 90); b.lamps([[20, 3.5]], 0, 'tube_light').lamps([[20, 3.5]], 1, 'tube_light');
    b.deck({ shape: 'box', x: 16, y: 13, w: 2.6, d: 2, h: L1, look: 'metal' }).deck({ shape: 'box', x: 16, y: 7, w: 2.6, d: 2, h: L2, look: 'metal' }).stair(16.7, 8.6, 90, 0, { h0: 0.12, h1: L1, run: 4.4, width: 1.05, open: true }).stair(17.9, 13, -90, 0, { h0: L1, h1: L2, run: 4, width: 1.05, open: true }).ladder(16.14, 7.6, 180, L2, b.top());
    b.roofProp('hvac', 7, 4).roofProp('hvac', 11.6, 9.4).roofProp('vent', 3, 11).roofProp('vent', 13, 3).roofProp('crates', 4.6, 7.4).prop('hvac', 21, 3.4, 0, 0, { h: L2 }).prop('crates', 18.4, 1.4, 0, 0, { h: L2 });
    return mark(b, { use: 'headquarters', objective: true });
}
const HALL = { floor: 'concrete:warm', wall: 'corrugated:grey', set: { paint: 'yellow', wood: 'pine', goods: 'faded' } };
export function warehouse(c, { name = 'Goods hall', shut = c.pick([0, 1, 2]) } = {}) {
    const w = 32, d = 17, L1 = floorAt(1), b = shell(name, w, d, 2, { skin: 'industrial', material: 'metal' }).block('a', { shape: 'box', w, d }); b.roof = { kind: 'gable', along: 'x', rise: 2.4 }; b.inner = HALL;
    [6, 15, 24].forEach((x, i) => b.open(i === shut ? 'shutter' : 'roller', 'a', { side: 's', at: x / w }, 0, { w: 3.8, h: 2.9 })); b.open('door', 'a', { side: 's', at: 28.5 / w }).open('door', 'a', { side: 's', at: 10.5 / w }).open('door', 'a', { side: 'n', at: 4.5 / w }).open('roller', 'a', { side: 'n', at: 19 / w }, 0, { h: 2.9 }).open('door', 'a', { side: 'n', at: 28.5 / w }).open('door', 'a', { side: 'w', at: 15.5 / d }).open('door', 'a', { side: 'e', at: 11.5 / d });
    b.side('strip', 'a', 's', [0.1, 0.28, 0.47, 0.65, 0.84], 1, { w: 2.6, h: 0.9, sill: 1.1 }).side('strip', 'a', 'n', [0.2, 0.42, 0.64], 1, { w: 2.6, h: 0.9, sill: 1.6 }).side('window', 'a', 'w', [0.25, 0.8], 1, { w: 2, h: 1.1, sill: 1.1 }).side('window', 'a', 'e', [0.75], 1, { w: 2, h: 1.1, sill: 1.1 }).open('door', 'a', { side: 'w', at: 8.5 / d }, 1).open('door', 'a', { side: 'e', at: 4.5 / d }, 1);
    b.hatch({ shape: 'poly', x: 0, y: 0, points: [[3.1, 3.1], [25, 3.1], [25, 9], [w, 9], [w, d], [3.1, d]] }, 1).stair(28.5, 13, -90, 0).stair(7.1, 14.6, 180, 0); b.levels[1].look = 'plate';
    b.wall([[25, 0.15], [25, 7]], [{ kind: 'door', at: 0.72 }]).wall([[25, 7], [31.85, 7]], [{ kind: 'wide_window', at: 0.3 }, { kind: 'door', at: 0.72 }]);
    for (const x of [5.4, 8.5, 11.6]) b.prop('rack', x, 5.3); for (const x of [17.6, 20.7]) b.prop('rack', x, 5.3); for (const x of [10.2, 13.3]) b.prop('rack', x, 12.4);
    for (const [x, y] of [[4.6, 9.2], [6, 9.2], [4.6, 10.6], [7.4, 9.2], [18.2, 9.4], [19.6, 9.4], [18.2, 10.8], [21, 9.4], [21, 10.8], [14.6, 1], [8.6, 1], [23.4, 13.4]]) b.prop('load', x, y, c.pick([0, 90, 180, 270]));
    b.prop('forklift', 15, 8.9, 24).prop('cylinders', 0.5, 4.4, 90).prop('workbench', 0.55, 7.4, 90).prop('tools', 0.6, 12.6, 90).prop('barrel', 1, 3).prop('pallets', 24, 3.4).prop('crates', 12, 15.8).prop('pallets', 19.6, 15.6).prop('packing', 25, 12.6, 90).prop('crates', 30.8, 9.2, 90).prop('barrel', 31.2, 15.6).prop('boxes', 9.4, 9.8).prop('papers', 16.6, 12.4).prop('debris', 3, 12.6);
    b.prop('desk', 27.4, 1.2, 180).prop('chair', 27.4, 2.1).prop('desk', 30, 3.6, 90).prop('chair', 29.1, 3.6, -90).prop('files', 30.6, 0.55).prop('whiteboard', 26, 3.4, 90).prop('plant', 31.3, 6.4).prop('papers', 28.6, 4.8);
    b.prop('desk', 27.2, 2.4, 0, 1).prop('chair', 27.2, 3.3, 180, 1).prop('genset', 30.4, 7.6, 0, 1).prop('files', 28, 0.55, 0, 1).prop('lockers', 26, 0.5, 0, 1).prop('load', 26.2, 7.8, 0, 1).prop('table', 29.8, 2.6, 0, 1).prop('crates', 13, 0.75, 0, 1).prop('load', 21.4, 0.85, 0, 1).prop('barrel', 0.7, 0.7, 0, 1).prop('pallets', 0.9, 16.1, 0, 1).prop('crates', 0.75, 5, 90, 1).prop('papers', 29, 4.6, 40, 1);
    b.lamps([[27, 3.6], [30, 3.6]], 0, 'tube_light', 90).lamps([[8, 5], [16, 5], [23, 5], [8, 12], [16, 12], [24, 12.4], [28.4, 4.4]], 1, 'highbay'); for (const x of [4, 12, 20, 28]) b.prop('truss', x, d / 2, 0, 0, { h: R(b.top() - 0.12) });
    for (const x of [2, 10.4, 19.6, 27]) b.prop('wall_lamp', x === 10.4 ? 12.6 : x, d, 0, 0, { h: 3.1 }); b.prop('wall_lamp', 0, 4.6, -90, 0, { h: 3.1 }).prop('wall_lamp', w, 14, 90, 0, { h: 3.1 }).prop('wall_lamp', 12, 0, 180, 0, { h: 3.1 });
    b.deck({ shape: 'box', x: -2, y: 7, w: 2, d: 2.6, h: L1, look: 'metal', posts: true }).stair(-1, 13.6, -90, 0, { h0: 0.12, h1: L1, run: 4, width: 1.2, open: true }).deck({ shape: 'box', x: w, y: 3.5, w: 2, d: 2, h: L1, look: 'metal', posts: true });
    for (const x of [7, 25]) b.prop('vent', x, d / 2, 0, 0, { h: R(b.top() + 2.3) });
    return mark(b, { use: 'warehouse', objective: true });
}
export function cabin(c, { name = 'Site office', w = 7, d = 4 } = {}) {
    const b = shell(name, w, d, 1, { skin: 'industrial', material: 'metal', height: 2.8 }).block('a', { shape: 'box', w, d }); b.roof.parapet = 0; b.inner = { floor: 'vinyl:beige', wall: 'plaster:cream', set: { wood: 'pine', paint: 'white' } };
    b.open('door', 'a', { side: 's', at: 1.5 / w }).open('wide_window', 'a', { side: 's', at: 4.6 / w }).open('door', 'a', { side: 'n', at: 5.5 / w }).open('window', 'a', { side: 'w', at: 0.5 }).open('window', 'a', { side: 'e', at: 0.5 });
    b.prop('desk', 4.6, 2.9, 180).prop('chair', 4.6, 2).prop('files', 2.4, 0.55).prop('sofa', 6.4, 2.2, -90).prop('whiteboard', 3.9, 0.4).prop('papers', 2, 2.6).lamps([[2, 2], [5, 2]], 0, 'tube_light').ladder(w + 0.14, 0.9, 180, 0.12, b.top()).roofProp('hvac', 2, 1.8);
    return mark(b, { use: 'cabin' });
}
export function train(c, { name = 'Train', w = 17, d = 3, west = false } = {}) {
    const steel = colors => ({ slot: 'brushed:steel', sheet: 'brushed', colors, scale: 1.8, rough: 0.42 }), b = shell(name, w, d, 1, { skin: { extends: 'industrial', looks: { wall: steel(['#7d8689', '#717a7d', '#6c7070']), frame: { color: '#4a5356', rough: 0.4 }, roof: steel(['#747d80', '#697275', '#65696a']), trim: { color: '#7c8587', rough: 0.4 }, cap: { color: '#8b9395', rough: 0.45 } } }, material: 'metal', height: 2.7 }).block('a', { shape: 'box', w, d });
    b.roof.parapet = 0; b.inner = { floor: 'vinyl:#6f7472', wall: 'laminate:#b9beb6', set: { paint: 'blue' } };
    for (const s of ['n', 's']) { [2.5, 8.5, 14.5].forEach((x, i) => b.open('slide_door', 'a', { side: s, at: x / w }, 0, i === (s === 'n' ? 1 : 0) ? { open: true } : {})); b.side('wide_window', 'a', s, [5.5 / w, 11.5 / w], 0, { w: 2.6, h: 0.9, sill: 0.98 }); }
    b.prop('train_ribs', w / 2, d + 0.02).prop('train_ribs', w / 2, -0.02, 180).prop('train_nose', west ? 0 : w, d / 2, west ? 180 : 0).prop('train_rails', w / 2, d / 2).prop('bogies', w / 2, d / 2, 0, 0, { h: b.h - 1.1 }).prop('train_roof', w / 2, d / 2, west ? 180 : 0, 0, { h: b.top() });
    for (const x of [5.5, 11.5]) b.prop('waiting', x, 0.62).prop('waiting', x, d - 0.62, 180); b.lamps([[3, d / 2], [8.5, d / 2], [14, d / 2]], 0, 'tube_light').prop('papers', 9, 1.6).prop('trash', west ? 0.8 : 16.2, 0.8);
    return mark(b, { use: 'train' });
}
const BRASS = { slot: 'brushed:brass', sheet: 'brushed', colors: ['#a58a50', '#8a713e', '#5f4c2e'], scale: 1, rough: 0.4 };
export function deadmall(c, { name = 'Dead mall', inner = {}, sets = c.pick([['market', 'grocery', 'laundry', 'diner', 'market', 'diner', 'market', 'laundry', 'grocery'], ['diner', 'market', 'grocery', 'laundry', 'grocery', 'market', 'laundry', 'diner', 'market']]), broken = true } = {}) {
    const w = 50, d = 30, wall = 'plaster:#b9b29a/#7c7663/#9a927a', dado = 'plaster:#8d9b88/#65705f/#79856f', b = shell(name, w, d, 2, { skin: { extends: 'downtown', looks: { wall: surfaceLook('concrete_panel:warm'), rail: BRASS, baluster: BRASS, rail_glass: { color: '#a9c4bf', opacity: 0.2, rough: 0.08 }, shutter: surfaceLook('corrugated:#7f857f') } } }); b.levels[0].height = 4; b.levels[1].height = 3.7;
    const F1 = R(b.h + 4), ground = { floor: 'checker:sage', wall, dado, set: { paint: 'green', goods: 'faded', wood: 'oak' }, ...inner }, upper = { ...ground, floor: 'vinyl:#a69f88/#8f8d76/#6f6956', ...(inner.upper ? { floor: inner.upper } : {}) }; b.inner = ground; b.block('hall', { shape: 'box', x: 0, y: 7, w, d: 16 }); b.rooms.push({ id: 'h0', style: 'mall', x: 0, y: 7, w, d: 16, level: 0, look: ground }, { id: 'h1', style: 'mall', x: 0, y: 7, w, d: 16, level: 1, look: upper });
    const shops = [['n1', 4, 14, 0, 0], ['n2', 14, 24, 0, 0], ['n3', 35, 46, 0, 0], ['s1', 6, 18, 1, 0], ['s2', 30, 40, 1, 0], ['s3', 40, 47, 1, 0], ['u1', 6, 17, 0, 1], ['u2', 31, 42, 0, 1], ['u3', 12, 24, 1, 1]];
    shops.forEach(([id, x0, x1, south, l], i) => {
        const wide = x1 - x0, y = south ? 23 : 7, set = sets[i % sets.length]; b.block(id, { shape: 'box', x: x0, y: south ? 23 : 0, w: wide, d: 7, from: l, to: l });
        const closed = i === 1 || i === 5, at = v => v / wide; b.wall([[x0, y], [x1, y]], closed ? [{ kind: 'shutter', at: at(wide * 0.32), w: 3.6, h: 2.8 }, { kind: 'arch', at: at(wide - 1.7), w: 1.8, h: 2.6 }] : [{ kind: 'storefront', at: at(2), w: 2.9, sill: 0.3, h: 2.6 }, { kind: 'arch', at: at(wide / 2), w: 2, h: 2.7 }, { kind: 'storefront', at: at(wide - 2), w: 2.9, sill: 0.3, h: 2.6 }], l);
        b.set(set, x0, south ? 23 : 0, wide, 7, l); b.prop('shop_sign', x0 + wide / 2, y + (south ? -0.09 : 0.09), south ? 180 : 0, 0, { h: R((l ? F1 : b.h) + 3.15), art: ['painted_metal:#4c5350', `laminate:${['#5d6f6c', '#7c4a40', '#6b6142', '#4d5f74', '#6f7464'][i % 5]}`, 'laminate:#c9c2a8'], storey: l });
    });
    b.wall([[14, 0.15], [14, 6.93]], [{ kind: 'door', at: 0.4 }]).wall([[40, 23.07], [40, 29.85]], [{ kind: 'door', at: 0.6 }]);
    for (const [x, y, l, k = 4.2] of [[27, 7, 0], [31.8, 7, 0], [48, 23, 0, 2.8], [3, 23, 0], [2.8, 7, 1], [20, 7, 1], [25, 7, 1], [46, 7, 1], [4, 23, 1], [9, 23, 1], [28, 23, 1], [33, 23, 1], [40, 23, 1]]) b.open('shutter', 'hall', { point: [x, y] }, l, { w: k, h: 2.9 });
    b.open('double_door', 'hall', { point: [0, 12] }).open('double_door', 'hall', { point: [0, 18] }).open('double_door', 'hall', { point: [w, 12] }).open('double_door', 'hall', { point: [w, 18] }).open('double_door', 'hall', { point: [22, 23] }).open('double_door', 'hall', { point: [26, 23] }).open('door', 'n1', { point: [9.5, 0] }).open('roller', 'n3', { point: [41, 0] }, 0, { h: 2.9 }).open('door', 's1', { point: [8.5, 30] }).open('door', 's3', { point: [47, 27.5] });
    for (const [x0, x1] of [[4.5, 17], [20, 33], [36, 45.5]]) b.hatch({ shape: 'box', x: x0, y: 10.6, w: x1 - x0, d: 8.8 }, 1); b.stair(28, 12.2, 0, 0, { width: 2, look: 'concrete:grey' }).stair(25, 17.8, 180, 0, { width: 2, look: 'concrete:grey' }).stair(9.5, 15, 180, 0, { width: 2, look: 'concrete:grey' });
    for (const x of [4.2, 11, 17.3, 32.7, 36.3, 45.8]) for (const y of [10.2, 19.8]) b.prop('pillar', x, y, 0, 0, { tall: 3.76, square: true, scale: 0.8, look: 'concrete_panel:warm' }); for (const x of [0, 1].flatMap(l => [5, 20, 26, 34, 48].map(v => [v, l]))) b.prop('pillar', x[0], 7.3, 0, x[1], { tall: x[1] ? 3.4 : 3.76, square: true, scale: 0.6, look: wall });
    for (const x of [13.6, 40.6]) b.prop('planter_long', x, 15).prop('bench', x, 13.8, 180).prop('bench', x, 16.2).prop('bin', x + (x < 20 ? 2 : -2), 15); b.prop('planter_long', 26.6, 15, 90).prop('bench', 25.4, 15, 90).prop('bin', 26.6, 17);
    b.prop('vending', 24.9, 7.75).prop('vending', 29.4, 7.75).prop('bin', 23.4, 7.8).prop('plant', 33.8, 7.9).prop('plant', 19.2, 22.2).prop('stall', 37.2, 21, 0).prop('counter', 8, 21.6, 180).prop('barrier', 47.4, 15, 90).prop('crates', 44, 9, 20).prop('papers', 18, 13, 20).prop('papers', 34, 17, 80).prop('debris', 39, 10.4).prop('trash', 28.4, 22.2).prop('cart', 12, 9.4, 40).prop('cart', 33.6, 20.6, 200);
    b.prop('bench', 10, 9.4, 0, 1).prop('bench', 40, 21, 180, 1).prop('planter', 2.2, 15, 90, 1).prop('sofa', 48, 13, -90, 1).prop('sandbags', 34.5, 18.2, 0, 1).prop('crates', 18.5, 18, 90, 1).prop('plant', 22, 8, 0, 1).prop('plant', 27.6, 22, 0, 1).prop('stall', 46.6, 9.6, 90, 1).prop('counter', 29, 8.6, 0, 1).prop('papers', 25, 21, 0, 1).prop('cart', 14, 21.4, 70, 1);
    for (const l of [0, 1]) b.lamps([[4, 8.8], [14.5, 8.8], [25, 8.8], [35.5, 8.8], [46, 8.8], [4, 21.2], [14.5, 21.2], [25, 21.2], [35.5, 21.2], [46, 21.2]], l, 'tube_light'); b.lamps([[10, 15], [18.5, 15], [26, 15], [34.5, 15], [42, 15]], 1, 'tube_light');
    if (broken) b.scars = [{ id: 'scar1', x: 44, y: 20.4, level: 1, r: 2.3 }]; b.ladder(-0.14, 9.5, 0, 0.12, b.top()); for (const x of [10, 19, 28, 37]) b.roofProp('skylight', x, 15); for (const [x, y] of [[6, 11], [24, 19.6], [42, 11.4]]) b.roofProp('hvac', x, y);
    return mark(b, { use: 'deadmall', objective: true });
}
const CLEAN = { floor: 'vinyl:#a9b0a6/#8f978d/#7a8076', wall: 'plaster:#cfd3c6/#878d80/#a9ae9d', dado: 'tile:sage', set: { wood: 'white', paint: 'white', linen: 'white', top: 'laminate:white' } };
export function hospital(c, { name = 'Night clinic' } = {}) {
    const w = 18, d = 13, L1 = floorAt(1), b = shell(name, w, d, 2, { skin: 'suburb', material: 'plaster' }).block('a', { shape: 'box', w, d }); b.inner = CLEAN;
    b.open('double_door', 'a', { side: 's', at: 9 / w }).side('wide_window', 'a', 's', [2.4 / w, 5.6 / w, 12.6 / w, 15.6 / w]).open('double_door', 'a', { side: 'e', at: 9 / d }).open('door', 'a', { side: 'n', at: 16.5 / w }).open('door', 'a', { side: 'w', at: 3.5 / d }).side('window', 'a', 'w', [9 / d]).side('window', 'a', 'n', [3 / w, 6 / w, 13 / w]).open('window', 'a', { side: 'e', at: 3 / d });
    b.side('window', 'a', 's', [2.2 / w, 5.4 / w, 9 / w, 12.6 / w, 15.8 / w], 1, { w: 1.6 }).side('window', 'a', 'e', [3 / d, 9.6 / d], 1, { w: 1.6 }).side('window', 'a', 'n', [6 / w, 12 / w, 15.4 / w], 1, { w: 1.6 }).open('door', 'a', { side: 'w', at: 4.5 / d }, 1).open('window', 'a', { side: 'w', at: 10 / d }, 1, { w: 1.6 });
    b.wall([[0.15, 6.4], [17.85, 6.4]], [{ kind: 'arch', at: 0.16, w: 1.8 }, { kind: 'arch', at: 0.52, w: 2.4 }, { kind: 'double_door', at: 0.84 }]).wall([[11.2, 12.85], [11.2, 6.4]], [{ kind: 'arch', at: 0.6, w: 2 }]).wall([[8.6, 0.15], [8.6, 6.4]], [{ kind: 'door', at: 0.72 }]);
    b.wall([[9.4, 12.85], [9.4, 6.6]], [{ kind: 'arch', at: 0.55, w: 1.8 }], 1).wall([[9.4, 0.15], [9.4, 3.8]], [], 1);
    b.stair(10.4, 1.4, 0, 0).stair(-1, 8.6, -90, 0, { h0: 0.12, h1: L1, run: 4, width: 1.2, open: true }).deck({ shape: 'box', x: -2, y: 2.6, w: 2, d: 2, h: L1, look: 'metal', posts: true }).ladder(18.14, 6.5, 180, 0.12, b.top());
    b.set('waiting', 0, 6.4, 11.2, 6.6, 0).set('ward', 11.2, 6.4, 6.8, 6.6, 0).set('lab', 0, 0, 8.6, 6.4, 0).room('ward', 8.6, 0, 9.4, 6.4, 0).set('ward', 0, 4.6, 9.4, 8.4, 1).set('cubicles', 9.4, 4.6, 8.6, 8.4, 1).room('ward', 0, 0, 18, 4.6, 1); b.prop('gurney', 15.8, 4.6, 90).prop('sample_fridge', 17.4, 1, -90).prop('cylinders', 17.6, 2.6, -90).prop('trolley', 9.6, 5.4).prop('servers', 2, 0.6, 0, 1).prop('lab_shelf', 5.4, 0.5, 0, 1).prop('gurney', 7.4, 2.6, 0, 1);
    b.deck({ shape: 'box', x: 6.6, y: d, w: 4.8, d: 2.4, h: 3, rail: false, look: 'trim' }).prop('pillar', 7, d + 2.1, 0, 0, { tall: 2.7, square: true, scale: 0.5 }).prop('pillar', 11, d + 2.1, 0, 0, { tall: 2.7, square: true, scale: 0.5 }).prop('wall_lamp', 9, d, 0, 0, { h: 2.5 }).roofProp('hvac', 5, 4).roofProp('hvac', 13, 8).roofProp('vent', 9, 10.4).roofProp('vent', 2.4, 9.6);
    return mark(b, { use: 'hospital', objective: true });
}
export function pods(c, { name = 'Isolation pods' } = {}) {
    const r = 4.8, b = shell(name, 20, 9.6, 1, { skin: 'lab', height: 3.4 }).block('w', { shape: 'round', x: r, y: r, r }).block('m', { shape: 'box', x: 8.4, y: 3.2, w: 3.2, d: 3.2 }).block('e', { shape: 'round', x: 20 - r, y: r, r }); b.inner = { ...CLEAN, floor: 'concrete:sealed', wall: 'metal_panel:white' }; delete b.inner.dado; b.roof.parapet = 0.5;
    b.open('glass_door', 'm', { side: 's', at: 0.5 }).open('door', 'm', { side: 'n', at: 0.5 }).open('door', 'w', { angle: 180 }).open('door', 'e', { angle: 0 }); for (const a of [55, 95, 140, 225, 270]) b.open('wide_window', 'w', { angle: a }, 0, { w: 2, h: 1.3 }); for (const a of [40, 85, 125, 270, 315]) b.open('wide_window', 'e', { angle: a }, 0, { w: 2, h: 1.3 });
    const at = (cx, q, a) => [R(cx + Math.cos(a * G.DEG) * q), R(r + Math.sin(a * G.DEG) * q)], put = (cx, kind, a, q = 3.9) => { const [x, y] = at(cx, q, a); b.prop(kind, x, y, a + 90); }, E = 20 - r;
    b.prop('lab_bench', r, r, 20).prop('gurney', E, r, 70).prop('aid', E - 1.4, r + 1.2, 30); for (const [k, a] of [['command', 250], ['sample_fridge', 290], ['lab_shelf', 118], ['servers', 205]]) put(r, k, a); for (const [k, a] of [['command', 292], ['sample_fridge', 250], ['cylinders', 65], ['lab_shelf', 335], ['trolley', 105]]) put(E, k, a);
    b.lamps([[r - 1.4, r], [r + 1.6, r], [E - 1.4, r], [E + 1.6, r], [10, r]], 0, 'tube_light').ladder(10.2, 9.62 - 3.06, -90, 0.12, b.top()).roofProp('vent', r, r).roofProp('hvac', E, r).roofProp('vent', E - 2.4, r + 1.6);
    return mark(b, { use: 'pods' });
}
export const plain = b => { const { use, size, objective, large, south, west, reach, hold, prize, court, glow, ...rest } = b; void [use, size, objective, large, south, west, reach, hold, prize, court, glow]; return JSON.parse(JSON.stringify(rest)); };
export { shell };
