import fs from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export async function installedPropIds() {
    let bytes;
    try {
        bytes=await fs.readFile('client/public/assets/kit/tileset-art.glb');
    } catch (error) {
        if (error.code==='ENOENT') return new Set();
        throw error;
    }
    const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
    return new Set(scene.children.filter(node=>node.getObjectByProperty('isMesh',true)).map(node=>node.name));
}

export async function cleanPublishedReferences() {
    const installed=await installedPropIds();
    const root='output/prop-jobs/art';
    await fs.mkdir(root,{recursive:true});
    const inventory=JSON.parse(await fs.readFile('art/props/queue.json','utf8'));
    for (const {id} of inventory) {
        try {
            await fs.access('output/prop-jobs/jobs/'+id+'/redesign.pending');
            installed.delete(id);
        } catch (error) { if (error.code!=='ENOENT') throw error; }
    }
    const jobs=inventory.filter(j=>!installed.has(j.id));
    let removed=0;
    for (const {id} of inventory) {
        if (!installed.has(id) || !/^[a-z0-9_#-]+$/i.test(id)) continue;
        const paths=[root+'/concepts/'+id+'.png',root+'/turnarounds-640/'+id+'.png','output/prop-jobs/inputs/'+id+'.png'];
        if (id==='tv') paths.push('output/prop-jobs/tv-design-source.png');
        if (id==='sandbags') paths.push('output/sandbag-redesign/front-side-back.png','output/sandbag-redesign/output/prop-jobs/inputs/sandbags.png');
        for (const path of paths) {
            try { await fs.unlink(path); removed++; }
            catch (error) { if (error.code!=='ENOENT') throw error; }
        }
    }
    const sections=Object.entries(Object.groupBy(jobs,j=>j.group)).map(([group,items])=>
        '<section><h2>'+group.replaceAll('-',' ')+'</h2><div>'+items.map(j=>
            '<figure><img loading="lazy" width="192" height="64" src="'+encodeURI(j.sheet.replace('concepts/','turnarounds-640/')).replaceAll('#','%23')+'" alt="'+j.id+' front, back and side"><figcaption>'+j.id.replaceAll('_',' ')+'</figcaption></figure>'
        ).join('')+'</div></section>').join('');
    const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Prop turnarounds</title><style>body{font:16px system-ui;color:#233134;background:#eeeae0;margin:4vw}h1{font-size:2rem}h2,figcaption{text-transform:capitalize}section div{display:grid;grid-template-columns:repeat(auto-fit,minmax(196px,1fr));gap:12px}figure{margin:0;padding:12px 0;background:#e0ddd2;text-align:center}img{width:96%;height:auto;image-rendering:pixelated}figcaption{margin-top:8px}</style><h1>Prop turnarounds</h1><p>'+jobs.length+' kit pieces · Front / back / side · 64 × 64 pixels per view</p>'+sections+'</html>';
    const tmp=root+'/index.'+randomUUID()+'.tmp';
    await fs.writeFile(tmp,html);
    await fs.rename(tmp,root+'/index.html');
    return {installed:inventory.length-jobs.length,remaining:jobs.length,removed};
}
