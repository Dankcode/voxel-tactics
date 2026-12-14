import { MAT, AIR } from '../voxel/Materials.js';

import { solveWaveFunctionCollapse } from '../generation/WaveFunctionCollapse.js';
import { createRng, hashString } from '../util/Rng.js';

function stationHalls(W, D, seed) {
    const parcels = [];
    for (const side of ['north','south']) {
        for (let i=0; i<5; i++) {
            const x = Math.floor((i+1)*W/6);
            parcels.push({ id: side+i, side, i, x, y: side === 'north' ? 4 : D-5 });
        }
    }
    const nodes = parcels.map(p => ({
        id: p.id, neighbors: parcels.filter(q => p.side === q.side ? Math.abs(q.i-p.i) === 1 : q.i === p.i)
            .map(q => ({id:q.id, direction:p.side === q.side ? 'along' : 'across'}))
    }));
    const types = ['tickets','waiting','information','kiosk'];
    const domains = new Map(parcels.map(p => [p.id, p.i === 2 ? ['tickets','information'] : types]));
    const plan = solveWaveFunctionCollapse({
        nodes, domains, seed: `station:${seed}`,
        tiles: types.map(id => ({id, weight: id === 'waiting' ? 2 : 1})),
        compatible: (a,b) => a !== b
    });
    return parcels.map(({id,side,x,y}) => ({side,x,y,kind:plan.get(id)}));
}

export function planMetroTrack(plot) {
    if (!plot?.metro) return null;
    const { W, D, datum = 4, seed = 1 } = plot;
    const G = datum;
    const trackZ = G - 1;
    const platZ = G;
    const mezzZ = G + 3;

    const rng = createRng(hashString(`metro:${seed}`));
    const halls = stationHalls(W, D, seed);
    const midY = Math.floor(D / 2) + rng.pick([-1,0,1]);
    const islandY0 = midY - 4;
    const islandY1 = midY + 3;
    const trackNorthY0 = islandY0 - 2;
    const trackSouthY0 = islandY1 + 1;
    const platY0 = Math.max(8, trackNorthY0 - 3);
    const platY1 = Math.min(D - 9, trackSouthY0 + 4);
    const crossWestX1 = 5;
    const crossEastX0 = W - 6;

    const bridgeW = rng.pick([3,4]);
    const spanWestX0 = Math.floor(W * 0.27) + rng.pick([-2,0,2]);
    const spanWestX1 = spanWestX0 + bridgeW - 1;
    const spanEastX0 = W - Math.floor(W * 0.27) - bridgeW + rng.pick([-2,0,2]);
    const spanEastX1 = spanEastX0 + bridgeW - 1;
    const northGalleryY0 = Math.max(6, platY0 - 3);
    const northGalleryY1 = northGalleryY0 + 2;
    const southGalleryY0 = Math.min(D - 9, platY1 + 1);
    const southGalleryY1 = southGalleryY0 + 2;

    const protectedCoords = [];
    for (let x = 14; x <= W - 15; x += 6) {
        protectedCoords.push([x, trackNorthY0], [x, trackSouthY0]);
    }

    return {
        kind: 'station',
        seed, halls,
        x0: 0,
        x1: W - 1,
        y0: trackNorthY0,
        y1: trackSouthY0 + 1,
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

export function compileMetroTrack(m, metro, layout) {
    if (!metro) return null;
    const s = m.store;
    const G = m.G;
    const W = layout.width, D = layout.depth;
    const {
        seed = 1, halls,
        trackNorthY0, trackSouthY0, islandY0, islandY1,
        platY0, platY1,
        crossWestX1, crossEastX0,
        spanWestX0, spanWestX1, spanEastX0, spanEastX1,
        northGalleryY0, northGalleryY1, southGalleryY0, southGalleryY1,
        trackZ, platZ, mezzZ
    } = metro;
    const cx = Math.floor(W / 2);
    const midY = Math.floor((islandY0 + islandY1) / 2);
    const flankSet = new Set((layout.lineOfPlay?.flanks || []).flatMap(f => f.path || []).map(([x, y]) => `${x},${y}`));
    const isFlankClear = (x, y) => !flankSet.has(`${x},${y}`);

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

    for (let y = 1; y <= D - 2; y++) {
        for (let x = 1; x <= W - 2; x++) {
            const inTrackN = y === trackNorthY0 || y === trackNorthY0 + 1;
            const inTrackS = y === trackSouthY0 || y === trackSouthY0 + 1;
            const inEndCrossing = x <= crossWestX1 || x >= crossEastX0;
            const inTrackPit = (inTrackN || inTrackS) && !inEndCrossing;

            if (inTrackPit) {
                setFloor(x, y, trackZ, MAT.gravel);
            } else {
                const isPlatform = (y >= platY0 && y < trackNorthY0) || (y >= islandY0 && y <= islandY1) || (y > trackSouthY0 + 1 && y <= platY1);
                const isTile = isPlatform || inEndCrossing;
                setFloor(x, y, platZ, isTile ? MAT.tile_dark : MAT.stone_floor);
            }
        }
    }

    for (const bx of [0, W - 1]) {
        for (let y = trackNorthY0; y <= trackSouthY0 + 1; y++) {
            if (y > islandY1 || y < islandY0) {
                s.set(bx, y, 0, MAT.bedrock);
                for (let z = 1; z <= mezzZ + 3 && z < s.height; z++) s.set(bx, y, z, MAT.concrete_wall);
            }
        }
    }
    for (const portalX of [1, 2, W - 3, W - 2]) {
        for (const ty of [trackNorthY0, trackNorthY0 + 1, trackSouthY0, trackSouthY0 + 1]) {
            if (s.inBounds(portalX, ty, mezzZ)) s.set(portalX, ty, mezzZ, MAT.concrete);
        }
    }

    const buildPillar = (x, y, hTop = mezzZ + 1) => {
        if (!s.inBounds(x, y, hTop)) return;
        s.set(x, y, 0, MAT.bedrock);
        for (let z = 1; z <= hTop; z++) s.set(x, y, z, MAT.concrete_wall);
    };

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
                if (!isFlankClear(px,py)) continue;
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

    const benchXs = [7, cx - 2, W - 9];
    for (const lx of benchXs) placeLineIfClear(lx, platY0, 2, 'x', 'bench', 1, platZ);
    for (const lx of benchXs) placeLineIfClear(lx, platY1, 2, 'x', 'bench', 1, platZ);

    for (const px of [9, cx - 2, W - 11]) {
        if (isFlankClear(px, islandY0 + 1)) buildPillar(px, islandY0 + 1, platZ + 3);
        if (isFlankClear(px, islandY1 - 1)) buildPillar(px, islandY1 - 1, platZ + 3);
    }
    for (const x of [8, cx-5, cx+4, W-10]) {
        for (const dx of [0,1]) {
            fixture(x+dx,midY-1,'metro_seat',Math.PI,MAT.bench);
            fixture(x+dx,midY+2,'metro_seat',0,MAT.bench);
        }
    }
    for (const x of [cx-8, cx+7]) fixture(x,midY,'metro_ticket',0);

    const buildMezzCell = (x, y) => {
        if (!s.inBounds(x, y, mezzZ + 2)) return;
        s.set(x, y, mezzZ, MAT.concrete);
        clearCol(x, y, mezzZ + 1, mezzZ + 3);
    };

    for (const spanX0 of [spanWestX0, spanEastX0]) {
        const spanX1 = spanX0 === spanWestX0 ? spanWestX1 : spanEastX1;
        for (let y = northGalleryY0; y <= southGalleryY1; y++) {
            for (let x = spanX0; x <= spanX1; x++) buildMezzCell(x, y);
        }
        for (const py of [northGalleryY0, platY0 + 1, islandY0 + 1, islandY1 - 1, platY1 - 1, southGalleryY1]) {
            for (const px of [spanX0, spanX1]) {
                for (let z = 1; z < mezzZ; z++) s.set(px, py, z, MAT.concrete_wall);
            }
        }
    }

    for (let x = spanWestX0; x <= spanEastX1; x++) {
        for (let y = northGalleryY0; y <= northGalleryY1; y++) buildMezzCell(x, y);
        for (let y = southGalleryY0; y <= southGalleryY1; y++) buildMezzCell(x, y);
    }
    for (const gx of [cx - 4, cx + 3]) {
        for (let z = 1; z < mezzZ; z++) {
            s.set(gx, northGalleryY0, z, MAT.concrete_wall);
            s.set(gx, southGalleryY1, z, MAT.concrete_wall);
        }
    }

    for (const x of [cx-5,cx+4]) {
        fixture(x,northGalleryY0+1,'metro_seat',0,MAT.bench,mezzZ);
        fixture(x,southGalleryY1-1,'metro_seat',Math.PI,MAT.bench,mezzZ);
    }

    const stairEntries = new Set();
    function buildMezzStair(sy, xBottom, dirX) {
        for (let i=0; i<3; i++) {
            const sx = xBottom + dirX*i, sz = platZ+1+i;
            clearCol(sx, sy, platZ+1, mezzZ+3);
            for (let z=platZ+1; z<=sz; z++) {
                s.set(sx, sy, z, MAT.steel_stair);
                m.ctx.hints[`${sx},${sy},${z}`] = {stairTop: mezzZ, stairYaw: dirX > 0 ? 0 : Math.PI};
            }
        }
        stairEntries.add(`${xBottom+dirX*3},${sy}`);
    }
    for (const sy of [northGalleryY0+1,northGalleryY1,southGalleryY0,southGalleryY0+1,midY,midY+1]) {
        buildMezzStair(sy,spanWestX0-3,1);
        buildMezzStair(sy,spanEastX1+3,-1);
    }

    const isMezzFloor = (x, y) => s.inBounds(x, y, mezzZ) && s.get(x, y, mezzZ) === MAT.concrete;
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

    const shift = Math.abs(seed | 0) % 4;
    const carNorthX = spanWestX1 + 2 + shift;
    const carSouthX = spanEastX0 - 10 - shift;
    m.vehicle('metro_car', carNorthX, trackNorthY0, 'x', 1, null, trackZ);
    m.vehicle('metro_car', carSouthX, trackSouthY0, 'x', -1, null, trackZ);

    for (let x = crossWestX1+1; x < crossEastX0; x+=2) {
        for (const y of [trackNorthY0,trackSouthY0]) {
            m.decorAt('metro_track_tie',x+.5,y+.5,{z:trackZ+1,free:true});
            m.decorAt('metro_edge',x+.5,y-1,{z:platZ+1,free:true});
            m.decorAt('metro_edge',x+.5,y+2,{z:platZ+1,yaw:Math.PI,free:true});
        }
    }
    for (const rx of [7, cx - 2, W - 9]) {
        m.decorAt('metro_roundel', rx, platY0 + 1, { z: platZ + 1, yaw: 0, free: true });
        m.decorAt('metro_roundel', rx, platY1 - 1, { z: platZ + 1, yaw: Math.PI, free: true });
        m.decorAt('bollard_light', rx + 2, platY0 + 2, { z: platZ + 1, free: true });
        m.decorAt('bollard_light', rx + 2, platY1 - 2, { z: platZ + 1, free: true });
    }
    for (const x of [4, cx-6, cx+6, W-5]) {
        for (const y of [0,D-1]) m.decorAt('metro_strip',x,y+(y ? -.36 : .36),{z:platZ+2,free:true});
        for (const y of [northGalleryY1,southGalleryY0]) {
            if (x >= spanWestX0 && x <= spanEastX1) m.decorAt('metro_strip',x,y,{z:mezzZ,free:true});
        }
    }
    for (const x of [spanWestX0+1,spanEastX0+1]) {
        for (const y of [trackNorthY0,trackSouthY0]) m.decorAt('metro_strip',x,y+.5,{z:mezzZ,free:true});
    }

    for (let x = 1; x <= W - 2; x++) {
        for (let y = 1; y <= D - 2; y++) m.reserve(x, y, x, y);
    }

    if (m.terrainMeta?.dz) {
        for (let y = 0; y < D; y++) {
            for (let x = 0; x < W; x++) {
                const inTrack = ((y === trackNorthY0 || y === trackNorthY0 + 1) || (y === trackSouthY0 || y === trackSouthY0 + 1)) && x > crossWestX1 && x < crossEastX0;
                m.terrainMeta.dz[x + y * W] = inTrack ? (trackZ - G) : (isMezzFloor(x, y) ? (mezzZ - G) : 0);
                if (m.terrainMeta.kindMap) m.terrainMeta.kindMap[x + y * W] = inTrack ? 'track' : (isMezzFloor(x, y) ? 'bridge' : 'station');
            }
        }
    }
    if (m.terrainMeta?.tunnels) {
        m.terrainMeta.tunnels.push(
            { x0: 1, y0: trackNorthY0, w: 3, d: trackSouthY0 - trackNorthY0 + 2, floorZ: trackZ, roofZ: mezzZ },
            { x0: W - 4, y0: trackNorthY0, w: 3, d: trackSouthY0 - trackNorthY0 + 2, floorZ: trackZ, roofZ: mezzZ }
        );
    }

    return {
        kind: 'station',
        x0: 0,
        x1: W - 1,
        y0: trackNorthY0,
        y1: trackSouthY0 + 1,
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
        halls, spanWestX0, spanEastX0, islandY0, islandY1, ladders: 0
    };
}
