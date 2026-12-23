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
def order(keys):   # 依時間排好，時間重複的只留後面那個
    K = {}
    for k in keys: K[round(float(k[0]), 3)] = k
    return [K[f] for f in sorted(K)]
def curve(keys, i, n, dirn=False):   # 關鍵格 → 每格數值（單調三次，不會衝過頭）
    keys = order(keys)
    f = np.array([k[0] for k in keys], float); v = np.array([k[i] for k in keys], float); t = np.arange(n); t = np.clip(t, f[0], f[-1]); r = PI(f, v)(t) if len(f) > 1 else np.repeat(v, n, 0); return unit(r) if dirn else r
def scal(keys, n): keys = order(keys); f = np.array([k[0] for k in keys], float); v = np.array([k[1] for k in keys], float); return PI(f, v)(np.clip(np.arange(n), f[0], f[-1]))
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
def tip(o, off, apex, land, v=0):   # 跳球：側身對著對手，右肩（內側）靠中線。手先往後擺 → 貼著身體往上帶 → 右手整條伸直在最高點用指尖撥，手腕跟前臂一直線；左手往下壓保持平衡
    a, b, c = off, apex, land; BK_ = lambda f: (f, (.22, -.78, -.24), (.5, .1, -.85), (.05, -.85, -.5), (-.92, -.1, .25)); HP = lambda f: (f, (.20, -.80, .14), (.5, -.1, -.85), (0, -.72, .69), (-.92, 0, .2)); END = lambda f: (f, (.22, -.55, .42), (.7, -.4, -.6), (-.1, -.1, .98), (-.75, -.6, .2))
    R = [(0, (.20, -.34, .48), (.75, -.5, -.45), (-.12, .30, .95), (-.55, -.70, .40)), (a - 11, (.21, -.40, .44), (.75, -.5, -.45), (-.12, .15, .98), (-.6, -.70, .30)), BK_(a - 7), HP(a - 3.4), (a - 1, (.15, -.30, .50), (.70, -.55, -.45), (-.05, .62, .78), (-.75, -.1, .6)), (a + 1.5, (.10, .38, .38), (.74, -.35, .55), (0, .97, .22), (-.3, .1, .95)), (a + 4, (.05, .86, .20), (.9, .0, .42), (0, .99, .08), (-.15, .1, .98)), (b - 2, (.0, .975, .08), (.9, .0, .3), (0, 1, .0), (-.1, .05, .99)), (b, (-.02, .985, .06), (.9, 0, .3), (-.05, 1, .02), (-.2, .0, .98)),
         (b + 2, (-.06, .965, .10), (.9, 0, .3), (-.42, .88, .22), (-.50, -.42, .75)), (b + 5, (.05, .66, .50), (.8, -.3, .3), (-.2, .62, .76), (-.3, -.7, .6)), (c, (.20, -.10, .60), (.75, -.5, -.4), (-.05, .2, .97), (-.5, -.8, .2)), END(c + 7), HANG(c + 16)]
    if v: L2 = [(b - 2, (.12, -.24, .52), (.9, -.3, -.3), (-.86, .12, .50), (.10, -.55, -.83)), (b + 1, (.10, -.36, .48), (.9, -.2, -.3), (-.90, .02, .42), (.10, -.55, -.83)), (c, (.22, -.36, .52), (.8, -.4, -.4), (-.3, .1, .95), (-.4, -.85, .1))]   # 前臂收在肚子前面
    else: L2 = [(b - 2, (.42, -.40, .28), (.3, .1, -.95), (.32, -.46, .83), (-.2, -.90, -.35)), (b + 1, (.46, -.58, .06), (.2, .1, -.97), (.34, -.80, .49), (-.55, -.30, .20)), (c, (.40, -.40, .40), (.5, -.2, -.85), (.15, -.1, .98), (-.3, -.93, .0))]   # 手臂往外往下壓
    L = [(0, (.24, -.42, .42), (.75, -.45, -.5), (-.12, .15, .98), (-.6, -.72, .25)), (a - 11, (.23, -.46, .38), (.75, -.45, -.5), (-.12, .0, .98), (-.65, -.70, .2)), BK_(a - 7), HP(a - 3.4), (a - 1, (.17, -.30, .49), (.70, -.55, -.45), (-.05, .58, .80), (-.75, -.1, .6)), (a + 1.5, (.17, .10, .54), (.74, -.6, .1), (-.05, .9, .42), (-.4, -.1, .9)), (a + 4, (.24, -.06, .54), (.7, -.6, -.2), (-.1, .45, .88), (-.4, -.75, .4))] + L2 + [END(c + 7), HANG(c + 16)]
    return author(o, R, L, roll=[(0, 0), (a, 0), (b - 3, 10), (b + 3, 9), (c, 0)], twist=[(0, 0), (a - 4, -4), (b - 2, 9), (b + 3, 14), (c + 4, 0)], pitch=[(0, 0), (a, 0), (b - 3, -7), (b + 2, -5), (c, 0)], shR=[(0, 0), (a, 6), (b - 3, 26), (b + 3, 22), (c, 0)], shL=[(0, 0), (b, -9), (c, 0)], w=[(0, .7), (2, 1), (c + 8, 1), (c + 16, .3)])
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
# ---------- 運球招式：腳步是真人／生成的變向，手依照教學重編（球貼著手、壓低、快速換手） ----------
def hands(o, R=None, L=None, roll=None, twist=None, pitch=None, w=None, low=None, drag=.6):
    """手腕目標：(往外側, 往前, 離地高度) 公尺，原點＝骨盆正下方、方向＝胸口朝向（平滑過）；手肘、手指、掌心方向同 author；low＝骨盆再壓低多少"""
    D = o.D.copy(); n = len(D); up = np.array([0, 1.0, 0]); W = np.ones(n) if w is None else scal(w, n)
    if low is not None:   # 再蹲低一點：骨盆下降、腳留在原地
        P = fkD(D, o.hips); o.hips = o.hips.copy(); o.hips[:, 1] -= scal(low, n)
        for s in 'LR': D = leg_ik(D, o.hips, s, P[:, BI[s + 'Foot']])
    def frame(): h = gf(np.unwrap(np.arctan2(*(qrot(D[:, BI['UpperChest']], np.broadcast_to(np.array([0, 0, 1.0]), (n, 3)))[:, [0, 2]].T))), 3); return np.stack([np.sin(h), 0 * h, np.cos(h)], 1), np.stack([np.cos(h), 0 * h, -np.sin(h)], 1)
    fw, lt = frame(); turn = lambda ax, ang: np.concatenate([ax * np.sin(ang / 2)[:, None], np.cos(ang / 2)[:, None]], 1)
    for keys, ax in ((roll, fw), (twist, np.broadcast_to(up, (n, 3))), (pitch, lt)):
        if keys is None: continue
        a = np.radians(scal(keys, n)); cum = 0
        for b, s in zip(CHAIN, (.3, .35, .35)): cum += s; D[:, BI[b]] = qnorm(qmul(turn(ax, a * cum), D[:, BI[b]]))
        for b in UP: D[:, BI[b]] = qnorm(qmul(turn(ax, a), D[:, BI[b]]))
    fw, lt = frame(); G = o.hips * [1, 0, 1]
    for side, keys in (('L', L), ('R', R)):
        if keys is None: continue
        g = 1 if side == 'L' else -1; w3 = lambda v: lt * (v[:, :1] * g) + up * v[:, 1:2] + fw * v[:, 2:3]; P = fkD(D, o.hips); S = P[:, BI[side + 'Arm']]; v = curve(keys, 1, n); T = G + lt * (v[:, :1] * g) + fw * v[:, 1:2] + up * v[:, 2:3]; d = T - S; dist = np.clip(np.linalg.norm(d, axis=1, keepdims=True), .16, AL * .985); d = unit(d)
        pole = w3(curve(keys, 2, n)); pole = unit(pole - d * np.sum(pole * d, 1, keepdims=True)); x = (A1 * A1 - A2 * A2 + dist * dist) / (2 * dist); h = np.sqrt(np.maximum(0, A1 * A1 - x * x)); E = d * x + pole * h; nrm = np.cross(d, pole) if side == 'L' else np.cross(pole, d); ua, fa = basis(E, nrm, g), basis(d * dist - E, nrm, g)
        td = np.clip(np.arange(n) - drag, 0, n - 1); i0 = td.astype(int); i1 = np.minimum(i0 + 1, n - 1); u = (td - i0)[:, None]; fd, pn = curve(keys, 3, n), curve(keys, 4, n); fd, pn = unit(fd[i0] * (1 - u) + fd[i1] * u), unit(pn[i0] * (1 - u) + pn[i1] * u); ha = basis(w3(fd), -w3(pn), g)
        kw = W if side not in getattr(o, 'hw', {}) else scal(o.hw[side], n)
        for b, q in ((side + 'Arm', ua), (side + 'ForeArm', fa), (side + 'Hand', ha)): D[:, BI[b]] = qslerp(D[:, BI[b]], qcont(q), kw[:, None])
    for k in range(1, 14): D[:, k] = qnorm(gf(qcont(D[:, k]), .6, axis=0))
    o.D = D; return o
EB = (.55, -.05, -.85)   # 手肘：往後、微微往外
TOP, DNF = (0, -1, .08), (.05, -.30, .95)   # 手掌壓在球上、手指朝前
H = lambda f, x, z, y, pn=TOP, fd=DNF, el=EB: (f, (x, z, y), el, fd, pn)
def mirror(o):   # 左右對調
    M = [BI[b] for b in BONES]; D = o.D[:, MIRROR] * np.array([1, -1, -1, 1.0]); o.D = D; o.hips = o.hips * [-1, 1, 1]; o.K = o.K[:, ::-1].copy(); return o
def shift(o, keys):   # 騰空時把人往左多帶一點（腳離地才移，不會滑步）
    n = len(o.D); hd = heading(o.D)[int(keys[0][0])]; lt = np.array([np.cos(hd), 0, -np.sin(hd)]); o.hips = o.hips + scal(keys, n)[:, None] * lt; return o
def cx1(o, a0=84):   # 站著／慢速：往右踏一大步、肩膀沉下去騙人，球壓低快速換到左手，往左邊炸出去
    a = lambda f: (f - a0) / 2
    R = [H(a(84), .30, .32, .82), H(a(92), .40, .36, .60), H(a(99), .47, .33, .60), H(a(106), .52, .30, .60), H(a(113), .55, .24, .74, (-.45, -.9, 0)), H(a(118), .50, .26, .64, (-.8, -.6, 0)), H(a(122), .32, .34, .44, (-.85, -.5, 0), (0, -.55, .8)), H(a(128), .06, .40, .42, (-.6, -.75, .1), (-.5, -.4, .75)),
         H(a(138), .10, .30, .86, (-.2, -.6, .8), (-.7, .35, .6), (.8, -.5, -.3)), H(a(150), .22, .22, .98, (-.4, -.6, .6), (-.4, .4, .8), (.8, -.5, -.5)), H(a(164), .26, .0, .92, (-.9, -.3, .1), (0, -.3, .95)), H(a(178), .24, -.2, .86, (-.9, -.3, .1), (0, -.7, .7))]
    L = [H(a(84), .34, .26, 1.02, (-.4, -.7, .5), (0, .1, 1)), H(a(106), .36, .30, 1.0, (-.4, -.6, .6), (-.1, .2, 1)), H(a(116), .33, .36, .72, (-.8, -.3, .3), (0, -.4, .9)), H(a(126), .30, .40, .46, (-.95, .1, .1), (0, -.75, .65)), H(a(136), .40, .36, .44, (-.9, -.35, 0), (0, -.7, .7)), H(a(138), .43, .35, .47, (-.8, -.6, 0), (0, -.6, .8)), H(a(145), .50, .34, .70, (-.25, -.95, 0)), H(a(151), .48, .46, .60),
         H(a(160), .44, .48, .66), H(a(170), .40, .46, .70), H(a(179), .38, .40, .92), H(a(186), .36, .46, .78), H(a(197), .36, .46, .80), H(a(208), .36, .44, .82), H(a(220), .36, .38, .98)]
    n = len(o.D); o.hw = {'R': [(0, 1), (a(156), 1), (a(172), 0), (n, 0)], 'L': [(0, .3), (a(98), .7), (a(108), 1), (n, 1)]}
    return hands(o, R, L, roll=[(0, 0), (a(98), -7), (a(114), -11), (a(128), 2), (a(146), 9), (a(172), 0)], twist=[(0, 0), (a(104), -8), (a(116), -10), (a(132), 10), (a(150), 6), (a(172), 0)], pitch=[(0, 4), (a(108), 10), (a(150), 8), (a(180), 0)])
def cx2(o, a0=0, dt=0):   # 跑動中：右腳往外一踩、身體往右騙，換手的同時整個人往左跨出去
    a = lambda f: (f + dt - a0) / 2
    R = [H(a(0), .30, .34, .84), H(a(10), .40, .32, .80, (-.2, -.95, 0)), H(a(17), .50, .24, .74, (-.55, -.85, 0)), H(a(22), .48, .28, .60, (-.85, -.5, 0)), H(a(25), .32, .38, .46, (-.85, -.5, 0), (0, -.55, .8)), H(a(31), .06, .44, .44, (-.6, -.75, .1), (-.5, -.4, .75)), H(a(41), .10, .32, .90, (-.2, -.6, .8), (-.7, .35, .6), (.8, -.5, -.3)), H(a(54), .24, .16, .98, (-.4, -.6, .6), (-.3, .3, .9)), H(a(66), .24, -.1, .90, (-.9, -.3, .1), (0, -.5, .85))]
    L = [H(a(0), .30, .10, 1.0, (-.9, -.3, .2), (0, .2, 1)), H(a(16), .32, .32, .92, (-.6, -.5, .5), (0, .0, 1)), H(a(28), .28, .42, .52, (-.95, .1, .1), (0, -.7, .7)), H(a(38), .40, .38, .46, (-.9, -.35, 0), (0, -.7, .7)), H(a(41), .44, .37, .50, (-.8, -.6, 0), (0, -.6, .8)), H(a(48), .50, .34, .76, (-.25, -.95, 0)), H(a(54), .46, .46, .66), H(a(64), .42, .50, .72), H(a(74), .40, .48, .76), H(a(84), .38, .42, .96), H(a(92), .36, .44, .84)]
    n = len(o.D); o.hw = {'R': [(0, .6), (a(6), 1), (a(48), 1), (a(62), 0), (n, 0)], 'L': [(0, 0), (a(8), .4), (a(18), 1), (n, 1)]}
    return hands(o, R, L, low=[(0, .0), (a(16), .07), (a(30), .07), (a(46), .04), (a(62), 0)], roll=[(0, 0), (a(12), -9), (a(23), -14), (a(34), 4), (a(46), 11), (a(62), 0)], twist=[(0, 0), (a(14), -10), (a(23), -12), (a(36), 12), (a(50), 6), (a(64), 0)], pitch=[(0, 0), (a(16), 8), (a(44), 8), (a(64), 0)])
def cdb(o, a0=62):   # 連續兩次換手（右→左→右）再往右邊切
    a = lambda f: (f - a0) / 2
    R = [H(a(62), .44, .30, .82), H(a(74), .52, .26, .84, (-.3, -.95, 0)), H(a(84), .50, .28, .66, (-.8, -.6, 0)), H(a(88), .32, .38, .44, (-.85, -.5, 0), (0, -.55, .8)), H(a(95), .06, .42, .42, (-.6, -.75, .1), (-.5, -.4, .75)), H(a(106), .22, .34, .80, (-.6, -.5, .6), (-.3, .2, .9)), H(a(118), .28, .38, .56, (-.95, .1, .1), (0, -.7, .7)), H(a(130), .38, .36, .44, (-.9, -.35, 0), (0, -.7, .7)), H(a(134), .44, .34, .52, (-.8, -.6, 0), (0, -.6, .8)), H(a(144), .52, .30, .78, (-.2, -.97, 0)), H(a(152), .50, .40, .62), H(a(162), .46, .44, .68), H(a(172), .42, .44, .74), H(a(182), .40, .40, .94), H(a(190), .38, .46, .80), H(a(201), .36, .46, .82), H(a(212), .36, .42, .86), H(a(228), .36, .36, 1.0)]
    L = [H(a(62), .34, .24, 1.0, (-.4, -.7, .5), (0, .1, 1)), H(a(78), .32, .36, .78, (-.8, -.3, .3), (0, -.3, .9)), H(a(92), .32, .40, .46, (-.95, .1, .1), (0, -.75, .65)), H(a(102), .42, .36, .46, (-.8, -.6, 0), (0, -.6, .8)), H(a(110), .48, .32, .66, (-.5, -.85, 0)), H(a(115), .46, .32, .60, (-.85, -.5, 0)), H(a(119), .30, .38, .44, (-.85, -.5, 0), (0, -.55, .8)), H(a(126), .06, .42, .42, (-.6, -.75, .1), (-.5, -.4, .75)), H(a(138), .14, .30, .88, (-.2, -.6, .8), (-.7, .35, .6), (.8, -.5, -.3)), H(a(156), .26, .16, .96, (-.4, -.6, .6), (-.3, .3, .9)), H(a(174), .24, -.1, .88, (-.9, -.3, .1), (0, -.5, .85))]
    n = len(o.D); o.hw = {'L': [(0, .6), (a(76), 1), (a(152), 1), (a(170), 0), (n, 0)], 'R': [(0, 1), (n, 1)]}
    return hands(o, R, L, roll=[(0, -4), (a(80), -10), (a(104), 9), (a(118), 8), (a(136), -10), (a(160), -6), (a(180), 0)], twist=[(0, 0), (a(82), -10), (a(104), 10), (a(118), 10), (a(136), -10), (a(166), 0)], pitch=[(0, 6), (a(150), 6), (a(176), 0)])
def splice(o, i0, i1, w=5):   # 把中間站太久的一段剪掉：i0 之後直接接到 i1（前後 w 格疊化）
    n = len(o.D); A, B = o.D[:i0 + w], o.D[i1 - w:]; k = 2 * w; u = (np.arange(k) + .5)[:, None] / k; u = u * u * (3 - 2 * u); a = np.arange(i0 - w, i0 + w); b = np.arange(i1 - w, i1 + w)
    D = np.concatenate([o.D[:i0 - w], qslerp(o.D[a], o.D[b], u[:, None]), o.D[i1 + w:]]); H_ = np.concatenate([o.hips[:i0 - w], o.hips[a] * (1 - u) + o.hips[b] * u, o.hips[i1 + w:]]); K = np.concatenate([o.K[:i0 - w], o.K[a] & o.K[b], o.K[i1 + w:]]); o.D, o.hips, o.K = D, H_, K; return o
def reverse(o): o.D, o.hips, o.K = o.D[::-1].copy(), o.hips[::-1].copy(), o.K[::-1].copy(); return o
def hs1(o):   # 猶豫步：跑到一半急停、身體挺起來像要投籃，再壓低加速
    R = [H(0, .32, .40, .92), H(4, .34, .44, .72), H(8, .36, .40, .76), H(13, .38, .34, .84), H(19, .38, .32, 1.06, (-.35, -.93, 0)), H(25, .36, .32, 1.10, (-.4, -.9, 0)), H(30, .34, .38, .96), H(34, .34, .46, .68), H(39, .34, .44, .72), H(44, .34, .44, .78), H(50, .34, .38, 1.0), H(55, .34, .46, .80), H(62, .34, .44, .86)]
    L = [H(0, .28, .10, 1.0, (-.9, -.3, .2), (0, .2, 1)), H(12, .28, .26, 1.08, (-.7, -.2, .6), (0, .4, .9)), H(20, .14, .36, 1.22, (-.8, .1, .5), (-.2, .75, .6)), H(26, .12, .36, 1.24, (-.8, .1, .5), (-.2, .75, .6)), H(33, .28, .20, 1.0, (-.9, -.3, .2), (0, .2, 1)), H(42, .28, 0, .95, (-.9, -.3, .2), (0, -.2, 1))]
    n = len(o.D); o.hw = {'R': [(0, .5), (3, 1), (n, 1)], 'L': [(0, 0), (6, .5), (12, 1), (32, 1), (42, 0), (n, 0)]}
    return hands(o, R, L, low=[(0, 0), (8, .03), (16, .0), (26, 0), (33, .06), (42, .03), (54, 0)], pitch=[(0, 0), (14, -4), (25, -5), (34, 10), (46, 6), (56, 0)], twist=[(0, 0), (20, -8), (28, -6), (36, 0)])
def leg_to(D, hips, side, tgt, pole, w):   # 腳踝放到 tgt、膝蓋朝 pole；w＝每格權重（0 照原動作）
    iu, il, ift = BI[side + 'UpLeg'], BI[side + 'Leg'], BI[side + 'Foot']; n = len(D); B = lambda v: np.broadcast_to(np.array(v, float), (n, 3)); Ph = hips + qrot(D[:, 0], B(OFF[iu])); a, b = np.linalg.norm(OFF[il]), np.linalg.norm(OFF[ift]); d = tgt - Ph; ds = np.clip(np.linalg.norm(d, axis=1, keepdims=True), .15, (a + b) * .9985); dh = unit(d); x = (a * a - b * b + ds * ds) / (2 * ds); h = np.sqrt(np.maximum(a * a - x * x, 0))
    Pk = Ph + qrot(D[:, iu], B(OFF[il])); off = Pk - Ph; off = unit(off - dh * np.sum(off * dh, 1, keepdims=True) + 1e-6); po = np.broadcast_to(pole, (n, 3)); po = unit(po - dh * np.sum(po * dh, 1, keepdims=True)); W = w[:, None]; po = unit(off * (1 - W) + po * W); K = Ph + dh * x + po * h; D = D.copy()
    D[:, iu] = qnorm(qmul(qbetween(qrot(D[:, iu], B([0, -1, 0])), K - Ph), D[:, iu])); z = qrot(D[:, iu], B([0, 0, 1])); ax = unit(K - Ph); f = unit(po - ax * np.sum(po * ax, 1, keepdims=True)); z = unit(z - ax * np.sum(z * ax, 1, keepdims=True)); ang = np.arctan2(np.sum(np.cross(z, f) * ax, 1), np.sum(z * f, 1)) * w
    D[:, iu] = qnorm(qmul(np.concatenate([ax * np.sin(ang / 2)[:, None], np.cos(ang / 2)[:, None]], 1), D[:, iu])); A = Ph + dh * ds; sh = unit(A - K); fz = unit(f - sh * np.sum(f * sh, 1, keepdims=True)); qs = rotmat_q(unit(np.cross(-sh, fz)), -sh, fz); D[:, il] = qslerp(qnorm(qmul(qbetween(qrot(D[:, il], B([0, -1, 0])), A - K), D[:, il])), qcont(qs), W); return D
def sbk(o):   # 後撤步：左腳頂住往後跳開 → 右腳先落地、左腳跟上併成與肩同寬的蹲低姿勢，左手擋開防守者，球大力一拍拉回右側
    n = len(o.D); hd0 = heading(o.D)[14]; hd1 = heading(o.D)[-1]; fw = np.array([np.sin(hd1), 0, np.cos(hd1)]); lt = np.array([np.cos(hd1), 0, -np.sin(hd1)]); P = fkD(o.D, o.hips); up = np.array([0, 1.0, 0])
    ra = P[18, BI['RFoot']].copy(); ha = P[:, BI['LFoot']].copy(); land = ra + lt * .40 + fw * .10; land[1] = .145; dl = P[3, BI['LFoot'], 1] - .145; ha[:, 1] -= dl   # 左腳落點（這段生成動作的左腳整體偏高，一起放低）
    a, b = 11, 18; tk = np.clip((np.arange(n) - a) / (b - a), 0, 1); u = tk * tk * (3 - 2 * tk); la = ha * (1 - u[:, None]) + land * u[:, None]; la[:, 1] = np.where(np.arange(n) < b, np.maximum(ha[:, 1] * (1 - u) + land[1] * u, land[1]), land[1])
    c = 14; v0 = (o.hips[c] - o.hips[c - 2]) / 2; H1 = (ra + land) / 2 - fw * .10; T = 9.0; hp = o.hips.copy()   # 骨盆：順著往後的速度滑過腳上方後停住，膝蓋吸收
    for k in range(c, n):
        t = min(1, (k - c) / T); h00, h10, h01 = 2 * t ** 3 - 3 * t ** 2 + 1, t ** 3 - 2 * t ** 2 + t, -2 * t ** 3 + 3 * t ** 2; hp[k] = o.hips[c] * h00 + v0 * T * h10 + H1 * h01
    hp[:, 1] = np.where(np.arange(n) < c, o.hips[:, 1], PI([c - 1, c, c + 3, c + 6, c + 10, n + 2], [o.hips[c - 1, 1], o.hips[c, 1], .775, .745, .77, .80])(np.clip(np.arange(n), c - 1, n)))
    rt = P[:, BI['RFoot']].copy(); tq = np.clip((np.arange(n) - 13) / 4, 0, 1)[:, None]; tq = tq * tq * (3 - 2 * tq); fr = P[16, BI['RToe']] - np.array([np.sin(hd1 - .20), 0, np.cos(hd1 - .20)]) * float(np.hypot(OFF[BI['RToe']][0], OFF[BI['RToe']][2])); fr[1] = .145; rt = rt * (1 - tq) + fr * tq; rt[18:] = fr; sw = np.clip((np.arange(n) - 10) / 7, 0, 1); sw = sw * sw * (3 - 2 * sw); D = leg_to(o.D, hp, 'R', rt, fw - lt * .25, sw * .8); D = leg_to(D, hp, 'L', la, fw + lt * .25, sw)
    # 腳掌：落地後放平（右腳先、左腳後），腳尖微微朝外；踩著時腳踝固定在 14.5 公分高
    for sd, a0, a1, ya in (('R', 13, 17, hd1 - .20), ('L', 12, 18, hd1 + .22)):
        w = np.clip((np.arange(n) - a0) / (a1 - a0), 0, 1); w = w * w * (3 - 2 * w); fl = np.broadcast_to(np.array([0, np.sin(ya / 2), 0, np.cos(ya / 2)]), (n, 4)).copy()
        for b_ in (sd + 'Foot', sd + 'Toe'):
            if b_ in BI and BI[b_] < D.shape[1]: D[:, BI[b_]] = qslerp(D[:, BI[b_]], qcont(fl), w[:, None])
    o.D, o.hips = D, hp; o.K = o.K.copy(); o.K[c:, 1] = True; o.K[b:, 0] = True; o.K[8:b, 0] = False
    R = [H(0, .30, .36, .84), H(3, .34, .46, .66), H(7, .40, .36, .74), H(11, .44, .20, .80), H(15, .42, .10, .82, (-.4, -.9, 0)), H(20, .34, .20, .86, (-.45, -.88, 0)), H(25, .28, .30, .88)]
    L = [H(0, .26, .28, 1.02, (-.5, -.3, .8), (-.3, .4, .9)), H(5, .20, .44, 1.12, (-.3, -.2, .9), (-.5, .5, .7)), H(10, .24, .42, 1.10, (-.4, -.3, .85), (-.4, .4, .8)), H(17, .28, .30, 1.0, (-.7, -.4, .5), (-.1, .2, .95)), H(24, .22, .30, .98, (-.9, -.2, .3), (0, .1, 1))]
    return hands(o, R, L, pitch=[(0, 6), (5, 0), (11, -6), (18, 6), (24, 4)], twist=[(0, 0), (6, 10), (14, 6), (22, 0)])
def post(o, back):   # 背框單打：背對籃框、寬站蹲低，遠離防守者那隻手低運球，另一隻手橫在身後頂住人；back＝一步一步往後頂，否則原地晃肩
    n = len(o.D); hd = heading(o.D)[0]; fw = np.array([np.sin(hd), 0, np.cos(hd)]); lt = np.array([np.cos(hd), 0, -np.sin(hd)]); up = np.array([0, 1.0, 0]); O = o.hips[0] * [1, 0, 1]; t = np.arange(n); yq = lambda a: np.array([0, np.sin(a / 2), 0, np.cos(a / 2)])
    if back:   # (格, 前後) 每 18 格一步：後腳先退 → 身體往後頂 → 前腳跟上
        rf = [(0, -.02), (1, -.02), (7, -.40), (18, -.40), (19, -.40), (25, -.74), (n, -.74)]; lf = [(0, .10), (9, .10), (16, -.28), (27, -.28), (34, -.62), (n, -.62)]
        hz = [(0, .02), (4, -.03), (10, -.30), (13, -.27), (18, -.36), (22, -.41), (28, -.66), (31, -.63), (n, -.72)]; hy = [(0, .80), (5, .77), (10, .75), (15, .79), (18, .80), (23, .77), (28, .75), (33, .79), (n, .80)]; hx = [(0, 0), (6, .03), (13, -.02), (18, 0), (24, .03), (31, -.02), (n, 0)]
        air = {'R': ((1, 7), (19, 25)), 'L': ((9, 16), (27, 34))}; pit = [(0, 4), (6, 9), (10, -7), (14, 2), (18, 4), (24, 9), (28, -7), (32, 2), (n, 4)]; tw = [(0, 12), (6, 16), (10, 2), (16, 12), (24, 16), (28, 2), (n, 12)]; rol = [(0, 0), (10, 4), (16, 0), (28, 4), (n, 0)]; rel = (2, 20)
    else:
        rf = [(0, -.02), (n, -.02)]; lf = [(0, .10), (n, .10)]; hz = [(0, .02), (n / 2, 0), (n, .02)]; hy = [(0, .80), (8, .77), (20, .81), (30, .765), (40, .80), (n, .80)]; hx = [(0, 0), (9, -.05), (22, .06), (34, -.03), (n, 0)]; air = {'R': (), 'L': ()}
        pit = [(0, 4), (10, 6), (24, 2), (36, 6), (n, 4)]; tw = [(0, 12), (9, 22), (20, -4), (28, 14), (38, 20), (n, 12)]; rol = [(0, 0), (9, -5), (21, 5), (33, -3), (n, 0)]; rel = (4, 25)
    P0 = fkD(o.D, o.hips); hp = O + lt * scal(hx, n)[:, None] + fw * scal(hz, n)[:, None] + up * scal(hy, n)[:, None]; D = o.D.copy(); K = np.ones((n, o.K.shape[1]), bool) if o.K.ndim > 1 else o.K
    # 骨盆與脊椎朝向固定，只留原本的細微晃動
    dh = gf(np.unwrap(heading(D)), 1.0) - hd; q = np.stack([0 * dh, np.sin(-dh / 2), 0 * dh, np.cos(-dh / 2)], 1)
    for k in range(D.shape[1]): D[:, k] = qnorm(qmul(q, D[:, k]))
    for j, (sd, sg, fz, fx) in enumerate((('L', 1, lf, .33), ('R', -1, rf, .34))):
        a = O + lt * (sg * fx) + fw * scal(fz, n)[:, None]; y = np.full(n, .145); ph = np.zeros(n)
        for u0, u1 in air[sd]: m = (t > u0) & (t < u1); w = (t[m] - u0) / (u1 - u0); y[m] += .055 * np.sin(np.pi * w) ** 1.0; ph[m] = np.sin(np.pi * w) * .22; K[m, j] = False
        a[:, 1] = y; ya = hd + sg * .38; D = leg_to(D, hp, sd, a, fw + lt * sg * .55, np.ones(n)); fl = np.stack([qnorm(qmul(yq(ya)[None], np.array([[np.sin(p_ / 2), 0, 0, np.cos(p_ / 2)]])))[0] for p_ in ph])
        for b_ in (sd + 'Foot', sd + 'Toe'): D[:, BI[b_]] = fl if b_.endswith('Foot') else np.broadcast_to(yq(ya), (n, 4))
    o.D, o.hips, o.K = D, hp, K; r1, r2 = rel
    R = [H(0, .40, .26, .84), H(r1, .43, .32, .66), H(r1 + 3, .43, .28, .70), H(r1 + 6, .42, .24, .80), H(r1 + 10, .41, .22, .82), H(r1 + 14, .40, .26, .88), H(r2 - 1, .42, .30, .72), H(r2, .43, .32, .66), H(r2 + 3, .43, .28, .70), H(r2 + 6, .42, .24, .80), H(r2 + 10, .41, .22, .82), H(n, .40, .26, .84)]
    ARM = lambda f, z=-.06, x=.40, y=1.05: H(f, x, z, y, (-.1, -.25, -1), (.35, .05, -.6), (.95, .05, .25)); L = [ARM(0), ARM(6, .02, .38, 1.02), ARM(10, -.14, .42, 1.08), ARM(17), ARM(24, .02, .38, 1.02), ARM(28, -.14, .42, 1.08), ARM(n)] if back else [ARM(0), ARM(12, -.12, .42, 1.08), ARM(24, .0, .38, 1.03), ARM(36, -.10, .41, 1.07), ARM(n)]
    return hands(o, R, L, pitch=pit, twist=tw, roll=rol)
def noise(n, amp, per, seed):   # 平滑的小晃動：讓站著的人看起來活著
    r = np.random.default_rng(seed); k = max(3, int(n / per) + 3); x = np.linspace(-per, n + per, k); return PI(x, r.uniform(-1, 1, k) * amp)(np.arange(n))
def plant(o, hx, hy, hz, F, tilt=0, seed=1):   # 腳釘在地上、膝蓋彎著的站姿：F＝{'L': [(格, 左右, 前後)], 'R': …, 'toe': 外八角度, 'air': {'L': [(起, 落)]}}
    n = len(o.D); t = np.arange(n); hd = heading(o.D)[0]; fw = np.array([np.sin(hd), 0, np.cos(hd)]); lt = np.array([np.cos(hd), 0, -np.sin(hd)]); up = np.array([0, 1.0, 0]); O = o.hips[0] * [1, 0, 1]; yq = lambda a: np.array([0, np.sin(a / 2), 0, np.cos(a / 2)])
    D = o.D.copy(); dh = gf(np.unwrap(heading(D)), 2) - hd; q = np.stack([0 * dh, np.sin(-dh / 2), 0 * dh, np.cos(-dh / 2)], 1)
    for k in range(D.shape[1]): D[:, k] = qnorm(qmul(q, D[:, k]))
    hp = O + lt * hx[:, None] + fw * hz[:, None] + up * hy[:, None]; K = np.ones((n, 2), bool)
    for j, (sd, sg) in enumerate((('L', 1), ('R', -1))):
        a = O + lt * scal([(k[0], k[1]) for k in F[sd]], n)[:, None] + fw * scal([(k[0], k[2]) for k in F[sd]], n)[:, None]; y = np.full(n, .145)
        for u0, u1 in F.get('air', {}).get(sd, ()): m = (t > u0) & (t < u1); y[m] += .05 * np.sin(np.pi * (t[m] - u0) / (u1 - u0)); K[m, j] = False
        a[:, 1] = y; ya = hd + sg * F.get('toe', .22); D = leg_to(D, hp, sd, a, fw + lt * sg * .32, np.ones(n))
        for b_ in (sd + 'Foot', sd + 'Toe'): D[:, BI[b_]] = np.broadcast_to(yq(ya), (n, 4))
    o.D, o.hips, o.K = D, hp, K; return o
def didle(o, EV):   # 原地運球：膝蓋彎、重心低、球在後腳那側、另一隻手抬在前面護球
    n = len(o.D); t = np.arange(n); b = np.zeros(n)
    for r, c in EV: b += np.exp(-((t - r - 1) / 4.0) ** 2)   # 每次往下拍，身體跟著微微沉一下
    F = {'L': [(0, .23, .17), (92, .23, .17), (100, .27, .22), (n, .27, .22)], 'R': [(0, -.25, -.12), (60, -.25, -.12), (68, -.29, -.15), (138, -.29, -.15), (146, -.25, -.11), (n, -.25, -.11)], 'toe': .26, 'air': {'L': [(92, 100)], 'R': [(60, 68), (138, 146)]}}
    plant(o, noise(n, .035, 38, 3) - .02, .865 - .018 * b + noise(n, .010, 30, 4), .0 + noise(n, .025, 44, 5), F); R = [H(0, .42, .16, .90)]
    for r, c in EV: R += [H(r - 4, .43, .20, .86), H(r, .44, .24, .66), H(r + 3, .44, .21, .70), H(c, .43, .17, .80), H(c + 5, .42, .15, .90)]
    w = noise(n, 1, 34, 6); L = [H(f, .30 + .03 * w[min(n - 1, f)], .34, 1.04 + .04 * w[min(n - 1, f + 7)], (-.5, -.35, .75), (-.35, .45, .8), (.75, -.6, -.3)) for f in range(0, n + 1, 14)]
    return hands(o, R, L, pitch=[(f, 7 + 2.5 * noise(n, 1, 40, 7)[min(n - 1, f)]) for f in range(0, n + 1, 16)], twist=[(f, -11 + 4 * noise(n, 1, 46, 8)[min(n - 1, f)]) for f in range(0, n + 1, 16)], roll=[(f, 2.0 * noise(n, 1, 40, 9)[min(n - 1, f)]) for f in range(0, n + 1, 16)])
def triple(o):   # 三威脅：雙手持球放在身體右側胸腰之間、膝蓋彎，偶爾左腳往前試探一步
    n = len(o.D); F = {'L': [(0, .21, .12), (70, .21, .12), (77, .22, .36), (88, .22, .36), (97, .21, .13), (n, .21, .13)], 'R': [(0, -.24, -.10), (n, -.24, -.10)], 'toe': .2, 'air': {'L': [(70, 77), (88, 97)]}}
    jab = scal([(0, 0), (68, 0), (77, 1), (88, 1), (98, 0), (n, 0)], n); plant(o, noise(n, .03, 42, 13) - .01, .875 - .03 * jab + noise(n, .010, 34, 14), noise(n, .022, 48, 15) + .07 * jab, F)
    bx = -.17 + scal([(0, 0), (30, .02), (52, .13), (66, .02), (78, -.04), (110, .02), (150, .12), (176, .0), (n, 0)], n); bz = .30 + noise(n, .02, 36, 17) + .05 * jab; by = 1.02 + scal([(0, 0), (30, .03), (52, .10), (66, -.02), (78, -.08), (110, .0), (150, .09), (n, 0)], n); ks = range(0, n + 1, 8); g = lambda a, f: float(a[min(n - 1, f)])
    R = [(f, (-g(bx, f) + .13, g(bz, f) - .10, g(by, f) - .01), (.75, -.45, -.5), (.02, .45, .9), (-.85, -.1, .45)) for f in ks]; L = [(f, (g(bx, f) + .115, g(bz, f) - .02, g(by, f) - .03), (.8, -.5, -.3), (-.30, .30, .9), (-.85, .15, -.25)) for f in ks]
    return hands(o, R, L, pitch=[(0, 9), (60, 7), (77, 13), (90, 13), (100, 8), (n, 9)], twist=[(0, 8), (50, 2), (77, 14), (90, 12), (110, 6), (150, 0), (n, 8)])
def stance(o, L=(.23, .17), R=(-.25, -.12), toe=.26):   # 停下來的最後一步踩成運球站姿（兩腳前後左右都打開）：只在腳騰空的時候改落點，落地後固定
    n = len(o.D); t = np.arange(n); hd = heading(o.D)[-1]; lt = np.array([np.cos(hd), 0, -np.sin(hd)]); fw = np.array([np.sin(hd), 0, np.cos(hd)]); P = fkD(o.D, o.hips); D = o.D
    for j, (sd, sg, T) in enumerate((('L', 1, L), ('R', -1, R))):
        k = o.K[:, j]; s = n - 1; F = BI[sd + 'Foot']
        while s > 0 and not k[s]: s -= 1
        while s > 0 and k[s - 1]: s -= 1
        u = s - 1
        while u > 0 and not k[u - 1]: u -= 1
        if s < 4: print('   stance 找不到最後一步', sd, u, s); continue
        if s - u < 7: u = max(1, s - 7)   # 原本只是小碎步，提早抬腳
        w = np.clip((t - u) / (s - u), 0, 1); w = w * w * (3 - 2 * w); d = (o.hips[-1] - P[-1, F]) * [1, 0, 1] + lt * T[0] + fw * T[1]; lift = np.linalg.norm(d) * .22 * np.sin(np.pi * np.clip((t - u) / (s - u), 0, 1)) ** 2
        D = leg_to(D, o.hips, sd, P[:, F] + d * w[:, None] + np.array([0, 1, 0]) * lift[:, None], lt * sg * .4 + fw, w * .6); z = qrot(D[-1:, F], np.array([[0, 0, 1.0]]))[0]; a = (hd + sg * toe - np.arctan2(z[0], z[2]) + np.pi) % (2 * np.pi) - np.pi; q = np.stack([0 * w, np.sin(a * w / 2), 0 * w, np.cos(a * w / 2)], 1)
        for b_ in (sd + 'Foot', sd + 'Toe'): D[:, BI[b_]] = qnorm(qmul(q, D[:, BI[b_]]))
    o.D = D; return o
def dstop(o, EV):   # 運球急停：腳步是真人跑步煞車，手照著拍球；停下來時重心順勢壓低，另一隻手抬到前面
    stance(o); n = len(o.D); v = np.linalg.norm(np.gradient(gf(o.hips[:, [0, 2]], 2, axis=0), axis=0), axis=1) * 30; k0 = int(np.argmax(v < 1.6)) if (v[6:] < 1.6).any() else n - 20; k1 = k0 + 12; m = lambda a, b, f: a + (b - a) * float(np.clip(v[int(np.clip(f, 0, n - 1))] / 3, 0, 1)); R = []
    for r, c in [(EV[0][0] - 20, EV[0][0] - 10)] + EV:
        for f, x, z, y in ((r - 4, (.42, .40), (.18, .28), (.86, .94)), (r, (.44, .42), (.24, .40), (.66, .76)), (r + 3, (.44, .42), (.21, .38), (.70, .80)), (c, (.43, .42), (.17, .32), (.80, .88)), (c + 5, (.42, .40), (.15, .26), (.90, .97))): R.append(H(f, m(*x, f), m(*z, f), m(*y, f)))
    R = [k for k in R if -30 < k[0] < n + 30]; L = [H(0, .30, .20, 1.0, (-.7, -.3, .5), (-.1, .3, .95), (.75, -.5, -.4)), H(k1, .30, .34, 1.05, (-.5, -.35, .75), (-.35, .45, .8), (.75, -.6, -.3)), H(n, .30, .34, 1.04, (-.5, -.35, .75), (-.35, .45, .8), (.75, -.6, -.3))]
    dl = float(o.hips[-1, 1]) - .868; o.hw = {'R': [(0, 1), (n, 1)], 'L': [(0, 0), (max(1, k0 - 6), 0), (k1 + 4, 1), (n + 1, 1)]}
    return hands(o, R, L, low=[(0, 0), (max(1, k0 - 12), .015), (k1, dl * .85), (k1 + 8, dl), (n + 11, dl)], pitch=[(0, 0), (max(1, k0 - 8), -2), (k1, 6), (n + 1, 7)], twist=[(0, 0), (max(1, k0 - 4), 0), (k1 + 6, -11), (n + 7, -11)])

if __name__ == '__main__':
    import sys, cv2; from sheet import DB, rows; db = DB(); R = []
    J = dict(tip=('gb3', tip), swat=('gb3', swat), tip2=('grb2', tip), swat2=('grb2', swat), swat3=('jp1', swat), tip3=('jp1', tip), board=('grb2', board))
    for k in sys.argv[2:]:
        n, fn = J[k]; c, i = db.clip(n); a, b, e = i['off'], i['apex'], i['land']; o = fn(c, a, i.get('grab', b), e, len(c.D)) if fn is board else fn(c, a, b, e); fr = [int(x) for x in np.linspace(max(0, a - 12), min(len(c.D) - 1, e + 14), 16)]; R += rows(o, fr, k)
    cv2.imwrite(sys.argv[1], np.vstack(R))
