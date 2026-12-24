import { isSquare } from './Elevation.js';
import { reachable, nodeKey } from '../world/PathSearch.js';
import { AGENT_PROFILES } from '../world/TraversalRules.js';
import { MAT } from '../voxel/Materials.js';
import { coverAgainst, COVER } from '../voxel/Cover.js';
import { inWatchSector } from './WatchSector.js';
import { alive, hasStatus } from './Units.js';
import { B } from '../content/balance.js';

const PROFILE = AGENT_PROFILES.player;
const same = (a, b) => a.x === b.x && a.y === b.y && a.z === b.z;

export function peekCells(battle, u, range = B.peekRange ?? 1) {
    const home = { x: u.x, y: u.y, z: u.z };
    if (!range || range <= 0 || u.drone) return [home];
    const search = reachable(battle.store, home, range * 2 + 0.05, PROFILE, {
        vault: false, jump: false, ladders: false,
        blocked: to => {
            if (Math.abs(to.z - home.z) > 1) return true;
            if (Math.max(Math.abs(to.x - home.x), Math.abs(to.y - home.y)) > range) return true;
            const id = battle.store.get(to.x, to.y, to.z + 1);
            if (id === MAT.door || id === MAT.door_open) return true;
            const o = battle.occupant?.(to.x, to.y, to.z);
            return !!o && o.id !== u.id;
        }
    });
    const out = [home];
    for (const n of search.nodes.values()) if (!same(n, home) && Math.abs(n.z - home.z) <= 1) out.push({ x: n.x, y: n.y, z: n.z });
    out.sort((a, b) => (same(a, home) ? -1 : same(b, home) ? 1 : 0) || Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y) || a.y - b.y || a.x - b.x);
    return out;
}

export function isPeekCell(battle, u, cell, range = B.peekRange ?? 1) {
    if (!cell || !isSquare(battle.store, cell)) return false;
    return peekCells(battle, u, range).some(c => same(c, cell));
}

export function atCell(u, cell) {
    if (!cell || same(cell, u)) return u;
    return Object.assign(Object.create(Object.getPrototypeOf(u)), u, { x: cell.x, y: cell.y, z: cell.z });
}

export function peekExposure(battle, u, cell, stance = null) {
    const known = battle.visibleTo ? battle.visibleTo(u.side) : new Set();
    const hostiles = battle.enemiesOf(u).filter(e => alive(e) && known.has(e.id));
    let cover = hostiles.length ? COVER.FULL : null, flankedBy = 0;
    for (const e of hostiles) {
        const c = coverAgainst(battle.store, cell.x, cell.y, cell.z, e.x, e.y, e.z);
        if (c === COVER.NONE) flankedBy++;
        cover = Math.min(cover, c);
    }
    const probe = stance && stance.h != null ? stance : { x: cell.x + 0.5, y: cell.y + 0.5, h: cell.z + 2.05 };
    const overwatch = hostiles.some(w => w.overwatch && !hasStatus(w, 'surprised') && inWatchSector(w, w.overwatch, cell)
        && (battle.sees?.(w, atCell(u, cell)) || battle.sightLine?.(battle.eye(w), probe)));
    return { cover, flankedBy, overwatch, label: cover === null ? 'NO CONTACT' : cover === COVER.NONE ? 'EXPOSED' : cover === COVER.HALF ? 'HALF COVER' : 'FULL COVER' };
}

export { nodeKey };
