// Bake concept colours into separate material swatches so landmarks appear only on their own geometry.
import fs from 'node:fs/promises';
import sharp from 'sharp';
import {BufferGeometry,Float32BufferAttribute} from 'three';
import {mergeVertices} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {writeGlb} from '../write_glb.mjs';

const id=process.argv[2], root='output/zimage-vehicles', dir=root+'/'+id;
const job=JSON.parse(await fs.readFile(root+'/vehicles.json')).find(j=>j.id===id);
const status=JSON.parse(await fs.readFile(dir+'/candidate.json'));
if(!job || !status.accepted || status.triangles>job.budget) throw Error('Unapproved vehicle surface');
const parts=JSON.parse(await fs.readFile(dir+'/parts.json'));
const coords=Object.values(parts).flat();
const geometry=new BufferGeometry();
geometry.setAttribute('position',new Float32BufferAttribute(coords,3));
geometry.computeVertexNormals();
const paint = {
    car_sedan:0x4d7684, car_pickup:0x965349, car:0x698574, bus:0x60888c,
    truck:0x59828a, semitrailer:0x934e47, eighteen_wheeler:0x495f77, metro_car:0xadb4b2
};
const anchors = {
    carpaint:paint[id], cargo:0xb6b5a8, frame:0x303538, chrome:0xabb2b2,
    glass_dark:0x32444e, tyre:0x29292b, lamp:0xe1d7ac, tail:0xa5352c,
    steel_yellow:0xb18b4b, accent:0xe0cb9c, sign_blue:0x3d627f, self_dark:0x383739,
    wreck:0x6d5348, oxidized_metal:0x956443, iron:0x454444
};
const sidecar=dir+'/surface-colours.json';
let colours;
try {
    colours=JSON.parse(await fs.readFile(sidecar));
} catch(error) {
    if(error.code!=='ENOENT') throw error;
    let reference;
    try {
        reference=await fs.readFile(dir+'/sheet.png');
    } catch(sheetError) {
        if(sheetError.code!=='ENOENT') throw sheetError;
        // Migrate published models whose concept PNG was already retired.
        const old=await fs.readFile('client/src/render/kit/vehicle-art/'+id+'.glb');
        const length=old.readUInt32LE(12), meta=JSON.parse(old.subarray(20,20+length));
        const view=meta.bufferViews[meta.images[0].bufferView], start=28+length+view.byteOffset;
        reference=old.subarray(start,start+view.byteLength);
    }
    const pixels=await sharp(reference).resize(128,128).removeAlpha().toColourspace('srgb').raw().toBuffer();
    colours={};
    for(const [slot,hex] of Object.entries(anchors)){
        if(hex===undefined)continue;
        const target=[hex>>16,(hex>>8)&255,hex&255], samples=[];
        for(let i=0;i<pixels.length;i+=3){
            const rgb=[pixels[i],pixels[i+1],pixels[i+2]];
            const distance=rgb.reduce((sum,v,c)=>sum+(v-target[c])**2,0);
            samples.push({rgb,distance});
        }
        samples.sort((a,b)=>a.distance-b.distance);
        colours[slot]=target.map((v,c)=>Math.round(.4*v+.6*samples.slice(0,64).reduce((sum,p)=>sum+p.rgb[c],0)/64));
    }
    await fs.writeFile(sidecar,JSON.stringify(colours));
}
const swatches=Object.keys(parts);
const freight=['truck','semitrailer','eighteen_wheeler'].includes(id);
if(freight) swatches.push('cargo');
const tile=16, dimension=64, data=Buffer.alloc(dimension*dimension*3), uv=[];
const [lo,hi]=job.bounds;
for(const [index,slot] of swatches.entries()){
    const base=colours[slot];
    if(!base)throw Error('Missing surface colour for '+slot);
    for(let y=0;y<tile;y++)for(let x=0;x<tile;x++){
        let shade=1;
        if(slot==='glass_dark') shade=.87+.2*(1-y/15);
        if(slot==='cargo' && x%4===0) shade=.94;
        if(['wreck','oxidized_metal'].includes(slot)) shade=.91+.035*((x*17+y*23+(x>>2)*(y>>1))%6);
        const offset=3*((Math.floor(index/4)*tile+y)*dimension+(index%4)*tile+x);
        for(let c=0;c<3;c++)data[offset+c]=Math.min(255,Math.round(base[c]*shade));
    }
}
let firstVertex=0;
for(const [slot,positions] of Object.entries(parts)){
    for(let k=0;k<positions.length;k+=9){
        const cargoEnd=hi[0]-(id==='truck'?1.8:2.4);
        const surface=freight && slot==='carpaint' && Math.max(positions[k],positions[k+3],positions[k+6])<cargoEnd?'cargo':slot;
        const index=swatches.indexOf(surface);
        const vertex=firstVertex+k/3, normals=geometry.attributes.normal;
        const axes=[0,1,2].sort((a,b)=>Math.abs(normals.array[3*vertex+b])-Math.abs(normals.array[3*vertex+a]));
        const planar=axes[0]===0?[2,1]:axes[0]===1?[0,2]:[0,1];
        for(let p=k;p<k+9;p+=3){
            const [u,v]=planar.map(axis=>Math.max(0,Math.min(1,(positions[p+axis]-lo[axis])/(hi[axis]-lo[axis]))));
            uv.push(((index%4)*tile+1.5+u*13)/dimension,(Math.floor(index/4)*tile+1.5+(1-v)*13)/dimension);
        }
    }
    firstVertex+=positions.length/3;
}
const atlas=await sharp(data,{raw:{width:dimension,height:dimension,channels:3}}).png({palette:true}).toBuffer();
geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
const bytes=writeGlb(new Map([[id,[{slot:'zimage_'+id,geometry:mergeVertices(geometry)}]]]));
const jl=bytes.readUInt32LE(12),doc=JSON.parse(bytes.subarray(20,20+jl)),bin=bytes.subarray(28+jl);
doc.images=[{bufferView:doc.bufferViews.length,mimeType:'image/png'}];
doc.bufferViews.push({buffer:0,byteOffset:bin.length,byteLength:atlas.length});
doc.samplers=[{magFilter:9728,minFilter:9728,wrapS:33071,wrapT:33071}];
doc.textures=[{sampler:0,source:0}];
doc.materials[0].pbrMetallicRoughness={baseColorTexture:{index:0},metallicFactor:.05,roughnessFactor:.82};
const packed=Buffer.concat([bin,atlas,Buffer.alloc((4-atlas.length%4)%4)]);
doc.buffers[0].byteLength=packed.length;
const json=Buffer.from(JSON.stringify(doc));const padded=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
const header=Buffer.from(bytes.subarray(0,20)),chunk=Buffer.from(bytes.subarray(20+jl,28+jl));
header.writeUInt32LE(28+padded.length+packed.length,8);header.writeUInt32LE(padded.length,12);chunk.writeUInt32LE(packed.length);
const out='client/src/render/kit/vehicle-art';await fs.mkdir(out,{recursive:true});
const path=out+'/'+id+'.glb';await fs.writeFile(path+'.tmp',Buffer.concat([header,padded,chunk,packed]));await fs.rename(path+'.tmp',path);
