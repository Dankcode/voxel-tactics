import { createRng, hashString } from '../util/Rng.js';
import { PLOT_FAMILIES } from '../mapgen/PlotCatalogue.js';
import * as K from './BuildingKit.js';
import { PROPS, OPENINGS } from './Catalogue.js';
import { emptyMap } from './Edit.js';
import { levelArea, levelHeights, openingAnchor } from './Compile.js';
import { reviewMap } from './Mission.js';
import * as G from './Geometry.js';
import { ROOM_SETS } from './RoomSets.js';
import { EXTERIORS, ROOM_THEMES, surfaceLook } from './Surfaces.js';

const R = v => Math.round(v * 100) / 100, ROAD = 5.6, WALK = 2;

export const APART = 7;
class Site {
    constructor(family, seed, turn, { info = PLOT_FAMILIES[family], ...o }) {
        this.rng = createRng(hashString(`site:${family}:${seed}:${turn}`)); this.seed = seed; this.turn = turn;
        this.map = emptyMap({ id: `site-${family}`, name: info.name, theme: info.theme, text: info.text, plot: PLOT_FAMILIES[family] ? family : 'downtown', skin: 'downtown', outside: 'streets', voids: [], spawns: { player: [], enemy: [], squads: 4 }, ...o });
        this.W = this.map.width; this.D = this.map.depth; this.map.lighting = !info.fixed && this.map.outside !== 'dark' && this.chance(0.7) ? this.pick(['day', 'day', 'overcast', 'dawn']) : this.pick(info.times); this.pairs = 0; this.guards = 0; this.shown = {}; this.toned = {}; this.map.foliage ||= this.pick(['summer', 'summer', 'dark', 'autumn', 'autumn', 'red']); this.faces = {};
        this.c = { rng: this.rng, pick: l => this.pick(l), chance: p => this.chance(p), span: (a, b) => this.span(a, b) };
    }
    pick(l) { return l[Math.floor(this.rng.next() * l.length)]; }
    chance(p) { return this.rng.next() < p; }
    span(a, b) { return a + (b - a) * this.rng.next(); }
    shuffle(l) { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rng.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

    scene(set) { const all = Object.keys(ROOM_SETS[set].scenes), n = this.shown[set] ??= Math.floor(this.rng.next() * all.length); this.shown[set]++; return all[n % all.length]; }
    theme(style) { const all = Object.keys(ROOM_THEMES[style]); const n = this.toned[style] ??= Math.floor(this.rng.next() * all.length); this.toned[style]++; return all[n % all.length]; }
    put(b, x, y, face = 's', o = {}) {
        const [w, d] = b.size || [b.w, b.d], doc = K.plain(b), n = this.map.buildings.length + 1;
        Object.assign(doc, { id: o.id || `b${n}`, ...(o.name ? { name: o.name } : {}), h: o.h ?? doc.h }, { s: { x, y, rot: 0 }, n: { x: x + w, y: y + d, rot: 180 }, w: { x: x + d, y, rot: 90 }, e: { x, y: y + w, rot: 270 } }[face]);
        if (o.h != null && o.h !== b.h) for (const l of [...doc.ladders, ...doc.stairs, ...doc.props, ...doc.decks]) for (const k of ['h', 'h0', 'h1']) if (l[k] != null) l[k] = R(l[k] + o.h - b.h);
        this.dressed?.(doc);
        for (const r of doc.rooms || []) if (r.set) { r.scene ??= this.scene(r.set); r.theme ??= this.theme(ROOM_SETS[r.set].style); }
        const front = typeof doc.skin === 'string' && EXTERIORS[doc.skin]; if (front) { const n = this.faces[doc.skin] ??= Math.floor(this.rng.next() * front.length), [wall, roof] = front[this.faces[doc.skin]++ % front.length]; void n; doc.skin = { extends: doc.skin, looks: { wall: surfaceLook(wall), [doc.roof?.kind === 'gable' ? 'pitched' : 'roof']: surfaceLook(roof) } }; }
        this.map.buildings.push(doc); const flat = face === 's' || face === 'n';
        return { doc, use: b.use, x, y, w: flat ? w : d, d: flat ? d : w, face, at: (u, v) => G.place([[u, v]], doc)[0].map(R) };
    }
    rename(q, id) { const other = this.map.buildings.find(b => b.id === id); if (other) other.id = `${q.doc.id}x`; q.doc.id = id; return this; }
    prop(kind, x, y, yaw = 0, extra = {}) { this.map.props.push({ id: `p${this.map.props.length + 1}`, kind, x: R(x), y: R(y), ...(yaw ? { yaw } : {}), ...extra }); return this; }
    pair(list) { const pair = ++this.pairs; for (const [kind, x, y, yaw, extra] of list) this.prop(kind, x, y, yaw, { ...extra, pair }); return this; }
    ground(spec) { this.map.ground.push({ id: `g${this.map.ground.length + 1}`, shape: 'box', ...spec }); return this; }
    steps(spec) { this.map.steps.push({ id: `s${this.map.steps.length + 1}`, h0: 0.12, width: 2, ...spec }); return this; }
    road(path, o = {}) { this.map.roads.push({ id: `r${this.map.roads.length + 1}`, path, width: ROAD, walk: WALK, ...o }); return this; }
    objective(kind, text, o = {}) { this.map.objective = { kind, text, ...o }; return this; }
    start(x, y) { this.map.spawns.player = [[x, y]]; return this; }
    guard(x, y, h, ...types) { for (const type of types) this.map.spawns.enemy.push({ type, x, y, h, group: this.guards }); this.guards++; return this; }
    structure(o) { const id = `site${this.map.buildings.filter(b => b.structure).length + 1}`; const b = { id, name: 'Site', structure: true, h: 0.12, levels: [{ height: 3.2 }, { height: 3.2 }], blocks: [], walls: [], decks: [], ladders: [], stairs: [], props: [], gaps: [], ...o }; this.map.buildings.push(b); return b; }

    row(kind, x0, x1, y, n, yaw = 0, extra) { return this.pair(Array.from({ length: n }, (_, i) => [kind, n > 1 ? x0 + (x1 - x0) * i / (n - 1) : (x0 + x1) / 2, y, yaw, extra])); }
    column(kind, x, y0, y1, n, yaw = 90, extra) { return this.pair(Array.from({ length: n }, (_, i) => [kind, x, n > 1 ? y0 + (y1 - y0) * i / (n - 1) : (y0 + y1) / 2, yaw, extra])); }
    garden(x, y, w, d, { tree = 'tree', centre = null, edge = 'hedge' } = {}) {
        const cx = x + w / 2, cy = y + d / 2; if (centre) this.prop(centre, cx, cy);
        this.pair([[tree, x + 1.5, y + 1.5], [tree, x + w - 1.5, y + 1.5], [tree, x + 1.5, y + d - 1.5], [tree, x + w - 1.5, y + d - 1.5]]);
        if (w > 9) this.pair([[edge, cx - 3.4, y + 0.6], [edge, cx + 3.4, y + 0.6]]).pair([[edge, cx - 3.4, y + d - 0.6], [edge, cx + 3.4, y + d - 0.6]]);
        if (d > 7) this.pair([[edge, x + 0.6, cy, 90], [edge, x + w - 0.6, cy, 90]]);
        if (w > 8) this.pair([['bench', cx - 3, cy, 90], ['bench', cx + 3, cy, -90]]);
        return this;
    }
    parking(x, y, w, d, { lawn = false } = {}) {
        this.ground({ x, y, w, d, surface: 'asphalt', h: lawn ? 0.05 : 0.05 }); const n = Math.floor((w - 0.6) / 2.8);
for (const side of d >= 9.5 ? [0, 1] : [0]) for (let i = 0; i < n; i++) if ((i + this.seed + side) % 3 !== 2) this.prop(i % 4 === 1 ? 'pickup' : 'sedan', x + 1.7 + i * 2.8, side ? y + d - 2.75 : y + 2.75, side ? -90 : 90, { tint: this.pick(['#b9c4cc', '#8f3f36', '#3f5a78', '#d8d5cb', '#4c5a48']) });
        this.row('streetlight', x + 0.4, x + w - 0.4, y + d - 0.3, 2, 180); return this;
    }
    lanes(x, y, w, d, n = 2) {
        const tint = ['#a5533f', '#3f6b86', '#b58b3c', '#5e7a5b']; let k = 0;
        for (let i = 0; i < n; i++) { const cy = y + (n > 1 ? i * (d - 2) / (n - 1) : (d - 2) / 2) + 1, m = Math.floor((w + 1.6) / 6.6); for (let j = 0; j < m; j++) this.prop('container', x + 2.5 + j * (w - 5) / Math.max(1, m - 1), cy, 0, { tint: tint[k++ % 4] }); }
        return this;
    }
    plaza(cx, cy) { this.prop('fountain', cx, cy).pair([['bench', cx - 3.4, cy, 90], ['bench', cx + 3.4, cy, -90], ['bench', cx, cy - 3.4, 0], ['bench', cx, cy + 3.4, 180]]).pair([['planter', cx - 4.4, cy - 3.4], ['planter', cx + 4.4, cy - 3.4], ['planter', cx - 4.4, cy + 3.4], ['planter', cx + 4.4, cy + 3.4]]); return this; }

    story(kind, x, y, r = ROAD / 2) {
        if (kind === 'roadblock') this.pair([['barrier_long', x, y - r + 1.7, 90], ['barrier_long', x + 2.6, y + r - 1.7, 90]]).prop('pickup', x + 6, y - 0.6, 28).prop('sandbags', x + 3.4, y - r + 0.9).prop('cordon', x - 1.2, y - 0.6, 90).prop('cordon', x - 1.2, y + 0.6, 90).prop('work_light', x + 4.4, y + r - 0.6, 200);
        if (kind === 'crash') this.prop('bus', x + 1.6, y - 0.4, 11).prop('sedan', x - 6.6, y + 0.8, -38, { tint: '#8f3f36' }).prop('debris', x - 2.4, y + 1.5).prop('debris', x - 3, y - 1.2, 70).prop('barrel', x + 8.2, y + 1.9).prop('papers', x + 3, y + 2);
        if (kind === 'wreck') this.prop('wreck', x, y - 0.8, 14).prop('rubble', x + 3.6, y + 0.9, 20).prop('rubble', x - 3.6, y + 1, 160).prop('cracks', x + 1.4, y + 1.6).prop('cracks', x - 1.2, y - 2.2, 40).prop('debris', x + 2.2, y - 1.6);
        if (kind === 'rift') this.prop('crystal', x, y, 20, { scale: 1.3 }).pair([['crystal', x - 3.2, y + 1.4, 80, { scale: 0.8 }], ['crystal', x + 3.2, y - 1.4, 200, { scale: 0.8 }]]).prop('rubble', x + 3, y + 1.6, 30).prop('rubble', x - 3, y - 1.6, 210).prop('cracks', x + 1.3, y + 1).prop('cracks', x - 1.4, y - 0.9, 90);
        if (kind === 'supply') this.prop('truck', x, y - 1.1, 0).pair([['crates', x - 4.8, y - 0.4, 90], ['crates', x - 4.8, y + 2, 90]]).prop('sandbags', x + 4.6, y + 0.9, 90).prop('barrel', x - 2.4, y + 1.6).prop('work_light', x + 3, y + 2, 180);
        return this;
    }
    street(y, { from = 0, to = this.W, stories = ['roadblock', 'crash', 'wreck'], at = [0.5], cars = true, green = 'tree' } = {}) {
        const L = to - from, half = ROAD / 2, picks = this.shuffle(stories); at.forEach((t, i) => this.story(picks[i % picks.length], from + L * t, y));
        const slots = Math.floor((L - 8) / 7.5), step = (L - 8) / Math.max(1, slots);
        if (cars) for (let i = 0; i <= slots; i++) if (this.chance(0.55)) { const top = i % 2 === 0; this.prop(['sedan', 'pickup', 'sedan', 'truck'][(i + this.seed) % 4], from + 5 + i * step, y + (top ? -1 : 1) * (half - 1.4), top ? 180 : 0, { tint: this.pick(['#b9c4cc', '#8f3f36', '#3f5a78', '#d8d5cb', '#4c5a48']) }); }
        for (let i = 0; i < Math.floor(L / 9); i++) { const x = from + 4.5 + i * 9; this.pair([['streetlight', x, y - half - 0.4, 0], ['streetlight', x, y + half + 0.4, 180]]).pair([[i % 2 ? green : 'planter', x + 4.5, y - half - 0.75], [i % 2 ? green : 'planter', x + 4.5, y + half + 0.75]]); }
        return this;
    }
    frontage(list) {
        for (const q of list) {
            const at = (u, v) => q.at(u, v), local = G.rotatePt([1, 0], q.doc.rot * G.DEG), yaw = Math.abs(local[1]) > 0.5 ? 90 : 0;
            const depth = q.doc.rot % 180 ? q.w : q.d;
            for (const o of q.doc.openings.filter(v => !(v.level > 0) && /double_door|glass_door/.test(v.kind))) { const [u, v] = openingAnchor({ x: 0, y: 0 }, q.doc.blocks.find(b => b.id === o.block), o); if (v < depth - 3) continue; const p = [at(u - 2.7, v + 0.75), at(u + 2.7, v + 0.75)]; this.pair(p.map(([x, y]) => ['planter', x, y, yaw])); }
const [bx, by] = at((q.doc.rot % 180 ? q.d : q.w) * this.pick([0.15, 0.85]), -0.85); this.prop('dumpster', bx, by, yaw);
        }
        return this;
    }
    line(makers, x0, x1, y, face, { gap = 8, back = 2 } = {}) {
        const side = new Map(), wide = b => { if (!side.has(b)) { const xs = (b.stairs || []).filter(t => t.kind !== 'spiral' && !((t.level || 0) > 0)).flatMap(t => { const a = (t.yaw || 0) * G.DEG, run = t.run || ((t.h1 ?? 3.4) - (t.h0 ?? 0.2)) / 0.8; return [t.x - Math.cos(a) * 1.4, t.x + Math.cos(a) * (run + 0.4)]; }), l = Math.ceil(Math.max(0, -Math.min(0, ...xs))), r = Math.ceil(Math.max(0, Math.max(0, ...xs) - b.size[0])); side.set(b, face === 'n' ? [r, l] : [l, r]); } const [l, r] = side.get(b); return b.size[0] + l + r; };
        const built = []; let used = 0; for (const m of makers) { const b = m(this.c), need = used + wide(b) + (built.length ? APART : 0); if (need <= x1 - x0) { built.push(b); used = need; } }
        const total = built.reduce((n, b) => n + wide(b), 0), free = x1 - x0 - total, g = built.length > 1 ? Math.max(APART, Math.min(gap + 2, free / (built.length - 1))) : 0, out = [], first = this.chance(0.5) ? 0 : 1; let x = Math.round(x0 + Math.max(0, free - g * (built.length - 1)) * this.span(0.2, 0.8));
        built.forEach((b, i) => {
            const room = face === 's' ? y - b.size[1] - 1 : this.D - 1 - y - b.size[1], set = i % 2 === first ? Math.max(0, Math.min(back, Math.floor(room))) : 0;
            out.push(this.put(b, x + side.get(b)[0], face === 's' ? y - b.size[1] - set : y + set, face)); x = Math.floor(x + wide(b) + g);
        });
        return out;
    }
    yards(list, kinds, x0 = 1, x1 = this.W - 1) {
        const sorted = [...list].sort((a, b) => a.x - b.x), south = sorted[0]?.face === 'n', y0 = Math.min(...sorted.map(q => q.y)), y1 = Math.max(...sorted.map(q => q.y + q.d)), cy = (y0 + y1) / 2, picks = this.shuffle(kinds); let n = 0;
        const ends = [[x0, sorted[0]?.x], ...sorted.slice(1).map((q, i) => [sorted[i].x + sorted[i].w, q.x]), [sorted.at(-1)?.x + sorted.at(-1)?.w, x1]];
        for (const [a, b] of ends) if (b - a >= APART - 0.5) this.yard(picks[n++ % picks.length], (a + b) / 2, cy + (south ? -1 : 1), b - a, south ? -1 : 1);
        return this;
    }
    yard(kind, x, y, w, f = 1) {
        const q = (k, dx, dy, yaw = 0, o) => this.prop(k, x + dx, y + dy * f, f < 0 ? yaw + 180 : yaw, o), wide = Math.min(w / 2 - 1.6, 4);
        if (kind === 'unload') q('truck', -0.6, -0.6, 90).ground({ x: R(x - 2.4), y: R(y - 4), w: 4.8, d: 8, surface: 'asphalt', h: 0.05 }) && q('crates', wide, 1.6, 90) && q('pallets', wide - 0.2, -1.4) && q('barrel', -wide, 3.2) && q('forklift', -wide + 0.2, -0.4, 15) && q('work_light', 1, 4, 180);
        if (kind === 'camp') q('sandbags', -1, 3.2) && q('sandbags', 1.6, 1.8, 90) && q('crates', -wide, 0) && q('barrel', 0, 0) && q('work_light', -2, 1.8, 150) && q('bench', 0.2, -2) && q('papers', 0.6, 1);
        if (kind === 'dig') q('spool', -wide + 0.4, -1.6) && q('barrier', 0, 3.2) && q('barrier', wide - 0.4, 1, 90) && q('rubble', -0.4, 0, 20) && q('cracks', 1, -1) && q('cracks', -1.6, 1.4, 70) && q('work_light', 2, -2.2, 210);
        if (kind === 'oak') q('tree_oak', 0, -0.6) && q('bench', -1.8, 1.4) && q('boulder', wide - 0.4, -2.4) && q('shrub', -2.4, -2) && q('shrub', 1.6, 2.6) && q('park_lamp', wide - 0.6, 2);
        if (kind === 'picnic') q('piece', 0.6, 0.4, 0, { piece: 'patio_set', w: 1.2, d: 1.5, tall: 0.8, mat: 'desk' }) && q('tree', -wide + 0.4, -2.6) && q('bench', -1.8, 2.4) && q('crates', wide - 0.6, -1.6, 90) && q('papers', 1.2, 2);
        if (kind === 'crashed') q('pickup', 0, 0.6, 62) && q('debris', 1.6, 2.4) && q('rubble', -1.4, -2.6, 30) && q('cracks', 0.8, 2.8) && q('cordon', -1.2, 4) && q('barrel', wide - 0.4, -2);
        if (kind === 'market') q('stall', -1.6, 1.6) && q('stall', 1.4, 0.4, 90) && q('crates', -wide + 0.6, -1.6, 90) && q('barrel', 1.8, -2.4) && q('papers', 0, 2.8);
        if (kind === 'fuel') q('pump', -1, 1) && q('pump', 1.6, 1) && q('barrier', 0.4, -2.4) && q('barrel', wide - 0.4, -1.6) && q('sedan', 0.2, 3.4, 0, { tint: '#8f3f36' });
        return this;
    }
    bridges(list, chance = 0.75) {
        for (let i = 0; i + 1 < list.length; i++) {
            const a = list[i], b = list[i + 1], ha = levelHeights(a.doc), hb = levelHeights(b.doc), gap = b.x - (a.x + a.w); if (gap > 10 || gap < 2 || !this.chance(chance)) continue;
            const floors = ha.slice(1).filter(h => hb.slice(1).some(q => Math.abs(q - h) < 0.05)).reverse(), top = Math.max(a.y, b.y) + 2, low = Math.min(a.y + a.d, b.y + b.d) - 2, solid = (q, x, y, h) => { const F = levelHeights(q.doc), l = F.findIndex(v => Math.abs(v - h) < 0.05); return G.pointInArea(levelArea(q.doc, l - 1), x, y) && !G.pointInArea(l < F.length - 1 ? levelArea(q.doc, l) : [], x, y); };
            let done = false;
            for (const h of floors) for (let y = Math.ceil(top) + 0.5; y < low && !done; y++) {
                const ok = [-1, 0, 1].every(j => solid(a, a.x + a.w - 0.4, y + j * 0.9, h) && solid(a, a.x + a.w - 1.8, y + j * 0.9, h) && solid(b, b.x + 0.4, y + j * 0.9, h) && solid(b, b.x + 1.8, y + j * 0.9, h)); if (!ok) continue;
                const clear = (q, x) => { const back = p => G.place([[p[0] - q.doc.x, p[1] - q.doc.y]], { rot: -q.doc.rot })[0], l = back([x, y]); q.doc.ladders = q.doc.ladders.filter(v => G.dist([v.x, v.y], l) > 2.2 || Math.abs(v.h1 - h) > 0.5); q.doc.props = q.doc.props.filter(p => !(Math.abs((p.h ?? levelHeights(q.doc)[p.level || 0]) - h) < 0.5 && G.dist([p.x, p.y], l) < 2.4)); (q.doc.gaps ||= []).push({ x: R(l[0]), y: R(l[1]), h }); return back; };
                const back = clear(a, a.x + a.w - 0.1); clear(b, b.x + 0.1); const far = back([b.x + 0.1, y]); a.doc.gaps.push({ x: R(far[0]), y: R(far[1]), h });
                const s = this.structure({ gaps: [{ x: a.x + a.w, y, h }, { x: b.x, y, h }] }); s.decks.push({ id: 'k1', shape: 'box', x: a.x + a.w - 0.1, y: y - 1, w: gap + 0.2, d: 2, h, look: 'slab' }); done = true; this.linked = (this.linked || 0) + 1;
            }
        }
        return this;
    }
}

const boxOf = (p, grow = 0) => {
    const def = p.kind === 'piece' ? { size: [p.w || 0, p.d || 0] } : PROPS[p.kind], k = p.scale || 1, a = (p.yaw || 0) * G.DEG, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), [w, d] = def.size.map(v => v * k);
    const x = (w * c + d * s) / 2 + grow, y = (w * s + d * c) / 2 + grow; return [p.x - x, p.y - y, p.x + x, p.y + y];
};
const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
function tidy(map, keepOut) {
    const no = [...keepOut], kept = [], bad = new Set(), low = map.ground.filter(g => g.rail && g.h > 1).map(g => [g.x, g.y, g.x + g.w, g.y + g.d]);
    const areas = map.buildings.filter(b => b.blocks.length).map(b => ({ b, a: levelArea(b, 0), h: b.h }));
    for (const s of map.steps) { const a = s.yaw * G.DEG, run = s.run || (s.h1 - s.h0) / 0.8, p = [[-1.6, 1], [run + 1.6, -1]].map(([k, m]) => [s.x + Math.cos(a) * k - Math.sin(a) * (s.width / 2 + 0.1) * m, s.y + Math.sin(a) * k + Math.cos(a) * (s.width / 2 + 0.1) * m]); no.push([Math.min(p[0][0], p[1][0]), Math.min(p[0][1], p[1][1]), Math.max(p[0][0], p[1][0]), Math.max(p[0][1], p[1][1])]); }
    for (const b of map.buildings) {
        for (const o of b.openings || []) if (!(o.level > 0) && /door|roller|arch/.test(o.kind)) { const k = b.blocks.find(q => q.id === o.block), p = openingAnchor(b, k, o), r = (o.w || OPENINGS[o.kind].w) / 2 + 0.2; no.push([p[0] - r, p[1] - r - 0.5, p[0] + r, p[1] + r + 0.5]); }
        for (const l of b.ladders || []) { const p = G.place([[l.x, l.y]], b)[0]; if (l.h0 < b.h + 0.5) no.push([p[0] - 1.1, p[1] - 1.1, p[0] + 1.1, p[1] + 1.1]); }
        for (const s of b.stairs || []) if (s.h0 != null && s.h0 < 0.5) { const run = s.run || (s.h1 - s.h0) / 0.8, w = (s.width || 1.4) / 2, ring = G.place(G.place([[-1.5, -w], [run, -w], [run, w], [-1.5, w]], { x: s.x, y: s.y, rot: s.yaw }), b); no.push([Math.min(...ring.map(p => p[0])), Math.min(...ring.map(p => p[1])), Math.max(...ring.map(p => p[0])), Math.max(...ring.map(p => p[1]))]); }
    }
    const inside = (a, x, y) => a.some(({ a: area }) => G.pointInArea(area, x, y));
    const blocked = p => {
        const def = p.kind === 'piece' ? { mat: 1 } : PROPS[p.kind], q = boxOf(p, def.mat ? 0.12 : 0.02), flat = !def.mat, [x0, y0, x1, y1] = q, pts = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [(x0 + x1) / 2, y0], [(x0 + x1) / 2, y1], [x0, (y0 + y1) / 2], [x1, (y0 + y1) / 2], [p.x, p.y]];
        const out = x0 < 0.2 || y0 < 0.2 || x1 > map.width - 0.2 || y1 > map.depth - 0.2, wall = !p.indoor && pts.some(([x, y]) => inside(areas, x, y)), edge = low.some(b => hit(q, b) && !(x0 >= b[0] + 0.4 && y0 >= b[1] + 0.4 && x1 <= b[2] - 0.4 && y1 <= b[3] - 0.4));
        const pit = map.voids.length && pts.some(([x, y]) => map.voids.some(v => G.pointInArea(G.shapeArea(v), x, y))), dip = map.ground.filter(g => g.h < -0.5).some(g => hit(q, [g.x - 0.4, g.y - 0.4, g.x + g.w + 0.4, g.y + g.d + 0.4]) && !(x0 > g.x + 0.3 && y0 > g.y + 0.3 && x1 < g.x + g.w - 0.3 && y1 < g.y + g.d - 0.3));
        return out || wall || edge || pit || dip || !flat && (no.some(b => hit(q, b)) || kept.some(k => hit(boxOf(k, 0.05), q)));
    };
    const roads = (map.roads || []).map(r => { const xs = r.path.map(p => p[0]), ys = r.path.map(p => p[1]), k = r.width / 2 + 0.3; return [Math.min(...xs) - k, Math.min(...ys) - k, Math.max(...xs) + k, Math.max(...ys) + k]; });
    const shift = p => {
        for (const k of [1, 0.82, 0.66, 0.5]) for (let r = 0; r <= 10; r += 1) for (let i = 0; i < (r ? 12 : 1); i++) {
            const a = i / 12 * Math.PI * 2, q = { ...p, x: R(p.x + Math.cos(a) * r), y: R(p.y + Math.sin(a) * r), scale: R((p.scale || 1) * k) }, box = boxOf(q, 0.3);
            if (blocked(q) || r && (map.roads || []).length < 3 && roads.some(b => hit(box, b))) continue; Object.assign(p, q); return true;
        }
        return false;
    };
    for (const p of [...map.props].sort((a, b) => (b.main ? 1 : 0) - (a.main ? 1 : 0))) {
        if (blocked(p) && !(p.main && shift(p))) { if (p.pair) bad.add(p.pair); continue; }
        if (p.kind === 'piece' || PROPS[p.kind].mat) kept.push(p); p.ok = true;
    }
    map.props = map.props.filter(p => p.ok && !bad.has(p.pair)).map(({ ok, pair, indoor, main, ...p }, i) => { void ok; void pair; void indoor; void main; return { ...p, id: `p${i + 1}` }; });
}

const blindDoors = store => new Set(store.parts.filter(p => /\/openings\//.test(p.ref || '') && p.opening && !p.opening.torn && p.opening.sill < 0.1 && p.line?.length).filter(p => {
    const a = p.line[0][0], b = p.line.at(-1)[1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (a[0] + b[0]) / 2 + (b[1] - a[1]) / L * 0.7, y = (a[1] + b[1]) / 2 - (b[0] - a[0]) / L * 0.7;
    return x < 0.1 || y < 0.1 || x > store.width - 0.1 || y > store.depth - 0.1 || p.level > 0 && !store.surfaces(Math.floor(x), Math.floor(y)).some(s => Math.abs(s.z + 1 - p.h0) < 0.9);
}).map(p => p.ref));
export const checked = new WeakMap();
export function composeSite(family, seed, recipe) {
    let best = null;
    for (let turn = 0; turn < 6; turn++) {
        const s = new Site(family, seed, turn, recipe.size); recipe.make(s); recipe.after?.(s);
        const p = s.map.spawns.player[0]; tidy(s.map, [...(s.free || []), ...(p[2] === undefined || Math.abs(p[2] - 0.12) < 0.2 ? [[p[0] - 1.6, p[1] - 1.6, p[0] + 1.6, p[1] + 1.6]] : [])]);
        let notes, mission;
        for (let pass = 0; pass < 4; pass++) {
            ({ notes, mission } = reviewMap(s.map, { seed })); const drop = notes.filter(n => /\/openings\//.test(n.ref)), weak = [...new Set(notes.filter(n => n.level === 'error').map(n => s.map.buildings.find(b => b.id === n.ref.split('/')[1])).filter(b => b?.scars?.length))]; const blind = [...blindDoors(mission.store)].map(ref => { const [, b, , o] = ref.split('/'); return s.map.buildings.find(q => q.id === b)?.openings?.find(q => q.id === o); }).filter(o => o && o.kind !== 'window'); if (!drop.length && !weak.length && !blind.length) break; for (const b of weak) delete b.scars; for (const o of blind) { o.kind = 'window'; delete o.locked; delete o.torn; }
            for (const n of drop) { const [, b, , o] = n.ref.split('/'), h = s.map.buildings.find(q => q.id === b); h.openings = h.openings.filter(q => q.id !== o); }
        }
        const errors = notes.filter(n => n.level === 'error'); if (!best || errors.length < best.errors.length) best = { map: s.map, errors, mission }; if (!errors.length) break;
    }
    if (!best.errors.length) checked.set(best.map, best.mission);
    return best.map;
}
export { Site, R, ROAD, WALK };
