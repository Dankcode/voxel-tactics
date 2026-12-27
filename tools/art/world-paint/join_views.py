import cv2,numpy as np,os
Z='/mnt/user-data/uploads/voxel-tactics/output/zimage-world/'; os.makedirs('pz',exist_ok=True)
for n,t in (('1','1 outside'),('2','2 ground floor'),('3','3 upper floor')):
    S=np.full((1536,2752,3),255,np.uint8)
    for q,v in enumerate(('SE','SW','NE','NW')): y,x=(q//2)*772,(q%2)*1380; S[y:y+764,x:x+1372]=cv2.resize(cv2.imread(f'{Z}f{n}{v}.jpg'),(1372,764),interpolation=cv2.INTER_AREA)
    cv2.imwrite(f'pz/Sheet {t} painted.jpg',S,[1,97])
cv2.imwrite('/tmp/z5.jpg',np.vstack([cv2.resize(cv2.imread(f'pz/Sheet {t} painted.jpg'),(1720,960),interpolation=3) for t in ('2 ground floor','3 upper floor')]))
