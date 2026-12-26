import * as G from './Geometry.js';
import * as K from './BuildingKit.js';

const R = v => Math.round(v * 100) / 100;
const FACING = { s: [0, 1], n: [0, -1], e: [1, 0], w: [-1, 0] };

export function drive(s, q, u, width, paved, { surface = 'concrete', from = q.doc.rot % 180 ? q.w : q.d } = {}) {
    const [x, y] = q.at(u, from), [dx, dy] = FACING[q.face]; let n = 0; while (n < 30 && !paved(x + dx * (n + 0.5), y + dy * (n + 0.5))) n += 0.5;
    if (n >= 30 || n < 0.5) return null;
    const box = { x: R(dx ? Math.min(x, x + dx * (n + 0.4)) : x - width / 2), y: R(dy ? Math.min(y, y + dy * (n + 0.4)) : y - width / 2), w: R(dx ? n + 0.4 : width), d: R(dy ? n + 0.4 : width) };
    s.ground({ ...box, surface }); return { ...box, n, x0: x, y0: y, dx, dy };
}

export function frontYard(s, q, paved, { car = null } = {}) {
    const doc = q.doc, gate = doc.openings.find(o => o.kind === 'garage_door' && !(o.level > 0)), side = q.doc.rot % 180 ? q.d : q.w, deep = q.doc.rot % 180 ? q.w : q.d, step = (doc.gaps || []).find(g => Math.abs(g.h - doc.h) < 0.1);
    const yaw = FACING[q.face][0] ? 0 : 90, park = (u, v, kind) => { const [x, y] = q.at(u, v); s.prop(kind, x, y, yaw, { tint: s.pick(['#b9c4cc', '#8f3f36', '#3f5a78', '#d8d5cb', '#4c5a48']) }); };
    if (step) drive(s, q, step.x, 1.6, paved, { from: step.y, surface: 'paving' });
    if (gate) { const k = doc.blocks.find(b => b.id === gate.block), u = k.x + k.w * gate.at, way = drive(s, q, u, 4.4, paved, { from: k.y + k.d }); if (way && way.n > 4.6 && car !== false) park(u, k.y + k.d + 2.5, car || s.pick(['sedan', 'pickup'])); }
    else { const u = step && step.x > side / 2 ? 1.6 : side - 1.8, way = drive(s, q, u, 3.2, paved, { from: deep + 1.2 }); if (way && way.n > 4 && car !== false) park(u, deep + 3.4, car || s.pick(['sedan', 'pickup'])); }
    for (const u of [2, side - 2.2]) { const [x, y] = q.at(u, deep + 0.7); s.prop('hedge', x, y, yaw ? 0 : 90); }
    return s;
}

export const GARDENS = Object.freeze({
    pool: { size: [8, 6], make(s, x, y) { s.ground({ x: x - 3.4, y: y - 2.4, w: 6.8, d: 4.8, surface: 'paving' }).ground({ x: x - 2.4, y: y - 1.4, w: 4.8, d: 2.8, surface: 'water', h: -0.9 }).prop('bench', x - 3, y, 90).prop('planter', x + 3.6, y - 1, 90).prop('bench', x + 0.6, y + 2.3, 180).prop('barrel', x + 3.4, y + 1.6); } },
    vegetables: { size: [7, 6], make(s, x, y) { s.ground({ x: x - 2.6, y: y - 2.4, w: 5.2, d: 4.6, surface: 'soil' }); for (const [i, dy] of [-1.8, -0.2, 1.4].entries()) if (i !== 1) s.prop('w_crops', x, y + dy); s.prop('barrel', x + 2.9, y - 0.4).prop('crates', x - 1.4, y - 0.1).prop('shrub', x - 2.9, y + 2.4); } },
    treehouse: { size: [6, 6], make(s, x, y) {
        const b = s.structure({ name: 'Tree house', skin: 'timber' }), h = 2.6, cx = Math.round(x), cy = Math.round(y);
        b.decks.push({ id: 'k1', shape: 'box', x: cx - 2, y: cy - 2, w: 4, d: 3, h, look: 'boards', material: 'timber', posts: true }); b.gaps.push({ x: cx - 0.5, y: cy + 1, h }); b.ladders.push({ id: 'l1', x: cx - 0.5, y: cy + 1.14, yaw: -90, h0: 0.12, h1: h }); s.prop('tree_oak', cx + 2.9, cy - 1.6, 0, { scale: 1.2 }).prop('crates', cx + 2.2, cy + 2.2).prop('shrub', cx - 2.6, cy + 2); } },
    patio: { size: [6, 5], make(s, x, y) { s.ground({ x: x - 2.4, y: y - 1.9, w: 4.8, d: 3.8, surface: 'paving' }).prop('piece', x, y, 0, { piece: 'patio_set', w: 1.2, d: 1.5, tall: 0.8, mat: 'desk' }).prop('planter', x - 1.4, y + 1.7).prop('barrel', x + 1.9, y - 1.3).prop('bench', x + 2, y + 1, -90); } },
    woodpile: { size: [6, 4], make(s, x, y) { s.prop('w_stump', x - 1.2, y, 0, { scale: 0.45 }).prop('crates', x + 1.2, y - 1).prop('pallets', x + 1.8, y + 0.7).prop('debris', x, y + 1.2); } },
    orchard: { size: [7, 7], make(s, x, y) { s.pair([['tree', x - 2.4, y - 2.2], ['tree', x + 2.4, y - 1.6], ['tree', x - 1.8, y + 2.2]]).prop('bench', x + 1.4, y + 1.4, 180).prop('crates', x, y - 0.4, 90); } },
    boatyard: { size: [7, 4], make(s, x, y) { s.prop('w_boat', x, y, 12).prop('crates', x + 2.6, y + 1.4, 90).prop('barrel', x - 2.6, y - 1).prop('spool', x - 2, y + 1.6); } }
});
export function garden(s, kind, x, y) { GARDENS[kind].make(s, R(x), R(y)); return s; }

export function shed(c) {
    const b = K.shell('Garden shed', 4, 3, 1, { skin: 'timber', material: 'timber', height: 2.6 }).block('a', { shape: 'box', w: 4, d: 3 }); b.roof = { kind: 'gable', along: 'x', rise: 0.9 };
    b.open('door', 'a', { side: 's', at: 0.375 }).open('window', 'a', { side: 'e', at: 0.5 }, 0, { w: 0.9 }).prop('tools', 3.4, 0.7).prop('boxes', 0.9, 0.8).lamps([[2, 1.5]], 0, 'ceiling_lamp'); void c;
    return Object.assign(b, { use: 'shed' });
}
export const lotFence = (s, runs, { height = 1.75, material = 'boards' } = {}) => {
    const b = s.structure({ name: 'Fences', skin: 'timber' }); runs.forEach(([a, e, gates = []], i) => { const L = G.dist(a, e); b.walls.push({ id: `w${i + 1}`, path: [a, e], level: 0, height, material, openings: gates.map(g => ({ kind: g.kind || 'arch', at: R((g.at ?? g) / L), w: g.w || 1.6 })) }); }); return b;
};
