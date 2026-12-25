import { dressStory } from './StoryDressing.js';
import { resolveDecorCollisions } from './placement/DecorCollisions.js';
import { guardDrops } from './DesignFormula.js';
import { streetClearance } from '../world/RoadMarkingFormula.js';
import { carveAtriums, addBalconies, addColonnades, addExtensionTerraces, addExteriorCatwalks } from './Atriums.js';
import { createMap } from '../mission/modern/MapKit.js';
import { MAT } from '../voxel/Materials.js';
import { compileBuilding, finishFrontages } from './StoreyCompiler.js';
import { compileUnderground } from './UndergroundCompiler.js';
import { checkGeneratedGates, evaluateGeneratedGates, secureStreetDrops } from './Gates.js';
import { designSlate } from './DesignSlate.js';
import { decodeGround } from './Generator.js';
import { reachable, nodeKey, pathTo } from '../world/PathSearch.js';
import { AGENT_PROFILES } from '../world/TraversalRules.js';
import { hashString } from '../util/Rng.js';
import { critiqueMission } from './Critic.js';
import { compileTerrainBase, compileTerrainFeatures, surfaceZAt } from './TerrainFeatures.js';
import { compileCorridorBridges } from './CorridorBridges.js';
import { compileTacticalWalls } from './SectorConnectors.js';
import { compileHighwayOverpass } from './HighwayOverpass.js';
import { compileMetroTrack } from './MetroTrack.js';
import { compilePrisonComplex } from './PrisonComplex.js';
import { compileSkyscraperRooftop } from './RooftopComplex.js';
import { compileSewerComplex } from './SewerComplex.js';
import { runPlacementPass } from './placement/PlacementPass.js';
import { auditPieceRules } from './placement/PropRules.js';
import { themeProfile } from '../content/ThemeProfiles.js';
import { meldAdjacentBuildings, seamBetween } from './BuildingMeld.js';
import { roundRoadCorners } from '../voxel/DoubleTileCurves.js';
import { bayCompatible, storyWall } from './ExteriorSolver.js';
import { BAY_PIECES } from './LotCatalogue.js';

const unit = s => (hashString(s) >>> 0) / 4294967296;

const TREE_BIOME = {
    winter_outpost: ['conifer', 'conifer', 'birch', 'oak'],
    old_quarter: ['cypress', 'ornamental', 'oak', 'birch'],
    harbor: ['conifer', 'cypress', 'oak'],
    suburb: ['oak', 'maple', 'birch', 'ornamental', 'conifer'],
    downtown: ['ornamental', 'maple', 'birch'],
    undercity: ['ornamental', 'maple', 'birch'],
    highway_overpass: ['oak', 'maple', 'ornamental'],
    highway_viaduct: ['oak', 'birch', 'maple'],
    metro_line: ['ornamental', 'maple', 'birch'],
    industrial: ['oak', 'birch', 'maple'],
    canal_district: ['cypress', 'birch', 'ornamental', 'oak'],
    hillside_avenue: ['cypress', 'ornamental', 'maple', 'oak'],
    tunnel_pass: ['cypress', 'conifer', 'oak', 'birch'],
    sewer_works: [],
    prison_complex: [],
    skyscraper_rooftop: []
};

const VEH_LEN = { car: 4, abandoned_car: 4, truck: 6, bus: 8, container: 6 };
const EDGE_BACK_KEYS = new Set(['hedge', 'privacy_fence', 'fence', 'chainlink', 'drystone']);
const FACE_DIR = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
export const BUS_STOP_SPAN = 3;

function placeCompiledPiece(m, p, district, family, zAt, onSlope) {
    const s = m.store, W = s.width, D = s.depth, baseG = zAt(p.x, p.y);
    if (p.base === 'tree') {
        const list = TREE_BIOME[family] || (district === 'residential' || district === 'park' ? TREE_BIOME.suburb : TREE_BIOME.downtown);
        if (!list.length) return false;
        const [tx, ty] = p.cells[0], tz = zAt(tx, ty);
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
            const cx = tx + dx, cy = ty + dy;
            if (cx < 0 || cy < 0 || cx >= W || cy >= D) return false;
            if (onSlope(cx, cy) || zAt(cx, cy) !== tz) return false;
        }
        const kind = list[Math.floor(unit(`${m.id}:${p.x},${p.y}:tree`) * list.length) % list.length];
        m.tree(tx, ty, kind, tz);
        return true;
    }
    if (p.base === 'car') { m.car(p.x, p.y, p.axis, unit(`${m.id}:${p.x},${p.y}:car`) < 0.5 ? 1 : -1, null, baseG); return true; }
    if (['truck', 'bus', 'abandoned_car'].includes(p.base)) { m.vehicle(p.base, p.x, p.y, p.axis || 'x', unit(`${m.id}:${p.x},${p.y}:veh`) < 0.5 ? 1 : -1, null, baseG); return true; }
    if (p.base === 'container') { m.container(p.x, p.y, p.axis || 'x', null, baseG, unit(`${m.id}:${p.x},${p.y}:stack`) < 0.25); return true; }
    if (p.base === 'dumpster') { m.dumpster(p.cells[0][0], p.cells[0][1], p.axis, baseG); return true; }
    for (const [x, y, stack] of p.cells) {
        const cG = zAt(x, y);
        stack.forEach((key, k) => {
            s.set(x, y, cG + 1 + k, MAT[key]);
            if (key === 'bench' && FACE_DIR[p.facing]) {
                const [dx, dy] = FACE_DIR[p.facing];
                m.ctx.hints[`${x},${y},${cG + 1}`] = {piece: 'bench', yaw: Math.atan2(dx, dy)};
            }
            if (p.base === 'bollard' && k === 0 && key === 'steel_post') {
                m.ctx.hints[`${x},${y},${cG + 1}`] = { piece: 'bollard', yaw: p.run === 'y' ? Math.PI / 2 : 0 };
            }
        });
    }
    if (p.base === 'bus_stop') {
        const cells = p.cells?.length ? p.cells : [[p.x, p.y], [p.x + 1, p.y]];
        const cx = cells.reduce((a, c) => a + c[0], 0) / cells.length, cy = cells.reduce((a, c) => a + c[1], 0) / cells.length;
        const alongY = new Set(cells.map(c => c[0])).size === 1 && cells.length > 1;
        const [fx, fy] = FACE_DIR[p.facing] || (alongY ? [1, 0] : [0, 1]);
        const span = Math.max(1, ...cells.map(c => alongY ? c[1] : c[0])) - Math.min(...cells.map(c => alongY ? c[1] : c[0])) + 1;
        m.decorAt('bus_stop', cx, cy, { z: baseG + 1, yaw: Math.atan2(fx, fy), w: span / BUS_STOP_SPAN, free: true, over: cells.map(([x, y]) => `${x},${y}`) });
    }
    if (p.base === 'planter' && unit(`${m.id}:${p.x},${p.y}:flowers`) < 0.4) m.decorAt('flowers', p.cells[0][0], p.cells[0][1], { z: zAt(p.cells[0][0], p.cells[0][1]) + 2, free: true });
    if (p.base === 'market_stall') m.decorAt('storefront_awning', p.x + 0.5, p.y + 0.5, { z: baseG + 1, yaw: 0, free: true });
    return true;
}

const JUNCTION_OK = new Set(['tree', 'bollard', 'hydrant', 'street_sign', 'fence', 'hedge', 'chainlink', 'privacy_fence']);
export function junctionClearance(m, ctx = null) {
    if (ctx?.junctionClear) return ctx.junctionClear;
    const out = streetClearance(m.store);
    if (ctx) ctx.junctionClear = out;
    return out;
}

function pieceBase(s, x, y, stack, zAt = null) {
    if (!Array.isArray(stack) || !stack.length) return -1;
    const fits = z => z >= 1 && z + stack.length <= s.height && s.isSolid(x, y, z - 1) && stack.every((k, i) => s.get(x, y, z + i) === MAT[k]);
    if (zAt) { const z = zAt(x, y) + 1; return fits(z) ? z : -1; }
    for (let z = 1; z + stack.length <= s.height; z++) if (fits(z)) return z;
    return -1;
}

export function clearPieceVoxels(s, p, zAt = null) {
    for (const [x, y, stack] of p.cells || []) { const z = pieceBase(s, x, y, stack, zAt); if (z > 0) for (let k = 0; k < stack.length; k++) s.set(x, y, z + k, 0); }
}

export function sweepJunctionProps(m, layout, zAt = null) {
    const s = m.store, near = streetClearance(s).near, removed = [];
    const inside = (x, y) => layout.buildings.some(b => x >= b.x0 && x < b.x0 + b.w && y >= b.y0 && y < b.y0 + b.d);
    layout.pieces = layout.pieces.filter(p => {
        if (VEH_LEN[p.base] || p.base === 'car' || !p.cells?.length) return true;
        const bases = p.cells.map(([x, y, stack]) => pieceBase(s, x, y, stack, zAt));
        const onRail = !EDGE_BACK_KEYS.has(p.base) && !['hedge', 'fence', 'chainlink', 'privacy_fence', 'drystone', 'bollard'].includes(p.base) && p.cells.some(([x, y], i) => bases[i] > 0 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => s.get(x + dx, y + dy, bases[i]) === MAT.railing));
        const blocked = !JUNCTION_OK.has(p.base) && p.cells.some(([x, y]) => !inside(x, y) && near.has(`${x},${y}`));
        if (!onRail && !blocked) return true;
        p.cells.forEach(([x, y, stack], i) => { if (bases[i] > 0) for (let k = 0; k < stack.length; k++) s.set(x, y, bases[i] + k, 0); });
        removed.push(p);
        return false;
    });
    if (removed.length) layout.repairs?.push({ kind: 'junction-sweep', removed: removed.map(p => p.base) });
    return removed;
}

function bayEntries(p) {
    const parts = BAY_PIECES[p.piece]?.parts || 1;
    return Array.from({ length: parts }, (_, k) => [`${(p.x >> 1) + (p.axis === 'x' ? k : 0)},${(p.y >> 1) + (p.axis === 'y' ? k : 0)}`, parts > 1 ? `${p.base}_${p.axis}_${'abcd'[k]}` : p.piece]);
}

function baysFit(q, bays) {
    for (const [k, t] of bayEntries(q)) {
        if (bays.has(k)) return false;
        const [bx, by] = k.split(',').map(Number);
        for (const [side, dx, dy, back] of [['e', 1, 0, 'w'], ['s', 0, 1, 'n'], ['w', -1, 0, 'e'], ['n', 0, -1, 's']]) {
            const n = bays.get(`${bx + dx},${by + dy}`);
            if (n && !(side === 'e' || side === 's' ? bayCompatible(t, n, side) : bayCompatible(n, t, back))) return false;
        }
    }
    return true;
}

export function compilePiece(m, p, district = 'commercial', family = 'downtown', zAt = () => m.G, onSlope = () => false, pieceCtx = null) {
    if (p.base === 'boulder' || p.base === 'rubble' || p.base === 'lamp') return false;
    const isPicture = !!pieceCtx?.isPicture;
    if (m.connectorFootprint?.has(`${Math.floor(p.x)},${Math.floor(p.y)}`)) return false;
    if (isPicture) {
        if (onSlope(p.x, p.y) || p.cells?.some(([x, y]) => onSlope(x, y))) return false;
        return placeCompiledPiece(m, p, district, family, zAt, onSlope);
    }
    const s = m.store, W = s.width, D = s.depth;
    const layout = pieceCtx?.layout, mats = pieceCtx?.mats, terrain = pieceCtx?.terrain, aprons = pieceCtx?.aprons;
    const isVeh = p.base === 'car' || ['truck', 'bus', 'abandoned_car', 'container'].includes(p.base);
    let checkCells = p.cells?.map(([x, y]) => [x, y]) || [[Math.floor(p.x), Math.floor(p.y)]];
    if (isVeh) {
        const len = VEH_LEN[p.base] || 4, ax = p.axis || 'x';
        checkCells = [];
        for (let i = 0; i < len; i++) for (let j = 0; j < 2; j++) {
            checkCells.push([p.x + (ax === 'x' ? i : j), p.y + (ax === 'x' ? j : i)]);
        }
    }
    const baseG = zAt(checkCells[0][0], checkCells[0][1]);
    for (const [x, y] of checkCells) {
        if (x < 0 || y < 0 || x >= W || y >= D) return false;
        if (onSlope(x, y) || zAt(x, y) !== baseG) return false;
        if (terrain?.stairSolid?.has(`${x},${y}`) || terrain?.stairApproach?.has(`${x},${y}`)) return false;
        if (terrain?.climbTops?.has(`${x},${y}`) || terrain?.climbFeet?.has(`${x},${y}`)) return false;
        if (m.keep?.has(`${x},${y}`) || m.connectorFootprint?.has(`${x},${y}`) || aprons?.has(`${x},${y}`)) return false;
        if (layout?.buildings?.some(b => x >= b.x0 && x < b.x0 + b.w && y >= b.y0 && y < b.y0 + b.d)) return false;
        if (!s.isSolid(x, y, baseG) || s.material(x, y, baseG).liquid || s.isSolid(x, y, baseG + 1)) return false;
        const clear = junctionClearance(m, pieceCtx);
        if (isVeh ? clear.box.has(`${x},${y}`) : !JUNCTION_OK.has(p.base) && clear.near.has(`${x},${y}`)) { p.junctionBlocked = true; return false; }
        if (isVeh && layout?.plot?.lots) {
            const lot = layout.plot.lots.find(l => l.lx === Math.floor(x / 8) && l.ly === Math.floor(y / 8));
            if (lot?.road) {
                const nat = terrain?.lotDz?.[lot.lx + lot.ly * layout.plot.LW] ?? 0;
                if (nat !== (terrain?.roadDz ?? 0)) return false;
                if ((lot.road.n || lot.road.s) && (lot.road.e || lot.road.w)) return false;
            }
        }
    }
    if (p.base === 'tree') {
        const [tx, ty] = p.cells[0];
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const cx = tx + dx, cy = ty + dy;
            if (layout?.buildings?.some(b => cx >= b.x0 && cx < b.x0 + b.w && cy >= b.y0 && cy < b.y0 + b.d)) return false;
        }
        return placeCompiledPiece(m, p, district, family, zAt, onSlope);
    }
    const ownSet = new Set(checkCells.map(([x, y]) => `${x},${y}`));
    const adjCells = checkCells.flatMap(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [x + dx, y + dy]))
        .filter(([x, y]) => x >= 0 && y >= 0 && x < W && y < D && !ownSet.has(`${x},${y}`));
    const roadEdgeMats = new Set(['asphalt', 'road_mark', 'road']);
    const isRoadEdge = (x, y) => mats && roadEdgeMats.has(mats[x + y * W]) && zAt(x, y) === baseG;
    const isWallAt = (x, y) => s.isSolid(x, y, baseG + 1) && s.get(x, y, baseG + 1) !== MAT.door && s.get(x, y, baseG + 1) !== MAT.glass;
    const isEdgeBackAt = (x, y) => EDGE_BACK_KEYS.has(s.material(x, y, baseG + 1)?.key)
        || (pieceCtx?.edgeSet?.has(`${x},${y}`) ?? false);
    if (p.base === 'bollard' && !adjCells.some(([x, y]) => isRoadEdge(x, y))) return false;
    if (p.base === 'cafe_patio' && !adjCells.some(([x, y]) => isWallAt(x, y))) return false;
    if (['bench', 'planter', 'tall_planter'].includes(p.base)) {
        if (!adjCells.some(([x, y]) => isRoadEdge(x, y) || isWallAt(x, y) || isEdgeBackAt(x, y))) return false;
        if (p.base === 'bench' && p.facing && FACE_DIR[p.facing]) {
            const [fx, fy] = FACE_DIR[p.facing];
            if (checkCells.some(([x, y]) => isWallAt(x + fx, y + fy) || s.isSolid(x + fx, y + fy, baseG + 1) || isRoadEdge(x + fx, y + fy))) return false;
        }
    }
    return placeCompiledPiece(m, p, district, family, zAt, onSlope);
}

const CLEAN_EDGE_LOTS = new Set(['pocket_park', 'plaza', 'civic_green', 'courtyard_park', 'backyard']);

export function compileEdges(m, edges, zAt = () => m.G, layout = null) {
    const s = m.store;
    const lotMap = new Map((layout?.plot?.lots || []).map(l => [`${l.lx},${l.ly}`, l.kind]));
    const isCleanPark = (x, y) => CLEAN_EDGE_LOTS.has(lotMap.get(`${Math.floor(x / 8)},${Math.floor(y / 8)}`));
    for (const e of edges) {
        const key = { barricade: 'jersey', facade: 'concrete_wall', wall: layout.plot?.metro ? 'concrete_wall' : 'brick', chainlink: 'chainlink', fence: 'privacy_fence' }[e.kind];
        const h = e.kind === 'barricade' ? 1 : e.height || 2;
        e.cells.forEach(([x, y], i) => {
            const G = zAt(x, y);
            if (s.isSolid(x, y, G + 1)) return;

            const matKey = (e.kind === 'barricade' && e.cells.length >= 6 && (i === 0 || i === e.cells.length - 1)) ? 'steel_post' : key;
            for (let k = 1; k <= h; k++) s.set(x, y, G + k, MAT[matKey]);
            if (matKey === 'steel_post') m.ctx.hints[`${x},${y},${G + 1}`] = { piece: 'bollard', yaw: e.side === 'n' || e.side === 's' ? 0 : Math.PI / 2 };
            if (e.kind === 'barricade' && matKey === 'jersey' && i % 3 === 1) m.decorAt('cordon', x, y, { z: G + 2, yaw: e.side === 'n' || e.side === 's' ? 0 : Math.PI / 2, free: true });
            if (e.kind === 'facade' && i % 4 === 2) {
                const [ox, oy] = { w: [1, 0], e: [-1, 0], n: [0, 1], s: [0, -1] }[e.side];
                m.decorAt(i % 8 === 2 ? 'wall_sign' : 'wall_vent', x + ox * 0.24, y + oy * 0.24, { z: G + 2 + (i % 8 === 2 ? 1 : 0), yaw: Math.atan2(ox, oy), free: true });
            }
        });
    }
}

export function computeFlowRoutes(mission, flow = [], G = mission.meta?.streetDatum ?? 4) {
    const routes = [];
    for (let i = 1; i < flow.length; i++) {
        const [x0, y0] = flow[i - 1], [x1, y1] = flow[i];
        const start = { x: x0, y: y0, z: surfaceZAt(mission.store, x0, y0, G) }, goal = { x: x1, y: y1, z: surfaceZAt(mission.store, x1, y1, G) };
        const search = reachable(mission.store, start, Infinity, AGENT_PROFILES.player, { vault: false, blocked: p => mission.store.roomAt(p.x, p.y, p.z + 1) >= 0, goal: p => nodeKey(p) === nodeKey(goal) });
        const path = pathTo(search, goal);
        if (path.length) routes.push(path);
    }
    mission.meta.flowRoutes = routes;
    return routes;
}

export function compileV3Map({ site, layout, design, manifest }, { seed = 1, gates = true, evaluateOnly = false } = {}) {
    const { width, depth, height } = layout;
    const m = createMap({ id: site.id, width, depth, height, seed, datum: layout.datum ?? 4, ground: 'concrete' });
    const G = m.G, mats = decodeGround(layout.ground.mat);
    const zAt = (x, y) => G + (layout.terrain?.baseDz?.[Math.max(0, Math.min(width - 1, Math.floor(x))) + Math.max(0, Math.min(depth - 1, Math.floor(y))) * width] || 0);
    const onSlope = (x, y) => {
        const ix = Math.floor(x), iy = Math.floor(y);
        if (ix < 0 || iy < 0 || ix >= width || iy >= depth) return false;
        return !!layout.terrain?.slopeMask?.[ix + iy * width];
    };
    for (let y = 0; y < depth; y++) for (let x = 0; x < width; x++) {
        const material=mats[x+y*width];m.store.set(x,y,G,MAT[material]);
        if(material==='air')for(let z=0;z<G;z++)m.store.set(x,y,z,0);
    }
    if (layout.terrain) compileTerrainBase(m, layout.terrain, layout, mats);
    m.escapeBlocked = () => false;
    m.lightRoutes=layout.roads||[];
    m.beats = design.beats;
    for (const b of layout.buildings) compileBuilding(m, b);

    meldAdjacentBuildings(m);
    m.connectorPaths=new Set([...(layout.lineOfPlay?.main||[]),...(layout.lineOfPlay?.flanks||[]).flatMap(f=>f.path)].map(([x,y])=>`${x},${y}`));
    const underground = compileUnderground(m, layout.layers);
    const family = layout.plot?.family || 'downtown';
    const lotDistrict = new Map((layout.plot?.lots || []).map(l => [`${l.lx},${l.ly}`, l.district]));
    const district = (x, y) => lotDistrict.get(`${x >> 3},${y >> 3}`) || 'commercial';
    const aprons = new Set();
    for (const b of layout.buildings) for (const d of b.exits || []) {
        const out = FACE_DIR[d.side];
        if (!out) continue;
        const sideVec = [out[1], out[0]];
        for (let depth = 1; depth <= 2; depth++) for (let sd = -1; sd <= 1; sd++) {
            aprons.add(`${b.x0 + d.x + out[0] * depth + sideVec[0] * sd},${b.y0 + d.y + out[1] * depth + sideVec[1] * sd}`);
        }
    }
    const edgeSet = new Set();
    for (const p of layout.pieces) if (EDGE_BACK_KEYS.has(p.base)) {
        for (const [x, y] of p.cells || []) edgeSet.add(`${x},${y}`);
    }
    const isPicture = !!layout.plot?.picture;
    const pieceCtx = { layout, mats, terrain: layout.terrain, aprons, edgeSet, isPicture };
    const pieceOrder = p => (EDGE_BACK_KEYS.has(p.base) ? 0 : 1);
    const orderedPieces = layout.pieces.slice().sort((a, b) => pieceOrder(a) - pieceOrder(b));
    const compiledPieces = [];
    if (!layout.plot?.lab && family !== 'metro_line' && family !== 'sewer_works' && family !== 'prison_complex' && family !== 'skyscraper_rooftop') {
        for (const p of orderedPieces) {
            const story = storyWall(p, mats?.[p.x + p.y * layout.width], (p.x >> 3) * 7 + (p.y >> 3) * 13, layout.plot?.lots?.find(l => l.lx === p.x >> 3 && l.ly === p.y >> 3)?.kind);
            if (story && compilePiece(m, story, district(story.x, story.y), family, zAt, onSlope, pieceCtx)) { compiledPieces.push(story); p.story = story.piece; continue; }
            if (compilePiece(m, p, district(p.x, p.y), family, zAt, onSlope, pieceCtx)) { compiledPieces.push(p); continue; }
            if (!p.junctionBlocked) continue;
            const route = new Set((layout.lineOfPlay?.main || []).map(([x, y]) => `${x},${y}`));
            const bays = new Map(), taken = new Set();
            for (const o of layout.pieces) if (o !== p) { for (const [k, t] of bayEntries(o)) bays.set(k, t); for (const [cx, cy] of o.cells || [[o.x, o.y]]) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) taken.add(`${cx + dx},${cy + dy}`); }
            if (/^low_wall_[nsew]$/.test(p.piece || '') && BAY_PIECES[`bollard_${p.piece.slice(-1)}`]) {
                const posts = { ...p, junctionBlocked: false, base: 'bollard', piece: `bollard_${p.piece.slice(-1)}`, cells: p.cells.map(([cx, cy]) => [cx, cy, ['steel_post']]) };
                if (baysFit(posts, bays) && compilePiece(m, posts, district(posts.x, posts.y), family, zAt, onSlope, pieceCtx)) { compiledPieces.push(posts); const i = layout.pieces.indexOf(p); if (i >= 0) layout.pieces[i] = posts; continue; }
            }
            for (const d of [2, -2, 4, -4]) {
                const moved = [[d, 0], [0, d]].map(([dx, dy]) => ({ ...p, junctionBlocked: false, x: p.x + dx, y: p.y + dy, cells: p.cells?.map(([cx, cy, ...rest]) => [cx + dx, cy + dy, ...rest]) }))
                    .find(q => (q.cells || []).every(([cx, cy]) => !route.has(`${cx},${cy}`) && !taken.has(`${cx},${cy}`)) && baysFit(q, bays) && compilePiece(m, q, district(q.x, q.y), family, zAt, onSlope, pieceCtx));
                if (moved) { compiledPieces.push(moved); const i = layout.pieces.indexOf(p); if (i >= 0) layout.pieces[i] = moved; break; }
            }
        }
    }
    const shortEnclosures = new Set();
    {
        const encKeys = new Set(['privacy_fence', 'chainlink', 'hedge']);
        const byCell = new Map();
        for (const p of compiledPieces) for (const [x, y, stack] of p.cells || []) {
            if (stack && encKeys.has(stack[0])) byCell.set(`${x},${y}`, { key: stack[0], stack, p });
        }
        const seen = new Set();
        for (const [k, entry] of byCell) {
            if (seen.has(k)) continue;
            const q = [k]; seen.add(k);
            for (let i = 0; i < q.length; i++) {
                const [cx, cy] = q[i].split(',').map(Number);
                for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                    const n = `${cx + dx},${cy + dy}`;
                    if (!seen.has(n) && byCell.get(n)?.key === entry.key) { seen.add(n); q.push(n); }
                }
            }
            if (q.length < 4) for (const ck of q) {
                const c = byCell.get(ck);
                shortEnclosures.add(c.p);
                const [cx, cy] = ck.split(',').map(Number), baseG = zAt(cx, cy);
                for (let h = 1; h <= c.stack.length; h++) {
                    if (m.store.get(cx, cy, baseG + h) === MAT[c.key]) m.store.set(cx, cy, baseG + h, 0);
                    delete m.ctx.hints[`${cx},${cy},${baseG + h}`];
                }
            }
        }
    }
    const finalPieces = shortEnclosures.size ? compiledPieces.filter(p => !shortEnclosures.has(p)) : compiledPieces;
    if (!isPicture) layout.pieces = finalPieces;
    compileEdges(m, layout.edges || [], zAt, layout);
    const terrainMeta = compileTerrainFeatures(m, layout.terrain, layout);
    m.terrainMeta = terrainMeta;
    const overpassMeta = compileHighwayOverpass(m, layout.terrain?.overpass, layout);
    if (terrainMeta && overpassMeta) terrainMeta.overpassBuilt = overpassMeta;
    const metroMeta = compileMetroTrack(m, layout.terrain?.metro, layout);
    if (terrainMeta && metroMeta) terrainMeta.metroBuilt = metroMeta;
    const prisonMeta = compilePrisonComplex(m, layout.terrain?.prison, layout, design);
    const rooftopMeta = compileSkyscraperRooftop(m, layout.terrain?.rooftop, layout, design);
    const sewerMeta = compileSewerComplex(m, layout.terrain?.sewer, layout, design);
    if (terrainMeta && sewerMeta) {
        terrainMeta.dz = sewerMeta.dz;
        terrainMeta.tunnels = sewerMeta.tunnels || [];
        terrainMeta.ladders = sewerMeta.ladders || [];
        m.corridorBridges = sewerMeta.culvertBridges || [];
    }
    const customMeta = prisonMeta || rooftopMeta || sewerMeta || null;
    if (family !== 'sewer_works' && family !== 'metro_line' && !customMeta) {
        roundRoadCorners(m.store, {
            z: G,
            allLevels: !!layout.terrain?.baseDz?.some(dz => dz !== 0),
            blocked: (x, y) => layout.buildings.some(b => x >= b.x0 && x < b.x0 + b.w && y >= b.y0 && y < b.y0 + b.d)
                || m.keep.has(`${x},${y}`)
                || aprons.has(`${x},${y}`)
                || !!terrainMeta?.slopeMask?.[x + y * width]
                || !!terrainMeta?.stairSolid?.has(`${x},${y}`)
                || !!terrainMeta?.stairApproach?.has(`${x},${y}`)
                || !!terrainMeta?.climbTops?.has(`${x},${y}`)
                || !!terrainMeta?.climbFeet?.has(`${x},${y}`)
        });
    }
    if (!customMeta) {
        dressBiomeFeatures(m, layout, mats, family, aprons);
        compileTacticalWalls(m, layout, mats, aprons);
    }
    for (const lot of layout.plot?.lots || []) {
        if (!lot.void) continue;
        const lx0 = lot.lx * 8, ly0 = lot.ly * 8;
        for (let y = ly0; y < Math.min(depth, ly0 + 8); y++) for (let x = lx0; x < Math.min(width, lx0 + 8); x++) {
            for (let z = 0; z < m.store.height; z++) m.store.set(x, y, z, 0);
        }
    }

    const designedComplex = !!(layout.plot?.rooftop || layout.plot?.prison || layout.plot?.sewer || layout.plot?.metro === 'station');
    const atriums = designedComplex ? [] : carveAtriums(m.store, m.ctx.rooms, m.buildings, { hints: m.ctx.hints, decor: m.ctx.decor });
    const colonnades = designedComplex ? [] : addColonnades(m.store, layout.buildings, { hints: m.ctx.hints, G, tags: m.ctx.structureTags });
    const balconies = designedComplex ? [] : addBalconies(m.store, layout.buildings, { hints: m.ctx.hints, G, rooms: m.ctx.rooms });
    const terraces = designedComplex ? [] : addExtensionTerraces(m.store, layout.buildings, { hints: m.ctx.hints, G, rooms: m.ctx.rooms });
    const catwalks = designedComplex ? [] : addExteriorCatwalks(m.store, layout.buildings, { hints: m.ctx.hints, G, rooms: m.ctx.rooms });
    const railings = designedComplex && !customMeta?.lab ? { placed: 0, skipped: 0 } : guardDrops(m.store, { minZ: G + 1, hints: m.ctx.hints, decor: m.ctx.decor, keepOpen: customMeta?.lab ? [...customMeta.lab.hatch, ...customMeta.lab.stairs.flat()] : [] });
    for (const f of layout.terrain?.features || []) if (f.kind === 'road_scaffold' || f.kind === 'road_cutout') {
        const zRim = (f.kind === 'road_scaffold' ? G + (f.roadDz ?? 0) : G + (f.bankDz ?? 0)) + 1;
        for (let y = f.y0; y < f.y0 + 8; y++) for (let x = f.x0; x < f.x0 + 8; x++) if (m.store.get(x, y, zRim) === MAT.railing) m.store.set(x, y, zRim, MAT.jersey);
    }

    finishFrontages(m, layout.buildings);
    if (family === 'medical_district') {
        const hospital = layout.buildings.find(b => b.objective);
        const door = hospital?.exits?.[0];
        if (door) {
            const [dx,dy] = FACE_DIR[door.side];
            m.decorAt('hospital_entry', hospital.x0+door.x, hospital.y0+door.y, {
                z:(hospital.baseZ ?? G)+2.99, yaw:Math.atan2(dx,dy), free:true
            });
        }
    }
    const placementRules = themeProfile(layout.plot?.family, site.theme).placement || [];
    if (placementRules.length) runPlacementPass(m, { layout, mats, ruleIds: placementRules, seed });

    const openWalkSpot = (tx, ty) => {
        for (let r = 0; r <= 5; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
            const cx = tx + dx, cy = ty + dy;
            if (!m.store.inBounds(cx, cy, G)) continue;
            const surfs = m.store.surfaces(cx, cy).filter(sr => sr.headroom >= 2 && sr.info?.walkable !== false && sr.info?.id !== MAT.water && sr.info?.id !== MAT.deep_water && sr.info?.key !== 'water');
            if (!surfs.length) continue;
            const picked = surfs.reduce((a, b) => (Math.abs(b.z - G) < Math.abs(a.z - G) ? b : a));
            return { x: cx, y: cy, z: picked.z };
        }
        return { x: tx, y: ty, z: surfaceZAt(m.store, tx, ty, G) };
    };

    let enemies = [];
    if (customMeta?.spawns?.enemy) {
        enemies = customMeta.spawns.enemy.map(e => ({ ...e }));
    } else {
        for (const e of design.encounters) for (const type of e.types) {
            if (e.at) {
                const spot = (family === 'metro_line' || family === 'sewer_works') ? openWalkSpot(e.at.x, e.at.y) : { x: e.at.x, y: e.at.y, z: surfaceZAt(m.store, e.at.x, e.at.y, G) };
                enemies.push({ type, group: e.group, at: spot });
            } else enemies.push({ type, group: e.group, room: { building: e.building, storey: e.floor, kind: e.room } });
        }
    }
    if (underground) enemies.push({ type: 'cultist', group: 99, pos: underground.guard });

    const flowKind = terrainMeta?.flow || 'auto';
    const enemyApprox = design.encounters.map(e => {
        if (e.at) return { x: e.at.x, y: e.at.y };
        const b = layout.buildings.find(q => q.id === e.building);
        return b ? { x: b.x0 + b.w / 2, y: b.y0 + b.d / 2 } : null;
    }).filter(Boolean);
    const padSafe = pad => pad && enemyApprox.every(ep => Math.hypot((pad.x0 + pad.x1) / 2 - ep.x, (pad.y0 + pad.y1) / 2 - ep.y) >= 14);
    const pickPadSpawns = (cx, cy, preferZ, pad = null) => {
        const out = [], seen = new Set();
        const tryCell = (x, y) => {
            const k = `${x},${y}`;
            if (seen.has(k) || !m.store.inBounds(x, y, 2)) return;
            if (layout.buildings.some(b => x >= b.x0 && x < b.x0 + b.w && y >= b.y0 && y < b.y0 + b.d)) return;
            const surfs = m.store.surfaces(x, y).filter(sr => sr.headroom >= 2 && sr.info?.walkable !== false && sr.info?.id !== MAT.water && sr.info?.key !== 'water');
            if (!surfs.length) return;
            const z = preferZ != null ? surfs.reduce((a, b) => (Math.abs(b.z - preferZ) < Math.abs(a.z - preferZ) ? b : a)).z : surfs[0].z;
            seen.add(k);
            out.push({ x, y, z });
        };
        if (pad) {
            for (let y = pad.y0; y <= pad.y1 && out.length < 6; y++) for (let x = pad.x0; x <= pad.x1 && out.length < 6; x++) tryCell(x, y);
        }
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, 0], [-1, 1], [1, 1], [0, 1], [0, -1], [-1, -1], [1, -1]]) {
            if (out.length >= 6) break;
            tryCell(cx + dx, cy + dy);
        }
        for (let r = 2; r <= 5 && out.length < 6; r++) for (let dy = -r; dy <= r && out.length < 6; dy++) for (let dx = -r; dx <= r && out.length < 6; dx++) tryCell(cx + dx, cy + dy);
        return out;
    };
    let playerSpawns = customMeta?.spawns?.player ? customMeta.spawns.player.map(p => ({ ...p })) : null;
    if (!playerSpawns && (flowKind === 'high_to_low' || flowKind === 'top_to_bottom') && padSafe(terrainMeta?.highPad)) {
        const pad = terrainMeta.highPad;
        const pts = pickPadSpawns(Math.floor((pad.x0 + pad.x1) / 2), Math.floor((pad.y0 + pad.y1) / 2), pad.z, pad);
        if (pts.length >= 6) playerSpawns = pts;
    } else if ((flowKind === 'low_to_high_to_low' || flowKind === 'bottom_to_top') && padSafe(terrainMeta?.lowerPad)) {
        const pad = terrainMeta.lowerPad;
        const pts = pickPadSpawns(Math.floor((pad.x0 + pad.x1) / 2), Math.floor((pad.y0 + pad.y1) / 2), pad.z, pad);
        if (pts.length >= 6) playerSpawns = pts;
    }
    const roadSpawnZ = G + (terrainMeta?.roadDz ?? 0);
    const ins = layout.insertion, [sx, sy] = [ins.x, ins.y];
    if (!playerSpawns) playerSpawns = pickPadSpawns(sx, sy, roadSpawnZ);
    if (playerSpawns.length < 6) {
        playerSpawns = [[-1, 0], [1, 0], [0, 0], [-1, 1], [1, 1], [0, 1]].map(([dx, dy]) => ({ x: sx + dx, y: sy + dy, z: surfaceZAt(m.store, sx + dx, sy + dy, roadSpawnZ) }));
    }
    const spawnAnchor = playerSpawns[0];

    const target = design.mission.target;
    const targetRoom = target.building ? m.ctx.rooms.find(r => r.buildingId === target.building && r.storey === target.floor && (r.name === target.room || r.kind === target.room)) : null;
    if (target.building && !targetRoom) throw Error(`design.objective: target room ${target.building}/${target.floor}/${target.room} does not exist`);
    const roomZone = targetRoom ? (() => {
        const xs = targetRoom.cells.map(c => c[0]), ys = targetRoom.cells.map(c => c[1]);
        return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys), z: targetRoom.floorZ, dz: 0 };
    })() : { x0: Math.max(2, layout.objective.cell.x - 3), y0: Math.max(2, layout.objective.cell.y - 3), x1: Math.min(width - 3, layout.objective.cell.x + 3), y1: Math.min(depth - 3, layout.objective.cell.y + 3), z: G, dz: 1 };
    const padToZone = pad => pad ? { x0: pad.x0, y0: pad.y0, x1: pad.x1, y1: pad.y1, z: pad.z, dz: 1 } : null;
    const farFromSpawn = z => z && Math.hypot((z.x0 + z.x1) / 2 - spawnAnchor.x, (z.y0 + z.y1) / 2 - spawnAnchor.y) >= 12;
    const lowerZone = padToZone(terrainMeta?.lowerPad);
    const highZone = padToZone(terrainMeta?.highPad);
    let zone = customMeta?.objectiveZone || roomZone;
    const kind = (design.mission.kind === 'recover' && !targetRoom && !customMeta?.objectiveRoom) ? 'eliminate' : design.mission.kind;
    if (!customMeta?.objectiveZone && (kind === 'extract' || kind === 'hold')) {
        if ((flowKind === 'high_to_low' || flowKind === 'top_to_bottom') && farFromSpawn(lowerZone)) zone = lowerZone;
        else if (flowKind === 'bottom_to_top' && farFromSpawn(highZone)) zone = highZone;
    }
    const item = targetRoom
        ? { room: { building: target.building, storey: target.floor, kind: targetRoom.kind, index: m.ctx.rooms.filter(r => r.buildingId === target.building && r.storey === target.floor && r.kind === targetRoom.kind).indexOf(targetRoom) }, label: 'Syndicate intelligence' }
        : (customMeta?.objectiveRoom || null);
    const recoverZone = (kind === 'recover' && ['high_to_low', 'low_to_high_to_low', 'top_to_bottom'].includes(flowKind))
        ? (farFromSpawn(lowerZone) ? lowerZone : 'spawn') : null;
    const objective = kind === 'recover'
        ? (recoverZone
            ? { kind, item, zone: recoverZone, text: 'Recover the intelligence from the post, then extract at the lower extraction zone.' }
            : { kind, item, text: design.mission.briefing ? 'Recover the intelligence from the command room.' : 'Recover the intelligence.' })
        : kind === 'hold'
            ? { kind, zone, rounds: 3, needed: 2, text: zone === lowerZone ? 'Push down and hold the lower basin.' : zone === highZone ? 'Capture and hold the elevated crest.' : targetRoom ? 'Take and hold the command room.' : layout.plot?.metro === 'station' ? 'Capture and hold the central island platform.' : layout.plot?.rooftop ? 'Hold the executive east helipad for extraction.' : layout.plot?.prison ? 'Seize and hold the central prison sector.' : (layout.plot?.lab ? 'Hold the lower atrium.' : 'Capture and hold the central sewer junction.') }
            : kind === 'extract'
                ? { kind, zone, needed: 3, text: layout.plot?.lab ? 'Reach the lower atrium with three soldiers.' : zone === lowerZone ? 'Fight downhill to the lower extraction field with three soldiers.' : 'Reach the rendezvous with three soldiers.' }
                : { kind, text: layout.plot?.lab ? 'Descend through the lab and clear the Syndicate garrison down to the core.' : layout.plot?.sewer ? 'Clear the Syndicate garrison from the sewer complex.' : layout.plot?.metro === 'station' ? 'Clear the Syndicate garrison from Metro Central Station.' : layout.plot?.prison ? 'Clear Black-Site Prison and seize the Panopticon compound.' : layout.plot?.rooftop ? 'Clear the Syndicate assault team on the skyscraper rooftop.' : 'Clear the Syndicate from the block.' };
    const padGoal = (kind === 'extract' || kind === 'hold') && objective.zone && (objective.zone === lowerZone || objective.zone === highZone);
    const lanesGoal = customMeta?.lanesGoal ?? (padGoal ? 'objective' : null);
    const flow = layout.flow;
    const storeysMax = Math.max(1, ...layout.buildings.map(b => b.storeys));
    const topCutMax = Math.max(G + (layout.plot?.sewer ? 6 : 0), layout.plot?.metro === 'station' ? G + 6 : 0, overpassMeta ? overpassMeta.deckZ + 3 : 0, metroMeta ? (metroMeta.mezzZ ?? metroMeta.platZ ?? metroMeta.trackZ) + 3 : 0, ...layout.buildings.map(b => (b.baseZ ?? G) + 3 * b.storeys));
    const edgeRoadExits = (layout.edges || []).filter(e => e.kind === 'barricade').map(e => ({ side: e.side, from: e.cells[0], to: e.cells.at(-1) }));
    const openRoadExits = (family === 'sewer_works' || family === 'metro_line' || family === 'prison_complex' || family === 'skyscraper_rooftop') ? [] : (edgeRoadExits.length ? edgeRoadExits : (layout.plot?.roadExits || []).map(e => {
        const a = e.at * 8 + 1, b = e.at * 8 + 6;
        if (e.side === 'w') return { side: 'w', from: [0, a], to: [0, b] };
        if (e.side === 'e') return { side: 'e', from: [width - 1, a], to: [width - 1, b] };
        if (e.side === 'n') return { side: 'n', from: [a, 0], to: [b, 0] };
        return { side: 's', from: [a, depth - 1], to: [b, depth - 1] };
    }));
    const cutLevels = customMeta?.cutLevels || (metroMeta?.kind === 'station' ? [G, metroMeta.platZ + 3, metroMeta.mezzZ + 3, Infinity] : null) || (() => {
        const out = [G];
        for (let z = G + 3; z <= topCutMax; z += 3) out.push(z);
        out.push(Infinity);
        return out;
    })();
    if (!layout.plot?.picture) {
        const swept = new Set(sweepJunctionProps(m, layout, zAt));
        const breaks = auditPieceRules(m, compiledPieces.filter(p => !swept.has(p))).breaks;
        for (const b of breaks) {
            const p = compiledPieces.find(q => !swept.has(q) && q.base === b.base && q.x === b.x && q.y === b.y);
            if (!p) continue;
            clearPieceVoxels(m.store, p, zAt); swept.add(p);
            layout.repairs?.push({ kind: 'prop-rule-sweep', base: p.base, why: b.why });
        }
        if (swept.size) {
            for (let i = compiledPieces.length - 1; i >= 0; i--) if (swept.has(compiledPieces[i])) compiledPieces.splice(i, 1);
            layout.pieces = layout.pieces.filter(p => !swept.has(p));
        }
    }
    const mission = m.finish({
        name: design.mission.title,
        spawns: { player: playerSpawns, enemy: enemies },
        objective,
        meta: {
            theme: site.theme || 'Downtown', lighting: design.mission.timeOfDay || site.timeOfDay, timeOfDay: design.mission.timeOfDay || site.timeOfDay, defaultCut: customMeta?.defaultCut ?? (metroMeta?.kind === 'station' ? metroMeta.platZ + 3 : G + 3), streetDatum: G,
            cutLevels, ...(metroMeta?.kind === 'station' ? {floorNames: {[metroMeta.platZ + 3]: 'Platforms', [metroMeta.mezzZ + 3]: 'Mezzanine'}} : {}),
            ...(customMeta?.lab ? {lab: customMeta.lab} : {}), ...(customMeta?.floorNames ? { floorNames: customMeta.floorNames } : {}), ...(lanesGoal ? { lanesGoal } : {}), imageGenerated: true, generatorVersion: layout.generatorVersion, underground, source: site.source,
            flow, briefing: design.mission.briefing, storyBeats: design.beats, congruence: layout.congruence, repairs: layout.repairs, packageId: manifest?.id, concepts: manifest?.concepts || [],
            interiorOnly: !!((layout.plot?.sewer && !layout.plot?.lab) || layout.plot?.metro === 'station'),
            objectiveBuilding: layout.objective?.building, plot: layout.plot ? { family: layout.plot.family, seed: layout.plot.seed, picture: layout.plot.picture } : null,
            terrain: terrainMeta ? { flow: terrainMeta.flow, requestedFlow: terrainMeta.requestedFlow, roadDz: terrainMeta.roadDz ?? 0, tunnels: [...(terrainMeta.tunnels || []), ...(m.sectorTunnels || [])], bridges: [...(customMeta?.bridges || []), ...(m.sectorBridges || [])], sewer: layout.terrain?.sewer ? { topology: layout.terrain.sewer.topology, mirrorX: layout.terrain.sewer.mirrorX, mirrorY: layout.terrain.sewer.mirrorY } : null, highPad: terrainMeta.highPad, lowerPad: terrainMeta.lowerPad, featureCount: terrainMeta.features.length, overpass: overpassMeta, metro: metroMeta } : null,
            terrainLadders: [...(terrainMeta?.ladders || []), ...(customMeta?.ladders || [])],
            corridorBridges: m.corridorBridges || [],
            parcelAssignments:layout.parcelAssignments||[],roads:layout.roads||[],pockets: layout.pockets || [], lineOfPlay: layout.lineOfPlay, dressing: layout.dressing,
            backdrop: {
                family: layout.plot?.family,
                roadExits: openRoadExits,
                parkingLots: layout.plot?.parkingLots || [],
                world: worldRingMeta(layout, G),
                atriums, balconies, colonnades, terraces, catwalks, railings,
                overpass: overpassMeta ? { y0: overpassMeta.y0, y1: overpassMeta.y1, deckZ: overpassMeta.deckZ, wide: !!overpassMeta.wide } : null,
                metro: metroMeta && metroMeta.kind !== 'station' ? { y0: metroMeta.y0, y1: metroMeta.y1, trackZ: metroMeta.trackZ } : metroMeta ? { kind: 'station', width: layout.width, tunnels: metroMeta.tunnels } : null
            }
        }
    });
    secureStreetDrops(mission);

    mission.meta.flanks = (layout.lineOfPlay?.flanks || []).map(f => ({ side: f.side, cells: f.path }));
    if (gates || evaluateOnly) computeFlowRoutes(mission, flow, G);
    if (gates) checkGeneratedGates(mission, { site, layout, design });
    else if (evaluateOnly) evaluateGeneratedGates(mission, { site, layout, design });
    if (gates || evaluateOnly) {
        mission.meta.critic = critiqueMission(mission, layout);
        mission.visual.slate = designSlate(mission);
        mission.visual.wear = wearOf(layout);
    }
    dressStory(mission, { family, seed: layout.plot?.seed ?? 1 });
    if (mission.visual?.decor) mission.visual.props = { ...(mission.visual.props || {}), dressCollisions: resolveDecorCollisions({ store: mission.store, ctx: { decor: mission.visual.decor } }) };

    if (mission.visual.props) mission.visual.props.pieces = auditPieceRules(mission, finalPieces);
    return mission;
}

function dressBiomeFeatures(m, layout, mats, family, aprons = null) {
    const s = m.store, G = m.G, W = layout.width, D = layout.depth;
    const t = layout.terrain;
    const isClear = (x, y, margin = 0) => {
        for (let dy = -margin; dy <= margin; dy++) for (let dx = -margin; dx <= margin; dx++) {
            const cx = x + dx, cy = y + dy;
            if (!s.inBounds(cx, cy, G + 1)) return false;
            if (m.keep.has(`${cx},${cy}`) || m.connectorPaths?.has(`${cx},${cy}`) || m.connectorFootprint?.has(`${cx},${cy}`)) return false;
            if (m.terrainMeta?.dz?.[cx + cy * W]) return false;
            if (layout.buildings.some(b => cx >= b.x0 - 1 && cx <= b.x0 + b.w && cy >= b.y0 - 1 && cy <= b.y0 + b.d)) return false;
            if (s.isSolid(cx, cy, G + 1) || s.get(cx, cy, G + 1) !== 0) return false;
        }
        return true;
    };
    const isRoadMat = x => ['asphalt', 'cobble', 'road', 'road_mark'].includes(x);
    const lotDZ = (x, y) => t?.lotDz?.[Math.floor(x / 8) + Math.floor(y / 8) * (layout.plot?.LW || 6)] ?? 0;
    const clearGroundZ = (cx, cy, minDist = 1.6) => {
        if (cx < 1 || cy < 1 || cx >= W - 1 || cy >= D - 1) return null;
        if (aprons?.has(`${cx},${cy}`)) return null;
        const cz = surfaceZAt(s, cx, cy, G);
        if (!s.inBounds(cx, cy, cz + 2)) return null;
        if (!s.isSolid(cx, cy, cz) || s.get(cx, cy, cz) === MAT.water || s.get(cx, cy, cz) === MAT.deep_water) return null;
        if (s.isSolid(cx, cy, cz + 1) || s.get(cx, cy, cz + 1) !== 0) return null;
        if (m.terrainMeta?.slopeMask?.[cx + cy * W] || t?.slopeMask?.[cx + cy * W]) return null;
        if (t?.stairSolid?.has(`${cx},${cy}`) || t?.stairApproach?.has(`${cx},${cy}`)) return null;
        if (t?.climbTops?.has(`${cx},${cy}`) || t?.climbFeet?.has(`${cx},${cy}`)) return null;
        if (m.connectorFootprint?.has(`${cx},${cy}`) || m.keep.has(`${cx},${cy}`)) return null;
        if (layout.buildings.some(b => cx >= b.x0 && cx < b.x0 + b.w && cy >= b.y0 && cy < b.y0 + b.d)) return null;
        if (layout.buildings.some(b => (b.exits || []).some(d => Math.hypot(b.x0 + d.x - cx, b.y0 + d.y - cy) < 2.5))) return null;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = cx + dx, ny = cy + dy;
            if (!s.inBounds(nx, ny, cz) || surfaceZAt(s, nx, ny, G) !== cz) return null;
        }
        if (m.ctx.decor.some(d => Math.hypot(d.x - cx, d.y - cy) < minDist)) return null;
        return cz;
    };
    const isSidewalkSpot = (cx, cy) => {
        const cz = clearGroundZ(cx, cy, 2.0);
        if (cz == null || isRoadMat(mats[cx + cy * W]) || s.curveCells?.has(`${cx},${cy},${cz}`)) return null;
        if (t && lotDZ(cx, cy) !== (t.roadDz ?? 0)) return null;
        return cz;
    };
    const pickCorner = (coords, yaw) => {
        for (const [cx, cy] of coords) {
            const cz = isSidewalkSpot(cx, cy);
            if (cz != null) return [cx, cy, cz, yaw];
        }
        return null;
    };

    if (family !== 'sewer_works' && family !== 'metro_line') {
        for (const lot of layout.plot?.lots || []) {
            if (!lot.road) continue;
        const r = lot.road, lx0 = lot.x0 ?? lot.lx * 8, ly0 = lot.y0 ?? lot.ly * 8;
        if ((r.n || r.s) && (r.e || r.w)) {
            const urbanSig = ['downtown', 'highway_overpass', 'metro_line'].includes(family);
            const nw = pickCorner([[lx0 + 1, ly0 + 1], [lx0, ly0 + 1], [lx0 + 1, ly0], [lx0, ly0]], 0);
            const se = pickCorner([[lx0 + 6, ly0 + 6], [lx0 + 7, ly0 + 6], [lx0 + 6, ly0 + 7], [lx0 + 7, ly0 + 7]], Math.PI);
            const ne = pickCorner([[lx0 + 6, ly0 + 1], [lx0 + 7, ly0 + 1], [lx0 + 6, ly0], [lx0 + 7, ly0]], -Math.PI / 2);
            const sw = pickCorner([[lx0 + 1, ly0 + 6], [lx0, ly0 + 6], [lx0 + 1, ly0 + 7], [lx0, ly0 + 7]], Math.PI / 2);
            const chosen = nw || se || ne || sw;
            if (chosen) {
                const [cx, cy, cz, yaw] = chosen;
                m.decorAt(urbanSig ? 'traffic_signal' : 'street_sign', cx, cy, { z: cz + 1, yaw, free: true });
                const other = [ne, sw, nw, se].find(c => c && c !== chosen);
                if (other && isSidewalkSpot(other[0], other[1]) != null) {
                    m.decorAt(urbanSig ? 'street_sign' : 'stop_sign', other[0], other[1], { z: other[2] + 1, yaw: other[3], free: true });
                }
            }
        } else if ((r.e && r.w && !r.n && !r.s && lot.lx % 2 === 1) || (r.n && r.s && !r.e && !r.w && lot.ly % 2 === 1)) {
            const ew = r.e && r.w && !r.n && !r.s;
            const candidates = ew
                ? [[lx0 + 2, ly0 + 1, -Math.PI / 2], [lx0 + 5, ly0 + 1, -Math.PI / 2], [lx0 + 3, ly0 + 6, Math.PI / 2]]
                : [[lx0 + 1, ly0 + 2, Math.PI], [lx0 + 1, ly0 + 5, Math.PI], [lx0 + 6, ly0 + 3, 0]];
            const industrial = ['industrial', 'harbor'].includes(family);
            const kind = industrial ? 'utility_pole'
                : family === 'winter_outpost' ? 'floodlight'
                : family === 'highway_viaduct' ? 'work_light'
                : ((lot.lx + lot.ly) % 2 === 0 ? 'speed_sign' : 'street_sign');
            for (const [cx, cy, yaw] of candidates) {
                const cz = isSidewalkSpot(cx, cy);
                if (cz != null) {
                    const signYaw = kind === 'street_sign'
                        ? (ew ? (cy === ly0 + 1 ? 0 : Math.PI) : (cx === lx0 + 1 ? Math.PI / 2 : -Math.PI / 2))
                        : yaw;
                    m.decorAt(kind, cx, cy, { z: cz + 1, yaw: industrial ? 0 : signYaw, free: true });
                    break;
                }
            }
        }
    }
    }
    for (const lot of layout.plot?.lots || []) {
        if (lot.road) continue;
        const lx0 = lot.x0 ?? lot.lx * 8, ly0 = lot.y0 ?? lot.ly * 8;
        if (['industrial', 'harbor', 'winter_outpost', 'highway_viaduct'].includes(family)
            && ['depot_yard', 'loading_yard', 'motor_pool', 'checkpoint_yard', 'container_yard', 'alpine_outpost'].includes(lot.kind)) {
            const wx = lx0 + 2, wy = ly0 + 2;
            const cz = clearGroundZ(wx, wy);
            if (cz != null) m.decorAt('work_light', wx, wy, { z: cz + 1, yaw: Math.PI / 4, free: true });
        }
    }
    const isOpaqueWall = (wx, wy, wz) => {
        const id = s.get(wx, wy, wz);
        return s.isSolid(wx, wy, wz) && id !== MAT.glass && id !== MAT.door && id !== MAT.door_locked && id !== MAT.door_open;
    };
    for (const b of layout.buildings) if (['shop', 'diner', 'bar', 'corner_store', 'laundromat', 'pharmacy'].includes(b.program) && !b.wingOf) {
        const door = b.exits?.[0]; if (!door) continue;
        const bG = b.baseZ ?? G;
        const outv = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[door.side];
        const yaw = Math.atan2(outv[0], outv[1]);
        const along = door.side === 'n' || door.side === 's' ? [1, 0] : [0, 1];
        for (const k of [-1, 0, 1]) {
            const wx = b.x0 + door.x + along[0] * k, wy = b.y0 + door.y + along[1] * k;
            const ax = wx + outv[0], ay = wy + outv[1];
            if (s.inBounds(ax, ay, bG + 2) && s.isSolid(wx, wy, bG + 1) && !s.isSolid(ax, ay, bG + 1) && !s.isSolid(ax, ay, bG + 2)) {
                m.decorAt('storefront_awning', wx + outv[0] * 0.72, wy + outv[1] * 0.72, { z: bG + 1, yaw, free: true });
            }
        }
        for (const k of [-2, 2]) {
            const wx = b.x0 + door.x + along[0] * k, wy = b.y0 + door.y + along[1] * k;
            const sx = wx + outv[0], sy = wy + outv[1];
            if (s.inBounds(sx, sy, bG + 2) && isOpaqueWall(wx, wy, bG + 2) && !s.isSolid(sx, sy, bG + 1) && !s.isSolid(sx, sy, bG + 2)) {
                m.decorAt('wall_sconce', wx + outv[0] * 0.42, wy + outv[1] * 0.42, { z: bG + 2, yaw, free: true });
                break;
            }
        }
    }
    for (const b of layout.buildings) if (!['shop', 'diner', 'bar', 'corner_store', 'laundromat', 'pharmacy'].includes(b.program) && !b.wingOf) {
        const door = b.exits?.[0]; if (!door) continue;
        const bG = b.baseZ ?? G;
        const outv = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[door.side];
        const yaw = Math.atan2(outv[0], outv[1]);
        const along = door.side === 'n' || door.side === 's' ? [1, 0] : [0, 1];
        const wx = b.x0 + door.x + along[0], wy = b.y0 + door.y + along[1];
        const sx = wx + outv[0], sy = wy + outv[1];
        if (s.inBounds(sx, sy, bG + 2) && isOpaqueWall(wx, wy, bG + 2) && !s.isSolid(sx, sy, bG + 1) && !s.isSolid(sx, sy, bG + 2)) {
            m.decorAt('wall_sconce', wx + outv[0] * 0.42, wy + outv[1] * 0.42, { z: bG + 2, yaw, free: true });
        }
    }

    if (family === 'harbor') {
        let canals = 0;
        for (const lot of layout.plot?.lots || []) if (!lot.road && lot.kind === 'canal_dock' && canals < 2) {
            const lx0 = lot.x0 ?? lot.lx * 8, ly0 = lot.y0 ?? lot.ly * 8;
            const cells = [];
            for (let dy = 2; dy <= 5; dy++) for (let dx = 2; dx <= 5; dx++) cells.push([lx0 + dx, ly0 + dy]);
            if (!cells.every(([x, y]) => isClear(x, y, 0))) continue;
            for (const [x, y] of cells) {
                for (let z = 1; z < G; z++) s.set(x, y, z, MAT.stone);
                s.set(x, y, G, MAT.water);
            }
            canals++;
        }
    }


    m.corridorBridges = compileCorridorBridges(m, layout);
}

export function wearOf(layout) {
    const d = layout.dressing; if (!d) return null;
    return { buildings: d.buildings.map(w => { const b = layout.buildings.find(x => x.id === w.id); return { x0: b.x0, y0: b.y0, x1: b.x0 + b.w - 1, y1: b.y0 + b.d - 1, tint: w.tint, wear: w.wear, accent: w.accent }; }),
        lots: d.lots.map(l => ({ x0: l.lx * 8, y0: l.ly * 8, x1: l.lx * 8 + 7, y1: l.ly * 8 + 7, tint: l.tint, wear: l.wear })) };
}

export const RING_STYLE = Object.freeze({ suburb: 'suburban', cartel_compound: 'rural', mountain_village: 'rural', hillside_avenue: 'suburban', industrial: 'industrial', harbor: 'industrial', airfield: 'industrial', military_outpost: 'desert', border_crossing: 'desert', old_quarter: 'city', downtown: 'city', medical_district: 'city' });
export const CONTAINMENT_FAMILIES = Object.freeze(new Set(['military_outpost', 'border_crossing']));
export const DROP_FAMILIES = Object.freeze(new Set(['cartel_compound', 'mountain_village']));
export function edgeFor(family) { return CONTAINMENT_FAMILIES.has(family) ? 'containment' : DROP_FAMILIES.has(family) ? 'drop' : 'shadow'; }
export function worldRingMeta(layout, datum) {
    const plot = layout?.plot;
    if (!plot?.band) return null;
    const LW = Math.round(layout.width / 8), LD = Math.round(layout.depth / 8);
    return {
        lot: 8, LW, LD, datum, family: plot.family, style: RING_STYLE[plot.family] || 'city', edge: edgeFor(plot.family),
        ring: plot.lots.filter(l => l.ring).map(l => ({ lx: l.lx, ly: l.ly, road: l.road || null, district: l.district || null })),
        roads: plot.lots.filter(l => l.road).map(l => ({ lx: l.lx, ly: l.ly, road: l.road })),
        closures: plot.band.closures || [],
        exits: plot.roadExits || []
    };
}
