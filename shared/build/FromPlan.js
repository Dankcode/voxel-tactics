import { MATERIALS } from '../voxel/Materials.js';
import { emptyMap } from './Edit.js';
import { againstWalls } from './Furnish.js';
import { reviewMap } from './Mission.js';

export const REBUILT = Object.freeze({
    downtown: { skin: 'downtown', outside: 'streets' }, industrial: { skin: 'industrial', outside: 'streets' }, suburb: { skin: 'suburb', outside: 'hills', surface: 'lawn' },
    harbor: { skin: 'industrial', outside: 'streets' }, medical_district: { skin: 'lab', outside: 'hills', surface: 'lawn' }, old_quarter: { skin: 'civic', outside: 'streets', surface: 'paving' },
    metro_line: { skin: 'lab', outside: 'dark' }, lab_descent: { skin: 'lab', outside: 'dark' }, skyscraper_rooftop: { skin: 'downtown', outside: 'roofs' }
});
const WALL = { brick: 'brick', concrete_wall: 'concrete', siding: 'metal', stucco: 'plaster', stone: 'stone' };
const SKIN = { brick: 'brick', concrete_wall: 'downtown', siding: 'industrial', stucco: 'suburb', stone: 'civic' };
const GROUND = { asphalt: 'asphalt', road_mark: 'asphalt', concrete: 'concrete', paving: 'paving', stone_floor: 'paving', cobble: 'cobble', lawn: 'lawn', grass: 'lawn', gravel: 'gravel', soil: 'soil', deck: 'deck', water: 'water', tile_dark: 'tile', ceramic: 'tile', carpet: 'carpet', oak_floor: 'deck' };
const DECK_LOOK = { ceramic: 'tile', tile_dark: 'tile', concrete: 'slab', stone_floor: 'paving', paving: 'paving', asphalt: 'road', lawn: 'lawn', oak_floor: 'floor', carpet: 'floor_upper' };
const WALLISH = { concrete_wall: 'concrete', brick: 'brick', stucco: 'plaster', siding: 'metal', plaster: 'drywall', stone: 'stone', glass: 'glass', concrete: 'concrete', privacy_fence: 'boards', chainlink: 'chainlink', timber: 'timber', tile_dark: 'concrete', drystone: 'stone', car_body: 'metal', car_cabin: 'metal', door: 'concrete', door_open: 'concrete', steel_post: 'metal' };
const FAMILY = [[/^(counter|checkout|desk|kitchen|island|workbench|packing|lab_counter|lab_sink|lab_console|lab_terminal|lab_drawers|metro_counter)/, 1, 0.72], [/^(wardrobe|bookcase|server|store_shelf|warehouse_rack|fridge|cooler|locker|lab_chiller|tv_unit|metro_ticket)/, 1, 0.6], [/^(sofa|booth|metro_seat|bench)/, 1, 0.85], [/^bed/, 0.95, 0.95], [/^(bollard|lab_reader|metro_gate)/, 0.4, 0.4]];
const LONE = { cabinet: 'counter', appliance: 'hvac', desk: 'table', shelving: 'warehouse_rack_lower', bin: 'bin', barrel_powder: 'barrel', barrel_water: 'barrel', steel_post: 'bollard', pallet: 'pallet', bench: 'bench' };
const RUNS = { jersey: ['barrier', 'barrier_long'], planter: ['planter'], hedge: ['hedge'], sandbag: ['sandbags'], crate: ['crates'], bench: ['bench'], dumpster: ['dumpster'] };
const R = v => Math.round(v * 100) / 100, K = (x, y) => `${x},${y}`, cellOf = k => k.split(',').map(Number);
const DIR = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function toRects(cells) {
    const left = new Set(cells), out = [];
    for (const k of [...left].map(cellOf).sort((a, b) => a[1] - b[1] || a[0] - b[0])) {
        const [x, y] = k; if (!left.has(K(x, y))) continue;
        let w = 1, d = 1; while (left.has(K(x + w, y))) w++;
        for (;;) { let ok = true; for (let i = 0; i < w && ok; i++) ok = left.has(K(x + i, y + d)); if (!ok || left.has(K(x - 1, y + d)) && left.has(K(x + w, y + d)) && w < 3) break; d++; }
        for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) left.delete(K(x + i, y + j));
        out.push([x, y, w, d]);
    }
    return out;
}
function islands(cells) {
    const left = new Set(cells), out = [];
    while (left.size) { const first = left.values().next().value, group = [], queue = [first]; left.delete(first); while (queue.length) { const k = queue.pop(), [x, y] = cellOf(k); group.push(k); for (const [dx, dy] of DIR) { const n = K(x + dx, y + dy); if (left.delete(n)) queue.push(n); } } out.push(group); }
    return out;
}
function runs(cells) {
    const set = new Set(cells), out = [], inRun = new Set();
    for (const [dx, dy] of [[1, 0], [0, 1]]) for (const k of [...set].map(cellOf).sort((a, b) => a[1] - b[1] || a[0] - b[0])) {
        const [x, y] = k; if (set.has(K(x - dx, y - dy)) || !set.has(K(x + dx, y + dy))) continue;
        const line = []; for (let i = 0; set.has(K(x + dx * i, y + dy * i)); i++) line.push([x + dx * i, y + dy * i]);
        out.push({ cells: line, dx, dy }); line.forEach(c => inRun.add(K(...c)));
    }
    return { runs: out, lone: [...set].filter(k => !inRun.has(k)).map(cellOf) };
}
const largest = (ok, W, D, minW, minD, maxW, maxD) => {
    let best = null; const up = new Array(W).fill(0);
    for (let y = 0; y < D; y++) {
        for (let x = 0; x < W; x++) up[x] = ok(x, y) ? up[x] + 1 : 0;
        for (let x = 0; x < W; x++) { let h = maxD; for (let w = 1; x + w <= W && w <= maxW; w++) { h = Math.min(h, up[x + w - 1]); if (h < minD) break; if (w >= minW && (!best || w * h > best.w * best.d)) best = { x, y: y - h + 1, w, d: h }; } }
    }
    return best;
};

export function planToMap(m, { family = 'downtown', id = `site-${family}`, name = m.name } = {}) {
    const s = m.store, G = m.meta.streetDatum, W = s.width, D = s.depth, T = REBUILT[family] || REBUILT.downtown, key = (x, y, z) => MATERIALS[s.get(x, y, z)].key, solid = (x, y, z) => s.inBounds(x, y, z) && !!s.get(x, y, z);
    const map = emptyMap({ id, name, theme: m.meta.theme, plot: family, width: W, depth: D, skin: T.skin, surface: T.surface || 'paving', outside: T.outside, lighting: m.meta.lighting || 'dusk', voids: [], text: m.meta.briefing || '' });
    const used = new Set(), use = (x, y, z) => used.add(`${x},${y},${z}`), taken = (x, y, z) => used.has(`${x},${y},${z}`);
    const footprint = new Map(), bbox = b => (x, y) => x >= b.x0 && y >= b.y0 && x < b.x0 + b.w && y < b.y0 + b.d;
    const site = { id: 'site', name: 'Site', structure: true, h: 0.12, levels: [{ height: 3 }, { height: 3 }], blocks: [], walls: [], decks: [], ladders: [], props: [] };
    const inside = (x, y) => footprint.get(K(x, y)), offset = (x, y, z) => (inside(x, y) && z < 1e9 ? 0.2 : 0.12);
    const hOf = (x, y, z) => R(z - G + offset(x, y, z));

    const flights = (m.visual.structures || []).filter(q => q.kind === 'stair').flatMap(q => {
        const steps = [...new Set(q.cells.map(c => c[2]))].sort((a, b) => a - b).map(z => { const c = q.cells.filter(v => v[2] === z); return { z, cells: c, mid: [c.reduce((n, v) => n + v[0] + 0.5, 0) / c.length, c.reduce((n, v) => n + v[1] + 0.5, 0) / c.length] }; }), out = [];
        for (const st of steps) {
            const last = out.at(-1), prev = last?.steps.at(-1), v = prev && [Math.round((st.mid[0] - prev.mid[0]) * 2) / 2, Math.round((st.mid[1] - prev.mid[1]) * 2) / 2], straight = v && Math.abs(v[0]) + Math.abs(v[1]) === 1 && (!last.d || last.d[0] === v[0] && last.d[1] === v[1]);
            if (straight) { last.d = v; last.steps.push(st); } else out.push({ steps: [st], d: null });
        }
        q.cells.forEach(c => { for (let z = G - 3; z <= c[2]; z++) if (/stair/.test(key(c[0], c[1], z))) use(c[0], c[1], z); });
        return out.filter(f => f.d).map(f => { const a = f.steps[0], n = f.steps.length, width = a.cells.length; return { tag: q.tag, x: R(a.mid[0] - f.d[0] / 2), y: R(a.mid[1] - f.d[1] / 2), yaw: Math.round(Math.atan2(f.d[1], f.d[0]) * 180 / Math.PI), run: n, z0: a.z - 1, z1: f.steps.at(-1).z, width: R(width - 0.04), cells: f.steps.flatMap(t => t.cells) }; });
    });

    const solidDoors = [];
    for (const b of m.buildings) {
        const within = bbox(b), storeys = Array.from({ length: b.storeys }, (_, l) => {
            const cells = new Set(), rooms = m.rooms.filter(r => r.buildingId === b.id && r.storey === l);
            const grow = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (within(x + i, y + j)) cells.add(K(x + i, y + j)); };
            for (const r of rooms) for (const [x, y] of r.cells) grow(x, y);
            for (const f of flights) if (f.tag !== 'exterior-stair' && f.z0 === b.baseZ + 3 * l) for (const c of f.cells) if (within(c[0], c[1])) grow(c[0], c[1]);
            return cells;
        });
        if (!storeys[0].size) continue;
        storeys.forEach((c, l) => { if (!c.size) storeys[l] = new Set(storeys[l - 1]); });
        const crown = b.baseZ + 3 * b.storeys, gaps = storeys.map(() => []);
        for (let l = 1; l < b.storeys; l++) for (const k of storeys[0]) { const [x, y] = cellOf(k); if (storeys[l].has(k) || !solid(x, y, crown)) continue; storeys[l].add(k); if (!solid(x, y, b.baseZ + 3 * l)) gaps[l].push(k); }
        for (const k of storeys[0]) footprint.set(k, b.id);
        const doc = { id: b.id, name: b.program ? b.program.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()) : b.id, x: b.x0, y: b.y0, h: 0.2 + b.baseZ - G, material: WALL[b.wall] || 'brick', skin: family === 'medical_district' && b.objective ? 'lab' : SKIN[b.wall] || T.skin, levels: Array.from({ length: b.storeys }, () => ({ height: 3 })), blocks: [], openings: [], walls: [], stairs: [], ladders: [], decks: [], props: [], roof: { kind: 'flat', parapet: 0.95 } };
        const home = /^(house|duplex|apartment|townhouse|trailer|walkup|tenement|motel)/.test(b.program || ''), industry = /^(warehouse|factory|depot|hangar|lab)/.test(b.program || ''), soft = industry ? (b.w * b.d >= 150 ? 1.8 : 0) : home ? 0 : [1.1, 0, -1.6][(b.x0 * 5 + b.y0 * 3 + b.w) % 3];
        const cut = (x, y, w, d, c) => [[x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + d - c], [x + w - c, y + d], [x + c, y + d], [x, y + d - c], [x, y + c]];
        for (let l = 0; l < b.storeys;) {
            let to = l; while (to + 1 < b.storeys && storeys[to + 1].size === storeys[l].size && [...storeys[l]].every(k => storeys[to + 1].has(k))) to++;
            const rects = toRects(storeys[l]).map(([x, y, w, d]) => [x - b.x0, y - b.y0, w, d]), span = b.storeys > 1 ? { from: l, to } : {};
            doc.blocks.push(rects.length === 1 ? soft < 0 ? { id: `a${l || ''}`, shape: 'poly', x: 0, y: 0, points: cut(...rects[0], -soft), ...span } : { id: `a${l || ''}`, shape: 'box', x: rects[0][0], y: rects[0][1], w: rects[0][2], d: rects[0][3], ...(soft ? { corner: soft } : {}), ...span } : { id: `a${l || ''}`, shape: 'rects', rects, ...span });
            l = to + 1;
        }
        gaps.forEach((g, l) => { for (const island of islands(g)) if (island.length > 3) (doc.hatches ||= []).push({ id: `h${doc.hatches?.length || 0}`, shape: 'rects', rects: toRects(island).map(([x, y, w, d]) => [x - b.x0, y - b.y0, w, d]), level: l }); });
        let n = 0; const blockAt = l => doc.blocks.find(k => l >= (k.from ?? 0) && l <= (k.to ?? b.storeys - 1)).id;
        const outward = (cells, x, y) => DIR.find(([dx, dy]) => !cells.has(K(x + dx, y + dy)) && cells.has(K(x - dx, y - dy)));
        const edge = (x, y, [dx, dy]) => [R(x + 0.5 + dx * 0.5 - b.x0), R(y + 0.5 + dy * 0.5 - b.y0)];
        for (let l = 0; l < b.storeys; l++) {
            const cells = storeys[l], z = b.baseZ + 3 * l, rooms = new Set(m.rooms.filter(r => r.buildingId === b.id && r.storey === l).flatMap(r => r.cells.map(c => K(...c)))), rim = k => { const [x, y] = cellOf(k); return DIR.some(([dx, dy]) => !cells.has(K(x + dx, y + dy))); };
            const doors = (b.doors || []).filter(d => d.storey === l).concat((b.exits || []).filter(d => d.storey === l)), doorCells = new Set(doors.map(d => K(d.x, d.y)));
            for (const k of cells) { const [x, y] = cellOf(k); if (/^door/.test(key(x, y, z + 1))) doorCells.add(k); }
            const locked = k => key(...cellOf(k), z + 1) === 'door_locked';
            const outer = [...doorCells].filter(k => cells.has(k) && rim(k)), seen = new Set();
            for (const k of outer) {
                if (seen.has(k)) continue; const [x, y] = cellOf(k), d = outward(cells, x, y); if (!d) continue;
                const line = [[x, y]], t = [Math.abs(d[1]), Math.abs(d[0])]; seen.add(k);
                for (let i = 1; outer.includes(K(x + t[0] * i, y + t[1] * i)); i++) { line.push([x + t[0] * i, y + t[1] * i]); seen.add(K(x + t[0] * i, y + t[1] * i)); }
                const last = line.at(-1), p = edge((x + last[0]) / 2, (y + last[1]) / 2, d), big = line.length >= 3;
                doc.openings.push({ id: `d${++n}`, kind: big ? 'roller' : line.length === 2 ? 'double_door' : 'door', block: blockAt(l), level: l, point: p, ...(big ? { w: Math.min(5, line.length - 0.3) } : {}), ...(locked(k) ? { locked: true } : {}) });
                solidDoors.push([x + d[0], y + d[1]], [x + 2 * d[0], y + 2 * d[1]]);
            }
            const panes = new Map(); for (const w of b.windows || []) if (w.storey === l) { const k = K(w.x, w.y); const seen = [0, 1].filter(i => key(w.x, w.y, z + 1 + i) === 'glass'), zs = seen.length ? seen : [1]; if (cells.has(k) && !doorCells.has(k) && zs.length) panes.set(k, [...(panes.get(k) || []), ...zs]); }
            const done = new Set();
            for (const [k, zs] of panes) {
                if (done.has(k)) continue; const [x, y] = cellOf(k), d = outward(cells, x, y); if (!d) continue;
                const t = [Math.abs(d[1]), Math.abs(d[0])], low = Math.min(...zs), top = Math.max(...zs), like = q => { const v = panes.get(q); return v && !done.has(q) && Math.min(...v) === low && Math.max(...v) === top; };
                let a = [x, y]; while (like(K(a[0] - t[0], a[1] - t[1]))) a = [a[0] - t[0], a[1] - t[1]];
                const line = []; for (let i = 0; i < 5 && like(K(a[0] + t[0] * i, a[1] + t[1] * i)); i++) line.push([a[0] + t[0] * i, a[1] + t[1] * i]);
                if (!line.length) continue; line.forEach(q => done.add(K(...q)));
                const sill = low < 1 ? 0.14 : 0.95, last = line.at(-1), c = line.length;
                doc.openings.push({ id: `w${++n}`, kind: low < 1 ? (c > 2 ? 'storefront' : 'tall_window') : c > 1 ? 'wide_window' : 'window', block: blockAt(l), level: l, point: edge((a[0] + last[0]) / 2, (a[1] + last[1]) / 2, d), w: R(c === 1 ? 1.1 : c - 0.5), h: R(Math.min(2.45, top + 0.95) - sill + (low < 1 ? 0.35 : 0.1)), sill, panes: c });
            }
            const split = [...cells].filter(k => !rim(k) && !rooms.has(k) && (doorCells.has(k) || solid(...cellOf(k), z + 1) && solid(...cellOf(k), z + 2) && WALLISH[key(...cellOf(k), z + 1)]));
            const set = new Set(split);
            for (const r of runs(split).runs) {
                const [fx, fy] = r.cells[0], [lx, ly] = r.cells.at(-1), reach = (x, y, sg) => { const q = K(x + r.dx * sg, y + r.dy * sg); return !cells.has(q) || rim(q) ? 1.3 : set.has(q) ? 1 : 0.5; };
                if (r.cells.length < 2) continue;
                const a = [fx + 0.5 - r.dx * reach(fx, fy, -1) - b.x0, fy + 0.5 - r.dy * reach(fx, fy, -1) - b.y0], e = [lx + 0.5 + r.dx * reach(lx, ly, 1) - b.x0, ly + 0.5 + r.dy * reach(lx, ly, 1) - b.y0], len = Math.hypot(e[0] - a[0], e[1] - a[1]);
                doc.walls.push({ id: `m${++n}`, path: [a.map(R), e.map(R)], level: l, openings: r.cells.filter(c => doorCells.has(K(...c))).map(c => ({ kind: 'door', at: R(Math.hypot(c[0] + 0.5 - b.x0 - a[0], c[1] + 0.5 - b.y0 - a[1]) / len * 1000) / 1000 })) });
            }
            for (const k of cells) { const [x, y] = cellOf(k); for (let i = 0; i < 3; i++) if (rim(k) || set.has(k) || /^door/.test(key(x, y, z + i))) use(x, y, z + i); use(x, y, z); }
        }
        const roofZ = b.baseZ + 3 * b.storeys; for (const k of storeys.at(-1)) { const [x, y] = cellOf(k); use(x, y, roofZ); if (DIR.some(([dx, dy]) => !storeys.at(-1).has(K(x + dx, y + dy)))) { use(x, y, roofZ + 1); use(x, y, roofZ + 2); } }
        for (const f of flights) if (!f.done && f.cells.every(c => within(c[0], c[1])) && footprint.get(K(f.cells[0][0], f.cells[0][1])) === b.id && f.z0 >= b.baseZ) { f.done = true; doc.stairs.push({ id: `s${++n}`, x: R(f.x - b.x0), y: R(f.y - b.y0), yaw: f.yaw, level: Math.round((f.z0 - b.baseZ) / 3), h0: R(f.z0 - G + 0.2), h1: R(f.z1 - G + 0.2), run: f.run, width: f.width }); }
        for (const a of b.access || []) if (a.landing) {
            const d = [Math.sign(a.landing.x - a.x), Math.sign(a.landing.y - a.y)]; doc.ladders.push({ id: `l${++n}`, x: R(a.x + 0.5 + d[0] * 0.36 - b.x0), y: R(a.y + 0.5 + d[1] * 0.36 - b.y0), yaw: Math.round(Math.atan2(d[1], d[0]) * 180 / Math.PI), h0: R(a.foot - G + 0.12), h1: R(a.top - G + 0.2) });
            for (let z = G; z < s.height; z++) if (key(a.x, a.y, z) === 'ladder') use(a.x, a.y, z);
            solidDoors.push([a.x, a.y]);
        }
        if (/^(house|duplex)/.test(b.program || '') && doc.blocks.length === 1 && doc.blocks[0].shape === 'box' && !m.spawns.enemy.some(e => e.pos.z >= crown && within(e.pos.x, e.pos.y))) { doc.roof = { kind: 'gable' }; doc.ladders = []; }
        if (!home) for (const o of doc.openings) if (o.level === 0 && o.kind === 'double_door') { const [px, py] = o.point, along = py < 0.1 || py > b.d - 0.1; doc.decks.push({ id: `canopy${o.id}`, shape: 'box', x: R(along ? px - 1.5 : px < 0.1 ? -1.3 : px), y: R(along ? (py < 0.1 ? -1.3 : py) : py - 1.5), w: along ? 3 : 1.3, d: along ? 1.3 : 3, h: R(doc.h + 2.7), rail: false, look: 'trim' }); }
        map.buildings.push(doc);
    }
    const owner = (x, y, z) => { const id = inside(x, y); return id && map.buildings.find(b => b.id === id); };

    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) for (let z = 1; z < s.height; z++) if (key(x, y, z) === 'ladder' && !taken(x, y, z)) {
        let top = z; while (key(x, y, top + 1) === 'ladder') top++;
        for (let i = z; i <= top; i++) use(x, y, i);
        const land = DIR.map(d => ({ d, q: s.surfaces(x + d[0], y + d[1]).find(q => q.z >= top - 1 && q.z <= top + 1) })).find(v => v.q), foot = s.surfaces(x, y)[0]?.z ?? z - 1;
        if (land && land.q.z > z) site.ladders.push({ id: `l${site.ladders.length + 1}`, x: R(x + 0.5 + land.d[0] * 0.36), y: R(y + 0.5 + land.d[1] * 0.36), yaw: Math.round(Math.atan2(land.d[1], land.d[0]) * 180 / Math.PI), h0: hOf(x, y, Math.min(z - 1, foot)), h1: hOf(x + land.d[0], y + land.d[1], land.q.z) });
    }

    const put = (x, y, z, p) => {
        const b = owner(Math.floor(x), Math.floor(y), z), lift = z - 1 - G, n = b ? b.props : map.props, item = { id: `p${n.length + 1}`, ...p, x: R(b ? x - b.x : x), y: R(b ? y - b.y : y) };
        if (b) item.h = R(z - 1 - G + 0.2); else if (lift) item.lift = R(lift);
        for (const k of Object.keys(item)) if (item[k] === undefined || k === 'yaw' && !item[k]) delete item[k];
        n.push(item);
    };
    const deg = yaw => Math.round(-(yaw || 0) * 180 / Math.PI) % 360, tint = t => (t ? `#${t.map(v => Math.round(Math.min(1, v) * 255).toString(16).padStart(2, '0')).join('')}` : undefined);
    const hints = Object.entries(m.visual.hints).filter(([, h]) => h.piece).map(([k, h]) => ({ at: cellOf(k), h })), byCell = new Map(hints.map(v => [v.at.join(), v]));
    let cars = 0;
    for (const { at: [x, y, z], h } of hints) {
        if (taken(x, y, z) || h.piece === 'metro_carriage' || !solid(x, y, z)) continue;
        const cells = h.cells?.map(cellOf), mark = () => (cells || [[x, y, z]]).forEach(c => use(...c));
        if (cells && h.centre) {
            mark(); const [cx, cy] = h.centre, w = Math.max(...cells.map(c => c[0])) - Math.min(...cells.map(c => c[0])) + 1, d = Math.max(...cells.map(c => c[1])) - Math.min(...cells.map(c => c[1])) + 1, yaw = d > w ? 90 : 0;
            if (/car/.test(h.piece)) put(cx, cy, z, { kind: h.wrecked ? 'piece' : cars++ % 3 === 2 ? 'pickup' : 'sedan', yaw, tint: tint(h.tint && h.tint.map(v => 0.45 + v * 0.75)), ...(h.wrecked ? { piece: 'abandoned_car', w: 3.8, d: 1.7, tall: 0.95, mat: 'wreck' } : {}) });
            else if (h.piece === 'container') put(cx, cy, z, { kind: 'container', yaw, tint: tint(h.tint && h.tint.map(v => 0.4 + v * 0.8)) });
            else if (h.piece === 'rooftop_ac') put(cx, cy, z, { kind: 'hvac', yaw: deg(h.yaw) });
            else put(cx, cy, z, { kind: 'piece', piece: h.piece, yaw: deg(h.yaw), w, d, tall: 1.9, mat: key(x, y, z) });
            continue;
        }
        if (h.tree) { mark(); const kind = { tree_round: 'tree', tree_conifer: 'conifer', tree_cypress: 'cypress' }[h.piece] || h.piece; put(x + 0.5, y + 0.5, z, { kind, yaw: deg(h.yaw), scale: h.scale && R(h.scale) }); continue; }
        const above = byCell.get(`${x},${y},${z + 1}`), tall = above && !above.h.cells && /upper|_top|shelf|screen|crown/.test(above.h.piece), size = FAMILY.find(f => f[0].test(h.piece)) || [0, 0.92, 0.92];
        use(x, y, z); if (tall) use(x, y, z + 1);
        put(x + 0.5, y + 0.5, z, { kind: 'piece', ...(tall ? { pieces: [[h.piece, 0, 0, 0], [above.h.piece, 0, 0, 1]] } : { piece: h.piece }), yaw: deg(h.yaw), w: size[1], d: size[2], tall: tall ? 1.9 : /^bed/.test(h.piece) ? 0.6 : 0.95, mat: key(x, y, z) });
    }

    const floors = new Map();
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) if (!inside(x, y)) for (const q of s.surfaces(x, y)) { if (q.z !== G) floors.set(q.z, (floors.get(q.z) || 0) + 1); }
    const bands = [G, ...[...floors].filter(([z, n]) => n >= 12 && Math.abs(z - G) % 3 < 2 && z !== G - 1).map(([z]) => z)].sort((a, b) => a - b), stops = [...new Set(bands)];
    const floorTop = (x, y, z) => DECK_LOOK[key(x, y, z)] && s.surfaces(x, y).some(q => q.z === z) && DIR.some(([dx, dy]) => DECK_LOOK[key(x + dx, y + dy, z)] && s.surfaces(x + dx, y + dy).some(q => q.z === z));
    const wallOk = (x, y, z) => !(z > G && floorTop(x, y, z)) && solid(x, y, z) && !taken(x, y, z) && WALLISH[key(x, y, z)];
    for (const z of stops) {
        const groups = new Map(), up = new Map();
        for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
            if (inside(x, y) && z <= G + 5 || !wallOk(x, y, z + 1) || !wallOk(x, y, z + 2)) continue;
            const rock = [-1, 0, 1].every(j => [-1, 0, 1].every(i => !s.inBounds(x + i, y + j, z) || solid(x + i, y + j, z + 1) && solid(x + i, y + j, z + 2) && WALLISH[key(x + i, y + j, z + 1)] !== 'glass')); if (rock) continue;
            const next = stops.find(v => v > z) ?? Infinity; let h = 2; while (h < 7 && z + h + 1 < next + 0.5 && wallOk(x, y, z + h + 1)) h++;
            up.set(K(x, y), h);
        }
        const kinds = new Map([...up.keys()].map(k => { const [x, y] = cellOf(k), a = key(x, y, z + 1), b = key(x, y, z + 2); return [k, /glass/.test(b) && /glass|car/.test(a) ? 'glass' : WALLISH[a]]; }));
        const { runs: list, lone } = runs(up.keys());
        for (const r of list) for (let i = 0; i < r.cells.length;) {
            const kind = kinds.get(K(...r.cells[i])), h = up.get(K(...r.cells[i])); let j = i; while (j + 1 < r.cells.length && kinds.get(K(...r.cells[j + 1])) === kind && up.get(K(...r.cells[j + 1])) === h) j++;
            const a = r.cells[i], e = r.cells[j], sideRun = c => up.has(K(c[0] + r.dy, c[1] + r.dx)) || up.has(K(c[0] - r.dy, c[1] - r.dx)), s0 = i ? 0.5 : sideRun(a) ? 0 : 0.42, s1 = j < r.cells.length - 1 ? 0.5 : sideRun(e) ? 0 : 0.42;
            const path = [[a[0] + 0.5 - r.dx * s0, a[1] + 0.5 - r.dy * s0], [e[0] + 0.5 + r.dx * s1, e[1] + 0.5 + r.dy * s1]].map(p => p.map(R)), len = Math.hypot(path[1][0] - path[0][0], path[1][1] - path[0][1]);
            if (len > 0.3) site.walls.push({ id: `w${site.walls.length + 1}`, path, level: 0, lift: R(z - G), height: /boards|chainlink/.test(kind) ? 1.95 : h, material: kind, ...(kind === 'glass' ? {} : { thickness: 0.3 }), openings: r.cells.slice(i, j + 1).filter(c => /^door/.test(key(c[0], c[1], z + 1))).map(c => ({ kind: 'door', at: R(Math.hypot(c[0] + 0.5 - path[0][0], c[1] + 0.5 - path[0][1]) / len) })) });
            i = j + 1;
        }
        for (const [x, y] of lone) put(x + 0.5, y + 0.5, z + 1, { kind: 'pillar', tall: up.get(K(x, y)) });
        for (const [k, h] of up) { const [x, y] = cellOf(k); for (let i = 1; i <= h; i++) use(x, y, z + i); }
    }

    const planes = new Map();
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) if (!inside(x, y)) for (const q of s.surfaces(x, y)) { if (q.z < G || q.z === G && !(T.outside === 'dark' && s.surfaces(x, y)[0].z < G - 1) || taken(x, y, q.z)) continue; const mat = key(x, y, q.z); if (!DECK_LOOK[mat]) continue; const k = `${q.z}|${DECK_LOOK[mat]}`; if (!planes.has(k)) planes.set(k, new Set()); planes.get(k).add(K(x, y)); }
    const stairAt = new Set(flights.flatMap(f => f.cells.slice(0, -1).map(c => K(c[0], c[1])))), stairCell = (x, y) => stairAt.has(K(x, y));
    for (const [k, cells] of planes) { const z = +k.split('|')[0], extra = []; for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) if (!inside(x, y) && !cells.has(K(x, y)) && solid(x, y, z) && !stairCell(x, y) && (DECK_LOOK[key(x, y, z)] === k.split('|')[1] && !taken(x, y, z) || solid(x, y, z + 1) || DIR.filter(([dx, dy]) => cells.has(K(x + dx, y + dy))).length > 2) && DIR.some(([dx, dy]) => cells.has(K(x + dx, y + dy)))) extra.push(K(x, y)); extra.forEach(c => cells.add(c)); }
    const lows = [];
    for (const [k, cells] of planes) {
        const [z, look] = k.split('|'), big = islands(cells).filter(g => g.length >= 2);
        for (const g of big) { site.decks.push({ id: `d${site.decks.length + 1}`, shape: 'rects', rects: toRects(g), h: R(+z - G + (g.some(c => { const [x, y] = cellOf(c); return DIR.some(([dx, dy]) => inside(x + dx, y + dy)); }) ? 0.2 : 0.12)), look, rail: false }); g.forEach(c => { const [x, y] = cellOf(c); use(x, y, +z); }); }
    }
    for (let z = 1; z < s.height; z++) {
        const cells = []; for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) if (key(x, y, z) === 'railing' && !taken(x, y, z)) cells.push([x, y]);
        if (!cells.length) continue;
        const near = (x, y) => DIR.some(([dx, dy]) => inside(x + dx, y + dy)) && z > G + 1 ? 0.2 : 0.12, floor = (x, y) => s.inBounds(x, y, z - 1) && solid(x, y, z - 1), rail = (path, h) => site.walls.push({ id: `r${site.walls.length + 1}`, path: path.map(p => p.map(R)), level: 0, lift: R(z - 1 - G + h - 0.12), height: 1.02, material: 'rail', openings: [] }), lone = [];
        for (const [x, y] of cells) if (DIR.every(([dx, dy]) => floor(x + dx, y + dy))) lone.push(K(x, y));
        for (const [dx, dy] of DIR) {
            const set = new Set(cells.filter(([x, y]) => !floor(x + dx, y + dy)).map(c => K(...c))), tx = Math.abs(dy), ty = Math.abs(dx);
            for (const k of set) { const [x, y] = cellOf(k); if (set.has(K(x - tx, y - ty))) continue; let n = 1; while (set.has(K(x + tx * n, y + ty * n))) n++; const ox = x + 0.5 + dx * 0.4 - tx * 0.5, oy = y + 0.5 + dy * 0.4 - ty * 0.5; rail([[ox, oy], [ox + tx * n, oy + ty * n]], near(x, y)); }
        }
        for (const r of runs(lone).runs) { const [a, e] = [r.cells[0], r.cells.at(-1)]; rail([[a[0] + 0.5 - r.dx * 0.5, a[1] + 0.5 - r.dy * 0.5], [e[0] + 0.5 + r.dx * 0.5, e[1] + 0.5 + r.dy * 0.5]], near(...a)); }
        cells.forEach(([x, y]) => use(x, y, z));
    }
    for (const f of flights) if (!f.done) { const [x, y] = f.cells.at(-1), touch = DIR.some(([dx, dy]) => inside(x + dx, y + dy)) ? 0.2 : 0.12; map.steps.push({ id: `s${map.steps.length + 1}`, x: f.x, y: f.y, yaw: f.yaw, h0: R(f.z0 - G + 0.12), h1: R(f.z1 - G + touch), run: f.run, width: f.width }); }

    const stepCells = new Set(flights.flatMap(f => f.cells.map(c => K(c[0], c[1])))), onLevel = new Map();
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) for (let z = 1; z < s.height - 1; z++) {
        if (taken(x, y, z) || !solid(x, y, z) || solid(x, y, z - 1) && !taken(x, y, z - 1) && z - 1 > G) continue;
        const floorBelow = z - 1 === G || taken(x, y, z - 1) || stops.includes(z - 1); if (!floorBelow || z <= G && !stops.includes(z - 1)) continue;
        const mat = key(x, y, z); if (/railing|ladder|stair|leaves|bedrock|glass|emergency|car_|road_mark/.test(mat) || mat in GROUND && !/deck/.test(mat) && z !== G + 1) continue;
        const k = `${z}|${mat}|${!!inside(x, y)}`; if (!onLevel.has(k)) onLevel.set(k, new Set()); onLevel.get(k).add(K(x, y));
    }
    for (const [k, cells] of onLevel) {
        const [zs, mat] = k.split('|'), z = +zs, { runs: list, lone } = runs(cells), free = new Set(cells), kinds = RUNS[mat];
        for (const r of list.sort((a, b) => b.cells.length - a.cells.length)) {
            const row = r.cells.filter(c => free.has(K(...c))); row.forEach(c => free.delete(K(...c)));
            for (let i = 0; i < row.length;) {
                const size = kinds?.[1] && row.length - i >= 3 && row.length - i !== 4 ? 3 : Math.min(2, row.length - i), seg = row.slice(i, i + size), mid = [seg.reduce((n, c) => n + c[0], 0) / size + 0.5, seg.reduce((n, c) => n + c[1], 0) / size + 0.5]; i += size;
                if (kinds && size > 1) put(...mid, z, { kind: size === 3 ? kinds[1] : kinds[0], yaw: r.dy ? 90 : 0 });
                else if (kinds || LONE[mat]) seg.forEach(c => single(c, z, mat, r.dy ? 90 : 0));
                else if (WALLISH[mat]) lows.push({ a: seg[0], b: seg.at(-1), r, z, mat });
            }
        }
        for (const c of [...free].map(cellOf)) if (kinds || LONE[mat]) single(c, z, mat, 0); else if (WALLISH[mat]) lows.push({ a: c, b: c, r: { dx: 1, dy: 0 }, z, mat });
        void lone;
    }
    function single([x, y], z, mat, yaw) { const piece = { jersey: 'jersey', planter: 'planter', hedge: 'hedge', sandbag: 'sandbags', crate: 'crate', dumpster: 'dumpster' }[mat] || LONE[mat]; put(x + 0.5, y + 0.5, z, { kind: 'piece', ...(mat === 'planter' ? { pieces: [['planter', 0, 0, 0], ['planter_plants', 0, 0, 0]] } : { piece }), yaw, w: mat === 'steel_post' ? 0.3 : 0.95, d: mat === 'steel_post' ? 0.3 : mat === 'jersey' ? 0.62 : 0.85, tall: 0.92, mat }); }
    for (const w of lows) { const path = [[w.a[0] + 0.5 - w.r.dx * 0.5, w.a[1] + 0.5 - w.r.dy * 0.5], [w.b[0] + 0.5 + w.r.dx * 0.5, w.b[1] + 0.5 + w.r.dy * 0.5]], b = owner(w.a[0], w.a[1], w.z), to = b || site; if (b) for (const p of path) { p[0] -= b.x; p[1] -= b.y; } to.walls.push({ id: `v${to.walls.length + 1}`, path, level: 0, lift: R(w.z - 1 - G), height: 0.95, material: WALLISH[w.mat] === 'drywall' ? 'plaster' : WALLISH[w.mat], thickness: 0.36, openings: [] }); }

    for (const d of m.visual.decor) {
        if (/escape_rail|metro_track_tie_none/.test(d.kind)) continue;
        if (d.z - 1 > G && inside(Math.round(d.x), Math.round(d.y)) === undefined && d.kind === 'canopy') continue;
        put(d.x + 0.5, d.y + 0.5, d.z, { kind: 'piece', piece: d.kind, yaw: deg(d.yaw), scale: d.scale && R(d.scale), tint: tint(d.tint) });
    }

    const top = new Map(), empty = new Set();
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        if (inside(x, y)) continue; let z = -1; for (let i = G; i >= 1; i--) { const k = key(x, y, i); if (GROUND[k] && !(i < G && solid(x, y, i + 1) && GROUND[key(x, y, i + 1)])) { z = i; break; } }
        const low = s.surfaces(x, y).find(q => q.z <= G && GROUND[key(x, y, q.z)]); if (low) z = low.z;
        if (z < 0) { if (!solid(x, y, G) && !stepCells.has(K(x, y))) empty.add(K(x, y)); continue; }
        const mat = key(x, y, z), k = `${GROUND[mat]}|${z}`; if (!top.has(k)) top.set(k, new Set()); top.get(k).add(K(x, y));
    }
    for (const [k, cells] of [...top].sort((a, b) => b[1].size - a[1].size)) {
        const [surface, z] = k.split('|'), street = surface === 'asphalt' || surface === 'cobble' && family === 'old_quarter', h = R(+z - G + (street ? 0 : surface === 'water' ? -0.5 : 0.12));
        for (const g of islands(cells)) map.ground.push({ id: `${surface}${map.ground.length + 1}`, shape: 'rects', rects: toRects(g), surface, h });
    }
    const tarmac = new Set([...top].filter(([k]) => k === `asphalt|${G}`).flatMap(([, c]) => [...c]));
    for (const [across, along, L, N] of [[1, 0, W, D], [0, 1, D, W]]) {
        const bandAt = i => { const out = []; for (let j = 0; j < N;) { if (!tarmac.has(across ? K(i, j) : K(j, i))) { j++; continue; } let e = j; while (e < N && tarmac.has(across ? K(i, e) : K(e, i))) e++; if (e - j >= 4 && e - j <= 9) out.push(`${j}|${e - j}`); j = e; } return out; };
        const openBands = new Map(); void along;
        for (let i = 0; i <= L; i++) {
            const here = i < L ? bandAt(i) : [];
            for (const [k, from] of [...openBands]) if (!here.includes(k)) { let gap = i; while (gap < Math.min(L, from.last + 12) && !bandAt(gap).includes(k)) gap++; if (i < L && gap < Math.min(L, from.last + 12)) continue; openBands.delete(k); const [j, w] = k.split('|').map(Number), mid = j + w / 2, end = from.last + 1; if (end - from.start >= 9) map.roads.push({ id: `road${map.roads.length + 1}`, path: across ? [[from.start, mid], [end, mid]] : [[mid, from.start], [mid, end]], width: w, walk: 0, curve: false }); }
            for (const k of here) { const o = openBands.get(k); if (o) o.last = i; else openBands.set(k, { start: i, last: i }); }
        }
    }
    for (const g of islands(empty)) { const rects = toRects(g); if (T.outside !== 'streets') { map.voids.push({ id: `v${map.voids.length + 1}`, shape: 'rects', rects }); continue; } rects.filter(r => r[2] >= 2 && r[3] >= 2).forEach((r, i) => map.buildings.push({ id: `block${map.buildings.length}`, name: 'City block', solid: true, x: r[0], y: r[1], h: 0.12, skin: ['brick', 'downtown', 'civic'][(r[0] * 7 + r[1] * 3 + i) % 3], material: 'concrete', levels: [{ height: 2.8 + ((r[0] * 5 + r[1] * 11) % 4) * 0.3 }], blocks: [{ id: 'a', shape: 'box', x: 0, y: 0, w: r[2], d: r[3] }], roof: { kind: 'flat', parapet: 0.5 } })); map.voids.push({ id: `v${map.voids.length + 1}`, shape: 'rects', rects }); }

    map.spawns = { player: m.spawns.player.map(p => [p.x + 0.5, p.y + 0.5, hOf(p.x, p.y, p.z)]), enemy: m.spawns.enemy.map(e => ({ type: e.type, group: e.group, facing: e.facing, x: e.pos.x + 0.5, y: e.pos.y + 0.5, h: hOf(e.pos.x, e.pos.y, e.pos.z) })) };
    const o = structuredClone(m.objective); if (o.zone) { o.zone.h = R(o.zone.z - G + 0.15); delete o.zone.z; } if (o.item) { o.item.h = hOf(o.item.x, o.item.y, o.item.z); delete o.item.z; } map.objective = o;
    if (site.walls.length || site.decks.length || site.ladders.length) map.buildings.push(site);
    if (T.outside === 'streets' || T.outside === 'hills') platforms(map, { free: (x, y) => s.surfaces(x, y).some(q => q.z === G && q.headroom >= 2), W, D, top, inside, empty, keep: [...solidDoors, ...map.spawns.player.map(p => [Math.floor(p[0]), Math.floor(p[1])]), ...[...stepCells].map(cellOf)], walls: site, G });
    for (const b of map.buildings) if (b.blocks.length && !b.solid) againstWalls(b);
    return repair(map);
}

const HIGH = 2.4;
function platforms(map, { free, W, D, top, inside, empty, keep, walls, G }) {
    const streets = new Set(), ground = new Map(); for (const [k, cells] of top) for (const c of cells) { ground.set(c, k); if (/^(asphalt|cobble|water)/.test(k)) streets.add(c); }
    const blocked = new Set(keep.flatMap(([x, y]) => [-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => K(x + i, y + j)))));
    for (const w of walls.walls) { const [a, b] = w.path, n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2) + 1; for (let i = 0; i <= n; i++) blocked.add(K(Math.floor(a[0] + (b[0] - a[0]) * i / n), Math.floor(a[1] + (b[1] - a[1]) * i / n))); }
    for (const d of walls.decks) for (const [x, y, w, h] of d.rects) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) blocked.add(K(i, j));
    const near = (x, y, r, test) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (test(K(x + i, y + j))) return true; return false; }, zone = map.objective.zone;
    const ok = (x, y) => { const k = K(x, y); return ground.get(k)?.endsWith(`|${G}`) && !streets.has(k) && !blocked.has(k) && !near(x, y, 1, q => streets.has(q) || inside(...cellOf(q))) && !(zone && x >= zone.x0 - 1 && x <= zone.x1 + 1 && y >= zone.y0 - 1 && y <= zone.y1 + 1); };
    for (let n = 0, turn = 0; n < 2 && turn < 24; turn++) {
        const size = [[13, 9], [9, 8], [8, 6], [6, 8], [6, 6], [7, 5], [5, 7]][Math.floor(turn / 3) % 7], r = largest(ok, W, D, 5, 5, ...size); if (!r || r.w * r.d < 30) continue;
        const spare = turn % 3 === 2 ? 0 : 1; void spare; for (let j = -2; j < r.d + 2; j++) for (let i = -2; i < r.w + 2; i++) blocked.add(K(r.x + i, r.y + j));
        const open = (x, y) => free(x, y) && ground.has(K(x, y)) && !inside(x, y) && !empty.has(K(x, y)), sides = [
            { yaw: -90, at: i => [r.x + i, r.y + r.d], foot: i => [r.x + i - 0.5, r.y + r.d], len: r.w, depth: r.d }, { yaw: 90, at: i => [r.x + i, r.y - 1], foot: i => [r.x + i - 0.5, r.y - 1], len: r.w, depth: r.d },
            { yaw: 180, at: i => [r.x + r.w, r.y + i], foot: i => [r.x + r.w, r.y + i - 0.5], len: r.d, depth: r.w }, { yaw: 0, at: i => [r.x, r.y + i], foot: i => [r.x - 1, r.y + i - 0.5], len: r.d, depth: r.w }
        ].map(q => ({ ...q, spots: Array.from({ length: q.len - 1 }, (_, i) => i + 1).filter(i => [0, 1].every(t => [0, 1].every(u => open(...(q.yaw === -90 ? [r.x + i - 1 + t, r.y + r.d + u] : q.yaw === 90 ? [r.x + i - 1 + t, r.y - 1 - u] : q.yaw === 180 ? [r.x + r.w + u, r.y + i - 1 + t] : [r.x - 1 - u, r.y + i - 1 + t]))))) })).filter(q => q.spots.length && q.depth >= 5);
        if (!sides.length) { blocked.add(K(r.x + (r.w >> 1), r.y + (r.d >> 1))); continue; }
        n++; for (let j = -2; j < r.d + 2; j++) for (let i = -2; i < r.w + 2; i++) blocked.add(K(r.x + i, r.y + j));
        const surface = ground.get(K(r.x, r.y)).split('|')[0], id = `high${n}`; map.ground.push({ id, shape: 'box', x: r.x, y: r.y, w: r.w, d: r.d, surface: surface === 'concrete' ? 'paving' : surface, h: HIGH, rail: true });
        const clear = [], way = (q, i) => { const p = q.yaw === -90 ? [r.x + i, r.y + r.d] : q.yaw === 90 ? [r.x + i, r.y] : q.yaw === 180 ? [r.x + r.w, r.y + i] : [r.x, r.y + i], a = q.yaw * Math.PI / 180; map.steps.push({ id: `${id}s${clear.length + 1}`, x: p[0], y: p[1], yaw: q.yaw, h0: 0.12, h1: HIGH, width: 2 }); clear.push([p[0] + Math.cos(a) * 1.7, p[1] + Math.sin(a) * 1.7, Math.abs(Math.cos(a)) * 3 + 1.3, Math.abs(Math.sin(a)) * 3 + 1.3]); };
        const [first, ...rest] = sides.sort((a, b) => b.spots.length - a.spots.length), second = rest.find(q => (q.yaw - first.yaw) % 180 || q.depth >= 8); way(first, first.spots[Math.floor(first.spots.length / 3)]); if (second) way(second, second.spots[Math.floor(second.spots.length * 0.66)]);
        map.props = map.props.filter(p => !clear.some(([x, y, a, b]) => Math.abs(p.x - x) < a && Math.abs(p.y - y) < b) && !(p.x > r.x - 0.6 && p.x < r.x + r.w + 0.6 && p.y > r.y - 0.6 && p.y < r.y + r.d + 0.6 && Math.min(Math.abs(p.x - r.x), Math.abs(p.x - r.x - r.w), Math.abs(p.y - r.y), Math.abs(p.y - r.y - r.d)) < 0.75));
    }
}

export const checked = new WeakMap();
function repair(map) {
    for (let pass = 0; pass < 4; pass++) {
        const { notes, mission } = reviewMap(map); let changed = false;
        for (const n of notes) {
            const bits = n.ref.split('/'), b = map.buildings.find(q => q.id === bits[1]);
            if (bits[2] === 'openings') { b.openings = b.openings.filter(o => o.id !== bits[3]); changed = true; }
            if (bits[2] === 'levels' && n.level === 'error') { const l = +bits[3], w = (b.walls || []).filter(q => (q.level || 0) === l); if (pass < 2) for (const q of w) { if (!q.openings.length && Math.hypot(q.path[1][0] - q.path[0][0], q.path[1][1] - q.path[0][1]) > 2.6) { q.openings.push({ kind: 'arch', at: 0.5 }); changed = true; } } else if (w.length) { b.walls = b.walls.filter(q => (q.level || 0) !== l); changed = true; } }
            if (/^steps\/high/.test(n.ref) && n.level === 'error') { const own = bits[1].split('s')[0]; map.steps = map.steps.filter(q => q.id !== bits[1]); if (!map.steps.some(q => q.id.startsWith(`${own}s`))) map.ground = map.ground.filter(g => g.id !== own); changed = true; }
            if (bits[2] === 'ladders' && /top/.test(n.text)) { const l = b.ladders.find(q => q.id === bits[3]), a = (l.yaw || 0) * Math.PI / 180, at = [l.x + Math.cos(a) * 0.64, l.y + Math.sin(a) * 0.64], near = b.props.filter(p => p.h > l.h1 - 0.5 && Math.hypot(p.x - at[0], p.y - at[1]) < 2.3); if (pass > 1) { b.ladders = b.ladders.filter(q => q !== l); changed = true; } else { b.props = b.props.filter(p => !near.includes(p)); changed = true; } }
            if (bits[2] === 'walls') { const q = b.walls.find(v => v.id === bits[3]); if (q?.openings.length > 1) { q.openings.pop(); changed = true; } }
        }
        if (!changed) { checked.set(map, mission); break; }
    }
    return map;
}
