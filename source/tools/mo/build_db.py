# 產生遊戲用動作資料庫：game/assets/mo.bin
import zlib, json; from events import *
OUT = '/home/claude/work/game/assets/mo.bin'; ALL = []
def sm(pat): return load_sm(sorted(glob.glob(f'{EXT}/sm*/**/*{pat}.pt', recursive=True))[0])
def smcal(): return subject_cal('sm', [sm(x) for x in ('catch_012', 'catch_016', 'rebound_002', 'pass_001', 'shot_001', 'pick_40' if False else 'catch_020')], 'sm')
def add(name, c, cal, a=0, b=None, sets='F', ev=None, trim=3, info=None, x=None, **kw):
    n = len(c.D); a = max(a, trim); b = min(n if b is None else b, n - trim); o = clean(c, cal, a, b, **kw); f2 = lambda f: (f - a) / 2
    ALL.append(dict(name=name, c=o, sets=sets, x=x, ev=[(f2(r), x, f2(k), y) for r, x, k, y in ev if k - a > 2 and r < b + 20] if ev else None, info={k: ([round(f2(x), 1) for x in v] if isinstance(v, (list, tuple)) else round(f2(v), 1)) for k, v in (info or {}).items()})); return o
CUT = {'104_53': (0, 80), '104_54': (0, 69), '104_55': (0, 152), '104_06': (0, 64), '104_08': (0, 80), '104_56': (34, None), '104_57': (42, None), '104_09': (58, None), '104_10': (55, None), '102_15': (0, 73)}   # 這位演員跑步時腳部標記會翻轉，只取乾淨的部分
def F(names, sets='F', **kw):
    for n in names.split():
        try: add(n, cmu(n), cal_of(n), *CUT.get(n, (0, None)), sets=sets, **kw)
        except IndexError: print('missing', n)
def D(n, a=0, b=None, sets='D'):
    c = cmu(n); L = len(c.D); ev = parse(E102[n], L) if n in E102 else None
    if ev is None: o = clean(c, cal_of(n), fps=60); ev = EVD[n](o) if callable(EVD[n]) else parse(EVD[n], L)
    if n in CUT: a, b = CUT[n]
    add(n, c, cal_of(n), a, b, sets=sets, ev=ev)
EVD = {**{n: (lambda o: auto(o, 'R')) for n in ('06_02', '06_03', '06_05', '06_06', '06_07', '06_08', '06_09', '06_10', '06_11')}, '06_04': lambda o: auto(o, 'L'), '06_12': lambda o: [e for e in auto(o, 'R') if e[0] < 60 or e[0] > 150] + [(73, 'R', 92, 'L'), (123, 'L', 142, 'R')], '06_14': 'R14 L30 L50'}
def main():
    j = load_jl(); jc = subject_cal('jl', [j], 'jl'); add('jl', j, jc, 420, 18040, 'F', trim=0)
    F('16_35 16_36 16_45 16_46 09_01 09_03 09_06 35_17 35_19 35_21 35_24 102_10 127_06 127_07 127_08 143_01 141_01 141_02 141_03')   # 直線跑
    F('104_53 104_54 104_55 143_03 127_03 127_04 104_06 104_08 141_34 143_42')            # 起跑
    F('104_56 104_57 104_09 104_10 16_08 16_57 127_05 143_02 127_17 127_18 127_19 127_20 128_05 128_06 128_07 128_08')   # 急停、停了再跑
    F('16_37 16_38 16_39 16_40 16_41 16_42 16_43 16_44 16_48 16_49 16_50 16_51 16_52 16_53 16_54 16_55 16_56 127_09 127_10 127_11 127_12 127_13 127_14 127_15 127_16 128_02 128_03 38_03 143_04')   # 轉彎
    F('143_39 143_40 141_31 141_32 141_33')   # 倒退、側移
    for p in ('runOffBall_004', 'runOffBall_002'): add(p, sm(p), smcal(), sets='F')
    F('102_22 102_23 102_24 102_25 102_26 102_27 102_28', 'G')   # 防守
    from t2m import load_t2
    for n, a, b in (('dStance', 0, None), ('dSlideL', 0, None), ('dSlideR', 0, None), ('dZig', 0, None), ('dBack', 0, None), ('dClose', 70, None)): c, cal = load_t2(n); add(n, c, cal, a, b, sets='G')
    for n, a, b in (('iOff1', 0, None), ('iOff2', 250, None), ('sCatch', 0, 46), ('aCatch', 0, 40)): c, cal = load_t2(n); add('r_' + n, c, cal, a, b, sets='R')   # 沒球時的預備站姿
    for n, a, b, e in (('xBring', 162, 476, 'R188 R206 R246 R266 R297 R313 R344 R362 R395 R413 R456 R470'), ('xShield', 40, 192, 'R63 R88 R110 R121 R143 R153 R175 R188'), ('xSize', 190, 446, 'R207 R224 R248 R268 R291 L318 L347 R356 R379 R389 R417 R427')): c, cal = load_t2(n); add(n, c, cal, a, b, sets='D', ev=parse(e, len(c.D)))   # 慢慢運球過半場、護球、原地換手
    for n, a, b in (('iRest1', 0, None), ('iTalk', 380, None), ('eRef', 170, None)): c, cal = load_t2(n); add('w_' + n, c, cal, a, b, sets='W')   # 死球時的放鬆站姿
    for n in E102: D(n)
    import author
    def crouch(o, dy, tilt): author.hands(o, low=[(0, dy), (len(o.D), dy)], pitch=[(0, tilt), (len(o.D), tilt)])   # 這幾段的演員站得太直：骨盆壓低、膝蓋彎、上身微微前傾，腳步不變
    crouch(next(e['c'] for e in ALL if e['name'] == 'xBring'), .075, 4)
    for n in ('06_02', '06_03', '06_04', '06_05', '06_06', '06_07', '06_08', '06_09', '06_10', '06_11', '06_12'): D(n); crouch(ALL[-1]['c'], .072, 4)
    c = cmu('06_13'); o = clean(c, cal_of('06_13'), fps=60); evs = []; t = 0
    while t < len(o.D) - 120:   # 花式運球：分段推定
        s = Clip('x', 60, o.D[t:], o.hips[t:]); q, ev = dp(s)
        if not ev: break
        evs += [(r + t, a, k + t, b) for r, a, k, b in ev]; t = q[-1][0] + t - 4 if len(q) > 1 else t + 120
    evs.sort(); add('06_13', c, cal_of('06_13'), sets='D', ev=evs)
    for p in ('013_018pickle_run_3', '013_018pickle_run2_3', 'pick2run_3', 'lrun_1', 'pick2rrun_2', '040_018pickle_rturnover_30', 'llegturn_35', '044_006pickle_lleg_2', '045_017pickle_lleg_008', 'pick2back_7'): c = sm(p); add(p, c, smcal(), sets='D', ev=[tuple(int(x) if not isinstance(x, str) else x for x in e) for e in sm_events(c)])
    F('102_29', 'H'); add('102_20h', cmu('102_20'), cal_of('102_20'), 0, 92, 'H'); add('06_02h', cmu('06_02'), cal_of('06_02'), 0, 82, 'H'); crouch(ALL[-1]['c'], .06, 3); add('06_03h', cmu('06_03'), cal_of('06_03'), 0, 62, 'H'); crouch(ALL[-1]['c'], .06, 3)
    import actions; actions.build(add, cmu, cal_of, sm, smcal); import sig; sig.build(ALL)
    import ambient; ambient.build(add, cmu, cal_of); sig.desk(ALL); import ui; ui.build(ALL)
    add('lg1', cmu('102_17'), cal_of('102_17'), sets='M', ev=[(32, 'L', 41, 'L'), (51, 'L', 60, 'R'), (73, 'R', 81, 'R')])   # 跑動胯下：同一段動作，球提早從兩腿張開時穿過
    # crossover：腳步取自真人側切／生成的低姿勢變向，手與球依照教學重編（先往持球手那側騙、壓低、球過膝蓋以下、外側腳蹬出去）
    def mv(name, src, a, b, fn, ev, mir=False, **kw):
        c, cal = load_t2(src) if src[0] == 'x' else (cmu(src), cal_of(src)); add(name, c, cal, a, b, sets='M', ev=ev, trim=2); o = ALL[-1]['c']
        if mir: author.mirror(o)
        fn(o, a, **kw)
    mv('cx1', 'xCro1', 84, 232, author.cx1, [(92, 'R', 106, 'R'), (122, 'R', 138, 'L'), (151, 'L', 170, 'L'), (186, 'L', 208, 'L')])
    mv('cx2', '127_13', 3, 92, author.cx2, [(25, 'R', 41, 'L'), (54, 'L', 74, 'L')])
    mv('cx3', '127_14', 3, 75, author.cx2, [(19, 'R', 35, 'L'), (48, 'L', 68, 'L')], mir=True, dt=-6)
    mv('cdb', 'xDbl', 62, 234, author.cdb, [(88, 'R', 102, 'L'), (119, 'L', 134, 'R'), (152, 'R', 172, 'R'), (190, 'R', 212, 'R')])
    def mv3(name, src, a, b, fn, ev, info=None):   # 先剪接／倒放，再編排手部；事件直接用 30fps 格數
        c, cal = load_t2(src) if src[0] in 'si' else (cmu(src), cal_of(src)); add(name, c, cal, a, b, sets='M', trim=2); e = ALL[-1]; e['c'] = fn(e['c']); e['ev'] = ev; e['info'] = info or {}
    mv3('hs1', '127_17', 8, 212, lambda o: author.hs1(author.splice(o, 26, 62)), [(4, 'R', 14, 'R'), (34, 'R', 44, 'R'), (55, 'R', 65, 'R')])
    mv3('sbk', 'sStep', 46, 99, lambda o: author.sbk(author.reverse(o)), [(3, 'R', 12, 'R')], dict(off=6, land=13, set=22))
    EVI = []; r = 4; per = [20, 21, 19, 20, 22, 20, 19, 21, 20, 21]
    for q in per: EVI.append((r, r + 10)); r += q
    mv3('dIdle', 'iPost', 0, 418, lambda o: author.didle(o, EVI), [(r, 'R', c, 'R') for r, c in EVI if c < 204]); ALL[-1]['sets'] = 'D'
    mv3('hTri', 'iPost', 0, 418, author.triple, []); ALL[-1]['ev'] = None; ALL[-1]['sets'] = 'T'
    for i_, (src, a_, b_) in enumerate((('127_17', 4, 116), ('127_18', 6, 124), ('104_56', 6, 140), ('16_08', 6, 116), ('128_07', 4, 104))):   # 運球急停：每段兩種拍球時機，方便接上任何一刻
        for h_ in (0, 1):
            n_ = (b_ - a_) // 2; EVS = [(r, r + 10 + (r < 14)) for r in range(3 + 10 * h_, n_ + 18, 20)]; mv3(f'dStop{i_ + 1}{"ab"[h_]}', src, a_, b_, lambda o, E=EVS: author.dstop(o, E), [(r, 'R', c, 'R') for r, c in EVS if c < n_ - 1]); ALL[-1]['sets'] = 'D'
    mv3('poB', 'iPost', 96, 170, lambda o: author.post(o, True), [(2, 'R', 12, 'R'), (20, 'R', 30, 'R')])
    mv3('poI', 'iPost', 96, 188, lambda o: author.post(o, False), [(4, 'R', 14, 'R'), (25, 'R', 35, 'R')])
    # 後撤步：真人往前跳步倒著放（騰空是拋物線，倒放一樣自然），落地就是蹲低準備投籃
    c = cmu('16_06'); cr = Clip('16_06', 60, c.D[::-1].copy(), c.hips[::-1].copy()); cr.src = c.src; cr.J = {k: v[::-1].copy() for k, v in c.J.items()}; add('sb1', cr, cal_of('16_06'), 40, 112, sets='M', ev=[(47, 'R', 76, 'R')], info=dict(off=55, land=78), minc=6)
    import pickle; pickle.dump(ALL, open('/tmp/all.pkl', 'wb'))   # 以上是比賽動作；肢體語言常常要調，另外接著做（gestbuild.py 可以只重做後半段）
    extra(); write()
def extra():
    import real; real.build(ALL, add); import gest; gest.build(ALL)
def ctype(e, r, a, k, h):   # 換手方式：x 體前、l 胯下、b 背後、s 轉身
    if e['name'] in ('102_11', '102_12', '102_15'): return 's'
    if 'pick2back' in e['name']: return 'b'
    o = e['c']; n = len(o.D); r, k = int(round(r)), int(round(k))
    if r < 0 or k >= n: return 'x'
    P = fkD(o.D, o.hips); m = (r + k) // 2; hd = heading(o.D)[m]; mid = (palm(o, a, P)[r] + palm(o, h, P)[k]) / 2 - P[m, 0]; z = lambda v: np.sin(hd) * v[0] + np.cos(hd) * v[2]; zl, zr = z(P[m, BI['LToe']] - P[m, 0]), z(P[m, BI['RToe']] - P[m, 0])
    return 'l' if abs(z(mid)) < .24 and max(zl, zr) > .33 and min(zl, zr) < -.1 else 'x'
LYING = {'dv1'}   # 會趴到地上的片段：趴著時骨盆、胸口的「前方」是朝地板，面向要改用身體的軸線（髖→頭）來算
def heading_lying(D, hips):
    P = fkD(D, hips); n = len(D); f = qrot(D[:, 0], np.broadcast_to([0, 0, 1.0], (n, 3))) + qrot(D[:, 3], np.broadcast_to([0, 0, 1.0], (n, 3))); sp = P[:, BI['Neck']] - P[:, 0]; sp = sp / np.linalg.norm(sp, axis=1, keepdims=True)
    hz = np.hypot(sp[:, 0], sp[:, 2]); w = np.clip((hz - .5) / .3, 0, 1); w = w * w * (3 - 2 * w); sg = np.where(f[:, 1] < 0, 1.0, -1.0)   # 臉朝下：頭的方向就是前方；臉朝上：反過來
    fh = f[:, [0, 2]] / np.maximum(1e-6, np.linalg.norm(f[:, [0, 2]], axis=1, keepdims=True)); sh = sp[:, [0, 2]] / np.maximum(1e-6, hz[:, None]) * sg[:, None]; v = fh * (1 - w[:, None]) + sh * w[:, None]; return np.arctan2(v[:, 0], v[:, 1])
def write():
    import types, despike; FX = {}; rp = np.zeros(4, int)   # 最後一道修整：一格之內突然翻轉的關節抹平（位置不變）
    for e in ALL: q = types.SimpleNamespace(D=e['c'].D.copy(), hips=e['c'].hips); rp += despike.fix(q, e['name']); rp += despike.fix(q, e['name']); FX[id(e)] = q.D
    print('抹平翻轉', rp.tolist())
    Q, HP, RT, KB, meta, BL, WB = [], [], [], [], [], [], []; s = 0
    for e in ALL:
        c = e['c']; cD = FX[id(e)]; n = len(cD); h = c.hips; hd = np.unwrap(heading_lying(cD, h) if e['name'] in LYING else heading(cD)); pad = lambda x, m=12: np.pad(x, [(m, m)] + [(0, 0)] * (x.ndim - 1), mode='reflect', reflect_type='odd'); cut = lambda x, m=12: x[m:-m]
        if n > 13: rx = cut(gf(pad(h[:, [0, 2]]), 2.6, axis=0)); ry = cut(gf(pad(hd), 4.0))
        else: rx, ry = h[:, [0, 2]].copy(), hd.copy()
        rx0 = rx - (rx[0] + rx[-1]) / 2 if n < 3000 else rx - rx.mean(0); iy = qaxis([0, 1, 0], -ry); D_ = cD.copy(); L_ = locals_(D_); L_[:, 0] = qmul(iy, D_[:, 0]); off = h - np.stack([rx[:, 0], 0 * ry, rx[:, 1]], 1); lo = qrot(iy, off)
        L_ = np.where(L_[..., 3:4] < 0, -L_, L_); Q.append(np.round(L_[..., :3] * 8192).astype(np.int16)); HP.append(np.round(lo * 4000).astype(np.int16)); RT.append(np.column_stack([np.round(rx0 * 2000), np.round(np.arctan2(np.sin(ry), np.cos(ry)) * 10000)]).astype(np.int16)); KB.append((c.K[:, 0] * 1 + c.K[:, 1] * 2).astype(np.uint8))
        m = dict(n=e['name'], s=s, l=n, t=e['sets']); 
        if e['ev']: m['ev'] = [[round(float(a), 1), x, round(float(b), 1), y] + ([ctype(e, a, x, b, y)] if x != y else []) for a, x, b, y in e['ev']]
        if e['info']: m['i'] = e['info']
        if e.get('x'): m.update(e['x'])
        if e['sets'] not in ('A', 'N', 'M'):   # 彎腰彎太低、快趴到地上的格子不拿來接（前面幾格也避開，才不會播進去）
            P_ = fkD(cD, h); v_ = P_[:, BI['Neck']] - P_[:, 0]; ln = np.degrees(np.arccos(np.clip(v_[:, 1] / np.linalg.norm(v_, axis=1), -1, 1))) > 50; k = np.where(ln)[0]
            if len(k):
                rg = []
                for i in k:
                    a_, b_ = max(0, int(i) - 26), int(i) + 3
                    if rg and a_ <= rg[-1][1]: rg[-1][1] = b_
                    else: rg.append([a_, b_])
                m['bad'] = rg
        if e.get('ball'):
            bl, w = e['ball']; loc = qrot(iy, bl - np.stack([rx[:, 0], 0 * ry, rx[:, 1]], 1)); BL.append(np.round(loc * 4000).astype(np.int16)); WB.append((np.round(np.clip(w[:, 0], 0, 1) * 15) + 16 * np.round(np.clip(w[:, 1], 0, 1) * 15)).astype(np.uint8)); m['b'] = sum(len(x) for x in BL[:-1])
        meta.append(m); s += n
    Q = np.concatenate(Q).reshape(s, -1); HP = np.concatenate(HP); RT = np.concatenate(RT); KB = np.concatenate(KB); X = np.column_stack([Q, HP, RT]); d = np.diff(X, axis=0, prepend=np.zeros((1, X.shape[1]), np.int16)).astype(np.int16)
    z = ((d.astype(np.int32) << 1) ^ (d.astype(np.int32) >> 15)).astype(np.uint16); lo, hi = (z & 255).astype(np.uint8).T.tobytes(), (z >> 8).astype(np.uint8).T.tobytes()   # 差分＋zigzag＋高低位元組分開，壓縮率好
    bl = np.concatenate(BL) if BL else np.zeros((0, 3), np.int16); db = np.diff(bl, axis=0, prepend=np.zeros((1, 3), np.int16)).astype(np.int16); zb = ((db.astype(np.int32) << 1) ^ (db.astype(np.int32) >> 15)).astype(np.uint16); wb = np.concatenate(WB) if WB else np.zeros(0, np.uint8)
    raw = lo + hi + KB.tobytes() + (zb & 255).astype(np.uint8).T.tobytes() + (zb >> 8).astype(np.uint8).T.tobytes() + wb.tobytes(); co = zlib.compressobj(9, zlib.DEFLATED, -15); comp = co.compress(raw) + co.flush(); js = json.dumps(dict(N=s, C=X.shape[1], M=len(bl), clips=meta), separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    open(OUT, 'wb').write(np.uint32(len(js)).tobytes() + js + comp); print('frames', s, f'{s/30:.0f}s', 'raw', len(raw) // 1024, 'KB → 檔案', os.path.getsize(OUT) // 1024, 'KB'); t = collections.Counter()
    for m in meta: t[m['t']] += m['l'] / 30
    print({k: round(v, 1) for k, v in t.items()})
if __name__ == '__main__':
    import build_db
    if '--gest' in sys.argv:
        import pickle; build_db.ALL[:] = pickle.load(open('/tmp/all.pkl', 'rb')); build_db.extra(); build_db.write()
    else: build_db.main()
