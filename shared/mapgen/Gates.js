import { inZone } from '../battle/Objectives.js';
import { MAT } from '../voxel/Materials.js';
import { measureMission } from '../mission/MissionMetrics.js';
import { castRay, blocksSight } from '../voxel/Raycast.js';
import { reachable, fullSearch, nodeKey } from '../world/PathSearch.js';
import { AGENT_PROFILES } from '../world/TraversalRules.js';
import { settleUnsupported } from '../voxel/Destruction.js';
import { footprintIoU } from './SiteSolver.js';
import { checkAccess } from './AccessModules.js';
import { BAY_PIECES, CLUTTER_BASES } from './LotCatalogue.js';

export function objectiveZoneReachable(objective, search) {
    const zone = objective?.zone;
    if (!zone) return true;
    const needed = objective.kind === 'hold' || objective.kind === 'extract' ? objective.needed ?? 1 : 1;
    let count = 0;
    for (const p of search.nodes.values()) {
        if (inZone(zone, p) && ++count >= needed) return true;
    }
    return false;
}

export function checkGeneratedGates(mission,ctx) {
    const checks=evaluateGeneratedGates(mission,ctx);
    const failures=Object.entries(checks).filter(([,ok])=>!ok).map(([name])=>name);
    if(failures.length)throw Error(`mapgen.gates: ${mission.id}: ${failures.join(', ')} ${JSON.stringify(mission.metrics.flank||{})} ${mission.rooms.filter(r=>r.kind==='hall').map(r=>`${r.buildingId}:${r.storey}:${mission.metrics.hallEscapes?.[`${r.buildingId}:${r.storey}`]}`).join(' ')}`);
    return checks;
}

export function evaluateGeneratedGates(mission,{site,layout,design}) {
    const search=fullSearch(mission.store,mission.spawns.player[0]);
    if (site.generated && layout.id === 'operation') {
        let lowest = Infinity;
        for (const p of search.nodes.values()) lowest = Math.min(lowest, p.z);
        mission.meta.lowestFloor = lowest;
    }
    const stairs=reachable(mission.store,mission.spawns.player[0],Infinity,AGENT_PROFILES.player,{ladders:false,jump:false,vault:false});
    const needEscapes=mission.buildings.some(b=>b.escapes.length||b.access.some(r=>r.module==='fire_escape'))||mission.rooms.some(r=>r.kind==='hall');
    const escapes=needEscapes?reachable(mission.store,mission.spawns.player[0],Infinity,AGENT_PROFILES.player,{jump:false,blocked:p=>mission.buildings.some(b=>b.stairs.some(r=>r.cells.some(c=>c.x===p.x&&c.y===p.y&&c.z===p.z)))}):{costs:new Map(),nodes:new Map()};
    const reaches=(r,s=search)=>r?.cells.some(([x,y])=>s.costs.has(nodeKey({x,y,z:r.floorZ})));
    const room=(p)=>mission.rooms.find(r=>r.buildingId===p.building&&r.storey===p.floor&&r.name===p.room)||mission.rooms.find(r=>r.buildingId===p.building&&r.storey===p.floor&&r.kind===p.room);
    const stability=settleUnsupported(mission.store.clone());
    const checks={
        initialSupport:stability.removed===0,
        spawnConnectivity:mission.spawns.player.every(p=>search.costs.has(nodeKey(p))&&stairs.costs.has(nodeKey(p))),
        escapeLandings:mission.buildings.every(b=>b.escapes.every(e=>escapes.costs.has(nodeKey(e.landing)))),
        roofsReachable:mission.buildings.filter(b=>!b.wing&&!b.lowRoof&&!b.closedRoof).every(b=>{for(let y=b.y0+1;y<b.y0+b.d-1;y++)for(let x=b.x0+1;x<b.x0+b.w-1;x++)if(search.costs.has(nodeKey({x,y,z:b.top})))return true;return false;}),
        ...checkAccess(mission),
        buildingCount:mission.buildings.length===site.buildings.length,
        footprintOverlap:mission.buildings.every(b=>footprintIoU(layout.reference.find(r=>r.id===b.id),b)>=0.85),
        storeys:mission.buildings.every(b=>b.storeys===(layout.buildings.find(r=>r.id===b.id)||layout.reference.find(r=>r.id===b.id))?.storeys&&b.storeys>=1&&b.storeys<=4),
        floorsReachable:mission.rooms.filter(r=>r.gameplay).every(r=>reaches(r))&&mission.buildings.every(b=>{const gRooms=mission.rooms.filter(r=>r.buildingId===b.id&&r.gameplay&&r.storey===0),upRooms=mission.rooms.filter(r=>r.buildingId===b.id&&r.gameplay&&r.storey>0);if(!upRooms.length||!gRooms.length)return true;const c=gRooms[0].cells[0],bStairs=reachable(mission.store,{x:c[0],y:c[1],z:gRooms[0].floorZ},Infinity,AGENT_PROFILES.player,{ladders:false,jump:false});return upRooms.every(r=>reaches(r,bStairs));}),
        secondEscape:mission.buildings.filter(b=>b.storeys>=3&&b.access.some(r=>r.module==='fire_escape')).every(b=>Array.from({length:b.storeys-1},(_,i)=>mission.rooms.find(r=>r.buildingId===b.id&&r.storey===i+1&&r.kind==='hall')).every(r=>reaches(r,escapes))),
        closedRooms:mission.rooms.filter(r=>!r.gameplay).every(r=>!reaches(r)),
        storyBeats:!design.mission.target?.building || design.beats.every(p=>reaches(room(p))),
        objectiveReachable:!design.mission.target?.building || reaches(room(design.mission.target)),
        objectiveZoneReachable:objectiveZoneReachable(mission.objective, search),
        windowLines:mission.buildings.every(b=>Array.from({length:b.storeys},(_,s)=>b.windows.some(w=>w.storey===s)).every(Boolean)),
        firstContact:mission.metrics.firstContact>=12,
        heightBudget:mission.store.height<=18&&mission.store.width<=(site.maxDimension??64)&&mission.store.depth<=(site.maxDimension??64),
        enemiesReachable:mission.spawns.enemy.length===design.encounters.reduce((n,e)=>n+e.types.length,0)+(mission.meta.underground?1:0)&&mission.spawns.enemy.every(e=>search.costs.has(nodeKey(e.pos)))
    };

    const terraced = layout.terrain?.lotDz?.some(dz => dz !== 0);
    if (site?.generated && layout.id === 'operation' && design.mission.target?.building && !terraced) {
        checks.objectiveWalkable = reaches(room(design.mission.target), stairs);
    }
    if(site?.generated)Object.assign(checks,checkInteriorGates(mission,search));

    if(site?.generated)checks.advanceCover=(mission.metrics.advanceExposure??0)<=7;
    if(mission.meta.underground)Object.assign(checks,checkLayerGates(mission));
    if(layout?.version===3)Object.assign(checks,checkV3Gates(mission,layout,{checkClutter:!!site?.generated,search}));
    mission.metrics.hallEscapes=Object.fromEntries(mission.rooms.filter(r=>r.kind==='hall').map(r=>[`${r.buildingId}:${r.storey}`,!!reaches(r,escapes)]));
    mission.metrics.gates={...mission.metrics.gates,...checks};
    mission.metrics.pass=Object.values(mission.metrics.gates).every(Boolean);
    return {...mission.metrics.gates};
}

export function checkInteriorGates(mission,search) {
    const s=mission.store,DOORS=new Set([MAT.door,MAT.door_open,MAT.door_locked].filter(v=>v!==undefined));
    let sealed=0,unreached=0,blind=0,dead=0;
    for(const r of mission.rooms||[]) {
        if(r.kind==='hall'||!r.cells?.length)continue;
        const b=mission.buildings.find(q=>q.id===r.buildingId),own=new Set(r.cells.map(([x,y])=>`${x},${y}`)),z=r.floorZ;
        let ways=0,windows=0,outside=false;
        for(const [x,y] of r.cells)for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
            const nx=x+dx,ny=y+dy;if(own.has(`${nx},${ny}`))continue;
            if(b&&(nx===b.x0||ny===b.y0||nx===b.x0+b.w-1||ny===b.y0+b.d-1)){
                const inSibling=mission.buildings.some(o=>o!==b&&nx+dx>=o.x0&&nx+dx<o.x0+o.w&&ny+dy>=o.y0&&ny+dy<o.y0+o.d&&(o.baseZ??1)<=z&&z<(o.top??(o.baseZ??1)+(o.storeys??1)*3));
                if(!inSibling)outside=true;
            }
            const a=s.get(nx,ny,z+1),h=s.get(nx,ny,z+2);
            if(DOORS.has(a)||DOORS.has(h))ways++;
            else if(a===MAT.glass||h===MAT.glass)windows++;
            else if(!s.isSolid(nx,ny,z+1)&&!s.isSolid(nx,ny,z+2))ways++;
        }
        if(!ways)sealed++;
        if(!r.cells.some(([x,y])=>search.costs.has(nodeKey({x,y,z})))&&r.gameplay!==false)unreached++;
        if(outside&&!windows)blind++;
        if(ways<=1&&!windows)dead++;
    }
    return {noSealedRooms:sealed===0,roomsReachable:unreached===0,roomWindows:blind===0,noDeadEnds:dead===0};
}

export function checkV3Gates(mission,layout,{checkClutter=true,search=null}={}) {
    const {store}=mission,G=mission.meta.streetDatum,W=store.width,D=store.depth,dz=layout?.terrain?.dz;
    let open=0,border=0;
    const isBorderRoad = m => m === MAT.asphalt || m === MAT.road_mark || m === MAT.road || m === MAT.cobble;
    const tunnelMouth = (x, y, gz) => [3, 4, 5].some(k => store.isSolid(x, y, gz + k)) && !store.isSolid(x, y, gz + 1);
    for(let x=0;x<W;x++)for(const y of [0,D-1]){const gz=G+(dz?dz[x+y*W]:0);if(!store.isSolid(x,y,gz)||isBorderRoad(store.get(x,y,gz))||tunnelMouth(x,y,gz))continue;border++;if(!store.isSolid(x,y,gz+1)&&!mission.buildings.some(b=>x>=b.x0&&x<b.x0+b.w&&y>=b.y0&&y<b.y0+b.d))open++;}
    for(let y=1;y<D-1;y++)for(const x of [0,W-1]){const gz=G+(dz?dz[x+y*W]:0);if(!store.isSolid(x,y,gz)||isBorderRoad(store.get(x,y,gz))||tunnelMouth(x,y,gz))continue;border++;if(!store.isSolid(x,y,gz+1)&&!mission.buildings.some(b=>x>=b.x0&&x<b.x0+b.w&&y>=b.y0&&y<b.y0+b.d))open++;}
    search ||= fullSearch(store,mission.spawns.player[0]);
    const flanks=(layout.lineOfPlay?.flanks||[]).filter(f=>f.path.length);
    const cellReach=(x,y)=>search.costs.has(nodeKey({x,y,z:G}))||store.surfaces(x,y).some(s=>search.costs.has(nodeKey(s)));
    const railPassable=(x,y)=>{
        const top=store.topSolid(x,y);
        const tm=top>=0?store.get(x,y,top):0;
        const rim=store.get(x,y,G+1);
        const barrier=m=>m===MAT.railing||m===MAT.jersey;
        if(!barrier(tm)&&!(layout?.plot?.sewer&&barrier(rim)))return false;
        return [[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>cellReach(x+dx,y+dy));
    };
    const walkable=f=>f.path.filter(([x,y])=>cellReach(x,y)||railPassable(x,y)).length/f.path.length;

    const noClutter=!checkClutter||!(layout.pieces||[]).some(p=>CLUTTER_BASES.includes(p.base||BAY_PIECES[p.piece]?.base));
    return {worldEdges:!!layout?.plot?.openEdges||border===0||open/border<=0.02,pockets:(layout.pockets||[]).length>=2,flanksWalkable:flanks.length>=1&&flanks.every(f=>walkable(f)>=0.95),noClutter};
}

export function checkLayerGates(mission) {
 const {store,meta,spawns}=mission,u=meta.underground;
 const start=spawns.player[0],entrances=u.openings.filter(e=>e.kind!=='jump'),end=entrances.at(-1);
 const search=fullSearch(store,start),direct=reachable(store,start,Infinity,AGENT_PROFILES.player,{blocked:p=>p.z<4}).costs.get(nodeKey(end.from));
 const below=reachable(store,entrances[0].to,Infinity,AGENT_PROFILES.player,{blocked:p=>p.z>1});
 const tunnelCost=below.costs.get(nodeKey(end.to)),approach=search.costs.get(nodeKey(entrances[0].to));
 const cost=approach+tunnelCost+4.5;
 mission.metrics.flank={cost,direct,tunnelCost,approach,ratio:cost/direct};
 const sees=(e,p)=>Math.hypot(e.pos.x-p.x,e.pos.y-p.y)<24&&!castRay(store,{x:e.pos.x+.5,y:e.pos.y+.5,h:e.pos.z+2.5},{x:p.x+.5,y:p.y+.5,h:p.z+2},{blocks:blocksSight}).hit;
 const hidden=u.route.filter(p=>!spawns.enemy.some(e=>sees(e,p))).length/u.route.length;
 const drops=u.openings.filter(e=>e.kind==='jump');
 return {layerConnectivity:u.cells.every(p=>search.costs.has(nodeKey(p))),twoEntrances:entrances.length>=2&&entrances.every(e=>search.costs.has(nodeKey(e.to))&&search.costs.has(nodeKey(e.from))),
  flankLength:Number.isFinite(cost)&&cost<=direct*1.6,flankHidden:hidden>.5,
  dropSafe:drops.every(d=>!spawns.enemy.some(e=>sees(e,d.from))),flankGuard:spawns.enemy.some(e=>e.pos.z<4&&u.route.some(p=>Math.hypot(e.pos.x-p.x,e.pos.y-p.y)<=3))};
}

export function secureStreetDrops(mission) {
    const u=mission.meta.underground;if(!u)return;
    const unsafe=u.openings.filter(d=>d.kind==='jump'&&mission.spawns.enemy.some(e=>Math.hypot(e.pos.x-d.from.x,e.pos.y-d.from.y)<24&&!castRay(mission.store,{x:e.pos.x+.5,y:e.pos.y+.5,h:e.pos.z+2.5},{x:d.from.x+.5,y:d.from.y+.5,h:d.from.z+2},{blocks:blocksSight}).hit));
    if(!unsafe.length)return;
    for(const d of unsafe)mission.store.set(d.to.x,d.to.y,d.from.z,MAT.concrete);
    u.openings=u.openings.filter(d=>!unsafe.includes(d));
    mission.meta.repairs=[...(mission.meta.repairs||[]),...unsafe.map(d=>({kind:'close-exposed-drop',at:{...d.to}}))];
    mission.metrics={...mission.metrics,...measureMission(mission)};
}
