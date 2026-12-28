"""把 hand.py 的細節烘成一張圖（上半手背、下半手心）：R 高低 -0.6~0.45 毫米、G 膚色 -0.6~0.6、B 指甲；跟手的俯視座標對應"""
import numpy as np, json, sys
from hand import detail
from PIL import Image, ImageFilter
W,H=1024,512; x=-20+(np.arange(W*2)+.5)/(W*2)*240; z=-50+(np.arange(H*2)+.5)/(H*2)*146; X,Z=np.meshgrid(x,z); o=[]
for s in (1,-1):
    h,c,n=detail(X,Z,s); a=np.stack([(h+.6)/1.05,(c+.6)/1.2,n],-1); a=(np.clip(a,0,1)*255+.5).astype(np.uint8); o.append(np.asarray(Image.fromarray(a).resize((W,H),Image.LANCZOS)))
im=Image.fromarray(np.vstack(o)); im.save('/tmp/hand/hand.webp',quality=90,method=6); im.save('/tmp/hand/detail.png'); import os; print(im.size, os.path.getsize('/tmp/hand/hand.webp'),'bytes')
L=json.load(open('/tmp/hand/low2.json'))['p']; print('點',len(L)); json.dump([[round(v,2) for v in p] for p in L],open('/tmp/hand/shape.json','w'),separators=(',',':')); print(os.path.getsize('/tmp/hand/shape.json'),'bytes')
