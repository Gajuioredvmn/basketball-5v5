# 騰空的身體：軀幹角度、抬膝與後腿用「絕對角度」編排（真人助跑一步起跳上籃／灌籃的樣子），起跳前與落地時接回真人動作
from author import *
def sm(a, b, x): u = np.clip((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u)
def _ax(v, a): return np.concatenate([v * np.sin(a / 2)[:, None], np.cos(a / 2)[:, None]], 1)
def hipyaw(D): v = qrot(D[:, 0], np.broadcast_to(np.array([0, 0, 1.0]), (len(D), 3))); return gf(np.unwrap(np.arctan2(v[:, 0], v[:, 2])), 1.5)
def frame(h): z = 0 * h; return np.stack([np.sin(h), z, np.cos(h)], 1), np.stack([np.cos(h), z, -np.sin(h)], 1), np.broadcast_to(np.array([0, 1.0, 0]), (len(h), 3))   # 前、左、上
# 腿的樣子：(格位置 0＝離地 1＝出手 2＝落地, 大腿往前抬度數, 膝蓋彎度數)
LEG = {
 'drive': (((0, 84, 96), (.35, 92, 100), (1, 66, 84), (2, 26, 34)), ((0, -14, 8), (.35, -20, 24), (1, -12, 34), (2, 6, 16))),    # 標準：前膝高高帶起來、後腿往後伸直
 'tuck': (((0, 80, 104), (.35, 86, 118), (1, 62, 104), (2, 26, 40)), ((0, -14, 10), (.35, -26, 58), (1, -20, 84), (2, 4, 22))),   # 兩腿收起來，後腳跟往屁股勾
 'long': (((0, 74, 78), (.35, 74, 52), (1, 52, 38), (2, 26, 28)), ((0, -16, 8), (.35, -32, 26), (1, -30, 30), (2, 2, 14))),       # 前後腿拉很開，像跨欄一樣滑過去
 'low': (((0, 62, 80), (.35, 58, 82), (1, 38, 60), (2, 20, 28)), ((0, -12, 8), (.35, -14, 16), (1, -6, 18), (2, 6, 14))),         # 膝蓋抬不高，樸實
 'high': (((0, 90, 104), (.35, 104, 118), (1, 92, 112), (2, 30, 44)), ((0, -14, 8), (.35, -16, 14), (1, -8, 18), (2, 6, 16))),    # 膝蓋一直頂在腰上，護住前面
 'bike': (((0, 80, 92), (.35, 78, 74), (1, 14, 38), (2, 14, 22)), ((0, -14, 8), (.35, -18, 40), (1, 34, 66), (2, 22, 26))),       # 空中走路：兩腿換邊
 'kick': (((0, 72, 84), (.35, 60, 88), (1, 28, 84), (2, 20, 34)), ((0, -14, 8), (.35, -24, 34), (1, -36, 62), (2, 2, 18))),       # 後腿往後踢高（反手上籃）
 'pike': (((0, 80, 98), (.35, 78, 104), (1, 74, 62), (2, 24, 34)), ((0, -14, 10), (.35, -26, 74), (1, 40, 58), (2, 10, 20))),     # 灌籃：先往後收，再往前甩
 'spread': (((0, 76, 84), (.35, 70, 66), (1, 58, 54), (2, 22, 34)), ((0, -14, 10), (.35, -28, 62), (1, -30, 78), (2, 2, 20))),    # 灌籃：兩腿大開、後腳勾起來
 'hang': (((0, 78, 96), (.35, 72, 104), (1, 44, 92), (2, 20, 34)), ((0, -14, 10), (.35, -24, 72), (1, -18, 96), (2, 4, 22)))}     # 灌籃：兩個膝蓋都彎著往後收
def posture(o, off, rel, land, lg='drive', lead='R', tp=(-3, 2, 9, 5), ab=(5, 4), w=.9, tw=1.0, leg=1.0, lz=0):
    """tp：軀幹前後傾（離地、中段、出手、落地；前傾＋）；ab：前腿、後腿往外張；lead＝抬膝的那隻腳"""
    D = o.D.copy(); n = len(D); t = np.arange(n, dtype=float); P = fkD(D, o.hips); fw, lt, up = frame(hipyaw(D)); mid = off + (rel - off) * .5; W = sm(off - 4, off + 1.5, t) * (1 - sm(land - .5, land + 7, t)) * tw
    v = P[:, BI['UpperChest']] - P[:, 0]; cur = np.degrees(np.arctan2(np.sum(v * fw, 1), v[:, 1])); tgt = scal([(off - 4, tp[0]), (off, tp[0]), (mid, tp[1]), (rel, tp[2]), (land, tp[3]), (land + 7, tp[3])], n); dl = gf((tgt - cur) * W, 1.2)
    q = _ax(lt, np.radians(dl * .5)); D[:, 0] = qnorm(qmul(q, D[:, 0])); o.D = D; author(o, pitch=[(i, float(dl[i])) for i in range(n)]); D = o.D.copy()   # 骨盆跟著轉一半，腰不會折
    U = lambda x: off + (rel - off) * x if x <= 1 else rel + (land - rel) * (x - 1); wl = sm(off - 1.5, off + 2.2, t) * (1 - sm(land - 4.5, land - .8, t)) * w * leg
    wz = sm(off - 1.5, off + 2.2, t) * (1 - sm(land + 5, land + 14, t)) * w * leg   # lz：落地後前腳照跑步的樣子往前跨，不要直直踢出去
    for sd, K, a in ((lead, LEG[lg][0], ab[0]), ('L' if lead == 'R' else 'R', LEG[lg][1], ab[1])):
        if lz and sd == lead: K = K + ((2.9, 44, 62),)
        ww = wz if lz and sd == lead else wl
        g = 1 if sd == 'L' else -1; ph = np.radians(gf(scal([(U(k[0]), k[1]) for k in K], n), .8)); kn = np.radians(gf(scal([(U(k[0]), k[2]) for k in K], n), .8)); al = np.radians(a); side = lt * g
        d = -up * np.cos(ph)[:, None] + fw * np.sin(ph)[:, None] + side * (np.sin(al) * np.cos(ph) * .9 + .06)[:, None]; d = unit(d); ax = unit(lt - d * np.sum(lt * d, 1, keepdims=True)); z = np.cross(ax, -d)   # 大腿：Y 軸＝往上（−d）、X 軸＝左、Z＝膝蓋朝向
        th = rotmat_q(ax, -d, z); ds = -(-d) * np.cos(kn)[:, None] - z * np.sin(kn)[:, None]; ds = unit(ds); zs = np.cross(ax, -ds); sh = rotmat_q(ax, -ds, zs); pf = np.radians(gf(np.where(t < off + 1, 32, 30 if sd != lead else 18).astype(float), 1.5)); ft = qmul(sh, np.stack([np.sin(pf / 2), 0 * pf, 0 * pf, np.cos(pf / 2)], 1))
        for b, q_ in ((sd + 'UpLeg', th), (sd + 'Leg', sh), (sd + 'Foot', ft), (sd + 'Toe', ft)): D[:, BI[b]] = qslerp(D[:, BI[b]], qcont(q_), ww[:, None])
    o.D = D; return o
def yawfix(o, off, rel, land, y0=12, y1=36, y2=44, lead=11):
    """整個人的朝向（相對助跑方向，往左為正）：離地 y0、出手 y1、落地 y2 度。踩地的腳用 IK 留在原地。真人片段有的會在空中轉到側面，手就伸不到籃框"""
    D = o.D.copy(); n = len(D); t = np.arange(n, dtype=float); i0 = int(np.clip(round(off), 1, n - 1)); v = o.hips[i0] - o.hips[max(0, i0 - 8)]; tr = np.arctan2(v[0], v[2]); h = np.unwrap(heading(D)); h = h + 2 * np.pi * np.round((tr - h[max(0, i0 - 8)]) / (2 * np.pi)); cur = gf(np.degrees(h - tr), 1.5); a = max(0, off - lead)
    des = scal([(a, float(cur[int(a)])), (off, y0), (rel, y1), (land, y2)], n); d = np.where(t < a, 0, des - cur); e = int(np.clip(round(land), 0, n - 1)); d = np.where(t > e, d[e], d); d = gf(d, 1.5); q = np.stack([0 * t, np.sin(np.radians(d) / 2), 0 * t, np.cos(np.radians(d) / 2)], 1); P0 = fkD(D, o.hips)
    for k in range(D.shape[1]): D[:, k] = qnorm(qmul(q, D[:, k]))
    for j, sd in enumerate('LR'):   # 踩地的腳：起跳前留在原本踩的位置
        f = BI[sd + 'Foot']; P = fkD(D, o.hips); m = (o.K[:, j] > 0) & (t < off + 1); w = gf(m.astype(float), 1.0); w = np.where(m, 1, w)[:, None] if m.any() else np.zeros((n, 1))
        if m.any(): D = leg_ik(D, o.hips, sd, P[:, f] * (1 - w) + P0[:, f] * w)
    o.D = D; o.tr = tr; return o
def chest_yaw(o, f): h = heading_of(o.D)[int(np.clip(round(f), 0, len(o.D) - 1))]; return float((np.degrees(h - o.tr) + 180) % 360 - 180)
