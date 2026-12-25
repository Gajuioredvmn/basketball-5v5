"""Check transitions and measure arm skin clearances on the Blender source takes."""
import numpy as np
import json,sys
from pathlib import Path
def verify(base,folder):
    p=base/folder.name
    meta=json.loads((p/('rig.json' if p.name=='k2' else 'fitted.json')).read_text())
    bind=np.c_[np.array(meta['jp'][:22]),np.ones(22)]
    mesh=json.loads((p/'mesh.json').read_text())
    arm=[v for v in mesh['v'] if v['j'][0] in (7,8,9,11,12,13) or 22<=v['j'][0]<44]
    js=np.array([v['j'] for v in arm]);weights=np.array([v['w'] for v in arm])/255
    pos=np.array([v['p']+[1] for v in arm])
    raw=np.zeros((52,len(pos),4))
    for i in range(4):
        raw[js[:,i],np.arange(len(pos))]+=pos*weights[:,i:i+1]
    raw=raw.transpose(0,2,1).reshape(208,len(pos))
    for f in sorted(folder.glob('*.f32')):
        mark=json.loads(f.with_suffix('.json').read_text())
        a=np.fromfile(f,'<f4').reshape(-1,841)
        assert np.isfinite(a).all() and len(a)==mark['count']
        mat=a[:,:832].reshape(len(a),52,4,4).transpose(0,1,3,2)
        joints=np.einsum('tbxy,by->tbx',mat[:,:22],bind)[:,:,:3]
        feet=[16,17,20,21]
        heights=joints[:,feet,1]-bind[feet,1]
        low=(heights[:-1]<.018)&(heights[1:]<.018)
        travel=np.linalg.norm(np.diff(joints[:,feet][:,:,[0,2]],axis=0),axis=2)
        joints-=joints[:,:1]
        deltas=np.linalg.norm(np.diff(joints[:,[5,7,8,9,11,12,13]],axis=0),axis=2)
        accel=np.linalg.norm(np.diff(joints[:,[8,9,12,13]],n=2,axis=0),axis=2)
        report=dict(player=p.name,key=f.stem,clip=mark['clip'],frames=len(a),peak=round(float(deltas.max()),3),change=round(float(accel.max()),3),at=int(accel.max(axis=1).argmax())+1)
        head=np.linalg.norm(np.diff(joints[:,5],n=2,axis=0),axis=1)
        report.update(near_floor_m=round(float(travel[low].max(initial=0)),4),
                      head_change_m=round(float(head.max()),4))
        if f.stem in ('two','tom'):
            # Test all hand/arm vertices at game resolution using the same tilted ring.
            m=mat[:,:,:3,:].transpose(0,2,1,3).reshape(-1,208)
            points=(m@raw).reshape(len(a),3,-1)
            theta=a[:,840:841]
            def gap(x,y,z):
                dx=x-13.086;dy=y-3.048;c=np.cos(theta);s=np.sin(theta)
                return np.hypot(np.hypot(dx*c+dy*s+.361,z)-.2376,dy*c-dx*s)-.0095
            hand=gap(*points.transpose(1,0,2)).min(1)
            ball=gap(*a[:,837:840].T[:,:,None])[:,0]-.12
            report.update(hand_mm=round(float(hand.min()*1000),3),ball_mm=round(float(ball.min()*1000),3),hits=np.flatnonzero((hand<0)|(ball<0)).tolist())
        yield report
if __name__=='__main__':
    root=Path(sys.argv[1])
    for folder in sorted((root/'clips').iterdir()):
        if folder.is_dir():
            for row in verify(root,folder):
                print(json.dumps(row),flush=True)
