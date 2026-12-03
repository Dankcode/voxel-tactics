import { usesNativeProp } from '../../../client/src/render/kit/NativeProps.js';
import { installedPropIds, cleanPublishedReferences } from './references.mjs';
import fs from 'node:fs/promises';
import sharp from 'sharp';
import { Box3, Vector3 } from 'three';
import { PIECES, buildAllPieces } from '../../../client/src/render/kit/KitPieces.js';
import { SLOTS } from '../../../client/src/render/kit/KitLibrary.js';

const work = 'output/prop-jobs', root = work+'/art';
const groups = new Set(['light','decor','cover','foliage','interior','vehicle','street-cover','railing','furniture','circulation','structure','connected-cover']);
const colors = { wood:0xba895a, crate:0xae815c, foliage:0x668459, leaves:0x739165, hedge:0x527756,
    hay:0xd5b66f, bark:0x896449, drystone:0x918c7d, sandbag:0xb3a181, upholstery:0x56848a,
    barrel:0x936646, linen:0xc5b6a1, carpaint:0x728b92, worktop:0xa5a09a, cloth:0xba6554, self:0x99978b };
const size = 64;
const palette = slot => colors[slot] ?? SLOTS[slot]?.color ?? 0x9a9890;

// Sample the kit’s own surface textures so timber, fabric and steel read differently at sprite scale.
const textures=new Map();
for (const tex of new Set(Object.values(SLOTS).map(slot=>slot.tex).filter(tex=>tex && tex!=='self'))) {
    const file='client/public/assets/textures/pbr/'+tex+'.jpg';
    try { await fs.access(file); } catch (error) { if(error.code==='ENOENT') continue; throw error; }
    const data=await sharp(file).resize(32,32).greyscale().raw().toBuffer();
    const mean=data.reduce((sum,value)=>sum+value,0)/data.length;
    textures.set(tex,{data,mean});
}

function raster(parts, box, yaw, tilt, scale) {
    const image = Buffer.alloc(size * size * 4);
    const projectedEdges=[];
    const depth = new Float32Array(size * size).fill(-Infinity);
    const center = box.getCenter(new Vector3());
    const c = Math.cos(yaw), s = Math.sin(yaw), u = Math.cos(tilt), v = Math.sin(tilt);
    for (const { slot, geometry } of parts) {
        const p = geometry.attributes.position, indices = geometry.index;
        const uv=geometry.attributes.uv;
        const texture=textures.get(SLOTS[slot]?.tex);
        const vertices = Array.from({length:p.count}, (_,i) => {
            const x=p.getX(i)-center.x, y=p.getY(i)-center.y, z=p.getZ(i)-center.z;
            const d=x*s+z*c;
            return [32+(x*c-z*s)*scale,32-(y*u-d*v)*scale,y*v+d*u,uv?.getX(i)??0,uv?.getY(i)??0];
        });
        for(let i=0;i<(indices?.count ?? p.count);i+=3) {
            const [a,b,d] = [0,1,2].map(k=>vertices[indices ? indices.getX(i+k) : i+k]);
            projectedEdges.push([a,b,d,palette(slot)]);
            const area=(b[0]-a[0])*(d[1]-a[1])-(b[1]-a[1])*(d[0]-a[0]);
            if(Math.abs(area)<1e-8) continue;
            const dzdx=((b[2]-a[2])*(d[1]-a[1])-(d[2]-a[2])*(b[1]-a[1]))/area*scale;
            const dzdy=((b[0]-a[0])*(d[2]-a[2])-(d[0]-a[0])*(b[2]-a[2]))/area*scale;
            const light=0.68+0.35*Math.max(0,(0.4*dzdx+0.6*dzdy+0.65)/Math.hypot(dzdx,dzdy,1));
            const color=palette(slot);
            for(let y=Math.max(0,Math.floor(Math.min(a[1],b[1],d[1]))); y<Math.min(64,Math.ceil(Math.max(a[1],b[1],d[1]))); y++)
                for(let x=Math.max(0,Math.floor(Math.min(a[0],b[0],d[0]))); x<Math.min(64,Math.ceil(Math.max(a[0],b[0],d[0]))); x++) {
                    const px=x+0.5-a[0], py=y+0.5-a[1];
                    const f=(px*(d[1]-a[1])-py*(d[0]-a[0]))/area;
                    const g=((b[0]-a[0])*py-(b[1]-a[1])*px)/area;
                    if(f<0 || g<0 || f+g>1.00001) continue;
                    const z=a[2]+f*(b[2]-a[2])+g*(d[2]-a[2]), j=y*64+x;
                    if(z<depth[j]) continue;
                    depth[j]=z;
                    let surface=1;
                    if(texture && uv){
                        const tx=Math.floor(32*(a[3]+f*(b[3]-a[3])+g*(d[3]-a[3]))) & 31;
                        const ty=Math.floor(32*(1-a[4]-f*(b[4]-a[4])-g*(d[4]-a[4]))) & 31;
                        surface=Math.max(.68,Math.min(1.25,1+(texture.data[ty*32+tx]-texture.mean)/160));
                    }
                    for(let k=0;k<3;k++) image[4*j+k]=Math.min(255,Math.round(((color>>(16-8*k))&255)*light*surface/8)*8);
                    image[4*j+3]=255;
                }
        }
    }

    if(!depth.some(Number.isFinite)) {
        for(const [a,b,d,color] of projectedEdges) for(const [p,q] of [[a,b],[b,d],[d,a]]) {
            const steps=Math.max(1,Math.ceil(Math.hypot(q[0]-p[0],q[1]-p[1])));
            for(let k=0;k<=steps;k++) {
                const x=Math.floor(p[0]+(q[0]-p[0])*k/steps), y=Math.floor(p[1]+(q[1]-p[1])*k/steps);
                if(x<0||x>=size||y<0||y>=size) continue;
                const offset=(y*size+x)*4;
                image[offset]=color>>16; image[offset+1]=(color>>8)&255; image[offset+2]=color&255; image[offset+3]=255;
            }
        }
    }
    return sharp(image,{raw:{width:size,height:size,channels:4}}).png().toBuffer();
}

const authored = new Set(['sandbags','utility_cabinet','workbench','parts_bin','packing_table']);
await fs.mkdir(root+'/turnarounds-640',{recursive:true});
await fs.mkdir(root+'/concepts',{recursive:true});
await fs.mkdir(work+'/inputs',{recursive:true});
await fs.mkdir(work+'/geometry',{recursive:true});
const installed=await installedPropIds();
const jobs=[];
for(const [id,parts] of buildAllPieces()) {
    const meta=PIECES[id.split('#')[0]].meta;
    if(usesNativeProp(id,meta.group) || (!groups.has(meta.group) && id!=='stair_rail')) continue;
    const box=new Box3();
    const faces=[];
    for(const {slot,geometry} of parts) {
        geometry.computeBoundingBox(); box.union(geometry.boundingBox);
        const p=geometry.attributes.position, idx=geometry.index;
        for(let i=0;i<(idx?.count??p.count);i+=3) faces.push([slot,...[0,1,2].flatMap(k=>{
            const n=idx?idx.getX(i+k):i+k;
            return [p.getX(n),p.getY(n),p.getZ(n)].map(v=>+v.toFixed(5));
        })]);
    }
    const sheet='concepts/'+id+'.png';
    const yaw=meta.group==='vehicle' || id==='shelf' ? Math.PI/2 : 0;
    if (!installed.has(id)) {
        const dims=box.getSize(new Vector3());
        const scale=58/Math.max(dims.x,dims.y,dims.z);
        const views=await Promise.all([0,Math.PI,Math.PI/2].map(angle=>raster(parts,box,yaw+angle,0,scale)));
        const hasAuthoredSheet=authored.has(id) && await fs.access(root+'/'+sheet).then(()=>true,()=>false);
        if (!hasAuthoredSheet) await sharp({create:{width:192,height:64,channels:4,background:'#00000000'}})
            .composite(views.map((input,i)=>({input,left:i*64,top:0}))).png().toFile(root+'/'+sheet);

        await sharp(root+'/'+sheet).resize(576,192,{kernel:'nearest'})
            .extend({left:32,right:32,top:16,bottom:16,background:'#00000000'})
            .png().toFile(root+'/turnarounds-640/'+id+'.png');
        const angle=0.36, tilt=0.19;
        const w=dims.x*Math.abs(Math.cos(yaw+angle))+dims.z*Math.abs(Math.sin(yaw+angle));
        const h=dims.y*Math.cos(tilt)+(dims.x*Math.abs(Math.sin(yaw+angle))+dims.z*Math.abs(Math.cos(yaw+angle)))*Math.sin(tilt);
        const input=hasAuthoredSheet
            ? await sharp(root+'/'+sheet).extract({left:0,top:0,width:64,height:64}).png().toBuffer()
            : await raster(parts,box,yaw+angle,tilt,56/Math.max(w,h));
        await sharp(input).flatten({background:'#ffffff'}).resize(640,640,{kernel:'nearest'}).png().toFile(work+'/inputs/'+id+'.png');
    }
    await fs.writeFile(work+'/geometry/'+id+'.json',JSON.stringify(faces));
    jobs.push({id,group:meta.group,sheet,frontAxis:yaw?'+X':'+Z',bounds:[box.min.toArray(),box.max.toArray()],slots:[...new Set(parts.map(p=>p.slot))],triangles:faces.length,budget:Math.min(600,faces.length)});
}
const first=['tv','office_chair','desk_mid','streetlight','climb_pipe','ladder'];
const order=id=>first.includes(id)?first.indexOf(id):first.length;
jobs.sort((a,b)=>order(a.id)-order(b.id));
await fs.writeFile('art/props/queue.json',JSON.stringify(jobs,null,1)+'\n');
await cleanPublishedReferences();

