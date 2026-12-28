import { castRay } from '../../../shared/voxel/Raycast.js';
import { AIR, MAT, materialById } from '../../../shared/voxel/Materials.js';
import { STAIR_REACH } from './FloorCutaway.js';

const STAIR_IDS = new Set(['stairs_stone', 'stairs_wood', 'steel_stair', 'sidewalk_stair'].map(k => MAT[k]).filter(v => v != null));
function belowCut(store, x, y, z, cutZ) {
    if (z < cutZ) return true;
    if (z >= cutZ + STAIR_REACH || !STAIR_IDS.has(store.get(x, y, z))) return false;
    let b = z; while (b > 0 && STAIR_IDS.has(store.get(x, y, b - 1))) b--;
    return b < cutZ;
}

const UP = [0, 0, 1], keyOf = s => `${s.x},${s.y},${s.z}`, cellOf = s => ({ x: s.x, y: s.y, z: s.z });
function footing(store, p, part) {
    let best = null, gap = part?.kind === 'stair' ? 0.62 : 0.45;
    for (const s of store.surfaces(Math.floor(p.x), Math.floor(p.y))) { const d = Math.abs(s.z + 1 - p.h); if (d <= gap && s.headroom >= 2) { best = s; gap = d; } }
    return best;
}
function alongBuilt(store, from, to, can, { cutZ, buildingView }, after = 0) {
    const L = Math.hypot(to.x - from.x, to.y - from.y, to.h - from.h) || 1;
    let found = null;
    castRay(store, from, to, { skipStart: false, blocks: () => false, visit: (x, y, z, t) => {
        if (found || t < after || z >= cutZ) return;
        const part = store.partAt(x, y, z), k = t / L, p = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, h: from.h + (to.h - from.h) * k }, s = part?.walk ? footing(store, p, part) : null;
        if (s && can(s) && !buildingView?.hiddenAt?.(s.x, s.y, s.z)) found = { cell: cellOf(s), voxel: cellOf(s), point: p, normal: UP, through: true };
    } });
    return found;
}
function pickBuilt(store, from, to, { cutZ, buildingView, reachable, away }) {
    const hidden = (x, y, z) => (buildingView?.pickHiddenAt?.(x, y, z) ?? buildingView?.hiddenAt(x, y, z)) || false;
    const r = castRay(store, from, to, { skipStart: false, blocks: (s, x, y, z) => { const m = s.get(x, y, z); return z < cutZ && m !== AIR && m !== MAT.glass && materialById(m).render !== 'none' && !hidden(x, y, z) && !away?.(x + 0.5, y + 0.5, z + 0.5); } });
    if (!r.hit) return null;
    const p = r.point, n = r.normal || UP, part = r.part, top = n[2] > 0.3, can = s => !reachable || reachable.has(keyOf(s)), seen = s => s.headroom >= 2 && s.z < cutZ && !buildingView?.hiddenAt?.(s.x, s.y, s.z);
    const below = k => store.surfaces(Math.floor(p.x + n[0] * k), Math.floor(p.y + n[1] * k)).filter(s => s.z + 1 <= p.h + 0.2 && seen(s)).at(-1) || null;
    const done = s => ({ cell: s ? cellOf(s) : null, voxel: r.hit, point: p, normal: n }), foot = top ? footing(store, p, part) : null;
    if (foot && seen(foot)) { if (can(foot)) return done(foot); if (part.kind !== 'prop' && part.kind !== 'ground') return { ...done(foot), firm: true }; }
    const edge = top && store.surfaces(Math.floor(p.x), Math.floor(p.y)).filter(s => seen(s) && can(s) && Math.abs(s.z + 1 - p.h) < 1.4).sort((a, b) => Math.abs(a.z + 1 - p.h) - Math.abs(b.z + 1 - p.h))[0];
    const own = below(-0.05), front = top ? null : below(0.35), past = () => alongBuilt(store, from, to, can, { cutZ, buildingView }, r.t), low = front && p.h - front.z - 1 < 0.6 || part.kind === 'prop' && Math.max(...part.solids.map(s => s.z1)) - (front?.z ?? p.h) - 1 < 1.3;
    for (const q of part.kind === 'railing' || part.kind === 'ladder' ? [past, front, own] : top ? [own, edge, past] : low ? [front, own, past] : [past, front, own]) {
        const hit = typeof q === 'function' ? q() : q && can(q) ? done(q) : null;
        if (hit) return hit;
    }
    return done(foot || front || own);
}

export function pickVisibleTile(store,from,to,{cutZ=Infinity,buildingView=null,preferredFloor=null,reachable=null,origin=null,away=null}={}) {
    if(store.build)return pickBuilt(store,from,to,{cutZ,buildingView,reachable,away});
    const hidden=(x,y,z)=>(buildingView?.pickHiddenAt?.(x,y,z)??buildingView?.hiddenAt(x,y,z))||false;
    const r=castRay(store,from,to,{skipStart:false,blocks:(s,x,y,z)=>belowCut(s,x,y,z,cutZ)&&!hidden(x,y,z)&&s.get(x,y,z)!==AIR&&s.get(x,y,z)!==MAT.glass&&materialById(s.get(x,y,z)).render!=='none'});

    if(Number.isFinite(preferredFloor)&&r.hit&&r.normal?.[2]===1&&r.hit.z>preferredFloor) {
        const v=r.hit,surface=store.surfaces(v.x,v.y).find(s=>s.z===v.z&&s.headroom>=2);
        if(surface&&(!reachable||reachable.has(`${v.x},${v.y},${v.z}`)))
            return {cell:{x:v.x,y:v.y,z:v.z},voxel:v,point:r.point,normal:r.normal};
    }

    if(Number.isFinite(preferredFloor)&&from.h!==to.h) {
        const t=(preferredFloor+1.001-from.h)/(to.h-from.h);
        if(t>=0&&t<=1) {
            const px=from.x+(to.x-from.x)*t,py=from.y+(to.y-from.y)*t;
            let x=Math.floor(px),y=Math.floor(py);
            const axis=store.windowOpenings?.get(`${x},${y},${preferredFloor}`);
            if(axis&&origin){if(axis==='x')x+=origin.x<x?1:-1;else y+=origin.y<y?1:-1;}
            const surface=store.surfaces(x,y).find(s=>s.z===preferredFloor&&s.headroom>=2);
            if(surface&&!hidden(x,y,preferredFloor)&&(!reachable||reachable.has(`${x},${y},${preferredFloor}`)))
                return {cell:{x,y,z:preferredFloor},voxel:{x,y,z:preferredFloor},point:{x:px,y:py,h:preferredFloor+1},normal:[0,0,1]};
        }
    }
    if(!r.hit)return null;
    const v=r.hit;
    const hitId=store.get(v.x,v.y,v.z);
    if(reachable?.size&&(hitId===MAT.railing||hitId===MAT.wire_fence||hitId===MAT.ladder||hitId===MAT.jersey)){
        const past=castRay(store,from,to,{skipStart:false,blocks:(s,x,y,z)=>{if(z>=cutZ||hidden(x,y,z))return false;const id=s.get(x,y,z);return id!==AIR&&id!==MAT.glass&&id!==MAT.railing&&id!==MAT.wire_fence&&materialById(id).render!=='none';}});
        if(past.hit){
            const ps=store.surfaces(past.hit.x,past.hit.y).filter(s=>s.z<=past.hit.z&&s.z<cutZ&&!hidden(past.hit.x,past.hit.y,s.z)).at(-1);
            if(ps&&reachable.has(`${ps.x},${ps.y},${ps.z}`))return {cell:{x:ps.x,y:ps.y,z:ps.z},voxel:past.hit,point:past.point,normal:past.normal};
        }
    }
    let cx=v.x,cy=v.y;
    if(r.normal&&(r.normal[0]||r.normal[1])){cx+=r.normal[0];cy+=r.normal[1];}
    const surface=(x,y)=>store.surfaces(x,y).filter(s=>s.z<=v.z&&belowCut(store,x,y,s.z,cutZ)&&!hidden(x,y,s.z)).at(-1);
    const surf=surface(cx,cy)||surface(v.x,v.y);
    const cell=surf?{x:surf.x,y:surf.y,z:surf.z}:null;
    if(Number.isFinite(preferredFloor)&&(!cell||(cell.z<preferredFloor&&!reachable?.has(`${cell.x},${cell.y},${cell.z}`))))return null;
    return {cell,voxel:v,point:r.point,normal:r.normal};
}

export function pickReachableAlongRay(store, from, to, reachable, { cutZ = Infinity, buildingView = null } = {}) {
    if (!reachable?.size) return null;
    if (store.build) return alongBuilt(store, from, to, s => reachable.has(keyOf(s)), { cutZ, buildingView });
    let found = null;
    const take = (x, y, z, t) => {
        if (found || !belowCut(store, x, y, z, cutZ) || !reachable.has(`${x},${y},${z}`)) return;
        if (buildingView?.hiddenAt?.(x, y, z)) return;
        if (!store.surfaces(x, y).some(s => s.z === z && s.headroom >= 2)) return;
        found = { cell: { x, y, z }, voxel: { x, y, z }, t };
    };

    take(Math.floor(from.x), Math.floor(from.y), Math.floor(from.h), 0);
    castRay(store, from, to, { blocks: () => false, visit: (x, y, z, t) => take(x, y, z, t) });
    if (!found) return null;
    const len = Math.hypot(to.x - from.x, to.y - from.y, to.h - from.h) || 1, k = found.t / len;
    const { t, ...out } = found;
    return { ...out, point: { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, h: from.h + (to.h - from.h) * k }, normal: [0, 0, 1], through: true };
}
