# 生成動作：精確離地／落地（腳尖高度）、出手時手臂方位、根位移
from t2m import *; from events import palm
import sys
def data(k):
    c, cal = load_t2(k); o = clean(c, cal, fps=60, minc=6); P = fkD(o.D, o.hips); return o, P, palm(o, 'L', P), palm(o, 'R', P), np.unwrap(heading(o.D))
def jumps(P, thr=.055):
    lt = np.minimum(P[:, BI['LToe'], 1], P[:, BI['RToe'], 1]) - .039; return [(int(a), int(b)) for a, b in runs(lt > thr) if b - a > 10], lt
if __name__ == '__main__':
    for k in sys.argv[1:]:
        o, P, pl, pr, hd = data(k); J, lt = jumps(P); h = o.hips[:, 1]; print('==', k, len(h), 'jumps', [(a, b, int(h[a:b].argmax() + a), round(float(h[a:b].max()), 2), round(float(lt[a:b].max()), 2)) for a, b in J])
        for a, b in J:
            ap = int(h[a:b].argmax() + a); rt = int(pr[a:b, 1].argmax() + a)
            for nm, i in (('ap', ap), ('Rtop', rt)):
                az = lambda s, S: np.degrees(np.arctan2(*(S[i] - P[i, BI[s + 'Arm']])[[0, 2]]) - hd[i]); w = lambda x: (x + 180) % 360 - 180; v = (o.hips[min(i + 3, len(h) - 1)] - o.hips[i - 3])[[0, 2]] / .1; rel = pr[i] - o.hips[i]; c_, s_ = np.cos(hd[i]), np.sin(hd[i]); lx, lz = c_ * rel[0] - s_ * rel[2], s_ * rel[0] + c_ * rel[2]; ex = np.linalg.norm(pr[i] - P[i, BI['RArm']])
                print(f'   {nm}@{i} R手高{pr[i,1]:.2f} 臂伸{ex:.2f} 手方位R{w(az("R", pr)):.0f} L{w(az("L", pl)):.0f} yaw{np.degrees(hd[i]):.0f} 手相對骨盆(左{lx:.2f},前{lz:.2f}) 根速({v[0]:.1f},{v[1]:.1f})')
