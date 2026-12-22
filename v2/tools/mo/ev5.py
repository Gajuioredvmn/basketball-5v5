# 傳球：出手時雙手速度、方向；抄截：手最快的那格
from ev3 import *
w = lambda x: (x + 180) % 360 - 180
for k in ('aOver', 'aOne', 'aBase', 'aChest', 'aBounce', 'dSteal', 'sHook', 'sFade', 'sTurn', 'sStep', 'sPull', 'sCatch'):
    o, P, pl, pr, hd = data(k); g = gf((pl + pr) / 2 if k in ('aOver', 'aChest', 'aBounce') else pr, 1.2, axis=0); v = np.gradient(g, axis=0) * 60; hv = np.hypot(v[:, 0], v[:, 2]); z = qrot(o.D[:, BI['Head']], np.broadcast_to(np.array([0, 0, 1.0]), (len(hd), 3))); hy = np.degrees(np.arctan2(z[:, 0], z[:, 2])); y = np.degrees(hd); rng = range(20, len(hd) - 20); i = max(rng, key=lambda q: hv[q]); d = np.linalg.norm(pl - pr, axis=1)
    print(k, '最快', i, f'{hv[i]:.1f}m/s 方向(相對身體){w(np.degrees(np.arctan2(v[i, 0], v[i, 2])) - y[i]):.0f} 頭{w(hy[i] - y[i]):.0f} yaw{y[i]:.0f}'); print('   ', ' '.join(f"{q}:{hv[q]:.1f}/{w(np.degrees(np.arctan2(v[q, 0], v[q, 2])) - y[q]):.0f}°/y{g[q, 1]:.2f}/d{d[q]:.2f}" for q in range(max(0, i - 16), min(len(hd), i + 18), 3)))
