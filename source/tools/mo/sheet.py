# 從 mo.bin 讀片段畫火柴人：python3 sheet.py out.png 片段[:起:迄:間隔] ...（側面、正面）
import sys, json, zlib, struct, cv2; from mo import *; from viz import strip
OFF[BI['LToe']] = [0, -.106, .100]; OFF[BI['RToe']] = [0, -.106, .100]
class DB:
    def __init__(s, f='/home/claude/work/game/assets/mo.bin'):
        b = open(f, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; j = json.loads(b[4:4 + n]); raw = np.frombuffer(zlib.decompress(b[4 + n:]) if b[4 + n] == 0x78 else zlib.decompress(b[4 + n:], -15), np.uint8); N, C = j['N'], j['C']; s.N, s.C = N, C; X = np.zeros((N, C), np.int16)
        for c in range(C): z = raw[c * N:(c + 1) * N].astype(np.uint16) | raw[(C + c) * N:(C + c + 1) * N].astype(np.uint16) << 8; d = (z >> 1).astype(np.int32) ^ -(z & 1).astype(np.int32); X[:, c] = np.cumsum(d).astype(np.int16)
        s.X = X; s.clips = {c['n']: c for c in j['clips']}
    def clip(s, name):
        c = s.clips[name]; x = s.X[c['s']:c['s'] + c['l']].astype(float); q = x[:, :66].reshape(-1, 22, 3) / 8192; w = np.sqrt(np.maximum(0, 1 - (q ** 2).sum(-1, keepdims=True))); L = np.concatenate([q, w], -1); h = x[:, 66:69] / 4000; rx, rz, ry = x[:, 69] / 2000, x[:, 70] / 2000, np.unwrap(x[:, 71] / 10000)
        G = np.zeros_like(L); Y = qaxis([0, 1, 0], ry); G[:, 0] = qmul(Y, L[:, 0])
        for k in range(1, 22): G[:, k] = qmul(G[:, PARENT[k]], L[:, k])
        p = np.stack([rx, np.zeros_like(rx), rz], 1) + qrot(Y, h); return Clip(name, 30, G, p), c.get('i') or {}
def rows(c, fr, tag, scale=80, w=104, h=236):
    R = []
    for v in ('side', 'front'): g = strip(c, fr, view=v, scale=scale, w=w, h=h, cols=len(fr)); cv2.putText(g, tag + ' ' + v, (4, h - 4), 0, .4, (0, 0, 200), 1, cv2.LINE_AA); R.append(g)
    return R
if __name__ == '__main__':
    db = DB(); R = []
    for a in sys.argv[2:]:
        n, x, y, st = (a.split(':') + ['', '', ''])[:4]; c, i = db.clip(n); L = len(c.D); print(n, L, i); o = i.get('off'); 
        if x == '': x, y, st = (max(0, o - 14), min(L, i.get('land', o + 20) + 14), 0) if o else (0, L, 0)
        x, y = int(float(x)), int(float(y)); st = float(st or 0) or max(1, (y - x) / 16); fr = [int(min(L - 1, x + k * st)) for k in range(16) if x + k * st < y]; fr += [fr[-1]] * (16 - len(fr)); R += rows(c, fr, n)
    cv2.imwrite(sys.argv[1], np.vstack(R))
