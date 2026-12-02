import test from 'node:test';
import assert from 'node:assert/strict';
import { createMap } from '../mission/modern/MapKit.js';
import { ladderAttachment, validateLadders } from '../world/LadderAttachment.js';
import { MAT } from './Materials.js';
import { MAPS } from '../mission/Maps.js';
test('ladder columns require one continuous backing side',()=>{
 const m=createMap({id:'ladder-test',width:10,depth:10,height:12});
 m.store.set(5,5,5,MAT.concrete);assert.throws(()=>m.ladder(4,5,1,0),/attachment/);
 m.store.fill(5,5,2,5,5,5,'concrete');m.ladder(4,5,1,0);assert.deepEqual(ladderAttachment(m.store,4,5,3),[1,0]);assert.ok(validateLadders(m.store));
 m.store.set(5,5,3,0);assert.throws(()=>validateLadders(m.store),/attachment/);
});
test('hand-built maps preserve their datum and deterministic hashes with walk-through glass and reserved window landings',()=>{
 // PLAN-12: planters, benches and hedges are no longer turned into crates / sandbags, so these fixture hashes moved.
 // Ordinary buildings now use square footprints; curve geometry is authored explicitly.
 // PLAN-14: tree canopies only fill empty air (Main Street's trees no longer overwrite a fixture), so main-street moved.
 const hashes={'cedar-close':'09b80263','main-street':'a89aa137','harbor-yard':'f14883f6','route-9':'d2b8c0d2','proving-grounds':'0959161d'};
 for(const [id,hash] of Object.entries(hashes))assert.equal(MAPS.find(m=>m.id===id).build({seed:1}).store.hash(),hash);
});
import { reachable, nodeKey } from '../world/PathSearch.js';
import { AGENT_PROFILES } from '../world/TraversalRules.js';
import { settleUnsupported } from './Destruction.js';
import { coverAt, softToward, DIRS4, COVER } from './Cover.js';
import { railingMask, railingEdgeOffset } from './ConnectedShapes.js';
test('the ladder fire escape reaches every floor and roof, with supported platforms',()=>{
 const m=MAPS.find(m=>m.id==='signal-house').build({seed:1}),b=m.buildings[0];
 const reach=reachable(m.store,m.spawns.player[0],Infinity,AGENT_PROFILES.player,{jump:false,blocked:p=>b.stairs.some(r=>r.cells.some(c=>nodeKey(c)===nodeKey(p)))});
 for(const e of b.escapes)assert.ok(reach.costs.has(nodeKey(e.landing)),`landing ${e.floor}`);
 const groups=m.store.supportGroups;assert.equal(groups.length,b.storeys);assert.ok(groups.every(g=>g.columns.length===0&&g.anchors.some(p=>m.store.isSolid(...p))));
 const hash=m.store.hash();assert.equal(settleUnsupported(m.store).removed,0);assert.equal(m.store.hash(),hash);
 // Remove a platform’s facade anchors: that platform falls while the building stands.
 const target=groups[0];for(const anchor of target.anchors)m.store.set(...anchor,0);settleUnsupported(m.store);
 assert.ok(target.members.every(q=>m.store.get(...q)===0));assert.ok(m.store.isSolid(b.x0+8,b.y0+2,10));
 const t=createMap({id:'rail',width:10,depth:10});t.store.fill(5,3,2,5,5,2,'railing');assert.equal(coverAt(t.store,4,4,1).e,COVER.HALF);
});
test('generated street datum leaves three underground voxels and keeps compilation deterministic',()=>{
 const map=MAPS.find(m=>m.id==='cedar-image'),a=map.build({seed:1}),b=map.build({seed:1});
 assert.equal(a.meta.streetDatum,4);assert.ok(a.spawns.player.every(p=>p.z===4));assert.equal(a.store.hash(),b.store.hash());assert.equal(a.buildings[0].baseZ,4);
});
import { createBattle } from '../session/Scenarios.js';
import { canJumpDown } from '../world/PathSearch.js';
test('a floor charge consumes one item/AP and opens a 2×2 controlled drop',()=>{
 const b=createBattle({scenario:'signal-house',seed:1,debug:true}),u=b.units[0];u.inventory=[{id:'charge',itemId:'breach_charge',x:0,y:0,rotated:false}];u.items.breach_charge=1;u.ap=4;
 const room=b.mission.rooms.find(r=>r.gameplay&&r.storey===1&&r.kind!=='hall'),[x,y]=room.cells.find(([x,y])=>b.store.surfaces(x,y).some(s=>s.z===4));
 // Isolate a clear slab and landing, retaining the rest of the real building.
 for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){b.store.set(x+dx,y+dy,7,MAT.oak_floor);for(let z=5;z<=6;z++)b.store.set(x+dx,y+dy,z,0);}
 u.x=x-1;u.y=y;u.z=7;for(let z=8;z<=9;z++)b.store.set(u.x,u.y,z,0);b.store.set(u.x,u.y,7,MAT.oak_floor);
 const intent={type:'breach',unitId:u.id,unitIds:[u.id],door:{x,y,z:7},entry:'floor'};assert.equal(b.validate(intent),null);b.doBreach(intent);
 assert.equal(u.items.breach_charge,undefined);assert.equal(u.ap,3);assert.deepEqual(canJumpDown(b.store,u,1,0),{x,y,z:4});assert.ok(b.store.isSolid(b.mission.buildings[0].x0+8,b.mission.buildings[0].y0+2,10));
});
test('railings attach inline to walls/barriers, align to drop edges, and grant hard half cover', () => {
    const m = createMap({ id: 'railing-cover-test', width: 14, depth: 14, height: 8 });
    // Build an elevated ledge at y = 2..5 (south drop at y = 6) with railings at z = 3 (on z = 2 floor)
    m.store.fill(2, 2, 1, 11, 5, 2, 'concrete');
    m.store.set(3, 5, 3, MAT.concrete_wall);
    m.store.set(4, 5, 3, MAT.railing);
    m.store.set(5, 5, 3, MAT.railing);
    m.store.set(6, 5, 3, MAT.jersey);
    // Parallel wall beside a railing run must NOT force a T-stub branch into the north wall
    m.store.set(5, 4, 3, MAT.brick);
    assert.equal(railingMask(m.store, 4, 5, 3), 1 | 4, 'E-W railing joins neighbor railing (E) and concrete wall (W) inline');
    assert.equal(railingMask(m.store, 5, 5, 3), 1 | 4, 'railing skips perpendicular side-branch into parallel brick wall');
    assert.deepEqual(railingEdgeOffset(m.store, 4, 5, 3), [0, 0.22], 'edge railing shifts cleanly toward open south drop');

    // L-corner at (8, 5) turning north along the east drop (x = 8, y = 3..5)
    m.store.set(7, 5, 3, MAT.railing);
    m.store.set(8, 5, 3, MAT.railing);
    m.store.set(8, 4, 3, MAT.railing);
    m.store.set(8, 3, 3, MAT.railing);
    // Excavate east of x = 8 to create the east drop
    for (let y = 2; y <= 5; y++) for (let x = 9; x <= 11; x++) { m.store.set(x, y, 2, 0); }
    assert.deepEqual(railingEdgeOffset(m.store, 8, 5, 3), [0.22, 0.22], 'corner railing inherits both edge offsets for continuous miter');
    assert.deepEqual(railingEdgeOffset(m.store, 8, 4, 3), [0.22, 0], 'N-S edge railing shifts toward east drop');

    // Flat-ground freestanding 1-cell railing (no drop, no neighbor)
    m.store.fill(2, 8, 1, 8, 11, 2, 'concrete');
    m.store.set(5, 10, 3, MAT.railing);
    assert.deepEqual(railingEdgeOffset(m.store, 5, 10, 3), [0, 0], 'flat ground railing stays centered');

    const sDir = DIRS4.find(d => d.id === 's');
    const eDir = DIRS4.find(d => d.id === 'e');
    assert.equal(coverAt(m.store, 4, 4, 2).s, COVER.HALF, 'drop-edge railing provides half cover');
    assert.equal(softToward(m.store, 4, 4, 2, sDir), false, 'grounded steel railing resists 5.56 rifle rounds (hard half cover)');
    assert.equal(coverAt(m.store, 7, 4, 2).e, COVER.HALF, 'east-drop edge railing provides half cover');
    assert.equal(softToward(m.store, 7, 4, 2, eDir), false, 'east-drop railing is hard half cover');
    assert.equal(coverAt(m.store, 5, 9, 2).s, COVER.HALF, 'isolated 1-cell railing still grants half cover');
});
