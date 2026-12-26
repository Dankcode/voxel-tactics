import * as K from './BuildingKit.js';
import { R } from './Sites.js';

const polar = (cx, cy, r, a) => [R(cx + Math.cos(a * Math.PI / 180) * r), R(cy + Math.sin(a * Math.PI / 180) * r)];
const zone = (x, y, r, h) => ({ x0: x - r, y0: y - r, x1: x + r, y1: y + r, dz: 1, h });

export const STORY_IDS = Object.freeze({ suburb: 'pharmacy_corner', downtown: 'registry_office', industrial: 'freight_yard', lab_descent: 'rift_laboratory', metro_line: 'shelter_station' });
export const STORY_GROW = Object.freeze({
    suburb: { grow: { keep: { s: 22 }, build: [['school', {}], ['market', { name: 'Supermarket' }], 'ranch', 'colonial', ['bungalow', {}]], yards: ['oak', 'picnic', 'crashed', 'camp'] } },
    downtown: { grow: { keep: { s: 24 }, build: [['garages', { name: 'Tram depot' }], ['headquarters', { name: 'Records office' }], ['mall', { skin: 'brick' }], ['market', {}]], yards: ['unload', 'market', 'crashed', 'dig'] } },
    industrial: { grow: { keep: { s: 24 }, build: [['warehouse', { name: 'Cold store' }], ['hangar', { w: 20, d: 15 }], ['depot', { w: 17 }], ['garage', { w: 14, skin: 'industrial' }]], yards: ['unload', 'dig', 'camp', 'fuel'] } }
});
export const STORY_BASE = {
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
    } }
};
