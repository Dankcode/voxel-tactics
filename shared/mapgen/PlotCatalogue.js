import { LOT } from './KitMetric.js';
import { createRng, hashString } from '../util/Rng.js';

const SIDES = ['n', 'e', 's', 'w'];
export const SIDE_VEC = Object.freeze({ n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] });
export const OPPOSITE = Object.freeze({ n: 's', s: 'n', e: 'w', w: 'e' });

export const PLOT_FAMILIES = Object.freeze({
    downtown: {
        name: 'Downtown grid', theme: 'Downtown', size: [56, 48], openEdges: true, times: ['noir', 'dusk', 'night-ops', 'overcast', 'night'],
        districts: { commercial: 4, residential: 1.4, plaza: 1.1 },
        text: 'A main road and a cross street through shops, offices and apartments.',
        roads(rng, LW, LD) {
            const row = rng.pick([LD - 2, LD - 3]), col = rng.int(2, LW - 3), full = rng.next() < 0.5;
            const cells = [];
            for (let lx = 0; lx < LW; lx++) cells.push([lx, row]);
            for (let ly = 0; ly < (full ? LD : row); ly++) if (ly !== row) cells.push([col, ly]);
            return { cells, exits: [['w', row], ['e', row], ['n', col], ...(full ? [['s', col]] : [])], main: row };
        }
    },
    industrial: {
        name: 'Industrial yard', theme: 'Industrial', size: [56, 48], openEdges: true, times: ['noir', 'night', 'night-ops', 'dusk', 'overcast'],
        districts: { industrial: 4, yard: 2, commercial: 0.5 },
        text: 'An access road and a service road around depots, container stacks and loading yards.',
        roads(rng, LW, LD) {
            const variant = rng.int(0, 2);
            const row = variant === 2 ? 1 : rng.pick([LD - 2, LD - 3]);
            const col = variant === 1 ? Math.floor(LW / 2) : rng.pick([1, LW - 2]), cells = [];
            for (let lx = 0; lx < LW; lx++) cells.push([lx, row]);
            for (let ly = 0; ly < LD; ly++) if (ly !== row) cells.push([col, ly]);
            return { cells, exits: [['w', row], ['e', row], ['n', col], ['s', col]], main: row };
        }
    },
    suburb: {
        name: 'Suburb close', theme: 'Suburbs', size: [56, 48], openEdges: true, times: ['dusk', 'noir', 'night', 'overcast', 'dawn'],
        districts: { residential: 4, park: 1.3, commercial: 0.5 },
        text: 'A residential road with a cul-de-sac between houses, back gardens and a pocket park.',
        roads(rng, LW, LD) {
            const row = rng.pick([LD - 2, LD - 3]), col = rng.int(2, LW - 3), cells = [];
            for (let lx = 0; lx < LW; lx++) cells.push([lx, row]);
            for (let ly = 1; ly < row; ly++) cells.push([col, ly]);
            cells.push([col < LW - 2 ? col + 1 : col - 1, 1]);
            return { cells, exits: [['w', row], ['e', row]], main: row };
        }
    },
    harbor: {
        name: 'Harbor quay', theme: 'Waterfront', size: [56, 48], openEdges: true, times: ['noir', 'dusk', 'overcast', 'night', 'dawn'],
        districts: { dock: 3.5, industrial: 1.8, commercial: 1.2 },
        text: 'A working dockside quay with cargo depots, canal basins and waterfront warehouses.',
        roads(rng, LW, LD) {
            const row = rng.pick([LD - 2, 1]), col = rng.pick([1, 2, LW - 3, LW - 2]), cells = [];
            for (let lx = 0; lx < LW; lx++) cells.push([lx, row]);
            for (let ly = 0; ly < LD; ly++) if (ly !== row) cells.push([col, ly]);
            return { cells, exits: [['w', row], ['e', row], ['n', col], ['s', col]], main: row };
        }
    },
    winter_outpost: {
        name: 'Alpine outpost', theme: 'Alpine', size: [56, 48], openEdges: true, times: ['overcast', 'noir', 'night', 'dawn', 'day'],
        districts: { alpine: 3.6, park: 1.4, yard: 1.0 },
        text: 'A snowbound timber research station, frozen basin and plowed mountain pass.',
        roads(rng, LW, LD) {
            const row = rng.pick([LD - 2, LD - 3, 1]), col = rng.int(2, LW - 3), cells = [];
            for (let lx = 0; lx < LW; lx++) cells.push([lx, row]);
            for (let ly = (row <= 1 ? row + 1 : 0); ly < (row <= 1 ? LD : row); ly++) cells.push([col, ly]);
            return { cells, exits: [['w', row], ['e', row], [row <= 1 ? 's' : 'n', col]], main: row };
        }
    },
    old_quarter: {
        name: 'Old Quarter', theme: 'Historic', size: [56, 48], openEdges: true, times: ['dusk', 'noir', 'night', 'overcast', 'dawn'],
        districts: { historic: 3.8, plaza: 1.6, commercial: 1.0 },
        text: 'Cobblestone market lanes, pitched-roof stone townhouses and a historic civic hall.',
        roads(rng, LW, LD) {
            const row = rng.pick([LD - 2, 1]), col = rng.pick([2, 3]), cells = [];
            for (let lx = 0; lx < LW; lx++) cells.push([lx, row]);
            for (let ly = 0; ly < LD; ly++) if (ly !== row) cells.push([col, ly]);
            return { cells, exits: [['w', row], ['e', row], ['n', col], ['s', col]], main: row };
        }
    },
    highway_overpass: {
        name: 'Highway Overpass', theme: 'Overpass', size: [56, 48], overpass: 'urban', openEdges: true, times: ['noir', 'dusk', 'overcast', 'night-ops', 'night'],
        districts: { commercial: 2.8, industrial: 1.8, plaza: 1.0 },
        text: 'Towering multi-lane concrete highway overpass spanning end-to-end above city blocks and cross streets.',
        roads(rng, LW, LD) {
            const row = rng.pick([LD - 2, 1]), col = rng.pick([1, 2, LW - 3, LW - 2]), cells = [];
            for (let lx = 0; lx < LW; lx++) cells.push([lx, row]);
            for (let ly = 0; ly < LD; ly++) if (ly !== row) cells.push([col, ly]);
            return { cells, exits: [['w', row], ['e', row], ['n', col], ['s', col]], main: row };
        }
    },
    highway_viaduct: {
        name: 'Interstate Viaduct', theme: 'Overpass', size: [56, 48], overpass: 'viaduct', openEdges: true, times: ['dusk', 'noir', 'night', 'overcast', 'dawn'],
        districts: { industrial: 3.0, yard: 1.8, canal: 1.2 },
        text: 'High full-span concrete interstate viaduct passing above industrial yards and a sheer railed drainage channel.',
        roads(rng, LW, LD) {
            const row = rng.pick([LD - 2, 1]), col = rng.pick([1, LW - 2]), cells = [];
            for (let lx = 0; lx < LW; lx++) cells.push([lx, row]);
            for (let ly = (row <= 1 ? row + 1 : 0); ly < (row <= 1 ? LD : row); ly++) cells.push([col, ly]);
            return { cells, exits: [['w', row], ['e', row], [row <= 1 ? 's' : 'n', col]], main: row };
        }
    },
    metro_line: {
        name: 'Metro Central Station', theme: 'Metro', size: [56, 48], metro: 'station', interiorOnly: true, openEdges: false, times: ['noir', 'dusk', 'overcast', 'night-ops'],
        districts: { commercial: 2.8, plaza: 1.2 },
        text: 'Grand interior Metro Central Station with ticket hall, fare gates, sunken twin tracks with docked trains, island platform, baggage wing, and 1-storey mezzanine overpasses.',
        roads(rng, LW, LD) {
            const row = Math.floor(LD / 2), col = rng.pick([1, LW - 2]), cells = [];
            for (let lx = 0; lx < LW; lx++) cells.push([lx, row]);
            for (let ly = 0; ly < LD; ly++) if (ly !== row) cells.push([col, ly]);
            return { cells, exits: [['w', row], ['e', row], ['n', col], ['s', col]], main: row };
        }
    },
    canal_district: {
        name: 'Drainage Canal', theme: 'Canal', size: [56, 48], openEdges: true, times: ['noir', 'overcast', 'dusk', 'night', 'dawn'],
        districts: { canal: 3.6, industrial: 1.0, commercial: 0.6 },
        text: 'Sheer concrete drainage channel with railed drop edges, vertical ladders, and canal bridges.',
        roads(rng, LW, LD) {
            const row = LD - 2, col = rng.pick([Math.floor(LW / 2), 2]), cells = [];
            for (let lx = 0; lx < LW; lx++) cells.push([lx, row]);
            for (let ly = 0; ly < LD; ly++) if (ly !== row) cells.push([col, ly]);
            return { cells, exits: [['w', row], ['e', row], ['n', col], ['s', col]], main: row };
        }
    },
    hillside_avenue: {
        name: 'Hillside Terraces', theme: 'Hillside', size: [56, 48], openEdges: true, times: ['dusk', 'noir', 'overcast', 'dawn', 'day'],
        districts: { hillside: 3.8, commercial: 1.5, residential: 1.4, plaza: 0.8 },
        text: 'Straight level avenues bridging low valleys on piers and cutting through terraced hillsides with stairways.',
        roads(rng, LW, LD) {
            const variant = rng.int(0, 2);
            const row = variant === 2 ? 1 : rng.pick([LD - 2, LD - 3]);
            const col = variant === 0 ? 2 : rng.pick([2, 3]);
            const cells = [];
            for (let lx = 0; lx < LW; lx++) cells.push([lx, row]);
            for (let ly = 0; ly < LD; ly++) if (ly !== row) cells.push([col, ly]);
            if (variant === 1 && LW >= 6) {
                for (let ly = 0; ly < row; ly++) cells.push([LW - 2, ly]);
                return { cells, exits: [['w', row], ['e', row], ['n', col], ['s', col], ['n', LW - 2]], main: row };
            }
            return { cells, exits: [['w', row], ['e', row], ['n', col], ['s', col]], main: row };
        }
    },
    sewer_works: {
        name: 'Sewer Network', theme: 'Sewer', size: [56, 48], sewer: true, interiorOnly: true, openEdges: false, times: ['noir', 'night', 'night-ops'],
        districts: { canal: 4.0, industrial: 1.4 },
        text: 'Subterranean brick & concrete sewer complex enclosed by perimeter walls, barred culvert arches, grated catwalks, and vaulted pump chambers.',
        roads(rng, LW, LD) {
            const row = Math.floor(LD / 2), col = rng.pick([2, LW - 3]), cells = [];
            for (let lx = 0; lx < LW; lx++) cells.push([lx, row]);
            for (let ly = 0; ly < LD; ly++) if (ly !== row) cells.push([col, ly]);
            return { cells, exits: [['w', row], ['e', row], ['n', col], ['s', col]], main: row };
        }
    },
    tunnel_pass: {
        name: 'Mountain Tunnel Pass', theme: 'Tunnel', size: [56, 48], tunnel: true, openEdges: true, times: ['noir', 'dusk', 'night-ops', 'overcast', 'night'],
        districts: { hillside: 3.4, industrial: 1.4, commercial: 1.2 },
        text: 'Flat straight highway running from scaffolded valley piers through deep retaining cut-outs into a mountain tunnel.',
        roads(rng, LW, LD) {
            const row = rng.pick([LD - 2, LD - 3]);
            const fromWest = rng.next() < 0.5;
            const col = fromWest ? 1 : LW - 2;
            const cells = [];
            for (let lx = 0; lx < LW; lx++) cells.push([lx, row]);
            for (let ly = 0; ly < LD; ly++) if (ly !== row) cells.push([col, ly]);
            return { cells, exits: [['w', row], ['e', row], ['n', col], ['s', col]], main: row, fromWest };
        }
    },
    prison_complex: {
        name: 'Black-Site Prison', theme: 'Prison', size: [56, 48], prison: true, openEdges: false, times: ['noir', 'night-ops', 'overcast', 'dusk', 'night'],
        districts: { industrial: 3.4, yard: 1.6 },
        text: 'Multi-wing Panopticon penitentiary with enclosed two-storey skybridges, cellblocks, central tower, and Warden wing.',
        roads(rng, LW, LD) {
            const row = Math.floor(LD / 2), col = rng.pick([1, LW - 2]), cells = [];
            for (let lx = 0; lx < LW; lx++) cells.push([lx, row]);
            for (let ly = 0; ly < LD; ly++) if (ly !== row) cells.push([col, ly]);
            return { cells, exits: [['w', row], ['e', row], ['n', col], ['s', col]], main: row };
        }
    },
    skyscraper_rooftop: {
        name: 'Skyscraper Rooftop', theme: 'Highrise', size: [56, 48], rooftop: true, openEdges: true, times: ['dusk', 'noir', 'night-ops', 'overcast', 'dawn'],
        districts: { commercial: 3.4, plaza: 1.6 },
        text: 'High-rise skyscraper roof deck with modern 2-storey glass penthouse, compact helipad, HVAC cover, and sunken service ledge.',
        roads(rng, LW, LD) {
            const row = rng.pick([LD - 2, 1]), col = rng.pick([1, LW - 2]), cells = [];
            for (let lx = 0; lx < LW; lx++) cells.push([lx, row]);
            for (let ly = 0; ly < LD; ly++) if (ly !== row) cells.push([col, ly]);
            return { cells, exits: [['w', row], ['e', row], ['n', col], ['s', col]], main: row };
        }
    }
});
export const PLOT_IDS = Object.freeze(Object.keys(PLOT_FAMILIES));

export function familyForSite(site) {
    const LEGACY = {
        metro_hub: 'metro_line',
        hillside_ridge: 'hillside_avenue',
        sunken_basin: 'canal_district',
        highrise_corridors: 'downtown',
        highrise_plaza: 'downtown',
        arid_compound: 'industrial',
        'prison-block': 'prison_complex',
        'skyscraper-rooftop': 'skyscraper_rooftop'
    };
    if (site?.plot && LEGACY[site.plot]) return LEGACY[site.plot];
    if (site?.plot && PLOT_FAMILIES[site.plot]) return site.plot;
    return {
        Downtown: 'downtown', Industrial: 'industrial', Suburbs: 'suburb', Roadside: 'suburb',
        Waterfront: 'harbor', Alpine: 'winter_outpost', Historic: 'old_quarter', Transit: 'metro_line',
        Metro: 'metro_line', Highrise: 'skyscraper_rooftop', Overpass: 'highway_overpass',
        Desert: 'industrial', Canal: 'canal_district', Hillside: 'hillside_avenue', Highland: 'hillside_avenue', Basin: 'canal_district',
        Sewer: 'sewer_works', Tunnel: 'tunnel_pass', Prison: 'prison_complex'
    }[site?.theme] || 'downtown';
}

function connections(isRoad, exits, lx, ly, LW, LD) {
    const c = {};
    for (const side of SIDES) {
        const [dx, dy] = SIDE_VEC[side], nx = lx + dx, ny = ly + dy;
        if (nx < 0 || ny < 0 || nx >= LW || ny >= LD) c[side] = exits.some(([s, at]) => s === side && at === (side === 'n' || side === 's' ? lx : ly));
        else c[side] = isRoad(nx, ny);
    }
    return c;
}

export function createPlot(family, seed = 1, { size = null } = {}) {
    const F = PLOT_FAMILIES[family];
    if (!F) throw Error(`plot.family: unknown family ${family}`);
    const rng = createRng(hashString(`plot:${family}:${seed}`));
    const [W, D] = size || F.size, LW = W / LOT, LD = D / LOT;
    if (!Number.isInteger(LW) || !Number.isInteger(LD) || W > 64 || D > 64) throw Error('plot.size: whole lots within 64 × 64 required');
    const { cells, exits, main, fromWest: forcedWest } = F.roads(rng, LW, LD);
    const road = new Set(cells.map(([x, y]) => `${x},${y}`)), isRoad = (x, y) => road.has(`${x},${y}`);
    const lots = [];
    for (let ly = 0; ly < LD; ly++) for (let lx = 0; lx < LW; lx++) {
        const r = isRoad(lx, ly);
        lots.push({ lx, ly, x0: lx * LOT, y0: ly * LOT, road: r ? connections(isRoad, exits, lx, ly, LW, LD) : null, void: false, block: -1 });
    }
    const lotAt = (lx, ly) => (lx >= 0 && ly >= 0 && lx < LW && ly < LD ? lots[lx + ly * LW] : null);

    const fromWest = typeof forcedWest === 'boolean' ? forcedWest : rng.next() < 0.5, iy = main * LOT + 3;
    const insertion = { x: fromWest ? 3 : W - 4, y: iy, side: fromWest ? 'w' : 'e' };
    const insLx = fromWest ? 0 : LW - 1, insLy = main;

    let objective = null;
    for (let ly = 0; ly < LD - 1; ly++) for (let lx = 0; lx < LW - 1; lx++) {
        const group = [[lx, ly], [lx + 1, ly], [lx, ly + 1], [lx + 1, ly + 1]];
        if (group.some(([x, y]) => isRoad(x, y))) continue;
        const fronts = SIDES.filter(side => {
            const [dx, dy] = SIDE_VEC[side];
            const edge = group.filter(([x, y]) => !group.some(([a, b]) => a === x + dx && b === y + dy));
            return edge.every(([x, y]) => isRoad(x + dx, y + dy));
        });
        if (!fronts.length) continue;
        const cx = (lx + 1) * LOT, cy = (ly + 1) * LOT, d = Math.hypot(cx - insertion.x, cy - insertion.y) + rng.next() * 4;
        if (!objective || d > objective.d) objective = { lx, ly, fronts, d };
    }
    if (!objective) throw Error(`plot.objective: ${family} seed ${seed} has no 2×2 block fronting a road`);

    const objSet = new Set([
        `${objective.lx},${objective.ly}`,
        `${objective.lx + 1},${objective.ly}`,
        `${objective.lx},${objective.ly + 1}`,
        `${objective.lx + 1},${objective.ly + 1}`
    ]);
    let shape = 'rect';
    if (!F.prison && !F.rooftop && !F.sewer && F.metro !== 'station') {
        const shapePool = F.tunnel ? ['L', 'notch'] : ['L', 'T', 'stepped', 'notch'];
        shape = rng.pick(shapePool);
        const canCut = coords => {
            if (!coords.length) return false;
            const testVoid = new Set(coords.map(([lx, ly]) => `${lx},${ly}`));
            for (const [lx, ly] of coords) {
                const l = lotAt(lx, ly);
                if (!l || l.road || l.void) return false;
                if (objSet.has(`${lx},${ly}`)) return false;
                if (Math.abs(lx - insLx) + Math.abs(ly - insLy) <= 1) return false;
            }
            const active = lots.filter(l => !l.road && !l.void && !testVoid.has(`${l.lx},${l.ly}`));
            if (active.length < 14) return false;
            if (lots.filter(l => !l.void && !testVoid.has(`${l.lx},${l.ly}`)).length < Math.ceil(LW * LD * 0.62)) return false;
            const visited = new Set();
            for (const start of active) {
                const sk = `${start.lx},${start.ly}`;
                if (visited.has(sk)) continue;
                const q = [start];
                visited.add(sk);
                let touchesRoad = false;
                for (let i = 0; i < q.length; i++) {
                    for (const side of SIDES) {
                        const [dx, dy] = SIDE_VEC[side], nb = lotAt(q[i].lx + dx, q[i].ly + dy);
                        if (!nb || nb.void || testVoid.has(`${nb.lx},${nb.ly}`)) continue;
                        if (nb.road) touchesRoad = true;
                        else if (!visited.has(`${nb.lx},${nb.ly}`)) {
                            visited.add(`${nb.lx},${nb.ly}`);
                            q.push(nb);
                        }
                    }
                }
                if (!touchesRoad) return false;
            }
            return true;
        };
        const applyCut = rectOpts => {
            for (const [x0, y0, cw, ch] of rectOpts) {
                const coords = [];
                for (let dy = 0; dy < ch; dy++) for (let dx = 0; dx < cw; dx++) coords.push([x0 + dx, y0 + dy]);
                if (canCut(coords)) {
                    for (const [lx, ly] of coords) lotAt(lx, ly).void = true;
                    return true;
                }
            }
            return false;
        };
        const corners = {
            nw: [[0, 0, 2, 2], [0, 0, 2, 1], [0, 0, 1, 2], [0, 0, 1, 1]],
            ne: [[LW - 2, 0, 2, 2], [LW - 2, 0, 2, 1], [LW - 1, 0, 1, 2], [LW - 1, 0, 1, 1]],
            sw: [[0, LD - 2, 2, 2], [0, LD - 1, 2, 1], [0, LD - 2, 1, 2], [0, LD - 1, 1, 1]],
            se: [[LW - 2, LD - 2, 2, 2], [LW - 2, LD - 1, 2, 1], [LW - 1, LD - 2, 1, 2], [LW - 1, LD - 1, 1, 1]]
        };
        let cutCount = 0;
        if (shape === 'L') {
            const order = rng.shuffle(['nw', 'ne', 'sw', 'se']);
            for (const c of order) if (applyCut(corners[c])) { cutCount++; break; }
        } else if (shape === 'T') {
            const pair = rng.next() < 0.5 ? ['nw', 'ne'] : ['sw', 'se'];
            for (const c of pair) if (applyCut(corners[c])) cutCount++;
        } else if (shape === 'stepped') {
            const pair = rng.next() < 0.5 ? ['nw', 'se'] : ['ne', 'sw'];
            for (const c of pair) if (applyCut(corners[c])) cutCount++;
        } else {
            const order = rng.shuffle(['nw', 'ne', 'sw', 'se']);
            for (const c of order) if (applyCut(corners[c])) { cutCount++; break; }
            for (const c of rng.shuffle(['nw', 'ne', 'sw', 'se'])) {
                if (applyCut(corners[c].slice(-2))) { cutCount++; break; }
            }
        }
        if (cutCount === 0) shape = 'rect';
    }

    const blocks = [];
    for (const lot of lots) {
        if (lot.road || lot.void || lot.block >= 0) continue;
        const id = blocks.length, members = [lot], q = [lot]; lot.block = id;
        for (let i = 0; i < q.length; i++) for (const side of SIDES) {
            const [dx, dy] = SIDE_VEC[side], n = lotAt(q[i].lx + dx, q[i].ly + dy);
            if (n && !n.road && !n.void && n.block < 0) { n.block = id; q.push(n); members.push(n); }
        }
        blocks.push({ id, lots: members.map(l => [l.lx, l.ly]) });
    }

    const front = objective.fronts.includes(OPPOSITE[insertion.side]) ? OPPOSITE[insertion.side] : objective.fronts.includes('s') ? 's' : objective.fronts[0];
    return {
        version: 1, family, theme: F.theme, seed, shape, W, D, LW, LD, datum: 4, height: F.height ?? 18, lots, blocks,
        roadExits: exits.map(([side, at]) => ({ side, at })), insertion,
        objective: { lx: objective.lx, ly: objective.ly, size: [2, 2], front },
        underground: null, corridors: F.corridors || null, overpass: F.overpass || null, metro: F.metro || null,
        openEdges: !!F.openEdges, sewer: !!F.sewer, tunnel: !!F.tunnel, prison: !!F.prison, rooftop: !!F.rooftop,
        mainRow: main, crossCols: exits.filter(([s]) => s === 'n' || s === 's').map(([, at]) => at),
        times: F.times, districts: F.districts
    };
}

export const plotLot = (plot, lx, ly) => (lx >= 0 && ly >= 0 && lx < plot.LW && ly < plot.LD ? plot.lots[lx + ly * plot.LW] : null);
