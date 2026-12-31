# 錄完的總檢查：每一句重新聽寫、量語速，列出分數低的；python qa4.py [A|C|D] → qa4.json
import sys; W = sys.argv[1] if len(sys.argv) > 1 else 'ACD'; sys.argv = ['x']; sys.path[:0] = ['/home/claude/work/voice', '/home/claude/ext/tw']
from gen4 import *; import collections
P = '/home/claude/ext/tts/qa4.json'; Q = json.load(open(P)) if os.path.exists(P) else {}; S = collections.defaultdict(list)
for v in W:
    for k, m, t in allof(v).values():
        f = f'{OUT}{v}/{k.replace(":", "-")}.wav'
        if not os.path.exists(f): continue
        mt = os.path.getmtime(f); q = Q.get(v + '|' + k)
        if not q or q[0] != mt or q[1] != t: x, sr = sf.read(f); s, h = check(t, librosa.resample(x, orig_sr=sr, target_sr=SR)); q = Q[v + '|' + k] = [mt, t, round(s, 2), h, m, round(len(x) / sr, 2)]
        S[v + ('t' if m == 'c' else m)].append(q[2])
json.dump(Q, open(P, 'w'), ensure_ascii=False)
for k, L in S.items(): print(k, len(L), '平均', round(float(np.mean(L)), 2), '低於 0.7：', sum(x < .7 for x in L), '低於 0.5：', sum(x < .5 for x in L))
