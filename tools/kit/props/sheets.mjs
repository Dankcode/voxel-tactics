import { usesNativeProp } from '../../../client/src/render/kit/NativeProps.js';
import { installedPropIds, cleanPublishedReferences } from './references.mjs';
import fs from 'node:fs/promises';
import sharp from 'sharp';
import { Box3, Vector3 } from 'three';
import { PIECES, buildAllPieces } from '../../../client/src/render/kit/KitPieces.js';
import { raster } from './pixel-view.mjs';

const work = 'output/prop-jobs', root = work+'/art';
const groups = new Set(['light','decor','cover','foliage','interior','vehicle','street-cover','railing','furniture','circulation','structure','connected-cover']);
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

