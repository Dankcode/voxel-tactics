import * as THREE from 'three';
import { box, merge, profileX } from './Geo.js';

function shell(sections) {
    const positions=[], indices=[];
    for (const [x,b,t,w] of sections) {
        const bevel=Math.min(.09,(t-b)/4);
        for (const [y,z] of [[b,-w+.09],[b,w-.09],[b+bevel,w],[t-bevel,w],[t,w-.09],[t,-w+.09],[t-bevel,-w],[b+bevel,-w]]) positions.push(x,y,z);
    }
    for (let i=0;i<sections.length-1;i++) for (let n=0;n<8;n++) {
        const a=i*8+n,b=i*8+(n+1)%8;
        indices.push(a,a+8,b,b,a+8,b+8);
    }
    const end=8*(sections.length-1);
    for(let i=1;i<7;i++) indices.push(0,i,i+1,end,end+i+1,end+i);
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(positions.length/3*2),2));
    g.setIndex(indices);
    const flat=g.toNonIndexed(); flat.computeVertexNormals(); return flat;
}

export function wheelset(axles,radius,dual=false,track=.87) {
    const tyres=[],hubs=[];
    for(const [i,x] of axles.entries()) for(const side of [-1,1]){
        const segments=dual?6:8;
        tyres.push(new THREE.CylinderGeometry(radius,radius,.18,segments,1,true).rotateX(Math.PI/2).translate(x,radius,side*track));
        tyres.push(new THREE.CircleGeometry(radius,segments).rotateY(side<0?Math.PI:0).translate(x,radius,side*(track+.09)));
        if(dual && i<axles.length-1) tyres.push(new THREE.CylinderGeometry(radius,radius,.14,6,1,true).rotateX(Math.PI/2).translate(x,radius,side*(track-.18)));
        hubs.push(new THREE.CircleGeometry(radius*.53,segments).rotateY(side<0?Math.PI:0).translate(x,radius,side*(track+.095)));
    }
    return [{slot:'tyre',geometry:merge(tyres)},{slot:'chrome',geometry:merge(hubs)}];
}

export function roadVehicle(type,spec) {
    const half=spec.length/2,front=half-.06,rear=-front;
    const bus=type==='bus',rail=type==='metro_car';
    const trailer=type==='semitrailer'||type==='eighteen_wheeler';
    const body=[],glass=[],trim=[],paint=[],lights=[],tails=[];
    let axles;
    if(bus||rail){
        body.push(shell([[rear,.49,1.79,.83],[rear+.28,.35,1.95,.94],[front-.36,.35,1.95,.94],[front,.49,1.79,.83]]));
        const windows=rail?8:6, spacing=(spec.length-.95)/windows;
        for(let i=0;i<windows;i++){
            const x=rear+.42+(i+.5)*spacing;
            glass.push(box(spacing-.09,.56,1.893,x,1.17));
        }
        glass.push(box(.035,.60,1.44,front+.005,1.06));
        for(const side of [-1,1]) paint.push(new THREE.PlaneGeometry(spec.length-.68,.14).rotateY(side<0?Math.PI:0).translate(0,1.01,side*.948));
        trim.push(box(1.32,.14,.85,-1.55,1.95),box(1.12,.14,.85,1.42,1.95));
        const doors=rail ? [rear+2.35,front-2.35] : [front-.96];
        for(const door of doors) for(const z of (rail?[-.96,.96]:[.96])) {
            for(const dx of [-.19,.19]) glass.push(box(.31,.96,.024,door+dx,.56,z));
        }
        if(bus) trim.push(box(.046,.18,1.15,front+.02,1.62));
        axles=rail?[rear+1,rear+1.85,front-1.85,front-1]:[rear+.9,rear+1.83,front-1.15];
    }else{
        const nose=front-.04, cabRear=front-(trailer?2.18:1.73),tail=cabRear-(trailer?.40:.09);
        body.push(shell([[cabRear,.53,1.34,.86],[nose-.30,.48,1.35,.94],[nose,.58,1.20,.86]]));
        glass.push(shell([[cabRear+.09,1.3,1.89,.79],[nose-.58,1.3,1.93,.84],[nose-.21,1.3,1.45,.79]]));
        body.push(box(nose-.51-cabRear,.07,1.61,(nose-.51+cabRear)/2,1.90));
        const cargoLength=tail-rear, midpoint=(tail+rear)/2;
        body.push(box(cargoLength,1.22,1.85,midpoint,.83));
        paint.push(box(cargoLength,.10,1.87,midpoint,.93));
        trim.push(box(spec.length-.38,.22,.84,0,.49),box(.032,.94,.045,rear-.018,.93,.24),box(.032,.94,.045,rear-.018,.93,-.24));
        for(const s of [-1,1]) trim.push(box(.20,.16,.09,nose-.47,1.51,s*.95));
        trim.push(box(.05,.24,.84,nose+.018,.86),box(.11,.13,1.79,nose,.5));
        axles=spec.axles===2?[rear+1,front-.75]:spec.axles===4?[rear+.8,rear+1.64,cabRear-.15,front-.68]:[rear+.8,rear+1.57,cabRear-.81,cabRear-.04,front-.63];
    }
    for(const side of [-1,1]){
        lights.push(box(.055,.14,.23,front,.79,side*.68));
        tails.push(box(.045,.13,.18,rear-.015,.77,side*.72));
    }
    return [{slot:'carpaint',geometry:merge(body)},{slot:'glass_dark',geometry:merge(glass)},
        {slot:rail?'sign_blue':bus?'accent':'steel_yellow',geometry:merge(paint)},{slot:'frame',geometry:merge(trim)},
        ...wheelset(axles,rail?.28:.37,type==='eighteen_wheeler'),{slot:'lamp',geometry:merge(lights)},{slot:'tail',geometry:merge(tails)}];
}

export function abandonedCar() {
    const body=shell([[-1.94,.23,.58,.70],[-1.63,.19,.76,.85],[.69,.22,.74,.85],[1.51,.29,.55,.76],[1.79,.35,.49,.62]]);
    const rocker=box(2.7,.095,1.63,-.18,.24);
    const roof=shell([[-1.13,1,1.07,.63],[-.85,1.16,1.23,.70],[.38,.98,1.05,.66]]);
    const pillars=[-1,1].flatMap(s=>[box(.085,.48,.075).rotateZ(-.52).translate(-1.27,.72,s*.66),
        box(.075,.33,.08).rotateZ(.69).translate(.57,.72,s*.65)]);
    const hood=profileX([[.67,.75],[1.06,.84],[1.40,.61],[1.76,.51],[1.62,.49],[.66,.69]],1.36);
    return [{slot:'wreck',geometry:merge([body,...pillars])},{slot:'oxidized_metal',geometry:merge([roof,hood])},{slot:'iron',geometry:merge([rocker,box(.10,.10,1.23).rotateY(.10).translate(1.76,.35,0)])},
        {slot:'self_dark',geometry:merge([box(.28,.23,1.12,-.49,.73),box(.21,.16,.47,.10,.74,.31)])},
        ...wheelset([-1.24,1.14],.26)];
}

export function wreckFragment() {
    return [
        {slot:'oxidized_metal',geometry:merge([profileX([[-.46,.12],[-.34,.36],[-.09,.41],[.12,.26],[.44,.23],[.39,.13],[-.19,.27]],.72),
            box(.78,.07,.08,0,.075,.32),box(.78,.07,.08,0,.075,-.32)])},
        {slot:'frame',geometry:merge([box(.08,.085,.76,-.22,.065),box(.08,.085,.76,.23,.065)])}
    ];
}
