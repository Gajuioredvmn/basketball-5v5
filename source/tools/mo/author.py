# 手臂與軀幹編舞：腿和身體用真人跳躍，手臂照籃球教學的正確做法重新安排（跳球、封阻、搶籃板）
# 座標：以肩膀為原點、胸口朝向為前方；(往外側, 往上, 往前)，單位＝手臂全長
from clean import *; from scipy.interpolate import PchipInterpolator as PI
AL = np.linalg.norm(OFF[BI['LForeArm']]) + np.linalg.norm(OFF[BI['LHand']]); A1, A2 = np.linalg.norm(OFF[BI['LForeArm']]), np.linalg.norm(OFF[BI['LHand']])
def rotmat_q(X, Y, Z):
    M = np.stack([X, Y, Z], -1); n = len(M); q = np.zeros((n, 4)); t = M[:, 0, 0] + M[:, 1, 1] + M[:, 2, 2]
    for i in range(n):
        m = M[i]
        if t[i] > 0: s = np.sqrt(t[i] + 1) * 2; q[i] = [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, s / 4]
        else:
            k = int(np.argmax([m[0, 0], m[1, 1], m[2, 2]])); a, b, c = k, (k + 1) % 3, (k + 2) % 3; s = np.sqrt(max(1e-9, 1 + m[a, a] - m[b, b] - m[c, c])) * 2; v = np.zeros(4); v[a] = s / 4; v[b] = (m[b, a] + m[a, b]) / s; v[c] = (m[c, a] + m[a, c]) / s; v[3] = (m[c, b] - m[b, c]) / s; q[i] = v
    return qnorm(q)
def basis(d, n, sg):   # 骨頭方向 d（左手朝本地 +X、右手朝 −X）、本地 Y 軸朝 n
    X = unit(d * sg); Y = unit(n - X * np.sum(n * X, 1, keepdims=True)); return rotmat_q(X, Y, np.cross(X, Y))
def curve(keys, i, n, dirn=False):   # 關鍵格 → 每格數值（單調三次，不會衝過頭）
    f = np.array([k[0] for k in keys], float); v = np.array([k[i] for k in keys], float); t = np.arange(n); t = np.clip(t, f[0], f[-1]); r = PI(f, v)(t) if len(f) > 1 else np.repeat(v, n, 0); return unit(r) if dirn else r
def scal(keys, n): f = np.array([k[0] for k in keys], float); v = np.array([k[1] for k in keys], float); return PI(f, v)(np.clip(np.arange(n), f[0], f[-1]))
CHAIN = ['Spine', 'Chest', 'UpperChest']; UP = ['Neck', 'Head', 'LShoulder', 'LArm', 'LForeArm', 'LHand', 'RShoulder', 'RArm', 'RForeArm', 'RHand']
def heading_of(D): v = qrot(D[:, BI['UpperChest']], np.broadcast_to(np.array([0, 0, 1.0]), (len(D), 3))); return gf(np.unwrap(np.arctan2(v[:, 0], v[:, 2])), 1.5)
def author(o, R=None, L=None, roll=None, twist=None, pitch=None, shR=None, shL=None, w=None, drag=1.2):
    """R／L：[(格, 手腕, 手肘方向, 手指方向, 掌心方向)]；roll 正值＝往左彎（右肩變高），twist 正值＝右肩往前"""
    D = o.D.copy(); n = len(D); hd = heading_of(D); W = np.ones(n) if w is None else scal(w, n); S0 = D.copy()
    fw = np.stack([np.sin(hd), 0 * hd, np.cos(hd)], 1); lt = np.stack([np.cos(hd), 0 * hd, -np.sin(hd)], 1); up = np.array([0, 1.0, 0])
    def turn(ax, ang): return np.concatenate([ax * np.sin(ang / 2)[:, None], np.cos(ang / 2)[:, None]], 1)
    for keys, ax, sg in ((roll, fw, 1), (twist, np.broadcast_to(up, (n, 3)), 1), (pitch, lt, 1)):
        if keys is None: continue
        a = np.radians(scal(keys, n)) * sg; cum = 0
        for b, s in zip(CHAIN, (.3, .35, .35)): cum += s; q = turn(ax, a * cum); D[:, BI[b]] = qnorm(qmul(q, D[:, BI[b]]))
        q = turn(ax, a)
        for b in UP: D[:, BI[b]] = qnorm(qmul(q, D[:, BI[b]]))
    hd = heading_of(D); fw = np.stack([np.sin(hd), 0 * hd, np.cos(hd)], 1); lt = np.stack([np.cos(hd), 0 * hd, -np.sin(hd)], 1)
    for side, keys, sh in (('L', L, shL), ('R', R, shR)):
        if keys is None: continue
        g = 1 if side == 'L' else -1; w3 = lambda v: lt * (v[:, :1] * g) + up * v[:, 1:2] + fw * v[:, 2:3]
        if sh is not None: q = turn(fw, np.radians(scal(sh, n)) * g); D[:, BI[side + 'Shoulder']] = qnorm(qmul(q, D[:, BI[side + 'Shoulder']]))
        P = fkD(D, o.hips); S = P[:, BI[side + 'Arm']]; v = curve(keys, 1, n); r = np.linalg.norm(v, axis=1, keepdims=True)
        # 方向與半徑分開內插：手畫弧線，不會從肩膀旁邊穿過去
        f = np.array([k[0] for k in keys], float); kv = np.array([k[1] for k in keys], float); kr = np.linalg.norm(kv, axis=1); t = np.clip(np.arange(n), f[0], f[-1]); dr = unit(PI(f, kv / kr[:, None])(t)); r = np.clip(PI(f, kr)(t), .3, .992)[:, None]
        d = w3(dr); dist = r * AL; pole = w3(curve(keys, 2, n)); pole = pole - d * np.sum(pole * d, 1, keepdims=True); pole = unit(pole); x = (A1 * A1 - A2 * A2 + dist * dist) / (2 * dist); h = np.sqrt(np.maximum(0, A1 * A1 - x * x)); E = d * x + pole * h; Wp = d * dist
        nrm = np.cross(d, pole) if side == 'L' else np.cross(pole, d); ua, fa = basis(E, nrm, g), basis(Wp - E, nrm, g)
        td = np.clip(np.arange(n) - drag, 0, n - 1); i0 = td.astype(int); i1 = np.minimum(i0 + 1, n - 1); u = (td - i0)[:, None]; fd = curve(keys, 3, n); pn = curve(keys, 4, n); fd, pn = unit(fd[i0] * (1 - u) + fd[i1] * u), unit(pn[i0] * (1 - u) + pn[i1] * u); ha = basis(w3(fd), -w3(pn), g)
        for b, q in ((side + 'Arm', ua), (side + 'ForeArm', fa), (side + 'Hand', ha)):
            D[:, BI[b]] = qslerp(D[:, BI[b]], qcont(q), W[:, None])
    for k in range(1, 14): D[:, k] = qnorm(gf(qcont(D[:, k]), .7, axis=0))
    o.D = D; return o
# ---------- 常用手勢 ----------
DN, FW, BK, OUT, IN, UPV = (0, -1, 0), (0, 0, 1), (0, 0, -1), (1, 0, 0), (-1, 0, 0), (0, 1, 0)
HANG = lambda f: (f, (.16, -.86, .22), (.35, -.1, -1), (0, -.9, .45), (-1, -.1, .1))     # 自然垂在身側、手肘微彎
SWING = lambda f: (f, (.16, -.74, -.46), (.4, .2, -1), (0, -.8, -.6), (-.9, -.2, .3))    # 下蹲時往後擺
RISE = lambda f: (f, (.08, -.38, .66), (.5, -.6, -.6), (0, .2, .98), (-.9, 0, .2))       # 往前往上帶
def tip(o, off, apex, land, hitl=1):   # 跳球：右手直直往上、指尖撥球；左手先跟著往上帶，再收到肚子前面
    a, b, c = off, apex, land
    R = [HANG(0), SWING(a - 6), RISE(a - 2), (a + 1, (.05, .28, .72), (.7, -.5, -.3), (0, .85, .5), (-.4, .2, .9)), (b - 5, (.02, .90, .30), (.8, .1, -.4), (0, .97, -.15), (0, .1, 1)), (b - 1, (0, .985, .10), (.8, 0, -.5), (0, .95, -.32), (0, .3, .95)), (b + 2, (-.02, .97, .20), (.8, 0, -.5), (-.15, .74, .66), (0, -.66, .74)),
         (b + 5, (.05, .74, .55), (.8, -.3, -.3), (0, .55, .84), (0, -.8, .5)), (c, (.14, .02, .80), (.7, -.7, -.2), (0, .1, 1), (-.3, -.9, .1)), (c + 7, (.18, -.62, .52), (.5, -.3, -.8), (0, -.5, .85), (-.9, -.3, .1)), HANG(c + 16)]
    L = [HANG(0), SWING(a - 6), RISE(a - 2), (a + 1, (.10, .10, .74), (.7, -.6, -.3), (0, .7, .7), (-.7, .1, .6)), (b - 5, (.02, -.20, .70), (.9, -.4, -.2), (-.6, .25, .75), (-.4, -.5, .4)), (b - 1, (-.26, -.52, .44), (1, -.1, -.1), (-.93, .0, .35), (-.1, -.5, -.85)), (b + 4, (-.16, -.56, .48), (1, -.2, -.2), (-.8, -.1, .55), (-.2, -.6, -.75)),
         (c, (.10, -.50, .60), (.8, -.3, -.5), (-.2, -.2, .95), (-.8, -.5, 0)), (c + 7, (.18, -.70, .42), (.5, -.2, -.8), (0, -.6, .8), (-.9, -.3, .1)), HANG(c + 16)]
    return author(o, R, L, roll=[(0, 0), (a, 0), (b - 3, 9), (b + 3, 9), (c, 0)], twist=[(0, 0), (a - 4, -6), (b - 2, 16), (b + 4, 12), (c + 4, 0)], shR=[(0, 0), (a, 6), (b - 3, 24), (b + 3, 22), (c, 0)], shL=[(0, 0), (b, -8), (c, 0)], w=[(0, .4), (4, 1), (c + 8, 1), (c + 16, .3)])
def swat(o, off, apex, land, wide=0):   # 火鍋：手先舉高、伸直、在最高點把球往前撥掉；另一隻手放低保持平衡
    a, b, c = off, apex, land
    R = [(0, (.10, .02, .74), (.7, -.7, -.2), (0, .8, .6), (-.3, .2, .95)), (a - 5, (.12, -.10, .72), (.7, -.7, -.3), (0, .75, .65), (-.3, .2, .95)), (a, (.10, .50, .56), (.8, -.4, -.3), (0, .95, .2), (-.1, .1, 1)), (b - 4, (.08, .95, .14), (.9, 0, -.3), (0, .97, -.24), (0, .2, 1)), (b - 1, (.05, .985, .10), (.9, 0, -.3), (0, .92, -.4), (0, .4, .92)), (b + 2, (-.04, .86, .46), (.9, -.1, -.2), (-.1, .45, .9), (0, -.9, .4)),
         (b + 6, (-.10, .42, .80), (.8, -.4, -.1), (-.1, .0, 1), (0, -1, .1)), (c, (.06, -.16, .84), (.7, -.7, -.2), (0, -.2, 1), (-.4, -.9, 0)), (c + 7, (.18, -.66, .48), (.5, -.3, -.8), (0, -.6, .8), (-.9, -.3, .1)), HANG(c + 16)]
    L = [(0, (.28, -.44, .56), (.7, -.4, -.6), (0, .1, 1), (-.6, -.7, .3)), (a - 5, (.24, -.52, .40), (.6, -.3, -.8), (0, -.2, 1), (-.7, -.6, .2)), (a, (.30, -.16, .62), (.7, -.6, -.4), (.1, .3, .95), (-.5, -.6, .5)), (b - 3, (.62, -.34, .28), (.3, -.4, -.9), (.8, -.1, .5), (-.1, -1, 0)), (b + 3, (.70, -.46, .06), (.2, -.3, -.9), (.9, -.2, .3), (0, -1, -.1)), (c, (.52, -.56, .30), (.4, -.3, -.9), (.6, -.2, .75), (-.2, -1, 0)), (c + 7, (.24, -.70, .40), (.5, -.2, -.8), (.1, -.6, .8), (-.9, -.4, .1)), HANG(c + 16)]
    return author(o, R, L, roll=[(0, 0), (a, 0), (b - 3, 10), (b + 2, 8), (c, 0)], twist=[(0, 0), (a, -4), (b - 3, 8), (b + 4, 24), (c + 4, 4), (c + 12, 0)], pitch=[(0, 0), (b - 2, -5), (b + 5, 8), (c + 6, 0)], shR=[(0, 0), (a, 8), (b - 3, 24), (b + 3, 16), (c, 0)], shL=[(0, 0), (b, -5), (c, 0)], w=[(0, .5), (4, 1), (c + 8, 1), (c + 16, .3)])
CHIN = lambda f: (f, (-.13, -.13, .52), (1, .22, .02), (-.12, .92, .30), (-.95, .05, -.05))   # 球在下巴前，手指朝上、手肘往外撐
def chin(o, grab, end):   # 真人籃板片段：抓到球之後把球扯到下巴前
    K = [CHIN(0), CHIN(end)]; return author(o, K, K, w=[(0, 0), (grab + 1.5, 0), (grab + 7, 1), (max(end, grab + 8), 1)], drag=0)
def board(o, off, grab, land, end):   # 籃板：雙手張開往上、最高點抓球、扯到下巴前、手肘撐開落地
    a, g, c = off, grab, land; RD = (0, (.12, .10, .62), (.9, -.6, -.1), (0, .95, .3), (-.35, .1, .95))
    up = lambda f, x, y, z: (f, (x, y, z), (1, .05, -.15), (-.10, .97, .1), (-.80, .05, .45)); chin = CHIN
    K = [RD, (a - 5, (.14, -.14, .62), (.8, -.8, -.2), (0, .9, .4), (-.35, .1, .95)), (a, (.10, .52, .52), (.9, -.3, -.2), (0, .95, .2), (-.4, .1, .9)), up(g - 3, .02, .95, .22), up(g, -.10, .955, .22), up(g + 1, -.11, .93, .24), (g + 4, (-.12, .60, .46), (1, .1, 0), (-.12, .95, .2), (-.9, .05, .2)), chin(g + 8), chin(c + 4), chin(max(end, c + 6))]
    return author(o, K, K, pitch=[(0, 0), (g - 2, -6), (g + 4, 0), (g + 8, 6), (c + 8, 4)], shR=[(0, 0), (g - 3, 18), (g + 1, 18), (g + 7, 6), (c + 8, 0)], shL=[(0, 0), (g - 3, 18), (g + 1, 18), (g + 7, 6), (c + 8, 0)], w=[(0, .5), (4, 1), (o.D.shape[0], 1)])
if __name__ == '__main__':
    import sys, cv2; from sheet import DB, rows; db = DB(); R = []
    J = dict(tip=('gb3', tip), swat=('gb3', swat), tip2=('grb2', tip), swat2=('grb2', swat), swat3=('jp1', swat), tip3=('jp1', tip), board=('grb2', board))
    for k in sys.argv[2:]:
        n, fn = J[k]; c, i = db.clip(n); a, b, e = i['off'], i['apex'], i['land']; o = fn(c, a, i.get('grab', b), e, len(c.D)) if fn is board else fn(c, a, b, e); fr = [int(x) for x in np.linspace(max(0, a - 12), min(len(c.D) - 1, e + 14), 16)]; R += rows(o, fr, k)
    cv2.imwrite(sys.argv[1], np.vstack(R))
