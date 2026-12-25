import * as K from './BuildingKit.js';
import { keptBuilding } from './KeptBuildings.js';
import { composeSite, checked, R } from './Sites.js';
import { STORY_SITES, STORY_TEXT } from './StorySites.js';

const pharmacy = () => { const b = keptBuilding('pharmacy'); b.finish = ['shop', 'stock']; b.props.push(...[0, 1].flatMap(l => [2.6, 6.5, 10.4].map((x, i) => ({ id: `strip${l}${i}`, kind: 'strip_light', x, y: 3.5, h: R(b.h + (l + 1) * 3 - 0.29) })))); return { ...b, size: [13, 7] }; };
const F1 = K.floorAt(1), F2 = K.floorAt(2);
const polar = (cx, cy, r, a) => [R(cx + Math.cos(a * Math.PI / 180) * r), R(cy + Math.sin(a * Math.PI / 180) * r)];
const zone = (x, y, r, h) => ({ x0: x - r, y0: y - r, x1: x + r, y1: y + r, dz: 1, h });
const fence = (s, list, material = 'boards', height = 1.9) => { const b = s.structure({}); list.forEach(([path, openings = []], i) => b.walls.push({ id: `w${i + 1}`, path, level: 0, height, material, ...(material === 'stone' || material === 'concrete' ? { thickness: 0.35 } : {}), openings })); return b; };

export const RECIPES = {
    downtown: { size: { width: 52, depth: 38 }, make(s) {
        s.road([[-4, 19], [56, 19]]);
        const north = s.line(s.shuffle([c => K.tower(c), c => (s.chance(0.5) ? K.office(c) : K.shop(c))]), 1, 51, 14, 's'), left = s.chance(0.5), a = left ? 11 : 1, b = left ? 51 : 41;
        const south = s.line(s.shuffle([c => s.pick([K.mall, K.market])(c), c => K.shop(c, { w: 10 })]), a, b, 24, 'n');
        s.parking(left ? 0.6 : 41.6, 24.5, 9.8, 10.5).bridges(north).yards(north, ['camp', 'crashed', 'dig', 'market']).yards(south, ['unload', 'oak', 'fuel'], a, b).frontage([...north, ...south]).street(19, { at: [0.36, 0.72] }).start(3.5, 15.5).objective('eliminate', 'Clear the Syndicate from the block.');
    } },
    suburb: { size: { width: 48, depth: 36, skin: 'suburb', surface: 'lawn', outside: 'hills' }, make(s) {
        s.road([[-4, 17], [52, 17]], { walk: 1.6 });
        const north = s.line(s.shuffle([c => K.residence(c), pharmacy]), 4, 47, 12, 's', { gap: 9, back: 0 }), south = s.line(s.shuffle([c => K.home(c, { floors: 1 }), c => K.home(c, { floors: 2 })]), 3, 45, 23, 'n', { gap: 14 });
        s.rename(north.find(q => q.doc.name === 'Pharmacy'), 'b2');
        for (const q of [...north, ...south]) { const x = Math.floor(q.x + q.w / 2), up = q.y < 17; if (up) s.ground({ x: x - 1, y: q.y + q.d, w: 2, d: Math.max(0.4, 12.6 - q.y - q.d), surface: 'paving' }); else s.ground({ x: x - 1, y: 21.4, w: 2, d: Math.max(0.3, q.y - 21.4), surface: 'paving' }); }
        s.yards(north, ['oak', 'crashed', 'picnic']).yards(south, ['picnic', 'camp', 'oak']);
        s.street(17, { at: [0.58], stories: ['roadblock', 'wreck', 'rift'], green: 'tree' }).start(3.5, 13.4).objective(...recover(s, north.concat(south).find(q => q.use === 'residence'), [11, 5], 1));
    } },
    industrial: { size: { width: 48, depth: 38, skin: 'industrial', surface: 'concrete' }, make(s) {
        s.road([[-4, 19], [52, 19]]);
        const north = s.line(s.shuffle([c => K.depot(c), c => K.garage(c, { skin: 'industrial', name: 'Truck garage' })]), 1, 47, 14, 's'), left = s.chance(0.5), x = left ? 27 : 1;
        const works = s.put(K.office(s.c, { name: 'Plant offices', skin: 'downtown' }), left ? 4 : 28, 25, 'n');
        for (let i = 0; i < 3; i++) s.map.buildings.push({ id: `tank${i + 1}`, name: 'Storage tank', solid: true, h: 0.12, x: x + 4.5 + i * 6.2, y: 32.4, rot: 0, material: 'metal', skin: 'industrial', levels: [{ height: 3.6 + (i === 1 ? 1 : 0) }], blocks: [{ id: 'a', shape: 'round', x: 0, y: 0, r: 2.2 }], roof: { kind: 'dome', rise: 0.9 } });
        s.prop('forklift', x + 10.5, 30.8, 90).lanes(x + 1, 24, 19, 5.4, 2).frontage([works]).yards(north, ['unload', 'dig', 'camp']).street(19, { at: [0.42], stories: ['supply', 'crash', 'roadblock'], green: 'barrier' });
        s.start(3.5, 15.6).objective('extract', 'Reach the rendezvous with three soldiers.', { zone: zone(44, 21, 3, 0.12), needed: 3 });
    } },
    harbor: { size: { width: 48, depth: 38, skin: 'industrial', surface: 'concrete' }, make(s) {
        s.road([[-4, 17], [52, 17]]);
        const north = s.line(s.shuffle([c => K.depot(c, { name: 'Warehouse' }), c => s.pick([K.garage, K.office])(c)]), 1, 47, 12, 's', { back: 0 });
        s.ground({ x: 0, y: 31, w: 48, d: 7, surface: 'water', h: -1.4 }); fence(s, [[[[0.2, 30.8], [11, 30.8]]], [[[14, 30.8], [34, 30.8]]], [[[37, 30.8], [47.8, 30.8]]]], 'rail', 1.02);
        const barge = s.structure({ name: 'Barge' }); barge.decks.push({ id: 'k1', shape: 'box', x: 8, y: 32, w: 32, d: 5, corner: 2, h: 0.12, look: 'boards' }, { id: 'k2', shape: 'box', x: 11.2, y: 30.6, w: 2.6, d: 1.6, h: 0.12, rail: false, look: 'metal' }, { id: 'k3', shape: 'box', x: 34.2, y: 30.6, w: 2.6, d: 1.6, h: 0.12, rail: false, look: 'metal' });
        for (const [i, x] of [17, 24, 31].entries()) barge.props.push({ id: `p${i + 1}`, kind: 'container', x, y: 34.5, h: 0.12, tint: ['#a5533f', '#3f6b86', '#b58b3c'][i] }); for (const [i, x] of [10.4, 37.6].entries()) barge.props.push({ id: `p${i + 4}`, kind: 'crates', x, y: 34.5, h: 0.12, yaw: 90 });
        const right = s.chance(0.5); s.prop('forklift', 24, 29.4, 80).lanes(right ? 3 : 27, 22, 18, 7, 2).yard('unload', right ? 31 : 17, 25.4, 9).yard('camp', right ? 41 : 7, 25.6, 8).yards(north, ['dig', 'camp', 'crashed']).frontage(north).street(17, { at: [0.55], stories: ['supply', 'roadblock', 'crash'], green: 'barrier' }).start(3.5, 13.5).objective('eliminate', 'Clear the Syndicate from the quay.');
    } },
    medical_district: { size: { width: 44, depth: 36, skin: 'lab', surface: 'lawn', outside: 'hills' }, make(s) {
        s.road([[-4, 19], [48, 19]]); const left = s.chance(0.5), x = left ? 1 : 22;
        const clinic = s.put(K.clinic(s.c), left ? 2 : 24, 2, 's', { id: 'objective' }), gx = left ? 24 : 2; s.ground({ x: clinic.x + 9, y: 14, w: 4, d: 0.3, surface: 'paving' });
        s.ground({ x: gx, y: 1, w: 18, d: 6.4, surface: 'paving' }).garden(gx, 1, 18, 6.4, { centre: 'fountain', tree: 'tree_ornamental' }).parking(gx, 7.6, 18, 6.4);
        const south = s.line([c => K.podlab(c), c => K.shop(c, { skin: 'lab', w: 11 })], 1, 43, 24, 'n'); s.yards(south, ['camp', 'oak']).frontage([clinic, ...south]);
        s.prop('gurney', clinic.x + 6, 15.2, 12).street(19, { at: [0.5], stories: ['roadblock', 'supply', 'crash'], green: 'tree_ornamental' }).start(3.5, 15.6).objective(...recover(s, clinic, [14, 6], 1));
    } },
    old_quarter: { size: { width: 48, depth: 38, skin: 'civic', surface: 'cobble' }, make(s) {
        s.road([[-4, 20], [52, 20]], { surface: 'cobble', paint: false, width: 9, walk: 1.4 });
        const north = s.line(s.shuffle([c => K.crescent(c), c => K.townhouse(c)]), 1, 47, 13, 's'), south = s.line(s.shuffle([c => K.hall(c), c => K.townhouse(c, { turret: true })]), 1, 47, 26, 'n', { gap: 9 });
        s.yards(north, ['oak', 'dig', 'camp']).yards(south, ['market', 'crashed', 'oak']);
        s.bridges(north).bridges(south).plaza(24, 19.5);
        s.yard('market', 11, 19.6, 8).prop('stall', 35, 17.6).prop('stall', 38, 21.4, 180).prop('crates', 36.6, 21.6);
        s.row('streetlight', 6, 42, 14.6, 4).row('streetlight', 6, 42, 25.2, 4, 180).row('planter', 15.5, 32.5, 15.2, 2).row('planter', 15.5, 32.5, 24.6, 2).prop('wreck', 44, 20, 70).prop('rubble', 41.6, 21.4).frontage([...north, ...south]).start(3.5, 19.5).objective(...recover(s, south.find(q => q.use === 'hall'), [13, 4], 1));
    } },
    skyscraper_rooftop: { size: { width: 48, depth: 36, outside: 'roofs', surface: 'concrete' }, make(s) {
        const A = [1, 3, 26, 30], B = [33, 3, 14, 20], C = [33, 23, 14, 10]; s.map.voids.push({ shape: 'rects', rects: [[0, 0, 48, 3], [0, 33, 48, 3], [0, 3, 1, 30], [27, 3, 6, 30], [47, 3, 1, 30]] });
        s.ground({ x: C[0], y: C[1], w: C[2], d: C[3], surface: 'concrete', h: -3.2 }); s.steps({ x: 44, y: 27.15, yaw: -90, h0: -3.2, h1: 0.12, width: 2 });
        const wall = (path, h = 0) => s.edges.walls.push({ id: `w${s.edges.walls.length + 1}`, path, level: 0, lift: h, height: 0.95, material: 'concrete', thickness: 0.3, openings: [] }); s.edges = s.structure({});
        for (const p of [[[1.2, 3.2], [26.8, 3.2]], [[1.2, 32.8], [26.8, 32.8]], [[1.2, 3.2], [1.2, 32.8]], [[26.8, 3.2], [26.8, 9]], [[26.8, 11], [26.8, 27]], [[26.8, 29], [26.8, 32.8]], [[33.2, 3.2], [46.8, 3.2]], [[46.8, 3.2], [46.8, 22.8]], [[33.2, 3.2], [33.2, 9]], [[33.2, 11], [33.2, 22.8]], [[33.2, 22.8], [42.8, 22.8]], [[45.2, 22.8], [46.8, 22.8]]]) wall(p);
        for (const p of [[[33.2, 23.2], [33.2, 27]], [[33.2, 29], [33.2, 32.8]], [[33.2, 32.8], [46.8, 32.8]], [[46.8, 23.2], [46.8, 32.8]]]) wall(p, -3.32);
        s.edges.decks.push({ id: 'k1', shape: 'box', x: 26.6, y: 9, w: 6.8, d: 2, h: 0.12, look: 'metal' }, { id: 'pad', shape: 'round', x: 40, y: 13, r: 5, h: 1.2, look: 'slab' }); s.edges.gaps.push({ x: 26.6, y: 10, h: 0.12 }, { x: 33.4, y: 10, h: 0.12 }, { x: 40, y: 18, h: 1.2 }, { x: 40, y: 8, h: 1.2 });
        s.edges.decks.push({ id: 'k2', shape: 'box', x: 26.6, y: 27, w: 1.6, d: 2, h: 0.12, look: 'metal' }); s.edges.gaps.push({ x: 28.2, y: 28, h: 0.12 }); s.edges.stairs.push({ id: 'down', x: 32.4, y: 28, yaw: 180, h0: -3.2, h1: 0.12, width: 1.6, open: true }); s.edges.decks.push({ id: 'k3', shape: 'box', x: 32.3, y: 27, w: 1.2, d: 2, h: -3.2, rail: false, look: 'metal' });
        s.steps({ x: 40, y: 19.2, yaw: -90, h1: 1.2, width: 2 }).steps({ x: 40, y: 6.8, yaw: 90, h1: 1.2, width: 2 });
        const home = s.put(K.facility(s.c), 4, 12, s.pick(['s', 'n'])); s.row('hvac', 5, 23, 6, 4).row('hvac', 5, 23, 29.6, 4).row('planter', 7, 21, 9, 3).row('planter', 7, 21, 26.4, 3).pair([['planter', 36, 5], ['planter', 44, 5]]).pair([['hvac', 35.2, 20.6], ['hvac', 38, 20.6]]).row('hvac', 36, 41, 30.6, 2).row('crates', 37, 41, 25.6, 2).prop('sandbags', 38, 13, 90, { lift: 0 }).start(3.5, 30.5).objective('hold', 'Hold the helipad for extraction.', { zone: zone(40, 13, 3, 1.2), rounds: 3, needed: 2 }); void home;
    } },
    metro_line: { size: { width: 44, depth: 34, skin: 'lab', outside: 'dark' }, make(s) {
        s.map.voids.push({ shape: 'box', x: 0, y: 0, w: 44, d: 34 }); const b = K.shell('Central station', 44, 34, 2, { skin: 'lab' }); b.under = 'gravel'; b.roof = { kind: 'none' }; b.finish = 'mall'; b.levels[0].height = 4.4; b.levels[1].height = 3.4;
        b.block('a', { shape: 'box', x: 1, y: 3, w: 42, d: 28, corner: 5 }).hatch({ shape: 'box', x: 1.3, y: 8, w: 41.4, d: 4 }, 0).hatch({ shape: 'box', x: 1.3, y: 22, w: 41.4, d: 4 }, 0).hatch({ shape: 'box', x: 8, y: 7, w: 11, d: 20, corner: 3 }, 1).hatch({ shape: 'box', x: 25, y: 7, w: 11, d: 20, corner: 3 }, 1);
        b.stair(13.5, 15.5, 0, 0).stair(30.5, 18.5, 180, 0).stair(9, 4.5, 180, 0).stair(35, 29.5, 0, 0);
        for (const x of [6, 14, 30, 38]) for (const y of [13, 21]) b.prop('pillar', x, y, 0, 0, { tall: 4.2 }); for (const x of [18, 26]) for (const y of [13, 21]) b.prop('pillar', x, y, 0, 0, { tall: 4.1 });
        for (const x of [9, 22, 35]) b.prop('bench', x, 14.4).prop('bench', x, 19.6, 180); for (const x of [16, 28]) b.prop('counter', x, 4.2).prop('counter', x, 29.8, 180); b.prop('transit', 22, 17); for (const x of [4.6, 39.4]) b.prop('planter', x, 15).prop('planter', x, 19);
        for (const x of [20, 24]) b.prop('checkout', x, 13, 90, 1).prop('checkout', x, 21, 90, 1); b.prop('counter', 22, 17, 0, 1).prop('planter', 4, 13, 90, 1).prop('planter', 4, 21, 90, 1).prop('planter', 40, 13, 90, 1).prop('planter', 40, 21, 90, 1).prop('sofa', 5, 17, 90, 1).prop('sofa', 39, 17, -90, 1).lamps([[8, 6], [22, 6], [36, 6], [8, 17], [22, 17], [36, 17], [8, 28], [22, 28], [36, 28]]).lamps([[4, 17], [22, 10], [22, 24], [40, 17]], 1);
        s.put(b, 0, 0); const west = s.chance(0.5);
        for (const [x, y] of west ? [[5, 8.5], [21, 22.5]] : [[21, 8.5], [5, 22.5]]) { const t = K.shell('Train', 18, 3, 1, { skin: 'industrial', material: 'metal', height: 2.8 }).block('a', { shape: 'box', w: 18, d: 3, corner: 1.2 }); t.h = 0.2; t.roof.parapet = 0; t.side('arch', 'a', 'n', [0.2, 0.5, 0.8]).side('arch', 'a', 's', [0.2, 0.5, 0.8]).side('strip', 'a', 'n', [0.35, 0.65], 0, { w: 2, sill: 1 }).side('strip', 'a', 's', [0.35, 0.65], 0, { w: 2, sill: 1 }).lamps([[4, 1.5], [14, 1.5]]); for (const u of [6.2, 11.8]) t.prop('bench', u, 0.65).prop('bench', u, 2.35, 180); s.put(t, x, y); }
        s.start(4.5, 16.5).objective('hold', 'Capture and hold the central island platform.', { zone: zone(22, 17, 4, 0.2), rounds: 3, needed: 2 }); s.map.spawns.player = [[4.5, 17.5, 0.2]];
    } },
    lab_descent: { size: { width: 42, depth: 38, skin: 'lab', surface: 'concrete' }, make(s) {
        const cx = 21, cy = 15, b = K.shell('Descent laboratory', 42, 38, 4, { skin: 'lab', h: -10 }); b.roof = { kind: 'flat', parapet: 0.95, flush: 3, look: 'paving' }; b.levels.forEach(l => { l.height = 3.4; }); b.finish = 'ward';
        b.block('a', { shape: 'round', x: cx, y: cy, r: 12, from: 0, to: 2 }).block('p', { shape: 'round', x: cx, y: cy, r: 8, from: 3, to: 3 }); for (const l of [1, 2]) b.hatch({ shape: 'round', x: cx, y: cy, r: 4.4 }, l); b.hatch({ shape: 'round', x: cx, y: cy, r: 2.6 }, 3);
        b.stair(cx - 2.6, cy - 5.5, 0, 2).stair(cx + 2.6, cy + 8.5, 180, 1).stair(cx - 2.6, cy - 8.5, 0, 0);
        for (const l of [0, 1, 2]) { for (const a of [30, 210]) b.wall([polar(cx, cy, 6, a), polar(cx, cy, 11.85, a)], [{ kind: 'arch', at: 0.5, w: 2.4 }], l, { material: 'glass' }); for (const a of [0, 180]) { const p = polar(cx, cy, 8.4, a); b.prop('console', p[0], p[1], 90, l); const q = polar(cx, cy, 10.8, a); b.prop('servers', q[0], q[1], 90, l); } for (const a of [60, 120, 240, 300]) if (l !== 1 || a < 180) { const p = polar(cx, cy, l ? 10.4 : 7.4, a); b.prop('pillar', p[0], p[1], 0, l, { tall: 3.1 }); } b.lamps([0, 90, 180, 270].map(a => polar(cx, cy, 8, a)), l); }
        b.prop('rift_core', cx, cy, 0, 0, { scale: 1.4 }); for (const a of [45, 135, 225, 315]) { const p = polar(cx, cy, 4, a); b.prop('sandbags', p[0], p[1], a + 90, 0); }
        b.open('double_door', 'p', { angle: 90 }, 3).open('double_door', 'p', { angle: 0 }, 3).open('double_door', 'p', { angle: 180 }, 3); for (const a of [45, 135, 215, 250, 290, 325]) b.open('curtain', 'p', { angle: a }, 3, { w: 3.4 }); b.lamps([[cx, cy + 5], [cx + 5, cy - 2], [cx - 5, cy - 2]], 3); for (const a of [55, 125]) { const p = polar(cx, cy, 5, a); b.prop('counter', p[0], p[1], a - 90, 3); }
        s.put(b, 0, 0); s.road([[-4, 34], [46, 34]]).parking(2, 1, 8, 6).garden(31.5, 1.5, 9, 7, { tree: 'cypress' });
        for (const x of [17, 25]) s.pair([['planter', x, 25.6], ['planter', x, 28]]); s.pair([['barrier_long', 12, 28.8], ['barrier_long', 30, 28.8]]).pair([['sandbags', 9.5, 24], ['sandbags', 32.5, 24]]).street(34, { at: [0.7], stories: ['supply', 'roadblock'], green: 'cypress' }).start(4.5, 29.6).guard(cx, cy + 3, -10, 'heavy_gunner', 'tech').objective('eliminate', 'Descend through the shaft and clear the garrison down to the core.');
    } },
    sewer_works: { size: { width: 46, depth: 36, skin: 'brick', outside: 'dark' }, make(s) {
        s.map.voids.push({ shape: 'box', x: 0, y: 0, w: 46, d: 36 }); const cx = 23, cy = 18, b = K.shell('Sewer works', 46, 36, 2, { skin: { extends: 'brick', looks: { floor: { tex: 'concrete', scale: 3, color: '#a7a9a0' }, floor_upper: { tex: 'concrete', scale: 3, color: '#b5b3a8' } } }, material: 'brick' }); b.under = 'water'; b.roof = { kind: 'none' }; b.levels[0].height = 3.8; b.levels[1].height = 3;
        b.block('c', { shape: 'round', x: cx, y: cy, r: 9 }).block('ew', { shape: 'box', x: 1, y: 15, w: 44, d: 6, from: 0, to: 0 }).block('ns', { shape: 'box', x: 20, y: 2, w: 6, d: 32, from: 0, to: 0 });
        for (const [k, x, y] of s.chance(0.5) ? [['a', 9, 8], ['b', 37, 28]] : [['a', 37, 8], ['b', 9, 28]]) { const up = y < cy, l = x < cx; b.block(k, { shape: 'round', x, y, r: 5, from: 0, to: 0 }).block(`${k}1`, { shape: 'box', x: x - 2, y: up ? y : cy, w: 4, d: Math.abs(cy - y), from: 0, to: 0 }).block(`${k}2`, { shape: 'box', x: l ? x : cx, y: y - 2, w: Math.abs(cx - x), d: 4, from: 0, to: 0 }).hatch({ shape: 'round', x, y, r: 1.8 }, 0); for (const t of [45, 135, 225, 315]) { const p = polar(x, y, 3.4, t); b.prop('pillar', p[0], p[1], 0, 0, { tall: 3.4 }); } b.lamps([[x, y]]); }
        b.hatch({ shape: 'box', x: 1.3, y: 17, w: 14, d: 2 }, 0).hatch({ shape: 'box', x: 30.7, y: 17, w: 14, d: 2 }, 0).hatch({ shape: 'round', x: cx, y: cy, r: 2.4 }, 0).hatch({ shape: 'round', x: cx, y: cy, r: 5.4 }, 1);
        b.stair(cx - 2.4, cy - 7.5, 0, 0).stair(cx + 2.4, cy + 7.5, 180, 0); for (const x of [5, 11, 35, 41]) b.prop('pillar', x, 15.7, 0, 0, { tall: 3.4 }).prop('pillar', x, 20.3, 0, 0, { tall: 3.4 }); for (const x of [8, 38]) b.prop('crates', x, 15.6).prop('crates', x, 20.4); for (const y of [5, 31]) b.prop('barrel', 20.8, y).prop('barrel', 25.2, y).prop('pallets', 23, y);
        for (const a of [45, 135, 225, 315]) { const p = polar(cx, cy, 4.6, a); b.prop('barrier', p[0], p[1], a + 90, 0); } for (const a of [0, 180]) { const p = polar(cx, cy, 7.6, a); b.prop('console', p[0], p[1], 90, 1); } b.prop('rubble', 17, 19.9, 20).lamps([[4, 18], [13, 18], [33, 18], [42, 18], [23, 4], [23, 32], [23, 14], [23, 22]]).lamps([[cx - 7, cy], [cx + 7, cy]], 1);
        for (const [x, y] of [[15, 16], [31, 20]]) b.deck({ shape: 'box', x: x - 6, y: 17, w: 1.6, d: 2, h: 0.2, rail: false, look: 'metal' });
        s.put(b, 0, 0); s.start(3.5, 15.5).objective('hold', 'Take the pump chamber and hold it.', { zone: zone(cx, cy, 5, 0.2), rounds: 3, needed: 2 }); s.map.spawns.player = [[2.5, 16.5, 0.2]];
    } },
    undercity: { size: { width: 48, depth: 40 }, make(s) {
        const b = K.shell('Exchange towers', 48, 40, 3, { skin: 'downtown', h: -4 }); b.under = 'water'; Object.assign(b.levels[0], { height: 4.2, look: 'slab' }); b.levels[1].look = 'tile'; b.roof = { kind: 'flat', parapet: 0.95, flush: 1, look: 'paving' }; const g = 0.2; b.room('stock', 0, 0, 48, 40, 0).set('lobby', 4, 2, 16, 11, 1).set(s.pick(['diner', 'market', 'lobby']), 28, 2, 16, 11, 1).set('cubicles', 4, 2, 16, 11, 2).set(s.pick(['meeting', 'cubicles']), 28, 2, 16, 11, 2);
        b.block('tunnel', { shape: 'box', x: 2, y: 14, w: 44, d: 5, from: 0, to: 0 }).block('ca', { shape: 'round', x: 13, y: 15, r: 5, from: 0, to: 0 }).block('cb', { shape: 'round', x: 35, y: 15, r: 5, from: 0, to: 0 }).block('ba', { shape: 'box', x: 8, y: 6, w: 9, d: 7, from: 0, to: 0 }).block('bb', { shape: 'box', x: 31, y: 6, w: 9, d: 7, from: 0, to: 0 });
        b.block('ta', { shape: 'box', x: 4, y: 2, w: 16, d: 11, from: 1, to: 2 }).block('tb', { shape: 'box', x: 28, y: 2, w: 16, d: 11, from: 1, to: 2 });
        b.stair(9.5, 7.5, 0, 0).stair(38.5, 7.5, 180, 0).stair(21, 15.5, 0, 0, { width: 1.8 }); b.stair(9, 3.5, 0, 1).stair(39, 3.5, 180, 1);
        for (const [k, x, m] of [['ta', 4, 1], ['tb', 28, -1]]) { b.open('double_door', k, { side: 's', at: 0.5 }, 1).side('storefront', k, 's', [0.29, 0.71], 1, { w: 2.8 }).open('double_door', k, { side: m > 0 ? 'w' : 'e', at: 0.5 }, 1).side('wide_window', k, m > 0 ? 'e' : 'w', [0.5], 1).side('curtain', k, 's', [0.3, 0.7], 2, { w: 3.4 }).side('wide_window', k, 'n', [0.3, 0.7], 2).side('wide_window', k, m > 0 ? 'w' : 'e', [0.5], 2).open('glass_door', k, { side: m > 0 ? 'e' : 'w', at: 0.591 }, 2); b.prop('pillar', x + 4, 10, 0, 1, { tall: 2.9 }).prop('pillar', x + 12, 10, 0, 1, { tall: 2.9 }).lamps([[x + (m > 0 ? 8 : 8), 11]], 0); b.roofProp('hvac', x + 5, 8).roofProp('hvac', x + 11, 8).ladder(m > 0 ? 4 - 0.14 : 44.14, 9.5, m > 0 ? 0 : 180, 0.12, b.top()); }
        b.deck({ shape: 'box', x: 20, y: 7.4, w: 8, d: 2.2, h: F1, look: 'slab' });
        b.hatch({ shape: 'poly', x: 0, y: 0, points: [[34, 14.2], [36.4, 13.6], [38.2, 15], [37.4, 17.2], [35, 17.6], [33.6, 16]] }, 1, false).hatch({ shape: 'box', x: 3, y: 17.6, w: 42, d: 1.1 }, 0);
        b.prop('rubble', 36, 15.4, 20, 0).prop('rubble', 34, 17, 100, 0).prop('barrier', 27, 15, 0, 0).prop('crates', 30, 15, 0, 0).prop('crates', 18.6, 15, 0, 0).prop('barrel', 5, 15, 0, 0).prop('barrel', 43, 15, 0, 0).lamps([[6, 16], [13, 14], [24, 17], [35, 13], [42, 16]]); for (const [cx, dx] of [[13, -1], [35, 1]]) for (const y of [11.8, 13.6]) b.prop('pillar', cx + dx * 3.4, y, 0, 0, { tall: 3.9 });
        const top = (kind, x, y, yaw = 0) => b.prop(kind, x, y, yaw, 0, { h: g }); for (const x of [7, 17, 31, 41]) top('planter', x, 14.4); for (const x of [10, 30]) top('bench', x, 18.4, 180); for (const x of [4, 14, 28, 44]) top('tree_ornamental', x, 17.6); top('barrier', 32, 17, 90); top('barrier', 40, 15.6, 90); top('cordon', 33, 13.6); top('cordon', 38.8, 17.4, 60);
        s.put(b, 0, 0); s.road([[-4, 24], [52, 24]]); const south = s.line(s.shuffle([c => K.shop(c), c => K.garage(c, { w: 13, d: 8 })]), 1, 47, 29, 'n', { back: 1 });
        s.yards(south, ['unload', 'dig', 'camp']).frontage(south).street(24, { at: [0.3, 0.72] }).start(3.5, 20.2).guard(35, 9.5, -4, 'breacher', 'cultist').guard(36, 6, F2, 'sniper').objective('eliminate', 'Clear the towers from the roofs down to the sewer.');
    } },
    prison_complex: { size: { width: 46, depth: 38, surface: 'concrete', outside: 'hills' }, make(s) {
        const q = s.put(K.cellblock(), 9, 3, 's'), yard = fence(s, [[[[2, 1], [44, 1]]], [[[2, 1], [2, 30]], [{ kind: 'arch', at: 0.6, w: 2.4 }]], [[[44, 1], [44, 30]], [{ kind: 'arch', at: 0.6, w: 2.4 }]], [[[2, 30], [44, 30]], [{ kind: 'arch', at: 0.5, w: 3.6 }, { kind: 'breach', at: 0.2, w: 2.6 }]]], 'concrete', 3.4); void yard;
        s.put(K.drum(s.c), 3, 23, 'n').doc.name = 'West watch tower'; s.put(K.drum(s.c), 37, 23, 'n').doc.name = 'East watch tower';
        s.road([[-4, 34], [50, 34]]).row('bench', 14, 32, 19, 4).row('barrier_long', 14, 32, 22.4, 3).row('planter', 17, 29, 26, 2).pair([['truck', 14, 26, 0], ['truck', 32, 26, 180]]).pair([['sandbags', 20, 28.4], ['sandbags', 26, 28.4]]).column('streetlight', 11, 18, 28, 2, 0).column('streetlight', 35, 18, 28, 2, 0).pair([['crates', 5, 18, 90], ['crates', 41, 18, 90]]).prop('rubble', 10.4, 31, 10).prop('rubble', 8.6, 28.6, 80).street(34, { at: [0.55], stories: ['roadblock', 'supply'], green: 'barrier' });
        s.start(3.5, 31.4).guard(q.x + 14, q.y + 6, F2, 'sniper', 'cultist').objective(...recover(s, q, [15, 3], 2, 'Prisoner transfer files'));
    } },
    highway_overpass: { size: { width: 48, depth: 38 }, make(s) {
        s.road([[24, -4], [24, 42]]); const road = s.structure({ name: 'Overpass' }), h = F1;
        road.decks.push({ id: 'k1', shape: 'box', x: 0, y: 15, w: 48, d: 8, h, look: 'road', rail: false }, { id: 'k2', shape: 'box', x: 10.1, y: 12.9, w: 2.4, d: 2.2, h, rail: false }, { id: 'k3', shape: 'box', x: 35.5, y: 22.9, w: 2.4, d: 2.2, h, rail: false });
        road.stairs.push({ id: 's1', x: 6, y: 14, yaw: 0, h0: 0.12, h1: h, width: 1.8 }, { id: 's2', x: 42, y: 24, yaw: 180, h0: 0.12, h1: h, width: 1.8 });
        const north = s.line([c => K.office(c, { skin: 'downtown' }), c => K.shop(c)], 1, 20.4, 12, 's').concat(s.line([c => K.office(c)], 28, 47, 12, 's')), south = s.line([c => K.garage(c, { w: 17, d: 10, name: 'Bus garage', skin: 'downtown' })], 1, 20.4, 26, 'n').concat(s.line([c => K.office(c)], 28, 47, 26, 'n'));
        const links = [north.at(-1), south.at(-1)]; for (const [i, q] of links.entries()) { const x = Math.floor(q.x + q.w / 2) + 0.5 + (i ? -3 : 3), y = i ? q.y : q.y + q.d, l = [R(i ? q.x + q.w - x : x - q.x), q.d]; q.doc.gaps = [{ x: l[0], y: l[1] - 0.1, h }]; q.doc.props = q.doc.props.filter(p => !(p.level === 1 && Math.abs(p.x - l[0]) < 1.9 && p.y > q.d - 2.4)); road.decks.push({ id: `l${i}`, shape: 'box', x: x - 1, y: i ? 22.9 : y - 0.1, w: 2, d: Math.abs((i ? 23 : 15) - y) + 0.2, h, look: 'slab', rail: false }); (road.keep ||= []).push(x); }
        const open = (x, y) => (y < 19 ? [11.3, road.keep[0]] : [36.7, road.keep[1]]).some(v => Math.abs(v - x) < 2.7); let n = 0; const on = (kind, x, y, yaw = 0, o = {}) => road.props.push({ id: `p${++n}`, kind, x, y, yaw, h, ...o });
        for (const y of [15.4, 22.6]) for (let x = 1.6; x < 47; x += 3.02) if (!open(x, y)) on('barrier_long', R(x), y); on('bus', 16.6, 18.2, 4); on('sedan', 25, 20.6, 170, { tint: '#8f3f36' }); on('pickup', 32, 17.3, 4); on('wreck', 7.4, 20.7, 6); on('barrier_long', 40, 18.4, 90); on('sandbags', 41.4, 20.8, 90); on('rubble', 21.4, 20.8, 30); on('debris', 23, 18.4);
        for (const x of [4, 13, 18.6, 29.4, 36, 44]) for (const y of [17, 21]) s.prop('pillar', x, y, 0, { tall: 3.2 }); delete road.keep;
        s.row('dumpster', 7, 16, 19, 2).row('crates', 32.7, 40, 19, 2).frontage([...north, ...south]); for (const y of [4, 33]) s.pair([['streetlight', 20.6, y, 90], ['streetlight', 27.4, y, -90]]); s.prop('sedan', 25.7, 8, 90, { tint: '#3f5a78' }).prop('pickup', 22.3, 30, -90).prop('barrier_long', 22.6, 12.4).prop('barrier_long', 25.6, 10.6).start(2.5, 19).objective('hold', 'Take the overpass and hold it.', { zone: zone(24, 19, 5, h), rounds: 3, needed: 2 });
    } },
    canal_district: { size: { width: 48, depth: 42, surface: 'paving' }, make(s) {
        const low = -3.2; s.ground({ x: 0, y: 16, w: 48, d: 8, surface: 'concrete', h: low }).ground({ x: 0, y: 18, w: 48, d: 4, surface: 'water', h: low - 0.35 });
        const bridge = s.structure({ name: 'Bridges' }); for (const [i, x] of [9, 37].entries()) { bridge.decks.push({ id: `k${i + 1}`, shape: 'box', x: x - 2, y: 15.8, w: 4, d: 8.4, h: 0.12, look: 'paving' }); bridge.gaps.push(...[-1.2, 0, 1.2].flatMap(j => [{ x: x + j, y: 15.8, h: 0.12 }, { x: x + j, y: 24.2, h: 0.12 }])); bridge.props.push({ id: `p${2 * i + 1}`, kind: 'planter', x: x - 1.5, y: 20, h: 0.12, yaw: 90 }, { id: `p${2 * i + 2}`, kind: 'planter', x: x + 1.5, y: 20, h: 0.12, yaw: 90 }); }
        fence(s, [15.85, 24.15].flatMap((y, i) => (i ? [[0.2, 7], [11, 28.8], [31.2, 35], [39, 47.8]] : [[0.2, 7], [11, 16.8], [19.2, 35], [39, 47.8]]).map(([a, e]) => [[[a, y], [e, y]]])), 'rail', 1.02);
        s.steps({ x: 18, y: 16, yaw: -90, h0: low, h1: 0.12, width: 2 }).steps({ x: 30, y: 24, yaw: 90, h0: low, h1: 0.12, width: 2 });
        const v = K.shell('Storm drain', 10, 12, 1, { skin: 'brick', material: 'brick', h: low }).block('a', { shape: 'round', x: 5, y: 5, r: 4.5 }).block('t', { shape: 'box', x: 3, y: 6, w: 4, d: 6 }); v.levels[0].height = 3.4; v.roof = { kind: 'flat', flush: 1, look: 'paving' }; v.open('arch', 't', { side: 's', at: 0.5 }, 0, { w: 3 }).stair(7.2, 3.5, 180, 0, { run: 4.25 }).lamps([[5, 6], [5, 10]]).prop('crates', 8, 6, 90).prop('barrel', 2, 7);
        s.put(v, 23, 4, 's'); const left = s.line([c => K.mall(c, { skin: 'brick' })], 0, 23, 13, 's', { gap: 3 }), right = s.line([c => K.townhouse(c)], 35, 47, 13, 's'), south = s.line(s.shuffle(s.pick([[c => K.motel(c), c => K.garage(c)], [c => K.school(c), c => K.shop(c)]])), 4, 47, 28, 'n');
        s.yards(south, ['camp', 'oak', 'fuel']).frontage([...left, ...right, ...south]).pair([['bench', 26, 14.7, 180], ['bench', 32, 14.7, 180]]).row('streetlight', 5, 43, 15.2, 4).row('streetlight', 5, 43, 25, 4, 180).prop('crates', 13, 17).prop('crates', 14.2, 18.2, 90).prop('barrier', 26, 23.1).prop('barrel', 34, 17).prop('wreck', 23, 17.1, 6).prop('rubble', 26.4, 23, 0).start(3.5, 14.5).objective('eliminate', 'Clear both banks and the drain under them.');
    } },
    cartel_compound: { size: { width: 48, depth: 38, skin: 'suburb', surface: 'lawn', outside: 'hills' }, make(s) {
        s.road([[-4, 34], [52, 34]], { walk: 1.4 }); s.ground({ x: 12, y: 3, w: 24, d: 14, surface: 'paving', h: 2.4, rail: true }); for (const x of [16, 32]) s.steps({ x, y: 19.85, yaw: -90, h1: 2.4, width: 2 });
        const villa = s.put(K.residence(s.c, { skin: 'suburb' }), 16, 4, 's', { h: 2.48 }), left = s.put(K.home(s.c, { floors: 2 }), 2, 13, 'e', { name: 'Guest house' }), right = s.put(K.garage(s.c, { w: 12, d: 9, name: 'Garage', skin: 'suburb' }), 37, 14, 'w');
        s.ground({ x: 19, y: 21, w: 10, d: 5, surface: 'water', h: -0.7 }).ground({ x: 17, y: 19.9, w: 14, d: 1.1, surface: 'deck' }); fence(s, [[[[1, 1], [47, 1]]], [[[1, 1], [1, 30]], [{ kind: 'arch', at: 0.85, w: 2.4 }]], [[[47, 1], [47, 30]], [{ kind: 'arch', at: 0.85, w: 2.4 }]], [[[1, 30], [47, 30]], [{ kind: 'arch', at: 0.5, w: 4 }]]], 'stone', 2.4);
        s.pair([['hedge', 17.6, 21.6, 90], ['hedge', 30.4, 21.6, 90]]).pair([['hedge', 17.6, 25.2, 90], ['hedge', 30.4, 25.2, 90]]).row('cypress', 13.5, 34.5, 28.6, 6).pair([['sandbags', 21, 28.4], ['sandbags', 27, 28.4]]).pair([['planter', 13.6, 14], ['planter', 34.4, 14]]).pair([['planter', 21.5, 18.6], ['planter', 26.5, 18.6]]).pair([['hedge', 4, 12], ['hedge', 44, 12]]).pair([['tree', 5, 5], ['tree', 43, 5]]).pair([['tree', 9, 9], ['tree', 39, 9]]).pair([['bench', 24, 27.2]]).pair([['sedan', 34, 24, 90], ['pickup', 34, 28, 0]]).frontage([left, right]).street(34, { at: [0.5], stories: ['roadblock', 'supply'], green: 'cypress' });
        s.start(3.5, 31.6).guard(24, 8, 2.48, 'officer', 'heavy_gunner').objective(...recover(s, villa, [11, 5], 1, 'Cartel ledger'));
    } },
    airfield: { size: { width: 50, depth: 38, skin: 'industrial', surface: 'concrete', outside: 'hills' }, make(s) {
        const left = s.chance(0.5), a = s.put(K.hangar(s.c), left ? 2 : 32, 2, 's'), tower = s.put(K.drum(s.c, { r: 3, name: 'Control tower' }), left ? 38 : 6, 4, 's'); s.ground({ x: 0, y: 27, w: 50, d: 9, surface: 'asphalt', h: 0 }).ground({ x: 1, y: 31.3, w: 48, d: 0.4, surface: 'paving', h: 0.01 });
        const t = s.put(K.mall(s.c, { name: 'Terminal' }), left ? 27 : 1, 17, 'n'); s.lanes(left ? 3 : 28, 19, 19, 6, 2).yard('fuel', left ? 27 : 23, 9, 9);
        s.prop('forklift', 19, 33.2, 70).prop('truck', 14, 29, 0).prop('truck', 34, 33.4, 180).pair([['crates', 9, 29.4, 90], ['crates', 19, 29.4, 90]]).pair([['barrier_long', 25, 29], ['barrier_long', 25, 33.6]]).pair([['sandbags', 40, 29.6, 90], ['sandbags', 40, 33.6, 90]]).story(s.pick(['wreck', 'rift']), 25, 31.4).pair([['pallets', a.x + 1, 17], ['pallets', a.x + a.w - 1, 17]]).row('streetlight', 5, 45, 26.4, 5).row('barrier_long', 8, 44, 36.6, 5).frontage([t, tower]);
        s.start(3.5, 34.5).objective('extract', 'Fight across the apron to the far end of the runway.', { zone: zone(46, 29, 3, 0), needed: 3 });
    } }
};
function recover(s, q, [u, v], level, label = 'Syndicate intelligence') { const [x, y] = q.at(u, v), h = R((q.doc.h ?? 0.2) + q.doc.levels.slice(0, level).reduce((n, l) => n + l.height, 0)); return ['recover', `Recover the ${label === 'Syndicate intelligence' ? 'intelligence' : label.toLowerCase()} from the upper floor.`, { item: { label, x, y, h } }]; }

for (const [id, q] of Object.entries(STORY_SITES)) { const old = RECIPES[id], base = s => old.make(s); RECIPES[id] = { size: old.size, ...q, make(s) { q.make(s, { pharmacy, recover, base }); s.map.text = STORY_TEXT[id]; } }; }
export const SITE_IDS = Object.freeze(Object.keys(RECIPES));
export const makeSite = (family, seed = 1) => composeSite(family, seed, RECIPES[family]);
export { checked };
