# 招牌動作：替 20 位球員各做一套投籃（定點、運球急停、左右移動、後撤步、後仰、轉身），從 ALL 裡現成的片段衍生
import copy; from style import *
from mo import Clip
SB = {  # 基底片段：可切入的範圍、播放速度、收球到蹲低的加速、手臂從哪一格開始重編
 'js1': ((7, 13), 1.06, 1.12), 'js2': ((4, 10), 1.0, 1.0), 'js3': ((9, 15), 1.06, 1.12), 'js4': ((15, 26), 1.24, 1.62), 'js5': ((46, 53), 1.12, 1.36), 'js6': ((5, 16), 1.1, 1.5), 'js7': ((14, 26), 1.16, 1.5),
 'ss1': ((8, 9), 1.1, 1.0), 'ss2': ((8, 9), 1.1, 1.0), 'ss3': ((16, 17), 1.1, 1.0), 'ss4': ((10, 16), 1.05, 1.15), 'ss5': ((11, 16), 1.05, 1.15), 'ss6': ((12, 17), 1.05, 1.15), 'gs1': ((23, 28), 1.1, 1.0), 'gs2': ((8, 20), 1.14, 1.5), 'gs3': ((15, 21), 1.06, 1.0), 'gs4': ((13, 17), 1.22, 1.25), 'gs5': ((16, 21), 1.05, 1.0)}
FH = dict(goose=.75, wide=.55, side=.55, up=.6, two=.7, drop=.18)   # 出手後手舉著的時間（秒），再加個人的 fh
FTB = ('ss1', 'ss2', 'ss3', 'ss4')
PULL = {3: 'gs2', 11: 'js4', 7: 'js4', 23: 'js7', 34: 'js7', 0: 'js4', 8: 'js7', 15: 'gs2', 20: 'js7', 42: 'gs2', 101: 'js4', 105: 'gs2', 109: 'js4', 121: 'js7', 133: 'js7', 102: 'gs2', 110: 'js4', 114: 'js4', 125: 'gs2', 150: 'js7'}   # 往前運球急停用哪一種腳步
def take(ALL, n): return MIX[n] if n in MIX else next(x for x in ALL if x['name'] == n)
def derive(ALL, base, name, fn, x, y, info):
    """fn(片段, 事件) → (球座標, 權重, 其他資訊)；x～y＝保留的格數；事件一起平移"""
    e = take(ALL, base); c0 = e['c']; c = Clip(name, c0.fps, c0.D.copy(), c0.hips.copy()); c.K = c0.K.copy(); c.src = getattr(c0, 'src', None); ev = ev_full(e['info']) if 'rel' in e['info'] else dict(e['info'])
    B, w, more = fn(c, ev); x, y = max(0, int(x)), min(len(c.D), int(y)); c.D, c.hips, c.K = c.D[x:y], c.hips[x:y], c.K[x:y]; ev = {**ev, **more}; I = {k: round(v - x, 1) for k, v in ev.items() if k in ('load', 'off', 'apex', 'rel', 'land', 'gather', 'top', 'sw') and v is not None}
    ALL.append(dict(name=name, c=c, sets='A', x=dict(j=info), ev=None, info=I, ball=(B[x:y], w[x:y]))); return ALL[-1]
def jump(ALL, num, base, name, S, moving=False):
    (a, b), rate, gr = SB[base]; st = max(0, a - 3); e = ev_full(take(ALL, base)['info']); S = dict(S); r = None
    if moving:   # 移動中：騰空的腿保留真人原本的動作，只加一點個人習慣；收球不要放太低
        S.pop('legs', None); S['turn'] = S.get('turn', 6) * .5; S['lean'] = S.get('lean', 0) * .5; S['hold'] = min(S.get('hold', 0), 1.5); S['rel'] = float(np.clip(S.get('rel', 0), -3, 1)); S['gather'] = (S.get('gather', (.12, 0, 0))[0], -.32, .25)
        if base in ('gs1', 'gs5', 'gs4'): S['rel'] = float(np.clip(S['rel'], -2.5, 0)) + (e['rel'] - e['apex']) * .5
    if base[:2] == 'ss': S['rel'] = 0
    rel = e['apex'] + S.get('rel', 0); az = S.get('az', -12)
    def fn(c, ev): B, w = jshot(c, ev, S, start=st); return B, w, dict(rel=rel)
    E = derive(ALL, base, name, fn, st, e['land'] + 16, dict(fr=[a - st, b - st], rt=rate, gr=gr, fh=FH[S.get('follow', 'goose')] + S.get('fh', 6) * .03)); E['x']['j']['az'] = shot_az(E['c'], E['info']['rel'], az); return E
# ---------- 上籃：A 招牌、B 第二種、C 空中拉桿、R 底線反手、P 籃下 ----------
# 基底腳步：(切入範圍, 播放速度, 出手點離籃框沿路線, 往路線左邊)
GB = {'gl1': ((6, 22), 1.2, .2, .26), 'gl2': ((4, 16), 1.24, .2, .2), 'gl3': ((8, 19), 1.14, .3, 0), 'gl4': ((3, 12), 1.16, 1.3, .1), 'gl5': ((5, 17), 1.14, .2, .26), 'gl6': ((6, 19), 1.2, .24, .18), 'gl7': ((6, 22), 1.12, .2, .26), 'gl8': ((20, 22), 1.2, .34, 0), 'lu1': ((10, 26), 1.16, .22, .26), 'lu2': ((10, 30), 1.32, .24, .22), 'lu3': ((12, 36), 1.22, .2, -.2), 'gl6r': ((6, 20), 1.22, .24, .18), 'gl6u': ((10, 28), 1.3, .24, .18), 'gl4r': ((4, 14), 1.16, 1.2, .1)}
G2 = ((6, 14, 2), (-10, 26, 2)); TK = ((38, 82, 4), (42, 88, 4)); SP = ((10, 26, 9), (10, 26, 9)); KB_ = ((-18, 62, 2), (6, 10, 2)); KN = ((4, 12, 2), (14, 22, 3)); ST = ((2, 4, 2), (2, 4, 2))
LAYS = {
 3: dict(A=('gl6r', dict(carry='rip', fin='high', r=-1, oh='bar', lean=5)), B=('gl2', dict(carry='tuck', fin='roll', oh='out')), C=('gl1', dict(carry='tuck', cl='switch', fin='roll', r=3.5, oh='bar')), P=dict(fin='high', oh='bar')),
 11: dict(A=('lu2', dict(carry='tuck', fin='over', oh='up', roll=4)), B=('gl4r', dict(carry='chest', fin='push', oh='up', roll=2)), C=('lu1', dict(carry='tuck', cl='hang', fin='roll', r=4, oh='up')), P=dict(fin='over', oh='up')),
 7: dict(A=('gl1', dict(carry='high', fin='roll', oh='out', legs=G2, r=1, lean=4)), B=('gl2', dict(carry='swing', fin='over', oh='bar')), C=('gl1', dict(carry='high', cl='cradle', fin='over', r=4.5, oh='out', legs=KB_)), P=dict(fin='roll', oh='out')),
 23: dict(A=('gl5', dict(carry='chest', fin='two', legs=ST)), B=('gl7m', dict(carry='high', fin='over', oh='down')), C=('gl5', dict(carry='chest', cl='pump', fin='two', r=4.5, legs=TK)), P=dict(fin='two', fake=True)),
 34: dict(A=('gl5', dict(carry='high', fin='over', oh='down', roll=3, legs=SP)), B=('gl5', dict(carry='left', fin='across', oh='bar')), C=('gl5', dict(carry='high', cl='hang', fin='over', r=4, oh='bar', legs=SP)), P=dict(fin='over', oh='down')),
 0: dict(A=('gl6u', dict(carry='side', fin='scoop', oh='out', roll=11, lean=2)), B=('gl1', dict(carry='swing', fin='high', oh='up', r=-1)), C=('gl6r', dict(carry='side', cl='wide', fin='hook', r=3, oh='bar', roll=12)), P=dict(fin='scoop', oh='out')),
 8: dict(A=('lu1', dict(carry='rip', fin='over', oh='bar')), B=('gl6u', dict(carry='tuck', fin='high', oh='down')), C=('gl1', dict(carry='tuck', cl='duck', fin='over', r=3.5, oh='down')), P=dict(fin='over', oh='bar')),
 15: dict(A=('lu2', dict(carry='swing', fin='roll', oh='out', lean=5)), B=('gl2', dict(carry='rip', fin='scoop', oh='bar')), C=('gl5', dict(carry='tuck', cl='under', fin='across', r=5, oh='out', legs=((26, 56, 4), (32, 64, 4)))), P=dict(fin='across', oh='out')),
 20: dict(A=('gl1', dict(carry='high', fin='over', oh='down', roll=3, legs=KN)), B=('gl4r', dict(carry='high', fin='push', oh='down', roll=2)), C=('lu2', dict(carry='high', cl='pump', fin='roll', r=3.5, oh='down')), P=dict(fin='high', oh='down')),
 42: dict(A=('lu3', dict(carry='chest', fin='roll', lh=True, oh='bar', turn=0, roll=-6)), B=('gl5', dict(carry='left', fin='hook', oh='bar', roll=9)), C=('gl5', dict(carry='chest', cl='pump', fin='hook', r=4, oh='bar', roll=10)), P=dict(fin='hook', oh='bar', fake=True)),
 101: dict(A=('gl1', dict(carry='side', fin='roll', oh='bar', roll=10, r=1)), B=('gl2', dict(carry='high', fin='high', oh='up')), C=('gl1', dict(carry='side', cl='under', fin='across', r=4.5, oh='out', legs=((8, 40, 3), (6, 10, 2)))), P=dict(fin='roll', oh='bar')),
 105: dict(A=('gl6r', dict(carry='chest', fin='over', oh='bar', roll=4, r=-1)), B=('lu1', dict(carry='high', fin='roll', oh='down')), C=('gl6u', dict(carry='tuck', cl='switch', fin='over', r=3.5, oh='down')), P=dict(fin='over', oh='out')),
 109: dict(A=('lu1', dict(carry='swing', fin='roll', oh='out', legs=G2, r=1)), B=('gl2', dict(carry='side', fin='over', oh='out')), C=('lu1', dict(carry='swing', cl='cradle', fin='roll', r=4, oh='bar', legs=KB_)), P=dict(fin='scoop', oh='bar')),
 121: dict(A=('lu2', dict(carry='high', fin='high', oh='down', roll=2)), B=('gl4r', dict(carry='tuck', fin='push', oh='out', roll=5)), C=('gl5', dict(carry='high', cl='hang', fin='two', r=4.5, legs=((8, 30, 3), (8, 30, 3)))), P=dict(fin='high', oh='up')),
 133: dict(A=('gl5', dict(carry='tuck', fin='two', legs=SP, c2=(.02, .62, .20))), B=('gl7m', dict(carry='left', fin='hook', oh='bar', roll=10)), C=('gl5', dict(carry='tuck', cl='duck', fin='hook', r=3.5, oh='bar', roll=9)), P=dict(fin='two', oh='bar')),
 102: dict(A=('gl1', dict(carry='left', fin='across', oh='bar', roll=2, turn=16)), B=('lu3', dict(carry='tuck', fin='over', lh=True, oh='down', turn=0, roll=-5)), C=('lu2', dict(carry='left', cl='switch', fin='scoop', r=3, oh='out')), P=dict(fin='across', oh='bar')),
 110: dict(A=('gl6u', dict(carry='high', fin='high', oh='up', roll=5, r=-1.5)), B=('gl4r', dict(carry='side', fin='push', oh='up', roll=6)), C=('gl6r', dict(carry='high', cl='hang', fin='roll', r=3, oh='up')), P=dict(fin='high', oh='up')),
 114: dict(A=('lu1', dict(carry='side', fin='over', oh='out', roll=9)), B=('gl2', dict(carry='left', fin='roll', oh='down')), C=('lu1', dict(carry='tuck', cl='wide', fin='hook', r=3.5, oh='out', roll=11)), P=dict(fin='roll', oh='up')),
 125: dict(A=('gl7m', dict(carry='rip', fin='over', oh='bar', roll=6)), B=('gl5', dict(carry='high', fin='two', legs=KN)), C=('gl7m', dict(carry='tuck', cl='pump', fin='over', r=3, oh='bar')), P=dict(fin='two', oh='bar', fake=True)),
 150: dict(A=('gl5', dict(carry='chest', fin='over', oh='bar', roll=2, legs=KN)), B=('gl5', dict(carry='rip', fin='hook', oh='down', roll=8)), C=('gl5', dict(carry='chest', cl='pump', fin='two', r=4, legs=SP, c2=(.02, .62, .18))), P=dict(fin='hook', oh='down'))}
RVS = dict(rev=('across', 'rev'))
def lefty_base(ALL):   # 左手上籃的腳步左右對調，當成另一種右手上籃的基底
    e = take(ALL, 'gl7'); c = Clip('gl7m', 30, e['c'].D.copy(), e['c'].hips.copy()); c.K = e['c'].K.copy(); mirror(c); return dict(name='gl7m', c=c, info=dict(e['info']))
def layup(ALL, base, name, S, extra={}):
    b = base.replace('gl7m', 'gl7'); (x, y), rate, ra, rr = GB[b]; src = GL7M if base == 'gl7m' else take(ALL, base); st = max(0, x - 2); e = ev_full(src['info']); S = dict(S); fake = S.pop('fake', False); LH = S.get('cl') == 'switch' or S.get('lh')
    if 'gather' not in e: e['gather'] = e['off'] - 9
    if base == 'gl8': st = 18
    keep = {}
    def fn(c, ev):
        if 'gather' not in ev: ev['gather'] = ev['off'] - 9
        B, w, r = lay(c, ev, S, start=st); keep['r'] = r; return B, w, dict(rel=r)
    if LH or S.get('fin') in ('rev', 'across'): rr = -.16 if LH else 0
    if S.get('fin') == 'scoop': ra += .22
    if S.get('fin') == 'hook': ra, rr = .15, .34
    if S.get('fin') == 'two': rr = 0
    T_ = [dict(name=base, c=src['c'], info=src['info'], sets='A')] if base == 'gl7m' else ALL; E = None
    if base == 'gl7m': ALL.append(dict(name='gl7m', c=src['c'], sets='A', x=None, ev=None, info=src['info'], ball=None))
    E = derive(ALL, base, name, fn, st, e['land'] + 16, dict(bs=base, fr=[x - st, y - st], rt=rate, ra=ra, rr=rr, **({'lh': 1} if LH else {}), **({'two': 1} if S.get('fin') == 'two' else {}), **extra))
    if base == 'gl7m': ALL.remove(next(q for q in ALL if q['name'] == 'gl7m'))
    return E
# ---------- 灌籃：D 招牌、E 空中拉桿再灌、S 籃下站著灌 ----------
DB_ = {'gd6r': ((4, 14), 1.14), 'gd1u': ((10, 24), 1.16), 'gd1': ((6, 17), 1.12), 'gd2m': ((6, 15), 1.12), 'gd5': ((6, 16), 1.12), 'gd6': ((6, 20), 1.14), 'gd7': ((4, 5), 1.15)}
WIDE = ((8, 24, 15), (8, 24, 15)); FROG = ((52, 100, 14), (52, 100, 14)); KNEE = ((40, 86, 4), (40, 86, 4)); SCI = ((-24, 46, 3), (30, 34, 3)); BACK = ((-6, 74, 4), (-6, 74, 4)); HALF = ((14, 50, 4), (22, 58, 4))
DUNKS = {
 7: dict(D=('gd1', dict(st='tom1', turn=16, lean=12)), E=('gd1', dict(st='pump1', lean=10)), S=dict(st='tom1', legs=HALF)),
 23: dict(D=('gd6r', dict(st='tom2', lean=12, legs=BACK)), E=('gd1u', dict(st='pump2', legs=KNEE)), S=dict(st='tom2', legs=BACK)),
 34: dict(D=('gd6r', dict(st='power2', legs=WIDE)), E=('gd6r', dict(st='pump2', legs=WIDE, lean=4)), S=dict(st='power2', legs=WIDE)),
 15: dict(D=('gd1', dict(st='side', oh='down')), E=('gd5', dict(st='revpump', legs=((20, 70, 4), (20, 70, 4)))), S=dict(st='tom2', legs=KNEE)),
 20: dict(D=('gd1', dict(st='one', oh='down', el=80, lean=3)), E=('gd1', dict(st='pump2', lean=5)), S=dict(st='one', oh='down')),
 42: dict(D=('gd1u', dict(st='one', oh='bar', legs=HALF)), E=('gd6r', dict(st='low2', legs=HALF)), S=dict(st='pump2')),
 109: dict(D=('gd1', dict(st='cradle', lean=9)), E=('gd1', dict(st='wind', lean=12)), S=dict(st='one', legs=SCI)),
 121: dict(D=('gd1u', dict(st='side', two=False, legs=SCI)), E=('gd6r', dict(st='pump1', legs=SCI)), S=dict(st='power2', legs=((4, 10, 3), (4, 10, 3)))),
 133: dict(D=('gd6r', dict(st='power2', legs=FROG, lean=5)), E=('gd1u', dict(st='low2', legs=FROG)), S=dict(st='tom2', legs=FROG)),
 114: dict(D=('gd2m', dict(st='tom1', turn=8, lean=8)), E=('gd2m', dict(st='cradle')), S=dict(st='low2')),
 125: dict(D=('gd6r', dict(st='tom1', legs=BACK, two=False)), E=('gd2m', dict(st='pump1')), S=dict(st='pump1')),
 150: dict(D=('gd1', dict(st='power2', lean=6)), E=('gd5', dict(st='rev2', legs=WIDE)), S=dict(st='power2', legs=BACK))}
def dunk(ALL, base, name, S):
    (x, y), rate = DB_[base]; src = GD2M if base == 'gd2m' else take(ALL, base); st = max(0, x - 3); e = ev_full(src['info'])
    if base == 'gd2m': ALL.append(dict(name='gd2m', c=src['c'], sets='A', x=None, ev=None, info=src['info'], ball=None))
    def fn(c, ev): B, w, r = dnk(c, ev, S, start=st); return B, w, dict(rel=r)
    two = S.get('two', S['st'] in ('tom2', 'power2', 'pump2', 'low2', 'rev2', 'revpump')); E = derive(ALL, base, name, fn, st, e['land'] + 16, dict(lb={'wind': 'windmill', 'rev2': 'reverse', 'revpump': 'reverse'}.get(S['st'], 'two' if two else 'one'), fr=[x - st, y - st], rt=rate, ra=.02, rr=0, **({'two': 1} if two else {})))
    if base == 'gd2m': ALL.remove(next(q for q in ALL if q['name'] == 'gd2m'))
    return E
GL7M = GD2M = None
MIX = {}   # 合成的基底：助跑兩步（有往前衝的距離）＋起跳
def mix(ALL):
    def mk(name, a, ia, b, ib):
        A, B = take(ALL, a), take(ALL, b); c = join(A['c'], ia, B['c'], ib); e = ev_full(B['info']) if 'rel' in B['info'] else dict(B['info']); sh = ia - ib; MIX[name] = dict(name=name, c=c, sets='A', x=None, ev=None, ball=None, info={'gather': A['info']['gather'], **{k: round(e[k] + sh, 1) for k in ('off', 'apex', 'rel', 'land')}})
    mk('gl6r', 'gl1', 28, 'gl6', 22); mk('gd6r', 'gl5', 22, 'gd6', 25); mk('gl4r', 'gl5', 22, 'gl4', 26); mk('gl6u', 'lu2', 44, 'gl6', 22); mk('gd1u', 'lu1', 37, 'gd6', 24)
def build(ALL):
    for q, (num, (base, S)) in enumerate(FORM.items()):
        for tag, b, mv in (('j', base, False), ('p', PULL[num], True), ('l', 'js5', True), ('r', 'js6', True), ('b', 'gs1', True), ('f', 'gs5', True), ('t', 'gs4', True)): jump(ALL, num, b, f'{tag}{num}', S, mv)
        F = dict(S); F.pop('legs', None); F.update(lean=0, turn=min(6, S.get('turn', 6)), rel=0, hold=min(3, S.get('hold', 0))); jump(ALL, num, FTB[q % 4], f'h{num}', F)
    global GL7M, GD2M
    mix(ALL)
    GL7M = lefty_base(ALL); e = take(ALL, 'gd2'); c = Clip('gd2m', 30, e['c'].D.copy(), e['c'].hips.copy()); c.K = e['c'].K.copy(); mirror(c); GD2M = dict(name='gd2m', c=c, info=dict(e['info']))
    RV = ['rev', 'across', 'rev', 'two', 'over']; CR = ['tuck', 'high', 'chest', 'rip', 'left', 'swing']; OH = ['out', 'up', 'bar', 'down']
    for q, (num, L) in enumerate(LAYS.items()):
        for t in 'ABC': layup(ALL, *(L[t][0], f'l{t}{num}', L[t][1]))
        layup(ALL, 'gl3', f'lR{num}', dict(carry=CR[(q * 5 + 1) % 6], fin=RV[q % 5], oh=OH[(q * 3) % 4], r=(q % 3) - .5, turn=[0, 14, -10][q % 3], roll=[4, 10, 0, 7][q % 4], legs=[None, KN, ((4, 40, 3), (10, 50, 3)), SP][(q * 3 + 1) % 4])); layup(ALL, 'gl8', f'lP{num}', dict(L['P'], carry='chest' if q % 2 else 'high'))
    for num, d in DUNKS.items(): dunk(ALL, d['D'][0], f'dD{num}', d['D'][1]); dunk(ALL, d['E'][0], f'dE{num}', d['E'][1]); dunk(ALL, 'gd7', f'dS{num}', d['S'])
