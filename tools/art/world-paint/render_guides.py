import sys,json,os; sys.path.insert(0,'/home/claude'); from sheet import *
os.makedirs('/home/claude/warm',exist_ok=True); O='/home/claude/warm/'
s=S(); i=s.load(plot='warm-house',seed=1,interiors='mesh'); print(i['errors'],i['enemies'])
open(O+'map.json','w').write(s.g.evaluate('mapJson()'))
W,H=1372,764; Y=[45,-45,135,-135]; N=['SE','SW','NE','NW']
SH={'1 outside':dict(at=[18,13,1.2],span=20.5,pitch=38,near=20,far=160),'2 ground floor':dict(open=.2,at=[18,11.2,.8],span=18.2,pitch=48,near=20,far=160),'3 upper floor':dict(open=3.4,only=['b2'],at=[18,8.6,4],span=9.8,pitch=50,near=8,far=120)}
cams={}
for n,k in SH.items():
    v=[]
    for y,l in zip(Y,N):
        a=s.shot(w=W,h=H,yaw=y,**k); cams[f'{n} {l}']=s.g.evaluate('cam')
        d=s.shot(w=W,h=H,yaw=y,guide=1,**k)[:,:,::-1].astype(np.float32)/255; z=d@np.array([1,1/255,1/65025],np.float32)
        nm=s.shot(w=W,h=H,yaw=y,guide=2,**k).astype(np.float32)/255
        ne,f=k['near'],k['far']; dist=ne*f/(f-z*(f-ne)); np.savez_compressed(O+f'{n} {l}.npz',dist=dist.astype(np.float32),normal=(nm[:,:,::-1]*255).astype(np.uint8))
        e=np.zeros((H,W),np.float32)
        lap=np.maximum(abs(2*dist-np.roll(dist,1,1)-np.roll(dist,-1,1)),abs(2*dist-np.roll(dist,1,0)-np.roll(dist,-1,0))); e=np.maximum(e,np.clip((lap-.10)/.18,0,1))
        g=np.maximum(np.linalg.norm(nm-np.roll(nm,1,1),axis=2),np.linalg.norm(nm-np.roll(nm,1,0),axis=2)); e=np.maximum(e,np.clip((g-.12)/.25,0,1))
        o=a.astype(np.float32); o=o*(1-.72*e[:,:,None]); v.append(o.clip(0,255).astype(np.uint8))
    g=np.full((H*2+8,W*2+8,3),255,np.uint8)
    for q,m in enumerate(v): yy=(q//2)*(H+8); xx=(q%2)*(W+8); g[yy:yy+H,xx:xx+W]=m
    cv2.imwrite(O+f'Sheet {n}.png',g); print(n,g.shape)
json.dump(cams,open(O+'cameras.json','w')); s.close()
