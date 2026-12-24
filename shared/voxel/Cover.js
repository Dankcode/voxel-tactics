import { collisionFootprint, intersectCellShape } from './ConnectedShapes.js';
import { materialById, coverWeight } from './Materials.js';
import { curveCell } from './DoubleTileCurves.js';

export const DIRS4 = Object.freeze([
    { id: 'n', dx: 0, dy: -1 }, { id: 'e', dx: 1, dy: 0 }, { id: 's', dx: 0, dy: 1 }, { id: 'w', dx: -1, dy: 0 }
]);
export const COVER = Object.freeze({ NONE: 0, HALF: 1, FULL: 2 });

export function coverToward(store, x, y, z, d, travel = null, elevated = false) {
    if (store.coverToward) return store.coverToward(x, y, z, d, travel, elevated);
    const nx = x + d.dx, ny = y + d.dy;
    const direction=travel||[-d.dx,-d.dy,0];
    const low = Math.max(curveProtection(store,x,y,z+1,direction),travel ? protectionAlong(store, x, y, nx, ny, z + 1, travel) : protection(store, nx, ny, z + 1, d));
    const high = Math.max(curveProtection(store,x,y,z+2,direction),travel ? protectionAlong(store, x, y, nx, ny, z + 2, travel) : protection(store, nx, ny, z + 2, d));
    if (low >= 0.8 && high >= 0.8) return COVER.FULL;

    if (elevated) return high >= 0.4 ? COVER.HALF : COVER.NONE;
    if (low >= 0.4) return COVER.HALF;
    if (high >= 0.4) return COVER.HALF;
    return COVER.NONE;
}

export function coverAt(store, x, y, z) {
    const out = {};
    for (const d of DIRS4) out[d.id] = coverToward(store, x, y, z, d);
    return out;
}

export function coverAgainst(store, x, y, z, sx, sy, sz = z) {
    const dx = sx - x, dy = sy - y;
    let best = COVER.NONE;
    for (const d of DIRS4) {
        const dot = d.dx * dx + d.dy * dy;
        if (dot <= 0) continue;

        const len = Math.hypot(dx, dy) || 1;
        if (dot / len < 0.5) continue;

        best = Math.max(best, coverToward(store, x, y, z, d, [-dx / len, -dy / len, -(sz-z)/len], sz-z>=2));
    }
    return best;
}

export const STANDARD_ROUND_ENERGY = 6;

export function softToward(store, x, y, z, d, energy = STANDARD_ROUND_ENERGY, travel = [-d.dx,-d.dy,0]) {
    if (store.softToward) return store.softToward(x, y, z, [-travel[0], -travel[1]], energy);
    let any = false;
    for (const h of [1, 2]) {
        const cells=[[x+d.dx,y+d.dy]];
        for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if((dx||dy)&&curveCell(store,x+dx,y+dy,z+h)?.kind==='wall')cells.push([x+dx,y+dy]);
        for(const [cx,cy] of cells){
        if(protectionAlong(store,x,y,cx,cy,z+h,travel)===0)continue;
        const m = materialById(store.get(cx, cy, z + h));
        if (coverWeight(m) < 1) continue;
        any = true;
        if (!(m.resistance < energy)) return false;
        }
    }
    return any;
}

export function softAt(store, x, y, z, energy = STANDARD_ROUND_ENERGY) {
    const out = {};
    for (const d of DIRS4) out[d.id] = softToward(store, x, y, z, d, energy);
    return out;
}

export function hardCoverAgainst(store, x, y, z, sx, sy, sz = z, energy = STANDARD_ROUND_ENERGY) {
    const dx = sx - x, dy = sy - y, len = Math.hypot(dx, dy) || 1;
    let best = COVER.NONE, soft = false;
    for (const d of DIRS4) {
        const dot = d.dx * dx + d.dy * dy;
        if (dot <= 0 || dot / len < 0.5) continue;
        const c = coverToward(store, x, y, z, d, [-dx / len, -dy / len, -(sz - z) / len], sz - z >= 2);
        if (!c) continue;
        const s = softToward(store, x, y, z, d, energy, [-dx/len,-dy/len,-(sz-z)/len]);
        if (c > best || (c === best && soft && !s)) { best = c; soft = s; }
    }
    return { level: best, soft };
}

export function isFlanked(store, x, y, z, sx, sy, sz = z) {
    return coverAgainst(store, x, y, z, sx, sy, sz) === COVER.NONE;
}

function protection(store, x, y, z, d) {
    const weight = coverWeight(materialById(store.get(x,y,z)));
    if (weight < 1) return 0;
    if (!collisionFootprint(store,x,y,z)) return weight;
    let hits = 0;
    for (const offset of [-0.38,-0.19,0,0.19,0.38]) {
        const origin = [x+0.5-d.dx*0.5+d.dy*offset, y+0.5-d.dy*0.5-d.dx*offset, z+0.5];
        if (intersectCellShape(store,x,y,z,origin,[d.dx,d.dy,0],0,1)) hits++;
    }
    return hits/5;
}

function protectionAlong(store, ux, uy, x, y, z, travel, offsets=[-0.38,-0.19,0,0.19,0.38]) {
    const weight = coverWeight(materialById(store.get(x, y, z)));
    if (weight < 1) return 0;
    const [tx, ty, tz = 0] = travel, px = -ty, py = tx;
    let hits = 0;
    for (const offset of offsets) {
        const ox = ux + 0.5 + px * offset - tx * 2.5, oy = uy + 0.5 + py * offset - ty * 2.5, oh=z+0.5-tz*2.5;

        let t0 = 0, t1 = 2.5, ok = true;
        for (const [o, d, lo] of [[ox, tx, x], [oy, ty, y]]) {
            if (Math.abs(d) < 1e-9) { if (o < lo || o > lo + 1) ok = false; continue; }
            let a = (lo - o) / d, b = (lo + 1 - o) / d;
            if (a > b) [a, b] = [b, a];
            t0 = Math.max(t0, a); t1 = Math.min(t1, b);
        }

        if(Math.abs(tz)>1e-9) {
            let a=(z-oh)/tz,b=(z+1-oh)/tz;if(a>b)[a,b]=[b,a];
            t0=Math.max(t0,a);t1=Math.min(t1,b);
        }
        if (!ok || t0 > t1) continue;
        if (!collisionFootprint(store, x, y, z)) { hits++; continue; }
        if (intersectCellShape(store, x, y, z, [ox, oy, oh], [tx, ty, tz], t0, t1)) hits++;
    }
    return hits / offsets.length * Math.min(1, weight);
}

function curveProtection(store,x,y,z,travel){
    if(!store.curveCells?.size)return 0;
    const cells=[];
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if((dx||dy)&&curveCell(store,x+dx,y+dy,z)?.kind==='wall')cells.push([x+dx,y+dy]);
    if(!cells.length)return 0;
    return [-.38,-.19,0,.19,.38].filter(offset=>cells.some(([cx,cy])=>protectionAlong(store,x,y,cx,cy,z,travel,[offset])>0)).length/5;
}
