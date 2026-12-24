# 動作片段（投籃、上籃、灌籃、籃板、傳球、接球、撿球…）：裁切、關鍵時間、球的位置、哪隻手拿球
from events import *; import author
R_ = .12; ONLY = None   # ONLY：只重做這幾段（redo.py）
def g(p, sub='sm*'): return sorted(glob.glob(f'{EXT}/{sub}/**/*{p}.pt', recursive=True))[0]
def build(add, cmu, cal_of, sm, smcal):
    from build_db import ALL
    def act(name, c, cal, a, b, hold=None, fix=None, **ev):
        # hold：CMU 沒有球資料時，指定哪段由哪隻手拿球 [(起, 迄, 'B'/'R'/'L')]
        if ONLY and name not in ONLY: return
        n = len(c.D); a, b = max(a, 2), min(b, n - 2); info = {k: v for k, v in ev.items() if v is not None}; o = add(name, c, cal, a, b, sets='A', trim=2, info=info, minc=6); e = ALL[-1]; m = len(o.D)
        if fix: fix(o, {k: (v - a) / 2 for k, v in ev.items() if v is not None}, m)   # 重新編排手臂
        P = fkD(o.D, o.hips); pl, pr = palm(o, 'L', P), palm(o, 'R', P); ball = np.zeros((m, 3)); w = np.zeros((m, 2))
        t60 = a + np.arange(m) * 2
        if c.ball is not None:
            J = c.J; bl = c.ball[np.clip(t60, 0, n - 1)]; con = c.contact[np.clip(t60, 0, n - 1)] > .5; sL, sR = [c.J[s + '_Wrist'][np.clip(t60, 0, n - 1)] for s in 'LR']; tip = [c.J[s + '_Middle1'][np.clip(t60, 0, n - 1)] for s in 'LR']
            for i in range(m):
                d = [np.linalg.norm((S[i] * .45 + tp[i] * .55) - bl[i]) for S, tp in ((sL, tip[0]), (sR, tip[1]))]; q = np.array([np.clip((.26 - x) / .07, 0, 1) for x in d]); q = q if q.max() > .05 else np.eye(2)[int(np.argmin(d))]; w[i] = (q / q.max() if con[i] else 0)
                ball[i] = bl[i]
            # 以來源手心與球的相對位置，搬到共用骨架的手心上
            for i in range(m):
                if w[i].max() > 0:
                    off = [bl[i] - (S[i] * .45 + tp[i] * .55) for S, tp in ((sL, tip[0]), (sR, tip[1]))]; q = w[i] / w[i].sum(); ball[i] = q[0] * (pl[i] + off[0]) + q[1] * (pr[i] + off[1])
        for (x, y, h) in (hold or []):
            for i in range(m):
                if x <= t60[i] < y:
                    nl = qrot(o.D[i, BI['LHand']], np.array([0, -1.0, 0])); nr = qrot(o.D[i, BI['RHand']], np.array([0, -1.0, 0]))
                    if h == 'B': ball[i] = (pl[i] + pr[i]) / 2 + (nl + nr) * .02; w[i] = 1
                    elif h == 'R': ball[i] = pr[i] + nr * R_; w[i] = [0, 1]
                    else: ball[i] = pl[i] + nl * R_; w[i] = [1, 0]
        if hold:   # 切換持球手時平順
            on = w.max(1) > 0; idx = np.where(on)[0]
            if len(idx) > 3: ball[idx] = gf(ball[idx], 1.4, axis=0); w[idx] = gf(w[idx], 1.0, axis=0)
        e['ball'] = (ball, w); return o
    S = smcal()
    act('js1', sm('014pickle_shot_001'), S, 2, 102, load=22, off=38, apex=53, rel=59, land=69); act('js2', sm('014pickle_shot_003'), S, 2, 95, load=18, off=32, apex=45, rel=51, land=60); act('js3', sm('014pickle_shot_005'), S, 2, 98, load=26, off=44, apex=58, rel=62, land=73)
    act('js4', sm('022pickle_shot_6'), S, 6, 139, d0=21, d1=36, load=68, off=83, apex=98, rel=104, land=115); act('js5', sm('009_006pickle_dribble2shot'), S, 4, 196, d0=25, d1=44, load=112, off=128, apex=141, rel=146, land=156)
    act('js6', cmu('124_05'), cal_of('124_05'), 138, 300, hold=[(138, 192, 'B'), (192, 208, 'R')], load=180, off=189, apex=206, rel=206, land=223)
    act('js7', cmu('06_15'), cal_of('06_15'), 84, 250, hold=[(84, 164, 'B'), (164, 174, 'R')], load=150, off=163, apex=175, rel=173, land=187)
    for k, (p, rel, ld, off) in enumerate([('011pickle_shot_003', 66, 40, None), ('011pickle_shot_005', 67, 40, None), ('011pickle_shot_007', 86, 56, None), ('011pickle_shot_008', 66, 40, None), ('011pickle_shot_010', 66, 42, 65), ('011pickle_shot_012', 68, 45, 66)]): act(f'ss{k+1}', sm(p), S, 2, rel + 44, load=ld, off=off, rel=rel)
    act('lu1', cmu('124_06'), cal_of('124_06'), 104, 262, hold=[(136, 196, 'B'), (196, 209, 'R')], gather=137, off=184, apex=206, rel=207, land=228)
    act('lu2', sm('layup_001_001'), S, 28, 158, d0=39, gather=52, off=122, apex=133, rel=128, land=144); act('lu3', sm('layup_013_008'), S, 16, 158, d0=26, gather=39, off=103, apex=118, rel=128, land=135); act('lu4', sm('layup_007_019'), S, 8, 135, d0=17, gather=28, off=98, apex=112, rel=125, land=128)
    act('jp1', cmu('16_03'), cal_of('16_03'), 58, 170, load=76, off=89, apex=107, land=128); act('jp2', cmu('16_04'), cal_of('16_04'), 48, 160, load=66, off=79, apex=97, land=118); act('jp3', cmu('118_05'), cal_of('118_05'), 104, 214, load=123, off=136, apex=153, land=171); act('jp4', cmu('49_05'), cal_of('49_05'), 3, 79, off=24, apex=40, land=55)
    for k, p in enumerate(['025pickle_rebound_1', '025pickle_rebound_2', '025pickle_rebound_3', '025pickle_rebound_4', '025pickle_rebound_12', '025pickle_rebound_19', '025pickle_rebound_14', '015pickle_rebound_007', '022pickle_rebound_11']):
        c = sm(p); o = clean(c, S, fps=60, minc=6); r = runs(c.contact > .5); gb = r[0][0]; air = ~(o.K[:, 0] | o.K[:, 1]); fl = [(x, y) for x, y in runs(air) if y - x > 8 and y > gb - 4 and x < gb + 6]; x, y = fl[0] if fl else (None, None)
        if fl: c.ball = c.contact = None   # 有跳起來的：抓到球以後改成「扯到下巴前、手肘撐開」
        act(f'rb{k+1}', c, S, 2, len(c.D) - 2, hold=[(gb, len(c.D), 'B')] if fl else None, fix=(lambda o, e, m: author.chin(o, e['grab'], m)) if fl else None, grab=gb, off=None if x is None else int(x), land=None if y is None else int(y), apex=int(o.hips[:, 1].argmax()))
    act('ps1', sm('016pickle_pass_001'), S, 2, 49, rel=19); act('ps2', sm('016pickle_pass_014'), S, 28, 94, rel=60); act('ps3', sm('016pickle_pass_016'), S, 18, 84, rel=50)
    # 傳球假動作：真的傳球推到出手前一刻（球快離手），停兩格，再原路收回胸前；球一直在手上
    def pfake(name, src, lo, hi, back=1.4, hold=2):
        if ONLY and name not in ONLY: return
        c = sm(src); fw = np.r_[np.arange(lo, hi + 1), np.full(hold, hi)]; rv = np.arange(hi - 1, lo - 1, -1)
        def mk(x, quat=False): return np.concatenate([x[fw], resample(x[rv], 60, 60 * back, quat)], 0)
        D = np.stack([mk(qcont(c.D[:, k]), True) for k in range(c.D.shape[1])], 1); c2 = Clip(name, 60, D, mk(c.hips), mk(c.ball), np.ones(len(D)), src='sm'); c2.J = {k: mk(v) for k, v in c.J.items()}
        n = len(D); act(name, c2, S, 0, n, hold=[(0, n, 'B')], top=len(fw) - 1)
    pfake('pp1', '016pickle_pass_001', 6, 18); pfake('pp2', '016pickle_pass_014', 47, 59); pfake('pp3', '016pickle_pass_016', 37, 49)
    for k, (p, gb) in enumerate([('catch_012', 44), ('catch_014', 44), ('catch_016', 33), ('catch_021', 37), ('catch_023', 39)]): c = sm(p); act(f'ct{k+1}', c, S, 2, min(len(c.D) - 2, gb + 46), grab=gb)
    fs = sorted(glob.glob(f'{EXT}/sm/**/pick_40/*.pt', recursive=True))
    for k, i in enumerate([22, 23, 28, 30, 31, 4, 17]):
        c = load_sm(fs[i]); r = [q for q in runs(c.contact > .5)]; gb = r[0][0]; act(f'pk{k+1}', c, S, max(2, gb - 44), min(len(c.D) - 2, gb + 44), grab=gb)
    act('pf1', cmu('102_20'), cal_of('102_20'), 84, 200, hold=[(84, 200, 'B')], top=133); act('pf2', cmu('102_21'), cal_of('102_21'), 26, 158, hold=[(26, 158, 'B')], top=80)
    # 跌倒（被晃倒、被撞倒）與起身
    act('fl1', cmu('90_18'), cal_of('90_18'), 30, 72, hit=58)
    act('gu1', sm('pickle_getup_12'), S, 34, 158); act('gu2', sm('pickle_getup_1'), S, 50, 176); act('gu3', sm('pickle_getup_14'), S, 14, 132)

    # 撲球：助跑飛撲出去、手撲到地上的球、順勢翻滾一圈站起來（CMU 真人）
    act('dv2', cmu('128_11'), cal_of('128_11'), 4, 128, hold=[(41, 128, 'B')], grab=41, up=112)

    # ---- Meshy 文字生成的籃球動作（t2m）：上籃、灌籃、投籃、封阻、籃板、傳球 ----
    from t2m import load_t2
    def gen(name, f, a, b, hold=None, fix=None, **ev):
        if hold and ev.get('rel') and hold[-1][1] < ev['rel'] + 7: hold = hold[:-1] + [(hold[-1][0], ev['rel'] + 7, hold[-1][2])]   # 出手後多留幾格，插值不會跑掉
        if ONLY and name not in ONLY: return
        c, cal = load_t2(f); return act(name, c, cal, a, b, hold=hold, fix=fix, **ev)
    gen('gl1', 'tl1p', 72, 200, [(72, 141, 'B'), (141, 150, 'R')], gather=100, off=134, apex=146, rel=148, land=159)
    gen('gl2', 'yEuro', 70, 232, [(70, 176, 'B'), (176, 187, 'R')], gather=98, off=174, apex=182, rel=185, land=200)
    gen('gl3', 'yRev', 48, 182, [(48, 118, 'B'), (118, 126, 'R')], gather=62, off=104, apex=120, rel=124, land=141)
    gen('gl4', 'yFloat', 56, 184, [(56, 126, 'B'), (126, 133, 'R')], gather=76, off=111, apex=124, rel=131, land=143)
    gen('gl5', 'yPower', 78, 200, [(78, 134, 'B'), (134, 143, 'R')], gather=92, off=125, apex=140, rel=141, land=158)
    gen('gl6', 'yScoop', 60, 178, [(60, 116, 'B'), (116, 124, 'R')], gather=92, off=110, apex=120, rel=122, land=131)
    gen('gl7', 'yLeft', 70, 200, [(70, 134, 'B'), (134, 149, 'L')], gather=104, off=125, apex=142, rel=146, land=160)
    gen('gl8', 'yPut', 4, 130, [(4, 68, 'B'), (68, 79, 'R')], fake=26, off=65, apex=80, rel=77, land=97)
    gen('gd1', 'kOne', 20, 152, [(20, 74, 'B'), (74, 101, 'R')], gather=48, off=64, apex=92, rel=97, land=107)
    gen('gd2', 'kTwo', 62, 186, [(62, 112, 'B'), (112, 137, 'L')], gather=88, off=97, apex=120, rel=132, land=140)
    gen('gd3', 'kWind', 56, 190, [(56, 118, 'B'), (118, 145, 'R')], gather=88, off=93, apex=130, rel=140, land=151)
    gen('gd4', 'k360', 44, 168, [(44, 88, 'B'), (88, 114, 'R')], gather=66, off=83, apex=102, rel=109, land=121)
    gen('gd5', 'kRev', 66, 194, [(66, 142, 'B')], gather=88, off=106, apex=128, rel=137, land=149)
    gen('gd6', 'kTwoB', 60, 196, [(60, 142, 'B')], gather=70, off=113, apex=132, rel=138, land=150)
    gen('gd7', 'kTwoC', 20, 130, [(20, 82, 'B')], off=60, apex=72, rel=78, land=85)
    gen('gs1', 'sStep', 46, 192, [(46, 130, 'B'), (130, 136, 'R')], hop=71, hopl=88, load=102, off=116, apex=132, rel=135, land=148)
    gen('gs2', 'sPull', 66, 204, [(66, 135, 'B'), (135, 141, 'R')], load=104, off=128, apex=146, rel=140, land=160)
    gen('gs3', 'sCatch', 50, 176, [(50, 118, 'B'), (118, 124, 'R')], load=90, off=116, apex=128, rel=123, land=144)
    gen('gs4', 'sTurn', 50, 206, [(50, 139, 'B'), (139, 145, 'R')], load=111, off=133, apex=148, rel=144, land=165)
    gen('gs5', 'sFade', 8, 156, [(8, 67, 'B'), (67, 73, 'R')], load=45, off=67, apex=80, rel=72, land=96)
    gen('gs6', 'sHook', 20, 136, [(20, 68, 'B'), (68, 75, 'R')], load=42, off=61, apex=78, rel=74, land=93)
    gen('gb1', 'dBlock', 20, 170, off=76, apex=100, land=120); gen('gb3', 'dCont', 4, 110, off=29, apex=50, land=68)
    # 跳球、火鍋、籃板：腿和身體是真人跳躍，手臂依籃球教學重新編排（author.py）
    F = lambda fn: lambda o, e, m: fn(o, e['off'], e['apex'], e['land']); FR = lambda o, e, m: author.board(o, e['off'], e['grab'], e['land'], m); J3 = (cmu('16_03'), cal_of('16_03'), 58, 170); J4 = (cmu('16_04'), cal_of('16_04'), 48, 160)
    act('gt1', *J3, fix=F(author.tip), off=89, apex=107, land=128); act('gt2', *J4, fix=F(lambda o, a, b, c: author.tip(o, a, b, c, 1)), off=79, apex=97, land=118)
    act('gb4', *J4, fix=F(author.swat), off=79, apex=97, land=118); gen('gb5', 'rReb2', 112, 236, fix=F(author.swat), off=135, apex=150, land=170)
    act('gr1', *J3, hold=[(105, 170, 'B')], fix=FR, grab=105, off=89, apex=107, land=128); gen('gr2', 'rReb2', 112, 236, [(148, 236, 'B')], fix=FR, grab=148, off=135, apex=150, land=170)
    gen('gst', 'dSteal', 30, 150, hit=74)
    # 撲球（Meshy）：跑兩步往前撲出去、雙手蓋住地板上的球、抱在胸前爬起來。趴在地上時整個人不能陷進地板：哪個部位低於它的厚度就把人整個墊高
    def floorfix(o, e, m):
        P = fkD(o.D, o.hips); need = np.zeros(m)
        for bn, h in (('Hips', .125), ('Spine', .125), ('Chest', .13), ('UpperChest', .13), ('Head', .12), ('LArm', .06), ('RArm', .06), ('LForeArm', .05), ('RForeArm', .05), ('LHand', .035), ('RHand', .035), ('LLeg', .06), ('RLeg', .06), ('LFoot', .05), ('RFoot', .05), ('LToe', .02), ('RToe', .02)):
            need = np.maximum(need, h - P[:, BI[bn], 1])
        k = np.ones(5) / 5; sm_ = np.convolve(np.pad(need, 2, mode='edge'), k, mode='valid'); lift = np.maximum(need, sm_); lift = np.convolve(np.pad(lift, 1, mode='edge'), np.ones(3) / 3, mode='valid'); o.hips[:, 1] += np.maximum(lift, need)
    gen('dv1', 'fDive1', 40, 238, [(88, 238, 'B')], fix=floorfix, grab=88, up=226)
    # 救球（Meshy）：單腳起跳、單手伸到最高把快出界的球撈住，人還在空中就丟回場內
    gen('sv1', 'fSave1', 2, 124, [(42, 56, 'R')], off=18, apex=52, grab=48, land=72)
    gen('gps1', 'aOver', 30, 130, [(30, 91, 'B')], rel=90); gen('gps3', 'aBase', 40, 156, [(40, 60, 'B'), (60, 95, 'R')], rel=94)
