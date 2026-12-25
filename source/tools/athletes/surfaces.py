"""Write the runtime skin and triangle groups for the independent mesh audit."""
from pathlib import Path
import numpy as np,sys,json
root=Path(sys.argv[1])
for p in (root/'clips').iterdir():
    if not p.is_dir():continue
    id=p.name
    m=json.loads((root/id/'mesh.json').read_text())
    v=m['v']
    triangles=m['t']
    groups=np.zeros(len(triangles),np.int32)
    for name,(start,count) in m['parts'].items():
        group=next((i for i,key in enumerate(('shoe','Upper body','Jersey','quadriceps','Shorts','Hands','ribbed sock','athletic tape')) if key in name),0)
        groups[start:start+count]=group
    with (p/'surface.bin').open('wb') as o:
        np.array([len(v),len(triangles),next(i for i,z in enumerate(v) if z['mat'][0]==192)],np.int32).tofile(o)
        np.array([[*(np.rint(np.array(z['p'])*14000)/14000),*z['j'],*z['w'],*z['sway'][:3]] for z in v],np.float32).tofile(o)
        np.column_stack([np.array(triangles),groups]).astype(np.int32).tofile(o)

        rig=json.loads((root/id/('rig.json' if id=='k2' else 'fitted.json')).read_text())
        np.array([rig['H']/2.14], np.float32).tofile(o)
