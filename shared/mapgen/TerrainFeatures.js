import { MAT, AIR } from '../voxel/Materials.js';
import { hashString } from '../util/Rng.js';
import { planHighwayOverpass } from './HighwayOverpass.js';
import { planMetroTrack } from './MetroTrack.js';
import { planPrisonComplex } from './PrisonComplex.js';
import { planSkyscraperRooftop } from './RooftopComplex.js';
import { planSewerComplex } from './SewerComplex.js';

export const OPERATION_FLOWS = Object.freeze(['auto', 'high_to_low', 'low_to_high_to_low', 'bottom_to_top', 'top_to_bottom']);
export const FLOW_LABELS = Object.freeze({
    auto: 'Adaptive Flow',
    high_to_low: 'Hilltop -> Lower Field',
    low_to_high_to_low: 'Valley -> Ascent -> Lower Evac',
    bottom_to_top: 'Lower Basin -> Crest / Top',
    top_to_bottom: 'Upper Ridge -> Lower Compound'
});

const unit = s => (hashString(s) >>> 0) / 4294967296;

export function stairYawFor(ux, uy) {
    if (Math.abs(ux) >= Math.abs(uy)) return ux >= 0 ? 0 : Math.PI;
    return uy >= 0 ? -Math.PI / 2 : Math.PI / 2;
}

export function surfaceZAt(store, x, y, preferZ = null) {
    if (!store?.inBounds?.(x, y, 1)) return store?.datum ?? 4;
    const surfs = store.surfaces(x, y).filter(s => s.headroom >= 2 && s.info?.walkable !== false);
    if (surfs.length) {
        if (preferZ == null) return surfs[0].z;
        return surfs.reduce((a, b) => (Math.abs(b.z - preferZ) < Math.abs(a.z - preferZ) ? b : a)).z;
    }
    const top = store.topSolid(x, y);
    return top >= 0 ? top : (store.datum ?? 4);
}

export function resolveVerticalFlow(flow, family, seed = 1) {
    if (flow && flow !== 'auto' && OPERATION_FLOWS.includes(flow)) return flow;
    const byFamily = {
        canal_district: ['low_to_high_to_low', 'high_to_low'],
        hillside_avenue: ['bottom_to_top', 'top_to_bottom', 'high_to_low'],
        tunnel_pass: ['auto'],
        sewer_works: ['auto'],
        highway_overpass: ['auto'],
        highway_viaduct: ['auto'],
        metro_line: ['auto'],
        prison_complex: ['auto'],
        skyscraper_rooftop: ['auto'],
        winter_outpost: ['high_to_low', 'auto'],
        harbor: ['low_to_high_to_low', 'auto']
    }[family];
    if (!byFamily) return 'auto';
    return byFamily[Math.floor(unit(`${family}:${seed}:flow`) * byFamily.length)] || 'auto';
}

export function elevationAt(terrain, x, y, width) {
    if (!terrain?.baseDz) return 0;
    const ix = Math.max(0, Math.min(width - 1, Math.floor(x)));
    const iy = Math.max(0, Math.floor(y));
    const idx = ix + iy * width;
    return idx >= 0 && idx < terrain.baseDz.length ? (terrain.baseDz[idx] || 0) : 0;
}

export function planLotTerraces({ plot, buildings = [], flow = 'auto', seed = 1 }) {
    const { LW, LD, W, D, family, insertion, objective, lots, underground } = plot;
    const lotDz = new Int8Array(LW * LD);
    const effectiveFlow = resolveVerticalFlow(flow, family, seed);
    if (['canal_district', 'sewer_works', 'highway_overpass', 'highway_viaduct', 'metro_line', 'prison_complex', 'skyscraper_rooftop'].includes(family) || plot.picture) return lotDz;

    const wantElevation = family === 'hillside_avenue'
        || family === 'tunnel_pass'
        || (flow && flow !== 'auto' && OPERATION_FLOWS.includes(flow));
    if (!wantElevation) return lotDz;

    const minDz = underground ? 0 : -2;
    const maxStep = family === 'hillside_avenue' || family === 'tunnel_pass' ? 3 : 2;
    const insLx = Math.max(0, Math.min(LW - 1, Math.floor((insertion?.x ?? 0) / 8)));
    const insLy = Math.max(0, Math.min(LD - 1, Math.floor((insertion?.y ?? 0) / 8)));
    const objLx = objective ? objective.lx + 0.5 : (LW - 1) / 2;
    const objLy = objective ? objective.ly + 0.5 : (LD - 1) / 2;

    if (family === 'tunnel_pass') {
        const leftToRight = insLx < LW / 2;
        for (let lx = 0; lx < LW; lx++) {
            const pos = leftToRight ? lx : (LW - 1 - lx);
            const band = pos === 0 ? -2 : pos === 1 ? 0 : pos === 2 ? 2 : (pos < LW - 1 ? 3 : (LW >= 6 ? 2 : 3));
            for (let ly = 0; ly < LD; ly++) lotDz[lx + ly * LW] = band;
        }
    } else if (family === 'hillside_avenue' || effectiveFlow !== 'auto') {
        const climbX = Math.abs(objLx - insLx) >= Math.abs(objLy - insLy);
        const reverse = effectiveFlow === 'high_to_low' || effectiveFlow === 'top_to_bottom';

        if (climbX) {
            const leftToRight = insLx <= objLx ? !reverse : reverse;
            for (let lx = 0; lx < LW; lx++) {
                const pos = leftToRight ? lx : (LW - 1 - lx);
                const band = family === 'hillside_avenue'
                    ? (LW >= 7 ? (pos <= 1 ? -1 : pos <= 4 ? 1 : 3) : (pos === 0 ? -1 : pos <= 2 ? 1 : 3))
                    : (effectiveFlow === 'low_to_high_to_low' && minDz <= -2
                        ? (pos === 0 ? -2 : pos < LW - 1 ? 0 : -2)
                        : (pos < 2 ? 0 : Math.min(maxStep, 2)));
                for (let ly = 0; ly < LD; ly++) lotDz[lx + ly * LW] = band;
            }
        } else {
            const topToBottom = insLy <= objLy ? !reverse : reverse;
            for (let ly = 0; ly < LD; ly++) {
                const pos = topToBottom ? ly : (LD - 1 - ly);
                const band = family === 'hillside_avenue'
                    ? (LD >= 6 ? (pos <= 1 ? -1 : pos <= 3 ? 1 : 3) : (pos === 0 ? -1 : pos <= 2 ? 1 : 3))
                    : (effectiveFlow === 'low_to_high_to_low' && minDz <= -2
                        ? (pos === 0 ? -2 : pos < LD - 1 ? 0 : -2)
                        : (pos < 2 ? 0 : Math.min(maxStep, 2)));
                for (let lx = 0; lx < LW; lx++) lotDz[lx + ly * LW] = band;
            }
        }
    }

    const groups = new Map();
    for (const b of buildings) {
        const rootId = b.wingOf || b.id;
        if (!groups.has(rootId)) groups.set(rootId, []);
        groups.get(rootId).push(b);
    }
    for (const members of groups.values()) {
        const anchor = members.find(b => !b.wingOf) || members[0];
        const cx = Math.max(0, Math.min(LW - 1, Math.floor((anchor.x0 + anchor.w / 2) / 8)));
        const cy = Math.max(0, Math.min(LD - 1, Math.floor((anchor.y0 + anchor.d / 2) / 8)));
        const dz = lotDz[cx + cy * LW];
        for (const b of members) {
            const x0 = Math.max(0, Math.floor(b.x0 / 8));
            const x1 = Math.min(LW - 1, Math.floor((b.x0 + b.w - 1) / 8));
            const y0 = Math.max(0, Math.floor(b.y0 / 8));
            const y1 = Math.min(LD - 1, Math.floor((b.y0 + b.d - 1) / 8));
            for (let ly = y0; ly <= y1; ly++) for (let lx = x0; lx <= x1; lx++) {
                if (!lots?.[lx + ly * LW]?.road) lotDz[lx + ly * LW] = dz;
            }
        }
    }

    void W; void D;
    return lotDz;
}

export function planTerrainFeatures({ plot, ground, buildings, layers = null, play = null, flow = 'auto', seed = 1, lotDz = null }) {
    const { W, D, LW, LD, family, lots } = plot;
    const effectiveFlow = resolveVerticalFlow(flow, family, seed);
    const terraces = lotDz || planLotTerraces({ plot, buildings, flow: effectiveFlow, seed });
    const insLx = Math.max(0, Math.min(LW - 1, Math.floor((plot.insertion?.x ?? 0) / 8)));
    const insLy = Math.max(0, Math.min(LD - 1, Math.floor((plot.insertion?.y ?? 0) / 8)));
    const roadDz = family === 'tunnel_pass'
        ? 0
        : family === 'hillside_avenue'
            ? 1
            : (lots?.[insLx + insLy * LW]?.road ? terraces[insLx + insLy * LW] : 0);

    const baseDz = new Int8Array(W * D);
    for (let ly = 0; ly < LD; ly++) for (let lx = 0; lx < LW; lx++) {
        const v = terraces[lx + ly * LW];
        if (!v) continue;
        for (let dy = 0; dy < 8; dy++) for (let dx = 0; dx < 8; dx++) {
            const x = lx * 8 + dx, y = ly * 8 + dy;
            if (x < W && y < D) baseDz[x + y * W] = v;
        }
    }

    const nearBuilding = (x, y, pad = 1) => buildings.some(b =>
        x >= b.x0 - pad && x <= b.x0 + b.w - 1 + pad && y >= b.y0 - pad && y <= b.y0 + b.d - 1 + pad
    );
    const layerBlocked = (x, y, pad = 2) => {
        if (!layers) return false;
        const pts = [...(layers.openings || []).flatMap(o => [o.from, o.to]), ...(layers.entrances || []), layers.drop].filter(Boolean);
        return pts.some(p => Math.abs(p.x - x) <= pad && Math.abs(p.y - y) <= pad);
    };
    const roadMask = new Uint8Array(W * D);
    for (const lot of lots || []) if (lot.road) {
        for (let dy = 0; dy < 8; dy++) for (let dx = 0; dx < 8; dx++) {
            if (lot.x0 + dx < W && lot.y0 + dy < D) roadMask[(lot.x0 + dx) + (lot.y0 + dy) * W] = 1;
        }
    }

    const features = [];
    const slopeMask = new Uint8Array(W * D);
    const protectMask = new Uint8Array(W * D);
    const markSlope = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < D) slopeMask[x + y * W] = 1; };
    const markProtect = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < D) protectMask[x + y * W] = 1; };
    const playRouteSet = new Set();
    const flankSet = new Set();
    if (play) {
        for (const p of play.main?.path || []) playRouteSet.add(`${p.x},${p.y}`);
        for (const f of play.flanks || []) for (const fp of f.path || []) {
            const fx = Array.isArray(fp) ? fp[0] : fp.x;
            const fy = Array.isArray(fp) ? fp[1] : fp.y;
            playRouteSet.add(`${fx},${fy}`);
            flankSet.add(`${fx},${fy}`);
        }
    }
    const routeScore = (x, y) => {
        if (playRouteSet.has(`${x},${y}`)) return 10;
        let best = 999;
        for (const k of playRouteSet) {
            const [rx, ry] = k.split(',').map(Number);
            const d = Math.abs(rx - x) + Math.abs(ry - y);
            if (d < best) best = d;
        }
        return -best;
    };
    const prison = plot.prison ? (plot.prisonPlan || planPrisonComplex(plot, seed)) : null;
    const rooftop = plot.rooftop ? (plot.rooftopPlan || planSkyscraperRooftop(plot, seed)) : null;
    const sewer = plot.sewer ? (plot.sewerPlan || planSewerComplex(plot, seed)) : null;
    if (prison || rooftop || sewer) {
        const dz0 = new Int8Array(W * D);
        return {
            version: 2,
            family,
            flow: effectiveFlow,
            requestedFlow: flow || 'auto',
            roadDz: 0,
            lotDz: terraces,
            baseDz: dz0,
            slopeMask: new Uint8Array(W * D),
            features: [],
            overpass: null,
            metro: null,
            prison,
            rooftop,
            sewer,
            highPad: null,
            lowerPad: null,
            flankSet: new Set(),
            stairSolid: new Set(),
            stairApproach: new Set(),
            climbTops: new Set(),
            climbFeet: new Set(),
            protectedCoords: []
        };
    }

    const overpass = planHighwayOverpass(plot);
    if (overpass) {
        for (const [ox, oy] of overpass.protectedCoords || []) { markSlope(ox, oy); markProtect(ox, oy); }
    }
    const metro = planMetroTrack(plot);
    if (metro) {
        for (const [mx, my] of metro.protectedCoords || []) { markSlope(mx, my); markProtect(mx, my); }
    }

    const lotAt = (lx, ly) => (lx >= 0 && ly >= 0 && lx < LW && ly < LD ? lots[lx + ly * LW] : null);
    const isTunnelLot = lot => Boolean(lot?.road && (terraces[lot.lx + lot.ly * LW] - roadDz >= 3));
    const lotEffectiveDz = lot => {
        const nat = terraces[lot.lx + lot.ly * LW];
        if (!lot.road) return nat;
        return nat - roadDz >= 3 ? nat : roadDz;
    };
    const overpassRows = overpass ? [overpass.y0, overpass.y1] : null;
    const inSpanY = y => (overpassRows && y >= overpassRows[0] - 1 && y <= overpassRows[1] + 1)
        || (metro && y >= metro.y0 - 1 && y <= metro.y1 + 1);
    const stairSolid = new Set();
    const stairApproach = new Set();
    const climbTops = new Set();
    const climbFeet = new Set();

    for (const lot of lots || []) {
        if (!lot.road) continue;
        const natDz = terraces[lot.lx + lot.ly * LW];
        const road = lot.road;
        const straightX = (road.e || road.w) && !road.n && !road.s;
        const straightY = (road.n || road.s) && !road.e && !road.w;
        if (natDz < roadDz) {
            const climbs = [];
            if (roadDz - natDz >= 2) {
                const pierCoords = straightX
                    ? [[1, 1], [1, 6], [5, 1], [5, 6]]
                    : straightY
                        ? [[1, 1], [6, 1], [1, 5], [6, 5]]
                        : [[1, 1], [6, 1], [1, 6], [6, 6]];
                const bySide = new Map();
                for (const [cx, cy] of pierCoords) {
                    const bx = lot.x0 + cx, by = lot.y0 + cy;
                    if (bx < 1 || by < 1 || bx >= W - 1 || by >= D - 1) continue;
                    for (const [dx, dy, tag] of [[0, -1, 'n'], [0, 1, 's'], [-1, 0, 'w'], [1, 0, 'e']]) {
                        const ncx = cx + dx, ncy = cy + dy;
                        if (ncx < 0 || ncy < 0 || ncx >= 8 || ncy >= 8) continue;
                        if (isAsphaltCell(road, ncx, ncy) || isShoulderCell(road, ncx, ncy)) continue;
                        const lx2 = lot.x0 + ncx, ly2 = lot.y0 + ncy;
                        if (lx2 < 1 || ly2 < 1 || lx2 >= W - 1 || ly2 >= D - 1) continue;
                        if (nearBuilding(lx2, ly2, 0) || nearBuilding(bx, by, 0) || layerBlocked(lx2, ly2, 1)) continue;
                        if (inSpanY(ly2) || inSpanY(by)) continue;
                        const adjLot = (ncx === 0 && !road.w) ? lotAt(lot.lx - 1, lot.ly)
                            : (ncx === 7 && !road.e) ? lotAt(lot.lx + 1, lot.ly)
                            : (ncy === 0 && !road.n) ? lotAt(lot.lx, lot.ly - 1)
                            : (ncy === 7 && !road.s) ? lotAt(lot.lx, lot.ly + 1) : null;
                        if (adjLot?.road) continue;
                        const cand = { x: lx2, y: ly2, backX: bx, backY: by, dzLow: natDz, dzHigh: roadDz, score: routeScore(lx2, ly2) };
                        if (!bySide.has(tag) || cand.score > bySide.get(tag).score) bySide.set(tag, cand);
                    }
                }
                for (const c of bySide.values()) {
                    if (climbTops.has(`${c.backX},${c.backY}`) || climbFeet.has(`${c.x},${c.y}`)) continue;
                    climbs.push({ x: c.x, y: c.y, backX: c.backX, backY: c.backY, dzLow: c.dzLow, dzHigh: c.dzHigh });
                    climbTops.add(`${c.backX},${c.backY}`);
                    climbFeet.add(`${c.x},${c.y}`);
                    markSlope(c.x, c.y);
                    markProtect(c.x, c.y);
                    markProtect(c.backX, c.backY);
                }
            }
            features.push({
                kind: 'road_scaffold',
                lx: lot.lx, ly: lot.ly, x0: lot.x0, y0: lot.y0,
                roadDz, groundDz: natDz, road: lot.road, climbs
            });
            for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
                if (!isAsphaltCell(lot.road, cx, cy) && !isShoulderCell(lot.road, cx, cy)) markSlope(lot.x0 + cx, lot.y0 + cy);
            }
        } else if (natDz - roadDz >= 3) {
            features.push({
                kind: 'road_tunnel',
                lx: lot.lx, ly: lot.ly, x0: lot.x0, y0: lot.y0,
                roadDz, roofDz: natDz, road: lot.road,
                portals: {
                    w: !!lot.road.w && !isTunnelLot(lotAt(lot.lx - 1, lot.ly)),
                    e: !!lot.road.e && !isTunnelLot(lotAt(lot.lx + 1, lot.ly)),
                    n: !!lot.road.n && !isTunnelLot(lotAt(lot.lx, lot.ly - 1)),
                    s: !!lot.road.s && !isTunnelLot(lotAt(lot.lx, lot.ly + 1))
                }
            });
            for (let dy = 0; dy < 8; dy++) for (let dx = 0; dx < 8; dx++) {
                if (isShoulderCell(lot.road, dx, dy) || (!isAsphaltCell(lot.road, dx, dy) && !isShoulderCell(lot.road, dx, dy))) {
                    markSlope(lot.x0 + dx, lot.y0 + dy);
                }
            }
        } else if (natDz > roadDz) {
            const climbs = [];
            if (natDz - roadDz >= 2) {
                const pickSide = (specs) => {
                    let best = null;
                    for (const [cx, cy, bx, by, ox, oy] of specs) {
                        const lx2 = lot.x0 + cx, ly2 = lot.y0 + cy;
                        const rx = lot.x0 + bx, ry = lot.y0 + by;
                        const gx = lot.x0 + ox, gy = lot.y0 + oy;
                        if (lx2 < 1 || ly2 < 1 || lx2 >= W - 1 || ly2 >= D - 1) continue;
                        if (rx < 1 || ry < 1 || rx >= W - 1 || ry >= D - 1) continue;
                        if (gx < 1 || gy < 1 || gx >= W - 1 || gy >= D - 1) continue;
                        if (nearBuilding(rx, ry, 0) || nearBuilding(gx, gy, 0) || nearBuilding(lx2, ly2, 0)) continue;
                        if (layerBlocked(lx2, ly2, 1) || inSpanY(ly2) || inSpanY(ry)) continue;
                        const nLot = lotAt(Math.floor(gx / 8), Math.floor(gy / 8));
                        if (!nLot || nLot.road || lotEffectiveDz(nLot) < natDz - 1) continue;
                        const sc = routeScore(lx2, ly2) + (cx === 2 || cx === 5 || cy === 2 || cy === 5 ? 0.5 : 0);
                        if (!best || sc > best.score) best = { x: lx2, y: ly2, backX: rx, backY: ry, dzLow: roadDz, dzHigh: natDz, score: sc };
                    }
                    if (best && !climbTops.has(`${best.backX},${best.backY}`) && !climbFeet.has(`${best.x},${best.y}`)) {
                        climbs.push({ x: best.x, y: best.y, backX: best.backX, backY: best.backY, dzLow: best.dzLow, dzHigh: best.dzHigh });
                        climbTops.add(`${best.backX},${best.backY}`);
                        climbFeet.add(`${best.x},${best.y}`);
                        markSlope(best.x, best.y);
                        markProtect(best.x, best.y);
                        markProtect(best.backX, best.backY);
                    }
                };
                if (straightX) {
                    pickSide([2, 5, 3, 4, 1, 6].map(cx => [cx, 1, cx, 0, cx, -1]));
                    pickSide([2, 5, 3, 4, 1, 6].map(cx => [cx, 6, cx, 7, cx, 8]));
                } else if (straightY) {
                    pickSide([2, 5, 3, 4, 1, 6].map(cy => [1, cy, 0, cy, -1, cy]));
                    pickSide([2, 5, 3, 4, 1, 6].map(cy => [6, cy, 7, cy, 8, cy]));
                } else {
                    const jSpecs = [];
                    for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
                        if (!isShoulderCell(road, cx, cy)) continue;
                        for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
                            const bx = cx + dx, by = cy + dy;
                            if (bx < 0 || by < 0 || bx >= 8 || by >= 8) continue;
                            if (isAsphaltCell(road, bx, by) || isShoulderCell(road, bx, by)) continue;
                            jSpecs.push([cx, cy, bx, by, bx + dx, by + dy]);
                        }
                    }
                    pickSide(jSpecs);
                }
            }
            features.push({
                kind: 'road_cutout',
                lx: lot.lx, ly: lot.ly, x0: lot.x0, y0: lot.y0,
                roadDz, bankDz: natDz, road: lot.road, climbs
            });
            for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
                if (!isAsphaltCell(lot.road, cx, cy) && !isShoulderCell(lot.road, cx, cy)) markSlope(lot.x0 + cx, lot.y0 + cy);
            }
        }
    }

    const seenSeam = new Set();
    for (let ly = 0; ly < LD; ly++) for (let lx = 0; lx < LW; lx++) {
        const a = lotAt(lx, ly); if (!a || a.void) continue;
        const za = lotEffectiveDz(a);
        for (const [dx, dy, axis] of [[1, 0, 'x'], [0, 1, 'y']]) {
            const bx = lx + dx, by = ly + dy;
            const b = lotAt(bx, by); if (!b || b.void) continue;
            if ((a.road && b.road) || isTunnelLot(a) || isTunnelLot(b)
                || (a.road && terraces[a.lx + a.ly * LW] !== roadDz)
                || (b.road && terraces[b.lx + b.ly * LW] !== roadDz)) continue;
            const zb = lotEffectiveDz(b);
            if (za === zb) continue;
            const seamKey = `${lx},${ly}->${bx},${by}`;
            if (seenSeam.has(seamKey)) continue;
            seenSeam.add(seamKey);

            const highLot = za > zb ? a : b;
            const lowLot = za > zb ? b : a;
            const zLow = Math.min(za, zb);
            const zHigh = Math.max(za, zb);
            const steps = Math.min(4, zHigh - zLow);

            const ux = Math.sign(highLot.lx - lowLot.lx);
            const uy = Math.sign(highLot.ly - lowLot.ly);
            const yaw = stairYawFor(ux, uy);

            const stairs = [], rails = [], ladders = [], landings = [];
            if (highLot.road || lowLot.road) {
                if (zHigh - zLow === 2) {
                    for (const t of [3, 4, 2, 5, 1]) {
                        const flight = [];
                        for (const i of [t, t + 1]) {
                            const hx = axis === 'x' ? highLot.x0 + (ux > 0 ? 0 : 7) : highLot.x0 + i;
                            const hy = axis === 'y' ? highLot.y0 + (uy > 0 ? 0 : 7) : highLot.y0 + i;
                            const road = highLot.road ? highLot : lowLot;
                            const rx = highLot.road ? hx : hx - ux, ry = highLot.road ? hy : hy - uy;
                            if (isAsphaltCell(road.road, rx - road.x0, ry - road.y0)) break;
                            const start = highLot.road ? -2 : 0;
                            for (let j = -1; j <= 2; j++) {
                                const x = hx + (start + j) * ux, y = hy + (start + j) * uy;
                                const k = `${x},${y}`, cell = x + y * W;
                                const step = j === 0 || j === 1;
                                if (nearBuilding(x, y, 0) || layerBlocked(x, y, 1) || stairSolid.has(k) ||
                                    stairApproach.has(k) || climbTops.has(k) || climbFeet.has(k) || slopeMask[cell] ||
                                    ground?.cls?.[cell] === 'driveway' || (step && roadMask[cell])) break;
                                flight.push({x, y, k, step, dz: zLow + j + 1});
                            }
                        }
                        if (flight.length !== 8) continue;
                        for (const {x, y, k, step, dz} of flight) {
                            if (step) {
                                stairs.push({x, y, dz, yaw});
                                stairSolid.add(k);
                                markSlope(x, y);
                            } else stairApproach.add(k);
                            markProtect(x, y);
                        }
                        break;
                    }
                }
                if (zHigh - zLow >= 2) {
                    for (const t of [2, 5, 1, 6]) {
                        const edgeX = axis === 'x' ? (ux > 0 ? highLot.x0 : highLot.x0 + 7) : highLot.x0 + t;
                        const edgeY = axis === 'y' ? (uy > 0 ? highLot.y0 : highLot.y0 + 7) : highLot.y0 + t;
                        const lx2 = axis === 'x' ? (ux > 0 ? highLot.x0 - 1 : highLot.x0 + 8) : highLot.x0 + t;
                        const ly2 = axis === 'y' ? (uy > 0 ? highLot.y0 - 1 : highLot.y0 + 8) : highLot.y0 + t;
                        if (nearBuilding(edgeX, edgeY, 0) || nearBuilding(lx2, ly2, 0) || layerBlocked(lx2, ly2, 1)) continue;
                        if (highLot.road && isAsphaltCell(highLot.road, edgeX - highLot.x0, edgeY - highLot.y0)) continue;
                        if (lowLot.road && isAsphaltCell(lowLot.road, lx2 - lowLot.x0, ly2 - lowLot.y0)) continue;
                        if (climbTops.has(`${edgeX},${edgeY}`) || climbFeet.has(`${lx2},${ly2}`) ||
                            [`${edgeX},${edgeY}`, `${lx2},${ly2}`].some(k => stairSolid.has(k) || stairApproach.has(k))) continue;
                        ladders.push({ x: lx2, y: ly2, backX: edgeX, backY: edgeY, dzLow: zLow, dzHigh: zHigh });
                        climbTops.add(`${edgeX},${edgeY}`);
                        climbFeet.add(`${lx2},${ly2}`);
                        markSlope(lx2, ly2);
                        markProtect(lx2, ly2);
                        markProtect(edgeX, edgeY);
                        break;
                    }
                }
                if (!highLot.road) {
                    for (let t = 0; t < 8; t++) {
                        const edgeX = axis === 'x' ? (ux > 0 ? highLot.x0 : highLot.x0 + 7) : highLot.x0 + t;
                        const edgeY = axis === 'y' ? (uy > 0 ? highLot.y0 : highLot.y0 + 7) : highLot.y0 + t;
                        if (climbTops.has(`${edgeX},${edgeY}`) || nearBuilding(edgeX, edgeY, 0) || roadMask[edgeX + edgeY * W] || layerBlocked(edgeX, edgeY, 1)) continue;
                        rails.push({ x: edgeX, y: edgeY, dz: zHigh });
                    }
                }
                if (stairs.length || rails.length || ladders.length) {
                    features.push({ kind: 'terrace_edge', zLow, zHigh, yaw, stairs, rails, ladders, landings });
                }
                continue;
            }

            let widthStair = 2;
            let candidates = [];
            const searchStairs = (widths, tMin, tMaxFn, allowDriveway) => {
                for (const wCand of widths) {
                    const found = [];
                    for (let t = tMin; t <= tMaxFn(wCand); t++) {
                        let ok = true;
                        for (let k = 0; k < wCand && ok; k++) {
                            const tx = axis === 'x' ? (ux > 0 ? highLot.x0 : highLot.x0 + 7) : lowLot.x0 + t + k;
                            const ty = axis === 'y' ? (uy > 0 ? highLot.y0 : highLot.y0 + 7) : lowLot.y0 + t + k;
                            const txIn = tx + ux, tyIn = ty + uy;
                            if (tx < 1 || ty < 1 || tx >= W - 1 || ty >= D - 1 || txIn < 1 || tyIn < 1 || txIn >= W - 1 || tyIn >= D - 1) { ok = false; break; }
                            if (nearBuilding(tx, ty, 0) || nearBuilding(txIn, tyIn, 0) || layerBlocked(tx, ty, 1)
                                || roadMask[tx + ty * W] || roadMask[txIn + tyIn * W]
                                || stairSolid.has(`${tx},${ty}`) || stairSolid.has(`${txIn},${tyIn}`)
                                || stairApproach.has(`${tx},${ty}`) || (!allowDriveway && ground?.cls?.[tx + ty * W] === 'driveway')) { ok = false; break; }
                            for (let step = 0; step < steps + 2 && ok; step++) {
                                const sx = axis === 'x' ? (ux > 0 ? highLot.x0 - 1 - step : highLot.x0 + 8 + step) : lowLot.x0 + t + k;
                                const sy = axis === 'y' ? (uy > 0 ? highLot.y0 - 1 - step : highLot.y0 + 8 + step) : lowLot.y0 + t + k;
                                if (sx < 1 || sy < 1 || sx >= W - 1 || sy >= D - 1) { ok = false; break; }
                                if (nearBuilding(sx, sy, 0) || layerBlocked(sx, sy, 1) || roadMask[sx + sy * W] || stairSolid.has(`${sx},${sy}`)) ok = false;
                                if (step < steps && stairApproach.has(`${sx},${sy}`)) ok = false;
                                const aLot = lotAt(Math.floor(sx / 8), Math.floor(sy / 8));
                                if (!aLot || aLot.road || lotEffectiveDz(aLot) !== zLow) ok = false;
                                if (!allowDriveway && step < steps && ground?.cls?.[sx + sy * W] === 'driveway') ok = false;
                            }
                        }
                        if (ok) found.push(t);
                    }
                    if (found.length) { widthStair = wCand; candidates = found; return true; }
                }
                return false;
            };
            if (!searchStairs([2, 3], 2, wCand => 6 - wCand, false)) {
                if (!searchStairs([2, 3], 1, wCand => 7 - wCand, false)) {
                    searchStairs([2, 1], 0, wCand => 8 - wCand, true);
                }
            }
            const candidateScore = t => {
                let hits = 0;
                for (let k = 0; k < widthStair; k++) {
                    const edgeX = axis === 'x' ? (ux > 0 ? highLot.x0 : highLot.x0 + 7) : highLot.x0 + t + k;
                    const edgeY = axis === 'y' ? (uy > 0 ? highLot.y0 : highLot.y0 + 7) : highLot.y0 + t + k;
                    if (playRouteSet.has(`${edgeX},${edgeY}`)) hits += 4;
                    for (let step = 0; step < steps; step++) {
                        const sx = axis === 'x' ? (ux > 0 ? highLot.x0 - 1 - step : highLot.x0 + 8 + step) : highLot.x0 + t + k;
                        const sy = axis === 'y' ? (uy > 0 ? highLot.y0 - 1 - step : highLot.y0 + 8 + step) : highLot.y0 + t + k;
                        if (playRouteSet.has(`${sx},${sy}`)) hits += 2;
                    }
                }
                return hits;
            };
            let stairStart = null;
            if (candidates.length) {
                const scored = candidates.map(t => ({ t, s: candidateScore(t) })).sort((p, q) => q.s - p.s);
                if (scored[0].s > 0) stairStart = scored[0].t;
                else stairStart = candidates[Math.floor(unit(`${seed}:stair:${seamKey}`) * candidates.length)];
            }
            const stairOffsets = new Set(stairStart != null ? Array.from({ length: widthStair }, (_, k) => stairStart + k) : []);

            const ladderOffsets = new Set();
            if (zHigh - zLow >= 2) {
                for (const t of [1, 6]) {
                    if (stairOffsets.has(t) || stairOffsets.has(t - 1) || stairOffsets.has(t + 1)) continue;
                    const edgeX = axis === 'x' ? (ux > 0 ? highLot.x0 : highLot.x0 + 7) : highLot.x0 + t;
                    const edgeY = axis === 'y' ? (uy > 0 ? highLot.y0 : highLot.y0 + 7) : highLot.y0 + t;
                    const lx2 = axis === 'x' ? (ux > 0 ? highLot.x0 - 1 : highLot.x0 + 8) : highLot.x0 + t;
                    const ly2 = axis === 'y' ? (uy > 0 ? highLot.y0 - 1 : highLot.y0 + 8) : highLot.y0 + t;
                    if (!nearBuilding(edgeX, edgeY, 1) && !nearBuilding(lx2, ly2, 1) && !roadMask[lx2 + ly2 * W] && !roadMask[edgeX + edgeY * W]
                        && !stairSolid.has(`${lx2},${ly2}`) && !stairApproach.has(`${lx2},${ly2}`) && !stairApproach.has(`${edgeX},${edgeY}`)
                        && !climbTops.has(`${edgeX},${edgeY}`) && !climbFeet.has(`${lx2},${ly2}`)
                        && !layerBlocked(lx2, ly2, 1) && !layerBlocked(edgeX, edgeY, 1) && ground?.cls?.[lx2 + ly2 * W] !== 'driveway') {
                        ladderOffsets.add(t);
                        ladders.push({ x: lx2, y: ly2, backX: edgeX, backY: edgeY, dzLow: zLow, dzHigh: zHigh });
                        climbTops.add(`${edgeX},${edgeY}`);
                        climbFeet.add(`${lx2},${ly2}`);
                        markSlope(lx2, ly2);
                        markProtect(lx2, ly2);
                        markProtect(edgeX, edgeY);
                        if (ladderOffsets.size >= 1) break;
                    }
                }
            }
            for (let t = 0; t < 8; t++) {
                const edgeX = axis === 'x' ? (ux > 0 ? highLot.x0 : highLot.x0 + 7) : highLot.x0 + t;
                const edgeY = axis === 'y' ? (uy > 0 ? highLot.y0 : highLot.y0 + 7) : highLot.y0 + t;
                if (stairOffsets.has(t)) {
                    stairApproach.add(`${edgeX},${edgeY}`);
                    stairApproach.add(`${edgeX + ux},${edgeY + uy}`);
                    markProtect(edgeX, edgeY);
                    markProtect(edgeX + ux, edgeY + uy);
                    for (let step = 0; step < steps; step++) {
                        const sx = axis === 'x' ? (ux > 0 ? highLot.x0 - 1 - step : highLot.x0 + 8 + step) : highLot.x0 + t;
                        const sy = axis === 'y' ? (uy > 0 ? highLot.y0 - 1 - step : highLot.y0 + 8 + step) : highLot.y0 + t;
                        stairs.push({ x: sx, y: sy, dz: zHigh - step, yaw });
                        stairSolid.add(`${sx},${sy}`);
                        markSlope(sx, sy);
                        markProtect(sx, sy);
                    }
                    for (let aStep = steps; aStep < steps + 2; aStep++) {
                        const ax = axis === 'x' ? (ux > 0 ? highLot.x0 - 1 - aStep : highLot.x0 + 8 + aStep) : highLot.x0 + t;
                        const ay = axis === 'y' ? (uy > 0 ? highLot.y0 - 1 - aStep : highLot.y0 + 8 + aStep) : highLot.y0 + t;
                        stairApproach.add(`${ax},${ay}`);
                        markProtect(ax, ay);
                    }
                } else if (!ladderOffsets.has(t) && !stairSolid.has(`${edgeX},${edgeY}`) && !stairApproach.has(`${edgeX},${edgeY}`)
                    && !climbTops.has(`${edgeX},${edgeY}`) && !nearBuilding(edgeX, edgeY, 0) && !roadMask[edgeX + edgeY * W]
                    && ground?.cls?.[edgeX + edgeY * W] !== 'driveway' && !layerBlocked(edgeX, edgeY, 1)) {
                    rails.push({ x: edgeX, y: edgeY, dz: zHigh });
                }
            }
            if (stairs.length || rails.length || ladders.length || landings.length) {
                features.push({ kind: 'terrace_edge', zLow, zHigh, yaw, stairs, rails, ladders, landings });
            }
        }
    }

    const wantDitch = family === 'canal_district' || family === 'sewer_works' || family === 'highway_viaduct'
        || (!layers && ['industrial', 'harbor'].includes(family) && unit(`${family}:${seed}:ditch`) < 0.45);
    if (wantDitch) {
        const isSewer = family === 'sewer_works';
        const midY = Math.floor(D / 2);
        const widthTry = isSewer ? [6, 5, 4] : [7, 6, 5];
        let bestRow = null, ditchW = 6;
        const depth = Math.min(3, Math.max(1, (plot.datum ?? 4) - 1));
        const hitsProtectedRow = (cand, wCand) => {
            if (plot.overpass && cand + wCand >= plot.mainRow * 8 - 1 && cand <= plot.mainRow * 8 + 8) return true;
            if (plot.insertion && cand - 2 <= plot.insertion.y && cand + wCand + 1 >= plot.insertion.y) return true;
            return false;
        };

        for (const wCand of widthTry) {
            for (let off = 0; off <= Math.floor(D / 2); off++) {
                for (const cand of [midY - off, midY + off]) {
                    if (cand < 4 || cand + wCand > D - 5 || hitsProtectedRow(cand, wCand)) continue;
                    let sx0 = W, sx1 = -1;
                    let cur0 = -1;
                    for (let x = 2; x <= W - 2; x++) {
                        let colOk = x <= W - 3;
                        for (let dy = -1; dy <= wCand && colOk; dy++) {
                            if (nearBuilding(x, cand + dy, 1) || layerBlocked(x, cand + dy, 1) || slopeMask[x + (cand + dy) * W] || ground?.mat?.[x + (cand + dy) * W] === 'air') colOk = false;
                        }
                        if (colOk) {
                            if (cur0 < 0) cur0 = x;
                        } else if (cur0 >= 0) {
                            if ((x - 1) - cur0 > sx1 - sx0) { sx0 = cur0; sx1 = x - 1; }
                            cur0 = -1;
                        }
                    }
                    if (sx1 - sx0 >= (isSewer ? 32 : 20)) { bestRow = { row: cand, x0: sx0, x1: sx1 }; ditchW = wCand; break; }
                }
                if (bestRow != null) break;
            }
            if (bestRow != null) break;
        }
        if (bestRow != null) {
            const spanRow = bestRow.row, spanX0 = bestRow.x0, spanX1 = bestRow.x1;
            const bridges = [];
            let x = Math.max(3, spanX0 + 1);
            while (x < Math.min(W - 4, spanX1 - 1)) {
                if (roadMask[x + spanRow * W]) {
                    let end = x;
                    while (end + 1 < Math.min(W - 3, spanX1) && roadMask[(end + 1) + spanRow * W]) end++;
                    const mid = Math.floor((x + end) / 2);
                    const bw = Math.min(4, Math.max(3, end - x + 1));
                    bridges.push({ x0: Math.max(spanX0 + 2, Math.min(spanX1 - 1 - bw, mid - Math.floor(bw / 2))), w: bw });
                    x = end + 1;
                } else x++;
            }
            if (!bridges.length) {
                bridges.push(
                    { x0: Math.max(spanX0 + 2, Math.floor(spanX0 + (spanX1 - spanX0) * 0.28)), w: 3 },
                    { x0: Math.min(spanX1 - 5, Math.floor(spanX0 + (spanX1 - spanX0) * 0.68)), w: 3 }
                );
            }
            const finalX0 = isSewer ? 1 : spanX0, finalX1 = isSewer ? W - 2 : spanX1;
            features.push({
                kind: 'canal', axis: 'x', y0: spanRow, width: ditchW, x0: finalX0, x1: finalX1,
                bridges: bridges.slice(0, 3), depth, mainRow: plot.mainRow ?? null, sewer: isSewer
            });
            for (let cx = finalX0; cx <= finalX1; cx++) {
                for (let dy = -1; dy <= ditchW; dy++) { markSlope(cx, spanRow + dy); markProtect(cx, spanRow + dy); }
            }
        } else if (!plot.overpass && plot.mainRow != null && (family === 'canal_district' || isSewer)) {
            const y0 = plot.mainRow * 8 + 1;
            const dW = 6;
            const insX = plot.insertion?.x ?? 3;
            const x0 = insX < W / 2 ? Math.max(2, insX + 7) : 2;
            const x1 = insX < W / 2 ? W - 3 : Math.min(W - 3, insX - 7);
            if (x1 - x0 >= 16) {
                const bridges = [];
                const pushBridge = bx0 => {
                    const cx0 = Math.max(x0 + 2, Math.min(x1 - 4, bx0));
                    if (!bridges.some(b => Math.abs(b.x0 - cx0) < 4)) bridges.push({ x0: cx0, w: 3 });
                };
                for (const col of plot.crossCols || []) {
                    const bx = col * 8 + 2;
                    if (bx >= x0 + 2 && bx <= x1 - 4) pushBridge(bx);
                }
                if (bridges.length < 2) pushBridge(x0 + Math.floor((x1 - x0) * 0.35));
                if (bridges.length < 2) pushBridge(x0 + Math.floor((x1 - x0) * 0.72));
                features.push({
                    kind: 'canal', axis: 'x', y0, width: dW, x0, x1,
                    bridges: bridges.slice(0, 3), depth, mainRow: plot.mainRow ?? null, sewer: isSewer
                });
                for (let cx = x0; cx <= x1; cx++) {
                    for (let dy = -1; dy <= dW; dy++) { markSlope(cx, y0 + dy); markProtect(cx, y0 + dy); }
                }
            }
        } else if (plot.overpass && family === 'highway_viaduct') {
            const insX = plot.insertion?.x ?? 3;
            const col = (plot.crossCols || []).find(c => Math.abs(c * 8 + 3 - insX) >= 7) ?? (plot.crossCols || [])[0];
            if (col != null) {
                const cx0 = col * 8 + 2;
                const dW = 4;
                const y0 = 2, y1 = D - 3;
                const bridges = [];
                if (plot.mainRow != null) {
                    bridges.push({ y0: plot.mainRow * 8 + 1, w: 6 });
                    const nBr = plot.mainRow * 8 - 8;
                    if (nBr >= y0 + 2) bridges.push({ y0: nBr, w: 3 });
                    const sBr = plot.mainRow * 8 + 10;
                    if (sBr + 3 <= y1 - 2) bridges.push({ y0: sBr, w: 3 });
                } else {
                    bridges.push({ y0: Math.max(4, Math.floor(D * 0.3)), w: 3 }, { y0: Math.min(D - 8, Math.floor(D * 0.65)), w: 3 });
                }
                features.push({
                    kind: 'canal', axis: 'y', x0: cx0, width: dW, y0, y1,
                    bridges: bridges.slice(0, 3), depth, mainRow: plot.mainRow ?? null, sewer: false
                });
                for (let cy = y0; cy <= y1; cy++) {
                    for (let dx = -1; dx <= dW; dx++) { markSlope(cx0 + dx, cy); markProtect(cx0 + dx, cy); }
                }
            }
        }
    }

    const findPad = targetDz => {
        let best = null;
        for (const lot of lots || []) {
            if (lot.road || lot.void) continue;
            if (terraces[lot.lx + lot.ly * LW] !== targetDz) continue;
            const x0 = lot.x0 + 2, y0 = lot.y0 + 2, x1 = lot.x0 + 5, y1 = lot.y0 + 5;
            let ok = x1 < W - 1 && y1 < D - 1;
            for (let y = y0; y <= y1 && ok; y++) for (let x = x0; x <= x1 && ok; x++) {
                if (nearBuilding(x, y, 0) || slopeMask[x + y * W] || layerBlocked(x, y, 1) || ground?.mat?.[x + y * W] === 'air') ok = false;
            }
            if (ok) { best = { x0, y0, x1, y1, dz: targetDz }; break; }
        }
        return best;
    };
    const maxDz = Math.max(...terraces), minPlannedDz = Math.min(...terraces);
    const highPad = maxDz > 0 ? findPad(maxDz) : null;
    const lowerPad = minPlannedDz < 0 ? findPad(minPlannedDz) : (family === 'hillside_avenue' ? findPad(0) : null);

    const protectedCoords = [];
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        if (protectMask[x + y * W]) protectedCoords.push([x, y]);
    }
    for (const pad of [highPad, lowerPad]) if (pad) {
        for (let y = pad.y0 + 1; y <= pad.y1 - 1; y++) for (let x = pad.x0 + 1; x <= pad.x1 - 1; x++) {
            protectedCoords.push([x, y]);
        }
    }

    return {
        version: 2,
        family,
        flow: effectiveFlow,
        requestedFlow: flow || 'auto',
        roadDz,
        lotDz: terraces,
        baseDz,
        slopeMask,
        features,
        overpass,
        metro,
        highPad,
        lowerPad,
        flankSet,
        stairSolid,
        stairApproach,
        climbTops,
        climbFeet,
        protectedCoords
    };
}

export function compileTerrainBase(m, terrain, layout, mats) {
    if (!terrain?.baseDz || terrain.prison || terrain.rooftop || terrain.sewer) return;
    const s = m.store, G = m.G, W = layout.width, D = layout.depth;
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        const dz = terrain.baseDz[x + y * W] || 0;
        if (!dz) continue;
        const matKey = mats[x + y * W];
        if (!matKey || matKey === 'air') continue;
        const gz = Math.max(1, G + dz);
        s.set(x, y, 0, MAT.bedrock);
        for (let z = 1; z < gz; z++) s.set(x, y, z, MAT.concrete);
        s.set(x, y, gz, MAT[matKey] ?? MAT.concrete);
        for (let z = gz + 1; z <= G + 4 && z < s.height; z++) s.set(x, y, z, AIR);
    }
}

const isAsphaltCell = (road, cx, cy) => {
    const any = road.n || road.e || road.s || road.w;
    const bx = cy >= 2 && cy <= 5, by = cx >= 2 && cx <= 5;
    return Boolean(any && ((bx && ((cx < 2 && road.w) || (cx > 5 && road.e) || by)) || (by && ((cy < 2 && road.n) || (cy > 5 && road.s) || bx))));
};

const isShoulderCell = (road, cx, cy) => {
    if (isAsphaltCell(road, cx, cy)) return false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (nx >= 0 && ny >= 0 && nx < 8 && ny < 8 && isAsphaltCell(road, nx, ny)) return true;
    }
    return false;
};

export function compileTerrainFeatures(m, terrain, layout) {
    if (!terrain) return null;
    const s = m.store, G = m.G, W = layout.width, D = layout.depth;
    if (terrain.prison || terrain.rooftop || terrain.sewer) {
        terrain.dz = new Array(W * D).fill(0);
        terrain.kindMap = new Array(W * D).fill('flat');
        terrain.ladders = [];
        terrain.tunnels = [];
        return terrain;
    }
    const family = layout.plot?.family || 'downtown';
    const roadMatId = (family === 'old_quarter' || family === 'canal_district') ? MAT.cobble : MAT.asphalt;
    const curbMatId = family === 'sewer_works' ? MAT.stone_floor : MAT.concrete;
    const dzMap = terrain.baseDz ? Array.from(terrain.baseDz) : new Array(W * D).fill(0);
    const kindMap = new Array(W * D).fill('flat');
    for (let i = 0; i < dzMap.length; i++) if (dzMap[i] !== 0) kindMap[i] = dzMap[i] > 0 ? 'terrace_high' : 'terrace_low';

    const clearAbove = (x, y, zFrom, zTo = zFrom + 4) => {
        for (let z = zFrom; z <= zTo && z < s.height; z++) {
            if (s.inBounds(x, y, z)) s.set(x, y, z, AIR);
        }
    };
    const inBuilding = (x, y) => layout.buildings.some(b => x >= b.x0 && x < b.x0 + b.w && y >= b.y0 && y < b.y0 + b.d);
    const isFootprintFree = (x, y) => !inBuilding(x, y) && !m.keep?.has(`${x},${y}`);

    const placeRamp = (x, y, z, matId, yaw, kindLabel) => {
        if (!s.inBounds(x, y, z + 3) || !isFootprintFree(x, y)) return;
        s.set(x, y, 0, MAT.bedrock);
        for (let k = 1; k < z; k++) s.set(x, y, k, MAT.concrete);
        s.set(x, y, z, matId);
        m.ctx.hints[`${x},${y},${z}`] = { ...(m.ctx.hints[`${x},${y},${z}`] || {}), stairYaw: yaw };
        clearAbove(x, y, z + 1, z + 4);
        dzMap[x + y * W] = z - G;
        kindMap[x + y * W] = kindLabel;
    };

    const roadLots = layout?.plot?.lots || [];
    const lotByCoord = new Map(roadLots.map(l => [`${l.lx},${l.ly}`, l]));
    const stairLandings = new Set();
    const stairCellsForEdge = new Set();
    for (const f of terrain.features || []) {
        if (f.kind !== 'terrace_edge') continue;
        for (const ld of f.landings || []) stairLandings.add(`${ld.x},${ld.y}`);
        for (const st of f.stairs || []) stairCellsForEdge.add(`${st.x},${st.y}`);
    }

    const scaffoldLots = new Set();
    const cutoutLots = new Set();
    const tunnelLots = new Set();
    for (const f of terrain.features || []) {
        if (f.kind === 'road_scaffold') scaffoldLots.add(`${f.lx},${f.ly}`);
        else if (f.kind === 'road_cutout') cutoutLots.add(`${f.lx},${f.ly}`);
        else if (f.kind === 'road_tunnel') tunnelLots.add(`${f.lx},${f.ly}`);
    }

    const tunnels = [];
    const terrainLadders = [];
    const stairCellSet = new Set();
    const climbTops = new Set(terrain.climbTops || []);

    for (const f of terrain.features || []) {
        if (f.kind === 'road_scaffold') {
            const { lx, ly, x0, y0, roadDz, groundDz, road, climbs = [] } = f;
            const roadZ = Math.max(2, G + roadDz);
            const gZ = Math.max(1, G + groundDz);
            if (!s.inBounds(x0, y0, roadZ + 3)) continue;

            const deckLocal = (cx, cy) => isAsphaltCell(road, cx, cy) || isShoulderCell(road, cx, cy);

            for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
                const x = x0 + cx, y = y0 + cy;
                if (!s.inBounds(x, y, roadZ + 3)) continue;
                const asph = isAsphaltCell(road, cx, cy);
                const sh = isShoulderCell(road, cx, cy);
                if (!asph && !sh) {
                    clearAbove(x, y, gZ + 1, roadZ + 3);
                    continue;
                }
                for (let z = gZ + 1; z < roadZ; z++) s.set(x, y, z, AIR);
                s.set(x, y, roadZ, roadMatId);
                clearAbove(x, y, roadZ + 1, roadZ + 4);
                dzMap[x + y * W] = roadZ - G;
                kindMap[x + y * W] = 'road_scaffold';
            }

            const straightX = (road.e || road.w) && !road.n && !road.s;
            const straightY = (road.n || road.s) && !road.e && !road.w;
            const pierCoords = straightX
                ? [[1, 1], [1, 6], [5, 1], [5, 6]]
                : straightY
                    ? [[1, 1], [6, 1], [1, 5], [6, 5]]
                    : [[1, 1], [6, 1], [1, 6], [6, 6]];

            for (const [cx, cy] of pierCoords) {
                const x = x0 + cx, y = y0 + cy;
                if (!s.inBounds(x, y, roadZ)) continue;
                s.set(x, y, 0, MAT.bedrock);
                for (let z = 1; z <= gZ; z++) if (!s.isSolid(x, y, z)) s.set(x, y, z, MAT.concrete);
                for (let z = gZ + 1; z < roadZ; z++) {
                    s.set(x, y, z, MAT.concrete);
                }
            }
            if (roadZ - gZ >= 2) {
                if (straightX) {
                    for (const cx of [1, 5]) {
                        for (let cy = 2; cy <= 5; cy++) {
                            if (s.inBounds(x0 + cx, y0 + cy, roadZ - 1)) s.set(x0 + cx, y0 + cy, roadZ - 1, MAT.concrete);
                        }
                        if (s.inBounds(x0 + cx, y0 + 3, roadZ - 1)) m.decorAt('road_scaffold_bent', x0 + cx, y0 + 3.5, { z: roadZ - 1, yaw: 0, free: true });
                    }
                } else if (straightY) {
                    for (const cy of [1, 5]) {
                        for (let cx = 2; cx <= 5; cx++) {
                            if (s.inBounds(x0 + cx, y0 + cy, roadZ - 1)) s.set(x0 + cx, y0 + cy, roadZ - 1, MAT.concrete);
                        }
                        if (s.inBounds(x0 + 3, y0 + cy, roadZ - 1)) m.decorAt('road_scaffold_bent', x0 + 3.5, y0 + cy, { z: roadZ - 1, yaw: Math.PI / 2, free: true });
                    }
                }
            }

            for (const cl of climbs) {
                if (!s.inBounds(cl.x, cl.y, roadZ + 2) || !s.inBounds(cl.backX, cl.backY, roadZ + 2)) continue;
                if (!isFootprintFree(cl.x, cl.y) || !isFootprintFree(cl.backX, cl.backY)) continue;
                s.set(cl.x, cl.y, 0, MAT.bedrock);
                for (let z = 1; z <= gZ; z++) s.set(cl.x, cl.y, z, MAT.concrete);
                s.set(cl.backX, cl.backY, 0, MAT.bedrock);
                for (let z = 1; z < roadZ; z++) s.set(cl.backX, cl.backY, z, MAT.concrete);
                s.set(cl.backX, cl.backY, roadZ, roadMatId);
                clearAbove(cl.backX, cl.backY, roadZ + 1, roadZ + 3);
                clearAbove(cl.x, cl.y, gZ + 1, roadZ + 3);
                for (let z = gZ + 1; z <= roadZ; z++) {
                    s.set(cl.x, cl.y, z, MAT.ladder);
                    m.ctx.hints[`${cl.x},${cl.y},${z}`] = { piece: 'climb_pipe' };
                    terrainLadders.push({ x: cl.x, y: cl.y, z, pipe: true });
                }
                climbTops.add(`${cl.backX},${cl.backY}`);
                kindMap[cl.x + cl.y * W] = 'ladder';
            }

            for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
                if (!isShoulderCell(road, cx, cy)) continue;
                const x = x0 + cx, y = y0 + cy;
                if (climbTops.has(`${x},${y}`)) continue;
                let exposedRim = false;
                for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                    const ncx = cx + dx, ncy = cy + dy;
                    if (stairLandings.has(`${x + dx},${y + dy}`) || stairCellsForEdge.has(`${x + dx},${y + dy}`)) {
                        exposedRim = false;
                        break;
                    }
                    if (ncx < 0 || ncx >= 8 || ncy < 0 || ncy >= 8) {
                        const nlx = lx + (ncx < 0 ? -1 : ncx >= 8 ? 1 : 0);
                        const nly = ly + (ncy < 0 ? -1 : ncy >= 8 ? 1 : 0);
                        const nLot = lotByCoord.get(`${nlx},${nly}`);
                        if (!nLot?.road && !nLot) exposedRim = true;
                        else if (!nLot?.road && (terrain.lotDz?.[nlx + nly * (layout.plot?.LW || 6)] ?? 0) < roadDz) exposedRim = true;
                    } else if (!deckLocal(ncx, ncy)) {
                        exposedRim = true;
                    }
                }
                if (exposedRim && s.inBounds(x, y, roadZ + 1) && s.get(x, y, roadZ + 1) === AIR) {
                    s.set(x, y, roadZ + 1, MAT.jersey);
                }
            }
        } else if (f.kind === 'road_cutout') {
            const { x0, y0, roadDz, bankDz, road, climbs = [] } = f;
            const roadZ = Math.max(1, G + roadDz);
            const bankZ = Math.min(s.height - 3, Math.max(roadZ + 1, G + bankDz));

            for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
                const x = x0 + cx, y = y0 + cy;
                if (!s.inBounds(x, y, bankZ + 2)) continue;
                const asph = isAsphaltCell(road, cx, cy);
                const sh = isShoulderCell(road, cx, cy);
                if (asph || sh) {
                    s.set(x, y, 0, MAT.bedrock);
                    for (let z = 1; z < roadZ; z++) s.set(x, y, z, MAT.concrete);
                    s.set(x, y, roadZ, roadMatId);
                    clearAbove(x, y, roadZ + 1, bankZ + 3);
                    dzMap[x + y * W] = roadZ - G;
                    kindMap[x + y * W] = 'road_cutout';
                } else {
                    s.set(x, y, 0, MAT.bedrock);
                    for (let z = 1; z <= bankZ; z++) s.set(x, y, z, z > roadZ ? MAT.concrete_wall : MAT.concrete);
                    clearAbove(x, y, bankZ + 1, bankZ + 3);
                    dzMap[x + y * W] = bankZ - G;
                }
            }

            for (const cl of climbs) {
                if (bankZ - roadZ < 2 || !s.inBounds(cl.x, cl.y, bankZ + 2) || !s.inBounds(cl.backX, cl.backY, bankZ + 2)) continue;
                if (!isFootprintFree(cl.x, cl.y) || !isFootprintFree(cl.backX, cl.backY)) continue;
                s.set(cl.backX, cl.backY, 0, MAT.bedrock);
                for (let z = 1; z < bankZ; z++) s.set(cl.backX, cl.backY, z, MAT.concrete_wall);
                s.set(cl.backX, cl.backY, bankZ, MAT.concrete);
                clearAbove(cl.backX, cl.backY, bankZ + 1, bankZ + 3);
                clearAbove(cl.x, cl.y, roadZ + 1, bankZ + 3);
                for (let z = roadZ + 1; z <= bankZ; z++) {
                    s.set(cl.x, cl.y, z, MAT.ladder);
                    terrainLadders.push({ x: cl.x, y: cl.y, z });
                }
                climbTops.add(`${cl.backX},${cl.backY}`);
                kindMap[cl.x + cl.y * W] = 'ladder';
            }

            for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
                if (isAsphaltCell(road, cx, cy) || isShoulderCell(road, cx, cy)) continue;
                const touchesShoulder = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
                    const nx = cx + dx, ny = cy + dy;
                    return nx >= 0 && ny >= 0 && nx < 8 && ny < 8 && isShoulderCell(road, nx, ny);
                });
                const x = x0 + cx, y = y0 + cy;
                if (touchesShoulder && !climbTops.has(`${x},${y}`) && s.inBounds(x, y, bankZ + 1) && isFootprintFree(x, y) && !stairCellsForEdge.has(`${x},${y}`) && s.get(x, y, bankZ + 1) === AIR) {
                    s.set(x, y, bankZ + 1, MAT.jersey);
                }
            }
        } else if (f.kind === 'road_tunnel') {
            const { x0, y0, roadDz, roofDz, road, portals = {} } = f;
            const roadZ = Math.max(1, G + roadDz);
            const roofZ = Math.min(s.height - 3, Math.max(roadZ + 3, G + roofDz));
            const openX = Math.max(x0, 0), openY = Math.max(y0, 0);
            tunnels.push({ x0: openX, y0: openY, w: 8, d: 8, floorZ: roadZ, roofZ });

            for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
                const x = x0 + cx, y = y0 + cy;
                if (!s.inBounds(x, y, roofZ + 2)) continue;
                const asph = isAsphaltCell(road, cx, cy);
                const sh = isShoulderCell(road, cx, cy);
                const roofMat = asph || sh ? MAT.concrete : MAT.grass;
                if (asph || sh) {
                    s.set(x, y, 0, MAT.bedrock);
                    for (let z = 1; z < roadZ; z++) s.set(x, y, z, MAT.concrete);
                    s.set(x, y, roadZ, roadMatId);
                    clearAbove(x, y, roadZ + 1, roofZ - 1);
                    const portalBeam = (portals.w && cx === 0) || (portals.e && cx === 7) || (portals.n && cy === 0) || (portals.s && cy === 7);
                    s.set(x, y, roofZ, portalBeam ? MAT.concrete_wall : roofMat);
                    clearAbove(x, y, roofZ + 1, roofZ + 3);
                    dzMap[x + y * W] = roadZ - G;
                    kindMap[x + y * W] = 'road_tunnel';
                } else {
                    s.set(x, y, 0, MAT.bedrock);
                    for (let z = 1; z < roofZ; z++) s.set(x, y, z, z > roadZ ? MAT.concrete_wall : MAT.concrete);
                    s.set(x, y, roofZ, MAT.concrete);
                    clearAbove(x, y, roofZ + 1, roofZ + 3);
                    dzMap[x + y * W] = roofZ - G;
                }
            }
            for (const cx of [1, 5]) {
                if (road.w || road.e) {
                    for (const sy of [y0, y0 + 7]) {
                        const sx = x0 + cx;
                        if (s.inBounds(sx, sy, roadZ + 2) && s.get(sx, sy, roadZ + 2) === MAT.concrete_wall) {
                            s.set(sx, sy, roadZ + 2, MAT.lantern);
                        }
                    }
                }
            }
            for (const cy of [1, 5]) {
                if (road.n || road.s) {
                    for (const sx of [x0, x0 + 7]) {
                        const sy = y0 + cy;
                        if (s.inBounds(sx, sy, roadZ + 2) && s.get(sx, sy, roadZ + 2) === MAT.concrete_wall) {
                            s.set(sx, sy, roadZ + 2, MAT.lantern);
                        }
                    }
                }
            }
        }
    }

    for (const f of terrain.features || []) {
        if (f.kind === 'terrace_edge') {
            for (const ld of f.landings || []) {
                const lz = Math.max(1, G + ld.dz);
                if (!s.inBounds(ld.x, ld.y, lz + 2) || !isFootprintFree(ld.x, ld.y)) continue;
                s.set(ld.x, ld.y, 0, MAT.bedrock);
                for (let k = 1; k < lz; k++) s.set(ld.x, ld.y, k, MAT.concrete);
                s.set(ld.x, ld.y, lz, MAT.concrete);
                clearAbove(ld.x, ld.y, lz + 1, lz + 3);
                const ix = ld.x + (ld.ux || 0), iy = ld.y + (ld.uy || 0);
                if (s.inBounds(ix, iy, lz + 1) && s.get(ix, iy, lz + 1) === MAT.railing) s.set(ix, iy, lz + 1, AIR);
            }
            for (const st of f.stairs || []) {
                placeRamp(st.x, st.y, Math.max(1, G + st.dz), MAT.sidewalk_stair, st.yaw, 'stair');
                stairCellSet.add(`${st.x},${st.y}`);
            }
            for (const r of f.rails || []) {
                if (climbTops.has(`${r.x},${r.y}`) || terrain.stairApproach?.has(`${r.x},${r.y}`) || terrain.stairSolid?.has(`${r.x},${r.y}`)) continue;
                const rz = Math.max(1, G + r.dz);
                if (!s.inBounds(r.x, r.y, rz + 2) || !isFootprintFree(r.x, r.y)) continue;
                if (s.isSolid(r.x, r.y, rz) && s.get(r.x, r.y, rz + 1) === AIR) {
                    s.set(r.x, r.y, rz + 1, MAT.railing);
                }
            }
            for (const lad of f.ladders || []) {
                const zLowAbs = Math.max(1, G + lad.dzLow);
                const zHighAbs = Math.max(1, G + lad.dzHigh);
                if (zHighAbs - zLowAbs < 2 || !s.inBounds(lad.x, lad.y, zHighAbs + 2) || !s.inBounds(lad.backX, lad.backY, zHighAbs + 2)) continue;
                if (!isFootprintFree(lad.x, lad.y) || !isFootprintFree(lad.backX, lad.backY)) continue;
                s.set(lad.x, lad.y, 0, MAT.bedrock);
                for (let z = 1; z <= zLowAbs; z++) s.set(lad.x, lad.y, z, MAT.concrete);
                s.set(lad.backX, lad.backY, 0, MAT.bedrock);
                for (let z = 1; z <= zHighAbs; z++) s.set(lad.backX, lad.backY, z, MAT.concrete);
                clearAbove(lad.backX, lad.backY, zHighAbs + 1, zHighAbs + 2);
                clearAbove(lad.x, lad.y, zLowAbs + 1, zHighAbs + 2);
                for (let z = zLowAbs + 1; z <= zHighAbs; z++) {
                    s.set(lad.x, lad.y, z, MAT.ladder);
                    terrainLadders.push({ x: lad.x, y: lad.y, z });
                }
                kindMap[lad.x + lad.y * W] = 'ladder';
            }
        } else if (f.kind === 'canal' && f.axis === 'y') {
            const { x0, y0, y1, width, mainRow = null } = f;
            const ditchZ = Math.max(1, G - (f.depth ?? 3));
            const bridgeSet = new Set();
            for (const b of f.bridges || []) for (let y = b.y0; y < b.y0 + b.w; y++) bridgeSet.add(y);
            const inOverpassBand = y => mainRow != null && y >= mainRow * 8 && y <= mainRow * 8 + 7;

            for (let y = y0; y <= y1; y++) {
                for (const ex of [x0 - 1, x0 + width]) {
                    if (s.inBounds(ex, y, G) && isFootprintFree(ex, y)) {
                        s.set(ex, y, 0, MAT.bedrock);
                        for (let z = 1; z < G; z++) s.set(ex, y, z, MAT.concrete_wall);
                        s.set(ex, y, G, MAT.cobble);
                        clearAbove(ex, y, G + 1, G + 3);
                    }
                }
                const onBridge = bridgeSet.has(y);
                for (let dx = 0; dx < width; dx++) {
                    const x = x0 + dx;
                    if (!s.inBounds(x, y, G) || !isFootprintFree(x, y)) continue;
                    s.set(x, y, 0, MAT.bedrock);
                    for (let z = 1; z < ditchZ; z++) s.set(x, y, z, MAT.concrete);
                    const isQuay = dx === 0 || (width >= 4 && dx === width - 1);
                    s.set(x, y, ditchZ, isQuay ? MAT.cobble : MAT.water);
                    if (onBridge) {
                        clearAbove(x, y, ditchZ + 1, G - 1);
                        s.set(x, y, G, MAT.stone_floor);
                        clearAbove(x, y, G + 1, G + 3);
                        dzMap[x + y * W] = 0;
                        kindMap[x + y * W] = 'bridge';
                    } else {
                        clearAbove(x, y, ditchZ + 1, G + 3);
                        dzMap[x + y * W] = ditchZ - G;
                        kindMap[x + y * W] = isQuay ? 'quay' : 'canal';
                    }
                }
            }
            const ladderCandidates = [y0 + 3, y0 + 9, Math.floor((y0 + y1) / 2), y1 - 9, y1 - 3]
                .filter((y, idx, arr) => arr.indexOf(y) === idx && y >= y0 + 1 && y <= y1 - 1 && !bridgeSet.has(y) && !inOverpassBand(y));
            const ladderTops = new Set();
            for (const y of ladderCandidates) {
                for (const [qx, backX] of [[x0, x0 - 1], ...(width >= 4 ? [[x0 + width - 1, x0 + width]] : [])]) {
                    if (stairCellSet.has(`${qx},${y}`) || ladderTops.has(`${backX},${y - 1}`) || ladderTops.has(`${backX},${y + 1}`)) continue;
                    if (!s.inBounds(qx, y, G + 2) || !s.inBounds(backX, y, G + 2)) continue;
                    if (!isFootprintFree(qx, y) || !isFootprintFree(backX, y)) continue;
                    for (let z = 1; z < G; z++) s.set(backX, y, z, MAT.concrete_wall);
                    s.set(backX, y, G, MAT.cobble);
                    clearAbove(backX, y, G + 1, G + 2);
                    clearAbove(qx, y, ditchZ + 1, G + 2);
                    for (let z = ditchZ + 1; z <= G; z++) {
                        s.set(qx, y, z, MAT.ladder);
                        terrainLadders.push({ x: qx, y, z });
                    }
                    ladderTops.add(`${backX},${y}`);
                    kindMap[qx + y * W] = 'ladder';
                }
            }
            for (let y = y0; y <= y1; y++) {
                if (bridgeSet.has(y)) continue;
                for (const ex of [x0 - 1, x0 + width]) {
                    if (ladderTops.has(`${ex},${y}`)) continue;
                    if (s.inBounds(ex, y, G + 2) && !inBuilding(ex, y) && s.isSolid(ex, y, G) && s.get(ex, y, G + 1) === AIR) {
                        s.set(ex, y, G + 1, MAT.railing);
                    }
                }
            }

            for (const ey of [y0 - 1, y1 + 1]) {
                for (let dx = -1; dx <= width; dx++) {
                    const x = x0 + dx;
                    if (ladderTops.has(`${x},${ey}`)) continue;
                    if (s.inBounds(x, ey, G + 2) && !inBuilding(x, ey) && s.isSolid(x, ey, G) && s.get(x, ey, G + 1) === AIR) {
                        s.set(x, ey, G + 1, MAT.railing);
                    }
                }
            }
            for (const b of f.bridges || []) {
                for (const ry of [b.y0, b.y0 + b.w - 1]) {
                    if (inOverpassBand(ry)) continue;
                    for (let dx = 0; dx < width; dx++) {
                        const x = x0 + dx;
                        if (s.inBounds(x, ry, G + 2) && isFootprintFree(x, ry) && s.isSolid(x, ry, G) && s.get(x, ry, G + 1) === AIR) {
                            s.set(x, ry, G + 1, MAT.railing);
                        }
                    }
                }
            }
            for (let y = y0 + 2; y <= y1 - 2; y += 7) {
                if (bridgeSet.has(y)) continue;
                if (s.inBounds(x0 - 1, y, ditchZ + 2) && s.isSolid(x0 - 1, y, ditchZ + 2) && !s.isSolid(x0, y, ditchZ + 2)) {
                    m.decorAt('wall_sconce', x0 - 0.55, y, { z: ditchZ + 2, yaw: Math.PI / 2, free: true });
                }
                if (s.inBounds(x0 + width, y, ditchZ + 2) && s.isSolid(x0 + width, y, ditchZ + 2) && !s.isSolid(x0 + width - 1, y, ditchZ + 2)) {
                    m.decorAt('wall_sconce', x0 + width - 0.45, y, { z: ditchZ + 2, yaw: -Math.PI / 2, free: true });
                }
            }
        } else if (f.kind === 'canal') {
            const { x0, x1, y0, width, sewer = false } = f;
            const ditchZ = Math.max(1, G - (f.depth ?? 3));
            const bridgeSet = new Set();
            for (const b of f.bridges || []) for (let x = b.x0; x < b.x0 + b.w; x++) bridgeSet.add(x);

            for (let x = x0; x <= x1; x++) {
                for (const ey of [y0 - 1, y0 + width]) {
                    if (s.inBounds(x, ey, G) && isFootprintFree(x, ey)) {
                        s.set(x, ey, 0, MAT.bedrock);
                        for (let z = 1; z < G; z++) s.set(x, ey, z, sewer ? MAT.brick : MAT.concrete_wall);
                        s.set(x, ey, G, sewer ? MAT.stone_floor : MAT.cobble);
                        clearAbove(x, ey, G + 1, G + 3);
                    }
                }
                const onBridge = bridgeSet.has(x);
                for (let dy = 0; dy < width; dy++) {
                    const y = y0 + dy;
                    if (!s.inBounds(x, y, G) || !isFootprintFree(x, y)) continue;
                    s.set(x, y, 0, MAT.bedrock);
                    for (let z = 1; z < ditchZ; z++) s.set(x, y, z, MAT.concrete);
                    const isQuay = dy === 0 || (width >= 4 && dy === width - 1);
                    s.set(x, y, ditchZ, isQuay ? (sewer ? MAT.stone_floor : MAT.cobble) : MAT.water);
                    if (onBridge) {
                        clearAbove(x, y, ditchZ + 1, G - 1);
                        s.set(x, y, G, sewer ? MAT.grate : MAT.stone_floor);
                        clearAbove(x, y, G + 1, G + 3);
                        dzMap[x + y * W] = 0;
                        kindMap[x + y * W] = 'bridge';
                    } else {
                        clearAbove(x, y, ditchZ + 1, G + 3);
                        dzMap[x + y * W] = ditchZ - G;
                        kindMap[x + y * W] = isQuay ? 'quay' : 'canal';
                    }
                }
            }

            const ladderCandidates = [x0 + 3, x0 + 10, Math.floor((x0 + x1) / 2), x1 - 10, x1 - 3]
                .filter((x, idx, arr) => arr.indexOf(x) === idx && x >= x0 + 1 && x <= x1 - 1 && !bridgeSet.has(x));
            const ladderTops = new Set();
            for (const x of ladderCandidates) {
                for (const [qy, backY] of [[y0, y0 - 1], ...(width >= 4 ? [[y0 + width - 1, y0 + width]] : [])]) {
                    if (stairCellSet.has(`${x},${qy}`) || ladderTops.has(`${x - 1},${backY}`) || ladderTops.has(`${x + 1},${backY}`)) continue;
                    if (!s.inBounds(x, qy, G + 2) || !s.inBounds(x, backY, G + 2)) continue;
                    if (!isFootprintFree(x, qy) || !isFootprintFree(x, backY)) continue;
                    for (let z = 1; z < G; z++) s.set(x, backY, z, sewer ? MAT.brick : MAT.concrete_wall);
                    s.set(x, backY, G, sewer ? MAT.stone_floor : MAT.cobble);
                    clearAbove(x, backY, G + 1, G + 2);
                    clearAbove(x, qy, ditchZ + 1, G + 2);
                    for (let z = ditchZ + 1; z <= G; z++) {
                        s.set(x, qy, z, MAT.ladder);
                        terrainLadders.push({ x, y: qy, z });
                    }
                    ladderTops.add(`${x},${backY}`);
                    kindMap[x + qy * W] = 'ladder';
                }
            }

            if (sewer) {
                const roofZ = G + 4;
                for (let y = 0; y < D; y++) {
                    for (let x = 0; x < W; x++) {
                        const onBorder = x === 0 || x === W - 1 || y === 0 || y === D - 1;
                        if (!onBorder) continue;
                        const inCulvert = (x === 0 || x === W - 1) && y >= y0 && y < y0 + width;
                        s.set(x, y, 0, MAT.bedrock);
                        if (inCulvert) {
                            const isQuayMouth = y === y0 || (width >= 4 && y === y0 + width - 1);
                            for (let z = 1; z <= ditchZ; z++) s.set(x, y, z, MAT.concrete);
                            for (let z = ditchZ + 1; z < G; z++) {
                                s.set(x, y, z, isQuayMouth ? MAT.brick : MAT.chainlink);
                            }
                            for (let z = G; z <= roofZ + 1 && z < s.height; z++) s.set(x, y, z, MAT.brick);
                        } else {
                            for (let z = 1; z < G; z++) s.set(x, y, z, MAT.concrete);
                            s.set(x, y, G, MAT.stone_floor);
                            const pilaster = (x === 0 || x === W - 1) ? (y % 6 === 0) : (x % 8 === 0);
                            for (let z = G + 1; z <= roofZ + 1 && z < s.height; z++) {
                                s.set(x, y, z, pilaster ? MAT.concrete_wall : MAT.brick);
                            }
                        }
                    }
                }

                const flankSet = new Set((layout.lineOfPlay?.flanks || []).flatMap(f => f.path || []).map(([x, y]) => `${x},${y}`));
                const mainSet = new Set((layout.lineOfPlay?.main || []).map(([x, y]) => `${x},${y}`));
                const wallX = [x0 + 9, Math.floor((x0 + x1) / 2), x1 - 9].filter((wx, idx, arr) => arr.indexOf(wx) === idx && wx >= x0 + 6 && wx <= x1 - 6);
                for (let x = x0; x <= x1; x++) {
                    if (bridgeSet.has(x) || bridgeSet.has(x - 1) || bridgeSet.has(x + 1)) continue;
                    const isRib = (x - x0) % 6 === 0;
                    if (!isRib) continue;
                    let bothAnchored = true;
                    for (const ey of [y0 - 1, y0 + width]) {
                        if (!s.inBounds(x, ey, roofZ) || !isFootprintFree(x, ey) || stairCellSet.has(`${x},${ey}`) || ladderTops.has(`${x},${ey}`) || flankSet.has(`${x},${ey}`) || mainSet.has(`${x},${ey}`)) {
                            bothAnchored = false;
                            continue;
                        }
                        for (let z = G + 1; z < roofZ; z++) s.set(x, ey, z, MAT.brick);
                    }
                    if (bothAnchored) {
                        for (let dy = 0; dy < width; dy++) if (s.inBounds(x, y0 + dy, roofZ - 1)) s.set(x, y0 + dy, roofZ - 1, MAT.concrete);
                    }
                }
                for (const px of wallX) {
                    if (bridgeSet.has(px)) continue;
                    for (let y = 2; y < D - 2; y++) {
                        if (!isFootprintFree(px, y) || (y >= y0 - 2 && y <= y0 + width + 1)) continue;
                        const pathGap = [-1, 0, 1].some(dy => flankSet.has(`${px},${y + dy}`) || mainSet.has(`${px},${y + dy}`));
                        const doorway = pathGap || y <= 7 || y >= D - 8 || Math.abs(y - (y0 - 4)) <= 1 || Math.abs(y - (y0 + width + 3)) <= 1;
                        if (doorway) continue;
                        for (let z = G + 1; z < roofZ; z++) {
                            if (!s.isSolid(px, y, z)) s.set(px, y, z, MAT.brick);
                        }
                    }
                }
                const insPos = layout.insertion || { x: 3, y: Math.floor(D / 2) };
                const coverSafe = (cx, cy) => {
                    if (cx <= 3 || cy <= 3 || cx >= W - 4 || cy >= D - 4) return false;
                    if (cy >= y0 - 2 && cy <= y0 + width + 1) return false;
                    if (Math.hypot(cx - insPos.x, cy - insPos.y) < 4.5) return false;
                    if (wallX.some(wx => Math.abs(cx - wx) <= 1)) return false;
                    if (ladderTops.has(`${cx},${cy}`) || stairCellSet.has(`${cx},${cy}`) || bridgeSet.has(cx)) return false;
                    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                        if (flankSet.has(`${cx + dx},${cy + dy}`) || mainSet.has(`${cx + dx},${cy + dy}`)) return false;
                    }
                    return s.inBounds(cx, cy, G + 2) && s.isSolid(cx, cy, G) && !s.isSolid(cx, cy, G + 1);
                };
                const northRows = [];
                for (let ry = 5; ry <= y0 - 3; ry += 5) northRows.push(ry);
                if (y0 - 3 >= 5 && northRows.at(-1) !== y0 - 3) northRows.push(y0 - 3);
                const southRows = [];
                for (let ry = y0 + width + 2; ry <= D - 5; ry += 5) southRows.push(ry);
                if (D - 5 >= y0 + width + 2 && southRows.at(-1) !== D - 5) southRows.push(D - 5);
                const coverCols = [];
                for (let cx = 5; cx <= W - 6; cx += 6) coverCols.push(cx);
                let bankIdx = 0;
                for (const ry0 of northRows.concat(southRows)) {
                    for (const cx0 of coverCols) {
                        let placed = false;
                        for (const oy of [0, -1, 1, -2, 2]) {
                            for (const ox of [0, -2, 2]) {
                                const cx = cx0 + ox, ry = ry0 + oy;
                                if (!coverSafe(cx, ry)) continue;
                                const mode = bankIdx++ % 4;
                                if (mode === 0) {
                                    for (const dx of [0, 1]) if (coverSafe(cx + dx, ry)) s.set(cx + dx, ry, G + 1, MAT.brick);
                                } else if (mode === 1) {
                                    for (const dx of [0, 1]) if (coverSafe(cx + dx, ry)) {
                                        s.set(cx + dx, ry, G + 1, MAT.crate);
                                        if (dx === 0 && s.inBounds(cx + dx, ry, G + 2)) s.set(cx + dx, ry, G + 2, MAT.crate);
                                    }
                                } else if (mode === 2) {
                                    s.set(cx, ry, G + 1, MAT.pump);
                                    if (coverSafe(cx + 1, ry)) s.set(cx + 1, ry, G + 1, MAT.brick);
                                } else {
                                    for (const dx of [0, 1]) if (coverSafe(cx + dx, ry)) s.set(cx + dx, ry, G + 1, MAT.concrete_wall);
                                }
                                placed = true;
                                break;
                            }
                            if (placed) break;
                        }
                    }
                }
                for (let y = 1; y <= D - 2; y++) {
                    for (let x = 1; x <= W - 2; x++) {
                        if (s.inBounds(x, y, roofZ)) s.set(x, y, roofZ, MAT.concrete);
                    }
                }
                for (let x = 4; x <= W - 5; x += 8) {
                    if (s.inBounds(x, 1, G + 2) && !s.isSolid(x, 1, G + 1)) m.decorAt('wall_sconce', x, 0.55, { z: G + 2, yaw: 0, free: true });
                    if (s.inBounds(x, D - 2, G + 2) && !s.isSolid(x, D - 2, G + 1)) m.decorAt('wall_sconce', x, D - 1.55, { z: G + 2, yaw: Math.PI, free: true });
                }
                for (let y = 4; y <= D - 5; y += 8) {
                    if (y >= y0 - 1 && y <= y0 + width) continue;
                    if (s.inBounds(1, y, G + 2) && !s.isSolid(1, y, G + 1)) m.decorAt('wall_sconce', 0.55, y, { z: G + 2, yaw: Math.PI / 2, free: true });
                    if (s.inBounds(W - 2, y, G + 2) && !s.isSolid(W - 2, y, G + 1)) m.decorAt('wall_sconce', W - 1.55, y, { z: G + 2, yaw: -Math.PI / 2, free: true });
                }
                for (let x = x0 + 3; x <= x1 - 3; x += 6) {
                    if (s.inBounds(x, y0 - 1, ditchZ + 2) && s.isSolid(x, y0 - 1, ditchZ + 1)) s.set(x, y0 - 1, ditchZ + 2, MAT.lantern);
                    if (s.inBounds(x, y0 + width, ditchZ + 2) && s.isSolid(x, y0 + width, ditchZ + 1)) s.set(x, y0 + width, ditchZ + 2, MAT.lantern);
                    if (s.inBounds(x, y0 - 2, G + 2) && !s.isSolid(x, y0 - 2, G + 1)) m.decorAt('wall_sconce', x, y0 - 2, { z: G + 2, yaw: 0, free: true });
                    if (s.inBounds(x, y0 + width + 1, G + 2) && !s.isSolid(x, y0 + width + 1, G + 1)) m.decorAt('wall_sconce', x, y0 + width + 1, { z: G + 2, yaw: Math.PI, free: true });
                }
                for (const px of wallX) {
                    const py = y0 - 3;
                    if (s.inBounds(px + 2, py, G + 1) && s.isSolid(px + 2, py, G) && !s.isSolid(px + 2, py, G + 1)) s.set(px + 2, py, G + 1, MAT.pump);
                }
                tunnels.push({ x0: 1, y0: 1, w: W - 2, d: D - 2, floorZ: G, roofZ });
            }

            for (let x = x0 + 2; x <= x1 - 2; x += 7) {
                if (bridgeSet.has(x)) continue;
                if (s.inBounds(x, y0 - 1, ditchZ + 2) && s.isSolid(x, y0 - 1, ditchZ + 2) && !s.isSolid(x, y0, ditchZ + 2)) {
                    m.decorAt('wall_sconce', x, y0 - 0.55, { z: ditchZ + 2, yaw: 0, free: true });
                }
                if (s.inBounds(x, y0 + width, ditchZ + 2) && s.isSolid(x, y0 + width, ditchZ + 2) && !s.isSolid(x, y0 + width - 1, ditchZ + 2)) {
                    m.decorAt('wall_sconce', x, y0 + width - 0.45, { z: ditchZ + 2, yaw: Math.PI, free: true });
                }
            }

            for (let x = x0; x <= x1; x++) {
                if (bridgeSet.has(x)) continue;
                for (const ey of [y0 - 1, y0 + width]) {
                    if (ladderTops.has(`${x},${ey}`)) continue;
                    if (s.inBounds(x, ey, G + 2) && !inBuilding(x, ey) && s.isSolid(x, ey, G) && s.get(x, ey, G + 1) === AIR) {
                        s.set(x, ey, G + 1, MAT.railing);
                        if (sewer) m.ctx.hints[`${x},${ey},${G + 1}`] = { railType: 'industrial' };
                    }
                }
            }

            if (!sewer) {
                for (const ex of [x0 - 1, x1 + 1]) {
                    for (let dy = -1; dy <= width; dy++) {
                        const y = y0 + dy;
                        if (ladderTops.has(`${ex},${y}`)) continue;
                        if (s.inBounds(ex, y, G + 2) && !inBuilding(ex, y) && s.isSolid(ex, y, G) && s.get(ex, y, G + 1) === AIR) {
                            s.set(ex, y, G + 1, MAT.railing);
                        }
                    }
                }
            }

            for (const b of f.bridges || []) {
                for (const rx of [b.x0, b.x0 + b.w - 1]) {
                    for (let dy = 0; dy < width; dy++) {
                        const y = y0 + dy;
                        if (s.inBounds(rx, y, G + 2) && isFootprintFree(rx, y) && s.isSolid(rx, y, G) && s.get(rx, y, G + 1) === AIR) {
                            s.set(rx, y, G + 1, MAT.railing);
                            if (sewer) m.ctx.hints[`${rx},${y},${G + 1}`] = { railType: 'industrial' };
                        }
                    }
                }
            }
        }
    }

    if (terrain.highPad) {
        const cx = Math.floor((terrain.highPad.x0 + terrain.highPad.x1) / 2);
        const cy = Math.floor((terrain.highPad.y0 + terrain.highPad.y1) / 2);
        const expected = G + (terrain.highPad.dz ?? 2);
        const surfZ = surfaceZAt(s, cx, cy, expected);
        terrain.highPad.z = Math.abs(surfZ - expected) <= 1 ? surfZ : expected;
    }
    if (terrain.lowerPad) {
        const cx = Math.floor((terrain.lowerPad.x0 + terrain.lowerPad.x1) / 2);
        const cy = Math.floor((terrain.lowerPad.y0 + terrain.lowerPad.y1) / 2);
        const expected = G + (terrain.lowerPad.dz ?? -2);
        const surfZ = surfaceZAt(s, cx, cy, expected);
        terrain.lowerPad.z = Math.abs(surfZ - expected) <= 1 ? surfZ : expected;
    }
    terrain.dz = dzMap;
    terrain.kindMap = kindMap;
    terrain.ladders = terrainLadders;
    terrain.tunnels = tunnels;
    return terrain;
}
