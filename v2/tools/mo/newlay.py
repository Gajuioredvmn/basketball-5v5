# 四支新隊伍（新竹、台中、台南、花蓮）每個人自己的上籃、拋投、反手、籃下、灌籃、空中接力。python3 newlay.py [write]
# 招牌（A、D）照個性一個一個挑；其他幾招照位置分類，從同一套手路裡挑「全聯盟還沒有人用過」的組合。
import sys, random; sys.path.insert(0, '/home/claude/work/mo'); import sig, pickle, time
from sig import R_, V_, F_, K_, D_, ST_, UP_, REV, WIDE, FROG, KNEE, SCI, BACK, HALF, SP, KN, LAYS, DUNKS, OOPS
TW = dict(y=(6, 12, 16)); HK = dict(roll=9, phi=24)
A = {
 204: R_('lu1', 'tuck', 'iceman', 'finger', 'long', 'up', 1.5, roll=4), 230: R_('gd2m', 'swing', 'wing', 'finger', 'high', 'bar', 3, roll=7), 206: R_('gl7m', 'rip', 'over', 'over', 'long', 'down', 1), 212: R_('gl1', 'high', 'finger', 'roll', 'low', 'out', 1.5), 255: R_('gl1', 'high', 'high', 'high', 'low', 'bar', 1, tp=UP_),
 213: R_('gd1', 'left', 'finger', 'finger', 'bike', 'out', 1.5, tp=ST_, roll=6), 217: R_('gl1', 'tuck', 'iceman', 'roll', 'tuck', 'up', 1.5), 224: R_('gd1', 'high', 'around', 'finger', 'long', 'out', 2, tp=ST_, roll=8), 231: R_('gl7m', 'chest', 'over', 'over', 'low', 'bar', 1, tp=UP_), 244: R_('gl1', 'left', 'hookr', 'hook', 'low', 'out', 1.5, **HK),
 302: R_('gd2m', 'chest', 'high', 'over', 'drive', 'bar', 1), 322: R_('gd1', 'rip', 'finger', 'roll', 'high', 'up', 1.5, roll=5), 316: R_('lu1', 'chest', 'two', 'two', 'drive', r=1, **TW), 332: R_('gl7m', 'high', 'two', 'two', 'low', r=1, tp=UP_, **TW), 345: R_('gl1', 'chest', 'two', 'two', 'tuck', r=1, tp=UP_, **TW),
 301: R_('gd2m', 'left', 'scoop', 'scoopf', 'tuck', 'out', 2, tp=ST_, roll=8), 319: R_('gl7m', 'swing', 'iceman', 'finger', 'drive', 'bar', 1.5, roll=4), 327: R_('gd1', 'tuck', 'over', 'over', 'high', 'down', 1, tp=UP_), 335: R_('gl1', 'tuck', 'finger', 'roll', 'low', 'down', 1.5), 352: R_('gl7m', 'chest', 'hookr', 'hook', 'low', 'down', 1.5, **HK),
 412: R_('lu1', 'swing', 'finger', 'finger', 'low', 'bar', 1.5, roll=3), 477: R_('gd1', 'rip', 'wing', 'finger', 'long', 'out', 3, tp=ST_, roll=9), 433: R_('gl7m', 'swing', 'around', 'roll', 'tuck', 'out', 2, roll=6), 440: R_('gl1', 'high', 'over', 'over', 'low', 'down', 0, tp=UP_), 499: R_('gl7m', 'high', 'high', 'over', 'low', 'bar', 1, tp=UP_),
 403: R_('gd2m', 'side', 'rake', 'scoopf', 'bike', 'up', 2, roll=6), 428: R_('gl1', 'rip', 'high', 'high', 'drive', 'down', 1, tp=UP_), 421: R_('gd2m', 'tuck', 'around', 'finger', 'long', 'bar', 2, tp=ST_, roll=5), 441: R_('lu1', 'high', 'two', 'two', 'tuck', r=1, **TW), 466: R_('gl1', 'rip', 'hookr', 'hook', 'low', 'bar', 1.5, **HK),
 505: R_('gd2m', 'swing', 'iceman', 'finger', 'high', 'out', 1.5, tp=ST_, roll=6), 511: R_('gl1', 'swing', 'finger', 'roll', 'low', 'up', 1.5, roll=3), 525: R_('gd1', 'side', 'iceman', 'finger', 'high', 'up', 2, tp=ST_, roll=7), 544: R_('gl7m', 'tuck', 'over', 'over', 'low', 'down', 1), 588: R_('gl1', 'tuck', 'two', 'two', 'low', r=1, tp=UP_, **TW),
 507: R_('lu1', 'side', 'scoop', 'scoopf', 'bike', 'bar', 1.5, tp=ST_, roll=5), 520: R_('gd1', 'swing', 'cradle', 'finger', 'kick', 'out', 3, roll=8), 529: R_('gl7m', 'rip', 'finger', 'finger', 'drive', 'down', 1), 536: R_('gl1', 'side', 'two', 'two', 'tuck', r=1, **TW), 554: R_('gl7m', 'high', 'hookr', 'hook', 'drive', 'bar', 1.5, **HK)}
# 位置分類：g 後衛（歐洲步、換手拉桿、拋投）、w 側翼、b 長人（雙腳硬上、小勾射、籃下假動作）
KIND = {k: ('g' if k in (204, 230, 213, 217, 302, 322, 301, 319, 412, 477, 403, 428, 505, 511, 507, 520) else 'w' if k in (206, 224, 316, 327, 433, 421, 525, 529) else 'b') for k in A}
NOF = {255, 244, 231, 332, 345, 352, 499, 441, 466, 544, 588, 536, 554}   # 不會拋投
D = {   # 招牌灌籃：照個性
 206: K_('gd1', 'tom1', 'drive', turn=12, lean=13, oh='bar'), 212: K_('gd2m', 'one', 'long', oh='bar', el=80, lean=7), 255: K_('gd2m', 'tom2', 'low', lean=10), 224: K_('gd1', 'wind', 'long', lean=14), 231: K_('gd1', 'power2', 'tuck', lean=12), 244: K_('gd2m', 'power2', 'spread', lean=8),
 316: K_('gd1', 'tom2', 'tuck', lean=14), 332: K_('gd2m', 'power2', 'hang', lean=11), 345: K_('gd1', 'power2', 'pike', lean=8), 327: K_('gd1', 'side', 'hang', oh='down', lean=14), 335: K_('gd1', 'one', 'low', oh='down', el=80, lean=5), 352: K_('gd2m', 'tom2', 'tuck', lean=12),
 477: K_('gd1', 'cradle', 'long', lean=15), 433: K_('gd2m', 'side', 'kick', two=False, lean=10), 440: K_('gd1', 'one', 'drive', oh='bar', el=80, lean=6), 499: K_('gd2m', 'tom2', 'spread', lean=13), 421: K_('gd2m', 'tom1', 'spread', turn=18, lean=17), 441: K_('gd1', 'power2', 'spread', lean=13), 466: K_('gd2m', 'power2', 'low', lean=7),
 525: K_('gd1', 'tom1', 'pike', turn=16, lean=16), 544: K_('gd2m', 'tom2', 'hang', lean=15), 588: K_('gd1', 'one', 'tuck', oh='out', el=84, lean=3), 529: K_('gd1', 'side', 'drive', oh='out', lean=10), 536: K_('gd1', 'tom2', 'low', lean=9), 554: K_('gd2m', 'tom2', 'drive', lean=17)}
SHOW = {224, 477, 421, 525, 433, 327, 206, 316}   # 會耍花樣的：空中換手、搖籃、風車、背扣
key = lambda b, S: (b, S.get('carry'), S.get('arc'), S.get('fin'), S.get('lg') or S.get('legs'), S.get('oh'))
def assign():
    rng = random.Random(11); used = {key(*L[t]) for L in LAYS.values() for t in 'ABCRF' if t in L} | {key(*a) for a in A.values()}; out = {}; cnt = {}
    def take(pool, tag):   # 還沒人用過、而且各種手路平均分
        rng.shuffle(pool); pool.sort(key=lambda q: sum(cnt.get((tag, i, str(v)), 0) for i, v in enumerate(key(*q)) if i in (1, 2, 4, 5)))
        for q in pool:
            k = key(*q)
            if k not in used: used.add(k); [cnt.__setitem__((tag, i, str(v)), cnt.get((tag, i, str(v)), 0) + 1) for i, v in enumerate(k)]; return q
        raise SystemExit('沒有剩下的組合 ' + tag)
    CG, CW, CB = ['tuck', 'side', 'swing', 'high', 'rip', 'left'], ['tuck', 'rip', 'high', 'swing', 'chest', 'side'], ['chest', 'high', 'tuck', 'left', 'rip']; OH = ['bar', 'up', 'out', 'down']; res = {}
    for n, a in A.items():
        g = KIND[n]; CR = dict(g=CG, w=CW, b=CB)[g]; L = dict(A=a)
        eu = [('gl2', D_(carry=c, arc='over_top', fin=f, oh=o, r=2)) for c in CG + ['chest'] for f in ('roll', 'over', 'finger', 'high') for o in OH]; pw = [('gl5', D_(carry=c, fin=f, oh=o, legs=l, roll=r)) for c in CB for f, r in (('over', 3), ('hook', 8), ('two', 0)) for l in (SP, KN) for o in ('bar', 'down')]; st = [R_(b, c, ar, f, lg, o, 1) for b in ('gd1', 'gd2m', 'gl1', 'lu1') for c in CW for ar, f in (('high', 'over'), ('over', 'over'), ('finger', 'roll')) for lg in ('drive', 'tuck', 'low', 'high') for o in OH]
        L['B'] = take(pw if g == 'b' else eu if g == 'g' else (eu if n in SHOW else st), 'B')
        cg = [R_(b, c, ar, f, lg, o, 3, roll=r) for b in ('gd1', 'gd2m') for c in CR for ar, f, r in (('switch', 'roll', 0), ('cradle', 'finger', 7), ('cradle', 'roll', 6), ('wing', 'roll', 8), ('hang', 'over', 0)) for lg in ('drive', 'tuck', 'long', 'bike', 'high') for o in OH]; cb = [R_(b, c, 'hang', f, lg, r=3, y=(6, 13, 17)) for b in ('gd1', 'gd2m') for c in CB for f in ('two', 'over', 'roll') for lg in ('low', 'tuck', 'drive', 'high')]
        L['C'] = take(cb if g == 'b' else cg, 'C')
        rv = [V_(b, c, ar, lg, o, r, fn, roll=ro) for b in ('gd1', 'gd2m') for c in CR for ar, fn, r, ro in ((('plainr', 'rev2', 3, -2), ('swoop2', 'rev2', 3.5, -3)) if g == 'b' else (('swoop', 'rev2', 4, -5), ('wingr', 'revu', 4, -5), ('swoop2', 'rev2', 3.5, -4))) for lg in (('low', 'drive', 'tuck') if g == 'b' else ('kick', 'long', 'tuck', 'bike', 'drive')) for o in OH]; L['R'] = take(rv, 'R')
        if n not in NOF: L['F'] = take([F_(b, c, ar, f, lg, o, roll=r) for b in ('gf1', 'gf7') for c in CG + ['chest'] for ar, f, r in (('push', 'float', 3), ('scoop', 'scoopf', 5)) for lg in ('high', 'drive', 'long') for o in OH], 'F')
        L['P'] = dict(rng.choice([D_(fin=f, oh=o, **({'fake': True} if fk else {})) for f in (('hook', 'over', 'two') if g == 'b' else ('high', 'roll', 'scoop', 'across', 'over')) for o in OH for fk in ((0, 1) if g == 'b' else (0,))])); res[n] = L
    dk = {}; ud = {(d['D'][0], d['D'][1]['st'], d['D'][1]['lg']) for d in DUNKS.values()}; ue = {(d['E'][0], d['E'][1]['st'], d['E'][1]['lg']) for d in DUNKS.values()}; up = set(); ce = {}
    for n, d in D.items():
        k = (d[0], d[1]['st'], d[1]['lg']); assert k not in ud, (n, k); ud.add(k); sh = n in SHOW; pool = [(b, s, l) for b in ('gd1', 'gd2m') for s in (('pump1', 'cradle', 'wind', 'revpump', 'rev2') if sh else ('pump2', 'low2', 'pump1', 'rev2')) for l in ('tuck', 'hang', 'drive', 'long', 'spread', 'low', 'high') if (b, s, l) not in ue and s != d[1]['st']]; rng.shuffle(pool); pool.sort(key=lambda q: 2 * ce.get(q[1], 0) + ce.get(q[2], 0)); b, s, l = pool[0]; ue.add(pool[0]); ce[s] = ce.get(s, 0) + 1; ce[l] = ce.get(l, 0) + 1
        E = K_(b if s not in ('revpump', 'rev2') else 'gd1', s, l, **({'y': REV} if s in ('revpump', 'rev2') else {}), lean=8); LG = dict(BACK=BACK, WIDE=WIDE, FROG=FROG, KNEE=KNEE, SCI=SCI, HALF=HALF); pp = [(b, s, l) for b in ('gd6r', 'gd1u') for s in (('tom1', 'one', 'tom2', 'pump2') if sh else ('power2', 'tom2', 'low2', 'pump2')) for l in LG if (b, s, l) not in up]; rng.shuffle(pp); b, s, l = pp[0]; up.add(pp[0]); P = (b, dict(st=s, lean=11, legs=LG[l], **({'two': False} if s in ('tom1', 'one') else {}))); s2 = rng.choice(['tom2', 'power2', 'low2', 'pump2'] if not sh else ['tom1', 'one', 'tom2']); S = dict(st=s2, legs=LG[rng.choice(list(LG))], **({'lean': 10} if s2[:3] == 'tom' else {}))
        o2 = n not in SHOW or rng.random() < .3; O = ('gd6r' if o2 or rng.random() < .3 else 'gd1', dict(two=o2, lg=rng.choice(['drive', 'tuck', 'hang', 'spread', 'pike', 'low', 'long', 'high', 'kick']), tp=(-3, rng.choice([-2, -3, -4, -5, -6]), rng.choice([2, 3, 4, 5]), 5))); dk[n] = dict(D=d, E=E, P=P, S=S, O=O)
    return res, dk
def build(ALL):
    import numpy as np; from sig import take, mix, lefty_base, layup, dunk, oop
    LY, DK = assign(); mix(ALL); sig.GL7M = lefty_base(ALL); e = take(ALL, 'gd2'); c = sig.Clip('gd2m', 30, e['c'].D.copy(), e['c'].hips.copy()); c.K = e['c'].K.copy(); sig.mirror(c); sig.GD2M = dict(name='gd2m', c=c, info=dict(e['info']))
    for q, (n, L) in enumerate(LY.items()):
        for t in 'ABC': layup(ALL, *(L[t][0], f'l{t}{n}', dict(L[t][1])))
        layup(ALL, L['R'][0], f'lR{n}', dict(L['R'][1])); L.get('F') and layup(ALL, L['F'][0], f'lF{n}', dict(L['F'][1])); layup(ALL, 'gl8', f'lP{n}', dict(L['P'], carry='chest' if q % 2 else 'high'))
    for n, d in DK.items(): dunk(ALL, d['D'][0], f'dD{n}', d['D'][1]); dunk(ALL, d['E'][0], f'dE{n}', d['E'][1]); dunk(ALL, d['P'][0], f'dP{n}', d['P'][1]); dunk(ALL, 'gd7', f'dS{n}', d['S']); oop(ALL, d['O'][0], f'dO{n}', d['O'][1])
if __name__ == '__main__':
    import build_db; t = time.time(); ALL = build_db.ALL; ALL[:] = pickle.load(open('/tmp/all2.pkl', 'rb')); n0 = len(ALL); names = {e['name']: i for i, e in enumerate(ALL)}; build(ALL); new = ALL[n0:]; del ALL[n0:]; k = 0
    for e in new:
        if e['name'] in names: ALL[names[e['name']]] = e; k += 1
        else: names[e['name']] = len(ALL); ALL.append(e)
    print('新增', len(new) - k, '換掉', k, round(time.time() - t)); pickle.dump(ALL, open('/tmp/all2.pkl', 'wb')); 'write' in sys.argv and (build_db.extra(), build_db.write()); print(round(time.time() - t, 1), '秒')
