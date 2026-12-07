import { MAT, AIR } from '../voxel/Materials.js';
import { createRng, hashString } from '../util/Rng.js';
import { buildEnclosedConnector } from './SectorConnectors.js';

const TOPOLOGIES = [
    {
        id: 'Z_culvert',
        chambers: [
            { id: 'c0', name: 'Entry Cistern', x0: 2, y0: 2, w: 14, d: 13, start: true },
            { id: 'c1', name: 'North Sluice', x0: 20, y0: 2, w: 16, d: 13 },
            { id: 'c2', name: 'West Valve Room', x0: 2, y0: 18, w: 14, d: 13 },
            { id: 'c3', name: 'Central Sump Basin', x0: 20, y0: 18, w: 16, d: 13, canal: true },
            { id: 'c4', name: 'East Filtration Bay', x0: 40, y0: 18, w: 14, d: 13 },
            { id: 'c5', name: 'South Junction', x0: 20, y0: 34, w: 16, d: 12 },
            { id: 'c6', name: 'Outflow Lock', x0: 40, y0: 34, w: 14, d: 12, goal: true }
        ],
        links: [
            [0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [3, 5], [4, 6], [5, 6]
        ]
    },
    {
        id: 'P_annex',
        chambers: [
            { id: 'c0', name: 'Entry Cistern', x0: 2, y0: 2, w: 14, d: 13, start: true },
            { id: 'c1', name: 'North Conduit', x0: 20, y0: 2, w: 16, d: 13 },
            { id: 'c2', name: 'Northeast Vault', x0: 40, y0: 2, w: 14, d: 13 },
            { id: 'c3', name: 'West Settling Tank', x0: 2, y0: 18, w: 14, d: 13 },
            { id: 'c4', name: 'Central Canal Vault', x0: 20, y0: 18, w: 16, d: 13, canal: true },
            { id: 'c5', name: 'East Pump Bay', x0: 40, y0: 18, w: 14, d: 13 },
            { id: 'c6', name: 'South Drain Lock', x0: 2, y0: 34, w: 14, d: 12 },
            { id: 'c7', name: 'Outflow Control', x0: 20, y0: 34, w: 16, d: 12, goal: true }
        ],
        links: [
            [0, 1], [1, 2], [0, 3], [1, 4], [2, 5], [3, 4], [4, 5], [3, 6], [4, 7], [6, 7]
        ]
    },
    {
        id: 'T_manifold',
        chambers: [
            { id: 'c0', name: 'Entry Sump', x0: 2, y0: 34, w: 14, d: 12, start: true },
            { id: 'c1', name: 'West Manifold', x0: 2, y0: 18, w: 14, d: 13 },
            { id: 'c2', name: 'Central Sluice Hub', x0: 20, y0: 18, w: 16, d: 13, canal: true },
            { id: 'c3', name: 'East Valve Chamber', x0: 40, y0: 18, w: 14, d: 13 },
            { id: 'c4', name: 'South Vault', x0: 20, y0: 34, w: 16, d: 12 },
            { id: 'c5', name: 'East Outfall', x0: 40, y0: 34, w: 14, d: 12 },
            { id: 'c6', name: 'North Reservoir', x0: 20, y0: 2, w: 16, d: 13, goal: true }
        ],
        links: [
            [0, 1], [0, 4], [1, 2], [2, 3], [2, 4, -4], [3, 5], [4, 5], [2, 6, -4], [2, 6, 4]
        ]
    },
    {
        id: 'H_ring',
        chambers: [
            { id: 'c0', name: 'Entry Cistern', x0: 2, y0: 2, w: 14, d: 13, start: true },
            { id: 'c1', name: 'North Sluice', x0: 20, y0: 2, w: 16, d: 13, canal: true },
            { id: 'c2', name: 'North Valve Vault', x0: 40, y0: 2, w: 14, d: 13 },
            { id: 'c3', name: 'West Drain Shaft', x0: 2, y0: 18, w: 14, d: 13 },
            { id: 'c4', name: 'East Pump Shaft', x0: 40, y0: 18, w: 14, d: 13 },
            { id: 'c5', name: 'West Retention Bay', x0: 2, y0: 34, w: 14, d: 12 },
            { id: 'c6', name: 'South Sluice', x0: 20, y0: 34, w: 16, d: 12, canal: true },
            { id: 'c7', name: 'Outflow Lock', x0: 40, y0: 34, w: 14, d: 12, goal: true }
        ],
        links: [
            [0, 1], [1, 2], [0, 3], [2, 4], [3, 5], [5, 6], [6, 7], [4, 7]
        ]
    }
];

function canalSpecFor(c) {
    if (!c.canal) return null;
    const cx0 = c.x0 + Math.floor(c.w / 2) - 2;
    const cy0 = c.y0 + 2;
    const cy1 = c.y0 + c.d - 3;
    const bridgeY0 = Math.floor((cy0 + cy1) / 2) - 1;
    const bridgeY1 = bridgeY0 + 2;
    return { cx0, cy0, cy1, bridgeY0, bridgeY1 };
}

function connectorGeometry(a, b, shift = 0) {
    const xGapA = b.x0 - (a.x0 + a.w);
    const xGapB = a.x0 - (b.x0 + b.w);
    const yGapA = b.y0 - (a.y0 + a.d);
    const yGapB = a.y0 - (b.y0 + b.d);

    let axis = null, lo = 0, hi = -1, span = null, facades = null;
    if (xGapA >= 2 && xGapA <= 14) {
        axis = 'x';
        lo = Math.max(a.y0 + 1, b.y0 + 1);
        hi = Math.min(a.y0 + a.d - 2, b.y0 + b.d - 2);
        span = [a.x0 + a.w, b.x0 - 1];
        facades = [[a.x0 + a.w - 1, a.x0 + a.w - 2], [b.x0, b.x0 + 1]];
    } else if (xGapB >= 2 && xGapB <= 14) {
        axis = 'x';
        lo = Math.max(a.y0 + 1, b.y0 + 1);
        hi = Math.min(a.y0 + a.d - 2, b.y0 + b.d - 2);
        span = [b.x0 + b.w, a.x0 - 1];
        facades = [[b.x0 + b.w - 1, b.x0 + b.w - 2], [a.x0, a.x0 + 1]];
    } else if (yGapA >= 2 && yGapA <= 14) {
        axis = 'y';
        lo = Math.max(a.x0 + 1, b.x0 + 1);
        hi = Math.min(a.x0 + a.w - 2, b.x0 + b.w - 2);
        span = [a.y0 + a.d, b.y0 - 1];
        facades = [[a.y0 + a.d - 1, a.y0 + a.d - 2], [b.y0, b.y0 + 1]];
    } else if (yGapB >= 2 && yGapB <= 14) {
        axis = 'y';
        lo = Math.max(a.x0 + 1, b.x0 + 1);
        hi = Math.min(a.x0 + a.w - 2, b.x0 + b.w - 2);
        span = [b.y0 + b.d, a.y0 - 1];
        facades = [[b.y0 + b.d - 1, b.y0 + b.d - 2], [a.x0, a.x0 + 1]];
    }
    if (!axis || hi - lo + 1 < 4) return null;
    if (axis === 'y') {
        const blockCanal = [a, b].find(c => c.canalSpec);
        if (blockCanal && shift === 0) {
            const leftOk = blockCanal.canalSpec.cx0 - 1 - 2 >= lo + 1;
            const rightOk = blockCanal.canalSpec.cx0 + 5 <= hi - 2;
            if (leftOk) shift = -4;
            else if (rightOk) shift = 4;
        }
    }
    const mid = Math.floor((lo + hi - 1) / 2) + shift;
    const center = Math.max(lo + 1, Math.min(hi - 2, mid));
    return { axis, span, facades, center, offsets: [-1, 0, 1, 2], walkOffsets: [0, 1] };
}

export function planSewerComplex(plot, seed = 1) {
    const W = plot.W || 56, D = plot.D || 48, G = plot.datum ?? 4;
    const rng = createRng(hashString(`sewer_works:${seed}`));
    const topo = TOPOLOGIES[(seed + rng.int(0, TOPOLOGIES.length - 1)) % TOPOLOGIES.length];
    const mirrorX = rng.next() < 0.5;
    const mirrorY = rng.next() < 0.5;
    const rectT = (x0, y0, w, d) => ({
        x0: mirrorX ? W - (x0 + w) : x0,
        y0: mirrorY ? D - (y0 + d) : y0,
        w,
        d
    });

    const chambers = topo.chambers.map(c => {
        const placed = { ...c, ...rectT(c.x0, c.y0, c.w, c.d) };
        placed.canalSpec = canalSpecFor(placed);
        return placed;
    });
    const connectors = [];
    for (let i = 0; i < topo.links.length; i++) {
        const [ai, bi, rawShift = 0] = topo.links[i];
        const a = chambers[ai], b = chambers[bi];
        const sVal = mirrorX && rawShift !== 0 ? -rawShift : rawShift;
        const geo = connectorGeometry(a, b, sVal);
        if (geo) connectors.push({ id: `culvert-${i}-${a.id}-${b.id}`, aId: a.id, bId: b.id, ...geo });
    }

    const walkSet = new Set();
    const markWalk = (x, y) => { if (x >= 1 && y >= 1 && x < W - 1 && y < D - 1) walkSet.add(`${x},${y}`); };
    for (const c of chambers) {
        const cs = c.canalSpec;
        for (let y = c.y0 + 1; y <= c.y0 + c.d - 2; y++) {
            for (let x = c.x0 + 1; x <= c.x0 + c.w - 2; x++) {
                if (cs && x >= cs.cx0 && x <= cs.cx0 + 3 && y >= cs.cy0 && y <= cs.cy1) {
                    const onBridge = y >= cs.bridgeY0 && y <= cs.bridgeY1;
                    if (!onBridge) continue;
                }
                markWalk(x, y);
            }
        }
    }
    for (const cn of connectors) {
        const at = (t, w) => (cn.axis === 'y' ? [cn.center + w, t] : [t, cn.center + w]);
        for (let t = cn.span[0] - 2; t <= cn.span[1] + 2; t++) {
            for (const w of cn.walkOffsets) {
                const [x, y] = at(t, w);
                markWalk(x, y);
            }
        }
    }

    const startCh = chambers.find(c => c.start) || chambers[0];
    const goalCh = chambers.find(c => c.goal) || chambers.at(-1);
    const insertion = {
        x: startCh.x0 + 3,
        y: startCh.y0 + Math.floor(startCh.d / 2),
        side: mirrorX ? 'e' : 'w'
    };
    const goal = {
        x: goalCh.x0 + Math.floor(goalCh.w / 2),
        y: goalCh.y0 + Math.floor(goalCh.d / 2)
    };

    return {
        kind: 'sewer_works',
        topology: topo.id,
        seed,
        W,
        D,
        datum: G,
        mirrorX,
        mirrorY,
        chambers,
        connectors,
        insertion,
        goal,
        passable: (x, y) => walkSet.has(`${x},${y}`)
    };
}

export function compileSewerComplex(m, sewer, layout, design) {
    if (!sewer) return null;
    const s = m.store;
    const W = layout.width, D = layout.depth, G = m.G;
    const roofZ = Math.min(s.height - 2, G + 3);
    const ditchZ = Math.max(1, G - 3);

    m.buildings.length = 0;
    m.ctx.rooms.length = 0;
    m.ctx.decor.length = 0;
    for (const k of Object.keys(m.ctx.hints)) delete m.ctx.hints[k];
    m.keep.clear();

    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) s.squareCorners.add(`${x},${y}`);
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        for (let z = 0; z < s.height; z++) s.set(x, y, z, AIR);
    }

    const routeKeep = new Set();
    for (const [x, y] of layout.lineOfPlay?.main || []) routeKeep.add(`${x},${y}`);
    for (const f of layout.lineOfPlay?.flanks || []) for (const [x, y] of f.path || []) routeKeep.add(`${x},${y}`);

    const dzMap = new Array(W * D).fill(0);
    const tunnels = [];
    const ladders = [];

    for (const c of sewer.chambers) {
        const x1 = c.x0 + c.w - 1, y1 = c.y0 + c.d - 1;
        for (let y = c.y0; y <= y1; y++) for (let x = c.x0; x <= x1; x++) {
            const onWall = x === c.x0 || x === x1 || y === c.y0 || y === y1;
            const cornerOrRib = (x === c.x0 || x === x1) ? (y - c.y0) % 4 === 0 : (x - c.x0) % 4 === 0;
            s.set(x, y, 0, MAT.bedrock);
            for (let z = 1; z < G; z++) s.set(x, y, z, MAT.concrete);
            s.set(x, y, G, MAT.stone_floor);
            if (onWall) {
                const wMat = cornerOrRib ? MAT.concrete_wall : MAT.brick;
                for (let z = G + 1; z < roofZ; z++) s.set(x, y, z, wMat);
            }
            s.set(x, y, roofZ, MAT.concrete);
            m.reserve(x, y, x, y);
        }

        if (c.canalSpec) {
            const { cx0, cy0, cy1, bridgeY0, bridgeY1 } = c.canalSpec;
            for (let y = cy0; y <= cy1; y++) {
                for (let dx = 0; dx < 4; dx++) {
                    const x = cx0 + dx;
                    const isQuay = dx === 0 || dx === 3;
                    const onBridge = y >= bridgeY0 && y <= bridgeY1;
                    for (let z = ditchZ + 1; z < G; z++) s.set(x, y, z, AIR);
                    s.set(x, y, ditchZ, isQuay ? MAT.stone_floor : MAT.water);
                    if (onBridge) {
                        s.set(x, y, G, dx === 1 || dx === 2 ? MAT.grate : MAT.stone_floor);
                        dzMap[x + y * W] = 0;
                    } else {
                        s.set(x, y, G, AIR);
                        dzMap[x + y * W] = ditchZ - G;
                    }
                }
            }
            for (const [lx, ly, bx] of [[cx0, cy0, cx0 - 1], [cx0 + 3, cy1, cx0 + 4]]) {
                for (let z = ditchZ + 1; z <= G; z++) {
                    s.set(lx, ly, z, MAT.ladder);
                    ladders.push({ x: lx, y: ly, z });
                }
                s.set(bx, ly, G, MAT.stone_floor);
                dzMap[bx + ly * W] = 0;
            }
            for (let y = cy0 + 1; y < cy1; y++) {
                if (y >= bridgeY0 && y <= bridgeY1) continue;
                for (const rx of [cx0 - 1, cx0 + 4]) {
                    if (routeKeep.has(`${rx},${y}`)) continue;
                    if (s.get(rx, y, G + 1) === AIR) {
                        s.set(rx, y, G + 1, MAT.railing);
                        m.ctx.hints[`${rx},${y},${G + 1}`] = { railType: 'industrial' };
                    }
                }
            }
            s.set(cx0 + 1, cy0 - 1, ditchZ + 2, MAT.lantern);
            s.set(cx0 + 2, cy1 + 1, ditchZ + 2, MAT.lantern);
        }

        const scX = c.x0 + Math.floor(c.w / 2);
        const scY = c.y0 + Math.floor(c.d / 2);
        if (s.isSolid(scX, c.y0, G + 2)) m.decorAt('wall_sconce', scX, c.y0 + 0.55, { z: G + 2, yaw: 0, free: true });
        if (s.isSolid(scX, y1, G + 2)) m.decorAt('wall_sconce', scX, y1 - 0.55, { z: G + 2, yaw: Math.PI, free: true });
        if (s.isSolid(c.x0, scY, G + 2)) m.decorAt('wall_sconce', c.x0 + 0.55, scY, { z: G + 2, yaw: Math.PI / 2, free: true });
        if (s.isSolid(x1, scY, G + 2)) m.decorAt('wall_sconce', x1 - 0.55, scY, { z: G + 2, yaw: -Math.PI / 2, free: true });

        tunnels.push({ x0: c.x0, y0: c.y0, w: c.w, d: c.d, floorZ: G, roofZ });
    }

    const culvertBridges = [];
    for (const cn of sewer.connectors) {
        const res = buildEnclosedConnector(m, {
            id: cn.id,
            from: cn.aId,
            to: cn.bId,
            axis: cn.axis,
            span: cn.span,
            offsets: cn.offsets,
            walkOffsets: cn.walkOffsets,
            center: cn.center,
            z: G,
            wallMat: MAT.brick,
            floorMat: MAT.stone_floor,
            roofMat: MAT.concrete,
            sideWindowMat: MAT.chainlink,
            doorwayKind: 'arch',
            facades: cn.facades,
            storey: 0,
            registerRoom: false,
            groundFoundation: true
        });
        if (res) {
            tunnels.push({ x0: res.x0, y0: res.y0, w: res.w, d: res.d, floorZ: G, roofZ });
            culvertBridges.push(res);
        }
    }

    const canCover = (x, y, insPos) => {
        if (x <= 2 || y <= 2 || x >= W - 3 || y >= D - 3) return false;
        if (Math.hypot(x - insPos.x, y - insPos.y) < 3.5) return false;
        if (dzMap[x + y * W] !== 0) return false;
        if (!s.isSolid(x, y, G) || s.get(x, y, G) !== MAT.stone_floor) return false;
        if (s.isSolid(x, y, G + 1) || s.isSolid(x, y, G + 2)) return false;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            if (routeKeep.has(`${x + dx},${y + dy}`)) return false;
            if (!s.isSolid(x + dx, y + dy, G)) return false;
        }
        return true;
    };

    let cIdx = 0;
    for (const c of sewer.chambers) {
        const cx = c.x0 + Math.floor(c.w / 2);
        const cy = c.y0 + Math.floor(c.d / 2);
        const spots = c.canalSpec
            ? [[c.x0 + 2, c.y0 + 3], [c.x0 + 2, c.y0 + c.d - 4], [c.x0 + c.w - 4, c.y0 + 3], [c.x0 + c.w - 4, c.y0 + c.d - 4]]
            : [[cx - 3, cy - 2], [cx + 2, cy - 2], [cx - 3, cy + 2], [cx + 2, cy + 2], [cx, cy]];
        for (const [sx, sy] of spots) {
            if (!canCover(sx, sy, sewer.insertion)) continue;
            const kind = cIdx++ % 4;
            if (kind === 0) {
                s.set(sx, sy, G + 1, MAT.brick);
                if (canCover(sx + 1, sy, sewer.insertion)) s.set(sx + 1, sy, G + 1, MAT.brick);
            } else if (kind === 1) {
                s.set(sx, sy, G + 1, MAT.crate);
                if (canCover(sx + 1, sy, sewer.insertion)) s.set(sx + 1, sy, G + 1, MAT.crate);
            } else if (kind === 2) {
                s.set(sx, sy, G + 1, MAT.pump);
                if (canCover(sx + 1, sy, sewer.insertion)) s.set(sx + 1, sy, G + 1, MAT.brick);
            } else {
                s.set(sx, sy, G + 1, MAT.concrete_wall);
                if (canCover(sx + 1, sy, sewer.insertion)) s.set(sx + 1, sy, G + 1, MAT.crate);
            }
        }
    }

    const startCh = sewer.chambers.find(c => c.start) || sewer.chambers[0];
    const player = [];
    for (let y = startCh.y0 + 2; y <= startCh.y0 + startCh.d - 3 && player.length < 6; y++) {
        for (let x = startCh.x0 + 2; x <= startCh.x0 + startCh.w - 3 && player.length < 6; x++) {
            if (dzMap[x + y * W] === 0 && s.isSolid(x, y, G) && !s.isSolid(x, y, G + 1)) {
                player.push({ x, y, z: G });
            }
        }
    }
    while (player.length < 6) {
        const base = player[0] || { x: sewer.insertion.x, y: sewer.insertion.y, z: G };
        player.push({ ...base });
    }

    const anchorPool = [];
    const sortedCh = sewer.chambers
        .filter(c => c !== startCh)
        .sort((a, b) => {
            const da = Math.hypot(a.x0 + a.w / 2 - sewer.insertion.x, a.y0 + a.d / 2 - sewer.insertion.y);
            const db = Math.hypot(b.x0 + b.w / 2 - sewer.insertion.x, b.y0 + b.d / 2 - sewer.insertion.y);
            return db - da;
        });
    for (const ch of sortedCh) {
        for (let y = ch.y0 + 2; y <= ch.y0 + ch.d - 3; y += 2) {
            for (let x = ch.x0 + 2; x <= ch.x0 + ch.w - 3; x += 2) {
                if (dzMap[x + y * W] !== 0 || !s.isSolid(x, y, G) || s.isSolid(x, y, G + 1)) continue;
                if (player.every(p => Math.hypot(p.x - x, p.y - y) >= 14)) {
                    anchorPool.push({ x, y, z: G });
                }
            }
        }
    }
    const enemy = [];
    const encounters = design?.encounters || [];
    let ai = 0;
    for (const e of encounters) for (const type of e.types) {
        const at = anchorPool[ai % Math.max(1, anchorPool.length)] || { x: sewer.goal.x, y: sewer.goal.y, z: G };
        ai += 2;
        enemy.push({ type, group: e.group, at: { ...at } });
    }
    if (!enemy.length) {
        const fallback = anchorPool.length ? anchorPool : [{ x: sewer.goal.x, y: sewer.goal.y, z: G }];
        ['officer', 'warden_foe', 'cultist', 'breacher', 'cultist'].forEach((type, idx) => {
            enemy.push({ type, group: idx < 3 ? 0 : 1, at: { ...fallback[(idx * 2) % fallback.length] } });
        });
    }

    const goalCh = sewer.chambers.find(c => c.goal) || sortedCh[0] || sewer.chambers.at(-1);
    const objectiveZone = {
        x0: goalCh.x0 + 2,
        y0: goalCh.y0 + 2,
        x1: goalCh.x0 + goalCh.w - 3,
        y1: goalCh.y0 + goalCh.d - 3,
        z: G,
        dz: 0
    };

    return {
        spawns: { player, enemy },
        objectiveZone,
        tunnels,
        dz: dzMap,
        bridges: [],
        culvertBridges,
        cutLevels: [G - 3, G, roofZ, Infinity],
        floorNames: { [G - 3]: 'Channel', [G]: 'Chambers', [roofZ]: 'Vault Roof' },
        defaultCut: roofZ,
        ladders
    };
}
