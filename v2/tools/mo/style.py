# 個人風格動作：用「球的路徑＋兩手怎麼握」來編排投籃、上籃、拉桿、灌籃的手臂；腿和身體用真人動作，再依風格調整軀幹與騰空的腿
# 座標（全部右手人）：原點＝兩肩中間、胸口朝向為前方；(往右, 往上, 往前) 公尺（骨架基準尺寸，肩寬 .38、臂長 .544、頭頂約 .34、額頭 .25）
from author import *; from fly import posture, yawfix, chest_yaw, LEG
RB, HP, PT = .112, .088, .020   # 球半徑、手腕到掌心、手掌厚度
def yawq(a): z = 0 * a; return np.stack([z, np.sin(a / 2), z, np.cos(a / 2)], -1)
def axq(ax, a): return np.concatenate([ax * np.sin(a / 2)[:, None], np.cos(a / 2)[:, None]], 1)
def pch(keys, n, i=1):   # 關鍵格內插（單調三次）
    keys = order(keys); f = np.array([k[0] for k in keys], float); v = np.array([k[i] for k in keys], float); t = np.clip(np.arange(n), f[0], f[-1]); return PI(f, v)(t) if len(f) > 1 else np.repeat(v, n, 0)
def axes(D): hd = heading_of(D); z = 0 * hd; return np.stack([-np.cos(hd), z, np.sin(hd)], 1), np.broadcast_to(np.array([0, 1.0, 0]), (len(hd), 3)), np.stack([np.sin(hd), z, np.cos(hd)], 1)   # 右、上、前
def smooth(a, b, x): u = np.clip((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u)
def trunk(o, pitch=None, twist=None, roll=None):   # 前傾＋、往左轉＋（右肩往前）、往左彎＋
    if pitch or twist or roll: author(o, roll=roll, twist=twist, pitch=pitch)
    return o
def airlegs(o, off, land, L=None, R=None, pk=None, inn=.55, out=.62):   # 騰空時腿的姿勢：(大腿往前抬, 膝蓋彎, 往外張) 度；起跳前與落地時歸零
    n = len(o.D); t = np.arange(n); D = o.D.copy(); hd = heading(D)[int(np.clip(off, 0, n - 1))]; lt = np.array([np.cos(hd), 0, -np.sin(hd)]); fw = np.array([np.sin(hd), 0, np.cos(hd)]); m = land - off; w = smooth(off - .5, off + m * inn, t) * (1 - smooth(land - m * (1 - out), land - .5, t)); B = lambda v: np.broadcast_to(v, (n, 3))
    for sd, sg, S in (('L', 1, L), ('R', -1, R)):
        if S is None: continue
        hip, knee, abd = [np.radians(x) for x in S]; qh = qmul(axq(B(fw), sg * abd * w), axq(B(lt), -hip * w)); qk = axq(B(lt), knee * w)
        D[:, BI[sd + 'UpLeg']] = qnorm(qmul(qh, D[:, BI[sd + 'UpLeg']]))
        for b in ('Leg', 'Foot', 'Toe'): D[:, BI[sd + b]] = qnorm(qmul(qh, qmul(qk, D[:, BI[sd + b]])))
        ft = axq(B(lt), np.radians(S[1] * .25) * w)   # 腳尖自然下垂
        for b in ('Foot', 'Toe'): D[:, BI[sd + b]] = qnorm(qmul(ft, D[:, BI[sd + b]]))
    o.D = D; return o
def sway(o, off, land, deg=5., fwd=.11):
    """騰空時整個人微微後仰、兩腳往前擺，落地點比起跳點往前一點——真人跳投是這樣的；原本是直上直下，身體像一根棍子。
    deg：後仰最大角度（整個人繞骨盆轉，肩膀往後、腳往前）；fwd：落地時比起跳往前多少公尺"""
    n = len(o.D); t = np.arange(n); m = max(2., land - off); hd = heading(o.D)[int(np.clip(off, 0, n - 1))]; lt = np.array([np.cos(hd), 0, -np.sin(hd)]); fw = np.array([np.sin(hd), 0, np.cos(hd)])
    w = smooth(off - 1, off + m * .45, t) * (1 - smooth(land - m * .4, land + .5, t)); q = axq(np.broadcast_to(lt, (n, 3)), -np.radians(deg) * w); D = o.D.copy()
    for k in range(D.shape[1]): D[:, k] = qnorm(qmul(q, D[:, k]))
    o.D = D; o.hips = o.hips + np.outer(smooth(off - .5, land + .5, t), fw) * fwd; return o
def spin(o, keys):   # 騰空轉身：整個人（含路線）繞著骨盆轉；keys＝[(格, 度)]
    n = len(o.D); a = np.radians(scal(keys, n)); q = yawq(a); D = o.D.copy()
    for k in range(D.shape[1]): D[:, k] = qnorm(qmul(q, D[:, k]))
    o.D = D; return o
def join(a, ia, b, ib, w=4):   # 兩段動作接起來：a 的助跑接 b 的起跳；接點的位置與朝向對齊，踩地的腳固定不滑
    ha, hb = np.unwrap(heading(a.D)), np.unwrap(heading(b.D)); dy = ha[ia] - hb[ib]; q = yawq(np.full(len(b.D), dy)); Db = b.D.copy()
    for k in range(Db.shape[1]): Db[:, k] = qnorm(qmul(q, Db[:, k]))
    hp = qrot(q, b.hips - b.hips[ib] * [1, 0, 1]) + a.hips[ia] * [1, 0, 1]; n0 = ia - w; n1 = ib - w; m = 2 * w + 1; u = smooth(0, 1, np.arange(m) / (m - 1)); D = np.concatenate([a.D[:n0], np.stack([qslerp(a.D[n0:n0 + m, k], Db[n1:n1 + m, k], u[:, None]) for k in range(Db.shape[1])], 1), Db[n1 + m:]]); H_ = np.concatenate([a.hips[:n0], a.hips[n0:n0 + m] * (1 - u[:, None]) + hp[n1:n1 + m] * u[:, None], hp[n1 + m:]]); K = np.concatenate([a.K[:ia], b.K[ib:]]); n = len(D); P = fkD(D, H_)
    for j, sd in enumerate('LR'):
        if not (K[ia - 1, j] and K[ia, j]): continue
        s, e = ia - 1, ia
        while s > 0 and K[s - 1, j]: s -= 1
        while e < n and K[e, j]: e += 1
        f = BI[sd + 'Foot']; d = np.zeros((n, 3)); t0 = max(s, n0); d[t0:e] = P[t0, f] - P[t0:e, f]; d[t0:e, 1] = 0
        for i in range(e, min(n, e + 8)): d[i] = d[e - 1] * (1 - smooth(0, 1, (i - e + 1) / 9))
        D = leg_ik(D, H_, sd, P[:, f] + d)
    c = Clip(a.name + '+' + b.name, 30, D, H_); c.K = K; return c
def arms(o, C, R, L, shR=None, shL=None, w=None, wL=None, sm=.6, two=True, tilt=None, cut=False, wl=None):
    """C：球心關鍵格 [(格, (右,上,前))]，也可以是 (格, ('ext', 仰角, 往左偏角, 伸直比例))＝右手伸直出手的位置（'extL'＝左手）、
       (格, ('arm', 仰角, 往左偏角, 距離比例, 手指仰角))＝手腕在肩膀的那個方向、離肩膀＝臂長×比例，手指朝那個仰角（大於 90＝手腕後仰托著球），球在掌心前面
    R／L：('b', 格, 手掌在球的哪一側, 手指方向, 手肘方向)＝握著球；('w', 格, 手腕位置, 手指方向, 掌心方向, 手肘方向)＝空手，手腕座標以兩肩中間為原點；('s', …)＝手腕座標以自己的肩膀為原點、單位臂長；
          ('wb', 格, 位移, 手指方向, 掌心方向, 手肘方向)＝空手，手腕＝最後一次握球時的位置＋位移
    tilt＝(最多後倒幾度, 到第幾格為止)：握球往上舉的時候，投籃手的前臂不可以往後倒超過這個角度、手也不可以縮到貼著肩膀——不夠就把球往前移（真人的球是在額頭前上方，不是貼著頭）
    cut＝球離手之後手腕不再跟球的位置有關（照自己的關鍵格走）
    wl＝(背屈, 掌屈, 側偏) 手腕最多彎幾度：跟遊戲裡的限制同一個算法（用手掌自己的座標看前臂），片段本身就不超過，遊戲才不用再去扳手掌
    回傳球的世界座標與兩手權重"""
    D = o.D.copy(); n = len(D); t = np.arange(n); rt, up, fw = axes(D); W3 = lambda v: rt * v[:, :1] + up * v[:, 1:2] + fw * v[:, 2:3]
    for sd, sh, g in (('L', shL, 1), ('R', shR, -1)):
        if sh is not None: q = axq(fw, np.radians(scal(sh, n)) * g); D[:, BI[sd + 'Shoulder']] = qnorm(qmul(q, D[:, BI[sd + 'Shoulder']]))
    P = fkD(D, o.hips); uc = BI['UpperChest']; O = P[:, uc] + qrot(D[:, uc], np.broadcast_to(np.array([0, .037, -.01]), (n, 3))); loc = lambda v: np.stack([np.sum(v * rt, 1), np.sum(v * up, 1), np.sum(v * fw, 1)], 1); SH = {s: loc(P[:, BI[s + 'Arm']] - O) for s in 'LR'}
    def edir(el, az, g): e, a = np.radians(el), np.radians(az); return np.array([-g * np.cos(e) * np.sin(a), np.sin(e), np.cos(e) * np.cos(a)])   # az＋＝往身體中間偏
    def ck(k):
        if isinstance(k[1][0], str):
            s = 'L' if k[1][0].endswith('L') else 'R'; g = 1 if s == 'R' else -1; d = edir(k[1][1], k[1][2], g); f = int(np.clip(round(k[0]), 0, n - 1)); W = SH[s][f] + d * AL * k[1][3]
            if k[1][0].startswith('arm'): e2, a2 = np.radians(k[1][4]), np.radians(k[1][2]); fd = np.array([-g * np.cos(e2) * np.sin(a2), np.sin(e2), np.cos(e2) * np.cos(a2)]); pn = np.array([-g * np.sin(e2) * np.sin(a2), -np.cos(e2), np.sin(e2) * np.cos(a2)]); return (k[0], tuple(W + fd * HP + pn * (RB + PT)))
            e2 = np.radians(k[1][1] - (k[1][4] if len(k[1]) > 4 else 8)); fd = np.array([-g * np.cos(e2) * np.sin(np.radians(k[1][2])), np.sin(e2), np.cos(e2)]); pn = np.array([0, -np.cos(e2), np.sin(e2)]); return (k[0], tuple(W + fd * HP + pn * (RB + PT)))
        return k
    CK = order([ck(k) for k in C]); cf_ = np.array([k[0] for k in CK], float); cv_ = np.array([k[1] for k in CK], float); c = pch(CK, n); dz = np.zeros(n)
    wt = np.zeros((n, 2)); bw = np.ones(n) if w is None else scal(w, n); bl = bw if wL is None else scal(wL, n)
    def _u(v): v = np.array(v, float); return v / np.linalg.norm(v)
    GG = {sd: {round(float(k[1]), 2): _u(k[2]) for k in (keys or []) if k[0] == 'b'} for sd, keys in (('L', L), ('R', R))}   # 兩隻手同時握球時，兩個手掌要在球的兩側（不能擠在同一邊變成合掌）
    def two_side(sd, f, gg):
        o2 = GG['R' if sd == 'L' else 'L'].get(round(float(f), 2)); sx = 1 if sd == 'R' else -1
        if o2 is None or GG[sd][round(float(f), 2)] @ o2 < -.34 or gg[0] * sx >= .8: return gg
        yz = np.hypot(gg[1], gg[2]) or 1; return np.array([sx * .8, gg[1] / yz * .6, gg[2] / yz * .6])
    def parse(sd, keys):   # 每個關鍵格的手掌方向（跟球在哪裡無關）
        K = []
        for k in sorted(keys, key=lambda k: k[1]):
            f = k[1]
            if k[0] == 'b': gg = np.array(k[2], float); gg /= np.linalg.norm(gg); gg = two_side(sd, f, gg) if two else gg; fd = np.array(k[3], float); fd = fd - gg * (fd @ gg); fd /= np.linalg.norm(fd); K.append(('b', f, gg, fd, -gg, k[4]))
            else: fd = np.array(k[3], float); fd /= np.linalg.norm(fd); pn = np.array(k[4], float); pn = pn - fd * (pn @ fd); pn /= np.linalg.norm(pn); K.append((k[0], f, np.array(k[2], float), fd, pn, k[5]))
        fd = unit(pch([(k[1], k[3]) for k in K], n)); pn = pch([(k[1], k[4]) for k in K], n); pn = unit(pn - fd * np.sum(pn * fd, 1, keepdims=True)); el = unit(pch([(k[1], k[5]) for k in K], n)); bs = [k[1] for k in K if k[0] == 'b']; return K, fd, pn, el, bs
    PS = {sd: parse(sd, keys) for sd, keys in (('L', L), ('R', R)) if keys is not None}
    def solve(sd, Wl, el):   # 兩節手臂：回傳 肩膀到手腕的方向、手肘偏的方向、手肘、手腕（都相對肩膀）
        d = Wl - SH[sd]; dist = np.clip(np.linalg.norm(d, axis=1, keepdims=True), .15, AL * .992); d = unit(d); pole = el - d * np.sum(el * d, 1, keepdims=True); pole = unit(pole); x = (A1 * A1 - A2 * A2 + dist * dist) / (2 * dist); h = np.sqrt(np.maximum(0, A1 * A1 - x * x)); return d, pole, d * x + pole * h, d * dist
    def rotab(a, b, v):   # 把 a 轉到 b 的那個旋轉，套在 v 上（逐格）
        ax = np.cross(a, b); s_ = np.linalg.norm(ax, axis=1, keepdims=True); c_ = np.sum(a * b, 1, keepdims=True); k_ = ax / np.maximum(s_, 1e-9); return v * c_ + np.cross(k_, v) * s_ + k_ * np.sum(k_ * v, 1, keepdims=True) * (1 - c_)
    WLIM = None if wl is None else [np.radians(x) for x in wl]
    def hand(sd, cc):   # 這隻手每一格的手腕位置與手掌方向。握球的區段手腕由球心算；手腕角度超過真人範圍（背屈、掌屈、側偏）就把手掌轉回來、改貼球的另一個位置
        K, fd, pn, el, bs = PS[sd]; wk = []; last = None; fd, pn = fd.copy(), pn.copy()
        for k in K:
            f = k[1]; i = int(np.clip(round(f), 0, n - 1)); cf = (PI(cf_, cv_)(np.clip(f, cf_[0], cf_[-1])) if len(cf_) > 1 else cv_[0]) + np.array([0, 0, np.interp(f, t, cc[:, 2] - c0[:, 2])])
            if k[0] == 'b': last = cf + k[2] * (RB + PT) - k[3] * HP; wk.append((f, last))
            elif k[0] == 'wb': wk.append((f, last + k[2]))
            else: wk.append((f, SH[sd][i] + k[2] * AL if k[0] == 's' else k[2]))
        Wf = pch(wk, n); m = np.zeros(n)
        if len(bs) > 1: b0, b1 = min(bs), max(bs); m1 = (t <= b1 + .01).astype(float) if cut else 1 - smooth(b1 - .2, b1 + 1.6, t); m = smooth(b0 - 1.5, b0 + .5, t) * m1 if b0 > 1 else m1
        mk = lambda: Wf * (1 - m[:, None]) + (cc - pn * (RB + PT) - fd * HP) * m[:, None]; W = mk()
        if WLIM is not None:
            for it in range(5):
                d, pole, E, Wp = solve(sd, W, el); fa = unit(Wp - E); dors = -pn; lat = unit(np.cross(fd, dors)); x = np.sum(fa * fd, 1); y = np.sum(fa * dors, 1); z = np.clip(np.sum(fa * lat, 1), -1, 1); f_ = np.arctan2(y, x); v_ = np.arcsin(z); f2 = np.clip(f_, -WLIM[0], WLIM[1]); v2 = np.clip(v_, -WLIM[2], WLIM[2])
                if np.max(np.abs(f_ - f2) + np.abs(v_ - v2)) < .004: break
                n_ = unit(fd * (np.cos(f2) * np.cos(v2))[:, None] + dors * (np.sin(f2) * np.cos(v2))[:, None] + lat * np.sin(v2)[:, None]); fd, pn = unit(rotab(n_, fa, fd)), unit(rotab(n_, fa, pn)); pn = unit(pn - fd * np.sum(pn * fd, 1, keepdims=True)); W = mk()
        return W, fd, pn, el, bs, m
    c0 = c.copy()
    if tilt is not None and 'R' in PS and len(PS['R'][4]) > 1:   # 投籃手的前臂不往後倒、手不縮到肩膀上：不夠就把球往前移
        lim, f1 = tilt; fr = (t >= min(PS['R'][4])) & (t <= f1)
        for it in range(60):
            W, fd, pn, el, bs, m = hand('R', c0 + np.stack([0 * dz, 0 * dz, dz], 1)); d, pole, E, Wp = solve('R', W, el); fa = Wp - E; back = np.degrees(np.arctan2(-fa[:, 2], fa[:, 1])); near = .36 * AL - np.linalg.norm(W - SH['R'], axis=1); need = np.maximum(back - lim, 0) * .003 + np.maximum(near, 0) * .5; need[~fr] = 0
            if need.max() < 2e-4: break
            dz += np.minimum(need, .02)
        dz = gf(dz * 1.06, 1.4) * (1 - smooth(f1 - 2., f1 - .2, t)); c = c0 + np.stack([0 * dz, 0 * dz, dz], 1)
    for sd, j, g in (('L', 0, 1), ('R', 1, -1)):
        if sd not in PS: continue
        W, fd, pn, el, bs, m = hand(sd, c)
        if len(bs) > 1: wt[:, j] = (t >= min(bs) - .5) * (t <= max(bs) + (1. if cut else .5))   # 握球的區段：手腕逐格由球心算，球與手不會分開。遊戲裡「球離手」會比片段的出手格晚不到一格才發生，那一格還要算握著（不然會被當成沒有握球資料、兩隻手伸去抱球，手肘瞬間打直）
        fr_ = 1 - gf((wt[:, j] > 0).astype(float), .6); r_ = np.linalg.norm(W - SH[sd], axis=1); pu = gf(np.maximum(0, .33 - r_) * 1.5 * (fr_ > .02), 1.2) * np.clip(fr_, 0, 1); W = W + np.stack([0 * pu, 0 * pu, pu], 1)   # 空著的手換位置時不要從肩膀旁邊穿過去（會一格之內翻面），從身體前面繞
        d, pole, E, Wp = solve(sd, W, el)
        dw, pw, Ew, Ww = W3(d), W3(pole), W3(E), W3(Wp); nrm = np.cross(dw, pw) if sd == 'L' else np.cross(pw, dw); ua, fa = basis(Ew, nrm, g), basis(Ww - Ew, nrm, g); ha = basis(W3(fd), -W3(pn), g); ww = bl if sd == 'L' else bw
        for b, q in ((sd + 'Arm', ua), (sd + 'ForeArm', fa), (sd + 'Hand', ha)): D[:, BI[b]] = qslerp(D[:, BI[b]], qcont(q), ww[:, None])
    if sm:
        for k in range(1, 14): D[:, k] = qnorm(gf(qcont(D[:, k]), sm, axis=0))
    o.D = D; return O + W3(c), wt
# ---------- 跳投 ----------
# 右手握法：腰間（掌心在球的右後側）、舉球途中、額頭上方（掌心朝上往前、手腕後仰）、伸直出手
RW = ((.72, -.30, -.62), (.20, .45, .87), (.55, -.25, -.80)); RM = ((.50, -.62, -.60), (.15, .55, -.35), (.42, -.82, -.38)); RS = ((.10, -.88, -.46), (.10, .45, -.89))
LW = ((-.95, -.10, .15), (.05, .30, .95), (-.60, -.35, -.70)); LM = ((-.94, .05, .20), (.10, .85, .45), (-.55, -.80, .10)); LS = ((-.90, .02, .34), (.10, .97, -.05), (-.55, -.70, .35))
def el_set(fl): a = np.radians(fl); return (np.sin(a), -.62 * np.cos(a), .62 * np.cos(a))
def jshot(o, e, S, start=0, end=None):
    """S：dip 收球最低點、set 出手前球的位置、rel 出手相對最高點的格數（負＝往上跳的途中就出手）、hold 在 set 停留的格數、el／az 出手仰角與往左偏、flare 手肘外開、
    follow 出手後手勢（goose 手腕下壓定住／wide 手指張開／drop 馬上放下／side 往左甩／two 兩手都留在上面）、guide 左手（stay 留在臉旁／off 往旁邊離開／thumb 跟著推）、lean 出手時後仰、turn 收球時右肩往前的角度、legs 騰空的腿、
    tilt 舉球時前臂最多往後倒幾度（預設 6；把球拉到頭後面的人才給大）
    手臂的時間（照真人量的）：球舉到出手前的位置之後不停，手肘在出手前約 0.15 秒開始伸直，球離手那一格手肘只剩約 35 度還彎著、手腕從後仰往前翻到一半；之後 0.05 秒手肘伸直、0.1 秒內手腕下壓到底"""
    n = len(o.D); a, p, c, ld = e['off'], e['apex'], e['land'], e['load']; r = p + S.get('rel', 0); st = r - 4.9 - S.get('hold', 0); dip = S.get('dip', (.11, -.40, .25)); st_ = S.get('set', (.13, .36, .15)); el, az, fl = S.get('el', 68), S.get('az', -12), S.get('flare', 18); el = 58 + (el - 55) * 11 / 23; td = S.get('td', ld - 1); g0 = S.get('gather', (.12, -.34, .24)); mid = S.get('mid'); tm = td + (st - td) * .52
    trunk(o, pitch=[(0, 0), (td, S.get('bend', 0)), (a, 0), (r - 2, -S.get('lean', 0)), (c, -S.get('lean', 0) * .5), (c + 8, 0)], twist=[(0, 0), (td, S.get('turn', 6)), (r, S.get('turn', 6) + S.get('tw', 4)), (c + 6, 0)], roll=[(0, 0), (st, 0), (r, S.get('roll', 4)), (c + 4, 0)])
    if S.get('legs'): airlegs(o, a, c, *S['legs'])
    if S.get('sway', 0) > 0: sway(o, a, c, S['sway'], S.get('drift', .11))
    if mid is None: mid = ((dip[0] + st_[0]) / 2 + .01, (dip[1] * .42 + st_[1] * .58) - .04, max(dip[2], st_[2]) + .05)
    ra = np.radians(az); rz = lambda v: (v[0] * np.cos(ra) - v[2] * np.sin(ra), v[1], v[0] * np.sin(ra) + v[2] * np.cos(ra)); sn, cs = lambda x: float(np.sin(np.radians(x))), lambda x: float(np.cos(np.radians(x)))
    # 往上推的三個姿勢（上臂仰角、手肘彎幾度、手腕後仰幾度）：K1 上臂大約水平、前臂直立、球托在額頭前上方；K2 手肘往上頂；K3 球離開手掌那一格——手肘還彎 46 度、手腕翻到一半。
    # 全程前臂幾乎直立（手肘在球的正下方往上頂），最後才往前甩；手肘伸直的速度越來越快，球離手後 0.05 秒才完全伸直
    def pose(ua, flex, we):   # → (肩膀到手腕的仰角, 距離比例, 手指仰角)
        ex_, ey_ = A1 * cs(ua), A1 * sn(ua); fa = ua + flex; wx, wy = ex_ + A2 * cs(fa), ey_ + A2 * sn(fa); return float(np.degrees(np.arctan2(wy, wx))), float(np.hypot(wx, wy) / AL), fa + we
    u3 = el - 29; tb = S.get('tilt', 6) - 6; K1, K2, K3 = pose(u3 - 41 + tb * .6, 100 + tb * .4, 65), pose(u3 - 22 + tb * .3, 80 + tb * .2, 62), pose(u3, 46, S.get('wer', 30)); t1, t2 = r - 3.4, r - 1.7   # tilt 大的人（球拉到頭後面）：前兩個姿勢的前臂也跟著往後倒
    Gh = lambda fe: rz((0, cs(fe), -sn(fe))); Fh = lambda fe: rz((0, sn(fe), cs(fe)))   # 手指仰角 fe 時：手掌在球的哪一側、手指方向
    C = [(start, g0), (td, dip), (tm, mid), (st, st_)] + ([(r - 4.9, (st_[0], st_[1] + .008, st_[2] - .004))] if S.get('hold', 0) > 0 else []) + [(t1, ('arm', K1[0], az, K1[1], K1[2])), (t2, ('arm', K2[0], az, K2[1], K2[2])), (r, ('arm', K3[0], az, K3[1], K3[2]))]
    fol = S.get('follow', 'goose'); gz = el + 4 - 60   # 手腕下壓到底：手指比前臂低 60 度左右（不是折成直角）
    fw_ = {'goose': ((0, sn(gz), cs(gz)), (0, -cs(gz), sn(gz))), 'wide': ((.20, .30, .93), (-.05, -.94, .30)), 'drop': ((0, sn(gz - 4), cs(gz - 4)), (0, -cs(gz - 4), sn(gz - 4))), 'side': ((-.62, -.30, .72), (-.35, -.94, -.10)), 'two': ((0, -.20, .98), (0, -.98, -.20)), 'up': ((0, .80, .60), (0, -.60, .80))}[fol]
    fe_f = float(np.degrees(np.arctan2(fw_[0][1], np.hypot(fw_[0][0], fw_[0][2])))); fe_m = fe_f + (K3[2] - fe_f) * .42   # 出手後手腕翻到一半
    fw_ = [rz(v) for v in fw_]; RSz, LSz = [rz(v) for v in RS], [rz(v) for v in LS]; fh = S.get('fh', 6); es = el_set(fl); ex = lambda x, y: (np.cos(np.radians(y)) * -np.sin(np.radians(az)) * x, np.sin(np.radians(y)) * x, np.cos(np.radians(y)) * x); tf = max(r + 6, c - 2) + fh if fol != 'drop' else r + 5
    R = [('b', start, *RW), ('b', td, *RW), ('b', tm, *RM), ('b', st, *RSz, es)] + ([('b', r - 4.9, *RSz, es)] if S.get('hold', 0) > 0 else []) + [('b', t1, Gh(K1[2]), Fh(K1[2]), es), ('b', t2, Gh(K2[2]), Fh(K2[2]), es), ('b', r, Gh(K3[2]), Fh(K3[2]), es)]
    R += [('s', r + 1.4, ex(.975, el - 2), Fh(fe_m), rz((0, -cs(fe_m), sn(fe_m))), es), ('s', r + 2.8, ex(.992, el), fw_[0], fw_[1], es)]
    dn = 8 if fol != 'drop' else 20; m_ = max(1, int(np.ceil((tf - (r + 2.8)) / 3.)))   # 出手後手舉著：每 3 格給一個關鍵格（跟著肩膀走，手肘才不會忽彎忽直），慢慢放鬆一點點
    R += [('s', r + 2.8 + (tf - r - 2.8) * i / m_, ex(.992 - .022 * i / m_, el - dn * (i / m_) ** 1.5), fw_[0], fw_[1], es) for i in range(1, m_ + 1)]
    R += [('w', tf + 7, (.26, -.06, .36), (-.10, .10, .99), (-.15, -.98, .10), (.55, -.80, -.20)), ('w', tf + 15, (.29, -.34, .24), (-.15, -.30, .94), (-.80, -.50, -.10), (.55, -.40, -.75))]
    LSz = LSz if S.get('az', -12) else LS; gd = S.get('guide', 'stay'); L = [('b', start, *LW), ('b', td, *LW), ('b', tm, *LM), ('b', st, *LS)] + ([('b', r - 4.9, *LS)] if S.get('hold', 0) > 0 else []); lo = r - {'off': 4.6, 'thumb': 3.0}.get(gd, 4.4)   # 扶球手在球到出手前位置、投籃手開始往上推的時候就離開（只扶不推），手停在額頭的高度——跟著球舉到頭頂上就變成雙手投籃了
    if gd == 'two': L += [('b', t2, (-.86, -.30, -.10), (.05, .97, .10), (-.70, -.60, .30)), ('b', r, (-.92, -.20, -.15), (.05, .90, .40), (-.70, -.60, .30)), ('w', r + 3, (-.10, .50, .24), (.10, .55, .80), (.55, -.75, .35), (-.70, -.60, .30)), ('w', tf, (-.13, .42, .28), (.05, .40, .90), (.45, -.80, .30), (-.70, -.60, .30))]
    else:
        # 扶球手離開球之後：順著原本往上的勢頭再上去一點點就停住（掌心朝球、手指朝上偏前），不跟著伸直——只有投籃手伸到頭頂上；落地前後就慢慢放到胸前，不會兩隻手一直舉著
        q = {'stay': ((-.03, .02, .01), (-.05, -.13, -.01), (-.09, -.34, -.04), (.10, .88, .46), (.95, -.08, .15)), 'off': ((-.12, -.06, .02), (-.22, -.30, .0), (-.26, -.46, -.03), (-.10, .78, .62), (.75, -.25, .55)), 'thumb': ((.01, .04, .03), (-.03, -.12, .01), (-.07, -.32, -.02), (.15, .86, .48), (.90, -.25, .25))}[gd]
        tb_ = max(lo + 5.5, c - 1); tc_ = max(tf - 1, tb_ + 2.5)
        L += [('b', lo, (-.93, .02, .22), (.10, .97, -.05), (-.60, -.68, .30)), ('wb', lo + 2.8, q[0], q[3], q[4], (-.65, -.70, .25)), ('wb', tb_, q[1], q[3], q[4], (-.68, -.70, .18)), ('wb', tc_, q[2], (.12, .55, .82), (.92, -.15, .10), (-.70, -.70, .10))]
    L += [('w', tf + 6, (-.26, -.08, .34), (.10, .15, .98), (.20, -.95, .20), (-.55, -.80, -.20)), ('w', tf + 14, (-.29, -.34, .24), (.15, -.30, .94), (.80, -.50, -.10), (-.55, -.40, -.75))]
    ws = S.get('w0', 0); return arms(o, C, R, L, shR=[(0, 0), (td, 0), (st, 12), (r, 22), (tf, 16), (tf + 8, 0)], shL=[(0, 0), (td, 0), (st, 12), (r, 8), (tf, 6), (tf + 8, 0)], w=[(ws, 0), (ws + 4, 1), (n + 1, 1)] if ws else None, two=gd == 'two', tilt=(S.get('tilt', 6), t1), cut=True, wl=(54, 50, 20))
def shot_az(o, r, az): f = int(np.clip(round(r), 0, len(o.D) - 1)); hc = heading_of(o.D)[f]; hr = gf(np.unwrap(heading(o.D)), 2)[f]; return round(float(np.degrees((hc - hr + np.pi) % (2 * np.pi) - np.pi)) + az, 1)   # 球飛出去的方向相對身體朝向（左為正）
# ---------- 20 位球員的投籃姿勢 ----------
# 背號（高雄隊＋100）→ 定點投籃的基底片段＋風格
FORM = {
 3: ('js2', dict(dip=(.12, -.36, .22), set=(.14, .22, .24), rel=-3, el=62, flare=12, follow='wide', fh=1, guide='stay', turn=14, az=-20)),                                      # 陳冠廷：一段式快放，下巴右側出手
 11: ('js1', dict(dip=(.10, -.42, .24), set=(.11, .36, .15), rel=-1, el=70, flare=8, follow='goose', fh=13, guide='stay', legs=((10, 6, 2), (10, 6, 2)))),                      # 林子恆：教科書姿勢，手腕下壓定住很久
 7: ('js3', dict(dip=(.12, -.40, .22), set=(.12, .43, .10), rel=.5, hold=1.5, el=75, follow='goose', fh=3, legs=((0, 42, 4), (-6, 62, 5)))),                                     # 黃柏勳：跳很高、小腿往後收
 23: ('gs3', dict(gather=(.06, -.16, .30), dip=(.06, -.26, .30), set=(.10, .46, -.01), hold=3, el=72, flare=28, lean=3, follow='drop', guide='off', tilt=24)),                            # 張育誠：球拉到頭後面再彈出去
 34: ('ss4', dict(gather=(.14, -.14, .28), dip=(.17, -.18, .27), set=(.22, .24, .14), el=63, flare=30, follow='drop', guide='off', az=-6, turn=2)),                               # 吳承翰：幾乎不跳，從右肩推出去
 0: ('js2', dict(dip=(.18, -.40, .16), set=(.24, .28, .10), rel=-2, el=66, flare=26, follow='side', fh=3, guide='off', legs=((24, 22, 3), (-16, 34, 3)))),                       # 蔡宗佑（左投）：耳邊出手、剪刀腳
 8: ('js3', dict(gather=(.06, -.24, .28), dip=(.08, -.30, .27), set=(.10, .13, .27), rel=-2.5, el=55, flare=44, follow='drop', guide='thumb', az=-6, turn=0)),                    # 許家豪：胸口高度平推，手肘外開
 15: ('js1', dict(dip=(.17, -.55, .13), set=(.13, .38, .12), rel=0, el=72, lean=8, follow='side', fh=5, guide='stay', legs=((-4, 14, 2), (26, 36, 3)))),                         # 鄭凱文：球放很低再拉起來，微微後仰、右腳踢出
 20: ('js2', dict(gather=(.10, -.06, .30), dip=(.11, -.09, .30), set=(.13, .43, .13), rel=.5, hold=2, el=78, flare=14, follow='goose', fh=9, guide='stay')),                      # 謝東霖：接到球就舉高，出手點超高，出手後手舉著定住
 42: ('js6', dict(gather=(.10, -.30, .24), set=(.15, .42, .05), rel=0, hold=2, el=74, lean=11, follow='goose', fh=5, guide='off', legs=((0, 10, 2), (62, 78, 6)))),              # 高士傑：單腳後仰，右膝抬高
 101: ('js1', dict(dip=(.10, -.42, .22), set=(.12, .33, .18), rel=1.5, hold=1, el=67, turn=20, tw=10, az=-24, follow='goose', fh=4, guide='thumb', legs=((20, 14, 3), (16, 12, 3)))), # 李俊逸：空中轉肩、腳往前擺、滯空才出手
 105: ('gs3', dict(dip=(.12, -.46, .22), set=(.12, .37, .15), rel=2.5, hold=5, el=70, follow='up', fh=4, guide='stay')),                                                         # 王浩宇：蹲很深、跳到最高往下掉才出手
 109: ('js3', dict(dip=(.13, -.40, .20), set=(.12, .36, .14), rel=-.5, el=70, follow='side', fh=6, guide='stay', legs=((-14, 30, 3), (32, 30, 4)))),                             # 劉志遠（左投）：前後腳剪開
 121: ('ss5', dict(gather=(.16, -.10, .24), dip=(.20, -.14, .20), set=(.25, .38, -.02), hold=1, el=76, flare=36, follow='goose', fh=5, guide='off', tilt=22)),                             # 楊振邦：耳後出手、小跳
 133: ('ss6', dict(gather=(.06, -.10, .30), dip=(.07, -.12, .30), set=(.10, .44, .08), hold=2, el=72, az=-4, flare=24, follow='wide', fh=4, guide='thumb', turn=3, tw=2)),         # 趙鎮雄：舉到額頭正上方才出手，手指張開
 102: ('js2', dict(gather=(-.12, -.36, .20), dip=(-.10, -.44, .20), mid=(.02, -.04, .30), set=(.14, .33, .17), rel=-1.5, el=68, follow='wide', fh=4, guide='stay', turn=12)),     # 周彥廷：球從左腰繞上來
 110: ('js2', dict(gather=(.10, .02, .30), dip=(.11, -.05, .30), set=(.12, .31, .18), rel=-3, el=66, flare=8, follow='goose', fh=18, guide='stay', legs=((8, 4, 1), (8, 4, 1)))), # 徐紹安：接球就投、出手後舉著手看球進
 114: ('js3', dict(dip=(.12, -.44, .22), set=(.13, .36, .15), rel=-.5, el=70, follow='wide', fh=5, guide='stay', legs=((4, 14, 10), (4, 14, 10)))),                              # 孫立群：騰空兩腳張開成 A 字
 125: ('js1', dict(dip=(.10, -.34, .26), set=(.14, .28, .21), rel=1, hold=5.5, el=65, flare=30, follow='drop', guide='thumb')),                                                   # 馬維中（左投）：舉到額頭停一下再推
 150: ('ss4', dict(gather=(.06, -.20, .28), dip=(.06, -.24, .28), set=(.07, .35, .14), el=66, flare=52, follow='drop', guide='off', az=0, turn=0)),                               # 胡天佑：手肘外開像罰球一樣點一下
}
LEFTY = {0, 109, 125}
def ev_full(e):   # 沒有離地的定點投籃：補上假的起跳、落地時間
    e = dict(e)
    if 'off' not in e: e['off'] = e['rel'] - 3
    if 'apex' not in e: e['apex'] = e['rel']
    if 'land' not in e: e['land'] = e['rel'] + 7
    return e
# ---------- 上籃、拉桿 ----------
RU = ((.14, -.95, -.28), (.02, .28, .96), (.45, -.85, -.10))      # 手掌托在球下面、手指朝前（挑籃）
RB2 = ((.34, -.70, -.62), (.10, .62, -.35), (.35, -.80, .45))     # 手掌在球後下方（一般上籃舉球）
OFFH = dict(bar=((-.21, .08, .36), (.75, .45, .48), (.10, -.75, .65), (-.75, -.45, .30)), down=((-.32, -.34, .16), (.10, -.55, .83), (.85, -.30, -.10), (-.45, -.30, -.85)), out=((-.50, -.02, .12), (-.75, .10, .65), (.10, -.99, .05), (-.35, -.75, -.55)), up=((-.20, .30, .27), (.15, .92, .30), (.85, -.10, .45), (-.65, -.70, .25)))
OFFR = dict(OFFH, down=((-.45, -.33, .08), (-.34, -.82, .46), (.42, -.40, .81), (-.72, -.20, -.66)), out=((-.56, -.10, .14), (-.82, -.12, .56), (.05, -.98, -.17), (-.40, -.55, -.73)))   # 騰空時另一隻手離身體遠一點，像真的在保持平衡，不要插腰
def ext(sd, el, az, k=.97, palm='fwd', up=8):   # 手臂伸直時的球心、握法、手指：palm＝fwd 手掌朝前推、up 手掌朝上托、back 手掌朝後（反手）
    return dict(sd=sd, el=el, az=az, k=k, palm=palm, up=up)
def ekey(SH, x):   # → 球心座標、握法方向、手指方向（右手座標，左手自動左右對調）
    g = 1 if x['sd'] == 'R' else -1; e, a = np.radians(x['el']), np.radians(x['az']); d = np.array([-g * np.cos(e) * np.sin(a), np.sin(e), np.cos(e) * np.cos(a)]); hz = np.array([-g * np.sin(a), 0, np.cos(a)]); W = SH + d * AL * x['k']
    if x['palm'] == 'fwd': u = np.radians(x['el'] - x['up']); fd = hz * np.cos(u) + np.array([0, np.sin(u), 0]); pn = hz * np.sin(u) - np.array([0, np.cos(u), 0])
    elif x['palm'] == 'up': u = np.radians(x['up']); fd = hz * np.cos(u) + np.array([0, np.sin(u), 0]); pn = np.array([0, np.cos(u), 0]) - hz * np.sin(u)
    else: u = np.radians(x['up']); fd = -hz * np.sin(u) + np.array([0, np.cos(u), 0]); pn = -hz * np.cos(u) - np.array([0, np.sin(u), 0])
    return W + fd * HP + pn * (RB + PT), -pn, fd
CARRY = {  # (收球到起跳的比例, 球心)；'R' 結尾＝左手早早離開
 'tuck': [(.0, (.20, -.42, .20)), (.40, (.12, -.30, .25)), (.85, (.12, -.14, .26))], 'high': [(.0, (.20, -.40, .20)), (.32, (.23, -.12, .24)), (.66, (.27, .12, .14)), (.92, (.22, .25, .15))],
 'rip': [(.0, (.22, -.38, .18)), (.34, (.05, -.50, .27)), (.64, (-.20, -.28, .26)), (.93, (.02, -.02, .31))], 'swing': [(.0, (.22, -.36, .18)), (.24, (.31, -.22, .10)), (.52, (.04, -.56, .30)), (.78, (-.24, -.22, .22)), (1., (.0, .05, .32))],
 'side': [(.0, (.22, -.42, .16)), (.42, (.31, -.36, .06)), (.74, (.32, -.24, .08)), (1., (.24, .02, .22))], 'left': [(.0, (.18, -.42, .20)), (.36, (-.10, -.32, .26)), (.85, (-.15, -.10, .27))], 'chest': [(.0, (.18, -.36, .22)), (.30, (.08, -.16, .27)), (.88, (.09, -.04, .27))]}
GW = ((.10, -.85, .50), (.75, .05, .60), (.35, -.60, -.70))       # 往外撐開：手掌托在球前下方、手指朝外
GO = ((-.62, -.72, .30), (.35, .10, .93), (.60, -.55, -.58))      # 往外側低低繞：手掌在球的內下方托著，手指朝前
GL = ((.30, -.80, -.50), (.10, .15, .98), (.55, -.75, -.35))      # 低手往前送：手掌在球後下方
GH = ((.55, -.62, -.55), (.05, .70, -.30), (.50, -.70, .50))      # 舉在頭側
GB2 = ((.20, -.90, .38), (.42, .30, -.85), (.70, -.20, .68))      # 從身後往上撈：手掌在球下前方、手指朝後
ARC = {  # 起跳→出手的比例, 球心, 哪隻手, 握法
 # 影片那種反手拉桿：右手舉高騙人 → 收到肚子前 → 從籃下繞過去 → 往外畫大圈 → 手往後上方伸，在另一側挑進
 'swoop': [(.13, (.25, .42, .24), 'B', None), (.34, (.10, .02, .36), 'B', None), (.52, (.00, -.34, .34), 'B', None), (.70, (.34, -.30, .32), 'R', GO), (.86, (.55, .10, .12), 'R', GW)],
 'swoop2': [(.16, (.10, .30, .32), 'B', None), (.42, (-.20, -.10, .32), 'B', None), (.62, (.08, -.40, .32), 'B', None), (.80, (.46, -.16, .22), 'R', GO), (.91, (.52, .22, .04), 'R', GW)],
 # 單手把球撐到身體外面飛過去，再從下面撈起來（J 博士）
 'wing': [(.14, (.36, .16, .30), 'R', GW), (.38, (.64, .20, .08), 'R', GW), (.62, (.46, -.34, .22), 'R', GO), (.82, (.44, -.02, .20), 'R', GW)],
 # 球從右腰往左膝掃、再從下面往上撈
 'rake': [(.18, (.26, .22, .28), 'B', None), (.44, (-.24, -.24, .28), 'B', None), (.66, (.06, -.46, .34), 'B', None), (.84, (.40, -.18, .34), 'R', GO)],
 # 指尖挑籃：手從腰邊往前上方畫一個大弧
 'iceman': [(.12, (.30, -.44, .16), 'R', GL), (.40, (.34, -.36, .38), 'R', GL), (.68, (.28, -.02, .54), 'R', GL), (.86, (.21, .34, .47), 'R', None)],
 'finger': [(.18, (.26, -.30, .26), 'R', GL), (.50, (.27, -.10, .46), 'R', GL), (.78, (.21, .24, .46), 'R', None)],
 # 躲開人從外面低低繞一圈
 'around': [(.16, (.34, -.26, .20), 'R', GL), (.42, (.56, -.22, .20), 'R', GO), (.68, (.52, .06, .26), 'R', GW), (.86, (.36, .38, .24), 'R', GW)],
 # 高手：球貼著身體側邊舉高，過頭再放
 'high': [(.22, (.26, -.04, .24), 'B', None), (.52, (.28, .24, .10), 'R', GH), (.80, (.24, .46, .12), 'R', GH)],
 # 大幅度左右換邊（歐洲步）：高高掃過頭前
 'over_top': [(.10, (-.22, .02, .26), 'B', None), (.36, (-.10, .36, .30), 'B', None), (.66, (.18, .42, .24), 'B', None)],
 # 拉桿：舉起來騙 → 收下來 → 再放
 'hang': [(.18, (.17, .46, .24), 'B', None), (.46, (.10, .02, .30), 'B', None), (.66, (.08, -.20, .30), 'B', None), (.84, (.20, .14, .34), 'B', None)],
 # 換手：右手舉高 → 換到左手 → 左邊低低撈上去
 'switch': [(.15, (.26, .42, .28), 'R', GH), (.42, (.06, .02, .36), 'B', None), (.62, (-.24, -.24, .32), 'L', None), (.82, (-.38, .06, .34), 'L', None)],
 # 拋投：球從胸前舉到頭側，手肘伸直把球往上送
 'float': [(.30, (.16, .04, .26), 'B', None), (.62, (.17, .32, .16), 'B', None)],
 'scoopf': [(.20, (.28, -.40, .20), 'R', GL), (.55, (.30, -.24, .44), 'R', GL), (.82, (.24, .12, .52), 'R', GL)]}
GLU = ((.12, -.92, -.38), (.02, .30, .95), (.52, -.78, -.18))      # 手掌朝上托著球往前上方送
RUN = {  # 助跑一步起跳的上籃：起跳→出手的比例, 球心（以胸口朝向為準）, 哪隻手, 握法
 'over': [(.20, (.16, .08, .30), 'B', None), (.52, (.19, .31, .27), 'B', None)],                                                                   # 高手：胸口→額頭→伸直
 'high': [(.18, (.17, .12, .28), 'B', None), (.46, (.20, .35, .22), 'B', None), (.76, (.22, .55, .17), 'R', GH)],                                    # 舉很高打板
 'finger': [(.16, (.17, .03, .33), 'B', None), (.42, (.25, .17, .43), 'R', GLU), (.74, (.24, .42, .41), 'R', GLU)],                                  # 指尖挑籃
 'iceman': [(.14, (.20, -.07, .36), 'B', None), (.36, (.29, .02, .50), 'R', GLU), (.66, (.28, .29, .51), 'R', GLU), (.86, (.24, .48, .41), 'R', GLU)],   # 手臂伸長長往前送的大弧
 'around': [(.15, (.25, .02, .34), 'B', None), (.40, (.47, .10, .28), 'R', GW), (.68, (.43, .37, .25), 'R', GW), (.87, (.31, .53, .25), 'R', GW)],     # 往外撐開繞過手
 'rake': [(.12, (.0, -.01, .33), 'B', None), (.38, (.17, .15, .37), 'B', None), (.72, (.25, .40, .38), 'R', GLU)],                                    # 從左邊掃到右邊往上
 'wing': [(.15, (.31, .10, .30), 'R', GW), (.42, (.55, .16, .13), 'R', GW), (.68, (.49, .39, .11), 'R', GW), (.87, (.34, .54, .17), 'R', GW)],         # 單手張開翅膀
 'scoop': [(.15, (.21, -.12, .37), 'B', None), (.42, (.29, -.04, .51), 'R', GLU), (.74, (.28, .19, .54), 'R', GLU)],                                  # 低手長長往前送
 'hang': [(.18, (.16, .30, .27), 'B', None), (.50, (.12, .02, .31), 'B', None), (.79, (.19, .25, .32), 'B', None)],                                   # 舉起來騙、收回來、再放
 'switch': [(.16, (.21, .25, .32), 'B', None), (.43, (.02, .09, .36), 'B', None), (.67, (-.19, .11, .37), 'L', None), (.86, (-.26, .36, .35), 'L', None)],   # 空中換左手
 'two': [(.20, (.06, .06, .31), 'B', None), (.55, (.03, .32, .28), 'B', None)],
 'push': [(.24, (.15, .06, .30), 'B', None), (.58, (.17, .30, .22), 'B', None)],                                                                    # 拋投
 'hookr': [(.18, (.22, .02, .30), 'B', None), (.50, (.42, .16, .18), 'R', GW), (.78, (.46, .42, .10), 'R', GW)],
 # 反手：影片那種——兩手舉高騙人 → 收到肚子前從籃下鑽過去 → 往外畫大圈 → 從另一側往後上方挑進
 'swoop': [(.13, (.15, .26, .29), 'B', None), (.29, (.12, .13, .34), 'B', None), (.47, (.04, -.16, .36), 'B', None), (.64, (.27, -.12, .38), 'R', GO), (.80, (.49, .18, .26), 'R', GW)],
 'swoop2': [(.16, (.05, .16, .34), 'B', None), (.37, (-.10, -.04, .36), 'B', None), (.55, (.10, -.17, .38), 'B', None), (.71, (.40, .0, .31), 'R', GO), (.84, (.47, .28, .18), 'R', GW)],
 'wingr': [(.14, (.33, .12, .29), 'R', GW), (.36, (.56, .12, .14), 'R', GW), (.57, (.52, -.08, .22), 'R', GO), (.73, (.51, .10, .20), 'R', GW), (.85, (.45, .32, .11), 'R', GW)],
 'cradle': [(.14, (.17, .21, .29), 'B', None), (.34, (-.11, .03, .34), 'B', None), (.54, (.05, -.17, .36), 'B', None), (.74, (.32, .0, .38), 'R', GO), (.89, (.33, .35, .34), 'R', GLU)],   # 空中畫一圈
 'plainr': [(.24, (.14, .10, .32), 'B', None), (.54, (.16, .16, .34), 'B', None), (.80, (.32, .34, .25), 'R', None)]}
RX = {'over': (72, 10), 'high': (80, 6), 'finger': (65, 32), 'iceman': (63, 34), 'around': (68, 30), 'rake': (64, 32), 'wing': (72, 30), 'scoop': (54, 28), 'hang': (72, 12), 'switch': (68, 30), 'two': (72, 8), 'push': (74, 14), 'hookr': (66, 34), 'cradle': (66, 32)}   # 出手仰角、手指上翹角度
def lay(o, e, S, start=0, dunk=False):
    """S：carry 收球後怎麼護球、cl 空中拉桿（pump 收回再放／switch 換左手／under 從下面繞到左邊／cradle 畫圈／hang 抱住滯空／wide 往外撐開）、
    fin 出手（over 高手、high 高打板、roll 挑籃、scoop 低手挑、push 拋投、two 雙手、hook 側勾、rev 反手）、r 出手相對最高點格數、oh 另一隻手（bar 橫擋、down、out、up）、legs、lean、turn、roll、spin"""
    n = len(o.D); g, a, p, c = e['gather'], e['off'], e['apex'], e['land']; r = p + S.get('r', 0); cl = S.get('cl'); fin = S.get('fin', 'over'); T = a - g; oh = OFFH[S.get('oh', 'bar')]; oh2 = OFFH[S.get('oh2', 'out')]
    if S.get('spin'): spin(o, [(a + (c - a) * u, v) for u, v in S['spin']])
    run = S.get('run'); th = 0
    if run:
        oh, oh2 = OFFR[S.get('oh', 'bar')], OFFR[S.get('oh2', 'out')]; S = dict(S); y = S.get('y', (12, 36, 42)); yawfix(o, a, r, c, *y); posture(o, a, r, c, S.get('lg', 'drive'), 'R', S.get('tp', (-3, 2, 9, 5)), w=S.get('lw', .9), lz=S.get('lz', 0)); S['legs'] = None; S['turn'] = S.get('turn', 0); S['turn0'] = 0; S['lean'] = 0
    trunk(o, pitch=[(0, 0), (a - 2, S.get('bend', 0)), (r, -S.get('lean', 0)), (c + 4, 0)], twist=[(0, 0), (a - 2, S.get('turn0', 0)), (r, S.get('turn', 8)), (c + 6, 0)], roll=[(0, 0), (a, 0), (r, S.get('roll', 7)), (c + 3, 0)])
    if S.get('legs'): airlegs(o, a, c, *S['legs'])
    P = fkD(o.D, o.hips); rt, up, fw = axes(o.D); uc = BI['UpperChest']; O = P[:, uc] + qrot(o.D[:, uc], np.broadcast_to(np.array([0, .037, -.01]), (n, 3))); rf = int(np.clip(round(r), 0, n - 1)); sh = {}
    for s, g_ in (('L', -1), ('R', 1)): d = P[rf, BI[s + 'Arm']] - O[rf]; sh[s] = np.array([d @ rt[rf] - g_ * .012, d[1] + .055, d @ fw[rf]])   # 舉手時肩膀跟著抬高
    LH = cl in ('switch',) or S.get('lh'); X = {'over': ext('R', 79, -9, .975, 'fwd', 10), 'high': ext('R', 87, -4, .985, 'fwd', 4), 'roll': ext('R', 72, -8, .965, 'up', 22), 'scoop': ext('R', 47, -8, .95, 'up', 12), 'push': ext('R', 66, -8, .97, 'fwd', 6), 'two': None, 'hook': ext('R', 62, -66, .96, 'up', 35), 'rev': ext('R', 97, 12, .95, 'back', 16), 'across': ext('R', 80, 34, .95, 'up', 30), 'rev2': ext('R', 99, -34, .97, 'back', 26), 'revu': ext('R', 104, -46, .97, 'back', 40), 'finger': ext('R', 69, -7, .985, 'up', 34), 'float': ext('R', 76, -8, .985, 'fwd', 14), 'scoopf': ext('R', 58, -6, .98, 'up', 30)}[fin]
    if run and X:   # 手往籃框的方向伸（不是往胸口的方向），仰角照手路決定
        th = chest_yaw(o, r); g_ = -1 if LH else 1; el_, up_ = RX.get(S.get('arc'), (X['el'], X['up']))
        if fin in ('rev2', 'revu', 'rev'): X = {**X, 'az': X['az'] - S.get('phi', 0) - th}
        else: X = {**X, 'el': S.get('el', el_), 'up': up_, 'az': float(np.clip(-g_ * (S.get('phi', 10) + th), -62, 62)), 'palm': 'fwd' if S.get('arc') in ('over', 'high', 'hang', 'push', 'two') and fin not in ('finger', 'roll', 'scoop', 'scoopf') else 'up', 'k': .985}
    if X: X = {**X, **S.get('x', {})}
    if LH and X: X = {**X, 'sd': 'L'}
    C = [(g + T * u, v) for u, v in CARRY[S.get('carry', 'tuck')]]; f1 = C[-1][0]; one = S.get('carry') == 'side'; R = [('b', C[0][0], *RW)] + [('b', f, *(RW if v[1] < -.05 else RB2)) for f, v in C[1:]]; L = [('b', C[0][0], *LW)] + ([] if one else [('b', f, *(LW if v[1] < -.05 else LM)) for f, v in C[1:]])
    if one: L += [('w', g + T * .42, *oh), ('w', a, *oh)]
    if start < C[0][0] - 1: C.insert(0, (start, C[0][1])); R.insert(0, ('b', start, *RW)); L.insert(0, ('b', start, *LW))
    f1 = max(f1, a - 1.5); seg = lambda u: a + (r - a) * u; mid = []   # 空中：拉桿的路徑
    BH = 'B'
    if cl == 'pump': mid = [(seg(.24), (.15, .40, .24), 'B'), (seg(.60), (.10, -.18, .27), 'B'), (seg(.84), (.15, .16, .28), 'B')]
    elif cl == 'switch': mid = [(seg(.26), (.23, .40, .32), 'R'), (seg(.56), (.01, -.10, .31), 'B'), (seg(.80), (-.17, .12, .29), 'L')]
    elif cl == 'under': mid = [(seg(.22), (.28, .28, .28), 'B'), (seg(.52), (.08, -.42, .33), 'B'), (seg(.78), (-.24, -.10, .30), 'B')]
    elif cl == 'cradle': mid = [(seg(.18), (.20, .26, .22), 'B'), (seg(.40), (-.16, -.12, .30), 'B'), (seg(.60), (.04, -.50, .30), 'B'), (seg(.82), (.31, -.10, .16), 'R')]
    elif cl == 'hang': mid = [(seg(.25), (.08, .06, .27), 'B'), (seg(.74), (.09, .02, .26), 'B')]
    elif cl == 'wide': mid = [(seg(.25), (.18, .14, .30), 'B'), (seg(.62), (.45, -.02, .17), 'R')]
    elif cl == 'duck': mid = [(seg(.24), (.12, .34, .26), 'B'), (seg(.62), (.20, -.30, .24), 'B'), (seg(.84), (.26, -.05, .30), 'R')]
    arc = (RUN if run and S.get('arc') in RUN else ARC).get(S.get('arc')); grip = {}
    if arc: mid = [(seg(u), v, w) for u, v, w, G in arc]; grip = {seg(u): G for u, v, w, G in arc if G}; f1 = min(f1, mid[0][0] - .8)
    elif cl: pass
    else: mid = [(max(seg(.45), f1 + 1.5), {'over': (.17, .30, .24), 'high': (.16, .36, .18), 'roll': (.18, .16, .33), 'scoop': (.20, -.10, .38), 'push': (.13, .32, .17), 'two': (.03, .34, .24), 'hook': (.30, .24, .16), 'rev': (.15, .32, .20), 'across': (.04, .24, .30), 'rev2': (.30, .20, .20), 'revu': (.40, .0, .20), 'finger': (.24, .05, .44), 'float': (.17, .30, .17), 'scoopf': (.28, -.1, .46)}[fin], 'B' if fin in ('two', 'push', 'over', 'high', 'float') else 'R')]
    C = [k for k in C if k[0] < mid[0][0] - 1.2]; R = [k for k in R if k[1] < mid[0][0] - 1.2]; L = [k for k in L if k[1] < mid[0][0] - 1.2]
    lastL = lastR = None
    for f, v, w in mid:
        C.append((f, v)); lowv = v[1] < -.05
        if w in 'BR': R.append(('b', f, *grip[f]) if f in grip else ('b', f, *((RW if lowv else (RU if fin in ('roll', 'scoop', 'across') and f == mid[-1][0] else RB2)) if not (cl == 'wide' and w == 'R') else ((.10, -.85, .50), (.75, .05, .60), (.35, -.60, -.70))))); lastR = f
        elif f > (lastR or 0): R.append(('w', f, (.24, -.12, .34), (-.10, .20, .97), (-.6, -.75, .2), (.55, -.75, -.30)))
        if w in 'BL': L.append(('b', f, *((LW if lowv else LM) if w == 'B' else ((-.34, -.70, -.62), (-.10, .62, -.35), (-.35, -.80, .45))))); lastL = f
        elif f > (lastL or 0): L.append(('w', f, *oh))
    if fin == 'two':
        c2 = S.get('c2', (.02, .60, .26)); C.append((r, c2)); R.append(('b', r, (.93, -.30, -.20), (-.05, .85, .50), (.75, -.55, .30))); L.append(('b', r, (-.93, -.30, -.20), (.05, .85, .50), (-.75, -.55, .30)))
        R += [('w', r + 3, (.17, .50, .30), (-.05, .35, .93), (-.40, -.85, .30), (.75, -.55, .30)), ('w', c, (.24, .10, .38), (-.1, .2, .97), (-.3, -.93, .1), (.6, -.75, -.1))]; L += [('w', r + 3, (-.17, .50, .30), (.05, .35, .93), (.40, -.85, .30), (-.75, -.55, .30)), ('w', c, (-.24, .10, .38), (.1, .2, .97), (.3, -.93, .1), (-.6, -.75, -.1))]
    else:
        sd = X['sd']; cc, gg, fd = ekey(sh[sd], X); s1 = 1 if sd == 'R' else -1; C.append((r, tuple(cc))); po = {'over': (.40, -.55, .45), 'high': (.40, -.55, .45), 'roll': (.50, -.75, .10), 'scoop': (.45, -.85, -.10), 'push': (.30, -.60, .60), 'hook': (.30, -.80, -.45), 'rev': (.55, -.20, .70), 'across': (.55, -.65, .40), 'rev2': (.80, -.10, .55), 'revu': (.85, -.15, .45), 'finger': (.50, -.80, .05), 'float': (.35, -.60, .50), 'scoopf': (.48, -.85, -.05)}[fin]; po = (po[0] * s1, po[1], po[2])
        el, az = X['el'], X['az']; D2 = lambda e_, a_, k_: tuple((lambda e__, a__: np.array([-np.cos(e__) * np.sin(a__) * s1, np.sin(e__), np.cos(e__) * np.cos(a__)]) * k_)(np.radians(e_), np.radians(a_))); aft = {'over': ((0, .15, .99), (0, -.99, .15), el - 2), 'high': ((0, .55, .83), (0, -.83, .55), el - 2), 'roll': ((0, .97, .25), (0, .25, -.97), el + 9), 'scoop': ((0, .92, .40), (0, .40, -.92), el + 24), 'push': ((0, -.35, .94), (0, -.94, -.35), el), 'hook': ((-.85 * s1, .40, .30), (-.40 * s1, -.88, -.20), el + 14), 'rev': ((0, .35, -.94), (0, -.94, -.35), el + 2), 'across': ((-.30 * s1, .90, .10), (0, .10, -.99), el + 5), 'rev2': ((-.15 * s1, .45, -.88), (0, -.88, -.45), el - 4), 'revu': ((-.30 * s1, .60, -.74), (0, -.74, -.60), el - 8), 'finger': ((0, .80, .60), (0, .60, -.80), el + 12), 'float': ((0, .10, .99), (0, -.99, .10), el - 1), 'scoopf': ((0, .90, .44), (0, .44, -.90), el + 18)}[fin]
        if run:
            ar = np.radians(X['az']); rz_ = lambda v: (v[0] * np.cos(ar) - s1 * v[2] * np.sin(ar), v[1], s1 * v[0] * np.sin(ar) + v[2] * np.cos(ar)); aft = (rz_(aft[0]), rz_(aft[1]), aft[2]); po = rz_(po)
        K = [('b', r, tuple(gg), tuple(fd), po), ('s', r + 3.2, D2(aft[2], az, .97), aft[0], aft[1], po), ('s', c - 1, D2(aft[2] - 14, az, .90), aft[0], aft[1], po), ('w', c + 6, (.27 * s1, .02, .37), (-.10 * s1, .15, .98), (-.20 * s1, -.97, .12), (.55 * s1, -.80, -.20)), ('w', c + 14, (.30 * s1, -.32, .24), (-.12 * s1, -.35, .92), (-.85 * s1, -.45, -.10), (.55 * s1, -.40, -.75))]
        o1, o2 = oh, oh2; m = (lambda q: q) if sd == 'R' else (lambda q: tuple((-v[0], v[1], v[2]) for v in q)); J = [('w', r, *m(o1)), ('w', (r + c) / 2 + 1, *m(o2)), ('w', c + 7, *m(OFFH['down'])), ('w', c + 14, *m(OFFH['down']))]
        if sd == 'R': R += K; L += J
        else: L += K; R += J
    B, w = arms(o, C, R, L, shR=[(0, 0), (g, 0), (r - 3, 10 if LH else 16), (r, 8 if LH else 24), (c, 6), (c + 6, 0)], shL=[(0, 0), (g, 0), (r - 3, 10), (r, 24 if LH or fin == 'two' else 6), (c, 4), (c + 6, 0)], w=[(start, 0), (start + 4, 1), (n + 1, 1)] if start > 0 else None); return B, w, r
# ---------- 灌籃 ----------
RC = ((.10, -.72, .62), (.30, .70, -.55), (.60, .15, .55))      # 手往後拉到頭後（戰斧）：手掌在球前下方、手指朝後上
RK = ((-.35, -.86, .20), (.82, -.10, .45), (.45, -.60, -.55))    # 手腕扣住球、手臂往外或往下甩
RT = ((.16, .55, -.78), (-.02, .80, .52), (.55, -.50, .55))      # 扣下去之前：手掌在球的後上方
def hold_on(o, B, w, r, m=3):   # 扣下去之後手再帶著球往下兩三格（球穿過籃框才放手）
    P = fkD(o.D, o.hips); f = int(np.floor(r + .01)); n = len(B); hs = [BI['LHand'], BI['RHand']]; W = w[f]; s = max(1e-6, W.sum())
    for i in range(f + 1, min(n, f + m + 1)): d = sum(W[j] * (P[i, hs[j]] - P[f, hs[j]]) for j in range(2)) / s; B[i] = B[f] + d; w[i] = W
    return B, w
def m3(q): return tuple((-v[0], v[1], v[2]) for v in q)
DUNK = {  # 起跳到出手的比例, 球心, 哪隻手拿, 右手握法
 'tom1': [(.02, (.15, .02, .27), 'B', None), (.24, (.20, .34, .20), 'B', RB2), (.50, (.27, .40, -.27), 'R', RC), (.74, (.25, .46, -.30), 'R', RC)],
 'tom2': [(.02, (.04, -.04, .28), 'B', None), (.22, (.02, .30, .25), 'B', RB2), (.44, (.0, .40, -.18), 'B', RC), (.80, (.0, .33, -.30), 'B', RC)],
 'power2': [(.02, (.05, -.08, .29), 'B', None), (.24, (.02, .24, .28), 'B', RB2), (.48, (.0, .44, -.08), 'B', RC), (.80, (.0, .40, -.23), 'B', RC)],
 'one': [(.02, (.15, .02, .27), 'B', None), (.28, (.21, .34, .24), 'R', RB2), (.56, (.27, .50, -.10), 'R', RC), (.76, (.25, .52, -.17), 'R', RC)],
 'side': [(.02, (.16, .00, .26), 'B', None), (.32, (.46, .16, .16), 'R', RK), (.56, (.60, .36, .02), 'R', RK), (.78, (.44, .62, .02), 'R', RB2)],
 'cradle': [(.0, (.10, .00, .30), 'B', None), (.22, (-.20, -.02, .33), 'B', None), (.42, (-.02, -.28, .37), 'B', None), (.62, (.36, -.12, .24), 'R', RK), (.82, (.38, .38, -.02), 'R', RC)],
 'wind': [(.0, (.14, .05, .30), 'B', None), (.18, (.10, .30, .34), 'R', RB2), (.36, (.02, -.06, .46), 'R', RK), (.52, (.14, -.46, .26), 'R', RK), (.68, (.46, -.26, -.06), 'R', RK), (.84, (.40, .36, -.14), 'R', RC)],
 'pump2': [(.0, (.03, .08, .31), 'B', None), (.24, (.01, .33, .28), 'B', RB2), (.54, (.01, -.02, .37), 'B', None), (.82, (.01, .42, .12), 'B', RB2)],
 'pump1': [(.0, (.12, .08, .31), 'B', None), (.24, (.14, .34, .28), 'B', RB2), (.52, (.10, -.02, .36), 'B', None), (.80, (.24, .44, .0), 'R', RC)],
 'low2': [(.0, (.10, .04, .31), 'B', None), (.26, (.22, -.02, .30), 'B', None), (.50, (.02, -.26, .37), 'B', None), (.70, (-.12, .02, .35), 'B', None), (.87, (-.02, .43, .16), 'B', RB2)],
 'rev2': [(.0, (.04, .04, .30), 'B', None), (.45, (.01, .34, .26), 'B', RB2), (.80, (.01, .56, .04), 'B', RC)],
 'revpump': [(.0, (.04, .06, .30), 'B', None), (.24, (.01, .34, .27), 'B', RB2), (.54, (.01, .0, .36), 'B', None), (.84, (.01, .50, .08), 'B', RC)]}
def dnk(o, e, S, start=0):
    """S：st 上面的手臂路徑、two 雙手、carry 助跑時怎麼抱球、rev 背對籃框往後扣、oh 另一隻手、legs、lean、turn、roll、spin"""
    n = len(o.D); a, p, c = e['off'], e['apex'], e['land']; g = e.get('gather', a - 12); r = e['rel'] + S.get('r', -2); T = a - g; st = S['st']; two = S.get('two', st in ('tom2', 'power2', 'pump2', 'low2', 'rev2', 'revpump')); rev = st.startswith('rev'); oh = OFFH[S.get('oh', 'out')]
    if S.get('spin'): spin(o, [(a + (c - a) * u, v) for u, v in S['spin']])
    if S.get('run'):   # 助跑一步起飛：身體朝著籃框、前膝帶起來，不會在空中轉到側面
        y = S.get('y', (6, 8, 10) if two else (10, 30, 36)); yawfix(o, a, r, c, *y); posture(o, a, r, c, S.get('lg', 'spread'), 'R', S.get('tp', (-3, 0, 1, 4)), w=.92, lz=S.get('lz', 0)); S = dict(S, legs=None)
    ln = S.get('lean', 8); ln = max(ln, 13) if two else max(ln, 10); sn = S.get('snap', 27 if two else 19); trunk(o, pitch=[(0, 0), (a, 0), (a + (r - a) * .66, -ln), (r - .5, sn * .82), (r + 2, sn), (c + 5, 0)], twist=[(0, 0), (a, 0), (a + (r - a) * .6, -S.get('turn', 0 if two else 12)), (r + 1, 0 if two else 10), (c + 6, 0)], roll=[(0, 0), (a, 0), (r, S.get('roll', 0 if two else 8)), (c + 2, 0)])
    if S.get('legs'): airlegs(o, a, c, *S['legs'], inn=.5, out=.7)
    P = fkD(o.D, o.hips); rt, up, fw = axes(o.D); uc = BI['UpperChest']; O = P[:, uc] + qrot(o.D[:, uc], np.broadcast_to(np.array([0, .037, -.01]), (n, 3))); rf = int(np.clip(round(r), 0, n - 1)); d = P[rf, BI['RArm']] - O[rf]; sh = np.array([d @ rt[rf] - .012, d[1] + .055, d @ fw[rf]])
    car = CARRY[S.get('carry', 'tuck')]; C = [(g + T * u, v) for u, v in car if u < .9]; R = [('b', f, *(RW if v[1] < -.05 else RB2)) for f, v in C]; L = [('b', f, *(LW if v[1] < -.05 else LM)) for f, v in C]
    if start < C[0][0] - 1: C.insert(0, (start, C[0][1])); R.insert(0, ('b', start, *RW)); L.insert(0, ('b', start, *LW))
    left2 = None; hand = 'B'
    for u, v, w, gr in DUNK[st]:
        f = a + (r - a) * u; C.append((f, v)); lo = v[1] < -.05; G = gr or (RW if lo else RB2); R.append(('b', f, *G))
        if w == 'B': L.append(('b', f, *(m3(gr) if gr and gr is not RB2 else (LW if lo else (m3(RB2) if two else LM)))))
        elif hand == 'B': L.append(('w', f, *OFFH['up'])); L.append(('w', f + (r - f) * .6, *oh))
        hand = w
    if two:
        c2 = S.get('c2', (.0, .60, -.20) if rev else (.0, .54, .41)); C.append((r, c2)); q = ((.66, .30, -.68), (-.30, .62, .72), (.80, -.35, .35)) if not rev else ((.66, .30, .68), (-.30, .62, -.72), (.80, -.10, .45)); R.append(('b', r, *q)); L.append(('b', r, *m3(q)))
        dz = -1 if rev else 1; K = [('w', r + 3, (.14, .34, .44 * dz), (-.05, .10, .99 * dz), (-.10, -.98, -.05), (.75, -.45, .30)), ('w', c, (.22, .10, .38), (-.10, .20, .97), (-.25, -.95, .10), (.65, -.70, -.10)), ('w', c + 7, (.28, -.26, .28), (-.12, -.25, .95), (-.80, -.50, -.10), (.55, -.45, -.70))]; R += K; L += [(k[0], k[1], *m3(k[2:])) for k in K]
    else:
        x = ext('R', S.get('el', 73), -.8 * chest_yaw(o, r) if S.get('run') else S.get('az', 2), .975, 'fwd', 22); cc, gg, fd = ekey(sh, x); C.append((r, tuple(cc))); R.append(('b', r, tuple(gg), tuple(fd), (.50, -.35, .60)))
        R += [('w', r + 3, (.17, .30, .47), (-.05, -.20, .97), (-.10, -.97, -.20), (.70, -.45, .30)), ('w', c, (.24, .06, .40), (-.10, .10, .98), (-.25, -.95, .10), (.65, -.70, -.10)), ('w', c + 7, (.29, -.28, .26), (-.12, -.25, .95), (-.80, -.50, -.10), (.55, -.45, -.70))]
        if hand == 'B': L.append(('w', r, *oh))
        L += [('w', c, *OFFH['out']), ('w', c + 8, *OFFH['down'])]
    B, w = arms(o, C, R, L, shR=[(0, 0), (a, 0), (a + (r - a) * .6, 20), (r, 22), (c, 6), (c + 6, 0)], shL=[(0, 0), (a, 0), (a + (r - a) * .6, 20 if two else 6), (r, 22 if two else 4), (c, 4), (c + 6, 0)], w=[(start, 0), (start + 4, 1), (n + 1, 1)] if start > 0 else None); B, w = hold_on(o, B, w, r); return B, w, r

# ---------- 空中接力：助跑起跳時兩手空著往上伸，在最高點附近接到球，直接扣進去 ----------
def oopd(o, e, S, start=0):
    """S：two 雙手扣、legs、lean、k 接球時間（起跳到扣下的比例）；事件 top＝接到球的那一格"""
    n = len(o.D); a, p, c = e['off'], e['apex'], e['land']; r = min(e['rel'] + 1.0, a + (c - a) * S.get('ru', .64)); k = a + (r - a) * S.get('k', .60); two = S.get('two', True)   # 最高點附近接到、馬上扣（太晚扣就得跳超高、飄在空中）
    if S.get('lg'): yawfix(o, a, r, c, *S.get('y', (6, 8, 10) if two else (10, 26, 34))); posture(o, a, r, c, S['lg'], 'R', S.get('tp', (-3, -4, 4, 5)), w=.92, lz=S.get('lz', 1))
    trunk(o, pitch=[(0, 0), (a, 0), (k, -S.get('lean', 7)), (r + 1, S.get('snap', 8)), (c + 4, 0)], twist=[(0, 0), (a, 0), (k, 0), (r - 1, 0 if two else -10), (r + 2, 0 if two else 9), (c + 6, 0)], roll=[(0, 0), (k, 0), (r, 0 if two else 7), (c + 2, 0)])
    if S.get('legs'): airlegs(o, a, c, *S['legs'], inn=.5, out=.7)
    P = fkD(o.D, o.hips); rt, up, fw = axes(o.D); uc = BI['UpperChest']; O = P[:, uc] + qrot(o.D[:, uc], np.broadcast_to(np.array([0, .037, -.01]), (n, 3))); rf = int(np.clip(round(r), 0, n - 1)); d = P[rf, BI['RArm']] - O[rf]; sh = np.array([d @ rt[rf] - .012, d[1] + .055, d @ fw[rf]])
    s0 = max(start, a - 9); U = [('w', s0, (.27, -.28, .18), (-.10, -.35, .93), (-.92, -.30, .10), (.50, -.45, -.75)), ('w', a - 1, (.27, .02, .36), (-.05, .62, .78), (-.50, -.25, .83), (.75, -.65, -.05)), ('w', a + (k - a) * .5, (.18, .38, .30), (-.06, .93, .36), (-.42, -.18, .89), (.82, -.45, .20)), ('b', k, *RB2)]
    R = list(U); L = [(q[0], q[1], *m3(q[2:])) for q in U]; C = [(0, (.0, .58, .30)), (k, (.0, .60, .27)), (k + (r - k) * .45, (.0, .60, .13) if two else (.10, .58, .06))]
    R.append(('b', C[-1][0], *RB2)); K = [('w', r + 3, (.14, .34, .44), (-.05, .10, .99), (-.10, -.98, -.05), (.75, -.45, .30)), ('w', c, (.22, .10, .38), (-.10, .20, .97), (-.25, -.95, .10), (.65, -.70, -.10)), ('w', c + 7, (.28, -.26, .28), (-.12, -.25, .95), (-.80, -.50, -.10), (.55, -.45, -.70))]
    if two:
        L.append(('b', C[-1][0], *m3(RB2))); C.append((r, (.0, .60, .34))); q = ((.66, .30, -.68), (-.30, .62, .72), (.80, -.35, .35)); R.append(('b', r, *q)); L.append(('b', r, *m3(q))); R += K; L += [(w[0], w[1], *m3(w[2:])) for w in K]
    else:
        L.append(('w', C[-1][0] + .5, (-.22, .46, .22), (.05, .90, .42), (.60, -.60, .40), (-.80, -.50, .20))); x = ext('R', S.get('el', 74), -.8 * chest_yaw(o, r) if S.get('lg') else 2, .975, 'fwd', 22); cc, gg, fd = ekey(sh, x); C.append((r, tuple(cc))); R.append(('b', r, tuple(gg), tuple(fd), (.50, -.35, .60)))
        R += [('w', r + 3, (.17, .30, .47), (-.05, -.20, .97), (-.10, -.97, -.20), (.70, -.45, .30)), *K[1:]]; L += [('w', r, *OFFH['out']), ('w', c, *OFFH['out']), ('w', c + 8, *OFFH['down'])]
    B, w = arms(o, C, R, L, shR=[(0, 0), (a, 0), (k, 22), (r, 22), (c, 6), (c + 6, 0)], shL=[(0, 0), (a, 0), (k, 22), (r, 22 if two else 4), (c, 4), (c + 6, 0)], w=[(s0, 0), (a - 2, 1), (n + 1, 1)]); B, w = hold_on(o, B, w, r); return B, w, r, k
