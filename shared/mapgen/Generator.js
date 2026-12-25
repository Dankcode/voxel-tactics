import { rasterRoadNetwork,pointInRegion } from './RoadGeometry.js';
import { B } from '../content/balance.js';
import { solveReferenceParcels } from './ParcelFormula.js';

import { LOT, BAY, STOREY } from './KitMetric.js';
import { createPlot, familyForSite, PLOT_FAMILIES, plotLot, SIDE_VEC, OPPOSITE } from './PlotCatalogue.js';
import { LOT_KINDS, DISTRICT_WALLS, DISTRICT_PALETTE, lotKindsFor } from './LotCatalogue.js';
import { Field, picturePrior, lineOfPlay, sightlineField, heightIntent, noiseField, gridPath, fbm, NOISE_LAYERS } from './Fields.js';
import { roadLotCells, solveDistricts, solveLots, placeBuildings, classifyBays, solveBays, piecesFromBays, planPockets, bayCompatible } from './ExteriorSolver.js';
import { planParcelPins, planStreetTrees, planRoadsideCover } from './ParcelTemplates.js';
import { placeCore, solveInteriorPlan, bayGridOf } from './InteriorPlanSolver.js';
import { solveFacadeV3 } from './FacadeSolver.js';
import { storeyRange } from './DesignFormula.js';
import { solveLayers } from './LayerSolver.js';
import { solveSite } from './SiteSolver.js';
import { designProgrammes, addPocketPods } from './OperationDesigner.js';
import { fireEscapeTemplate, FIRE_ESCAPE, SIDE_FRAME, facadeOrigin, facadeLength, landingEnd } from './AccessModules.js';
import { hashString } from '../util/Rng.js';
import { solveWaveFunctionCollapse } from '../generation/WaveFunctionCollapse.js';
import { buildWithRepair } from './Repair.js';
import { gradeMap } from './MapGrade.js';
import { planLotTerraces, planTerrainFeatures, OPERATION_FLOWS } from './TerrainFeatures.js';
import { planPrisonComplex } from './PrisonComplex.js';
import { planSkyscraperRooftop } from './RooftopComplex.js';
import { planSewerComplex } from './SewerComplex.js';

export { OPERATION_FLOWS };

export const GENERATOR_VERSION = '4.8.0';
const unit = s => (hashString(s) >>> 0) / 4294967296;
const SIDES = ['n', 'e', 's', 'w'];
const k2 = (x, y) => `${x},${y}`;

function plantCourts(plot, ground, lotKind, protectedCells) {
    if (plot.sewer || plot.metro || plot.prison || plot.rooftop) return;
    const { W, seed, family } = plot;
    for (const lot of plot.lots) {
        if (lot.void || lot.road) continue;
        const kind = lotKind(lot);
        const hospital = kind === 'objective_hospital';
        if (!hospital && !['plaza','civic_plaza','courtyard_park','market_square','pocket_park','civic_green','overlook_plaza'].includes(kind)) continue;
        const key = `${family}:${seed}:garden:${lot.lx},${lot.ly}`;
        const cx = 3 + unit(key) * 2, cy = 3 + unit(key + ':y') * 2;
        const angle = unit(key + ':angle') * Math.PI, c = Math.cos(angle), s = Math.sin(angle);
        for (let j = 0; j < LOT; j++) for (let i = 0; i < LOT; i++) {
            const x = lot.x0+i, y = lot.y0+j, k = x+y*W;
            const dx = i+.5-cx, dy = j+.5-cy;
            const path = protectedCells.has(k2(x,y));
            if (hospital) {
                if (path || (lot.ly === plot.objective.ly + (plot.objective.front === 's' ? 2 : 0) &&
                    Math.abs(x+.5-(plot.objective.lx+1.5)*LOT) <= 3)) ground.mat[k] = ground.cls[k] = 'paving';
            } else if (!path && Math.hypot((c*dx+s*dy)/2.9,(c*dy-s*dx)/2.1) < .87 + unit(key + ':' + k) * .25) {
                ground.mat[k] = ground.cls[k] = 'lawn';
            }
        }
    }
}

function groundFromPlot(plot, lotKind) {
    const { W, D, family } = plot, mat = new Array(W * D).fill('concrete'), cls = new Array(W * D).fill('concrete');
    const roadMat = {
        old_quarter: c => (c.mat === 'asphalt' ? 'cobble' : 'stone_floor'),
        winter_outpost: c => (c.mat === 'asphalt' ? 'asphalt' : 'snow'),
        harbor: c => (c.mat === 'asphalt' ? 'asphalt' : 'concrete'),
        canal_district: c => (c.mat === 'asphalt' ? 'cobble' : 'stone_floor'),
        hillside_avenue: c => (c.mat === 'asphalt' ? 'asphalt' : 'concrete'),
        tunnel_pass: c => (c.mat === 'asphalt' ? 'asphalt' : 'concrete'),
        sewer_works: c => (c.mat === 'asphalt' ? 'concrete' : 'stone_floor'),
        highway_overpass: c => (c.mat === 'asphalt' ? 'asphalt' : 'concrete'),
        highway_viaduct: c => (c.mat === 'asphalt' ? 'asphalt' : 'cobble'),
        metro_line: c => (c.mat === 'asphalt' ? 'tile_dark' : 'stone_floor'),
        prison_complex: () => 'concrete',
        skyscraper_rooftop: () => 'paving'
    }[family];
    const lotGround = g => {
        if (family === 'winter_outpost') return (g === 'concrete' || g === 'asphalt') ? g : 'snow';
        if (family === 'old_quarter') return (g === 'asphalt' || g === 'concrete') ? 'cobble' : g;
        return g;
    };
    for (const lot of plot.lots) {
        if (lot.void) {
            for (let y = lot.y0; y < lot.y0 + LOT; y++) for (let x = lot.x0; x < lot.x0 + LOT; x++) { mat[x + y * W] = 'air'; cls[x + y * W] = 'air'; }
        } else if (lot.road) {
            for (const c of roadLotCells(lot.road)) {
                const i = lot.x0 + c.cx + (lot.y0 + c.cy) * W;
                mat[i] = roadMat ? roadMat(c) : c.mat;
                cls[i] = c.cls;
            }
        } else {
            const g = lotGround(LOT_KINDS[lotKind(lot)]?.ground || 'concrete');
            for (let y = lot.y0; y < lot.y0 + LOT; y++) for (let x = lot.x0; x < lot.x0 + LOT; x++) { mat[x + y * W] = g; cls[x + y * W] = g; }
        }
    }
    return { mat, cls };
}

const DRIVEWAY_LOTS = new Set(['parking_lot', 'transit_bay', 'fuel_forecourt', 'depot_yard', 'loading_yard', 'motor_pool']);

function carveDriveways(plot, ground, lotKind, protect) {
    const { W, family } = plot;
    const apronMat = family === 'old_quarter' || family === 'canal_district' ? 'cobble' : 'asphalt';
    const order = ['s', 'n', 'w', 'e'];
    const parkingLots = [];
    for (const lot of plot.lots) {
        if (lot.road || lot.void) continue;
        const kind = lotKind(lot);
        if (!DRIVEWAY_LOTS.has(kind)) continue;
        const side = order.find(s => {
            const [dx, dy] = SIDE_VEC[s];
            const nb = plotLot(plot, lot.lx + dx, lot.ly + dy);
            return nb?.road && !nb?.void;
        }) || null;
        let apron = null;
        if (side) {
            const [dx, dy] = SIDE_VEC[side];
            const r = plotLot(plot, lot.lx + dx, lot.ly + dy);
            const lotSurf = ground.mat[lot.x0 + 4 + (lot.y0 + 4) * W] || 'asphalt';
            let ax0 = W, ay0 = plot.D, ax1 = -1, ay1 = -1;
            for (let t = 2; t <= 5; t++) {
                for (let k = 0; k < 2; k++) {
                    const rx = side === 's' || side === 'n' ? lot.x0 + t : side === 'e' ? r.x0 + k : r.x0 + 6 + k;
                    const ry = side === 'w' || side === 'e' ? lot.y0 + t : side === 's' ? r.y0 + k : r.y0 + 6 + k;
                    const ri = rx + ry * W;
                    ground.mat[ri] = apronMat;
                    ground.cls[ri] = 'driveway';
                    protect(rx, ry, 0);
                    ax0 = Math.min(ax0, rx); ay0 = Math.min(ay0, ry);
                    ax1 = Math.max(ax1, rx); ay1 = Math.max(ay1, ry);

                    const lx = side === 's' || side === 'n' ? lot.x0 + t : side === 'e' ? lot.x0 + 6 + k : lot.x0 + k;
                    const ly = side === 'w' || side === 'e' ? lot.y0 + t : side === 's' ? lot.y0 + 6 + k : lot.y0 + k;
                    const li = lx + ly * W;
                    ground.mat[li] = lotSurf;
                    ground.cls[li] = 'driveway';
                    protect(lx, ly, 0);
                    ax0 = Math.min(ax0, lx); ay0 = Math.min(ay0, ly);
                    ax1 = Math.max(ax1, lx); ay1 = Math.max(ay1, ly);
                }
            }
            if (ax1 >= ax0 && ay1 >= ay0) apron = { x0: ax0, y0: ay0, x1: ax1, y1: ay1 };
        }
        parkingLots.push({ x0: lot.x0, y0: lot.y0, w: LOT, d: LOT, side, kind, apron });
    }
    return parkingLots;
}

function markParking(plot, ground, lotKind) {
    for (const lot of plot.lots) {
        if (lot.road || lotKind(lot) !== 'parking_lot') continue;
        void lot;
    }
}

function planExits(b, seed) {
    const exits = [], side = b.front, len = side === 'n' || side === 's' ? b.w : b.d;
    const mid = Math.floor(len / 2), pos = (mid % 2 ? mid : mid + 1) + 2 * Math.round((unit(`${seed}:${b.id}:door`) - 0.5) * 2);
    const at = (s, p) => s === 'n' ? { x: p, y: 0 } : s === 's' ? { x: p, y: b.d - 1 } : s === 'w' ? { x: 0, y: p } : { x: b.w - 1, y: p };
    const clamp = (p, l) => Math.max(1, Math.min(l - 2, p % 2 ? p : p - 1));
    exits.push({ ...at(side, clamp(pos, len)), side, socket: 'street' });
    const back = SIDES.filter(s => s !== side && b.margins[s] >= 2).sort((a, c) => b.margins[c] - b.margins[a] || (a === OPPOSITE[side] ? -1 : 1))[0];
    if (back) {
        const l2 = back === 'n' || back === 's' ? b.w : b.d, m2 = Math.floor(l2 / 2);
        exits.push({ ...at(back, clamp(m2 % 2 ? m2 : m2 + 1, l2)), side: back, socket: 'alley' });
    }
    return exits;
}
const inwardBay = (b, e) => [Math.max(0, Math.min(bayGridOf(b.w, b.d).nbx - 1, (e.x === 0 ? 1 : e.x === b.w - 1 ? b.w - 2 : e.x) - 1 >> 1)), Math.max(0, Math.min(bayGridOf(b.w, b.d).nby - 1, (e.y === 0 ? 1 : e.y === b.d - 1 ? b.d - 2 : e.y) - 1 >> 1))];

function canPlaceCore(b, avoid) {
    const { nbx, nby } = bayGridOf(b.w, b.d);
    if (nbx < 3 || nby < 2) return false;
    for (let cj = 0; cj <= nby - 2; cj++) for (let ci = 0; ci <= nbx - 3; ci++) {
        let ok = true;
        for (let j = 0; j < 2 && ok; j++) for (let i = 0; i < 3 && ok; i++)
            if (avoid.some(([a, c]) => a === ci + i && c === cj + j)) ok = false;
        if (ok) return true;
    }
    return false;
}

function planAccess(b, exits, W, D, seed = 1, allowClosedRoof = false) {
    if (b.storeys <= 2 && b.roof === 'pitched') return null;
    if (allowClosedRoof && !b.objective && unit(`${seed}:${b.id}:closedRoof`) < 0.25) {
        return { module: 'closed_roof' };
    }
    const sides = SIDES.filter(s => s !== b.front).sort((a, c) => b.margins[c] - b.margins[a] || (a === OPPOSITE[b.front] ? -1 : 1));

    if (b.storeys >= 3 && !b.objective && unit(`${seed}:${b.id}:escape`) >= 0.78) return { module: 'roof_stair' };
    if (b.storeys >= 3) {
        for (const side of sides) {
            if (b.margins[side] < FIRE_ESCAPE.out + FIRE_ESCAPE.lip + FIRE_ESCAPE.apron) continue;
            const len = facadeLength(b, side), options = [];
            for (let offset = 1; offset + 5 <= len - 2; offset += 2) {
                const span = [offset - 1, offset + 6];
                if (exits.some(e => e.side === side && (side === 'n' || side === 's' ? e.x : e.y) >= span[0] && (side === 'n' || side === 's' ? e.x : e.y) <= span[1])) continue;
                const escapeBays = accessSlots(b, { module: 'fire_escape', side, offset }).map(sl => inwardBay(b, sl));
                if (!canPlaceCore(b, [...exits.map(e => inwardBay(b, e)), ...escapeBays])) continue;
                options.push(offset);
            }
            if (!options.length) continue;
            const offset = options.sort((a, c) => Math.abs(a + 2.5 - len / 2) - Math.abs(c + 2.5 - len / 2))[0];
            const doors = {}; for (let s = 1; s < b.storeys; s++) doors[s] = landingEnd(s) ? 4 : 0;
            return { module: 'fire_escape', side, offset, doors };
        }
        return { module: 'roof_stair' };
    }
    for (const side of sides) {
        if (b.margins[side] < 3) continue;
        const len = facadeLength(b, side);
        for (const offset of [1, len - 2]) {
            const p = side === 'n' || side === 's' ? { x: offset, y: side === 'n' ? 0 : b.d - 1 } : { x: side === 'w' ? 0 : b.w - 1, y: offset };
            if (exits.some(e => e.side === side && Math.abs((side === 'n' || side === 's' ? e.x : e.y) - offset) <= 1)) continue;
            return { module: 'roof_ladder', side, offset, slot: p };
        }
    }
    return null;
}

function accessSlots(b, access) {
    if (!access || !access.side) return [];
    const at = off => access.side === 'n' ? { x: off, y: 0 } : access.side === 's' ? { x: off, y: b.d - 1 } : access.side === 'w' ? { x: 0, y: off } : { x: b.w - 1, y: off };
    if (access.module === 'roof_ladder') return [at(access.offset)];
    return [0, 4].map(u => at(access.offset + u));
}

export function plotFromSite(site, seed) {
    const s = solveSite(site, seed);
    const cap=site.maxDimension??64;
    const W = Math.min(cap, Math.ceil(s.width / LOT) * LOT), D = Math.min(cap, Math.ceil(s.depth / LOT) * LOT);
    const buildings = s.buildings.map(b => {
        const w = b.w % 2 ? b.w : (b.w - 1 >= 11 ? b.w - 1 : b.w + 1), d = b.d % 2 ? b.d : (b.d - 1 >= 11 ? b.d - 1 : b.d + 1);
        return { ...b, w, d };
    });
    const family = familyForSite(site);
    const lots = [];
    for (let ly = 0; ly < D / LOT; ly++) for (let lx = 0; lx < W / LOT; lx++) lots.push({ lx, ly, x0: lx * LOT, y0: ly * LOT, road: null, block: 0 });
    const F = PLOT_FAMILIES[family];
    return { version: 1, family, theme: site.theme || F.theme, seed, W, D, LW: W / LOT, LD: D / LOT, datum: 4, height: 18, lots, blocks: [], roadExits: [], picture: true,
        insertion: { x: s.flow[0][0], y: s.flow[0][1], side: s.flow[0][0] < W / 2 ? 'w' : 'e' }, site: s, buildings,
        underground: site.underground?.kind || (family === 'downtown' ? 'subway' : 'storm-drain'), times: F.times, districts: F.districts };
}

export function solveLayoutV3(plot, { seed = 1, design: pinnedDesign = null, objectiveKind = null, verticalFlow = 'auto', timeOfDay = null, forceLevel = null, id = null, name = null, siteRead = null, floorSpecs = [] } = {}) {
    const { W, D } = plot, repairs = [];
    const inRegion=(x,y)=>pointInRegion(plot.site?.boundary,x,y);
    const toCell = ([u, v]) => plot.picture ? [Math.round(plot.site.transform.margin + u * plot.site.transform.frame.width * plot.site.transform.scale), Math.round(plot.site.transform.margin + v * plot.site.transform.frame.height * plot.site.transform.scale)] : [Math.round(u * W), Math.round(v * D)];

    const prior = picturePrior(siteRead, W, D, toCell);
    if (!plot.picture) {

        const density = {
            downtown: 0.80, undercity: 0.80, industrial: 0.80, suburb: 0.76, harbor: 0.80, winter_outpost: 0.74,
            old_quarter: 0.84, metro_line: 0.76,
            canal_district: 0.76, hillside_avenue: 0.80,
            tunnel_pass: 0.68, sewer_works: 0.48,
            prison_complex: 0.72, skyscraper_rooftop: 0.52
        }[plot.family] ?? 0.76;
        const dn = noiseField(`${plot.family}:${seed}:density`, W, D, 'lot');
        for (const lot of plot.lots) {
            if (lot.void) continue;
            for (let y = lot.y0; y < lot.y0 + LOT; y++) for (let x = lot.x0; x < lot.x0 + LOT; x++) {
                if (lot.road) { prior.road.set(x, y, 1); continue; }
                prior.building.set(x, y, Math.min(1, density * (0.55 + 0.9 * dn.get(x, y))));
                prior.green.set(x, y, ['suburb', 'winter_outpost'].includes(plot.family) ? 0.68 : ['hillside_avenue', 'tunnel_pass'].includes(plot.family) ? 0.38 : 0.25 * dn.get(y, x));
                prior.paved.set(x, y, ['suburb', 'winter_outpost'].includes(plot.family) ? 0.28 : 0.65);
                prior.height.set(x, y, Math.min(1, 0.25 + 0.6 * dn.get(y, x)));
            }
        }
    }
    const isVoidCell = (x, y) => !!plotLot(plot, Math.floor(x / LOT), Math.floor(y / LOT))?.void;
    const heightNoise = noiseField(`${plot.family}:${seed}`, W, D, 'district');
    let objectiveCell = plot.picture ? null : { x: (plot.objective.lx + plot.objective.size[0] / 2) * LOT, y: (plot.objective.ly + plot.objective.size[1] / 2) * LOT };
    const passPlot = (x, y) => x > 0 && y > 0 && x < W - 1 && y < D - 1 && !isVoidCell(x, y);
    const prelim = objectiveCell ? lineOfPlay(W, D, passPlot, plot.insertion, objectiveCell) : null;
    const fields = { prior, height: heightIntent(prior, heightNoise, objectiveCell), play: prelim || { dist: new Field(W, D, 20), flank: new Field(W, D, 20), along: new Field(W, D) } };

    let parcels, lotKindAt, buildings, districts;
    if (!plot.picture) {
        districts = solveDistricts(plot, fields, seed);
        const lots = solveLots(plot, districts, fields, seed);
        parcels = lots.parcels;
        lotKindAt = lot => lots.byLot.get(`${lot.lx},${lot.ly}`)?.kind || null;
        buildings = (plot.sewer || plot.metro === 'station' || plot.prison || plot.rooftop) ? [] : placeBuildings(plot, parcels, fields, seed);
        if (plot.metro === 'station') {
            plot.insertion.y = unit(`entry:${seed}`) < .5 ? 5 : D-6;
        }
        if (plot.prison) {
            plot.prisonPlan = planPrisonComplex(plot, seed);
            plot.insertion = plot.prisonPlan.insertion;
        }
        if (plot.rooftop) {
            plot.rooftopPlan = planSkyscraperRooftop(plot, seed);
            plot.insertion = plot.rooftopPlan.insertion;
        }
        if (plot.sewer) {
            plot.sewerPlan = planSewerComplex(plot, seed);
            plot.insertion = plot.sewerPlan.insertion;
        }
        plot.lotKinds = Object.fromEntries([...lots.byLot].map(([k, p]) => [k, p.kind]));
    } else {
        ({ parcels, lotKindAt, buildings, districts } = pictureLots(plot, fields, seed, siteRead));

        if (pinnedDesign) for (const b of buildings) {
            const floors = pinnedDesign.programs.filter(p => p.building === b.id).length;
            if (floors && floors !== b.storeys) { repairs.push({ kind: 'played-height', id: b.id, observed: b.storeys, played: floors }); b.storeys = floors; }
            b.objective = b.id === pinnedDesign.mission.target.building;
        }
    }

    const lotDz = plot.picture ? null : planLotTerraces({ plot, buildings, flow: verticalFlow, seed });
    if (lotDz) for (const b of buildings) {
        const cx = Math.max(0, Math.min(plot.LW - 1, Math.floor((b.x0 + b.w / 2) / LOT)));
        const cy = Math.max(0, Math.min(plot.LD - 1, Math.floor((b.y0 + b.d / 2) / LOT)));
        const dz = lotDz[cx + cy * plot.LW] || 0;
        b.baseZ = Math.max(1, plot.datum + dz);
        const maxStoreys = Math.max(1, Math.floor((plot.height - 2 - b.baseZ) / STOREY));
        if (b.storeys > maxStoreys) { repairs.push({ kind: 'terrace-clamp', id: b.id, from: b.storeys, to: maxStoreys }); b.storeys = maxStoreys; }
    }

    if (!plot.picture) for (const b of buildings) {
        const [lo, hi] = storeyRange(null, !!b.objective);
        const special = plot.sewer || plot.rooftop || plot.prison || plot.tunnel || plot.metro || plot.lab;
        const cap = Math.max(1, Math.floor((plot.height - 2 - (b.baseZ ?? plot.datum)) / STOREY));
        const to = b.objective ? (special ? b.storeys : Math.min(cap, Math.max(lo, Math.min(hi, b.storeys)))) : Math.min(hi, b.storeys);
        if (to !== b.storeys) { repairs.push({ kind: 'formula-storeys', id: b.id, from: b.storeys, to }); b.storeys = to; }
    }

    for (const b of buildings) {

        const [street, alley] = planExits(b, seed);
        b.access = planAccess(b, [street], W, D, seed, !plot.picture);
        if (!b.access && b.storeys >= 3) { repairs.push({ kind: 'storeys-for-access', id: b.id, from: b.storeys, to: 2 }); b.storeys = 2; b.access = planAccess(b, [street], W, D, seed, !plot.picture); }
        if (b.access?.module === 'closed_roof' && b.storeys >= 3 && !b.objective) { repairs.push({ kind: 'drop-sealed-storeys', id: b.id, from: b.storeys, to: 2 }); b.storeys = 2; }
        b.exits = [street];
        if (alley) {
            const span = b.access?.module === 'fire_escape' && b.access.side === alley.side ? [b.access.offset - 2, b.access.offset + 7] : b.access?.side === alley.side ? [b.access.offset - 2, b.access.offset + 2] : null;
            const pos = alley.side === 'n' || alley.side === 's' ? alley.x : alley.y, len = alley.side === 'n' || alley.side === 's' ? b.w : b.d;
            if (!span || pos < span[0] || pos > span[1]) b.exits.push(alley);
            else for (const p of [span[0] - 1, span[1] + 1, span[0] - 3, span[1] + 3]) if (p >= 1 && p <= len - 2 && p % 2 === 1) { b.exits.push(alley.side === 'n' || alley.side === 's' ? { ...alley, x: p } : { ...alley, y: p }); break; }
        }
    }

    const target = buildings.find(b => b.objective) || buildings.slice().sort((a, c) => c.storeys - a.storeys || c.w * c.d - a.w * a.d)[0] || null;
    if (target) {
        target.objective = true;
        if (target.access?.module === 'closed_roof') {
            target.access = planAccess(target, [target.exits[0]], W, D, seed, false);
            if (!target.access && target.storeys >= 3) { target.storeys = 2; target.access = planAccess(target, [target.exits[0]], W, D, seed, false); }
        }
    }
    const blockRects = buildings.length ? buildings : (plot.prisonPlan?.wings || plot.rooftopPlan?.buildings || []);
    const inside = (x, y) => blockRects.some(b => x >= b.x0 && y >= b.y0 && x < b.x0 + b.w && y < b.y0 + b.d);
    const door = target?.exits?.[0], ox = door ? SIDE_VEC[door.side][0] : 0, oy = door ? SIDE_VEC[door.side][1] : 0;
    const goal = target
        ? { x: target.x0 + door.x + ox * 3, y: target.y0 + door.y + oy * 3 }
        : plot.metro === 'station' ? {x: W >> 1, y: D >> 1}
        : plot.prisonPlan?.goal
            ? plot.prisonPlan.goal
            : plot.rooftopPlan?.goal
                ? plot.rooftopPlan.goal
                : plot.sewerPlan?.goal
                    ? plot.sewerPlan.goal
                    : { x: plot.insertion.x < W / 2 ? W - 6 : 5, y: Math.max(4, Math.min(D - 5, (plot.mainRow ?? 2) * 8 + 3)) };
    const accessObstacles=new Set(buildings.filter(b=>b.access?.module==='fire_escape').flatMap(b=>fireEscapeTemplate({side:b.access.side,origin:facadeOrigin(b,b.access.side,b.access.offset),datum:0,storeys:b.storeys}).cells.filter(c=>c.role==='post'&&c.z===1).map(c=>k2(c.x,c.y))));
    const rooftopBounds = plot.rooftop ? (x, y) => x >= 2 && y >= 2 && x <= W - 3 && y <= D - 3 : () => true;
    const sewerBounds = plot.sewerPlan ? (x, y) => plot.sewerPlan.passable(x, y) : () => true;
    const passable = (x, y) => inRegion(x,y)&&!isVoidCell(x, y)&&sewerBounds(x, y)&&!accessObstacles.has(k2(x,y)) && x > 0 && y > 0 && x < W - 1 && y < D - 1 && rooftopBounds(x, y) && !inside(x, y);

    const waypoints = plot.picture ? plot.site.flow.slice(1).map(([x, y]) => ({ x, y })) : [];
    for (const w of waypoints) if (!passable(w.x, w.y)) throw Error(`Gameplay waypoint ${w.x},${w.y} is blocked; revise image analysis flow`);
    const play = lineOfPlay(W, D, passable, plot.insertion, goal, { via: waypoints });
    fields.play = play;
    objectiveCell = target ? { x: target.x0 + (target.w >> 1), y: target.y0 + (target.d >> 1) } : { x: goal.x, y: goal.y };

    const protectedCells = new Set(), protect = (x, y, r = 0) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) protectedCells.add(k2(x + dx, y + dy)); };
    for (let dy = -1; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) protect(plot.insertion.x + dx, plot.insertion.y + dy);
    for (const p of play.main.path) protect(p.x, p.y);
    for (const f of play.flanks) for (const p of f.path) protect(p.x, p.y);
    for (const b of buildings) {
        for (const e of b.exits) { const [dx, dy] = SIDE_VEC[e.side]; for (let r = 1; r <= 3; r++) protect(b.x0 + e.x + dx * r, b.y0 + e.y + dy * r, 1); }
        if (b.access?.side) {
            const f = SIDE_FRAME[b.access.side], origin = facadeOrigin(b, b.access.side, b.access.offset);
            const span = b.access.module === 'fire_escape' ? [-1, 6, 5] : [-2, 2, 2];
            for (let u = span[0]; u <= span[1]; u++) for (let r = 1; r <= span[2]; r++) protectedCells.add(k2(origin[0] + f.a[0] * u + f.o[0] * r, origin[1] + f.a[1] * u + f.o[1] * r));
        }
    }

    const moduleCells = new Set();
    for (let dy = -2; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) moduleCells.add(k2(plot.insertion.x + dx, plot.insertion.y + dy));
    for (const b of buildings) if (b.access?.side) {
        const f = SIDE_FRAME[b.access.side], origin = facadeOrigin(b, b.access.side, b.access.offset), span = b.access.module === 'fire_escape' ? [-2, 7, 6] : [-2, 2, 3];
        for (let u = span[0]; u <= span[1]; u++) for (let r = 1; r <= span[2]; r++) moduleCells.add(k2(origin[0] + f.a[0] * u + f.o[0] * r, origin[1] + f.a[1] * u + f.o[1] * r));
    }
    const parcels4 = [];
    for (let py = 0; py < Math.ceil(D / 4); py++) for (let px = 0; px < Math.ceil(W / 4); px++) {
        const cx = px * 4 + 2, cy = py * 4 + 2;
        parcels4.push({ id: `${px},${py}`, kind: inside(cx, cy) ? 'building' : prior.road.get(cx, cy) > 0.5 ? 'street' : 'sidewalk' });
    }
    const flank = play.flanks.slice().sort((a, c) => a.cost - c.cost)[0];

    const freeCell = (x, y) => passable(x, y) && !moduleCells.has(k2(x, y)) && !buildings.some(b => x >= b.x0 - 1 && x <= b.x0 + b.w && y >= b.y0 - 1 && y <= b.y0 + b.d);
    const sideMid = s => target ? (s === 'n' ? { x: target.x0 + (target.w >> 1), y: target.y0 - 3 } : s === 's' ? { x: target.x0 + (target.w >> 1), y: target.y0 + target.d + 2 } : s === 'w' ? { x: target.x0 - 3, y: target.y0 + (target.d >> 1) } : { x: target.x0 + target.w + 2, y: target.y0 + (target.d >> 1) }) : { x: goal.x, y: goal.y };
    const sideOrder = target ? SIDES.filter(s => s !== target.front).sort((a, c) => Math.hypot(sideMid(a).x - plot.insertion.x, sideMid(a).y - plot.insertion.y) - Math.hypot(sideMid(c).x - plot.insertion.x, sideMid(c).y - plot.insertion.y)) : ['n', 's'];

    const approaches = sideOrder.map(sd => nearestFree(W, D, sideMid(sd), freeCell)).filter(Boolean);
    const approach = approaches.find(p => Math.hypot(p.x - plot.insertion.x, p.y - plot.insertion.y) >= 14) || approaches[0];
    const toward = (() => { const dx = approach.x - plot.insertion.x, dy = approach.y - plot.insertion.y, l = Math.hypot(dx, dy) || 1; return { x: Math.round(plot.insertion.x + dx / l * 8), y: Math.round(plot.insertion.y + dy / l * 8) }; })();
    const entrance = pickEntrance(plot, buildings, protectedCells, { path: [toward, toward, toward, toward, toward, toward, toward] }, W, D, (x, y) => passable(x, y) && !moduleCells.has(k2(x, y)));
    const layerLayout = { width: W, depth: D, buildings, flow: [[plot.insertion.x, plot.insertion.y]], parcels: parcels4 };
    const layerSite = { id: id || `${plot.family}-${seed}`, underground: { kind: plot.underground } };
    let layers = null;
    for (let attempt = 0; !plot.operation && plot.underground && attempt < 4 && !layers; attempt++) {
        try {
            layers = solveLayers(layerLayout, layerSite, seed + attempt, { entrance, approach, kind: plot.underground, bridge: !!(siteRead?.levels?.includes('bridge') || siteRead?.underground?.kind === 'underpass'),
                avoid: (x, y) => moduleCells.has(k2(x, y)) });
        } catch (e) { if (attempt === 3) repairs.push({ kind: 'no-underground', reason: e.message }); }
    }
    if (layers) {
        layers.baffles = [0.3, 0.6, 0.85];
        for (const p of [layers.entrances[0], layers.entrances[1]]) protect(p.x, p.y, 2);
        layers.entrances[0].dir = entrance.dir;
        const run = stairRun(layers.entrances[0], buildings, W, D);
        for (const c of run?.cells || []) protect(c.x, c.y, 1);
    }

    const design = pinnedDesign || designProgrammes({ buildings, target, plot, seed, objectiveKind, verticalFlow, timeOfDay, forceLevel, name, pockets: [], spread: !!plot.operation });

    for (const b of buildings) {
        const programmes = design.programs.filter(p => p.building === b.id).sort((a, c) => a.floor - c.floor);
        if (programmes.length !== b.storeys) throw Error(`design.program: ${b.id} needs ${b.storeys} floor programmes, got ${programmes.length}`);
        const exitBays = b.exits.map(e => inwardBay(b, e)), slots = accessSlots(b, b.access);
        const escapeBays = b.access?.module === 'fire_escape' ? slots.map(sl => inwardBay(b, sl)) : [];
        let core = null;
        if (b.storeys >= 2) {

            const openPlan = plot.operation && (b.storeys >= 2 || programmes.every(p => p.rooms.length <= 2));
            try { core = placeCore(b, { seed, openPlan, avoid: [...exitBays, ...escapeBays] }); }
            catch (e) { if (b.exits.length < 2) throw e; b.exits = b.exits.slice(0, 1); repairs.push({ kind: 'drop-back-door', id: b.id }); core = placeCore(b, { seed, openPlan, avoid: [inwardBay(b, b.exits[0]), ...escapeBays] }); }
        }
        b.floors = programmes.map(p => solveInteriorPlan(b, p, { seed, core, keepGameplay: [...(p.floor === 0 ? exitBays : []), ...(p.floor > 0 ? escapeBays : [])],
            prior: floorSpecs.find(f => f.building === b.id && f.floor === p.floor) || null }));
        if (!b.archetype && ['shop', 'office', 'diner', 'pharmacy', 'corner_store', 'clinic'].includes(b.program) && unit(`${seed}:${b.id}:archetype`) < 0.55) b.archetype = 'glass_front';
        if (!b.archetype && ['library', 'police_precinct', 'civic_hall'].includes(b.program)) b.archetype = 'colonnade';
        if (plot.operation && b.roof !== 'pitched' && b.district !== 'historic') {
            b.curvedFrontage = b.objective || b.archetype === 'glass_front' ||
                ['office', 'shop', 'library', 'clinic', 'pharmacy', 'diner'].includes(b.program);
        }
        b.facade = solveFacadeV3(b, b.floors, { seed, exits: b.exits, blank: slots });

        if (b.access?.module === 'fire_escape') for (let s = 1; s < b.storeys; s++) b.access.doors[s] = landingEnd(s) ? 4 : 0;
    }
    reconcileDesign(design, buildings);

    const blocked = (x, y) => !inRegion(x,y)||isVoidCell(x, y)||blockRects.some(b => x >= b.x0 - 1 && y >= b.y0 - 1 && x <= b.x0 + b.w && y <= b.y0 + b.d);
    const ground = plot.picture ? pictureGround(plot, siteRead, W, D) : groundFromPlot(plot, lotKindAt);
    if (!plot.picture) plantCourts(plot, ground, lotKindAt, protectedCells);
    if (!plot.picture) { markParking(plot, ground, lotKindAt); plot.parkingLots = carveDriveways(plot, ground, lotKindAt, protect); }
    const terrain = plot.picture ? null : planTerrainFeatures({ plot, ground, buildings, layers, play, flow: verticalFlow, seed, lotDz });
    for (const [px, py] of terrain?.protectedCoords || []) protect(px, py, 0);
    let bayGrid = classifyBays(W, D, ground, blocked, protectedCells, { openEdges: !!plot.openEdges && !plot.picture });
    const sight = sightlineField(W, D, (x, y) => !blocked(x, y));
    fields.sight = (x, y) => sight.get(x, y);
    const { pins, pockets } = planPockets(play.main.path, bayGrid, { seed: `${plot.family}:${seed}` });
    if (!pinnedDesign) addPocketPods(design, pockets.filter(p => Math.hypot(p.x - plot.insertion.x, p.y - plot.insertion.y) >= 16), seed, { buildings, target, insertion: plot.insertion, route: play.main.path, spacing: plot.operation ? B.podSpacing : 0, forceLevel });
    if (!target && !design.encounters.length) {
        design.encounters.push({ group: 0, at: { x: goal.x, y: goal.y }, types: ['officer', 'warden_foe', 'cultist'] });
        const midPt = play.main.path[Math.floor(play.main.path.length * 0.5)] || goal;
        design.encounters.push({ group: 1, at: { x: midPt.x, y: midPt.y }, types: ['breacher', 'cultist'] });
    }

    if (layers) {
        const pods = [...design.encounters.filter(e => e.at).map(e => ({ ...e.at, own: null })), ...design.encounters.filter(e => !e.at).map(e => { const b = buildings.find(x => x.id === e.building); return b ? { x: b.x0 + b.w / 2, y: b.y0 + b.d / 2, own: b } : null; }).filter(Boolean)];

        const hidden = (q, p) => {
            const d = Math.hypot(p.x - q.x, p.y - q.y); if (d >= 24) return true;
            for (let t = 0.5; t < d; t += 0.5) { const x = Math.floor(q.x + (p.x - q.x) * t / d), y = Math.floor(q.y + (p.y - q.y) * t / d); if (buildings.some(b => b !== q.own && x >= b.x0 && y >= b.y0 && x < b.x0 + b.w && y < b.y0 + b.d)) return true; }
            return false;
        };
        const route = layers.route, ends = layers.entrances;
        let best = null;
        for (let i = Math.floor(route.length * 0.15); i <= Math.floor(route.length * 0.7); i++) {
            const p = route[i]; if (ends.some(e => Math.hypot(e.x - p.x, e.y - p.y) < 5)) continue;
            if (pins.has(`${Math.floor(p.x / BAY)},${Math.floor(p.y / BAY)}`)) continue;
            const seen = pods.filter(q => !hidden(q, p) || !hidden(q, { x: p.x + 1, y: p.y })).length;
            const score = -seen * 40 + Math.min(30, ...pods.map(q => Math.hypot(q.x - p.x, q.y - p.y))) - Math.abs(i / route.length - 0.4) * 6;
            if (!best || score > best.score) best = { p, score };
        }
        if (best) layers.drop = { x: best.p.x, y: best.p.y };
        protect(layers.drop.x, layers.drop.y, 2);
        bayGrid = classifyBays(W, D, ground, blocked, protectedCells, { openEdges: !!plot.openEdges && !plot.picture });
    }
    const lotPool = (lot, bay) => {
        if(bay.cls.startsWith('parking_'))return 'parking';
        if(bay.cls==='carriageway')return 'carriageway';
        if (bay.cls === 'sidewalk') return 'sidewalk';
        if (bay.cls === 'lane_x' || bay.cls === 'lane_y' || (lot.road && bay.cls === 'asphalt')) return 'lane';
        const kind = lotKindAt(lot);
        return LOT_KINDS[kind]?.pool || (plot.picture ? pictureBayPool(bay.cls) : 'yard_paved');
    };
    const roadAxis = lot => {
        if (lot.road) { const c = lot.road; return (c.e || c.w) && !c.n && !c.s ? 'x' : (c.n || c.s) && !c.e && !c.w ? 'y' : null; }
        return plot.picture ? (ground.axisAt?.(lot) ?? null) : null;
    };
    const solveArgs = { plot, bayGrid, lotPool, roadAxis, fields, seed, objectiveAt: objectiveCell };

    if (!plot.picture) {
        const treePins = planStreetTrees(bayGrid);
        for (const span of [terrain?.overpass, terrain?.metro].filter(Boolean)) {
            for (const [id] of [...treePins]) {
                const [, by] = id.split(',').map(Number);
                if (by * 2 + 1 >= span.y0 - 1 && by * 2 <= span.y1 + 1) treePins.delete(id);
            }
        }
        const roadPins = planRoadsideCover(plot, bayGrid, buildings, seed);
        const layoutPins = new Map([...roadPins, ...treePins, ...planParcelPins(plot, bayGrid, lotKindAt, kind => LOT_KINDS[kind]?.pool, { parcels, seed })]);
        solveArgs.soft = new Set();
        for (const [id, piece] of layoutPins) if (!pins.has(id)) { pins.set(id, piece); solveArgs.soft.add(id); }
        const order = [...solveArgs.soft].sort((a, b) => (roadPins.has(b) ? 1 : 0) - (roadPins.has(a) ? 1 : 0));
        for (const id of order) {
            const t = pins.get(id); if (!t) continue;
            const [bx, by] = id.split(',').map(Number);
            const clash = Object.entries(SIDE_VEC).some(([side, [dx, dy]]) => {
                const n = pins.get(`${bx + dx},${by + dy}`);
                return n && !(side === 'e' || side === 's' ? bayCompatible(t, n, side) : bayCompatible(n, t, side === 'w' ? 'e' : 's'));
            });
            if (clash) { pins.delete(id); solveArgs.soft.delete(id); }
        }
    }
    const bays = solveBays({ ...solveArgs, pins });
    const pieces = piecesFromBays(bays, bayGrid);

    const edges = [...planEdges(plot, ground, buildings, districts, seed, protectedCells), ...planClosures(plot, ground)];
    const dressing = planDressing(plot, buildings, parcels, seed);
    const layout = {
        roads:plot.site?.roads||[],parking:plot.site?.parking||[],parcelAssignments:plot.parcelAssignments||[],
        version: 3, generatorVersion: GENERATOR_VERSION, datum: plot.datum, id: id || `${plot.family}-${seed}`, width: W, depth: D, height: plot.height,
        plot: { family: plot.family, theme: plot.theme, seed: plot.seed, shape: plot.shape || 'rect', band: plot.band || null, metro: plot.metro, openEdges: !!plot.openEdges, sewer: !!plot.sewer, lab: !!plot.lab, tunnel: !!plot.tunnel, prison: !!plot.prison, rooftop: !!plot.rooftop, lots: plot.lots.map(l => ({ lx: l.lx, ly: l.ly, road: l.road, void: !!l.void, ring: !!l.ring, kind: lotKindAt(l), district: districts?.at?.(l.lx, l.ly) ?? null })), roadExits: plot.roadExits, parkingLots: plot.parkingLots || [], picture: !!plot.picture },
        ground: { mat: encodeGround(ground.mat) },
        buildings: buildings.map(b => ({ ...b, bounds: undefined })), pieces, edges, pockets, dressing,
        lineOfPlay: { main: play.main.path.map(p => [p.x, p.y]), cost: play.main.cost, flanks: play.flanks.map(f => ({ side: f.side, cost: f.cost, path: f.path.map(p => [p.x, p.y]) })) },
        insertion: plot.insertion, objective: { building: target?.id || null, cell: objectiveCell },
        flow: plot.picture ? plot.site.flow.map(([x, y]) => [x, y]) : flowWaypoints(play.main.path), layers, terrain, parcels: parcels4, repairs,
        reference: (buildings.length ? buildings : (plot.prisonPlan?.wings || plot.rooftopPlan?.buildings || [])).map(b => ({ id: b.id, x0: b.x0, y0: b.y0, w: b.w, d: b.d, storeys: b.storeys })),
        congruence: (buildings.length ? buildings : (plot.prisonPlan?.wings || plot.rooftopPlan?.buildings || [])).map(b => ({ id: b.id, iou: 1, storeys: b.storeys })),
        transform: plot.picture ? plot.site.transform : { scale: 1, margin: 0, frame: { width: W, height: D } }, surfaces: []
    };
    if (plot.picture) {
        layout.reference = plot.site.reference; layout.congruence = plot.site.congruence.map(c => ({ ...c, iou: footprintIoU(plot.site.reference.find(r => r.id === c.id), buildings.find(b => b.id === c.id)) }));
        layout.repairs.push(...plot.site.repairs);
    }

    const context = { plot, bayGrid, bays, fields, pins: new Map(pins), solveArgs, ground };
    return { layout, design, context };
}

function reconcileDesign(design, buildings) {
    const fix = ref => {
        const b = buildings.find(x => x.id === ref.building); if (!b) return;
        const f = b.floors[ref.floor], rooms = f.rooms.filter(r => r.gameplay !== false);
        if (rooms.some(r => r.id === ref.room || (ref.room !== 'hall' && r.kind === ref.room))) return;
        const best = rooms.filter(r => r.id !== 'hall').sort((a, c) => c.cells.length - a.cells.length)[0] || rooms[0];
        ref.room = best.id;
    };
    fix(design.mission.target);
    for (const beat of design.beats) fix(beat);
    for (const e of design.encounters) if (!e.at) fix(e);
    const programs = new Map(buildings.flatMap(b => b.floors.map(f => [`${b.id}:${f.floor}`, f])));
    for (const p of design.programs) { const f = programs.get(`${p.building}:${p.floor}`); if (f) p.rooms = p.rooms.filter(r => f.rooms.some(q => q.id === r.id)); }
    return design;
}

const footprintIoU = (a, b) => { const ox = Math.max(0, Math.min(a.x0 + a.w, b.x0 + b.w) - Math.max(a.x0, b.x0)), oy = Math.max(0, Math.min(a.y0 + a.d, b.y0 + b.d) - Math.max(a.y0, b.y0)), n = ox * oy; return n / (a.w * a.d + b.w * b.d - n); };

function nearestFree(W, D, p, ok) {
    for (let r = 0; r < 12; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = p.x + dx, y = p.y + dy;
        if (x >= 2 && y >= 2 && x < W - 2 && y < D - 2 && ok(x, y)) return { x, y };
    }
    return p;
}

function pickEntrance(plot, buildings, protectedCells, flank, W, D, passable) {
    const near = (x, y) => (buildings.length ? buildings : (plot.prisonPlan?.wings || plot.rooftopPlan?.buildings || [])).some(b => x >= b.x0 - 1 && x <= b.x0 + b.w && y >= b.y0 - 1 && y <= b.y0 + b.d);
    const start = flank?.path?.[Math.min(flank.path.length - 1, 6)] || { x: plot.insertion.x, y: plot.insertion.y - 4 };
    let best = null;
    for (let y = 2; y < D - 2; y++) for (let x = 2; x < W - 2; x++) {
        if (!passable(x, y) || near(x, y)) continue;
        const run = stairRun({ x, y }, buildings, W, D, (cx, cy) => passable(cx, cy) && !near(cx, cy));
        if (!run) continue;
        const di = Math.hypot(x - plot.insertion.x, y - plot.insertion.y);
        if (di < 5) continue;
        const score = Math.hypot(x - start.x, y - start.y) + (protectedCells.has(k2(x, y)) ? 3 : 0);
        if (!best || score < best.score) best = { x, y, dir: run.dir, score };
    }
    return best ? { x: best.x, y: best.y, dir: best.dir } : { x: plot.insertion.x, y: plot.insertion.y - 3 };
}

function stairRun(e, buildings, W, D, ok = () => true) {
    for (const [dx, dy] of e.dir ? [e.dir] : [[0, -1], [-1, 0], [1, 0], [0, 1]]) {
        const cells = Array.from({ length: 4 }, (_, i) => ({ x: e.x + dx * (i + 1), y: e.y + dy * (i + 1) }));
        if (cells.every(p => p.x >= 0 && p.y >= 0 && p.x < W && p.y < D && !buildings.some(b => p.x >= b.x0 && p.x < b.x0 + b.w && p.y >= b.y0 && p.y < b.y0 + b.d) && ok(p.x, p.y)))
            return { dir: [dx, dy], cells: [{ x: e.x, y: e.y }, ...cells.slice(0, 3)] };
    }
    return null;
}

function flowWaypoints(path) {
    const out = [[path[0].x, path[0].y]];
    for (let i = 10; i < path.length - 4; i += 10) out.push([path[i].x, path[i].y]);
    out.push([path.at(-1).x, path.at(-1).y]);
    return out;
}

const GROUND_CODES = { air: 'v', concrete: 'c', asphalt: 'a', road_mark: 'm', paving: 'p', lawn: 'l', gravel: 'g', deck: 'd', soil: 's',
    snow: 'w', sand: 'n', grass: 'r', forest_floor: 'f', water: 'u', deep_water: 'U', ice: 'i', deep_ice: 'I', cobble: 'b', stone_floor: 'o', rubble: 'x', road: 't', ash: 'h',
    road_slope: 'R', sidewalk_stair: 'S', cobble_slope: 'C' };
const GROUND_KEYS = Object.fromEntries(Object.entries(GROUND_CODES).map(([k, v]) => [v, k]));
export const encodeGround = mat => mat.map(m => GROUND_CODES[m] || 'c').join('');
export const decodeGround = str => [...str].map(c => GROUND_KEYS[c] || 'concrete');

function pictureLots(plot, fields, seed, siteRead) {
    const theme = plot.theme, district = { Suburbs: 'residential', Downtown: 'commercial', Industrial: 'industrial', Roadside: 'commercial' }[theme] || 'commercial';
    const programPool = { house: 'yard_garden', office: 'yard_paved', shop: 'yard_paved', diner: 'yard_paved', warehouse: 'yard_industrial', garage: 'yard_industrial' };
    const site = plot.site, W = plot.W, D = plot.D;
    const asphalt = new Set();
    for (const s of site.surfaces) if (s.material === 'asphalt') for (let y = s.y0; y < s.y0 + s.d; y++) for (let x = s.x0; x < s.x0 + s.w; x++) asphalt.add(k2(x, y));
    const buildings = plot.buildings.map((b, i) => {
        const tallest = plot.buildings.slice().sort((a, c) => c.storeys - a.storeys)[0] === b;
        return { id: b.id, parcel: null, kind: 'picture', program: b.program, district, x0: b.x0, y0: b.y0, w: b.w, d: b.d, storeys: b.storeys, observedStoreys: b.observedStoreys ?? b.storeys, front: b.front,
            margins: { n: b.y0, s: D - (b.y0 + b.d), w: b.x0, e: W - (b.x0 + b.w) }, wall: (DISTRICT_WALLS[district])[Math.floor(unit(`${seed}:${b.id}:wall`) * 3) % DISTRICT_WALLS[district].length],
            roof: 'flat', accent: DISTRICT_PALETTE[district][i % DISTRICT_PALETTE[district].length], objective: tallest };
    });
    const parcelAssignments=solveReferenceParcels(siteRead||{},buildings,seed);
    plot.parcelAssignments=parcelAssignments;
    for(const p of parcelAssignments){const b=buildings.find(b=>b.id===p.slot);b.parcel=p.prototype;b.wall=p.wall;}

    for (const b of buildings) for (const o of buildings) if (o !== b) {
        const overlapX = Math.min(b.x0 + b.w, o.x0 + o.w) > Math.max(b.x0, o.x0), overlapY = Math.min(b.y0 + b.d, o.y0 + o.d) > Math.max(b.y0, o.y0);
        if (overlapX && o.y0 >= b.y0 + b.d) b.margins.s = Math.min(b.margins.s, o.y0 - (b.y0 + b.d));
        if (overlapX && o.y0 + o.d <= b.y0) b.margins.n = Math.min(b.margins.n, b.y0 - (o.y0 + o.d));
        if (overlapY && o.x0 >= b.x0 + b.w) b.margins.e = Math.min(b.margins.e, o.x0 - (b.x0 + b.w));
        if (overlapY && o.x0 + o.w <= b.x0) b.margins.w = Math.min(b.margins.w, b.x0 - (o.x0 + o.w));
    }

    const kinds = new Map(), open = lotKindsFor(plot.family).filter(k => !LOT_KINDS[k].building && LOT_KINDS[k].districts.includes(district));
    const nodes = [], domains = new Map();
    for (const lot of plot.lots) {
        const id = k2(lot.lx, lot.ly);
        const covered = buildings.some(b => b.x0 - 1 < lot.x0 + LOT && b.x0 + b.w + 1 > lot.x0 && b.y0 - 1 < lot.y0 + LOT && b.y0 + b.d + 1 > lot.y0);
        let asph = 0; for (let y = lot.y0; y < lot.y0 + LOT; y++) for (let x = lot.x0; x < lot.x0 + LOT; x++) if (asphalt.has(k2(x, y))) asph++;
        if (covered) { const b = buildings.find(b => b.x0 - 1 < lot.x0 + LOT && b.x0 + b.w + 1 > lot.x0 && b.y0 - 1 < lot.y0 + LOT && b.y0 + b.d + 1 > lot.y0); kinds.set(id, { picture: true, pool: programPool[b.program] }); continue; }
        if (asph >= 24) { kinds.set(id, { street: true }); continue; }
        nodes.push({ id, neighbors: SIDES.map(s => k2(lot.lx + SIDE_VEC[s][0], lot.ly + SIDE_VEC[s][1])).map(n => ({ id: n, direction: 'adj' })) });
        domains.set(id, open.filter(k => k !== 'subway_plaza' || plot.family === 'downtown'));
    }
    for (const n of nodes) n.neighbors = n.neighbors.filter(x => domains.has(x.id));
    if (nodes.length) {
        const a = solveWaveFunctionCollapse({ nodes, tiles: open.map(id => ({ id, weight: LOT_KINDS[id].w })), domains, compatible: (x, y) => !(x === y && ['construction_site', 'vacant_lot'].includes(x)), seed: `${plot.family}:${seed}:picture-lots`,
            nodeWeights: (id, t) => { const [lx, ly] = id.split(',').map(Number); return LOT_KINDS[t].w * (0.4 + fbm(`${seed}:lot`, lx * 8, ly * 8, NOISE_LAYERS.lot)) * (['pocket_park', 'backyard'].includes(t) ? 0.5 + fields.prior.green.mean(lx * 8, ly * 8, lx * 8 + 7, ly * 8 + 7) : 1); } });
        for (const [id, t] of a) kinds.set(id, { kind: t });
    }
    const lotKindAt = lot => kinds.get(k2(lot.lx, lot.ly))?.kind || null;
    plot.pictureLots = kinds;
    plot.lotKinds = Object.fromEntries([...kinds].map(([k, v]) => [k, v.kind || (v.picture ? 'picture' : 'street')]));
    return { parcels: [], lotKindAt, buildings, districts: { at: () => district } };
}
function pictureBayPool(cls) { if(cls.startsWith('parking_'))return 'parking';if(cls==='carriageway')return 'carriageway';return cls === 'lawn' ? 'yard_garden' : cls === 'asphalt' ? 'parking' : cls === 'gravel' ? 'vacant' : 'yard_paved'; }
function pictureGround(plot, siteRead, W, D) {
    const site = plot.site, base = plot.theme === 'Suburbs' ? 'lawn' : 'concrete';
    const mat = new Array(W * D).fill(base), cls = new Array(W * D).fill(base);
    for (const lot of plot.lots) { const k = plot.pictureLots?.get(k2(lot.lx, lot.ly))?.kind; if (k) { const g = LOT_KINDS[k].ground; for (let y = lot.y0; y < lot.y0 + LOT; y++) for (let x = lot.x0; x < lot.x0 + LOT; x++) { mat[x + y * W] = g; cls[x + y * W] = g; } } }
    for (const s of site.surfaces) for (let y = s.y0; y < Math.min(D, s.y0 + s.d); y++) for (let x = s.x0; x < Math.min(W, s.x0 + s.w); x++) { mat[x + y * W] = s.material; cls[x + y * W] = s.material === 'concrete' ? 'sidewalk' : s.material; }

    for (const s of site.surfaces) if (s.material === 'asphalt') {
        const alongX = s.w >= s.d;
        for (let y = s.y0; y < Math.min(D, s.y0 + s.d); y++) for (let x = s.x0; x < Math.min(W, s.x0 + s.w); x++) {
            const edge = alongX ? Math.min(y - s.y0, s.y0 + s.d - 1 - y) : Math.min(x - s.x0, s.x0 + s.w - 1 - x);
            cls[x + y * W] = edge < 2 ? (alongX ? 'lane_x' : 'lane_y') : 'asphalt';
        }
    }
    for(const p of site.parking||[])for(let y=p.y0;y<Math.min(D,p.y0+p.d);y++)for(let x=p.x0;x<Math.min(W,p.x0+p.w);x++) {
        mat[x+y*W]='asphalt';cls[x+y*W]=`parking_${p.axis||'y'}`;
    }
    const owned=(x,y)=>plot.buildings.some(b=>x>=b.x0-1&&y>=b.y0-1&&x<=b.x0+b.w&&y<=b.y0+b.d);
    for(const c of rasterRoadNetwork(site.roads||[],W,D,{blocked:owned})) {mat[c.x+c.y*W]=c.material;cls[c.x+c.y*W]=c.road?(c.edge<1.5?`lane_${c.axis}`:'carriageway'):'sidewalk';}
    if(site.boundary)for(let y=0;y<D;y++)for(let x=0;x<W;x++)if(!pointInRegion(site.boundary,x,y)){mat[x+y*W]='air';cls[x+y*W]='outside';}
    return { mat, cls, axisAt: lot => { const c = cls[lot.x0 + 4 + (lot.y0 + 4) * W]; return c === 'lane_x' ? 'x' : c === 'lane_y' ? 'y' : null; } };
}

export function planClosures(plot, ground) {
    const out = [];
    for (const c of plot.band?.closures || []) {
        const x0 = c.lx * LOT, y0 = c.ly * LOT, cells = [];
        for (let t = 0; t < LOT; t++) {
            const [x, y] = c.side === 'n' ? [x0 + t, y0] : c.side === 's' ? [x0 + t, y0 + LOT - 1] : c.side === 'w' ? [x0, y0 + t] : [x0 + LOT - 1, y0 + t];
            if (ground.mat[x + y * plot.W] !== 'air') cells.push([x, y]);
        }
        if (cells.length) out.push({ kind: 'barricade', side: c.side, cells, closure: c.into });
    }
    return out;
}

export function planEdges(plot, ground, buildings, districts, seed, protectedCells) {
    if ((plot.openEdges && !plot.picture) || plot.prison || plot.rooftop) return [];
    const { W, D } = plot, out = [];
    const isAsphalt = (x, y) => (['asphalt', 'road_mark', 'cobble', 'road'].includes(ground.mat[x + y * W]) && (plot.picture || !!plotLot(plot, Math.floor(x / LOT), Math.floor(y / LOT))?.road));
    const occupied = (x, y) => buildings.some(b => x >= b.x0 && y >= b.y0 && x < b.x0 + b.w && y < b.y0 + b.d);
    const runs = [];
    for (const side of SIDES) {
        const len = side === 'n' || side === 's' ? W : D;
        let run = null;
        for (let t = 0; t < len; t++) {
            const [x, y] = side === 'n' ? [t, 0] : side === 's' ? [t, D - 1] : side === 'w' ? [0, t] : [W - 1, t];
            const kind = ground.mat[x+y*W]==='air'||occupied(x, y) ? null : isAsphalt(x, y) ? 'road' : 'open';
            if (run && run.kind === kind) run.cells.push([x, y]);
            else { if (run) runs.push(run); run = kind ? { side, kind, cells: [[x, y]] } : null; }
        }
        if (run) runs.push(run);
    }
    for (const run of runs) {
        const [mx, my] = run.cells[run.cells.length >> 1], district = districts?.at?.(Math.floor(mx / LOT), Math.floor(my / LOT)) || 'commercial';
        if (plot.family === 'metro_line') {
            out.push({ kind: 'wall', side: run.side, cells: run.cells, height: 6 });
            continue;
        }
        if (plot.family === 'sewer_works') {
            out.push({ kind: 'wall', side: run.side, cells: run.cells, height: 5 });
            continue;
        }
        if (run.kind === 'road') {
            if (plot.picture) out.push({ kind: 'barricade', side: run.side, cells: run.cells });
            continue;
        }
        const style = ['commercial', 'plaza', 'historic', 'transit'].includes(district) ? (unit(`${seed}:${mx},${my}:edge`) < 0.7 ? 'facade' : 'wall')
            : ['industrial', 'yard', 'dock', 'desert'].includes(district) ? 'chainlink' : 'fence';
        out.push({ kind: style, side: run.side, cells: run.cells, height: style === 'facade' ? 6 + 3 * Math.floor(unit(`${seed}:${mx},${my}:h`) * 2) : 2 });
    }
    return out;
}

function planDressing(plot, buildings, parcels, seed) {
    const tint = (n, base) => { const v = 1 - 0.18 * n; return [v * base[0], v * base[1], v * base[2]].map(c => Math.round(c * 1000) / 1000); };
    const wear = n => (n < 0.33 ? 'clean' : n < 0.66 ? 'worn' : 'dirty');
    return {
        buildings: buildings.map(b => { const n = fbm(`${plot.family}:${seed}:wear`, b.x0 + b.w / 2, b.y0 + b.d / 2, NOISE_LAYERS.wear); return { id: b.id, wear: wear(n), tint: tint(n, [1, 0.99, 0.97]), accent: b.accent }; }),
        lots: plot.lots.map(l => { const n = fbm(`${plot.family}:${seed}:wear`, l.x0 + 4, l.y0 + 4, NOISE_LAYERS.wear); return { lx: l.lx, ly: l.ly, wear: wear(n), tint: tint(n * 0.7, [1, 1, 1]) }; })
    };
}

export const OPERATION_OBJECTIVES = Object.freeze(['recover', 'extract', 'hold', 'eliminate']);
export const OPERATION_TIMES = Object.freeze(['day', 'dawn', 'dusk', 'overcast', 'night', 'night-ops', 'noir']);

export function operationOptions(o = {}) {
    const ALIAS = {
        metro_hub: 'metro_line',
        hillside_ridge: 'hillside_avenue',
        sunken_basin: 'canal_district',
        highrise_corridors: 'downtown',
        highrise_plaza: 'downtown',
        arid_compound: 'industrial',
        'prison-block': 'prison_complex',
        prison: 'prison_complex',
        rooftop: 'skyscraper_rooftop',
        'skyscraper-rooftop': 'skyscraper_rooftop'
    };
    const req = ALIAS[o.plot] || o.plot;
    const opt = { plot: PLOT_FAMILIES[req] ? req : 'downtown', objective: OPERATION_OBJECTIVES.includes(o.objective) ? o.objective : null, timeOfDay: OPERATION_TIMES.includes(o.timeOfDay) ? o.timeOfDay : null };
    if (OPERATION_FLOWS.includes(o.verticalFlow) && o.verticalFlow !== 'auto') opt.verticalFlow = o.verticalFlow;
    if (Number.isInteger(Number(o.forceLevel)) && Number(o.forceLevel) >= 1 && Number(o.forceLevel) <= 4) opt.forceLevel = Number(o.forceLevel);
    return opt;
}

export const GRADE_RETRIES = 4;

export function generateOperation({ plot: family = 'downtown', seed = 1, objective = null, verticalFlow = 'auto', timeOfDay = null, forceLevel = null, compile = true, grade = false } = {}) {
    if (!PLOT_FAMILIES[family]) throw Error(`operation.plot: unknown plot ${family}`);
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw Error('operation.seed: integer 0–4294967295 required');
    let last, best = null;
    for (let attempt = 0; attempt < 16; attempt++) {
        const s = (seed + attempt * 7919) >>> 0;
        try {
            const plot = createPlot(family, s);
            plot.operation = true;
            const time = timeOfDay || plot.times[Math.floor(unit(`${family}:${seed}:time`) * plot.times.length)];
            const { layout, design, context } = solveLayoutV3(plot, { seed: s, objectiveKind: objective, verticalFlow, timeOfDay: time, forceLevel, id: 'operation', name: null });
            if (attempt) layout.repairs.push({ kind: 'reseed-operation', from: seed, attempt, reason: last?.message?.slice(0, 160) });
            const site = siteFromLayout(layout, { family, time, seed });
            const op = { site, layout, design, context };
            if (compile) op.mission = buildWithRepair(op, { seed: attempt >= 6 ? s : seed });
            delete op.context;
            if (compile) {
                const g = gradeMap(op.mission, { layout, family });
                op.mission.meta.grade = { score: g.score, max: g.max, missed: g.items.filter(i => !i.ok).map(i => i.id) };
                if (grade && !g.pass && attempt < GRADE_RETRIES) {
                    if (!best || g.score > best.mission.meta.grade.score) best = op;
                    last = Error(`grade ${g.score}/${g.max}: ${op.mission.meta.grade.missed.join(', ')}`);
                    continue;
                }
            }
            return op;
        } catch (e) { last = e; }
    }
    if (best) return best;
    throw Error(`operation.generate: ${last?.message}`);
}

export function siteFromLayout(layout, { family, time, seed }) {
    const W = layout.width, D = layout.depth;
    const n = (x, y) => [Math.min(0.999, Math.max(0.001, x / W)), Math.min(0.999, Math.max(0.001, y / D))];
    const PROGRAM = { apartment: 'house', motel: 'house', bar: 'diner', duplex: 'house', walkup: 'house', trailer: 'house', corner_store: 'shop', laundromat: 'shop', lockup: 'garage', clinic: 'office', library: 'office', fire_station: 'garage', police_precinct: 'office', pharmacy: 'shop' };
    const srcBuildings = layout.buildings.length ? layout.buildings : (layout.terrain?.prison?.wings || layout.terrain?.rooftop?.buildings || []);
    return {
        version: 2, id: layout.id, name: `${PLOT_FAMILIES[family].name} · ${seed}`, theme: PLOT_FAMILIES[family].theme, timeOfDay: time, frame: { width: W, height: D }, plot: family,
        buildings: srcBuildings.map(b => ({ id: b.id, bounds: [...n(b.x0, b.y0), ...n(b.x0 + b.w, b.y0 + b.d)], program: PROGRAM[b.program] || b.program, front: b.front, storeys: b.storeys })),
        surfaces: [], insertion: n(layout.insertion.x, layout.insertion.y).map(v => Math.min(0.94, Math.max(0.06, v))),
        flow: layout.flow.slice(1).map(([x, y]) => n(x, y)), underground: layout.layers ? { kind: layout.layers.kind } : null, generated: true
    };
}
