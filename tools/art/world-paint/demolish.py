import sys,json,random; sys.path.insert(0,'/home/claude'); from sheet import *
s=S(); un=len(sys.argv)>1; s.g.evaluate(f'window.unpaint={int(un)}'); s.load(plot='warm-house',seed=1); s.g.wait_for_timeout(2500); random.seed(4)
A=dict(yaw=45,at=[18,12,1.2],span=17,pitch=42,w=1100,h=640); im=[s.shot(**A)]; T=[]
P=[(21,11.8,2),(20,11.8,5.3),(14,11.8,2),(13,11.8,5.3),(18,8,3),(16,6,5)]+[(random.uniform(1,35),random.uniform(3,17),random.choice([1.6,1.6,5,8])) for _ in range(60)]+[(random.uniform(11,25),random.uniform(3,15),random.choice([1.6,2,5])) for _ in range(60)]
for i,q in enumerate(P):
    T.append(s.g.evaluate('q=>blast(...q)',list(q)))
    if i+1 in (1,2,6,26,66,126):
        im.append(s.shot(**A)); r=s.g.evaluate('verify()') if not un else {}; print(i+1,json.dumps({k:(v if not isinstance(v,list) else v[:6]+[len(v)]) for k,v in r.items()}))
d=sorted(t['draw'] for t in T); print('redraw ms median',round(d[len(d)//2],1),'worst',round(d[-1],1),'sim median',round(sorted(t['sim'] for t in T)[len(T)//2],1))
n='U' if un else 'P'
for i,m in enumerate(im): cv2.imwrite(f'/tmp/{n}{i}.png',m)
cv2.imwrite(f'/tmp/{n}all.jpg',np.vstack([np.hstack(im[i:i+2]) for i in (0,2,4)])); s.close()
