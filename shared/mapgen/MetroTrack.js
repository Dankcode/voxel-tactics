import { MAT, AIR } from '../voxel/Materials.js';

import { solveWaveFunctionCollapse } from '../generation/WaveFunctionCollapse.js';
import { createRng, hashString } from '../util/Rng.js';

export const TRACK_W = 4;
export const ISLAND_COLUMNS = Object.freeze([0.33]);
export const CAR_LEN = 14;
export const CAR_DOORS = Object.freeze([2, 3, 6, 7, 10, 11]);
export const PORTAL_DEPTH = 3;

function stationHalls(W, D, seed) {
    const parcels = [];
    for (const side of ['north','south']) {
        for (let i=0; i<4; i++) {
            const x = Math.round((i+1)*(W-1)/5);
            parcels.push({ id: side+i, side, i, x, y: side === 'north' ? 4 : D-5 });
        }
    }
    const nodes = parcels.map(p => ({
        id: p.id, neighbors: parcels.filter(q => p.side === q.side ? Math.abs(q.i-p.i) === 1 : q.i === p.i)
            .map(q => ({id:q.id, direction:p.side === q.side ? 'along' : 'across'}))
    }));
    const types = ['tickets','waiting','information','kiosk'];
    const domains = new Map(parcels.map(p => [p.id, p.i === 1 || p.i === 2 ? ['tickets','information'] : types]));
    const plan = solveWaveFunctionCollapse({
        nodes, domains, seed: `station:${seed}`,
        tiles: types.map(id => ({id, weight: id === 'waiting' ? 2 : 1})),
        compatible: (a,b) => a !== b
    });
    const mirror = new Map(parcels.filter(p => p.side === 'north').map(p => [p.i, plan.get(p.id)]));
    return parcels.map(({id,side,x,y,i}) => ({side,x,y,kind: side === 'south' ? mirror.get(3 - i) : plan.get(id)}));
}

export function planMetroTrack(plot) {
    if (!plot?.metro) return null;
    const { W, D, datum = 4, seed = 1 } = plot;
    const G = datum;
    const trackZ = G - 1;
    const platZ = G;
    const mezzZ = G + 4;

    const rng = createRng(hashString(`metro:${seed}`));
    const halls = stationHalls(W, D, seed);
    const midY = Math.floor(D / 2);
    const islandY0 = midY - 4;
    const islandY1 = midY + 3;
    const trackNorthY0 = islandY0 - TRACK_W;
    const trackSouthY0 = islandY1 + 1;
    const platY0 = trackNorthY0 - 3;
    const platY1 = trackSouthY0 + TRACK_W + 2;
    const crossWestX1 = 0;
    const crossEastX0 = W - 1;

    const bridgeW = rng.pick([3,4]);
    const spanWestX0 = Math.floor(W * 0.27) + rng.pick([-1,0,1]);
    const spanWestX1 = spanWestX0 + bridgeW - 1;
    const spanEastX0 = W - 1 - spanWestX1;
    const spanEastX1 = spanEastX0 + bridgeW - 1;
    const northGalleryY0 = platY0 - 3;
    const northGalleryY1 = northGalleryY0 + 2;
    const southGalleryY0 = platY1 + 1;
    const southGalleryY1 = southGalleryY0 + 2;

    const protectedCoords = [];
    for (let x = 6; x <= W - 7; x += 6) {
        protectedCoords.push([x, trackNorthY0], [x, trackSouthY0]);
    }

    return {
        kind: 'station',
        seed, halls,
        x0: 0,
        x1: W - 1,
        y0: trackNorthY0,
        y1: trackSouthY0 + TRACK_W - 1,
        trackW: TRACK_W,
        platX0: 1,
        platX1: W - 2,
        platY0,
        platY1,
        islandY0,
        islandY1,
        trackNorthY0,
        trackSouthY0,
        crossWestX1,
        crossEastX0,
        spanWestX0,
        spanWestX1,
        spanEastX0,
        spanEastX1,
        northGalleryY0,
        northGalleryY1,
        southGalleryY0,
        southGalleryY1,
        trackZ,
        platZ,
        mezzZ,
        protectedCoords
    };
}

export function carriageCells(x0, y0, platZ) {
    const cells = [];
    for (let i = 0; i < CAR_LEN; i++) for (let j = 0; j < TRACK_W; j++) {
        const x = x0 + i, y = y0 + j;
        const side = j === 0 || j === TRACK_W - 1, end = i === 0 || i === CAR_LEN - 1, door = side && !end && CAR_DOORS.includes(i);
        cells.push([x, y, platZ, 'tile_dark']);
        cells.push([x, y, platZ + 3, 'car_cabin']);
        if (door) continue;
        if (side && end) { cells.push([x, y, platZ + 1, 'car_body'], [x, y, platZ + 2, 'car_body']); continue; }
        if (side) { cells.push([x, y, platZ + 1, 'bench'], [x, y, platZ + 2, 'glass']); continue; }
        if (end) cells.push([x, y, platZ + 1, 'car_body'], [x, y, platZ + 2, 'glass']);
    }
    return cells;
}

export function compileMetroTrack(m, metro, layout) {
    if (!metro) return null;
    const s = m.store;
    const G = m.G;
    const W = layout.width, D = layout.depth;
    const {
        seed = 1, halls,
        trackNorthY0, trackSouthY0, islandY0, islandY1,
        platY0, platY1,
        spanWestX0, spanWestX1, spanEastX0, spanEastX1,
        northGalleryY0, northGalleryY1, southGalleryY0, southGalleryY1,
        trackZ, platZ, mezzZ
    } = metro;
    const mx = x => W - 1 - x;
    const cx = Math.floor(W / 2);
    const midY = Math.floor((islandY0 + islandY1) / 2);
    const my = y => D - 1 - y;
    const flankSet = new Set((layout.lineOfPlay?.flanks || []).flatMap(f => f.path || []).map(([x, y]) => `${x},${y}`));
    const isFlankClear = (x, y) => !flankSet.has(`${x},${y}`);
    const inTrack = y => (y >= trackNorthY0 && y < trackNorthY0 + TRACK_W) || (y >= trackSouthY0 && y < trackSouthY0 + TRACK_W);
    const inPortal = x => x < PORTAL_DEPTH || x > W - 1 - PORTAL_DEPTH;

    const clearCol = (x, y, z0, z1) => {
        for (let z = z0; z <= z1 && z < s.height; z++) if (s.inBounds(x, y, z)) s.set(x, y, z, AIR);
    };
    const setFloor = (x, y, z, mat) => {
        if (!s.inBounds(x, y, z)) return;
        s.set(x, y, 0, MAT.bedrock);
        for (let k = 1; k < z; k++) s.set(x, y, k, MAT.concrete);
        s.set(x, y, z, mat);
        clearCol(x, y, z + 1, mezzZ + 3);
    };
    const solidCol = (x, y, mat = MAT.concrete_wall, top = mezzZ + 3) => {
        if (!s.inBounds(x, y, 0)) return;
        s.set(x, y, 0, MAT.bedrock);
        for (let z = 1; z <= top && z < s.height; z++) s.set(x, y, z, mat);
    };

    for (let y = 0; y < D; y++) {
        for (let x = 0; x < W; x++) {
            if (inTrack(y)) { setFloor(x, y, trackZ, MAT.gravel); continue; }
            if (x === 0 || x === W - 1 || y === 0 || y === D - 1) { solidCol(x, y); continue; }
            const isPlatform = (y >= platY0 && y < trackNorthY0) || (y >= islandY0 && y <= islandY1) || (y >= trackSouthY0 + TRACK_W && y <= platY1);
            setFloor(x, y, platZ, isPlatform ? MAT.tile_dark : MAT.stone_floor);
        }
    }
    const tunnels = [];
    for (const ty0 of [trackNorthY0, trackSouthY0]) {
        for (const xs of [[0, PORTAL_DEPTH - 1], [W - PORTAL_DEPTH, W - 1]]) {
            for (let x = xs[0]; x <= xs[1]; x++) for (let y = ty0; y < ty0 + TRACK_W; y++) {
                s.set(x, y, mezzZ, MAT.concrete);
                for (let z = mezzZ + 1; z <= mezzZ + 3 && z < s.height; z++) s.set(x, y, z, MAT.concrete_wall);
            }
            tunnels.push({ x0: xs[0], y0: ty0, w: PORTAL_DEPTH, d: TRACK_W, floorZ: trackZ, roofZ: mezzZ });
        }
    }

    const placeLineIfClear = (lx, ly, count, axis, matKey, h = 1, baseZ = platZ) => {
        for (let i = 0; i < count; i++) {
            const x = lx + (axis === 'x' ? i : 0);
            const y = ly + (axis === 'y' ? i : 0);
            if (!isFlankClear(x, y) || !s.inBounds(x, y, baseZ + h)) continue;
            for (let z = 1; z <= h; z++) s.set(x, y, baseZ + z, MAT[matKey]);
        }
    };
    const fixture = (x, y, piece, yaw, mat = MAT.appliance, floor = platZ) => {
        if (!isFlankClear(x,y) || s.get(x,y,floor+1) !== AIR) return;
        s.set(x,y,floor+1,mat);
        m.ctx.hints[`${x},${y},${floor+1}`] = {piece, yaw};
    };
    for (const {kind,x,y,side} of halls) {
        const dir = side === 'north' ? 1 : -1;
        const yaw = dir > 0 ? 0 : Math.PI;
        if (kind === 'waiting') {
            for (const dx of [-2,-1,1,2]) fixture(x+dx,y,'metro_seat',yaw,MAT.bench);
            placeLineIfClear(x-1,y-dir,2,'x','planter');
        } else if (kind === 'tickets') {
            for (const dx of [-2,0,2]) fixture(x+dx,y,'metro_ticket',yaw);
        } else {
            for (let dx=-3; dx<=3; dx++) for (let j=-2; j<=2; j++) {
                const px=x+dx, py=y+j*dir;
                if (!isFlankClear(px,py) || px <= 0 || px >= W - 1 || py <= 0 || py >= D - 1) continue;
                setFloor(px,py,platZ,MAT.ceramic);
                if (j === 2 && Math.abs(dx)<=1 || Math.abs(dx)<3 && Math.abs(j)<2) continue;
                s.set(px,py,platZ+1,MAT.concrete_wall);
                s.set(px,py,platZ+2,j === -2 ? MAT.concrete_wall : MAT.glass);
            }
            for (let dx=-1; dx<=1; dx++) fixture(x+dx,y,'metro_counter',yaw,MAT.desk);
            if (kind === 'kiosk') placeLineIfClear(x-2,y-dir,5,'x','shelving',2);
        }
        const gateY = dir > 0 ? northGalleryY0-2 : southGalleryY1+2;
        if (kind !== 'waiting') for (const dx of [-2,0,2]) fixture(x+dx,gateY,'metro_gate',yaw);
    }

    for (const lx of [6, cx - 1, mx(7)]) {
        placeLineIfClear(lx, platY0, 2, 'x', 'bench', 1, platZ);
        placeLineIfClear(lx, platY1, 2, 'x', 'bench', 1, platZ);
    }
    for (const x of [6, cx - 5, mx(cx - 4), mx(7)]) {
        for (const dx of [0,1]) {
            fixture(x+dx,islandY0+1,'metro_seat',Math.PI,MAT.bench);
            fixture(x+dx,my(islandY0+1),'metro_seat',0,MAT.bench);
        }
    }
    for (const x of [cx-8, mx(cx-8)]) for (const y of [midY, my(midY)]) fixture(x,y,'metro_ticket',y === midY ? 0 : Math.PI);
    const beamY = [midY - 1, midY];
    const beamX0 = spanWestX0, beamX1 = spanEastX1;
    m.beam(beamY.flatMap(y => Array.from({ length: beamX1 - beamX0 + 1 }, (_, i) => [beamX0 + i, y, mezzZ])), { tag: 'metro-beam', material: 'concrete_wall' });
    for (const fx of ISLAND_COLUMNS.map(f => beamX0 + Math.round((beamX1 - beamX0) * f))) {
        for (const px of [fx, mx(fx)]) {
            if (px <= spanWestX1 || px >= spanEastX0) continue;
            const cells = beamY.map(y => [px, y]);
            if (cells.some(([x, y]) => !isFlankClear(x, y) || s.get(x, y, platZ + 1) !== AIR)) continue;
            for (const [x, y] of cells) m.pillar(x, y, platZ + 1, mezzZ - 1, { tag: 'metro-column' });
            fixture(px, midY - 2, 'metro_seat', Math.PI, MAT.bench);
            fixture(px, midY + 1, 'metro_seat', 0, MAT.bench);
        }
    }
    fixture(cx - 1, midY - 1, 'metro_ticket', Math.PI);
    fixture(mx(cx - 1), my(midY - 1), 'metro_ticket', 0);

    const buildMezzCell = (x, y) => {
        if (!s.inBounds(x, y, mezzZ + 2)) return;
        s.set(x, y, mezzZ, MAT.concrete);
        clearCol(x, y, mezzZ + 1, mezzZ + 3);
    };
    for (const [spanX0, spanX1] of [[spanWestX0, spanWestX1], [spanEastX0, spanEastX1]]) {
        for (let y = northGalleryY0; y <= southGalleryY1; y++) {
            for (let x = spanX0; x <= spanX1; x++) buildMezzCell(x, y);
        }
        for (const py of [northGalleryY0, platY0 + 1, islandY0 + 1, islandY1 - 1, platY1 - 1, southGalleryY1]) {
            for (const px of [spanX0, spanX1]) {
                for (let z = 1; z <= platZ; z++) s.set(px, py, z, MAT.concrete_wall);
                m.pillar(px, py, platZ + 1, mezzZ - 1, { tag: 'metro-span-support' });
            }
        }
    }
    for (let x = spanWestX0; x <= spanEastX1; x++) {
        for (let y = northGalleryY0; y <= northGalleryY1; y++) buildMezzCell(x, y);
        for (let y = southGalleryY0; y <= southGalleryY1; y++) buildMezzCell(x, y);
    }
    for (const gx of [cx - 4, mx(cx - 4)]) {
        for (const gy of [northGalleryY0, southGalleryY1]) {
            for (let z = 1; z <= platZ; z++) s.set(gx, gy, z, MAT.concrete_wall);
            m.pillar(gx, gy, platZ + 1, mezzZ - 1, { tag: 'metro-gallery-column' });
        }
    }
    for (const x of [cx-5, mx(cx-5)]) {
        fixture(x,northGalleryY0+1,'metro_seat',0,MAT.bench,mezzZ);
        fixture(x,southGalleryY1-1,'metro_seat',Math.PI,MAT.bench,mezzZ);
    }

    const steps = mezzZ - platZ;
    const stairEntries = new Set();
    function buildMezzStair(sy, xBottom, dirX) {
        for (let i=0; i<steps; i++) {
            const sx = xBottom + dirX*i, sz = platZ+1+i;
            clearCol(sx, sy, platZ+1, mezzZ+3);
            for (let z=platZ+1; z<=sz; z++) {
                s.set(sx, sy, z, MAT.stairs_stone);
                m.ctx.hints[`${sx},${sy},${z}`] = {stairTop: mezzZ, stairYaw: dirX > 0 ? 0 : Math.PI, solid: true};
            }
            m.tagStructure(sx, sy, 'metro-stair');
        }
        stairEntries.add(`${xBottom+dirX*steps},${sy}`);
    }
    for (const sy of [northGalleryY0+1,northGalleryY1,southGalleryY0,southGalleryY1-1,midY,my(midY)]) {
        buildMezzStair(sy,spanWestX0-steps,1);
        buildMezzStair(sy,spanEastX1+steps,-1);
    }

    const isMezzFloor = (x, y) => s.inBounds(x, y, mezzZ) && s.get(x, y, mezzZ) === MAT.concrete && !inPortal(x);
    for (let y = northGalleryY0; y <= southGalleryY1; y++) {
        for (let x = spanWestX0; x <= spanEastX1; x++) {
            if (!isMezzFloor(x, y) || stairEntries.has(`${x},${y}`)) continue;
            const exposed = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !isMezzFloor(x + dx, y + dy));
            if (exposed && s.get(x, y, mezzZ + 1) === AIR) {
                s.set(x, y, mezzZ + 1, MAT.railing);
                m.ctx.hints[`${x},${y},${mezzZ + 1}`] = { railType: 'transit' };
            }
        }
    }

    const shift = Math.abs(seed | 0) % 3;
    const carNorthX = PORTAL_DEPTH + 2 + shift;
    const carSouthX = mx(carNorthX + CAR_LEN - 1);
    const placeCarriage = (x0, y0, dir) => {
        const cells = carriageCells(x0, y0, platZ);
        for (const [x, y, z, key] of cells) s.set(x, y, z, MAT[key]);
        m.object('metro_carriage', cells.map(([x, y, z]) => [x, y, z]), { axis: 'x', dir, size: [CAR_LEN, TRACK_W], tint: [0.66, 0.7, 0.74] });
    };
    placeCarriage(carNorthX, trackNorthY0, 1);
    placeCarriage(carSouthX, trackSouthY0, -1);

    for (let x = 0; x < W; x += 2) {
        for (const y of [trackNorthY0,trackSouthY0]) {
            m.decorAt('metro_track_tie',x+1,y+TRACK_W/2,{z:trackZ+1,free:true});
            if (inPortal(x)) continue;
            m.decorAt('metro_edge',x+.5,y-1,{z:platZ+1,free:true});
            m.decorAt('metro_edge',x+.5,y+TRACK_W,{z:platZ+1,yaw:Math.PI,free:true});
        }
    }
    for (const rx of [6, cx, mx(6)]) {
        m.decorAt('metro_roundel', rx, platY0 + 1, { z: platZ + 1, yaw: 0, free: true });
        m.decorAt('metro_roundel', rx, platY1 - 1, { z: platZ + 1, yaw: Math.PI, free: true });
        m.decorAt('bollard_light', rx + 2, platY0 + 2, { z: platZ + 1, free: true });
        m.decorAt('bollard_light', rx + 2, platY1 - 2, { z: platZ + 1, free: true });
    }
    for (const x of [4, cx-6, mx(cx-6), mx(4)]) {
        for (const y of [0,D-1]) m.decorAt('metro_strip',x,y+(y ? -.36 : .36),{z:platZ+2,free:true});
        for (const y of [northGalleryY1,southGalleryY0]) {
            if (x >= spanWestX0 && x <= spanEastX1) m.decorAt('metro_strip',x,y,{z:mezzZ,free:true});
        }
    }
    for (const x of [spanWestX0+1,spanEastX0+1]) {
        for (const y of [trackNorthY0,trackSouthY0]) m.decorAt('metro_strip',x,y+TRACK_W/2,{z:mezzZ,free:true});
    }

    for (let x = 1; x <= W - 2; x++) {
        for (let y = 1; y <= D - 2; y++) m.reserve(x, y, x, y);
    }

    if (m.terrainMeta?.dz) {
        for (let y = 0; y < D; y++) {
            for (let x = 0; x < W; x++) {
                const track = inTrack(y);
                m.terrainMeta.dz[x + y * W] = track ? (trackZ - G) : 0;
                if (m.terrainMeta.kindMap) m.terrainMeta.kindMap[x + y * W] = track ? 'track' : 'station';
            }
        }
    }

    return {
        kind: 'station',
        x0: 0,
        x1: W - 1,
        y0: trackNorthY0,
        y1: trackSouthY0 + TRACK_W - 1,
        trackW: TRACK_W,
        platX0: 1,
        platX1: W - 2,
        platY0,
        platY1,
        trackNorthY0,
        trackSouthY0,
        trackZ,
        platZ,
        mezzZ,
        carNorthX,
        carSouthX,
        carLen: CAR_LEN,
        tunnels: [trackNorthY0, trackSouthY0].map(y0 => ({ y0, y1: y0 + TRACK_W, floorZ: trackZ + 1, roofZ: mezzZ })),
        halls, spanWestX0, spanEastX0, islandY0, islandY1, ladders: 0
    };
}
