# 印出每幾格的骨盆與雙腳（以起始朝向為準：左＋、前＋）：python3 feet.py 名稱 起 迄 間隔
import sys; from events import *; from t2m import load_t2
n, x, y, st = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]); c, cal = load_t2(n) if os.path.exists(f'{EXT}/t2m/{n}.npz') else (cmu(n), cal_of(n)); o = clean(c, cal, fps=60); P = fkD(o.D, o.hips); hd = np.unwrap(heading(o.D)); h0 = hd[x]; L_ = np.array([np.cos(h0), 0, -np.sin(h0)]); F_ = np.array([np.sin(h0), 0, np.cos(h0)]); O = o.hips[x]
v = np.gradient(gf(o.hips, 2, axis=0), axis=0) * 60
print('f  hipL hipF hipY | yaw | vL vF | Lfoot(L,F,y,k) | Rfoot(L,F,y,k) | chestTilt(L,F)')
for f in range(x, min(y, len(o.D)), st):
    q = lambda p: (round(float((p - O) @ L_), 2), round(float((p - O) @ F_), 2)); l, r = P[f, BI['LToe']], P[f, BI['RToe']]; u = P[f, BI['Neck']] - P[f, 0]
    print(f, *q(o.hips[f]), round(float(o.hips[f, 1]), 2), '|', round(np.degrees(hd[f] - h0)), '|', round(float(v[f] @ L_), 1), round(float(v[f] @ F_), 1), '|', *q(l), round(float(l[1]), 2), int(o.K[f, 0]), '|', *q(r), round(float(r[1]), 2), int(o.K[f, 1]), '|', round(float(u @ L_), 2), round(float(u @ F_), 2))
