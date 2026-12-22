# 生成的運球招式：推定球在哪隻手、每次推球與接球時間；印出兩手高度與左右位置
from t2m import *; from events import dp, palm
import sys
for k in sys.argv[1:]:
    c, cal = load_t2(k); o = clean(c, cal, fps=60, minc=6); P = fkD(o.D, o.hips); pl, pr = palm(o, 'L', P), palm(o, 'R', P); hd = np.unwrap(heading(o.D)); r = lambda p: (np.cos(hd) * (p[:, 0] - o.hips[:, 0]) - np.sin(hd) * (p[:, 2] - o.hips[:, 2]), np.sin(hd) * (p[:, 0] - o.hips[:, 0]) + np.cos(hd) * (p[:, 2] - o.hips[:, 2])); seq, ev = dp(o)
    print('==', k, len(o.D), 'peaks', [(a, s, round(p, 2)) for a, s, p in seq]); print('   ev', [(int(a), x, int(b), y) for a, x, b, y in ev]); lx, lz = r(pl); rx, rz = r(pr)
    print('   ' + ' '.join(f"{i}:R({rx[i]:+.2f},{pr[i,1]:.2f},{rz[i]:+.2f})L({lx[i]:+.2f},{pl[i,1]:.2f},{lz[i]:+.2f})" + ('\n   ' if (i // 6) % 4 == 3 else '') for i in range(0, len(o.D), 6)))
