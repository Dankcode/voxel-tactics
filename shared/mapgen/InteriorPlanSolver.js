import { hashString } from '../util/Rng.js';

const unit = s => (hashString(s) >>> 0) / 4294967296;
const k2 = (x, y) => `${x},${y}`;

export function bayGridOf(w, d) { return { nbx: (w - 1) / 2, nby: (d - 1) / 2 }; }
export const bayCell = (i, j) => [1 + 2 * i, 1 + 2 * j];

export function placeCore(b, { seed, avoid = [], openPlan = false } = {}) {
    const { nbx, nby } = bayGridOf(b.w, b.d);
    if (nbx < 3 || nby < 2) throw Error(`interior.core: ${b.id} (${b.w}×${b.d}) cannot fit the 3×2-bay stair core`);
    let best = null;
    for (let cj = 0; cj <= nby - 2; cj++) for (let ci = 0; ci <= nbx - 3; ci++) {
        const bays = []; for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) bays.push([ci + i, cj + j]);
        if (bays.some(([i, j]) => avoid.some(([a, c]) => a === i && c === j))) continue;
        const margins = [ci, nbx - (ci + 3), cj, nby - (cj + 2)];
        const pinch = margins.filter(m => m === 1).length;
        const interiorEdges = margins.filter(m => m > 0).length;
        const centre = Math.hypot(ci + 1 - (nbx - 1) / 2, cj + 0.5 - (nby - 1) / 2);
        const variation = unit(`${seed}:${b.id}:core:${ci},${cj}`);
        const score = openPlan ? pinch * 4 + interiorEdges * 1.5 + variation
            : pinch * 0.15 + centre * 0.15 + 3 * variation;
        if (!best || score < best.score) best = { ci, cj, score };
    }
    if (!best) throw Error(`interior.core: ${b.id} (${b.w}×${b.d}) has no core position clear of its exits ${JSON.stringify(avoid)}`);
    return { ci: best.ci, cj: best.cj, x: 1 + 2 * best.ci, y: 1 + 2 * best.cj, layout: 'v3' };
}

export function coreStairCells(core) {
    const out = new Set();

    for (let i = 0; i <= 3; i++) out.add(k2(core.x + i, core.y));
    for (let i = 1; i <= 4; i++) out.add(k2(core.x + i, core.y + 2));
    return out;
}

const rectArea = r => (r.i1 - r.i0 + 1) * (r.j1 - r.j0 + 1);
const rectW = r => r.i1 - r.i0 + 1;
const rectH = r => r.j1 - r.j0 + 1;

function rectsAdjacent(a, b) {
    const xAdj = a.i1 + 1 === b.i0 || b.i1 + 1 === a.i0;
    const yAdj = a.j1 + 1 === b.j0 || b.j1 + 1 === a.j0;
    if (xAdj && Math.min(a.j1, b.j1) >= Math.max(a.j0, b.j0)) return true;
    if (yAdj && Math.min(a.i1, b.i1) >= Math.max(a.i0, b.i0)) return true;
    return false;
}

function mergeFullEdgePair(rects, hallRect) {
    let best = null;
    for (let a = 0; a < rects.length; a++) for (let c = a + 1; c < rects.length; c++) {
        const p = rects[a], q = rects[c];
        let merged = null;
        if (p.j0 === q.j0 && p.j1 === q.j1 && (p.i1 + 1 === q.i0 || q.i1 + 1 === p.i0)) {
            merged = { i0: Math.min(p.i0, q.i0), j0: p.j0, i1: Math.max(p.i1, q.i1), j1: p.j1 };
        } else if (p.i0 === q.i0 && p.i1 === q.i1 && (p.j1 + 1 === q.j0 || q.j1 + 1 === p.j0)) {
            merged = { i0: p.i0, j0: Math.min(p.j0, q.j0), i1: p.i1, j1: Math.max(p.j1, q.j1) };
        }
        if (merged) {
            const area = rectArea(merged);
            if (!best || area < best.area) best = { kind: 'pair', a, c, merged, area };
        }
    }
    if (best) {
        const next = rects.filter((_, idx) => idx !== best.a && idx !== best.c);
        next.push(best.merged);
        return { rects: next, hallRect };
    }
    if (hallRect) {
        let absorb = null;
        for (let a = 0; a < rects.length; a++) {
            const p = rects[a];
            let merged = null;
            if (p.j0 === hallRect.j0 && p.j1 === hallRect.j1 && (p.i1 + 1 === hallRect.i0 || hallRect.i1 + 1 === p.i0)) {
                merged = { i0: Math.min(p.i0, hallRect.i0), j0: hallRect.j0, i1: Math.max(p.i1, hallRect.i1), j1: hallRect.j1 };
            } else if (p.i0 === hallRect.i0 && p.i1 === hallRect.i1 && (p.j1 + 1 === hallRect.j0 || hallRect.j1 + 1 === p.j0)) {
                merged = { i0: hallRect.i0, j0: Math.min(p.j0, hallRect.j0), i1: hallRect.i1, j1: Math.max(p.j1, hallRect.j1) };
            }
            if (merged) {
                const area = rectArea(p);
                if (!absorb || area < absorb.area) absorb = { a, merged, area };
            }
        }
        if (absorb) return { rects: rects.filter((_, idx) => idx !== absorb.a), hallRect: absorb.merged };
    }
    return null;
}

function buildRectPartition(nbx, nby, core, targetCount, salt) {
    let hallRect = core ? { i0: core.ci, j0: core.cj, i1: core.ci + 2, j1: core.cj + 1 } : null;
    if (hallRect) {
        const total = nbx * nby;
        const canShrink = h => {
            const rem = total - rectArea(h);
            return rem >= Math.max(2, targetCount * 2);
        };
        if (hallRect.i0 === 1) {
            const next = { ...hallRect, i0: 0 };
            if (canShrink(next)) hallRect = next;
        }
        if (nbx - 1 - hallRect.i1 === 1) {
            const next = { ...hallRect, i1: nbx - 1 };
            if (canShrink(next)) hallRect = next;
        }
        if (hallRect.j0 === 1) {
            const next = { ...hallRect, j0: 0 };
            if (canShrink(next)) hallRect = next;
        }
        if (nby - 1 - hallRect.j1 === 1) {
            const next = { ...hallRect, j1: nby - 1 };
            if (canShrink(next)) hallRect = next;
        }
        const hallGrow = unit(`${salt}:hallgrow`);
        const canGrow = h => total - rectArea(h) >= Math.max(12, targetCount * 5);
        if (hallGrow < 0.2 && hallRect.i0 >= 2) {
            const next = { ...hallRect, i0: hallRect.i0 - 1 };
            if (canGrow(next)) hallRect = next;
        } else if (hallGrow >= 0.2 && hallGrow < 0.4 && nbx - 1 - hallRect.i1 >= 2) {
            const next = { ...hallRect, i1: hallRect.i1 + 1 };
            if (canGrow(next)) hallRect = next;
        } else if (hallGrow >= 0.4 && hallGrow < 0.55 && hallRect.j0 >= 2) {
            const next = { ...hallRect, j0: hallRect.j0 - 1 };
            if (canGrow(next)) hallRect = next;
        } else if (hallGrow >= 0.55 && hallGrow < 0.7 && nby - 1 - hallRect.j1 >= 2) {
            const next = { ...hallRect, j1: hallRect.j1 + 1 };
            if (canGrow(next)) hallRect = next;
        }
    }

    let rects = [];
    if (!hallRect) {
        rects.push({ i0: 0, j0: 0, i1: nbx - 1, j1: nby - 1 });
    } else {
        const cutFirst = unit(`${salt}:cutFirst`) < 0.5 ? 'h' : 'v';
        if (cutFirst === 'h') {
            if (hallRect.j0 > 0) rects.push({ i0: 0, j0: 0, i1: nbx - 1, j1: hallRect.j0 - 1 });
            if (hallRect.j1 < nby - 1) rects.push({ i0: 0, j0: hallRect.j1 + 1, i1: nbx - 1, j1: nby - 1 });
            if (hallRect.i0 > 0) rects.push({ i0: 0, j0: hallRect.j0, i1: hallRect.i0 - 1, j1: hallRect.j1 });
            if (hallRect.i1 < nbx - 1) rects.push({ i0: hallRect.i1 + 1, j0: hallRect.j0, i1: nbx - 1, j1: hallRect.j1 });
        } else {
            if (hallRect.i0 > 0) rects.push({ i0: 0, j0: 0, i1: hallRect.i0 - 1, j1: nby - 1 });
            if (hallRect.i1 < nbx - 1) rects.push({ i0: hallRect.i1 + 1, j0: 0, i1: nbx - 1, j1: nby - 1 });
            if (hallRect.j0 > 0) rects.push({ i0: hallRect.i0, j0: 0, i1: hallRect.i1, j1: hallRect.j0 - 1 });
            if (hallRect.j1 < nby - 1) rects.push({ i0: hallRect.i0, j0: hallRect.j1 + 1, i1: hallRect.i1, j1: nby - 1 });
        }
    }

    const totalArea = nbx * nby;
    const minSplitSize = totalArea >= 12 ? 4 : 3;
    const minSide = totalArea >= 12 ? 2 : 1;

    let step = 0;
    while (rects.length < targetCount) {
        const candidates = rects
            .map((r, idx) => ({ r, idx, w: rectW(r), h: rectH(r), area: rectArea(r) }))
            .filter(x => x.w >= minSplitSize || x.h >= minSplitSize);
        if (!candidates.length) break;
        candidates.sort((a, c) => (c.area + unit(`${salt}:pick:${step}:${c.idx}`) * 6) - (a.area + unit(`${salt}:pick:${step}:${a.idx}`) * 6));
        const pick = candidates[0];
        const r = pick.r;
        const canX = pick.w >= minSplitSize;
        const canY = pick.h >= minSplitSize;
        const splitX = canX && (!canY || (pick.w > pick.h + 1 ? unit(`${salt}:axis:${step}`) < 0.85 : pick.h > pick.w + 1 ? unit(`${salt}:axis:${step}`) < 0.15 : unit(`${salt}:axis:${step}`) < 0.5));
        let left, right;
        if (splitX) {
            const lo = r.i0 + minSide - 1;
            const hi = r.i1 - minSide;
            const cut = lo + Math.floor(unit(`${salt}:cut:${step}`) * (hi - lo + 1));
            left = { i0: r.i0, j0: r.j0, i1: cut, j1: r.j1 };
            right = { i0: cut + 1, j0: r.j0, i1: r.i1, j1: r.j1 };
        } else {
            const lo = r.j0 + minSide - 1;
            const hi = r.j1 - minSide;
            const cut = lo + Math.floor(unit(`${salt}:cut:${step}`) * (hi - lo + 1));
            left = { i0: r.i0, j0: r.j0, i1: r.i1, j1: cut };
            right = { i0: r.i0, j0: cut + 1, i1: r.i1, j1: r.j1 };
        }
        rects.splice(pick.idx, 1, left, right);
        step++;
    }

    while (rects.length > targetCount) {
        const merged = mergeFullEdgePair(rects, hallRect);
        if (!merged || merged.rects.length < 1) break;
        rects = merged.rects;
        hallRect = merged.hallRect;
    }

    return { rects, hallRect };
}

export function solveInteriorPlan(b, programme, { seed = 1, core = null, keepGameplay = [], prior = null } = {}) {
    const { nbx, nby } = bayGridOf(b.w, b.d), floor = programme.floor;
    const region = new Map();
    const repairs = [];
    const mustPlay = new Set(keepGameplay.map(([i, j]) => k2(i, j)));

    const rooms = programme.rooms.slice();
    const SVC_KINDS = new Set(['restroom', 'bathroom', 'utility', 'bath']);
    const QUIET_KINDS = new Set(['bedroom', 'ward', 'reading']);
    const NOISY_KINDS = new Set(['workshop', 'garage_bay', 'loading', 'dispatch']);
    const PAIRED_KINDS = {
        dining: ['galley'], galley: ['dining', 'barroom'], barroom: ['galley'],
        sales: ['storeroom'], grocery: ['storeroom'], hardware: ['storeroom'], market: ['storeroom'], convenience: ['storeroom'],
        storeroom: ['sales', 'grocery', 'hardware', 'market', 'convenience', 'warehouse', 'packing', 'workshop', 'garage_bay'],
        warehouse: ['loading', 'dispatch'], packing: ['loading', 'dispatch'], cold_storage: ['loading', 'dispatch'],
        loading: ['warehouse', 'packing', 'cold_storage'], dispatch: ['warehouse', 'packing', 'cold_storage'],
        office: ['meeting', 'lobby'], open_office: ['meeting', 'office'], meeting: ['office', 'open_office', 'lobby'],
        living: ['kitchen', 'dining'], unit: ['kitchen'], kitchen: ['living', 'unit'],
        workshop: ['storeroom'], garage_bay: ['storeroom'], lobby: ['office', 'meeting', 'unit', 'ward', 'reading']
    };

    const compatiblePair = (ra, rb, relax = 0) => {
        if (!ra || !rb || ra.id === rb.id) return true;
        const isSvc = r => r.gameplay === false || !!r.service || SVC_KINDS.has(r.kind);
        if (relax < 2 && isSvc(ra) && isSvc(rb)) return false;
        const ka = ra.kind, kb = rb.kind;
        if ((ka === 'galley' && QUIET_KINDS.has(kb)) || (kb === 'galley' && QUIET_KINDS.has(ka))) return false;
        if (relax < 1 && ((NOISY_KINDS.has(ka) && QUIET_KINDS.has(kb)) || (NOISY_KINDS.has(kb) && QUIET_KINDS.has(ka)))) return false;
        return true;
    };

    const rectHasMustPlay = rect => {
        for (let j = rect.j0; j <= rect.j1; j++) for (let i = rect.i0; i <= rect.i1; i++) if (mustPlay.has(k2(i, j))) return true;
        return false;
    };

    const stair = core ? coreStairCells(core) : new Set();
    const hasPassableJoint = (ra, rb) => {
        const xAdj = ra.i1 + 1 === rb.i0 || rb.i1 + 1 === ra.i0;
        if (xAdj) {
            const left = ra.i1 + 1 === rb.i0 ? ra : rb;
            const jLo = Math.max(ra.j0, rb.j0), jHi = Math.min(ra.j1, rb.j1);
            for (let j = jLo; j <= jHi; j++) {
                const [x, y] = bayCell(left.i1, j);
                if (!stair.has(k2(x, y)) && !stair.has(k2(x + 2, y))) return true;
            }
        }
        const yAdj = ra.j1 + 1 === rb.j0 || rb.j1 + 1 === ra.j0;
        if (yAdj) {
            const top = ra.j1 + 1 === rb.j0 ? ra : rb;
            const iLo = Math.max(ra.i0, rb.i0), iHi = Math.min(ra.i1, rb.i1);
            for (let i = iLo; i <= iHi; i++) {
                const [x, y] = bayCell(i, top.j1);
                if (!stair.has(k2(x, y)) && !stair.has(k2(x, y + 2))) return true;
            }
        }
        return false;
    };

    const chooseAssignment = (part, placedList, salt, relax) => {
        const rects = part.rects;
        const adj = rects.map((p, i) => rects.map((q, j) => (i !== j && rectsAdjacent(p, q) ? j : -1)).filter(j => j >= 0));
        const passAdj = rects.map((p, i) => rects.map((q, j) => (i !== j && hasPassableJoint(p, q) ? j : -1)).filter(j => j >= 0));
        const hallTouch = rects.map(p => (part.hallRect ? hasPassableJoint(p, part.hallRect) : false));
        const totalRectArea = rects.reduce((s, r) => s + rectArea(r), 0) || 1;
        const totalShare = placedList.reduce((s, r) => s + (r.areaShare || 1), 0) || 1;
        const blockedFor = placedList.map(r => rects.map(rect => r.gameplay === false && rectHasMustPlay(rect)));

        const allReachable = cur => {
            const gpIndices = [];
            for (let i = 0; i < placedList.length; i++) if (placedList[i].gameplay !== false) gpIndices.push(i);
            if (!gpIndices.length) return true;
            const rectOfRoom = new Map();
            for (let i = 0; i < cur.length; i++) rectOfRoom.set(cur[i], i);
            const reached = new Set();
            const q = [];
            if (part.hallRect) {
                for (let ri = 0; ri < rects.length; ri++) {
                    const rIdx = rectOfRoom.get(ri);
                    if (hallTouch[ri] && rIdx != null && placedList[rIdx].gameplay !== false) {
                        reached.add(rIdx); q.push(rIdx);
                    }
                }
            } else {
                const firstGp = gpIndices[0];
                reached.add(firstGp); q.push(firstGp);
            }
            for (let n = 0; n < q.length; n++) {
                const ri = cur[q[n]];
                for (const nbRect of passAdj[ri]) {
                    const nbRoom = rectOfRoom.get(nbRect);
                    if (nbRoom != null && placedList[nbRoom].gameplay !== false && !reached.has(nbRoom)) {
                        reached.add(nbRoom); q.push(nbRoom);
                    }
                }
            }
            if (gpIndices.some(i => !reached.has(i))) return false;
            for (let i = 0; i < placedList.length; i++) {
                if (placedList[i].gameplay !== false) continue;
                const ri = cur[i];
                const ok = (part.hallRect && hallTouch[ri]) || passAdj[ri].some(nbRect => {
                    const nbRoom = rectOfRoom.get(nbRect);
                    return nbRoom != null && placedList[nbRoom].gameplay !== false;
                });
                if (!ok) return false;
            }
            return true;
        };

        const scorePartial = (assignedRects, rIdx, rectIdx) => {
            const room = placedList[rIdx], rect = rects[rectIdx];
            const shareDiff = Math.abs(rectArea(rect) / totalRectArea - (room.areaShare || 1) / totalShare);
            let sc = -shareDiff * 2.0;
            if (room.gameplay === false) sc -= (rectArea(rect) / totalRectArea) * 1.5;
            const partners = PAIRED_KINDS[room.kind];
            if (partners) {
                for (let prev = 0; prev < rIdx; prev++) {
                    if (adj[rectIdx].includes(assignedRects[prev]) && partners.includes(placedList[prev].kind)) sc += 1.0;
                }
            }
            const read = prior?.rooms?.find(p => p.kind === room.kind && Array.isArray(p.center));
            if (read) {
                const ti = read.center[0] * nbx - 0.5, tj = read.center[1] * nby - 0.5;
                const cx = (rect.i0 + rect.i1) / 2, cy = (rect.j0 + rect.j1) / 2;
                sc -= Math.hypot(cx - ti, cy - tj) * 0.6;
            }
            sc += unit(`${salt}:assign:${room.id}:${rectIdx}`) * (prior ? 1.5 : 7.5);
            return sc;
        };

        if (placedList.length <= 6 && rects.length <= 8) {
            const used = new Array(rects.length).fill(false);
            const cur = new Array(placedList.length).fill(-1);
            let best = null;
            const dfs = (idx, acc) => {
                if (idx === placedList.length) {
                    if (allReachable(cur) && (!best || acc > best.score)) best = { score: acc, map: cur.slice() };
                    return;
                }
                for (let ri = 0; ri < rects.length; ri++) {
                    if (used[ri] || blockedFor[idx][ri]) continue;
                    let ok = true;
                    for (let prev = 0; prev < idx; prev++) {
                        if (adj[ri].includes(cur[prev]) && !compatiblePair(placedList[idx], placedList[prev], relax)) {
                            ok = false; break;
                        }
                    }
                    if (!ok) continue;
                    used[ri] = true; cur[idx] = ri;
                    dfs(idx + 1, acc + scorePartial(cur, idx, ri));
                    used[ri] = false;
                }
            };
            dfs(0, 0);
            return best;
        }

        const used = new Array(rects.length).fill(false);
        const cur = new Array(placedList.length).fill(-1);
        let acc = 0;
        for (let idx = 0; idx < placedList.length; idx++) {
            let bestRi = -1, bestSc = -Infinity;
            for (let ri = 0; ri < rects.length; ri++) {
                if (used[ri] || blockedFor[idx][ri]) continue;
                let ok = true;
                for (let prev = 0; prev < idx; prev++) {
                    if (adj[ri].includes(cur[prev]) && !compatiblePair(placedList[idx], placedList[prev], relax)) {
                        ok = false; break;
                    }
                }
                if (!ok) continue;
                const sc = scorePartial(cur, idx, ri);
                if (sc > bestSc) { bestSc = sc; bestRi = ri; }
            }
            if (bestRi < 0) return null;
            used[bestRi] = true; cur[idx] = bestRi; acc += bestSc;
        }
        return allReachable(cur) ? { score: acc, map: cur } : null;
    };

    let chosen = null;
    for (const relax of [0, 1, 2]) {
        for (let cand = 0; cand < 12; cand++) {
            const salt = `${seed}:${b.id}:${floor}:rect:${cand}`;
            const part = buildRectPartition(nbx, nby, core, rooms.length, salt);
            if (!part.rects.length) continue;
            const ordered = rooms.filter(r => r.gameplay !== false).concat(rooms.filter(r => r.gameplay === false));
            const keep = ordered.slice(0, part.rects.length);
            const dropCount = rooms.length - keep.length;
            let working = keep;
            if (part.rects.length > working.length && working.length > 0) {
                while (part.rects.length > working.length) {
                    const merged = mergeFullEdgePair(part.rects, part.hallRect);
                    if (!merged) break;
                    part.rects = merged.rects;
                    part.hallRect = merged.hallRect;
                }
            }
            if (part.rects.length > working.length) {
                const usedSet = new Array(part.rects.length).fill(false);
                const res = chooseAssignment(part, working, salt, relax);
                if (res) {
                    const leftovers = [];
                    res.map.forEach(ri => { usedSet[ri] = true; });
                    for (let ri = 0; ri < part.rects.length; ri++) if (!usedSet[ri]) leftovers.push(ri);
                    chosen = { part, placed: working, map: res.map, leftovers, dropCount };
                    break;
                }
            } else {
                const res = chooseAssignment(part, working, salt, relax);
                if (res) {
                    chosen = { part, placed: working, map: res.map, leftovers: [], dropCount };
                    break;
                }
            }
        }
        if (chosen) break;
    }

    if (!chosen) {
        const part = buildRectPartition(nbx, nby, core, rooms.length, `${seed}:${b.id}:${floor}:rect:fb`);
        const ordered = rooms.filter(r => r.gameplay !== false).concat(rooms.filter(r => r.gameplay === false));
        const working = ordered.slice(0, part.rects.length);
        const usedSet = new Array(part.rects.length).fill(false);
        const map = working.map((_, i) => { usedSet[i] = true; return i; });
        const leftovers = [];
        for (let ri = 0; ri < part.rects.length; ri++) if (!usedSet[ri]) leftovers.push(ri);
        chosen = { part, placed: working, map, leftovers, dropCount: rooms.length - working.length };
    }

    if (chosen.dropCount > 0) {
        const dropped = rooms.filter(r => !chosen.placed.includes(r)).map(r => r.id);
        if (dropped.length) repairs.push({ kind: 'drop-rooms', floor, dropped });
    }

    const { part, placed, map, leftovers } = chosen;
    if (part.hallRect) {
        for (let j = part.hallRect.j0; j <= part.hallRect.j1; j++) for (let i = part.hallRect.i0; i <= part.hallRect.i1; i++) {
            region.set(k2(i, j), 'hall');
        }
    }
    placed.forEach((r, idx) => {
        const rect = part.rects[map[idx]];
        for (let j = rect.j0; j <= rect.j1; j++) for (let i = rect.i0; i <= rect.i1; i++) region.set(k2(i, j), r.id);
    });
    for (const ri of leftovers) {
        const rect = part.rects[ri];
        let target = 'hall';
        for (let idx = 0; idx < placed.length; idx++) {
            if (placed[idx].gameplay !== false && rectsAdjacent(rect, part.rects[map[idx]])) {
                target = placed[idx].id;
                break;
            }
        }
        for (let j = rect.j0; j <= rect.j1; j++) for (let i = rect.i0; i <= rect.i1; i++) region.set(k2(i, j), target);
    }

    const live = placed.filter(r => [...region.values()].includes(r.id));
    return finishPlan(b, floor, region, live, core, repairs, seed);
}

function finishPlan(b, floor, region, rooms, core, repairs, seed) {
    const { nbx, nby } = bayGridOf(b.w, b.d);
    const at = (i, j) => region.get(k2(i, j));
    const cellRegion = new Map();
    for (let j = 0; j < nby; j++) for (let i = 0; i < nbx; i++) {
        const r = at(i, j), [x, y] = bayCell(i, j); cellRegion.set(k2(x, y), r);
        if (i + 1 < nbx && at(i + 1, j) === r) cellRegion.set(k2(x + 1, y), r);
        if (j + 1 < nby && at(i, j + 1) === r) cellRegion.set(k2(x, y + 1), r);
        if (i + 1 < nbx && j + 1 < nby && at(i + 1, j) === r && at(i, j + 1) === r && at(i + 1, j + 1) === r) cellRegion.set(k2(x + 1, y + 1), r);
    }
    for (let y = 1; y < b.d - 1; y++) for (let x = 1; x < b.w - 1; x++) {
        if (cellRegion.has(k2(x, y))) continue;
        const n = cellRegion.get(k2(x, y - 1)), s = cellRegion.get(k2(x, y + 1));
        const w = cellRegion.get(k2(x - 1, y)), e = cellRegion.get(k2(x + 1, y));
        if (n && s && w && e) cellRegion.set(k2(x, y), n === s ? n : (w === e ? w : n));
    }
    const walls = [];
    for (let y = 1; y < b.d - 1; y++) for (let x = 1; x < b.w - 1; x++) if (!cellRegion.has(k2(x, y))) walls.push([x, y]);

    const stair = core ? coreStairCells(core) : new Set();
    const joints = [];
    for (let j = 0; j < nby; j++) for (let i = 0; i < nbx; i++) for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const a = at(i, j), c = at(i + dx, j + dy); if (!c || a === c) continue;
        const [x, y] = bayCell(i, j), jx = x + dx, jy = y + dy;
        const sides = [[x, y], [x + 2 * dx, y + 2 * dy]];
        if (sides.some(([sx, sy]) => stair.has(k2(sx, sy)))) continue;
        joints.push({ x: jx, y: jy, a, c, i, j, dx, dy });
    }
    const roomOf = id => rooms.find(r => r.id === id);
    const gameplay = id => id === 'hall' || roomOf(id)?.gameplay !== false;

    const root = [...region.values()].includes('hall') ? 'hall' : rooms.filter(r => r.gameplay !== false).sort((a, c) => (c.areaShare || 1) - (a.areaShare || 1) || (a.id < c.id ? -1 : 1))[0]?.id;
    const doors = [], doorCount = new Map(), linked = new Set([root]), used = new Set();
    const addDoor = (jt, a, c) => {
        if (used.has(k2(jt.x, jt.y))) return false;

        if (doors.some(d => Math.abs(d.x - jt.x) + Math.abs(d.y - jt.y) <= 2 && (d.x === jt.x || d.y === jt.y) && ((d.room === a && d.other === c) || (d.room === c && d.other === a)))) return false;
        const locked = !gameplay(a) || !gameplay(c);
        doors.push({ x: jt.x, y: jt.y, room: a === 'hall' ? c : a, other: a === 'hall' ? 'hall' : c, locked });
        used.add(k2(jt.x, jt.y)); doorCount.set(a, (doorCount.get(a) || 0) + 1); doorCount.set(c, (doorCount.get(c) || 0) + 1);
        return true;
    };
    const pick = list => list.slice().sort((p, q) => unit(`${seed}:${b.id}:${floor}:door:${p.x},${p.y}`) - unit(`${seed}:${b.id}:${floor}:door:${q.x},${q.y}`))[0];

    for (let guard = 0; guard < rooms.length * 2 && rooms.some(r => !linked.has(r.id)); guard++) {
        let progress = false;
        for (const r of rooms.slice().sort((a, c) => (a.gameplay === false) - (c.gameplay === false))) {
            if (linked.has(r.id)) continue;
            const options = joints.filter(jt => (jt.a === r.id && linked.has(jt.c) && gameplay(jt.c)) || (jt.c === r.id && linked.has(jt.a) && gameplay(jt.a)));
            const toHall = options.filter(jt => jt.a === root || jt.c === root);
            const choice = pick(toHall.length ? toHall : options);
            if (choice && addDoor(choice, choice.a === r.id ? choice.c : choice.a, r.id)) { linked.add(r.id); progress = true; }
        }
        if (!progress) break;
    }

    for (const r of rooms) if (!linked.has(r.id)) {
        for (const [id, t] of region) if (t === r.id) region.set(id, 'hall');
        repairs.push({ kind: 'unreachable-room-to-hall', floor, room: r.id });
        return finishPlan(b, floor, region, rooms.filter(x => x !== r), core, repairs, seed);
    }

    for (const r of rooms.filter(r => r.gameplay !== false)) {
        if ((doorCount.get(r.id) || 0) >= 2) continue;
        const own = doors.filter(d => d.room === r.id || d.other === r.id);
        const options = joints.filter(jt => (jt.a === r.id || jt.c === r.id) && gameplay(jt.a) && gameplay(jt.c) && !own.some(d => Math.abs(d.x - jt.x) + Math.abs(d.y - jt.y) < 3));
        const other = options.filter(jt => !own.some(d => (d.room === jt.a || d.other === jt.a) && (d.room === jt.c || d.other === jt.c)));
        const choice = pick(other.length ? other : options);
        if (choice) addDoor(choice, choice.a, choice.c);
    }
    const cellsOf = id => [...cellRegion].filter(([, r]) => r === id).map(([k]) => k.split(',').map(Number));
    const out = [{ id: 'hall', kind: 'hall', gameplay: true, cells: cellsOf('hall') }];
    for (const r of rooms) out.push({ id: r.id, kind: r.kind, gameplay: r.gameplay !== false, areaShare: r.areaShare, cells: cellsOf(r.id), bays: [...region].filter(([, t]) => t === r.id).map(([k]) => k.split(',').map(Number)) });
    return { floor, layout: 'v3', rooms: out.filter(r => r.cells.length), walls, doors, core: core ? { x: core.x, y: core.y, ci: core.ci, cj: core.cj, layout: 'v3' } : { x: 1, y: 1, layout: 'v3', none: true },
        regions: Object.fromEntries(region), repairs };
}
