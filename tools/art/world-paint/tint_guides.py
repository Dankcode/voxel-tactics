import pickle,json,numpy as np,cv2,time
t0=time.time()
P=json.load(open('warm/parts.json')); C=json.load(open('warm/cameras.json')); W,H=1372,764
hx=lambda s:np.array([int(s[i:i+2],16) for i in(0,2,4)],np.float32)
PROP=dict(abandoned_car='7a4a30',bed_head='e6dfcc',bed_head_single='c9b8a0',bench='6b5a45',bin='3f5a44',bookcase_lower='ece8de',car_pickup='9a3b30',car_sedan='5f7f9c',coffee_table='6a4630',fridge_lower='efe6cf',hedge='2f6b2a',kitchen='ece2c8',mailbox='e8e8e4',nightstand='5a3a28',sandbags='b8a888',sofa='6b8058',sofa_end_l='6b8058',table='b98a54',tree_birch='8a847a',tv_unit='5a3a28',wardrobe_lower='5f3b28')
R=pickle.load(open('/tmp/col.pkl','rb'))
def paint(name):
    n,v=name[:-3],name[-2:]; q=['SE','SW','NE','NW'].index(v); g=R['mesh',name].astype(np.float32); t=R['textured',name].astype(np.float32).mean(2)+6; t=np.clip(t/cv2.GaussianBlur(t,(0,0),6),.6,1.5)[...,None]
    zz_=np.load(f'warm/{name}.npz'); z=zz_['dist']; c=C[name]; M=np.array(c['world']).reshape(4,4).T; p=np.array(c['projection'])
    x,y=np.meshgrid((np.arange(W)+.5)/W*2-1,1-(np.arange(H)+.5)/H*2); X=np.stack([x*z/p[0],y*z/p[5],-z,np.ones_like(z)],-1)@M.T; X=X[...,:3]; TT=t; up=((zz_['normal'].astype(np.float32)/127.5-1)@M[:3,:3].T)[...,1]
    col=np.tile(hx('75694f'),(H,W,1)); best=np.full((H,W),1e9); x,y,d=X[...,0],X[...,1],X[...,2]
    pr=lambda a,b,s,k=.5:(np.floor(a/s)+np.floor(b/s))%2>=1
    FX,FD,FY,FB,FC,FXX=x,d,y,best,col,X; FU=up; V=np.linalg.inv(M)
    for e in P:
        b=e['box']; k8=np.array([[b[i],b[j+1],b[l+2],1] for i in(0,3) for j in(0,3) for l in(0,3)])@V.T; zz=np.maximum(-k8[:,2],1); uu=(k8[:,0]/zz*p[0]*.5+.5)*W; vv=(.5-k8[:,1]/zz*p[5]*.5)*H
        a0,a1,b0,b1=int(max(0,vv.min()-4)),int(min(H,vv.max()+5)),int(max(0,uu.min()-4)),int(min(W,uu.max()+5))
        if a1<=a0 or b1<=b0: continue
        T=np.s_[a0:a1,b0:b1]; x,d,y,best,col=FX[T],FD[T],FY[T],FB[T],FC[T]; m=.05; vol=np.prod([b[i+3]-b[i]+.1 for i in range(3)])
        s=(x>b[0]-m)&(x<b[3]+m)&(y>b[1]-m)&(y<b[4]+m)&(d>b[2]-m)&(d<b[5]+m)&(vol<best)
        if e['kind']=='prop': s=(x>b[0]-m)&(x<b[3]+m)&(y>b[1]+.05)&(y<b[4]+.45)&(d>b[2]-m)&(d<b[5]+m)&(vol<best)
        if e['kind']=='wall' and e['building']=='b2' and n[0]=='1': s=s&(FU[T]<.35)
        if not s.any(): continue
        best[s]=vol; k,B,L,mt=e['kind'],e['building'],e['level'],e['mat']; ins=(x>12.12)&(x<23.86)&(d>4.12)&(d<11.86); right=x>19; o=np.zeros(x.shape+(3,),np.float32)
        def st(c,w=None):
            w=s if w is None else s&w; o[w]=hx(c)
        if k=='prop': st(PROP.get(e['model'],'888888')); 
        elif B=='b2':
            if k=='floor': st('b07a48'); 
            if k=='floor' and mt==49: st('c08a52'); st('e6e4dc',right); st('26282a',right&pr(x,d,.5))
            if k=='floor' and mt==78: st('c08a52'); st('c9a398',right)
            if k in('wall','window'):
                st('d9b23c'); st('ece3c8',ins&~right&(L==0)); st('b9d4c2',ins&right&(L==0)); st('a9c4dc',ins&~right&(L==1)); st('eadfbe',ins&right&(L==1))
                w=~ins; o[s&w&(np.mod(y,.2)<.03)]*=.75
                w=ins&right&(L==1)&(np.mod(x+d,.3)<.05); o[s&w]*=.85
            if k=='window': o[s]=o[s]*.4+hx('dfe6ea')*.6
            if k=='roof': st('8a3a30'); o[s&(np.mod(y,.18)<.04)]*=.72
            if k=='post': st('8a4030' if mt==64 else 'efece2')
            if k=='railing': st('f1eee6')
            if k=='stair': st('b5793f')
            if k=='door': st('f0ece0' if L else '2f5a40')
        elif B in('b1','b3'):
            st('5a4a40' if k in('wall','post') else '34343a' if k=='floor' and L else '77736e' if k=='floor' else '3a2c24' if k=='door' else '30363a')
            o[s&(np.mod(y,.1)<.02)&(k=='wall')]*=.75
            if k=='wall' and L==1: st('a8a49a')
            if k=='post': st('8a6a58')
        elif k=='wall': st('efeee8')
        elif k=='ground': st({2:'4f7a2c',48:'5b5e63',51:'7a6d50',61:'9a9890'}[mt]); st('4f7a2c',(mt==51)&(d<17.8)) if mt==51 else None
        col[s]=o[s]
        if B=='b2' and k in('wall','window') : TT[T][s]=1
    x,d,y,best,col=FX,FD,FY,FB,FC
    lawn=(x>0)&(x<36)&(d>0)&(d<17.8)&(y<1.2)&(best>1e3); void=g.mean(2)<40
    sh=g.mean(2,keepdims=True)/185*t; col=col*.88+col.mean(2,keepdims=True)*.12; out=np.clip(col[...,::-1]*sh,0,255); far=z>150; out[far]=g[far]*.5; return out.astype(np.uint8)
import os; O='/mnt/user-data/outputs/zi/'; os.system(f'rm -f {O}*'); r={}
for n in C: r[n]=paint(n); a=n[0]+n[-2:]; cv2.imwrite(O+f'k{a}.jpg',r[n],[1,84])
print(round(time.time()-t0,1)); cv2.imwrite('/tmp/key.jpg',np.vstack([np.hstack([cv2.resize(r[n],(900,501)) for n in q]) for q in (('1 outside SE','1 outside NW'),('2 ground floor SE','2 ground floor NW'),('3 upper floor SE','3 upper floor NW'))]))
