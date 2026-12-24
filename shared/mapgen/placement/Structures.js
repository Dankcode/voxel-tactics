import { MAT, materialById } from '../../voxel/Materials.js';

export const PILLAR_MATS = new Set(['stone', 'concrete_wall', 'brick', 'stucco', 'plaster_wall', 'steel_wall']);
export const POST_MAX = 2;
export const PILLAR_REACH = 4;
export const STAIR_MATS = new Set(['stairs_stone', 'stairs_wood', 'steel_stair']);
const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function freeAt(store, x, y, z, own) {
    const key = (cx, cy) => store.inBounds(cx, cy, z) ? materialById(store.get(cx, cy, z)).key : null;
    if (key(x, y) !== own) return false;
    const mates = D4.filter(([dx, dy]) => store.get(x + dx, y + dy, z) !== 0);
    if (mates.length > 1) return false;
    if (mates.length === 1) {
        const [dx, dy] = mates[0];
        if (key(x + dx, y + dy) !== own) return false;
        if (D4.some(([ex, ey]) => (ex !== -dx || ey !== -dy) && store.get(x + dx + ex, y + dy + ey, z) !== 0)) return false;
    }
    return true;
}

export function findPillars(store) {
    const out = [];
    for (let y = 0; y < store.depth; y++) for (let x = 0; x < store.width; x++) {
        let z = 1;
        while (z < store.height) {
            const own = materialById(store.get(x, y, z)).key;
            if (!PILLAR_MATS.has(own) || !freeAt(store, x, y, z, own)) { z++; continue; }
            let top = z;
            while (top + 1 < store.height && freeAt(store, x, y, top + 1, own)) top++;
            out.push({ x, y, z0: z, z1: top, material: own });
            z = top + 1;
        }
    }
    return out;
}

function topSupport(store, p) {
    if (store.isSolid(p.x, p.y, p.z1 + 1)) return 'above';
    const mate = D4.find(([dx, dy]) => store.isSolid(p.x + dx, p.y + dy, p.z1) && materialById(store.get(p.x + dx, p.y + dy, p.z1)).key !== p.material);
    return mate ? 'side' : null;
}

export function settleStructures(m, { tags = null, origins = null } = {}) {
    const store = m.store, report = { pillars: 0, posts: 0, extended: 0, removed: 0, byTag: {} };
    const list = [];
    const tagOf = (p, supported) => tags?.get(`${p.x},${p.y}`) ?? origins?.get(`${p.x},${p.y},${p.z0}`) ?? (supported ? 'pillar' : 'post');
    for (const p of findPillars(store)) {
        const height = p.z1 - p.z0 + 1;
        let support = topSupport(store, p);
        const tag = tagOf(p, support === 'above' || height > POST_MAX);
        if (height <= POST_MAX && support !== 'above') {
            report.posts++;
            if (tag !== 'post') list.push({ kind: 'post', tag, ...p, support: 'ground' });
            continue;
        }
        if (!support) {
            let reach = 0;
            for (let k = 1; k <= PILLAR_REACH; k++) if (store.isSolid(p.x, p.y, p.z1 + 1 + k)) { reach = k; break; }
            if (reach) {
                for (let z = p.z1 + 1; z <= p.z1 + reach; z++) store.set(p.x, p.y, z, MAT[p.material]);
                p.z1 += reach; support = 'extended'; report.extended++;
            }
        }
        if (!support) {
            for (let z = p.z0; z <= p.z1; z++) if (materialById(store.get(p.x, p.y, z)).key === p.material) store.set(p.x, p.y, z, 0);
            report.removed++;
            const t = report.byTag[tag] ||= { kept: 0, removed: 0 }; t.removed++;
            continue;
        }
        list.push({ kind: 'pillar', tag, ...p, support });
        report.pillars++;
        const t = report.byTag[tag] ||= { kept: 0, removed: 0 }; t.kept++;
    }
    const flights = findFlights(store);
    report.stairs = flights.length; report.stairsOpen = 0;
    for (const f of flights) {
        const [bx, by] = f.cells[0], tag = f.cells.map(([x, y]) => tags?.get(`${x},${y}`)).find(Boolean)
            ?? (f.material === 'steel_stair' ? 'steel-stair' : f.cells.some(([x, y, z]) => store.roomAt?.(x, y, z + 1) >= 0) ? 'interior-stair' : 'exterior-stair');
        if (!f.connected) report.stairsOpen++;
        const t = report.byTag[tag] ||= { kept: 0, removed: 0 }; t.kept++;
        list.push({ kind: 'stair', tag, x: bx, y: by, z0: f.z0, z1: f.z1, material: f.material, cells: f.cells, support: f.connected ? 'both-ends' : 'open' });
    }
    return { list, report };
}

export function findFlights(store) {
    const key = (x, y, z) => `${x},${y},${z}`, isStair = (x, y, z) => store.inBounds(x, y, z) && STAIR_MATS.has(materialById(store.get(x, y, z)).key);
    const treads = new Map();
    for (let z = 1; z < store.height - 1; z++) for (let y = 0; y < store.depth; y++) for (let x = 0; x < store.width; x++) if (isStair(x, y, z) && !isStair(x, y, z + 1)) treads.set(key(x, y, z), [x, y, z]);
    const stand = (x, y, z) => store.inBounds(x, y, z) && store.surfaces(x, y).some(q => q.z === z && q.headroom >= 2 && !isStair(x, y, z));
    const seen = new Set(), flights = [];
    for (const [k0, c0] of treads) {
        if (seen.has(k0)) continue;
        const cells = [], queue = [c0]; seen.add(k0);
        while (queue.length) {
            const [x, y, z] = queue.pop(); cells.push([x, y, z]);
            for (const [dx, dy] of D4) for (const dz of [-1, 0, 1]) {
                const k = key(x + dx, y + dy, z + dz);
                if (treads.has(k) && !seen.has(k)) { seen.add(k); queue.push(treads.get(k)); }
            }
        }
        cells.sort((a, b) => a[2] - b[2] || a[0] - b[0] || a[1] - b[1]);
        const z0 = cells[0][2], z1 = cells.at(-1)[2];
        const low = cells.filter(c => c[2] === z0), high = cells.filter(c => c[2] === z1);
        const bottom = low.some(([x, y, z]) => D4.some(([dx, dy]) => stand(x + dx, y + dy, z - 1) || stand(x + dx, y + dy, z)));
        const top = high.some(([x, y, z]) => D4.some(([dx, dy]) => stand(x + dx, y + dy, z) || stand(x + dx, y + dy, z + 1)));
        flights.push({ cells, z0, z1, material: materialById(store.get(...cells[0])).key, connected: bottom && top });
    }
    return flights;
}
