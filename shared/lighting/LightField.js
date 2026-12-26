import { CHUNK } from '../voxel/VoxelStore.js';
import { materialById } from '../voxel/Materials.js';
const DIRS=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const DECOR_HEIGHT={streetlight:3,streetlight_double:4,highway_gantry_light:4,sodium_mast:4,park_lamp:3,bollard_light:1,work_light:2,wall_sconce:0,pendant_lamp:0,floodlight:4,floor_lamp:1,nightstand:0,price_sign:3,motel_sign:4,wall_sign:1,canopy:0,lamp:1};
const DECOR_COLOR={streetlight:0xffd49b,streetlight_double:0xdceeff,highway_gantry_light:0xd6ecff,sodium_mast:0xffa84a,park_lamp:0xffcb78,bollard_light:0xffe2ad,work_light:0xfff5e0,wall_sconce:0xffcf88,pendant_lamp:0xffe6bd,floodlight:0xeaf4ff,floor_lamp:0xffc680,nightstand:0xffbe75,price_sign:0xfff2d8,motel_sign:0xff8f7a,wall_sign:0xffe8c2,canopy:0xfff3de,lamp:0xffd49b};
const chunk=(x,y,z)=>`${Math.floor(x/CHUNK)},${Math.floor(y/CHUNK)},${Math.floor(z/CHUNK)}`;

export class LightField {
 constructor(store,{timeOfDay='day',decor=[],fires=null}={}) {
  this.store=store;this.timeOfDay=timeOfDay;this.decor=decor;this.fires=fires;this.values=new Uint8Array(store.size);this.colors=new Uint32Array(store.size);this.sources=new Map();this.dirty=new Set();this.fireSignature='';
  this._cw=Math.ceil(store.width/CHUNK);this._cd=Math.ceil(store.depth/CHUNK);this._ch=Math.ceil(store.height/CHUNK);
  this._dirtyGrid=new Uint8Array(this._cw*this._cd*this._ch);
  this._stamp=new Int32Array(store.size);this._stampId=0;
  this._qx=new Int16Array(10000);this._qy=new Int16Array(10000);this._qz=new Int16Array(10000);this._qn=new Int8Array(10000);this._qr=new Int8Array(10000);
  this._emitters=[];
  this._skyAmbient=['night','night-ops','noir'].includes(this.timeOfDay)?2:['dawn','dusk'].includes(this.timeOfDay)?4:7;
  for(let z=0;z<store.height;z++)for(let y=0;y<store.depth;y++)for(let x=0;x<store.width;x++){const light=store.material(x,y,z).light;if(light)this.sources.set(`${x},${y},${z}`,light);this.dirty.add(chunk(x,y,z));}
  this.listener=(x,y,z,before,after)=>{const k=`${x},${y},${z}`,light=materialById(after).light;if(light)this.sources.set(k,light);else this.sources.delete(k);this.invalidate(x,y,z);};store.listeners.add(this.listener);this.flush();
 }
 invalidate(x,y,z){for(let h=0;h<this.store.height;h+=CHUNK)for(let dy=-8;dy<=8;dy+=8)for(let dx=-8;dx<=8;dx+=8)if(this.store.inBounds(Math.max(0,x+dx),Math.max(0,y+dy),h))this.dirty.add(chunk(Math.max(0,x+dx),Math.max(0,y+dy),h));}
 ambient(x,y,z) {
  for(let h=z+1;h<this.store.height;h++)if(this.store.isOpaque(x,y,h))return 0;
  return this._skyAmbient;
 }
 flush() {
  const signature=[...(this.fires?.keys()||[])].sort().join(';');
  if(signature!==this.fireSignature){for(const k of [...(this.fireSignature?this.fireSignature.split(';'):[]),...(this.fires?.keys()||[])])this.invalidate(...k.split(',').map(Number));this.fireSignature=signature;}
  if(!this.dirty.size)return [];
  const dirty=new Set(this.dirty);this.dirty.clear();const s=this.store,W=s.width,D=s.depth,H=s.height,WD=W*D,datum=s.datum||1,sky=this._skyAmbient;
  const cw=this._cw,cd=this._cd,dg=this._dirtyGrid;dg.fill(0);
  let minCx=cw,maxCx=-1,minCy=cd,maxCy=-1,minCz=this._ch,maxCz=-1;
  const dirtyList=[];
  const dirtyCols=new Set();
  for(const k of dirty){
   const [cx,cy,cz]=k.split(',').map(Number);
   if(cx<0||cy<0||cz<0||cx>=cw||cy>=cd||cz>=this._ch)continue;
   dg[(cz*cd+cy)*cw+cx]=1;dirtyList.push([cx,cy,cz,k]);dirtyCols.add(cy*cw+cx);
   if(cx<minCx)minCx=cx;if(cx>maxCx)maxCx=cx;if(cy<minCy)minCy=cy;if(cy>maxCy)maxCy=cy;if(cz<minCz)minCz=cz;if(cz>maxCz)maxCz=cz;
  }
  if(!dirtyList.length)return [];

  const prevSnapshots=dirtyList.map(([cx,cy,cz])=>{
   const x0=cx*CHUNK,y0=cy*CHUNK,z0=cz*CHUNK,x1=Math.min(W,x0+CHUNK),y1=Math.min(D,y0+CHUNK),z1=Math.min(H,z0+CHUNK);
   const n=(x1-x0)*(y1-y0)*(z1-z0),vals=new Uint8Array(n),cols=new Uint32Array(n);
   let p=0;for(let z=z0;z<z1;z++)for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const idx=(z*D+y)*W+x;vals[p]=this.values[idx];cols[p]=this.colors[idx];p++;}
   return vals.length?{vals,cols,x0,y0,z0,x1,y1,z1}:null;
  });

  const zMaxAll=Math.min(H-1,(maxCz+1)*CHUNK-1),zMinAll=minCz*CHUNK;
  for(const colKey of dirtyCols){
   const cy=Math.floor(colKey/cw),cx=colKey-cy*cw,x0=cx*CHUNK,y0=cy*CHUNK,x1=Math.min(W,x0+CHUNK),y1=Math.min(D,y0+CHUNK);
   for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
    let blocked=false;
    for(let h=H-1;h>zMaxAll;h--)if(s.isOpaque(x,y,h)){blocked=true;break;}
    for(let z=zMaxAll;z>=zMinAll;z--){
     if(dg[(Math.floor(z/CHUNK)*cd+cy)*cw+cx]){
      const idx=(z*D+y)*W+x;
      this.values[idx]=blocked?0:sky;
      this.colors[idx]=0x99bad6;
     }
     if(!blocked&&s.isOpaque(x,y,z))blocked=true;
    }
   }
  }
  const sources=[...this.sources].map(([k,n])=>[...k.split(',').map(Number),Math.min(15,7+n*2),s.material(...k.split(',').map(Number)).color]);
  for(const k of this.fires?.keys()||[])sources.push([...k.split(',').map(Number),15,0xff833e]);
  for(const d of this.decor)if(Object.hasOwn(DECOR_HEIGHT,d.kind)&&s.isSolid(Math.round(d.x),Math.round(d.y),d.z-1))sources.push([Math.round(d.x),Math.round(d.y),Math.min(H-1,d.z+DECOR_HEIGHT[d.kind]),13,DECOR_COLOR[d.kind]??0xffd49b]);
  else if(d.hang)sources.push([Math.max(0,Math.min(W-1,Math.round(d.x))),Math.max(0,Math.min(D-1,Math.round(d.y))),Math.max(0,Math.min(H-1,Math.floor(d.z-(d.drop||0)))),d.level??13,d.color??DECOR_COLOR[d.kind]??0xf4efdc]);
  this._emitters=sources.map(([sx,sy,sz,level,color])=>({x:sx+0.5,y:sy+0.5,z:sz+0.35,level,color,radius:Math.max(6.5,level*0.65)}));
  const bx0=minCx*CHUNK,bx1=(maxCx+1)*CHUNK-1,by0=minCy*CHUNK,by1=(maxCy+1)*CHUNK-1,bz0=minCz*CHUNK,bz1=(maxCz+1)*CHUNK-1;
  const stamp=this._stamp,qx=this._qx,qy=this._qy,qz=this._qz,qn=this._qn,qr=this._qr;
  for(const [sx,sy,sz,level,color] of sources) {
   if(sx+8<bx0||sx-8>bx1||sy+8<by0||sy-8>by1||sz+8<bz0||sz-8>bz1)continue;
   const cx0=Math.max(0,Math.floor((sx-8)/CHUNK)),cx1=Math.min(cw-1,Math.floor((sx+8)/CHUNK));
   const cy0=Math.max(0,Math.floor((sy-8)/CHUNK)),cy1=Math.min(cd-1,Math.floor((sy+8)/CHUNK));
   const cz0=Math.max(0,Math.floor((sz-8)/CHUNK)),cz1=Math.min(this._ch-1,Math.floor((sz+8)/CHUNK));
   let touchesDirty=false;
   for(let cz=cz0;cz<=cz1&&!touchesDirty;cz++)for(let cy=cy0;cy<=cy1&&!touchesDirty;cy++)for(let cx=cx0;cx<=cx1;cx++)if(dg[(cz*cd+cy)*cw+cx]){touchesDirty=true;break;}
   if(!touchesDirty)continue;
   if(++this._stampId>=0x7fffffff){stamp.fill(0);this._stampId=1;}
   const sid=this._stampId;
   let head=0,tail=0;
   qx[tail]=sx;qy[tail]=sy;qz[tail]=sz;qn[tail]=level;qr[tail]=0;tail++;
   while(head<tail){
    const x=qx[head],y=qy[head],z=qz[head],n=qn[head],r=qr[head];head++;
    if(x<0||y<0||z<0||x>=W||y>=D||z>=H||r>8||n<=0)continue;
    const index=z*WD+y*W+x;
    if(stamp[index]===sid)continue;stamp[index]=sid;
    const cIdx=(Math.floor(z/CHUNK)*cd+Math.floor(y/CHUNK))*cw+Math.floor(x/CHUNK);
    if(dg[cIdx]&&(n>this.values[index]||n===this.values[index]&&color<this.colors[index])){this.values[index]=n;this.colors[index]=color;}
    if(r>0&&s.isOpaque(x,y,z))continue;
    const nn=n-2,nr=r+1;
    if(nn>0&&nr<=8){
     for(let d=0;d<6;d++){
      qx[tail]=x+DIRS[d][0];qy[tail]=y+DIRS[d][1];qz[tail]=z+DIRS[d][2];qn[tail]=nn;qr[tail]=nr;tail++;
     }
    }
   }
  }

  for(let ci=0;ci<dirtyList.length;ci++){
   const snap=prevSnapshots[ci];if(!snap)continue;
   const {vals,cols,x0,y0,z0,x1,y1,z1}=snap;
   let p=0,changed=false;
   for(let z=z0;z<z1&&!changed;z++)for(let y=y0;y<y1&&!changed;y++)for(let x=x0;x<x1;x++){
    const idx=(z*D+y)*W+x;
    if(this.values[idx]!==vals[p]||this.colors[idx]!==cols[p]){changed=true;break;}
    p++;
   }
   if(changed)s.dirtyChunks.add(dirtyList[ci][3]);
  }
  return [...dirty];
 }
 at(x,y,z){this.flush();return this.store.inBounds(x,y,z)?this.values[this.store.index(x,y,z)]:0;}
 dark(x,y,z){return this.at(x,y,z+1)<4;}
 tint(x,y,z){this.flush();let color=0x99bad6;let n=this.store.inBounds(x,y,z)?this.values[this.store.index(x,y,z)]:0;for(const [dx,dy,dz]of DIRS)if(this.store.inBounds(x+dx,y+dy,z+dz)){const i=this.store.index(x+dx,y+dy,z+dz);if(this.values[i]>n){n=this.values[i];color=this.colors[i];}} const k=.52+n/20;const rgb=[color>>16&255,color>>8&255,color&255],max=Math.max(...rgb)||1;return rgb.map(c=>k*(.65+.35*c/max));}
 samplePoint(px,py,pz){
  this.flush();
  const s=this.store,sx=px-0.5,sy=py-0.5,sz=pz-0.5;
  const x0=Math.floor(sx),y0=Math.floor(sy),z0=Math.floor(sz);
  const fx=sx-x0,fy=sy-y0,fz=sz-z0;
  let wSum=0,nSum=0,rSum=0,gSum=0,bSum=0,maxVal=0;
  for(let dz=0;dz<=1;dz++)for(let dy=0;dy<=1;dy++)for(let dx=0;dx<=1;dx++){
   const ix=x0+dx,iy=y0+dy,iz=z0+dz;
   if(!s.inBounds(ix,iy,iz))continue;
   if(s.isOpaque(ix,iy,iz))continue;
   const wx=dx?fx:1-fx,wy=dy?fy:1-fy,wz=dz?fz:1-fz,w=wx*wy*wz;
   if(w<=1e-5)continue;
   const idx=s.index(ix,iy,iz),val=this.values[idx],col=this.colors[idx];
   if(val>maxVal)maxVal=val;
   wSum+=w;nSum+=val*w;
   rSum+=(col>>16&255)*w;gSum+=(col>>8&255)*w;bSum+=(col&255)*w;
  }
  let n=wSum>1e-5?nSum/wSum:this._skyAmbient;
  let r=wSum>1e-5?rSum/wSum:153,g=wSum>1e-5?gSum/wSum:186,b=wSum>1e-5?bSum/wSum:214;
  if(maxVal>this._skyAmbient-0.5){
   for(const e of this._emitters){
    const ddx=px-e.x,ddy=py-e.y,ddz=pz-e.z,dist=Math.hypot(ddx,ddy,ddz);
    if(dist>=e.radius)continue;
    let occluded=false;
    const steps=Math.min(5,Math.ceil(dist));
    for(let k=1;k<steps;k++){
     const t=k/steps;
     const mx=Math.floor(e.x+ddx*t),my=Math.floor(e.y+ddy*t),mz=Math.floor(e.z+ddz*t);
     if(s.inBounds(mx,my,mz)&&s.isOpaque(mx,my,mz)){occluded=true;break;}
    }
    if(occluded)continue;
    const t=1-dist/e.radius,contrib=e.level*t*t*(1.1-0.1*t);
    if(contrib>n){
     const blend=Math.min(1,(contrib-n)/Math.max(1,contrib)*1.25);
     r=r*(1-blend)+(e.color>>16&255)*blend;
     g=g*(1-blend)+(e.color>>8&255)*blend;
     b=b*(1-blend)+(e.color&255)*blend;
     n=contrib;
    }
   }
  }
  const k=.52+Math.min(15,n)/20,max=Math.max(r,g,b)||1;
  return [k*(.65+.35*r/max),k*(.65+.35*g/max),k*(.65+.35*b/max)];
 }
 dispose(){this.store.listeners.delete(this.listener);}
}
