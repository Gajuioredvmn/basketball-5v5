# 介面站姿火柴人預覽
import sys, warnings; warnings.filterwarnings('ignore'); import cv2, numpy as np
from sheet import DB, strip; import ui, sig; from mo import *
db = DB(); c, i = db.clip('cArms'); c.K = np.ones((len(c.D), 2), bool); sig.MIX['cArms'] = dict(c=c); ALL = []; ui.build(ALL); R = []
for e in ALL:
    c = e['c']; g = np.hstack([strip(c, [0, 37, 75, 112], view=v, scale=95, w=150, h=230, cols=4) for v in ('front', 'side')]); cv2.putText(g, e['name'], (4, 14), 0, .5, (0, 0, 200), 1, cv2.LINE_AA); R.append(g)
n = len(R); half = (n + 1) // 2; cv2.imwrite('/tmp/ui.png', np.hstack([np.vstack(R[:half]), np.vstack(R[half:] + [np.full_like(R[0], 255)] * (half - len(R[half:])))])); print(n)
