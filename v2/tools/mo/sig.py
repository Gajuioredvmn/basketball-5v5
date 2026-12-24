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
    # 會離地的投籃：騰空時微微後仰、腳往前擺、落地往前一點；定點的還給一點放鬆的膝蓋（原本兩腿併直像一根棍子）
    if base[:2] != 'ss' and S.get('sway') is None: S['sway'] = (2. if base in ('gs1', 'gs5', 'gs4') else 3.5) if moving else 5.5; S['drift'] = 0. if moving else .12     # 移動中的投籃本來就有真人的位移，只加一點後仰
    if not moving and base[:2] != 'ss' and S.get('sway', 0) > 0: S.setdefault('legs', ((5, 16, 2), (9, 22, 2)))
    rel = e['apex'] + S.get('rel', 0); az = S.get('az', -12)
    def fn(c, ev): B, w = jshot(c, ev, S, start=st); return B, w, dict(rel=rel)
    tf = (max(rel + 6, e['land'] - 2) + S.get('fh', 6) if S.get('follow') != 'drop' else rel + 5) - st   # 手舉著到第幾格（片段裡的格數）：遊戲裡出手後就照這一段慢慢播
    E = derive(ALL, base, name, fn, st, e['land'] + 16, dict(fr=[a - st, b - st], rt=rate, gr=gr, fh=FH[S.get('follow', 'goose')] + S.get('fh', 6) * .03, ft=round(float(min(tf, e['land'] + 16 - st - 2)), 1))); E['x']['j']['az'] = shot_az(E['c'], E['info']['rel'], az); return E
# ---------- 上籃：A 招牌、B 第二種、C 空中拉桿、R 底線反手、P 籃下 ----------
# 基底腳步：(切入範圍, 播放速度, 出手點離籃框沿路線, 往路線左邊)
GB = {'gl1': ((6, 22), 1.2, .42, .30), 'gl2': ((4, 16), 1.24, .42, .26), 'gl3': ((8, 19), 1.14, .44, .16), 'gl4': ((3, 12), 1.16, 1.3, .1), 'gl5': ((5, 17), 1.14, .42, .30), 'gl6': ((6, 19), 1.2, .42, .26), 'gl7': ((6, 22), 1.12, .42, .30), 'gl8': ((20, 22), 1.2, .52, 0), 'lu1': ((10, 26), 1.16, .42, .30), 'lu2': ((10, 30), 1.32, .42, .26), 'lu3': ((12, 36), 1.22, .42, -.26), 'gl6r': ((6, 20), 1.22, .42, .26), 'gl6u': ((10, 28), 1.3, .42, .26), 'gl4r': ((4, 14), 1.16, 1.2, .1), 'gf1': ((14, 22), 1.18, 1.2, .1), 'gf7': ((14, 22), 1.16, 1.2, .1), 'gd1': ((6, 17), 1.10, .42, .30), 'gd2m': ((6, 15), 1.10, .42, .28), 'gd4': ((5, 16), 1.08, .42, .28), 'gd1u': ((10, 24), 1.12, .42, .28)}   # 出手點離籃框中心至少半公尺：球從籃框旁邊上去，不會從下面穿過籃網
HT = dict(over=2.96, high=3.02, roll=2.92, scoop=2.74, two=2.92, hook=2.92, rev=2.92, across=2.88, rev2=2.78, revu=2.74, finger=2.94, float=2.75, scoopf=2.72)   # 出手時球的高度（公尺），不夠高就跳高一點
G2 = ((6, 14, 2), (-10, 26, 2)); TK = ((38, 82, 4), (42, 88, 4)); SP = ((10, 26, 9), (10, 26, 9)); KB_ = ((-18, 62, 2), (6, 10, 2)); KN = ((4, 12, 2), (14, 22, 3)); ST = ((2, 4, 2), (2, 4, 2))
D_ = dict
# 助跑一步起跳（run）：從罰球線一帶跨兩大步、飛過去。lg 腿的樣子、y 身體轉多少、tp 軀幹前後傾、r 出手比最高點晚幾格、phi 手往籃框側偏幾度
def R_(base, carry, arc, fin, lg='drive', oh='bar', r=1.5, **k): return (base, dict(run=1, carry=carry, arc=arc, fin=fin, lg=lg, oh=oh, r=r, **k))
ST_, UP_ = (-2, 5, 14, 8), (-4, -2, 3, 3)   # 整個人往籃框撲過去／上半身挺直
def V_(base, carry, arc, lg='kick', oh='out', r=3.5, fin='rev2', **k): return (base, dict(run=1, carry=carry, arc=arc, fin=fin, lg=lg, oh=oh, r=r, y=k.pop('y', (4, -14, -30)), tp=k.pop('tp', (-4, -6, -13, -2)), **k))
def F_(base, carry, arc, fin='float', lg='high', oh='bar', r=.5, **k): return (base, dict(run=1, carry=carry, arc=arc, fin=fin, lg=lg, oh=oh, r=r, y=(8, 22, 28), tp=(-3, -3, -2, 1), phi=2, **k))
LAYS = {   # A 招牌、B 第二招（歐洲步／貼身雙腳／另一種手路）、C 空中拉桿、R 反手（從籃下繞到另一側）、F 拋投（中鋒沒有）、P 籃下
 3: D_(A=R_('gd2m', 'rip', 'iceman', 'finger', 'long', 'bar', 1.5, tp=ST_, roll=5), B=('gl2', D_(carry='tuck', arc='over_top', fin='roll', oh='out', r=2)), C=R_('gd1', 'tuck', 'switch', 'roll', 'drive', 'bar', 3), R=V_('gd1', 'high', 'swoop', 'kick', 'out', 4, roll=-4), F=F_('gf1', 'tuck', 'push'), P=D_(fin='high', oh='bar')),
 11: D_(A=R_('gl1', 'tuck', 'finger', 'finger', 'drive', 'up', 1.5, roll=4), B=R_('gd2m', 'chest', 'over', 'over', 'low', 'up', 0, tp=UP_, y=(6, 20, 26)), C=R_('gd2m', 'tuck', 'hang', 'over', 'high', 'up', 3), R=V_('gd2m', 'chest', 'plainr', 'drive', 'bar', 3, roll=-3), F=F_('gf1', 'chest', 'push', oh='up', roll=2, r=1), P=D_(fin='over', oh='up')),
 7: D_(A=R_('gd1', 'side', 'around', 'roll', 'long', 'out', 2.5, tp=ST_, roll=6), B=('gl2', D_(carry='swing', arc='over_top', fin='over', oh='bar', r=2)), C=R_('gd1', 'high', 'wing', 'roll', 'tuck', 'out', 3.5, roll=8), R=V_('gd1', 'high', 'wingr', 'long', 'out', 4, 'revu', roll=-6), F=F_('gf7', 'side', 'scoop', 'scoopf', 'drive', 'out'), P=D_(fin='roll', oh='out')),
 23: D_(A=R_('gl7m', 'chest', 'high', 'high', 'drive', 'down', 1, tp=UP_), B=R_('gd2m', 'high', 'finger', 'roll', 'tuck', 'down', 1), C=R_('gd1', 'chest', 'hang', 'two', 'tuck', r=3, y=(6, 14, 18)), R=V_('gd1', 'tuck', 'plainr', 'tuck', 'down', 3, roll=-2), F=F_('gf1', 'chest', 'push', oh='down'), P=D_(fin='two', fake=True)),
 34: D_(A=R_('gl1', 'high', 'two', 'two', 'low', r=1, y=(6, 12, 16), tp=UP_), B=('gl5', D_(carry='high', fin='over', oh='down', roll=3, legs=SP)), C=R_('gd1', 'high', 'hang', 'two', 'low', r=3, y=(6, 12, 16)), R=V_('gd1', 'chest', 'plainr', 'low', 'bar', 3), P=D_(fin='over', oh='down')),
 0: D_(A=R_('gd2m', 'swing', 'scoop', 'scoopf', 'bike', 'out', 2, tp=ST_, roll=8), B=R_('gl1', 'swing', 'high', 'high', 'long', 'up', 1), C=R_('gd2m', 'side', 'cradle', 'finger', 'long', 'bar', 3.5, roll=7), R=V_('gd2m', 'high', 'swoop', 'tuck', 'up', 4, roll=-5), F=F_('gf1', 'rip', 'scoop', 'scoopf', 'drive', 'out', roll=5), P=D_(fin='scoop', oh='out')),
 8: D_(A=R_('lu1', 'rip', 'finger', 'finger', 'tuck', 'bar', 1), B=R_('gd2m', 'tuck', 'high', 'high', 'drive', 'down', 0), C=R_('gl7m', 'tuck', 'hang', 'over', 'low', 'down', 2.5), R=V_('gd1', 'side', 'swoop2', 'drive', 'down', 3.5, roll=-3), F=F_('gf7', 'tuck', 'push', oh='down', roll=6), P=D_(fin='over', oh='bar')),
 15: D_(A=R_('gd1', 'swing', 'high', 'over', 'high', 'out', 2, roll=5), B=('gl2', D_(carry='rip', arc='over_top', fin='finger', oh='bar', r=2)), C=R_('gd1', 'tuck', 'wing', 'roll', 'long', 'out', 4, tp=ST_, roll=9), R=V_('gd1', 'swing', 'wingr', 'tuck', 'bar', 4.5, 'revu'), F=F_('gf1', 'high', 'push'), P=D_(fin='across', oh='out')),
 20: D_(A=R_('gl7m', 'high', 'iceman', 'roll', 'low', 'down', 1.5, roll=3), B=R_('gd1', 'high', 'high', 'high', 'long', 'down', 1), C=R_('gd2m', 'high', 'hang', 'roll', 'drive', 'down', 3), R=V_('gd2m', 'tuck', 'plainr', 'long', 'down', 3.5), F=F_('gf1', 'high', 'push', oh='down', roll=2), P=D_(fin='high', oh='down')),
 42: D_(A=R_('gl1', 'chest', 'hookr', 'hook', 'drive', 'bar', 1.5, roll=9, phi=24), B=('gl5', D_(carry='left', fin='hook', oh='bar', roll=9)), C=R_('gd1', 'chest', 'cradle', 'finger', 'low', 'bar', 3.5, roll=8), R=V_('gd1', 'left', 'swoop2', 'low', 'out', 3.5, roll=-3), P=D_(fin='hook', oh='bar', fake=True)),
 101: D_(A=R_('gd1', 'side', 'wing', 'finger', 'tuck', 'bar', 3, roll=8), B=('gl2', D_(carry='high', arc='over_top', fin='high', oh='up', r=2)), C=R_('gd2m', 'side', 'cradle', 'finger', 'bike', 'out', 3.5, roll=6), R=V_('gd2m', 'tuck', 'swoop', 'kick', 'out', 4.5, roll=-6), F=F_('gf7', 'side', 'push', oh='up', roll=4), P=D_(fin='roll', oh='bar')),
 105: D_(A=R_('gl1', 'chest', 'over', 'over', 'high', 'bar', 1, tp=UP_, roll=4), B=R_('lu1', 'high', 'high', 'over', 'low', 'down', 0), C=R_('gd1', 'tuck', 'switch', 'over', 'tuck', 'down', 3), R=V_('gd1', 'chest', 'swoop2', 'drive', 'bar', 3), F=F_('gf1', 'chest', 'push', roll=3), P=D_(fin='over', oh='out')),
 109: D_(A=R_('gd2m', 'swing', 'around', 'finger', 'long', 'out', 2, tp=ST_), B=('gl2', D_(carry='side', arc='over_top', fin='over', oh='out', r=2)), C=R_('gd1', 'swing', 'cradle', 'roll', 'tuck', 'bar', 3.5), R=V_('gd1', 'rip', 'swoop', 'long', 'bar', 4.5, roll=-5), F=F_('gf1', 'swing', 'scoop', 'scoopf', 'long'), P=D_(fin='scoop', oh='bar')),
 121: D_(A=R_('gl7m', 'high', 'finger', 'roll', 'drive', 'down', 1.5, roll=2), B=R_('gd1', 'tuck', 'around', 'roll', 'tuck', 'out', 2, roll=6), C=R_('gd2m', 'high', 'hang', 'two', 'low', r=3, y=(6, 14, 18)), R=V_('gd2m', 'swing', 'swoop2', 'kick', 'up', 3.5, roll=-3), F=F_('gf7', 'tuck', 'push', oh='out', roll=5), P=D_(fin='high', oh='up')),
 133: D_(A=R_('gl7m', 'tuck', 'two', 'two', 'low', r=1, y=(6, 12, 16)), B=('gl5', D_(carry='left', fin='hook', oh='bar', roll=10)), C=R_('gd1', 'tuck', 'hookr', 'hook', 'drive', 'bar', 3, roll=9, phi=24), R=V_('gd1', 'tuck', 'plainr', 'low', 'down', 3), P=D_(fin='two', oh='bar')),
 102: D_(A=R_('gd1', 'left', 'rake', 'scoopf', 'bike', 'bar', 2, roll=5), B=R_('lu1', 'tuck', 'over', 'over', 'low', 'down', 0), C=R_('gl7m', 'left', 'switch', 'scoop', 'long', 'out', 2.5), R=V_('gd1', 'left', 'swoop2', 'bike', 'bar', 4, roll=-4), F=F_('gf1', 'left', 'scoop', 'scoopf', 'drive', 'up'), P=D_(fin='across', oh='bar')),
 110: D_(A=R_('gd2m', 'high', 'high', 'high', 'high', 'up', 1, roll=5), B=R_('gl1', 'side', 'finger', 'finger', 'long', 'up', 1.5, roll=6), C=R_('gd1', 'high', 'hang', 'over', 'drive', 'up', 3), R=V_('gd2m', 'high', 'wingr', 'high', 'up', 3.5, 'revu', roll=-5), F=F_('gf1', 'side', 'push', oh='up', roll=6, r=1), P=D_(fin='high', oh='up')),
 114: D_(A=R_('gl7m', 'side', 'scoop', 'scoopf', 'long', 'out', 1.5, tp=ST_, roll=8), B=('gl2', D_(carry='left', arc='over_top', fin='roll', oh='down', r=2)), C=R_('lu1', 'tuck', 'wing', 'roll', 'tuck', 'out', 3, roll=10), R=V_('gd1', 'side', 'swoop', 'kick', 'up', 3.5, roll=-4), F=F_('gf7', 'rip', 'push', oh='down', roll=4), P=D_(fin='roll', oh='up')),
 125: D_(A=R_('lu1', 'rip', 'over', 'over', 'drive', 'bar', 1, roll=6), B=('gl5', D_(carry='high', fin='two', legs=KN)), C=R_('gd2m', 'tuck', 'hang', 'over', 'tuck', 'bar', 3), R=V_('gd1', 'rip', 'plainr', 'drive', 'bar', 3), F=F_('gf1', 'rip', 'push', roll=6), P=D_(fin='two', oh='bar', fake=True)),
 150: D_(A=R_('gl1', 'chest', 'high', 'over', 'low', 'bar', 1, tp=UP_), B=('gl5', D_(carry='rip', fin='hook', oh='down', roll=8)), C=R_('gd1', 'chest', 'hang', 'two', 'drive', r=3, y=(6, 12, 16)), R=V_('gd2m', 'chest', 'swoop2', 'low', 'up', 3), P=D_(fin='hook', oh='down'))}
RVS = dict(rev=('across', 'rev'))
def lefty_base(ALL):   # 左手上籃的腳步左右對調，當成另一種右手上籃的基底
    e = take(ALL, 'gl7'); c = Clip('gl7m', 30, e['c'].D.copy(), e['c'].hips.copy()); c.K = e['c'].K.copy(); mirror(c); return dict(name='gl7m', c=c, info=dict(e['info']))
def layup(ALL, base, name, S, extra={}):
    if base == 'gf1': MIX['gf1'] = dict(take(ALL, 'gl1'), name='gf1')
    if base == 'gf7': MIX['gf7'] = dict(GL7M, name='gf7')
    b = base.replace('gl7m', 'gl7'); (x, y), rate, ra, rr = GB[b]; S = dict(S, lz=1) if base == 'gd1' else S; src = GL7M if base == 'gl7m' else GD2M if base == 'gd2m' else take(ALL, base); st = max(0, x - 2); e = ev_full(src['info']); S = dict(S); fake = S.pop('fake', False); LH = S.get('cl') == 'switch' or S.get('lh')
    if 'gather' not in e: e['gather'] = e['off'] - 9
    if base == 'gl8': st = 18
    keep = {}
    def fn(c, ev):
        if 'gather' not in ev: ev['gather'] = ev['off'] - 9
        B, w, r = lay(c, ev, S, start=st); keep['r'] = r; return B, w, dict(rel=r)
    if LH or S.get('fin') in ('rev', 'across'): rr = -.16 if LH else 0
    if S.get('fin') == 'scoop': ra += .22
    if S.get('fin') == 'hook': ra, rr = .40, .66
    if S.get('fin') == 'two': rr = 0; ra += .10 if S.get('run') else 0
    if S.get('fin') in ('rev2', 'revu'): ra, rr = 0, 0   # 從籃下繞到另一側才放球：出手點在籃框的另一邊
    elif S.get('fin') in ('float', 'scoopf', 'finger') and S.get('far'): ra, rr = 1.3, .1
    else: ra = max(ra, np.sqrt(max(0, (.54 if base == 'gl8' else .92 if S.get('fin') == 'two' and S.get('run') else .82) ** 2 - rr * rr)))   # 出手點離籃框中心：跑動上籃約 0.8 公尺（球離手後看得到一段弧線才進），籃下站著放才貼著籃框
    E = None; tmp = base in ('gl7m', 'gd2m')
    if tmp: ALL.append(dict(name=base, c=src['c'], sets='A', x=None, ev=None, info=src['info'], ball=None))
    E = derive(ALL, base, name, fn, st, e['land'] + 16, dict(bs=base, fr=[x - st, y - st], rt=rate, ra=round(float(ra), 3), rr=rr, **({'ht': HT[S['fin']]} if S.get('fin') in HT and base[:3] != 'gl4' and base[:2] != 'gf' else {}), **({'lh': 1} if LH else {}), **({'two': 1} if S.get('fin') == 'two' else {}), **({'rvs': 1} if S.get('fin') in ('rev2', 'revu') else {}), **extra))
    if tmp: ALL.remove(next(q for q in ALL if q['name'] == base))
    return E
# ---------- 灌籃：D 招牌、E 空中拉桿再灌、S 籃下站著灌 ----------
DB_ = {'gd6r': ((4, 14), 1.14), 'gd1u': ((10, 24), 1.16), 'gd1': ((6, 17), 1.12), 'gd2m': ((6, 15), 1.12), 'gd5': ((6, 16), 1.12), 'gd6': ((6, 20), 1.14), 'gd7': ((4, 5), 1.15)}
WIDE = ((20, 44, 22), (20, 44, 22)); FROG = ((58, 104, 17), (58, 104, 17)); KNEE = ((52, 98, 5), (44, 92, 5)); SCI = ((-28, 58, 4), (42, 36, 4)); BACK = ((-14, 92, 5), (-10, 84, 5)); HALF = ((14, 50, 4), (22, 58, 4))
TRAIL = ((-18, 60, 4), (-12, 94, 5)); JUMP = ((-30, 44, 7), (56, 46, 7)); KUP = ((66, 98, 8), (-16, 46, 5)); KUPR = ((-16, 46, 5), (66, 98, 8))   # 兩腳拖在後面／前後大劈腿／一膝抬高一腳往後
def K_(base, st, lg, **k): return (base, dict(run=1, st=st, lg=lg, **k))   # 助跑單腳起飛：從禁區中間飛過去
REV = (14, 150, 168)   # 空中轉身背對籃框
DUNKS = {   # D 招牌（助跑單腳起飛）、E 空中變化（有人守）、P 雙腳硬灌（近距離、人多）、S 籃下站著灌
 7: dict(D=K_('gd1', 'tom1', 'spread', turn=20, lean=17, oh='down'), E=K_('gd1', 'pump1', 'long', lean=12), P=('gd6r', dict(st='tom1', lean=12, legs=BACK, two=False)), S=dict(st='tom1', lean=12, legs=BACK)),
 23: dict(D=K_('gd1', 'tom2', 'hang', lean=18), E=K_('gd2m', 'pump2', 'tuck'), P=('gd6r', dict(st='tom2', lean=16, legs=BACK)), S=dict(st='tom2', lean=12, legs=BACK)),
 34: dict(D=K_('gd2m', 'power2', 'drive', lean=10), E=K_('gd1', 'pump2', 'low', lean=6), P=('gd6r', dict(st='power2', lean=10, legs=WIDE)), S=dict(st='power2', legs=WIDE)),
 15: dict(D=K_('gd1', 'side', 'long', oh='down', lean=12), E=K_('gd1', 'revpump', 'tuck', y=REV), P=('gd1u', dict(st='tom2', lean=12, legs=KNEE)), S=dict(st='tom2', lean=12, legs=KNEE)),
 20: dict(D=K_('gd2m', 'one', 'low', oh='down', el=80, lean=6), E=K_('gd1', 'pump2', 'drive', lean=7), P=('gd6r', dict(st='one', legs=((4, 12, 3), (4, 12, 3)), two=False)), S=dict(st='one', oh='down')),
 42: dict(D=K_('gd2m', 'tom1', 'high', oh='bar', lean=13, turn=14), E=K_('gd1', 'low2', 'tuck'), P=('gd1u', dict(st='pump2', legs=HALF)), S=dict(st='pump2')),
 109: dict(D=K_('gd1', 'cradle', 'pike', lean=13), E=K_('gd1', 'wind', 'spread', lean=14), P=('gd1u', dict(st='one', legs=SCI, two=False)), S=dict(st='one', legs=SCI)),
 121: dict(D=K_('gd2m', 'side', 'spread', two=False, lean=11), E=K_('gd1', 'pump1', 'hang'), P=('gd1u', dict(st='power2', legs=SCI)), S=dict(st='power2', legs=((4, 10, 3), (4, 10, 3)))),
 133: dict(D=K_('gd1', 'power2', 'low', lean=9), E=K_('gd2m', 'low2', 'drive'), P=('gd6r', dict(st='power2', legs=FROG, lean=9)), S=dict(st='tom2', lean=10, legs=FROG)),
 114: dict(D=K_('gd2m', 'tom1', 'long', turn=14, lean=15), E=K_('gd2m', 'cradle', 'spread'), P=('gd1u', dict(st='low2', legs=KNEE)), S=dict(st='low2')),
 125: dict(D=K_('gd1', 'tom1', 'hang', lean=15, turn=14), E=K_('gd2m', 'pump1', 'tuck'), P=('gd6r', dict(st='tom1', lean=15, turn=14, legs=BACK, two=False)), S=dict(st='pump1')),
 150: dict(D=K_('gd1', 'tom2', 'spread', lean=16), E=K_('gd1', 'rev2', 'long', y=REV), P=('gd6r', dict(st='tom2', lean=14, legs=WIDE)), S=dict(st='power2', legs=BACK))}
def dunk(ALL, base, name, S):
    (x, y), rate = DB_[base]; S = dict(S, lz=1) if base == 'gd1' else S; src = GD2M if base == 'gd2m' else take(ALL, base); st = max(0, x - 3); e = ev_full(src['info'])
    if base == 'gd2m': ALL.append(dict(name='gd2m', c=src['c'], sets='A', x=None, ev=None, info=src['info'], ball=None))
    def fn(c, ev): B, w, r = dnk(c, ev, S, start=st); return B, w, dict(rel=r)
    two = S.get('two', S['st'] in ('tom2', 'power2', 'pump2', 'low2', 'rev2', 'revpump')); E = derive(ALL, base, name, fn, st, e['land'] + 16, dict(lb={'wind': 'windmill', 'rev2': 'reverse', 'revpump': 'reverse'}.get(S['st'], 'two' if two else 'one'), fr=[x - st, y - st], rt=rate, ra=.12 if two else .09, rr=0, **({'two': 1} if two else {})))
    if base == 'gd2m': ALL.remove(next(q for q in ALL if q['name'] == 'gd2m'))
    return E
# ---------- 空中接力 O：每個會灌的人各一套（單手／雙手、腿的樣子不同） ----------
OOPS = {7: ('gd1', dict(two=False, lg='drive', tp=(-3, -4, 3, 5))), 23: ('gd6r', dict(lg='tuck', tp=(-3, -5, 2, 4))), 34: ('gd6r', dict(lg='hang', tp=(-2, -3, 4, 5))), 15: ('gd1', dict(two=False, lg='spread', tp=(-3, -2, 5, 5))), 20: ('gd6r', dict(lg='pike', tp=(-3, -6, 6, 5))), 42: ('gd6r', dict(lg='low', tp=(-2, -2, 3, 5))),
 109: ('gd1', dict(two=False, lg='long', tp=(-3, -4, 4, 5))), 121: ('gd6r', dict(two=False, lg='spread', tp=(-3, -5, 4, 5), y=(8, 20, 30))), 133: ('gd6r', dict(lg='hang', tp=(-2, -4, 5, 5))), 114: ('gd1', dict(lg='high', tp=(-3, -3, 3, 5))), 125: ('gd6r', dict(two=False, lg='kick', tp=(-3, -6, 5, 5))), 150: ('gd6r', dict(lg='drive', tp=(-2, -2, 4, 5)))}
def oop(ALL, base, name, S):
    src = take(ALL, base); e = ev_full(src['info']); st = max(0, int(e['off']) - 16)
    def fn(c, ev): B, w, r, k = oopd(c, ev, S, start=st); return B, w, dict(rel=r, top=k)
    two = S.get('two', True); return derive(ALL, base, name, fn, st, e['land'] + 16, dict(lb='two' if two else 'one', fr=[int(e['off'] - 13 - st), int(e['off'] - 5 - st)], rt=1.1, ra=.02, rr=0, **({'two': 1} if two else {})))
GL7M = GD2M = None
MIX = {}   # 合成的基底：助跑兩步（有往前衝的距離）＋起跳
def mix(ALL):
    def mk(name, a, ia, b, ib):
        A, B = take(ALL, a), take(ALL, b); c = join(A['c'], ia, B['c'], ib); e = ev_full(B['info']) if 'rel' in B['info'] else dict(B['info']); sh = ia - ib; MIX[name] = dict(name=name, c=c, sets='A', x=None, ev=None, ball=None, info={'gather': A['info']['gather'], **{k: round(e[k] + sh, 1) for k in ('off', 'apex', 'rel', 'land')}})
    mk('gl6r', 'gl1', 28, 'gl6', 22); mk('gd6r', 'gl5', 22, 'gd6', 25); mk('gl4r', 'gl5', 22, 'gl4', 26); mk('gl6u', 'lu2', 44, 'gl6', 22); mk('gd1u', 'lu1', 37, 'gd6', 24)
def build(ALL):
    for q, (num, (base, S)) in enumerate(FORM.items()):
        for tag, b, mv in (('j', base, False), ('p', PULL[num], True), ('l', 'js5', True), ('r', 'js6', True), ('b', 'gs1', True), ('f', 'gs5', True), ('t', 'gs4', True)): jump(ALL, num, b, f'{tag}{num}', S, mv)
        F = dict(S); F.pop('legs', None); F.update(lean=0, turn=min(6, S.get('turn', 6)), rel=0, hold=min(3, S.get('hold', 0)), sway=0); jump(ALL, num, FTB[q % 4], f'h{num}', F)
    global GL7M, GD2M
    mix(ALL)
    GL7M = lefty_base(ALL); e = take(ALL, 'gd2'); c = Clip('gd2m', 30, e['c'].D.copy(), e['c'].hips.copy()); c.K = e['c'].K.copy(); mirror(c); GD2M = dict(name='gd2m', c=c, info=dict(e['info']))
    RV = ['rev', 'across', 'rev', 'two', 'over']; CR = ['tuck', 'high', 'chest', 'rip', 'left', 'swing']; OH = ['out', 'up', 'bar', 'down']
    for q, (num, L) in enumerate(LAYS.items()):
        for t in 'ABC': layup(ALL, *(L[t][0], f'l{t}{num}', L[t][1]))
        layup(ALL, L['R'][0], f'lR{num}', L['R'][1]); L.get('F') and layup(ALL, L['F'][0], f'lF{num}', L['F'][1]); layup(ALL, 'gl8', f'lP{num}', dict(L['P'], carry='chest' if q % 2 else 'high'))
    cele(ALL)
    for num, d in DUNKS.items(): dunk(ALL, d['D'][0], f'dD{num}', d['D'][1]); dunk(ALL, d['E'][0], f'dE{num}', d['E'][1]); dunk(ALL, d['P'][0], f'dP{num}', d['P'][1]); dunk(ALL, 'gd7', f'dS{num}', d['S'])
    for num, (b, S) in OOPS.items(): oop(ALL, b, f'dO{num}', S)
    ftr(ALL)
# ---------- 進球後的招牌慶祝（上半身，跑回去防守時疊在腿上） ----------
W_ = lambda f, p, fd, pn, el=(.6, -.7, -.2): ('w', f, p, fd, pn, el)
REST = lambda f, g=1: W_(f, (.27 * g, -.36, .20), (-.05 * g, -.55, .83), (-.95 * g, -.2, .1), (.5 * g, -.4, -.8))
def beat(f0, per, k, a, b): return [x for i in range(k) for x in (a(f0 + per * i), b(f0 + per * (i + .5)))]
CEL = {}
def C_(num, n, R=None, L=None, hands=('relax', 'relax'), **tr): CEL[num] = dict(n=n, R=[REST(0)] + (R or []) + [REST(n)], L=[REST(0, -1)] + (L or []) + [REST(n, -1)], hands=hands, tr=tr)
# 3 三指點太陽穴
C_(3, 58, beat(12, 9, 3, lambda f: W_(f, (.23, .20, .13), (-.62, .74, -.25), (-.55, -.25, -.80), (.85, -.35, .30)), lambda f: W_(f, (.31, .18, .18), (-.45, .88, -.10), (-.60, -.20, -.75), (.85, -.40, .25))) + [W_(43, (.28, .26, .42), (-.05, .60, .80), (-.10, -.80, .60)), W_(49, (.28, .26, .43), (-.05, .60, .80), (-.10, -.80, .60))], hands=('relax', 'three'), pitch=[(0, 0), (14, -4), (44, -2), (58, 0)])
# 11 舉手定格，手腕下壓，另一手比三
C_(11, 66, [W_(11, (.17, .50, .20), (0, -.45, .89), (0, -.89, -.45), (.3, -.5, .8)), W_(48, (.17, .49, .21), (0, -.45, .89), (0, -.89, -.45), (.3, -.5, .8))], [W_(14, (-.36, -.24, .22), (.10, -.25, .96), (.90, -.3, -.1)), W_(48, (-.36, -.24, .22), (.10, -.25, .96), (.90, -.3, -.1))], hands=('three', 'relax'), pitch=[(0, 0), (12, -5), (48, -5), (66, 0)])
# 7 捶胸兩下、指天
C_(7, 64, beat(10, 9, 2, lambda f: W_(f, (.10, -.08, .20), (-.92, .30, .22), (-.15, .15, -.98), (.85, -.35, -.20)), lambda f: W_(f, (.17, -.06, .36), (-.85, .40, .35), (-.25, .10, -.96), (.85, -.35, -.10))) + [W_(38, (.20, .52, .08), (-.02, .99, .10), (-.10, .10, .99), (.8, -.2, .3)), W_(53, (.20, .52, .08), (-.02, .99, .10), (-.10, .10, .99), (.8, -.2, .3))], hands=('relax', 'fist>point@30'), pitch=[(0, 0), (12, 4), (28, 4), (40, -12), (54, -12), (64, 0)])
# 23 雙手秀二頭肌
C_(23, 62, [W_(13, (.37, .30, .02), (-.55, .82, .10), (-.80, -.55, .15), (.95, -.25, .10)), W_(24, (.35, .27, .03), (-.60, .78, .10), (-.78, -.58, .15), (.95, -.22, .10)), W_(34, (.37, .31, .02), (-.55, .82, .10), (-.80, -.55, .15), (.95, -.25, .10)), W_(49, (.35, .27, .03), (-.60, .78, .10), (-.78, -.58, .15), (.95, -.22, .10))], [W_(13, (-.37, .30, .02), (.55, .82, .10), (.80, -.55, .15), (-.95, -.25, .10)), W_(24, (-.35, .27, .03), (.60, .78, .10), (.78, -.58, .15), (-.95, -.22, .10)), W_(34, (-.37, .31, .02), (.55, .82, .10), (.80, -.55, .15), (-.95, -.25, .10)), W_(49, (-.35, .27, .03), (.60, .78, .10), (.78, -.58, .15), (-.95, -.22, .10))], hands=('fist', 'fist'), twist=[(0, 0), (16, -14), (28, -14), (38, 14), (50, 14), (62, 0)])
# 34 搖食指
C_(34, 62, [x for i in range(4) for x in (W_(12 + i * 9, (.20, .16, .36), (-.28, .95, .05), (-.10, -.05, .99), (.5, -.85, .1)), W_(16.5 + i * 9, (.26, .16, .36), (.32, .94, .05), (-.10, -.05, .99), (.5, -.85, .1)))], hands=('relax', 'point'), roll=[(0, 0), (14, -3), (30, 3), (46, -3), (62, 0)])
# 0 飛機
_w = lambda g, f, u: W_(f, (.69 * g, .02 + .17 * u * g, .04), (.98 * g, .24 * u * g, .05), (-.24 * u, -.97, 0), (.1 * g, -.3, -.9))
C_(0, 70, [_w(1, 12, 1), _w(1, 27, -1), _w(1, 42, 1), _w(1, 56, -.6)], [_w(-1, 12, 1), _w(-1, 27, -1), _w(-1, 42, 1), _w(-1, 56, -.6)], hands=('open', 'open'), roll=[(0, 0), (14, 12), (28, -12), (43, 12), (57, -6), (70, 0)], pitch=[(0, 0), (12, 9), (56, 9), (70, 0)])
# 8 雙手往下壓：別急
_p = lambda g, u: lambda f: W_(f, (.27 * g, -.10 - .13 * u, .42), (-.05 * g, .10, .99), (0, -.99, .10), (.7 * g, -.6, -.3))
C_(8, 60, beat(11, 11, 3, _p(1, 0), _p(1, 1)) + [_p(1, .5)(46)], beat(11, 11, 3, _p(-1, 0), _p(-1, 1)) + [_p(-1, .5)(46)], hands=('open', 'open'), pitch=[(0, 0), (14, 3), (46, 3), (60, 0)])
# 15 聳肩攤手
C_(15, 60, [W_(13, (.46, -.12, .26), (.72, .05, .69), (-.05, .99, .05), (.35, -.90, -.25)), W_(44, (.47, -.10, .26), (.74, .05, .67), (-.05, .99, .05), (.35, -.90, -.25))], [W_(13, (-.46, -.12, .26), (-.72, .05, .69), (.05, .99, .05), (-.35, -.90, -.25)), W_(44, (-.47, -.10, .26), (-.74, .05, .67), (.05, .99, .05), (-.35, -.90, -.25))], hands=('open', 'open'), sh=26, pitch=[(0, 0), (14, -4), (44, -4), (60, 0)], roll=[(0, 0), (16, 5), (30, -3), (44, 4), (60, 0)])
# 20 敬禮
C_(20, 56, [W_(12, (.27, .22, .17), (-.84, .50, -.05), (-.30, -.60, -.74), (.95, -.15, .15)), W_(28, (.27, .22, .17), (-.84, .50, -.05), (-.30, -.60, -.74), (.95, -.15, .15)), W_(35, (.34, .22, .50), (.05, .45, .89), (-.30, -.85, .42), (.8, -.5, .1)), W_(43, (.35, .20, .50), (.08, .40, .91), (-.30, -.86, .40), (.8, -.5, .1))], hands=('relax', 'open'), pitch=[(0, 0), (12, -3), (28, -3), (36, 5), (56, 0)])
# 42 往上掀屋頂
_u = lambda g, u: lambda f: W_(f, (.33 * g, .22 + .22 * u, .10), (-.62 * g, .08, -.78), (0, .99, .05), (.85 * g, -.45, .25))
C_(42, 64, beat(12, 10, 4, _u(1, 0), _u(1, 1)), beat(12, 10, 4, _u(-1, 0), _u(-1, 1)), hands=('open', 'open'), pitch=[(0, 0), (12, -4), (52, -4), (64, 0)])
# 101 食指噓
C_(101, 60, [W_(13, (.09, .055, .215), (-.10, .97, -.20), (-.80, -.05, -.55), (.80, -.55, .10)), W_(44, (.09, .055, .215), (-.10, .97, -.20), (-.80, -.05, -.55), (.80, -.55, .10))], hands=('relax', 'point'), pitch=[(0, 0), (14, 5), (44, 5), (60, 0)], twist=[(0, 0), (18, -16), (32, 16), (46, 4), (60, 0)])
# 105 拍前臂
_t = lambda u: lambda f: W_(f, (.07 - .04 * u, -.10 + .09 * u, .37 - .03 * u), (-.86, -.36, .36), (-.30, -.90, -.30), (.80, -.35, -.45))
C_(105, 62, beat(14, 8, 4, _t(1), _t(0)) + [_t(1)(48)], [W_(12, (-.05, -.13, .40), (.80, .20, .56), (-.15, .97, -.15), (-.75, -.60, -.25)), W_(49, (-.05, -.13, .40), (.80, .20, .56), (-.15, .97, -.15), (-.75, -.60, -.25))], hands=('fist', 'open'), pitch=[(0, 0), (12, 7), (48, 7), (62, 0)])
# 109 手放耳邊聽歡呼
C_(109, 64, [W_(12, (.25, .17, .06), (-.40, .88, .25), (-.60, .15, .78), (.92, -.35, .05)), W_(50, (.25, .17, .06), (-.40, .88, .25), (-.60, .15, .78), (.92, -.35, .05))], [W_(16, (-.55, .16, .14), (-.60, .72, .35), (.10, -.30, .95), (-.5, -.8, -.2)), W_(26, (-.58, .30, .10), (-.45, .88, .15), (.10, -.10, .99), (-.5, -.8, -.2)), W_(37, (-.55, .14, .14), (-.62, .70, .35), (.10, -.30, .95), (-.5, -.8, -.2)), W_(49, (-.58, .30, .10), (-.45, .88, .15), (.10, -.10, .99), (-.5, -.8, -.2))], hands=('open', 'open'), roll=[(0, 0), (14, -12), (50, -12), (64, 0)], twist=[(0, 0), (14, 14), (50, 14), (64, 0)])
# 121 手指圈成眼鏡
C_(121, 60, [W_(13, (.135, .095, .17), (-.42, .88, -.20), (-.70, -.30, -.64), (.92, -.38, .10)), W_(46, (.135, .095, .17), (-.42, .88, -.20), (-.70, -.30, -.64), (.92, -.38, .10))], [W_(13, (-.135, .095, .17), (.42, .88, -.20), (.70, -.30, -.64), (-.92, -.38, .10)), W_(46, (-.135, .095, .17), (.42, .88, -.20), (.70, -.30, -.64), (-.92, -.38, .10))], hands=('ok', 'ok'), twist=[(0, 0), (16, -13), (32, 13), (46, 0), (60, 0)])
# 133 雙拳怒吼
C_(133, 66, [W_(9, (.42, .22, .16), (-.2, .9, .3), (-.8, -.2, .5), (.9, -.4, 0)), W_(18, (.21, -.30, .27), (-.72, -.42, .55), (-.55, -.40, -.72), (.90, -.05, -.35)), W_(50, (.20, -.31, .26), (-.72, -.42, .55), (-.55, -.40, -.72), (.90, -.05, -.35))], [W_(9, (-.42, .22, .16), (.2, .9, .3), (.8, -.2, .5), (-.9, -.4, 0)), W_(18, (-.21, -.30, .27), (.72, -.42, .55), (.55, -.40, -.72), (-.90, -.05, -.35)), W_(50, (-.20, -.31, .26), (.72, -.42, .55), (.55, -.40, -.72), (-.90, -.05, -.35))], hands=('fist', 'fist'), pitch=[(0, 0), (9, -8), (19, 15), (28, 10), (38, 14), (50, 10), (66, 0)])
# 102 抖肩
C_(102, 64, [W_(10, (.42, -.20, .30), (.35, .10, .93), (-.40, -.85, .20), (.6, -.6, -.5)), W_(54, (.42, -.20, .30), (.35, .10, .93), (-.40, -.85, .20), (.6, -.6, -.5))], [W_(10, (-.42, -.20, .30), (-.35, .10, .93), (.40, -.85, .20), (-.6, -.6, -.5)), W_(54, (-.42, -.20, .30), (-.35, .10, .93), (.40, -.85, .20), (-.6, -.6, -.5))], hands=('open', 'open'), twist=[(0, 0)] + [(10 + i * 4, 17 if i % 2 else -17) for i in range(11)] + [(64, 0)], pitch=[(0, 0), (10, -7), (54, -7), (64, 0)])
# 110 吹手指、甩手
C_(110, 62, [W_(12, (.10, .03, .27), (-.72, .60, -.20), (-.35, -.60, -.70), (.80, -.60, .05)), W_(27, (.10, .03, .27), (-.72, .60, -.20), (-.35, -.60, -.70), (.80, -.60, .05)), W_(33, (.30, -.18, .42), (-.05, -.35, .93), (-.3, -.9, -.3)), W_(37, (.27, -.05, .40), (-.05, .50, .86), (-.3, -.8, .45)), W_(41, (.30, -.18, .42), (-.05, -.35, .93), (-.3, -.9, -.3)), W_(45, (.27, -.05, .40), (-.05, .50, .86), (-.3, -.8, .45)), W_(50, (.30, -.18, .40), (-.05, -.35, .93), (-.3, -.9, -.3))], hands=('relax', 'point>open@30'), pitch=[(0, 0), (12, 4), (28, 4), (36, 0), (62, 0)])
# 114 飛吻
C_(114, 64, [W_(12, (.09, .03, .24), (-.45, .87, -.20), (-.70, -.35, -.60), (.82, -.55, .05)), W_(22, (.09, .03, .24), (-.45, .87, -.20), (-.70, -.35, -.60), (.82, -.55, .05)), W_(32, (.44, .26, .40), (.35, .60, .72), (-.10, .78, -.60), (.7, -.7, .1)), W_(40, (.38, .42, .24), (-.05, .97, .20), (-.05, -.20, .97), (.7, -.7, .1)), W_(45, (.50, .38, .22), (.38, .90, .20), (-.05, -.20, .97), (.7, -.7, .1)), W_(50, (.38, .42, .24), (-.05, .97, .20), (-.05, -.20, .97), (.7, -.7, .1))], hands=('relax', 'open'), twist=[(0, 0), (12, 0), (32, -14), (50, -14), (64, 0)])
# 125 拳頭敲心口、指隊友
C_(125, 60, beat(11, 9, 2, lambda f: W_(f, (.04, -.05, .19), (-.90, .32, .20), (-.10, .20, -.97), (.88, -.35, -.10)), lambda f: W_(f, (.09, -.03, .33), (-.84, .42, .30), (-.20, .15, -.96), (.86, -.40, .0))) + [W_(36, (.36, .08, .54), (.12, .16, .98), (-.45, -.85, .20), (.7, -.6, -.2)), W_(48, (.36, .08, .54), (.12, .16, .98), (-.45, -.85, .20), (.7, -.6, -.2))], hands=('relax', 'fist>point@29'), pitch=[(0, 0), (12, 3), (28, 3), (38, 6), (60, 0)])
# 150 頭上拍手
_h = lambda g, u: lambda f: W_(f, ((.055 + .15 * u) * g, .44 - .03 * u, .16), (-.12 * g, .96, .20), (-.99 * g, -.10, 0), (.9 * g, -.2, .3))
C_(150, 62, beat(12, 9, 4, _h(1, 1), _h(1, 0)) + [_h(1, 1)(49)], beat(12, 9, 4, _h(-1, 1), _h(-1, 0)) + [_h(-1, 1)(49)], hands=('open', 'open'), pitch=[(0, 0), (12, -5), (50, -5), (62, 0)])
# 場上手勢：舉拳（我來幫你擋）、舉手指天（傳高球給我）、雙手張開要球
def SG(name, n, R, L=None, hands=('relax', 'relax'), **tr): C_(name, n, R, L, hands=hands, **tr)
SG('sgF', 46, [W_(9, (.25, .40, .10), (-.10, .98, .10), (-.35, -.05, .93), (.8, -.45, .1)), W_(16, (.24, .43, .10), (-.10, .98, .10), (-.35, -.05, .93), (.8, -.45, .1)), W_(35, (.25, .41, .10), (-.10, .98, .10), (-.35, -.05, .93), (.8, -.45, .1))], hands=('relax', 'fist'))
SG('sgL', 52, beat(10, 9, 3, lambda f: W_(f, (.22, .49, .10), (-.04, .99, .05), (-.25, .0, .96), (.8, -.3, .3)), lambda f: W_(f, (.23, .52, .07), (-.04, .99, .02), (-.25, .0, .96), (.8, -.3, .3))), hands=('relax', 'point'), pitch=[(0, 0), (10, -5), (40, -5), (52, 0)])
SG('sgC', 48, [W_(8, (.17, .02, .44), (-.12, .92, .35), (-.10, -.33, .94), (.75, -.65, .0)), W_(37, (.17, .03, .45), (-.12, .92, .35), (-.10, -.33, .94), (.75, -.65, .0))], [W_(8, (-.17, .02, .44), (.12, .92, .35), (.10, -.33, .94), (-.75, -.65, .0)), W_(37, (-.17, .03, .45), (.12, .92, .35), (.10, -.33, .94), (-.75, -.65, .0))], hands=('open', 'open'))
def cele(ALL):
    b = take(ALL, 'w_iRest1')['c']
    for num, d in CEL.items():
        n = d['n']; nm = num if isinstance(num, str) else f'ce{num}'; o = Clip(nm, 30, b.D[30:30 + n + 1].copy(), b.hips[30:30 + n + 1].copy()); o.K = b.K[30:30 + n + 1].copy(); tr = dict(d['tr']); sh = tr.pop('sh', 0); trunk(o, **tr); arms(o, [(0, (0, 0, .3))], d['R'], d['L'], shR=[(0, 0), (12, sh or 6), (n - 14, sh or 6), (n, 0)], shL=[(0, 0), (12, sh or 4), (n - 14, sh or 4), (n, 0)], sm=.8)
        ALL.append(dict(name=nm, c=o, sets='A', x=dict(j=dict(h=list(d['hands']))), ev=None, info={'top': 14}, ball=None))
# ---------- 轉播台：坐著、手放桌上（dSit），以及講話的手勢（疊在 dSit 上） ----------
TR = lambda f, g=1: W_(f, (.118 * g, -.283 + .006 * g, .345 + .012 * g), (-.74 * g, -.06, .67), (-.06 * g, -.99, .10), (.52 * g, -.80, -.30))   # 前臂靠在桌緣、兩手輕輕交疊放在稿子上
def desk(ALL):
    e = take(ALL, 'dType'); b, st = e['c'], (e.get('x') or {}).get('sit', .6); keep = dict(CEL); CEL.clear()
    d0, h0 = b.D[40:41].copy(), b.hips[40:41].copy(); h0[:, [0, 2]] = 0
    for k, a in dict(Hips=-5, Spine=-1, Chest=2, UpperChest=4, LShoulder=4, RShoulder=4, Neck=8, Head=0).items(): d0[:, BI[k]] = axq(np.array([[1.0, 0, 0]]), np.radians(np.array([a])))   # 坐正、上身微微前傾，靠近桌子（原本的動作是往後躺）
    def S(name, n, R=None, L=None, hands=('relax', 'relax'), loop=False, **tr):
        o = Clip(name, 30, np.repeat(d0, n + 1, 0), np.repeat(h0, n + 1, 0)); o.K = np.repeat(b.K[40:41], n + 1, 0); trunk(o, **tr); arms(o, [(0, (0, 0, .3))], [TR(0)] + (R or []) + [TR(n)], [TR(0, -1)] + (L or []) + [TR(n, -1)], sm=1.0)
        ALL.append(dict(name=name, c=o, sets='N', x=dict(sit=st, j=dict(h=list(hands))), ev=None, info={'top': 14}, ball=None))
    S('dSit', 180, pitch=[(0, 3), (45, 4.4), (90, 3), (135, 4.6), (180, 3)], twist=[(0, 0), (60, 3), (120, -3), (180, 0)], roll=[(0, 0), (50, 1), (130, -1), (180, 0)])
    up = lambda g, x, y, z: lambda f: W_(f, (x * g, y, z), (.12 * g, .22, .97), (-.22 * g, .93, -.28), (.58 * g, -.76, -.25))      # 掌心朝上
    sd = lambda g, x, y, z: lambda f: W_(f, (x * g, y, z), (-.10 * g, .38, .92), (-.96 * g, -.02, .10), (.55 * g, -.80, -.20))     # 掌心朝內
    dn = lambda g, x, y, z: lambda f: W_(f, (x * g, y, z), (-.20 * g, .10, .97), (-.05 * g, -.98, .12), (.58 * g, -.76, -.28))     # 掌心朝下
    S('tkA', 66, [up(1, .15, -.13, .41)(11), up(1, .17, -.19, .42)(17), up(1, .17, -.12, .41)(25), up(1, .19, -.19, .43)(31), up(1, .17, -.13, .41)(41), up(1, .18, -.16, .42)(50)], hands=('relax', 'open'), pitch=[(0, 3), (14, 7), (50, 6), (66, 3)], twist=[(0, 0), (16, 5), (48, 4), (66, 0)])
    S('tkB', 74, [sd(1, .09, -.12, .40)(12), sd(1, .09, -.17, .41)(18), sd(1, .21, -.13, .39)(29), sd(1, .22, -.18, .40)(35), sd(1, .12, -.13, .41)(46), sd(1, .12, -.18, .42)(52)], [sd(-1, .09, -.12, .40)(13), sd(-1, .09, -.17, .41)(19), sd(-1, .21, -.13, .39)(30), sd(-1, .22, -.18, .40)(36), sd(-1, .12, -.13, .41)(47), sd(-1, .12, -.18, .42)(53)], hands=('open', 'open'), pitch=[(0, 3), (20, 6), (54, 7), (74, 3)])
    S('tkC', 62, [sd(1, .07, -.05, .39)(9), sd(1, .06, -.18, .44)(14), sd(1, .07, -.07, .40)(21), sd(1, .07, -.19, .44)(26), sd(1, .10, -.09, .40)(34), sd(1, .10, -.19, .44)(39)], hands=('relax', 'open'), pitch=[(0, 3), (13, 8), (40, 8), (62, 3)], twist=[(0, 0), (14, 7), (40, 6), (62, 0)])
    S('tkD', 64, [W_(12, (.12, .00, .44), (.02, .14, .99), (-.35, -.92, .12), (.60, -.76, -.2)), W_(22, (.17, -.02, .45), (.10, .10, .99), (-.35, -.92, .12), (.60, -.76, -.2)), W_(38, (.11, -.01, .45), (.0, .14, .99), (-.35, -.92, .12), (.60, -.76, -.2))], hands=('relax', 'point'), pitch=[(0, 3), (14, 6), (40, 5), (64, 3)], twist=[(0, 0), (14, 8), (40, 6), (64, 0)])
    S('tkE', 58, [up(1, .24, -.13, .34)(12), up(1, .25, -.11, .34)(24), up(1, .24, -.14, .34)(34)], [up(-1, .24, -.13, .34)(12), up(-1, .25, -.11, .34)(24), up(-1, .24, -.14, .34)(34)], hands=('open', 'open'), pitch=[(0, 3), (14, 0), (34, 0), (58, 3)], roll=[(0, 0), (16, 4), (32, 3), (58, 0)])
    S('tkF', 66, None, [up(-1, .15, -.13, .41)(11), up(-1, .17, -.19, .42)(17), up(-1, .18, -.12, .41)(26), up(-1, .19, -.18, .42)(33), up(-1, .16, -.14, .41)(46)], hands=('open', 'relax'), pitch=[(0, 3), (14, 6), (48, 6), (66, 3)], twist=[(0, 0), (16, -6), (48, -5), (66, 0)])
    S('tkG', 60, [dn(1, .16, -.10, .40)(10), dn(1, .22, -.12, .39)(19), dn(1, .12, -.11, .41)(28), dn(1, .21, -.13, .39)(38)], hands=('relax', 'open'), pitch=[(0, 3), (14, 5), (40, 5), (60, 3)], twist=[(0, 0), (10, 4), (20, -3), (30, 4), (60, 0)])
    # 笑：身體往後仰、手拍一下桌子
    S('tkL', 64, [dn(1, .17, -.14, .37)(9), dn(1, .15, -.283, .39)(15), dn(1, .16, -.16, .37)(22), dn(1, .15, -.283, .39)(28)], hands=('relax', 'open'), pitch=[(0, 3), (12, -6), (22, -3), (32, -7), (46, -2), (64, 3)], roll=[(0, 0), (20, 3), (40, -2), (64, 0)])
    # 好球：雙手握拳舉起來／抱頭
    S('tkY', 60, [W_(9, (.27, .16, .20), (-.25, .95, .15), (-.35, -.10, .93), (.9, -.4, .1)), W_(16, (.29, .27, .14), (-.15, .98, .10), (-.35, -.05, .93), (.9, -.4, .1)), W_(24, (.27, .17, .20), (-.25, .95, .15), (-.35, -.10, .93), (.9, -.4, .1)), W_(32, (.29, .27, .14), (-.15, .98, .10), (-.35, -.05, .93), (.9, -.4, .1))], [W_(9, (-.27, .16, .20), (.25, .95, .15), (.35, -.10, .93), (-.9, -.4, .1)), W_(16, (-.29, .27, .14), (.15, .98, .10), (.35, -.05, .93), (-.9, -.4, .1)), W_(24, (-.27, .17, .20), (.25, .95, .15), (.35, -.10, .93), (-.9, -.4, .1)), W_(32, (-.29, .27, .14), (.15, .98, .10), (.35, -.05, .93), (-.9, -.4, .1))], hands=('fist', 'fist'), pitch=[(0, 3), (10, -3), (34, -3), (60, 3)])
    S('tkH', 66, [W_(11, (.17, .27, .06), (-.62, .55, -.55), (-.55, -.45, -.70), (.95, .10, .20)), W_(40, (.17, .27, .06), (-.62, .55, -.55), (-.55, -.45, -.70), (.95, .10, .20))], [W_(11, (-.17, .27, .06), (.62, .55, -.55), (.55, -.45, -.70), (-.95, .10, .20)), W_(40, (-.17, .27, .06), (.62, .55, -.55), (.55, -.45, -.70), (-.95, .10, .20))], hands=('open', 'open'), pitch=[(0, 3), (12, -5), (40, -4), (66, 3)])
    CEL.update(keep)

# ---------- 罰球前的個人習慣（疊在站姿上，球跟著手） ----------
def ftr(ALL):
    b = take(ALL, 'ss1')['c']; f0 = 8
    def F(name, n, C, hands='W', **tr):   # hands：每個關鍵格用低手（W）或胸前（M）的握法
        o = Clip(name, 30, np.repeat(b.D[f0:f0 + 1], n + 1, 0), np.repeat(b.hips[f0:f0 + 1], n + 1, 0)); o.K = np.ones((n + 1, 2), bool); trunk(o, **tr); g = lambda v: v[1] > -.16
        R = [('b', f, *(RM if g(v) else RW)) for f, v in C]; L = [('b', f, *(LM if g(v) else LW)) for f, v in C]; B, w = arms(o, C, R, L, sm=.8); ALL.append(dict(name=name, c=o, sets='A', x=dict(j=dict(ft=1)), ev=None, info={'top': n // 2}, ball=(B, w)))
    W = (.01, -.40, .29)
    # A 深呼吸：身體前彎、肩膀放鬆再抬起來
    F('frA', 50, [(0, W), (14, (.01, -.45, .30)), (26, (.01, -.44, .30)), (40, (.01, -.37, .29)), (50, W)], pitch=[(0, 0), (14, 13), (26, 14), (40, -3), (50, 0)])
    # B 在手上把球拋起來一點、轉一下再接住
    F('frB', 40, [(0, W), (6, (.01, -.43, .31)), (11, (.02, -.28, .36)), (16, (.02, -.19, .38)), (21, (.02, -.27, .37)), (27, (.01, -.42, .31)), (40, W)], pitch=[(0, 0), (10, 5), (28, 6), (40, 0)])
    # C 比劃一次出手：舉到額頭再放下來
    F('frC', 46, [(0, W), (12, (.06, -.05, .30)), (19, (.10, .19, .25)), (25, (.10, .20, .25)), (36, (.02, -.32, .30)), (46, W)], pitch=[(0, 0), (18, -3), (36, 4), (46, 0)])
    # D 球在兩手之間左右轉
    F('frD', 48, [(0, W), (9, (.11, -.38, .29)), (19, (-.10, -.38, .29)), (29, (.10, -.37, .30)), (38, (-.03, -.38, .30)), (48, W)], pitch=[(0, 0), (12, 7), (38, 7), (48, 0)], twist=[(0, 0), (9, -5), (19, 5), (29, -4), (48, 0)])
