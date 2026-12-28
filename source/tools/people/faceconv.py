# lm.json → game/src/faces.json：每張臉 11 個 vec4（物件座標，公尺）
import json, numpy as np
import sys
L = json.load(open(sys.argv[1])); out = {}
for n, d in L.items():
    g = lambda k: np.array(d[k]); eL, eR = (g('eLi') + g('eLo')) / 2, (g('eRi') + g('eRo')) / 2; dist = eL[0] - eR[0]; s = dist / .066
    def eye(i, o, t, b, sg):
        I, O, T, Bt = g(i), g(o), g(t), g(b); cx, cy = (I[0] + O[0]) / 2, (I[1] + O[1]) / 2; tilt = (O[1] - I[1]) / (O[0] - I[0]); a = abs(O[0] - I[0]) / 2 * 1.04; ln = lambda x: cy + tilt * (x - cx); return [cx, cy, a, tilt], [max(.0022, T[1] - ln(T[0])), max(.0022, ln(Bt[0]) - Bt[1])]
    EL, hl = eye('eLi', 'eLo', 'eLt', 'eLb', 1); ER, hr = eye('eRi', 'eRo', 'eRt', 'eRb', -1)
    mL, mR = g('mL'), g('mR'); cx = (mL[0] + mR[0]) / 2; hw = (mL[0] - mR[0]) / 2; ui, li = g('ui'), g('li'); gap = ui[1] - li[1]; teeth = gap > .0035 * s; yc = (li[1] - .0005 if teeth else (ui[1] + li[1]) / 2); cor = (mL[1] + mR[1]) / 2 - yc; slope = (mL[1] - mR[1]) / (2 * hw)
    F = [[g('chin')[1] - .062 * s, s, gap if teeth else 0, g('nose')[2]], EL, ER, hl + hr, [cx, yc, hw, cor], [g('ut')[1] - yc, yc - g('lb')[1], g('chin')[1], slope],
         [g('bLi')[0], (g('bLi')[1] + g('bLi2')[1]) / 2, g('bLo')[0], (g('bLo')[1] + g('bLo2')[1]) / 2 - .001], [g('bRi')[0], (g('bRi')[1] + g('bRi2' if 'bRi2' in d else 'bRi')[1]) / 2, g('bRo')[0], g('bRo')[1] - .001],
         [abs(g('nL')[0] - g('nR')[0]) / 2, (g('nL')[1] + g('nR')[1]) / 2, g('nose')[1], g('nb')[1]], [abs(g('chk')[0] - g('chkR')[0]) / 2, (g('chk')[1] + g('chkR')[1]) / 2, abs(g('jawL')[0] - g('jawR')[0]) / 2, g('jawL')[1]], [(g('irL')[0] + g('irR')[0]) / 2 - (EL[0] + ER[0]) / 2, (g('irL')[1] + g('irR')[1]) / 2 - (EL[1] + ER[1]) / 2, abs(g('irLe')[0] - g('irL')[0]), (g('bLm')[1] + g('bRm')[1]) / 2]]
    F[7][1] = F[7][1] if abs(F[7][1] - F[6][1]) < .004 else F[6][1]
    out[n] = dict(f=[round(float(v), 4) for r in F for v in r], lid='%02x%02x%02x' % tuple(d['lid']), ck='%02x%02x%02x' % tuple(d['cheek']))
import sys
if len(sys.argv) < 3: raise SystemExit('用法：conv.py 名字 名字…（只把這幾個人併進 faces.json；舊人物的資料不動——lm.json 裡舊人物是後來重抓的，跟遊戲用的不一樣）')
fin = json.load(open('/home/claude/work/game/src/faces.json')); fin.update({k: out[k] for k in sys.argv[2:]}); out = {k: v for k, v in out.items() if k in sys.argv[2:]}
json.dump(fin, open('/home/claude/work/game/src/faces.json', 'w'), separators=(',', ':')); print(len(fin)); print({k: [round(v['f'][1], 2), round(v['f'][2]*1000,1), [round(x * 1000, 1) for x in v['f'][12:16]], [round(x * 1000, 1) for x in v['f'][18:23]]] for k, v in out.items()})
