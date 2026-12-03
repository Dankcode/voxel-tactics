import { MATERIALS, MAT, AIR } from '../voxel/Materials.js';
import { STOREY } from '../mission/modern/ModernBuilder.js';

const WALL_MATS = new Set([
    MAT.brick, MAT.stucco, MAT.concrete_wall, MAT.siding,
    MAT.plaster, MAT.stone, MAT.timber, MAT.city_wall, MAT.glass
].filter(v => v !== undefined));

const DOOR_MATS = new Set([
    MAT.door, MAT.door_open, MAT.door_locked
].filter(v => v !== undefined));

const STAIR_MATS = new Set([
    MAT.stairs_stone, MAT.stairs_wood, MAT.steel_stair
].filter(v => v !== undefined));

function isWalkFloor(id) {
    if (id === AIR || id === MAT.ladder) return false;
    if (WALL_MATS.has(id) || DOOR_MATS.has(id) || STAIR_MATS.has(id)) return false;
    const m = MATERIALS[id];
    return !!m && m.solid && m.walkable !== false && !m.liquid;
}

export function seamBetween(a, b) {
    if (!a || !b || a === b) return null;
    const xAdj = a.x0 + a.w === b.x0 || b.x0 + b.w === a.x0;
    const yAdj = a.y0 + a.d === b.y0 || b.y0 + b.d === a.y0;
    if (xAdj === yAdj) return null;
    if (xAdj) {
        const lo = Math.max(a.y0, b.y0);
        const hi = Math.min(a.y0 + a.d, b.y0 + b.d);
        if (hi - lo < 3) return null;
        const [A, B] = a.x0 < b.x0 ? [a, b] : [b, a];
        return {
            axis: 'x',
            A,
            B,
            lo,
            hi,
            sideA: 'e',
            sideB: 'w',
            cellA: y => [A.x0 + A.w - 1, y],
            cellB: y => [B.x0, y],
            inA: y => [A.x0 + A.w - 2, y],
            inB: y => [B.x0 + 1, y]
        };
    }
    const lo = Math.max(a.x0, b.x0);
    const hi = Math.min(a.x0 + a.w, b.x0 + b.w);
    if (hi - lo < 3) return null;
    const [A, B] = a.y0 < b.y0 ? [a, b] : [b, a];
    return {
        axis: 'y',
        A,
        B,
        lo,
        hi,
        sideA: 's',
        sideB: 'n',
        cellA: x => [x, A.y0 + A.d - 1],
        cellB: x => [x, B.y0],
        inA: x => [x, A.y0 + A.d - 2],
        inB: x => [x, B.y0 + 1]
    };
}

function collectStairCells(building) {
    const out = new Set();
    for (const st of building?.stairs || []) {
        for (const c of [...(st.cells || []), st.before, st.after].filter(Boolean)) {
            out.add(`${c.x},${c.y},${c.z ?? 0}`);
            out.add(`${c.x},${c.y}`);
        }
    }
    return out;
}

function areMergedPair(a, b) {
    if (a.mergedWith?.includes(b.id) || b.mergedWith?.includes(a.id)) return true;
    if (a.wingOf === b.id || b.wingOf === a.id) return true;
    if (a.wing === b.id || b.wing === a.id) return true;
    if (a.wingLink?.target === b.id || b.wingLink?.target === a.id) return true;
    return false;
}

function buildRoomCellSets(rooms) {
    const map = new Map();
    for (const r of rooms) {
        const s = new Set();
        for (const [x, y] of r.cells || []) s.add(`${x},${y}`);
        map.set(r.id, s);
    }
    return map;
}

export function meldBuildings(m, a, b, { mode = 'auto', connector = false } = {}) {
    const seam = seamBetween(a, b);
    if (!seam || !m?.store) return null;
    const store = m.store;
    const { A, B, lo, hi, cellA, cellB, inA, inB } = seam;
    const resolvedMode = mode === 'auto'
        ? ((connector || areMergedPair(A, B)) ? 'open' : 'single')
        : mode;

    const pairKey = [A.id, B.id].sort().join('|');
    const melded = (m._meldedPairs ||= new Map());
    const prevMode = melded.get(pairKey);
    if (prevMode && !connector) {
        if (prevMode === 'open' || prevMode === resolvedMode) return null;
    }

    const hints = m.hints || m.ctx?.hints || m.visual?.hints || null;
    const decor = m.decor || m.ctx?.decor || m.visual?.decor || null;
    const rooms = m.rooms || m.ctx?.rooms || [];
    const roomById = new Map(rooms.map(r => [r.id, r]));
    const roomCellSets = buildRoomCellSets(rooms);

    const G = m.G ?? 1;
    const baseA = A.baseZ ?? G;
    const baseB = B.baseZ ?? G;
    const stA = A.storeys ?? 1;
    const stB = B.storeys ?? 1;
    const topA = A.top ?? (baseA + stA * STOREY);
    const topB = B.top ?? (baseB + stB * STOREY);
    const wallA = MAT[A.wall] ?? MAT.brick;
    const wallB = MAT[B.wall] ?? MAT.brick;
    const keepA = topA >= topB;

    const sharedStoreys = [];
    for (let sA = 0; sA < stA; sA++) {
        const fz = baseA + sA * STOREY;
        const diff = fz - baseB;
        if (diff % STOREY !== 0) continue;
        const sB = diff / STOREY;
        if (sB >= 0 && sB < stB) sharedStoreys.push({ fz, sA, sB });
    }
    if (!sharedStoreys.length) return null;

    const stairsA = collectStairCells(A);
    const stairsB = collectStairCells(B);

    const deleteCurveAt = (x, y, z) => {
        if (!store.curveCells) return;
        store.curveCells.delete(`${x},${y},${z}`);
    };

    const makeSolid = (x, y, fz, wallMat) => {
        for (let h = 1; h <= 2; h++) {
            const z = fz + h;
            if (!store.inBounds(x, y, z)) continue;
            const cur = store.get(x, y, z);
            if (cur === MAT.ladder) continue;
            store.set(x, y, z, wallMat);
            if (hints) delete hints[`${x},${y},${z}`];
            deleteCurveAt(x, y, z);
        }
        store.windowOpenings?.delete(`${x},${y},${fz}`);
    };

    const assignRoom = (x, y, fz, rid) => {
        if (rid < 0) return;
        const rec = roomById.get(rid);
        if (!rec || rec.gameplay === false) return;
        for (let h = 1; h <= 2; h++) {
            if (store.inBounds(x, y, fz + h)) store.rooms[store.index(x, y, fz + h)] = rid;
        }
        const cs = roomCellSets.get(rid);
        if (cs && !cs.has(`${x},${y}`)) {
            cs.add(`${x},${y}`);
            rec.cells.push([x, y]);
        }
    };

    const findNeighborRoom = (x, y, fz) => {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const rid = store.roomAt(x + dx, y + dy, fz + 1);
            if (rid >= 0 && roomById.get(rid)?.gameplay !== false) return rid;
        }
        return -1;
    };

    const clearSeamCell = (x, y, fz, prefIn, altIn, fallbackFloorMat, allowAltRoom) => {
        if (!store.inBounds(x, y, fz + 2)) return;
        const curFloor = store.get(x, y, fz);
        const prefFloor = store.inBounds(prefIn[0], prefIn[1], fz) ? store.get(prefIn[0], prefIn[1], fz) : AIR;
        const altFloor = store.inBounds(altIn[0], altIn[1], fz) ? store.get(altIn[0], altIn[1], fz) : AIR;
        const floorMat = isWalkFloor(prefFloor)
            ? prefFloor
            : isWalkFloor(altFloor)
                ? altFloor
                : isWalkFloor(curFloor)
                    ? curFloor
                    : fallbackFloorMat;
        store.set(x, y, fz, floorMat);
        deleteCurveAt(x, y, fz);
        for (let h = 1; h <= 2; h++) {
            const z = fz + h;
            store.set(x, y, z, AIR);
            if (hints) delete hints[`${x},${y},${z}`];
            deleteCurveAt(x, y, z);
        }
        store.windowOpenings?.delete(`${x},${y},${fz}`);
        const prefRid = store.roomAt(prefIn[0], prefIn[1], fz + 1);
        const prefRoom = roomById.get(prefRid);
        if (prefRid >= 0 && prefRoom?.gameplay !== false) {
            assignRoom(x, y, fz, prefRid);
        } else if (allowAltRoom) {
            const altRid = store.roomAt(altIn[0], altIn[1], fz + 1);
            const altRoom = roomById.get(altRid);
            if (altRid >= 0 && altRoom?.gameplay !== false) {
                assignRoom(x, y, fz, altRid);
            } else {
                const nearRid = findNeighborRoom(prefIn[0], prefIn[1], fz);
                if (nearRid >= 0) assignRoom(x, y, fz, nearRid);
                else {
                    const nearAlt = findNeighborRoom(altIn[0], altIn[1], fz);
                    if (nearAlt >= 0) assignRoom(x, y, fz, nearAlt);
                }
            }
        } else {
            const nearRid = findNeighborRoom(prefIn[0], prefIn[1], fz);
            if (nearRid >= 0) assignRoom(x, y, fz, nearRid);
        }
    };

    const isProtectedClosed = (xy, fz) => {
        if (!store.inBounds(xy[0], xy[1], fz + 1)) return false;
        const rid = store.roomAt(xy[0], xy[1], fz + 1);
        const room = roomById.get(rid);
        return !!room && room.gameplay === false;
    };

    const isStairAt = (cell, inside, fz, stairSet) => {
        if (stairSet.has(`${inside[0]},${inside[1]}`) || stairSet.has(`${cell[0]},${cell[1]}`)) return true;
        for (let h = 1; h <= 2; h++) {
            if (STAIR_MATS.has(store.get(inside[0], inside[1], fz + h))) return true;
            if (STAIR_MATS.has(store.get(cell[0], cell[1], fz + h))) return true;
        }
        return false;
    };

    const hasLadder = (cell, fz) => {
        return store.get(cell[0], cell[1], fz + 1) === MAT.ladder
            || store.get(cell[0], cell[1], fz + 2) === MAT.ladder;
    };

    const clearedCoords = new Set();

    for (const { fz, sA } of sharedStoreys) {
        for (const t of [lo, hi - 1]) {
            for (const [cell, wMat] of [[cellA(t), wallA], [cellB(t), wallB]]) {
                const [cx, cy] = cell;
                for (let h = 1; h <= 2; h++) {
                    const v = store.get(cx, cy, fz + h);
                    if (v === MAT.glass || DOOR_MATS.has(v)) {
                        makeSolid(cx, cy, fz, wMat);
                        break;
                    }
                }
            }
        }

        const states = new Map();
        let openCount = 0;
        const midT = lo + (hi - 1 - lo) / 2;

        for (let t = lo + 1; t <= hi - 2; t++) {
            const cA = cellA(t), cB = cellB(t);
            const iA = inA(t), iB = inB(t);
            const ladA = hasLadder(cA, fz);
            const ladB = hasLadder(cB, fz);
            const clsA = isProtectedClosed(iA, fz);
            const clsB = isProtectedClosed(iB, fz);
            const stHereA = isStairAt(cA, iA, fz, stairsA);
            const stHereB = isStairAt(cB, iB, fz, stairsB);

            let state = 'B';
            if (ladA && ladB) state = 'both';
            else if (ladA) state = 'A';
            else if (ladB) state = 'B';
            else if (clsA && !clsB) state = 'A';
            else if (clsB && !clsA) state = 'B';
            else if (clsA && clsB) state = keepA ? 'A' : 'B';
            else if (resolvedMode === 'open' && !stHereA && !stHereB) state = 'none';
            else state = keepA ? 'A' : 'B';

            states.set(t, { state, cA, cB, iA, iB, clsA, clsB, stHereA, stHereB });
            if (state === 'none') openCount++;
        }

        if (resolvedMode === 'open' && sA === 0 && openCount === 0) {
            const candidates = [];
            for (let t = lo + 1; t <= hi - 2; t++) {
                const rec = states.get(t);
                if (!rec || rec.state === 'both' || rec.clsA || rec.clsB || rec.stHereA || rec.stHereB) continue;
                candidates.push(t);
            }
            if (!candidates.length) {
                for (let t = lo + 1; t <= hi - 2; t++) {
                    const rec = states.get(t);
                    if (rec && !rec.clsA && !rec.clsB && rec.state !== 'both') candidates.push(t);
                }
            }
            candidates.sort((u, v) => Math.abs(u - midT) - Math.abs(v - midT));
            if (candidates.length) {
                const pickT = candidates[0];
                states.get(pickT).state = 'none';
            }
        }

        const fallbackFloor = fz > G ? (MAT[A.floor] ?? MAT[B.floor] ?? MAT.oak_floor) : MAT.concrete;
        for (let t = lo + 1; t <= hi - 2; t++) {
            const { state, cA, cB, iA, iB } = states.get(t);
            if (state === 'none') {
                clearSeamCell(cA[0], cA[1], fz, iA, iB, fallbackFloor, true);
                clearSeamCell(cB[0], cB[1], fz, iB, iA, fallbackFloor, true);
                clearedCoords.add(`${cA[0]},${cA[1]},${fz}`);
                clearedCoords.add(`${cB[0]},${cB[1]},${fz}`);
            } else if (state === 'A') {
                if (!hasLadder(cA, fz)) makeSolid(cA[0], cA[1], fz, wallA);
                clearSeamCell(cB[0], cB[1], fz, iB, iA, fallbackFloor, false);
                clearedCoords.add(`${cB[0]},${cB[1]},${fz}`);
            } else if (state === 'B') {
                if (!hasLadder(cB, fz)) makeSolid(cB[0], cB[1], fz, wallB);
                clearSeamCell(cA[0], cA[1], fz, iA, iB, fallbackFloor, false);
                clearedCoords.add(`${cA[0]},${cA[1]},${fz}`);
            }
        }
    }

    for (let t = lo + 1; t <= hi - 2; t++) {
        const cA = cellA(t), cB = cellB(t);
        if (topA === topB) {
            const rz = topA + 1;
            if (resolvedMode === 'open') {
                for (const [cx, cy] of [cA, cB]) {
                    if (store.inBounds(cx, cy, rz) && WALL_MATS.has(store.get(cx, cy, rz))) {
                        store.set(cx, cy, rz, AIR);
                        deleteCurveAt(cx, cy, rz);
                    }
                }
            } else {
                const [cx, cy] = keepA ? cB : cA;
                if (store.inBounds(cx, cy, rz) && WALL_MATS.has(store.get(cx, cy, rz))) {
                    store.set(cx, cy, rz, AIR);
                    deleteCurveAt(cx, cy, rz);
                }
            }
        } else {
            const lowTop = Math.min(topA, topB);
            const rz = lowTop + 1;
            const [cx, cy] = topA < topB ? cA : cB;
            if (store.inBounds(cx, cy, rz) && WALL_MATS.has(store.get(cx, cy, rz))) {
                store.set(cx, cy, rz, AIR);
                deleteCurveAt(cx, cy, rz);
            }
        }
    }

    const onSeam = (x, y) => {
        for (let t = lo; t < hi; t++) {
            const [ax, ay] = cellA(t), [bx, by] = cellB(t);
            if ((x === ax && y === ay) || (x === bx && y === by)) return true;
        }
        return false;
    };

    for (const bld of [A, B]) {
        if (Array.isArray(bld.windows)) {
            const filtered = bld.windows.filter(w => !onSeam(w.x, w.y) || store.get(w.x, w.y, w.z) === MAT.glass);
            bld.windows.splice(0, bld.windows.length, ...filtered);
        }
        if (Array.isArray(bld.doors)) {
            const filtered = bld.doors.filter(d => !onSeam(d.x, d.y) || DOOR_MATS.has(store.get(d.x, d.y, (d.z ?? bld.baseZ ?? G) + 1)));
            bld.doors.splice(0, bld.doors.length, ...filtered);
        }
        if (Array.isArray(bld.exits)) {
            const filtered = bld.exits.filter(e => !onSeam(e.x, e.y) || DOOR_MATS.has(store.get(e.x, e.y, (e.z ?? bld.baseZ ?? G) + 1)));
            bld.exits.splice(0, bld.exits.length, ...filtered);
        }
    }

    if (Array.isArray(decor) && clearedCoords.size) {
        for (let i = decor.length - 1; i >= 0; i--) {
            const d = decor[i];
            if (!d) continue;
            if (!['wall_sign', 'wall_vent', 'wall_art'].includes(d.kind)) continue;
            const dx = Math.round(d.x), dy = Math.round(d.y);
            if (!onSeam(dx, dy)) continue;
            for (const { fz } of sharedStoreys) {
                if (clearedCoords.has(`${dx},${dy},${fz}`) && d.z >= fz && d.z <= fz + 2) {
                    decor.splice(i, 1);
                    break;
                }
            }
        }
    }

    melded.set(pairKey, resolvedMode);
    if (resolvedMode === 'open') {
        if (!A.mergedWith?.includes(B.id)) (A.mergedWith ||= []).push(B.id);
        if (!B.mergedWith?.includes(A.id)) (B.mergedWith ||= []).push(A.id);
    }

    if (!connector) return { id: `${A.id}-${B.id}`, mode: resolvedMode };

    const gZ = baseA === baseB ? baseA : sharedStoreys[0].fz;
    const mid = lo + Math.floor((hi - lo) / 2);
    const tList = [];
    for (let t = lo + 1; t <= hi - 2; t++) tList.push(t);
    tList.sort((u, v) => Math.abs(u - mid) - Math.abs(v - mid));

    const openInner = (xy) => {
        if (!store.inBounds(xy[0], xy[1], gZ + 2)) return;
        for (let h = 1; h <= 2; h++) {
            const v = store.get(xy[0], xy[1], gZ + h);
            if (v !== AIR && !MATERIALS[v]?.structural && !STAIR_MATS.has(v) && !DOOR_MATS.has(v)) {
                store.set(xy[0], xy[1], gZ + h, AIR);
                if (hints) delete hints[`${xy[0]},${xy[1]},${gZ + h}`];
            }
        }
    };

    const innerClear = (xy) => {
        if (!store.inBounds(xy[0], xy[1], gZ + 2)) return false;
        if (!isWalkFloor(store.get(xy[0], xy[1], gZ))) return false;
        for (let h = 1; h <= 2; h++) {
            const v = store.get(xy[0], xy[1], gZ + h);
            if (WALL_MATS.has(v) || STAIR_MATS.has(v)) return false;
        }
        return true;
    };

    const chosenT = tList.find(t => {
        const cA = cellA(t), cB = cellB(t), iA = inA(t), iB = inB(t);
        return store.get(cA[0], cA[1], gZ + 1) === AIR
            && store.get(cB[0], cB[1], gZ + 1) === AIR
            && innerClear(iA) && innerClear(iB)
            && !isProtectedClosed(iA, gZ) && !isProtectedClosed(iB, gZ)
            && !isStairAt(cA, iA, gZ, stairsA) && !isStairAt(cB, iB, gZ, stairsB)
            && store.get(iA[0], iA[1], gZ + 1) === AIR
            && store.get(iB[0], iB[1], gZ + 1) === AIR;
    }) ?? tList.find(t => {
        const cA = cellA(t), cB = cellB(t), iA = inA(t), iB = inB(t);
        return store.get(cA[0], cA[1], gZ + 1) === AIR
            && store.get(cB[0], cB[1], gZ + 1) === AIR
            && innerClear(iA) && innerClear(iB)
            && !isProtectedClosed(iA, gZ) && !isProtectedClosed(iB, gZ)
            && !isStairAt(cA, iA, gZ, stairsA) && !isStairAt(cB, iB, gZ, stairsB);
    }) ?? tList.find(t => {
        const cA = cellA(t), cB = cellB(t), iA = inA(t), iB = inB(t);
        return store.get(cA[0], cA[1], gZ + 1) === AIR
            && store.get(cB[0], cB[1], gZ + 1) === AIR
            && !isProtectedClosed(iA, gZ) && !isProtectedClosed(iB, gZ)
            && !isStairAt(cA, iA, gZ, stairsA) && !isStairAt(cB, iB, gZ, stairsB);
    }) ?? tList[0];

    if (chosenT == null) return null;
    const linkPts = [inA(chosenT), cellA(chosenT), cellB(chosenT), inB(chosenT)];
    openInner(linkPts[0]);
    openInner(linkPts[3]);
    const cells = linkPts.map(([x, y]) => {
        m.reserve?.(x, y, x, y);
        return { x, y, z: gZ };
    });
    return {
        id: `${a.id}-${b.id}`,
        template: 'merged-retail-passage',
        cells,
        sockets: [cells[0], cells[cells.length - 1]]
    };
}

export function meldAdjacentBuildings(m, options = {}) {
    const buildings = m?.buildings || [];
    const results = [];
    for (let i = 0; i < buildings.length; i++) {
        for (let j = i + 1; j < buildings.length; j++) {
            if (!seamBetween(buildings[i], buildings[j])) continue;
            const res = meldBuildings(m, buildings[i], buildings[j], options);
            if (res) results.push(res);
        }
    }
    return results;
}
