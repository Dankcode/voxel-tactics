import { doubleCurveFootprint } from '../../../../shared/voxel/DoubleTileCurves.js';

import * as THREE from 'three';
import { wallFootprint, bandFootprint, BANDS, WALL_THICKNESS } from '../../../../shared/voxel/ConnectedShapes.js';
import { box, blob, merge } from './Geo.js';

export function prismGeometry(poly, bottom = 0, top = 1, sides = true, closeSeams = true) {
    const area = poly.reduce((sum, [x,y], i) => {
        const [a,b] = poly[(i+1) % poly.length];
        return sum + x*b - y*a;
    }, 0);
    if (area < 0) poly = [...poly].reverse();
    const positions=[], normals=[], uvs=[], indices=[];
    const vertex=(p,h,n)=>{positions.push(p[0]-.5,h,p[1]-.5);normals.push(...n);uvs.push(p[0],p[1]);};
    const triangles=THREE.ShapeUtils.triangulateShape(poly.map(p=>new THREE.Vector2(...p)),[]);
    poly.forEach(p=>vertex(p,top,[0,1,0]));
    for (const [a,b,c] of triangles) indices.push(c,b,a);
    if (sides) {
        const count=positions.length/3;
        poly.forEach(p=>vertex(p,bottom,[0,-1,0]));
        for (const [a,b,c] of triangles) indices.push(count+a,count+b,count+c);
        poly.forEach((p,i)=>{
            const q=poly[(i+1)%poly.length];

            if (!closeSeams && ((p[0]===0&&q[0]===0)||(p[0]===1&&q[0]===1)||(p[1]===0&&q[1]===0)||(p[1]===1&&q[1]===1))) return;
            const dx=q[0]-p[0],dy=q[1]-p[1],l=Math.hypot(dx,dy);
            if (l < 1e-8) return;
            const n=[dy/l,0,-dx/l];
            const start=positions.length/3;
            vertex(p,bottom,n);vertex(q,bottom,n);vertex(q,top,n);vertex(p,top,n);
            indices.push(start,start+2,start+1,start,start+3,start+2);
        });
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setIndex(indices);
    return g;
}
export const CONNECTED_PIECES={};

export const SQUARE_WALL_SOFTEN = 0.08;
export const squareWallRenderFootprint = mask => bandFootprint(mask, WALL_THICKNESS, SQUARE_WALL_SOFTEN);

export const RUNTIME_CONNECTED = [];
for(let mask=0;mask<16;mask++) {
    CONNECTED_PIECES[`square_wall_${mask}`]={meta:{group:'square-wall'},build:()=>[{slot:'self',geometry:prismGeometry(squareWallRenderFootprint(mask))}]};
    CONNECTED_PIECES[`square_cap_${mask}`]={meta:{group:'square-wall'},build:()=>[{slot:'cap',geometry:prismGeometry(squareWallRenderFootprint(mask),1,1.016,false)}]};
    RUNTIME_CONNECTED.push(`square_wall_${mask}`, `square_cap_${mask}`);
    CONNECTED_PIECES[`joined_wall_${mask}`]={meta:{group:'connected-wall',text:'Rounded connected wall; shared collision silhouette'},build:()=>[{slot:'self',geometry:prismGeometry(wallFootprint(mask))}]};
    CONNECTED_PIECES[`joined_cap_${mask}`]={meta:{group:'connected-wall'},build:()=>[{slot:'cap',geometry:prismGeometry(wallFootprint(mask),1,1.016,false)}]};
}

const LINER_DEFS = [
    ['interior_liner_core', 0.40, 0, false],
    ['interior_liner_core_base', 0.40, 0, true],
    ['interior_liner_arm_r', 0.30, 0.35, false],
    ['interior_liner_arm_r_base', 0.30, 0.35, true],
    ['interior_liner_arm_l', 0.30, -0.35, false],
    ['interior_liner_arm_l_base', 0.30, -0.35, true]
];
for (const [id, w, ox, base] of LINER_DEFS) {
    CONNECTED_PIECES[id] = {
        meta: { group: 'interior-liner', text: 'Interior drywall liner and baseboard for room-facing walls' },
        build: () => [
            { slot: 'interior_wall', geometry: box(w, 0.996, 0.020, ox, 0, 0.212) },
            ...(base ? [{ slot: 'interior_trim', geometry: box(w, 0.13, 0.030, ox, 0, 0.217) }] : [])
        ]
    };
    RUNTIME_CONNECTED.push(id);
}

export const GROUPED = {
    hedge: { slot: 'hedge', top: 0.86 },
    planter: { slot: 'self', top: 0.6, soil: true },
    sandbag: { slot: 'sandbag', top: 0.9 },
    drystone: { slot: 'drystone', top: 0.78, coping: 0.12 }
};
for (const [family, def] of Object.entries(GROUPED)) {
    const band = BANDS[family];
    for (let mask = 0; mask < 16; mask++) {
        const poly = bandFootprint(mask, band.thickness, band.radius);
        CONNECTED_PIECES[`joined_${family}_${mask}_top`] = { meta: { group: 'connected-cover', text: `Connected ${family} run, top module` }, build: () => {
            const parts = [{ slot: def.slot, geometry: prismGeometry(poly, 0, def.top) }];
            if (def.coping) parts.push({ slot: 'coping', geometry: prismGeometry(bandFootprint(mask, band.thickness + 0.12, band.radius), def.top, def.top + def.coping) });
            if (def.soil) parts.push({ slot: 'soil', geometry: prismGeometry(bandFootprint(mask, band.thickness - 0.14, band.radius * 0.6), def.top - 0.04, def.top + 0.014, false) });
            return parts;
        } };
        CONNECTED_PIECES[`joined_${family}_${mask}_full`] = { meta: { group: 'connected-cover' }, build: () => [{ slot: def.slot, geometry: prismGeometry(poly, 0, 1) }] };
    }
}

CONNECTED_PIECES.planter_plants = { meta: { group: 'connected-cover', text: 'Shrubs and flowers in a planter cell', overhang: true }, build: () => [
    { slot: 'leaves', geometry: merge([blob(0.24, 1, 3, [1.2, 0.8, 1], 0.3).translate(-0.18, 0.72, 0), blob(0.22, 1, 8, [1, 1.1, 1], 0.3).translate(0.2, 0.74, 0.05)]) },
    { slot: 'flowers', geometry: merge([blob(0.07, 0, 2).translate(-0.05, 0.86, 0.18), blob(0.07, 0, 4).translate(0.3, 0.84, -0.16)]) }
] };

for(const kind of ['wall','floor','glass','apron'])for(let turn=0;turn<4;turn++)for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){
 const poly=doubleCurveFootprint({kind:kind==='glass'?'wall':kind,turn,dx,dy});
 CONNECTED_PIECES[`double_curve_${kind}_${turn}_${dx}_${dy}`]={meta:{group:'double-tile-curve',text:'Shared radius across diagonal modules; collision-matched'},build:()=>poly.length<3?[]:[
  {slot:kind==='glass'?'glass':'self',geometry:prismGeometry(poly,0,['floor','apron'].includes(kind)?1:.96,true,true)},
  ...(!['floor','apron'].includes(kind)?[{slot:kind==='glass'?'frame':'frame_white',geometry:prismGeometry(poly,.96,1,true,true)}]:[])
 ]};
}

CONNECTED_PIECES.double_curve_ground_base={meta:{group:'ground-underlay'},build:()=>[{slot:'self',geometry:prismGeometry([[0,0],[1,0],[1,1],[0,1]],0,.85,true,true)}]};
