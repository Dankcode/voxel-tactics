import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildAllPieces } from './KitPieces.js';
import { KitView } from './KitView.js';
import { VoxelStore } from '../../../../shared/voxel/VoxelStore.js';
import { MAT } from '../../../../shared/voxel/Materials.js';
import { pickVisibleTile } from '../TilePicking.js';
const pieces=buildAllPieces();
function drawn(s,hints={}) {
    const kit={piece:k=>pieces.get(k),material:()=>new THREE.MeshBasicMaterial()},v=new KitView(kit,[]);v.setVisual({hints});
    return v.buildChunk(s,0,0,0).map(m=>[...pieces].find(([,parts])=>parts.some(p=>p.geometry===m.geometry))?.[0]);
}
test('uninterrupted glass keeps its curtain frame even without a nearby wall material',()=>{
    const s=new VoxelStore(12,12,8);s.fill(0,0,0,11,11,1,'concrete');
    for(let x=2;x<10;x++)for(const z of [2,3])s.set(x,5,z,MAT.glass);
    const ids=drawn(s);assert.ok(ids.includes('glaze'));assert.ok(!ids.includes('window'));
    const r=pickVisibleTile(s,{x:5.5,y:7.5,h:4.5},{x:5.5,y:2.5,h:.5});
    assert.equal(r.voxel.z,1);assert.ok(r.cell.y<5,'glass does not intercept destination selection');
});
test('window style hints select new frame-only families without old masonry surrounds',()=>{
    const s=new VoxelStore(12,12,8),hints={};
    for(const [x,style] of [[2,'sash'],[5,'ribbon'],[8,'factory']]){s.set(x,5,3,MAT.glass);hints[`${x},5,3`]={windowStyle:style};}
    const ids=drawn(s,hints);
    for(const style of ['sash','ribbon','factory'])assert.ok(ids.includes(`window_${style}`));
    assert.ok(!ids.includes('window'));
    for(const style of ['sash','ribbon','factory'])assert.ok(pieces.get(`window_${style}`).every(p=>!['quoin','self','brick'].includes(p.slot)));
});
test('rounded walls, glazed bends and caps use continuous matching pieces',()=>{
    const s=new VoxelStore(12,12,8);s.set(5,5,2,MAT.concrete_wall);s.set(6,5,2,MAT.concrete_wall);s.set(5,6,2,MAT.concrete_wall);
    assert.ok(drawn(s).includes('facade_concrete_3'));assert.ok(drawn(s).includes('joined_cap_3'));
    s.set(5,5,2,MAT.glass);assert.ok(drawn(s).includes('glaze_curve_3'));
});

test('complete ground under curves does not bevel adjacent terrain into cut-outs',async()=>{
 const {stampDoubleCurve,curveCell}=await import('../../../../shared/voxel/DoubleTileCurves.js');
 const {meshChunk}=await import('../ChunkMesher.js');const s=new VoxelStore(12,12,8);s.fill(0,0,0,11,11,1,'concrete');
 stampDoubleCurve(s,{x:4,y:4,z:1,height:0});
 const out=meshChunk(s,0,0,0,{kit:(st,x,y,z)=>!!curveCell(st,x,y,z)});
 let checked=0;
 for(const b of out){const p=b.positions,n=b.normals;
  for(let i=0;i<p.length;i+=3)if(p[i]>3.5&&p[i]<4.01&&p[i+2]>4.1&&p[i+2]<5.9&&p[i+1]>1.8){
   assert.ok(Math.abs(n[i])<1e-6&&Math.abs(n[i+2])<1e-6,'adjacent ground stays flat at the curve seam');checked++;
  }
 }
 assert.ok(checked>0);
});

test('lab sconces follow the wall and disappear with its floor cut or destruction', () => {
    const store = new VoxelStore(8, 8, 8);
    store.set(3, 2, 4, MAT.concrete_wall);
    const kit = { piece: key => pieces.get(key), material: () => new THREE.MeshBasicMaterial() };
    const view = new KitView(kit, []);
    view.setVisual({ decor: [{ kind: 'wall_sconce', x: 3, y: 3, z: 4, yaw: 0, mounted: true }] });
    const geometry = pieces.get('wall_sconce')[0].geometry;
    const visible = cutZ => view.buildChunk(store, 0, 0, 0, { cutZ }).some(mesh => mesh.geometry === geometry);
    assert.equal(visible(5), true);
    assert.equal(visible(4), false);
    store.set(3, 2, 4, MAT.glass);
    assert.equal(visible(5), false);
    store.set(3, 2, 4, MAT.air);
    assert.equal(visible(5), false);
});

test('lab fixtures and glazed ring sections resolve with finite meshes and registered surfaces', async () => {
    const { KitLibrary, SLOTS } = await import('./KitLibrary.js');
    const { LAB_PIECES } = await import('./LabPieces.js');
    const kit = new KitLibrary();
    for (const id of [...Object.keys(LAB_PIECES), 'ring_glass_6.5_5_4_1', 'ring_glass_6.5_5_4_2',
        'ring_concrete_wall_6.5_5_4_0', 'ring_concrete_wall_14.25_14_2_2']) {
        const parts = kit.piece(id + '@sharp');
        assert.ok(parts?.length, id);
        for (const {geometry,slot} of parts) {
            assert.ok(SLOTS[slot], id + ' ' + slot);
            assert.ok(geometry.boundingSphere.radius > 0, id);
            assert.ok(geometry.attributes.position.array.every(Number.isFinite), id);
        }
    }
});

test('a floor cut keeps the ascending flight in view as a solid stair, hides free decor, and a hidden building hides both', () => {
    const store = new VoxelStore(12,12,12);
    const hints = {};
    const kit = {piece:k => pieces.get(k), material:()=>new THREE.MeshBasicMaterial()};
    const view = new KitView(kit,[]);
    for (const top of [4,7]) for (let i=0; i<3; i++) for (let z=top-2; z<=top-2+i; z++) {
        store.set(2+i,top,z,MAT.stairs_stone);
        hints[[2+i,top,z]] = {stairTop:top};
    }
    view.setVisual({ hints, decor:[{kind:'wall_sconce',x:6,y:5,z:7,free:true}] });
    const count = (opts, name) => view.buildChunk(store,0,0,0,opts)
        .filter(m=>m.geometry===pieces.get(name)[0].geometry).reduce((n,m)=>n+m.count,0);
    assert.equal(count({},'stair_solid_step'),6);
    assert.equal(count({},'wall_sconce'),1);
    assert.equal(count({cutZ:7},'stair_solid_step'),6,'the stairs up to the next floor stay visible below the cut');
    assert.equal(count({cutZ:7},'stair_solid_block'),6,'each step stands on a solid column');
    assert.equal(count({cutZ:7},'wall_sconce'),0);
    assert.equal(count({cutZ:4},'stair_solid_step'),3,'a flight starting above the cut stays hidden');
    const hidden = {hidden:(_x,_y,z)=>z>=7};
    assert.equal(count(hidden,'stair_solid_step'),3);
    assert.equal(count(hidden,'stair_solid_block'),3);
    assert.equal(count(hidden,'wall_sconce'),0);
});

test('wall ends at a cell boundary have triangles facing both ways along each axis', async () => {
    const {prismGeometry} = await import('./ConnectedPieces.js');
    for (const poly of [[[0,0],[1,0],[1,1],[0,1]],[[0,0],[0,1],[1,1],[1,0]]]) {
        const mesh = prismGeometry(poly);
        const n = mesh.attributes.normal;
        const sides = new Set(Array.from(mesh.index.array,i=>[n.getX(i),n.getY(i),n.getZ(i)].join(',')));
        assert.equal(sides.size,6);
        assert.equal(mesh.index.count,36);
    }
});

test('every flight, stone, wood or steel, is drawn solid to the ground with no see-through stairs', async () => {
    const { buildAllPieces } = await import('./KitPieces.js');
    const pieces = buildAllPieces();
    const kit = { piece: id => pieces.get(id.replace(/@sharp$/, '')), material: () => new THREE.MeshBasicMaterial() };
    const count = (meshes, id) => { const geo = pieces.get(id)[0].geometry; return meshes.filter(m => m.geometry === geo).reduce((n, m) => n + m.count, 0); };
    for (const [mat, step, block] of [['stairs_stone', 'stair_solid_step', 'stair_solid_block'], ['stairs_wood', 'stair_solid_step', 'stair_solid_block'], ['steel_stair', 'stair_solid_step', 'stair_solid_block']]) {
        const store = new VoxelStore(8, 8, 8);
        store.fill(0, 0, 0, 7, 7, 1, 'concrete');
        store.set(2, 3, 2, MAT[mat]); store.set(3, 3, 2, MAT[mat]); store.set(3, 3, 3, MAT[mat]);
        const meshes = new KitView(kit, []).buildChunk(store, 0, 0, 0, { cutZ: Infinity });
        assert.equal(count(meshes, step), 2, `${mat} treads`);
        assert.equal(count(meshes, block), 1, `${mat} core under the upper tread`);
    }
});
