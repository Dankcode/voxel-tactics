import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {floorCutLevels,zoomCutLevel} from '../FloorCutaway.js';
import { CameraRig, MAX_DIST } from '../CameraRig.js';
import {Game} from '../../Game.js';
import {VoxelStore} from '../../../../shared/voxel/VoxelStore.js';
test('zoom depth traverses roof, third, second and first floors on an elevated datum',()=>{
    const mission={meta:{streetDatum:4,cutLevels:[4,7,10,13,Infinity]},buildings:[{storeys:3}]};
    assert.deepEqual(floorCutLevels(mission),[4,7,10,13,Infinity]);
    assert.equal(zoomCutLevel(mission,50),Infinity);
    assert.equal(zoomCutLevel(mission,30),13);
    assert.equal(zoomCutLevel(mission,23),10);
    assert.equal(zoomCutLevel(mission,8),7);
});

test('PLAN-10: focusing a unit picks the cut of its own storey',async()=>{
    const {unitCutLevel}=await import('../FloorCutaway.js');
    const mission={meta:{streetDatum:4,cutLevels:[4,7,10,13,Infinity]},buildings:[{storeys:3,x0:10,y0:10,w:8,d:8}]};
    assert.equal(unitCutLevel(mission,{x:2,y:2,z:4}),null,'outdoors on the street: zoom decides');
    assert.equal(unitCutLevel(mission,{x:12,y:12,z:4}),7,'ground floor');
    assert.equal(unitCutLevel(mission,{x:12,y:12,z:7}),10,'first floor');
    assert.equal(unitCutLevel(mission,{x:12,y:12,z:10}),13,'second floor');
    assert.equal(unitCutLevel(mission,{x:12,y:12,z:13}),Infinity,'roof');
    assert.equal(unitCutLevel(mission,{x:2,y:2,z:1}),4,'underground: the street datum cut');
    assert.equal(unitCutLevel(mission,{x:2,y:2,z:7}),10,'on an outdoor deck above the street');
});

test('the wheel steps whole floors: in goes down, out goes up, and the view pulls toward the cursor',()=>{
    const store=new VoxelStore(24,24,18);
    store.fill(0,0,0,23,23,4,'concrete');
    const mission={meta:{streetDatum:4,cutLevels:[4,7,10,13,Infinity]},store,buildings:[{id:'b0',x0:8,y0:8,w:6,d:6,baseZ:6,storeys:3}]};
    const rig=new CameraRig(16/9);
    rig.setBounds(24,24);
    rig.target.set(12,5,12);
    rig.distanceTarget=42;
    const voxelView={cutZ:Infinity,chunks:new Map(),setCut(v){this.cutZ=v;}};
    const g=Object.create(Game.prototype);
    Object.assign(g,{
        battle:{mission,store,units:[],unitsOf:()=>[]},
        options:{buildingView:'auto'},
        cutLevel:10,
        levelLocked:true,
        levelSource:'manual',
        buildingView:{buildings:mission.buildings,update:()=>false},
        voxelView,
        cameraDirector:{cutZ:10},
        scene:{rig,setCut(v){this.cutLevel=v;},zoom(f,a){rig.zoom(f,a);},cutLevel:10},
        roadMarks:{setCut(){}},
        hud:{floorLabelCalls:0,updateFloorLabel(){this.floorLabelCalls++;},refresh(){throw Error('zoom must not full-refresh HUD');}},
        selectedUnit:()=>null,
        refreshRange(){}
    });

    const anchor=new THREE.Vector3(20,5,20);
    g.zoomMap(0.9,anchor);
    assert.equal(g.cutLevel,10,'a small nudge of the wheel only zooms');
    g.zoomMap(0.72,anchor);
    rig.update(0.1);
    assert.equal(g.cutLevel,7,'zooming in goes down one floor, also after a floor button was used');
    assert.ok(rig.target.x>12&&rig.target.z>12,'zoom-in still pulls target toward mouse cursor anchor');
    assert.equal(g.renderCut(g.cutLevel),Infinity,'global cut stays Infinity so elevated 1st floors stay intact');
    assert.ok(g.hud.floorLabelCalls>=1,'zoom only updates floor label without flashing HUD');

    g.zoomMap(1.5,anchor);
    assert.equal(g.cutLevel,10,'zooming out goes up one floor');
    g.zoomMap(0.05,anchor);
    assert.equal(rig.distanceTarget,8,'max zoom clamps at MIN_DIST=8');
    assert.equal(g.cutLevel,4,'a long zoom in walks down to the lowest floor');

    const zoomedOutBefore=rig.target.clone();
    g.zoomMap(10,anchor);
    assert.equal(g.cutLevel,Infinity,'zooming all the way out restores roofs');
    assert.equal(rig.target.x,zoomedOutBefore.x,'zoom-out keeps horizontal target stable');
});

test('left-drag pans camera and suppresses release click; no drag ever changes the camera angle (PLAN-19)',()=>{
    const rig=new CameraRig(16/9);rig.setBounds(40,40);rig.target.set(20,2,20);rig.update(0);
    const yaw0=rig.yaw;
    let clicked=0;
    const g=Object.create(Game.prototype);
    Object.assign(g,{
        battle:{},mode:{kind:'move'},debug:{},hud:{equipment:{open:false}},
        selectedUnit:()=>null,controllable:()=>false,canAct:()=>false,
        scene:{
            rig,
            rayAt(px,py){return rig.camera&&{ray:{origin:new THREE.Vector3(px/50,20,py/50),direction:new THREE.Vector3(0,-1,0)}};}
        }
    });
    g.dragging={button:0,mode:'pan',x:100,y:100,sx:100,sy:100,moved:false,grab:new THREE.Vector3(2,2,2)};
    g.updateDrag({clientX:160,clientY:140});
    assert.equal(g.dragging.moved,true);
    assert.ok(rig.target.x<20,'left-drag pans world target cleanly');
    g._suppressClickUntil=performance.now()+200;
    g.onClick({clientX:160,clientY:140});
    assert.equal(clicked,0,'drag release click is suppressed');

    const pitch0=rig.pitch();
    g.dragging={button:2,mode:'orbit',x:200,y:200,sx:200,sy:200,moved:false,grab:null};
    g.updateDrag({clientX:240,clientY:210});
    rig.update(0.1);
    assert.equal(rig.yaw,yaw0,'a right-drag never rotates the camera');
    assert.equal(rig.pitch(),pitch0,'a right-drag never tilts the camera');
});

test('lab zoom keeps the squad on its own floor and floor controls stop at the atrium', async () => {
    const {unitCutLevel, navigationFloors} = await import('../FloorCutaway.js');
    const mission = {meta: {lab: {}, lowestFloor: 1, streetDatum: 4, cutLevels: [1,4,7,10,Infinity], floorNames: {Infinity: 'Embassy'}}};
    assert.equal(zoomCutLevel(mission, 10), Infinity);
    assert.deepEqual([1,4,7,10].map(z => unitCutLevel(mission, {z})), [4,7,10,Infinity]);
    assert.equal(navigationFloors(mission).at(-1).label, 'Embassy');
    const g = Object.create(Game.prototype);
    const cuts = [];
    Object.assign(g, {battle: {mission}, cutLevel: Infinity, chooseFloor(cut) { cuts.push(cut); this.cutLevel = cut; }});
    for (let i = 0; i < 7; i++) g.changeLevel(-1);
    assert.deepEqual(cuts, [10,7,4]);
    g.changeLevel(1);
    assert.equal(g.cutLevel, 7);
    assert.deepEqual(floorCutLevels({meta: {lowestFloor:4, cutLevels:[4,7,10,Infinity]}}), [7,10,Infinity]);
    assert.deepEqual(floorCutLevels({meta: {lowestFloor:4, cutLevels:[4,7], interiorOnly:true}}), [7]);
});

test('descending from an automatic upper cut cancels a rising camera without lifting street focus', () => {
    const rig = new CameraRig(16/9);
    rig.target.set(9,5,11);
    rig.glideTo(new THREE.Vector3(12,14,13));
    rig.glideYTo(14);
    const game = Object.assign(Object.create(Game.prototype), {
        battle: {mission:{meta:{streetDatum:4},buildings:[{storeys:4}]}},
        scene: {rig}, cutLevel:16, options:{buildingView:'auto'},
        setLevel(top) { this.cutLevel = top; }, refreshRange() {}
    });
    game.changeLevel(-1);
    assert.equal(game.cutLevel,13);
    assert.equal(rig.targetYTarget,5);
    assert.equal(rig.glide,null);
    rig.target.y = 11;
    game.changeLevel(-1);
    assert.equal(rig.targetYTarget,8);
});

test('the wheel keeps a whole floor in view while floors change, and only then moves closer', () => {
    const house = { id: 'h', x0: 10, y0: 10, w: 14, d: 10, storeys: 3, floors: [1.2, 4.4, 7.6, 10.8] }, mission = { meta: { build: true, streetDatum: 0 }, buildings: [house] }, rig = new CameraRig(16 / 9), levels = new Map();
    rig.target.set(17, 1.2, 15); rig.distance = rig.distanceTarget = MAX_DIST; let clock = 0;
    const g = Object.assign(Object.create(Game.prototype), { battle: { mission, store: {} }, options: { buildingView: 'auto' }, cutLevel: Infinity, scene: { rig, zoom: (f, a) => rig.zoom(f, a) }, buildingView: { levels }, voxelView: { groundTop: () => 1.2 }, refreshRange() {},
        setLevel(top) { this.cutLevel = top; levels.clear(); if (Number.isFinite(top)) levels.set('h', house.floors.findLastIndex(f => f < top - 0.5)); } });
    const now = performance.now; performance.now = () => clock; const seen = [], turn = f => { clock += 400; g.zoomMap(f, null); rig.update(0); rig.glide = null; seen.push([levels.get('h') ?? 'roof', Math.round(rig.distanceTarget)]); };
    try {
        for (let i = 0; i < 14; i++) turn(0.77);
        const floors = seen.filter(([l]) => l !== 'roof'), first = floors.findIndex(([l]) => l === 0), fit = Math.round(rig.fitDistance(house));
        assert.deepEqual([...new Set(floors.map(([l]) => l))], [2, 1, 0]); assert.ok(floors.slice(0, first + 1).every(([, d]) => d >= fit), 'every floor is first shown from far enough'); assert.equal(rig.distanceTarget, 8);
        g.changeLevel(1); assert.equal(levels.get('h'), 1); assert.ok(rig.distanceTarget >= fit - 1, 'a floor key moves the camera back'); clock += 400; g.zoomMap(0.77, null); assert.equal(levels.get('h'), 1, 'after a floor key the wheel stays on that floor');
        for (let i = 0; i < 14; i++) turn(1.3); assert.equal(g.cutLevel, Infinity); assert.equal(rig.distanceTarget, MAX_DIST);
    } finally { performance.now = now; }
});
