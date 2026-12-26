import { WALKERS, walkerContacts } from './Walker.js';
import { legPose, rayCapsule } from './WalkerIK.js';
import { intersectCellShape } from '../voxel/ConnectedShapes.js';

import { castRay, fitArc, traceArc } from '../voxel/Raycast.js';
import { materialById, MAT } from '../voxel/Materials.js';
import { coverAgainst, COVER } from '../voxel/Cover.js';
import { createRng, hashString } from '../util/Rng.js';
import { foes, FACING_VEC, alive, hasStatus, partArmor, SHOULDER } from './Units.js';
import { traceDistance, projectileDamage, bulletDamageSummary, roundsFor, weaponBuild, fireMode as resolveFireMode } from './FireControl.js';
import { B } from '../content/balance.js';

export const HITBOX = Object.freeze({
    legs: { off: 0, r: 0.2, h0: 0, h1: 0.72 },
    torso: { off: 0, r: 0.25, h0: 0.72, h1: 1.32 },
    head: { off: 0, r: 0.15, h0: 1.32, h1: 1.74 },
    armR: { off: 0.36, r: 0.1, h0: 0.75, h1: 1.3 },
    armL: { off: -0.36, r: 0.1, h0: 0.75, h1: 1.3 }
});
const DEG = Math.PI / 180;

export const DRONE_BODY = Object.freeze({ h0: 1.6, h1: 2.0, r: 0.45 });
export function partCentre(u, part) {
    if (u.drone) return { x: u.x + 0.5, y: u.y + 0.5, h: u.z + 1 + (DRONE_BODY.h0 + DRONE_BODY.h1) / 2 };
    if(WALKERS[u.type]){const spec=WALKERS[u.type];return {x:u.x+.5+(part==='armR'?.4:part==='armL'?-.4:part==='legs'?spec.legs[0][0]:0),y:u.y+.5+(part==='legs'?spec.legs[0][1]:part==='head'?-.55:part==='armR'?-.7:part==='armL'?-.2:0),h:u.z+1+(part==='legs'?.5:spec.height+(part==='head'?.25:0))};}
    const hb = HITBOX[part];
    const [fx, fy] = FACING_VEC[u.facing] || [0, 1];
    const len = Math.hypot(fx, fy) || 1;
    const rx = -fy / len, ry = fx / len;
    return { x: u.x + 0.5 + rx * hb.off, y: u.y + 0.5 + ry * hb.off, h: u.z + 1 + (hb.h0 + hb.h1) / 2 };
}

function rayCylinder(o, d, cx, cy, r, h0, h1) {
    const ox = o.x - cx, oy = o.y - cy;
    const a = d[0] * d[0] + d[1] * d[1];
    let tIn = -Infinity, tOut = Infinity;
    if (a < 1e-12) { if (ox * ox + oy * oy > r * r) return Infinity; }
    else {
        const b = 2 * (ox * d[0] + oy * d[1]), c = ox * ox + oy * oy - r * r;
        const disc = b * b - 4 * a * c;
        if (disc < 0) return Infinity;
        const s = Math.sqrt(disc);
        tIn = (-b - s) / (2 * a); tOut = (-b + s) / (2 * a);
    }

    if (Math.abs(d[2]) < 1e-12) { if (o.h < h0 || o.h > h1) return Infinity; }
    else {
        let t0 = (h0 - o.h) / d[2], t1 = (h1 - o.h) / d[2];
        if (t0 > t1) [t0, t1] = [t1, t0];
        tIn = Math.max(tIn, t0); tOut = Math.min(tOut, t1);
    }
    if (tIn > tOut || tOut < 0) return Infinity;
    return Math.max(0, tIn);
}

export function rayUnit(o, d, u, maxT, store=null) {
    if (u.drone) { const t = rayCylinder(o, d, u.x + .5, u.y + .5, DRONE_BODY.r, u.z + 1 + DRONE_BODY.h0, u.z + 1 + DRONE_BODY.h1); return t <= maxT ? { part: 'torso', t } : null; }
    if(WALKERS[u.type]){
        const spec=WALKERS[u.type],origin=[o.x,o.y,o.h];let best=null;
        const take=(part,t)=>{if(t<=maxT&&t<(best?.t??Infinity))best={part,t};};
        take('torso',rayCylinder(o,d,u.x+.5,u.y+.5,.7,u.z+1+spec.height-.4,u.z+1+spec.height+.25));
        if(!u.parts.head.disabled)take('head',rayCylinder(o,d,u.x+.5,u.y-.05,.24,u.z+1+spec.height+.12,u.z+1+spec.height+.5));
        for(const [part,dx,dy] of [['armR',.32,-.7],['armL',-.32,-.2]])if(!u.parts[part].disabled)take(part,rayCapsule(origin,d,[u.x+.5+dx,u.y+.5+dy-.3,u.z+1+spec.height],[u.x+.5+dx,u.y+.5+dy+.3,u.z+1+spec.height],.16));
        const contacts=store?walkerContacts(store,u):[];
        if(!u.parts.legs.disabled)spec.legs.forEach((offset,i)=>{const foot=contacts[i]||{x:u.x+.5+offset[0],y:u.y+.5+offset[1],h:u.z+1};const p=legPose(u,offset,foot,spec.height);take('legs',rayCapsule(origin,d,p.hip,p.knee,.14));take('legs',rayCapsule(origin,d,p.knee,p.foot,.1));});
        return best;
    }

    const cx = u.x + 0.5, cy = u.y + 0.5;
    const ox = cx - o.x, oy = cy - o.y;
    const along = ox * d[0] + oy * d[1];
    if (along < -1) return null;
    const [fx, fy] = FACING_VEC[u.facing] || [0, 1];
    const len = Math.hypot(fx, fy) || 1, rx = -fy / len, ry = fx / len;
    let best = null;
    for (const part of ['head', 'armL', 'armR', 'torso', 'legs']) {
        const hb = HITBOX[part];
        const t = rayCylinder(o, d, cx + rx * hb.off, cy + ry * hb.off, hb.r, u.z + 1 + hb.h0, u.z + 1 + hb.h1);
        if (t < (best?.t ?? Infinity) && t <= maxT) best = { part, t };
    }
    return best;
}

const STEP_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function stepOutTiles(store, u, aimPoint, { occupied = null } = {}) {
    if (WALKERS[u.type]) return [];
    const cx = u.x + 0.5, cy = u.y + 0.5, dx = aimPoint.x - cx, dy = aimPoint.y - cy, len = Math.hypot(dx, dy);
    if (len < 1e-6) return [];
    const fx = dx / len, fy = dy / len, rx = -fy, ry = fx;
    const open = (x, y, z) => !materialById(store.get(x, y, z)).solid;
    const surfaceAt = (x, y) => {
        if (store.inBounds?.(x, y, u.z) === false) return null;
        const cands = store.surfaces(x, y)
            .filter(c => Math.abs(c.z - u.z) <= 1 && c.headroom >= 2)
            .sort((a, b) => Math.abs(a.z - u.z) - Math.abs(b.z - u.z));
        for (const c of cands) {
            if (open(x, y, c.z + 1) && open(x, y, c.z + 2) && !occupied?.(x, y, c.z)) return { x, y, z: c.z };
        }
        return null;
    };
    const seen = new Set([`${u.x},${u.y}`]);
    const out = [];
    STEP_DIRS.forEach(([ox, oy], i) => {
        const l = Math.hypot(ox, oy), fwd = (ox * fx + oy * fy) / l, side = (ox * rx + oy * ry) / l;
        if (fwd < -0.5) return;
        if (Math.abs(side) < 0.1 && fwd < 0.5) return;
        const x = u.x + ox, y = u.y + oy;
        const surf = surfaceAt(x, y);
        if (!surf) return;
        let via = null, diagPenalty = 0.5;
        if (ox && oy) {
            const sA = surfaceAt(u.x + ox, u.y), sB = surfaceAt(u.x, u.y + oy);
            if (sA && sB) { via = null; diagPenalty = 0.5; }
            else if (sA || sB) { via = sA || sB; diagPenalty = 0.75; }
            else return;
        }
        seen.add(`${x},${y}`);
        const rank = Math.abs(fwd) + (ox && oy ? diagPenalty : (Math.abs(side) < 0.1 ? 0.4 : 0)) + i * 1e-3;
        out.push({ x, y, z: surf.z, side: side >= 0 ? 'right' : 'left', ...(via ? { via } : {}), rank });
    });
    const ring1 = out.slice();
    let r2Idx = 0;
    for (const t1 of ring1) {
        if (t1.via) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const x = t1.x + dx, y = t1.y + dy, key = `${x},${y}`;
            if (seen.has(key)) continue;
            const dux = x - u.x, duy = y - u.y, dl = Math.hypot(dux, duy);
            if (dl < 1e-6 || dl > 2.25) continue;
            const fwd2 = (dux * fx + duy * fy) / dl;
            if (fwd2 < -0.05) continue;
            const surf = surfaceAt(x, y);
            if (!surf || Math.abs(surf.z - t1.z) > 1) continue;
            seen.add(key);
            const side2 = (dux * rx + duy * ry) / dl;
            const sName = Math.abs(side2) < 0.1 ? t1.side : (side2 >= 0 ? 'right' : 'left');
            out.push({ x, y, z: surf.z, side: sName, via: { x: t1.x, y: t1.y, z: t1.z }, rank: 1.6 + Math.abs(fwd2) + (r2Idx++) * 1e-3 });
        }
    }
    return out.sort((a, b) => a.rank - b.rank).map(({ rank, ...t }) => t);
}

export const UNDERHAND_H = 1.05;
export const UNDERHAND_APEXES = Object.freeze([0.9, 0.6, 0.4, 0.25, 0.12]);

export function chooseThrowOrigin(store, u, land, { occupied = null, allowStepOut = true, requestedApex = 2.8 } = {}) {
    const base = { x: u.x + 0.5, y: u.y + 0.5, h: u.z + 1 + 1.6 };
    const blocks = (s, x, y, z) => materialById(s.get(x, y, z)).projectile !== 'pass';
    const dx = land.x - base.x, dy = land.y - base.y, len = Math.hypot(dx, dy) || 1;
    const fx = dx / len, fy = dy / len, rx = -fy, ry = fx;
    const clampTile = (v, lo) => Math.max(lo + 0.12, Math.min(lo + 0.88, v));
    const validHand = (anchor, c, crossTile = true) => {
        if (store.inBounds?.(Math.floor(c.x), Math.floor(c.y), Math.floor(c.h)) === false) return false;
        if (materialById(store.get(Math.floor(c.x), Math.floor(c.y), Math.floor(c.h))).solid) return false;
        if (Math.hypot(c.x - anchor.x, c.y - anchor.y, c.h - anchor.h) > 1e-4) {
            if (castRay(store, anchor, c, { skipStart: false, blocks, shapedVehicles: true }).hit) return false;
        }
        if (!c.step && (Math.floor(c.x) !== u.x || Math.floor(c.y) !== u.y)) {
            if (!crossTile || occupied?.(Math.floor(c.x), Math.floor(c.y), u.z)) return false;
        }
        return true;
    };
    const baseArc = fitArc(store, base, land, requestedApex);
    if (baseArc.ok) return { hand: base, land, lean: null, side: null, step: null, ...baseArc };
    const underhand = () => {
        const hand = { x: base.x + fx * 0.3, y: base.y + fy * 0.3, h: u.z + 1 + UNDERHAND_H };
        if (!validHand(base, hand, false)) return null;
        for (const apex of UNDERHAND_APEXES) {
            const r = traceArc(store, hand, land, apex);
            if (r.ok) return { hand, land, lean: null, side: 'right', step: null, underhand: true, apex, ...r };
        }
        return null;
    };
    const roofed = materialById(store.get(u.x, u.y, u.z + 3)).solid;
    if (roofed) { const r = underhand(); if (r) return r; }

    const tryCands = (anchor, cands, crossTile = true) => {
        for (const c of cands) {
            if (!validHand(anchor, c, crossTile)) continue;
            const arc = fitArc(store, c, land, requestedApex);
            if (arc.ok) return { hand: c, land, lean: c.lean || null, side: c.side || null, step: c.step || null, ...arc };
        }
        return null;
    };

    const hiH = u.z + 1 + 1.82;
    const overCands = [
        { x: base.x, y: base.y, h: hiH, lean: 'over', side: 'right' },
        { x: base.x + fx * 0.42, y: base.y + fy * 0.42, h: hiH, lean: 'over', side: 'right' }
    ];
    for (const [cdx, cdy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (cdx * fx + cdy * fy <= 0.15) continue;
        const nx = u.x + cdx, ny = u.y + cdy;
        if (materialById(store.get(nx, ny, u.z + 2)).solid) continue;
        const isWin = materialById(store.get(nx, ny, u.z + 1)).solid || store.get(nx, ny, u.z + 2) === MAT.glass || !!store.windowOpenings?.has(`${nx},${ny},${u.z}`);
        if (!isWin || occupied?.(nx, ny, u.z)) continue;
        const side = (cdx * rx + cdy * ry) < -0.1 ? 'left' : 'right';
        for (const fwd of [0.65, 0.95, 1.25]) overCands.push({ x: u.x + 0.5 + cdx * fwd, y: u.y + 0.5 + cdy * fwd, h: hiH - 0.1, lean: 'over', side });
    }
    const rOver = tryCands(base, overCands);
    if (rOver) return rOver;

    const sideCands = [];
    for (const h of [base.h, hiH]) {
        for (const s of [0.35, -0.35, 0.55, -0.55]) {
            const side = s > 0 ? 'right' : 'left';
            sideCands.push(Math.abs(s) <= 0.4
                ? { x: clampTile(base.x + rx * s, u.x), y: clampTile(base.y + ry * s, u.y), h, lean: side, side }
                : { x: base.x + rx * s, y: base.y + ry * s, h, lean: side, side });
        }
    }
    const rSide = tryCands(base, sideCands);
    if (rSide) return rSide;

    if (allowStepOut) {
        for (const t of stepOutTiles(store, u, { x: land.x, y: land.y }, { occupied })) {
            const step = t.via ? { x: t.x, y: t.y, z: t.z, via: t.via } : { x: t.x, y: t.y, z: t.z };
            const shH = t.z + 1 + 1.6, sHiH = t.z + 1 + 1.82;
            const center = { x: t.x + 0.5, y: t.y + 0.5, h: shH, lean: `step-${t.side}`, side: t.side, step };
            const sign = t.side === 'right' ? 1 : -1;
            const rStep = tryCands(center, [
                center,
                { ...center, h: sHiH },
                { x: clampTile(t.x + 0.5 + rx * sign * 0.36, t.x), y: clampTile(t.y + 0.5 + ry * sign * 0.36, t.y), h: shH, lean: `step-${t.side}`, side: t.side, step },
                { x: clampTile(t.x + 0.5 - rx * sign * 0.36, t.x), y: clampTile(t.y + 0.5 - ry * sign * 0.36, t.y), h: shH, lean: `step-${t.side}`, side: t.side, step },
                { x: clampTile(t.x + 0.5 + fx * 0.34, t.x), y: clampTile(t.y + 0.5 + fy * 0.34, t.y), h: sHiH, lean: `step-${t.side}`, side: t.side, step }
            ], false);
            if (rStep) return rStep;
        }
    }

    const lastTry = roofed ? null : underhand();
    if (lastTry) return lastTry;
    return { hand: base, land, lean: null, side: null, step: null, ...baseArc };
}

export function chooseMuzzle(store, u, aimPoint, { occupied = null, allowStepOut = true } = {}) {
    const base = { x: u.x + 0.5, y: u.y + 0.5, h: u.z + 1 + SHOULDER };
    const highH = u.z + 1 + 1.58;
    const blocks = (s, x, y, z) => materialById(s.get(x, y, z)).projectile !== 'pass';
    const dx = aimPoint.x - base.x, dy = aimPoint.y - base.y, len = Math.hypot(dx, dy) || 1;
    const fx = dx / len, fy = dy / len, rx = -fy, ry = fx;
    const clampTile = (v, lo) => Math.max(lo + 0.12, Math.min(lo + 0.88, v));

    const validPos = (anchor, c, allowCrossTile = true) => {
        if (materialById(store.get(Math.floor(c.x), Math.floor(c.y), Math.floor(c.h))).solid) return false;
        if (Math.hypot(c.x - anchor.x, c.y - anchor.y, c.h - anchor.h) > 1e-4) {
            if (castRay(store, anchor, c, { skipStart: false, blocks, shapedVehicles: true }).hit) return false;
        }
        if (!c.step && (Math.floor(c.x) !== u.x || Math.floor(c.y) !== u.y)) {
            if (!allowCrossTile || occupied?.(Math.floor(c.x), Math.floor(c.y), u.z)) return false;
        }
        return true;
    };

    const hasLocalClearance = (c, rayLen, lateral = true) => {
        const probeDist = Math.min(rayLen - 0.35, 2.2);
        if (probeDist <= 0.25) return true;
        const cdx = (aimPoint.x - c.x) / rayLen, cdy = (aimPoint.y - c.y) / rayLen, cdh = (aimPoint.h - c.h) / rayLen;
        let lpx = -cdy, lpy = cdx;
        const lpl = Math.hypot(lpx, lpy);
        if (lpl > 1e-6) { lpx /= lpl; lpy /= lpl; } else { lpx = 1; lpy = 0; }
        const probes = [
            { x: c.x, y: c.y, h: c.h - 0.12 },
            { x: c.x, y: c.y, h: c.h + 0.08 }
        ];
        if (lateral) {
            probes.push(
                { x: c.x + lpx * 0.06, y: c.y + lpy * 0.06, h: c.h },
                { x: c.x - lpx * 0.06, y: c.y - lpy * 0.06, h: c.h }
            );
        }
        for (const p of probes) {
            if (materialById(store.get(Math.floor(p.x), Math.floor(p.y), Math.floor(p.h))).solid) return false;
            const pr = castRay(store, p, { x: p.x + cdx * probeDist, y: p.y + cdy * probeDist, h: p.h + cdh * probeDist }, { blocks, shapedVehicles: true });
            if (pr.hit) return false;
        }
        return true;
    };

    let bestFallback = null, firstCenterClear = null;
    const evalCand = (anchor, c, tier, lateral = true) => {
        if (!validPos(anchor, c)) return null;
        const r = castRay(store, c, aimPoint, { blocks, shapedVehicles: true });
        const hitT = r.hit ? r.t : r.length;
        const rem = Math.max(0, r.length - hitT);
        const centerClear = !r.hit || rem <= 0.18;
        const clear = centerClear && hasLocalClearance(c, r.length, lateral);
        if (centerClear && !firstCenterClear) firstCenterClear = c;
        const ev = { c, clear, centerClear, hitT, rem, tier };
        if (!bestFallback || rem < bestFallback.rem - 1e-4 || (Math.abs(rem - bestFallback.rem) <= 1e-4 && tier < bestFallback.tier)) {
            bestFallback = ev;
        }
        return ev;
    };

    const baseEv = evalCand(base, base, 0);
    if (baseEv?.clear) return base;
    const baseRem = baseEv ? baseEv.rem : Infinity;

    const tier1 = [
        { x: base.x, y: base.y, h: highH, lean: 'over', side: 'right' },
        { x: base.x + fx * 0.42, y: base.y + fy * 0.42, h: highH, lean: 'over', side: 'right' }
    ];
    const hx = Math.floor(base.x + fx * 0.78), hy = Math.floor(base.y + fy * 0.78);
    if ((hx !== u.x || hy !== u.y) && materialById(store.get(hx, hy, u.z + 1)).solid && !materialById(store.get(hx, hy, u.z + 2)).solid) {
        tier1.push({ x: base.x + fx * 0.78, y: base.y + fy * 0.78, h: highH, lean: 'over', side: 'right' });
    }
    for (const c of tier1) if (evalCand(base, c, 1)?.clear) return c;

    const cardinals = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dy] of cardinals) {
        if (dx * fx + dy * fy <= 0.15) continue;
        const nx = u.x + dx, ny = u.y + dy;
        if (materialById(store.get(nx, ny, u.z + 2)).solid) continue;
        const isWin = materialById(store.get(nx, ny, u.z + 1)).solid
            || store.get(nx, ny, u.z + 2) === MAT.glass
            || !!store.windowOpenings?.has(`${nx},${ny},${u.z}`);
        if (!isWin || occupied?.(nx, ny, u.z)) continue;
        const side = (dx * rx + dy * ry) < -0.1 ? 'left' : 'right';
        const px = -dy, py = dx;
        for (const h of [u.z + 1 + 1.52, u.z + 1 + 1.62, base.h]) {
            for (const fwd of [0.65, 0.92, 1.18, 1.32]) {
                const c = { x: u.x + 0.5 + dx * fwd, y: u.y + 0.5 + dy * fwd, h, lean: 'over', side };
                if (evalCand(base, c, 1.5)?.clear) return c;
            }
            for (const lat of [0.28, -0.28]) {
                for (const fwd of [0.92, 1.18]) {
                    const c = { x: u.x + 0.5 + dx * fwd + px * lat, y: u.y + 0.5 + dy * fwd + py * lat, h, lean: 'over', side };
                    if (evalCand(base, c, 1.5)?.clear) return c;
                }
            }
        }
    }

    for (const h of [base.h, highH]) {
        for (const s of [0.35, -0.35, 0.55, -0.55]) {
            const side = s > 0 ? 'right' : 'left';
            const c = Math.abs(s) <= 0.4
                ? { x: clampTile(base.x + rx * s, u.x), y: clampTile(base.y + ry * s, u.y), h, lean: side, side }
                : { x: base.x + rx * s, y: base.y + ry * s, h, lean: side, side };
            if (evalCand(base, c, 2)?.clear) return c;
        }
        for (const s of [0.34, -0.34]) {
            const side = s > 0 ? 'right' : 'left';
            const c = { x: clampTile(base.x + fx * 0.28 + rx * s, u.x), y: clampTile(base.y + fy * 0.28 + ry * s, u.y), h, lean: side, side };
            if (evalCand(base, c, 2)?.clear) return c;
        }
    }

    if (allowStepOut) {
        for (const t of stepOutTiles(store, u, aimPoint, { occupied })) {
            const step = t.via ? { x: t.x, y: t.y, z: t.z, via: t.via } : { x: t.x, y: t.y, z: t.z };
            const shH = t.z + 1 + SHOULDER, hiH = t.z + 1 + 1.58;
            const center = { x: t.x + 0.5, y: t.y + 0.5, h: shH, lean: `step-${t.side}`, side: t.side, step };
            if (evalCand(center, center, 3, false)?.clear) return center;
            const hiCenter = { ...center, h: hiH };
            if (evalCand(center, hiCenter, 3.1, false)?.clear) return hiCenter;
            const sign = t.side === 'right' ? 1 : -1;
            const mkEdge = (ox, oy, h) => ({
                x: clampTile(t.x + 0.5 + ox, t.x),
                y: clampTile(t.y + 0.5 + oy, t.y),
                h, lean: `step-${t.side}`, side: t.side, step
            });
            const edges = [
                mkEdge(rx * sign * 0.36, ry * sign * 0.36, shH),
                mkEdge(-rx * sign * 0.36, -ry * sign * 0.36, shH),
                mkEdge(fx * 0.34 + rx * sign * 0.34, fy * 0.34 + ry * sign * 0.34, shH),
                mkEdge(fx * 0.36, fy * 0.36, shH),
                mkEdge(rx * sign * 0.36, ry * sign * 0.36, hiH)
            ];
            for (const c of edges) if (evalCand(center, c, 3.2)?.clear) return c;
        }
    }

    if (firstCenterClear) return firstCenterClear;
    if (bestFallback && bestFallback.rem < baseRem - 0.75) return bestFallback.c;
    return base;
}

export function occupiedBy(battle, self) {
    if (battle.occupant) return (x, y, z) => { const o = battle.occupant(x, y, z); return !!o && o !== self; };
    return (x, y, z) => (battle.units || []).some(o => o !== self && alive(o) && o.x === x && o.y === y && o.z === z);
}

function basis(d) {
    const up = Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const u = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]];
    const ul = Math.hypot(...u); u[0] /= ul; u[1] /= ul; u[2] /= ul;
    const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    return { u, v };
}

export const INNER_RING_RATIO = 0.5;

export function sampleConeRay(dir, spreadDeg, rng, frame = basis(dir)) {
    const u = rng.next(), inner = u < 0.5;
    const r2 = INNER_RING_RATIO * INNER_RING_RATIO;
    const frac = inner ? INNER_RING_RATIO * Math.sqrt(u * 2) : Math.sqrt(r2 + (1 - r2) * ((u - 0.5) * 2));
    const phi = rng.next() * Math.PI * 2, rho = Math.tan(spreadDeg * DEG) * frac;
    const d = [dir[0] + (frame.u[0] * Math.cos(phi) + frame.v[0] * Math.sin(phi)) * rho,
        dir[1] + (frame.u[1] * Math.cos(phi) + frame.v[1] * Math.sin(phi)) * rho,
        dir[2] + (frame.u[2] * Math.cos(phi) + frame.v[2] * Math.sin(phi)) * rho];
    const l = Math.hypot(...d);
    return { dir: [d[0] / l, d[1] / l, d[2] / l], inner };
}

export function sampleCone(dir, spreadDeg, rng, frame = basis(dir)) {
    return sampleConeRay(dir, spreadDeg, rng, frame).dir;
}

export function recoilFrame(dir) {
    let rx = dir[1], ry = -dir[0], rl = Math.hypot(rx, ry);
    if (rl < 1e-6) { rx = 1; ry = 0; rl = 1; }
    const right = [rx / rl, ry / rl, 0];
    const ux = right[1] * dir[2] - right[2] * dir[1];
    const uy = right[2] * dir[0] - right[0] * dir[2];
    const uz = right[0] * dir[1] - right[1] * dir[0];
    const ul = Math.hypot(ux, uy, uz) || 1;
    return { right, up: [ux / ul, uy / ul, uz / ul] };
}

export function recoilStability(shooter, { highGround = false } = {}) {
    let mult = 1 / Math.max(0.45, shooter?.accuracy ?? 0.85);
    const arms = ['armL', 'armR'].filter(p => shooter?.parts?.[p]?.disabled).length;
    if (arms === 1) mult *= 1.25;
    else if (arms >= 2) mult *= 1.6;
    if (shooter?.statuses) {
        if (hasStatus(shooter, 'suppressed')) mult *= 1.3;
        if (hasStatus(shooter, 'panicked')) mult *= 1.35;
        if (hasStatus(shooter, 'staggered')) mult *= 1.2;
    }
    if (shooter?.buffs?.deadeye) mult *= 0.8;
    if (highGround) mult *= 0.85;
    return Math.max(0.55, Math.min(2.2, mult));
}

export const zeroFor = (w, dist) => Math.max(w.range || 0, Math.min(w.maxRange || Infinity, dist + 0.5));
export function ballisticDropAt(dist, velocity, zeroRange = 0) {
    if (!velocity || velocity <= 0 || dist <= zeroRange) return 0;
    const s = (dist - zeroRange) / (velocity / 100);
    return 0.5 * (B.ballisticDropG || 0.14) * s * s;
}

export function sampleSalvoRay(dir, baseSpread, weapon, roundIndex, rng, { heat = 0, stability = 1, frame = null } = {}) {
    const k = Math.max(0, roundIndex + (heat || 0));
    const rec = weapon?.recoil || { climb: 0, drift: 0, bloom: 0 };
    const climbDeg = k * (rec.climb || 0) * (B.recoilClimbMult || 1) * stability;
    const driftDeg = k > 0 ? (rng.next() * 2 - 1) * (rec.drift || 0) * Math.sqrt(k) * (B.recoilDriftMult || 1) * stability : 0;
    const roundSpread = Math.max(0.08, baseSpread + k * (rec.bloom || 0) * (B.recoilBloomMult || 1) * stability);
    const f = frame || recoilFrame(dir);
    const tc = Math.tan(climbDeg * DEG), td = Math.tan(driftDeg * DEG);
    const rx = dir[0] + f.up[0] * tc + f.right[0] * td;
    const ry = dir[1] + f.up[1] * tc + f.right[1] * td;
    const rz = dir[2] + f.up[2] * tc + f.right[2] * td;
    const rl = Math.hypot(rx, ry, rz) || 1;
    const recoilDir = [rx / rl, ry / rl, rz / rl];
    const sampled = sampleConeRay(recoilDir, roundSpread, rng);
    return { dir: sampled.dir, inner: sampled.inner, climbDeg, driftDeg, roundSpread, recoilDir };
}

export function ballisticProfile(shooter, weapon, aimPoint, { spread, rounds = 1, heat = shooter?.recoilHeat || 0, muzzle = null, highGround = false } = {}) {
    const built = weaponBuild(shooter, weapon);
    const o = muzzle || { x: (shooter?.x ?? 0) + 0.5, y: (shooter?.y ?? 0) + 0.5, h: (shooter?.z ?? 0) + 1 + SHOULDER };
    const dist = Math.hypot(aimPoint.x - o.x, aimPoint.y - o.y, aimPoint.h - o.h);
    const rec = built.recoil || { climb: 0, drift: 0, bloom: 0 };
    const stab = recoilStability(shooter, { highGround });
    const maxK = Math.max(0, (rounds - 1) + heat);
    const finalSpread = Math.max(0.08, spread + maxK * (rec.bloom || 0) * (B.recoilBloomMult || 1) * stab);
    const totalClimbDeg = maxK * (rec.climb || 0) * (B.recoilClimbMult || 1) * stab;
    const maxDriftDeg = maxK > 0 ? (rec.drift || 0) * Math.sqrt(maxK) * (B.recoilDriftMult || 1) * stab : 0;
    const dropMeters = ballisticDropAt(dist, built.velocity || 0, zeroFor(built, dist));
    return {
        baseSpread: +spread.toFixed(2),
        finalSpread: +finalSpread.toFixed(2),
        totalClimbDeg: +totalClimbDeg.toFixed(2),
        maxDriftDeg: +maxDriftDeg.toFixed(2),
        dropMeters: +dropMeters.toFixed(2),
        velocity: built.velocity || 0,
        zeroRange: built.range || 0,
        rounds,
        heat: +heat.toFixed(2),
        distance: +dist.toFixed(1),
        stabilityMult: +stab.toFixed(2)
    };
}

export function crossingCost(store, x, y, z, normal, d) {
    const m = materialById(store.get(x, y, z));
    const r = m.resistance ?? Infinity;
    if (!Number.isFinite(r)) return Infinity;
    const cos = normal ? Math.abs(d[0] * normal[0] + d[1] * normal[1] + d[2] * normal[2]) : 1;
    return r / Math.max(0.5, cos);
}
const MAX_PIERCE = 6;
export function traceProjectile(battle, o, d, maxDist, { ignore = null, energy = 0, velocity = 0, zeroRange = 0, phase = 0 } = {}) {
    const store = battle.store;
    const glass = [], pierced = [];
    const scaleAt = t => { if (!energy) return 1; let left = energy; for (const p of pierced) if (p.t < t) left -= p.cost; return Math.max(0.25, left / energy); };
    const upTo = t => ({ glass: glass.filter(g => g[3] < t), pierced: pierced.filter(p => p.t < t) });
    const traceFlat = (originPt, dir, distLimit, tOffset, startE, skipFirst) => {
        const origArr = [originPt.x, originPt.y, originPt.h];
        const at = t => ({ x: originPt.x + dir[0] * t, y: originPt.y + dir[1] * t, h: originPt.h + dir[2] * t });
        const end = at(distLimit);
        let start = 0, e = startE, stop = null;
        for (let seg = 0; seg <= MAX_PIERCE; seg++) {
            const from = at(start);
            if (seg === 0) {
                const sx = Math.floor(from.x), sy = Math.floor(from.y), sz = Math.floor(from.h);
                if (materialById(store.get(sx, sy, sz)).shatters) glass.push([sx, sy, sz, tOffset]);
            }
            const r = castRay(store, from, end, {
                skipStart: skipFirst && seg === 0,
                blocks: (s, x, y, z) => materialById(s.get(x, y, z)).projectile === 'block',
                shapedVehicles: true,
                visit: (x, y, z, t) => {
                    if (materialById(store.get(x, y, z)).shatters) {
                        let exit = distLimit;
                        [x, y, z].forEach((c, i) => { if (dir[i]) exit = Math.min(exit, ((dir[i] > 0 ? c + 1 : c) - origArr[i]) / dir[i]); });
                        const hit = intersectCellShape(store, x, y, z, origArr, dir, start + t, exit);
                        if (hit) glass.push([x, y, z, tOffset + hit.t]);
                    }
                }
            });
            if (!r.hit) break;
            const tHit = start + r.t, v = r.hit;
            const crossing = crossingCost(store, v.x, v.y, v.z, r.normal, dir), cost = phase ? Math.min(phase, crossing) : crossing;
            if (seg < MAX_PIERCE && e > cost) {
                let exit = distLimit;
                if (r.exit != null) exit = start + r.exit;
                else [v.x, v.y, v.z].forEach((c, i) => { if (dir[i]) exit = Math.min(exit, ((dir[i] > 0 ? c + 1 : c) - origArr[i]) / dir[i]); });
                pierced.push({ x: v.x, y: v.y, z: v.z, t: tOffset + tHit, cost, before: e });
                e -= cost;
                start = Math.max(exit, tHit) + 1e-4;
                if (start >= distLimit) break;
                continue;
            }
            stop = { voxel: v, t: tHit, point: at(tHit) };
            break;
        }
        const voxT = stop ? stop.t : distLimit;
        let best = null;
        for (const u of battle.units) {
            if (!alive(u) || (Array.isArray(ignore) ? ignore.includes(u.id) : u.id === ignore)) continue;
            const h = rayUnit(originPt, dir, u, voxT, store);
            if (h && h.t < (best?.t ?? Infinity)) best = { unit: u, part: h.part, t: h.t };
        }
        return { best, stop, end, endE: e, at };
    };

    if (!velocity || maxDist <= zeroRange) {
        const res = traceFlat(o, d, maxDist, 0, energy, true);
        if (res.best) return { kind: 'unit', unit: res.best.unit, part: res.best.part, t: res.best.t, point: res.at(res.best.t), drop: 0, scale: scaleAt(res.best.t), ...upTo(res.best.t) };
        if (res.stop) return { kind: 'voxel', voxel: res.stop.voxel, t: res.stop.t, point: res.stop.point, drop: 0, scale: scaleAt(res.stop.t), ...upTo(res.stop.t) };
        return { kind: 'none', t: maxDist, point: res.end, drop: 0, scale: scaleAt(maxDist), glass, pierced };
    }

    const segs = [];
    if (zeroRange > 0) segs.push([0, Math.min(zeroRange, maxDist)]);
    for (let s = Math.min(zeroRange, maxDist); s < maxDist - 1e-6; s += 4) segs.push([s, Math.min(maxDist, s + 4)]);
    const ptAt = s => ({ x: o.x + d[0] * s, y: o.y + d[1] * s, h: o.h + d[2] * s - ballisticDropAt(s, velocity, zeroRange) });
    const arc = [{ x: o.x, y: o.y, h: o.h }];
    let curE = energy;
    for (let si = 0; si < segs.length; si++) {
        const [s0, s1] = segs[si];
        const p0 = ptAt(s0), p1 = ptAt(s1);
        const cdv = [p1.x - p0.x, p1.y - p0.y, p1.h - p0.h], segDist = Math.hypot(...cdv);
        if (segDist < 1e-6) continue;
        const cd = cdv.map(c => c / segDist);
        const res = traceFlat(p0, cd, segDist, s0, curE, si === 0);
        curE = res.endE;
        if (res.best) {
            const tGlobal = s0 + (res.best.t / segDist) * (s1 - s0);
            const point = res.at(res.best.t);
            arc.push(point);
            return { kind: 'unit', unit: res.best.unit, part: res.best.part, t: tGlobal, point, arc, drop: ballisticDropAt(tGlobal, velocity, zeroRange), scale: scaleAt(tGlobal), ...upTo(tGlobal) };
        }
        if (res.stop) {
            const tGlobal = s0 + (res.stop.t / segDist) * (s1 - s0);
            arc.push(res.stop.point);
            return { kind: 'voxel', voxel: res.stop.voxel, t: tGlobal, point: res.stop.point, arc, drop: ballisticDropAt(tGlobal, velocity, zeroRange), scale: scaleAt(tGlobal), ...upTo(tGlobal) };
        }
        arc.push(p1);
    }
    return { kind: 'none', t: maxDist, point: arc[arc.length - 1], arc, drop: ballisticDropAt(maxDist, velocity, zeroRange), scale: scaleAt(maxDist), glass, pierced };
}

export function aimPointOf(battle, aim) {
    if (aim.point) return aim.point;
    const u = battle.unit(aim.unitId);
    return partCentre(u, aim.part || 'torso');
}

export function projectileHitDamage(unit, part, rawAmount, { pierce = 0, headMult = 1, flankMult = 1, minShare = B.armorMinDamage || 0 } = {}) {
    const raw = Math.round(rawAmount * headMult * flankMult);
    if (raw <= 0) return 0;
    const armor = Math.max(0, partArmor(unit, part) - (pierce || 0));
    return Math.max(0, raw - armor, Math.ceil(raw * minShare));
}

export function traceCenterTrajectory(battle, shooter, muzzle, aimPoint, weapon, { heat = shooter?.recoilHeat || 0, highGround = false } = {}) {
    const built = shooter ? weaponBuild(shooter, weapon) : weapon;
    const dv = [aimPoint.x - muzzle.x, aimPoint.y - muzzle.y, aimPoint.h - muzzle.h];
    const dist = Math.hypot(...dv);
    if (dist < 1e-6) return null;
    let dir = dv.map(c => c / dist);
    if (heat > 0 && built.recoil?.climb) {
        const climbDeg = heat * built.recoil.climb * (B.recoilClimbMult || 1) * recoilStability(shooter, { highGround });
        const f = recoilFrame(dir);
        const tc = Math.tan(climbDeg * DEG);
        const rx = dir[0] + f.up[0] * tc, ry = dir[1] + f.up[1] * tc, rz = dir[2] + f.up[2] * tc;
        const rl = Math.hypot(rx, ry, rz) || 1;
        dir = [rx / rl, ry / rl, rz / rl];
    }
    const res = traceProjectile(battle, muzzle, dir, traceDistance(built, battle.store), {
        ignore: shooter?.id ?? null,
        energy: built.energy || 0,
        velocity: built.velocity || 0,
        zeroRange: zeroFor(built, dist),
        phase: built.phase || 0
    });
    return { ...res, muzzle };
}

export function estimateShot(battle, shooter, aim, { weapon, spread, rounds = null, fireMode: requestedMode = null, samples = 96, muzzle = null, allowStepOut = true, suppress = false } = {}) {
    const built = weaponBuild(shooter, weapon);
    const target = aimPointOf(battle, aim);
    const o = muzzle || chooseMuzzle(battle.store, shooter, target, { occupied: occupiedBy(battle, shooter), allowStepOut });
    const dv = [target.x - o.x, target.y - o.y, target.h - o.h];
    const dist = Math.hypot(...dv) || 1;
    const dir = dv.map(c => c / dist);
    const fm = resolveFireMode(shooter, built, requestedMode);
    const maxDist = traceDistance(built, battle.store);
    const pellets = built.pellets || 1;
    const roundsCount = Math.max(1, rounds ?? (shooter.ammo ? Math.max(1, roundsFor(shooter, built, fm)) : 1));
    const perRoundProj = pellets > 1 ? pellets : (built.projectiles || 1);
    const totalProjectiles = roundsCount * perRoundProj;
    const heat = shooter.recoilHeat || 0;
    const aimHighGround = aim.unitId
        ? shooter.z - (battle.unit?.(aim.unitId)?.z ?? shooter.z) >= 2
        : (target.h - o.h) <= -2;
    const centerTrace = traceCenterTrajectory(battle, shooter, o, target, built, { heat: 0, highGround: aimHighGround });
    const initHighGround = aim.unitId
        ? shooter.z - (battle.unit?.(aim.unitId)?.z ?? shooter.z) >= 2
        : (centerTrace?.kind === 'unit' && foes(centerTrace.unit, shooter))
            ? shooter.z - centerTrace.unit.z >= 2
            : aimHighGround;
    const stability = recoilStability(shooter, { highGround: initHighGround });
    const rng = createRng(hashString(`${shooter.id}:${shooter.x},${shooter.y},${shooter.z}:${target.x.toFixed(2)},${target.y.toFixed(2)},${target.h.toFixed(2)}:${spread.toFixed(3)}:${built.id}:${fm}:${heat}`));
    const frame = recoilFrame(dir);
    const salvos = samples >= 32 ? Math.max(12, Math.ceil(samples / totalProjectiles)) : Math.max(4, Math.ceil(samples / totalProjectiles));
    const totalRays = salvos * totalProjectiles;
    const byUnit = new Map();
    const ensureRec = u => {
        let rec = byUnit.get(u.id);
        if (!rec) {
            rec = {
                unit: u, hits: 0, innerHits: 0, round0Hits: 0, through: 0, hitScaleSum: 0,
                damageSum: 0, salvoHits: 0, lethalSalvos: 0,
                parts: { head: 0, torso: 0, armL: 0, armR: 0, legs: 0 },
                partDamage: { head: 0, torso: 0, armL: 0, armR: 0, legs: 0 },
                disableSalvos: { head: 0, torso: 0, armL: 0, armR: 0, legs: 0 }
            };
            byUnit.set(u.id, rec);
        }
        return rec;
    };
    let cover = 0, friendly = 0, other = 0, miss = 0;
    const dmgK = suppress ? 0.5 : 1;
    for (let s = 0; s < salvos; s++) {
        const salvoDmg = new Map();
        const salvoPartDmg = new Map();
        const salvoHitUnits = new Set();
        for (let rIdx = 0; rIdx < roundsCount; rIdx++) {
            const sr = sampleSalvoRay(dir, spread, built, rIdx, rng, { heat, stability, frame });
            for (let pIdx = 0; pIdx < perRoundProj; pIdx++) {
                const sampled = perRoundProj === 1 ? sr : sampleConeRay(sr.recoilDir, sr.roundSpread, rng);
                const res = traceProjectile(battle, o, sampled.dir, maxDist, { ignore: shooter.id, energy: built.energy || 0, velocity: built.velocity || 0, zeroRange: zeroFor(built, dist), phase: built.phase || 0 });
                if (res.kind === 'unit') {
                    if (!foes(res.unit, shooter)) {
                        friendly++;
                    } else {
                        const rec = ensureRec(res.unit);
                        rec.hits++;
                        if (sampled.inner) rec.innerHits++;
                        if (rIdx === 0) rec.round0Hits++;
                        rec.parts[res.part]++;
                        if (res.pierced.length) rec.through++;
                        rec.hitScaleSum += res.scale ?? 1;
                        const headK = res.part === 'head' && !res.unit.drone ? B.headshotMult : 1;
                        const flankFrom = o.step || shooter;
                        const hitFlanked = coverAgainst(battle.store, res.unit.x, res.unit.y, res.unit.z, flankFrom.x, flankFrom.y, flankFrom.z) === COVER.NONE;
                        const flankK = hitFlanked ? (B.flankExposureMult || 1) : 1;
                        const baseDmg = projectileDamage(built, res.t, pIdx) * dmgK * (res.scale ?? 1);
                        const dealt = projectileHitDamage(res.unit, res.part, baseDmg, { pierce: built.pierce, headMult: headK, flankMult: flankK });
                        rec.damageSum += dealt;
                        rec.partDamage[res.part] += dealt;
                        salvoHitUnits.add(res.unit.id);
                        salvoDmg.set(res.unit.id, (salvoDmg.get(res.unit.id) || 0) + dealt);
                        let pd = salvoPartDmg.get(res.unit.id);
                        if (!pd) { pd = { head: 0, torso: 0, armL: 0, armR: 0, legs: 0 }; salvoPartDmg.set(res.unit.id, pd); }
                        pd[res.part] += dealt;
                    }
                } else if (res.kind === 'voxel' && res.t < dist - 0.3) {
                    cover++;
                } else {
                    miss++;
                }
            }
        }
        for (const uid of salvoHitUnits) {
            const rec = byUnit.get(uid);
            rec.salvoHits++;
            if ((salvoDmg.get(uid) || 0) >= rec.unit.hp) rec.lethalSalvos++;
            const pd = salvoPartDmg.get(uid);
            if (pd) {
                for (const part of ['head', 'armL', 'armR', 'legs']) {
                    const hp = rec.unit.parts?.[part]?.hp ?? 0;
                    if (hp > 0 && pd[part] >= hp) rec.disableSalvos[part]++;
                }
            }
        }
    }
    let focusUnit = aim.unitId ? (battle.unit?.(aim.unitId) || null) : null;
    if (!focusUnit) {
        if (byUnit.size) {
            const ranked = [...byUnit.values()].sort((a, b) =>
                (b.hits - a.hits)
                || ((b.unit.id === centerTrace?.unit?.id ? 1 : 0) - (a.unit.id === centerTrace?.unit?.id ? 1 : 0))
                || (Math.hypot(a.unit.x + 0.5 - o.x, a.unit.y + 0.5 - o.y) - Math.hypot(b.unit.x + 0.5 - o.x, b.unit.y + 0.5 - o.y))
            );
            focusUnit = ranked[0].unit;
        } else if (centerTrace?.kind === 'unit' && foes(centerTrace.unit, shooter)) {
            focusUnit = centerTrace.unit;
        }
    }
    for (const rec of byUnit.values()) {
        if (!focusUnit || rec.unit.id !== focusUnit.id) other += rec.hits;
    }
    const focusRec = focusUnit ? (byUnit.get(focusUnit.id) || null) : null;
    const f = n => n / totalRays;
    const hit = focusRec ? f(focusRec.hits) : 0;
    const innerHit = focusRec ? f(focusRec.innerHits) : 0;
    const firstRoundHit = focusRec ? focusRec.round0Hits / (salvos * perRoundProj) : 0;
    const anyHit = focusRec ? focusRec.salvoHits / salvos : 0;
    const directHit = focusRec ? f(focusRec.hits - focusRec.through) : 0;
    const effectiveHit = focusRec ? f(focusRec.hitScaleSum) : 0;
    const throughCover = focusRec && focusRec.hits ? focusRec.through / focusRec.hits : 0;
    const parts = Object.fromEntries(['head', 'torso', 'armL', 'armR', 'legs'].map(k => [k, focusRec ? f(focusRec.parts[k]) : 0]));
    const topPart = focusRec ? Object.entries(focusRec.parts).sort((a, b) => b[1] - a[1])[0] : null;
    const focusPart = aim.part
        || (focusUnit && centerTrace?.kind === 'unit' && centerTrace.unit.id === focusUnit.id ? centerTrace.part : null)
        || (topPart && topPart[1] > 0 ? topPart[0] : null)
        || 'torso';
    const flankFrom = o.step || shooter;
    const focusFlanked = focusUnit && foes(focusUnit, shooter)
        ? coverAgainst(battle.store, focusUnit.x, focusUnit.y, focusUnit.z, flankFrom.x, flankFrom.y, flankFrom.z) === COVER.NONE
        : false;
    const expectedDamage = focusRec ? Math.round(focusRec.damageSum / salvos) : 0;
    const expectedPartDamage = focusRec ? Math.round((focusRec.partDamage[focusPart] || 0) / salvos) : 0;
    const lethalChance = focusUnit && focusRec ? focusRec.lethalSalvos / salvos : 0;
    const disableChance = focusUnit && focusRec && focusPart !== 'torso' ? (focusRec.disableSalvos[focusPart] || 0) / salvos : 0;
    const hitPt = focusUnit ? partCentre(focusUnit, focusPart) : target;
    const hitDist = Math.hypot(hitPt.x - o.x, hitPt.y - o.y, hitPt.h - o.h);
    const bullet = bulletDamageSummary(built, hitDist, {
        rounds: roundsCount,
        suppress,
        armor: focusUnit ? partArmor(focusUnit, focusPart) : 0,
        headMult: focusUnit && focusPart === 'head' && !focusUnit.drone ? B.headshotMult : 1,
        flankMult: focusFlanked ? (B.flankExposureMult || 1) : 1
    });
    const recoil = ballisticProfile(shooter, built, focusUnit ? hitPt : target, { spread, rounds: roundsCount, heat, muzzle: o, highGround: !!(focusUnit && shooter.z - focusUnit.z >= 2) });
    return {
        hit, innerHit, firstRoundHit, anyHit, directHit, effectiveHit, cover: f(cover), throughCover, friendly: f(friendly), other: f(other), miss: f(miss),
        parts,
        partHit: aim.part ? parts[aim.part] : focusUnit ? parts[focusPart] : hit,
        expectedHits: hit * totalProjectiles, expectedDamage, expectedPartDamage,
        lethalChance, disableChance,
        flanked: focusFlanked, headshotMult: focusPart === 'head' ? B.headshotMult : 1,
        targetId: focusUnit?.id || null, targetPart: focusUnit ? focusPart : null,
        rounds: roundsCount, totalProjectiles, distance: focusUnit ? hitDist : dist, spread, recoil, dropMeters: recoil.dropMeters,
        bullet, centerTrace, muzzle: o, lean: o.lean || null
    };
}
export const estimateShotTelemetry = estimateShot;

export function evaluateBallisticShot(battle, shooter, target, weapon, { from = shooter, at = target, reaction = false, breach = false, fireMode = null, samples = 16, part = 'torso' } = {}) {
    const wObj = typeof weapon === 'string' ? weapon : weapon;
    if (!wObj || !shooter || !target) return { hitRate: 0, directHitRate: 0, effectiveHitRate: 0, expectedDamage: 0, coverBlocked: 1, throughCover: 0, flanked: false, recoil: null, dropMeters: 0, spread: 0, fireMode: 'single', rounds: 1 };
    const fm = fireMode || resolveFireMode(shooter, wObj);
    const cache = battle._ballisticCache ||= { seq: -1, map: new Map() };
    if (cache.seq !== battle.seq) { cache.seq = battle.seq; cache.map.clear(); }
    const key = `${shooter.id}:${from.x},${from.y},${from.z}->${target.id}:${at.x},${at.y},${at.z}:${wObj.id}:${fm}:${part}:${reaction ? 1 : 0}:${breach ? 1 : 0}:${samples}`;
    if (cache.map.has(key)) return cache.map.get(key);
    const sProxy = from === shooter ? shooter : { ...shooter, x: from.x, y: from.y, z: from.z };
    const tProxy = at === target ? target : { ...target, x: at.x, y: at.y, z: at.z };
    const bProxy = (from === shooter && at === target) || !battle.units
        ? battle
        : Object.assign(Object.create(Object.getPrototypeOf(battle)), battle, {
            units: battle.units.map(x => x.id === target.id ? tProxy : x.id === shooter.id ? sProxy : x),
            unit: id => id === target.id ? tProxy : id === shooter.id ? sProxy : battle.unit(id)
        });
    const pt = partCentre(tProxy, part);
    const { spread } = bProxy.spreadFor
        ? bProxy.spreadFor(sProxy, wObj, pt, { reaction, breach, target: tProxy, fireMode: fm })
        : { spread: wObj.spread || 1.5 };
    const est = estimateShot(bProxy, sProxy, { unitId: target.id, part }, { weapon: wObj, spread, fireMode: fm, samples });
    const out = {
        hitRate: est.hit,
        directHitRate: est.directHit,
        effectiveHitRate: est.effectiveHit,
        innerHit: est.innerHit,
        expectedDamage: est.expectedDamage,
        coverBlocked: est.cover,
        throughCover: est.throughCover,
        flanked: est.flanked,
        recoil: est.recoil,
        dropMeters: est.dropMeters,
        spread: est.spread,
        fireMode: fm,
        rounds: est.rounds
    };
    cache.map.set(key, out);
    return out;
}

export function resolveAimPoint(battle, shooter, origin, point, maxDist = 60, { skip = 1.2 } = {}) {
    const dv = [point.x - origin.x, point.y - origin.y, point.h - origin.h], len = Math.hypot(...dv);
    if (len < 1e-6) return point;
    const d = dv.map(c => c / len), start = { x: origin.x + d[0] * skip, y: origin.y + d[1] * skip, h: origin.h + d[2] * skip };
    const res = traceProjectile(battle, start, d, Math.max(1, maxDist - skip), { ignore: shooter?.id ?? null, energy: 0 });
    return res.kind === 'none' ? point : { x: res.point.x, y: res.point.y, h: res.point.h };
}

export function aimedUnit(battle, shooter, point, filter = null) {
    let best = null, bd = 1.1;
    for (const t of battle.units) {
        if (!alive(t) || !foes(t, shooter) || (filter && !filter(t))) continue;
        const c = partCentre(t, 'torso'), d = Math.hypot(c.x - point.x, c.y - point.y, (c.h - point.h) * 0.6);
        if (d < bd) { bd = d; best = t; }
    }
    return best;
}

export function stickyAim(battle, shooter, origin, point, { filter = null, maxDeg = 3, maxOffset = 0.6 } = {}) {
    const dv = [point.x - origin.x, point.y - origin.y, point.h - origin.h], L = Math.hypot(...dv);
    if (L < 1e-6) return null;
    const d = dv.map(c => c / L);
    let best = null;
    for (const t of battle.units) {
        if (!alive(t) || !foes(t, shooter) || (filter && !filter(t))) continue;

        for (const part of t.drone ? ['torso'] : ['torso', 'head', 'legs', 'armL', 'armR']) {
            if (t.parts?.[part]?.disabled && part !== 'torso') continue;
            const c = partCentre(t, part), v = [c.x - origin.x, c.y - origin.y, c.h - origin.h], along = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
            if (along <= 0.5) continue;
            const off = Math.hypot(v[0] - d[0] * along, v[1] - d[1] * along, v[2] - d[2] * along);
            if (off > Math.max(maxOffset, along * Math.tan(maxDeg * Math.PI / 180))) continue;

            const m = chooseMuzzle(battle.store, shooter, c, { occupied: occupiedBy(battle, shooter) });
            const hit = castRay(battle.store, m, c, { blocks: (s, x, y, z) => materialById(s.get(x, y, z)).projectile === 'block', shapedVehicles: true });
            const blocked = !!hit.hit && hit.t < hit.length - 0.35;
            if (blocked) continue;
            const score = off / along;
            if (!best || score < best.score) best = { score, unit: t, part, point: c };
        }
    }
    return best;
}

export function partUnderRay(battle, shooter, origin, point, { filter = null } = {}) {
    const dv = [point.x - origin.x, point.y - origin.y, point.h - origin.h], L = Math.hypot(...dv);
    if (L < 1e-6) return null;
    const d = dv.map(c => c / L), reach = L + 1.5;
    const end = { x: origin.x + d[0] * reach, y: origin.y + d[1] * reach, h: origin.h + d[2] * reach };
    const cover = castRay(battle.store, origin, end, { blocks: (s, x, y, z) => materialById(s.get(x, y, z)).projectile === 'block', shapedVehicles: true });
    const maxT = cover.hit ? cover.t : reach;
    let best = null;
    for (const t of battle.units) {
        if (!alive(t) || !foes(t, shooter) || (filter && !filter(t))) continue;
        const hit = rayUnit(origin, d, t, maxT, battle.store);
        if (hit && (!best || hit.t < best.t)) best = { unit: t, part: hit.part, t: hit.t };
    }
    return best;
}

export function aimFriction(battle, shooter, origin, point, { filter = null, deg = 1.2, offset = 0.35, factor = 0.55 } = {}) {
    if (partUnderRay(battle, shooter, origin, point, { filter })) return factor;
    const dv = [point.x - origin.x, point.y - origin.y, point.h - origin.h], L = Math.hypot(...dv);
    if (L < 1e-6) return 1;
    const d = dv.map(c => c / L);
    for (const t of battle.units) {
        if (!alive(t) || !foes(t, shooter) || (filter && !filter(t))) continue;
        for (const part of ['torso', 'head']) {
            const c = partCentre(t, part), v = [c.x - origin.x, c.y - origin.y, c.h - origin.h], along = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
            if (along <= 0.5) continue;
            const off = Math.hypot(v[0] - d[0] * along, v[1] - d[1] * along, v[2] - d[2] * along);
            if (off <= Math.max(offset, along * Math.tan(deg * Math.PI / 180))) return factor;
        }
    }
    return 1;
}
