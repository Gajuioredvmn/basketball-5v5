"""Minimum clearances on recorded take, in millimetres. Full-res arm skin vs. analytic torus."""
from pathlib import Path
import json,numpy as np,sys
def check(root):
   player=json.loads((root/'card.json').read_text())
   motion=json.loads((root/'motion.json').read_text())
   verts=json.loads((root/'mesh.json').read_text())['v']
   arm=[v for v in verts if v['j'][0] in (7,8,9,11,12,13) or 22<=v['j'][0]<44]
   js=np.array([v['j'] for v in arm]);ws=np.array([v['w'] for v in arm])/255
   p=np.array([v['p']+[1] for v in arm])
   raw=np.zeros((52,len(p),4))
   for k in range(4):
       raw[js[:,k],np.arange(len(p))]+=p*ws[:,k:k+1]
   raw=raw.transpose(1,0,2).reshape(len(p),-1)
   mat=np.array([f['mat'] for f in motion]).reshape(len(motion),-1,4)
   pos=(mat.transpose(0,2,1).reshape(-1,208)@raw.T).reshape(len(mat),4,-1)
   t=np.array([f['tilt'] for f in motion])[:,None]
   def dist(x,y,z):
       dx=x-13.086;dy=y-3.048;c=np.cos(t);s=np.sin(t)
       return np.hypot(np.hypot(dx*c+dy*s+.361,z)-.2376,dy*c-dx*s)-.0095
   d=dist(*pos.transpose(1,0,2)[:3])
   hands=np.min(d,axis=1)
   ball=dist(*np.array([f['ball'] for f in motion]).T[:,:,None])[:,0]-.12
   return {'id':player['id'],'frames':len(mat),'clip':player['clip'],'hands':round(float(hands.min()*1000),3),'ball':round(float(ball.min()*1000),3),'errors':list(map(int,np.flatnonzero((hands<0)|(ball<0))))}
if __name__=='__main__':
    for file in sorted(Path(sys.argv[1]).glob('*/card.json')):
        if (file.parent/'mesh.json').exists():print(check(file.parent),flush=True)
