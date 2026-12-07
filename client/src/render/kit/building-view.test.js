import test from 'node:test';
import assert from 'node:assert/strict';
import { VoxelStore } from '../../../../shared/voxel/VoxelStore.js';
import { BuildingView } from '../BuildingView.js';
import { pickVisibleTile, pickReachableAlongRay } from '../TilePicking.js';
import { buildRoofGeometry } from './RoofBuilder.js';
import { InteriorVisibility } from '../InteriorVisibility.js';
import { UnitView } from '../../units/UnitView.js';
import { Hud } from '../../ui/Hud.js';
import { MAT } from '../../../../shared/voxel/Materials.js';
function house() {
    const store=new VoxelStore(16,16,12);store.fill(0,0,0,15,15,1,'concrete');
    for(let y=4;y<=10;y++)for(let x=4;x<=10;x++) {
        store.setKey(x,y,4,'oak_floor');store.setKey(x,y,7,'roof');
        if(x===4||x===10||y===4||y===10)for(const z of [2,3,5,6])store.setKey(x,y,z,'brick');
    }
    const b={id:'house',x0:4,y0:4,w:7,d:7,baseZ:1,storeys:2,top:7};
    const mission={store,buildings:[b],rooms:[{id:0,buildingId:'house',floorZ:1,cells:[[7,7]]}]};
    return {store,b,mission,view:new BuildingView(mission)};
}
test('auto cutaway persists beside a building; manual interiors is stable independently of movement',()=>{
    const {view}=house();assert.ok(view.update({unit:{x:3,y:7,z:1}}));assert.equal(view.hiddenAt(4,7,3),false);assert.ok(view.hiddenAt(7,7,7));
    assert.equal(view.update({unit:{x:2,y:7,z:1}}),false);assert.equal(view.update({unit:{x:1,y:7,z:1}}),false);
    assert.ok(view.update({unit:{x:-1,y:7,z:1}}));assert.equal(view.hiddenAt(4,7,3),false);
    view.update({unit:{x:0,y:0,z:1},mode:'interiors'});assert.equal(view.hiddenAt(4,7,2),false);
    assert.equal(view.update({unit:{x:15,y:15,z:1},mode:'interiors'}),false);
    view.update({mode:'exterior'});assert.equal(view.hiddenAt(7,7,7),false);
});
test('picking through a cut roof reaches the active interior floor and leaves gameplay state unchanged',()=>{
    const {view,store,mission}=house(),fog=new InteriorVisibility(mission,new Set()),hash=store.hash();
    const from={x:7.5,y:7.5,h:11.5},to={x:7.5,y:7.5,h:.1};
    const outside=pickVisibleTile(store,from,to);assert.equal(outside.voxel.z,7);
    view.update({mode:'interiors',cutZ:4});const pick=pickVisibleTile(store,from,to,{buildingView:view});
    assert.deepEqual(pick.cell,{x:7,y:7,z:1});assert.equal(store.hash(),hash);assert.ok(fog.hiddenAt(7,7,2));
    view.update({mode:'interiors',cutZ:7});assert.deepEqual(pickVisibleTile(store,from,to,{buildingView:view}).cell,{x:7,y:7,z:4});
});
test('visible walls and windows allow interior floor selection',()=>{
    const {view,store}=house();store.setKey(4,7,3,'glass');view.update({mode:'interiors',cutZ:4});
    assert.equal(view.hiddenAt(4,7,2),false);assert.equal(view.hiddenAt(4,7,3),false);
    assert.equal(view.pickHiddenAt(4,7,3),true);
    const result=pickVisibleTile(store,{x:2.5,y:7.5,h:5.5},{x:9.5,y:7.5,h:.5},{buildingView:view,cutZ:4});
    assert.ok(result.cell.x>4&&result.cell.x<10);assert.equal(result.cell.z,1);
});
test('pitched roof mesh respects the same building cutaway as the picker',()=>{
    const {view,store}=house();assert.ok(buildRoofGeometry(store,0,0,0));
    view.update({mode:'interiors',cutZ:4});assert.equal(buildRoofGeometry(store,0,0,0,Infinity,(x,y,z)=>view.hiddenAt(x,y,z)),null);
});

test('auto-selection of an outside teammate keeps an occupied building cut away',()=>{
    const {view}=house(),inside={x:7,y:7,z:1},outside={x:0,y:0,z:1};
    view.update({unit:inside,units:[inside,outside]});
    assert.equal(view.update({unit:outside,units:[inside,outside]}),false);
    assert.ok(view.hiddenAt(7,7,7));
});

test('manual Interiors cuts the roof even when the selected soldier stands on it',()=>{
    const {view}=house();view.update({unit:{x:7,y:7,z:7},mode:'interiors'});
    assert.ok(view.hiddenAt(7,7,7));assert.equal(view.hiddenAt(7,7,4),false);
});

test('zoom-selected floors override soldier proximity and zooming out restores roofs',()=>{
    const {view}=house();
    view.update({mode:'auto',zoomFloor:1,unit:{x:0,y:0,z:1}});
    assert.equal(view.hiddenAt(7,7,4),true);assert.equal(view.hiddenAt(4,7,3),false);
    view.update({mode:'auto',zoomFloor:2});assert.equal(view.hiddenAt(7,7,4),false);assert.equal(view.hiddenAt(7,7,7),true);
    view.update({mode:'auto',zoomFloor:0});assert.equal(view.hiddenAt(7,7,7),false);
});

test('chosen-floor picking reaches the interior without redirecting a click onto an outer wall',()=>{
    const {view,store}=house();view.update({mode:'auto',zoomFloor:1,cutZ:4});
    const hit=pickVisibleTile(store,{x:12.5,y:7.5,h:10},{x:5.5,y:7.5,h:0},{cutZ:4,buildingView:view,preferredFloor:1});
    assert.deepEqual(hit.cell,{x:6,y:7,z:1});
});

test('floor-band picking keeps intermediate stair tops and ramps selectable before the nominal floor plane',()=>{
    const store=new VoxelStore(16,16,12);store.fill(0,0,0,15,15,1,'concrete');
    for(const z of [2,3]) {
        store.setKey(5,5,z,'stairs_stone');
        const reach=new Map([[`5,5,${z}`,0],['6,5,1',1]]);
        const hit=pickVisibleTile(store,{x:3.5,y:5.5,h:8},{x:7,y:5.5,h:0},{cutZ:4,preferredFloor:1,reachable:reach});
        assert.deepEqual(hit?.cell,{x:5,y:5,z});
    }

    assert.equal(pickVisibleTile(store,{x:5.5,y:5.5,h:10},{x:5.5,y:5.5,h:0},{cutZ:7,preferredFloor:4}),null);
});

test('move picking without an elevation cut: the ray goes through the roof to the highest reachable floor',()=>{
    const {store}=house(),from={x:7.5,y:7.5,h:11.5},to={x:7.5,y:7.5,h:.1};

    assert.equal(pickVisibleTile(store,from,to).voxel.z,7);
    const both=new Set(['7,7,1','7,7,4','2,7,1']);
    assert.deepEqual(pickReachableAlongRay(store,from,to,both).cell,{x:7,y:7,z:4},'upper floor first');
    assert.deepEqual(pickReachableAlongRay(store,from,to,new Set(['7,7,1'])).cell,{x:7,y:7,z:1},'ground floor when only it is reachable');
    assert.deepEqual(pickReachableAlongRay(store,from,to,both,{cutZ:4}).cell,{x:7,y:7,z:1},'a cut level still limits it');
    assert.equal(pickReachableAlongRay(store,from,to,new Set(['2,7,1'])),null,'nothing reachable under the cursor');

    const side=pickReachableAlongRay(store,{x:1.5,y:7.5,h:5.5},{x:9.5,y:7.5,h:.5},new Set(['6,7,1','7,7,1','8,7,1']));
    assert.ok(side&&side.cell.z===1&&side.cell.x>=6,JSON.stringify(side));

    assert.deepEqual(pickReachableAlongRay(store,{x:2.5,y:7.5,h:6},{x:2.5,y:7.5,h:.5},both).cell,{x:2,y:7,z:1});
});

test('max zoom shows 1st floor, full 1st-floor walls, and units across sunken, street, and hilltop buildings',()=>{
    const store=new VoxelStore(28,16,16);
    const buildings=[
        {id:'basin',x0:2,y0:4,w:5,d:5,baseZ:2,storeys:2},
        {id:'street',x0:10,y0:4,w:5,d:5,baseZ:4,storeys:2},
        {id:'hill',x0:18,y0:4,w:5,d:5,baseZ:6,storeys:2}
    ];
    for(const b of buildings){
        for(let y=b.y0;y<b.y0+b.d;y++)for(let x=b.x0;x<b.x0+b.w;x++){
            store.setKey(x,y,b.baseZ,'oak_floor');
            store.setKey(x,y,b.baseZ+3,'oak_floor');
            store.setKey(x,y,b.baseZ+6,'roof');
            if(x===b.x0||x===b.x0+b.w-1||y===b.y0||y===b.y0+b.d-1){
                for(const dz of [1,2,4,5])store.setKey(x,y,b.baseZ+dz,'brick');
            }
        }
    }
    const bv=new BuildingView({store,buildings});
    bv.update({mode:'auto',zoomFloor:1,cutZ:7,units:[{x:4,y:6,z:2}]});

    for(const b of buildings){
        const cx=b.x0+2,cy=b.y0+2;
        assert.equal(bv.hiddenAt(b.x0,cy,b.baseZ),false,`${b.id}: 1st floor deck visible at max zoom`);
        assert.equal(bv.hiddenAt(b.x0,cy,b.baseZ+1),false,`${b.id}: lower 1st-floor wall visible at max zoom`);
        assert.equal(bv.hiddenAt(b.x0,cy,b.baseZ+2),false,`${b.id}: upper 1st-floor wall visible at max zoom`);
        assert.equal(bv.hiddenAt(cx,cy,b.baseZ+3),true,`${b.id}: 2nd floor cut away at max zoom`);
        assert.equal(bv.hiddenAt(b.x0,cy,b.baseZ+4),true,`${b.id}: 2nd floor wall cut away at max zoom`);

        const uv1={visualZ:b.baseZ,pos:{x:cx+0.5,z:cy+0.5},scene:{cutLevel:Infinity,buildingView:bv}};
        const uv2={visualZ:b.baseZ+3,pos:{x:cx+0.5,z:cy+0.5},scene:{cutLevel:Infinity,buildingView:bv}};
        assert.equal(UnitView.prototype.inVisibleFloor.call(uv1),true,`${b.id}: unit on 1st floor stays visible even at baseZ=${b.baseZ}`);
        assert.equal(UnitView.prototype.inVisibleFloor.call(uv2),false,`${b.id}: unit on 2nd floor is hidden`);
    }

    assert.equal(store.get(18,6,8),MAT.brick);
    assert.equal(bv.hiddenAt(18,6,9),true);
});

test('Hud setHtml memoizes DOM updates and updateFloorLabel updates without redrawing controls',()=>{
    const makeEl=(tag='div')=>{
        let html='';const obj={writes:0,scrollTop:0,textContent:'',dataset:{},disabled:false,style:{},
            _cls:new Set(),
            classList:{toggle:(k,f)=>f?obj._cls.add(k):obj._cls.delete(k),add:k=>obj._cls.add(k),remove:k=>obj._cls.delete(k),contains:k=>obj._cls.has(k)},
            closest:()=>null,blur(){},querySelectorAll:()=>[],
            get innerHTML(){return html;},set innerHTML(v){obj.writes++;html=String(v);}
        };
        return obj;
    };
    const box=makeEl();
    assert.equal(Hud.prototype.setHtml(box,'<div>ok</div>'),true);
    assert.equal(Hud.prototype.setHtml(box,'<div>ok</div>'),false);
    assert.equal(box.writes,1,'identical markup skips redundant innerHTML write');

    const floorLabel=makeEl(),squad=makeEl(),slots=makeEl();
    const hud={
        root:{classList:{toggle(){},contains:()=>false},querySelectorAll:()=>[]},
        el:sel=>({'.floor-label':floorLabel,'.squad':squad,'.slots':slots}[sel]||makeEl()),
        game:{cutLevel:7,battle:{mission:{meta:{streetDatum:4},buildings:[{storeys:2}]}}}
    };
    Hud.prototype.updateFloorLabel.call(hud);
    assert.equal(floorLabel.textContent,'Floor 1');
    assert.equal(squad.writes,0,'updateFloorLabel does not touch squad or slot containers');
    assert.equal(slots.writes,0);
});

test('BuildingView cuts away road_tunnel roofs when unit enters tunnel or cutZ is lowered',()=>{
    const store=new VoxelStore(16,16,12);
    for(let y=4;y<12;y++)for(let x=4;x<12;x++){
        store.setKey(x,y,4,'asphalt');
        store.setKey(x,y,7,'concrete');
    }
    const bv=new BuildingView({store,buildings:[],meta:{terrain:{tunnels:[{x0:4,y0:4,w:8,d:8,floorZ:4,roofZ:7}]}}});
    bv.update({mode:'auto',cutZ:Infinity,unit:{x:0,y:0,z:4}});
    assert.equal(bv.hiddenAt(7,7,7),false,'tunnel roof stays visible when squad is outside');
    bv.update({mode:'auto',cutZ:Infinity,unit:{x:6,y:7,z:4}});
    assert.equal(bv.hiddenAt(7,7,7),true,'tunnel roof cuts away when unit is inside tunnel');
    bv.update({mode:'interiors',cutZ:4,unit:{x:0,y:0,z:4}});
    assert.equal(bv.hiddenAt(7,7,7),true,'tunnel roof cuts away when cutZ drops to road level');
});

test('BuildingView shows walkable flat roofs of 2-storey buildings when zoomFloor selects Floor 3',()=>{
    const store=new VoxelStore(24,16,14);
    const wing2={id:'wing2',x0:2,y0:2,w:6,d:6,baseZ:1,storeys:2};
    const tower3={id:'tower3',x0:12,y0:2,w:6,d:6,baseZ:1,storeys:3};
    for(const b of [wing2,tower3]){
        for(let y=b.y0;y<b.y0+b.d;y++)for(let x=b.x0;x<b.x0+b.w;x++){
            store.setKey(x,y,1,'concrete');
            store.setKey(x,y,4,'concrete');
            store.setKey(x,y,7,'concrete');
            if(b===tower3)store.setKey(x,y,10,'roof_metal');
        }
    }
    const bv=new BuildingView({store,buildings:[wing2,tower3]});
    bv.update({mode:'auto',zoomFloor:3,cutZ:10,units:[{x:4,y:4,z:1}]});
    assert.equal(bv.hiddenAt(4,4,7),false,'2-storey walkable roof deck remains visible at Floor 3 view');
    assert.equal(bv.hiddenAt(14,4,7),false,'3-storey Floor 3 interior deck remains visible');
    assert.equal(bv.hiddenAt(14,4,10),true,'3-storey top cap is cut away at Floor 3 view');

    const bvBridge=new BuildingView({store,buildings:[wing2,tower3],meta:{terrain:{bridges:[{x0:9,y0:4,w:3,d:2,deckZ:4}]}}});
    bvBridge.update({mode:'auto',zoomFloor:1,cutZ:4,units:[{x:4,y:4,z:1}]});
    assert.equal(bvBridge.hiddenAt(10,4,4),true,'F2 bridge hides at Floor 1 view');
    bvBridge.update({mode:'auto',zoomFloor:2,cutZ:7,units:[{x:4,y:4,z:1}]});
    assert.equal(bvBridge.hiddenAt(10,4,4),false,'F2 bridge renders cleanly at Floor 2 view');
});
