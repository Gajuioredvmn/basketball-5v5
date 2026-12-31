# 把 qa4.json 裡聽不清楚的句子重錄：前面多唸一個「欸，」再切掉（接在參考音後面的第一個字最容易糊），挑分數最高的。python redo4.py 門檻
import sys; TH = float(sys.argv[1]) if len(sys.argv) > 1 else .68; sys.argv = ['x']; sys.path[:0] = ['/home/claude/work/voice', '/home/claude/ext/tw']
from gen4 import *
Q = json.load(open('/home/claude/ext/tts/qa4.json')); L = [(x[2], *k.split('|'), x[1], x[4]) for k, x in Q.items() if x[2] < TH and len(HZ(x[1])) > 1]; L.sort(); print(len(L), '句', flush=True); m = load(); _e = m._encode_wav; C = {}
def enc(p, *a, **k):
    q = (p, str(a), str(sorted(k.items())))
    if q not in C: C[q] = _e(p, *a, **k)
    return C[q]
m._encode_wav = enc
with torch.inference_mode(): [m._encode_wav(T + f, padding_mode='left', trim_silence_vad=False) for f, _ in REF.values()]
me = 0; DN='/home/claude/ext/tts/redo_done.txt'; done=set(open(DN).read().split('\n')) if os.path.exists(DN) else set(); trimmem = __import__('ctypes').CDLL('libc.so.6').malloc_trim; up = 0; T0 = time.time()
for n, (s0, v, k, t, md) in enumerate(L):
    if v+k in done: continue
    if int(open('/proc/self/statm').read().split()[1])*4096 > 4.7e9: print('記憶體太大，重新開始', flush=True); os._exit(3)
    B = (s0 + .04, None, ''); O = {'x': 'mtm', 'm': 'mtm'}.get(md, 'ttt')
    for j, r in enumerate(O):
        trimmem(0); ld = '進了！' if k.startswith('nx') else '欸，' if j != 2 else '來，'
        try: P = split(run(m, v + r, ld + t, 700 + j * 31 + n % 5, 8), [ld, t])
        except Exception as e: continue
        if not P: continue
        z = trim(P[1]); s, h = check(t, z); s -= .02 * (r == 't' and md != 't')
        if s > B[0]: B = (s, z, h)
        if s > .84: break
    if B[1] is not None: save(v, k, B[1]); up += 1
    open(DN,'a').write(v+k+'\n'); print(me, n, v, k, t, '｜', B[2], round(s0, 2), '→', round(B[0], 2) if B[1] is not None else '沒有更好', round(time.time() - T0), flush=True)
print('重錄完', up)
