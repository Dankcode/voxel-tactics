import sys; sys.path.insert(0,'/home/claude'); from sheet import *
import pickle
W,H=1372,764; Y=[45,-45,135,-135]; N=['SE','SW','NE','NW']; out={}
SH={'1 outside':dict(at=[18,13,1.2],span=20.5,pitch=38,near=20,far=160),'2 ground floor':dict(open=.2,at=[18,11.2,.8],span=18.2,pitch=48,near=20,far=160),'3 upper floor':dict(open=3.4,only=['b2'],at=[18,8.6,4],span=9.8,pitch=50,near=8,far=120)}
s=S(); s.g.evaluate('window.unpaint=1')
for m in ('textured','mesh'):
    s.load(plot='warm-house',seed=1,interiors=m); s.g.wait_for_timeout(2500)
    for n,k in SH.items():
        for y,l in zip(Y,N): out[m,f'{n} {l}']=s.shot(w=W,h=H,yaw=y,**k)
pickle.dump(out,open('/tmp/col.pkl','wb')); s.close()
