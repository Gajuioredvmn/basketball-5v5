# 出手方向：頭朝向、手的水平移動方向（都相對身體朝向）
from ev3 import *
R = dict(tl1p=147, yEuro=183, yRev=122, yFloat=131, yPower=140, yScoop=121, sFade=71, sStep=135, sHook=74, sPull=139, sCatch=122, sFree=309, sTurn=143)
w = lambda x: (x + 180) % 360 - 180
for k, r in R.items():
    o, P, pl, pr, hd = data(k); z = qrot(o.D[:, BI['Head']], np.broadcast_to(np.array([0, 0, 1.0]), (len(hd), 3))); hy = np.degrees(np.arctan2(z[:, 0], z[:, 2])); g = gf(pr, 1, axis=0); d = g[r + 2] - g[r - 4]; b = o.hips[r + 2] - o.hips[r - 4]; e = d - b; y = np.degrees(hd[r]); ch = o.D[r, BI['UpperChest']]; zc = qrot(ch, np.array([0, 0, 1.0])); cy = np.degrees(np.arctan2(zc[0], zc[2]))
    a = o.hips[max(0, r - 60)]; u = o.hips[r] - a; print(f"{k} rel{r} 骨盆yaw{w(y):.0f} 胸{w(cy - y):.0f} 頭{w(hy[r] - y):.0f} 手移動{w(np.degrees(np.arctan2(d[0], d[2])) - y):.0f}({np.hypot(d[0], d[2]):.2f}m) 相對身體{w(np.degrees(np.arctan2(e[0], e[2])) - y):.0f}({np.hypot(e[0], e[2]):.2f}m) | 世界：頭{w(hy[r]):.0f} 胸{w(cy):.0f} 路線{np.degrees(np.arctan2(u[0], u[2])):.0f}({np.hypot(u[0], u[2]):.2f}m)")
