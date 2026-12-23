# 快速看動作資料：側面火柴人連續圖  stick.py out.jpg 名稱[:起:迄:間隔] …   紅＝右、藍＝左、橘＝球；下面標片段格數
import sys; sys.path.insert(0, '/home/claude/work/mo')
from events import *
from PIL import Image, ImageDraw
SEG = [('Hips', 'Spine', 'k'), ('Spine', 'Chest', 'k'), ('Chest', 'UpperChest', 'k'), ('UpperChest', 'Neck', 'k'), ('Neck', 'Head', 'k'), ('UpperChest', 'LArm', 'b'), ('LArm', 'LForeArm', 'b'), ('LForeArm', 'LHand', 'b'), ('UpperChest', 'RArm', 'r'), ('RArm', 'RForeArm', 'r'), ('RForeArm', 'RHand', 'r'), ('Hips', 'LUpLeg', 'b'), ('LUpLeg', 'LLeg', 'b'), ('LLeg', 'LFoot', 'b'), ('LFoot', 'LToe', 'b'), ('Hips', 'RUpLeg', 'r'), ('RUpLeg', 'RLeg', 'r'), ('RLeg', 'RFoot', 'r'), ('RFoot', 'RToe', 'r')]
COL = dict(k=(40, 40, 40), b=(40, 90, 230), r=(220, 50, 40))
def draw(e, x, y, d, view='side', S=150, gap=.95, hop=None):
    c = e['c']; P = fkD(c.D, c.hips); n = len(P); i = e.get('info') or {}; off = i.get('off', n // 2); f0 = int(np.clip(off, 0, n - 1)); hd = heading(c.D)[f0]
    if i.get('rel') and i.get('off') is not None: v = c.hips[int(np.clip(i['off'], 0, n - 1))] - c.hips[max(0, int(i['off']) - 10)]; hd = np.arctan2(v[0], v[2]) if np.hypot(v[0], v[2]) > .3 else hd
    fw = np.array([np.sin(hd), 0, np.cos(hd)]); rt = np.array([-np.cos(hd), 0, np.sin(hd)]); fr = list(range(max(0, x), min(n, y), d)); W = int(S * (gap * len(fr) + .6)); H = int(S * 2.75); im = Image.new('RGB', (W, H), 'white'); g = ImageDraw.Draw(im); g.line([(0, H - 26), (W, H - 26)], fill=(180, 180, 180), width=2)
    for k, f in enumerate(fr):
        ox = S * (gap * k + .75); u = 0
        if hop and i.get('land') and i['off'] < f < i['land']: q = (f - i['off']) / (i['land'] - i['off']); T = (i['land'] - i['off']) / 30; u = hop * 4.905 * T * T * q * (1 - q)
        def T_(p):
            q = p - c.hips[f] * [1, 0, 1]; h = (q @ fw) if view == 'side' else (q @ rt); return (ox + h * S, H - 26 - (q[1] + u) * S)
        for a, b, col in SEG: g.line([T_(P[f, BI[a]]), T_(P[f, BI[b]])], fill=COL[col], width=5 if col == 'k' else 4)
        h = T_(P[f, BI['Head']] + [0, .1, 0]); r = .1 * S; g.ellipse([h[0] - r, h[1] - r, h[0] + r, h[1] + r], outline=(40, 40, 40), width=3)
        if e.get('ball') is not None and e['ball'][0] is not None and e['ball'][1][min(f, len(e['ball'][1]) - 1)].sum() > .3: b = T_(e['ball'][0][f]); r = .12 * S; g.ellipse([b[0] - r, b[1] - r, b[0] + r, b[1] + r], outline=(240, 140, 20), width=3)
        tag = str(f) + ''.join(' ' + a for a in ('off', 'rel', 'land', 'apex', 'top') if a in i and abs(i[a] - f) < d / 2 + .01); g.text((ox - 16, H - 20), tag, fill=(0, 0, 0)); K = c.K[f]; K[0] and g.ellipse([ox - 26, H - 16, ox - 20, H - 10], fill=COL['b']); K[1] and g.ellipse([ox - 36, H - 16, ox - 30, H - 10], fill=COL['r'])
    g.text((6, 4), e['name'] + f"  off {i.get('off')} rel {i.get('rel')} land {i.get('land')}", fill=(200, 0, 0)); return im
def sheet(L, out):
    W = max(i.width for i in L); O = Image.new('RGB', (W, sum(i.height for i in L)), 'white'); y = 0
    for i in L: O.paste(i, (0, y)); y += i.height
    O.save(out, quality=88); print(O.size)
if __name__ == '__main__':
    import pickle; ALL = pickle.load(open('/tmp/all2.pkl', 'rb')); by = {e['name']: e for e in ALL}; L = []
    for a in sys.argv[2:]:
        q = a.split(':'); e = by[q[0]]; i = e.get('info') or {}; x = int(q[1]) if len(q) > 1 and q[1] else int(i.get('off', 10)) - 15; y = int(q[2]) if len(q) > 2 and q[2] else int(i.get('land', 40)) + 4; d = int(q[3]) if len(q) > 3 else 3; L.append(draw(e, x, y, d, q[4] if len(q) > 4 else 'side', hop=float(q[5]) if len(q) > 5 else 1))
    sheet(L, sys.argv[1])
