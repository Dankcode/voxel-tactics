export const AGENT_PROFILES = Object.freeze(Object.fromEntries(Object.entries({
    player: { width: 1, clearance: 2, maxStep: 1, stairs: true, doors: true, swim: 'shallow' },
    npc: { width: 1, clearance: 2, maxStep: 1, stairs: true, doors: true, swim: false },
    critter: { width: 1, clearance: 1, maxStep: 1, stairs: false, doors: false, swim: false },
    brute: { width: 2, clearance: 3, maxStep: 1, stairs: false, doors: false, swim: false }
}).map(([key, value]) => [key, Object.freeze(value)])));
const stairParts = new Set([4, 10, 11, 12, 13, 19, 20, 21, 22, 25]);
function admissible(s, p) {
    return s.headroom >= p.clearance && (p.doors || s.voxel.building !== 2) &&
        (p.stairs || !stairParts.has(s.voxel.building)) &&
        (s.info.traversal !== 'wade' || p.swim === 'shallow');
}
export function surfacesAt(world, x, y, profile = AGENT_PROFILES.player) {

    const cache = profile.width === 1 ? world.profileSurfaceCache : null;
    if (cache && x >= 0 && y >= 0 && x < world.width && y < world.depth) {
        let m = cache.get(profile); if (!m) cache.set(profile, m = new Map());
        const k = x + y * world.width;
        let v = m.get(k);
        if (!v) { v = world.surfaces(x, y).filter(s => admissible(s, profile)); m.set(k, v); }
        return v;
    }
    return world.surfaces(x, y).filter(s => admissible(s, profile) &&
        (profile.width === 1 || footprintFits(world, s, profile)));
}
function footprintFits(world, s, profile) {
    for (let dx = 0; dx < profile.width; dx++) for (let dy = 0; dy < profile.width; dy++) {
        if (!world.surfaces(s.x + dx, s.y + dy).some(next => next.z === s.z && admissible(next, profile))) return false;
    }
    return true;
}
const isInt = Number.isInteger;
const onLevel = (list, z) => { for (let i = 0; i < list.length; i++) if (list[i].z === z) return list[i]; return null; };

function stepTarget(world, from, to, profile) {
    if (!(isInt(from.x) && isInt(from.y) && isInt(from.z) && isInt(to.x) && isInt(to.y) && isInt(to.z))) return null;
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    if (dx > 1 || dx < -1 || dy > 1 || dy < -1 || Math.abs(dz) > profile.maxStep) return null;
    if (dx === 0 && dy === 0 && dz !== 0) return null;
    const a = onLevel(surfacesAt(world, from.x, from.y, profile), from.z);
    if (!a) return null;
    const b = onLevel(surfacesAt(world, to.x, to.y, profile), to.z);
    if (!b) return null;
    const ab = a.voxel.building, bb = b.voxel.building;
    if ((ab === 24 || ab === 25) && b.info.traversal === 'wade' || (bb === 24 || bb === 25) && a.info.traversal === 'wade') return null;

    const high = Math.max(from.z, to.z), w = profile.width, top = high + profile.clearance;
    for (let pi = 0; pi < 2; pi++) {
        const p = pi ? to : from;
        for (let x = 0; x < w; x++) for (let y = 0; y < w; y++) {
            for (let z = high + 1; z <= top; z++) if (world.isSolid(p.x + x, p.y + y, z)) return null;
        }
    }
    if (dx && dy) {

        if (!cornerClear(world, from, to, to.x, from.y, profile) || !cornerClear(world, from, to, from.x, to.y, profile)) return null;
    }
    return b;
}
function cornerClear(world, from, to, x, y, profile) {
    const list = surfacesAt(world, x, y, profile);
    for (let i = 0; i < list.length; i++) {
        const s = list[i];
        if (stepTarget(world, from, s, profile) && stepTarget(world, s, to, profile)) return true;
    }
    return false;
}
export function canStep(world, from, to, profile = AGENT_PROFILES.player) {
    if (world.link) return world.link(from, to)?.kind === 'walk';
    return stepTarget(world, from, to, profile) !== null;
}
export function stepCost(world, from, to, profile = AGENT_PROFILES.player) {
    if (world.link) return world.link(from, to)?.cost ?? Infinity;
    const destination = stepTarget(world, from, to, profile);
    if (!destination) return Infinity;
    const info = destination.info;
    const dz = to.z - from.z;

    const terrainCost = stairParts.has(destination.voxel.building) ? 1 : (info.moveCost ?? 1);
    return (from.x !== to.x && from.y !== to.y ? 1.414 : 1) * terrainCost + (dz > 0 ? dz * 0.5 : -dz * 0.15);
}
