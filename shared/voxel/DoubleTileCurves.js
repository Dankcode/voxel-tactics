import { MATERIALS, MAT, AIR } from './Materials.js';
const cache=new Map();
function clip(poly,axis,limit,keepGreater){
    const out=[],inside=p=>keepGreater?p[axis]>=limit-1e-9:p[axis]<=limit+1e-9;
    for(let i=0;i<poly.length;i++){
        const a=poly[i],b=poly[(i+1)%poly.length],ia=inside(a),ib=inside(b);
        if(ia)out.push(a);
        if(ia!==ib){const t=(limit-a[axis])/(b[axis]-a[axis]);out.push(a.map((v,j)=>j===axis?limit:v+(b[j]-v)*t));}
    }
    return out;
}
export function ringFootprint(radius, dx, dy, slab = false) {
    const key = `ring:${radius}:${dx}:${dy}:${slab}`;
    if (cache.has(key)) return cache.get(key);
    const nearest = Math.hypot(Math.max(0, Math.abs(dx) - .5), Math.max(0, Math.abs(dy) - .5));
    const farthest = Math.hypot(Math.abs(dx) + .5, Math.abs(dy) + .5);
    if (nearest >= radius + .2 || farthest <= radius - .2) return [];
    const step = Math.PI / 96, middle = Math.round(Math.atan2(dy, dx) / step);
    const span = Math.ceil(1 / (radius * step)) + 1;
    let poly = [];
    for (const side of [1, -1]) {
        const r = radius + (slab && side > 0 ? 2 : side * .2);
        for (let i = -span; i <= span; i++) {
            const angle = (middle + i * side) * step;
            poly.push([.5 + r * Math.cos(angle) - dx, .5 + r * Math.sin(angle) - dy]);
        }
    }
    for (const axis of [0, 1]) poly = clip(clip(poly, axis, 0, true), axis, 1, false);
    poly = poly.filter(([x, y], i) => {
        const prev = poly[(i + poly.length - 1) % poly.length];
        return Math.hypot(x - prev[0], y - prev[1]) > 1e-7;
    });
    cache.set(key, poly);
    return poly;
}
export function doubleCurveFootprint({turn=0,dx=0,dy=0,kind='wall',radius:ringRadius,h}){
    if (kind === 'ring') return ringFootprint(ringRadius, dx, dy, h === 0);
    const key=`${turn}:${dx}:${dy}:${kind}`;if(cache.has(key))return cache.get(key);
    const points=[],radius=['floor','apron'].includes(kind)?2:1.7;
    for(let i=0;i<=32;i++){const a=Math.PI+i*Math.PI/64;points.push([2+radius*Math.cos(a),2+radius*Math.sin(a)]);}
    if(kind==='floor')points.push([2,2]);
    else if(kind==='apron')points.unshift([0,0]);
    else for(let i=32;i>=0;i--){const a=Math.PI+i*Math.PI/64;points.push([2+1.3*Math.cos(a),2+1.3*Math.sin(a)]);}
    let poly=points.map(([x,y])=>{for(let i=0;i<turn;i++)[x,y]=[2-y,x];return[x,y]});
    poly=clip(clip(clip(clip(poly,0,dx,true),0,dx+1,false),1,dy,true),1,dy+1,false);
    poly=poly.map(([x,y])=>[Math.max(0,Math.min(1,x-dx)),Math.max(0,Math.min(1,y-dy))]);

    poly=poly.filter((p,i)=>Math.hypot(p[0]-poly[(i+1)%poly.length][0],p[1]-poly[(i+1)%poly.length][1])>1e-8);
    cache.set(key,poly);return poly;
}
export function curveCell(store,x,y,z){const spec=store.curveCells?.get(`${x},${y},${z}`);return spec&&store.get(x,y,z)===spec.material?spec:null;}
export const curvePiece=spec=>`double_curve_${spec.kind}_${spec.turn}_${spec.dx}_${spec.dy}`;

export function stampDoubleCurve(store,{x,y,z,turn=0,height=2,wall='concrete_wall',floor='concrete',underlay=null,preserveFloor=false}){
    if(!Number.isInteger(turn)||turn<0||turn>3||![x,y,z,height].every(Number.isInteger)||height<0||!MAT[wall]||!MAT[floor])throw Error('Invalid double-tile curve');
    if(!store.inBounds(x,y,z)||!store.inBounds(x+1,y+1,z+height))throw Error('Double-tile curve outside map');
    for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++)for(let h=0;h<=height;h++){
        const kind=h===0?'floor':'wall',material=h===0&&preserveFloor?(store.get(x+dx,y+dy,z)||MAT[floor]):MAT[h===0?floor:wall],spec={turn,dx,dy,kind,material};
        if(h===0&&(z===(store.datum??1)||underlay!=null))spec.underlay=underlay??store.curveCells.get(`${x+dx},${y+dy},${z}`)?.underlay??store.get(x+dx,y+dy,z)??MAT.concrete;
        const key=`${x+dx},${y+dy},${z+h}`,poly=doubleCurveFootprint(spec);
        store.set(x+dx,y+dy,z+h,poly.length>=3?material:AIR);
        if(poly.length>=3)store.curveCells.set(key,spec);else store.curveCells.delete(key);
        store.version++;
        store.markDirty(x+dx,y+dy,z+h);store.surfaceCache.delete(x+dx+(y+dy)*store.width);
        for(const cache of store.profileSurfaceCache.values())cache.delete(x+dx+(y+dy)*store.width);
    }
}

export function curveBuildingCorners(store,building,{wall=building.wall||'concrete_wall',floor='ceramic',roof='concrete',hints=null}={}){
    if(!building.rounded||building.w<5||building.d<5)return;
    const {x0,y0,w,d,baseZ,storeys}=building;
    const accessCells=(building.access||[]).flatMap(rec=>rec.module==='fire_escape'
        ?[...(rec.landings||[]).flatMap(l=>l.cells||[]),...(rec.runs||[]).flatMap(r=>r.cells||[])]
        :rec.landing?[rec.landing,{x:rec.x,y:rec.y}]:[]);
    const protectedCells=[...(building.doors||[]),...(building.stairs||[]).flatMap(run=>[run.before,...run.cells,run.after]),...accessCells].filter(Boolean);
    for(let s=0;s<=storeys;s++)for(const [turn,x,y]of [[0,x0,y0],[1,x0+w-2,y0],[2,x0+w-2,y0+d-2],[3,x0,y0+d-2]]){
        if(protectedCells.some(p=>p.x>=x-1&&p.x<=x+2&&p.y>=y-1&&p.y<=y+2))continue;
        let hasOpeningOrAccess=false;
        for(let dy=0;dy<2&&!hasOpeningOrAccess;dy++)for(let dx=0;dx<2&&!hasOpeningOrAccess;dx++){
            for(let hh=0;hh<=(s===storeys?0:2);hh++){
                const m=store.get(x+dx,y+dy,baseZ+s*3+hh);
                if(m===MAT.ladder||m===MAT.door||m===MAT.door_open||m===MAT.door_locked){hasOpeningOrAccess=true;break;}
            }
        }
        if(hasOpeningOrAccess)continue;
        stampDoubleCurve(store,{x,y,z:baseZ+s*3,turn,height:s===storeys?0:2,wall,floor:s===storeys?roof:floor,preserveFloor:true,underlay:s===0?store.get(turn===0||turn===3?x0-1:x0+w,turn<2?y0:y0+d-1,baseZ):null});
        for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++)for(let h=0;h<=(s===storeys?0:2);h++){
            const key=`${x+dx},${y+dy},${baseZ+s*3+h}`;
            const vid=store.get(x+dx,y+dy,baseZ+s*3+h);
            if(h===2&&vid!==MAT.glass)store.windowOpenings?.delete(`${x+dx},${y+dy},${baseZ+s*3}`);
            if(hints&&(!vid||(vid!==MAT.glass&&hints[key]?.windowStyle)))delete hints[key];
        }
        if(s<storeys&&Array.isArray(building.windows)){
            building.windows=building.windows.filter(win=>!(win.storey===s&&win.x>=x&&win.x<=x+1&&win.y>=y&&win.y<=y+1&&store.get(win.x,win.y,win.z)!==MAT.glass));
        }
    }
}

export function roundRoadCorners(store,{z=store.datum??1,blocked=()=>false,allLevels=false}={}){
 const levels=new Set([z]);
 if(allLevels){
  for(let y=1;y<store.depth-1;y++)for(let x=1;x<store.width-1;x++){
   for(let zz=1;zz<store.height-1;zz++){
    const id=store.get(x,y,zz);
    if((id===MAT.asphalt||id===MAT.road_mark||id===MAT.cobble||id===MAT.road)&&!store.isSolid(x,y,zz+1))levels.add(zz);
   }
  }
 }
 let count=0;
 const ROAD_IDS = [MAT.asphalt, MAT.road_mark, MAT.road, MAT.cobble];
 const CURB_IDS = [MAT.concrete, MAT.paving, MAT.stone_floor, MAT.sand, MAT.lawn, MAT.grass];
 for(const lz of levels){
  const road=(x,y)=>ROAD_IDS.includes(store.get(x,y,lz))&&!store.isSolid(x,y,lz+1);
  const paved=(x,y)=>CURB_IDS.includes(store.get(x,y,lz))&&!store.isSolid(x,y,lz+1);
  const used=new Set();
  for(let y=1;y<store.depth-2;y++)for(let x=1;x<store.width-2;x++){
   if(![0,1,2,3].every(i=>paved(x+i%2,y+(i>>1))&&!blocked(x+i%2,y+(i>>1))&&!used.has(`${x+i%2},${y+(i>>1)}`)))continue;
   for(let turn=0;turn<4;turn++){
    const west=turn===0||turn===3,north=turn<2;
    if(![0,1].every(i=>road(west?x-1:x+2,y+i)&&road(x+i,north?y-1:y+2)))continue;
    const floor=MATERIALS[store.get(x,y,lz)]?.key||'concrete';
    const roadId=store.get(west?x-1:x+2,y,lz);
    const underlay=roadId===MAT.road_mark?MAT.asphalt:(ROAD_IDS.includes(roadId)?roadId:MAT.asphalt);
    stampDoubleCurve(store,{x,y,z:lz,turn,height:0,floor,underlay,preserveFloor:true});
    for(let i=0;i<4;i++)used.add(`${x+i%2},${y+(i>>1)}`);count++;break;
   }
  }
 }
 return count;
}
