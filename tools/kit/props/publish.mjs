import { isReplacementProp } from './scope.mjs';
import { PIECES } from '../../../client/src/render/kit/KitPieces.js';
import { cleanPublishedReferences } from './references.mjs';
import fs from 'node:fs/promises';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { writeGlb } from '../write_glb.mjs';

const id = process.argv[2], work = 'output/prop-jobs/jobs/'+id;
if (!isReplacementProp(id, PIECES[id.split('#')[0]]?.meta.group)) throw Error('Outside the prop replacement inventory: '+id);
const status = await fs.readFile(work+'/candidate.json','utf8');
if (JSON.parse(status).accepted) {
    const file='client/public/assets/kit/tileset-art.glb';
    const pieces=new Map();
    let previous;
    try { previous=await fs.readFile(file); } catch(error) { if(error.code!=='ENOENT') throw error; }
    if(previous) {
        const gltf=await new GLTFLoader().parseAsync(previous.buffer.slice(previous.byteOffset,previous.byteOffset+previous.length),'');
        gltf.scene.updateMatrixWorld();
        for(const node of gltf.scene.children) {
            if (!isReplacementProp(node.name,PIECES[node.name.split('#')[0]]?.meta.group)) continue;
            const parts=[];
            node.traverse(o=>{ if(o.isMesh) parts.push({slot:o.material.name,geometry:o.geometry.clone().applyMatrix4(o.matrixWorld)}); });
            pieces.set(node.name,parts);
        }
    }
    const parts = JSON.parse(await fs.readFile(work+'/parts.json','utf8'));
    pieces.set(id,Object.entries(parts).map(([slot,coords])=>{
        const geometry=new BufferGeometry();
        geometry.setAttribute('position',new Float32BufferAttribute(coords,3));
        geometry.computeVertexNormals();
        const uv=[], normals=geometry.attributes.normal;
        for(let i=0;i<coords.length;i+=3){
            const n=i/3,x=Math.abs(normals.getX(n)),y=Math.abs(normals.getY(n)),z=Math.abs(normals.getZ(n));
            uv.push(x>z && x>y ? coords[i+2] : coords[i],y>x && y>z ? coords[i+2] : coords[i+1]);
        }
        geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
        return {slot,geometry:mergeVertices(geometry,1e-6)};
    }));
    const bytes=writeGlb(pieces);
    const checked=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
    if(checked.scene.children.length!==pieces.size || !checked.scene.getObjectByName(id)) throw Error('Invalid art bundle');
    await fs.writeFile(file+'.tmp',bytes);
    await fs.rename(file+'.tmp',file);
}
await fs.writeFile(work+'/review.tmp',status);
await fs.rename(work+'/review.tmp',work+'/review.json');
if (JSON.parse(status).accepted) {
    await fs.rm(work+'/redesign.pending',{force:true});
    await cleanPublishedReferences();
}
