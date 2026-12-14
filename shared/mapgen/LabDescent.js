import { MAT, AIR } from '../voxel/Materials.js';
import { createRng, hashString } from '../util/Rng.js';

export const LAB_LEVELS = Object.freeze({ roof: 13, hall: 10, labs: [7, 4, 1] });

export function planLabDescent(plot, seed = 1) {
    const W = plot.W || 48, D = plot.D || 40;
    const rng = createRng(hashString(`lab_descent:${seed}`));
    const mirrorX = rng.next() < 0.5, mirrorY = rng.next() < 0.5;
    const cx = Math.floor(W / 2), cy = Math.floor(D / 2);
    const fx = x => (mirrorX ? W - 1 - x : x), fy = y => (mirrorY ? D - 1 - y : y);
    const foot = { x0: 3, y0: 2, x1: W - 4, y1: D - 3 };
    const roofStair = { x: fx(cx + 8), y: fy(cy - 8), dir: mirrorY ? -1 : 1 };
    const hatch = { x: cx - 1, y: cy + (mirrorY ? 6 : -6) };
    const stairAngles = rng.pick([[0, Math.PI], [Math.PI / 2, -Math.PI / 2], [Math.PI, 0]]);
    const insertion = { x: fx(foot.x1 - 4), y: fy(foot.y1 - 3), side: mirrorX ? 'w' : 'e', z: LAB_LEVELS.roof };
    const goal = { x: cx, y: cy };
    const inFoot = (x, y) => x > foot.x0 && y > foot.y0 && x < foot.x1 && y < foot.y1;
    return { kind: 'lab_descent', seed, W, D, mirrorX, mirrorY, cx, cy, foot, roofStair, hatch, stairAngles, insertion, goal,
        chambers: [], connectors: [], passable: (x, y) => inFoot(x, y) };
}

const radius = (x, y, cx, cy) => Math.hypot(x + 0.5 - (cx + 0.5), y + 0.5 - (cy + 0.5));

function stairRun(s, cells, zLo) {
    cells.forEach(([x, y], i) => { for (let z = zLo + 1; z <= zLo + 1 + i; z++) s.set(x, y, z, MAT.stairs_stone); });
    const before = [2 * cells[0][0] - cells[1][0], 2 * cells[0][1] - cells[1][1]];
    for (const [x, y] of [before, ...cells.slice(0, 2)]) for (let z = zLo + 3; z <= zLo + 5; z++) if (s.get(x, y, z) !== MAT.stairs_stone) s.set(x, y, z, AIR);
    return before;
}

export function compileLabDescent(m, lab, layout, design) {
    const s = m.store, W = lab.W, D = lab.D, { cx, cy, foot } = lab, L = LAB_LEVELS;
    m.buildings.length = 0; m.ctx.rooms.length = 0; m.ctx.decor.length = 0;
    for (const k of Object.keys(m.ctx.hints)) delete m.ctx.hints[k];
    m.keep.clear();
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) { s.squareCorners.add(`${x},${y}`); for (let z = 0; z < s.height; z++) s.set(x, y, z, AIR); }

    const inFoot = (x, y) => x >= foot.x0 && y >= foot.y0 && x <= foot.x1 && y <= foot.y1;
    const onEdge = (x, y) => x === foot.x0 || y === foot.y0 || x === foot.x1 || y === foot.y1;
    const SHAFT = 3.6, LIP = 4.6, RING = 7.6, ROOMWALL = 8.6;

    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
        s.set(x, y, 0, MAT.bedrock);
        if (!inFoot(x, y)) { for (let z = 1; z <= L.hall; z++) s.set(x, y, z, MAT.concrete); continue; }
        const r = radius(x, y, cx, cy);
        L.labs.forEach((z, li) => {
            const bottom = li === L.labs.length - 1;
            const shaft = r < SHAFT && !bottom, lip = r >= SHAFT && r < LIP && !bottom;
            s.set(x, y, z, shaft ? AIR : (r < RING ? MAT.grate : MAT.tile_dark ?? MAT.concrete));
            if (lip) s.set(x, y, z + 1, MAT.railing), (m.ctx.hints[`${x},${y},${z + 1}`] = { railType: 'transit' });
            const wall = onEdge(x, y) || (r >= RING + 0.4 && r < ROOMWALL + 0.4);
            if (wall && !onEdge(x, y)) s.squareCorners.delete(`${x},${y}`);
            if (wall && !lip) for (let h = 1; h <= 2; h++) s.set(x, y, z + h, onEdge(x, y) ? MAT.concrete_wall : MAT.glass);
            if (!onEdge(x, y) && r >= ROOMWALL + 0.4 && (x === cx || y === cy)) for (let h = 1; h <= 2; h++) s.set(x, y, z + h, MAT.concrete_wall);
        });
        s.set(x, y, L.hall, MAT.tile_dark ?? MAT.concrete);
        for (let z = L.labs[0] + 3; z < L.hall; z++) s.set(x, y, z, MAT.concrete);
        if (onEdge(x, y)) { for (let z = L.hall + 1; z < L.roof; z++) s.set(x, y, z, MAT.brick); s.set(x, y, L.roof + 1, MAT.brick); }
        s.set(x, y, L.roof, MAT.concrete);
    }
    for (const z of L.labs) for (const side of [-1, 1]) {
        for (const distance of [11, 12]) {
            for (const [x, y] of [[cx + side * distance, cy], [cx, cy + side * distance]]) {
                for (let h = 1; h <= 2; h++) s.set(x, y, z + h, AIR);
            }
        }
    }
    for (const z of L.labs) for (const a of [Math.PI / 4, 3 * Math.PI / 4, 5 * Math.PI / 4, 7 * Math.PI / 4]) {
        for (let t = RING; t <= ROOMWALL + 0.8; t += 0.5) for (const off of [-0.5, 0.5]) {
            const x = Math.round(cx + Math.cos(a) * t - Math.sin(a) * off), y = Math.round(cy + Math.sin(a) * t + Math.cos(a) * off);
            for (let h = 1; h <= 2; h++) if (s.get(x, y, z + h) === MAT.glass) s.set(x, y, z + h, AIR);
        }
    }
    const runAt = (angle, zLo) => {
        const rx = Math.round(cx + Math.cos(angle) * 6), ry = Math.round(cy + Math.sin(angle) * 6);
        const tx = Math.round(-Math.sin(angle)), ty = Math.round(Math.cos(angle));
        const cells = [0, 1, 2].map(i => [rx + tx * (i - 1), ry + ty * (i - 1)]);
        stairRun(s, cells, zLo);
        return cells;
    };
    const stairs = [runAt(lab.stairAngles[0], L.labs[1]), runAt(lab.stairAngles[1], L.labs[2])];
    const rs = lab.roofStair, rsCells = [0, 1, 2].map(i => [rs.x, rs.y + rs.dir * i]);
    stairRun(s, rsCells, L.hall);
    for (const [x, y] of rsCells) { s.set(x + 1, y, L.roof + 1, MAT.brick); s.set(x - 1, y, L.roof + 1, MAT.brick); }
    const hx = lab.hatch.x, hy = lab.hatch.y, outerY = hy + (lab.mirrorY ? 1 : -1);
    const hatch = [[hx, hy], [hx + 1, hy], [hx, outerY], [hx + 1, outerY]];
    for (const [x, y] of hatch) for (let z = L.labs[0] + 1; z <= L.hall; z++) s.set(x, y, z, AIR);
    for (const [x, y] of [[hx - 1, hy], [hx + 2, outerY]]) s.set(x, y, L.hall + 1, MAT.rubble);
    const floors = new Set([MAT.tile_dark, MAT.grate, MAT.concrete]);
    const station = (cells, z, key, height = 1) => {
        for (const [x, y] of cells) {
            if (!inFoot(x, y) || onEdge(x, y) || !floors.has(s.get(x, y, z))) return;
            for (let h = 1; h <= height; h++) if (s.get(x, y, z + h) !== AIR) return;
        }
        for (const [x, y] of cells) for (let h = 1; h <= height; h++) s.set(x, y, z + h, MAT[key]);
    };
    for (const x of [cx - 5, cx, cx + 5]) for (const y of [foot.y0 + 3, foot.y1 - 3]) {
        station([[x, y], [x + 1, y]], L.roof, 'appliance', 2);
    }
    for (const side of [-1, 1]) {
        for (const y of [cy - 4, cy + 4]) {
            const x = cx + side * 10;
            station([[x, y], [x + side, y], [x + side * 2, y]], L.hall, 'desk');
        }
        for (const end of [-1, 1]) {
            const x = cx + side * 12, y = cy + end * 6;
            for (const [i, z] of L.labs.entries()) {
                station([[x, y], [x, y + end]], z, i === 1 ? 'cabinet' : 'desk');
                station([[x + side * 3, y]], z, i === 0 ? 'cabinet' : 'appliance', 2);
                const wy = end < 0 ? foot.y0 + 1 : foot.y1 - 1;
                m.decorAt('wall_sconce', x, wy, { z: z + 2, yaw: end < 0 ? 0 : Math.PI, mounted: true });
            }
            station([[cx + side * 2, cy + end * 2]], L.labs.at(-1), 'appliance', 2);
        }
    }

    const player = [];
    for (let i = 0; i < 6; i++) player.push({ x: lab.insertion.x + (lab.mirrorX ? 1 : -1) * (i % 3), y: lab.insertion.y + (lab.mirrorY ? 1 : -1) * Math.floor(i / 3), z: L.roof });
    const pool = [];
    for (const z of [L.hall, ...L.labs]) for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + 0.3, t = z === L.hall ? 12 : ROOMWALL + 3, x = Math.round(cx + Math.cos(a) * t), y = Math.round(cy + Math.sin(a) * t);
        if (inFoot(x, y) && s.isSolid(x, y, z) && !s.isSolid(x, y, z + 1) && !s.isSolid(x, y, z + 2)) pool.push({ x, y, z });
    }
    const enemy = [];
    let ai = 3;
    for (const e of design?.encounters || []) for (const type of e.types) { enemy.push({ type, group: e.group, at: { ...pool[ai % Math.max(1, pool.length)] } }); ai += 3; }
    if (!enemy.length) ['officer', 'breacher', 'cultist', 'cultist'].forEach((type, i) => enemy.push({ type, group: i >> 1, at: { ...pool[(i * 5 + 3) % pool.length] } }));

    const bottom = L.labs.at(-1);
    return {
        spawns: { player, enemy },
        objectiveZone: { x0: cx - 3, y0: cy - 3, x1: cx + 3, y1: cy + 3, z: bottom, dz: 0 },
        tunnels: [], dz: new Array(W * D).fill(0), bridges: [], culvertBridges: [], ladders: [],
        cutLevels: [bottom, L.labs[1], L.labs[0], L.hall, L.roof, Infinity],
        floorNames: { [bottom]: 'Lab L3 · Core', [L.labs[1]]: 'Lab L2 · Sample storage', [L.labs[0]]: 'Lab L1 · Analysis', [L.hall]: 'Reception hall', [L.roof]: 'Roof' },
        defaultCut: Infinity,
        lab: { hatch, stairs, roofStair: rsCells, oneWay: { from: L.hall, to: L.labs[0] } }
    };
}
