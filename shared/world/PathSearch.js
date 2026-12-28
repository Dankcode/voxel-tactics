import { ladderAttachment } from './LadderAttachment.js';
import { MinHeap } from '../util/MinHeap.js';
import { AGENT_PROFILES, surfacesAt, stepCost } from './TraversalRules.js';
import { materialById, MAT } from '../voxel/Materials.js';

const CARDINAL = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export const VAULT_COST = 2.6;
export function isWindowVault(world,from,to) {
    if(world.link)return world.link(from,to)?.glass!=null;
    if(from.z!==to.z||Math.abs(to.x-from.x)+Math.abs(to.y-from.y)!==2)return false;
    const x=(from.x+to.x)/2,y=(from.y+to.y)/2,axis=to.x===from.x?'y':'x';
    return world.windowOpenings?.get(`${x},${y},${from.z}`)===axis||isAperture(world,x,y,from.z,axis);
}

export function isAperture(world,x,y,z,axis=null){
    const sill=materialById(world.get(x,y,z+1));
    if(!(sill.solid&&!sill.walkable&&!sill.liquid&&sill.part!==2&&sill.id!==MAT.door&&!world.isSolid(x,y,z+2)&&world.isSolid(x,y,z+3)))return false;
    if(!axis)return true;

    const [lx,ly]=axis==='x'?[0,1]:[1,0];
    return [1,-1].some(s=>world.isSolid(x+lx*s,y+ly*s,z+2)||world.isSolid(x+lx*s,y+ly*s,z+3));
}
export function canVault(world, from, dx, dy, profile = AGENT_PROFILES.player) {
    if (world.links) { const l = world.links(from).find(l => l.kind === 'vault' && Math.sign(l.x - from.x) === dx && Math.sign(l.y - from.y) === dy); return l ? { x: l.x, y: l.y, z: l.z } : null; }
    if (profile.width !== 1) return null;
    const bx = from.x + dx, by = from.y + dy, z = from.z;
    const ob = materialById(world.get(bx, by, z + 1));
    if (!ob.solid || ob.walkable || ob.liquid || ob.part === 2) return null;
    const window=profile.clearance<=2&&isWindowVault(world,from,{x:bx+dx,y:by+dy,z});

    for (let h = 2; h <= (window?2:1 + profile.clearance); h++) if (world.isSolid(bx, by, z + h)) return null;
    for (let h = 1; h <= profile.clearance; h++) if (world.isSolid(from.x, from.y, z + h)) return null;
    const land = surfacesAt(world, bx + dx, by + dy, profile).find(s => s.z === z);
    return land ? { x: land.x, y: land.y, z } : null;
}

export const JUMP_COST = 3;
export const JUMP_DROP = Object.freeze({ min: 2, max: 4 });
export function canJumpDown(world, from, dx, dy, profile = AGENT_PROFILES.player) {
    if (profile.width !== 1) return null;
    const bx = from.x + dx, by = from.y + dy;
    for (let h = 1; h <= profile.clearance; h++) if (world.isSolid(from.x, from.y, from.z + h)) return null;
    const land = surfacesAt(world, bx, by, profile).filter(s => s.z <= from.z - JUMP_DROP.min && s.z >= from.z - JUMP_DROP.max).at(-1);
    if (!land) return null;

    for (let z = land.z + 1; z <= from.z + profile.clearance; z++) if (world.isSolid(bx, by, z) || world.get(bx, by, z) === MAT.ladder) return null;
    return { x: bx, y: by, z: land.z };
}

export const LADDER_BASE_COST = 1.5;
export function ladderMoves(world, from, profile = AGENT_PROFILES.player) {
    const out = [];
    if (profile.width !== 1) return out;

    for(const group of world.supportGroups||[]) {
        const l=group.ladder;if(!l||Math.abs(l.x-from.x)+Math.abs(l.y-from.y)>1||!ladderAttachment(world,l.x,l.y,l.lo))continue;
        const stops=z=>CARDINAL.flatMap(([dx,dy])=>surfacesAt(world,l.x+dx,l.y+dy,profile).filter(s=>s.z===z));
        const lower=stops(l.lo-1),upper=stops(l.hi);
        const foot=surfacesAt(world,l.x,l.y,profile).find(s=>s.z===l.lo-1);if(foot)lower.push(foot);
        const matches=s=>s.x===from.x&&s.y===from.y&&s.z===from.z;
        const targets=lower.some(matches)?upper:upper.some(matches)?lower:[];
        for(const s of targets)out.push({x:s.x,y:s.y,z:s.z,rise:l.hi-l.lo+1});
    }
    const L = MAT.ladder, at = (x, y, z) => world.get(x, y, z) === L;
    if (!(world.supportGroups||[]).some(g=>g.ladder?.x===from.x&&g.ladder.y===from.y) && at(from.x, from.y, from.z + 1)&&ladderAttachment(world,from.x,from.y,from.z+1)) {
        let top = from.z + 1; while (at(from.x, from.y, top + 1)) top++;
        if (top - from.z >= 2 && !world.isSolid(from.x, from.y, top + 1)) for (const [dx, dy] of CARDINAL) {
            const s = surfacesAt(world, from.x + dx, from.y + dy, profile).find(q => q.z === top);
            if (s) out.push({ x: s.x, y: s.y, z: top, rise: top - from.z });
        }
    }
    for (const [dx, dy] of CARDINAL) {
        const lx = from.x + dx, ly = from.y + dy;
        if((world.supportGroups||[]).some(g=>g.ladder?.x===lx&&g.ladder.y===ly))continue;
        if (!ladderAttachment(world,lx,ly,from.z)||!at(lx, ly, from.z) || at(lx, ly, from.z + 1) || world.isSolid(lx, ly, from.z + 1)) continue;
        let bottom = from.z; while (at(lx, ly, bottom - 1)) bottom--;
        const foot = surfacesAt(world, lx, ly, profile).find(q => q.z === bottom - 1);
        if (foot && from.z - foot.z >= 2) out.push({ x: lx, y: ly, z: foot.z, rise: from.z - foot.z });
    }
    return out;
}
export const ladderCost = rise => LADDER_BASE_COST + rise;

export function stepKind(world, a, b) {
    if (world.stepKind) return world.stepKind(a, b);
    const dz = b.z - a.z, flat = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    if (Math.abs(dz) >= 2) {
        const L = MAT.ladder;
        const ladder = ladderMoves(world,a).some(s=>s.x===b.x&&s.y===b.y&&s.z===b.z) || (dz > 0 ? world.get(a.x, a.y, a.z + 1) === L : world.get(b.x, b.y, b.z + 1) === L && world.get(b.x, b.y, a.z) === L);
        return ladder ? 'climb' : 'jump';
    }
    return flat >= 2 ? 'vault' : 'walk';
}

export function leapOf(world, a, b, kind) {
    const l = kind === 'vault' || kind === 'jump' ? world.link?.(a, b) : null;
    return l && (l.rise || l.shift || l.fall || l.glass != null) ? { rise: l.rise || 0, ...(l.fall ? { fall: l.fall } : {}), ...(l.shift ? { shift: l.shift } : {}), ...(l.glass != null ? { glass: true } : {}) } : null;
}

export const nodeKey = p => `${p.x},${p.y},${p.z}`;
function walkLinks(world, start, budget, options, { costs, parents, nodes }) {
    const heap = new MinHeap(), W = world.width, D = world.depth, ids = new Map(), at = [], cost = [], rank = [], from = [], shut = [], { blocked, vault, jump, ladders, hard, glass, goal } = options;
    const idOf = (x, y, z) => { const k = (Math.round(z * 1000) + 4096) * W * D + y * W + x; let i = ids.get(k); if (i === undefined) { ids.set(k, i = at.length); at.push(null); cost.push(Infinity); rank.push(Infinity); from.push(-1); shut.push(-1); } return i; };
    const root = idOf(start.x, start.y, start.z), order = [root]; at[root] = start; cost[root] = 0; rank[root] = 0; heap.push(root, 0);
    while (heap.size) {
        const { value: i, priority } = heap.pop(); if (priority !== rank[i]) continue; if (goal?.(at[i])) break;
        for (const to of world.links(at[i])) {
            const next = cost[i] + to.cost, place = priority + to.cost + (to.last || 0); if (next > budget || to.kind === 'vault' && vault === false || to.kind === 'jump' && jump === false || to.kind === 'climb' && ladders === false || to.fall && hard === false || to.glass != null && glass === false) continue;
            const j = idOf(to.x, to.y, to.z); if (place >= rank[j]) continue; if (blocked) { if (shut[j] < 0) shut[j] = blocked(to) ? 1 : 0; if (shut[j]) continue; }
            if (cost[j] === Infinity) order.push(j); at[j] ||= { x: to.x, y: to.y, z: to.z }; cost[j] = next; rank[j] = place; from[j] = i; heap.push(j, place);
        }
    }
    const keys = []; for (const i of order) { const k = keys[i] = nodeKey(at[i]); costs.set(k, cost[i]); nodes.set(k, at[i]); } for (const i of order) if (from[i] >= 0) parents.set(keys[i], keys[from[i]]);
    return { costs, parents, nodes };
}
export function reachable(world, start, budget = Infinity, profile = AGENT_PROFILES.player, options = {}) {
    const heap = new MinHeap(), costs = new Map(), parents = new Map(), nodes = new Map();
    if (!surfacesAt(world, start.x, start.y, profile).some(s => s.z === start.z)) return { costs, parents, nodes };
    if (world.links) return walkLinks(world, start, budget, options, { costs, parents, nodes });
    const root = nodeKey(start); costs.set(root, 0); nodes.set(root, start); heap.push(start, 0);
    while (heap.size) {
        const { value: from, priority } = heap.pop(), key = nodeKey(from);
        if (priority !== costs.get(key)) continue;
        if (options.goal?.(from)) break;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            for (const to of surfacesAt(world, from.x + dx, from.y + dy, profile)) {
                if (options.blocked?.(to)) continue;
                const next = priority + stepCost(world, from, to, profile), nextKey = nodeKey(to);
                if (next > budget || !Number.isFinite(next) || next >= (costs.get(nextKey) ?? Infinity)) continue;
                costs.set(nextKey, next); parents.set(nextKey, key); nodes.set(nextKey, { x: to.x, y: to.y, z: to.z });
                heap.push(nodes.get(nextKey), next);
            }
        }
        for (const [dx, dy] of options.vault === false ? [] : CARDINAL) {
            const to = canVault(world, from, dx, dy, profile);
            if (!to || options.blocked?.(to)) continue;
            const next = priority + VAULT_COST * ((world.surfaces(to.x, to.y).find(q => q.z === to.z)?.info.moveCost) ?? 1), nextKey = nodeKey(to);
            if (next > budget || next >= (costs.get(nextKey) ?? Infinity)) continue;
            costs.set(nextKey, next); parents.set(nextKey, key); nodes.set(nextKey, { x: to.x, y: to.y, z: to.z });
            heap.push(nodes.get(nextKey), next);
        }
        const extra = [];
        if (options.jump !== false) for (const [dx, dy] of CARDINAL) { const to = canJumpDown(world, from, dx, dy, profile); if (to) extra.push([to, JUMP_COST]); }
        if (options.ladders !== false) for (const to of ladderMoves(world, from, profile)) extra.push([to, ladderCost(to.rise)]);
        for (const [to, cost] of extra) {
            if (options.blocked?.(to)) continue;
            const next = priority + cost, nextKey = nodeKey(to);
            if (next > budget || next >= (costs.get(nextKey) ?? Infinity)) continue;
            costs.set(nextKey, next); parents.set(nextKey, key); nodes.set(nextKey, { x: to.x, y: to.y, z: to.z });
            heap.push(nodes.get(nextKey), next);
        }
    }
    return { costs, parents, nodes };
}
export function pathTo(search, goal) {
    let key = typeof goal === 'string' ? goal : nodeKey(goal);
    if (!search.nodes.has(key)) return [];
    const path = [];
    while (key) { path.push(search.nodes.get(key)); key = search.parents.get(key); }
    return path.reverse();
}

const fullSearchMemo = new WeakMap();
export function fullSearch(world, start) {
    const stamp = `${start.x},${start.y},${start.z}|${world.version}|${world.windowOpenings?.size ?? 0}|${world.curveCells?.size ?? 0}`;
    const memo = fullSearchMemo.get(world);
    if (memo && memo.stamp === stamp && memo.support === world.supportGroups) return memo.search;
    const search = reachable(world, start, Infinity, AGENT_PROFILES.player);
    if (Number.isFinite(world.version)) fullSearchMemo.set(world, { stamp, support: world.supportGroups, search });
    return search;
}
