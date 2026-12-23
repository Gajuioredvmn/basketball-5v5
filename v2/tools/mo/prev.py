# 風格動作預覽（不用整個重建動作庫）：從 mo.bin 讀基底片段 → 套風格 → 畫火柴人＋球
import sys, copy, cv2
from sheet import DB, strip; from style import *
_db = None
def base(name):
    global _db
    if _db is None: _db = DB()
    c, i = _db.clip(name); c.K = np.ones((len(c.D), 2), bool); c.ball = None; return c, i
def row(c, fr, tag, scale=95, w=104, h=262):
    R = []
    for v in ('side', 'front'): g = strip(c, fr, view=v, scale=scale, w=w, h=h, cols=len(fr)); cv2.putText(g, tag + ' ' + v, (4, h - 4), 0, .4, (0, 0, 200), 1, cv2.LINE_AA); R.append(g)
    return R
def show(path, items, cols=16):
    R = []
    for tag, c, a, b in items: fr = [int(round(a + (b - a) * k / (cols - 1))) for k in range(cols)]; R += row(c, np.clip(fr, 0, len(c.D) - 1), tag)
    cv2.imwrite(path, np.vstack(R))
