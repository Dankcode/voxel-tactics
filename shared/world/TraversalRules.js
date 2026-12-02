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
        (s.voxel.element !== 2 || p.swim === 'shallow' && s.info.traversal === 'wade');
}
export function surfacesAt(world, x, y, profile = AGENT_PROFILES.player) {
    // Memoised per profile on stores that keep the cache (VoxelStore drops entries on every write to the column;
    // wide profiles read neighbouring columns too, so only width-1 profiles are cached).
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
/**
 * The destination surface of a legal step, or null. canStep and stepCost share it so a path search resolves each
 * edge once (this is the hot loop of map generation and every move preview). Rules are unchanged:
 * integer cells, one tile across, at most maxStep up or down, body clearance over both ends, no water ↔ bridge
 * stepping, and a diagonal needs a legal two-step route through one of its cardinal corners.
 */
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
    if ((ab === 24 || ab === 25) && b.voxel.element === 2 || (bb === 24 || bb === 25) && a.voxel.element === 2) return null;
    // During an uphill step, the body also sweeps above the source floor.
    const high = Math.max(from.z, to.z), w = profile.width, top = high + profile.clearance;
    for (let pi = 0; pi < 2; pi++) {
        const p = pi ? to : from;
        for (let x = 0; x < w; x++) for (let y = 0; y < w; y++) {
            for (let z = high + 1; z <= top; z++) if (world.isSolid(p.x + x, p.y + y, z)) return null;
        }
    }
    if (dx && dy) {
        // Both cardinal corners must admit the complete body and both halves of
        // the step. A free topmost tile alone cannot prove a diagonal is clear.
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
    return stepTarget(world, from, to, profile) !== null;
}
export function stepCost(world, from, to, profile = AGENT_PROFILES.player) {
    const destination = stepTarget(world, from, to, profile);
    if (!destination) return Infinity;
    const info = destination.info;
    const dz = to.z - from.z;
    // Stairs have a fixed traversal cost. Their decorative texture must not
    // make an otherwise identical one-voxel rise slower than another.
    const terrainCost = stairParts.has(destination.voxel.building) ? 1 : (info.moveCost ?? 1);
    return (from.x !== to.x && from.y !== to.y ? 1.414 : 1) * terrainCost + (dz > 0 ? dz * 0.5 : -dz * 0.15);
}
