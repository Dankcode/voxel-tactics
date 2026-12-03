// Project the desktop sheet onto the budgeted surface and pack its 128px atlas into the GLB.
import fs from 'node:fs/promises';
import sharp from 'sharp';
import {BufferGeometry,Float32BufferAttribute,Vector3} from 'three';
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
const tiles=[], masks=[];
for(let i=0;i<4;i++){
    const data=await sharp(dir+'/sheet.png').extract({left:(i%2)*320,top:Math.floor(i/2)*320,width:320,height:320})
        .resize(64,64).removeAlpha().toColourspace('srgb').raw().toBuffer();
    const seen=new Uint8Array(4096), queue=[];
    let minX=64,minY=64,maxX=0,maxY=0;
    for(let j=0;j<4096;j++){
        if(Math.min(data[j*3],data[j*3+1],data[j*3+2])>213)continue;
        const x=j%64,y=j>>6;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
        queue.push(j);seen[j]=1;
    }
    if(queue.length<16 || maxX-minX<3 || maxY-minY<3) throw Error('Empty vehicle elevation '+i);
    // Extend the nearest painted edge into the unused white gutter so silhouettes do not acquire white seams.
    for(let h=0;h<queue.length;h++){
        const j=queue[h],x=j%64,y=j>>6;
        for(const n of [x?j-1:-1,x<63?j+1:-1,y?j-64:-1,y<63?j+64:-1]){
            if(n<0||seen[n])continue;
            data.copy(data,n*3,j*3,j*3+3);seen[n]=1;queue.push(n);
        }
    }
    masks.push([minX,minY,maxX,maxY]);
    tiles.push({input:await sharp(data,{raw:{width:64,height:64,channels:3}}).png().toBuffer(),left:(i%2)*64,top:(i>>1)*64});
}
const atlas=await sharp({create:{width:128,height:128,channels:3,background:'white'}}).composite(tiles).png({palette:true,colours:128}).toBuffer();
const angles=[[.70,.24],[Math.PI/2,0],[-Math.PI/2,0],[0,0]];
function project(i,x,y,z){
    const [a,b]=angles[i],d=x*Math.sin(a)+z*Math.cos(a);
    return [x*Math.cos(a)-z*Math.sin(a),d*Math.sin(b)-y*Math.cos(b)];
}
const ranges=angles.map((_,i)=>{
    const range=[Infinity,Infinity,-Infinity,-Infinity];
    for(let p=0;p<coords.length;p+=3){
        const [u,v]=project(i,coords[p],coords[p+1],coords[p+2]);range[0]=Math.min(range[0],u);range[1]=Math.min(range[1],v);range[2]=Math.max(range[2],u);range[3]=Math.max(range[3],v);
    }
    return range;
});
const normals=geometry.attributes.normal, uv=[];
for(let k=0;k<coords.length;k+=9){
    const n=new Vector3().fromBufferAttribute(normals,k/3);
    const ax=Math.abs(n.x),ay=Math.abs(n.y),az=Math.abs(n.z);
    const i=ay>Math.max(ax,az)?0:ax>az?(n.x>0?1:2):3;
    const [x0,y0,x1,y1]=ranges[i],[l,t,r,b]=masks[i];
    for(let p=k;p<k+9;p+=3){
        const [x,y]=project(i,coords[p],coords[p+1],coords[p+2]);
        uv.push(((i%2)*64+l+.5+(r-l)*(x-x0)/Math.max(x1-x0,.00001))/128,
            ((i>>1)*64+t+.5+(b-t)*(y-y0)/Math.max(y1-y0,.00001))/128);
    }
}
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
