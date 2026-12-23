# 腳掌相對小腿的角度（勾腳背、側翻、左右轉）：找超過真人範圍的片段
import sys; sys.path.insert(0,'/home/claude/work/mo')
import pickle, types, despike, numpy as np
from events import *
def ang3(D, sd):
    q = qmul(qinv(D[:, BI[sd+'Leg']]), D[:, BI[sd+'Foot']]); n = len(D); Y = qrot(q, np.broadcast_to(np.array([0,1.,0]),(n,3))); Z = qrot(q, np.broadcast_to(np.array([0,0,1.]),(n,3))); uy = np.maximum(.05, Y[:,1]); return np.degrees(np.arctan2(Y[:,2],uy)), np.degrees(np.arctan2(Y[:,0],uy)), np.degrees(np.arctan2(Z[:,0],Z[:,2]))
if __name__ == '__main__':
    L = pickle.load(open('/tmp/all2.pkl','rb')); R = []; Hs = []
    for e in L:
        c = e['c']; q = types.SimpleNamespace(D=c.D.copy(), hips=c.hips); a0 = [ang3(c.D, s)[2] for s in 'LR']; despike.fix(q, e['name']); despike.fix(q, e['name']); a1 = [ang3(q.D, s) for s in 'LR']
        y0 = max((np.abs(a) > 60).sum() for a in a0); y1 = max((np.abs(a[2]) > 60).sum() for a in a1); R.append((int(y1), int(y0), e['name'], [round(float(np.abs(a[2]).max())) for a in a1])); Hs.append(np.concatenate([a[2] for a in a1]))
    H = np.concatenate(Hs); print('腳掌左右轉 分布', np.percentile(np.abs(H), [50, 75, 90, 95, 99, 99.9]).round()); R.sort(reverse=True); print([r for r in R[:30] if r[0]])
