# 動作片段（投籃、上籃、灌籃、籃板、傳球、接球、撿球…）：裁切、關鍵時間、球的位置、哪隻手拿球
from events import *
R_ = .12
def g(p, sub='sm*'): return sorted(glob.glob(f'{EXT}/{sub}/**/*{p}.pt', recursive=True))[0]
def build(add, cmu, cal_of, sm, smcal):
    from build_db import ALL
    def act(name, c, cal, a, b, hold=None, **ev):
        # hold：CMU 沒有球資料時，指定哪段由哪隻手拿球 [(起, 迄, 'B'/'R'/'L')]
        n = len(c.D); a, b = max(a, 2), min(b, n - 2); info = {k: v for k, v in ev.items() if v is not None}; o = add(name, c, cal, a, b, sets='A', trim=2, info=info, minc=6); e = ALL[-1]; m = len(o.D); P = fkD(o.D, o.hips); pl, pr = palm(o, 'L', P), palm(o, 'R', P); ball = np.zeros((m, 3)); w = np.zeros((m, 2))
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
        c = sm(p); o = clean(c, S, fps=60, minc=6); r = runs(c.contact > .5); gb = r[0][0]; air = ~(o.K[:, 0] | o.K[:, 1]); fl = [(x, y) for x, y in runs(air) if y - x > 8 and y > gb - 4 and x < gb + 6]; x, y = fl[0] if fl else (None, None); act(f'rb{k+1}', c, S, 2, len(c.D) - 2, grab=gb, off=None if x is None else int(x), land=None if y is None else int(y), apex=int(o.hips[:, 1].argmax()))
    act('ps1', sm('016pickle_pass_001'), S, 2, 49, rel=19); act('ps2', sm('016pickle_pass_014'), S, 28, 94, rel=60); act('ps3', sm('016pickle_pass_016'), S, 18, 84, rel=50)
    for k, (p, gb) in enumerate([('catch_012', 44), ('catch_014', 44), ('catch_016', 33), ('catch_021', 37), ('catch_023', 39)]): c = sm(p); act(f'ct{k+1}', c, S, 2, min(len(c.D) - 2, gb + 46), grab=gb)
    fs = sorted(glob.glob(f'{EXT}/sm/**/pick_40/*.pt', recursive=True))
    for k, i in enumerate([22, 23, 28, 30, 31, 4, 17]):
        c = load_sm(fs[i]); r = [q for q in runs(c.contact > .5)]; gb = r[0][0]; act(f'pk{k+1}', c, S, max(2, gb - 44), min(len(c.D) - 2, gb + 44), grab=gb)
    act('pf1', cmu('102_20'), cal_of('102_20'), 84, 200, hold=[(84, 200, 'B')], top=133); act('pf2', cmu('102_21'), cal_of('102_21'), 26, 158, hold=[(26, 158, 'B')], top=80)
    # 跌倒（被晃倒、被撞倒）與起身
    act('fl1', cmu('90_18'), cal_of('90_18'), 30, 72, hit=58)
    act('gu1', sm('pickle_getup_12'), S, 34, 158); act('gu2', sm('pickle_getup_1'), S, 50, 176); act('gu3', sm('pickle_getup_14'), S, 14, 132)
