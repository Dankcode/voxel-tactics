// Dynamic multi-elevation terrain features: lot-aligned urban terraces (San Francisco hillside avenues,
// highland ridges, sunken valleys), sloped streets with parallel sidewalk stairs, public terrace staircases,
// and sunken canals with bridges and grounded stone bank stairs.
import { MAT, AIR } from '../voxel/Materials.js';
import { hashString } from '../util/Rng.js';
import { planHighwayOverpass } from './HighwayOverpass.js';
import { planMetroTrack } from './MetroTrack.js';

export const OPERATION_FLOWS = Object.freeze(['auto', 'high_to_low', 'low_to_high_to_low', 'bottom_to_top', 'top_to_bottom']);
export const FLOW_LABELS = Object.freeze({
    auto: 'Adaptive Flow',
    high_to_low: 'Hilltop -> Lower Field',
    low_to_high_to_low: 'Valley -> Ascent -> Lower Evac',
    bottom_to_top: 'Lower Basin -> Crest / Top',
    top_to_bottom: 'Upper Ridge -> Lower Compound'
});

const unit = s => (hashString(s) >>> 0) / 4294967296;

/** Kit stair yaw pointing toward the uphill unit vector (ux, uy). */
export function stairYawFor(ux, uy) {
    if (Math.abs(ux) >= Math.abs(uy)) return ux >= 0 ? 0 : Math.PI;
    return uy >= 0 ? -Math.PI / 2 : Math.PI / 2;
}

/** Return the walkable/surface z at (x, y) nearest `preferZ` (or highest valid surface if null). */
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

/** Resolve effective vertical flow key from explicit setting + plot biome + seed. */
export function resolveVerticalFlow(flow, family, seed = 1) {
    if (flow && flow !== 'auto' && OPERATION_FLOWS.includes(flow)) return flow;
    const byFamily = {
        canal_district: ['low_to_high_to_low', 'high_to_low'],
        hillside_avenue: ['bottom_to_top', 'top_to_bottom', 'high_to_low'],
        highrise_corridors: ['auto'],
        highrise_plaza: ['auto'],
        highway_overpass: ['auto'],
        highway_viaduct: ['auto'],
        metro_line: ['auto'],
        arid_compound: ['bottom_to_top', 'auto'],
        winter_outpost: ['high_to_low', 'auto'],
        harbor: ['low_to_high_to_low', 'auto']
    }[family];
    if (!byFamily) return 'auto';
    return byFamily[Math.floor(unit(`${family}:${seed}:flow`) * byFamily.length)] || 'auto';
}

/** Look up planned terrace elevation delta at cell (x, y). */
export function elevationAt(terrain, x, y, width) {
    if (!terrain?.baseDz) return 0;
    const ix = Math.max(0, Math.min(width - 1, Math.floor(x)));
    const iy = Math.max(0, Math.floor(y));
    const idx = ix + iy * width;
    return idx >= 0 && idx < terrain.baseDz.length ? (terrain.baseDz[idx] || 0) : 0;
}

/**
 * Plan coherent lot-aligned urban elevation offsets (`Int8Array(LW * LD)`).
 * Buildings (and their attached wings) always remain on a uniform flat terrace level.
 */
export function planLotTerraces({ plot, buildings = [], flow = 'auto', seed = 1 }) {
    const { LW, LD, W, D, family, insertion, objective, lots, underground } = plot;
    const lotDz = new Int8Array(LW * LD);
    const effectiveFlow = resolveVerticalFlow(flow, family, seed);
    if (['canal_district', 'highrise_corridors', 'highrise_plaza', 'highway_overpass', 'highway_viaduct', 'metro_line'].includes(family) || plot.picture) return lotDz;

    const wantElevation = family === 'hillside_avenue'
        || (flow && flow !== 'auto' && OPERATION_FLOWS.includes(flow));
    if (!wantElevation) return lotDz;

    const minDz = underground ? 0 : -2;
    const maxStep = family === 'hillside_avenue' ? 3 : 2;
    const insLx = Math.max(0, Math.min(LW - 1, Math.floor((insertion?.x ?? 0) / 8)));
    const insLy = Math.max(0, Math.min(LD - 1, Math.floor((insertion?.y ?? 0) / 8)));
    const objLx = objective ? objective.lx + 0.5 : (LW - 1) / 2;
    const objLy = objective ? objective.ly + 0.5 : (LD - 1) / 2;

    if (family === 'hillside_avenue' || effectiveFlow !== 'auto') {
        const climbX = Math.abs(objLx - insLx) >= Math.abs(objLy - insLy);
        const reverse = effectiveFlow === 'high_to_low' || effectiveFlow === 'top_to_bottom';
        // Keep moderate elevation across non-hillside maps (0..2); hillside_avenue may crest at +3.
        if (climbX) {
            const leftToRight = insLx <= objLx ? !reverse : reverse;
            for (let lx = 0; lx < LW; lx++) {
                const pos = leftToRight ? lx : (LW - 1 - lx);
                const band = Math.min(maxStep, pos < 2 ? 0 : pos === 2 ? 1 : pos < LW - 1 ? 2 : 3);
                for (let ly = 0; ly < LD; ly++) lotDz[lx + ly * LW] = band;
            }
        } else {
            const topToBottom = insLy <= objLy ? !reverse : reverse;
            for (let ly = 0; ly < LD; ly++) {
                const pos = topToBottom ? ly : (LD - 1 - ly);
                const band = Math.min(maxStep, pos === 0 ? 0 : pos === 1 ? 1 : pos < LD - 1 ? 2 : 3);
                for (let lx = 0; lx < LW; lx++) lotDz[lx + ly * LW] = band;
            }
        }
        if (effectiveFlow === 'low_to_high_to_low' && minDz <= -1 && family !== 'hillside_avenue') {
            for (let i = 0; i < lotDz.length; i++) lotDz[i] = Math.max(minDz, lotDz[i] - 1);
        }
    }

    // Clamp buildings (and linked wings) onto a uniform flat terrace height so doorways sit flush.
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

    // Verify required height contrast exists for elevation biomes.
    if (family === 'hillside_avenue') {
        const maxV = Math.max(...lotDz);
        if (maxV < 2 && LW >= 4) {
            for (let ly = 0; ly < LD; ly++) for (let lx = Math.max(0, LW - 2); lx < LW; lx++) {
                if (!buildings.some(b => lx * 8 < b.x0 + b.w && (lx + 1) * 8 > b.x0 && ly * 8 < b.y0 + b.d && (ly + 1) * 8 > b.y0)) {
                    lotDz[lx + ly * LW] = 2;
                }
            }
        }
    }
    void W; void D;
    return lotDz;
}

/**
 * Plan deterministic multi-elevation terrain features: lot-aligned terraces, SF sloped streets with parallel
 * sidewalk stairs, public terrace staircases, canal crossings, highPad/lowerPad, and protected coords.
 */
export function planTerrainFeatures({ plot, ground, buildings, layers = null, flow = 'auto', seed = 1, lotDz = null }) {
    const { W, D, LW, LD, family, lots } = plot;
    const effectiveFlow = resolveVerticalFlow(flow, family, seed);
    const terraces = lotDz || planLotTerraces({ plot, buildings, flow: effectiveFlow, seed });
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
    const markSlope = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < D) slopeMask[x + y * W] = 1; };
    const overpass = planHighwayOverpass(plot);
    if (overpass) {
        for (const [ox, oy] of overpass.protectedCoords || []) markSlope(ox, oy);
    }
    const metro = planMetroTrack(plot);
    if (metro) {
        for (const [mx, my] of metro.protectedCoords || []) markSlope(mx, my);
    }

    // 1. Detect adjacent lot height transitions -> SF sloped roads & pedestrian terrace stairs.
    const seenSeam = new Set();
    const lotAt = (lx, ly) => (lx >= 0 && ly >= 0 && lx < LW && ly < LD ? lots[lx + ly * LW] : null);
    for (let ly = 0; ly < LD; ly++) for (let lx = 0; lx < LW; lx++) {
        const a = lotAt(lx, ly); if (!a) continue;
        const za = terraces[lx + ly * LW];
        for (const [dx, dy, axis] of [[1, 0, 'x'], [0, 1, 'y']]) {
            const bx = lx + dx, by = ly + dy;
            const b = lotAt(bx, by); if (!b) continue;
            const zb = terraces[bx + by * LW];
            if (za === zb) continue;
            const seamKey = `${lx},${ly}->${bx},${by}`;
            if (seenSeam.has(seamKey)) continue;
            seenSeam.add(seamKey);

            const highLot = za > zb ? a : b;
            const lowLot = za > zb ? b : a;
            const zLow = Math.min(za, zb);
            const zHigh = Math.max(za, zb);
            const steps = Math.min(4, zHigh - zLow);
            // Direction from low lot toward high lot (uphill vector)
            const ux = Math.sign(highLot.lx - lowLot.lx);
            const uy = Math.sign(highLot.ly - lowLot.ly);
            const yaw = stairYawFor(ux, uy);

            const bothRoad = Boolean(a.road && b.road);
            if (bothRoad) {
                // San Francisco sloped road: center 4-cell carriageway uses road_slope/cobble_slope,
                // flanking 2-cell sidewalks on each side use parallel sidewalk_stair treads!
                const roadCells = [], stairCells = [];
                for (let step = 0; step < steps; step++) {
                    const depthOff = step;
                    for (let t = 0; t < 8; t++) {
                        // Place step cells along lowLot's edge nearest highLot.
                        const cx = axis === 'x'
                            ? (ux > 0 ? highLot.x0 - 1 - depthOff : highLot.x0 + 8 + depthOff)
                            : lowLot.x0 + t;
                        const cy = axis === 'y'
                            ? (uy > 0 ? highLot.y0 - 1 - depthOff : highLot.y0 + 8 + depthOff)
                            : lowLot.y0 + t;
                        const dzVal = zHigh - step;
                        const isCarriageway = t >= 2 && t <= 5;
                        const rec = { x: cx, y: cy, dz: dzVal, yaw };
                        if (isCarriageway) roadCells.push(rec); else stairCells.push(rec);
                        markSlope(cx, cy);
                    }
                }
                features.push({ kind: 'road_slope', axis, ux, uy, yaw, zLow, zHigh, roadCells, stairCells });
            } else {
                // Terrace seam between non-road lots or between a road and a block lot:
                // Build a clean public staircase (away from buildings) + retaining-wall ladders on steep drops + safety railings.
                const stairs = [], rails = [], ladders = [];
                // Find open span along the seam for a 3-wide (fallback 2-wide) staircase (avoid buildings and driveways).
                let widthStair = 3;
                let candidates = [];
                for (const wCand of [3, 2]) {
                    candidates = [];
                    for (let t = 1; t <= 6 - wCand; t++) {
                        let ok = true;
                        for (let k = 0; k < wCand && ok; k++) {
                            const tx = axis === 'x' ? highLot.x0 : lowLot.x0 + t + k;
                            const ty = axis === 'y' ? highLot.y0 : lowLot.y0 + t + k;
                            if (nearBuilding(tx, ty, 0) || layerBlocked(tx, ty, 1) || ground?.cls?.[tx + ty * W] === 'driveway') { ok = false; break; }
                            for (let step = 0; step < steps && ok; step++) {
                                const sx = axis === 'x' ? (ux > 0 ? highLot.x0 - 1 - step : highLot.x0 + 8 + step) : lowLot.x0 + t + k;
                                const sy = axis === 'y' ? (uy > 0 ? highLot.y0 - 1 - step : highLot.y0 + 8 + step) : lowLot.y0 + t + k;
                                if (nearBuilding(sx, sy, 0) || layerBlocked(sx, sy, 1) || ground?.cls?.[sx + sy * W] === 'driveway') ok = false;
                            }
                        }
                        if (ok) candidates.push(t);
                    }
                    if (candidates.length) { widthStair = wCand; break; }
                }
                const stairStart = candidates.length ? candidates[Math.floor(unit(`${seed}:stair:${seamKey}`) * candidates.length)] : null;
                const stairOffsets = new Set(stairStart != null ? Array.from({ length: widthStair }, (_, k) => stairStart + k) : []);
                // Plan retaining-wall ladder slots on drops >= 2 away from stairs and roads.
                const ladderOffsets = new Set();
                if (zHigh - zLow >= 2) {
                    for (const t of [1, 6]) {
                        if (stairOffsets.has(t) || stairOffsets.has(t - 1) || stairOffsets.has(t + 1)) continue;
                        const edgeX = axis === 'x' ? (ux > 0 ? highLot.x0 : highLot.x0 + 7) : highLot.x0 + t;
                        const edgeY = axis === 'y' ? (uy > 0 ? highLot.y0 : highLot.y0 + 7) : highLot.y0 + t;
                        const lx = axis === 'x' ? (ux > 0 ? highLot.x0 - 1 : highLot.x0 + 8) : highLot.x0 + t;
                        const ly = axis === 'y' ? (uy > 0 ? highLot.y0 - 1 : highLot.y0 + 8) : highLot.y0 + t;
                        if (!nearBuilding(edgeX, edgeY, 1) && !nearBuilding(lx, ly, 1) && !roadMask[lx + ly * W] && !roadMask[edgeX + edgeY * W]
                            && !layerBlocked(lx, ly, 1) && !layerBlocked(edgeX, edgeY, 1) && ground?.cls?.[lx + ly * W] !== 'driveway') {
                            ladderOffsets.add(t);
                            ladders.push({ x: lx, y: ly, backX: edgeX, backY: edgeY, dzLow: zLow, dzHigh: zHigh });
                            markSlope(lx, ly);
                            if (ladderOffsets.size >= 1) break;
                        }
                    }
                }
                for (let t = 0; t < 8; t++) {
                    const edgeX = axis === 'x' ? (ux > 0 ? highLot.x0 : highLot.x0 + 7) : highLot.x0 + t;
                    const edgeY = axis === 'y' ? (uy > 0 ? highLot.y0 : highLot.y0 + 7) : highLot.y0 + t;
                    if (stairOffsets.has(t)) {
                        for (let step = 0; step < steps; step++) {
                            const sx = axis === 'x' ? (ux > 0 ? highLot.x0 - 1 - step : highLot.x0 + 8 + step) : highLot.x0 + t;
                            const sy = axis === 'y' ? (uy > 0 ? highLot.y0 - 1 - step : highLot.y0 + 8 + step) : highLot.y0 + t;
                            stairs.push({ x: sx, y: sy, dz: zHigh - step, yaw });
                            markSlope(sx, sy);
                        }
                    } else if (!ladderOffsets.has(t) && !nearBuilding(edgeX, edgeY, 0) && !roadMask[edgeX + edgeY * W]
                        && ground?.cls?.[edgeX + edgeY * W] !== 'driveway' && !layerBlocked(edgeX, edgeY, 1)) {
                        // Leave mild 1-step road edges open; guard steep drops >= 2 continuously along the entire edge.
                        if (lowLot.road && (zHigh - zLow) < 2 && t >= 2 && t <= 5) continue;
                        rails.push({ x: edgeX, y: edgeY, dz: zHigh });
                    }
                }
                if (stairs.length || rails.length || ladders.length) {
                    features.push({ kind: 'terrace_edge', zLow, zHigh, yaw, stairs, rails, ladders });
                }
            }
        }
    }

    // 2. Steep Concrete Drainage Channels (sheer 3-block vertical drops with railed upper cover edges, bridges, and wall ladders).
    const wantDitch = family === 'canal_district' || family === 'highway_viaduct'
        || (!layers && ['industrial', 'harbor'].includes(family) && unit(`${family}:${seed}:ditch`) < 0.45);
    if (wantDitch) {
        const midY = Math.floor(D / 2);
        const widthTry = [7, 6, 5];
        let bestRow = null, ditchW = 6;
        const depth = Math.min(3, Math.max(1, (plot.datum ?? 4) - 1));
        const hitsProtectedRow = (cand, wCand) => {
            if (plot.overpass && cand + wCand >= plot.mainRow * 8 - 1 && cand <= plot.mainRow * 8 + 8) return true;
            if (plot.insertion && cand - 2 <= plot.insertion.y && cand + wCand + 1 >= plot.insertion.y) return true;
            return false;
        };
        // Priority 1: full-width building-free East-West row avoiding overpass & insertion.
        for (const wCand of widthTry) {
            for (let off = 0; off <= Math.floor(D / 2); off++) {
                for (const cand of [midY - off, midY + off]) {
                    if (cand < 4 || cand + wCand > D - 5 || hitsProtectedRow(cand, wCand)) continue;
                    let clear = true;
                    for (let x = 2; x <= W - 3 && clear; x++) {
                        for (let dy = -1; dy <= wCand && clear; dy++) {
                            if (nearBuilding(x, cand + dy, 1) || layerBlocked(x, cand + dy, 1) || slopeMask[x + (cand + dy) * W] || ground?.mat?.[x + (cand + dy) * W] === 'air') clear = false;
                        }
                    }
                    if (clear) { bestRow = cand; ditchW = wCand; break; }
                }
                if (bestRow != null) break;
            }
            if (bestRow != null) break;
        }
        if (bestRow != null) {
            const bridges = [];
            let x = 3;
            while (x < W - 4) {
                if (roadMask[x + bestRow * W]) {
                    let end = x;
                    while (end + 1 < W - 3 && roadMask[(end + 1) + bestRow * W]) end++;
                    const mid = Math.floor((x + end) / 2);
                    const bw = Math.min(4, Math.max(3, end - x + 1));
                    bridges.push({ x0: Math.max(3, Math.min(W - 3 - bw, mid - Math.floor(bw / 2))), w: bw });
                    x = end + 1;
                } else x++;
            }
            if (!bridges.length) {
                bridges.push({ x0: Math.max(6, Math.floor(W * 0.28)), w: 3 }, { x0: Math.min(W - 10, Math.floor(W * 0.65)), w: 3 });
            }
            features.push({
                kind: 'canal', axis: 'x', y0: bestRow, width: ditchW, x0: 2, x1: W - 3,
                bridges: bridges.slice(0, 3), depth, mainRow: plot.mainRow ?? null
            });
            for (let cx = 2; cx <= W - 3; cx++) {
                for (let dy = -1; dy <= ditchW; dy++) markSlope(cx, bestRow + dy);
            }
        } else if (!plot.overpass && plot.mainRow != null && family === 'canal_district') {
            // Priority 2 (canal_district): route wide recessed channel down mainRow trimmed clear of insertion.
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
                    bridges: bridges.slice(0, 3), depth, mainRow: plot.mainRow ?? null
                });
                for (let cx = x0; cx <= x1; cx++) {
                    for (let dy = -1; dy <= dW; dy++) markSlope(cx, y0 + dy);
                }
            }
        } else if (plot.overpass && family === 'highway_viaduct') {
            // Priority 3 (highway_viaduct): North-South drainage canal along an open cross-street flowing under the overpass.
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
                    bridges: bridges.slice(0, 3), depth, mainRow: plot.mainRow ?? null
                });
                for (let cy = y0; cy <= y1; cy++) {
                    for (let dx = 0; dx < dW; dx++) markSlope(cx0 + dx, cy);
                }
            }
        }
    }

    // 3. Locate tactical highPad and lowerPad (open 4x4 areas clear of buildings and slopes).
    const findPad = targetDz => {
        let best = null;
        for (const lot of lots || []) {
            if (lot.road) continue;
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
        if (slopeMask[x + y * W]) protectedCoords.push([x, y]);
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
        lotDz: terraces,
        baseDz,
        slopeMask,
        features,
        overpass,
        metro,
        highPad,
        lowerPad,
        protectedCoords
    };
}

/** Surface slope material matching biome aesthetic. */
function roadSlopeMatFor(family) {
    return ['old_quarter', 'canal_district'].includes(family) ? MAT.cobble_slope : MAT.road_slope;
}

/**
 * Compile base terrace elevations BEFORE buildings, pieces, and edges are placed so every lot and street edge
 * starts cleanly at its terrace ground level `G + baseDz[x, y]`.
 */
export function compileTerrainBase(m, terrain, layout, mats) {
    if (!terrain?.baseDz) return;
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

function roadLotCellsFlag(layout, x, y) {
    const lx = Math.floor(x / 8), ly = Math.floor(y / 8);
    const lots = layout?.plot?.lots;
    if (!lots) return false;
    return !!lots.find(l => l.lx === lx && l.ly === ly)?.road;
}

/**
 * Compile sloped roads, parallel sidewalk stairs, terrace staircases, retaining railings, and canals onto `m.store`.
 * Must run AFTER buildings, bay pieces, and world edges so hints & stairs sit cleanly on the final terrain.
 */
export function compileTerrainFeatures(m, terrain, layout) {
    if (!terrain) return null;
    const s = m.store, G = m.G, W = layout.width, D = layout.depth;
    const family = layout.plot?.family || 'downtown';
    const dzMap = terrain.baseDz ? Array.from(terrain.baseDz) : new Array(W * D).fill(0);
    const kindMap = new Array(W * D).fill('flat');
    for (let i = 0; i < dzMap.length; i++) if (dzMap[i] !== 0) kindMap[i] = dzMap[i] > 0 ? 'terrace_high' : 'terrace_low';

    const clearAbove = (x, y, zFrom, zTo = zFrom + 4) => {
        for (let z = zFrom; z <= zTo && z < s.height; z++) {
            if (s.inBounds(x, y, z)) s.set(x, y, z, AIR);
        }
    };
    const isFootprintFree = (x, y) => !layout.buildings.some(b =>
        x >= b.x0 && x < b.x0 + b.w && y >= b.y0 && y < b.y0 + b.d
    ) && !m.keep?.has(`${x},${y}`);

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

    const roadSlopeMat = roadSlopeMatFor(family);
    const terrainLadders = [];
    const stairCellSet = new Set();

    for (const f of terrain.features || []) {
        if (f.kind === 'road_slope') {
            for (const c of f.roadCells || []) {
                placeRamp(c.x, c.y, Math.max(1, G + c.dz), roadSlopeMat, c.yaw, 'road_slope');
            }
            for (const c of f.stairCells || []) {
                placeRamp(c.x, c.y, Math.max(1, G + c.dz), MAT.sidewalk_stair, c.yaw, 'stair');
            }
        } else if (f.kind === 'terrace_edge') {
            for (const st of f.stairs || []) {
                placeRamp(st.x, st.y, Math.max(1, G + st.dz), MAT.sidewalk_stair, st.yaw, 'stair');
            }
            for (const r of f.rails || []) {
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
                    if (s.inBounds(ex, y, G + 2) && isFootprintFree(ex, y) && s.isSolid(ex, y, G) && s.get(ex, y, G + 1) === AIR) {
                        s.set(ex, y, G + 1, MAT.railing);
                    }
                }
            }
            // Guard short north/south ditch end-caps too (including corners at x0-1 and x0+width) so the entire basin perimeter closes cleanly.
            for (const ey of [y0 - 1, y1 + 1]) {
                for (let dx = -1; dx <= width; dx++) {
                    const x = x0 + dx;
                    if (ladderTops.has(`${x},${ey}`)) continue;
                    if (s.inBounds(x, ey, G + 2) && isFootprintFree(x, ey) && s.isSolid(x, ey, G) && s.get(x, ey, G + 1) === AIR) {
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
        } else if (f.kind === 'canal') {
            const { x0, x1, y0, width } = f;
            const ditchZ = Math.max(1, G - (f.depth ?? 3));
            const depth = Math.max(1, G - ditchZ);
            const bridgeSet = new Set();
            for (const b of f.bridges || []) for (let x = b.x0; x < b.x0 + b.w; x++) bridgeSet.add(x);

            for (let x = x0; x <= x1; x++) {
                for (const ey of [y0 - 1, y0 + width]) {
                    if (s.inBounds(x, ey, G) && isFootprintFree(x, ey)) {
                        s.set(x, ey, 0, MAT.bedrock);
                        for (let z = 1; z < G; z++) s.set(x, ey, z, MAT.concrete_wall);
                        s.set(x, ey, G, MAT.cobble);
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
            // Sheer retaining walls replace hill-like bank stairs: bolt vertical steel ladders directly to the walls and guard steep edges with cover railings.
            const ladderCandidates = [x0 + 3, x0 + 10, Math.floor((x0 + x1) / 2), x1 - 10, x1 - 3]
                .filter((x, idx, arr) => arr.indexOf(x) === idx && x >= x0 + 1 && x <= x1 - 1 && !bridgeSet.has(x));
            const ladderTops = new Set();
            for (const x of ladderCandidates) {
                for (const [qy, backY] of [[y0, y0 - 1], ...(width >= 4 ? [[y0 + width - 1, y0 + width]] : [])]) {
                    if (stairCellSet.has(`${x},${qy}`) || ladderTops.has(`${x - 1},${backY}`) || ladderTops.has(`${x + 1},${backY}`)) continue;
                    if (!s.inBounds(x, qy, G + 2) || !s.inBounds(x, backY, G + 2)) continue;
                    if (!isFootprintFree(x, qy) || !isFootprintFree(x, backY)) continue;
                    for (let z = 1; z < G; z++) s.set(x, backY, z, MAT.concrete_wall);
                    s.set(x, backY, G, MAT.cobble);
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
            // Steep drop rims get continuous steel cover railings along the entire ditch (open only at bridges & ladders).
            for (let x = x0; x <= x1; x++) {
                if (bridgeSet.has(x)) continue;
                for (const ey of [y0 - 1, y0 + width]) {
                    if (ladderTops.has(`${x},${ey}`)) continue;
                    if (s.inBounds(x, ey, G + 2) && isFootprintFree(x, ey) && s.isSolid(x, ey, G) && s.get(x, ey, G + 1) === AIR) {
                        s.set(x, ey, G + 1, MAT.railing);
                    }
                }
            }
            // Guard short west/east ditch end-caps (including corners at y0-1 and y0+width) so the full channel perimeter closes cleanly.
            for (const ex of [x0 - 1, x1 + 1]) {
                for (let dy = -1; dy <= width; dy++) {
                    const y = y0 + dy;
                    if (ladderTops.has(`${ex},${y}`)) continue;
                    if (s.inBounds(ex, y, G + 2) && isFootprintFree(ex, y) && s.isSolid(ex, y, G) && s.get(ex, y, G + 1) === AIR) {
                        s.set(ex, y, G + 1, MAT.railing);
                    }
                }
            }
            // Bridge edges also carry cover railings over the deep channel.
            for (const b of f.bridges || []) {
                for (const rx of [b.x0, b.x0 + b.w - 1]) {
                    for (let dy = 0; dy < width; dy++) {
                        const y = y0 + dy;
                        if (s.inBounds(rx, y, G + 2) && isFootprintFree(rx, y) && s.isSolid(rx, y, G) && s.get(rx, y, G + 1) === AIR) {
                            s.set(rx, y, G + 1, MAT.railing);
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
    return terrain;
}
