import sys,json; sys.path.insert(0,'/home/claude'); from sheet import *
s=S(); s.load(plot='warm-house',seed=1,interiors='mesh'); d=s.g.evaluate('exportParts()'); open('/home/claude/warm/parts.json','w').write(d); d=json.loads(d); s.close()
from collections import Counter
print(len(d),len({p['key'] for p in d}),sum(len(p['side']) for p in d),Counter(p['kind'] for p in d),Counter(p['mat'] for p in d))
