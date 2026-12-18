import { MAT, materialById } from '../../voxel/Materials.js';

export const PILLAR_MATS = new Set(['stone', 'concrete_wall', 'brick', 'stucco', 'plaster_wall', 'steel_wall']);
export const POST_MAX = 2;
export const PILLAR_REACH = 4;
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
    return { list, report };
}
