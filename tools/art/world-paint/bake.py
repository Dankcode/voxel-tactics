import json,sys,numpy as np,cv2
from numba import njit
from scipy import ndimage as ndi
ROOT,PAINTED,OUT=sys.argv[1:4]; EVEN='--even' in sys.argv
D=32.0; PAD=2; W=2048
parts=json.load(open(ROOT+'/parts.json')); cams=json.load(open(ROOT+'/cameras.json')); GW,GH=1372,764
SH=[('1 outside','Sheet 1 outside painted.jpg'),('2 ground floor','Sheet 2 ground floor painted.jpg'),('3 upper floor','Sheet 3 upper floor painted.jpg')]; V=['SE','SW','NE','NW']
lin=lambda u:((u/255.)**2.2).astype(np.float32)
imgs={}
for n,p in SH:
    im=cv2.imread(f'{PAINTED}/{p}')[:,:,:3][:,:,::-1]
    imgs[n]=lin(cv2.resize(im,(2752,1536),interpolation=cv2.INTER_LANCZOS4 if im.shape[1]<2752 else cv2.INTER_AREA))
views=[]
for si,(n,_) in enumerate(SH):
    for q,v in enumerate(V):
        z=np.load(f'{ROOT}/{n} {v}.npz'); dist=z['dist']; nor=z['normal'].astype(np.float32)/127.5-1; c=cams[f'{n} {v}']
        y,x=(q//2)*772,(q%2)*1380; im=imgs[n][y:y+GH,x:x+GW]
        jump=np.zeros((GH,GW),bool)
        for ax in (0,1):
            a=abs(2*dist-np.roll(dist,1,ax)-np.roll(dist,-1,ax))>.05; g=np.linalg.norm(nor-np.roll(nor,1,ax),axis=2)>.35; jump|=a|g
        far=ndi.distance_transform_edt(~jump).astype(np.float32)
        M=np.array(c['world']).reshape(4,4).T; P=np.array(c['projection']).reshape(4,4).T
        views.append(dict(sheet=si,name=v,dist=dist,edge=far,img=im.copy(),view=np.linalg.inv(M),P=P,eye=M[:3,3]))
def project(vw,p):
    q=np.c_[p,np.ones(len(p))]@vw['view'].T; h=q@vw['P'].T; return (h[:,0]/h[:,3]*.5+.5)*GW-.5,(.5-h[:,1]/h[:,3]*.5)*GH-.5,-q[:,2]
def seen(vw,p,n,tol=.05):
    u,v,z=project(vw,p); ok=(u>2)&(v>2)&(u<GW-3)&(v<GH-3); d=np.full(len(p),9e9,np.float32); e=np.zeros(len(p),np.float32); m=cv2.INTER_NEAREST
    U,Vv=u[ok].astype(np.float32),v[ok].astype(np.float32); d[ok]=vw['dist'][np.rint(Vv).astype(int),np.rint(U).astype(int)]; e[ok]=vw['edge'][np.rint(Vv).astype(int),np.rint(U).astype(int)]
    to=vw['eye']-p; L=np.linalg.norm(to,axis=1); cos=np.einsum('ij,ij->i',to,n)/L; px=GW*vw['P'][0,0]/2/L
    return u,v,ok&(cos>.12)&(abs(d-z)<tol+.05/np.maximum(cos,.2)*.6),cos,px,e
def pick(vw,u,v):
    x0=np.floor(u).astype(int); y0=np.floor(v).astype(int); a=(u-x0)[:,None]; b=(v-y0)[:,None]; I=vw['img']
    return (I[y0,x0]*(1-a)+I[y0,x0+1]*a)*(1-b)+(I[y0+1,x0]*(1-a)+I[y0+1,x0+1]*a)*b
# match the paler sheets to sheet 1 on ground they all show
gx,gy=np.meshgrid(np.arange(1,35.5,.12),np.arange(2,26,.12)); g=np.c_[gx.ravel(),np.full(gx.size,1.12),gy.ravel()]; up=np.tile([0,1,0.],(len(g),1))
def ground(si):
    s=np.zeros((len(g),3));w=np.zeros(len(g))
    for vw in views:
        if vw['sheet']!=si: continue
        u,v,ok,c,px,e=seen(vw,g,up); ok&=e>4; s[ok]+=pick(vw,u[ok],v[ok]); w[ok]+=1
    return s/np.maximum(w,1)[:,None],w>0
a,ma=ground(0)
for si in (1,2):
    b,mb=ground(si); m=ma&mb; A,B=np.log(a[m]+.01),np.log(b[m]+.01); X=np.c_[B,np.ones(m.sum())]
    k=np.array([np.clip(A[:,i].std()/B[:,i].std(),.8,1.5) for i in range(3)]) if si==1 else np.ones(3); k[:]=k.mean(); o=A.mean(0)-B.mean(0)*k; print(SH[si][0],'match',m.sum(),k.round(2),o.round(2))
    if si==1 and not EVEN:
        for vw in views:
            if vw['sheet']==si:
                im=vw['img']; y=(im@np.array([.21,.72,.07],np.float32))[...,None]; im=y+(im-y)*1.45; yy=np.clip(y,1e-4,None); vw['img']=np.clip(im/yy*(.2*(yy/.2)**1.22)*.74,0,1).astype(np.float32)
@njit
def raster(tri,ab,dep,out,win,H,Wd):
    for t in range(len(tri)):
        x0,y0,x1,y1,x2,y2=ab[t,0,0],ab[t,0,1],ab[t,1,0],ab[t,1,1],ab[t,2,0],ab[t,2,1]
        d=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0)
        if abs(d)<1e-9: continue
        for y in range(max(0,int(min(y0,y1,y2)-1)),min(H,int(max(y0,y1,y2)+2))):
            for x in range(max(0,int(min(x0,x1,x2)-1)),min(Wd,int(max(x0,x1,x2)+2))):
                px,py=x+.5,y+.5; a=((px-x0)*(y2-y0)-(x2-x0)*(py-y0))/d; b=((x1-x0)*(py-y0)-(px-x0)*(y1-y0))/d; s=.75
                e=s*(abs(y2-y0)+abs(x2-x0))/abs(d); f=s*(abs(y1-y0)+abs(x1-x0))/abs(d)
                if a<-e or b<-f or a+b>1+e+f: continue
                a=min(1,max(0,a)); b=min(1-a,max(0,b)); z=dep[t,0]*(1-a-b)+dep[t,1]*a+dep[t,2]*b
                if z>out[y,x]: out[y,x]=z; win[y,x]=t
AX={0:(2,1,0,1),1:(2,1,0,-1),2:(0,2,1,1),3:(0,2,1,-1),4:(0,1,2,1),5:(0,1,2,-1)}
charts=[]
for pi,p in enumerate(parts):
    if p['broken'] or not p['side']: continue
    T=np.array(p['pos']).reshape(-1,3,3); S=np.array(p['side']); K=np.array(p['torn'])==0
    for s in range(6):
        t=T[(S==s)&K]
        if not len(t): continue
        i,j,k,sg=AX[s]; ab=t[:,:,[i,j]]; lo=ab.min((0,1)); hi=ab.max((0,1)); f=1.0
        w,h=[max(2,int(np.ceil(v*D*f))) for v in hi-lo]; z=np.full((h,w),-1e9); win=np.full((h,w),-1)
        raster(np.arange(len(t)),(ab-lo)*D*f,t[:,:,k]*sg,z,win,h,w); N=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); N/=np.linalg.norm(N,axis=1)[:,None]+1e-12; N*=np.sign(N[:,k]*sg+1e-12)[:,None]
        charts.append(dict(p=pi,s=s,lo=lo,w=w,h=h,f=f,z=z*sg,win=win,N=N))
print('charts',len(charts),'texels',sum(c['w']*c['h'] for c in charts)/1e6)
house=np.array([12,4,24,12.]); base=1.0
pos=[];nor=[];ref=[]
for ci,c in enumerate(charts):
    yy,xx=np.nonzero(c['win']>=0); i,j,k,_=AX[c['s']]; p=np.zeros((len(yy),3)); p[:,i]=c['lo'][0]+(xx+.5)/(D*c['f']); p[:,j]=c['lo'][1]+(yy+.5)/(D*c['f']); p[:,k]=c['z'][yy,xx]; pos.append(p); nor.append(c['N'][c['win'][yy,xx]]); ref.append(np.c_[np.full(len(yy),ci),yy,xx])
pos,nor,ref=map(np.concatenate,(pos,nor,ref)); print('points',len(pos))
hedge=np.array([parts[charts[c]['p']]['model']=='hedge' or 'hedge' in parts[charts[c]['p']]['model'] for c in ref[:,0]])
kindof=np.array([parts[charts[c]['p']]['model'] for c in ref[:,0]]); print(sorted(set(kindof)))
col=np.zeros((len(pos),3)); wt=np.zeros(len(pos)); best=np.zeros(len(pos),np.float32)
inhouse=(pos[:,0]>12-.05)&(pos[:,0]<24.05)&(pos[:,2]>4-.05)&(pos[:,2]<12.05)&(pos[:,1]>base+.1)&(pos[:,1]<base+3.45)
inner=(pos[:,0]>12.12)&(pos[:,0]<23.88)&(pos[:,2]>4.12)&(pos[:,2]<11.88)&(pos[:,1]>base+.1)&(pos[:,1]<base+3.4)
FOOT=[(12,4,24,12,'b2'),(1,6,9,14,'b1'),(27,6,35,14,'b3')]
def zone(p,m=.1):
    z=np.zeros(len(p),int)
    for x0,y0,x1,y1,b in FOOT:
        i=(p[:,0]>x0+m)&(p[:,0]<x1-m)&(p[:,2]>y0+m)&(p[:,2]<y1-m)&(p[:,1]>base+.1); z[i&(p[:,1]<base+3.38)]=2
        if b=='b2': z[i&(p[:,1]>=base+3.38)&(p[:,1]<base+6.6)]=3
    z[(z==0)&(p[:,0]>12.9)&(p[:,0]<23.1)&(p[:,2]>12.02)&(p[:,2]<14.1)&(p[:,1]>base+.1)&(p[:,1]<base+2.2)]=1
    return z
zn=zone(pos+nor*.12); low=(zn==1)&(nor[:,1]>.9)
cars=np.isin(kindof,['abandoned_car','car_sedan'])
carcol={}
pri=[1,.004,.12]
for vw in views:
    u,v,ok,c,px,e=seen(vw,pos,nor); w=np.where(ok,(np.maximum(c,0)**1.5*px/40)**3,0.)*pri[vw['sheet']]*np.clip((e-1.4)/3,0,1)**2*(e>1.4)+np.where(ok,1e-9*(e+.1)*pri[vw['sheet']],0.)
    if vw['sheet']==1 and vw['name']=='SE' and not EVEN: w[inner]=0
    if vw['sheet']>0: w[hedge]*=1e-6
    if vw['sheet']==1: w[cars]=0; w[(zn==0)|((zn==1)&~low)|(zn==3)]=0
    if vw['sheet']==1: w[(zn==2)|low]/=pri[1]
    if vw['sheet']==0: w[(zn>=2)|low]=0
    if vw['sheet']==2: w[(zn==2)|low]=0; w[zn==3]/=pri[2]
    m=w>0; got=pick(vw,u[m],v[m])
    if vw['sheet']==0 and not EVEN:
        for k in ('abandoned_car','car_sedan'):
            q=(kindof[m]==k); good=got[q][e[m][q]>2]
            if len(good)>50:
                md=np.median(good[good.sum(1)>np.quantile(good.sum(1),.4)],axis=0)
                if vw['name'] in('SE','SW'): carcol.setdefault(k,md)
                else: got[q]=np.clip(got[q]*np.clip(carcol[k]/md,.3,4),0,1)
    col[m]+=got*w[m,None]; wt[m]+=w[m]; best=np.maximum(best,np.where(m,w,0))
weak=wt<1e-6; has=wt>1e-12; col[has]/=wt[has,None]; 
cs=ref[:,0]; n=len(charts); strong=np.bincount(cs,has&~weak,n)/np.maximum(np.bincount(cs,minlength=n),1); has&=~(weak&(strong[cs]>.04)); print('painted share of surface',round(has.mean(),3))
def tone(sel,want):
    for c in np.unique(cs[sel]):
        q=sel&(cs==c)&has
        if q.sum()<30: continue
        md=np.median(col[q],axis=0); hue=lambda v:v[0]/v[1]
        if abs(hue(md)-hue(want))>.12: col[q]=np.clip(col[q]*(want/md),0,1); print('retoned',parts[charts[c]['p']]['key'][:40],md.round(2),'->',want.round(2))
wall=np.array([parts[charts[c]['p']]['kind']=='wall' and parts[charts[c]['p']]['level']==0 and parts[charts[c]['p']]['building']=='b2' for c in cs]); side=np.array([charts[c]['s'] for c in cs])
probe=pos+nor*.25; room=wall&(side!=2)&(side!=3)&(probe[:,0]>12.1)&(probe[:,0]<23.9)&(probe[:,2]>4.1)&(probe[:,2]<11.9); live=room&(probe[:,0]<19); kit=room&(probe[:,0]>19)
def common(sel,mint):
    q=sel&has; h=col[q][:,0]/col[q][:,1]; return np.median(col[q][(h<.93)==mint],axis=0)
if not EVEN: tone(live,common(live,False)); tone(kit,common(kit,True))
info=[{'cols':[],'n':0} for _ in parts]
np.savez(ROOT+'/points.npz',pos=pos.astype(np.float32),nor=nor.astype(np.float32),col=col.astype(np.float32),has=has,ref=ref,best=best)
st=np.r_[0,np.nonzero(np.diff(ref[:,0]))[0]+1,len(ref)]
kinds={}
def room(c):
    a,b=c['r'] if 'r' in c else (0,0); m=np.median(pos[a:b],axis=0); z=np.bincount(zn[a:b]).argmax(); z=0 if z==1 and c['s'] not in(2,3) else z; return (z,m[0]<19 if z in(2,3) and 12<m[0]<24 else 0,c['s']//2==1)
clean=lambda c,b:np.median(c[b>=np.quantile(b,.5)],axis=0) if len(c) else None
for a0,b0 in zip(st[:-1],st[1:]):
    c=charts[ref[a0,0]]; h=has[a0:b0]; c['has']=h.mean(); c['mean']=clean(col[a0:b0][h],best[a0:b0][h]); c['r']=(a0,b0)
    if c['mean'] is not None:
        info[c['p']]['cols'].append((h.sum(),c['mean'],c['s'])); p=parts[c['p']]; kinds.setdefault((p['kind'],p['mat'],p['model'],p['building'],room(c)),[]).append((h.sum(),c['mean']))
wm=lambda l:sum(n*m for n,m,*_ in l)/sum(n for n,*_ in l)
allk={}
for k,l in kinds.items(): allk.setdefault(k[:3],[]).extend(l)
GREY=np.array([.2,.19,.17]); 
def guess(p,s,c):
    rm=room(c)
    i=info[p]; near=[q for q in i['cols'] if q[2]==s]; P=parts[p]; k=(P['kind'],P['mat'],P['model'],P['building'],rm)
    if near: return wm(near)
    if k in kinds: return wm(kinds[k])
    if i['cols']: return wm(i['cols'])
    if k[:3] in allk: return wm(allk[k[:3]])
    return GREY
SW={'tree':lambda p:'tree' in p['model'],'thin':lambda p:p['kind']=='railing' or (p['kind']=='wall' and p['building'] not in('b1','b2','b3'))}
for c in charts:
    a0,b0=c['r']; r=ref[a0:b0]; tile=np.zeros((c['h'],c['w'],3),np.float32); ok=np.zeros((c['h'],c['w']),bool); h=has[a0:b0]; p=parts[c['p']]
    tile[r[h,1],r[h,2]]=col[a0:b0][h]; ok[r[h,1],r[h,2]]=True
    if ok.mean()>.02 and ok.any():
        idx=ndi.distance_transform_edt(~ok,return_distances=False,return_indices=True); d=ndi.distance_transform_edt(~ok); f=tile[idx[0],idx[1]]; far=np.clip((d-3)/14,0,1)[...,None]; tile=f*(1-far)+far*np.asarray(guess(c['p'],c['s'],c))
    else: tile[:]=guess(c['p'],c['s'],c)
    c['tile']=tile
def solid(sel,fn):
    s=[c for c in charts if sel(parts[c['p']])]; r=np.concatenate([np.arange(*c['r']) for c in s]) if s else []
    if len(r): 
        r=r[has[r]]; m=fn(col[r]); print('solid',m.round(3)); 
        for c in s: c['tile'][:]=m
lum=lambda c:c@np.array([.21,.72,.07])
solid(lambda p:'tree' in p['model'],lambda c:np.median(c[lum(c)<np.quantile(lum(c),.6)],axis=0))
solid(lambda p:p['kind']=='railing' and p['building']=='b2' or p['kind']=='post' and p['building']=='b2' and p['box'][3]-p['box'][0]<.4,lambda c:np.median(c[lum(c)>np.quantile(lum(c),.75)],axis=0))
solid(lambda p:p['kind']=='wall' and p['building'] not in('b1','b2','b3'),lambda c:np.median(c[lum(c)>np.quantile(lum(c),.8)],axis=0))
for c in charts:
    if c['has']<.02 or c['tile'].reshape(-1,3).std(0).max()<1e-4: c['tile']=np.tile(c['tile'].reshape(-1,3).mean(0),(2,2,1)); c['w']=c['h']=2
order=sorted(charts,key=lambda c:-c['h']); x=y=PAD; row=0; y=PAD
for c in order:
    if x+c['w']+PAD*2>W: x=PAD; y+=row+PAD*2; row=0
    c['x'],c['y']=x,y; x+=c['w']+PAD*2; row=max(row,c['h'])
H=y+row+PAD*2; dots=H; H+=((len(parts)*2)//(W//6)+1)*6+4; H=int(np.ceil(H/64)*64); print('atlas',W,H)
A=np.zeros((H,W,3),np.float32)
for c in charts:
    A[c['y']-PAD:c['y']+c['h']+PAD,c['x']-PAD:c['x']+c['w']+PAD]=cv2.copyMakeBorder(c['tile'].astype(np.float32),PAD,PAD,PAD,PAD,cv2.BORDER_REPLICATE)
out={'size':[W,H],'density':D,'parts':{}}; q=0; bysides={}
for c in charts: bysides.setdefault(c['p'],[None]*6)[c['s']]=[c['x'],c['y'],round(float(c['lo'][0]),4),round(float(c['lo'][1]),4),c['w'],c['h']]
WOOD=np.array([.30,.19,.10]); BRICK=np.array([.24,.12,.08]); DUST=np.array([.30,.28,.25])
for pi,p in enumerate(parts):
    i=info[pi]; m=wm(i['cols']) if i['cols'] else GREY; mix=WOOD if p['building']=='b2' or p['kind']=='railing' else BRICK if p['kind']=='wall' else DUST; core=m*.3+mix*.7; d=[]
    for v in (m,core):
        X,Y=(q%(W//6))*6+1,dots+(q//(W//6))*6+1; A[Y:Y+6,X:X+6]=v; d.append([X+3,Y+3]); q+=1
    b=p['box']; out['parts'][p['key']]={'k':p['kind'],'c':[round((b[0]+b[3])/2,2),round((b[1]+b[4])/2,2),round((b[2]+b[5])/2,2)],'dot':d[0],'core':d[1],'sides':bysides.get(pi,[])}
import os; dst=OUT; os.makedirs(dst,exist_ok=True)
rgb=(np.clip(A,0,1)**(1/2.2)*255+.5).astype(np.uint8); cv2.imwrite(dst+'/paint.webp',rgb[:,:,::-1],[cv2.IMWRITE_WEBP_QUALITY,88]); json.dump(out,open(dst+'/paint.json','w'),separators=(',',':')); cv2.imwrite(ROOT+'/atlas.jpg',rgb[:,:,::-1])
print(os.path.getsize(dst+'/paint.webp')//1024,'KB',os.path.getsize(dst+'/paint.json')//1024,'KB json')

m=(np.array([parts[charts[c]['p']]['kind']=='ground' for c in cs]))&has&(pos[:,1]<1.2)&((pos[:,2]>25.6)|(pos[:,2]<.8)&(pos[:,0]<6)); g=col[m]; y=lum(g); hx=lambda v:'#%02x%02x%02x'%tuple((np.clip(v,0,1)**(1/2.2)*255).astype(int)); print('dead grass',[hx(np.median(g[(y>=np.quantile(y,a))&(y<=np.quantile(y,b))],axis=0)) for a,b in ((.4,.6),(.75,.95),(.05,.25))])

F=np.zeros((len(pos),3),np.float32); keep=np.zeros(len(pos),bool)
for c in charts:
    a0,b0=c['r']; r=ref[a0:b0]
    if c['has']<.02: continue
    F[a0:b0]=c['tile'][r[:,1],r[:,2]] if c['tile'].shape[0]>2 or c['tile'].shape[1]>2 else c['tile'][0,0]; keep[a0:b0]=((r[:,1]%2==0)&(r[:,2]%2==0)) if min(c['w'],c['h'])>8 else True
P=pos[keep]; N=nor[keep]; C=np.clip(F[keep],0,1)**(1/2.2); n=len(P); t=np.full((n,17),0,np.float32)
q=np.c_[1+N[:,2],-N[:,1],N[:,0],np.zeros(n)]; bad=q[:,0]<1e-4; q[bad]=[0,1,0,0]; q/=np.linalg.norm(q,axis=1)[:,None]
t[:,:3]=P; t[:,3:6]=N; t[:,6:9]=(C-.5)/.28209479; t[:,9]=4.6; t[:,10:12]=np.log(.034); t[:,12]=np.log(.004); t[:,13:]=q
head='ply\nformat binary_little_endian 1.0\nelement vertex %d\n'%n+''.join('property float %s\n'%k for k in 'x y z nx ny nz f_dc_0 f_dc_1 f_dc_2 opacity scale_0 scale_1 scale_2 rot_0 rot_1 rot_2 rot_3'.split())+'end_header\n'
open(ROOT+'/splat.ply','wb').write(head.encode()+t.tobytes()); print('splats',n,os.path.getsize(ROOT+'/splat.ply')//2**20,'MB')
vw=views[0]; u,v,z=project(vw,P); im=np.full((GH,GW,3),25,np.uint8); o=np.argsort(-z); rr=np.maximum(1,(GW*vw['P'][0,0]/2/z*.034+.5).astype(int)); front=np.einsum('ij,ij->i',vw['eye']-P,N)>0
for i in o:
    if front[i] and -5<u[i]<GW+5 and -5<v[i]<GH+5: cv2.circle(im,(int(u[i]),int(v[i])),int(rr[i]),tuple(int(x*255) for x in C[i][::-1]),-1)
cv2.imwrite(ROOT+'/splat.jpg',im)
