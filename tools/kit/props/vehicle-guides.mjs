import fs from 'node:fs/promises';
import sharp from 'sharp';
import {Box3,Vector3} from 'three';
import {PIECES} from '../../../client/src/render/kit/KitPieces.js';
import {raster} from './pixel-view.mjs';

const descriptions = {
    car_sedan:'Faded petrol-blue American four-door sedan. Trunk, long hood, amber corner lamps, paired square headlights, brushed bumpers, silver hubcaps and black window pillars.',
    car_pickup:'Oxide-red short-cab utility pickup. Open ribbed black bed, separate tailgate, rear wheel arches, chrome bumper, steel wheels and small rectangular wing mirrors.',
    car:'Sage-green compact hatchback, short squared tail, rear hatch seam, modest black bumpers, practical steel wheels and distinct tail lamps.',
    abandoned_car:'Burned-out city sedan. Oxidized fenders, torn grille, collapsed windshield frame, empty dark cabin, buckled hood and flat tires. Asymmetric damage.',
    truck:'Municipal box truck, teal cab and cream cargo box. Distinct cab windshield, roll-up rear cargo door, twin latches, clearance lights, steps and two axles.',
    bus:'American city transit bus in desaturated teal and ivory, street-facing folding passenger doors, amber destination display, rectangular passenger glazing, roof HVAC and three axles.',
    semitrailer:'Short-haul red cab-over tractor with separate weathered ribbed aluminum freight trailer, clearly visible fifth-wheel gap, four axles and orange marker lights.',
    eighteen_wheeler:'Long-haul dark-blue five-axle tractor-trailer. High cab fairing, long ivory cargo box, tandem rear wheel sets, red-white reflector band, paired rear cargo doors.',
    metro_car:'Stainless-steel American rapid transit railcar, cobalt waist stripe, two bogies, wide paired sliding doors, cab-end destination sign and roof ventilation.',
    wreck:'A single low torn section of a burned car chassis, folded steel sill, bent crossmember and exposed rusted seams. This is a debris fragment, no entire car or tires.',
    wreck_cabin:'One detached collapsed car window frame and buckled roof panel with empty window opening, oxidized steel and torn rubber trim. Debris fragment only.'
};
const root='output/zimage-vehicles';await fs.mkdir(root,{recursive:true});
const manifest=[];
for(const [id,description] of Object.entries(descriptions)){
    const parts=PIECES[id].build(),box=new Box3(),faces=[];
    for(const {slot,geometry} of parts){
        geometry.computeBoundingBox();box.union(geometry.boundingBox);
        const pos=geometry.attributes.position,idx=geometry.index;
        for(let i=0;i<(idx?.count??pos.count);i+=3) faces.push([slot,...[0,1,2].flatMap(k=>{
            const v=idx?idx.getX(i+k):i+k;return [pos.getX(v),pos.getY(v),pos.getZ(v)].map(n=>+n.toFixed(5));
        })]);
    }
    const dir=root+'/'+id;await fs.mkdir(dir,{recursive:true});
    const published=await fs.access('client/src/render/kit/vehicle-art/'+id+'.glb').then(()=>true,()=>false);
    manifest.push({id,description,bounds:[box.min.toArray(),box.max.toArray()],budget:Math.min(600,faces.length),group:'vehicle'});
    if(published) continue;
    const dims=box.getSize(new Vector3()), panels=[];
    for(const [i,[yaw,tilt]] of [[.70,.24],[Math.PI/2,0],[-Math.PI/2,0],[0,0]].entries()){
        const span=Math.max(dims.x*Math.abs(Math.cos(yaw))+dims.z*Math.abs(Math.sin(yaw)),dims.y*Math.cos(tilt)+(dims.x*Math.abs(Math.sin(yaw))+dims.z*Math.abs(Math.cos(yaw)))*Math.sin(tilt));
        const png=await raster(parts,box,yaw,tilt,54/span);
        panels.push({input:await sharp(png).flatten({background:'white'}).resize(320,320,{kernel:'nearest'}).png().toBuffer(),left:(i%2)*320,top:Math.floor(i/2)*320});
    }
    await sharp({create:{width:640,height:640,channels:3,background:'white'}}).composite(panels).png().toFile(dir+'/guide.png');
    await fs.writeFile(dir+'/geometry.json',JSON.stringify(faces));
}
await fs.writeFile(root+'/vehicles.json',JSON.stringify(manifest,null,2));
