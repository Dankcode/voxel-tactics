import { PLACE_PROFILES } from './geo/PlaceProfiles.generated.js';
import { sampleStoreys, pickVariant } from './geo/PlaceProfile.js';
import { solveWaveFunctionCollapse } from '../generation/WaveFunctionCollapse.js';
import { LOT, BAY } from './KitMetric.js';
import { LOT_KINDS, BAY_PIECES, PIECE_POOLS, ENCLOSURE_BASES, lotKindsFor, objectiveKindFor, groupSize, buildingRect, DISTRICT_WALLS, DISTRICT_PALETTE, WING_PROGRAM } from './LotCatalogue.js';
import { plotLot, SIDE_VEC, OPPOSITE } from './PlotCatalogue.js';
import { fbm, NOISE_LAYERS } from './Fields.js';
import { hashString } from '../util/Rng.js';

const SIDES = ['n', 'e', 's', 'w'];
const unit = s => (hashString(s) >>> 0) / 4294967296;
const noiseAt = (seed, layer, x, y) => fbm(`${seed}:${layer}`, x, y, NOISE_LAYERS[layer]);

const noisePref = (kind, n) => 0.35 + 1.3 * Math.max(0, 1 - 2.2 * Math.abs(n - unit(`pref:${kind}`)));

export function roadLotCells(c) {
    const any = c.n || c.e || c.s || c.w;
    const cells = [];
    for (let cy = 0; cy < LOT; cy++) for (let cx = 0; cx < LOT; cx++) {
        const bx = cy >= 2 && cy <= 5, by = cx >= 2 && cx <= 5;
        const asph = any && ((bx && ((cx < 2 && c.w) || (cx > 5 && c.e) || by)) || (by && ((cy < 2 && c.n) || (cy > 5 && c.s) || bx)));
        const mat = asph ? 'asphalt' : 'concrete';
        let cls = asph ? 'carriageway' : 'sidewalk';
        const straightX = (c.e || c.w) && !c.n && !c.s, straightY = (c.n || c.s) && !c.e && !c.w;
        if (asph && c.e && c.w && straightX && cy >= 2 && cy <= 3) cls = 'lane_x';
        if (asph && c.n && c.s && straightY && cx >= 2 && cx <= 3) cls = 'lane_y';
        cells.push({ cx, cy, mat, cls });
    }
    return cells;
}

const FORBIDDEN_PAIRS = [
    ['industrial', 'residential'], ['industrial', 'park'], ['industrial', 'plaza'],
    ['industrial', 'historic'],
    ['dock', 'residential'], ['desert', 'park']
];
const FORBIDDEN = new Set(FORBIDDEN_PAIRS.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));
export function solveDistricts(plot, fields, seed) {
    const QW = Math.ceil(plot.LW / 2), QD = Math.ceil(plot.LD / 2), nodes = [], ids = new Set();
    for (let qy = 0; qy < QD; qy++) for (let qx = 0; qx < QW; qx++) {
        const lots = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => plotLot(plot, qx * 2 + a, qy * 2 + b)).filter(l => l && !l.road && !l.void);
        if (lots.length) ids.add(`${qx},${qy}`);
    }
    for (const id of ids) {
        const [qx, qy] = id.split(',').map(Number);
        nodes.push({ id, neighbors: SIDES.map(s => `${qx + SIDE_VEC[s][0]},${qy + SIDE_VEC[s][1]}`).filter(n => ids.has(n)).map(n => ({ id: n, direction: 'adj' })) });
    }
    const tiles = Object.entries(plot.districts).map(([id, w]) => ({ id, weight: w }));
    const frontageUses = {
        downtown: ['commercial', 'residential'], undercity: ['commercial', 'residential'],
        suburb: ['commercial', 'park'],
        industrial: ['yard', 'industrial']
    }[plot.family];
    const weights = (nodeId, tile) => {
        const [qx, qy] = nodeId.split(',').map(Number), x0 = qx * 16, y0 = qy * 16;
        const built = fields.prior.building.mean(x0, y0, x0 + 15, y0 + 15), green = fields.prior.green.mean(x0, y0, x0 + 15, y0 + 15);
        const open = tile === 'park' || tile === 'plaza' || tile === 'yard';
        const prior = open ? 0.55 + green - 0.4 * built : 0.7 + built;
        const onMain = plot.mainRow >= qy * 2 && plot.mainRow < qy * 2 + 2;
        const frontage = frontageUses && tile === frontageUses[onMain ? 0 : 1] ? 2.2 : 1;
        return frontage * plot.districts[tile] * Math.max(0.05, prior) * noisePref(`district:${tile}`, noiseAt(seed, 'district', x0 + 8, y0 + 8));
    };
    let solved;
    for (let attempt = 0; attempt < 6 && !solved; attempt++) {
        try { solved = solveWaveFunctionCollapse({ nodes, tiles, nodeWeights: weights, compatible: (a, b) => !FORBIDDEN.has(`${a}|${b}`), seed: `${plot.family}:${seed}:districts:${attempt}` }); }
        catch (e) { if (attempt === 5) throw Error(`exterior.district: ${e.message}`); }
    }
    return { at: (lx, ly) => solved.get(`${lx >> 1},${ly >> 1}`) || Object.keys(plot.districts)[0], quads: Object.fromEntries(solved) };
}

function lotTileCatalog(family) {
    const tiles = new Map();
    const add = t => tiles.set(t.id, t);
    for (const kind of [...lotKindsFor(family), objectiveKindFor(family)]) {
        const k = LOT_KINDS[kind];
        if (!k.building && k.size[0] === 1 && k.size[1] === 1) { add({ id: kind, kind, front: null, i: 0, j: 0, gw: 1, gd: 1, open: true }); continue; }
        for (const front of SIDES) {
            const [gw, gd] = groupSize(kind, front);
            for (let j = 0; j < gd; j++) for (let i = 0; i < gw; i++) add({ id: `${kind}|${front}|${i},${j}`, kind, front, i, j, gw, gd, open: !k.building, objective: !!k.objective });
        }
    }

    for (const t of tiles.values()) {
        t.sockets = {};
        const rect = t.open ? null : buildingRect(t.kind, { x0: 0, y0: 0, w: t.gw * LOT, d: t.gd * LOT }, t.front);
        for (const s of SIDES) {
            const [dx, dy] = SIDE_VEC[s], ii = t.i + dx, jj = t.j + dy;
            t.sockets[s] = (t.gw > 1 || t.gd > 1) && ii >= 0 && jj >= 0 && ii < t.gw && jj < t.gd
                ? 'P'
                : rect ? rect.sockets[s] : (t.gw > 1 || t.gd > 1) && s === t.front ? 'S' : 'O';
        }
    }
    return tiles;
}

export function lotCompatible(tiles) {
    return (a, b, dir) => {
        const ta = tiles.get(a), tb = tiles.get(b);
        if (!ta || !tb) return true;
        const back = OPPOSITE[dir], sa = ta.sockets[dir], sb = tb.sockets[back];
        if (sa === 'P' || sb === 'P') {
            if (sa !== 'P' || sb !== 'P') return false;
            const [dx, dy] = SIDE_VEC[dir];
            return ta.kind === tb.kind && ta.front === tb.front && tb.i === ta.i + dx && tb.j === ta.j + dy;
        }
        return !(sa === 'W' && sb === 'W');
    };
}

export function solveLots(plot, districts, fields, seed) {
    const tiles = lotTileCatalog(plot.family), compatible = lotCompatible(tiles);
    const isRoad = (lx, ly) => !!plotLot(plot, lx, ly)?.road;
    const isVoid = (lx, ly) => !!plotLot(plot, lx, ly)?.void;
    const inside = (lx, ly) => lx >= 0 && ly >= 0 && lx < plot.LW && ly < plot.LD && !isVoid(lx, ly);
    const okind = objectiveKindFor(plot.family), O = plot.objective;
    const objective = new Map();
    {
        const [gw, gd] = groupSize(okind, O.front);
        for (let j = 0; j < gd; j++) for (let i = 0; i < gw; i++) objective.set(`${O.lx + i},${O.ly + j}`, `${okind}|${O.front}|${i},${j}`);
    }
    const nodes = [], domains = new Map(), fixed = new Map();
    for (const lot of plot.lots) {
        if (lot.road || lot.void) continue;
        const id = `${lot.lx},${lot.ly}`;
        nodes.push({ id, neighbors: SIDES.map(s => [s, lot.lx + SIDE_VEC[s][0], lot.ly + SIDE_VEC[s][1]]).filter(([, x, y]) => inside(x, y) && !isRoad(x, y)).map(([s, x, y]) => ({ id: `${x},${y}`, direction: s })) });
        if (objective.has(id)) { fixed.set(id, objective.get(id)); domains.set(id, [objective.get(id)]); continue; }
        const domain = [];
        for (const t of tiles.values()) {
            if (t.objective) continue;
            const k = LOT_KINDS[t.kind], ox = lot.lx - t.i, oy = lot.ly - t.j;
            let ok = true;
            for (let j = 0; j < t.gd && ok; j++) for (let i = 0; i < t.gw && ok; i++) {
                const gx = ox + i, gy = oy + j;
                if (!inside(gx, gy) || isRoad(gx, gy) || objective.has(`${gx},${gy}`) || (k.districts && !k.districts.includes(districts.at(gx, gy)))) ok = false;
            }
            if (ok && (!t.open || t.gw > 1 || t.gd > 1)) {

                const [dx, dy] = SIDE_VEC[t.front];
                for (let j = 0; j < t.gd && ok; j++) for (let i = 0; i < t.gw && ok; i++) {
                    const edge = i + dx < 0 || i + dx >= t.gw || j + dy < 0 || j + dy >= t.gd;
                    if (edge && !isRoad(ox + i + dx, oy + j + dy)) ok = false;
                }
            }
            if (ok && t.open && t.gw === 1 && t.gd === 1 && k.districts && !k.districts.includes(districts.at(lot.lx, lot.ly))) ok = false;
            if (ok && k.roadFront && t.gw === 1 && t.gd === 1 && !SIDES.some(s => isRoad(lot.lx + SIDE_VEC[s][0], lot.ly + SIDE_VEC[s][1]))) ok = false;
            if (ok) domain.push(t.id);
        }
        if (!domain.length) domain.push('vacant_lot');
        domains.set(id, domain);
    }

    const share = new Map([...domains].map(([id, d]) => [id, { b: d.filter(t => !tiles.get(t).open).length || 1, o: d.filter(t => tiles.get(t).open).length || 1 }]));
    const weightOf = (nodeId, tileId) => {
        const t = tiles.get(tileId), k = LOT_KINDS[t.kind], [lx, ly] = nodeId.split(',').map(Number), x0 = lx * LOT, y0 = ly * LOT;
        const P = fields.prior, built = Math.max(0.15, Math.min(0.9, P.building.mean(x0, y0, x0 + 7, y0 + 7))), green = P.green.mean(x0, y0, x0 + 7, y0 + 7), paved = P.paved.mean(x0, y0, x0 + 7, y0 + 7);
        let prior = (k.building ? built / share.get(nodeId).b * 4.6 : (1 - built) / share.get(nodeId).o * 4.0);
        if (k.building && t.gw * t.gd >= 6) prior *= 1.8;
        else if (k.building && t.gw * t.gd >= 4) prior *= 1.5;
        else if (k.building && t.gw * t.gd >= 3) prior *= 1.25;
        else if (k.building) prior *= 0.8;
        if (['pocket_park', 'backyard', 'community_garden', 'civic_green', 'house'].includes(t.kind)) prior *= 0.6 + green;
        if (['plaza', 'parking_lot', 'subway_plaza', 'market_square', 'civic_plaza', 'transit_bay', 'canal_dock'].includes(t.kind)) prior *= 0.6 + paved;
        const n = noisePref(`lot:${t.kind}`, noiseAt(seed, 'lot', x0 + 4, y0 + 4));
        const dl = fields.play.dist.get(x0 + 4, y0 + 4), H = fields.height.get(x0 + 4, y0 + 4);
        let g = 1;
        if (dl <= 6) g *= k.building ? 1.0 : ['plaza', 'parking_lot', 'civic_plaza', 'transit_bay'].includes(t.kind) ? 1.35 : 1.05;
        else if (dl <= 14) g *= k.building ? 1.35 : 0.85;
        if (k.building) g *= 0.6 + H * (k.building.storeys[1] >= 3 ? 1.2 : 0.6);
        return (k.w ?? 1) * Math.max(0.02, prior) * n * g;
    };
    let assignment = null, last;
    for (let attempt = 0; attempt < 8 && !assignment; attempt++) {
        try { assignment = solveWaveFunctionCollapse({ nodes, tiles: [...tiles.values()].map(t => ({ id: t.id, weight: 1 })), domains, fixed, nodeWeights: weightOf, compatible, seed: `${plot.family}:${seed}:lots:${attempt}` }); }
        catch (e) { last = e; }
    }
    if (!assignment) throw Error(`exterior.lot: ${last?.message}`);

    const parcels = [], byLot = new Map();
    for (const [id, tileId] of [...assignment].sort((a, b) => { const [ax, ay] = a[0].split(',').map(Number), [bx, by] = b[0].split(',').map(Number); return ay - by || ax - bx; })) {
        const t = tiles.get(tileId), [lx, ly] = id.split(',').map(Number);
        if (t.i !== 0 || t.j !== 0) continue;
        const parcel = { id: `p${parcels.length}`, kind: t.kind, front: t.front, lx, ly, gw: t.gw, gd: t.gd, x0: lx * LOT, y0: ly * LOT, w: t.gw * LOT, d: t.gd * LOT, district: districts.at(lx, ly), objective: !!t.objective };
        parcels.push(parcel);
        for (let j = 0; j < t.gd; j++) for (let i = 0; i < t.gw; i++) byLot.set(`${lx + i},${ly + j}`, parcel);
    }
    thinBuildings(plot, parcels, byLot, tiles, districts, fields, seed);
    return { assignment: Object.fromEntries(assignment), parcels, byLot, tiles };
}

export const BUILDING_BUDGET = Object.freeze({
    highway_viaduct: 3, highway_overpass: 3, tunnel_pass: 3, hillside_avenue: 3, mountain_village: 3, cartel_compound: 3,
    suburb: 4, medical_district: 3, airfield: 3, canal_district: 4, downtown: 5, undercity: 5, old_quarter: 5, industrial: 5, harbor: 4,
    military_outpost: 4, border_crossing: 4, prison_complex: 7, skyscraper_rooftop: 2
});

export function buildingBudget(family) { return BUILDING_BUDGET[family] ?? 4; }

function thinBuildings(plot, parcels, byLot, tiles, districts, fields, seed) {
    const built = parcels.filter(p => LOT_KINDS[p.kind].building);
    const cap = buildingBudget(plot.family);
    if (built.length <= cap) return;
    const score = p => {
        const cx = p.x0 + (p.w >> 1), cy = p.y0 + (p.d >> 1), dl = fields.play.dist.get(Math.min(plot.W - 1, cx), Math.min(plot.D - 1, cy));
        const band = dl <= 4 ? 0.55 : dl <= 16 ? 1.25 : 0.8;
        return p.gw * p.gd * band + unit(`${seed}:${p.id}:keep`) * 0.5;
    };
    const keep = new Set(built.filter(p => p.objective).map(p => p.id));
    for (const p of built.filter(p => !p.objective).sort((a, b) => score(b) - score(a))) if (keep.size < cap) keep.add(p.id);
    const isRoad = (lx, ly) => !!plotLot(plot, lx, ly)?.road;
    const opens = [...tiles.values()].filter(t => t.open && t.gw === 1 && t.gd === 1 && !t.objective);
    const fits = (t, lx, ly) => {
        const k = LOT_KINDS[t.kind];
        if (k.districts && !k.districts.includes(districts.at(lx, ly))) return false;
        if (k.roadFront && !SIDES.some(s => isRoad(lx + SIDE_VEC[s][0], ly + SIDE_VEC[s][1]))) return false;
        return true;
    };
    const out = [];
    for (const p of parcels) {
        if (!LOT_KINDS[p.kind].building || keep.has(p.id)) { out.push(p); continue; }
        for (let j = 0; j < p.gd; j++) for (let i = 0; i < p.gw; i++) {
            const lx = p.lx + i, ly = p.ly + j, all = opens.filter(t => fits(t, lx, ly)), choices = all;
            const n = noiseAt(seed, 'lot', lx * LOT + 4, ly * LOT + 4);
            const pick = choices.length ? choices.slice().sort((a, b) => noisePref(`lot:${b.kind}`, n) - noisePref(`lot:${a.kind}`, n) || (a.id < b.id ? -1 : 1))[0] : null;
            const kind = pick ? pick.kind : 'vacant_lot';
            const lot = { id: `${p.id}t${i}${j}`, kind, front: null, lx, ly, gw: 1, gd: 1, x0: lx * LOT, y0: ly * LOT, w: LOT, d: LOT, district: districts.at(lx, ly), objective: false, thinned: true };
            out.push(lot); byLot.set(`${lx},${ly}`, lot);
        }
    }
    parcels.length = 0; parcels.push(...out);
}

export function placeBuildings(plot, parcels, fields, seed) {
    const out = [];
    for (const p of parcels) {
        const k = LOT_KINDS[p.kind]; if (!k.building) continue;
        const t = k.building, n = noiseAt(seed, 'wear', p.x0 + 8, p.y0 + 8);
        const variants = (!p.objective && t.variants) || [[t.along, t.deep]];

        const profile = plot.operation ? PLACE_PROFILES[plot.family] || null : null;
        const wantWing = !p.objective && unit(`${seed}:${p.id}:wing`) < 0.25;
        const alongCap = p.front === 'n' || p.front === 's' ? p.w : p.d;
        const deepCap = p.front === 'n' || p.front === 's' ? p.d : p.w;
        const wingVariants = wantWing ? variants.filter(([va, vd]) => (alongCap - va >= 5) || (deepCap - t.front - vd >= 5)) : [];
        const dims = (wingVariants.length ? wingVariants[Math.floor(unit(`${seed}:${p.id}:wvar`) * wingVariants.length)] : null)
            || pickVariant(profile, variants, `${seed}:${p.id}:variant`)
            || variants[Math.floor(unit(`${seed}:${p.id}:variant`) * variants.length)];
        const slack = alongCap - dims[0];

        let shift = wantWing && slack >= 5 ? (unit(`${seed}:${p.id}:shift`) < 0.5 ? -slack : slack) : slack > 1 ? Math.round((unit(`${seed}:${p.id}:shift`) - 0.5) * 2) : 0;

        if (p.objective && slack >= 2) {
            const ns = p.front === 'n' || p.front === 's';
            const lo = ns ? p.x0 : p.y0, hi = ns ? p.x0 + p.w : p.y0 + p.d, lim = ns ? plot.W : plot.D;
            if (lo === 0) shift = Math.max(shift, 2 - (slack >> 1));
            else if (hi === lim) shift = Math.min(shift, (slack - 2) - (slack >> 1));
        }
        const rect = buildingRect(p.kind, p, p.front, shift, dims);
        const H = fields.height.mean(rect.x0, rect.y0, rect.x0 + rect.w - 1, rect.y0 + rect.d - 1);
        const [lo, hi] = t.storeys, real = p.objective ? null : sampleStoreys(profile, t.program, t.storeys, `${seed}:${p.id}:storeys`);
        const storeys = p.objective ? hi : real ?? Math.max(lo, Math.min(hi, lo + Math.floor(H * (hi - lo + 1.2))));
        const walls = DISTRICT_WALLS[p.district] || DISTRICT_WALLS.commercial;
        const palette = DISTRICT_PALETTE[p.district] || DISTRICT_PALETTE.commercial;
        const wall = walls[Math.floor(n * walls.length) % walls.length];
        const roof = 'flat';
        const main = { id: p.objective ? 'objective' : `b${out.length}`, parcel: p.id, kind: p.kind, program: t.program, district: p.district, x0: rect.x0, y0: rect.y0, w: rect.w, d: rect.d,
            storeys, front: p.front, margins: rect.margins, wall, roof,
            accent: palette[Math.floor(unit(`${seed}:${p.id}:accent`) * palette.length)], objective: p.objective };
        out.push(main);
        if (wantWing) {
            const wing = planWing(main, p, seed, walls.filter(x => x !== wall)[0] || wall, palette);
            if (wing) { wing.id = `b${out.length}`; out.push(wing); }
        }
    }
    return out;
}
const odd = v => (v % 2 ? v : v - 1);

function planWing(main, p, seed, wall, palette) {
    const B = OPPOSITE[main.front], ns = main.front === 'n' || main.front === 's';
    const perp = ns ? ['w', 'e'] : ['n', 's'];
    const options = [];

    if (main.margins[B] >= 5) for (const wa of [9, 7]) if (wa <= (ns ? main.w : main.d) - 2) { options.push({ kind: 'back', wd: odd(Math.min(7, main.margins[B] >= 6 ? main.margins[B] - 1 : main.margins[B])), wa }); break; }

    for (const S of perp) if (main.margins[S] >= 5) options.push({ kind: 'side', S, ww: odd(Math.min(7, main.margins[S] >= 6 ? main.margins[S] - 1 : main.margins[S])) });
    if (!options.length) return null;
    const o = options[Math.floor(unit(`${seed}:${p.id}:wing-kind`) * options.length)];
    let x0, y0, w, d, front, touch;
    if (o.kind === 'back') {
        const along = ns ? main.w : main.d, at = ['start', 'end', 'mid'][Math.floor(unit(`${seed}:${p.id}:wing-at`) * 3)];
        const off = at === 'start' ? 0 : at === 'end' ? along - o.wa : (along - o.wa) >> 1;
        if (ns) { w = o.wa; d = o.wd; x0 = main.x0 + off; y0 = B === 's' ? main.y0 + main.d : main.y0 - d; }
        else { w = o.wd; d = o.wa; y0 = main.y0 + off; x0 = B === 'e' ? main.x0 + main.w : main.x0 - w; }
        touch = B;

        const ends = ns ? [['w', x0 - p.x0], ['e', p.x0 + p.w - (x0 + w)]] : [['n', y0 - p.y0], ['s', p.y0 + p.d - (y0 + d)]];
        front = ends.sort((a, c) => c[1] - a[1])[0][0];
    } else {
        const deep = ns ? main.d : main.w, wd = Math.max(5, odd(deep - 2));
        if (ns) { w = o.ww; d = wd; x0 = o.S === 'e' ? main.x0 + main.w : main.x0 - w; y0 = main.front === 'n' ? main.y0 + (deep - wd) : main.y0; }
        else { w = wd; d = o.ww; y0 = o.S === 's' ? main.y0 + main.d : main.y0 - d; x0 = main.front === 'w' ? main.x0 + (deep - wd) : main.x0; }
        touch = o.S; front = main.front;
    }
    if (x0 < p.x0 || y0 < p.y0 || x0 + w > p.x0 + p.w || y0 + d > p.y0 + p.d || w < 5 || d < 5) return null;
    const margins = { n: y0 - p.y0, s: p.y0 + p.d - (y0 + d), w: x0 - p.x0, e: p.x0 + p.w - (x0 + w) };
    margins[OPPOSITE[touch]] = 0;
    main.margins = { ...main.margins, [touch]: 0 };
    const big = Math.max(w, d) >= 9 && Math.min(w, d) >= 7 && main.storeys >= 3;
    const storeys = big && unit(`${seed}:${p.id}:wing-h`) < 0.4 ? 2 : 1;

    const spanX = touch === 'n' || touch === 's';
    const lo = Math.max(spanX ? main.x0 : main.y0, spanX ? x0 : y0) + 1;
    const hi = Math.min(spanX ? main.x0 + main.w : main.y0 + main.d, spanX ? x0 + w : y0 + d) - 2;
    let wingLink = null;
    if (lo <= hi) {
        let c = lo + Math.floor((hi - lo) / 2);
        if ((c - (spanX ? main.x0 : main.y0)) % 2 === 0 && c + 1 <= hi) c++;
        else if ((c - (spanX ? main.x0 : main.y0)) % 2 === 0 && c - 1 >= lo) c--;
        const mainCell = touch === 'n' ? [c, main.y0] : touch === 's' ? [c, main.y0 + main.d - 1] : touch === 'w' ? [main.x0, c] : [main.x0 + main.w - 1, c];
        const wingCell = touch === 'n' ? [c, y0 + d - 1] : touch === 's' ? [c, y0] : touch === 'w' ? [x0 + w - 1, c] : [x0, c];
        wingLink = { target: main.id, side: touch, mainCell, wingCell };
    }
    const wingRoof = storeys <= 2 && ['industrial', 'dock', 'yard', 'desert'].includes(p.district) ? 'metal' : 'flat';
    return { parcel: p.id, kind: `${p.kind}_wing`, program: WING_PROGRAM[main.program] || 'shop', district: p.district, x0, y0, w, d, storeys, front, margins, wall, roof: wingRoof,
        accent: palette[Math.floor(unit(`${seed}:${p.id}:wing-accent`) * palette.length)], objective: false, wingOf: main.id, wingLink };
}

const pieceTiles = Object.values(BAY_PIECES);
const touches = (a, b, dir) => {

    const [dx, dy] = SIDE_VEC[dir];
    for (const [ax, ay] of a.cells) for (const [bx, by] of b.cells) if (ax + dx === bx + dx * BAY && ay + dy === by + dy * BAY) return true;
    return false;
};

function needsSibling(p, dir) {
    if (!p.parts) return null;
    const pos = p.axis === 'x' ? 'e' : 's';
    if (dir === pos && p.part < p.parts - 1) return p.part + 1;
    if (dir === OPPOSITE[pos] && p.part > 0) return p.part - 1;
    return null;
}
export function bayCompatible(a, b, dir) {
    const pa = BAY_PIECES[a], pb = BAY_PIECES[b];
    if (!pa || !pb) return true;

    const ra = needsSibling(pa, dir), rb = needsSibling(pb, OPPOSITE[dir]);
    if (ra !== null || rb !== null) return ra !== null && rb !== null && pb.base === pa.base && pb.axis === pa.axis && pb.part === ra && pa.part === rb;
    if (!touches(pa, pb, dir)) return true;
    if (pa.base === pb.base && (pa.corner || pb.corner)) return true;

    const along = (dir === 'e' || dir === 'w') ? 'x' : 'y';
    return pa.base === pb.base && pa.facing === pb.facing && pa.run === along;
}

const GROUND_ONLY = new Set(['paving', 'concrete', 'lawn', 'grass', 'stone_floor', 'gravel', 'cobble', 'sand', 'yard', 'dirt', 'soil']);

export function classifyBays(W, D, ground, blocked, protectedCells, { openEdges = false } = {}) {
    const BW = W / BAY, BD = D / BAY, bays = [];
    for (let by = 0; by < BD; by++) for (let bx = 0; bx < BW; bx++) {
        const cells = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => [bx * BAY + a, by * BAY + b]);
        const isBlocked = cells.some(([x, y]) => blocked(x, y) || (!openEdges && (x === 0 || y === 0 || x === W - 1 || y === D - 1)) || (openEdges && ground.mat[x + y * W] === 'air'));
        const classes = cells.map(([x, y]) => ground.cls[x + y * W]);

        const roadish = classes.every(c => c === 'lane_x' || c === 'asphalt') ? 'lane_x' : classes.every(c => c === 'lane_y' || c === 'asphalt') ? 'lane_y' : null;
        const groundMix = classes.every(c => GROUND_ONLY.has(c))
            ? (() => {
                const counts = new Map();
                for (const c of classes) counts.set(c, (counts.get(c) || 0) + 1);
                return [...counts].sort((a, b) => b[1] - a[1] || (a[0] === 'paving' ? -1 : b[0] === 'paving' ? 1 : a[0] === 'concrete' ? -1 : b[0] === 'concrete' ? 1 : 0))[0][0];
            })()
            : null;
        const cls = classes.every(c => c === 'lane_x') ? 'lane_x' : classes.every(c => c === 'lane_y') ? 'lane_y'
            : classes.every(c => c === 'sidewalk') ? 'sidewalk' : classes.every(c => c === classes[0]) ? classes[0]
            : roadish && classes.some(c => c.startsWith('lane')) ? roadish : groundMix || 'mixed';
        const prot = cells.map(([x, y], i) => protectedCells.has(`${x},${y}`) ? i : -1).filter(i => i >= 0).map(i => [i & 1, i >> 1]);
        bays.push({ bx, by, x: bx * BAY, y: by * BAY, blocked: isBlocked, cls, protected: prot });
    }
    return { BW, BD, bays, at: (bx, by) => (bx >= 0 && by >= 0 && bx < BW && by < BD ? bays[bx + by * BW] : null) };
}

function bayDomain(bay, poolName, sidewalkAxis) {
    if (bay.blocked || bay.cls === 'driveway') return ['open'];
    const pool = PIECE_POOLS[poolName] || PIECE_POOLS.yard_paved;
    const surf = bay.cls.startsWith('parking_')?'asphalt':bay.cls === 'lane_x' || bay.cls === 'lane_y' ? 'lane' : bay.cls;
    const out = [];
    for (const p of pieceTiles) {
        if (!(p.base in pool)||p.base==='lamp') continue;
        if (p.id !== 'open' && (!p.surfaces || !(p.surfaces.includes(surf) || (surf === 'lane' && p.surfaces.includes('asphalt'))))) continue;
        if (p.base === 'car' && !((bay.cls === 'lane_x' && p.axis === 'x') || (bay.cls === 'lane_y' && p.axis === 'y') || (bay.cls === 'asphalt' && poolName === 'parking')||bay.cls===`parking_${p.axis}`)) continue;
        if ((bay.cls === 'sidewalk' || surf === 'lane') && p.run && sidewalkAxis && p.run !== sidewalkAxis) continue;
        if (bay.cls === 'sidewalk' && p.base === 'car') continue;

        if (p.cells.some(([cx, cy]) => bay.protected.some(([px, py]) => px === cx && py === cy))) continue;
        if (p.base === 'tree' && bay.protected.length) continue;
        if (p.decor && bay.protected.length && p.id === 'bus_stop') continue;
        out.push(p.id);
    }
    return out.length ? out : ['open'];
}

export function solveBays({ plot, bayGrid, lotPool, roadAxis, fields, seed, pins = new Map(), soft = null, objectiveAt, weightBoost = () => 1, lots = null, previous = null }) {
    const result = previous ? new Map(previous) : new Map();
    const LB = LOT / BAY;
    const toSolve = lots || plot.lots.map(l => [l.lx, l.ly]);
    for (const [lx, ly] of toSolve) {
        const nodes = [], domains = new Map(), fixed = new Map(), free = new Map();
        const local = new Set();
        for (let j = 0; j < LB; j++) for (let i = 0; i < LB; i++) local.add(`${lx * LB + i},${ly * LB + j}`);
        const context = new Set();
        for (const id of local) {
            const [bx, by] = id.split(',').map(Number);
            for (const s of SIDES) { const n = `${bx + SIDE_VEC[s][0]},${by + SIDE_VEC[s][1]}`; if (!local.has(n) && result.has(n)) context.add(n); }
        }
        for (const id of [...local, ...context]) {
            const [bx, by] = id.split(',').map(Number), bay = bayGrid.at(bx, by);
            nodes.push({ id, neighbors: SIDES.map(s => [s, `${bx + SIDE_VEC[s][0]},${by + SIDE_VEC[s][1]}`]).filter(([, n]) => local.has(n) || context.has(n)).map(([s, n]) => ({ id: n, direction: s })) });
            if (context.has(id)) { fixed.set(id, result.get(id)); domains.set(id, [result.get(id)]); continue; }
            const lot = plotLot(plot, lx, ly);
            let domain = bayDomain(bay, lotPool(lot, bay), roadAxis(lot));

            domain = domain.filter(t => { const p = BAY_PIECES[t]; if (!p.parts) return true; const off = p.axis === 'x' ? bx - lx * LB : by - ly * LB; return off - p.part >= 0 && off - p.part + p.parts <= LB; });
            free.set(id, domain.filter(t => !BAY_PIECES[t].parts));
            if (pins.has(id)) {
                const pin = BAY_PIECES[pins.get(id)], surface = bay.cls.startsWith('parking_') || bay.cls === 'carriageway' ? 'asphalt' : bay.cls.startsWith('lane_') ? 'lane' : bay.cls;
                const bayOk = (b, piece) => piece && !onRoad(b) && !b.blocked && b.cls !== 'driveway' && piece.cells.every(([x, y]) => !b.protected.some(([px, py]) => px === x && py === y))
                    && (!piece.surfaces || piece.surfaces.includes(surface) || (surface === 'lane' && piece.surfaces.includes('asphalt')));
                let valid = bayOk(bay, pin);
                if (valid && pin.parts) {
                    const startX = bx - (pin.axis === 'x' ? pin.part : 0), startY = by - (pin.axis === 'y' ? pin.part : 0);
                    valid = (pin.axis === 'x' ? startX >= lx * LB && startX + pin.parts <= (lx + 1) * LB : startY >= ly * LB && startY + pin.parts <= (ly + 1) * LB);
                    for (let k = 0; k < pin.parts && valid; k++) {
                        const sx = startX + (pin.axis === 'x' ? k : 0), sy = startY + (pin.axis === 'y' ? k : 0), sid = `${sx},${sy}`;
                        const sb = bayGrid.at(sx, sy), sp = BAY_PIECES[pins.get(sid)];
                        if (!local.has(sid) || !sb || !sp || sp.base !== pin.base || sp.axis !== pin.axis || sp.part !== k || !bayOk(sb, sp)) valid = false;
                    }
                }
                if (domain.includes(pins.get(id)) || valid) { fixed.set(id, pins.get(id)); domain = [pins.get(id)]; }
            }
            domains.set(id, domain.length ? domain : ['open']);
        }

        const rank = id => context.has(id) ? 3 : soft?.has(id) ? 1 : 2;
        const releaseFixed = (fid) => {
            const tile = fixed.get(fid);
            if (!tile || context.has(fid)) return;
            const fp = BAY_PIECES[tile];
            fixed.delete(fid);
            domains.set(fid, (free.get(fid) || ['open']).filter(t => t !== tile).concat('open').filter((t, i, l) => l.indexOf(t) === i));
            if (fp?.parts) {
                const [bx, by] = fid.split(',').map(Number);
                const sx0 = bx - (fp.axis === 'x' ? fp.part : 0), sy0 = by - (fp.axis === 'y' ? fp.part : 0);
                for (let k = 0; k < fp.parts; k++) releaseFixed(`${sx0 + (fp.axis === 'x' ? k : 0)},${sy0 + (fp.axis === 'y' ? k : 0)}`);
            }
        };
        for (let changed = true; changed;) {
            changed = false;
            for (const node of nodes) {
                const a = fixed.get(node.id); if (!a) continue;
                const nb = node.neighbors.find(n => fixed.has(n.id) && !bayCompatible(a, fixed.get(n.id), n.direction));
                if (!nb) continue;
                const loser = rank(node.id) < rank(nb.id) ? node.id : rank(nb.id) < rank(node.id) ? nb.id : (node.id > nb.id ? node.id : nb.id);
                if (context.has(loser)) continue;
                releaseFixed(loser);
                changed = true; break;
            }
        }
        const weightOf = (nodeId, tileId) => {
            const p = BAY_PIECES[tileId], [bx, by] = nodeId.split(',').map(Number), bay = bayGrid.at(bx, by);
            const lot = plotLot(plot, lx, ly), pool = PIECE_POOLS[lotPool(lot, bay)] || {};
            const facings = p.facing ? 4 : 1;
            let w = (pool[p.base] ?? 0.3) / facings;
            const cx = bay.x + 1, cy = bay.y + 1, dl = fields.play.dist.get(cx, cy), df = fields.play.flank.get(cx, cy);
            if (p.cover) {
                if (dl >= 1 && dl <= 4) w *= 1.7; else if (dl <= 9) w *= 1.1; else w *= 0.6;
                if (df <= 2) w *= 1.4;
                if (p.cover === 'full' && fields.sight(cx, cy) > 18 && dl > 1) w *= 2;
                if (p.facing && objectiveAt) {
                    const dx = objectiveAt.x - cx, dy = objectiveAt.y - cy, toward = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'e' : 'w') : (dy > 0 ? 's' : 'n');
                    w *= p.facing === toward ? 2.2 : p.facing === OPPOSITE[toward] ? 0.45 : 1;
                }
            } else if (p.id === 'open' && dl < 1) w *= 2;
            w *= noisePref(`bay:${p.base}`, noiseAt(seed, 'detail', cx, cy));
            if (['hedge', 'tree', 'fence'].includes(p.base)) w *= 0.6 + fields.prior.green.get(cx, cy);
            if (['planter', 'bench'].includes(p.base)) w *= 0.7 + fields.prior.paved.get(cx, cy);
            return Math.max(0.001, w * weightBoost(bx, by, p));
        };
        let assignment = null, last;
        for (let attempt = 0; attempt < 6 && !assignment; attempt++) {
            try { assignment = solveWaveFunctionCollapse({ nodes, tiles: pieceTiles.map(p => ({ id: p.id, weight: 1 })), domains, fixed, nodeWeights: weightOf, compatible: bayCompatible, seed: `${plot.family}:${seed}:bays:${lx},${ly}:${attempt}` }); }
            catch (e) { last = e; if (attempt === 2) for (const [id, d] of domains) if (!context.has(id) && !fixed.has(id)) domains.set(id, d.filter(t => !BAY_PIECES[t].parts).concat()); }
        }
        if (!assignment) {

            if (globalThis.MAPGEN_TRACE) console.log('  lot fallback', lx, ly, last?.message?.slice(0, 120), JSON.stringify([...fixed]));
            for (const id of local) result.set(id, 'open');
            continue;
        }
        for (const id of local) result.set(id, assignment.get(id));
    }
    return result;
}

export function piecesFromBays(bays, bayGrid) {
    const out = [];
    for (const [id, tileId] of [...bays].sort((a, b) => { const [ax, ay] = a[0].split(',').map(Number), [bx, by] = b[0].split(',').map(Number); return ay - by || ax - bx; })) {
        const p = BAY_PIECES[tileId]; if (!p || p.id === 'open') continue;
        const [bx, by] = id.split(',').map(Number), bay = bayGrid.at(bx, by);
        if (p.parts && p.part > 0) continue;
        out.push({ piece: p.id, base: p.base, x: bay.x, y: bay.y, facing: p.facing || null, axis: p.axis || null, cover: p.cover, cells: p.cells.map(([dx, dy, stack]) => [bay.x + dx, bay.y + dy, stack]) });
    }
    return out;
}

export const POCKET_STORIES = Object.freeze({
    street: [
        { story: 'bus_stop', centre: 'bus_stop', side: 'planter' },
        { story: 'cafe_terrace', centre: 'cafe_patio', side: 'planter' },
        { story: 'bench_row', centre: 'bench', side: 'tall_planter' },
        { story: 'planting_strip', centre: 'tall_planter', side: 'planter' }
    ],
    square: [
        { story: 'market', centre: 'market_stall', side: 'planter' },
        { story: 'cafe_terrace', centre: 'cafe_patio', side: 'planter' },
        { story: 'fountain_seating', centre: 'tall_planter', side: 'bench' }
    ],
    yard: [
        { story: 'security_post', centre: 'checkpoint', side: 'jersey' },
        { story: 'roadworks', centre: 'jersey', side: 'bollard' },
        { story: 'barrier_line', centre: 'jersey', side: 'jersey' }
    ],
    green: [
        { story: 'park_bench', centre: 'bench', side: 'hedge' },
        { story: 'garden_wall', centre: 'hedge', side: 'low_wall' }
    ],
    deck: [{ story: 'waterfront_seating', centre: 'bench', side: 'planter' }],
    wild: [{ story: 'field_wall', centre: 'drystone', side: 'drystone' }],
    road: [{ story: 'roadworks', centre: 'jersey', side: 'bollard' }]
});
const STORY_CLASS = Object.freeze({
    sidewalk: 'street', paving: 'street', cobble: 'square', stone_floor: 'square',
    concrete: 'yard', gravel: 'yard', lawn: 'green', grass: 'green', yard: 'green', forest_floor: 'wild',
    deck: 'deck', snow: 'wild', sand: 'wild', road: 'road', asphalt: 'road'
});
export const WALL_STORY = Object.freeze({
    sidewalk: ['planter'], paving: ['planter'], cobble: ['drystone', 'planter'], deck: ['planter'],
    concrete: ['jersey'], gravel: ['jersey'], snow: ['drystone'],
    sand: ['drystone'], forest_floor: ['drystone'], lawn: ['drystone'], asphalt: ['jersey'], road: ['jersey']
});
export const QUIET_LOTS = Object.freeze(new Set(['pocket_park', 'plaza', 'civic_green', 'courtyard_park', 'backyard', 'civic_plaza', 'overlook_plaza', 'subway_plaza']));
export function storyWall(piece, surf, salt = 0, lotKind = null) {
    if (!piece || piece.base !== 'low_wall' || !/^low_wall_[nsew]$/.test(piece.piece || '')) return null;
    const options = (WALL_STORY[surf] || []).filter(b => !(QUIET_LOTS.has(lotKind) && b === 'jersey'));
    if (!options.length) return null;
    const base = options[Math.abs(salt) % options.length], id = `${base}_${piece.piece.slice(-1)}`, q = BAY_PIECES[id];
    if (!q || !q.surfaces?.includes(surf) || q.cover !== 'half' || q.cells.length !== piece.cells.length) return null;
    return { ...piece, base, piece: id, cells: piece.cells.map(([cx, cy, stack], i) => [cx, cy, q.cells[i]?.[2] || stack]) };
}
export function storyPiece(base, facing) {
    if (base === 'dumpster') return BAY_PIECES[facing === 'n' || facing === 's' ? 'dumpster_x' : 'dumpster_y'];
    return BAY_PIECES[`${base}_${facing}`] || BAY_PIECES[base] || null;
}
const SIDE_STEP = Object.freeze({ n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] });
const bayCls = b => b.cls.startsWith('parking_') || b.cls === 'carriageway' ? 'asphalt' : b.cls.startsWith('lane_') ? 'lane' : b.cls;
const onRoad = b => b.cls === 'carriageway' || b.cls.startsWith('lane_') || b.cls.startsWith('parking_');
const pocketStories = b => POCKET_STORIES[STORY_CLASS[bayCls(b)]] || [];
const kerbFacing = (bay, bayGrid) => {
    for (const [f, [ox, oy]] of Object.entries(SIDE_STEP)) { const nb = bayGrid.at(bay.bx + ox, bay.by + oy); if (nb && onRoad(nb)) return f; }
    return null;
};
const EDGE_ANCHOR_BASES = new Set(['planter', 'tall_planter', 'bench', 'bollard']);
const hasBayEdgeAnchor = (bay, bayGrid) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ox, oy]) => {
    const nb = bayGrid.at(bay.bx + ox, bay.by + oy);
    return nb && (onRoad(nb) || nb.blocked);
});
export function planPockets(main, bayGrid, { seed, spacing = null } = {}) {
    const pins = new Map(), pockets = [];
    if (!main?.length) return { pins, pockets };

    const gap = spacing || [Math.max(6, Math.min(8, Math.floor(main.length * 0.65 / 3))), Math.max(7, Math.min(12, Math.floor(main.length * 0.65 / 2.5)))];
    let i = Math.floor(main.length * 0.25), side = unit(`${seed}:pocket-side`) < 0.5 ? 1 : -1, k = 0;
    while (i < main.length * 0.9) {
        const p = main[i], q = main[Math.min(main.length - 1, i + 3)], dx = q.x - p.x, dy = q.y - p.y;
        const len = Math.hypot(dx, dy) || 1;
        const toward = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'e' : 'w') : (dy > 0 ? 's' : 'n');
        const fits = (base, b, facing, anchored = hasBayEdgeAnchor(b, bayGrid)) => {
            if (!anchored && EDGE_ANCHOR_BASES.has(base)) return false;
            const piece = storyPiece(base, facing);
            return piece && piece.surfaces?.includes(bayCls(b)) && !piece.cells.some(([x, y]) => b.protected.some(([px, py]) => px === x && py === y));
        };
        const free = b => b && !b.blocked && !onRoad(b) && !pins.has(`${b.bx},${b.by}`);
        const runOf = (c, facing) => {
            const along = facing === 'n' || facing === 's' ? [1, 0] : [0, 1];
            const sides = [along, [-along[0], -along[1]]].map(([ox, oy]) => bayGrid.at(c.bx + ox, c.by + oy));
            return { centre: c, sides };
        };
        const membersOf = (set, c, facing) => {
            const { centre, sides } = runOf(c, facing), anchored = hasBayEdgeAnchor(centre, bayGrid);
            if (!fits(set.centre, centre, facing, anchored)) return null;
            const okSides = sides.filter(b => free(b) && fits(set.side, b, facing, anchored));
            if (okSides.length === 2) return [[centre, set.centre], ...okSides.map(b => [b, set.side])];
            const sameSides = sides.filter(b => free(b) && fits(set.centre, b, facing, anchored));
            if (sameSides.length === 2) return [[centre, set.centre], ...sameSides.map(b => [b, set.centre])];
            if (sameSides.length === 1) return [[centre, set.centre], [sameSides[0], set.centre]];
            if (okSides.length === 1) return [[centre, set.side], [okSides[0], set.side]];
            return [[centre, set.centre]];
        };
        const placeSet = (set, c, facing) => {
            const members = membersOf(set, c, facing);
            if (!members) return null;
            for (const [b, base] of members) pins.set(`${b.bx},${b.by}`, storyPiece(base, facing).id);
            return members.map(([b]) => [b.bx, b.by]);
        };
        let centre = null;
        for (const sd of [side, -side]) for (const r of [2, 3, 4, 5, 6]) {
            if (centre) break;
            const cx = Math.round(p.x - dy / len * sd * r), cy = Math.round(p.y + dx / len * sd * r), c = bayGrid.at(Math.floor(cx / BAY), Math.floor(cy / BAY));
            if (!free(c)) continue;
            const facing = kerbFacing(c, bayGrid) || toward;
            if (pocketStories(c).some(set => fits(set.centre, c, facing))) centre = c;
        }
        let placed = false;
        if (centre) {
            const facing = kerbFacing(centre, bayGrid) || toward;
            const scored = pocketStories(centre).map(set => ({ set, n: membersOf(set, centre, facing)?.length || 0 })).filter(o => o.n);
            const best = Math.max(0, ...scored.map(o => o.n)), sets = scored.filter(o => o.n === best).map(o => o.set);
            const set = sets.length ? sets[Math.floor(unit(`${seed}:pocket:${k}`) * sets.length)] : null;
            const bays = set ? placeSet(set, centre, facing) : null;
            if (bays) {
                pockets.push({ id: k, x: centre.x + 1, y: centre.y + 1, facing: toward, story: set.story, along: i / Math.max(1, main.length - 1), bays });
                placed = true;
            }
        }
        if (placed) {
            k++; side = -side;
            i += gap[0] + Math.floor(unit(`${seed}:pocket-gap:${k}`) * (gap[1] - gap[0] + 1));
        } else {
            i += 2;
        }
    }
    return { pins, pockets };
}
