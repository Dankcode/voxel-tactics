import { curveBuildingCorners } from '../voxel/DoubleTileCurves.js';

import { MAT, AIR } from '../voxel/Materials.js';
import { wallMask } from '../voxel/ConnectedShapes.js';
import { createStairRun } from '../world/StairRun.js';
import { furnish } from '../mission/modern/ModernBuilder.js';
import { createRng, hashString } from '../util/Rng.js';
import { placeFireEscape, placeRoofLadder, compileFireEscape, validateAccessModule, facadeOrigin, roofLadderTemplate, reserveFireEscape, SIDE_FRAME } from './AccessModules.js';
import { STOREY } from './KitMetric.js';
import { buildingEra, roundedBuilding, markBuildingEdges } from '../mission/BuildingEra.js';
import { furnishBuilding } from './FurnishSolver.js';
const key=(x,y)=>`${x},${y}`;
const WALLS=new Set(['stucco','brick','concrete_wall','siding','stone','city_wall','timber']);
const SIDE_OUT={n:[0,-1],s:[0,1],e:[1,0],w:[-1,0]};

export function perimeterSide(b,x,y){return y===0?'n':y===b.d-1?'s':x===0?'w':x===b.w-1?'e':null;}

export function finishFrontages(m, plans) {
    const { store, ctx } = m;
    for (const b of m.buildings) {
        const plan = plans.find(p => p.id === b.id);
        if (!plan?.curvedFrontage && !b.curvedFrontage) continue;
        for (const dx of [1, -1]) for (const dy of [1, -1]) {
            const x = b.x0 + (dx > 0 ? 0 : b.w - 1), y = b.y0 + (dy > 0 ? 0 : b.d - 1);
            const mask = (dx > 0 ? 1 : 4) | (dy > 0 ? 2 : 8);
            if (b.doors.some(d => Math.abs(d.x - x) + Math.abs(d.y - y) <= 1)) continue;
            if (m.buildings.some(other => other !== b && x >= other.x0 - 1 && x <= other.x0 + other.w &&
                y >= other.y0 - 1 && y <= other.y0 + other.d)) continue;
            const floors = Array.from({length: b.storeys}, (_, i) => b.baseZ + i * STOREY);
            if (floors.some(z => [1, 2].some(h => store.get(x, y, z + h) !== MAT[b.wall] ||
                wallMask(store, x, y, z + h) !== mask))) continue;
            store.squareCorners.delete(key(x, y));
            for (const z of floors) {
                const twoPanes = h => store.get(x + dx, y, z + h) === MAT.glass && store.get(x, y + dy, z + h) === MAT.glass;
                if (!twoPanes(2)) continue;
                const full = twoPanes(1);
                for (const h of full ? [1, 2] : [2]) {
                    store.set(x, y, z + h, MAT.glass);
                    ctx.hints[`${x},${y},${z + h}`] = { windowStyle: 'curtain' };
                }
                b.windows.push({ x, y, z: z + 2, storey: (z - b.baseZ) / STOREY, kind: full ? 'glazing' : 'band', curved: true });
            }
        }
    }
}

export function compileBuilding(m,b,{roomById=id=>m.ctx.rooms.find(r=>r.id===id)}={}) {
    const {store,ctx}=m,{x0,y0,w,d,storeys}=b,G=b.baseZ??m.G,top=G+STOREY*storeys;
    if(storeys<1||storeys>4||b.floors.length!==storeys)throw Error('compile.storeys: requires all 1–4 floor layouts');
    const wallKey=WALLS.has(b.wall)?b.wall:'stucco',WALL=MAT[wallKey];
    const out={id:b.id,name:b.id,program:b.program,role:b.program,x0,y0,w,d,baseZ:G,top,storeys,front:b.front,wall:wallKey,district:b.district||null,era:buildingEra(b),rooms:[],doors:[],windows:[],stairs:[],escapes:[],approach:[],exits:[],access:[]};
    out.rounded=roundedBuilding(b);markBuildingEdges(store,out,out.rounded?'modern':'old');
    const world=([x,y])=>[x+x0,y+y0];
    const roofSlab=b.roof==='pitched'?MAT.roof:MAT.concrete;
    for(let y=y0;y<y0+d;y++)for(let x=x0;x<x0+w;x++) {
        if(G>1)for(let z=1;z<G;z++)store.set(x,y,z,MAT.concrete);
        for(let z=G;z<=top+2;z++)store.set(x,y,z,AIR);
        for(let s=0;s<=storeys;s++) {
            const fz=G+s*STOREY;store.set(x,y,fz,s===storeys?roofSlab:MAT.oak_floor);
            if(s<storeys&&(x===x0||y===y0||x===x0+w-1||y===y0+d-1))for(let h=1;h<=2;h++)store.set(x,y,fz+h,WALL);
        }
    }
    if(b.roof==='pitched') {
        for(let layer=1;layer<=2&&top+layer<Math.min(store.height-1,17);layer++) {
            if(w-layer*2<3||d-layer*2<3)break;
            for(let y=y0+layer;y<y0+d-layer;y++)for(let x=x0+layer;x<x0+w-layer;x++)store.set(x,y,top+layer,MAT.roof);
        }
        out.lowRoof=true;
    }
    const perStorey=b.facade.some(p=>p.storey!=null);
    const windowPalette={
        brick:['divided','shuttered','sash'],siding:['factory','hopper'],stucco:['sash','shuttered','hopper'],concrete_wall:['ribbon','divided'],
        stone:['divided','shuttered'],city_wall:['divided','shuttered'],timber:['sash','shuttered'],metal:['factory','ribbon'],drystone:['shuttered','hopper']
    }[wallKey]||['sash'];
    const buildingWindow=windowPalette[hashString(`${m.id}:${b.id}:windows`)%windowPalette.length];
    for(const f of b.floors) {
        const fz=G+STOREY*f.floor;

        const PART=MAT.plaster;
        for(const [x,y] of f.walls.map(world))for(let h=1;h<=2;h++)store.set(x,y,fz+h,PART);
        for(const r of f.rooms) {
            const rec={id:ctx.nextRoomId(),name:r.id,buildingId:b.id,storey:f.floor,kind:r.kind,gameplay:r.gameplay!==false,cells:r.cells.map(world),floorZ:fz,lit:true,doors:[]};
            const floorMat=['bathroom','restroom','bath','kitchen','galley','utility','laundry'].includes(r.kind)
                ? MAT.ceramic
                : ['office','open_office','meeting','study','bedroom','ward','reading'].includes(r.kind)
                    ? MAT.carpet
                    : ['lobby','sales','grocery','hardware','market','convenience','shop','barroom','dining'].includes(r.kind)
                        ? MAT.tile_dark
                        : ['warehouse','loading','dispatch','packing','cold_storage','workshop','garage_bay','storeroom'].includes(r.kind)
                            ? MAT.stone_floor
                            : null;
            for(const [x,y] of rec.cells) {
                for(let h=1;h<=2;h++)store.rooms[store.index(x,y,fz+h)]=rec.id;
                if(floorMat)store.set(x,y,fz,floorMat);
            }
            out.rooms.push(rec);ctx.rooms.push(rec);
        }
        for(const door of f.doors) {
            const x=x0+door.x,y=y0+door.y;
            for(let h=1;h<=2;h++)store.set(x,y,fz+h,door.locked?MAT.door_locked:MAT.door);
            out.doors.push({x,y,z:fz,storey:f.floor,locked:door.locked,exterior:false});
        }
        for(const panel of b.facade) {
            if(perStorey&&panel.storey!==f.floor)continue;
            const x=x0+panel.x,y=y0+panel.y;
            const windowStyle={window:buildingWindow,band:'ribbon',storefront:'curtain',glazing:'curtain'}[panel.kind];
            if(windowStyle)for(const h of ['storefront','glazing'].includes(panel.kind)?[1,2]:[2])ctx.hints[`${x},${y},${fz+h}`]={windowStyle};
            if(panel.kind==='window'||panel.kind==='band'){
                store.set(x,y,fz+2,MAT.glass);
                const side=perimeterSide(b,panel.x,panel.y);
                store.windowOpenings.set(`${x},${y},${fz}`,side==='n'||side==='s'?'y':'x');
                out.windows.push({x,y,z:fz+2,storey:f.floor,kind:panel.kind});
            }
            else if(panel.kind==='storefront'||panel.kind==='glazing'){for(const h of [1,2])store.set(x,y,fz+h,MAT.glass);out.windows.push({x,y,z:fz+2,storey:f.floor,kind:panel.kind});}
            else if(panel.kind==='sign'||panel.kind==='vent'){const side=perimeterSide(b,panel.x,panel.y);if(side)ctx.decor.push({kind:panel.kind==='sign'?'wall_sign':'wall_vent',x:x+SIDE_OUT[side][0]*0.55,y:y+SIDE_OUT[side][1]*0.55,z:fz+(panel.kind==='sign'?2:1),yaw:Math.atan2(SIDE_OUT[side][0],SIDE_OUT[side][1]),side,free:true,...(panel.kind==='sign'&&b.accent?{tint:b.accent}:{})});}
        }
    }
    const doorAt=(x,y,floor,side)=> {
        const z=G+STOREY*floor;for(let h=1;h<=2;h++)store.set(x,y,z+h,MAT.door);
        const rec={x,y,z,storey:floor,side,exterior:true};out.doors.push(rec);return rec;
    };

    const exits=b.exits?.length?b.exits:[{x:0,y:b.floors[0].core?.mid??Math.floor(d/2),side:'w'},{x:w-1,y:b.floors[0].core?.mid??Math.floor(d/2),side:'e'}];
    for(const ex of exits) {
        const [dx,dy]=SIDE_OUT[ex.side],x=x0+ex.x,y=y0+ex.y;
        const e=doorAt(x,y,0,ex.side);out.exits.push(e);out.approach.push([x+dx,y+dy],[x+2*dx,y+2*dy]);
        m.reserve(Math.min(x,x+2*dx)-(dy?1:0),Math.min(y,y+2*dy)-(dx?1:0),Math.max(x,x+2*dx)+(dy?1:0),Math.max(y,y+2*dy)+(dx?1:0));
    }
    out.entry=out.exits[0];

    const core=b.floors[0].core?.x!=null&&b.floors[0].core?.y!=null&&b.floors[0].core.layout==='v3'?b.floors[0].core:{x:1,y:(b.floors[0].core?.mid??Math.floor(d/2))-1};
    const coreSet=new Set();for(let y=core.y;y<core.y+3;y++)for(let x=core.x;x<core.x+5;x++)coreSet.add(key(x0+x,y0+y));
    const buildFlight = (run, fz) => {
        for (const c of run.cells) {
            for (let z=fz+1; z<=c.z; z++) {
                store.set(c.x,c.y,z,MAT.stairs_stone);
                ctx.hints[`${c.x},${c.y},${z}`] = { stairTop: fz + STOREY };
            }
            for (let h=1; h<=2; h++) store.set(c.x,c.y,c.z+h,AIR);
        }
    };
    for(let s=0;s<storeys-1;s++) {
        const fz=G+STOREY*s,even=s%2===0;
        const run=createStairRun({origin:{x:x0+core.x+(even?1:3),y:y0+core.y+(even?0:2)},direction:even?'east':'west',rise:STOREY,baseZ:fz,footprintSet:coreSet});
        if(!run)throw Error(`compile.stairs: ${b.id} floor ${s} cannot fit core`);
        for(const c of [run.before,run.cells[0],run.cells[1]])store.set(c.x,c.y,fz+STOREY,AIR);
        buildFlight(run, fz);
        out.stairs.push({storey:s,...run});
    }

    if(b.roof!=='pitched')for(let y=y0;y<y0+d;y++)for(let x=x0;x<x0+w;x++)if(x===x0||x===x0+w-1||y===y0||y===y0+d-1)store.set(x,y,top+1,WALL);

    const blocked=(x,y)=>m.escapeBlocked?.(x,y)||false;
    const prefer=b.access?.side?[b.access.side]:undefined;

    const roofStair=()=>{
        const fz=G+STOREY*(storeys-1),even=(storeys-1)%2===0;
        const run=createStairRun({origin:{x:x0+core.x+(even?1:3),y:y0+core.y+(even?0:2)},direction:even?'east':'west',rise:STOREY,baseZ:fz,footprintSet:coreSet});
            if(!run)throw Error(`compile.stairs: ${b.id} roof flight cannot fit core`);
            const hole=[run.before,run.cells[0],run.cells[1]];
            for(const c of hole)store.set(c.x,c.y,top,AIR);
            buildFlight(run, fz);
            out.stairs.push({storey:storeys-1,roof:true,...run});
            const holeSet=new Set(hole.map(c=>key(c.x,c.y))),railed=[];
            for(const c of [...hole,run.cells[2]].filter(Boolean))for(const [dx,dy] of [[0,1],[0,-1],[1,0],[-1,0]]){
                const x=c.x+dx,y=c.y+dy;
                if(holeSet.has(key(x,y))||run.cells.some(r=>r.x===x&&r.y===y)||(run.after&&run.after.x===x&&run.after.y===y))continue;
                if(x<=x0||y<=y0||x>=x0+w-1||y>=y0+d-1||!store.isSolid(x,y,top)||store.get(x,y,top+1)!==AIR)continue;
                store.set(x,y,top+1,MAT.railing);railed.push([x,y]);
            }
            const landing=run.after?{x:run.after.x,y:run.after.y,z:top}:{x:run.cells.at(-1).x,y:run.cells.at(-1).y,z:top};
            const rec={module:'roof_stair',landing,railed};out.roofAccess=rec;out.access.push(rec);
    };
    if(b.access?.module==='closed_roof') {
        out.closedRoof = true;
    } else if(storeys>=3&&b.access?.module==='roof_stair') roofStair();
    else if(storeys>=3) {
        let rec;
        if(b.access?.module==='fire_escape'&&b.access.offset!=null) {
            const params={side:b.access.side,origin:facadeOrigin(out,b.access.side,b.access.offset),datum:G,storeys,doors:b.access.doors||{}};
            rec=compileFireEscape(store,params);
            const f={...SIDE_FRAME[params.side],origin:params.origin},at=(u,r)=>[params.origin[0]+f.a[0]*u+f.o[0]*r,params.origin[1]+f.a[1]*u+f.o[1]*r];
reserveFireEscape(m,f);
            const [fx,fy]=at(0,1);rec.foot={x:fx,y:fy,z:G};
        } else rec=placeFireEscape(m,out,{prefer,exitFloors:b.access?.exitFloors,blocked,roomById});
        for(const l of rec.landings) {
            if(l.door!=null){const f={...SIDE_FRAME[rec.params.side],origin:rec.params.origin},x=rec.params.origin[0]+f.a[0]*l.door,y=rec.params.origin[1]+f.a[1]*l.door;out.doors.push({x,y,z:l.z,storey:l.storey,side:rec.params.side,exterior:true,escape:true});}
            out.escapes.push({floor:l.storey,toRoof:l.toRoof,landing:l.stand,cells:l.cells,door:l.door});
        }
        out.access.push(rec);
    } else if(b.roof!=='pitched') {
        let rec;
        if(b.access?.module==='roof_ladder'&&b.access.offset!=null) {
            const params={side:b.access.side,origin:facadeOrigin(out,b.access.side,b.access.offset),datum:G,storeys};
            const cells=roofLadderTemplate(params).cells;for(const c of cells)store.set(c.x,c.y,c.z,c.mat);
            const {x,y}=cells[0];
            rec={module:'roof_ladder',params,x,y,foot:G,top,landing:{x:params.origin[0],y:params.origin[1],z:top}};m.reserve(x-2,y-2,x+2,y+2);
        } else {

            try { rec=placeRoofLadder(m,out,{prefer,blocked}); } catch(e) { if(storeys>=2){out.closedRoof=true;rec=null;} else {out.lowRoof=true;rec=null;} }
        }
        if(rec){out.roofAccess=rec;out.access.push(rec);}
    }
    for(const rec of out.access)if(rec.module!=='roof_stair'&&rec.module!=='closed_roof')validateAccessModule(store,rec);
    if(b.wingOf)out.wing=b.wingOf;
    out.roof=b.roof||'flat';out.objective=!!b.objective;
    dressRoof(m,out);
    if(b.floors.some(f=>f.layout==='v3'))furnishBuilding(m,b,out,{beats:(m.beats||[]).filter(bt=>bt.building===b.id)});
    else for(const f of b.floors) {
        const rooms=out.rooms.filter(r=>r.storey===f.floor),floorSet=new Set(rooms.filter(r=>r.gameplay).flatMap(r=>r.cells.map(c=>key(...c))));
        const keepFree=new Set((rooms.find(r=>r.kind==='hall')?.cells||[]).map(c=>key(...c))),obstacles=new Set();
        for(const dr of out.doors.filter(dr=>dr.storey===f.floor&&!dr.locked)) {
            floorSet.add(key(dr.x,dr.y));
            for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)keepFree.add(key(dr.x+dx,dr.y+dy));
        }
        for(const run of out.stairs)if(run.storey===f.floor||run.storey===f.floor-1)for(const c of [run.before,...run.cells,run.after]){keepFree.add(key(c.x,c.y));obstacles.add(key(c.x,c.y));}

        if(f.floor===0)for(const w of out.windows.filter(w=>w.storey===0&&(w.kind==='window'||w.kind==='band')))for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]])if(floorSet.has(key(w.x+dx,w.y+dy)))keepFree.add(key(w.x+dx,w.y+dy));
        furnish(store,{floorSet,rooms,fz:G+STOREY*f.floor,keepFree,obstacles,rng:createRng(hashString(`${m.id}:${m.seed}:${b.id}:${f.floor}`)),hints:ctx.hints,decor:ctx.decor,wfc:true});
    }
    out.floorCells=out.rooms.filter(r=>r.storey===0&&r.gameplay).flatMap(r=>r.cells);
    curveBuildingCorners(store,out,{wall:wallKey,floor:'oak_floor',hints:ctx.hints});
    m.buildings.push(out);return out;
}

export function dressRoof(m,out) {
    if(out.roof==='pitched')return;
    const s=m.store,z=out.top+1,h=hashString(`${m.id}:${out.id}:roof`),ox=h%3,oy=(h>>>3)%3;
    const entries=out.access.flatMap(rec=>rec.module==='fire_escape'?rec.landings.filter(l=>l.toRoof).flatMap(l=>l.cells):[[rec.landing.x,rec.landing.y]]);
    const nearEntry=(x,y)=>entries.some(([ex,ey])=>Math.max(Math.abs(ex-x),Math.abs(ey-y))<=3);
    out.roofPlant=[];
    for(let y=out.y0+2+oy;y<=out.y0+out.d-3;y+=5)for(let x=out.x0+2+ox;x<=out.x0+out.w-3;x+=5) {
        const alongX=((x+y+h)&1)===0,cells=[[x,y],alongX?[x+1,y]:[x,y+1]];
        if(cells.some(([cx,cy])=>cx>out.x0+out.w-3||cy>out.y0+out.d-3||nearEntry(cx,cy)||s.get(cx,cy,z)!==AIR||!s.isSolid(cx,cy,z-1)))continue;
        const block=[[x,y],[x+1,y],[x,y+1],[x+1,y+1]];
        const blockFree=block.every(([cx,cy])=>cx<=out.x0+out.w-3&&cy<=out.y0+out.d-3&&!nearEntry(cx,cy)&&s.get(cx,cy,z)===AIR&&s.isSolid(cx,cy,z-1));
        if(((x+y+h)%5===0)&&blockFree&&typeof m.object==='function'){
            for(const [cx,cy] of block)s.set(cx,cy,z,MAT.appliance);
            m.object('rooftop_ac',block.map(([cx,cy])=>[cx,cy,z]),{axis:'x',dir:1,size:[2,2]});
            out.roofPlant.push(block);
            continue;
        }
        for(const [cx,cy] of cells){s.set(cx,cy,z,MAT.appliance);m.ctx.hints[`${cx},${cy},${z}`]={piece:'hvac',yaw:alongX?0:Math.PI/2};}
        out.roofPlant.push(cells);
    }
    const vx=out.x0+2,vy=out.y0+out.d-3;
    if(!nearEntry(vx,vy)&&s.get(vx,vy,z)===AIR&&s.isSolid(vx,vy,z-1))m.decorAt('rooftop_vent',vx,vy,{z,free:true});
    if(out.objective) {
        const bx=out.x0+out.w-3,by=out.y0+2;
        if(!nearEntry(bx,by)&&s.get(bx,by,z)===AIR&&s.isSolid(bx,by,z-1))m.decorAt('floodlight',bx,by,{z,free:true});
    }
}
