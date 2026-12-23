import sys; sys.path.insert(0,'/home/claude/work/mo')
import pickle, types, despike, numpy as np
from events import *
from kneetwist import twist
L=pickle.load(open('/tmp/all2.pkl','rb')); H=[]; W=[]; back=[]
for e in L:
    c=e['c']; q=types.SimpleNamespace(D=c.D.copy(),hips=c.hips); P0=fkD(c.D,c.hips); despike.knees(q); Pk=fkD(q.D,q.hips); mvk=np.abs(Pk-P0)[:,[16,20]].max(); mvn=np.abs(Pk-P0)[:,[15,19]].max(); despike.fix(q,e['name']); despike.fix(q,e['name']); T=twist(q.D,q.hips); w=0
    for sd in 'LR':
        a,s,_=T[BI[sd+'UpLeg']]; m=(s>.17)&(np.abs(a)>1.57)
        if m.any(): back.append((int(m.sum()),round(float(np.degrees(np.arcsin(s[m].max()))),0),e['name'],sd,np.where(m)[0][:6].tolist()))
        a,s,_=T[BI[sd+'Leg']]; m=s>.35; H.append(np.degrees(np.abs(a[m]))); w=max(w,np.degrees(np.abs(a[m])).max() if m.any() else 0)
    lo=locals_(q.D.copy()); st=max(despike.steps(lo[:,k]).max() if len(lo)>1 else 0 for k in range(14,22)); W.append((st,w,e['name'],mvk,mvn))
H=np.concatenate(H); print('角', np.percentile(H,[50,90,99,99.9,100]).round(1)); print('反折', sorted(back,reverse=True)[:20])
print('一格最多', [(round(a),round(b),n) for a,b,n,*_ in sorted(W,reverse=True)[:16]]); print('角最大', [(round(x[1]),x[2]) for x in sorted(W,key=lambda x:-x[1])[:10]]); print('腳踝變', max(x[3] for x in W), '膝蓋變', [(round(float(x[4]),3),x[2]) for x in sorted(W,key=lambda x:-x[4])[:10]])
