import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, aimStanceKey } from '../../Game.js';
import { AimController } from '../../ui/AimController.js';
import { Battle } from '../../../../shared/battle/Battle.js';
import { VoxelStore } from '../../../../shared/voxel/VoxelStore.js';
import { MAT } from '../../../../shared/voxel/Materials.js';
import { partCentre } from '../../../../shared/battle/Ballistics.js';

function aimingGame(){
    const g=Object.create(Game.prototype),unit={id:'p0',x:0,y:0,z:0};
    Object.assign(g,{
        battle:{},mode:{kind:'shoot',weaponId:'repeater'},debug:{},options:{aimSensitivity:.5},
        selectedUnit:()=>unit,controllable:()=>true,canAct:()=>true,
        hud:{equipment:{open:false},cursorTip:()=>{}},
        scene:{renderer:{domElement:{clientHeight:720}}},cameraDirector:{cam:{fov:38}},
        setLevel(top){this.cutLevel=top;},
        aim:new AimController(),aimPointer:{locked:true,unavailable:false},
    });
    g.aim.snap({x:10,y:.5,h:2.35});g.freeAim={...g.aim.current};return g;
}

test('locked aim uses movement deltas even when the physical cursor coordinates stay fixed',()=>{
    const g=aimingGame(),e={clientX:640,clientY:360,movementX:100,movementY:20};
    g.onHover(e);const first={...g.aim.target};g.onHover(e);
    assert.ok(g.aim.target.y>first.y);assert.ok(g.aim.target.h<first.h);
    g.aimPointer.locked=false;const before={...g.aim.target};
    g.onHover({...e,clientX:1200});assert.deepEqual(g.aim.target,before,'moving over HUD cannot drag the aim');
});

test('the first click captures, a locked click fires the current reticle point, and fallback drag never fires',()=>{
    const g=aimingGame();let captures=0,shot;
    g.aimPointer.request=()=>captures++;g.intent=p=>shot=p;
    g.aimPointer.locked=false;g.onClick({clientX:100,clientY:100});
    assert.equal(captures,1);assert.equal(shot,undefined);
    g.aimPointer.locked=true;g.aim.setTarget({x:20,y:5,h:1});
    g.onClick({clientX:100,clientY:100});
    assert.deepEqual(shot.aim.point,g.freeAim,'fires the lagged reticle, not the desired destination or stale screen coordinates');
    g.aimPointer.locked=false;g.aimPointer.unavailable=true;shot=undefined;
    g.aimDrag={x:100,y:100};g.onHover({clientX:160,clientY:130});g.onClick({clientX:160,clientY:130});
    assert.equal(shot,undefined);assert.equal(captures,1);
});

test('aim entry auto-frames visible hostiles and falls back to soldier facing when none are visible',()=>{
    const g=aimingGame(),u=g.selectedUnit();u.facing='e';let framed;
    g.frameAim=(unit,p)=>{framed={...p};};
    const enemy={id:'e0',x:12,y:2,z:0,parts:{torso:{}}};
    g.visibleTargets=()=>[enemy];g.battle.unit=id=>id===enemy.id?enemy:null;g.views=new Map();
    g.enterTargeting();
    assert.equal(g.framedTargetId,'e0');assert.equal(g.aimPick?.unitId,'e0');
    g.visibleTargets=()=>[];g.aimPick=null;g.framedTargetId=null;
    g.enterTargeting();
    assert.deepEqual(framed,g.aim.current);
    assert.deepEqual(framed,{x:8.5,y:.5,h:u.z+2.1});assert.equal(g.aimPick,null);
});

test('aim entry supports diagonal soldier facing',()=>{
    const g=aimingGame(),u=g.selectedUnit();u.facing='nw';let framed;
    g.aimPointer.request=()=>{};g.frameAim=(unit,p)=>{framed={...p};};
    g.scene.camera={getWorldDirection:()=>{throw Error('aim entry must not use the tactical camera');}};
    g.enterTargeting();
    assert.ok(Math.abs(framed.x-(.5-8/Math.sqrt(2)))<1e-9);assert.ok(Math.abs(framed.y-(.5-8/Math.sqrt(2)))<1e-9);assert.equal(framed.h,u.z+2.1);
});

test('suppression fires only at the unit passively detected under the reticle',()=>{
    const g=aimingGame(),target={id:'e1',side:'enemy'};let intent,toast;
    g.mode.suppress=true;g.battle.unit=id=>id===target.id?target:null;g.intent=p=>{intent=p;};g.hud.toast=s=>{toast=s;};
    g.confirmFire();assert.equal(intent,undefined);assert.match(toast,/reticle on an enemy/);
    g.aimPick={unitId:target.id,part:'head'};g.confirmFire();
    assert.deepEqual(intent,{type:'ability',abilityId:'suppress',targetId:target.id});
});

test('mouse aim never snaps depth or body parts even while a target is under the ray',()=>{
    const store=new VoxelStore(40,40,10);
    for(let y=0;y<40;y++)for(let x=0;x<40;x++){store.set(x,y,0,MAT.bedrock);store.set(x,y,1,MAT.grass);}
    const battle=new Battle({mission:{id:'free-aim',store,rooms:[],buildings:[],spawns:{player:[{x:10,y:20,z:1}],enemy:[{type:'cultist',pos:{x:25,y:20,z:1},group:0}]}},squad:[{type:'grenadier'}],seed:2});
    const g=aimingGame(),u=battle.unit('p0'),enemy=battle.unit('e0'),origin={x:u.x+.5,y:u.y+.5,h:u.z+2.35};
    Object.assign(g,{battle,selectedUnit:()=>u,isVisible:()=>true});g.options.aimAssist='strong';
    g.aim.snap({x:enemy.x+.5,y:enemy.y+.45,h:origin.h});g.freeAim={...g.aim.current};g.rawAim=null;
    g.moveAim(1,0);
    assert.deepEqual(g.aim.target,g.rawAim,'the reticle keeps the exact mouse-derived point and distance');
    assert.equal(g.aimPick?.unitId,enemy.id,'hit detection remains passive and does not move the reticle');
});

test('the displayed centre trace reaches beyond the steering point and real shot projectiles disperse inside the cone', () => {
    const store = new VoxelStore(48,8,8);
    store.fill(0,0,0,47,7,0,MAT.bedrock);
    const battle = new Battle({mission:{id:'aim-range',store,rooms:[],buildings:[],spawns:{
        player:[{x:2,y:3,z:0}],enemy:[{type:'cultist',pos:{x:24,y:3,z:0},group:0}]
    }},squad:[{type:'grenadier'}],seed:2});
    const g = aimingGame(), u = battle.unit('p0');
    Object.assign(g,{battle,selectedUnit:()=>u,isVisible:()=>true});
    const point = {x:10.5,y:3.5,h:2.35};
    const muzzle = g.aimMuzzle(u,point);
    g.updateAimPick(u,muzzle,point);
    const aim = {point};
    const events = battle.apply({type:'shoot',unitId:u.id,weaponId:g.mode.weaponId,aim,by:'*'}).events;
    const shot = events.find(e=>e.t==='shot');
    assert.ok(g.aimTrace.t>18);
    assert.equal(g.aimPick.unitId,'e0');
    assert.equal(shot.projectiles.length,3);
    for (const pr of shot.projectiles) {
        const d=[pr.to.x-shot.muzzle.x,pr.to.y-shot.muzzle.y,pr.to.h-shot.muzzle.h];
        const a=[point.x-shot.muzzle.x,point.y-shot.muzzle.y,point.h-shot.muzzle.h];
        const cos=(d[0]*a[0]+d[1]*a[1]+d[2]*a[2])/(Math.hypot(...d)*Math.hypot(...a));
        assert.ok(Math.acos(Math.min(1,cos))*180/Math.PI <= 4, 'projectile stays within burst cone');
    }
    assert.ok(events.findIndex(e=>e.t==='damage')>events.indexOf(shot));
});

test('A and D rotate the aiming camera cleanly without strafing or auto-locking onto targets', async () => {
    const THREE = await import('three');
    const { CameraDirector } = await import('../../anim/CameraDirector.js');
    const store = new VoxelStore(28, 28, 10);
    store.fill(0, 0, 0, 27, 27, 0, MAT.grass);
    const battle = new Battle({
        mission: { id: 'ad-rot', store, rooms: [], buildings: [], spawns: { player: [{ x: 10, y: 18, z: 1 }], enemy: [{ type: 'cultist', pos: { x: 10, y: 10, z: 1 }, group: 0 }] } },
        squad: [{ type: 'grenadier' }], seed: 2
    });
    const g = aimingGame(), u = battle.unit('p0'), cam = new CameraDirector({ aspect: 16 / 9 });
    cam.store = store;
    Object.assign(g, {
        battle, selectedUnit: () => u, isVisible: () => true, peek: null, views: new Map(),
        cameraDirector: cam, overlays: { showTrajectory() {} },
        hud: { equipment: { open: false }, renderTarget() {}, renderTargets() {} },
        scene: { renderer: { domElement: { clientHeight: 720 } }, rig: { setPanIntent() {} } },
        debug: { onKey: () => false }, keys: new Set(), aimPointer: { release() {}, unavailable: true }
    });
    const p = { x: 10.5, y: 10.5, h: 2.35 };
    g.freeAim = { ...p }; g.rawAim = { ...p }; g.framedAimPoint = { ...p }; g.framedTargetId = 'e0';
    g.aim.snap(p); g.frameAim(u, p);
    const q0 = cam.cam.quaternion.clone();
    const evD = { key: 'd', preventDefault() { this.p = true; }, target: { tagName: 'CANVAS' }, ctrlKey: false, metaKey: false, repeat: false };
    g.onKey(evD);
    assert.equal(evD.p, true);
    assert.equal(g.framedTargetId, null, 'rotating camera clears target auto-lock so players can aim anywhere');
    assert.ok(cam.cam.quaternion.angleTo(q0) > 1e-4, 'D rotates the camera angle');
    const qAfterD = cam.cam.quaternion.clone();
    g.handleKeysHeld(0.1);
    assert.ok(cam.cam.quaternion.angleTo(qAfterD) > 1e-4, 'holding D continues smooth camera rotation');
    g.keys.clear();
    const held = { ...g.freeAim }, turned = cam.cam.quaternion.clone();
    for (const key of ['w', 's', 'ArrowUp', 'ArrowDown']) { g.onKey({ ...evD, key, preventDefault() {} }); g.handleKeysHeld(0.1); }
    assert.deepEqual(g.freeAim, held, 'W, S, up and down do nothing while aiming');
    assert.ok(cam.cam.quaternion.angleTo(turned) < 1e-5);
    g.onKey({ ...evD, key: 'ArrowLeft', preventDefault() {} });
    assert.ok(cam.cam.quaternion.angleTo(turned) > 1e-4, 'the left arrow turns like A');
    cam.end();
});

test('rapid clicks submit only one shot while the first action is pending',async()=>{
    const g=aimingGame(),unit=g.selectedUnit(),submissions=[];
    let resolveSubmit;
    Object.assign(g,{
        battle:{outcome:false,activeSide:'player',shotAp:()=>1},
        actionPending:false,
        session:{local:true,playerId:'player',submit:intent=>{submissions.push(intent);return new Promise(resolve=>{resolveSubmit=resolve;});}},
        player:{idle:()=>true,enqueue:()=>{},whenIdle:()=>Promise.resolve()},
        overlays:{clearRange(){},clearPath(){},showCover(){}},
        hud:{cursorTip(){},toast(){},refresh(){}},
        views:new Map(),cameraDirector:{},options:{autoNext:false},aiRunning:false,
        canAct:Game.prototype.canAct,
    });
    unit.ap=0;g.setMode=()=>{};
    const first=g.confirmFire(),second=g.confirmFire();
    assert.equal(submissions.length,1,'the second click is rejected before the first submission resolves');
    assert.ok(g.actionPending);assert.equal(g.canAct(),false);
    resolveSubmit({ok:true,events:[]});await first;await second;
    assert.equal(g.actionPending,false);
});

test('shooting renders the complete map without reticle-driven floor cuts',()=>{
    const g=aimingGame(),u=g.selectedUnit(),levels=[];
    u.z=1;u.facing='e';
    Object.assign(g,{
        battle:{mission:{meta:{streetDatum:1},buildings:[{x0:0,y0:0,w:8,d:8,storeys:2}]}},
        options:{buildingView:'auto'},levelLocked:false,cutLevel:4,
        setLevel(top){levels.push(top);this.cutLevel=top;},
        frameAim(){},aimPointer:{request(){},unavailable:true},
    });
    g.enterTargeting();assert.equal(g.cutLevel,Infinity);
    g.focusFloor=()=>{throw Error('aim tracking must not cut map floors');};
    g.aimMuzzle=()=>({x:u.x+.5,y:u.y+.5,h:u.z+2.35});g.updateAimPick=()=>{};
    g.cameraDirector={phase:null};g.views=new Map();g.cutins={beginAim(){}};
    g.stepAim(0);assert.deepEqual(levels,[Infinity]);
});

test('aimMuzzle steps out by itself, aimAtPart updates origin first, and bestTargetPart picks exposed limbs', async () => {
    const { CameraDirector } = await import('../../anim/CameraDirector.js');
    const THREE = await import('three');
    const store = new VoxelStore(32, 32, 10);
    store.fill(0, 0, 0, 31, 31, 0, 'grass');
    store.fill(0, 12, 1, 31, 16, 1, 'concrete');

    store.fill(8, 19, 1, 10, 19, 3, 'concrete');
    store.fill(8, 15, 2, 10, 15, 2, 'concrete');
    const battle = new Battle({ mission: { id: 'peek-best', store, rooms: [], buildings: [], spawns: { player: [{ x: 10, y: 20, z: 0 }], enemy: [{ type: 'cultist', pos: { x: 9, y: 14, z: 1 }, group: 0 }] } }, squad: [{ type: 'grenadier' }], seed: 2 });
    const g = aimingGame(), u = battle.unit('p0'), enemy = battle.unit('e0');
    const camera = new CameraDirector({ aspect: 16 / 9 }); camera.store = store;
    Object.assign(g, { battle, selectedUnit: () => u, isVisible: () => true, peek: null, views: new Map(), cutins: { beginAim() {} }, cameraDirector: camera, hud: { equipment: { open: false }, renderTarget() {}, renderTargets() {} }, focusFloor() {} });

    const targetPt = { x: enemy.x + 0.5, y: enemy.y + 0.5, h: enemy.z + 2.53 };
    assert.deepEqual(g.aimMuzzle(u, targetPt).step, { x: 11, y: 20, z: 0 });

    const chosen = g.bestTargetPart(u, enemy);
    assert.equal(chosen.part, 'head');

    g.framedTargetId = enemy.id;
    const openLook = { x: 12.5, y: 14.5, h: 2.35 };
    g.frameAim(u, openLook);
    camera.track(new THREE.Vector3(openLook.x, openLook.h, openLook.y), 1 / 60);
    const q0 = camera.cam.quaternion.clone();
    const pos0 = camera.cam.position.clone();
    g.aimAtPart('head');
    assert.equal(g.aimOrigin(u).x, 11.5);
    assert.equal(g.aimPick?.unitId, enemy.id);
    assert.ok(camera.cam.quaternion.angleTo(q0) < 1e-6, 'step-out preserves viewing direction');
    assert.ok(camera.cam.position.distanceTo(pos0) > 0.1, 'camera translates to step-out stance');
});

test('TPS moveAim + stepAim track smoothly round a corner while interior x-ray clears shoulder blockers', async () => {
    const THREE = await import('three');
    const { CameraDirector } = await import('../../anim/CameraDirector.js');
    const store = new VoxelStore(32, 32, 10);
    store.fill(0, 0, 0, 31, 31, 0, 'grass');
    store.fill(8, 19, 1, 10, 19, 3, 'concrete_wall');
    store.fill(10, 22, 1, 13, 22, 3, 'brick');
    store.fill(6, 15, 1, 8, 15, 1, 'concrete_wall');
    const battle = new Battle({ mission: { id: 'tps-xray', store, rooms: [], buildings: [], spawns: { player: [{ x: 10, y: 20, z: 0 }], enemy: [{ type: 'cultist', pos: { x: 7, y: 14, z: 0 }, group: 0 }] } }, squad: [{ type: 'grenadier' }], seed: 2 });
    const g = aimingGame(), u = battle.unit('p0'), enemy = battle.unit('e0');
    const camera = new CameraDirector({ aspect: 1280 / 720 }); camera.store = store;
    Object.assign(g, {
        battle, selectedUnit: () => u, isVisible: () => true, peek: null, views: new Map(),
        cutins: { beginAim() {} }, cameraDirector: camera, overlays: { showTrajectory() {} },
        hud: { equipment: { open: false }, renderTarget() {}, renderTargets() {} },
        scene: { renderer: { domElement: { clientHeight: 720 } } },
        focusFloor() {}
    });

    g.enterTargeting();
    assert.ok(camera.shooter.x === 11.5 && camera.shooter.z === 20.5, 'enterTargeting frames from step-out tile');
    assert.equal(g.aimPick?.unitId, enemy.id);
    assert.ok(camera.xrayCells?.has('12,22,2') || camera.xrayCells?.has('11,22,2'), 'shoulder blocker wall is cut away via interior x-ray');
    assert.ok(!camera.xrayCells?.has('7,15,1'), 'target half-cover remains intact');

    const camBefore = camera.cam.position.clone(), qBefore = camera.cam.quaternion.clone(), aimBefore = { ...g.freeAim };
    g.moveAim(35, -12);
    g.stepAim(1 / 60);
    assert.ok(camera.cam.quaternion.angleTo(qBefore) < 1e-6, 'moving the reticle keeps camera angle locked');
    assert.ok(camera.cam.position.distanceTo(camBefore) < 1e-6, 'moving the reticle keeps camera position steady');
    assert.equal(g.peekGlide, undefined, 'moving the reticle does not trigger sudden character stance slides');
    assert.notDeepEqual(g.freeAim, aimBefore, 'reticle moves smoothly within the locked viewport');
    assert.ok(camera.xrayCells?.has('12,22,2') || camera.xrayCells?.has('11,22,2'), 'hysteresis retains shoulder x-ray clearance across aim motion');
    g.moveAim(4000, -4000);
    g.stepAim(1 / 60);
    const ndcClamped = new THREE.Vector3(g.freeAim.x, g.freeAim.h, g.freeAim.y).project(camera.cam);
    assert.ok(Math.abs(ndcClamped.x) <= 0.91 && Math.abs(ndcClamped.y) <= 0.85, `reticle stays clamped within viewport (${ndcClamped.x.toFixed(2)}, ${ndcClamped.y.toFixed(2)})`);
    camera.end();
    assert.equal(camera.xrayCells, null, 'exiting aim clears x-ray cells');
});

test('all district building wall materials render as connected kit walls and sloped road foundations use concrete', async () => {
    const { kitHandler } = await import('../kit/KitView.js');
    const { WALL_KEYS } = await import('../../../../shared/voxel/ConnectedShapes.js');
    const { DISTRICT_WALLS } = await import('../../../../shared/mapgen/LotCatalogue.js');
    const { generateOperation } = await import('../../../../shared/mapgen/Generator.js');
    const empty = new VoxelStore(4, 4, 4);
    for (const [kind, walls] of Object.entries(DISTRICT_WALLS)) {
        for (const w of walls) {
            assert.ok(WALL_KEYS.has(w), `${kind} wall "${w}" is registered in ConnectedShapes.WALL_KEYS`);
            assert.equal(kitHandler(empty, 1, 1, 1, MAT[w]), 'wall', `${kind} wall "${w}" uses connected kit wall geometry instead of blocks`);
        }
    }
    assert.equal(kitHandler(empty, 1, 1, 1, MAT.city_wall), 'wall');
    for (const plot of ['old_quarter', 'canal_district', 'harbor', 'hillside_avenue']) {
        const { mission: m } = generateOperation({ plot, seed: 1 });
        for (const b of m.buildings) {
            assert.equal(kitHandler(m.store, 0, 0, 0, MAT[b.wall]), 'wall', `${plot} building wall "${b.wall}" uses kit walls`);
        }
        for (let y = 0; y < m.store.depth; y++) for (let x = 0; x < m.store.width; x++) for (let z = 1; z < m.store.height - 1; z++) {
            const top = m.store.get(x, y, z);
            if (top === MAT.road_slope || top === MAT.cobble_slope || top === MAT.sidewalk_stair) {
                if (z > 1) assert.notEqual(m.store.get(x, y, z - 1), MAT.stone, `${plot} sloped ramp (${x},${y},${z}) subfill must not use thin stone walls`);
            }
        }
    }
});

test('turning the view never moves the soldier, and the shot leaves from where he stands', async () => {
    const THREE = await import('three');
    const { CameraDirector } = await import('../../anim/CameraDirector.js');
    const store = new VoxelStore(32, 32, 10);
    store.fill(0, 0, 0, 31, 31, 0, 'concrete');
    store.fill(8, 19, 1, 10, 19, 3, 'concrete');
    const battle = new Battle({ mission: { id: 'held-stance', store, rooms: [], buildings: [], spawns: { player: [{ x: 10, y: 20, z: 0 }], enemy: [{ type: 'cultist', pos: { x: 10, y: 10, z: 0 }, group: 0 }] }, hazards: {}, objective: { type: 'kill' } }, squad: [{ type: 'grenadier' }], seed: 3 });
    const g = aimingGame(), u = battle.unit('p0'), foe = battle.unit('e0'), camera = new CameraDirector({ aspect: 16 / 9 }); camera.store = store;
    const spots = [], view = { id: 'p0', unit: u, is3D: true, pos: new THREE.Vector3(10.5, 1, 20.5), setWorld(p) { this.pos.copy(p); spots.push(p); }, face() {}, setAimTarget() {}, snap() {} };
    const sent = [];
    Object.assign(g, { battle, selected: 'p0', selectedUnit: () => u, isVisible: () => true, views: new Map([['p0', view]]), cutins: { beginAim() {} }, cameraDirector: camera, keys: new Set(), hud: { equipment: { open: false }, renderTarget() {}, refresh() {}, toast() {} }, intent: i => sent.push(i), updateAimPick: Game.prototype.updateAimPick });
    delete g.aimMuzzle; delete g.frameAim;
    const at = { x: foe.x + 0.5, y: foe.y + 0.5, h: 2.2 };
    g.aim.snap(at); g.freeAim = { ...at }; g.rawAim = { ...at }; Game.prototype.frameAim.call(g, u, at);
    const stance = { ...g.aimStance.muzzle }; assert.ok(stance.step, 'he steps out for the target');
    g.peekGlide = null;
    for (let i = 0; i < 60; i++) { g.turnAimCamera(120, 0.05); g.stepAim(0.05); }
    for (let i = 0; i < 20; i++) g.stepAim(0.05);
    assert.ok(Math.hypot(g.freeAim.x - at.x, g.freeAim.y - at.y) > 3, 'the aim turned well away');
    assert.deepEqual(g.aimStance.muzzle, stance); assert.equal(g.peekGlide, null, 'nobody walked');
    g.confirmFire();
    assert.deepEqual(sent[0].stance, { x: at.x, y: at.y, h: at.h });
    const r = battle.apply({ unitId: 'p0', by: 'player', ...sent[0] }); assert.ok(r.ok, r.reason);
    const shot = r.events.find(e => e.t === 'shot');
    assert.deepEqual([shot.muzzle.x, shot.muzzle.y, shot.muzzle.h], [stance.x, stance.y, stance.h]);
    assert.equal(r.events.filter(e => e.t === 'peek').length, 1);
});

test('the gun is turned onto the laser exactly, sideways and up', async () => {
    const THREE = await import('three');
    const { HumanoidModel } = await import('../../units/CharacterModel.js');
    const m = Object.assign(Object.create(HumanoidModel.prototype), { root: new THREE.Group(), upperRig: new THREE.Group(), weaponGroup: new THREE.Group(), muzzleNode: new THREE.Group(), unit: {}, aimingActive: true, aimAmt: 1, kit: true, fallAmt: 0, recoilKick: 0 });
    m.root.add(m.upperRig); m.upperRig.position.y = 1.3; m.upperRig.add(m.weaponGroup); m.weaponGroup.position.set(0.09, 0, 0.2); m.weaponGroup.add(m.muzzleNode); m.muzzleNode.position.z = 0.6; m.root.rotation.y = 0.2;
    const at = new THREE.Vector3(0.4, 3.1, 5); m.pointGun(at);
    const tip = m.muzzleNode.getWorldPosition(new THREE.Vector3()), ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(m.weaponGroup.getWorldQuaternion(new THREE.Quaternion()));
    assert.ok(ahead.angleTo(at.clone().sub(tip)) < 0.004, String(ahead.angleTo(at.clone().sub(tip))));
});
