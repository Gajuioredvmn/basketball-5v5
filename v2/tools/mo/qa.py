# 資料品質檢查：關節轉速尖峰
from events import *
def spikes(D, fps, thr=2600):
    out = []
    for k in range(D.shape[1]):
        d = qmul(D[1:, k], qinv(D[:-1, k])); a = np.degrees(np.linalg.norm(qlog(d), axis=1)) * fps
        for f in np.where(a > thr)[0]: out.append((BONES[k], int(f), int(a[f])))
    return out
if __name__ == '__main__':
    c = cmu('104_55'); print('raw', spikes(c.D, 60)[:20]); o = clean(c, cal_of('104_55'), fps=60); print('clean', spikes(o.D, 60)[:20]); 
    k = BI['RFoot']; e = lambda D: np.degrees(np.arcsin(np.clip(qrot(D[:, k], np.array([0, 0, 1.0]))[:, 1], -1, 1))); print(e(c.D)[140:170].round(0)); print(e(o.D)[140:170].round(0)); print((c.J['RightToeBase'][140:170, 1]).round(3), c.J['RightFoot'][140:170, 1].round(3))
